import { test } from "node:test";
import assert from "node:assert/strict";
import { barcodeHint, customLabelData, defaultCustomLayout, EMPTY_CONTENT, parsePrice, sanitizeContent } from "../src/lib/customlabel";
import { buildZpl, DEFAULT_FORMATS, layoutLabel, type LabelFormat } from "../src/lib/label";

const F: LabelFormat = { ...DEFAULT_FORMATS[1], widthMm: 50, heightMm: 30, offsetY: 0, showDate: true, shopName: null };

test("Preis-Eingabe", () => {
  assert.equal(parsePrice("2,99"), 2.99);
  assert.equal(parsePrice("2.99"), 2.99);
  assert.equal(parsePrice(" 3 € "), 3);
  assert.equal(parsePrice("1.299,50"), 1299.5);
  assert.equal(parsePrice(""), null);
  assert.equal(parsePrice("abc"), null);
  assert.equal(parsePrice("-1"), null);
});

test("Barcode-Hinweise", () => {
  assert.equal(barcodeHint("4006381333931"), null);
  assert.ok(barcodeHint("4006381333932")?.includes("Prüfziffer"));
  assert.ok(barcodeHint("12345")?.includes("Code 128"));
  assert.equal(barcodeHint("SAMOSA-01"), null);
  assert.ok(barcodeHint("Süß")?.includes("Umlaute"));
  assert.equal(barcodeHint(""), null);
});

test("Startlayout enthält alle Felder als bearbeitbare Elemente", () => {
  const items = defaultCustomLayout({ ...F, widthMm: 80, heightMm: 34 });
  const types = new Set(items.map((i) => i.type));
  for (const t of ["name", "brand", "price", "basePrice", "barcode", "date"]) assert.ok(types.has(t as never), `fehlt: ${t}`);
  assert.ok(!types.has("sub") && !types.has("foot"));
});

test("Eigenes Etikett: nur ausgefüllte Felder werden gedruckt", () => {
  const layout = defaultCustomLayout({ ...F, widthMm: 80, heightMm: 34 });
  const fmt = { ...F, widthMm: 80, heightMm: 34, layout };
  const voll = buildZpl(customLabelData({ name: "Samosa", line2: "4 Stück", price: "2,99", extra: "Hausgemacht", barcode: "4006381333931", showDate: true }, "03.12.26"), fmt);
  assert.ok(voll.includes("^FDSamosa^FS"));
  assert.ok(voll.includes("^FD4 Stück^FS"));
  assert.ok(voll.includes("^FD2,99 €^FS"));
  assert.ok(voll.includes("^FDHausgemacht^FS"));
  assert.ok(voll.includes("^FD400638133393^FS"), "EAN-13-Barcode");
  assert.ok(voll.includes("^FD03.12.26^FS"));
  const nurName = buildZpl(customLabelData({ ...EMPTY_CONTENT, name: "Nur Text" }), fmt);
  assert.ok(nurName.includes("^FDNur Text^FS"));
  assert.ok(!nurName.includes("€") && !nurName.includes("^BE"), "kein Preis, kein Barcode");
});

test("Vorlagen-Inhalt wird geprüft", () => {
  const c = sanitizeContent({ name: "A".repeat(500), price: 5, showDate: "ja", barcode: "1\u00002" });
  assert.equal(c.name.length, 120);
  assert.equal(c.price, "5");
  assert.equal(c.showDate, false);
  assert.equal(c.barcode, "1 2");
  assert.deepEqual(sanitizeContent(null), EMPTY_CONTENT);
});

test("Langer Code wird in sein Feld eingepasst und überlappt den Preis nicht", () => {
  const fmt = { ...F, widthMm: 50, heightMm: 30 };
  const layout = defaultCustomLayout(fmt);
  const { els } = layoutLabel(customLabelData({ ...EMPTY_CONTENT, name: "Samosa", price: "3,49", barcode: "SAMOSA-04" }), { ...fmt, layout });
  const bc = els.find((e) => e.kind === "barcode");
  const price = els.find((e) => e.kind === "text" && e.role === "price");
  assert.ok(bc && bc.kind === "barcode" && price && price.kind === "text");
  assert.equal(bc.module, 1, "schmaler gedruckt");
  const priceLeft = price.x + price.w - Math.ceil(price.text.length * price.h * 0.56);
  assert.ok(bc.x + bc.w <= priceLeft, `Barcode endet bei ${bc.x + bc.w}, Preis beginnt bei ${priceLeft}`);
});
