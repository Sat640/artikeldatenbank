/**
 * Rechenlogik der Kasse (Website-Testkasse und Windows-Kasse). Alle Beträge sind ganze Cent (number), damit keine
 * Rundungsfehler entstehen. Die Datei ist rein (keine Imports, keine Seiteneffekte) und
 * wird auch von der Windows-Kasse in `kasse-app/` verwendet.
 */

export const TEST_NOTICE = "TESTKASSE – kein gültiger Beleg";

/** Zahlungsmittel (für Auswertungen) */
export type PayMethod = "bar" | "karte";
/** Zahlart eines Bons; "gemischt" = Teil Karte, Rest bar */
export type Payment = PayMethod | "gemischt";
export const PAYMENTS: PayMethod[] = ["bar", "karte"];
export const PAYMENT_LABEL: Record<Payment, string> = { bar: "Bar", karte: "Karte", gemischt: "Bar + Karte" };

/** Art eines Bons: normaler Verkauf, Storno eines ganzen Bons oder Rückgabe einzelner Artikel */
export type SaleKind = "verkauf" | "storno" | "retoure";
export const KIND_LABEL: Record<SaleKind, string> = { verkauf: "Verkauf", storno: "Storno", retoure: "Retoure" };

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

/**
 * Betragseingabe wie an der Kasse: Ziffern laufen von rechts in die Cent-Stellen.
 * "1010" → "10,10", "5" → "0,05". Komma und Punkt werden ignoriert, höchstens 99.999,99.
 * Wird bei jeder Änderung eines Betragsfeldes aufgerufen (Ergebnis mit parseEuro auslesbar).
 */
export function centsInputText(raw: string): string {
  const d = raw.replace(/\D/g, "").replace(/^0+/, "").slice(0, 7);
  if (!d) return "";
  const p = d.padStart(3, "0");
  return `${p.slice(0, -2)},${p.slice(-2)}`;
}

/** Eingabe aus dem Kassenfeld als Betrag: mit Komma wie geschrieben, nur Ziffern als Cent ("1010" → 1010) */
export function amountFromInput(input: string): number | null {
  const s = input.replace(/\s+/g, "");
  if (!s) return null;
  if (s.includes(",")) return parseEuro(s);
  return /^\d{1,7}$/.test(s) ? Number(s) : null;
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
  discount?: number; // Rabatt auf die Position in Cent (inkl. anteiligem Bon-Rabatt), nie auf Pfand
  discountRule?: DiscountRule | null; // eingestellter Positionsrabatt (nur im Warenkorb)
};

/** Rabatt: Prozent (0–100) oder fester Betrag in Cent */
export type DiscountRule = { kind: "prozent" | "betrag"; value: number };

/** Artikel, wie ihn die Kasse kennt (aus der Datenbank bzw. der Synchronisierung). */
export type KasseArticle = {
  id: number;
  ean: string | null;
  name: string;
  brand: string | null;
  price: number; // Cent
  deposit: number; // Cent
  vatRate: number;
  image?: string | null; // Foto (nur Windows-Kasse, für die Suche)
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

/** Warenwert einer Position ohne Pfand und ohne Rabatt */
export function lineGoods(l: SaleLine) {
  return l.quantity * l.unitPrice;
}

/** Summe einer Position inkl. Pfand, abzüglich Rabatt */
export function lineTotal(l: SaleLine) {
  return l.quantity * (l.unitPrice + l.deposit) - (l.discount ?? 0);
}

// ---------------------------------------------------------------- Rabatte

/** Rabattbetrag für einen Grundbetrag; nie negativ und nie höher als der Grundbetrag */
export function discountAmount(base: number, rule: DiscountRule | null | undefined): number {
  if (!rule || base <= 0 || !Number.isFinite(rule.value) || rule.value <= 0) return 0;
  const d = rule.kind === "prozent" ? Math.round((base * Math.min(rule.value, 100)) / 100) : Math.round(rule.value);
  return Math.max(0, Math.min(base, d));
}

/** Verteilt einen Betrag nach Gewichten auf ganze Cent (größter Rest), Summe bleibt exakt */
export function distribute(amount: number, weights: number[]): number[] {
  const sum = weights.reduce((a, w) => a + Math.max(0, w), 0);
  if (amount <= 0 || sum <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (Math.max(0, w) * amount) / sum);
  const out = raw.map(Math.floor);
  let rest = amount - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; rest > 0 && k < order.length; k++, rest--) out[order[k][1]] += 1;
  return out;
}

