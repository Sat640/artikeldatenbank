import { NextResponse } from "next/server";
import { and, asc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { articles, brands } from "@/db/schema";
import { bearerToken, keysMatch, MIN_KEY_LENGTH } from "@/lib/apikey";
import { getSettings } from "@/lib/settings";

/**
 * Artikel für das Windows-Kassenprogramm (kasse-app/).
 * Kein Login-Cookie, stattdessen geheimer Schlüssel: "Authorization: Bearer <KASSE_API_KEY>".
 * Liefert nur aktive Artikel mit Verkaufspreis und ist rein lesend (das Programm schreibt nichts zurück).
 */

export const dynamic = "force-dynamic";

// Das Programm ruft die Route aus seiner WebView auf (eigener Origin) – ohne Cookies, daher ist * unbedenklich.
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

const euro = (v: string | null) => {
  const n = v === null ? NaN : Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
};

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
  const [rows, settings] = await Promise.all([
    db
      .select({
        id: articles.id,
        ean: articles.ean,
        name: articles.name,
        brand: brands.name,
        price: articles.salePriceGross,
        deposit: articles.depositAmount,
        vatRate: articles.vatRate,
      })
      .from(articles)
      .leftJoin(brands, eq(brands.id, articles.brandId))
      .where(and(eq(articles.active, true), isNotNull(articles.salePriceGross)))
      .orderBy(asc(articles.name)),
    getSettings(),
  ]);
  const list = rows
    .map((r) => ({ ...r, price: euro(r.price), deposit: euro(r.deposit) ?? 0 }))
    .filter((r) => r.price !== null && r.price >= 0)
    .map((r) => ({ id: r.id, ean: r.ean, name: r.name, brand: r.brand, price: r.price!, deposit: r.deposit, vatRate: r.vatRate, active: true }));
  return json({ generatedAt: new Date().toISOString(), shopName: settings.shopName || null, count: list.length, articles: list });
}
