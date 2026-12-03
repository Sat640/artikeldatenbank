"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import JsBarcode from "jsbarcode";
import { Download, Printer } from "lucide-react";
import { buildLabelHtml, buildZpl, labelDots, layoutLabel, type LabelData, type LabelFormat } from "@/lib/label";
import { printZpl } from "@/lib/zebra";
import { markLabelsPrinted } from "@/app/(app)/artikel/actions";

export type LabelItem = { id: number; data: LabelData; copies: number };

const FORMAT_KEY = "adb.etikettenformat";

export function barcodeSvg(ean: string | null | undefined): string | null {
  if (!ean || typeof document === "undefined") return null;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const opts = { displayValue: true, width: 2, height: 64, fontSize: 20, margin: 0, textMargin: 2, background: "#ffffff" };
  const c = ean.trim();
  const format = /^\d{13}$/.test(c) ? "EAN13" : /^\d{8}$/.test(c) ? "EAN8" : /^\d{12}$/.test(c) ? "UPC" : "CODE128";
  try {
    JsBarcode(svg, c, { ...opts, format });
  } catch {
    try {
      JsBarcode(svg, c, { ...opts, format: "CODE128", width: 1 });
    } catch {
      return null;
    }
  }
  const w = svg.getAttribute("width")?.replace("px", "") ?? "200";
  const h = svg.getAttribute("height")?.replace("px", "") ?? "100";
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  svg.setAttribute("preserveAspectRatio", "none");
  return svg.outerHTML;
}

