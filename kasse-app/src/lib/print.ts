/** Drucken von Bon und Z-Bericht mit den Einstellungen (Layout, Firmendaten, Kopien) */
import type { Receipt, ZSummary } from "@shared/kasse";
import { printDocument, printHtml, receiptHtml, zReportHtml } from "@shared/kassedruck";
import type { Settings } from "./settings";

const PAGE_BREAK = '<div style="break-after:page;page-break-after:always"></div>';

export const receiptDoc = (r: Receipt, s: Settings) => printDocument(`Bon ${r.no}`, receiptHtml(r, s.shop, s.receiptLayout));

export function printReceipt(r: Receipt, s: Settings, copies = s.printCopies) {
  const one = receiptHtml(r, s.shop, s.receiptLayout);
  printHtml(printDocument(`Bon ${r.no}`, Array.from({ length: Math.max(1, copies) }, () => one).join(PAGE_BREAK)));
}

export const zDoc = (z: ZSummary, s: Settings) => printDocument(z.zNo === null ? "X-Bericht" : `Z-Bericht ${z.zNo}`, zReportHtml(z, s.shop, s.zLayout));
export const printZ = (z: ZSummary, s: Settings) => printHtml(zDoc(z, s));
