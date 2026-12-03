/**
 * Bon und Z-Bericht als HTML für 80-mm-Bondrucker (Druck über den Browser bzw. Windows-Druckdialog).
 * Rein und ohne Abhängigkeiten – wird auch von der Windows-Kasse in `kasse-app/` verwendet.
 */
import {
  KIND_LABEL,
  PAYMENT_LABEL,
  TEST_NOTICE,
  fmtCents,
  saleTotals,
  vatLetter,
  type Receipt,
  type ZSummary,
} from "./kasse";

export function escapeHtml(s: string | number | null | undefined) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function fmtDateTimeDe(iso: string | null | undefined) {
  if (!iso) return "–";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "–";
  return d.toLocaleString("de-DE", {
    timeZone: "Europe/Berlin",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/** Breite des Druckbereichs: 80-mm-Rolle mit ca. 72 mm bedruckbarer Fläche */
export const RECEIPT_CSS = `
  @page { size: 80mm auto; margin: 0; }
  html, body { margin: 0; padding: 0; background: #fff; }
  .bon { width: 72mm; margin: 0 auto; padding: 3mm 0 6mm; color: #000;
    font-family: "Consolas", "Courier New", ui-monospace, monospace; font-size: 11.5px; line-height: 1.35; }
  .bon .test { border: 2px solid #000; padding: 1.5mm 1mm; margin: 0 0 2mm; text-align: center; font-weight: 700; font-size: 12.5px; }
  .bon .test small { display: block; font-weight: 400; font-size: 10px; }
  .bon .shop { text-align: center; font-weight: 700; font-size: 15px; margin: 1mm 0; }
  .bon .title { text-align: center; font-weight: 700; font-size: 13px; margin: 1mm 0; }
  .bon .muted { color: #000; font-size: 10.5px; }
  .bon hr { border: 0; border-top: 1px dashed #000; margin: 1.5mm 0; }
  .bon hr.solid { border-top: 1.5px solid #000; }
  .bon .row { display: flex; justify-content: space-between; gap: 2mm; }
  .bon .row > span:first-child { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .bon .row > span:last-child { white-space: nowrap; text-align: right; }
  .bon .sub { padding-left: 3mm; }
  .bon .big { font-size: 16px; font-weight: 700; }
  .bon .b { font-weight: 700; }
  .bon table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
  .bon th, .bon td { padding: 0.3mm 0; text-align: right; white-space: nowrap; }
  .bon th:first-child, .bon td:first-child { text-align: left; }
  .bon th { font-weight: 700; border-bottom: 1px solid #000; }
  .bon .center { text-align: center; }
`;

function row(left: string, right: string, cls = "") {
  return `<div class="row ${cls}"><span>${left}</span><span>${right}</span></div>`;
}

function testBox() {
  return `<div class="test">${escapeHtml(TEST_NOTICE)}<small>Nur für interne Tests – ohne TSE, nicht für echte Verkäufe</small></div>`;
}

function vatTable(vat: { rate: number; net: number; vat: number; gross: number }[]) {
  if (!vat.length) return "";
  const rows = vat
    .map(
      (v) =>
        `<tr><td>${vatLetter(v.rate)} ${v.rate} %</td><td>${fmtCents(v.net)}</td><td>${fmtCents(v.vat)}</td><td>${fmtCents(v.gross)}</td></tr>`,
    )
    .join("");
  return `<table><thead><tr><th>MwSt</th><th>Netto</th><th>Steuer</th><th>Brutto</th></tr></thead><tbody>${rows}</tbody></table>`;
}

// ---------------------------------------------------------------- Layout (frei anordenbare Bausteine)

export type BlockAlign = "links" | "mitte" | "rechts";
export type BlockSize = "klein" | "normal" | "gross";

/** Ein Baustein des Bon- bzw. Z-Bericht-Layouts, von oben nach unten */
export type LayoutBlock = {
  id: string;
  type: string;
  text?: string; // eigener Text bzw. eigene Überschrift
  align?: BlockAlign;
  size?: BlockSize;
  bold?: boolean;
};

export type LayoutKind = "bon" | "z";

type BlockDef = {
  label: string;
  hint: string;
  /** Textfeld im Editor: "text" = Freitext (mehrzeilig), "titel" = Überschrift, ohne = kein Text */
  textField?: "text" | "titel";
  defaultText?: string;
  style?: boolean; // Ausrichtung/Größe/Fett einstellbar
  locked?: boolean; // Pflichtbaustein: nicht löschbar, nicht änderbar
};

const COMMON: Record<string, BlockDef> = {
  testHinweis: { label: "Testkassen-Hinweis", hint: "Kasten „TESTKASSE – kein gültiger Beleg“ (optional)" },
  laden: { label: "Ladenname", hint: "Name des Ladens", style: true },
  text: { label: "Freitext", hint: "Eigener Text, z. B. Adresse, Telefon, Dank", textField: "text", defaultText: "Vielen Dank für Ihren Einkauf!", style: true },
  linie: { label: "Trennlinie (gestrichelt)", hint: "- - - - -" },
  linieFett: { label: "Trennlinie (durchgezogen)", hint: "———" },
  leer: { label: "Leerzeile", hint: "Abstand" },
  fussHinweis: { label: "Testkassen-Hinweis unten", hint: "„TESTKASSE – kein gültiger Beleg“ und KassenSichV-Hinweis (optional)" },
};

export const BLOCK_DEFS: Record<LayoutKind, Record<string, BlockDef>> = {
  bon: {
    ...COMMON,
    firma: { label: "Firmendaten", hint: "Adresse, Telefon, E-Mail (aus Einstellungen → Geschäft)", style: true },
    steuer: { label: "Steuernummer / USt-IdNr.", hint: "Aus Einstellungen → Geschäft" },
    bonKopf: { label: "Bon-Nr. und Datum", hint: "Bon-Nr. 12      02.12.2026, 14:33 (bei Storno mit Vermerk)" },
    kassierer: { label: "Kassierer", hint: "Kassierer: Name" },
    positionen: { label: "Artikelpositionen", hint: "Artikel, Menge, Preis, Pfand" },
    summe: { label: "Summe", hint: "SUMME, Anzahl Artikel, Pfand", textField: "titel", defaultText: "SUMME" },
    zahlung: { label: "Zahlung", hint: "Zahlart, gegeben, Rückgeld" },
    mwst: { label: "MwSt-Tabelle", hint: "Netto, Steuer, Brutto je Satz" },
    zHinweis: { label: "Z-Bericht-Vermerk", hint: "„Abgeschlossen in Z-Bericht Nr. …“ (falls vorhanden)" },
  },
  z: {
    ...COMMON,
    firma: { label: "Firmendaten", hint: "Adresse, Telefon, E-Mail (aus Einstellungen → Geschäft)", style: true },
    steuer: { label: "Steuernummer / USt-IdNr.", hint: "Aus Einstellungen → Geschäft" },
    titel: { label: "Titel", hint: "Z-Bericht Nr. … bzw. X-Bericht" },
    zeitraum: { label: "Zeitraum", hint: "Von, Bis, Erstellt, Erstellt von" },
    anzahl: { label: "Anzahlen", hint: "Anzahl Bons, Bon-Nr. von–bis, Anzahl Artikel" },
    umsatz: { label: "Umsatz", hint: "UMSATZ BRUTTO und Pfand", textField: "titel", defaultText: "UMSATZ BRUTTO" },
    mwst: { label: "MwSt-Tabelle", hint: "Netto, Steuer, Brutto je Satz" },
    zahlarten: { label: "Zahlarten", hint: "Bar und Karte mit Anzahl", textField: "titel", defaultText: "Zahlarten" },
    kassierer: { label: "Umsatz je Kassierer", hint: "Je Kassierer Betrag und Anzahl", textField: "titel", defaultText: "Umsatz je Kassierer" },
    topArtikel: { label: "Top-10-Artikel", hint: "Meistverkaufte Artikel", textField: "titel", defaultText: "Top-10-Artikel" },
    stornos: { label: "Stornos & Rabatte", hint: "Anzahl und Summe der Stornos/Retouren, Rabatte", textField: "titel", defaultText: "Stornos & Rabatte" },
    kassenbestand: { label: "Kassenbestand", hint: "Anfangsbestand, Bar-Umsatz, Einlagen, Entnahmen, Soll, gezählt, Differenz", textField: "titel", defaultText: "Kassenbestand" },
  },
};

const b = (type: string, extra: Partial<LayoutBlock> = {}): LayoutBlock => ({ id: type + "-std", type, ...extra });

export const DEFAULT_LAYOUTS: Record<LayoutKind, LayoutBlock[]> = {
  bon: [
    b("laden", { align: "mitte", size: "gross", bold: true }),
    b("firma", { align: "mitte" }),
    b("steuer"),
    { ...b("linie"), id: "linie-1" },
    b("bonKopf"),
    b("kassierer"),
    { ...b("linie"), id: "linie-2" },
    b("positionen"),
    b("linieFett"),
    b("summe"),
    { ...b("linie"), id: "linie-3" },
    b("zahlung"),
    { ...b("linie"), id: "linie-4" },
    b("mwst"),
    { ...b("linie"), id: "linie-5" },
    b("zHinweis"),
    { ...b("text"), id: "text-dank", text: "Vielen Dank für Ihren Einkauf!", align: "mitte" },
  ],
  z: [
    b("laden", { align: "mitte", size: "gross", bold: true }),
    b("titel"),
    { ...b("linie"), id: "linie-1" },
    b("zeitraum"),
    { ...b("linie"), id: "linie-2" },
    b("anzahl"),
    b("linieFett"),
    b("umsatz"),
    { ...b("linie"), id: "linie-3" },
    b("mwst"),
    { ...b("linie"), id: "linie-4" },
    b("zahlarten"),
    { ...b("linie"), id: "linie-5" },
    b("kassenbestand"),
    { ...b("linie"), id: "linie-8" },
    b("stornos"),
    { ...b("linie"), id: "linie-9" },
    b("kassierer"),
    { ...b("linie"), id: "linie-6" },
    b("topArtikel"),
  ],
};

/** Layouts der Testkasse auf der Website: Standard plus Testkassen-Hinweise oben und unten */
export const TESTKASSE_LAYOUTS: Record<LayoutKind, LayoutBlock[]> = {
  bon: [b("testHinweis"), ...DEFAULT_LAYOUTS.bon, b("fussHinweis")],
  z: [b("testHinweis"), ...DEFAULT_LAYOUTS.z, { ...b("linie"), id: "linie-7" }, b("fussHinweis")],
};

const ALIGNS: BlockAlign[] = ["links", "mitte", "rechts"];
const SIZES: BlockSize[] = ["klein", "normal", "gross"];

/** Kopf des Bons in fester Reihenfolge: Ladenname, Firmendaten (Straße, PLZ/Ort, Telefon, E-Mail), Steuernummer/USt-IdNr. */
export const SHOP_HEADER = ["laden", "firma", "steuer"] as const;

/**
 * Stellt die Firmendaten-Bausteine an den Anfang des Bons (nach einem evtl. Testkassen-Hinweis).
 * Vorhandene Einstellungen der Bausteine (Ausrichtung, Größe …) bleiben erhalten, fehlende werden ergänzt.
 */
export function withShopHeader(layout: LayoutBlock[]): LayoutBlock[] {
  const head = SHOP_HEADER.map((t) => layout.find((x) => x.type === t) ?? DEFAULT_LAYOUTS.bon.find((x) => x.type === t)!);
  const rest = layout.filter((x) => !(SHOP_HEADER as readonly string[]).includes(x.type));
  const at = rest[0]?.type === "testHinweis" ? 1 : 0;
  return [...rest.slice(0, at), ...head.map((x) => ({ ...x })), ...rest.slice(at)];
}

/** Prüft ein gespeichertes Layout. Unbekannte Bausteine fallen weg, Texte werden gekürzt. */
export function sanitizeLayout(raw: unknown, kind: LayoutKind): LayoutBlock[] {
  if (!Array.isArray(raw)) return DEFAULT_LAYOUTS[kind].map((x) => ({ ...x }));
  const defs = BLOCK_DEFS[kind];
  const seen = new Set<string>();
  const out: LayoutBlock[] = [];
  for (const r of raw.slice(0, 60)) {
    if (!r || typeof r !== "object") continue;
    const x = r as Partial<LayoutBlock>;
    if (typeof x.type !== "string" || !defs[x.type]) continue;
    let id = typeof x.id === "string" && x.id ? x.id.slice(0, 40) : `${x.type}-${out.length}`;
    while (seen.has(id)) id += "x";
    seen.add(id);
    const blk: LayoutBlock = { id, type: x.type };
    if (typeof x.text === "string") blk.text = x.text.slice(0, 500);
    if (x.align && ALIGNS.includes(x.align)) blk.align = x.align;
    if (x.size && SIZES.includes(x.size)) blk.size = x.size;
    if (typeof x.bold === "boolean") blk.bold = x.bold;
    out.push(blk);
  }
  return out;
}

export function parseLayout(json: string | null | undefined, kind: LayoutKind): LayoutBlock[] {
  if (!json) return sanitizeLayout(null, kind);
  try {
    return sanitizeLayout(JSON.parse(json), kind);
  } catch {
    return sanitizeLayout(null, kind);
  }
}

function styled(blk: LayoutBlock, inner: string, defaults: { align?: BlockAlign; size?: BlockSize; bold?: boolean } = {}) {
  const align = blk.align ?? defaults.align ?? "links";
  const size = blk.size ?? defaults.size ?? "normal";
  const bold = blk.bold ?? defaults.bold ?? false;
  const css = [
    `text-align:${align === "mitte" ? "center" : align === "rechts" ? "right" : "left"}`,
    `font-size:${size === "klein" ? "10px" : size === "gross" ? "15px" : "11.5px"}`,
    `font-weight:${bold ? 700 : 400}`,
    "white-space:pre-wrap",
    "overflow-wrap:anywhere",
  ].join(";");
  return `<div style="${css}">${inner}</div>`;
}

/** Firmendaten für Bon und Z-Bericht (Einstellungen → Geschäft) */
export type ShopInfo = {
  name: string;
  street?: string;
  city?: string; // PLZ und Ort
  phone?: string;
  email?: string;
  taxNo?: string; // Steuernummer
  vatId?: string; // USt-IdNr.
};

const toShop = (s: string | ShopInfo): ShopInfo => (typeof s === "string" ? { name: s } : s);

function commonBlock(blk: LayoutBlock, shop: ShopInfo): string | null {
  switch (blk.type) {
    case "testHinweis":
      return testBox();
    case "laden":
      return styled(blk, escapeHtml(shop.name), { align: "mitte", size: "gross", bold: true });
    case "firma": {
      const lines = [shop.street, shop.city, shop.phone ? `Tel. ${shop.phone}` : "", shop.email].filter((x) => x && x.trim());
      return lines.length ? styled(blk, lines.map((x) => escapeHtml(x)).join("\n"), { align: "mitte" }) : "";
    }
    case "steuer": {
      const lines = [shop.taxNo ? `St.-Nr. ${shop.taxNo}` : "", shop.vatId ? `USt-IdNr. ${shop.vatId}` : ""].filter(Boolean);
      return lines.length ? `<div class="center muted">${lines.map((x) => escapeHtml(x)).join("<br>")}</div>` : "";
    }
    case "text":
      return blk.text?.trim() ? styled(blk, escapeHtml(blk.text)) : "";
    case "linie":
      return "<hr>";
    case "linieFett":
      return '<hr class="solid">';
    case "leer":
      return '<div style="height:3.5mm"></div>';
    case "fussHinweis":
      return `<div class="center b" style="margin-top:2mm">${escapeHtml(TEST_NOTICE)}</div><div class="center muted">Kein Kassenbeleg im Sinne der KassenSichV</div>`;
    default:
      return null;
  }
}

const heading = (blk: LayoutBlock, def: BlockDef) => escapeHtml(blk.text?.trim() || def.defaultText || "");

function discountText(l: Receipt["lines"][number]) {
  const r = l.discountRule;
  if (r && r.kind === "prozent") return `Rabatt ${String(r.value).replace(".", ",")} %`;
  return "Rabatt";
}

/** Inhalt eines Bons (ohne <html>), für Bildschirm und Druck */
export function receiptHtml(r: Receipt, shop: string | ShopInfo, layout: LayoutBlock[] = DEFAULT_LAYOUTS.bon) {
  const info = toShop(shop);
  const t = saleTotals(r.lines);
  const defs = BLOCK_DEFS.bon;
  const kind = r.kind ?? "verkauf";
  const card = r.payment === "karte" ? t.total : r.payment === "gemischt" ? (r.cardAmount ?? 0) : 0;
  const parts = sanitizeLayout(layout, "bon").map((blk) => {
    const c = commonBlock(blk, info);
    if (c !== null) return c;
    switch (blk.type) {
      case "bonKopf":
        return (
          (kind !== "verkauf"
            ? `<div class="title">${escapeHtml(KIND_LABEL[kind].toUpperCase())}${r.refNo ? ` zu Bon-Nr. ${escapeHtml(r.refNo)}` : ""}</div>`
            : "") +
          row(`Bon-Nr. ${escapeHtml(r.no)}`, escapeHtml(fmtDateTimeDe(r.createdAt))) +
          (r.cancelledBy ? `<div class="center b">Storniert durch Bon-Nr. ${escapeHtml(r.cancelledBy)}</div>` : "")
        );
      case "kassierer":
        return row(`Kassierer: ${escapeHtml(r.cashier)}`, "");
      case "positionen":
        return (
          r.lines
            .map((l) => {
              const L = vatLetter(l.vatRate);
              const isLeergut = l.unitPrice === 0 && l.deposit < 0;
              let h = isLeergut
                ? row(escapeHtml(l.name), `${fmtCents(l.quantity * l.deposit)} ${L}`)
                : row(escapeHtml(l.name), `${fmtCents(l.quantity * l.unitPrice)} ${L}`);
              if (l.quantity !== 1) h += `<div class="sub muted">${l.quantity} x ${fmtCents(isLeergut ? l.deposit : l.unitPrice)}</div>`;
              if (!isLeergut && l.deposit !== 0) {
                h += row(`<span class="sub">Pfand ${l.quantity} x ${fmtCents(l.deposit)}</span>`, `${fmtCents(l.quantity * l.deposit)} ${L}`);
              }
              if (l.discount) h += row(`<span class="sub">${escapeHtml(discountText(l))}</span>`, `${fmtCents(-l.discount)} ${L}`);
              return h;
            })
            .join("") || '<div class="muted">Keine Positionen</div>'
        );
      case "summe":
        return (
          row(heading(blk, defs.summe), fmtCents(t.total), "big") +
          row(`${t.itemCount} Artikel`, t.deposit !== 0 ? `davon Pfand ${fmtCents(t.deposit)}` : "", "muted") +
          (t.discount ? row("Ersparnis", fmtCents(t.discount), "muted") : "")
        );
      case "zahlung":
        if (t.total < 0) return r.payment === "karte" ? row("Erstattung auf Karte", fmtCents(-t.total), "b") : row("Auszahlung bar", fmtCents(-t.total), "b");
        return (
          row("Zahlart", PAYMENT_LABEL[r.payment]) +
          (card ? row("Karte", fmtCents(card)) : "") +
          (r.payment !== "karte" ? row("Bar gegeben", fmtCents(r.given)) + row("Rückgeld", fmtCents(r.change), "b") : "")
        );
      case "mwst":
        return vatTable(t.vat);
      case "zHinweis":
        return r.zReportNo ? `<div class="muted center">Abgeschlossen in Z-Bericht Nr. ${escapeHtml(r.zReportNo)}</div>` : "";
      default:
        return "";
    }
  });
  return `<div class="bon">\n${parts.join("\n")}\n</div>`;
}

/** Inhalt eines Z-Berichts (oder der X-Vorschau, wenn zNo null ist) */
export function zReportHtml(z: ZSummary, shop: string | ShopInfo, layout: LayoutBlock[] = DEFAULT_LAYOUTS.z) {
  const info = toShop(shop);
  const defs = BLOCK_DEFS.z;
  const parts = sanitizeLayout(layout, "z").map((blk) => {
    const c = commonBlock(blk, info);
    if (c !== null) return c;
    switch (blk.type) {
      case "titel":
        return `<div class="title">${z.zNo === null ? "X-Bericht (Vorschau)" : `Z-Bericht Nr. ${escapeHtml(z.zNo)}`}</div>`;
      case "zeitraum":
        return (
          row("Von", escapeHtml(z.periodFrom ? fmtDateTimeDe(z.periodFrom) : "Anfang")) +
          row("Bis", escapeHtml(fmtDateTimeDe(z.periodTo))) +
          (z.zNo !== null ? row("Erstellt", escapeHtml(fmtDateTimeDe(z.createdAt))) : "") +
          (z.createdBy ? row("Erstellt von", escapeHtml(z.createdBy)) : "")
        );
      case "anzahl":
        return (
          row("Anzahl Bons", String(z.receiptCount)) +
          row("Bon-Nr.", z.firstReceipt !== null ? `${z.firstReceipt} – ${z.lastReceipt}` : "–") +
          row("Anzahl Artikel", String(z.itemCount))
        );
      case "umsatz":
        return row(heading(blk, defs.umsatz), fmtCents(z.totalGross), "big") + row("davon Pfand", fmtCents(z.depositTotal));
      case "mwst":
        return vatTable(z.vat);
      case "zahlarten":
        return (
          `<div class="b">${heading(blk, defs.zahlarten)}</div>` +
          row(`Bar (${z.payments.bar.count})`, fmtCents(z.payments.bar.amount)) +
          row(`Karte (${z.payments.karte.count})`, fmtCents(z.payments.karte.amount))
        );
      case "kassierer":
        return (
          `<div class="b">${heading(blk, defs.kassierer)}</div>` +
          (z.cashiers.length ? z.cashiers.map((c) => row(`${escapeHtml(c.name)} (${c.count})`, fmtCents(c.amount))).join("") : '<div class="muted">–</div>')
        );
      case "topArtikel":
        return (
          `<div class="b">${heading(blk, defs.topArtikel)}</div>` +
          (z.topArticles.length
            ? z.topArticles.map((a, i) => row(`${i + 1}. ${escapeHtml(a.name)}`, `${a.quantity} St. ${fmtCents(a.amount)}`)).join("")
            : '<div class="muted">–</div>')
        );
      case "stornos":
        if (!z.refunds && z.discountTotal === undefined) return "";
        return (
          `<div class="b">${heading(blk, defs.stornos)}</div>` +
          row(`Stornos/Retouren (${z.refunds?.count ?? 0})`, fmtCents(z.refunds?.amount ?? 0)) +
          row("Rabatte gesamt", fmtCents(z.discountTotal ?? 0))
        );
      case "kassenbestand": {
        const k = z.cash;
        if (!k) return "";
        return (
          `<div class="b">${heading(blk, defs.kassenbestand)}</div>` +
          row("Anfangsbestand", fmtCents(k.opening)) +
          row("Bar-Umsatz", fmtCents(k.cashSales)) +
          row("Einlagen", fmtCents(k.deposits)) +
          row("Entnahmen", fmtCents(-k.withdrawals)) +
          row("Soll-Bestand", fmtCents(k.expected), "b") +
          (k.counted !== null ? row("Gezählt", fmtCents(k.counted)) + row("Differenz", fmtCents(k.difference), "b") : "")
        );
      }
      default:
        return "";
    }
  });
  return `<div class="bon">\n${parts.join("\n")}\n</div>`;
}

/** Vollständiges HTML-Dokument für Druck und Vorschau */
export function printDocument(title: string, bodyHtml: string, extraCss = "") {
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${RECEIPT_CSS}${extraCss}</style></head><body>${bodyHtml}</body></html>`;
}

/**
 * Druckt ein HTML-Dokument über ein unsichtbares iframe (Browser- bzw. Windows-Druckdialog).
 * Funktioniert ohne Pop-up-Fenster, also auch in der Windows-Kasse (WebView2).
 */
export function printHtml(doc: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  let printed = false;
  const cleanup = () => setTimeout(() => frame.remove(), 1000);
  frame.onload = () => {
    const w = frame.contentWindow;
    if (printed || !w || !w.document.body?.childElementCount) return;
    printed = true;
    w.onafterprint = cleanup;
    w.focus();
    w.print();
    // Fallback, falls onafterprint nicht ausgelöst wird
    setTimeout(cleanup, 60_000);
  };
  frame.srcdoc = doc;
  document.body.appendChild(frame);
}
