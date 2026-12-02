import ExcelJS from "exceljs";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { articles, batches, brands, categories, suppliers, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { basePrice, priceInfo, toNum, unitLabel } from "@/lib/calc";

export const dynamic = "force-dynamic";

const EUR = '#,##0.00 "€"';
const EUR4 = '#,##0.00## "€"';
const PCT = '0.0" %"';
const DATE = "dd.mm.yyyy";

function toDate(s: string | Date | null | undefined) {
  if (!s) return null;
  if (s instanceof Date) return s;
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function styleSheet(ws: ExcelJS.Worksheet) {
  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
  header.alignment = { vertical: "middle" };
  header.height = 20;
  ws.views = [{ state: "frozen", ySplit: 1 }];
  if (ws.columnCount > 0) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } };
}

/** Kompletter Datenbestand als Excel-Datei (nur Administratoren). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("Nicht angemeldet", { status: 401 });
  if (user.role !== "admin") return new Response("Nur für Administratoren", { status: 403 });

  const [artRows, batchRows, catRows, brandRows, supRows] = await Promise.all([
    db
      .select({
        a: articles,
        brand: brands.name,
        category: categories.name,
        supplier: suppliers.name,
        stock: sql<number>`coalesce((select sum(${batches.quantity}) from ${batches} where ${batches.articleId} = ${articles.id}), 0)::int`,
        nextMhd: sql<string | null>`(select min(${batches.bestBefore})::text from ${batches} where ${batches.articleId} = ${articles.id} and ${batches.quantity} > 0)`,
      })
      .from(articles)
      .leftJoin(brands, eq(brands.id, articles.brandId))
      .leftJoin(categories, eq(categories.id, articles.categoryId))
      .leftJoin(suppliers, eq(suppliers.id, articles.supplierId))
      .orderBy(asc(articles.name)),
    db
      .select({ b: batches, article: articles.name, ean: articles.ean, supplier: suppliers.name, createdBy: users.displayName })
      .from(batches)
      .innerJoin(articles, eq(articles.id, batches.articleId))
      .leftJoin(suppliers, eq(suppliers.id, batches.supplierId))
      .leftJoin(users, eq(users.id, batches.createdBy))
      .orderBy(asc(articles.name), sql`${batches.bestBefore} asc nulls last`),
    db
      .select({ c: categories, count: sql<number>`(select count(*)::int from articles a where a.category_id = ${categories.id})` })
      .from(categories)
      .orderBy(asc(categories.name)),
    db
      .select({ b: brands, count: sql<number>`(select count(*)::int from articles a where a.brand_id = ${brands.id})` })
      .from(brands)
      .orderBy(asc(brands.name)),
    db
      .select({ s: suppliers, count: sql<number>`(select count(*)::int from articles a where a.supplier_id = ${suppliers.id})` })
      .from(suppliers)
      .orderBy(asc(suppliers.name)),
  ]);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Artikeldatenbank";
  wb.created = new Date();

  // ---- Artikel ----
  const wsA = wb.addWorksheet("Artikel");
  wsA.columns = [
    { header: "Nr.", key: "id", width: 7 },
    { header: "EAN", key: "ean", width: 16 },
    { header: "Art.-Nr.", key: "articleNo", width: 11 },
    { header: "Bezeichnung", key: "name", width: 40 },
    { header: "Marke", key: "brand", width: 18 },
    { header: "Warengruppe", key: "category", width: 20 },
    { header: "Inhalt", key: "amount", width: 9 },
    { header: "Einheit", key: "unit", width: 8 },
    { header: "EK netto", key: "ek", width: 11, style: { numFmt: EUR4 } },
    { header: "Marge % (auf EK)", key: "margin", width: 12, style: { numFmt: PCT } },
    { header: "MwSt %", key: "vat", width: 8 },
    { header: "VK netto", key: "vkNet", width: 11, style: { numFmt: EUR } },
    { header: "VK brutto", key: "vk", width: 11, style: { numFmt: EUR } },
    { header: "Rohertrag", key: "profit", width: 11, style: { numFmt: EUR } },
    { header: "Pfand", key: "deposit", width: 9, style: { numFmt: EUR } },
    { header: "Grundpreis", key: "basePrice", width: 11, style: { numFmt: EUR } },
    { header: "Grundpreis je", key: "baseUnit", width: 11 },
    { header: "Bestand", key: "stock", width: 9 },
    { header: "Mindestbestand", key: "minStock", width: 13 },
    { header: "Nächstes MHD", key: "nextMhd", width: 13, style: { numFmt: DATE } },
    { header: "MHD-Warnung (Tage)", key: "warn", width: 13 },
    { header: "Lieferant", key: "supplier", width: 22 },
    { header: "Lief.-Art.-Nr.", key: "supplierNo", width: 14 },
    { header: "Aktiv", key: "active", width: 7 },
    { header: "Beschreibung", key: "description", width: 30 },
    { header: "Angelegt", key: "created", width: 12, style: { numFmt: DATE } },
    { header: "Geändert", key: "updated", width: 12, style: { numFmt: DATE } },
  ];
  for (const r of artRows) {
    const a = r.a;
    const ek = toNum(a.purchasePriceNet);
    const vk = toNum(a.salePriceGross);
    const info = priceInfo(ek, vk, a.vatRate);
    const bp = basePrice(vk, toNum(a.contentAmount), a.contentUnit);
    wsA.addRow({
      id: a.id,
      ean: a.ean,
      articleNo: a.articleNo,
      name: a.name,
      brand: r.brand,
      category: r.category,
      amount: toNum(a.contentAmount),
      unit: a.contentUnit ? unitLabel(a.contentUnit) : null,
      ek,
      margin: toNum(a.marginPercent) ?? (info.marginPercent !== null ? Math.round(info.marginPercent * 10) / 10 : null),
      vat: a.vatRate,
      vkNet: info.saleNet !== null ? Math.round(info.saleNet * 100) / 100 : null,
      vk,
      profit: info.profit !== null ? Math.round(info.profit * 100) / 100 : null,
      deposit: toNum(a.depositAmount),
      basePrice: bp ? Math.round(bp.price * 100) / 100 : null,
      baseUnit: bp?.unitLabel ?? null,
      stock: r.stock,
      minStock: a.minStock,
      nextMhd: toDate(r.nextMhd),
      warn: a.mhdWarnDays,
      supplier: r.supplier,
      supplierNo: a.supplierArticleNo,
      active: a.active ? "ja" : "nein",
      description: a.description,
      created: a.createdAt,
      updated: a.updatedAt,
    });
  }
  wsA.getColumn("ean").numFmt = "@";
  styleSheet(wsA);

  // ---- Chargen / MHD ----
  const wsB = wb.addWorksheet("Chargen MHD");
  wsB.columns = [
    { header: "Artikel", key: "article", width: 40 },
    { header: "EAN", key: "ean", width: 16 },
    { header: "MHD", key: "mhd", width: 12, style: { numFmt: DATE } },
    { header: "Menge", key: "qty", width: 8 },
    { header: "Charge", key: "batchNo", width: 14 },
    { header: "Wareneingang", key: "received", width: 13, style: { numFmt: DATE } },
    { header: "Lieferant", key: "supplier", width: 22 },
    { header: "EK netto", key: "ek", width: 11, style: { numFmt: EUR4 } },
    { header: "Notiz", key: "note", width: 30 },
    { header: "Erfasst von", key: "by", width: 16 },
  ];
  for (const r of batchRows) {
    wsB.addRow({
      article: r.article,
      ean: r.ean,
      mhd: toDate(r.b.bestBefore),
      qty: r.b.quantity,
      batchNo: r.b.batchNo,
      received: toDate(r.b.receivedAt),
      supplier: r.supplier,
      ek: toNum(r.b.purchasePriceNet),
      note: r.b.note,
      by: r.createdBy,
    });
  }
  wsB.getColumn("ean").numFmt = "@";
  styleSheet(wsB);

  // ---- Warengruppen ----
  const wsC = wb.addWorksheet("Warengruppen");
  wsC.columns = [
    { header: "Warengruppe", key: "name", width: 28 },
    { header: "Standard-MwSt %", key: "vat", width: 15 },
    { header: "Standard-Marge % (auf EK)", key: "margin", width: 22, style: { numFmt: PCT } },
    { header: "Artikel", key: "count", width: 9 },
  ];
  for (const r of catRows) wsC.addRow({ name: r.c.name, vat: r.c.defaultVatRate, margin: toNum(r.c.defaultMarginPercent), count: r.count });
  styleSheet(wsC);

  // ---- Marken ----
  const wsM = wb.addWorksheet("Marken");
  wsM.columns = [
    { header: "Marke", key: "name", width: 28 },
    { header: "Artikel", key: "count", width: 9 },
  ];
  for (const r of brandRows) wsM.addRow({ name: r.b.name, count: r.count });
  styleSheet(wsM);

  // ---- Lieferanten ----
  const wsS = wb.addWorksheet("Lieferanten");
  wsS.columns = [
    { header: "Lieferant", key: "name", width: 26 },
    { header: "Kundennummer", key: "customerNo", width: 15 },
    { header: "Ansprechpartner", key: "contact", width: 20 },
    { header: "Telefon", key: "phone", width: 16 },
    { header: "E-Mail", key: "email", width: 26 },
    { header: "Adresse", key: "address", width: 32 },
    { header: "Notizen", key: "notes", width: 30 },
    { header: "Artikel", key: "count", width: 9 },
  ];
  for (const r of supRows)
    wsS.addRow({ name: r.s.name, customerNo: r.s.customerNo, contact: r.s.contactPerson, phone: r.s.phone, email: r.s.email, address: r.s.address, notes: r.s.notes, count: r.count });
  styleSheet(wsS);

  const buf = await wb.xlsx.writeBuffer();
  const stamp = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date());
  return new Response(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="artikeldatenbank-${stamp}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
