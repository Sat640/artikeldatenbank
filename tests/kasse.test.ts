import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addToCart,
  buildZSummary,
  changeFor,
  checkPayment,
  fmtCents,
  kasseArticleFrom,
  lineTotal,
  parseEuro,
  parseZSummary,
  quickAmounts,
  saleTotals,
  setQuantity,
  toCents,
  vatBreakdown,
  type KasseArticle,
  type SaleLine,
  type ZSale,
} from "../src/lib/kasse";
import { DEFAULT_LAYOUTS, TESTKASSE_LAYOUTS, escapeHtml, parseLayout, receiptHtml, sanitizeLayout, zReportHtml } from "../src/lib/kassedruck";
import { bearerToken, keysMatch } from "../src/lib/apikey";

const cola: KasseArticle = { id: 1, ean: "4000000000017", name: "Cola 0,5 l", brand: null, price: 129, deposit: 25, vatRate: 19 };
const reis: KasseArticle = { id: 2, ean: "4000000000024", name: "Basmati Reis 1 kg", brand: "India Gate", price: 399, deposit: 0, vatRate: 7 };
const tuete: KasseArticle = { id: 3, ean: null, name: "Tüte", brand: null, price: 10, deposit: 0, vatRate: 0 };

const line = (a: KasseArticle, quantity: number): SaleLine => ({
  articleId: a.id,
  ean: a.ean,
  name: a.name,
  quantity,
  unitPrice: a.price,
  deposit: a.deposit,
  vatRate: a.vatRate,
});

test("Cent-Umrechnung ohne Rundungsfehler", () => {
  assert.equal(toCents("1.99"), 199);
  assert.equal(toCents("0.29"), 29);
  assert.equal(toCents(1.005), 101);
  assert.equal(toCents("2,50"), 250);
  assert.equal(toCents(null), null);
  assert.equal(toCents(""), null);
  assert.equal(toCents("abc"), null);
  assert.equal(toCents(0.1 + 0.2), 30);
});

test("Betragseingabe: deutsche und englische Schreibweise", () => {
  assert.equal(parseEuro("20"), 2000);
  assert.equal(parseEuro("20,5"), 2050);
  assert.equal(parseEuro("20,50"), 2050);
  assert.equal(parseEuro("12.5"), 1250);
  assert.equal(parseEuro("1.234,56"), 123456);
  assert.equal(parseEuro(" 5 € "), 500);
  assert.equal(parseEuro(""), null);
  assert.equal(parseEuro("-5"), null);
  assert.equal(parseEuro("1,234"), null);
  assert.equal(parseEuro("abc"), null);
});

test("Formatierung", () => {
  assert.equal(fmtCents(199), "1,99 €");
  assert.equal(fmtCents(5), "0,05 €");
  assert.equal(fmtCents(123456), "1.234,56 €");
  assert.equal(fmtCents(-250), "-2,50 €");
  assert.equal(fmtCents(null), "–");
});

test("Artikel aus Datenbankwerten; ohne Preis nicht verkäuflich", () => {
  const a = kasseArticleFrom({ id: 5, ean: "1", name: "Wasser", brand: "X", salePriceGross: "0.49", depositAmount: "0.25", vatRate: 19 });
  assert.deepEqual(a, { id: 5, ean: "1", name: "Wasser", brand: "X", price: 49, deposit: 25, vatRate: 19 });
  assert.equal(kasseArticleFrom({ id: 6, ean: null, name: "ohne", salePriceGross: null, depositAmount: null, vatRate: 7 }), null);
  assert.equal(kasseArticleFrom({ id: 7, ean: null, name: "x", salePriceGross: "1", depositAmount: "0", vatRate: 7 })?.deposit, 0);
});

test("Warenkorb: gleicher Artikel erhöht die Menge, 0 entfernt", () => {
  let cart = addToCart([], cola);
  cart = addToCart(cart, reis);
  cart = addToCart(cart, cola);
  assert.equal(cart.length, 2);
  assert.equal(cart[0].quantity, 2);
  assert.equal(cart[1].name, "India Gate Basmati Reis 1 kg");
  cart = setQuantity(cart, 0, 5);
  assert.equal(cart[0].quantity, 5);
  cart = setQuantity(cart, 0, 0);
  assert.equal(cart.length, 1);
  assert.equal(cart[0].articleId, 2);
  assert.equal(setQuantity(cart, 0, 5000)[0].quantity, 999);
});

test("Pfand je Stück wird zur Summe addiert", () => {
  const l = line(cola, 6);
  assert.equal(lineTotal(l), 6 * (129 + 25));
  const t = saleTotals([l, line(reis, 1)]);
  assert.equal(t.total, 924 + 399);
  assert.equal(t.deposit, 150);
  assert.equal(t.goods, 6 * 129 + 399);
  assert.equal(t.itemCount, 7);
});

