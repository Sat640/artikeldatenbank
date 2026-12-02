import { test } from "node:test";
import assert from "node:assert/strict";
import { basePrice, priceInfo, saleFromMargin } from "../src/lib/calc";
import { buildZpl, DEFAULT_FORMATS, type LabelFormat } from "../src/lib/label";

const REGAL: LabelFormat = DEFAULT_FORMATS[0];
import { basePriceText, depositText, labelDataFor } from "../src/lib/labeldata";
import { isValidGtin } from "../src/lib/ean";

const close = (a: number | null, b: number, eps = 0.005) => assert.ok(a !== null && Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test("Grundpreis: 500 ml für 1 € = 2 €/l", () => {
  const bp = basePrice(1, 500, "ml");
  assert.equal(bp?.unitLabel, "1 l");
  close(bp!.price, 2);
  assert.equal(basePriceText(1, "500.000", "ml"), "1 l = 2,00 €");
  assert.equal(basePriceText(129.99, "50", "ml"), "1 l = 2.599,80 €");
});

test("Grundpreis: 250 g für 2,49 € = 9,96 €/kg", () => {
  close(basePrice(2.49, 250, "g")!.price, 9.96);
  assert.equal(basePrice(1, 1, "stk"), null);
});

test("VK aus EK + Marge + MwSt (Beispiel: 1 € + 60 % + 7 % = 1,71 €)", () => {
  const r = saleFromMargin(1, 60, 7);
  close(r.marginAmount, 0.6, 1e-9);
  close(r.saleNet, 1.6, 1e-9);
  close(r.vatAmount, 0.112, 1e-9);
  assert.equal(r.saleGross, 1.71);
  assert.equal(saleFromMargin(2.5, 40, 19).saleGross, 4.17); // 3,50 netto * 1,19 = 4,165 → 4,17
  assert.equal(saleFromMargin(0.65, 0, 0).saleGross, 0.65);
});

test("Kennzahlen aus EK und (gerundetem) VK", () => {
  // EK 1,00, VK 1,79 brutto bei 7 % → VK netto 1,6729 → Marge 67,3 %
  const i = priceInfo(1, 1.79, 7);
  close(i.saleNet, 1.6729, 0.0001);
  close(i.profit, 0.6729, 0.0001);
  close(i.marginPercent, 67.29, 0.01);
  close(i.vatAmount, 0.1171, 0.0001);
  // genau berechneter Preis ergibt wieder ca. 60 %
  close(priceInfo(1, 1.71, 7).marginPercent, 59.81, 0.01);
});

test("EAN-Prüfziffer", () => {
  assert.ok(isValidGtin("4006381333931"));
  assert.ok(!isValidGtin("4006381333932"));
  assert.ok(isValidGtin("96385074"));
});

test("ZPL-Etikett 80×34 mm", () => {
  const z = buildZpl(
    { name: "Vollmilch", brand: "Hof", content: "500 ml", price: 1, basePrice: "1 l = 2,00 €", ean: "4006381333931", articleNo: "7", date: "02.12.26" },
    { ...REGAL, offsetX: 4, offsetY: -2 },
    3,
  );
  assert.ok(z.startsWith("^XA"));
  assert.ok(z.endsWith("^XZ"));
  assert.ok(z.includes("^PW640") && z.includes("^LL272"));
  assert.ok(z.includes("^CI28"));
  assert.ok(z.includes("^LH4,-2"));
  assert.ok(z.includes("^MTD"), "GK420d = Thermodirekt");
  assert.ok(z.includes("^MNY"), "Etiketten mit Lücke");
  assert.ok(/\^BY2\^BEN,\d+,Y,N\^FD400638133393\^FS/.test(z), "EAN-13 mit 12 Ziffern");
  assert.ok(z.includes("^FD1,00 €^FS"));
  assert.ok(z.includes("^FD1 l = 2,00 €^FS"));
  assert.ok(z.includes("^PQ3,"));
  const evil = buildZpl({ name: "A^XZ~JR", price: 1 }, REGAL);
  assert.ok(!evil.includes("A^XZ") && !evil.includes("~JR"));
  assert.ok(buildZpl({ name: "x", price: 1 }, { ...REGAL, printer: "gk420t" }).includes("^MTT"));
});

test("Pfand auf dem Etikett", () => {
  assert.equal(depositText("0.25"), "zzgl. 0,25 € Pfand");
  assert.equal(depositText("0.08"), "zzgl. 0,08 € Pfand");
  assert.equal(depositText(null), null);
  assert.equal(depositText("0"), null);
  const base = { id: 1, name: "Bier", brandName: "X", ean: null, articleNo: null, contentAmount: "330", contentUnit: "ml", salePriceGross: "1.29" };
  const mit = buildZpl(labelDataFor({ ...base, depositAmount: "0.25" }, "01.01.27"), REGAL);
  const ohne = buildZpl(labelDataFor({ ...base, depositAmount: null }, "01.01.27"), REGAL);
  assert.ok(mit.includes("^FDzzgl. 0,25 € Pfand^FS"));
  assert.ok(!ohne.includes("Pfand"));
  // Grundpreis ohne Pfand gerechnet: 1,29 € / 0,33 l = 3,91 €/l
  assert.ok(mit.includes("^FD1 l = 3,91 €^FS"));
});
