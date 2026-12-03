/**
 * Etiketten für Zebra-Drucker (GK420d / GK420t, 203 dpi = 8 Punkte pro mm).
 * Das Layout wird für jede Etikettengröße berechnet und als Liste von Elementen
 * beschrieben. Daraus entstehen ZPL (Drucker) und HTML (Vorschau / Browser-Druck),
 * damit Vorschau und Druck immer übereinstimmen.
 */

export const DOTS_PER_MM = 8;

export type LabelData = {
  name: string;
  brand?: string | null;
  content?: string | null; // z. B. "500 ml"
  price: number | null; // VK brutto
  basePrice?: string | null; // z. B. "1 l = 2,00 €"
  deposit?: string | null; // z. B. "zzgl. 0,25 € Pfand"
  ean?: string | null;
  articleNo?: string | null;
  date?: string | null; // z. B. "02.12.26"
};

export type PrinterModel = "gk420d" | "gk420t" | "gk420t-direkt";
export type MediaSensing = "gap" | "continuous" | "mark";

export type LabelFormat = {
  id: string;
  name: string;
  widthMm: number;
  heightMm: number;
  printer: PrinterModel;
  media: MediaSensing;
  barcode: boolean; // Barcode drucken, wenn er lesbar draufpasst
  offsetX: number; // Punkte
  offsetY: number;
  darkness: number | null; // 0–30, null = Druckereinstellung
  showDate: boolean;
  shopName: string | null;
  /** Eigenes Layout aus dem Etiketten-Editor; null = automatisches Layout */
  layout?: LayoutItem[] | null;
};

// ---------------------------------------------------------------- Eigenes Layout (Editor)

export type LayoutType =
  | "name"
  | "sub"
  | "brand"
  | "content"
  | "price"
  | "basePrice"
  | "deposit"
  | "foot"
  | "date"
  | "articleNo"
  | "ean"
  | "shop"
  | "text"
  | "barcode"
  | "line"
  | "box";

export type LayoutItem = {
  id: string;
  type: LayoutType;
  x: number; // Punkte
  y: number;
  w: number;
  h: number; // Texte: Schrifthöhe · Barcode: Balkenhöhe · Rahmen: Höhe
  lines: number;
  align: "L" | "C" | "R";
  text?: string; // eigener Text
  thick?: number; // Linie / Rahmen
  module?: number; // Barcode-Modulbreite in Punkten
};

export const LAYOUT_TYPES: {
  type: LayoutType;
  label: string;
  sample?: string;
}[] = [
  { type: "name", label: "Artikelname" },
  { type: "sub", label: "Marke · Inhalt" },
  { type: "brand", label: "Marke" },
  { type: "content", label: "Inhalt" },
  { type: "price", label: "Preis" },
  { type: "basePrice", label: "Grundpreis" },
  { type: "deposit", label: "Pfand" },
  { type: "barcode", label: "Barcode" },
  { type: "date", label: "Datum" },
  { type: "articleNo", label: "Artikelnummer" },
  { type: "ean", label: "EAN als Text" },
  { type: "shop", label: "Geschäftsname" },
  { type: "foot", label: "Fußzeile (Datum · Art.-Nr.)" },
  { type: "text", label: "Eigener Text" },
  { type: "line", label: "Linie" },
  { type: "box", label: "Rahmen" },
];

const ALL_TYPES = new Set(LAYOUT_TYPES.map((t) => t.type));

