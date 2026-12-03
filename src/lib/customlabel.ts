/** "Etiketten gestalten": freie Etiketten ohne Artikel aus der Datenbank. */
import { autoLayoutItems, type LabelData, type LabelFormat, type LayoutItem, type LayoutType } from "./label";
import { isValidGtin } from "./ean";

export type CustomContent = {
  name: string; // Bezeichnung
  line2: string; // zweite Zeile (z. B. Marke, Sorte, Hinweis)
  price: string; // Preis als Text, z. B. "1,99"
  extra: string; // Zusatzzeile (z. B. Grundpreis, "Angebot")
  barcode: string; // EAN oder beliebiger Code
  showDate: boolean;
};

export const EMPTY_CONTENT: CustomContent = { name: "", line2: "", price: "", extra: "", barcode: "", showDate: false };

/** Felder, die es bei eigenen Etiketten gibt, mit passenden Bezeichnungen */
export const CUSTOM_TYPES: LayoutType[] = ["name", "brand", "price", "basePrice", "barcode", "ean", "date"];
export const CUSTOM_LABELS: Partial<Record<LayoutType, string>> = {
  name: "Bezeichnung",
  brand: "Zeile 2",
  price: "Preis",
  basePrice: "Zusatzzeile",
  barcode: "Barcode",
  ean: "Barcode als Text",
  date: "Datum",
};

export function parsePrice(s: string): number | null {
  const t = s.trim().replace(/\s*€$/, "").replace(/\./g, (m, i, all) => (all.includes(",") ? "" : m)).replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 && n < 100000 ? Math.round(n * 100) / 100 : null;
}

export function todayShort() {
  return new Date().toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "2-digit" });
}

/** Inhalt → Etikettendaten (dieselbe Struktur wie bei Artikeletiketten) */
export function customLabelData(c: CustomContent, date = todayShort()): LabelData {
  return {
    name: c.name.trim(),
    brand: c.line2.trim() || null,
    content: null,
    price: parsePrice(c.price),
    basePrice: c.extra.trim() || null,
    deposit: null,
    ean: c.barcode.replace(/\s+/g, "") || null,
    articleNo: null,
    date: c.showDate ? date : null,
  };
}

/** Hinweis zum Barcode (falsche EAN-Prüfziffer, zu lang …) oder null */
export function barcodeHint(code: string): string | null {
  const c = code.replace(/\s+/g, "");
  if (!c) return null;
  if (/^\d+$/.test(c)) {
    if (c.length === 13 || c.length === 8) return isValidGtin(c) ? null : "Die Prüfziffer dieser EAN stimmt nicht. Der Drucker setzt die richtige Prüfziffer selbst ein, der Barcode weicht dann von der Eingabe ab.";
    if (c.length === 12) return null; // UPC-A
    return `${c.length} Ziffern: wird als Code 128 gedruckt (EAN hat 8 oder 13 Ziffern).`;
  }
  if (!/^[\x20-\x7e]{1,20}$/.test(c)) return "Barcode: nur Buchstaben ohne Umlaute, Ziffern und Zeichen, höchstens 20 Zeichen.";
  return null;
}

/** Startlayout für eine Größe: alle Felder mit Platzhaltern, damit jedes Element einen Platz bekommt. */
export function defaultCustomLayout(format: LabelFormat): LayoutItem[] {
  const placeholder: LabelData = {
    name: "Bezeichnung",
    brand: "Zeile 2",
    content: null,
    price: 9.99,
    basePrice: "Zusatzzeile",
    deposit: null,
    ean: "4012345678901",
    articleNo: null,
    date: todayShort(),
  };
  return autoLayoutItems(placeholder, { ...format, showDate: true, shopName: null, layout: null }).map((it) => {
    if (it.type === "sub") return { ...it, type: "brand" as const };
    if (it.type === "foot") return { ...it, type: "date" as const };
    return it;
  });
}

/** Prüft den Inhalt einer Vorlage (vom Browser). */
export function sanitizeContent(raw: unknown): CustomContent {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const str = (v: unknown, max = 120) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").slice(0, max);
  return { name: str(r.name), line2: str(r.line2), price: str(r.price, 20), extra: str(r.extra), barcode: str(r.barcode, 30), showDate: r.showDate === true };
}
