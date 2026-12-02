import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { cleanEan } from "@/lib/ean";
import {
  offByEan,
  offSearch,
  scoreHit,
  scoreWebImage,
  upcItemDbByEan,
  webImageSearch,
  webSearchProvider,
  type ImageCandidate,
} from "@/lib/productsources";

/**
 * Sucht Produktbilder und sortiert sie nach Passgenauigkeit:
 * 1. Produktdatenbanken per EAN (exakter Treffer)
 * 2. Websuche (Google über Serper bzw. Brave) per EAN und per Marke + Name + Menge
 * 3. Produktdatenbanken per Marke + Name
 * GET /api/bildsuche?ean=...&name=...&brand=...&menge=...
 */
export async function GET(req: Request) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const ean = cleanEan(sp.get("ean") ?? "");
  const name = (sp.get("name") ?? "").trim().slice(0, 120);
  const brand = (sp.get("brand") ?? "").trim().slice(0, 60);
  const menge = (sp.get("menge") ?? "").trim().slice(0, 30);
  const hasEan = /^\d{8,14}$/.test(ean);
  const want = { ean: hasEan ? ean : "", name, brand, quantity: menge };
  const provider = webSearchProvider();

  const byUrl = new Map<string, ImageCandidate>();
  const push = (c: ImageCandidate) => {
    const old = byUrl.get(c.url);
    if (!old || old.score < c.score) byUrl.set(c.url, c);
  };

  const fullQuery = [brand, name, menge].filter(Boolean).join(" ");
  const tasks: Promise<void>[] = [];

  // 1) Produktdatenbanken per EAN
  if (hasEan) {
    tasks.push(
      Promise.all([offByEan(ean), upcItemDbByEan(ean)]).then(([off, upc]) => {
        for (const h of [...off, ...(upc ? [upc] : [])]) {
          if (!h.imageUrl) continue;
          push({ url: h.imageUrl, thumb: h.thumbUrl ?? h.imageUrl, source: h.source, title: [h.brand, h.name, h.quantity].filter(Boolean).join(" · "), score: 120 });
        }
      }),
    );
  }

  // 2) Websuche per EAN und per Marke + Name + Menge
  if (provider) {
    const queries = [...new Set([hasEan ? ean : "", name.length >= 2 ? fullQuery : ""].filter(Boolean))];
    for (const q of queries) {
      tasks.push(
        webImageSearch(q).then((imgs) => {
          for (const img of imgs) {
            push({
              url: img.url,
              thumb: img.thumb,
              source: `${img.provider}: ${img.domain || "Web"}`,
              title: img.title,
              score: scoreWebImage(img, want) + (q === ean ? 10 : 0),
            });
          }
        }),
      );
    }
  }

  // 3) Produktdatenbanken per Name (stufenweise, weil die Suche alle Wörter mit UND verknüpft)
  if (name.length >= 2) {
    tasks.push(
      (async () => {
        const simpleName = name.replace(/[\d.,%]+/g, " ").replace(/\s+/g, " ").trim();
        const variants = [...new Set([fullQuery, [brand, name].filter(Boolean).join(" "), [brand, simpleName].filter(Boolean).join(" ")].filter((q) => q.length >= 3))];
        let found = 0;
        for (const query of variants) {
          for (const h of await offSearch(query)) {
            if (!h.imageUrl) continue;
            const score = scoreHit(h, { name, brand, quantity: menge });
            if (score < 35) continue;
            push({ url: h.imageUrl, thumb: h.thumbUrl ?? h.imageUrl, source: h.source, title: [h.brand, h.name, h.quantity].filter(Boolean).join(" · "), score });
            found++;
          }
          if (found >= 3) break;
        }
      })(),
    );
  }

  await Promise.all(tasks);
  const candidates = [...byUrl.values()].sort((a, b) => b.score - a.score).slice(0, 16);
  return NextResponse.json({ candidates, webSearch: provider });
}