/** Prüft ein gespeichertes Layout (vom Browser) und begrenzt alle Werte. */
export function sanitizeLayout(raw: unknown): LayoutItem[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const n = (v: unknown, lo: number, hi: number, d: number) => {
    const x = Number(v);
    return Number.isFinite(x) ? Math.round(Math.max(lo, Math.min(hi, x))) : d;
  };
  const out: LayoutItem[] = [];
  for (const r of raw.slice(0, 40) as Record<string, unknown>[]) {
    if (!r || typeof r !== "object" || !ALL_TYPES.has(r.type as LayoutType))
      continue;
    const item: LayoutItem = {
      id:
        String(r.id ?? "")
          .replace(/[^\w-]/g, "")
          .slice(0, 24) || Math.random().toString(36).slice(2, 10),
      type: r.type as LayoutType,
      x: n(r.x, -50, 1200, 0),
      y: n(r.y, -50, 1200, 0),
      w: n(r.w, 4, 1200, 100),
      h: n(r.h, 2, 600, 24),
      lines: n(r.lines, 1, 4, 1),
      align: r.align === "R" || r.align === "C" ? r.align : "L",
    };
    if (item.type === "text")
      item.text = String(r.text ?? "")
        .replace(/[\u0000-\u001f]/g, " ")
        .slice(0, 120);
    if (item.type === "line" || item.type === "box")
      item.thick = n(r.thick, 1, 20, 2);
    if (item.type === "barcode") item.module = n(r.module, 1, 4, 2);
    out.push(item);
  }
  return out.length ? out : null;
}

export const PRINTERS: { value: PrinterModel; label: string }[] = [
  { value: "gk420d", label: "GK420d (ohne Farbband)" },
  { value: "gk420t", label: "GK420t mit Farbband" },
  { value: "gk420t-direkt", label: "GK420t ohne Farbband" },
];

export const MEDIA: { value: MediaSensing; label: string }[] = [
  { value: "gap", label: "Etiketten mit Lücke (Standard)" },
  { value: "mark", label: "Etiketten mit schwarzer Markierung" },
  { value: "continuous", label: "Endlosmaterial" },
];

/** Gängige Größen für Regal- und Klebeetiketten (Breite × Höhe in mm). */
export const SIZE_PRESETS: { w: number; h: number; label: string }[] = [
  { w: 80, h: 34, label: "80 × 34 mm (Regaletikett)" },
  { w: 70, h: 30, label: "70 × 30 mm" },
  { w: 60, h: 40, label: "60 × 40 mm" },
  { w: 60, h: 30, label: "60 × 30 mm" },
  { w: 57, h: 32, label: "57 × 32 mm (Klebeetikett)" },
  { w: 51, h: 25, label: "51 × 25 mm (2 × 1 Zoll)" },
  { w: 50, h: 30, label: "50 × 30 mm" },
  { w: 50, h: 25, label: "50 × 25 mm" },
  { w: 40, h: 30, label: "40 × 30 mm" },
  { w: 38, h: 25, label: "38 × 25 mm" },
  { w: 76, h: 51, label: "76 × 51 mm (3 × 2 Zoll)" },
  { w: 102, h: 51, label: "102 × 51 mm (4 × 2 Zoll)" },
];

export const DEFAULT_FORMATS: LabelFormat[] = [
  {
    id: "regal",
    name: "Regaletikett",
    widthMm: 80,
    heightMm: 34,
    printer: "gk420d",
    media: "gap",
    barcode: true,
    offsetX: 0,
    offsetY: 0,
    darkness: null,
    showDate: true,
    shopName: null,
  },
  {
    id: "klebe",
    name: "Klebeetikett",
    widthMm: 57,
    heightMm: 32,
    printer: "gk420d",
    media: "gap",
    barcode: true,
    offsetX: 0,
    offsetY: 40, // 5 mm tiefer: Klebeetiketten-Rollen beginnen beim GK420d oft etwas über der Kante
    darkness: null,
    showDate: true,
    shopName: null,
  },
];

export function labelDots(f: Pick<LabelFormat, "widthMm" | "heightMm">) {
  return {
    W: Math.round(f.widthMm * DOTS_PER_MM),
    H: Math.round(f.heightMm * DOTS_PER_MM),
  };
}

export function priceText(p: number | null) {
  return p === null ? "" : p.toFixed(2).replace(".", ",") + " €";
}

// ---------------------------------------------------------------- Barcode

type BarcodeSpec =
  | { type: "EAN13"; data: string } // 12 Ziffern, Prüfziffer rechnet der Drucker
  | { type: "EAN8"; data: string } // 7 Ziffern
  | { type: "UPCA"; data: string } // 11 Ziffern
  | { type: "CODE128"; data: string };

