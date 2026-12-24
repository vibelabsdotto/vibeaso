#!/usr/bin/env node
// VibeASO im Terminal. Nur Node-Bordmittel, läuft ohne npm install.
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";

const help = `VibeASO: Keyword-Ränge im App Store und bei Google Play

Aufruf: node vibeaso.mjs <befehl> [optionen]

  apps                                      Erfasste Apps mit <id>
  search <begriff> --store apple|google     Apps im Store suchen
  add <appId>                               App erfassen (Zahl oder Paketname)
  keywords add <id> "a, b, c"               Keywords hinzufügen
  keywords remove <id> <begriff>            Keyword samt Verlauf löschen
  refresh <id> [--wait]                     Abruf starten, optional abwarten
  daily <id> on|off                         Täglichen Abruf schalten
  show <id>                                 Ränge und Bewertung
  competitors <id> <begriff>                Treffer der letzten Messung
  export <id> keywords|history|ratings      CSV auf stdout

Optionen
  --country DE       Land für search und add, Standard DE
  --timeout 600      Höchstdauer für refresh --wait in Sekunden
                     (Standard: 300 plus 10 je Keyword)
  --json             JSON statt Tabelle, bei jedem Befehl
  --help             Diese Hilfe

Zugang
  VIBEASO_PASSWORD   Passwort, sonst aus ~/.config/vibeaso/production.env
  VIBEASO_ORIGIN     Adresse, sonst https://vibeaso.vibelabs.to

Beispiele
  node vibeaso.mjs search "golf schwung" --store google --country DE
  node vibeaso.mjs add to.vibelabs.golf --country DE
  node vibeaso.mjs keywords add 2 "golfschwung, golf training"
  node vibeaso.mjs refresh 2 --wait && node vibeaso.mjs show 2 --json
  node vibeaso.mjs competitors 2 golfschwung
  node vibeaso.mjs export 2 history > verlauf.csv
`;

/** Nur diese Meldungen erreichen die Ausgabe, damit nie ein Geheimnis darin steht. */
class Failure extends Error {}
const fail = (text) => {
  throw new Failure(text);
};
const storeOf = (appId) => (appId.includes(".") ? "google" : "apple");
const storeNames = { apple: "App Store", google: "Google Play" };