test("MwSt je Satz, Pfand mit dem Satz des Artikels versteuert", () => {
  const rows = vatBreakdown([line(cola, 2), line(reis, 1), line(tuete, 3)]);
  assert.deepEqual(
    rows.map((r) => r.rate),
    [19, 7, 0],
  );
  // 19 %: 2 × (1,29 + 0,25) = 3,08 brutto → 2,59 netto, 0,49 MwSt
  assert.deepEqual(rows[0], { rate: 19, gross: 308, net: 259, vat: 49 });
  // 7 %: 3,99 brutto → 3,73 netto, 0,26 MwSt
  assert.deepEqual(rows[1], { rate: 7, gross: 399, net: 373, vat: 26 });
  assert.deepEqual(rows[2], { rate: 0, gross: 30, net: 30, vat: 0 });
  for (const r of rows) assert.equal(r.net + r.vat, r.gross);
});

test("Rückgeld und Schnellbuttons", () => {
  assert.equal(changeFor(1323, 2000), 677);
  assert.equal(changeFor(1323, 1323), 0);
  assert.equal(changeFor(1323, 1000), null);
  assert.equal(changeFor(1323, null), null);
  const q = quickAmounts(1323);
  assert.deepEqual(
    q.map((b) => [b.label, b.cents, b.enabled]),
    [
      ["Passend", 1323, true],
      ["5 €", 500, false],
      ["10 €", 1000, false],
      ["20 €", 2000, true],
      ["50 €", 5000, true],
    ],
  );
  assert.equal(quickAmounts(0)[0].enabled, false);
});

test("Zahlung prüfen: Bar braucht genug Geld, Karte ohne Rückgeld", () => {
  assert.deepEqual(checkPayment(1000, "bar", 2000), { ok: true, given: 2000, change: 1000 });
  const low = checkPayment(1000, "bar", 500);
  assert.equal(low.ok, false);
  assert.match(!low.ok ? low.error : "", /Es fehlen 5,00 €/);
  assert.equal(checkPayment(1000, "bar", null).ok, false);
  assert.deepEqual(checkPayment(1000, "karte", 5000), { ok: true, given: null, change: null });
});

const sales: ZSale[] = [
  { id: 3, createdAt: "2026-12-01T09:00:00Z", cashier: "Anna", payment: "bar", lines: [line(cola, 2), line(reis, 1)] },
  { id: 4, createdAt: "2026-12-01T10:00:00Z", cashier: "Ben", payment: "karte", lines: [line(reis, 2)] },
  { id: 5, createdAt: "2026-12-01T11:00:00Z", cashier: "Anna", payment: "bar", lines: [line(cola, 1), line(tuete, 1)] },
];

test("Z-Bericht: Summen, MwSt, Zahlarten, Kassierer, Top-Artikel", () => {
  const z = buildZSummary(sales, {
    zNo: 7,
    createdAt: "2026-12-01T12:00:00Z",
    createdBy: "Anna",
    periodFrom: "2026-12-01T08:00:00Z",
    periodTo: "2026-12-01T12:00:00Z",
  });
  assert.equal(z.zNo, 7);
  assert.equal(z.receiptCount, 3);
  assert.equal(z.firstReceipt, 3);
  assert.equal(z.lastReceipt, 5);
  assert.equal(z.itemCount, 2 + 1 + 2 + 1 + 1);
  const s1 = 2 * 154 + 399;
  const s2 = 798;
  const s3 = 154 + 10;
  assert.equal(z.totalGross, s1 + s2 + s3);
  assert.equal(z.depositTotal, 3 * 25);
  assert.deepEqual(z.payments, { bar: { amount: s1 + s3, count: 2 }, karte: { amount: s2, count: 1 } });
  assert.deepEqual(z.cashiers, [
    { name: "Anna", amount: s1 + s3, count: 2 },
    { name: "Ben", amount: s2, count: 1 },
  ]);
  assert.equal(z.vat.reduce((s, v) => s + v.gross, 0), z.totalGross);
  assert.deepEqual(
    z.topArticles.map((a) => [a.name, a.quantity, a.amount]),
    [
      ["Basmati Reis 1 kg", 3, 1197],
      ["Cola 0,5 l", 3, 462],
      ["Tüte", 1, 10],
    ],
  );
  // Momentaufnahme lässt sich speichern und wieder lesen
  assert.deepEqual(parseZSummary(JSON.stringify(z)), z);
  assert.equal(parseZSummary("kaputt"), null);
});

