import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { all, one, run } from "../lib/db";
import { addKeywords, dashboard, download, scope, track } from "../lib/store";
import { importMetrics, words, csv } from "../lib/imports";
import { schedule, day, claim, refresh } from "../lib/refresh";

const dir = mkdtempSync(tmpdir() + "/vibeaso-");
process.env.VIBEASO_DATA_DIR = dir;
test.after(() => rmSync(dir, { recursive: true }));
const appId = "123456789";
const { id } = track(
  {
    appId,
    name: "Test",
    bundle: "test.app",
    seller: null,
    count: null,
    average: null,
  },
  "DE",
);
test("SQLite rows are plain React-serializable records", () => {
  for (const item of [
    one("SELECT id FROM apps"),
    ...all("SELECT id FROM apps"),
  ])
    assert.equal(Object.getPrototypeOf(item!), Object.prototype);
  assert.equal(one("SELECT id FROM apps WHERE 0"), undefined);
});
test("metrics are strict, scoped, idempotent and reject conflicting duplicates atomically", () => {
  const row = { date: "2026-01-01", activeUsers: 0, sessions: 2 };
  const doc = { version: 1, appId, source: "ga4-app", rows: [row, row] };
  assert.deepEqual(importMetrics(doc), { days: 1, changed: 1 });
  assert.equal(importMetrics(doc).changed, 0);
  for (const change of [
    { source: "other" },
    { version: 2 },
    { appId: 123 },
    { user: "x" },
    { appId: "99" },
    { rows: [] },
    { rows: [{ ...row, account: "x" }] },
    { rows: [{ ...row, date: "2026-02-29" }] },
    { rows: [{ ...row, sessions: 0.1 }] },
    { rows: [{ ...row, activeUsers: -1 }] },
    { rows: [row, { ...row, activeUsers: 12 }] },
  ])
    assert.throws(() => importMetrics({ ...doc, ...change }));
  assert.equal(
    importMetrics({ ...doc, rows: [{ ...row, sessions: 3 }] }).changed,
    1,
  );
  importMetrics({ ...doc, source: "ga4-web" });
  importMetrics({
    ...doc,
    source: "gsc",
    rows: [{ date: row.date, clicks: 2, impressions: 4, position: 1.75 }],
  });
  assert.equal(dashboard(id).metrics?.length, 3);
});
test("CSV quoting, formula protection, bulk normalization, duplicate handling and country check", () => {
  const app = scope(id);
  const terms = words("Alpha,alpha\nBeta", false, app);
  assert.deepEqual(terms, ["alpha", "beta"]);
  assert.equal(addKeywords(id, terms).added, 2);
  assert.equal(addKeywords(id, terms).added, 0);
  assert.deepEqual(words(download(app, "keywords"), true, app), terms);
  assert.deepEqual(words('Keyword;Country\r\n"eins, zwei";DE', true, app), [
    "eins, zwei",
  ]);
  assert.throws(() => words("Keyword,Country\ntest,US", true, app));
  assert.ok(
    csv([["  =1", "+1", "-2", "@x", '"']]).includes(
      `"'  =1","'+1","'-2","'@x",""""`,
    ),
  );
});
test("opt-in is durable, lease prevents duplicate execution and interrupted jobs recover", () => {
  assert.equal(claim(), undefined);
  const now = Date.now();
  schedule(id, true, now);
  assert.equal(claim(now + day - 1), undefined);
  assert.equal(claim(now + day)?.id, id);
  assert.equal(claim(now + day + 1), undefined);
  assert.equal(claim(now + day + 120001)?.id, id);
  schedule(id, false);
  run("UPDATE apps SET lease=0");
  assert.equal(claim(now + day * 3), undefined);
});
test("failed refresh keeps previous snapshots and never fabricates a position", async (t) => {
  let fail = false;
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    if (fail) return new Response(null, { status: 503 });
    if (url.pathname.includes("rss")) return Response.json({ feed: {} });
    return Response.json({
      results:
        url.searchParams.get("term") === "beta"
          ? []
          : [
              {
                trackId: Number(appId),
                trackName: "Test",
                bundleId: "test.app",
              },
            ],
    });
  });
  await refresh(scope(id), 0);
  fail = true;
  await refresh(scope(id), 0);
  const data = dashboard(id);
  assert.deepEqual(
    data.keywords?.map((k) => k.history.map((h) => h.rank)),
    [[1], [null]],
  );
  assert.ok(data.app?.issue);
  assert.match(download(scope(id), "history"), /alpha/);
});
