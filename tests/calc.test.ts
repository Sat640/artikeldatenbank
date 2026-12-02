import { test } from "node:test";
import assert from "node:assert/strict";
import { basePrice, priceInfo, roundPrice, saleFromMargin, saleFromMarkup } from "../src/lib/calc";
import { buildZpl, LABEL_H, LABEL_W } from "../src/lib/label";
import { basePriceText } from "../src/lib/labeldata";
import { isValidGtin } from "../src/lib/ean";

const close = (a: number | null, b: number, eps = 0.005) => assert.ok(a !== null && Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test("Grundpreis: 500 ml für 1 € = 2 €/l", () => {
  const bp = basePrice(1, 500, "ml");
  assert.equal(bp?.unitLabel, "1 l");
  close(bp!.price, 2);
  assert.equal(basePriceText(1, "500.000", "ml"), "1 l = 2,00 €");
});

test("Grundpreis: 250 g für 2,49 € = 9,96 €/kg", () => {
  close(basePrice(2.49, 250, "g")!.price, 9.96);
  assert.equal(basePrice(1, 1, "stk"), null);
});

test("Marge, Aufschlag, MwSt", () => {
  // EK netto 0,65 €, VK brutto 1,00 €, 7 % MwSt → VK netto 0,9346
  const i = priceInfo(0.65, 1.0, 7);
  close(i.saleNet, 0.9346, 0.0001);
  close(i.profit, 0.2846, 0.0001);
  close(i.marginPercent, 30.45, 0.01);
  close(i.markupPercent, 43.78, 0.01);
  close(i.vatAmount, 0.0654, 0.0001);
});

test("VK aus Marge und Aufschlag", () => {
  // EK 0,70, 30 % Marge, 7 % → 0,70/0,7 = 1,00 netto → 1,07 brutto
  close(saleFromMargin(0.7, 30, 7), 1.07);
  close(saleFromMarkup(1, 50, 19), 1.785);
  assert.equal(saleFromMargin(1, 100, 7), null);
});

test("Preisrundung", () => {
  assert.equal(roundPrice(1.07, "x99"), 1.99);
  assert.equal(roundPrice(1.99, "x99"), 1.99);
  assert.equal(roundPrice(1.07, "x9"), 1.09);
  assert.equal(roundPrice(1.1, "x9"), 1.19);
  assert.equal(roundPrice(1.3, "x49_99"), 1.49);
  assert.equal(roundPrice(1.5, "x49_99"), 1.99);
  assert.equal(roundPrice(1.01, "x05"), 1.05);
  assert.equal(roundPrice(1.234, "none"), 1.23);
});

test("EAN-Prüfziffer", () => {
  assert.ok(isValidGtin("4006381333931"));
  assert.ok(!isValidGtin("4006381333932"));
  assert.ok(isValidGtin("96385074"));
});

test("ZPL-Etikett 80×34 mm", () => {
  const z = buildZpl(
    { name: "Vollmilch", brand: "Hof", content: "500 ml", price: 1, basePrice: "1 l = 2,00 €", ean: "4006381333931", articleNo: "7", date: "02.12.26" },
    { offsetX: 4, offsetY: -2 },
    3,
  );
  assert.ok(z.startsWith("^XA"));
  assert.ok(z.endsWith("^XZ"));
  assert.ok(z.includes(`^PW${LABEL_W}`) && LABEL_W === 640);
  assert.ok(z.includes(`^LL${LABEL_H}`) && LABEL_H === 272);
  assert.ok(z.includes("^CI28"));
  assert.ok(z.includes("^LH4,-2"));
  assert.ok(z.includes("^BEN,64,Y,N^FD400638133393^FS"), "EAN-13 mit 12 Ziffern");
  assert.ok(z.includes("^FD1,00 €^FS"));
  assert.ok(z.includes("^FD1 l = 2,00 €^FS"));
  assert.ok(z.includes("^PQ3,"));
  // Steuerzeichen werden entschärft
  const evil = buildZpl({ name: "A^XZ~JR", price: 1 }, {});
  assert.ok(!evil.includes("A^XZ") && !evil.includes("~JR"));
});
