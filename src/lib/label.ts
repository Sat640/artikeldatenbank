/**
 * Regaletikett 80 × 34 mm für Zebra GK420 (203 dpi = 8 Punkte/mm → 640 × 272 Punkte).
 * Erzeugt ZPL für den Drucker und HTML für Vorschau / Browser-Druck aus demselben Layout.
 */

export const LABEL_W_MM = 80;
export const LABEL_H_MM = 34;
export const DOTS_PER_MM = 8;
export const LABEL_W = LABEL_W_MM * DOTS_PER_MM; // 640
export const LABEL_H = LABEL_H_MM * DOTS_PER_MM; // 272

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

export type LabelOptions = {
  offsetX?: number; // Punkte
  offsetY?: number;
  darkness?: number; // 0–30
  showDate?: boolean;
  shopName?: string | null;
};

export function priceText(p: number | null) {
  return p === null ? "" : p.toFixed(2).replace(".", ",") + " €";
}

function priceFontHeight(text: string, withDeposit = false) {
  const h = text.length <= 6 ? 104 : text.length <= 7 ? 92 : text.length <= 8 ? 78 : 64;
  return withDeposit ? Math.min(h, 84) : h; // mit Pfandzeile etwas kleiner
}

/**
 * Rechte Spalte: Preis, Grundpreis, ggf. Pfand. Ohne Pfand: Preis 118–222, Grundpreis ab 226.
 * Mit Pfand: Preis 116–200, Grundpreis ab 204, Pfand ab 234 (Etikett endet bei 272).
 */
function rightColumn(d: LabelData) {
  const price = priceText(d.price);
  const dep = !!d.deposit;
  const ph = priceFontHeight(price, dep);
  const box = dep ? 84 : 104;
  return {
    price,
    ph,
    priceY: (dep ? 116 : 118) + Math.round((box - ph) / 2),
    baseY: dep ? 204 : 226,
    depositY: 234,
  };
}

type BarcodeSpec =
  | { type: "EAN13"; data: string } // 12 Ziffern, Prüfziffer rechnet der Drucker
  | { type: "EAN8"; data: string } // 7 Ziffern
  | { type: "UPCA"; data: string } // 11 Ziffern
  | { type: "CODE128"; data: string };

export function barcodeSpec(ean: string | null | undefined): BarcodeSpec | null {
  if (!ean) return null;
  const c = ean.trim();
  if (/^\d{13}$/.test(c)) return { type: "EAN13", data: c };
  if (/^\d{8}$/.test(c)) return { type: "EAN8", data: c };
  if (/^\d{12}$/.test(c)) return { type: "UPCA", data: c };
  if (/^[\x20-\x7e]{1,20}$/.test(c)) return { type: "CODE128", data: c };
  return null;
}

/** Steuerzeichen für ZPL entschärfen (^ und ~ sind Befehlszeichen). */
function zplText(s: string | null | undefined) {
  return (s ?? "").replace(/[\^~\\]/g, " ").replace(/[\r\n]+/g, " ").trim();
}

/** Ein Etikett als ZPL. copies = Anzahl gleicher Etiketten. */
export function buildZpl(d: LabelData, opt: LabelOptions = {}, copies = 1): string {
  const ox = Math.round(opt.offsetX ?? 0);
  const oy = Math.round(opt.offsetY ?? 0);
  const { price, ph, priceY, baseY, depositY } = rightColumn(d);
  const lines: string[] = [];
  lines.push("^XA");
  lines.push("^CI28"); // UTF-8 (Umlaute, €)
  lines.push(`^PW${LABEL_W}`);
  lines.push(`^LL${LABEL_H}`);
  lines.push(`^LH${ox},${oy}`);
  if (opt.darkness !== undefined && opt.darkness !== null) lines.push(`~SD${String(Math.max(0, Math.min(30, opt.darkness))).padStart(2, "0")}`);

  // Artikelname, max. 2 Zeilen, volle Breite
  lines.push(`^FO16,12^A0N,32,30^FB608,2,0,L^FD${zplText(d.name)}^FS`);
  // Marke · Inhalt
  const sub = [d.brand, d.content].filter(Boolean).map(zplText).join("  ·  ");
  if (sub) lines.push(`^FO16,80^A0N,24,24^FB608,1,0,L^FD${sub}^FS`);
  // Trennlinie
  lines.push(`^FO16,110^GB608,2,2^FS`);

  // Barcode links unten
  const bc = barcodeSpec(d.ean);
  if (bc) {
    switch (bc.type) {
      case "EAN13":
        lines.push(`^FO28,124^BY2^BEN,64,Y,N^FD${bc.data.slice(0, 12)}^FS`);
        break;
      case "EAN8":
        lines.push(`^FO28,124^BY2^B8N,64,Y,N^FD${bc.data.slice(0, 7)}^FS`);
        break;
      case "UPCA":
        lines.push(`^FO28,124^BY2^BUN,64,Y,N,Y^FD${bc.data.slice(0, 11)}^FS`);
        break;
      case "CODE128":
        lines.push(`^FO28,124^BY1^BCN,64,Y,N,N^FD${zplText(bc.data)}^FS`);
        break;
    }
  }

  // Preis rechts groß
  if (price) lines.push(`^FO236,${priceY}^A0N,${ph},${Math.round(ph * 0.9)}^FB388,1,0,R^FD${price}^FS`);
  // Grundpreis direkt unter dem Preis (Pflicht nach PAngV)
  if (d.basePrice) lines.push(`^FO236,${baseY}^A0N,26,24^FB388,1,0,R^FD${zplText(d.basePrice)}^FS`);
  // Pfand wird gesondert ausgewiesen ("zzgl.")
  if (d.deposit) lines.push(`^FO236,${depositY}^A0N,26,24^FB388,1,0,R^FD${zplText(d.deposit)}^FS`);

  // Fußzeile links: Datum / Artikelnummer / Shop
  const foot = [opt.showDate !== false ? d.date : null, d.articleNo ? `Art. ${d.articleNo}` : null, opt.shopName]
    .filter(Boolean)
    .map((s) => zplText(s as string))
    .join("  ");
  if (foot) lines.push(`^FO16,246^A0N,18,18^FB220,1,0,L^FD${foot}^FS`);

  lines.push(`^PQ${Math.max(1, Math.min(999, Math.round(copies)))},0,1,N`);
  lines.push("^XZ");
  return lines.join("\n");
}

