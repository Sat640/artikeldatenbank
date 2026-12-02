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