/**
 * Endgültige Positionen: Positionsrabatte aus `discountRule` berechnen und einen Bon-Rabatt
 * anteilig auf die Warenwerte verteilen (nötig für die richtige MwSt je Satz). Pfand wird nie rabattiert.
 */
export function finalizeLines(lines: SaleLine[], cartRule: DiscountRule | null = null): SaleLine[] {
  const withLine = lines.map((l) => ({ ...l, discount: l.discountRule !== undefined ? discountAmount(lineGoods(l), l.discountRule) : (l.discount ?? 0) }));
  const bases = withLine.map((l) => Math.max(0, lineGoods(l) - l.discount));
  const cartDiscount = discountAmount(
    bases.reduce((a, b) => a + b, 0),
    cartRule,
  );
  const shares = distribute(cartDiscount, bases);
  return withLine.map((l, i) => ({ ...l, discount: l.discount + shares[i] }));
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
  total: number; // Brutto inkl. Pfand, nach Rabatt
  goods: number; // Brutto ohne Pfand, nach Rabatt
  deposit: number; // Pfand gesamt
  discount: number; // Rabatte gesamt
  itemCount: number; // Anzahl Artikel (Stück)
  vat: VatRow[];
};

export function saleTotals(lines: SaleLine[]): SaleTotals {
  let total = 0;
  let deposit = 0;
  let itemCount = 0;
  let discount = 0;
  for (const l of lines) {
    total += lineTotal(l);
    deposit += l.quantity * l.deposit;
    discount += l.discount ?? 0;
    // Leergut (nur negatives Pfand) zählt nicht als verkaufter Artikel
    if (l.unitPrice !== 0 || l.deposit >= 0) itemCount += l.quantity;
  }
  return { total, goods: total - deposit, deposit, discount, itemCount, vat: vatBreakdown(lines) };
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
  if (!PAYMENTS.includes(payment as PayMethod)) return { ok: false, error: "Unbekannte Zahlart." };
  if (payment === "karte") return { ok: true, given: null, change: null };
  if (given === null) return { ok: false, error: "Bitte den gegebenen Betrag eingeben." };
  if (given > 10_000_00) return { ok: false, error: "Der gegebene Betrag ist zu hoch." };
  const change = changeFor(total, given);
  if (change === null) return { ok: false, error: `Zu wenig gegeben: Es fehlen ${fmtCents(total - given)}.` };
  return { ok: true, given, change };
}

export type Settlement = { cash: number; card: number; given: number | null; change: number | null };
export type SettleResult = ({ ok: true } & Settlement) | { ok: false; error: string };

/**
 * Zahlung abrechnen (Windows-Kasse): Bar, Karte oder gemischt (Teil Karte, Rest bar).
 * Negative Summe (z. B. Leergut, Retoure) = Auszahlung, nur bar.
 */
export function settle(total: number, payment: Payment, opts: { given?: number | null; cardAmount?: number | null } = {}): SettleResult {
  if (total < 0) {
    // Auszahlung (Leergut, Storno, Retoure): bar oder zurück auf die Karte
    if (payment === "karte") return { ok: true, cash: 0, card: total, given: null, change: null };
    if (payment !== "bar") return { ok: false, error: "Auszahlungen sind nur bar oder auf Karte möglich." };
    return { ok: true, cash: total, card: 0, given: 0, change: -total };
  }
  if (payment === "karte") return { ok: true, cash: 0, card: total, given: null, change: null };
  let card = 0;
  if (payment === "gemischt") {
    card = opts.cardAmount ?? 0;
    if (!Number.isInteger(card) || card <= 0) return { ok: false, error: "Bitte den Kartenbetrag eingeben." };
    if (card >= total) return { ok: false, error: "Der Kartenbetrag muss kleiner als die Summe sein – sonst „Karte“ wählen." };
  } else if (payment !== "bar") return { ok: false, error: "Unbekannte Zahlart." };
  const cash = total - card;
  const given = opts.given ?? null;
  if (given === null) return { ok: false, error: "Bitte den gegebenen Betrag eingeben." };
  if (given > 10_000_00) return { ok: false, error: "Der gegebene Betrag ist zu hoch." };
  if (given < cash) return { ok: false, error: `Zu wenig gegeben: Es fehlen ${fmtCents(cash - given)}.` };
  return { ok: true, cash, card, given, change: given - cash };
}

