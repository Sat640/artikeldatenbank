import "server-only";
import { and, asc, desc, eq, ilike, or, sql, type SQL, isNull, gt } from "drizzle-orm";
import { db } from "@/db";
import { articles, batches, brands, categories, suppliers } from "@/db/schema";

export const stockSql = sql<number>`coalesce((select sum(${batches.quantity}) from ${batches} where ${batches.articleId} = ${articles.id}), 0)::int`;
export const nextMhdSql = sql<string | null>`(select min(${batches.bestBefore})::text from ${batches} where ${batches.articleId} = ${articles.id} and ${batches.quantity} > 0)`;

export const articleListFields = {
  id: articles.id,
  ean: articles.ean,
  articleNo: articles.articleNo,
  name: articles.name,
  imageUrl: articles.imageUrl,
  contentAmount: articles.contentAmount,
  contentUnit: articles.contentUnit,
  salePriceGross: articles.salePriceGross,
  depositAmount: articles.depositAmount,
  purchasePriceNet: articles.purchasePriceNet,
  vatRate: articles.vatRate,
  active: articles.active,
  brandName: brands.name,
  categoryName: categories.name,
  supplierName: suppliers.name,
  priceChangedAt: articles.priceChangedAt,
  labelPrintedAt: articles.labelPrintedAt,
  stock: stockSql,
  nextMhd: nextMhdSql,
};

export type ArticleFilter = {
  q?: string;
  categoryId?: number;
  brandId?: number;
  supplierId?: number;
  inactive?: boolean;
};

export function articleWhere(f: ArticleFilter): SQL | undefined {
  const conds: (SQL | undefined)[] = [];
  if (f.q) {
    const like = `%${f.q.replace(/[%_\\]/g, (c) => "\\" + c)}%`;
    conds.push(
      or(
        ilike(articles.name, like),
        ilike(articles.ean, like),
        ilike(articles.articleNo, like),
        ilike(brands.name, like),
        ilike(articles.supplierArticleNo, like),
      ),
    );
  }
  if (f.categoryId) conds.push(eq(articles.categoryId, f.categoryId));
  if (f.brandId) conds.push(eq(articles.brandId, f.brandId));
  if (f.supplierId) conds.push(eq(articles.supplierId, f.supplierId));
  if (!f.inactive) conds.push(eq(articles.active, true));
  return and(...conds);
}

export async function listArticles(f: ArticleFilter, limit = 50, offset = 0) {
  const where = articleWhere(f);
  const base = db
    .select(articleListFields)
    .from(articles)
    .leftJoin(brands, eq(brands.id, articles.brandId))
    .leftJoin(categories, eq(categories.id, articles.categoryId))
    .leftJoin(suppliers, eq(suppliers.id, articles.supplierId))
    .where(where);
  const rows = await base.orderBy(asc(articles.name)).limit(limit).offset(offset);
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(articles)
    .leftJoin(brands, eq(brands.id, articles.brandId))
    .where(where);
  return { rows, total: n };
}

export async function getArticle(id: number) {
  const [row] = await db
    .select({
      a: articles,
      brandName: brands.name,
      categoryName: categories.name,
      supplierName: suppliers.name,
    })
    .from(articles)
    .leftJoin(brands, eq(brands.id, articles.brandId))
    .leftJoin(categories, eq(categories.id, articles.categoryId))
    .leftJoin(suppliers, eq(suppliers.id, articles.supplierId))
    .where(eq(articles.id, id))
    .limit(1);
  return row ?? null;
}

export async function findArticleByEan(ean: string) {
  const [row] = await db.select({ id: articles.id }).from(articles).where(eq(articles.ean, ean)).limit(1);
  return row ?? null;
}

export async function getMasterData() {
  const [b, c, s] = await Promise.all([
    db.select().from(brands).orderBy(asc(brands.name)),
    db.select().from(categories).orderBy(asc(categories.name)),
    db.select({ id: suppliers.id, name: suppliers.name }).from(suppliers).orderBy(asc(suppliers.name)),
  ]);
  return { brands: b, categories: c, suppliers: s };
}

/** Artikel, deren Preis sich seit dem letzten Etikettendruck geändert hat (oder nie gedruckt). */
export async function articlesNeedingLabel(limit = 200) {
  return db
    .select(articleListFields)
    .from(articles)
    .leftJoin(brands, eq(brands.id, articles.brandId))
    .leftJoin(categories, eq(categories.id, articles.categoryId))
    .leftJoin(suppliers, eq(suppliers.id, articles.supplierId))
    .where(
      and(
        eq(articles.active, true),
        sql`${articles.salePriceGross} is not null`,
        or(isNull(articles.labelPrintedAt), gt(articles.priceChangedAt, articles.labelPrintedAt)),
      ),
    )
    .orderBy(desc(articles.priceChangedAt))
    .limit(limit);
}

export type MhdRow = {
  batchId: number;
  articleId: number;
  articleName: string;
  ean: string | null;
  brandName: string | null;
  batchNo: string | null;
  bestBefore: string;
  quantity: number;
  receivedAt: string;
  warnDays: number;
  daysLeft: number;
};

/** Chargen mit Bestand, deren MHD abgelaufen ist oder innerhalb der Warnfrist liegt. */
export async function mhdWarnings(today: string, defaultWarnDays: number, extraDays = 0): Promise<MhdRow[]> {
  const rows = await db.execute<{
    batch_id: number;
    article_id: number;
    article_name: string;
    ean: string | null;
    brand_name: string | null;
    batch_no: string | null;
    best_before: string;
    quantity: number;
    received_at: string;
    warn_days: number;
    days_left: number;
  }>(sql`
    select b.id as batch_id, a.id as article_id, a.name as article_name, a.ean, br.name as brand_name,
           b.batch_no, b.best_before::text as best_before, b.quantity, b.received_at::text as received_at,
           coalesce(a.mhd_warn_days, ${defaultWarnDays})::int as warn_days,
           (b.best_before - ${today}::date)::int as days_left
    from ${batches} b
    join ${articles} a on a.id = b.article_id
    left join ${brands} br on br.id = a.brand_id
    where b.quantity > 0 and b.best_before is not null
      and b.best_before <= ${today}::date + (coalesce(a.mhd_warn_days, ${defaultWarnDays}) + ${extraDays})::int
    order by b.best_before asc, a.name asc
  `);
  return rows.map((r) => ({
    batchId: r.batch_id,
    articleId: r.article_id,
    articleName: r.article_name,
    ean: r.ean,
    brandName: r.brand_name,
    batchNo: r.batch_no,
    bestBefore: r.best_before,
    quantity: r.quantity,
    receivedAt: r.received_at,
    warnDays: r.warn_days,
    daysLeft: r.days_left,
  }));
}

export async function getBatches(articleId: number) {
  return db
    .select({
      id: batches.id,
      batchNo: batches.batchNo,
      bestBefore: batches.bestBefore,
      quantity: batches.quantity,
      receivedAt: batches.receivedAt,
      purchasePriceNet: batches.purchasePriceNet,
      note: batches.note,
      supplierName: suppliers.name,
    })
    .from(batches)
    .leftJoin(suppliers, eq(suppliers.id, batches.supplierId))
    .where(eq(batches.articleId, articleId))
    .orderBy(sql`${batches.bestBefore} asc nulls last`, asc(batches.id));
}
