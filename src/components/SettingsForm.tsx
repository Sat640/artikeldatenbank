"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Loader2, PencilRuler, RefreshCw } from "lucide-react";
import { noReset } from "@/components/noReset";
import { saveSettingsAction, type SState } from "@/app/(app)/einstellungen/actions";
import { MEDIA, PRINTERS, SIZE_PRESETS, type LabelData, type LabelFormat } from "@/lib/label";
import { calibratePrinter, getChosenPrinter, listZebraPrinters, setChosenPrinter, type ZebraDevice } from "@/lib/zebra";
import LabelPrinter from "./LabelPrinter";

type StoredFormat = Omit<LabelFormat, "showDate" | "shopName">;
type S = {
  shopName: string;
  defaultWarnDays: number;
  labelShowDate: boolean;
  labelShowShop: boolean;
  labelFormats: StoredFormat[];
};

const SAMPLE: LabelData = {
  name: "Frische Vollmilch 3,5 % Fett",
  brand: "Musterhof",
  content: "500 ml",
  price: 1.29,
  basePrice: "1 l = 2,58 €",
  deposit: null,
  ean: "4012345678901",
  articleNo: "1001",
  date: "",
};

const numOrZero = (v: string) => (Number.isFinite(Number(v.replace(",", "."))) ? Number(v.replace(",", ".")) : 0);

