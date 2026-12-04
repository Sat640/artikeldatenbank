/**
 * Kassenfunktionen auf der lokalen Datenbank. Gerechnet wird mit derselben Logik wie auf der Website
 * (@shared/kasse). Beim Abschluss kommen Preise, Pfand und MwSt aus der lokalen Artikeltabelle;
 * nur ausdrücklich geänderte Preise, freie Artikel und Leergut werden aus dem Warenkorb übernommen.
 */
import {
  MAX_QUANTITY,
  berlinDayStartUtc,
  buildZSummary,
  centsCsv,
  finalizeLines,
  lineFromArticle,
  lineTotal,
  REGISTERS,
  bonLabel,
  nextDay,
  parseBonLabel,
  parseZSummary,
  registerInfo,
  saleTotals,
  settle,
  toCsv,
  type DiscountRule,
  type KasseArticle,
  type Payment,
  type Receipt,
  type RegisterId,
  type SaleKind,
  type SaleLine,
  type ZSale,
  type ZSummary,
} from "@shared/kasse";
import { batch, ref, select, type Param, type Stmt } from "./db";
import { saveSettings } from "./settings";

export { getSettings, saveSettings, type Settings, type SettingKey } from "./settings";

const inList = (n: number) => Array.from({ length: n }, () => "?").join(",");

// ---------------------------------------------------------------- Artikel

type ArticleRow = { id: number; ean: string | null; name: string; brand: string | null; price: number; deposit: number; vat_rate: number; active: number; image?: string | null };

const toArticle = (r: ArticleRow): KasseArticle => ({
  id: r.id,
  ean: r.ean,
  name: r.name,
  brand: r.brand,
  price: r.price,
  deposit: r.deposit,
  vatRate: r.vat_rate,
  image: r.image ?? null,
});

