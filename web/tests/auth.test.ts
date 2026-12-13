import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { login, logout, authorized, settings, ensureOrigin } from "../lib/auth";

test("fail closed, strict origin, session revocation, only failed logins consume budget", (t) => {
  const dir = mkdtempSync(tmpdir() + "/vibeaso-");
  process.env.VIBEASO_DATA_DIR = dir;
  t.after(() => rmSync(dir, { recursive: true }));
  delete process.env.VIBEASO_PASSWORD;
  assert.equal(settings(), undefined);
  const password = randomUUID();
  process.env.VIBEASO_PASSWORD = password;
  process.env.VIBEASO_ORIGIN = "http://example.org";
  assert.equal(settings(), undefined);
  process.env.VIBEASO_ORIGIN = "https://example.org";
  const headers = new Headers({
    "content-type": "application/json",
    origin: "https://example.org",
  });
  assert.throws(() => ensureOrigin(headers));
  headers.set("x-vibeaso", "1");
  ensureOrigin(headers);
  headers.set("origin", "https://example.org.evil.test");
  assert.throws(() => ensureOrigin(headers));
  for (let i = 0; i < 12; i++) {
    const token = login(password);
    assert.equal(authorized(token), true);
    logout(token);
    assert.equal(authorized(token), false);
  }
  const token = login(password);
  process.env.VIBEASO_PASSWORD = randomUUID();
  assert.equal(authorized(token), false);
  process.env.VIBEASO_PASSWORD = password;
  for (let i = 0; i < 10; i++) assert.throws(() => login(""), { status: 401 });
  assert.throws(() => login(password), { status: 429 });
  assert.ok(login(password, Date.now() + 301000));
});
