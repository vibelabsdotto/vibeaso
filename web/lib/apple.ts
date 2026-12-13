import { z } from "zod";
import { Problem } from "./db";
const result = z
  .object({
    trackId: z.int().positive(),
    trackName: z.string().min(1),
    sellerName: z.string().nullish(),
    bundleId: z.string().nullish(),
    userRatingCount: z.int().nonnegative().nullish(),
    averageUserRating: z.number().min(0).max(5).nullish(),
  })
  .transform((x) => ({
    appId: String(x.trackId),
    name: x.trackName,
    seller: x.sellerName ?? null,
    bundle: x.bundleId ?? null,
    average: x.averageUserRating || null,
    count: x.userRatingCount ?? null,
  }));
export type Listing = z.infer<typeof result>;
const label = z.object({ label: z.string() });
const review = z.object({
  id: label,
  updated: label,
  "im:rating": label,
  title: label,
  content: label,
});
const feed = z.object({
  feed: z.object({ entry: z.union([review, z.array(review)]).optional() }),
});
const searchResults = z.object({ results: z.array(result) });
async function read<T>(
  path: string,
  params: Record<string, string>,
  schema: z.ZodType<T>,
) {
  const url = new URL(path, "https://itunes.apple.com");
  if (Object.keys(params).length)
    url.search = new URLSearchParams(params).toString();
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error();
    return schema.parse(await response.json());
  } catch {
    throw new Problem(
      "Apple liefert derzeit keine gültige Antwort. Bitte später erneut versuchen.",
      502,
    );
  }
}
export async function search(term: string, country: string, limit = 100) {
  return (
    await read(
      "/search",
      { term, country, entity: "software", limit: String(limit) },
      searchResults,
    )
  ).results.slice(0, limit);
}
export async function lookup(id: string, country: string) {
  const listing = (
    await read("/lookup", { id, country, entity: "software" }, searchResults)
  ).results.find((item) => item.appId === id);
  if (!listing || !listing.bundle)
    throw new Problem("App in diesem Land nicht gefunden.", 404);
  return listing;
}
export function rank(app: Pick<Listing, "appId" | "bundle">, items: Listing[]) {
  let index = items.findIndex((i) => i.appId === app.appId);
  const bundle = app.bundle?.trim().toLowerCase();
  if (index < 0 && bundle)
    index = items.findIndex((i) => i.bundle?.toLowerCase() === bundle);
  return index < 0 ? null : index + 1;
}
export async function reviews(id: string, country: string) {
  const entries = new Map<
    string,
    {
      reviewId: string;
      at: string;
      stars: number;
      title: string;
      content: string;
    }
  >();
  for (let page = 1; page <= 3; page++) {
    const {
      feed: { entry },
    } = await read(
      "/" +
        country.toLowerCase() +
        "/rss/customerreviews/page=" +
        page +
        "/id=" +
        id +
        "/sortby=mostrecent/json",
      {},
      feed,
    );
    const items = Array.isArray(entry) ? entry : entry ? [entry] : [];
    const before = entries.size;
    for (const r of items) {
      const at = Date.parse(r.updated.label),
        stars = Number(r["im:rating"].label);
      if (
        !r.id.label ||
        !Number.isFinite(at) ||
        !Number.isInteger(stars) ||
        stars < 1 ||
        stars > 5
      )
        continue;
      entries.set(r.id.label, {
        reviewId: r.id.label,
        at: new Date(at).toISOString(),
        stars,
        title: r.title.label,
        content: r.content.label,
      });
    }
    if (items.length < 50)
      return { entries: [...entries.values()], limited: false };
    if (entries.size === before) break;
  }
  return { entries: [...entries.values()], limited: true };
}
