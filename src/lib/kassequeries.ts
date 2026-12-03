import "server-only";
import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { articles, brands, saleItems, sales, zReports } from "@/db/schema";
import { kasseArticleFrom, type KasseArticle, type Payment, type Receipt, type SaleLine, type ZSale } from "./kasse";

/**
 * Datenbankzugriffe der Testkasse. Es wird nur in sales / sale_items / z_reports geschrieben –
 * Bestand (batches) und Artikel bleiben unverändert.
 */

const kasseArticleFields = {
  id: articles.id,
  ean: articles.ean,
  name: articles.name,
  brand: brands.name,
  salePriceGross: articles.salePriceGross,
  depositAmount: articles.depositAmount,
  vatRate: articles.vatRate,
};

const sellable = and(eq(articles.active, true), isNotNull(articles.salePriceGross));

/** Aktive Artikel mit Preis, z. B. für die Synchronisierung der Windows-Kasse */
export async function listSellableArticles(): Promise<KasseArticle[]> {
  const rows = await db
    .select(kasseArticleFields)
    .from(articles)
    .leftJoin(brands, eq(brands.id, articles.brandId))
    .where(sellable)
    .orderBy(asc(articles.name));
  return rows.map(kasseArticleFrom).filter((a): a is KasseArticle => a !== null);
}

/** Artikel-ID → Foto-Adresse (nur aktive Artikel mit Foto) */
export async function articleImageUrls(): Promise<Map<number, string>> {
  const rows = await db
    .select({ id: articles.id, imageUrl: articles.imageUrl })
    .from(articles)
    .where(and(sellable, isNotNull(articles.imageUrl)));
  return new Map(rows.filter((r) => r.imageUrl).map((r) => [r.id, r.imageUrl!]));
}

export async function kasseArticlesByIds(ids: number[]): Promise<KasseArticle[]> {
  if (!ids.length) return [];
  const rows = await db
    .select(kasseArticleFields)
    .from(articles)
    .leftJoin(brands, eq(brands.id, articles.brandId))
    .where(and(sellable, inArray(articles.id, ids)));
  return rows.map(kasseArticleFrom).filter((a): a is KasseArticle => a !== null);
}

/** Artikel per EAN – auch inaktive/ohne Preis, damit die Kasse eine passende Meldung zeigen kann */
export async function kasseArticleByEan(ean: string) {
  const [row] = await db
    .select({ ...kasseArticleFields, active: articles.active })
    .from(articles)
    .leftJoin(brands, eq(brands.id, articles.brandId))
    .where(eq(articles.ean, ean))
    .limit(1);
  return row ?? null;
}

export async function searchKasseArticles(q: string, limit = 15): Promise<KasseArticle[]> {
  const term = `%${q.replace(/[\\%_]/g, (m) => "\\" + m)}%`;
  const rows = await db
    .select(kasseArticleFields)
    .from(articles)
    .leftJoin(brands, eq(brands.id, articles.brandId))
    .where(and(sellable, or(ilike(articles.name, term), ilike(brands.name, term), ilike(articles.ean, term))))
    .orderBy(asc(articles.name))
    .limit(limit);
  return rows.map(kasseArticleFrom).filter((a): a is KasseArticle => a !== null);
}

// ---------------------------------------------------------------- Verkäufe

type SaleRow = typeof sales.$inferSelect;

function linesBySale(items: (typeof saleItems.$inferSelect)[]) {
  const map = new Map<number, SaleLine[]>();
  for (const i of items) {
    const list = map.get(i.saleId) ?? [];
    list.push({
      articleId: i.articleId,
      ean: i.ean,
      name: i.name,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      deposit: i.deposit,
      vatRate: i.vatRate,
    });
    map.set(i.saleId, list);
  }
  return map;
}

function toReceipt(s: SaleRow, lines: SaleLine[]): Receipt {
  return {
    no: s.id,
    createdAt: s.createdAt.toISOString(),
    cashier: s.cashierName,
    payment: s.payment as Payment,
    given: s.given,
    change: s.change,
    lines,
    zReportNo: s.zReportId,
  };
}

export async function getReceipt(id: number): Promise<Receipt | null> {
  const [s] = await db.select().from(sales).where(eq(sales.id, id)).limit(1);
  if (!s) return null;
  const items = await db.select().from(saleItems).where(eq(saleItems.saleId, id)).orderBy(asc(saleItems.id));
  return toReceipt(s, linesBySale(items).get(id) ?? []);
}

export async function listSales(limit = 500) {
  return db
    .select({
      id: sales.id,
      createdAt: sales.createdAt,
      cashierName: sales.cashierName,
      payment: sales.payment,
      total: sales.total,
      zReportId: sales.zReportId,
      itemCount: sql<number>`coalesce((select sum(${saleItems.quantity}) from ${saleItems} where ${saleItems.saleId} = ${sales.id}), 0)::int`,
    })
    .from(sales)
    .orderBy(desc(sales.id))
    .limit(limit);
}

export async function salesCount() {
  const [r] = await db
    .select({ all: sql<number>`count(*)::int`, open: sql<number>`count(*) filter (where ${sales.zReportId} is null)::int` })
    .from(sales);
  return r;
}

/** Offene (noch nicht im Z-Bericht enthaltene) Verkäufe mit Positionen */
export async function openSales(tx: Pick<typeof db, "select"> = db): Promise<ZSale[]> {
  const rows = await tx.select().from(sales).where(isNull(sales.zReportId)).orderBy(asc(sales.id));
  if (!rows.length) return [];
  const items = await tx
    .select()
    .from(saleItems)
    .where(inArray(
      saleItems.saleId,
      rows.map((r) => r.id),
    ))
    .orderBy(asc(saleItems.id));
  const map = linesBySale(items);
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.createdAt.toISOString(),
    cashier: r.cashierName,
    payment: r.payment as Payment,
    lines: map.get(r.id) ?? [],
  }));
}

/** Beginn des offenen Zeitraums: Ende des letzten Z-Berichts, sonst der erste offene Verkauf */
export async function openPeriodStart(open: ZSale[], tx: Pick<typeof db, "select"> = db): Promise<string | null> {
  const [last] = await tx.select({ periodTo: zReports.periodTo }).from(zReports).orderBy(desc(zReports.id)).limit(1);
  if (last) return last.periodTo.toISOString();
  return open[0]?.createdAt ?? null;
}

export async function listZReports() {
  return db.select().from(zReports).orderBy(desc(zReports.id));
}

export async function getZReport(id: number) {
  const [z] = await db.select().from(zReports).where(eq(zReports.id, id)).limit(1);
  return z ?? null;
}
