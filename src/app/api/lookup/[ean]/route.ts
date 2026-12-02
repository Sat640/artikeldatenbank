import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { cleanEan } from "@/lib/ean";
import { findArticleByEan } from "@/lib/queries";
import { offByEan, upcItemDbByEan } from "@/lib/productsources";

/**
 * Sucht eine EAN zuerst in der eigenen Datenbank, dann bei Open Food Facts (Lebensmittel),
 * Open Beauty Facts (Kosmetik), Open Products Facts und UPCitemdb. Preise liefern diese nicht.
 */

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

export async function GET(req: Request, { params }: { params: Promise<{ ean: string }> }) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  const ean = cleanEan(decodeURIComponent((await params).ean));
  if (!/^[0-9A-Za-z-]{4,20}$/.test(ean)) return NextResponse.json({ error: "Ungültige EAN" }, { status: 400 });

  const existing = await findArticleByEan(ean);
  if (existing) return NextResponse.json({ existingId: existing.id });

  // ?intern=1: nur in der eigenen Datenbank nachsehen (schneller Scan)
  if (new URL(req.url).searchParams.get("intern") === "1") return NextResponse.json({ existingId: null });
  if (!/^\d{8,14}$/.test(ean)) return NextResponse.json({ suggestion: null });

  let hits = await offByEan(ean);
  if (!hits.some((h) => h.name)) {
    const upc = await upcItemDbByEan(ean);
    if (upc) hits = [...hits, upc];
  }
  const best = hits.find((h) => h.name) ?? hits[0];
  if (!best) return NextResponse.json({ suggestion: null });
  const q = parseQuantity(best.quantity);
  return NextResponse.json({
    suggestion: {
      source: best.source,
      name: best.name,
      brand: best.brand ?? hits.find((h) => h.brand)?.brand ?? null,
      contentAmount: q?.amount ?? null,
      contentUnit: q?.unit ?? null,
      quantityText: best.quantity,
      imageUrl: best.imageUrl ?? hits.find((h) => h.imageUrl)?.imageUrl ?? null,
      category: best.category,
      suggestedVat: best.suggestedVat,
    },
  });
}
