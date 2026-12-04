/**
 * Drucken von Bon und Z-Bericht sowie Kassenschublade.
 * - „Bondrucker direkt“: ESC/POS-Rohdaten ohne Dialog an den gewählten Windows-Drucker (Schublade am Drucker)
 * - „Windows-Druckdialog“: HTML-Ausdruck über den Druckdialog (wie bisher)
 */
import { escposDocument, escposDrawerOnly } from "@shared/escpos";
import { bonLabel, type Receipt, type ZSummary } from "@shared/kasse";
import { printDocument, printHtml, receiptHtml, receiptText, zReportHtml, zReportText, type TextLine } from "@shared/kassedruck";
import { isTauri } from "./db";
import type { Settings } from "./settings";

const PAGE_BREAK = '<div style="break-after:page;page-break-after:always"></div>';

export type PrintResult = { ok: true } | { ok: false; error: string };

// Fehler beim Drucken werden zentral als Meldung angezeigt (siehe App.tsx)
let errorHandler: (msg: string) => void = (m) => console.error(m);
export function setPrintErrorHandler(fn: (msg: string) => void) {
  errorHandler = fn;
}

export type PrinterList = { printers: string[]; default: string | null };

export async function listPrinters(): Promise<PrinterList> {
  if (!isTauri()) return { printers: [], default: null };
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<PrinterList>("list_printers");
}

/** Gewählter Bondrucker, sonst der Windows-Standarddrucker */
async function printerName(s: Settings): Promise<string> {
  if (s.printerName) return s.printerName;
  return (await listPrinters().catch(() => null))?.default ?? "";
}

async function sendRaw(s: Settings, data: Uint8Array): Promise<PrintResult> {
  if (!isTauri()) return { ok: false, error: "Direktdruck auf den Bondrucker gibt es nur im Windows-Programm." };
  try {
    const printer = await printerName(s);
    if (!printer) return { ok: false, error: "Kein Bondrucker gefunden. Bitte unter Einstellungen → Bon & Druck den Drucker wählen." };
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("print_raw", { printer, data: Array.from(data) });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: `Druck fehlgeschlagen: ${String(e)}` };
  }
}

const direct = (s: Settings) => s.printTarget === "bondrucker" && isTauri();

function report(r: PrintResult) {
  if (!r.ok) errorHandler(r.error);
  return r;
}

function escposJoin(s: Settings, lines: TextLine[], copies: number, drawer: boolean) {
  const parts = Array.from({ length: Math.max(1, copies) }, (_, i) => escposDocument(lines, { charset: s.printCharset, cut: s.printCut, drawer: drawer && i === 0 }));
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Layout je Kasse: Augenbrauen bekommt den kompakten Servicebon */
export const layoutFor = (r: Receipt, s: Settings) => (r.register && r.register.id !== "verkauf" ? s.serviceLayout : s.receiptLayout);
const title = (r: Receipt) => `Bon ${bonLabel(r.no, r.register)}`;

export const receiptDoc = (r: Receipt, s: Settings) => printDocument(title(r), receiptHtml(r, s.shop, layoutFor(r, s)));

/** Soll beim Abschluss dieses Bons die Schublade aufgehen? */
export function drawerFor(r: Receipt, s: Settings) {
  return s.drawerMode === "immer" || (s.drawerMode === "bar" && r.payment !== "karte");
}

/** Bon drucken; mit drawer=true öffnet sich dabei die Kassenschublade */
export async function printReceipt(r: Receipt, s: Settings, copies = s.printCopies, drawer = false): Promise<PrintResult> {
  if (direct(s)) return report(await sendRaw(s, escposJoin(s, receiptText(r, s.shop, layoutFor(r, s), s.printWidth), copies, drawer)));
  const one = receiptHtml(r, s.shop, layoutFor(r, s));
  printHtml(printDocument(title(r), Array.from({ length: Math.max(1, copies) }, () => one).join(PAGE_BREAK)));
  if (drawer) await openDrawer(s, true);
  return { ok: true };
}

/** Kassenschublade öffnen (Befehl an den Bondrucker, an dem die Schublade hängt) */
export async function openDrawer(s: Settings, quiet = false): Promise<PrintResult> {
  if (!isTauri() || (!s.printerName && s.printTarget !== "bondrucker")) {
    const r: PrintResult = { ok: false, error: "Für die Kassenschublade bitte unter Einstellungen → Bon & Druck den Bondrucker wählen." };
    return quiet ? r : report(r);
  }
  return report(await sendRaw(s, escposDrawerOnly()));
}

export const zDoc = (z: ZSummary, s: Settings) => printDocument(`${z.zNo === null ? "X-Bericht" : `Z-Bericht ${z.zNo}`}${z.register ? ` ${z.register.label}` : ""}`, zReportHtml(z, s.shop, s.zLayout));

export async function printZ(z: ZSummary, s: Settings): Promise<PrintResult> {
  if (direct(s)) return report(await sendRaw(s, escposJoin(s, zReportText(z, s.shop, s.zLayout, s.printWidth), 1, false)));
  printHtml(zDoc(z, s));
  return { ok: true };
}

/** Testseite für die Einstellungen */
export async function printTest(s: Settings): Promise<PrintResult> {
  const w = s.printWidth;
  const lines: TextLine[] = [
    { text: "Testdruck", align: "c", big: true, bold: true },
    { text: s.shop.name, align: "c" },
    { text: "-".repeat(w) },
    { text: `Breite: ${w} Zeichen je Zeile` },
    { text: "1234567890".repeat(Math.ceil(w / 10)).slice(0, w) },
    { text: "Umlaute: ÄÖÜ äöü ß  Euro: 12,34 €" },
    { text: "Fett", bold: true },
    { text: "rechtsbündig", align: "r" },
    { text: "=".repeat(w) },
  ];
  return report(await sendRaw(s, escposDocument(lines, { charset: s.printCharset, cut: s.printCut })));
}