/** Ersetzt den lokalen Artikelbestand komplett durch die synchronisierten Artikel */
export async function replaceArticles(list: KasseArticle[]) {
  const stmts: Stmt[] = [{ sql: "DELETE FROM articles" }];
  for (const a of list) {
    stmts.push({
      sql: "INSERT INTO articles (id, ean, name, brand, price, deposit, vat_rate, active, image) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)",
      params: [a.id, a.ean, a.name, a.brand, a.price, a.deposit, a.vatRate, a.image ?? null],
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

const likeTerm = (q: string) => `%${q.replace(/[\\%_]/g, (m) => "\\" + m)}%`;

export async function searchArticles(q: string, opts: { minLength?: number; limit?: number } = {}): Promise<KasseArticle[]> {
  const term = q.trim().slice(0, 60);
  if (term.length < (opts.minLength ?? 2)) return [];
  const rows = await select<ArticleRow>(
    `SELECT * FROM articles WHERE active = 1 AND (name LIKE ?1 ESCAPE '\\' OR brand LIKE ?1 ESCAPE '\\' OR ean LIKE ?1 ESCAPE '\\')
     ORDER BY name COLLATE NOCASE LIMIT ?2`,
    [likeTerm(term), Math.min(100, opts.limit ?? 24)],
  );
  return rows.map(toArticle);
}

export type ArticleSort = "name" | "preis" | "marke" | "ean";

/** Artikel für die Artikel-Ansicht, gefiltert, sortiert und seitenweise */
export async function listArticles(opts: { q?: string; sort?: ArticleSort; desc?: boolean; vat?: number | null; deposit?: boolean; limit?: number; offset?: number } = {}) {
  const where: string[] = ["active = 1"];
  const params: Param[] = [];
  const term = (opts.q ?? "").trim().slice(0, 60);
  if (term) {
    where.push("(name LIKE ? ESCAPE '\\' OR brand LIKE ? ESCAPE '\\' OR ean LIKE ? ESCAPE '\\')");
    params.push(likeTerm(term), likeTerm(term), likeTerm(term));
  }
  if (opts.vat !== null && opts.vat !== undefined) {
    where.push("vat_rate = ?");
    params.push(opts.vat);
  }
  if (opts.deposit) where.push("deposit > 0");
  const col = { name: "name COLLATE NOCASE", preis: "price", marke: "brand COLLATE NOCASE", ean: "ean" }[opts.sort ?? "name"];
  const w = where.join(" AND ");
  const [c] = await select<{ n: number }>(`SELECT count(*) AS n FROM articles WHERE ${w}`, params);
  const rows = await select<ArticleRow>(`SELECT * FROM articles WHERE ${w} ORDER BY ${col} ${opts.desc ? "DESC" : "ASC"}, id LIMIT ? OFFSET ?`, [
    ...params,
    opts.limit ?? 100,
    opts.offset ?? 0,
  ]);
  return { rows: rows.map(toArticle), total: c?.n ?? 0 };
}

export async function dbStats() {
  const [r] = await select<{ articles: number; sales: number; open: number; z: number; users: number; parked: number }>(
    `SELECT (SELECT count(*) FROM articles WHERE active = 1) AS articles,
            (SELECT count(*) FROM sales) AS sales,
            (SELECT count(*) FROM sales WHERE z_report_id IS NULL) AS open,
            (SELECT count(*) FROM z_reports) AS z,
            (SELECT count(*) FROM users) AS users,
            (SELECT count(*) FROM parked_sales) AS parked`,
  );
  return r;
}

// ---------------------------------------------------------------- Schnelltasten

export const HOTKEY_COLORS = ["blau", "gruen", "gelb", "rot", "lila", "grau", "tuerkis", "orange"] as const;
export type HotkeyColor = (typeof HOTKEY_COLORS)[number];
export type Hotkey = { articleId: number; label: string; color: HotkeyColor; group: string };
export type HotkeyWithArticle = Hotkey & { article: KasseArticle | null };

export async function getHotkeys(): Promise<Hotkey[]> {
  const [r] = await select<{ value: string }>("SELECT value FROM settings WHERE key = 'hotkeys'");
  try {
    const list = JSON.parse(r?.value ?? "[]") as Partial<Hotkey>[];
    return Array.isArray(list)
      ? list
          .filter((h) => Number.isInteger(h.articleId))
          .map((h) => ({
            articleId: h.articleId!,
            label: typeof h.label === "string" ? h.label.slice(0, 40) : "",
            color: HOTKEY_COLORS.includes(h.color as HotkeyColor) ? (h.color as HotkeyColor) : "blau",
            group: typeof h.group === "string" ? h.group.trim().slice(0, 30) : "",
          }))
      : [];
  } catch {
    return [];
  }
}

export async function saveHotkeys(list: Hotkey[]) {
  await saveSettings({ hotkeys: JSON.stringify(list.map(({ articleId, label, color, group }) => ({ articleId, label, color, group }))) });
}

/** Schnelltasten mit den aktuellen (synchronisierten) Artikeldaten; nicht mehr vorhandene Artikel → article null */
export async function hotkeysWithArticles(): Promise<HotkeyWithArticle[]> {
  const keys = await getHotkeys();
  if (!keys.length) return [];
  const ids = keys.map((k) => k.articleId);
  const rows = await select<ArticleRow>(`SELECT * FROM articles WHERE active = 1 AND id IN (${inList(ids.length)})`, ids);
  const by = new Map(rows.map((r) => [r.id, toArticle(r)]));
  return keys.map((k) => ({ ...k, article: by.get(k.articleId) ?? null }));
}

// ---------------------------------------------------------------- Verkäufe

type SaleRow = {
  id: number;
  created_at: string;
  cashier: string;
  user_id: number | null;
  payment: Payment;
  total: number;
  card_amount: number;
  given: number | null;
  change: number | null;
  discount: number;
  kind: SaleKind;
  ref_sale_id: number | null;
  cancelled_by: number | null;
  note: string | null;
  z_report_id: number | null;
  register: RegisterId;
  bon_no: number;
};
/** Verkauf mit den Nummern der verknüpften Bons und des Z-Berichts (innerhalb der Kasse) */
type SaleDetailRow = SaleRow & { ref_no: number | null; cancelled_no: number | null; z_no: number | null };
const SALE_DETAIL = `SELECT s.*,
  (SELECT r.bon_no FROM sales r WHERE r.id = s.ref_sale_id) AS ref_no,
  (SELECT c.bon_no FROM sales c WHERE c.id = s.cancelled_by) AS cancelled_no,
  (SELECT z.z_no FROM z_reports z WHERE z.id = s.z_report_id) AS z_no
  FROM sales s`;
type ItemRow = {
  id: number;
  sale_id: number;
  article_id: number | null;
  ean: string | null;
  name: string;
  quantity: number;
  unit_price: number;
  deposit: number;
  vat_rate: number;
  discount: number;
  discount_pct: number | null;
};

const toLine = (i: ItemRow): SaleLine => ({
  articleId: i.article_id,
  ean: i.ean,
  name: i.name,
  quantity: i.quantity,
  unitPrice: i.unit_price,
  deposit: i.deposit,
  vatRate: i.vat_rate,
  discount: i.discount,
  ...(i.discount_pct ? { discountRule: { kind: "prozent" as const, value: i.discount_pct } } : {}),
});

/** Position im Warenkorb (wird beim Abschluss geprüft) */
export type CartLine = SaleLine & {
  free?: boolean; // freier Artikel (Betrag eingegeben)
  leergut?: boolean; // Leergut-Auszahlung
  priceChanged?: boolean; // Preis von Hand geändert
};

export type SaleInput = {
  user: { id: number; name: string };
  lines: CartLine[];
  cartDiscount: DiscountRule | null;
  payment: Payment;
  given: number | null;
  cardAmount: number | null;
  note?: string | null;
  register?: RegisterId; // Standard: Verkauf
};

export type SaleResult = { receipt: Receipt } | { error: string };

const VATS = [19, 7, 0];

/** Prüft die Positionen gegen die Artikeltabelle und liefert die endgültigen Positionen */
async function checkLines(lines: CartLine[]): Promise<SaleLine[] | { error: string }> {
  if (!lines.length) return { error: "Der Warenkorb ist leer." };
  if (lines.length > 300) return { error: "Zu viele Positionen." };
  const ids = [...new Set(lines.filter((l) => l.articleId !== null && !l.free && !l.leergut).map((l) => l.articleId!))];
  const rows = ids.length ? await select<ArticleRow>(`SELECT * FROM articles WHERE active = 1 AND id IN (${inList(ids.length)})`, ids) : [];
  const found = new Map(rows.map((r) => [r.id, toArticle(r)]));
  const out: SaleLine[] = [];
  for (const l of lines) {
    if (!Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > MAX_QUANTITY) return { error: "Ungültige Menge." };
    const rule = l.discountRule ?? null;
    if (l.leergut) {
      if (!Number.isInteger(l.deposit) || l.deposit >= 0 || l.deposit < -100_000 || !VATS.includes(l.vatRate)) return { error: "Ungültiger Leergut-Betrag." };
      out.push({ articleId: null, ean: null, name: l.name.slice(0, 60) || "Leergut", quantity: l.quantity, unitPrice: 0, deposit: l.deposit, vatRate: l.vatRate, discountRule: null });
      continue;
    }
    if (l.free || l.articleId === null) {
      if (!Number.isInteger(l.unitPrice) || l.unitPrice <= 0 || l.unitPrice > 1_000_000 || !VATS.includes(l.vatRate)) return { error: "Ungültiger freier Artikel." };
      out.push({ articleId: null, ean: null, name: l.name.slice(0, 60) || "Sonstiges", quantity: l.quantity, unitPrice: l.unitPrice, deposit: 0, vatRate: l.vatRate, discountRule: rule });
      continue;
    }
    const a = found.get(l.articleId);
    if (!a) return { error: `„${l.name}“ ist nach der Synchronisierung nicht mehr verkäuflich. Bitte entfernen.` };
    const base = lineFromArticle(a, l.quantity);
    if (l.priceChanged) {
      if (!Number.isInteger(l.unitPrice) || l.unitPrice < 0 || l.unitPrice > 1_000_000) return { error: "Ungültiger Preis." };
      base.unitPrice = l.unitPrice;
    }
    out.push({ ...base, discountRule: rule });
  }
  return out;
}

export async function completeSale(input: SaleInput): Promise<SaleResult> {
  const checked = await checkLines(input.lines);
  if ("error" in checked) return checked;
  const lines = finalizeLines(checked, input.cartDiscount);
  const totals = saleTotals(lines);
  const pay = settle(totals.total, input.payment, { given: input.given, cardAmount: input.cardAmount });
  if (!pay.ok) return { error: pay.error };
  const payment: Payment = totals.total < 0 ? (pay.card ? "karte" : "bar") : input.payment;
  return insertSale({
    user: input.user,
    lines,
    payment,
    total: totals.total,
    card: pay.card,
    given: pay.given,
    change: pay.change,
    discount: totals.discount,
    kind: "verkauf",
    refId: null,
    refNo: null,
    note: input.note ?? null,
    register: input.register ?? "verkauf",
  });
}

async function insertSale(s: {
  user: { id: number; name: string };
  lines: SaleLine[];
  payment: Payment;
  total: number;
  card: number;
  given: number | null;
  change: number | null;
  discount: number;
  kind: SaleKind;
  refId: number | null; // interne ID des Original-Bons
  refNo: number | null; // dessen Bon-Nr.
  note: string | null;
  register: RegisterId;
  extra?: Stmt[];
}): Promise<SaleResult> {
  const createdAt = new Date().toISOString();
  const stmts: Stmt[] = [
    {
      // Bon-Nr. fortlaufend je Kasse (in derselben Transaktion vergeben)
      sql: `INSERT INTO sales (created_at, cashier, user_id, payment, total, card_amount, given, change, discount, kind, ref_sale_id, note, register, bon_no)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(max(bon_no), 0) + 1 FROM sales WHERE register = ?))`,
      params: [createdAt, s.user.name, s.user.id, s.payment, s.total, s.card, s.given, s.change, s.discount, s.kind, s.refId, s.note, s.register, s.register],
    },
    ...s.lines.map((l) => ({
      sql: "INSERT INTO sale_items (sale_id, article_id, ean, name, quantity, unit_price, deposit, vat_rate, discount, discount_pct) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      params: [ref(0), l.articleId, l.ean, l.name, l.quantity, l.unitPrice, l.deposit, l.vatRate, l.discount ?? 0, l.discountRule?.kind === "prozent" ? l.discountRule.value : null] as Param[],
    })),
    ...(s.extra ?? []).map((e) => ({ ...e, params: (e.params ?? []).map((p) => (p === "$SALE" ? ref(0) : p)) })),
  ];
  const [saleId] = await batch(stmts);
  const [row] = await select<{ bon_no: number }>("SELECT bon_no FROM sales WHERE id = ?", [saleId]);
  return {
    receipt: {
      id: saleId,
      no: row?.bon_no ?? saleId,
      register: REGISTERS[s.register],
      createdAt,
      cashier: s.user.name,
      payment: s.payment,
      given: s.given,
      change: s.change,
      lines: s.lines,
      zReportNo: null,
      kind: s.kind,
      refNo: s.refNo,
      refId: s.refId,
      cardAmount: s.card,
      note: s.note,
    },
  };
}

function toReceipt(s: SaleDetailRow, items: ItemRow[]): Receipt {
  return {
    id: s.id,
    no: s.bon_no ?? s.id,
    register: registerInfo(s.register),
    createdAt: s.created_at,
    cashier: s.cashier,
    payment: s.payment,
    given: s.given,
    change: s.change,
    lines: items.map(toLine),
    zReportNo: s.z_no ?? s.z_report_id,
    kind: s.kind,
    refNo: s.ref_no,
    refId: s.ref_sale_id,
    cardAmount: s.card_amount,
    cancelledBy: s.cancelled_no,
    cancelledById: s.cancelled_by,
    note: s.note,
  };
}

export async function getReceipt(id: number): Promise<Receipt | null> {
  const [s] = await select<SaleDetailRow>(`${SALE_DETAIL} WHERE s.id = ?`, [id]);
  if (!s) return null;
  const items = await select<ItemRow>("SELECT * FROM sale_items WHERE sale_id = ? ORDER BY id", [id]);
  return toReceipt(s, items);
}

export async function lastReceipt(register: RegisterId = "verkauf"): Promise<Receipt | null> {
  const [s] = await select<{ id: number }>("SELECT id FROM sales WHERE register = ? ORDER BY id DESC LIMIT 1", [register]);
  return s ? getReceipt(s.id) : null;
}

export type SaleFilter = {
  from?: string; // YYYY-MM-DD
  to?: string;
  cashier?: string;
  payment?: Payment | "";
  kind?: SaleKind | "";
  status?: "offen" | "abgeschlossen" | "";
  q?: string; // Bon-Nr. oder Artikelname
  register?: RegisterId | "";
};

function saleWhere(f: SaleFilter): { sql: string; params: Param[] } {
  const where: string[] = [];
  const params: Param[] = [];
  if (f.from) {
    where.push("s.created_at >= ?");
    params.push(berlinDayStartUtc(f.from));
  }
  if (f.to) {
    where.push("s.created_at < ?");
    params.push(berlinDayStartUtc(nextDay(f.to)));
  }
  if (f.cashier) {
    where.push("s.cashier = ?");
    params.push(f.cashier);
  }
  if (f.payment) {
    where.push("s.payment = ?");
    params.push(f.payment);
  }
  if (f.kind) {
    where.push("s.kind = ?");
    params.push(f.kind);
  }
  if (f.register) {
    where.push("s.register = ?");
    params.push(f.register);
  }
  if (f.status === "offen") where.push("s.z_report_id IS NULL");
  if (f.status === "abgeschlossen") where.push("s.z_report_id IS NOT NULL");
  const q = (f.q ?? "").trim();
  if (q) {
    const bon = parseBonLabel(q);
    if (bon) {
      where.push(`((s.bon_no = ?${bon.register ? " AND s.register = ?" : ""}) OR EXISTS (SELECT 1 FROM sale_items i WHERE i.sale_id = s.id AND i.ean = ?))`);
      params.push(bon.no, ...(bon.register ? [bon.register] : []), q.trim());
    } else {
      where.push("EXISTS (SELECT 1 FROM sale_items i WHERE i.sale_id = s.id AND i.name LIKE ? ESCAPE '\\')");
      params.push(likeTerm(q));
    }
  }
  return { sql: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
}

export type SaleListRow = SaleDetailRow & { item_count: number };

export async function listSales(f: SaleFilter = {}, limit = 50, offset = 0) {
  const w = saleWhere(f);
  const [c] = await select<{ n: number; sum: number }>(`SELECT count(*) AS n, COALESCE(sum(s.total), 0) AS sum FROM sales s ${w.sql}`, w.params);
  const rows = await select<SaleListRow>(
    `SELECT s.*, COALESCE((SELECT sum(quantity) FROM sale_items i WHERE i.sale_id = s.id AND NOT (i.unit_price = 0 AND i.deposit < 0)), 0) AS item_count,
       (SELECT r.bon_no FROM sales r WHERE r.id = s.ref_sale_id) AS ref_no,
       (SELECT c.bon_no FROM sales c WHERE c.id = s.cancelled_by) AS cancelled_no,
       (SELECT z.z_no FROM z_reports z WHERE z.id = s.z_report_id) AS z_no
     FROM sales s ${w.sql} ORDER BY s.id DESC LIMIT ? OFFSET ?`,
    [...w.params, limit, offset],
  );
  return { rows, total: c?.n ?? 0, sum: c?.sum ?? 0 };
}

export async function listCashierNames(): Promise<string[]> {
  const rows = await select<{ cashier: string }>("SELECT DISTINCT cashier FROM sales ORDER BY cashier COLLATE NOCASE");
  return rows.map((r) => r.cashier);
}

/** Verkäufe mit Positionen (für Statistik, Z-Bericht, Export) */
async function salesWithItems(where: string, params: Param[]): Promise<{ sales: SaleRow[]; items: Map<number, ItemRow[]> }> {
  const sales = await select<SaleRow>(`SELECT * FROM sales s ${where} ORDER BY s.id`, params);
  const items = new Map<number, ItemRow[]>();
  if (!sales.length) return { sales, items };
  const rows = await select<ItemRow>(`SELECT i.* FROM sale_items i JOIN sales s ON s.id = i.sale_id ${where} ORDER BY i.id`, params);
  for (const i of rows) items.set(i.sale_id, [...(items.get(i.sale_id) ?? []), i]);
  return { sales, items };
}

const toZSale = (s: SaleRow, items: ItemRow[]): ZSale => ({
  id: s.id,
  no: s.bon_no ?? s.id,
  createdAt: s.created_at,
  cashier: s.cashier,
  payment: s.payment,
  lines: items.map(toLine),
  kind: s.kind,
  cardAmount: s.card_amount,
});

export async function salesInRange(from: string, to: string, register: RegisterId | "" = ""): Promise<ZSale[]> {
  const w = saleWhere({ from, to, register });
  const { sales, items } = await salesWithItems(w.sql, w.params);
  return sales.map((s) => toZSale(s, items.get(s.id) ?? []));
}

/**
 * Einzelnen Bon löschen (nur Administrator; für Testdaten). Die folgenden Bons derselben Kasse rücken nach,
 * damit die Bon-Nummern lückenlos bleiben (z. B. 1, 2, 3 → Bon 2 löschen → 1, 2).
 */
export function deleteSaleStatements(id: number, register: RegisterId, bonNo: number): Stmt[] {
  return [
    // Fremdschlüssel erst am Ende der Transaktion prüfen (Nummern werden kurz verschoben)
    { sql: "PRAGMA defer_foreign_keys = ON" },
    { sql: "UPDATE sales SET cancelled_by = NULL WHERE cancelled_by = ?", params: [id] },
    { sql: "UPDATE sales SET ref_sale_id = NULL WHERE ref_sale_id = ?", params: [id] },
    { sql: "DELETE FROM sale_items WHERE sale_id = ?", params: [id] },
    { sql: "DELETE FROM sales WHERE id = ?", params: [id] },
    // in zwei Schritten (über negative Zahlen), damit keine Nummer doppelt vorkommt
    { sql: "UPDATE sales SET id = -(id - 1) WHERE id > ?", params: [id] },
    { sql: "UPDATE sales SET id = -id WHERE id < 0" },
    { sql: "UPDATE sale_items SET sale_id = sale_id - 1 WHERE sale_id > ?", params: [id] },
    { sql: "UPDATE sales SET ref_sale_id = ref_sale_id - 1 WHERE ref_sale_id > ?", params: [id] },
    { sql: "UPDATE sales SET cancelled_by = cancelled_by - 1 WHERE cancelled_by > ?", params: [id] },
    { sql: "UPDATE sqlite_sequence SET seq = (SELECT COALESCE(max(id), 0) FROM sales) WHERE name = 'sales'" },
    // Bon-Nummern der Kasse nachrücken (ebenfalls über negative Zahlen)
    { sql: "UPDATE sales SET bon_no = -(bon_no - 1) WHERE register = ? AND bon_no > ?", params: [register, bonNo] },
    { sql: "UPDATE sales SET bon_no = -bon_no WHERE register = ? AND bon_no < 0", params: [register] },
  ];
}

export async function deleteSale(id: number) {
  const [s] = await select<{ register: RegisterId; bon_no: number }>("SELECT register, bon_no FROM sales WHERE id = ?", [id]);
  if (!s) return;
  await batch(deleteSaleStatements(id, s.register, s.bon_no));
}

/** Alle Verkäufe löschen; Bon-Nummern (und ggf. Z-Nummern) beginnen danach wieder bei 1. */
export async function deleteAllSales(withZ: boolean) {
  const stmts: Stmt[] = [
    { sql: "DELETE FROM sale_items" },
    { sql: "DELETE FROM sales" },
    { sql: "DELETE FROM sqlite_sequence WHERE name IN ('sales', 'sale_items')" },
  ];
  if (withZ) {
    stmts.push(
      { sql: "DELETE FROM cash_movements" },
      { sql: "DELETE FROM z_reports" },
      { sql: "DELETE FROM sqlite_sequence WHERE name IN ('z_reports', 'cash_movements')" },
    );
  }
  await batch(stmts);
}

// ---------------------------------------------------------------- Storno & Retoure

export type RefundLine = SaleLine & { index: number; returnable: number };

/** Positionen eines Bons mit der noch zurücknehmbaren Menge */
export async function refundable(id: number): Promise<{ receipt: Receipt; lines: RefundLine[] } | null> {
  const receipt = await getReceipt(id);
  if (!receipt) return null;
  const refunds = await select<ItemRow>(
    "SELECT i.* FROM sale_items i JOIN sales s ON s.id = i.sale_id WHERE s.ref_sale_id = ? AND s.kind IN ('storno', 'retoure')",
    [id],
  );
  const used = new Map<string, number>();
  const key = (l: { articleId: number | null; name: string; unitPrice: number }) => `${l.articleId ?? ""}|${l.name}|${l.unitPrice}`;
  for (const r of refunds) used.set(key(toLine(r)), (used.get(key(toLine(r))) ?? 0) - r.quantity);
  const lines = receipt.lines.map((l, index) => {
    const k = key(l);
    const done = Math.min(l.quantity, used.get(k) ?? 0);
    used.set(k, (used.get(k) ?? 0) - done);
    return { ...l, index, returnable: receipt.kind === "verkauf" ? Math.max(0, l.quantity - done) : 0 };
  });
  return { receipt, lines };
}

/**
 * Storno (ganzer Bon) oder Retoure (einzelne Mengen). Erzeugt einen Bon mit negativen Mengen.
 * Rabatte werden anteilig zurückgerechnet.
 */
export async function createRefund(input: {
  saleId: number;
  user: { id: number; name: string };
  quantities: Record<number, number> | "alle"; // Positionsindex → Menge
  payment: "bar" | "karte";
  note?: string | null;
}): Promise<SaleResult> {
  const data = await refundable(input.saleId);
  if (!data) return { error: "Bon nicht gefunden." };
  const { receipt } = data;
  if (receipt.kind !== "verkauf") return { error: "Stornos und Retouren können nicht erneut storniert werden." };
  if (receipt.cancelledBy) return { error: `Dieser Bon wurde bereits mit Bon-Nr. ${bonLabel(receipt.cancelledBy, receipt.register)} storniert.` };
  const all = input.quantities === "alle";
  if (all && data.lines.some((l) => l.returnable < l.quantity)) return { error: "Aus diesem Bon wurden schon Artikel zurückgenommen. Bitte „Retoure“ für den Rest nutzen." };
  const lines: SaleLine[] = [];
  for (const l of data.lines) {
    const q = all ? l.quantity : Math.trunc((input.quantities as Record<number, number>)[l.index] ?? 0);
    if (q <= 0) continue;
    if (q > l.returnable) return { error: `„${l.name}“: höchstens ${l.returnable} Stück zurücknehmbar.` };
    lines.push({
      articleId: l.articleId,
      ean: l.ean,
      name: l.name,
      quantity: -q,
      unitPrice: l.unitPrice,
      deposit: l.deposit,
      vatRate: l.vatRate,
      discount: -Math.round(((l.discount ?? 0) * q) / l.quantity),
    });
  }
  if (!lines.length) return { error: "Bitte mindestens eine Menge wählen." };
  const totals = saleTotals(lines);
  const pay = settle(totals.total, input.payment);
  if (!pay.ok) return { error: pay.error };
  const kind: SaleKind = all ? "storno" : "retoure";
  return insertSale({
    user: input.user,
    lines,
    payment: input.payment,
    total: totals.total,
    card: pay.card,
    given: pay.given,
    change: pay.change,
    discount: totals.discount,
    kind,
    refId: receipt.id!,
    refNo: receipt.no,
    note: input.note ?? null,
    register: receipt.register?.id ?? "verkauf",
    extra: all ? [{ sql: "UPDATE sales SET cancelled_by = ? WHERE id = ?", params: ["$SALE", receipt.id!] }] : [],
  });
}

// ---------------------------------------------------------------- Geparkte Bons

export type ParkedData = { lines: CartLine[]; cartDiscount: DiscountRule | null };
export type Parked = { id: number; created_at: string; cashier: string; note: string | null; data: ParkedData; total: number; items: number };

export async function parkSale(cashier: string, data: ParkedData, note: string | null) {
  await batch([
    { sql: "INSERT INTO parked_sales (created_at, cashier, note, data) VALUES (?, ?, ?, ?)", params: [new Date().toISOString(), cashier, note, JSON.stringify(data)] },
  ]);
}

export async function listParked(): Promise<Parked[]> {
  const rows = await select<{ id: number; created_at: string; cashier: string; note: string | null; data: string }>("SELECT * FROM parked_sales ORDER BY id");
  return rows.flatMap((r) => {
    try {
      const data = JSON.parse(r.data) as ParkedData;
      const lines = finalizeLines(data.lines, data.cartDiscount);
      const t = saleTotals(lines);
      return [{ ...r, data, total: t.total, items: t.itemCount }];
    } catch {
      return [];
    }
  });
}

export async function deleteParked(id: number) {
  await batch([{ sql: "DELETE FROM parked_sales WHERE id = ?", params: [id] }]);
}

// ---------------------------------------------------------------- Kassenbuch

export type CashKind = "anfang" | "einlage" | "entnahme";
export const CASH_KIND_LABEL: Record<CashKind, string> = { anfang: "Anfangsbestand", einlage: "Einlage", entnahme: "Entnahme" };
export type CashMovement = { id: number; created_at: string; cashier: string; kind: CashKind; amount: number; note: string | null; z_report_id: number | null };

export async function addCashMovement(kind: CashKind, amount: number, note: string | null, cashier: string) {
  if (!Number.isInteger(amount) || amount <= 0 || amount > 10_000_000) throw new Error("Bitte einen gültigen Betrag eingeben.");
  await batch([
    { sql: "INSERT INTO cash_movements (created_at, cashier, kind, amount, note) VALUES (?, ?, ?, ?, ?)", params: [new Date().toISOString(), cashier, kind, amount, note] },
  ]);
}

export async function listCashMovements(openOnly = true): Promise<CashMovement[]> {
  return select<CashMovement>(`SELECT * FROM cash_movements ${openOnly ? "WHERE z_report_id IS NULL" : ""} ORDER BY id DESC LIMIT 500`);
}

export async function deleteCashMovement(id: number) {
  await batch([{ sql: "DELETE FROM cash_movements WHERE id = ? AND z_report_id IS NULL", params: [id] }]);
}

/** Beginn des offenen Zeitraums der Verkaufskasse (Ende des letzten Z-Berichts) */
async function lastZEnd(register: RegisterId): Promise<string | null> {
  const [last] = await select<{ period_to: string }>("SELECT period_to FROM z_reports WHERE register = ? ORDER BY id DESC LIMIT 1", [register]);
  return last?.period_to ?? null;
}

/** Bar-Einnahmen der anderen Kassen, die seit dem letzten Z-Bericht der Verkaufskasse in dieselbe Schublade gingen */
async function otherCash(): Promise<{ label: string; amount: number }[]> {
  const since = await lastZEnd("verkauf");
  const rows = await select<{ register: RegisterId; cash: number }>(
    `SELECT register, COALESCE(sum(total - card_amount), 0) AS cash FROM sales
     WHERE register <> 'verkauf' ${since ? "AND created_at > ?" : ""} GROUP BY register`,
    since ? [since] : [],
  );
  return rows.filter((r) => r.cash !== 0).map((r) => ({ label: registerInfo(r.register).label, amount: r.cash }));
}

/**
 * Offener Kassenbestand seit dem letzten Z-Bericht. Die Schublade ist gemeinsam: Kassenbuch und Bestand laufen
 * über die Verkaufskasse, Bar-Einnahmen der Augenbrauen-Kasse werden als eigene Zeile mitgezählt.
 */
export async function openCash() {
  const [m] = await select<{ opening: number; deposits: number; withdrawals: number; n: number }>(
    `SELECT COALESCE(sum(CASE WHEN kind = 'anfang' THEN amount END), 0) AS opening,
            COALESCE(sum(CASE WHEN kind = 'einlage' THEN amount END), 0) AS deposits,
            COALESCE(sum(CASE WHEN kind = 'entnahme' THEN amount END), 0) AS withdrawals,
            count(CASE WHEN kind = 'anfang' THEN 1 END) AS n
     FROM cash_movements WHERE z_report_id IS NULL`,
  );
  const [s] = await select<{ cash: number }>("SELECT COALESCE(sum(total - card_amount), 0) AS cash FROM sales WHERE z_report_id IS NULL AND register = 'verkauf'");
  const other = await otherCash();
  const otherSum = other.reduce((a, o) => a + o.amount, 0);
  const expected = m.opening + s.cash + otherSum + m.deposits - m.withdrawals;
  return { opening: m.opening, deposits: m.deposits, withdrawals: m.withdrawals, cashSales: s.cash, other, expected, hasOpening: m.n > 0 };
}

// ---------------------------------------------------------------- Z-Bericht (je Kasse)

export async function openSales(register: RegisterId = "verkauf"): Promise<ZSale[]> {
  const { sales, items } = await salesWithItems("WHERE s.z_report_id IS NULL AND s.register = ?", [register]);
  return sales.map((s) => toZSale(s, items.get(s.id) ?? []));
}

export async function openPeriodStart(open: ZSale[], register: RegisterId = "verkauf"): Promise<string | null> {
  const last = await lastZEnd(register);
  const [mov] = register === "verkauf" ? await select<{ t: string | null }>("SELECT min(created_at) AS t FROM cash_movements WHERE z_report_id IS NULL") : [{ t: null }];
  const first = [open[0]?.createdAt, mov?.t].filter(Boolean).sort()[0] ?? null;
  return last ?? first;
}

async function zMeta(register: RegisterId, counted: number | null) {
  if (register !== "verkauf") return { register: REGISTERS[register] };
  const cash = await openCash();
  return { register: REGISTERS[register], cash: { opening: cash.opening, deposits: cash.deposits, withdrawals: cash.withdrawals, counted, other: cash.other } };
}

export async function xPreview(createdBy: string, counted: number | null = null, register: RegisterId = "verkauf"): Promise<ZSummary> {
  const open = await openSales(register);
  const now = new Date().toISOString();
  return buildZSummary(open, {
    zNo: null,
    createdAt: now,
    createdBy,
    periodFrom: await openPeriodStart(open, register),
    periodTo: now,
    ...(await zMeta(register, counted)),
  });
}

/** Erstellt den Z-Bericht einer Kasse und schließt ihre offenen Verkäufe ab (Verkauf: auch die Kassenbuchungen). */
export async function createZReport(createdBy: string, counted: number | null, register: RegisterId = "verkauf"): Promise<{ id: number; zNo: number } | { error: string }> {
  const open = await openSales(register);
  const movements = register === "verkauf" ? await listCashMovements(true) : [];
  if (!open.length && !movements.length) return { error: `Es gibt keine offenen Verkäufe${register === "verkauf" ? " oder Kassenbuchungen" : ""} seit dem letzten Z-Bericht.` };
  const [next] = await select<{ n: number }>("SELECT COALESCE(max(z_no), 0) + 1 AS n FROM z_reports WHERE register = ?", [register]);
  const now = new Date().toISOString();
  const periodFrom = await openPeriodStart(open, register);
  const summary = buildZSummary(open, { zNo: next.n, createdAt: now, createdBy, periodFrom, periodTo: now, ...(await zMeta(register, counted)) });
  const ids = open.map((s) => s.id);
  const [zId] = await batch([
    {
      sql: "INSERT INTO z_reports (created_at, created_by, period_from, period_to, summary, register, z_no) VALUES (?, ?, ?, ?, ?, ?, ?)",
      params: [now, createdBy, periodFrom, now, JSON.stringify(summary), register, next.n],
    },
    ...(ids.length ? [{ sql: `UPDATE sales SET z_report_id = ? WHERE id IN (${inList(ids.length)})`, params: [ref(0), ...ids] }] : []),
    ...(register === "verkauf" ? [{ sql: "UPDATE cash_movements SET z_report_id = ? WHERE z_report_id IS NULL", params: [ref(0)] }] : []),
  ]);
  return { id: zId, zNo: next.n };
}

export type ZRow = { id: number; created_at: string; created_by: string | null; period_from: string | null; period_to: string; summary: string; register: RegisterId; z_no: number };

export async function listZReports(register: RegisterId | "" = "") {
  return register ? select<ZRow>("SELECT * FROM z_reports WHERE register = ? ORDER BY id DESC", [register]) : select<ZRow>("SELECT * FROM z_reports ORDER BY id DESC");
}

export async function getZReport(id: number): Promise<ZSummary | null> {
  const [r] = await select<ZRow>("SELECT * FROM z_reports WHERE id = ?", [id]);
  return r ? parseZSummary(r.summary) : null;
}

/** Z-Bericht löschen (nur Administrator); die enthaltenen Verkäufe und Buchungen werden wieder offen. */
export async function deleteZReport(id: number) {
  await batch([
    { sql: "UPDATE sales SET z_report_id = NULL WHERE z_report_id = ?", params: [id] },
    { sql: "UPDATE cash_movements SET z_report_id = NULL WHERE z_report_id = ?", params: [id] },
    { sql: "DELETE FROM z_reports WHERE id = ?", params: [id] },
    { sql: "DELETE FROM sqlite_sequence WHERE name = 'z_reports' AND NOT EXISTS (SELECT 1 FROM z_reports)" },
  ]);
}

// ---------------------------------------------------------------- Export (CSV)

export async function exportSalesCsv(f: SaleFilter, perItem: boolean) {
  const w = saleWhere(f);
  const { sales, items } = await salesWithItems(w.sql, w.params);
  const date = (iso: string) => new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin" });
  const byId = new Map(sales.map((x) => [x.id, x.bon_no]));
  const zNo = new Map((await select<{ id: number; z_no: number }>("SELECT id, z_no FROM z_reports")).map((z) => [z.id, z.z_no]));
  if (!perItem) {
    return toCsv([
      ["Kasse", "Bon-Nr.", "Datum", "Kassierer", "Art", "Bezug", "Zahlart", "Summe", "davon Karte", "Rabatt", "Z-Bericht"],
      ...sales.map((s) => {
        const r = registerInfo(s.register);
        return [r.label, bonLabel(s.bon_no, r), date(s.created_at), s.cashier, s.kind, s.ref_sale_id ? bonLabel(byId.get(s.ref_sale_id) ?? s.ref_sale_id, r) : "", s.payment, centsCsv(s.total), centsCsv(s.card_amount), centsCsv(s.discount), zNo.get(s.z_report_id ?? -1) ?? ""];
      }),
    ]);
  }
  const rows: (string | number)[][] = [["Kasse", "Bon-Nr.", "Datum", "Kassierer", "Art", "EAN", "Artikel", "Menge", "Einzelpreis", "Pfand", "Rabatt", "MwSt %", "Summe"]];
  for (const s of sales) {
    for (const i of items.get(s.id) ?? []) {
      const l = toLine(i);
      rows.push([registerInfo(s.register).label, bonLabel(s.bon_no, registerInfo(s.register)), date(s.created_at), s.cashier, s.kind, i.ean ?? "", i.name, i.quantity, centsCsv(i.unit_price), centsCsv(i.deposit), centsCsv(i.discount), i.vat_rate, centsCsv(lineTotal(l))]);
    }
  }
  return toCsv(rows);
}

export async function exportZCsv() {
  const list = await listZReports();
  const rows: (string | number)[][] = [["Kasse", "Z-Nr.", "Erstellt", "Von", "Bis", "Bons", "Umsatz", "Bar", "Karte", "Pfand", "Stornos", "Rabatte", "Soll-Bestand", "Gezählt", "Differenz"]];
  for (const r of list) {
    const z = parseZSummary(r.summary);
    if (!z) continue;
    rows.push([
      registerInfo(r.register).label,
      r.z_no ?? r.id,
      r.created_at,
      r.period_from ?? "",
      r.period_to,
      z.receiptCount,
      centsCsv(z.totalGross),
      centsCsv(z.payments.bar.amount),
      centsCsv(z.payments.karte.amount),
      centsCsv(z.depositTotal),
      centsCsv(z.refunds?.amount ?? 0),
      centsCsv(z.discountTotal ?? 0),
      z.cash ? centsCsv(z.cash.expected) : "",
      z.cash?.counted !== null && z.cash?.counted !== undefined ? centsCsv(z.cash.counted) : "",
      z.cash?.difference !== null && z.cash?.difference !== undefined ? centsCsv(z.cash.difference) : "",
    ]);
  }
  return toCsv(rows);
}

export async function exportArticlesCsv() {
  const rows = await select<ArticleRow>("SELECT * FROM articles WHERE active = 1 ORDER BY name COLLATE NOCASE");
  return toCsv([["EAN", "Artikel", "Marke", "VK brutto", "Pfand", "MwSt %"], ...rows.map((a) => [a.ean ?? "", a.name, a.brand ?? "", centsCsv(a.price), centsCsv(a.deposit), a.vat_rate])]);
}

// ---------------------------------------------------------------- Datensicherung

const BACKUP_TABLES: Record<string, string[]> = {
  settings: ["key", "value"],
  users: ["id", "name", "pin_hash", "role", "active", "created_at"],
  articles: ["id", "ean", "name", "brand", "price", "deposit", "vat_rate", "active", "image"],
  z_reports: ["id", "created_at", "created_by", "period_from", "period_to", "summary", "register", "z_no"],
  sales: ["id", "created_at", "cashier", "user_id", "payment", "total", "card_amount", "given", "change", "discount", "kind", "ref_sale_id", "cancelled_by", "note", "z_report_id", "register", "bon_no"],
  sale_items: ["id", "sale_id", "article_id", "ean", "name", "quantity", "unit_price", "deposit", "vat_rate", "discount", "discount_pct"],
  cash_movements: ["id", "created_at", "cashier", "kind", "amount", "note", "z_report_id"],
  parked_sales: ["id", "created_at", "cashier", "note", "data"],
};

export async function createBackup(appVersion: string) {
  const tables: Record<string, unknown[]> = {};
  for (const [t, cols] of Object.entries(BACKUP_TABLES)) tables[t] = await select(`SELECT ${cols.join(", ")} FROM ${t}`);
  return JSON.stringify({ app: "singhs-mart-kasse", format: 1, appVersion, createdAt: new Date().toISOString(), tables });
}

/** Datensicherung einspielen – ersetzt alle Daten der Kasse */
export async function restoreBackup(json: string) {
  let data: { app?: string; format?: number; tables?: Record<string, Record<string, unknown>[]> };
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error("Die Datei ist keine gültige Datensicherung.");
  }
  if (data.app !== "singhs-mart-kasse" || data.format !== 1 || !data.tables) throw new Error("Die Datei ist keine Datensicherung dieser Kasse.");
  const order = ["settings", "users", "articles", "z_reports", "sales", "sale_items", "cash_movements", "parked_sales"];
  const stmts: Stmt[] = [...order].reverse().map((t) => ({ sql: `DELETE FROM ${t}` }));
  stmts.push({ sql: "DELETE FROM sqlite_sequence" });
  for (const t of order) {
    const cols = BACKUP_TABLES[t];
    for (const row of data.tables[t] ?? []) {
      if (!row || typeof row !== "object") continue;
      const present = cols.filter((c) => c in row);
      if (!present.length) continue;
      stmts.push({
        sql: `INSERT INTO ${t} (${present.join(", ")}) VALUES (${inList(present.length)})`,
        params: present.map((c) => {
          const v = row[c];
          return v === null || typeof v === "number" || typeof v === "string" ? v : JSON.stringify(v);
        }),
      });
    }
  }
  // Sicherungen vor 0.9: Nummern innerhalb der Kasse = bisherige Nummern
  stmts.push({ sql: "UPDATE sales SET bon_no = id WHERE bon_no IS NULL" }, { sql: "UPDATE z_reports SET z_no = id WHERE z_no IS NULL" });
  for (const t of ["users", "z_reports", "sales", "sale_items", "cash_movements", "parked_sales"]) {
    stmts.push({ sql: `INSERT INTO sqlite_sequence (name, seq) SELECT '${t}', COALESCE(max(id), 0) FROM ${t}` });
  }
  if (!(data.tables.users ?? []).length) throw new Error("Die Datensicherung enthält keine Benutzer.");
  await batch(stmts);
}
