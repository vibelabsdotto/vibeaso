import { setTimeout as delay } from "node:timers/promises";
import { rank } from "./apple";
import { all, atomic, one, run } from "./db";
import { provider } from "./provider";
import { rating, type App } from "./store";

export const day = 86400000;
export function schedule(id: number, enabled: boolean, now = Date.now()) {
  run(
    "UPDATE apps SET daily=?,nextRun=? WHERE id=?",
    Number(enabled),
    enabled ? now + day : null,
    id,
  );
}
export function claim(now = Date.now()) {
  return one<App>(
    `UPDATE apps SET queued=0,lease=?,nextRun=CASE WHEN daily=1 THEN ? END
 WHERE id=(SELECT id FROM apps WHERE lease<=? AND (queued=1 OR lease>0 OR (daily=1 AND nextRun<=?)) ORDER BY queued DESC,checked,id LIMIT 1)
 RETURNING *`,
    now + 120000,
    now + day,
    now,
    now,
  );
}
export async function refresh(app: App, pause = 3100) {
  const { id, appId, country } = app;
  const { lookup, reviews, search } = provider(appId);
  const issues: string[] = [];
  try {
    const item = await lookup(appId, country);
    atomic(() => rating(id, item));
  } catch {
    issues.push("Bewertungen");
  }
  let failed = 0;
  for (const k of all<{ id: number; term: string }>(
    "SELECT id,term FROM keywords WHERE scope=?",
    id,
  )) {
    run("UPDATE apps SET lease=? WHERE id=?", Date.now() + 120000, id);
    await delay(pause);
    try {
      const results = await search(k.term, country);
      atomic(() => {
        if (!one("SELECT id FROM keywords WHERE id=?", k.id)) return;
        run(
          "INSERT INTO snapshots(keyword,at,rank,results) VALUES(?,?,?,?)",
          k.id,
          new Date().toISOString(),
          rank(app, results),
          JSON.stringify(results),
        );
        run("UPDATE keywords SET issue=NULL WHERE id=?", k.id);
      });
    } catch {
      failed++;
      run(
        "UPDATE keywords SET issue=? WHERE id=?",
        "Abfrage fehlgeschlagen",
        k.id,
      );
    }
  }
  if (failed) issues.push(failed + " Keyword-Abfragen");
  try {
    const { entries, limited } = await reviews(appId, country);
    atomic(() => {
      run("UPDATE apps SET limited=? WHERE id=?", Number(limited), id);
      for (const r of entries)
        run(
          "INSERT OR REPLACE INTO reviews VALUES(?,?,?,?,?,?)",
          id,
          r.reviewId,
          r.at,
          r.stars,
          r.title,
          r.content,
        );
    });
  } catch {
    issues.push("Rezensionen");
  }
  run(
    "UPDATE apps SET lease=0,checked=?,issue=? WHERE id=?",
    new Date().toISOString(),
    issues.length
      ? "Fehler beim Abruf von " +
          issues.join(", ") +
          ". Letzte verfügbare Werte bleiben sichtbar."
      : null,
    id,
  );
}
