import { z } from "zod";
import play from "google-play-scraper";
import { Problem } from "./db";
import type { Listing } from "./apple";

const result = z
  .object({
    appId: z.string().min(1),
    title: z.string().min(1),
    developer: z.string().nullish(),
    score: z.number().min(0).max(5).nullish(),
    ratings: z.int().nonnegative().nullish(),
  })
  .transform((x): Listing => ({
    appId: x.appId,
    name: x.title,
    seller: x.developer ?? null,
    bundle: x.appId,
    average: x.score || null,
    count: x.ratings ?? null,
  }));
const details = z.object({ available: z.boolean() }).and(result);
const missing = () => new Problem("App in diesem Land nicht gefunden.", 404);
const feed = z.object({
  data: z.array(
    z
      .object({
        id: z.string().min(1),
        date: z.iso.datetime(),
        score: z.int().min(1).max(5),
        text: z.string().nullish(),
      })
      .transform((r) => ({
        reviewId: r.id,
        at: r.date,
        stars: r.score,
        title: "",
        content: r.text ?? "",
      })),
  ),
  nextPaginationToken: z.string().nullish(),
});
function locale(country: string) {
  const { language } = new Intl.Locale("und-" + country).maximize();
  // Ohne Region antwortet Google Play auch in Taiwan und Hongkong in Kurzzeichen.
  return { country, lang: language === "zh" ? "zh-" + country : language };
}
/**
 * Die Bibliothek liefert auch bei unlesbaren Seiten eine leere Liste.
 * `confirmed` prüft deshalb die letzte Antwort, bevor „leer“ als Ergebnis gilt.
 */
async function read<T>(
  schema: z.ZodType<T>,
  request: (requestOptions: object) => Promise<unknown>,
  confirmed: (value: T, body: string) => boolean = () => true,
) {
  let body = "",
    pages = 0;
  try {
    const value = schema.parse(
      await request({
        timeout: 20000,
        retry: 0,
        hooks: {
          afterResponse: [
            (response: { body: string }) => {
              // Fünf Seiten zu je 20 s bleiben unter der zweiminütigen Auftragssperre.
              if (++pages > 5) throw new Error();
              body = response.body;
              return response;
            },
          ],
        },
      }),
    );
    if (!confirmed(value, body)) throw new Error();
    return value;
  } catch (e) {
    if (e instanceof Error && "status" in e && e.status === 404)
      throw missing();
    throw new Problem(
      "Google Play liefert derzeit keine gültige Antwort. Bitte später erneut versuchen.",
      502,
    );
  }
}
/** Google Play zeigt bei null Treffern statt der Liste einen Hinweis in Feld 25. */
function noResults(body: string) {
  const data = body.match(
    /AF_initDataCallback\(\{key: 'ds:4'[\s\S]*?data:([\s\S]*?), sideChannel: \{\}\}\);<\//,
  )?.[1];
  const sections: unknown = data && JSON.parse(data)?.[0]?.[1];
  return (
    Array.isArray(sections) &&
    sections.some((s) => s?.[25]) &&
    !sections.some((s) => s?.[22] || s?.[23])
  );
}
export function search(term: string, country: string, limit = 100) {
  return read(
    z.array(result),
    (requestOptions) =>
      play.search({ term, num: limit, ...locale(country), requestOptions }),
    (items, body) => items.length > 0 || noResults(body),
  );
}
export async function lookup(id: string, country: string): Promise<Listing> {
  const { available, ...listing } = await read(details, (requestOptions) => {
    const options = { appId: id, ...locale(country), requestOptions };
    return play.app(options);
  });
  if (!available) throw missing();
  return listing;
}
export async function reviews(id: string, country: string) {
  const { data, nextPaginationToken } = await read(
    feed,
    (requestOptions) => {
      const options = {
        appId: id,
        ...locale(country),
        // Die Bibliothek sortiert ohne weitere Angabe nach den neuesten.
        num: 150,
        requestOptions,
      };
      return play.reviews(options);
    },
    // Eine Fehlerantwort enthält null statt eines Datenblocks.
    ({ data }, body) => data.length > 0 || body.includes('"oCPfdb","'),
  );
  return { entries: data, limited: !!nextPaginationToken };
}
