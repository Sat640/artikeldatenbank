"use client";

import { noReset } from "@/components/noReset";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { saveArticle, type FormState } from "@/app/(app)/artikel/actions";
import {
  basePrice,
  priceInfo,
  roundPrice,
  ROUNDINGS,
  saleFromMargin,
  saleFromMarkup,
  toNum,
  UNITS,
  VAT_RATES,
  type Rounding,
} from "@/lib/calc";
import { fmtEur, fmtPct } from "@/lib/format";
import ScanInput from "./ScanInput";

export type ArticleFormValues = {
  id?: number;
  ean: string;
  articleNo: string;
  name: string;
  description: string;
  brand: string;
  category: string;
  supplier: string;
  supplierArticleNo: string;
  contentAmount: string;
  contentUnit: string;
  vatRate: string;
  purchasePriceNet: string;
  salePriceGross: string;
  imageUrl: string;
  mhdWarnDays: string;
  minStock: string;
  active: boolean;
};

type CategoryOpt = { name: string; defaultVatRate: number | null; defaultMarginPercent: string | null };

const n2 = (n: number | null) => (n === null ? "" : n.toFixed(2).replace(".", ","));

async function resizeImage(file: File, max = 800): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function ArticleForm({
  initial,
  brands,
  categories,
  suppliers,
  defaultRounding,
  autoLookup = false,
}: {
  initial: ArticleFormValues;
  brands: string[];
  categories: CategoryOpt[];
  suppliers: string[];
  defaultRounding: Rounding;
  autoLookup?: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveArticle, {});
  const [v, setV] = useState<ArticleFormValues>(initial);
  const set = <K extends keyof ArticleFormValues>(k: K, val: ArticleFormValues[K]) => setV((p) => ({ ...p, [k]: val }));

  const [imageData, setImageData] = useState<string>("");
  const [lookupMsg, setLookupMsg] = useState<{ type: "ok" | "info" | "error"; text: string; existingId?: number } | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [targetMargin, setTargetMargin] = useState("");
  const [targetMarkup, setTargetMarkup] = useState("");
  const [rounding, setRounding] = useState<Rounding>(defaultRounding);
  const didAutoLookup = useRef(false);

  const vat = Number(v.vatRate);
  const ek = toNum(v.purchasePriceNet);
  const vk = toNum(v.salePriceGross);
  const info = useMemo(() => priceInfo(ek, vk, vat), [ek, vk, vat]);
  const bp = basePrice(vk, toNum(v.contentAmount), v.contentUnit);

  const lookup = async (eanArg?: string) => {
    const ean = (eanArg ?? v.ean).trim();
    if (!ean) return;
    setLookingUp(true);
    setLookupMsg(null);
    try {
      const res = await fetch(`/api/lookup/${encodeURIComponent(ean)}`);
      const data = await res.json();
      if (data.existingId && data.existingId !== v.id) {
        setLookupMsg({ type: "error", text: "Diese EAN ist bereits angelegt.", existingId: data.existingId });
      } else if (data.suggestion) {
        const s = data.suggestion;
        setV((p) => ({
          ...p,
          name: p.name || s.name || "",
          brand: p.brand || s.brand || "",
          contentAmount: p.contentAmount || (s.contentAmount != null ? String(s.contentAmount).replace(".", ",") : ""),
          contentUnit: p.contentUnit || s.contentUnit || "",
          imageUrl: p.imageUrl || imageData ? p.imageUrl : s.imageUrl || "",
          vatRate: p.id ? p.vatRate : String(s.suggestedVat ?? p.vatRate),
        }));
        setLookupMsg({
          type: "ok",
          text: `Daten von ${s.source} übernommen${s.quantityText ? ` (Menge: ${s.quantityText})` : ""}. Bitte prüfen – Preise musst du selbst eintragen.`,
        });
      } else {
        setLookupMsg({ type: "info", text: "Keine Produktdaten gefunden – bitte manuell eingeben." });
      }
    } catch {
      setLookupMsg({ type: "error", text: "Abfrage fehlgeschlagen." });
    } finally {
      setLookingUp(false);
    }
  };

  useEffect(() => {
    if (autoLookup && initial.ean && !didAutoLookup.current) {
      didAutoLookup.current = true;
      lookup(initial.ean);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onCategoryChange = (name: string) => {
    set("category", name);
    const c = categories.find((c) => c.name.toLowerCase() === name.trim().toLowerCase());
    if (c?.defaultVatRate != null) set("vatRate", String(c.defaultVatRate));
    if (c?.defaultMarginPercent && !targetMargin) setTargetMargin(c.defaultMarginPercent.replace(".", ","));
  };

  const applyMargin = () => {
    const m = toNum(targetMargin);
    if (ek === null || m === null) return;
    const s = saleFromMargin(ek, m, vat);
    if (s !== null) set("salePriceGross", n2(roundPrice(s, rounding)));
  };
  const applyMarkup = () => {
    const m = toNum(targetMarkup);
    if (ek === null || m === null) return;
    set("salePriceGross", n2(roundPrice(saleFromMarkup(ek, m, vat), rounding)));
  };

  const shownImage = imageData || v.imageUrl;

  return (
    <form onSubmit={noReset(action)} className="space-y-6">
      {v.id && <input type="hidden" name="id" value={v.id} />}
      <input type="hidden" name="imageUrl" value={imageData ? "" : v.imageUrl} />
      <input type="hidden" name="imageData" value={imageData} />
      <input type="hidden" name="active" value={v.active ? "1" : "0"} />

      {/* EAN */}
      <section className="card space-y-3">
        <h2 className="h2">EAN / Barcode</h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            name="ean"
            className="input font-mono sm:max-w-xs"
            value={v.ean}
            onChange={(e) => set("ean", e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                lookup();
              }
            }}
            placeholder="z. B. 4014400900057"
            inputMode="numeric"
          />
          <button type="button" className="btn" onClick={() => lookup()} disabled={lookingUp || !v.ean}>
            {lookingUp ? "Suche …" : "🔎 Produktdaten abrufen"}
          </button>
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer text-gray-600">Mit Kamera / Scanner neu erfassen</summary>
          <div className="mt-2">
            <ScanInput
              autoFocus={false}
              onScan={(code) => {
                set("ean", code);
                lookup(code);
              }}
            />
          </div>
        </details>
        {lookupMsg && (
          <p
            className={`rounded-lg px-3 py-2 text-sm ${
              lookupMsg.type === "ok" ? "bg-green-50 text-green-800" : lookupMsg.type === "error" ? "bg-red-50 text-red-700" : "bg-gray-100 text-gray-700"
            }`}
          >
            {lookupMsg.text}{" "}
            {lookupMsg.existingId && (
              <Link className="font-semibold underline" href={`/artikel/${lookupMsg.existingId}`}>
                Zum Artikel →
              </Link>
            )}
          </p>
        )}
      </section>

      {/* Stammdaten */}
      <section className="card">
        <h2 className="h2 mb-4">Artikel</h2>
        <div className="grid gap-4 md:grid-cols-[1fr_180px]">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label">Bezeichnung *</label>
              <input name="name" className="input" value={v.name} onChange={(e) => set("name", e.target.value)} required maxLength={200} />
            </div>
            <div>
              <label className="label">Marke</label>
              <input name="brand" className="input" list="brand-list" value={v.brand} onChange={(e) => set("brand", e.target.value)} />
              <datalist id="brand-list">{brands.map((b) => <option key={b} value={b} />)}</datalist>
            </div>
            <div>
              <label className="label">Warengruppe</label>
              <input name="category" className="input" list="category-list" value={v.category} onChange={(e) => onCategoryChange(e.target.value)} />
              <datalist id="category-list">{categories.map((c) => <option key={c.name} value={c.name} />)}</datalist>
            </div>
            <div>
              <label className="label">Inhalt / Menge</label>
              <div className="flex gap-2">
                <input name="contentAmount" className="input" value={v.contentAmount} onChange={(e) => set("contentAmount", e.target.value)} inputMode="decimal" placeholder="500" />
                <select name="contentUnit" className="input w-28" value={v.contentUnit} onChange={(e) => set("contentUnit", e.target.value)}>
                  <option value="">–</option>
                  {UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="label">Interne Artikelnummer</label>
              <input name="articleNo" className="input" value={v.articleNo} onChange={(e) => set("articleNo", e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className="label">Beschreibung / Notiz</label>
              <textarea name="description" className="input" rows={2} value={v.description} onChange={(e) => set("description", e.target.value)} />
            </div>
          </div>
          {/* Bild */}
          <div>
            <label className="label">Produktbild</label>
            <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg border border-dashed border-gray-300 bg-gray-50">
              {shownImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={shownImage} alt="" className="h-full w-full object-contain" />
              ) : (
                <span className="text-4xl text-gray-300">📦</span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              <label className="btn btn-sm cursor-pointer">
                📁 Bild wählen
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) setImageData(await resizeImage(file));
                  }}
                />
              </label>
              {shownImage && (
                <button type="button" className="btn btn-sm btn-ghost text-red-600" onClick={() => { setImageData(""); set("imageUrl", ""); }}>
                  Entfernen
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Preise */}
      <section className="card">
        <h2 className="h2 mb-4">Preise & Kalkulation</h2>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label">EK netto (€)</label>
              <input name="purchasePriceNet" className="input" value={v.purchasePriceNet} onChange={(e) => set("purchasePriceNet", e.target.value)} inputMode="decimal" placeholder="0,65" />
            </div>
            <div>
              <label className="label">MwSt</label>
              <select name="vatRate" className="input" value={v.vatRate} onChange={(e) => set("vatRate", e.target.value)}>
                {VAT_RATES.map((r) => <option key={r} value={r}>{r} %</option>)}
              </select>
            </div>
            <div>
              <label className="label">VK brutto (€)</label>
              <input name="salePriceGross" className="input text-lg font-bold" value={v.salePriceGross} onChange={(e) => set("salePriceGross", e.target.value)} inputMode="decimal" placeholder="1,00" />
            </div>

            <div className="rounded-lg bg-gray-50 p-3 sm:col-span-3">
              <div className="mb-2 text-xs font-semibold tracking-wide text-gray-600 uppercase">VK automatisch berechnen</div>
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr]">
                <div className="flex gap-2">
                  <input className="input" value={targetMargin} onChange={(e) => setTargetMargin(e.target.value)} placeholder="Marge %" inputMode="decimal" />
                  <button type="button" className="btn whitespace-nowrap" onClick={applyMargin} disabled={ek === null || !targetMargin}>aus Marge</button>
                </div>
                <div className="flex gap-2">
                  <input className="input" value={targetMarkup} onChange={(e) => setTargetMarkup(e.target.value)} placeholder="Aufschlag %" inputMode="decimal" />
                  <button type="button" className="btn whitespace-nowrap" onClick={applyMarkup} disabled={ek === null || !targetMarkup}>aus Aufschlag</button>
                </div>
              </div>
              <div className="mt-2 flex items-center gap-2 text-sm">
                <span className="text-gray-600">Rundung:</span>
                <select className="input w-auto py-1" value={rounding} onChange={(e) => setRounding(e.target.value as Rounding)}>
                  {ROUNDINGS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-gray-200">
            <table className="table">
              <tbody>
                <tr><td className="text-gray-600">EK brutto</td><td className="text-right">{fmtEur(info.purchaseGross)}</td></tr>
                <tr><td className="text-gray-600">VK netto</td><td className="text-right">{fmtEur(info.saleNet)}</td></tr>
                <tr><td className="text-gray-600">enthaltene MwSt ({vat} %)</td><td className="text-right">{fmtEur(info.vatAmount)}</td></tr>
                <tr>
                  <td className="text-gray-600">Rohertrag / Stück</td>
                  <td className={`text-right font-semibold ${info.profit !== null && info.profit < 0 ? "text-red-600" : ""}`}>{fmtEur(info.profit)}</td>
                </tr>
                <tr>
                  <td className="text-gray-600">Marge (Handelsspanne)</td>
                  <td className={`text-right font-semibold ${info.marginPercent !== null && info.marginPercent < 0 ? "text-red-600" : "text-green-700"}`}>{fmtPct(info.marginPercent)}</td>
                </tr>
                <tr><td className="text-gray-600">Aufschlag</td><td className="text-right">{fmtPct(info.markupPercent)}</td></tr>
                <tr>
                  <td className="text-gray-600">Grundpreis</td>
                  <td className="text-right">{bp ? `${bp.unitLabel} = ${fmtEur(bp.price)}` : "–"}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Lieferant & Lager */}
      <section className="card">
        <h2 className="h2 mb-4">Lieferant & Lager</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label">Lieferant</label>
            <input name="supplier" className="input" list="supplier-list" value={v.supplier} onChange={(e) => set("supplier", e.target.value)} />
            <datalist id="supplier-list">{suppliers.map((s) => <option key={s} value={s} />)}</datalist>
          </div>
          <div>
            <label className="label">Artikelnr. beim Lieferanten</label>
            <input name="supplierArticleNo" className="input" value={v.supplierArticleNo} onChange={(e) => set("supplierArticleNo", e.target.value)} />
          </div>
          <div>
            <label className="label">MHD-Warnung (Tage vorher)</label>
            <input name="mhdWarnDays" className="input" value={v.mhdWarnDays} onChange={(e) => set("mhdWarnDays", e.target.value)} inputMode="numeric" placeholder="Standard" />
          </div>
          <div>
            <label className="label">Mindestbestand</label>
            <input name="minStock" className="input" value={v.minStock} onChange={(e) => set("minStock", e.target.value)} inputMode="numeric" />
          </div>
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={v.active} onChange={(e) => set("active", e.target.checked)} />
          Artikel aktiv (inaktive Artikel werden in Listen ausgeblendet)
        </label>
      </section>

      {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        <button className="btn btn-primary px-6" disabled={pending}>{pending ? "Speichern …" : "💾 Speichern"}</button>
        <Link href={v.id ? `/artikel/${v.id}` : "/artikel"} className="btn">Abbrechen</Link>
      </div>
    </form>
  );
}
