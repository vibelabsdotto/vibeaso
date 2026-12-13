import test from "node:test";
import assert from "node:assert/strict";
import { rank, reviews, type Listing } from "../lib/apple";

test("RSS uses the country path without query, deduplicates and stops on a short page", async (t) => {
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    calls.push(url.href);
    const label = (label: string) => ({ label });
    const entry = Array.from(
      { length: calls.length === 1 ? 50 : 2 },
      (_, i) => ({
        id: label(String((calls.length - 1) * 49 + i)),
        updated: label("2026-01-02T00:00:00Z"),
        "im:rating": label("4"),
        title: label("Titel"),
        content: label("Text"),
      }),
    );
    return Response.json({ feed: { entry } });
  });
  const data = await reviews("123456789", "DE");
  assert.deepEqual(
    calls,
    [1, 2].map(
      (n) =>
        "https://itunes.apple.com/de/rss/customerreviews/page=" +
        n +
        "/id=123456789/sortby=mostrecent/json",
    ),
  );
  assert.equal(data.entries.length, 51);
  assert.equal(data.limited, false);
});
test("RSS stops after three full pages and marks partial coverage", async (t) => {
  let page = 0;
  t.mock.method(globalThis, "fetch", async () => {
    page++;
    return Response.json({
      feed: {
        entry: Array.from({ length: 50 }, (_, i) => ({
          id: { label: String(page * 50 + i) },
          updated: { label: "2026-02-01" },
          "im:rating": { label: "3" },
          title: { label: "" },
          content: { label: "" },
        })),
      },
    });
  });
  const result = await reviews("123456789", "US");
  assert.equal(page, 3);
  assert.equal(result.limited, true);
  assert.equal(result.entries.length, 150);
});
test("Store ID precedes case-insensitive bundle fallback, rank starts at one", () => {
  const listing: Listing = {
    appId: "123",
    bundle: "test.app",
    seller: null,
    name: "Test",
    average: null,
    count: null,
  };
  const fallback = { ...listing, appId: "456", bundle: "TEST.APP" };
  assert.equal(rank(listing, [fallback, listing]), 2);
  assert.equal(rank(listing, [fallback]), 1);
  assert.equal(rank(listing, []), null);
});
