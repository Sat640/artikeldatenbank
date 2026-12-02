/**
 * Rechenlogik der Testkasse. Alle Beträge sind ganze Cent (number), damit keine
 * Rundungsfehler entstehen. Die Datei ist rein (keine Imports, keine Seiteneffekte) und
 * wird auch von der Windows-Kasse in `kasse-app/` verwendet.
 */

export const TEST_NOTICE = "TESTKASSE – kein gültiger Beleg";

export type Payment = "bar" | "karte";
export const PAYMENTS: Payment[] = ["bar", "karte"];
export const PAYMENT_LABEL: Record<Payment, string> = { bar: "Bar", karte: "Karte" };

export const MAX_QUANTITY = 999;

/** Kennbuchstaben der MwSt-Sätze auf dem Bon */
export function vatLetter(rate: number) {
  return rate === 19 ? "A" : rate === 7 ? "B" : rate === 0 ? "C" : "D";
}

// ---------------------------------------------------------------- Beträge

/** "1.99", 1.99, "1,99" → 199 Cent; leer/ungültig → null */
export function toCents(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).trim().replace(",", "."));
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100 + (n >= 0 ? 1e-7 : -1e-7));
}

/**
 * Eingabe eines Betrags durch den Benutzer: "20", "20,5", "20,50", "1.234,56", "12.5", "€ 5".
 * Liefert Cent oder null bei ungültiger/negativer Eingabe.
 */
