"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { ChevronLeft, Loader2, RotateCcw, Save, Wand2 } from "lucide-react";
import { saveLabelLayout } from "@/app/(app)/einstellungen/actions";
import { autoLayoutItems, type LabelData, type LabelFormat, type LayoutItem } from "@/lib/label";
import LabelPrinter from "./LabelPrinter";
import LabelDesigner from "./LabelDesigner";

const SAMPLE: LabelData = {
  name: "Frische Vollmilch 3,5 % Fett",
  brand: "Musterhof",
  content: "500 ml",
  price: 1.29,
  basePrice: "1 l = 2,58 €",
  deposit: "zzgl. 0,25 € Pfand",
  ean: "4012345678901",
  articleNo: "1001",
  date: "02.12.26",
};
const LONG_NAME = "Feuchtigkeitscreme Hyaluron Intensiv Pflege für trockene Haut";

/** Layout eines Etikettenformats (Regal-/Klebeetikett) in den Einstellungen gestalten. */
export default function LabelEditor({ format }: { format: LabelFormat }) {
  const [sampleOpts, setSampleOpts] = useState({ deposit: true, longName: false });
  const data: LabelData = useMemo(
    () => ({ ...SAMPLE, date: new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" }), name: sampleOpts.longName ? LONG_NAME : SAMPLE.name, deposit: sampleOpts.deposit ? SAMPLE.deposit : null }),
    [sampleOpts],
  );
  const initialItems = useMemo(() => format.layout ?? autoLayoutItems({ ...SAMPLE }, { ...format, layout: null }), [format]);
  const [items, setItems] = useState<LayoutItem[]>(initialItems);
  const [savedItems, setSavedItems] = useState<LayoutItem[] | null>(format.layout ?? null);
  const [resetKey, setResetKey] = useState(0);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const dirty = JSON.stringify(items) !== JSON.stringify(savedItems ?? initialItems);
  const editFormat = useMemo(() => ({ ...format, layout: items }), [format, items]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = () =>
    start(async () => {
      const res = await saveLabelLayout(format.id, items);
      setMsg({ ok: !res.error, text: res.error ?? res.ok ?? "" });
      if (!res.error) setSavedItems(items);
    });
  const resetAuto = () => {
    if (!confirm("Eigenes Layout verwerfen und wieder das automatische Layout verwenden?")) return;
    start(async () => {
      const res = await saveLabelLayout(format.id, null);
      setMsg({ ok: !res.error, text: res.error ?? res.ok ?? "" });
      if (!res.error) {
        setItems(autoLayoutItems({ ...SAMPLE }, { ...format, layout: null }));
        setSavedItems(null);
        setResetKey((k) => k + 1);
      }
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/einstellungen" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:underline">
            <ChevronLeft size={15} /> Einstellungen
          </Link>
          <h1 className="h1">{format.name} gestalten</h1>
          <p className="text-sm text-gray-500">
            {format.widthMm} × {format.heightMm} mm · {format.layout ? "eigenes Layout" : "automatisches Layout (wird beim Speichern zu deinem eigenen)"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => { setItems(savedItems ?? initialItems); setResetKey((k) => k + 1); }} disabled={!dirty}>
            <RotateCcw size={15} /> Verwerfen
          </button>
          <button type="button" className="btn" onClick={resetAuto} disabled={pending}>
            <Wand2 size={15} /> Automatisches Layout
          </button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={pending}>
            {pending ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Speichern
          </button>
        </div>
      </div>
      {msg && <p className={msg.ok ? "alert-ok" : "alert-err"}>{msg.text}</p>}
      {dirty && !msg && <p className="alert-warn">Ungespeicherte Änderungen. Gedruckt wird erst nach dem Speichern so.</p>}

      <LabelDesigner
        format={format}
        data={data}
        items={items}
        setItems={setItems}
        resetKey={resetKey}
        toolbarExtra={
          <>
            <label className="flex items-center gap-1">
              <input type="checkbox" checked={sampleOpts.deposit} onChange={(e) => setSampleOpts({ ...sampleOpts, deposit: e.target.checked })} /> Beispiel mit Pfand
            </label>
            <label className="flex items-center gap-1">
              <input type="checkbox" checked={sampleOpts.longName} onChange={(e) => setSampleOpts({ ...sampleOpts, longName: e.target.checked })} /> langer Name
            </label>
          </>
        }
        sidebarExtra={
          <div className="card space-y-2">
            <h2 className="h2">Testdruck</h2>
            <p className="text-xs text-gray-500">Druckt das Beispiel mit dem aktuellen, auch ungespeicherten Layout.</p>
            <LabelPrinter items={[{ id: 0, data, copies: 1 }]} formats={[editFormat]} fixedFormatId={format.id} showPreview={false} markAsPrinted={false} />
          </div>
        }
      />
    </div>
  );
}
