/**
 * Kassenfunktionen auf der lokalen Datenbank. Gerechnet wird mit derselben Logik wie auf der Website
 * (@shared/kasse). Beim Abschluss kommen Preise, Pfand und MwSt aus der lokalen Artikeltabelle,
 * nicht aus dem Warenkorb.
 */
import {
  MAX_QUANTITY,
  buildZSummary,
  checkPayment,
  lineFromArticle,
  parseZSummary,
  saleTotals,
  type KasseArticle,
  type Payment,
  type Receipt,
  type SaleLine,
  type ZSale,
  type ZSummary,
} from "@shared/kasse";
import { parseLayout, type LayoutBlock } from "@shared/kassedruck";
import { batch, ref, select, type Stmt } from "./db";

// ---------------------------------------------------------------- Einstellungen

export type Settings = {
  url: string;
  apiKey: string;
  cashiers: string[];
  cashier: string;
  shopName: string; // Ladenname auf dem Bon (eigene Angabe, sonst von der Website)
  shopNameOverride: string;
  autoPrint: boolean; // Bon nach dem Abschluss automatisch drucken
  receiptLayout: LayoutBlock[]; // Aufbau des Bons
  zLayout: LayoutBlock[]; // Aufbau des Z-Berichts
  lastSync: string | null;
  lastSyncError: string | null;
};

export type SettingKey =
  | "url"
  | "apiKey"
  | "cashiers"
  | "cashier"
  | "shopName"
  | "shopNameOverride"
  | "autoPrint"
  | "hotkeys"
  | "receiptLayout"
  | "zLayout"
  | "layoutVersion"
  | "lastSync"
  | "lastSyncError";

const DEFAULT_SHOP = "Singh's Mart";

export async function getSettings(): Promise<Settings> {
  const rows = await select<{ key: string; value: string }>("SELECT key, value FROM settings");
  const m = new Map(rows.map((r) => [r.key, r.value]));
  const cashiers = (m.get("cashiers") ?? "Kasse 1")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!cashiers.length) cashiers.push("Kasse 1");

  // Ab Version 0.4: Testkassen-Hinweise einmalig aus gespeicherten Layouts entfernen
  let receiptLayout = parseLayout(m.get("receiptLayout"), "bon");
  let zLayout = parseLayout(m.get("zLayout"), "z");
  if (m.get("layoutVersion") !== "2") {
    const strip = (l: LayoutBlock[]) => l.filter((b) => b.type !== "testHinweis" && b.type !== "fussHinweis");
    receiptLayout = strip(receiptLayout);
    zLayout = strip(zLayout);
    await saveSettings({
      layoutVersion: "2",
      ...(m.has("receiptLayout") ? { receiptLayout: JSON.stringify(receiptLayout) } : {}),
      ...(m.has("zLayout") ? { zLayout: JSON.stringify(zLayout) } : {}),
    });
  }
  const cashier = m.get("cashier") ?? "";
  return {
    url: m.get("url") ?? "",
    apiKey: m.get("apiKey") ?? "",
    cashiers,
    cashier: cashiers.includes(cashier) ? cashier : cashiers[0],
    shopName: m.get("shopNameOverride") || m.get("shopName") || DEFAULT_SHOP,
    shopNameOverride: m.get("shopNameOverride") ?? "",
    autoPrint: m.get("autoPrint") === "1",
    receiptLayout,
    zLayout,
    lastSync: m.get("lastSync") ?? null,
    lastSyncError: m.get("lastSyncError") || null,
  };
}

export async function saveSettings(values: Partial<Record<SettingKey, string>>) {
  await batch(
    Object.entries(values).map(([key, value]) => ({
      sql: "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      params: [key, value ?? ""],
    })),
  );
}

// ---------------------------------------------------------------- Artikel

type ArticleRow = { id: number; ean: string | null; name: string; brand: string | null; price: number; deposit: number; vat_rate: number; active: number };

const toArticle = (r: ArticleRow): KasseArticle => ({
  id: r.id,
  ean: r.ean,
  name: r.name,
  brand: r.brand,
  price: r.price,
  deposit: r.deposit,
  vatRate: r.vat_rate,
});