// ---------------------------------------------------------------- Bon

// ---------------------------------------------------------------- Kassen (getrennte Nummernkreise)

/** Kasse innerhalb des Programms: jede hat eigene Bon- und Z-Nummern */
export type RegisterId = "verkauf" | "augenbrauen";
export type RegisterInfo = { id: RegisterId; label: string; prefix: string };

export const REGISTERS: Record<RegisterId, RegisterInfo> = {
  verkauf: { id: "verkauf", label: "Verkauf", prefix: "" },
  augenbrauen: { id: "augenbrauen", label: "Augenbrauen", prefix: "A-" },
};

export const registerInfo = (id: string | null | undefined): RegisterInfo => REGISTERS[id as RegisterId] ?? REGISTERS.verkauf;

/** Bon-Nummer mit Kennung der Kasse, z. B. 12 (Verkauf) bzw. A-12 (Augenbrauen) */
export function bonLabel(no: number | string | null | undefined, register?: RegisterInfo | null): string {
  return `${register?.prefix ?? ""}${no ?? ""}`;
}

/** Eingabe einer Bon-Nummer auslesen: "12" → Nr. 12; "A-12"/"a12" → Nr. 12 der Augenbrauen-Kasse */
export function parseBonLabel(q: string): { no: number; register: RegisterId | null } | null {
  const m = /^\s*(a)?\s*-?\s*(\d{1,9})\s*$/i.exec(q);
  if (!m) return null;
  return { no: Number(m[2]), register: m[1] ? "augenbrauen" : null };
}

export type Receipt = {
  id?: number; // interne ID (Windows-Kasse); `no` ist die Bon-Nr. innerhalb der Kasse
  register?: RegisterInfo; // fehlt = Verkauf
  no: number;
  createdAt: string; // ISO
  cashier: string;
  payment: Payment;
  given: number | null;
  change: number | null;
  lines: SaleLine[];
  zReportNo?: number | null;
  kind?: SaleKind;
  refNo?: number | null; // bei Storno/Retoure: Nummer des Original-Bons
  cardAmount?: number; // Kartenanteil (bei "gemischt" bzw. "karte")
  cancelledBy?: number | null; // Bon wurde durch diesen Storno-Bon storniert
  refId?: number | null; // interne IDs zu refNo / cancelledBy (Windows-Kasse)
  cancelledById?: number | null;
  note?: string | null;
};

// ---------------------------------------------------------------- Z-Bericht

export type ZSale = {
  id: number;
  no?: number; // Bon-Nr. innerhalb der Kasse (sonst id)
  createdAt: string; // ISO
  cashier: string;
  payment: Payment;
  lines: SaleLine[];
  kind?: SaleKind;
  cardAmount?: number;
};

/** Kartenanteil eines Bons */
export function cardPart(s: { payment: Payment; cardAmount?: number }, total: number) {
  return s.payment === "karte" ? total : s.payment === "gemischt" ? (s.cardAmount ?? 0) : 0;
}

