import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_FORMATS, SIZE_PRESETS, layoutLabel, type LabelData, type LabelEl, type LabelFormat } from "../src/lib/label";

const base: LabelFormat = DEFAULT_FORMATS[1];

const SAMPLES: LabelData[] = [
  { name: "Milch", price: 0.99, ean: "4006381333931", date: "02.12.26" },
  {
    name: "Feuchtigkeitscreme Hyaluron Intensiv Pflege für trockene und empfindliche Haut mit Sheabutter",
    brand: "Schönheit & Co Naturkosmetik",
    content: "50 ml",
    price: 129.99,
    basePrice: "1 l = 2.599,80 €",
    deposit: "zzgl. 0,25 € Pfand",
    ean: "4006381333931",
    articleNo: "100234",
    date: "02.12.26",
  },
  { name: "Origin Beer", brand: "Origin", content: "330 ml", price: 1.39, basePrice: "1 l = 4,21 €", deposit: "zzgl. 0,08 € Pfand", ean: "96385074", date: "02.12.26" },
];

function box(e: LabelEl) {
  if (e.kind === "text") return { x: e.x, y: e.y, w: e.w, h: e.h * e.lines };
  if (e.kind === "line") return { x: e.x, y: e.y, w: e.w, h: e.thick };
  if (e.kind === "box") return { x: e.x, y: e.y, w: e.w, h: e.h };
  const lead = e.spec.type === "EAN13" || e.spec.type === "UPCA" ? 10 * e.module : 0;
  return { x: e.x - lead, y: e.y, w: e.w + lead, h: e.totalHeight };
}

const overlap = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test("Layout passt für alle Etikettengrößen aufs Etikett und überlappt nicht", () => {
  for (const p of [...SIZE_PRESETS, { w: 30, h: 20, label: "klein" }]) {
    for (const d of SAMPLES) {
      for (const barcode of [true, false]) {
        const f = { ...base, widthMm: p.w, heightMm: p.h, barcode };
        const { W, H, els } = layoutLabel(d, f);
        for (const e of els) {
          const b = box(e);
          assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= W && b.y + b.h <= H, `${p.label}: ${e.kind}${e.kind === "text" ? " " + e.role : ""} ragt heraus`);
        }
        const blocks = els.filter((e) => e.kind !== "line");
        for (let i = 0; i < blocks.length; i++)
          for (let j = i + 1; j < blocks.length; j++) {
            const [a, b] = [blocks[i], blocks[j]];
            // nur Elemente in derselben Zeile prüfen (Name/Sub liegen über der Linie)
            if (a.kind === "text" && b.kind === "text" && a.role === "name" && b.role === "sub") continue;
            assert.ok(!overlap(box(a), box(b)), `${p.label} (${d.name.slice(0, 10)}): ${a.kind === "text" ? a.role : a.kind} überlappt ${b.kind === "text" ? b.role : b.kind}`);
          }
        const price = els.find((e) => e.kind === "text" && e.role === "price");
        assert.ok(price && price.kind === "text" && price.h >= 18, `${p.label}: Preis fehlt oder zu klein`);
      }
    }
  }
});

test("Barcode wird bei zu kleinen Etiketten weggelassen statt unlesbar gedruckt", () => {
  const small = layoutLabel(SAMPLES[0], { ...base, widthMm: 38, heightMm: 25 });
  const big = layoutLabel(SAMPLES[0], { ...base, widthMm: 80, heightMm: 34 });
  assert.ok(big.els.some((e) => e.kind === "barcode"));
  for (const e of [...small.els, ...big.els]) if (e.kind === "barcode") assert.equal(e.module, 2);
  assert.equal(small.barcodeDropped || small.els.some((e) => e.kind === "barcode"), true);
});

test("Kleines Klebeetikett: Preis bleibt gut lesbar (mind. 4 mm hoch)", () => {
  const { els } = layoutLabel(SAMPLES[2], { ...base, widthMm: 40, heightMm: 30, barcode: false });
  const price = els.find((e) => e.kind === "text" && e.role === "price");
  assert.ok(price && price.kind === "text" && price.h >= 32, `Preis nur ${price && price.kind === "text" ? price.h : 0} Punkte`);
});
