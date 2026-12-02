/** Bewertung von Bildtreffern – reine Funktionen, auch in Tests nutzbar. */

export type WebImage = {
  url: string;
  thumb: string;
  title: string;
  domain: string;
  pageUrl: string;
  width: number | null;
  height: number | null;
  position: number;
  provider: string;
};

// ---------- Bewertung, wie gut ein Treffer zur Eingabe passt ----------

export function norm(s: string | null | undefined) {
  return (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function quantityKey(s: string | null | undefined) {
  const m = /(\d+(?:[.,]\d+)?)\s*(kg|g|ml|cl|l)\b/i.exec(s ?? "");
  if (!m) return null;
  let n = Number(m[1].replace(",", "."));
  const u = m[2].toLowerCase();
  if (u === "kg" || u === "l") n *= 1000;
  if (u === "cl") n *= 10;
  return Math.round(n);
}

/** Bewertet ein Websuch-Bild anhand von EAN, Marke, Name und Menge. */
export function scoreWebImage(img: WebImage, want: { ean: string; name: string; brand: string; quantity: string }) {
  const text = norm(`${img.title} ${img.pageUrl} ${img.domain}`);
  let score = 30 - Math.min(img.position, 20); // Google-Reihenfolge als Grundlage
  if (want.ean && `${img.title} ${img.pageUrl}`.includes(want.ean)) score += 30;
  const wb = norm(want.brand);
  if (wb) score += text.includes(wb) ? 35 : -10;
  const tokens = norm(want.name).split(" ").filter((t) => t.length > 1 && t !== wb);
  if (tokens.length) score += Math.round((tokens.filter((t) => text.includes(t)).length / tokens.length) * 35);
  const wq = quantityKey(want.quantity);
  if (wq) {
    const tq = quantityKey(img.title) ?? quantityKey(img.pageUrl.replace(/[-_]/g, " "));
    if (tq) score += tq === wq ? 20 : -15;
  }
  // brauchbare Bilder: nicht winzig, nicht extrem breit/hoch (Banner)
  if (img.width && img.height) {
    if (Math.max(img.width, img.height) < 250) score -= 25;
    const ratio = img.width / img.height;
    if (ratio > 2.2 || ratio < 0.3) score -= 20;
  }
  if (/pinterest|facebook|instagram|youtube|tiktok|reddit/.test(img.domain)) score -= 20;
  return score;
}