/** Vorschau, die sich an die verfügbare Breite anpasst (max. `scale` Pixel pro Druckpunkt). */
export function LabelPreview({ data, format, scale = 0.6 }: { data: LabelData; format: LabelFormat; scale?: number }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const { W, H } = labelDots(format);
  const [fit, setFit] = useState(scale);
  const [html, setHtml] = useState("");
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const next = Math.min(scale, (el.clientWidth - 2) / W);
      setFit((prev) => (Math.abs(prev - next) / prev < 0.02 ? prev : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [scale, W]);
  useEffect(() => {
    setHtml(buildLabelHtml(data, format, fit, barcodeSvg(data.ean)));
  }, [data, format, fit]);
  return (
    <div ref={boxRef} className="w-full">
      <div
        className="overflow-hidden rounded-sm border border-gray-300 shadow-sm"
        style={{ width: W * fit + 2, height: H * fit + 2 }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}

/** Gewähltes Etikettenformat, pro PC gemerkt. */
export function useFormatChoice(formats: LabelFormat[]) {
  const [formatId, setFormatId] = useState(formats[0]?.id);
  useEffect(() => {
    const saved = localStorage.getItem(FORMAT_KEY);
    if (saved && formats.some((f) => f.id === saved)) setFormatId(saved);
  }, [formats]);
  const choose = (id: string) => {
    setFormatId(id);
    localStorage.setItem(FORMAT_KEY, id);
  };
  return [formats.find((f) => f.id === formatId) ?? formats[0], choose] as const;
}

export function FormatSwitch({ formats, value, onChange }: { formats: LabelFormat[]; value: string; onChange: (id: string) => void }) {
  if (formats.length < 2) return null;
  return (
    <div className="inline-flex flex-wrap rounded-md border border-gray-300 p-0.5">
      {formats.map((f) => (
        <button
          key={f.id}
          type="button"
          onClick={() => onChange(f.id)}
          className={`rounded px-3 py-1 text-sm font-medium ${f.id === value ? "bg-slate-900 text-white" : "text-gray-700 hover:bg-gray-100"}`}
        >
          {f.name}
          <span className={`ml-1.5 text-xs ${f.id === value ? "text-slate-300" : "text-gray-400"}`}>
            {f.widthMm}×{f.heightMm}
          </span>
        </button>
      ))}
    </div>
  );
}

export function browserPrint(items: LabelItem[], format: LabelFormat) {
  const pages: string[] = [];
  for (const it of items) {
    const html = buildLabelHtml(it.data, format, null, barcodeSvg(it.data.ean));
    for (let i = 0; i < Math.max(1, it.copies); i++) pages.push(`<div class="page">${html}</div>`);
  }
  const w = window.open("", "_blank", "width=600,height=400");
  if (!w) {
    alert("Bitte Pop-ups für diese Seite erlauben.");
    return;
  }
  const size = `${format.widthMm}mm ${format.heightMm}mm`;
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Etiketten</title>
<style>
  @page { size: ${size}; margin: 0; }
  html, body { margin: 0; padding: 0; }
  .page { width: ${format.widthMm}mm; height: ${format.heightMm}mm; overflow: hidden; page-break-after: always; break-after: page; }
  .page:last-child { page-break-after: auto; break-after: auto; }
</style></head><body>${pages.join("")}
<script>window.onload = () => { setTimeout(() => { window.print(); }, 200); };<\/script>
</body></html>`);
  w.document.close();
}

export default function LabelPrinter({
  items,
  formats,
  showPreview = true,
  markAsPrinted = true,
  requirePrice = true,
  fixedFormatId,
}: {
  items: LabelItem[];
  formats: LabelFormat[];
  showPreview?: boolean;
  markAsPrinted?: boolean;
  /** false: auch Etiketten ohne Preis drucken (eigene Etiketten) */
  requirePrice?: boolean;
  fixedFormatId?: string;
}) {
  const [chosen, choose] = useFormatChoice(formats);
  const [status, setStatus] = useState<{ type: "ok" | "error" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();

  const format = (fixedFormatId && formats.find((f) => f.id === fixedFormatId)) || chosen;
  const printable = useMemo(() => items.filter((i) => (!requirePrice || i.data.price !== null) && i.copies > 0), [items, requirePrice]);
  const total = printable.reduce((s, i) => s + i.copies, 0);
  const missingPrice = requirePrice ? items.length - items.filter((i) => i.data.price !== null).length : 0;
  const barcodeDropped = items.length === 1 && format.barcode && !!items[0].data.ean && layoutLabel(items[0].data, format).barcodeDropped;

  const zpl = () => printable.map((i) => buildZpl(i.data, format, i.copies)).join("\n");

  const markPrinted = () => {
    if (!markAsPrinted) return;
    const ids = printable.map((i) => i.id).filter((id) => id > 0);
    if (ids.length) startTransition(() => markLabelsPrinted(ids));
  };

  const onZebra = async () => {
    if (!printable.length) return;
    setBusy(true);
    setStatus({ type: "info", text: "Sende an Drucker …" });
    try {
      const printer = await printZpl(zpl(), format.id);
      setStatus({ type: "ok", text: `${total} ${format.name}${total === 1 ? "" : "en"} an „${printer}“ gesendet.` });
      markPrinted();
    } catch (e) {
      setStatus({ type: "error", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const onBrowser = () => {
    if (!printable.length) return;
    browserPrint(printable, format);
    markPrinted();
  };

  const onDownload = () => {
    if (!printable.length) return;
    const blob = new Blob([zpl()], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `etiketten-${format.id}-${new Date().toISOString().slice(0, 10)}.zpl`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-3">
      {!fixedFormatId && <FormatSwitch formats={formats} value={format.id} onChange={choose} />}
      {showPreview && items.length === 1 && <LabelPreview data={items[0].data} format={format} />}
      {barcodeDropped && <p className="text-xs text-gray-500">Der Barcode passt auf dieses Format nicht lesbar und wird weggelassen.</p>}
      {missingPrice > 0 && (
        <p className="alert-warn">
          {missingPrice === 1 && items.length === 1
            ? "Für ein Etikett braucht der Artikel einen Verkaufspreis."
            : `${missingPrice} Artikel ohne Verkaufspreis werden übersprungen.`}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={onZebra} disabled={busy || !printable.length}>
          <Printer size={15} /> {total > 1 ? `${total} Etiketten drucken` : "Etikett drucken"}
        </button>
        <button type="button" className="btn" onClick={onBrowser} disabled={!printable.length} title="Druck über den Windows-Druckertreiber">
          Über Browser drucken
        </button>
        <button type="button" className="btn btn-ghost" onClick={onDownload} disabled={!printable.length} title="ZPL-Datei herunterladen">
          <Download size={15} /> ZPL
        </button>
      </div>
      {status && <p className={status.type === "ok" ? "alert-ok" : status.type === "error" ? "alert-err" : "alert-info"}>{status.text}</p>}
    </div>
  );
}