export function parseEuro(input: string): number | null {
  let s = input.replace(/[€\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  return toCents(s);
}

/** 199 → "1,99 €" */
export function fmtCents(c: number | null | undefined): string {
  if (c === null || c === undefined || !Number.isFinite(c)) return "–";
  const neg = c < 0;
  const abs = Math.abs(Math.round(c));
  const euros = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const cents = String(abs % 100).padStart(2, "0");
  return `${neg ? "-" : ""}${euros},${cents} €`;
}

// ---------------------------------------------------------------- Positionen

export type SaleLine = {
  articleId: number | null;
  ean: string | null;
  name: string;
  quantity: number;
  unitPrice: number; // VK brutto je Stück (Cent), ohne Pfand
  deposit: number; // Pfand je Stück (Cent)
  vatRate: number; // 19 | 7 | 0
};

/** Artikel, wie ihn die Kasse kennt (aus der Datenbank bzw. der Synchronisierung). */
export type KasseArticle = {
  id: number;
  ean: string | null;
  name: string;
  brand: string | null;
  price: number; // Cent
  deposit: number; // Cent
  vatRate: number;
};

/** Baut aus Datenbankwerten (numeric als String) einen Kassenartikel; ohne gültigen Preis → null. */
export function kasseArticleFrom(a: {
  id: number;
  ean: string | null;
  name: string;
  brand?: string | null;
  salePriceGross: string | number | null;
  depositAmount: string | number | null;
  vatRate: number;
}): KasseArticle | null {
  const price = toCents(a.salePriceGross);
  if (price === null || price < 0) return null;
  const deposit = toCents(a.depositAmount);
  return {
    id: a.id,
    ean: a.ean,
    name: a.name,
    brand: a.brand ?? null,
    price,
    deposit: deposit !== null && deposit > 0 ? deposit : 0,
    vatRate: [19, 7, 0].includes(a.vatRate) ? a.vatRate : 19,
  };
}

export function lineFromArticle(a: KasseArticle, quantity = 1): SaleLine {
  return {
    articleId: a.id,
    ean: a.ean,
    name: a.brand && !a.name.toLowerCase().includes(a.brand.toLowerCase()) ? `${a.brand} ${a.name}` : a.name,
    quantity,
    unitPrice: a.price,
    deposit: a.deposit,
    vatRate: a.vatRate,
  };
}

/** Summe einer Position inkl. Pfand */
export function lineTotal(l: SaleLine) {
  return l.quantity * (l.unitPrice + l.deposit);
}

export function clampQuantity(q: number) {
  if (!Number.isFinite(q)) return 1;
  return Math.max(0, Math.min(MAX_QUANTITY, Math.trunc(q)));
}

/** Legt einen Artikel in den Warenkorb; ist er schon drin, wird die Menge erhöht. */
export function addToCart(lines: SaleLine[], a: KasseArticle, quantity = 1): SaleLine[] {
  const idx = lines.findIndex((l) => l.articleId === a.id);
  if (idx === -1) return [...lines, lineFromArticle(a, clampQuantity(quantity))];
  return setQuantity(lines, idx, lines[idx].quantity + quantity);
}

/** Setzt die Menge einer Position; 0 oder weniger entfernt sie. */
export function setQuantity(lines: SaleLine[], index: number, quantity: number): SaleLine[] {
  const q = clampQuantity(quantity);
  if (q <= 0) return lines.filter((_, i) => i !== index);
  return lines.map((l, i) => (i === index ? { ...l, quantity: q } : l));
}

// ---------------------------------------------------------------- Summen & MwSt

export type VatRow = { rate: number; net: number; vat: number; gross: number };

/**
 * MwSt je Satz. Das Pfand wird mit dem Satz des Artikels versteuert und ist daher im Brutto
 * des jeweiligen Satzes enthalten. Gerechnet wird je Satz aus der Brutto-Summe (wie auf Kassenbons üblich).
 */
export function vatBreakdown(lines: SaleLine[]): VatRow[] {
  const gross = new Map<number, number>();
  for (const l of lines) gross.set(l.vatRate, (gross.get(l.vatRate) ?? 0) + lineTotal(l));
  return [...gross.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([rate, g]) => {
      const net = Math.round((g * 100) / (100 + rate));
      return { rate, net, vat: g - net, gross: g };
    });
}

export type SaleTotals = {
  total: number; // Brutto inkl. Pfand
  goods: number; // Brutto ohne Pfand
  deposit: number; // Pfand gesamt
  itemCount: number; // Anzahl Artikel (Stück)
  vat: VatRow[];
};

export function saleTotals(lines: SaleLine[]): SaleTotals {
  let total = 0;
  let deposit = 0;
  let itemCount = 0;
  for (const l of lines) {
    total += lineTotal(l);
    deposit += l.quantity * l.deposit;
    itemCount += l.quantity;
  }
  return { total, goods: total - deposit, deposit, itemCount, vat: vatBreakdown(lines) };
}

// ---------------------------------------------------------------- Bezahlen

/** Rückgeld oder null, wenn zu wenig gegeben wurde */
export function changeFor(total: number, given: number | null): number | null {
  if (given === null || given < total) return null;
  return given - total;
}

export const QUICK_NOTES = [500, 1000, 2000, 5000];

/** Schnellbuttons: "Passend" und 5/10/20/50 €; Scheine unter der Summe sind nicht wählbar. */
export function quickAmounts(total: number): { label: string; cents: number; enabled: boolean }[] {
  return [
    { label: "Passend", cents: total, enabled: total > 0 },
    ...QUICK_NOTES.map((c) => ({ label: `${c / 100} €`, cents: c, enabled: total > 0 && c >= total })),
  ];
}

export type PaymentCheck = { ok: true; given: number | null; change: number | null } | { ok: false; error: string };

/** Prüft die Zahlung. Bei Karte gibt es kein "gegeben" und kein Rückgeld. */
export function checkPayment(total: number, payment: Payment, given: number | null): PaymentCheck {
  if (!PAYMENTS.includes(payment)) return { ok: false, error: "Unbekannte Zahlart." };
  if (payment === "karte") return { ok: true, given: null, change: null };
  if (given === null) return { ok: false, error: "Bitte den gegebenen Betrag eingeben." };
  if (given > 10_000_00) return { ok: false, error: "Der gegebene Betrag ist zu hoch." };
  const change = changeFor(total, given);
  if (change === null) return { ok: false, error: `Zu wenig gegeben: Es fehlen ${fmtCents(total - given)}.` };
  return { ok: true, given, change };
}

// ---------------------------------------------------------------- Bon

export type Receipt = {
  no: number;
  createdAt: string; // ISO
  cashier: string;
  payment: Payment;
  given: number | null;
  change: number | null;
  lines: SaleLine[];
  zReportNo?: number | null;
};

// ---------------------------------------------------------------- Z-Bericht

export type ZSale = {
  id: number;
  createdAt: string; // ISO
  cashier: string;
  payment: Payment;
  lines: SaleLine[];
};

export type ZSummary = {
  version: 1;
  zNo: number | null; // null = X-Vorschau
  createdAt: string;
  createdBy: string | null;
  periodFrom: string | null;
  periodTo: string;
  receiptCount: number;
  firstReceipt: number | null;
  lastReceipt: number | null;
  itemCount: number;
  totalGross: number;
  depositTotal: number;
  vat: VatRow[];
  payments: Record<Payment, { amount: number; count: number }>;
  cashiers: { name: string; amount: number; count: number }[];
  topArticles: { name: string; ean: string | null; quantity: number; amount: number }[];
};

export function buildZSummary(
  sales: ZSale[],
  meta: { zNo: number | null; createdAt: string; createdBy: string | null; periodFrom: string | null; periodTo: string },
): ZSummary {
  const allLines = sales.flatMap((s) => s.lines);
  const totals = saleTotals(allLines);
  const payments: ZSummary["payments"] = { bar: { amount: 0, count: 0 }, karte: { amount: 0, count: 0 } };
  const cashiers = new Map<string, { amount: number; count: number }>();
  const articles = new Map<string, { name: string; ean: string | null; quantity: number; amount: number }>();

  for (const s of sales) {
    const t = saleTotals(s.lines).total;
    const p = payments[s.payment] ?? payments.bar;
    p.amount += t;
    p.count += 1;
    const c = cashiers.get(s.cashier) ?? { amount: 0, count: 0 };
    c.amount += t;
    c.count += 1;
    cashiers.set(s.cashier, c);
    for (const l of s.lines) {
      const key = l.articleId !== null ? `id:${l.articleId}` : l.ean ? `ean:${l.ean}` : `name:${l.name}`;
      const a = articles.get(key) ?? { name: l.name, ean: l.ean, quantity: 0, amount: 0 };
      a.quantity += l.quantity;
      a.amount += lineTotal(l);
      articles.set(key, a);
    }
  }

  const ids = sales.map((s) => s.id);
  return {
    version: 1,
    zNo: meta.zNo,
    createdAt: meta.createdAt,
    createdBy: meta.createdBy,
    periodFrom: meta.periodFrom,
    periodTo: meta.periodTo,
    receiptCount: sales.length,
    firstReceipt: ids.length ? Math.min(...ids) : null,
    lastReceipt: ids.length ? Math.max(...ids) : null,
    itemCount: totals.itemCount,
    totalGross: totals.total,
    depositTotal: totals.deposit,
    vat: totals.vat,
    payments,
    cashiers: [...cashiers.entries()]
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, "de")),
    topArticles: [...articles.values()]
      .sort((a, b) => b.quantity - a.quantity || b.amount - a.amount || a.name.localeCompare(b.name, "de"))
      .slice(0, 10),
  };
}

/** Liest eine gespeicherte Z-Momentaufnahme; bei beschädigtem JSON → null */
export function parseZSummary(json: string): ZSummary | null {
  try {
    const z = JSON.parse(json) as ZSummary;
    return z && z.version === 1 && Array.isArray(z.vat) ? z : null;
  } catch {
    return null;
  }
}
