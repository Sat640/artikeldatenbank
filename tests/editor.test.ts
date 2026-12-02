import { test } from "node:test";
import assert from "node:assert/strict";
import { autoLayoutItems, buildZpl, DEFAULT_FORMATS, layoutLabel, sanitizeLayout, type LabelData, type LabelFormat } from "../src/lib/label";

const F: LabelFormat = { ...DEFAULT_FORMATS[1], showDate: true, shopName: "Mein Laden" };
const D: LabelData = { name: "Origin Beer", brand: "Origin", content: "330 ml", price: 1.39, basePrice: "1 l = 4,21 €", deposit: "zzgl. 0,25 € Pfand", ean: "5039362200297", articleNo: "7", date: "02.12.26" };

test("Automatisches Layout lässt sich 1:1 als eigenes Layout übernehmen", () => {
  const auto = layoutLabel(D, F).els;
  const items = autoLayoutItems(D, F);
  const custom = layoutLabel(D, { ...F, layout: items }).els;
  assert.equal(custom.length, auto.length);
  for (let i = 0; i < auto.length; i++) {
    assert.equal(custom[i].kind, auto[i].kind);
    assert.equal(custom[i].x, auto[i].x);
    assert.equal(custom[i].y, auto[i].y);
  }
});

test("Eigenes Layout bestimmt den Druck (Position, Größe, eigener Text, Rahmen)", () => {
  const layout = sanitizeLayout([
    { id: "p", type: "price", x: 100, y: 50, w: 300, h: 90, lines: 1, align: "C" },
    { id: "t", type: "text", x: 10, y: 10, w: 200, h: 30, lines: 1, align: "L", text: "ANGEBOT" },
    { id: "b", type: "box", x: 2, y: 2, w: 452, h: 252, lines: 1, align: "L", thick: 4 },
    { id: "d", type: "deposit", x: 10, y: 220, w: 300, h: 24, lines: 1, align: "L" },
  ])!;
  const z = buildZpl(D, { ...F, layout });
  assert.ok(z.includes("^FO100,50^A0N,"), "Preis an eigener Position");
  assert.ok(z.includes(",C^FD1,39 €^FS"), "zentriert");
  assert.ok(z.includes("^FO10,10^A0N,30,27^FB200,1,0,L^FDANGEBOT^FS"));
  assert.ok(z.includes("^FO2,2^GB452,252,4^FS"), "Rahmen");
  // ohne Pfand wird die Pfandzeile weggelassen
  const ohne = buildZpl({ ...D, deposit: null }, { ...F, layout });
  assert.ok(z.includes("Pfand") && !ohne.includes("Pfand"));
});

test("Gespeicherte Layouts werden geprüft und begrenzt", () => {
  assert.equal(sanitizeLayout(null), null);
  assert.equal(sanitizeLayout([]), null);
  const l = sanitizeLayout([
    { id: "<script>", type: "text", x: 99999, y: -999, w: 0, h: 9999, lines: 99, align: "X", text: "A\u0000B".repeat(100) },
    { type: "unbekannt", x: 1 },
  ])!;
  assert.equal(l.length, 1);
  const it = l[0];
  assert.equal(it.id, "script");
  assert.equal(it.x, 1200);
  assert.equal(it.y, -50);
  assert.equal(it.w, 4);
  assert.equal(it.h, 600);
  assert.equal(it.lines, 4);
  assert.equal(it.align, "L");
  assert.ok(it.text!.length <= 120 && !it.text!.includes("\u0000"));
  // Elemente außerhalb werden beim Druck auf das Etikett geklemmt
  const { W, H, els } = layoutLabel(D, { ...F, layout: l });
  for (const e of els) assert.ok(e.x >= 0 && e.x < W && e.y >= 0 && e.y < H);
});