export function barcodeSpec(
  ean: string | null | undefined,
): BarcodeSpec | null {
  if (!ean) return null;
  const c = ean.trim();
  if (/^\d{13}$/.test(c)) return { type: "EAN13", data: c };
  if (/^\d{8}$/.test(c)) return { type: "EAN8", data: c };
  if (/^\d{12}$/.test(c)) return { type: "UPCA", data: c };
  if (/^[\x20-\x7e]{1,20}$/.test(c)) return { type: "CODE128", data: c };
  return null;
}

/** Breite in Modulen inkl. Platz für die vorangestellte Klarschrift-Ziffer. */
function barcodeModules(spec: BarcodeSpec) {
  switch (spec.type) {
    case "EAN13":
      return { lead: 10, bars: 95 };
    case "UPCA":
      return { lead: 10, bars: 95 };
    case "EAN8":
      return { lead: 0, bars: 67 };
    case "CODE128":
      return { lead: 0, bars: 11 * spec.data.length + 35 };
  }
}

/**
 * Barcode in eine Höchstbreite einpassen: Modulbreite (Strichbreite) bei Bedarf verkleinern.
 * 2 Punkte = 0,25 mm (gut scanbar), 1 Punkt = 0,125 mm (nur für kurze Codes / gute Scanner).
 */
export function barcodeFit(spec: BarcodeSpec, preferredModule: number, maxWidth?: number) {
  const { lead, bars } = barcodeModules(spec);
  let mod = Math.max(1, Math.round(preferredModule));
  while (mod > 1 && maxWidth !== undefined && (lead + bars) * mod > maxWidth) mod--;
  return { module: mod, lead, bars, width: (lead + bars) * mod, narrowed: mod < preferredModule };
}

// ---------------------------------------------------------------- Layout

export type TextEl = {
  kind: "text";
  role: string;
  x: number;
  y: number;
  w: number;
  h: number;
  lines: number;
  align: "L" | "C" | "R";
  bold: boolean;
  text: string;
};
export type LineEl = {
  kind: "line";
  x: number;
  y: number;
  w: number;
  thick: number;
};
export type BoxEl = {
  kind: "box";
  x: number;
  y: number;
  w: number;
  h: number;
  thick: number;
};
export type BarcodeEl = {
  kind: "barcode";
  x: number;
  y: number;
  w: number;
  module: number;
  barHeight: number;
  totalHeight: number;
  spec: BarcodeSpec;
};
export type LabelEl = TextEl | LineEl | BoxEl | BarcodeEl;

const clamp = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, n));
/** geschätzte Zeichenbreite der Zebra-Schrift 0 (relativ zur Schrifthöhe) */
const CHAR = 0.5;
const PRICE_CHAR = 0.56;

/** Schriftgröße so wählen, dass ein einzeiliger Text vollständig in die Breite passt (Pflichtangaben). */
function fitFont(text: string, h: number, width: number, min = 10) {
  return Math.max(min, Math.min(h, Math.floor(width / (text.length * CHAR))));
}

function fitText(text: string, h: number, width: number, lines: number) {
  const perLine = Math.max(4, Math.floor(width / (h * CHAR)));
  const max = perLine * lines;
  const used = Math.min(lines, Math.max(1, Math.ceil(text.length / perLine)));
  const t = text.length > max ? text.slice(0, max - 3).trimEnd() + "..." : text;
  return { text: t, lines: used };
}

/** Berechnet die Positionen aller Elemente für ein Etikett beliebiger Größe. */
/** Text eines Layout-Felds für einen konkreten Artikel ("" = nichts drucken). */
export function fieldText(
  type: LayoutType,
  d: LabelData,
  f: LabelFormat,
  custom?: string,
): string {
  switch (type) {
    case "name":
      return d.name;
    case "sub":
      return [d.brand, d.content].filter(Boolean).join("  ·  ");
    case "brand":
      return d.brand ?? "";
    case "content":
      return d.content ?? "";
    case "price":
      return priceText(d.price);
    case "basePrice":
      return d.basePrice ?? "";
    case "deposit":
      return d.deposit ?? "";
    case "date":
      return d.date ?? "";
    case "articleNo":
      return d.articleNo ? `Art. ${d.articleNo}` : "";
    case "ean":
      return d.ean ?? "";
    case "shop":
      return f.shopName ?? "";
    case "foot":
      return [
        f.showDate ? d.date : null,
        d.articleNo ? `Art. ${d.articleNo}` : null,
        f.shopName,
      ]
        .filter(Boolean)
        .join("  ");
    case "text":
      return custom ?? "";
    default:
      return "";
  }
}