/** Ersetzt den lokalen Artikelbestand komplett durch die synchronisierten Artikel */
export async function replaceArticles(list: KasseArticle[]) {
  const stmts: Stmt[] = [{ sql: "DELETE FROM articles" }];
  for (const a of list) {
    stmts.push({
      sql: "INSERT INTO articles (id, ean, name, brand, price, deposit, vat_rate, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)",
      params: [a.id, a.ean, a.name, a.brand, a.price, a.deposit, a.vatRate],
    });
  }
  await batch(stmts);
}

export async function articleCount() {
  const [r] = await select<{ n: number }>("SELECT count(*) AS n FROM articles WHERE active = 1");
  return r?.n ?? 0;
}

export type LookupResult = { article: KasseArticle } | { error: string };

export async function lookupByEan(code: string): Promise<LookupResult> {
  const ean = code.replace(/\s+/g, "");
  if (!/^[0-9A-Za-z-]{4,20}$/.test(ean)) return { error: `Ungültige EAN „${ean.slice(0, 30)}“.` };
  const [r] = await select<ArticleRow>("SELECT * FROM articles WHERE ean = ? LIMIT 1", [ean]);
  if (!r) return { error: `Kein Artikel mit EAN ${ean} gefunden. Ggf. „Jetzt synchronisieren“.` };
  if (!r.active) return { error: `„${r.name}“ ist inaktiv und kann nicht verkauft werden.` };
  return { article: toArticle(r) };
}

export async function searchArticles(q: string): Promise<KasseArticle[]> {
  const term = q.trim().slice(0, 60);
  if (term.length < 2) return [];
  const like = `%${term.replace(/[\\%_]/g, (m) => "\\" + m)}%`;
  const rows = await select<ArticleRow>(
    `SELECT * FROM articles WHERE active = 1 AND (name LIKE ?1 ESCAPE '\\' OR brand LIKE ?1 ESCAPE '\\' OR ean LIKE ?1 ESCAPE '\\')
     ORDER BY name COLLATE NOCASE LIMIT 15`,
    [like],
  );
  return rows.map(toArticle);
}

/** Alle aktiven Artikel (für die Datenbank-Ansicht), optional gefiltert */
export async function listArticles(q = "", limit = 500): Promise<KasseArticle[]> {
  const term = q.trim().slice(0, 60);
  if (!term) return (await select<ArticleRow>("SELECT * FROM articles WHERE active = 1 ORDER BY name COLLATE NOCASE LIMIT ?", [limit])).map(toArticle);
  const like = `%${term.replace(/[\\%_]/g, (m) => "\\" + m)}%`;
  const rows = await select<ArticleRow>(
    `SELECT * FROM articles WHERE active = 1 AND (name LIKE ?1 ESCAPE '\\' OR brand LIKE ?1 ESCAPE '\\' OR ean LIKE ?1 ESCAPE '\\')
     ORDER BY name COLLATE NOCASE LIMIT ?2`,
    [like, limit],
  );
  return rows.map(toArticle);
}

export async function dbStats() {
  const [r] = await select<{ articles: number; sales: number; open: number; z: number }>(
    `SELECT (SELECT count(*) FROM articles WHERE active = 1) AS articles,
            (SELECT count(*) FROM sales) AS sales,
            (SELECT count(*) FROM sales WHERE z_report_id IS NULL) AS open,
            (SELECT count(*) FROM z_reports) AS z`,
  );
  return r;
}

// ---------------------------------------------------------------- Schnelltasten

export const HOTKEY_COLORS = ["blau", "gruen", "gelb", "rot", "lila", "grau"] as const;
export type HotkeyColor = (typeof HOTKEY_COLORS)[number];
export type Hotkey = { articleId: number; label: string; color: HotkeyColor };
export type HotkeyWithArticle = Hotkey & { article: KasseArticle | null };

export async function getHotkeys(): Promise<Hotkey[]> {
  const [r] = await select<{ value: string }>("SELECT value FROM settings WHERE key = 'hotkeys'");
  try {
    const list = JSON.parse(r?.value ?? "[]") as Hotkey[];
    return Array.isArray(list)
      ? list
          .filter((h) => Number.isInteger(h.articleId))
          .map((h) => ({
            articleId: h.articleId,
            label: typeof h.label === "string" ? h.label.slice(0, 40) : "",
            color: HOTKEY_COLORS.includes(h.color) ? h.color : "blau",
          }))
      : [];
  } catch {
    return [];
  }
}

export async function saveHotkeys(list: Hotkey[]) {
  await saveSettings({ hotkeys: JSON.stringify(list) });
}

