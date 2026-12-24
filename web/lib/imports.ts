import { z } from "zod";
import { parse } from "csv-parse/sync";
import { atomic, one, Problem, run } from "./db";
export const appId = z
  .string()
  .max(255)
  .regex(/^([1-9]\d{0,14}|[a-z]\w*(\.[a-z]\w*)+)$/i);
const count = z.int().nonnegative();
const date = z.iso.date();
const ga = z.strictObject({ date, activeUsers: count, sessions: count });
const gsc = z.strictObject({
  date,
  clicks: count,
  impressions: count,
  position: z.number().positive(),
});
const base = { version: z.literal(1), appId };
export const payload = z.discriminatedUnion("source", [
  z.strictObject({
    ...base,
    source: z.enum(["ga4-app", "ga4-web"]),
    rows: z.array(ga).min(1).max(5000),
  }),
  z.strictObject({
    ...base,
    source: z.literal("gsc"),
    rows: z.array(gsc).min(1).max(5000),
  }),
]);
export type Source = z.infer<typeof payload>["source"];
export type Metric = z.infer<typeof ga> | z.infer<typeof gsc>;
export function importMetrics(value: unknown) {
  const data = payload.parse(value);
  if (!one("SELECT 1 FROM apps WHERE appId=?", data.appId))
    throw new Problem("Diese App-ID ist nicht erfasst.", 404);
  const days = new Map<string, string>();
  for (const row of data.rows) {
    const encoded = JSON.stringify(row);
    if (days.has(row.date) && days.get(row.date) !== encoded)
      throw new Problem("Widersprüchliche Werte für denselben Tag.");
    days.set(row.date, encoded);
  }
  return atomic(() => {
    let changed = 0;
    for (const [day, values] of days)
      changed += Number(
        run(
          `INSERT INTO metrics VALUES(?,?,?,?)
 ON CONFLICT(appId,source,date) DO UPDATE SET metrics=excluded.metrics WHERE metrics<>excluded.metrics`,
          data.appId,
          data.source,
          day,
          values,
        ).changes,
      );
    return { days: days.size, changed };
  });
}
export function words(
  body: string,
  csv: boolean,
  scope: { appId: string; country: string },
) {
  let terms: string[];
  if (csv) {
    try {
      const rows: string[][] = parse(body, {
        bom: true,
        skip_empty_lines: true,
        trim: true,
        delimiter: body.split(/\r?\n/)[0].includes(";") ? ";" : ",",
      });
      const headers = rows.shift()?.map((v) => v.toLowerCase()) ?? [];
      const key = headers.indexOf("keyword"),
        market = headers.findIndex((x) =>
          ["country", "land", "store domain"].includes(x),
        ),
        id = headers.findIndex((x) => ["appid", "app id"].includes(x));
      if (key < 0) throw new Problem("Die Spalte „Keyword“ fehlt.");
      terms = rows.map((row) => {
        if (
          (market >= 0 && row[market].toUpperCase() !== scope.country) ||
          (id >= 0 && row[id] !== scope.appId)
        )
          throw new Problem("App oder Land passen nicht zur Auswahl.");
        return row[key].replace(/^'(?=[=+@-])/, "");
      });
    } catch (e) {
      if (e instanceof Problem) throw e;
      throw new Problem("Ungültige CSV-Datei.");
    }
  } else terms = body.split(/[,;\n]/);
  const unique = [
    ...new Set(
      terms
        .map((x) =>
          x.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase(),
        )
        .filter(Boolean),
    ),
  ];
  if (
    !unique.length ||
    unique.length > 100 ||
    unique.some((x) => x.length > 100 || /\p{Cc}/u.test(x))
  )
    throw new Problem(
      "Bitte 1 bis 100 Keywords mit je maximal 100 Zeichen angeben.",
    );
  return unique;
}
export function csv(rows: unknown[][]) {
  return (
    "\ufeff" +
    rows
      .map((row) =>
        row
          .map((cell) => {
            const text = String(cell ?? "");
            const safe = /^[\s\p{Cf}]*[=+@\-＝＋＠－]/u.test(text)
              ? "'" + text
              : text;
            return '"' + safe.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n") +
    "\r\n"
  );
}