function FormatCard({
  f,
  onChange,
  general,
  dateStr,
}: {
  f: StoredFormat;
  onChange: (f: StoredFormat) => void;
  general: { showDate: boolean; shopName: string | null };
  dateStr: string;
}) {
  const [printers, setPrinters] = useState<ZebraDevice[] | null>(null);
  const [printerErr, setPrinterErr] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [chosen, setChosen] = useState("");
  useEffect(() => setChosen(getChosenPrinter(f.id) ?? ""), [f.id]);
  const [withDeposit, setWithDeposit] = useState(false);
  const [calMsg, setCalMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const calibrate = async () => {
    setCalMsg(null);
    try {
      const name = await calibratePrinter(f.id);
      setCalMsg({ ok: true, text: `„${name}“ misst die Etiketten neu ein. Danach ein Testetikett drucken.` });
    } catch (e) {
      setCalMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    }
  };
  const preset = SIZE_PRESETS.find((p) => p.w === f.widthMm && p.h === f.heightMm);
  const set = <K extends keyof StoredFormat>(k: K, v: StoredFormat[K]) => onChange({ ...f, [k]: v });

  const full: LabelFormat = useMemo(() => ({ ...f, ...general }), [f, general]);
  const items = useMemo(
    () => [{ id: 0, data: { ...SAMPLE, date: dateStr, deposit: withDeposit ? "zzgl. 0,25 € Pfand" : null }, copies: 1 }],
    [dateStr, withDeposit],
  );

  const searchPrinters = async () => {
    setSearching(true);
    setPrinterErr(null);
    try {
      setPrinters(await listZebraPrinters());
    } catch (e) {
      setPrinterErr(e instanceof Error ? e.message : String(e));
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="h2">{f.name}</h2>
          {f.layout ? <span className="badge bg-brand-100 text-brand-700">eigenes Layout</span> : <span className="badge bg-gray-100 text-gray-600">automatisches Layout</span>}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-500">
            {f.widthMm} × {f.heightMm} mm · {Math.round(f.widthMm * 8)} × {Math.round(f.heightMm * 8)} Punkte
          </span>
          <Link href={`/einstellungen/etikett/${f.id}`} className="btn btn-sm btn-primary">
            <PencilRuler size={14} /> Layout bearbeiten
          </Link>
        </div>
      </div>
      {f.layout && (
        <p className="text-xs text-gray-500">
          Dieses Format nutzt ein selbst gestaltetes Layout. Nach einer Größenänderung das Layout im Editor prüfen. Speichere Größenänderungen zuerst hier, bevor du den Editor öffnest.
        </p>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Bezeichnung</label>
              <input className="input" value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={40} />
            </div>
            <div>
              <label className="label">Druckermodell</label>
              <select className="input" value={f.printer} onChange={(e) => set("printer", e.target.value as StoredFormat["printer"])}>
                {PRINTERS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[1fr_90px_90px]">
            <div>
              <label className="label">Etikettengröße</label>
              <select
                className="input"
                value={preset ? `${preset.w}x${preset.h}` : "custom"}
                onChange={(e) => {
                  if (e.target.value === "custom") return;
                  const [w, h] = e.target.value.split("x").map(Number);
                  onChange({ ...f, widthMm: w, heightMm: h });
                }}
              >
                {SIZE_PRESETS.map((p) => <option key={`${p.w}x${p.h}`} value={`${p.w}x${p.h}`}>{p.label}</option>)}
                <option value="custom">Eigene Größe</option>
              </select>
            </div>
            <div>
              <label className="label">Breite mm</label>
              <input className="input" inputMode="decimal" value={f.widthMm} onChange={(e) => set("widthMm", numOrZero(e.target.value))} />
            </div>
            <div>
              <label className="label">Höhe mm</label>
              <input className="input" inputMode="decimal" value={f.heightMm} onChange={(e) => set("heightMm", numOrZero(e.target.value))} />
            </div>
          </div>
          <p className="text-xs text-gray-500">Gemessen wird nur das Etikett selbst, ohne Trägerpapier und Lücke. Der GK420 druckt bis 104 mm Breite.</p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Etikettenart</label>
              <select className="input" value={f.media} onChange={(e) => set("media", e.target.value as StoredFormat["media"])}>
                {MEDIA.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Druckdunkelheit 0–30</label>
              <input
                className="input"
                inputMode="numeric"
                placeholder="wie am Drucker"
                value={f.darkness ?? ""}
                onChange={(e) => set("darkness", e.target.value === "" ? null : Math.round(numOrZero(e.target.value)))}
              />
            </div>
            <div>
              <label className="label">Versatz X (Punkte)</label>
              <input className="input" inputMode="numeric" value={f.offsetX} onChange={(e) => set("offsetX", Math.round(numOrZero(e.target.value)))} />
            </div>
            <div>
              <label className="label">Versatz Y (Punkte) = {(f.offsetY / 8).toLocaleString("de-DE", { maximumFractionDigits: 1 })} mm</label>
              <div className="flex gap-1">
                <input className="input" inputMode="numeric" value={f.offsetY} onChange={(e) => set("offsetY", Math.round(numOrZero(e.target.value)))} />
                <button type="button" className="btn shrink-0 px-2" title="1 mm höher" onClick={() => set("offsetY", Math.max(-200, f.offsetY - 8))}>
                  <ChevronUp size={15} />
                </button>
                <button type="button" className="btn shrink-0 px-2" title="1 mm tiefer" onClick={() => set("offsetY", Math.min(200, f.offsetY + 8))}>
                  <ChevronDown size={15} />
                </button>
              </div>
            </div>
          </div>
          <p className="text-xs text-gray-500">
            8 Punkte = 1 mm. Sitzt der Druck zu hoch, erst „Drucker kalibrieren“ versuchen. Bleibt er verschoben, Versatz Y erhöhen (z. B. 16 = 2 mm tiefer, negativ = höher).
          </p>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.barcode} onChange={(e) => set("barcode", e.target.checked)} />
            Barcode drucken (wird automatisch weggelassen, wenn er nicht lesbar draufpasst)
          </label>

          <div className="rounded-md border border-gray-200 bg-gray-50 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-wide text-gray-600 uppercase">Drucker an diesem PC</span>
              <button type="button" className="btn btn-sm" onClick={searchPrinters} disabled={searching}>
                {searching ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Drucker suchen
              </button>
            </div>
            {printers ? (
              <select
                className="input"
                value={chosen}
                onChange={(e) => {
                  setChosen(e.target.value);
                  setChosenPrinter(f.id, e.target.value || null);
                }}
              >
                <option value="">Standarddrucker von Browser Print</option>
                {printers.map((p) => <option key={p.uid} value={p.uid}>{p.name}</option>)}
              </select>
            ) : (
              <p className="text-xs text-gray-600">
                {chosen ? "Ein Drucker ist für dieses Format gewählt." : "Es wird der Standarddrucker von Browser Print benutzt."} Mit „Drucker suchen“ kannst du einen
                bestimmten Drucker (z. B. den GK420d für Klebeetiketten) festlegen. Die Wahl gilt nur für diesen PC.
              </p>
            )}
            {printerErr && <p className="mt-2 text-xs text-red-600">{printerErr}</p>}
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wide text-gray-600 uppercase">Vorschau & Testdruck</span>
            <label className="flex items-center gap-1.5 text-xs text-gray-600">
              <input type="checkbox" checked={withDeposit} onChange={(e) => setWithDeposit(e.target.checked)} /> mit Pfand
            </label>
          </div>
          <LabelPrinter items={items} formats={[full]} fixedFormatId={f.id} markAsPrinted={false} />
          <p className="text-xs text-gray-500">Der Testdruck nutzt die Werte oben, auch ungespeichert.</p>
          <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
            <button type="button" className="btn btn-sm" onClick={calibrate}>Drucker kalibrieren</button>
            <span className="text-xs text-gray-500">nach jedem Rollenwechsel oder wenn der Druck verrutscht</span>
          </div>
          {calMsg && <p className={calMsg.ok ? "alert-ok" : "alert-err"}>{calMsg.text}</p>}
        </div>
      </div>
    </div>
  );
}

export default function SettingsForm({ initial, dateStr }: { initial: S; dateStr: string }) {
  const [state, action, pending] = useActionState<SState, FormData>(saveSettingsAction, {});
  const [v, setV] = useState(initial);
  const general = useMemo(() => ({ showDate: v.labelShowDate, shopName: v.labelShowShop ? v.shopName || null : null }), [v.labelShowDate, v.labelShowShop, v.shopName]);

  return (
    <form onSubmit={noReset(action)} className="space-y-5">
      <input type="hidden" name="labelFormats" value={JSON.stringify(v.labelFormats)} />
      <div className="card space-y-4">
        <h2 className="h2">Allgemein</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Name des Geschäfts</label>
            <input name="shopName" className="input" value={v.shopName} onChange={(e) => setV({ ...v, shopName: e.target.value })} />
          </div>
          <div>
            <label className="label">MHD-Warnung (Tage vorher)</label>
            <input name="defaultWarnDays" className="input" inputMode="numeric" value={v.defaultWarnDays} onChange={(e) => setV({ ...v, defaultWarnDays: Number(e.target.value) || 0 })} />
          </div>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="labelShowDate" checked={v.labelShowDate} onChange={(e) => setV({ ...v, labelShowDate: e.target.checked })} />
            Druckdatum auf Etiketten
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="labelShowShop" checked={v.labelShowShop} onChange={(e) => setV({ ...v, labelShowShop: e.target.checked })} />
            Geschäftsname auf Etiketten
          </label>
        </div>
      </div>

      {v.labelFormats.map((f, i) => (
        <FormatCard
          key={f.id}
          f={f}
          general={general}
          dateStr={dateStr}
          onChange={(nf) => setV((p) => ({ ...p, labelFormats: p.labelFormats.map((x, j) => (j === i ? nf : x)) }))}
        />
      ))}

      <div className="sticky bottom-0 -mx-4 flex items-center gap-3 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        <button className="btn btn-primary" disabled={pending}>
          {pending && <Loader2 size={15} className="animate-spin" />} Einstellungen speichern
        </button>
        {state.error && <span className="text-sm text-red-600">{state.error}</span>}
        {state.ok && <span className="text-sm text-green-700">{state.ok}</span>}
      </div>
    </form>
  );
}