/** Schnelltasten mit den aktuellen (synchronisierten) Artikeldaten; nicht mehr vorhandene Artikel → article null */
export async function hotkeysWithArticles(): Promise<HotkeyWithArticle[]> {
  const keys = await getHotkeys();
  if (!keys.length) return [];
  const ids = keys.map((k) => k.articleId);
  const rows = await select<ArticleRow>(`SELECT * FROM articles WHERE active = 1 AND id IN (${ids.map(() => "?").join(",")})`, ids);
  const by = new Map(rows.map((r) => [r.id, toArticle(r)]));
  return keys.map((k) => ({ ...k, article: by.get(k.articleId) ?? null }));
}

// ---------------------------------------------------------------- Verkäufe

type SaleRow = { id: number; created_at: string; cashier: string; payment: Payment; total: number; given: number | null; change: number | null; z_report_id: number | null };
type ItemRow = { sale_id: number; article_id: number | null; ean: string | null; name: string; quantity: number; unit_price: number; deposit: number; vat_rate: number };

const toLine = (i: ItemRow): SaleLine => ({
  articleId: i.article_id,
  ean: i.ean,
  name: i.name,
  quantity: i.quantity,
  unitPrice: i.unit_price,
  deposit: i.deposit,
  vatRate: i.vat_rate,
});

export type SaleResult = { receipt: Receipt } | { error: string };

export async function completeSale(input: {
  cashier: string;
  items: { articleId: number; quantity: number }[];
  payment: Payment;
  given: number | null;
}): Promise<SaleResult> {
  if (!input.items.length) return { error: "Der Warenkorb ist leer." };
  const qty = new Map<number, number>();
  for (const i of input.items) {
    if (!Number.isInteger(i.articleId) || !Number.isInteger(i.quantity) || i.quantity < 1) return { error: "Ungültige Menge." };
    qty.set(i.articleId, Math.min(MAX_QUANTITY, (qty.get(i.articleId) ?? 0) + i.quantity));
  }
  const ids = [...qty.keys()];
  const rows = await select<ArticleRow>(`SELECT * FROM articles WHERE active = 1 AND id IN (${ids.map(() => "?").join(",")})`, ids);
  const found = new Map(rows.map((r) => [r.id, toArticle(r)]));
  if (ids.some((id) => !found.has(id))) {
    return { error: "Mindestens ein Artikel ist nach der Synchronisierung nicht mehr verkäuflich. Bitte entfernen und neu scannen." };
  }
  const lines = ids.map((id) => lineFromArticle(found.get(id)!, qty.get(id)!));
  const totals = saleTotals(lines);
  const pay = checkPayment(totals.total, input.payment, input.payment === "bar" ? input.given : null);
  if (!pay.ok) return { error: pay.error };

  const createdAt = new Date().toISOString();
  const stmts: Stmt[] = [
    {
      sql: "INSERT INTO sales (created_at, cashier, payment, total, given, change) VALUES (?, ?, ?, ?, ?, ?)",
      params: [createdAt, input.cashier, input.payment, totals.total, pay.given, pay.change],
    },
    ...lines.map((l) => ({
      sql: "INSERT INTO sale_items (sale_id, article_id, ean, name, quantity, unit_price, deposit, vat_rate) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      params: [ref(0), l.articleId, l.ean, l.name, l.quantity, l.unitPrice, l.deposit, l.vatRate],
    })),
  ];
  const [saleId] = await batch(stmts);
  return {
    receipt: { no: saleId, createdAt, cashier: input.cashier, payment: input.payment, given: pay.given, change: pay.change, lines, zReportNo: null },
  };
}

export type SaleListRow = SaleRow & { item_count: number };

export async function listSales(limit = 1000) {
  return select<SaleListRow>(
    `SELECT s.*, COALESCE((SELECT sum(quantity) FROM sale_items i WHERE i.sale_id = s.id), 0) AS item_count
     FROM sales s ORDER BY s.id DESC LIMIT ?`,
    [limit],
  );
}

export async function getReceipt(id: number): Promise<Receipt | null> {
  const [s] = await select<SaleRow>("SELECT * FROM sales WHERE id = ?", [id]);
  if (!s) return null;
  const items = await select<ItemRow>("SELECT * FROM sale_items WHERE sale_id = ? ORDER BY id", [id]);
  return {
    no: s.id,
    createdAt: s.created_at,
    cashier: s.cashier,
    payment: s.payment,
    given: s.given,
    change: s.change,
    lines: items.map(toLine),
    zReportNo: s.z_report_id,
  };
}