function address() {
  const value = process.env.VIBEASO_ORIGIN || "https://vibeaso.vibelabs.to";
  const url = URL.canParse(value) ? new URL(value) : undefined;
  if (
    url?.protocol !== "https:" &&
    !(url?.protocol === "http:" && url.hostname === "localhost")
  )
    fail("VIBEASO_ORIGIN muss eine https-Adresse oder http://localhost sein.");
  return url;
}
function password() {
  if (process.env.VIBEASO_PASSWORD) return process.env.VIBEASO_PASSWORD;
  let text = "";
  try {
    text = readFileSync(
      join(homedir(), ".config/vibeaso/production.env"),
      "utf8",
    );
  } catch {
    // Fehlt die Datei, greift die Meldung unten.
  }
  const value = text
    .match(/^\s*(?:export\s+)?VIBEASO_PASSWORD=(.*)$/m)?.[1]
    .trim()
    .replace(/^(["'])(.*)\1$/, "$2");
  return (
    value ||
    fail(
      "Kein Passwort gefunden. VIBEASO_PASSWORD setzen oder in ~/.config/vibeaso/production.env eintragen.",
    )
  );
}

let origin, sessionFile, cookie, loggedIn;
function connect() {
  const url = address();
  const dir = join(homedir(), ".cache/vibeaso");
  origin = url.origin;
  sessionFile = join(dir, "session-" + url.host.replace(":", "-"));
  try {
    cookie = readFileSync(sessionFile, "utf8").match(
      /^__Host-vibeaso=[0-9a-f]+/,
    )?.[0];
  } catch {
    // Erste Nutzung, die Anmeldung folgt beim ersten Aufruf.
  }
}
async function send(path, body) {
  try {
    return await fetch(origin + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        ...(cookie && { Cookie: cookie }),
        ...(body && {
          Origin: origin,
          "Content-Type": "application/json",
          "X-VibeASO": "1",
        }),
      },
      body: body && JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(90000),
    });
  } catch {
    fail(origin + " ist nicht erreichbar.");
  }
}
async function text(response) {
  const value = await response.text().catch(() => "");
  if (response.ok) return value;
  let error;
  try {
    error = JSON.parse(value).error;
  } catch {
    // Zum Beispiel eine Fehlerseite des Proxys.
  }
  fail(error || "Der Server antwortet mit HTTP " + response.status + ".");
}
async function login() {
  loggedIn = true;
  cookie = undefined;
  const response = await send("login", { password: password() });
  await text(response);
  cookie = response.headers
    .getSetCookie()
    .find((value) => value.startsWith("__Host-vibeaso="))
    ?.split(";")[0];
  if (!cookie) fail("Die Anmeldung liefert keine Sitzung.");
  try {
    mkdirSync(join(sessionFile, ".."), { recursive: true, mode: 0o700 });
    const draft = sessionFile + "." + randomUUID();
    writeFileSync(draft, cookie, { mode: 0o600 });
    renameSync(draft, sessionFile);
  } catch {
    process.stderr.write("Hinweis: Die Sitzung lässt sich nicht speichern.\n");
  }
}
/** Höchstens eine Anmeldung je Aufruf, sonst greift die gemeinsame Sperre. */
async function raw(path, body) {
  if (!cookie) await login();
  let response = await send(path, body);
  if (response.status === 401 && !loggedIn) {
    await login();
    response = await send(path, body);
  }
  return text(response);
}
async function api(path, body) {
  const value = await raw(path, body);
  try {
    return JSON.parse(value);
  } catch {
    fail("Der Server liefert keine gültige Antwort.");
  }
}

const stamp = (value) =>
  value
    ? new Date(value).toLocaleString("de-DE", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "Europe/Berlin",
      })
    : "–";
const number = (value) =>
  value?.toLocaleString("de-DE", { maximumFractionDigits: 2 }) ?? "–";
function table(head, rows) {
  const lines = [head, ...rows].map((row) =>
    row.map((cell) => String(cell ?? "–").replace(/\s+/g, " ")),
  );
  const widths = head.map((_, i) => Math.max(...lines.map((l) => l[i].length)));
  return lines
    .map((line) =>
      line
        .map((cell, i) => cell.padEnd(widths[i]))
        .join("  ")
        .trimEnd(),
    )
    .join("\n");
}
const numeric = new Set(["Rang", "Treffer", "Durchschnitt", "Anzahl"]);
/** Liest die eigene Exportform: jede Zelle steht in Anführungszeichen. */
function csvRows(csv) {
  const [head, ...rows] = csv
    .replace(/^\ufeff/, "")
    .split(/(?<=")\r\n(?="|$)/)
    .filter(Boolean)
    .map((line) =>
      [...line.matchAll(/"((?:[^"]|"")*)"/g)].map((m) =>
        m[1].replaceAll('""', '"').replace(/^'(?=[=+@-])/, ""),
      ),
    );
  return rows.map((row) =>
    Object.fromEntries(
      row.map((cell, i) => [
        head[i],
        !cell ? null : numeric.has(head[i]) ? Number(cell) : cell,
      ]),
    ),
  );
}

function scopeId(value) {
  if (!/^[1-9]\d*$/.test(value ?? ""))
    fail("Bitte die <id> aus „apps“ angeben, nicht die App-ID des Stores.");
  return Number(value);
}
const needed = (words, name) =>
  words.join(" ").trim() || fail(name + " fehlt. Hilfe: --help");
