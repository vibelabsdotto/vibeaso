import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { atomic, one, Problem, run } from "./db";

export const cookieName = "__Host-vibeaso";
export const lifetime = 12 * 3600;
export function settings() {
  const password = process.env.VIBEASO_PASSWORD;
  const origin = process.env.VIBEASO_ORIGIN;
  if (!password || password.trim().length < 20 || !origin) return;
  try {
    const url = new URL(origin);
    if (
      url.origin !== origin ||
      !(
        url.protocol === "https:" ||
        (url.protocol === "http:" && url.hostname === "localhost")
      )
    )
      return;
    return { password, origin };
  } catch {
    return;
  }
}
export function ensureOrigin(headers: Headers) {
  const config = settings();
  if (!config) throw new Problem("Zugang ist nicht konfiguriert.", 503);
  if (
    headers.get("origin") !== config.origin ||
    headers.get("x-vibeaso") !== "1" ||
    headers.get("content-type")?.split(";")[0].trim() !== "application/json"
  )
    throw new Problem("Anfrage abgelehnt.", 403);
}
const digest = (text: string) => createHash("sha256").update(text).digest();
function hash(value: string, password: string) {
  return createHmac("sha256", password).update(value).digest("hex");
}
export function login(password: string, now = Date.now()) {
  const config = settings();
  if (!config) throw new Problem("Zugang ist nicht konfiguriert.", 503);
  const valid = timingSafeEqual(digest(password), digest(config.password));
  const limited = atomic(() => {
    run("DELETE FROM attempts WHERE time<=?", now - 300000);
    if (one<{ n: number }>("SELECT count(*) n FROM attempts")!.n >= 10)
      return true;
    if (!valid) run("INSERT INTO attempts VALUES(?)", now);
    return false;
  });
  if (limited)
    throw new Problem(
      "Zu viele Versuche. Bitte in fünf Minuten erneut versuchen.",
      429,
    );
  if (!valid) throw new Problem("Passwort ungültig.", 401);
  const token = randomBytes(32).toString("hex");
  run("DELETE FROM sessions WHERE expires<=?", now);
  run(
    "INSERT INTO sessions VALUES(?,?)",
    hash(token, config.password),
    now + lifetime * 1000,
  );
  return token;
}
export function authorized(token?: string) {
  const config = settings();
  return !!(
    config &&
    token &&
    one(
      "SELECT 1 FROM sessions WHERE hash=? AND expires>?",
      hash(token, config.password),
      Date.now(),
    )
  );
}
export function logout(token: string) {
  run("DELETE FROM sessions WHERE hash=?", hash(token, settings()!.password));
}
