import "server-only";

/**
 * Abfragen bei freien Produktdatenbanken (ohne API-Schlüssel):
 * Open Food Facts (Lebensmittel), Open Beauty Facts (Kosmetik), Open Products Facts (Sonstiges)
 * und UPCitemdb (Testzugang, begrenzte Abfragen pro Tag).
 * Optional: Websuche nach Produktbildern über die Brave Search API (BRAVE_SEARCH_API_KEY).
 */

import { norm, quantityKey, type WebImage } from "./imagescore";
export { scoreWebImage, type WebImage } from "./imagescore";

const UA = "Artikeldatenbank/1.0 (Warenwirtschaft)";

export const OFF_SOURCES = [
  { name: "Open Food Facts", url: "https://world.openfoodfacts.org", vat: 7 },
  { name: "Open Beauty Facts", url: "https://world.openbeautyfacts.org", vat: 19 },
  { name: "Open Products Facts", url: "https://world.openproductsfacts.org", vat: 19 },
] as const;

export type ProductHit = {
  source: string;
  ean: string | null;
  name: string | null;
  brand: string | null;
  quantity: string | null;
  category: string | null;
  imageUrl: string | null; // möglichst hohe Auflösung
  thumbUrl: string | null;
  suggestedVat: number | null;
};

export type ImageCandidate = {
  url: string;
  thumb: string;
  source: string;
  title: string;
  score: number;
};

async function getJson<T>(url: string, init: RequestInit = {}, timeoutMs = 7000): Promise<T | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      headers: { "User-Agent": UA, Accept: "application/json", ...(init.headers ?? {}) },
      signal: ctrl.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** OFF-Bild-URLs zeigen auf 400 px – ".full." liefert das Original in voller Auflösung. */
export function offFullImage(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.replace(/\.(\d+)\.(jpg|png|webp)$/i, ".full.$2");
}

type OffProduct = Record<string, string | undefined>;
const OFF_FIELDS = "code,product_name,product_name_de,generic_name_de,brands,quantity,image_front_url,image_url,categories";