const BOLD_TYPES = new Set<LayoutType>(["name", "price"]);

/** Elemente aus einem eigenen Layout (Editor) für einen konkreten Artikel. */
function customLayout(d: LabelData, f: LabelFormat, items: LayoutItem[]) {
  const { W, H } = labelDots(f);
  const els: LabelEl[] = [];
  for (const it of items) {
    const x = clamp(it.x, 0, W - 4);
    const y = clamp(it.y, 0, H - 2);
    const w = clamp(it.w, 4, W - x);
    if (it.type === "line") {
      els.push({ kind: "line", x, y, w, thick: it.thick ?? 2 });
    } else if (it.type === "box") {
      els.push({
        kind: "box",
        x,
        y,
        w,
        h: clamp(it.h, 4, H - y),
        thick: it.thick ?? 2,
      });
    } else if (it.type === "barcode") {
      const spec = barcodeSpec(d.ean);
      if (!spec) continue;
      // Feldbreite = Höchstbreite; zu lange Codes werden schmaler gedruckt
      const { module: mod, lead, bars } = barcodeFit(spec, it.module ?? 2, w);
      const interp = 10 * mod + 4;
      const barHeight = clamp(it.h, 10, H - y - interp);
      els.push({
        kind: "barcode",
        x: x + lead * mod,
        y,
        w: bars * mod,
        module: mod,
        barHeight,
        totalHeight: barHeight + interp,
        spec,
      });
    } else {
      const text = fieldText(it.type, d, f, it.text);
      if (!text) continue;
      let h = clamp(it.h, 8, 400);
      let shown = text;
      let lines = it.lines;
      if (it.type === "price")
        h = Math.min(h, Math.floor(w / (text.length * PRICE_CHAR)));
      else if (
        [
          "basePrice",
          "deposit",
          "foot",
          "date",
          "articleNo",
          "ean",
          "shop",
        ].includes(it.type) ||
        (it.lines === 1 && it.type !== "name" && it.type !== "text")
      )
        h = fitFont(text, h, w, 8); // einzeilige Angaben verkleinern statt abschneiden
      else ({ text: shown, lines } = fitText(text, h, w, it.lines));
      els.push({
        kind: "text",
        role: it.type,
        x,
        y,
        w,
        h: Math.max(8, h),
        lines,
        align: it.align,
        bold: BOLD_TYPES.has(it.type),
        text: shown,
      });
    }
  }
  return { W, H, els, barcodeDropped: false };
}

/** Wandelt das automatische Layout in bearbeitbare Elemente um (Startpunkt im Editor). */
export function autoLayoutItems(d: LabelData, f: LabelFormat): LayoutItem[] {
  const { els } = layoutLabel(d, { ...f, layout: null });
  const roleMap: Record<string, LayoutType> = {
    name: "name",
    sub: "sub",
    price: "price",
    base: "basePrice",
    deposit: "deposit",
    foot: "foot",
  };
  return els.map((e, i): LayoutItem => {
    const id = `e${i}${Math.random().toString(36).slice(2, 6)}`;
    if (e.kind === "text")
      return {
        id,
        type: roleMap[e.role] ?? "text",
        x: e.x,
        y: e.y,
        w: e.w,
        h: e.h,
        lines: e.role === "name" ? 2 : e.lines,
        align: e.align,
        text: roleMap[e.role] ? undefined : e.text,
      };
    if (e.kind === "line")
      return {
        id,
        type: "line",
        x: e.x,
        y: e.y,
        w: e.w,
        h: e.thick,
        lines: 1,
        align: "L",
        thick: e.thick,
      };
    if (e.kind === "box")
      return {
        id,
        type: "box",
        x: e.x,
        y: e.y,
        w: e.w,
        h: e.h,
        lines: 1,
        align: "L",
        thick: e.thick,
      };
    const lead =
      e.spec.type === "EAN13" || e.spec.type === "UPCA" ? 10 * e.module : 0;
    return {
      id,
      type: "barcode",
      x: e.x - lead,
      y: e.y,
      w: e.w + lead,
      h: e.barHeight,
      lines: 1,
      align: "L",
      module: e.module,
    };
  });
}