export async function deleteSale(id: number) {
  await batch([{ sql: "DELETE FROM sales WHERE id = ?", params: [id] }]);
}

/** Alle Testverkäufe löschen; Bon-Nummern (und ggf. Z-Nummern) beginnen danach wieder bei 1. */
export async function deleteAllSales(withZ: boolean) {
  const stmts: Stmt[] = [
    { sql: "DELETE FROM sale_items" },
    { sql: "DELETE FROM sales" },
    { sql: "DELETE FROM sqlite_sequence WHERE name IN ('sales', 'sale_items')" },
  ];
  if (withZ) {
    stmts.push({ sql: "DELETE FROM z_reports" }, { sql: "DELETE FROM sqlite_sequence WHERE name = 'z_reports'" });
  }
  await batch(stmts);
}

// ---------------------------------------------------------------- Z-Bericht

export async function openSales(): Promise<ZSale[]> {
  const sales = await select<SaleRow>("SELECT * FROM sales WHERE z_report_id IS NULL ORDER BY id");
  if (!sales.length) return [];
  const items = await select<ItemRow>(
    "SELECT i.* FROM sale_items i JOIN sales s ON s.id = i.sale_id WHERE s.z_report_id IS NULL ORDER BY i.id",
  );
  const by = new Map<number, SaleLine[]>();
  for (const i of items) by.set(i.sale_id, [...(by.get(i.sale_id) ?? []), toLine(i)]);
  return sales.map((s) => ({ id: s.id, createdAt: s.created_at, cashier: s.cashier, payment: s.payment, lines: by.get(s.id) ?? [] }));
}

export async function openPeriodStart(open: ZSale[]): Promise<string | null> {
  const [last] = await select<{ period_to: string }>("SELECT period_to FROM z_reports ORDER BY id DESC LIMIT 1");
  return last?.period_to ?? open[0]?.createdAt ?? null;
}

export async function xPreview(createdBy: string): Promise<ZSummary> {
  const open = await openSales();
  const now = new Date().toISOString();
  return buildZSummary(open, { zNo: null, createdAt: now, createdBy, periodFrom: await openPeriodStart(open), periodTo: now });
}

/** Erstellt den Z-Bericht und schließt alle offenen Verkäufe ab. */
export async function createZReport(createdBy: string): Promise<{ id: number } | { error: string }> {
  const open = await openSales();
  if (!open.length) return { error: "Es gibt keine offenen Verkäufe seit dem letzten Z-Bericht." };
  const [next] = await select<{ n: number }>("SELECT COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'z_reports'), 0) + 1 AS n");
  const now = new Date().toISOString();
  const periodFrom = await openPeriodStart(open);
  const summary = buildZSummary(open, { zNo: next.n, createdAt: now, createdBy, periodFrom, periodTo: now });
  const ids = open.map((s) => s.id);
  const [zId] = await batch([
    {
      sql: "INSERT INTO z_reports (id, created_at, created_by, period_from, period_to, summary) VALUES (?, ?, ?, ?, ?, ?)",
      params: [next.n, now, createdBy, periodFrom, now, JSON.stringify(summary)],
    },
    { sql: `UPDATE sales SET z_report_id = ? WHERE id IN (${ids.map(() => "?").join(",")})`, params: [ref(0), ...ids] },
  ]);
  return { id: zId };
}

export type ZRow = { id: number; created_at: string; created_by: string | null; period_from: string | null; period_to: string; summary: string };

export async function listZReports() {
  return select<ZRow>("SELECT * FROM z_reports ORDER BY id DESC");
}

export async function getZReport(id: number): Promise<ZSummary | null> {
  const [r] = await select<ZRow>("SELECT * FROM z_reports WHERE id = ?", [id]);
  return r ? parseZSummary(r.summary) : null;
}

/** Z-Bericht löschen; die enthaltenen Verkäufe werden wieder offen. */
export async function deleteZReport(id: number) {
  await batch([
    { sql: "UPDATE sales SET z_report_id = NULL WHERE z_report_id = ?", params: [id] },
    { sql: "DELETE FROM z_reports WHERE id = ?", params: [id] },
    { sql: "DELETE FROM sqlite_sequence WHERE name = 'z_reports' AND NOT EXISTS (SELECT 1 FROM z_reports)" },
  ]);
}
