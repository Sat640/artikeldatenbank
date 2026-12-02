"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, Printer, X } from "lucide-react";
import { buildZpl, type LabelFormat } from "@/lib/label";
import { printZpl } from "@/lib/zebra";
import { markLabelsPrinted } from "@/app/(app)/artikel/actions";
import { browserPrint, FormatSwitch, LabelPreview, useFormatChoice, type LabelItem } from "./LabelPrinter";

/** Fenster direkt nach dem Anlegen eines Artikels: Etikett jetzt drucken? */
export default function PrintAfterCreate({ item, formats }: { item: LabelItem; formats: LabelFormat[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(true);
  const [format, chooseFormat] = useFormatChoice(formats);
  const [copies, setCopies] = useState(1);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  /** "neu=1" aus der Adresse entfernen, damit das Fenster beim Neuladen nicht wieder kommt */
  const close = () => {
    setOpen(false);
    router.replace(`${pathname}?gespeichert=1`, { scroll: false });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const markPrinted = () => startTransition(() => markLabelsPrinted([item.id]));

  const print = async () => {
    setBusy(true);
    setError(null);
    try {
      const name = await printZpl(buildZpl(item.data, format, copies), format.id);
      markPrinted();
      setDone(`${copies} ${format.name}${copies === 1 ? "" : "en"} an „${name}“ gesendet.`);
      setTimeout(close, 1400);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[10vh]" onClick={() => !busy && close()}>
      <div className="w-full max-w-md rounded-md bg-white shadow-xl" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <h2 className="h2">Etikett jetzt drucken?</h2>
          <button type="button" className="rounded p-1 text-gray-500 hover:bg-gray-100" onClick={close} aria-label="Schließen" disabled={busy}>
            <X size={18} />
          </button>
        </div>
        <div className="space-y-4 p-4">
          <p className="text-sm text-gray-600">Der Artikel wurde angelegt. Soll das Etikett gleich gedruckt werden?</p>
          <FormatSwitch formats={formats} value={format.id} onChange={chooseFormat} />
          <LabelPreview data={item.data} format={format} scale={0.55} />
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-600" htmlFor="pac-copies">Anzahl</label>
            <input
              id="pac-copies"
              type="number"
              min={1}
              max={999}
              className="input w-24 py-1"
              value={copies}
              onChange={(e) => setCopies(Math.max(1, Math.min(999, Number(e.target.value) || 1)))}
            />
          </div>
          {done && <p className="alert-ok">{done}</p>}
          {error && (
            <div className="alert-err space-y-2">
              <p>{error}</p>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  browserPrint([{ ...item, copies }], format);
                  markPrinted();
                  close();
                }}
              >
                Stattdessen über Browser drucken
              </button>
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-200 px-4 py-3">
          <button type="button" className="btn" onClick={close} disabled={busy}>
            Nicht drucken
          </button>
          <button type="button" className="btn btn-primary" onClick={print} disabled={busy || !!done} autoFocus>
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Printer size={15} />} Drucken
          </button>
        </div>
      </div>
    </div>
  );
}