export type CashInfo = {
  opening: number; // Anfangsbestand
  cashSales: number; // Bar-Umsatz (nach Rückgeld)
  deposits: number; // Einlagen
  withdrawals: number; // Entnahmen
  expected: number; // Soll-Bestand
  counted: number | null; // gezählter Bestand (Kassensturz)
  difference: number | null; // gezählt − Soll
  other?: { label: string; amount: number }[]; // Bar-Einnahmen anderer Kassen in derselben Schublade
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
  payments: Record<PayMethod, { amount: number; count: number }>;
  cashiers: { name: string; amount: number; count: number }[];
  topArticles: { name: string; ean: string | null; quantity: number; amount: number }[];
  // ab Windows-Kasse 0.5 (fehlen in älteren Berichten)
  refunds?: { count: number; amount: number }; // Stornos und Retouren
  discountTotal?: number;
  cash?: CashInfo;
  register?: RegisterInfo; // fehlt = Verkauf
};

export function buildZSummary(
  sales: ZSale[],
  meta: {
    zNo: number | null;
    createdAt: string;
    createdBy: string | null;
    periodFrom: string | null;
    periodTo: string;
    cash?: { opening: number; deposits: number; withdrawals: number; counted: number | null; other?: { label: string; amount: number }[] };
    register?: RegisterInfo;
  },
): ZSummary {
  const allLines = sales.flatMap((s) => s.lines);
  const totals = saleTotals(allLines);
  const payments: ZSummary["payments"] = { bar: { amount: 0, count: 0 }, karte: { amount: 0, count: 0 } };
  const cashiers = new Map<string, { amount: number; count: number }>();
  const articles = new Map<string, { name: string; ean: string | null; quantity: number; amount: number }>();

  const refunds = { count: 0, amount: 0 };
  for (const s of sales) {
    const t = saleTotals(s.lines).total;
    const card = cardPart(s, t);
    const cash = t - card;
    if (s.payment === "karte" || s.payment === "gemischt") {
      payments.karte.amount += card;
      payments.karte.count += 1;
    }
    if (s.payment === "bar" || s.payment === "gemischt") {
      payments.bar.amount += cash;
      payments.bar.count += 1;
    }
    if (s.kind === "storno" || s.kind === "retoure") {
      refunds.count += 1;
      refunds.amount += t;
    }
    const c = cashiers.get(s.cashier) ?? { amount: 0, count: 0 };
    c.amount += t;
    c.count += 1;
    cashiers.set(s.cashier, c);
    for (const l of s.lines) {
      if (l.unitPrice === 0 && l.deposit < 0) continue; // Leergut ist kein Artikel
      const key = l.articleId !== null ? `id:${l.articleId}` : l.ean ? `ean:${l.ean}` : `name:${l.name}`;
      const a = articles.get(key) ?? { name: l.name, ean: l.ean, quantity: 0, amount: 0 };
      a.quantity += l.quantity;
      a.amount += lineTotal(l);
      articles.set(key, a);
    }
  }

  const ids = sales.map((s) => s.no ?? s.id);
  const c = meta.cash;
  const cashInfo: CashInfo | undefined = c
    ? (() => {
        const other = (c.other ?? []).filter((o) => o.amount !== 0);
        const expected = c.opening + payments.bar.amount + other.reduce((a, o) => a + o.amount, 0) + c.deposits - c.withdrawals;
        return {
          ...(other.length ? { other } : {}),
          opening: c.opening,
          cashSales: payments.bar.amount,
          deposits: c.deposits,
          withdrawals: c.withdrawals,
          expected,
          counted: c.counted,
          difference: c.counted === null ? null : c.counted - expected,
        };
      })()
    : undefined;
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
      .filter((a) => a.quantity > 0)
      .sort((a, b) => b.quantity - a.quantity || b.amount - a.amount || a.name.localeCompare(b.name, "de"))
      .slice(0, 10),
    refunds,
    discountTotal: totals.discount,
    ...(cashInfo ? { cash: cashInfo } : {}),
    ...(meta.register && meta.register.id !== "verkauf" ? { register: meta.register } : {}),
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

// ---------------------------------------------------------------- Statistik

/** Stunde (0–23) und Tag (YYYY-MM-DD) in deutscher Zeit */
export function berlinParts(iso: string) {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(d);
  const hourPart = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "numeric", hourCycle: "h23" }).formatToParts(d).find((p) => p.type === "hour");
  const hour = Number(hourPart?.value ?? 0) % 24;
  return { day, hour };
}