export function layoutLabel(
  d: LabelData,
  f: LabelFormat,
): { W: number; H: number; els: LabelEl[]; barcodeDropped: boolean } {
  if (f.layout && f.layout.length) return customLayout(d, f, f.layout);
  const { W, H } = labelDots(f);
  const els: LabelEl[] = [];
  // Schriftskalierung bezogen auf 80 × 34 mm; Mittelwert aus Breite und Höhe,
  // damit schmale Etiketten nicht unnötig winzige Schrift bekommen
  const fs = Math.min(H / 272, Math.sqrt((W / 640) * (H / 272)));
  const m = clamp(Math.round(Math.min(W, H) * 0.06), 8, 16); // Rand
  const gap = Math.max(3, Math.round(6 * fs));
  const innerW = W - 2 * m;

  // Sicherheitsrand oben 2,5 mm / unten 1,5 mm: der Etiketteneinzug hat etwas Toleranz,
  // sonst wird die erste Zeile leicht angeschnitten
  const TOP = 20;
  const BOTTOM = 12;
  let y = TOP;

  // Artikelname (1–2 Zeilen)
  const nameH = clamp(Math.round(32 * fs), 16, 44);
  const name = fitText(d.name, nameH, innerW, H >= 180 ? 2 : 1);
  els.push({
    kind: "text",
    role: "name",
    x: m,
    y,
    w: innerW,
    h: nameH,
    lines: name.lines,
    align: "L",
    bold: true,
    text: name.text,
  });
  y += nameH * name.lines + Math.round(gap * 0.6);

  // Marke · Inhalt
  const sub = [d.brand, d.content].filter(Boolean).join("  ·  ");
  const subH = clamp(Math.round(24 * fs), 12, 30);
  if (sub) {
    els.push({
      kind: "text",
      role: "sub",
      x: m,
      y,
      w: innerW,
      h: subH,
      lines: 1,
      align: "L",
      bold: false,
      text: fitText(sub, subH, innerW, 1).text,
    });
    y += subH + Math.round(gap * 0.6);
  }

  // Trennlinie
  const thick = Math.max(1, Math.round(2 * fs));
  els.push({ kind: "line", x: m, y, w: innerW, thick });
  y += thick + gap;

  const bottom = H - BOTTOM;
  const smallH = clamp(Math.round(26 * fs), 12, 30); // Grundpreis / Pfand
  const footH = clamp(Math.round(18 * fs), 11, 20);
  const foot = [
    f.showDate ? d.date : null,
    d.articleNo ? `Art. ${d.articleNo}` : null,
    f.shopName,
  ]
    .filter(Boolean)
    .join("  ");
  const price = priceText(d.price);

  // Barcode nur, wenn er mit 2 Punkten Modulbreite (0,25 mm, gut scanbar) draufpasst
  const spec = f.barcode ? barcodeSpec(d.ean) : null;
  let bc: BarcodeEl | null = null;
  let barcodeDropped = false;
  if (spec) {
    const mod = 2;
    const { lead, bars } = barcodeModules(spec);
    const bcW = (lead + bars) * mod;
    const minPriceW =
      Math.max(price.length, 6) *
      PRICE_CHAR *
      clamp(Math.round(48 * fs), 22, 60);
    const areaBottom = foot ? bottom - footH - Math.round(gap * 0.5) : bottom;
    const interp = 10 * mod + 4;
    const barHeight = Math.min(Math.round(72 * fs), areaBottom - y - interp);
    if (bcW + gap + minPriceW <= innerW && barHeight >= 24) {
      const totalHeight = barHeight + interp;
      const by =
        y + Math.max(0, Math.round((areaBottom - y - totalHeight) / 2));
      bc = {
        kind: "barcode",
        x: m + lead * mod,
        y: by,
        w: bars * mod,
        module: mod,
        barHeight,
        totalHeight,
        spec,
      };
      els.push(bc);
    } else {
      barcodeDropped = true;
    }
  }

  // Fußzeile links unten
  let footW = 0;
  if (foot) {
    footW = Math.min(
      bc ? bc.x + bc.w - m : innerW * 0.45,
      Math.ceil(foot.length * footH * CHAR) + 4,
    );
    els.push({
      kind: "text",
      role: "foot",
      x: m,
      y: bottom - footH,
      w: Math.round(footW),
      h: footH,
      lines: 1,
      align: "L",
      bold: false,
      text: fitText(foot, footH, footW, 1).text,
    });
  }

  // Rechte Spalte von unten nach oben: Pfand, Grundpreis, darüber der Preis
  const colX = bc ? bc.x + bc.w + gap : m;
  const colW = W - m - colX;
  // Zeilen auf Höhe der Fußzeile dürfen diese nicht überdecken
  const lowX = !bc && foot ? Math.max(colX, m + footW + gap) : colX;
  let yb = bottom;
  const lowLines: { role: string; text: string }[] = [];
  if (d.deposit) lowLines.push({ role: "deposit", text: d.deposit });
  if (d.basePrice) lowLines.push({ role: "base", text: d.basePrice });
  for (const [i, ln] of lowLines.entries()) {
    const x = i === 0 ? lowX : colX;
    const w = W - m - x;
    const h = fitFont(ln.text, smallH, w); // Grundpreis/Pfand nie abschneiden
    const ty = yb - h;
    els.push({
      kind: "text",
      role: ln.role,
      x,
      y: ty,
      w,
      h,
      lines: 1,
      align: "R",
      bold: false,
      text: ln.text,
    });
    yb = ty - Math.round(gap * 0.5);
  }
  if (price) {
    const avail = yb - y;
    const byWidth = Math.floor(colW / (price.length * PRICE_CHAR));
    const ph = clamp(Math.min(avail, byWidth, Math.round(130 * fs)), 18, 400);
    const py = y + Math.max(0, Math.round((avail - ph) / 2));
    els.push({
      kind: "text",
      role: "price",
      x: colX,
      y: py,
      w: colW,
      h: ph,
      lines: 1,
      align: "R",
      bold: true,
      text: price,
    });
  }

  return { W, H, els, barcodeDropped };
}