async function find(id, words) {
  const term = needed(words, "Der Suchbegriff")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .toLowerCase();
  const { keywords } = await api("dashboard?id=" + id);
  return (
    keywords.find((k) => k.term === term) ??
    fail("Das Keyword „" + term + "“ ist für diese App nicht erfasst.")
  );
}
const appOf = async (id) =>
  (await api("apps")).find((a) => a.id === id) ??
  fail("App oder Land nicht gefunden.");
async function idle(id, seconds, started) {
  for (;;) {
    const app = await appOf(id);
    if (!app.queued && !app.lease) return app;
    if (Date.now() - started > seconds * 1000)
      fail(
        "Der Abruf ist nach " +
          seconds +
          " Sekunden nicht fertig. Er läuft auf dem Server weiter, Stand mit „show " +
          id +
          "“.",
      );
    await delay(2000);
  }
}
const appInfo = (a) => ({
  id: a.id,
  store: storeOf(a.appId),
  country: a.country,
  appId: a.appId,
  name: a.name,
  daily: !!a.daily,
  running: !!(a.queued || a.lease),
  checked: a.checked,
  issue: a.issue,
});

/** Jeder Befehl liefert [JSON-Wert, lesbarer Text]. */
const commands = {
  async apps() {
    const apps = (await api("apps")).map(appInfo);
    return [
      apps,
      table(
        ["ID", "Store", "Land", "App", "App-ID", "Täglich", "Letzter Abruf"],
        apps.map((a) => [
          a.id,
          storeNames[a.store],
          a.country,
          a.name,
          a.appId,
          a.daily ? "an" : "aus",
          a.running ? "läuft" : stamp(a.checked),
        ]),
      ),
    ];
  },
  async search(words, { store, country }) {
    if (!Object.hasOwn(storeNames, store ?? ""))
      fail("Bitte --store apple oder --store google angeben.");
    const items = await api("search", {
      term: needed(words, "Der Suchbegriff"),
      store,
      country,
    });
    return [
      items,
      items.length
        ? table(
            ["App-ID", "App", "Anbieter", "Sterne"],
            items.map((i) => [i.appId, i.name, i.seller, number(i.average)]),
          )
        : "Keine passende App gefunden.",
    ];
  },
  async add([appId], { country }) {
    if (!appId) fail("Die App-ID fehlt. Hilfe: --help");
    const { id } = await api("apps", { appId, country });
    return [
      { id, appId, store: storeOf(appId), country },
      "Erfasst mit ID " + id + ".",
    ];
  },
  async "keywords add"([id, ...words]) {
    const result = await api("keywords", {
      id: scopeId(id),
      body: needed(words, "Mindestens ein Keyword"),
      csv: false,
    });
    return [
      result,
      result.added + " neu. Ränge abrufen mit „refresh " + id + "“.",
    ];
  },
  async "keywords remove"([value, ...words]) {
    const id = scopeId(value);
    const { id: keyword, term } = await find(id, words);
    await api("keywords/remove", { id, keyword });
    return [{ removed: term }, "„" + term + "“ entfernt."];
  },
  async refresh([value], { wait, timeout }) {
    const id = scopeId(value);
    if (!wait) {
      await api("refresh", { id });
      return [{ id, started: true }, "Abruf gestartet."];
    }
    if (timeout !== undefined && !/^[1-9]\d*$/.test(timeout))
      fail("--timeout erwartet ganze Sekunden.");
    const { keywords } = await api("dashboard?id=" + id);
    const seconds = Number(timeout ?? 300 + 10 * keywords.length);
    const started = Date.now();
    // Ein laufender Abruf kennt neue Keywords eventuell nicht. Danach neu starten.
    await idle(id, seconds, started);
    await api("refresh", { id });
    const { checked, issue } = await idle(id, seconds, started);
    if (issue) {
      process.stderr.write(issue + "\n");
      process.exitCode = 1;
    }
    return [{ id, checked, issue }, "Abruf beendet, " + stamp(checked) + "."];
  },
  async daily([value, state]) {
    const id = scopeId(value);
    if (!["on", "off"].includes(state)) fail("Bitte on oder off angeben.");
    const enabled = state === "on";
    await api("schedule", { id, enabled });
    return [
      { id, daily: enabled },
      "Täglicher Abruf ist " + (enabled ? "an." : "aus."),
    ];
  },
  async show([value]) {
    const data = await api("dashboard?id=" + scopeId(value));
    const app = appInfo(data.app);
    const rating = data.ratings[0] ?? null;
    const keywords = data.keywords.map(({ id, term, issue, history }) => ({
      id,
      term,
      rank: history[0]?.rank ?? null,
      previousRank: history[1]?.rank ?? null,
      total: history[0]?.total ?? null,
      at: history[0]?.at ?? null,
      issue,
    }));
    return [
      { ...app, rating, keywords },
      [
        app.name + " · " + storeNames[app.store] + " · " + app.country,
        rating?.count
          ? "Bewertung: " +
            number(rating.average) +
            " bei " +
            number(rating.count) +
            " Bewertungen"
          : "Noch keine Bewertungen.",
        app.running ? "Abruf läuft." : "Letzter Abruf: " + stamp(app.checked),
        ...(app.issue ? [app.issue] : []),
        "",
        keywords.length
          ? table(
              ["Keyword", "Rang", "Vorher", "Treffer", "Zeitpunkt", "Fehler"],
              keywords.map((k) => [
                k.term,
                k.rank ?? (k.at ? "nicht dabei" : "offen"),
                k.previousRank,
                k.total,
                stamp(k.at),
                k.issue,
              ]),
            )
          : "Noch keine Keywords.",
      ].join("\n"),
    ];
  },
  async competitors([value, ...words]) {
    const { term, history } = await find(scopeId(value), words);
    if (!history.length) fail("Für „" + term + "“ gibt es noch keine Messung.");
    const { id, at } = history[0];
    const results = (await api("competitors?id=" + id)).map((item, i) => ({
      rank: i + 1,
      ...item,
    }));
    return [
      { term, at, results },
      "„" +
        term +
        "“ · " +
        stamp(at) +
        " · " +
        results.length +
        " Treffer\n\n" +
        table(
          ["Rang", "App", "Anbieter", "Sterne", "App-ID"],
          results.map((r) => [
            r.rank,
            r.name,
            r.seller,
            number(r.average),
            r.appId,
          ]),
        ),
    ];
  },
  async export([value, kind], { json }) {
    const id = scopeId(value);
    if (!["keywords", "history", "ratings"].includes(kind))
      fail("Bitte keywords, history oder ratings angeben.");
    const csv = await raw("export?id=" + id + "&kind=" + kind);
    return [json && csvRows(csv), csv.trimEnd()];
  },
};

function read() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        store: { type: "string" },
        country: { type: "string", default: "DE" },
        timeout: { type: "string" },
        wait: { type: "boolean" },
        json: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch {
    fail("Unbekannte oder unvollständige Option. Hilfe: --help");
  }
}
async function main() {
  const { values, positionals } = read();
  if (values.help) return help.trimEnd();
  if (!positionals.length) fail("Befehl fehlt. Hilfe: --help");
  const size = positionals[0] === "keywords" ? 2 : 1;
  const name = positionals.slice(0, size).join(" ");
  if (!Object.hasOwn(commands, name))
    fail("Unbekannter Befehl „" + name + "“. Hilfe: --help");
  connect();
  const [value, readable] = await commands[name](positionals.slice(size), {
    ...values,
    country: values.country.toUpperCase(),
  });
  return values.json ? JSON.stringify(value, null, 2) : readable;
}
// Etwa „| head“ schließt die Ausgabe vorzeitig.
process.stdout.on("error", () => {});
try {
  process.stdout.write((await main()) + "\n");
} catch (e) {
  process.stderr.write(
    "Fehler: " +
      (e instanceof Failure ? e.message : "Unerwarteter interner Fehler.") +
      "\n",
  );
  process.exitCode = 1;
}
