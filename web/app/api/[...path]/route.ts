import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  authorized,
  cookieName,
  ensureOrigin,
  lifetime,
  login,
  logout,
  settings,
} from "@/lib/auth";
import { appId, importMetrics, words } from "@/lib/imports";
import { provider, providers } from "@/lib/provider";
import { schedule } from "@/lib/refresh";
import { Problem, run } from "@/lib/db";
import {
  addKeywords,
  competitors,
  dashboard,
  download,
  listApps,
  scope,
  track,
} from "@/lib/store";
import { storeOf } from "@/lib/utils";
import countries from "@/lib/countries.json";

const country = z.string().refine((c) => countries.includes(c));
const id = z.int().positive();
const cookie = {
  httpOnly: true,
  secure: true,
  sameSite: "strict",
  path: "/",
} as const;
const headers = { "Cache-Control": "private, no-store" };
const json = (value: unknown, status = 200) =>
  NextResponse.json(value, { status, headers });
async function read(request: NextRequest) {
  const reader = request.body?.getReader();
  if (!reader) throw new Problem("JSON fehlt.");
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > 1048576) {
      await reader.cancel();
      throw new Problem("Maximal 1 MiB pro Datei.", 413);
    }
    chunks.push(chunk.value);
  }
  try {
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)),
    ) as unknown;
  } catch {
    throw new Problem("Ungültiges JSON.");
  }
}
async function handle(
  request: NextRequest,
  ctx: RouteContext<"/api/[...path]">,
) {
  try {
    const path = (await ctx.params).path.join("/");
    const post = request.method === "POST";
    if (!settings()) throw new Problem("Zugang ist nicht konfiguriert.", 503);
    const token = request.cookies.get(cookieName)?.value;
    if (post && path === "login") {
      ensureOrigin(request.headers);
      const { password } = z
        .strictObject({ password: z.string().max(4096) })
        .parse(await read(request));
      const response = json({ ok: true });
      response.cookies.set(cookieName, login(password), {
        ...cookie,
        maxAge: lifetime,
      });
      return response;
    }
    if (!token || !authorized(token))
      throw new Problem("Bitte erneut anmelden.", 401);
    if (!post) {
      const query = request.nextUrl.searchParams;
      if (path === "apps") return json(listApps());
      if (path === "dashboard")
        return json(dashboard(id.parse(Number(query.get("id")))));
      if (path === "competitors")
        return json(competitors(id.parse(Number(query.get("id")))));
      if (path === "export") {
        const kind = z
          .enum(["keywords", "history", "ratings"])
          .parse(query.get("kind"));
        const app = scope(id.parse(Number(query.get("id"))));
        return new Response(download(app, kind), {
          headers: {
            ...headers,
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition":
              'attachment; filename="vibeaso-' +
              kind +
              "-" +
              app.country +
              '.csv"',
          },
        });
      }
      throw new Problem("Unbekannte Route.", 404);
    }
    ensureOrigin(request.headers);
    const body = await read(request);
    if (path === "logout") {
      logout(token);
      const response = json({ ok: true });
      response.cookies.set(cookieName, "", { ...cookie, maxAge: 0 });
      return response;
    }
    if (path === "metrics/import") return json(importMetrics(body));
    if (path === "search") {
      const q = z
        .strictObject({
          term: z.string().trim().min(1).max(100),
          country,
          store: z.enum(["apple", "google"]).default("apple"),
        })
        .parse(body);
      const { lookup, search } = providers[q.store];
      if (appId.safeParse(q.term).success && storeOf(q.term) === q.store)
        try {
          return json([await lookup(q.term, q.country)]);
        } catch (e) {
          // Namen wie „booking.com“ sehen aus wie Paketnamen.
          if (
            q.store === "apple" ||
            !(e instanceof Problem) ||
            e.status !== 404
          )
            throw e;
        }
      return json(await search(q.term, q.country, 12));
    }
    if (path === "apps") {
      const q = z.strictObject({ appId, country }).parse(body);
      return json(
        track(await provider(q.appId).lookup(q.appId, q.country), q.country),
      );
    }
    const app = scope(z.object({ id }).parse(body).id);
    if (path === "keywords") {
      const q = z
        .strictObject({ id, body: z.string(), csv: z.boolean() })
        .parse(body);
      return json(addKeywords(app.id, words(q.body, q.csv, app)));
    }
    if (path === "keywords/remove") {
      const q = z.strictObject({ id, keyword: id }).parse(body);
      run("DELETE FROM keywords WHERE scope=? AND id=?", app.id, q.keyword);
    } else if (path === "schedule") {
      schedule(
        app.id,
        z.strictObject({ id, enabled: z.boolean() }).parse(body).enabled,
      );
    } else if (path === "refresh") {
      run("UPDATE apps SET queued=1 WHERE id=? AND lease=0", app.id);
    } else throw new Problem("Unbekannte Route.", 404);
    return json({ ok: true });
  } catch (e) {
    if (e instanceof Problem) return json({ error: e.message }, e.status);
    if (e instanceof z.ZodError)
      return json(
        {
          error:
            "Ungültige Eingabe. Bitte Felder, Datentypen und Format prüfen.",
        },
        400,
      );
    return json({ error: "Anfrage konnte nicht verarbeitet werden." }, 500);
  }
}
export { handle as GET, handle as POST };