// ---------------------------------------------------------------- ZPL

/** Steuerzeichen für ZPL entschärfen (^ und ~ sind Befehlszeichen). */
function zplText(s: string | null | undefined) {
  return (s ?? "")
    .replace(/[\^~\\]/g, " ")
    .replace(/[\r\n]+/g, " ")
    .trim();
}

function zplBarcode(b: BarcodeEl) {
  const pre = `^FO${b.x},${b.y}^BY${b.module}`;
  switch (b.spec.type) {
    case "EAN13":
      return `${pre}^BEN,${b.barHeight},Y,N^FD${b.spec.data.slice(0, 12)}^FS`;
    case "EAN8":
      return `${pre}^B8N,${b.barHeight},Y,N^FD${b.spec.data.slice(0, 7)}^FS`;
    case "UPCA":
      return `${pre}^BUN,${b.barHeight},Y,N,Y^FD${b.spec.data.slice(0, 11)}^FS`;
    case "CODE128":
      return `${pre}^BCN,${b.barHeight},Y,N,N^FD${zplText(b.spec.data)}^FS`;
  }
}

/** Ein Etikett als ZPL. copies = Anzahl gleicher Etiketten. */
export function buildZpl(d: LabelData, f: LabelFormat, copies = 1): string {
  const { W, H, els } = layoutLabel(d, f);
  const oy = Math.round(f.offsetY);
  // Bei Versatz nach unten die Etikettenlänge mitverlängern, sonst schneidet der Drucker die unterste Zeile ab
  const lines: string[] = [
    "^XA",
    "^CI28",
    `^PW${W}`,
    `^LL${H + Math.max(0, oy)}`,
    `^LH${Math.round(f.offsetX)},${oy}`,
  ];
  lines.push(f.printer === "gk420t" ? "^MTT" : "^MTD"); // Thermotransfer bzw. Thermodirekt
  lines.push(
    f.media === "continuous" ? "^MNN" : f.media === "mark" ? "^MNM" : "^MNY",
  );
  if (f.darkness !== null && f.darkness !== undefined)
    lines.push(
      `~SD${String(clamp(Math.round(f.darkness), 0, 30)).padStart(2, "0")}`,
    );
  for (const e of els) {
    if (e.kind === "text") {
      const w = Math.round(e.h * 0.9);
      lines.push(
        `^FO${e.x},${e.y}^A0N,${e.h},${w}^FB${e.w},${e.lines},0,${e.align}^FD${zplText(e.text)}^FS`,
      );
    } else if (e.kind === "line") {
      lines.push(`^FO${e.x},${e.y}^GB${e.w},${e.thick},${e.thick}^FS`);
    } else if (e.kind === "box") {
      lines.push(`^FO${e.x},${e.y}^GB${e.w},${e.h},${e.thick}^FS`);
    } else {
      lines.push(zplBarcode(e));
    }
  }
  lines.push(`^PQ${clamp(Math.round(copies), 1, 999)},0,1,N`);
  lines.push("^XZ");
  return lines.join("\n");
}

