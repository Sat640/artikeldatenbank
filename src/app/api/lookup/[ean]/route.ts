import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { cleanEan } from "@/lib/ean";
import { findArticleByEan } from "@/lib/queries";

/**
 * Sucht eine EAN zuerst in der eigenen Datenbank, dann bei Open Food Facts (Lebensmittel)
 * und Open Beauty Facts (Kosmetik). Preise liefern diese Datenbanken nicht.
 */

type Suggestion = {
  source: string;
  name: string | null;
  brand: string | null;
  contentAmount: number | null;
  contentUnit: string | null;
  quantityText: string | null;
  imageUrl: string | null;
  category: string | null;
  suggestedVat: number | null;
};

const SOURCES = [
  { name: "Open Food Facts", url: "https://world.openfoodfacts.org", vat: 7 },
  { name: "Open Beauty Facts", url: "https://world.openbeautyfacts.org", vat: 19 },
];

function parseQuantity(q: string | null | undefined): { amount: number; unit: string } | null {
  if (!q) return null;
  const m = /(\d+(?:[.,]\d+)?)\s*(kg|g|gr|mg|ml|cl|l|ltr|liter|stk|stück|st)\b/i.exec(q);
  if (!m) return null;
  let amount = Number(m[1].replace(",", "."));
  let unit = m[2].toLowerCase();
  if (unit === "gr") unit = "g";
  if (unit === "mg") {
    amount = amount / 1000;
    unit = "g";
  }
  if (unit === "cl") {
    amount = amount * 10;
    unit = "ml";
  }
  if (unit === "ltr" || unit === "liter") unit = "l";
  if (unit === "stück" || unit === "st") unit = "stk";
  return { amount, unit };
}

async function fetchSource(src: (typeof SOURCES)[number], ean: string): Promise<Suggestion | null> {
  const fields = "product_name,product_name_de,generic_name_de,brands,quantity,image_front_url,image_url,categories_tags_de,categories";
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(`${src.url}/api/v2/product/${ean}.json?fields=${fields}&lc=de`, {
      headers: { "User-Agent": "Artikeldatenbank/1.0 (Warenwirtschaft)" },
      signal: ctrl.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { status?: number; product?: Record<string, unknown> };
    if (json.status !== 1 || !json.product) return null;
    const p = json.product as Record<string, string | undefined>;
    const q = parseQuantity(p.quantity);
    const name = p.product_name_de || p.product_name || p.generic_name_de || null;
    const brand = p.brands?.split(",")[0]?.trim() || null;
    const cats = (p.categories ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    return {
      source: src.name,
      name,
      brand,
      contentAmount: q?.amount ?? null,
      contentUnit: q?.unit ?? null,
      quantityText: p.quantity ?? null,
      imageUrl: p.image_front_url || p.image_url || null,
      category: cats.length ? cats[cats.length - 1].replace(/^\w\w:/, "") : null,
      suggestedVat: src.vat,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export async function GET(req: Request, { params }: { params: Promise<{ ean: string }> }) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  const ean = cleanEan(decodeURIComponent((await params).ean));
  if (!/^[0-9A-Za-z-]{4,20}$/.test(ean)) return NextResponse.json({ error: "Ungültige EAN" }, { status: 400 });

  const existing = await findArticleByEan(ean);
  if (existing) return NextResponse.json({ existingId: existing.id });

  // ?intern=1 → nur in der eigenen Datenbank nachsehen (schneller Scan)
  if (new URL(req.url).searchParams.get("intern") === "1") return NextResponse.json({ existingId: null });
  if (!/^\d{8,14}$/.test(ean)) return NextResponse.json({ suggestion: null });
  const results = await Promise.all(SOURCES.map((s) => fetchSource(s, ean)));
  const suggestion = results.find((r) => r && r.name) ?? results.find(Boolean) ?? null;
  return NextResponse.json({ suggestion });
}