function esc(s: string | null | undefined) {
  return (s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/**
 * HTML-Abbild des Etiketts. `unit` = CSS-Einheit pro Druckpunkt, z. B. "0.5px" für die Vorschau
 * oder "0.125mm" für den echten Druck über den Browser.
 * `barcodeSvg` wird clientseitig mit JsBarcode erzeugt.
 */
export function buildLabelHtml(d: LabelData, opt: LabelOptions, scalePx: number | null, barcodeSvg: string | null) {
  // scalePx = Pixel pro Punkt; null => echte mm-Werte für den Druck
  const u = (dots: number) => (scalePx === null ? `${dots / DOTS_PER_MM}mm` : `${dots * scalePx}px`);
  const { price, ph, priceY, baseY, depositY } = rightColumn(d);
  const sub = [d.brand, d.content].filter(Boolean).join("  ·  ");
  const foot = [opt.showDate !== false ? d.date : null, d.articleNo ? `Art. ${d.articleNo}` : null, opt.shopName]
    .filter(Boolean)
    .join("  ");
  const font = "font-family: Arial, Helvetica, sans-serif;";
  return `
<div style="position:relative;width:${u(LABEL_W)};height:${u(LABEL_H)};background:#fff;color:#000;overflow:hidden;${font}box-sizing:border-box;">
  <div style="position:absolute;left:${u(16)};top:${u(10)};width:${u(608)};font-size:${u(30)};line-height:${u(32)};font-weight:700;max-height:${u(64)};overflow:hidden;">${esc(d.name)}</div>
  ${sub ? `<div style="position:absolute;left:${u(16)};top:${u(80)};width:${u(608)};font-size:${u(22)};line-height:${u(24)};white-space:nowrap;overflow:hidden;">${esc(sub)}</div>` : ""}
  <div style="position:absolute;left:${u(16)};top:${u(110)};width:${u(608)};height:${u(2)};background:#000;"></div>
  ${barcodeSvg ? `<div style="position:absolute;left:${u(24)};top:${u(120)};width:${u(210)};height:${u(110)};">${barcodeSvg}</div>` : ""}
  ${price ? `<div style="position:absolute;right:${u(16)};top:${u(priceY - 2)};width:${u(388)};text-align:right;font-size:${u(ph)};line-height:${u(ph)};font-weight:700;white-space:nowrap;letter-spacing:-0.02em;">${esc(price)}</div>` : ""}
  ${d.basePrice ? `<div style="position:absolute;right:${u(16)};top:${u(baseY)};width:${u(388)};text-align:right;font-size:${u(24)};line-height:${u(26)};white-space:nowrap;">${esc(d.basePrice)}</div>` : ""}
  ${d.deposit ? `<div style="position:absolute;right:${u(16)};top:${u(depositY)};width:${u(388)};text-align:right;font-size:${u(24)};line-height:${u(26)};white-space:nowrap;">${esc(d.deposit)}</div>` : ""}
  ${foot ? `<div style="position:absolute;left:${u(16)};top:${u(246)};width:${u(220)};font-size:${u(17)};line-height:${u(20)};white-space:nowrap;overflow:hidden;">${esc(foot)}</div>` : ""}
</div>`;
}