function offToHit(p: OffProduct, src: (typeof OFF_SOURCES)[number]): ProductHit {
  const cats = (p.categories ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const img = p.image_front_url || p.image_url || null;
  return {
    source: src.name,
    ean: p.code ?? null,
    name: p.product_name_de || p.product_name || p.generic_name_de || null,
    brand: p.brands?.split(",")[0]?.trim() || null,
    quantity: p.quantity ?? null,
    category: cats.length ? cats[cats.length - 1].replace(/^\w\w:/, "") : null,
    imageUrl: offFullImage(img),
    thumbUrl: img,
    suggestedVat: src.vat,
  };
}

export async function offByEan(ean: string): Promise<ProductHit[]> {
  const results = await Promise.all(
    OFF_SOURCES.map(async (src) => {
      const j = await getJson<{ status?: number; product?: OffProduct }>(
        `${src.url}/api/v2/product/${ean}.json?fields=${OFF_FIELDS}&lc=de`,
      );
      return j?.status === 1 && j.product ? offToHit(j.product, src) : null;
    }),
  );
  return results.filter((r): r is ProductHit => !!r);
}

export async function upcItemDbByEan(ean: string): Promise<ProductHit | null> {
  const j = await getJson<{ items?: { title?: string; brand?: string; size?: string; category?: string; images?: string[] }[] }>(
    `https://api.upcitemdb.com/prod/trial/lookup?upc=${ean}`,
  );
  const it = j?.items?.[0];
  if (!it) return null;
  const img = it.images?.find((u) => /^https:\/\//.test(u)) ?? it.images?.[0] ?? null;
  return {
    source: "UPCitemdb",
    ean,
    name: it.title ?? null,
    brand: it.brand ?? null,
    quantity: it.size ?? null,
    category: it.category ?? null,
    imageUrl: img ? img.replace(/^http:\/\//, "https://") : null,
    thumbUrl: img ? img.replace(/^http:\/\//, "https://") : null,
    suggestedVat: null,
  };
}

async function offLegacySearch(src: (typeof OFF_SOURCES)[number], query: string): Promise<ProductHit[]> {
  const j = await getJson<{ products?: OffProduct[] }>(
    `${src.url}/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=12&fields=${OFF_FIELDS}&lc=de`,
    {},
    9000,
  );
  return (j?.products ?? []).map((p) => offToHit(p, src));
}

/** Neue Such-Schnittstelle von Open Food Facts (search-a-licious). */
async function offNewSearch(query: string): Promise<ProductHit[] | null> {
  type Hit = Record<string, string | string[] | undefined>;
  const j = await getJson<{ hits?: Hit[] }>(
    `https://search.openfoodfacts.org/search?q=${encodeURIComponent(query)}&page_size=12&langs=de&fields=code,product_name,product_name_de,brands,quantity,image_front_url`,
    {},
    9000,
  );
  if (!j?.hits) return null;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.replace(/^\w\w:/, "") ?? null;
  return j.hits.map((h) => ({
    source: "Open Food Facts",
    ean: first(h.code),
    name: first(h.product_name_de) || first(h.product_name),
    brand: first(h.brands)?.split(",")[0]?.trim() || null,
    quantity: first(h.quantity),
    category: null,
    imageUrl: offFullImage(first(h.image_front_url)),
    thumbUrl: first(h.image_front_url),
    suggestedVat: 7,
  }));
}

/** Freitextsuche: Lebensmittel (Open Food Facts) und Kosmetik (Open Beauty Facts). */
export async function offSearch(query: string): Promise<ProductHit[]> {
  const [food, beauty] = await Promise.all([
    offNewSearch(query).then((r) => r ?? offLegacySearch(OFF_SOURCES[0], query)),
    offLegacySearch(OFF_SOURCES[1], query),
  ]);
  return [...food, ...beauty];
}

export function webSearchProvider(): "Google" | "Brave" | null {
  if (process.env.SERPER_API_KEY) return "Google";
  if (process.env.BRAVE_SEARCH_API_KEY) return "Brave";
  return null;
}

/** Google-Bildersuche über serper.dev (SERPER_API_KEY). */
async function serperImages(query: string): Promise<WebImage[]> {
  const key = process.env.SERPER_API_KEY;
  if (!key) return [];
  const j = await getJson<{
    images?: { title?: string; imageUrl?: string; imageWidth?: number; imageHeight?: number; thumbnailUrl?: string; domain?: string; link?: string; position?: number }[];
  }>("https://google.serper.dev/images", {
    method: "POST",
    headers: { "X-API-KEY": key, "Content-Type": "application/json" },
    body: JSON.stringify({ q: query, gl: "de", hl: "de", num: 20 }),
  });
  return (j?.images ?? [])
    .filter((r) => r.imageUrl?.startsWith("https://"))
    .map((r, i) => ({
      url: r.imageUrl!,
      thumb: r.thumbnailUrl || r.imageUrl!,
      title: r.title ?? "",
      domain: r.domain ?? "",
      pageUrl: r.link ?? "",
      width: r.imageWidth ?? null,
      height: r.imageHeight ?? null,
      position: r.position ?? i + 1,
      provider: "Google",
    }));
}

/** Brave-Bildersuche (BRAVE_SEARCH_API_KEY). */
async function braveImages(query: string): Promise<WebImage[]> {
  const key = process.env.BRAVE_SEARCH_API_KEY;
  if (!key) return [];
  const j = await getJson<{
    results?: { title?: string; source?: string; url?: string; properties?: { url?: string; width?: number; height?: number }; thumbnail?: { src?: string } }[];
  }>(`https://api.search.brave.com/res/v1/images/search?q=${encodeURIComponent(query)}&count=20&country=de&search_lang=de&safesearch=strict`, {
    headers: { "X-Subscription-Token": key },
  });
  return (j?.results ?? [])
    .filter((r) => r.properties?.url?.startsWith("https://"))
    .map((r, i) => ({
      url: r.properties!.url!,
      thumb: r.thumbnail?.src ?? r.properties!.url!,
      title: r.title ?? "",
      domain: r.source ?? "",
      pageUrl: r.url ?? "",
      width: r.properties?.width ?? null,
      height: r.properties?.height ?? null,
      position: i + 1,
      provider: "Brave",
    }));
}

/** Websuche nach Produktbildern – Google (Serper) bevorzugt, sonst Brave, sonst nichts. */
export async function webImageSearch(query: string): Promise<WebImage[]> {
  if (process.env.SERPER_API_KEY) return serperImages(query);
  if (process.env.BRAVE_SEARCH_API_KEY) return braveImages(query);
  return [];
}

// ---------- Bewertung von Datenbank-Treffern ----------

export function scoreHit(hit: ProductHit, want: { name: string; brand: string; quantity: string }) {
  let score = 0;
  const hn = norm(hit.name);
  const hb = norm(hit.brand);
  const wb = norm(want.brand);
  const tokens = norm(want.name).split(" ").filter((t) => t.length > 1);
  if (wb && hb && (hb.includes(wb) || wb.includes(hb))) score += 40;
  else if (wb) score -= 15;
  if (tokens.length) {
    const hits = tokens.filter((t) => hn.includes(t) || hb.includes(t)).length;
    score += Math.round((hits / tokens.length) * 40);
  }
  const wq = quantityKey(want.quantity);
  const hq = quantityKey(hit.quantity);
  if (wq && hq) score += wq === hq ? 20 : -10;
  return score;
}