export type Stats = {
  revenue: number; // Umsatz inkl. Stornos/Retouren
  sales: number; // Anzahl Verkäufe (ohne Stornos/Retouren)
  average: number; // Ø Bon (Verkäufe)
  items: number;
  refunds: { count: number; amount: number };
  discount: number;
  deposit: number;
  buckets: { key: string; label: string; amount: number; count: number }[];
  payments: Record<PayMethod, number>;
  cashiers: { name: string; amount: number; count: number }[];
  topArticles: { name: string; quantity: number; amount: number }[];
  vat: VatRow[];
};

/**
 * Kennzahlen für die Statistik. `days` = Liste der Tage (YYYY-MM-DD) im Zeitraum; bei genau einem
 * Tag wird nach Stunden aufgeteilt, sonst nach Tagen.
 */
export function buildStats(sales: ZSale[], days: string[]): Stats {
  const z = buildZSummary(sales, { zNo: null, createdAt: "", createdBy: null, periodFrom: null, periodTo: "" });
  const byHour = days.length === 1;
  const buckets = new Map<string, { key: string; label: string; amount: number; count: number }>();
  if (byHour) for (let h = 0; h < 24; h++) buckets.set(String(h), { key: String(h), label: `${h}`, amount: 0, count: 0 });
  else for (const d of days) buckets.set(d, { key: d, label: `${d.slice(8, 10)}.${d.slice(5, 7)}.`, amount: 0, count: 0 });
  let count = 0;
  let verkaufSum = 0;
  for (const s of sales) {
    const t = saleTotals(s.lines).total;
    const { day, hour } = berlinParts(s.createdAt);
    const b = buckets.get(byHour ? String(hour) : day);
    if (b) {
      b.amount += t;
      if (!s.kind || s.kind === "verkauf") b.count += 1;
    }
    if (!s.kind || s.kind === "verkauf") {
      count += 1;
      verkaufSum += t;
    }
  }
  return {
    revenue: z.totalGross,
    sales: count,
    average: count ? Math.round(verkaufSum / count) : 0,
    items: z.itemCount,
    refunds: z.refunds ?? { count: 0, amount: 0 },
    discount: z.discountTotal ?? 0,
    deposit: z.depositTotal,
    buckets: [...buckets.values()],
    payments: { bar: z.payments.bar.amount, karte: z.payments.karte.amount },
    cashiers: z.cashiers,
    topArticles: z.topArticles.map(({ name, quantity, amount }) => ({ name, quantity, amount })),
    vat: z.vat,
  };
}

/** Beginn eines Tages (YYYY-MM-DD, deutsche Zeit) als ISO-Zeitpunkt in UTC */
export function berlinDayStartUtc(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  for (const offset of [1, 2]) {
    const t = new Date(Date.UTC(y, m - 1, d, 0 - offset, 0, 0));
    const p = berlinParts(t.toISOString());
    if (p.day === day && p.hour === 0) return t.toISOString();
  }
  return new Date(Date.UTC(y, m - 1, d)).toISOString();
}

/** Nächster Tag (YYYY-MM-DD) */
export function nextDay(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Heute in deutscher Zeit (YYYY-MM-DD) */
export function berlinToday(now = new Date()): string {
  return berlinParts(now.toISOString()).day;
}

/** Alle Tage (YYYY-MM-DD) von `from` bis `to` einschließlich */
export function dayRange(from: string, to: string): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T12:00:00Z`);
  const end = new Date(`${to}T12:00:00Z`);
  while (d <= end && out.length < 400) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** CSV-Feld (Semikolon-getrennt, wie es Excel in Deutschland erwartet) */
export function csvField(v: string | number | null | undefined) {
  const s = v === null || v === undefined ? "" : String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: (string | number | null | undefined)[][]) {
  return "\ufeff" + rows.map((r) => r.map(csvField).join(";")).join("\r\n");
}

/** Cent als Zahl mit Komma für CSV ("12,50") */
export function centsCsv(c: number) {
  return (c / 100).toFixed(2).replace(".", ",");
}