// ---------------------------------------------------------------- HTML

function esc(s: string | null | undefined) {
  return (s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
}

/**
 * HTML-Abbild des Etiketts. scalePx = Pixel pro Druckpunkt (Vorschau) oder null für echte mm (Druck).
 * `barcodeSvg` wird clientseitig mit JsBarcode erzeugt.
 */
export function buildLabelHtml(
  d: LabelData,
  f: LabelFormat,
  scalePx: number | null,
  barcodeSvg: string | null,
) {
  const { W, H, els } = layoutLabel(d, f);
  const u = (dots: number) =>
    scalePx === null
      ? `${(dots / DOTS_PER_MM).toFixed(3)}mm`
      : `${(dots * scalePx).toFixed(2)}px`;
  const parts: string[] = [];
  for (const e of els) {
    if (e.kind === "text") {
      const style = [
        "position:absolute",
        `left:${u(e.x)}`,
        `top:${u(e.y)}`,
        `width:${u(e.w)}`,
        `font-size:${u(e.h * 0.95)}`,
        `line-height:${u(e.h)}`,
        `max-height:${u(e.h * e.lines)}`,
        "overflow:hidden",
        `text-align:${e.align === "R" ? "right" : e.align === "C" ? "center" : "left"}`,
        `font-weight:${e.bold ? 700 : 400}`,
        e.lines === 1 ? "white-space:nowrap" : "",
        e.role === "price" ? "letter-spacing:-0.02em" : "",
      ].filter(Boolean);
      parts.push(`<div style="${style.join(";")}">${esc(e.text)}</div>`);
    } else if (e.kind === "line") {
      parts.push(
        `<div style="position:absolute;left:${u(e.x)};top:${u(e.y)};width:${u(e.w)};height:${u(e.thick)};background:#000"></div>`,
      );
    } else if (e.kind === "box") {
      parts.push(
        `<div style="position:absolute;left:${u(e.x)};top:${u(e.y)};width:${u(e.w)};height:${u(e.h)};border:${u(e.thick)} solid #000;box-sizing:border-box"></div>`,
      );
    } else if (barcodeSvg) {
      const lead =
        e.spec.type === "EAN13" || e.spec.type === "UPCA" ? 10 * e.module : 0;
      parts.push(
        `<div style="position:absolute;left:${u(e.x - lead)};top:${u(e.y)};width:${u(e.w + lead)};height:${u(e.totalHeight)}">${barcodeSvg}</div>`,
      );
    }
  }
  return `<div style="position:relative;width:${u(W)};height:${u(H)};background:#fff;color:#000;overflow:hidden;font-family:Arial,Helvetica,sans-serif;box-sizing:border-box;">${parts.join("")}</div>`;
}
