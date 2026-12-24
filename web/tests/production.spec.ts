import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtempSync, cpSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { createServer } from "node:net";
import { track, addKeywords } from "../lib/store";
import { run } from "../lib/db";

const appId = "123456789";
const live = !!process.env.LIVE_SEARCH;
const proof = process.env.PROOF_DIR;
const desktop = { width: 1440, height: 900 },
  mobile = { width: 390, height: 844 };
const routes = [
  ["/", "Keyword-Ränge"],
  ["/keywords", "Keywords CSV"],
  ["/bewertungen", "Bewertungsverlauf"],
  ["/quellen", "Search Console"],
];
async function port() {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Port fehlt");
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return address.port;
}
async function inspect(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
}
test("production access, filled dashboard, responsive navigation and exports", async ({
  browser,
  request,
}) => {
  test.setTimeout(180000);
  const data = mkdtempSync(tmpdir() + "/vibeaso-web-");
  process.env.VIBEASO_DATA_DIR = data;
  if (!live) {
    const { id } = track(
      {
        appId,
        name: "Test App",
        seller: null,
        bundle: "example.test",
        count: 10,
        average: 4.5,
      },
      "DE",
    );
    addKeywords(id, ["test"]);
    run(
      "INSERT INTO snapshots(keyword,at,rank,results) VALUES(1,?,1,?)",
      "2026-01-01T10:00:00Z",
      JSON.stringify([{ appId, name: "Test App" }]),
    );
    run(
      "INSERT INTO reviews VALUES(?,?,?,?,?,?)",
      id,
      "1",
      "2026-01-01T10:00:00Z",
      4,
      "Titel",
      "Text",
    );
  }
  cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
  const p = await port(),
    origin = "http://localhost:" + p,
    password = randomUUID();
  const server = spawn(process.execPath, [".next/standalone/server.js"], {
    env: {
      ...process.env,
      PORT: String(p),
      HOSTNAME: "127.0.0.1",
      VIBEASO_ORIGIN: origin,
      VIBEASO_PASSWORD: password,
      NEXT_TELEMETRY_DISABLED: "1",
    },
    stdio: "ignore",
  });
  try {
    await expect
      .poll(async () =>
        request
          .get(origin + "/healthz")
          .then((r) => r.status())
          .catch(() => 0),
      )
      .toBe(200);
    const loginPage = await browser.newPage({ baseURL: origin });
    await loginPage.goto("/login");
    await loginPage.getByLabel("Passwort").fill(password);
    await loginPage.getByRole("button", { name: "Anmelden" }).click();
    await loginPage.waitForURL(origin + "/");
    await expect(
      loginPage.getByRole("button", { name: "Abmelden" }),
    ).toBeVisible();
    await loginPage.close();
    for (const [route] of routes) {
      const response = await request.get(origin + route, { maxRedirects: 0 });
      expect(response.status()).toBe(307);
      expect(response.headers().location).toBe("/login");
    }
    for (const path of [
      "apps",
      "dashboard?id=1",
      "export?id=1&kind=keywords",
      "competitors?id=1",
    ])
      expect((await request.get(origin + "/api/" + path)).status()).toBe(401);
    for (const path of [
      "metrics/import",
      "apps",
      "keywords",
      "schedule",
      "refresh",
      "search",
    ])
      expect((await request.post(origin + "/api/" + path)).status()).toBe(401);
    expect(
      (
        await request.post(origin + "/api/login", { data: { password: "" } })
      ).status(),
    ).toBe(403);
    const headers = { origin, "X-VibeASO": "1" };
    const login = await request.post(origin + "/api/login", {
      headers,
      data: { password },
    });
    expect(login.status()).toBe(200);
    const cookie = login.headers()["set-cookie"] ?? "";
    for (const attr of ["Secure", "HttpOnly", "SameSite=strict", "Path=/"])
      expect(cookie.includes(attr)).toBe(true);
    for (const h of [
      { origin },
      { ...headers, origin: "https://example.invalid" },
    ])
      expect(
        (
          await request.post(origin + "/api/refresh", {
            headers: h,
            data: { id: 1 },
          })
        ).status(),
      ).toBe(403);
    expect(
      (
        await request.post(origin + "/api/metrics/import", {
          headers,
          data: { version: 1, account: "invalid" },
        })
      ).status(),
    ).toBe(400);
    expect(
      (
        await request.post(origin + "/api/metrics/import", {
          headers,
          data: { rows: ["x".repeat(1048576)] },
        })
      ).status(),
    ).toBe(413);
    if (!live) {
      for (const source of ["ga4-app", "ga4-web", "gsc"]) {
        const fields =
          source === "gsc"
            ? { clicks: 4, impressions: 32, position: 1.75 }
            : { activeUsers: 12, sessions: 15 };
        const resp = await request.post(origin + "/api/metrics/import", {
          headers,
          data: {
            version: 1,
            appId,
            source,
            rows: [{ date: "2026-01-01", ...fields }],
          },
        });
        expect(resp.status()).toBe(200);
      }
    }
    if (proof) mkdirSync(proof, { recursive: true });
    const context = await browser.newContext({
      baseURL: origin,
      storageState: await request.storageState(),
      viewport: desktop,
      locale: "de-DE",
      ...(proof ? { recordVideo: { dir: proof, size: desktop } } : {}),
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.name));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.type());
    });
    page.on("response", (r) => {
      if (r.status() >= 400)
        errors.push(new URL(r.url()).pathname + " " + r.status());
    });
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const shot = async (name: string) => {
      await inspect(page);
      if (proof) {
        await page.waitForTimeout(650);
        await page.screenshot({ path: proof + "/" + name + ".png" });
      }
    };
    await page.goto("/");
    if (live) {
      await shot("start");
      await button("App hinzufügen").click();
      await page.getByLabel("App-Name oder ID").fill(process.env.LIVE_SEARCH!);
      await button("Suchen").click();
      const first = page
        .getByRole("dialog")
        .getByRole("button", {
          name: new RegExp(process.env.LIVE_SEARCH!, "i"),
        })
        .first();
      await first.waitFor({ timeout: 25000 });
      await shot("suche");
      await first.click();
      await button("Keywords hinzufügen").click();
      await page
        .locator("textarea")
        .fill(process.env.LIVE_TERMS || process.env.LIVE_SEARCH!);
      await shot("keyword-drawer");
      await button("Speichern").click();
      await expect(page.getByText("Offen").first()).toBeVisible();
      await button("Keywords hinzufügen").click();
      await page.locator("input[type=file]").setInputFiles({
        name: "keywords.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("Keyword,Country\nlexikon,DE\nwörterbuch,DE"),
      });
      await button("Speichern").click();
      await expect(
        page.getByRole("button", { name: "wörterbuch" }),
      ).toBeVisible();
      await button("Aktualisieren").click();
      await expect(
        page.getByText("Letzter Abruf", { exact: false }),
      ).toBeVisible({ timeout: 100000 });
      await expect(page.getByText("Rangverteilung")).toBeVisible();
      await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
    }
    const currentId = await page.getByRole("heading", { level: 1 }).innerText();
    const currentAppId = (
      await page
        .getByText(/· ID \d+/)
        .first()
        .innerText()
    ).match(/ID (\d+)/)![1];
    if (live) {
      const selector = page.getByLabel("App und Land");
      const selected = await selector.inputValue();
      await button("App hinzufügen").click();
      await page.getByRole("dialog").getByLabel("Land").selectOption("AT");
      await page.getByLabel("App-Name oder ID").fill(currentAppId);
      await button("Suchen").click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: new RegExp(currentAppId) })
        .click({ timeout: 25000 });
      await expect(page.getByText(/Österreich · ID/)).toBeVisible();
      await shot("land");
      await selector.selectOption(selected);
      await expect(page.getByText(/Deutschland · ID/)).toBeVisible();
    }
    const toggle = page.getByRole("switch");
    await toggle.click();
    await expect(toggle).toBeChecked();
    await page.reload();
    await expect(toggle).toBeChecked();
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await page.getByRole("link", { name: "Quellen", exact: true }).click();
    await button("JSON importieren").click();
    await page.getByLabel("JSON-Datei").setInputFiles({
      name: "metrics.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          version: 1,
          appId: currentAppId,
          source: "ga4-app",
          rows: [{ date: "2026-01-01", activeUsers: 12, sessions: 15 }],
        }),
      ),
    });
    await shot("quellen-import");
    await button("Import starten").click();
    await expect(page.getByText(/1 Tageswert geprüft/)).toBeVisible();
    await expect(page.getByText(/1 Tag mit Daten/).first()).toBeVisible();
    if (live) {
      await button("Aktualisieren").click();
      await expect(button("Läuft …")).toBeVisible();
      await expect(button("Aktualisieren")).toBeEnabled({ timeout: 100000 });
      await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
    }
    for (const viewport of [desktop, mobile]) {
      await page.setViewportSize(viewport);
      for (const [route, text] of routes) {
        const response = await page.goto(route + "?id=1");
        expect(response?.status()).toBe(200);
        expect(response?.headers()["cache-control"]).toContain("no-store");
        await expect(
          page.getByRole("heading", { name: currentId, level: 1, exact: true }),
        ).toBeVisible();
        await expect(page.getByText(text, { exact: true })).toBeVisible();
        if (route === "/quellen" && !live)
          await expect(page.getByText("1,75")).toBeVisible();
        await shot((route.slice(1) || "uebersicht") + "-" + viewport.width);
        if (route === "/keywords") {
          await page.locator("tbody button").first().click();
          if (live)
            await expect(
              page
                .getByRole("dialog")
                .getByRole("button", { name: /Ergebnisse/ }),
            ).toHaveCount(2);
          await page
            .getByRole("dialog")
            .getByRole("button", { name: /Ergebnisse/ })
            .first()
            .click();
          await expect(
            page.getByText("Suchergebnisse", { exact: true }),
          ).toBeVisible();
          await shot("wettbewerber-" + viewport.width);
          await button("Schließen").click();
          const filter = page.getByLabel("Keywords filtern");
          await filter.fill("unmatched-query-for-test");
          await expect(page.getByText("Kein passendes Keyword.")).toBeVisible();
          await filter.clear();
        }
        if (viewport === desktop)
          for (const link of await page
            .getByRole("link", { name: / CSV$/ })
            .all()) {
            const download = page.waitForEvent("download");
            await link.click();
            expect(await (await download).failure()).toBeNull();
          }
      }
    }
    await button("Navigation").click();
    await page.getByRole("link", { name: "Übersicht" }).click();
    await expect(page.getByText("Keyword-Ränge")).toBeVisible();
    await button("Farbschema wechseln").click();
    await shot("dunkel-390");
    await button("Navigation").click();
    await button("Abmelden").click();
    await page.waitForURL("**/login");
    await shot("abgemeldet");
    expect(
      (await request.get(origin + "/api/export?id=1&kind=keywords")).status(),
    ).toBe(401);
    expect(errors).toEqual([]);
    await context.close();
    if (proof) {
      await page.video()?.saveAs(proof + "/ablauf.webm");
      await page.video()?.delete();
    }
  } finally {
    server.kill();
    rmSync(data, { recursive: true, force: true });
  }
});
