import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { articles, brands } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { cleanEan } from "@/lib/ean";

/** Liefert die Etikettendaten eines Artikels per EAN (für den Sammeldruck). */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  const code = cleanEan(decodeURIComponent((await params).code));
  const [row] = await db
    .select({
      id: articles.id,
      name: articles.name,
      brandName: brands.name,
      ean: articles.ean,
      articleNo: articles.articleNo,
      contentAmount: articles.contentAmount,
      contentUnit: articles.contentUnit,
      salePriceGross: articles.salePriceGross,
      depositAmount: articles.depositAmount,
    })
    .from(articles)
    .leftJoin(brands, eq(brands.id, articles.brandId))
    .where(eq(articles.ean, code))
    .limit(1);
  if (!row) return NextResponse.json({ error: `Kein Artikel mit EAN ${code} gefunden.` }, { status: 404 });
  return NextResponse.json({ article: row });
}
