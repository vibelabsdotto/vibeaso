import { all, atomic, one, Problem, run } from "./db";
import { csv, type Metric, type Source } from "./imports";
import type { Listing } from "./apple";

export type App = Pick<Listing, "name" | "appId" | "bundle" | "seller"> & {
  id: number;
  country: string;
  limited: number;
  daily: number;
  nextRun: number | null;
  queued: number;
  lease: number;
  checked: string | null;
  issue: string | null;
};
export type Snapshot = {
  id: number;
  at: string;
  rank: number | null;
  total: number;
};
type Keyword = { id: number; term: string; issue: string | null };
type Rating = { at: string; average: number | null; count: number | null };
type Review = {
  reviewId: string;
  at: string;
  stars: number;
  title: string;
  content: string;
};
export function scope(id: number) {
  const item = one<App>("SELECT * FROM apps WHERE id=?", id);
  if (!item) throw new Problem("App oder Land nicht gefunden.", 404);
  return item;
}
export function track(item: Listing, country: string) {
  return atomic(() => {
    run(
      "INSERT INTO apps(appId,country,name,bundle,seller) VALUES(?,?,?,?,?) ON CONFLICT(appId,country) DO NOTHING",
      item.appId,
      country,
      item.name,
      item.bundle,
      item.seller,
    );
    const { id } = one<App>(
      "SELECT id FROM apps WHERE appId=? AND country=?",
      item.appId,
      country,
    )!;
    rating(id, item);
    return { id };
  });
}
export function rating(id: number, item: Listing) {
  run(
    "UPDATE apps SET name=?,seller=?,bundle=? WHERE id=?",
    item.name,
    item.seller,
    item.bundle,
    id,
  );
  run(
    "INSERT OR REPLACE INTO ratings VALUES(?,?,?,?)",
    id,
    new Date().toISOString(),
    item.average,
    item.count,
  );
}
export function addKeywords(id: number, terms: string[]) {
  return atomic(() => {
    let added = 0;
    for (const term of terms)
      added += Number(
        run("INSERT OR IGNORE INTO keywords(scope,term) VALUES(?,?)", id, term)
          .changes,
      );
    if (
      one<{ n: number }>("SELECT count(*) n FROM keywords WHERE scope=?", id)!
        .n > 200
    )
      throw new Problem("Maximal 200 Keywords pro App und Land.");
    return { added };
  });
}
export function competitors(id: number) {
  const row = one<{ results: string }>(
    "SELECT results FROM snapshots WHERE id=?",
    id,
  );
  if (!row) throw new Problem("Messung nicht gefunden.", 404);
  return JSON.parse(row.results) as Listing[];
}
export function listApps() {
  return all<App>("SELECT * FROM apps ORDER BY name,country");
}
export function dashboard(id?: number) {
  const apps = listApps();
  const app = id ? scope(id) : apps.at(0);
  if (!app) return { apps, app: null };
  const keywords = all<Keyword>(
    "SELECT id,term,issue FROM keywords WHERE scope=? ORDER BY term",
    app.id,
  ).map((k) => ({
    ...k,
    history: all<Snapshot>(
      "SELECT id,at,rank,json_array_length(results) total FROM snapshots WHERE keyword=? ORDER BY id DESC LIMIT 90",
      k.id,
    ),
  }));
  const candidates = new Map<string, number>();
  const titles = [
    app.name,
    ...keywords.flatMap((k) =>
      k.history.length
        ? competitors(k.history[0].id)
            .slice(0, 10)
            .map((i) => i.name)
        : [],
    ),
  ];
  for (const title of titles)
    for (const word of new Set(title.toLowerCase().match(/\p{L}{4,}/gu))) {
      if (
        !keywords.some((k) => k.term === word) &&
        !["oder", "with", "your", "eine", "dein", "deine", "free"].includes(
          word,
        )
      )
        candidates.set(word, (candidates.get(word) ?? 0) + 1);
    }
  const metrics = all<{ source: Source; metrics: string }>(
    "SELECT source,metrics FROM metrics WHERE appId=? ORDER BY date DESC",
    app.appId,
  ).map((m) => ({ source: m.source, ...(JSON.parse(m.metrics) as Metric) }));
  return {
    apps,
    app,
    keywords,
    metrics,
    suggestions: [...candidates]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name]) => name),
    ratings: all<Rating>(
      "SELECT at,average,count FROM ratings WHERE scope=? ORDER BY at DESC LIMIT 90",
      app.id,
    ),
    reviews: all<Review>(
      "SELECT reviewId,at,stars,title,content FROM reviews WHERE scope=? ORDER BY at DESC LIMIT 150",
      app.id,
    ),
  };
}
export type Dashboard = ReturnType<typeof dashboard>;
export type Data = Extract<Dashboard, { app: App }>;
export function download(app: App, kind: string) {
  const prefix = ["App Id", "Country"];
  const rows = (sql: string) =>
    dbRows(sql, app.id).map((row) => [
      app.appId,
      app.country,
      ...Object.values(row),
    ]);
  if (kind === "keywords")
    return csv([
      [...prefix, "Keyword", "Rang", "Zeitpunkt", "Fehler"],
      ...rows(
        `SELECT term,rank,at,issue FROM keywords k LEFT JOIN snapshots s ON s.id=(SELECT max(id) FROM snapshots WHERE keyword=k.id) WHERE k.scope=? ORDER BY term`,
      ),
    ]);
  if (kind === "history")
    return csv([
      [...prefix, "Keyword", "Zeitpunkt", "Rang", "Treffer"],
      ...rows(
        `SELECT term,at,rank,json_array_length(results) total FROM keywords k JOIN snapshots s ON k.id=s.keyword WHERE scope=? ORDER BY at DESC`,
      ),
    ]);
  if (kind === "ratings")
    return csv([
      [...prefix, "Zeitpunkt", "Durchschnitt", "Anzahl"],
      ...rows(
        "SELECT at,average,count FROM ratings WHERE scope=? ORDER BY at DESC",
      ),
    ]);
  throw new Problem("Unbekannter Export.", 404);
}
function dbRows(sql: string, id: number) {
  return all<Record<string, unknown>>(sql, id);
}
