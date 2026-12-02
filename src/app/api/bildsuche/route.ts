import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { cleanEan } from "@/lib/ean";
import {
  offByEan,
  offSearch,
  scoreHit,
  upcItemDbByEan,
  webImageSearch,
  type ImageCandidate,
} from "@/lib/productsources";

/**
 * Sucht Produktbilder: erst per EAN, sonst per Name + Marke (+ Menge).
 * GET /api/bildsuche?ean=...&name=...&brand=...&menge=...
 */
export async function GET(req: Request) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const ean = cleanEan(sp.get("ean") ?? "");
  const name = (sp.get("name") ?? "").trim().slice(0, 120);
  const brand = (sp.get("brand") ?? "").trim().slice(0, 60);
  const menge = (sp.get("menge") ?? "").trim().slice(0, 30);

  const candidates: ImageCandidate[] = [];
  const seen = new Set<string>();
  const push = (c: ImageCandidate) => {
    if (!c.url || seen.has(c.url)) return;
    seen.add(c.url);
    candidates.push(c);
  };

  // 1) Per EAN – exakte Treffer haben Vorrang
  if (/^\d{8,14}$/.test(ean)) {
    const [off, upc] = await Promise.all([offByEan(ean), upcItemDbByEan(ean)]);
    for (const h of off) if (h.imageUrl) push({ url: h.imageUrl, thumb: h.thumbUrl ?? h.imageUrl, source: h.source, title: [h.brand, h.name].filter(Boolean).join(" "), score: 100 });
    if (upc?.imageUrl) push({ url: upc.imageUrl, thumb: upc.thumbUrl ?? upc.imageUrl, source: upc.source, title: [upc.brand, upc.name].filter(Boolean).join(" "), score: 90 });
    if (!candidates.length) for (const c of await webImageSearch(ean)) push({ ...c, score: c.score + 20 });
  }

  // 2) Per Name + Marke (+ Menge). Die Suche verknüpft alle Wörter mit UND – daher
  //    stufenweise von genau nach grob suchen; die Menge fließt in die Bewertung ein.
  if (candidates.length < 3 && name.length >= 2) {
    const simpleName = name.replace(/[\d.,%]+/g, " ").replace(/\s+/g, " ").trim();
    const variants = [...new Set([
      [brand, name, menge].filter(Boolean).join(" "),
      [brand, name].filter(Boolean).join(" "),
      [brand, simpleName].filter(Boolean).join(" "),
      brand ? "" : simpleName,
    ].filter((q) => q.length >= 3))];
    const web = webImageSearch([brand, name, menge].filter(Boolean).join(" "));
    const want = { name, brand, quantity: menge };
    for (const query of variants) {
      const good = (await offSearch(query))
        .filter((h) => h.imageUrl)
        .map((h) => ({ h, score: scoreHit(h, want) }))
        .filter((x) => x.score >= 35)
        .sort((a, b) => b.score - a.score);
      good.slice(0, 8).forEach(({ h, score }) =>
        push({ url: h.imageUrl!, thumb: h.thumbUrl ?? h.imageUrl!, source: h.source, title: [h.brand, h.name, h.quantity].filter(Boolean).join(" · "), score }),
      );
      if (candidates.length >= 3) break;
    }
    (await web).forEach(push);
  }

  candidates.sort((a, b) => b.score - a.score);
  return NextResponse.json({ candidates: candidates.slice(0, 12), webSearch: !!process.env.BRAVE_SEARCH_API_KEY });
}