test("Z-Bericht: höchstens 10 Top-Artikel, leerer Zeitraum", () => {
  const many: ZSale[] = [
    {
      id: 1,
      createdAt: "2026-12-01T09:00:00Z",
      cashier: "A",
      payment: "bar",
      lines: Array.from({ length: 15 }, (_, i) => ({ ...line(tuete, i + 1), articleId: 100 + i, name: `Artikel ${i}` })),
    },
  ];
  const z = buildZSummary(many, { zNo: 1, createdAt: "x", createdBy: null, periodFrom: null, periodTo: "y" });
  assert.equal(z.topArticles.length, 10);
  assert.equal(z.topArticles[0].name, "Artikel 14");
  const empty = buildZSummary([], { zNo: null, createdAt: "x", createdBy: null, periodFrom: null, periodTo: "y" });
  assert.equal(empty.receiptCount, 0);
  assert.equal(empty.firstReceipt, null);
  assert.equal(empty.totalGross, 0);
});

test("Website-Testkasse: Bon und Z-Bericht mit Testkassen-Hinweis, HTML-sicher", () => {
  const html = receiptHtml(
    {
      no: 12,
      createdAt: "2026-12-01T09:00:00Z",
      cashier: "<Anna>",
      payment: "bar",
      given: 2000,
      change: 1293,
      lines: [{ ...line(cola, 2), name: "Cola <script>" }, line(reis, 1)],
    },
    "Singh's Mart",
    TESTKASSE_LAYOUTS.bon,
  );
  assert.match(html, /TESTKASSE – kein gültiger Beleg/);
  assert.match(html, /Bon-Nr\. 12/);
  assert.match(html, /&lt;Anna&gt;/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /Pfand 2 x 0,25 €/);
  assert.match(html, /12,93 €/);
  const z = zReportHtml(buildZSummary(sales, { zNo: 2, createdAt: "2026-12-01T12:00:00Z", createdBy: "A", periodFrom: null, periodTo: "2026-12-01T12:00:00Z" }), "Laden", TESTKASSE_LAYOUTS.z);
  assert.match(z, /TESTKASSE – kein gültiger Beleg/);
  assert.match(z, /Z-Bericht Nr\. 2/);
  assert.equal(escapeHtml(`a&"'`), "a&amp;&quot;&#39;");
});

test("API-Schlüssel: Bearer-Header und Vergleich", () => {
  assert.equal(bearerToken("Bearer abc123"), "abc123");
  assert.equal(bearerToken("bearer  abc123 "), "abc123");
  assert.equal(bearerToken("Basic abc"), null);
  assert.equal(bearerToken(null), null);
  assert.equal(keysMatch("geheim", "geheim"), true);
  assert.equal(keysMatch("geheim", "geheim2"), false);
  assert.equal(keysMatch(null, "geheim"), false);
  assert.equal(keysMatch("x", undefined), false);
});

const bon = {
  no: 7,
  createdAt: "2026-12-01T09:00:00Z",
  cashier: "Anna",
  payment: "bar" as const,
  given: 1000,
  change: 692,
  lines: [line(cola, 2)],
};

