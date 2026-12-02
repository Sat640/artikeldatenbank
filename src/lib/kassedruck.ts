/**
 * Bon und Z-Bericht als HTML für 80-mm-Bondrucker (Druck über den Browser bzw. Windows-Druckdialog).
 * Rein und ohne Abhängigkeiten – wird auch von der Windows-Kasse in `kasse-app/` verwendet.
 */
import {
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

/** Inhalt eines Bons (ohne <html>), für Bildschirm und Druck */
export function receiptHtml(r: Receipt, shopName: string) {
  const t = saleTotals(r.lines);
  const lines = r.lines
    .map((l) => {
      const L = vatLetter(l.vatRate);
      let h = row(escapeHtml(l.name), `${fmtCents(l.quantity * l.unitPrice)} ${L}`);
      if (l.quantity !== 1) h += `<div class="sub muted">${l.quantity} x ${fmtCents(l.unitPrice)}</div>`;
      if (l.deposit > 0) {
        h += row(`<span class="sub">Pfand ${l.quantity} x ${fmtCents(l.deposit)}</span>`, `${fmtCents(l.quantity * l.deposit)} ${L}`);
      }
      return h;
    })
    .join("");
  const pay =
    r.payment === "bar"
      ? row("Bar gegeben", fmtCents(r.given)) + row("Rückgeld", fmtCents(r.change), "b")
      : row("Karte", fmtCents(t.total)) + `<div class="muted">Kartenzahlung nur simuliert, kein Terminal</div>`;
  return `<div class="bon">
${testBox()}
<div class="shop">${escapeHtml(shopName)}</div>
<hr>
${row(`Bon-Nr. ${escapeHtml(r.no)}`, escapeHtml(fmtDateTimeDe(r.createdAt)))}
${row(`Kassierer: ${escapeHtml(r.cashier)}`, "")}
<hr>
${lines || '<div class="muted">Keine Positionen</div>'}
<hr class="solid">
${row("SUMME", fmtCents(t.total), "big")}
${row(`${t.itemCount} Artikel`, t.deposit > 0 ? `davon Pfand ${fmtCents(t.deposit)}` : "", "muted")}
<hr>
${row("Zahlart", PAYMENT_LABEL[r.payment])}
${pay}
<hr>
${vatTable(t.vat)}
<hr>
${r.zReportNo ? `<div class="muted center">Abgeschlossen in Z-Bericht Nr. ${escapeHtml(r.zReportNo)}</div>` : ""}
<div class="center b" style="margin-top:2mm">${escapeHtml(TEST_NOTICE)}</div>
<div class="center muted">Kein Kassenbeleg im Sinne der KassenSichV</div>
</div>`;
}

/** Inhalt eines Z-Berichts (oder der X-Vorschau, wenn zNo null ist) */
export function zReportHtml(z: ZSummary, shopName: string) {
  const title = z.zNo === null ? "X-Bericht (Vorschau)" : `Z-Bericht Nr. ${escapeHtml(z.zNo)}`;
  const cashiers = z.cashiers.length
    ? z.cashiers.map((c) => row(`${escapeHtml(c.name)} (${c.count})`, fmtCents(c.amount))).join("")
    : '<div class="muted">–</div>';
  const top = z.topArticles.length
    ? z.topArticles
        .map((a, i) => row(`${i + 1}. ${escapeHtml(a.name)}`, `${a.quantity} St. ${fmtCents(a.amount)}`))
        .join("")
    : '<div class="muted">–</div>';
  return `<div class="bon">
${testBox()}
<div class="shop">${escapeHtml(shopName)}</div>
<div class="title">${title}</div>
<hr>
${row("Von", escapeHtml(z.periodFrom ? fmtDateTimeDe(z.periodFrom) : "Anfang"))}
${row("Bis", escapeHtml(fmtDateTimeDe(z.periodTo)))}
${z.zNo !== null ? row("Erstellt", escapeHtml(fmtDateTimeDe(z.createdAt))) : ""}
${z.createdBy ? row("Erstellt von", escapeHtml(z.createdBy)) : ""}
<hr>
${row("Anzahl Bons", String(z.receiptCount))}
${row("Bon-Nr.", z.firstReceipt !== null ? `${z.firstReceipt} – ${z.lastReceipt}` : "–")}
${row("Anzahl Artikel", String(z.itemCount))}
<hr class="solid">
${row("UMSATZ BRUTTO", fmtCents(z.totalGross), "big")}
${row("davon Pfand", fmtCents(z.depositTotal))}
<hr>
${vatTable(z.vat)}
<hr>
<div class="b">Zahlarten</div>
${row(`Bar (${z.payments.bar.count})`, fmtCents(z.payments.bar.amount))}
${row(`Karte (${z.payments.karte.count})`, fmtCents(z.payments.karte.amount))}
<hr>
<div class="b">Umsatz je Kassierer</div>
${cashiers}
<hr>
<div class="b">Top-10-Artikel</div>
${top}
<hr>
<div class="center b" style="margin-top:2mm">${escapeHtml(TEST_NOTICE)}</div>
</div>`;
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
