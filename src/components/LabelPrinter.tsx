"use client";

import { Download, Printer } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import JsBarcode from "jsbarcode";
import { buildLabelHtml, buildZpl, type LabelData, type LabelOptions } from "@/lib/label";
import { printZpl } from "@/lib/zebra";
import { markLabelsPrinted } from "@/app/(app)/artikel/actions";

export type LabelItem = { id: number; data: LabelData; copies: number };

function barcodeSvg(ean: string | null | undefined): string | null {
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
  svg.setAttribute("preserveAspectRatio", "xMinYMin meet");
  return svg.outerHTML;
}

/** Vorschau, die sich an die verfügbare Breite anpasst (max. `scale` Pixel pro Druckpunkt). */
export function LabelPreview({ data, options, scale = 0.6 }: { data: LabelData; options: LabelOptions; scale?: number }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(scale);
  const [html, setHtml] = useState("");
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFit(Math.min(scale, (el.clientWidth - 2) / 640)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [scale]);
  useEffect(() => {
    setHtml(buildLabelHtml(data, options, fit, barcodeSvg(data.ean)));
  }, [data, options, fit]);
  return (
    <div ref={boxRef} className="w-full">
      <div
        className="overflow-hidden rounded-md border border-gray-300 shadow-sm"
        style={{ width: 640 * fit + 2, height: 272 * fit + 2 }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}

function browserPrint(items: LabelItem[], options: LabelOptions) {
  const pages: string[] = [];
  for (const it of items) {
    const html = buildLabelHtml(it.data, options, null, barcodeSvg(it.data.ean));
    for (let i = 0; i < Math.max(1, it.copies); i++) pages.push(`<div class="page">${html}</div>`);
  }
  const w = window.open("", "_blank", "width=600,height=400");
  if (!w) {
    alert("Bitte Pop-ups für diese Seite erlauben.");
    return;
  }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Etiketten</title>
<style>
  @page { size: 80mm 34mm; margin: 0; }
  html, body { margin: 0; padding: 0; }
  .page { width: 80mm; height: 34mm; overflow: hidden; page-break-after: always; break-after: page; }
  .page:last-child { page-break-after: auto; break-after: auto; }
</style></head><body>${pages.join("")}
<script>window.onload = () => { setTimeout(() => { window.print(); }, 200); };<\/script>
</body></html>`);
  w.document.close();
}

export default function LabelPrinter({
  items,
  options,
  showPreview = true,
  compact = false,
}: {
  items: LabelItem[];
  options: LabelOptions;
  showPreview?: boolean;
  compact?: boolean;
}) {
  const [status, setStatus] = useState<{ type: "ok" | "error" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const printable = useMemo(() => items.filter((i) => i.data.price !== null && i.copies > 0), [items]);
  const total = printable.reduce((s, i) => s + i.copies, 0);
  const missingPrice = items.length - items.filter((i) => i.data.price !== null).length;

  const zpl = () => printable.map((i) => buildZpl(i.data, options, i.copies)).join("\n");

  const markPrinted = () => {
    const ids = printable.map((i) => i.id);
    startTransition(() => {
      markLabelsPrinted(ids);
    });
  };

  const onZebra = async () => {
    if (!printable.length) return;
    setBusy(true);
    setStatus({ type: "info", text: "Sende an Drucker …" });
    try {
      const printer = await printZpl(zpl());
      setStatus({ type: "ok", text: `${total} Etikett${total === 1 ? "" : "en"} an „${printer}“ gesendet.` });
      markPrinted();
    } catch (e) {
      setStatus({ type: "error", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const onBrowser = () => {
    if (!printable.length) return;
    browserPrint(printable, options);
    markPrinted();
  };

  const onDownload = () => {
    if (!printable.length) return;
    const blob = new Blob([zpl()], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `etiketten-${new Date().toISOString().slice(0, 10)}.zpl`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-3">
      {showPreview && items.length === 1 && <LabelPreview data={items[0].data} options={options} />}
      {missingPrice > 0 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {missingPrice === 1 && items.length === 1
            ? "Für ein Etikett braucht der Artikel einen Verkaufspreis."
            : `${missingPrice} Artikel ohne Verkaufspreis werden übersprungen.`}
        </p>
      )}
      <div className={`flex flex-wrap gap-2 ${compact ? "" : ""}`}>
        <button type="button" className="btn btn-primary" onClick={onZebra} disabled={busy || !printable.length}>
          <Printer size={15} /> {total > 1 ? `${total} Etiketten drucken` : "Etikett drucken"}
        </button>
        <button type="button" className="btn" onClick={onBrowser} disabled={!printable.length} title="Druck über den Windows-Druckertreiber">
          Über Browser drucken
        </button>
        {!compact && (
          <button type="button" className="btn btn-ghost" onClick={onDownload} disabled={!printable.length} title="ZPL-Datei herunterladen">
            <Download size={15} /> ZPL
          </button>
        )}
      </div>
      {status && (
        <p
          className={`rounded-lg px-3 py-2 text-sm ${
            status.type === "ok" ? "bg-green-50 text-green-800" : status.type === "error" ? "bg-red-50 text-red-700" : "bg-gray-100 text-gray-700"
          }`}
        >
          {status.text}
        </p>
      )}
    </div>
  );
}
