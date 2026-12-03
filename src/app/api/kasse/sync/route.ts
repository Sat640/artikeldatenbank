import { NextResponse } from "next/server";
import { bearerToken, kasseImageUrl, keysMatch, MIN_KEY_LENGTH } from "@/lib/apikey";
import { articleImageUrls, listSellableArticles } from "@/lib/kassequeries";
import { getSettings } from "@/lib/settings";

/**
 * Artikel für die Windows-Testkasse (kasse-app/).
 * Kein Login-Cookie, stattdessen geheimer Schlüssel: "Authorization: Bearer <KASSE_API_KEY>".
 * Liefert nur aktive Artikel mit Verkaufspreis und ist rein lesend (die Kasse schreibt nichts zurück).
 */

export const dynamic = "force-dynamic";

// Die Windows-Kasse ruft die Route aus ihrer WebView auf (eigener Origin) – ohne Cookies, daher ist * unbedenklich.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization",
  "Access-Control-Max-Age": "86400",
};

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { ...CORS, "Cache-Control": "no-store" } });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function GET(req: Request) {
  const expected = process.env.KASSE_API_KEY?.trim();
  if (!expected || expected.length < MIN_KEY_LENGTH) {
    return json({ error: `KASSE_API_KEY ist auf dem Server nicht gesetzt (mind. ${MIN_KEY_LENGTH} Zeichen).` }, 503);
  }
  if (!keysMatch(bearerToken(req.headers.get("authorization")), expected)) {
    // kleine Verzögerung gegen Ausprobieren
    await new Promise((r) => setTimeout(r, 500));
    return json({ error: "Ungültiger Schlüssel." }, 401);
  }
  const [articles, settings, imageUrls] = await Promise.all([listSellableArticles(), getSettings(), articleImageUrls()]);
  return json({
    generatedAt: new Date().toISOString(),
    shopName: settings.shopName || null,
    count: articles.length,
    // Beträge in Euro
    articles: articles.map((a) => ({
      id: a.id,
      ean: a.ean,
      name: a.name,
      brand: a.brand,
      price: a.price / 100,
      deposit: a.deposit / 100,
      vatRate: a.vatRate,
      // Foto für die Suche in der Kasse (eigene Bilder: relative, signierte Adresse)
      image: kasseImageUrl(imageUrls.get(a.id), expected),
      active: true,
    })),
  });
}