test("Bon-Layout: Bausteine löschen, hinzufügen, verschieben und bearbeiten", () => {
  const layout = [
    { id: "t1", type: "text", text: "Hauptstr. 1\n12345 Musterstadt", align: "mitte" as const, bold: true },
    { id: "s", type: "summe", text: "ZU ZAHLEN" },
    { id: "p", type: "positionen" },
    { id: "x", type: "gibtEsNicht" },
  ];
  const html = receiptHtml(bon, "Laden", layout);
  // kein Testkassen-Hinweis, wenn er nicht im Layout steht; Freitext steht ganz oben
  assert.doesNotMatch(html, /TESTKASSE/);
  assert.match(html, /^<div class="bon">\n<div style="text-align:center/);
  assert.match(html, /Hauptstr\. 1\n12345 Musterstadt/);
  assert.match(html, /text-align:center/);
  assert.match(html, /ZU ZAHLEN/);
  assert.doesNotMatch(html, /SUMME/);
  // Reihenfolge: Summe vor den Positionen
  assert.ok(html.indexOf("ZU ZAHLEN") < html.indexOf("Cola 0,5 l"));
  // gelöschte Bausteine erscheinen nicht
  assert.doesNotMatch(html, /Kassierer: Anna/);
  assert.doesNotMatch(html, /Rückgeld/);
  assert.doesNotMatch(html, /Laden/);
});

test("Layout: Freitext wird HTML-sicher ausgegeben, Standard entspricht bisherigem Bon", () => {
  const html = receiptHtml(bon, "Laden", [{ id: "a", type: "text", text: "<b>x</b>" }]);
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  const std = receiptHtml(bon, "Laden");
  for (const part of ["Laden", "Bon-Nr. 7", "Kassierer: Anna", "SUMME", "Rückgeld", "MwSt"]) assert.ok(std.includes(part), part);
  // Standard-Layout des Programms ohne Testkassen-Hinweis
  assert.doesNotMatch(std, /TESTKASSE|KassenSichV/);
});

test("Layout prüfen: unbekannte Bausteine fallen weg, Testkassen-Hinweis ist optional", () => {
  const l = sanitizeLayout([{ id: "a", type: "linie" }, { id: "t", type: "testHinweis" }, { id: "x", type: "gibtEsNicht" }], "bon");
  assert.deepEqual(l.map((x) => x.type), ["linie", "testHinweis"]);
  assert.deepEqual(parseLayout("kaputt", "z"), DEFAULT_LAYOUTS.z);
  assert.deepEqual(parseLayout("[]", "z"), []);
  assert.ok(!DEFAULT_LAYOUTS.bon.some((x) => x.type === "testHinweis" || x.type === "fussHinweis"));
  assert.ok(!DEFAULT_LAYOUTS.z.some((x) => x.type === "testHinweis" || x.type === "fussHinweis"));
  // Bausteine des Z-Berichts gibt es auf dem Bon nicht
  assert.deepEqual(sanitizeLayout([{ id: "z", type: "topArtikel" }], "bon"), []);
});

test("Z-Bericht-Layout: eigene Überschriften und Reihenfolge", () => {
  const z = buildZSummary(sales, { zNo: 3, createdAt: "2026-12-01T12:00:00Z", createdBy: "A", periodFrom: null, periodTo: "2026-12-01T12:00:00Z" });
  const html = zReportHtml(z, "Laden", [
    { id: "t", type: "topArtikel", text: "Renner" },
    { id: "u", type: "umsatz" },
  ]);
  assert.doesNotMatch(html, /TESTKASSE/);
  assert.ok(html.indexOf("Renner") < html.indexOf("UMSATZ BRUTTO"));
  assert.doesNotMatch(html, /Zahlarten/);
});

// ---------------------------------------------------------------- Kassensystem 0.5

import {
  berlinDayStartUtc as dayStart,
  berlinParts as parts,
  buildStats,
  dayRange,
  discountAmount,
  distribute,
  finalizeLines,
  settle,
  toCsv,
} from "../src/lib/kasse";

test("Rabatt: Prozent und Betrag, nie über den Grundbetrag", () => {
  assert.equal(discountAmount(1000, { kind: "prozent", value: 10 }), 100);
  assert.equal(discountAmount(999, { kind: "prozent", value: 15 }), 150);
  assert.equal(discountAmount(500, { kind: "betrag", value: 700 }), 500);
  assert.equal(discountAmount(500, { kind: "prozent", value: 0 }), 0);
  assert.equal(discountAmount(500, null), 0);
  assert.equal(discountAmount(-100, { kind: "betrag", value: 50 }), 0);
});

test("Betrag verteilen: Summe bleibt exakt", () => {
  assert.deepEqual(distribute(100, [129, 718, 250]), [12, 65, 23]);
  assert.deepEqual(distribute(1, [1, 1, 1]), [1, 0, 0]);
  assert.deepEqual(distribute(0, [5, 5]), [0, 0]);
  const d = distribute(997, [3, 7, 11, 13]);
  assert.equal(d.reduce((a, b) => a + b, 0), 997);
});

test("Positions- und Bon-Rabatt: Pfand bleibt unrabattiert, MwSt je Satz stimmt", () => {
  const lines = finalizeLines(
    [
      { ...line(cola, 1), discountRule: null },
      { ...line(reis, 2), discountRule: { kind: "prozent", value: 10 } },
      { articleId: null, ean: null, name: "Backwaren", quantity: 1, unitPrice: 250, deposit: 0, vatRate: 7, discountRule: null },
      { articleId: null, ean: null, name: "Leergut", quantity: 2, unitPrice: 0, deposit: -25, vatRate: 19, discountRule: null },
    ],
    { kind: "betrag", value: 100 },
  );
  assert.deepEqual(
    lines.map((l) => l.discount),
    [12, 80 + 65, 23, 0],
  );
  const t = saleTotals(lines);
  assert.equal(t.total, 972);
  assert.equal(t.discount, 180);
  assert.equal(t.deposit, 25 - 50);
  assert.equal(t.itemCount, 4); // Leergut zählt nicht als Artikel
  assert.equal(t.vat.reduce((a, v) => a + v.gross, 0), t.total);
});

test("Abrechnen: bar, Karte, gemischt und Auszahlung", () => {
  assert.deepEqual(settle(972, "bar", { given: 1000 }), { ok: true, cash: 972, card: 0, given: 1000, change: 28 });
  assert.deepEqual(settle(972, "karte"), { ok: true, cash: 0, card: 972, given: null, change: null });
  assert.deepEqual(settle(972, "gemischt", { cardAmount: 500, given: 1000 }), { ok: true, cash: 472, card: 500, given: 1000, change: 528 });
  assert.equal(settle(972, "gemischt", { cardAmount: 972, given: 0 }).ok, false);
  assert.equal(settle(972, "gemischt", { cardAmount: null, given: 1000 }).ok, false);
  assert.equal(settle(972, "bar", { given: 900 }).ok, false);
  assert.deepEqual(settle(-50, "bar"), { ok: true, cash: -50, card: 0, given: 0, change: 50 });
  assert.deepEqual(settle(-264, "karte"), { ok: true, cash: 0, card: -264, given: null, change: null });
  assert.equal(settle(-50, "gemischt").ok, false);
});

test("Z-Bericht: gemischte Zahlung, Stornos, Rabatte, Kassenbestand", () => {
  const sale1: ZSale = { id: 1, createdAt: "2026-12-03T09:00:00Z", cashier: "A", payment: "gemischt", cardAmount: 500, kind: "verkauf", lines: [{ ...line(reis, 2), discount: 145 }] };
  const sale2: ZSale = { id: 2, createdAt: "2026-12-03T09:10:00Z", cashier: "A", payment: "karte", kind: "verkauf", lines: [line(cola, 1)] };
  const storno: ZSale = { id: 3, createdAt: "2026-12-03T09:20:00Z", cashier: "A", payment: "karte", kind: "storno", lines: [{ ...line(cola, 1), quantity: -1 }] };
  const z = buildZSummary([sale1, sale2, storno], {
    zNo: 1,
    createdAt: "x",
    createdBy: "A",
    periodFrom: null,
    periodTo: "y",
    cash: { opening: 10000, deposits: 500, withdrawals: 2000, counted: 8800 },
  });
  const t1 = 798 - 145;
  assert.equal(z.totalGross, t1 + 154 - 154);
  assert.deepEqual(z.payments, { bar: { amount: t1 - 500, count: 1 }, karte: { amount: 500, count: 3 } });
  assert.deepEqual(z.refunds, { count: 1, amount: -154 });
  assert.equal(z.discountTotal, 145);
  assert.equal(z.cash?.expected, 10000 + (t1 - 500) + 500 - 2000);
  assert.equal(z.cash?.difference, 8800 - z.cash!.expected);
  assert.deepEqual(
    z.topArticles.map((a) => [a.name, a.quantity]),
    [["Basmati Reis 1 kg", 2]],
  );
});

test("Statistik: Stunden und Tage in deutscher Zeit", () => {
  assert.deepEqual(parts("2026-12-03T09:33:00Z"), { day: "2026-12-03", hour: 10 });
  assert.deepEqual(parts("2026-07-01T22:30:00Z"), { day: "2026-07-02", hour: 0 });
  assert.equal(dayStart("2026-12-03"), "2026-12-02T23:00:00.000Z");
  assert.equal(dayStart("2026-07-01"), "2026-06-30T22:00:00.000Z");
  assert.deepEqual(dayRange("2026-02-27", "2026-03-02"), ["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02"]);
  const st = buildStats(
    [
      { id: 1, createdAt: "2026-12-03T09:10:00Z", cashier: "A", payment: "bar", lines: [line(cola, 2)] },
      { id: 2, createdAt: "2026-12-03T09:50:00Z", cashier: "B", payment: "karte", lines: [line(reis, 1)] },
      { id: 3, createdAt: "2026-12-03T15:00:00Z", cashier: "A", payment: "bar", kind: "retoure", lines: [{ ...line(cola, 1), quantity: -1 }] },
    ],
    ["2026-12-03"],
  );
  assert.equal(st.buckets.length, 24);
  assert.equal(st.buckets[10].amount, 308 + 399);
  assert.equal(st.buckets[10].count, 2);
  assert.equal(st.buckets[16].amount, -154);
  assert.equal(st.sales, 2);
  assert.equal(st.average, Math.round((308 + 399) / 2));
  assert.equal(st.revenue, 308 + 399 - 154);
  assert.deepEqual(st.refunds, { count: 1, amount: -154 });
});

test("Bon: Storno, Rabatt, gemischte Zahlung, Firmendaten", () => {
  const shop = { name: "Singh's Mart", street: "Hauptstr. 1", city: "12345 Stadt", phone: "0123", taxNo: "12/345/678", vatId: "DE123" };
  const sale = receiptHtml(
    { no: 9, createdAt: "2026-12-03T09:00:00Z", cashier: "A", payment: "gemischt", cardAmount: 500, given: 1000, change: 347, lines: [{ ...line(reis, 2), discount: 145, discountRule: { kind: "prozent", value: 10 } }] },
    shop,
  );
  assert.match(sale, /Hauptstr\. 1\n12345 Stadt\nTel\. 0123/);
  assert.match(sale, /St\.-Nr\. 12\/345\/678<br>USt-IdNr\. DE123/);
  assert.match(sale, /Rabatt 10 %/);
  assert.match(sale, /Ersparnis/);
  assert.match(sale, /Bar \+ Karte/);
  assert.match(sale, /Karte<\/span><span>5,00 €/);
  const storno = receiptHtml({ no: 10, createdAt: "2026-12-03T09:00:00Z", cashier: "A", payment: "karte", given: null, change: null, kind: "storno", refNo: 9, lines: [{ ...line(cola, 1), quantity: -1 }] }, "Laden");
  assert.match(storno, /STORNO zu Bon-Nr\. 9/);
  assert.match(storno, /Erstattung auf Karte/);
  const payout = receiptHtml({ no: 11, createdAt: "2026-12-03T09:00:00Z", cashier: "A", payment: "bar", given: 0, change: 50, lines: [{ articleId: null, ean: null, name: "Leergut", quantity: 2, unitPrice: 0, deposit: -25, vatRate: 19 }] }, "Laden");
  assert.match(payout, /Auszahlung bar<\/span><span>0,50 €/);
});

test("CSV: Semikolon, Anführungszeichen, BOM", () => {
  const csv = toCsv([
    ["a", "b;c", 'd"e'],
    [1, null, "x"],
  ]);
  assert.equal(csv, '﻿a;"b;c";"d""e"\r\n1;;x');
});

import { withShopHeader } from "../src/lib/kassedruck";

test("Firmendaten stehen oben auf dem Bon, in fester Reihenfolge", () => {
  // altes Layout: Firmendaten fehlen, Steuernummer unten, Ladenname weiter unten und eigens gestaltet
  const old = [
    { id: "kopf", type: "bonKopf" },
    { id: "laden", type: "laden", align: "links" as const, size: "normal" as const },
    { id: "pos", type: "positionen" },
    { id: "st", type: "steuer" },
  ];
  const l = withShopHeader(old);
  assert.deepEqual(
    l.map((b) => b.type),
    ["laden", "firma", "steuer", "bonKopf", "positionen"],
  );
  assert.equal(l[0].align, "links"); // eigene Gestaltung bleibt
  // Testkassen-Hinweis bleibt ganz oben
  assert.deepEqual(
    withShopHeader([{ id: "t", type: "testHinweis" }, { id: "p", type: "positionen" }]).map((b) => b.type),
    ["testHinweis", "laden", "firma", "steuer", "positionen"],
  );
  const html = receiptHtml(
    { no: 1, createdAt: "2026-12-03T09:00:00Z", cashier: "A", payment: "karte", given: null, change: null, lines: [line(cola, 1)] },
    { name: "Singh's Mart", street: "Hauptstr. 1", city: "12345 Stadt", phone: "0123", email: "info@x.de", taxNo: "12/345", vatId: "DE1" },
    l,
  );
  const order = ["Singh&#39;s Mart", "Hauptstr. 1", "12345 Stadt", "Tel. 0123", "info@x.de", "St.-Nr. 12/345", "USt-IdNr. DE1", "Bon-Nr. 1"].map((t) => html.indexOf(t));
  assert.ok(order.every((x) => x >= 0), JSON.stringify(order));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  // leere Angaben werden weggelassen
  const nur = receiptHtml({ no: 1, createdAt: "2026-12-03T09:00:00Z", cashier: "A", payment: "karte", given: null, change: null, lines: [line(cola, 1)] }, { name: "Laden", phone: "0123" }, l);
  assert.match(nur, /Tel\. 0123/);
  assert.doesNotMatch(nur, /St\.-Nr\./);
  // Standard-Layout hat den Kopf bereits oben
  assert.deepEqual(
    DEFAULT_LAYOUTS.bon.slice(0, 3).map((b) => b.type),
    ["laden", "firma", "steuer"],
  );
});

test("Betragseingabe in Cent: 1010 → 10,10", async () => {
  const { centsInputText, amountFromInput } = await import("../src/lib/kasse");
  assert.equal(centsInputText("1010"), "10,10");
  assert.equal(centsInputText("5"), "0,05");
  assert.equal(centsInputText("0,05" + "1"), "0,51");
  assert.equal(centsInputText("10,1"), "1,01"); // Rücktaste
  assert.equal(centsInputText("10,10" + "00"), "1.010,00".replace(".", ""));
  assert.equal(centsInputText(""), "");
  assert.equal(centsInputText("0"), "");
  assert.equal(centsInputText("123456789"), "12345,67");
  assert.equal(parseEuro(centsInputText("1010")), 1010);
  assert.equal(amountFromInput("1010"), 1010);
  assert.equal(amountFromInput("10,5"), 1050);
  assert.equal(amountFromInput(""), null);
  assert.equal(amountFromInput("12345678"), null);
});

test("Signierte Bild-Adressen für die Kasse", async () => {
  const { imageSig, imageSigValid, kasseImageUrl } = await import("../src/lib/apikey");
  const key = "x".repeat(32);
  const url = kasseImageUrl("/api/images/42", key)!;
  assert.match(url, /^\/api\/kasse\/bild\/42\?sig=[0-9a-f]{32}$/);
  const sig = new URL(url, "http://h").searchParams.get("sig");
  assert.equal(imageSigValid(42, sig, key), true);
  assert.equal(imageSigValid(43, sig, key), false);
  assert.equal(imageSigValid(42, sig, "y".repeat(32)), false);
  assert.equal(imageSigValid(42, null, key), false);
  assert.equal(imageSig(42, key), sig);
  assert.equal(kasseImageUrl("https://example.org/a.jpg", key), "https://example.org/a.jpg");
  assert.equal(kasseImageUrl("http://example.org/a.jpg", key), null);
  assert.equal(kasseImageUrl(null, key), null);
});

test("Bon als Text für den Bondrucker", async () => {
  const { receiptText, zReportText, wrapText, textRow } = await import("../src/lib/kassedruck");
  assert.deepEqual(wrapText("Vielen Dank für Ihren Einkauf", 12), ["Vielen Dank", "für Ihren", "Einkauf"]);
  assert.deepEqual(wrapText("ABCDEFGHIJ", 4), ["ABCD", "EFGH", "IJ"]);
  const row = textRow("Cola", "2,58 € A", 20);
  assert.equal(row.length, 1);
  assert.equal(row[0].text.length, 20);
  assert.ok(row[0].text.startsWith("Cola") && row[0].text.endsWith("2,58 € A"));
  const long = textRow("Ein sehr langer Artikelname mit vielen Wörtern", "12,99 € A", 24);
  assert.ok(long.length > 1 && long.every((l) => l.text.length <= 24));
  assert.ok(long.at(-1)!.text.endsWith("12,99 € A"));

  const r = {
    no: 7,
    createdAt: "2026-12-03T10:00:00.000Z",
    cashier: "Anna",
    payment: "bar" as const,
    given: 1000,
    change: 1000 - 2 * 154 - 399,
    zReportNo: null,
    lines: [line(cola, 2), line(reis, 1)],
  };
  const shop = { name: "Singh's Mart", street: "Hauptstr. 1", city: "12345 Berlin", phone: "030 123", taxNo: "12/345/67890" };
  const lines = receiptText(r, shop, DEFAULT_LAYOUTS.bon, 42);
  const text = lines.map((l) => l.text);
  assert.equal(lines[0].text, "Singh's Mart");
  assert.equal(lines[0].big, true);
  assert.equal(lines[0].align, "c");
  assert.deepEqual(text.slice(1, 4), ["Hauptstr. 1", "12345 Berlin", "Tel. 030 123"]);
  assert.ok(text.includes("St.-Nr. 12/345/67890"));
  assert.ok(lines.every((l) => l.text.length <= (l.big ? 21 : 42)), "keine Zeile zu breit");
  assert.ok(text.some((t) => t.startsWith("Cola 0,5 l") && t.endsWith("2,58 € A")));
  assert.ok(text.some((t) => t.startsWith("Rückgeld") && t.endsWith("2,93 €")));
  assert.ok(text.some((t) => /^MwSt\s+Netto\s+Steuer\s+Brutto$/.test(t)));
  assert.ok(text.includes("Vielen Dank für Ihren Einkauf!"));

  const z = buildZSummary([{ id: 1, createdAt: r.createdAt, cashier: "Anna", payment: "bar", lines: r.lines }], {
    zNo: 3, createdAt: r.createdAt, createdBy: "Anna", periodFrom: null, periodTo: r.createdAt,
  });
  const zt = zReportText(z, shop, DEFAULT_LAYOUTS.z, 32).map((l) => l.text);
  assert.ok(zt.includes("Z-Bericht Nr. 3"));
  assert.ok(zt.every((t) => t.length <= 32));
});

test("ESC/POS: Umlaute, Euro, Schublade und Schnitt", async () => {
  const { encodeText, escposDocument, DRAWER_KICK } = await import("../src/lib/escpos");
  assert.deepEqual(encodeText("Äöüß €"), [0x8e, 0x94, 0x81, 0xe1, 0x20, 0xd5]);
  assert.deepEqual(encodeText("1 €", "pc437"), [0x31, 0x20, 0x45, 0x55, 0x52]);
  assert.deepEqual(encodeText("a–b"), [0x61, 0x2d, 0x62]);
  const doc = Array.from(escposDocument([{ text: "Hallo", align: "c", bold: true, big: true }], { cut: true, drawer: true }));
  assert.deepEqual(doc.slice(0, 5), [0x1b, 0x40, 0x1b, 0x74, 19]);
  assert.deepEqual(doc.slice(5, 5 + DRAWER_KICK.length), DRAWER_KICK);
  assert.deepEqual(doc.slice(-4), [0x1d, 0x56, 0x42, 0x00]);
  const plain = Array.from(escposDocument([{ text: "x" }]));
  assert.ok(!plain.includes(0x70) || plain.indexOf(0x70) === -1);
  assert.notDeepEqual(plain.slice(-4), [0x1d, 0x56, 0x42, 0x00]);
});

test("Getrennte Kassen: Bon-Nummern mit Kennung, Suche nach A-Nummern", async () => {
  const { bonLabel, parseBonLabel, registerInfo, REGISTERS } = await import("../src/lib/kasse");
  assert.equal(bonLabel(12), "12");
  assert.equal(bonLabel(12, registerInfo("verkauf")), "12");
  assert.equal(bonLabel(3, REGISTERS.augenbrauen), "A-3");
  assert.equal(registerInfo("unbekannt").id, "verkauf");
  assert.deepEqual(parseBonLabel("A-3"), { register: "augenbrauen", no: 3 });
  assert.deepEqual(parseBonLabel(" a 17 "), { register: "augenbrauen", no: 17 });
  assert.deepEqual(parseBonLabel("42"), { register: null, no: 42 });
  assert.equal(parseBonLabel("Cola"), null);
});

test("Augenbrauen-Bon: kompakt, Name der Kasse, Einlöse-Hinweis, 19 % MwSt", async () => {
  const { receiptText, receiptHtml, SERVICE_LAYOUT } = await import("../src/lib/kassedruck");
  const { REGISTERS } = await import("../src/lib/kasse");
  const service: KasseArticle = { id: -1, ean: null, name: "Augenbrauen zupfen", brand: null, price: 1200, deposit: 0, vatRate: 19 };
  const r = {
    no: 4,
    register: REGISTERS.augenbrauen,
    createdAt: "2026-12-03T10:00:00.000Z",
    cashier: "Anna",
    payment: "karte" as const,
    given: null,
    change: null,
    zReportNo: null,
    lines: [line(service, 1)],
  };
  const shop = { name: "Singh's Mart", street: "Hauptstr. 1", city: "12345 Berlin", taxNo: "12/345/67890" };
  const lines = receiptText(r, shop, SERVICE_LAYOUT, 42);
  const text = lines.map((l) => l.text);
  assert.ok(lines.some((l) => l.text === "AUGENBRAUEN" && l.big && l.bold), "Kassenname groß");
  assert.ok(text.some((t) => t.includes("A-4")), "Bon-Nr. mit Kennung");
  assert.ok(text.some((t) => t.startsWith("Augenbrauen zupfen") && t.endsWith("12,00 € A")));
  assert.ok(text.some((t) => /19\s*%/.test(t)), "MwSt 19 %");
  assert.ok(text.includes("Bitte diesen Bon beim Personal einlösen."));
  assert.ok(lines.length < receiptText(r, shop, DEFAULT_LAYOUTS.bon, 42).length + 4);
  const html = receiptHtml(r, shop, SERVICE_LAYOUT);
  assert.ok(html.includes("A-4") && html.includes("AUGENBRAUEN"));
});

test("Z-Bericht je Kasse: Kennung, Bon-Bereich, Bar anderer Kassen im Bestand", async () => {
  const { zReportText } = await import("../src/lib/kassedruck");
  const { REGISTERS } = await import("../src/lib/kasse");
  const sale = (id: number, no: number): ZSale => ({ id, no, createdAt: "2026-12-03T09:00:00Z", cashier: "A", payment: "bar", lines: [line(cola, 1)] });
  const za = buildZSummary([sale(10, 1), sale(11, 2)], { zNo: 1, createdAt: "x", createdBy: "A", periodFrom: null, periodTo: "y", register: REGISTERS.augenbrauen });
  assert.equal(za.register?.id, "augenbrauen");
  assert.equal(za.firstReceipt, 1);
  assert.equal(za.lastReceipt, 2);
  assert.ok(!za.cash, "Bargeld zählt die Verkaufskasse");
  const ta = zReportText(za, "Shop", DEFAULT_LAYOUTS.z, 42).map((l) => l.text);
  assert.ok(ta.some((t) => t.includes("Augenbrauen")), "Kasse im Titel");
  assert.ok(ta.some((t) => t.includes("A-1") && t.includes("A-2")), "Bon-Bereich mit Kennung");

  const zv = buildZSummary([sale(1, 1)], {
    zNo: 5, createdAt: "x", createdBy: "A", periodFrom: null, periodTo: "y",
    cash: { opening: 10000, deposits: 0, withdrawals: 0, counted: null, other: [{ label: "Augenbrauen", amount: 1500 }] },
  });
  assert.equal(zv.register, undefined);
  assert.equal(zv.cash?.expected, 10000 + 154 + 1500);
  const tv = zReportText(zv, "Shop", DEFAULT_LAYOUTS.z, 42).map((l) => l.text);
  assert.ok(tv.some((t) => t.startsWith("Bar Augenbrauen") && t.endsWith("15,00 €")));
});
