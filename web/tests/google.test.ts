import test from "node:test";
import assert from "node:assert/strict";
import play from "google-play-scraper";
import { search } from "../lib/google";

// Die Bibliothek meldet null Treffer und unlesbare Seiten gleich. Ohne diese
// Prüfung würde ein Abruffehler still als „kein Rang“ gespeichert.
test("only Google's own no-results page counts as an empty search", async (t) => {
  let body = "";
  t.mock.method(
    play,
    "search",
    async (options: {
      requestOptions: {
        hooks: { afterResponse: ((r: { body: string }) => unknown)[] };
      };
    }) => {
      options.requestOptions.hooks.afterResponse[0]({ body });
      return [];
    },
  );
  const page = (field: number) => {
    const section = Array(field + 1).fill(null);
    section[field] = [["Inhalt"]];
    return (
      "<script>AF_initDataCallback({key: 'ds:4', hash: '1', data:" +
      JSON.stringify([[null, [section]]]) +
      ", sideChannel: {}});</script>"
    );
  };
  body = page(25);
  assert.deepEqual(await search("test", "DE"), []);
  for (body of ["<html>Bevor Sie fortfahren</html>", page(22), page(23)])
    await assert.rejects(search("test", "DE"), { status: 502 });
});
