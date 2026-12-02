"use client";

import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CalendarClock, ChevronDown, ImageOff, Loader2, Package, RefreshCw, Save, Search, Upload } from "lucide-react";
import { noReset } from "@/components/noReset";
import { saveArticle, type FormState } from "@/app/(app)/artikel/actions";
import { basePrice, priceInfo, saleFromMargin, toNum, UNITS, VAT_RATES } from "@/lib/calc";
import { fmtEur, fmtNum, fmtPct } from "@/lib/format";
import { prepareImageBlob, prepareImageFromUrl, type PreparedImage } from "@/lib/imageprep";
import ScanInput from "./ScanInput";
import CategoryPicker, { type CategoryOpt } from "./CategoryPicker";

export type ArticleFormValues = {
  id?: number;
  ean: string;
  articleNo: string;
  name: string;
  description: string;
  brand: string;
  category: string;
  categoryId: string;
  supplier: string;
  supplierArticleNo: string;
  contentAmount: string;
  contentUnit: string;
  vatRate: string;
  purchasePriceNet: string;
  marginPercent: string;
  salePriceGross: string;
  depositAmount: string;
  imageUrl: string;
  mhdWarnDays: string;
  minStock: string;
  active: boolean;
};

/** Übliche Pfandbeträge in Deutschland */
const DEPOSIT_PRESETS = [
  { value: "0,25", label: "0,25 € – Einweg (Dose, PET)" },
  { value: "0,08", label: "0,08 € – Mehrweg Glas (Bier)" },
  { value: "0,15", label: "0,15 € – Mehrweg (Bügel, PET)" },
];

/** Höchstens so viele Google-/Web-Bildsuchen pro Artikel, um Suchanfragen zu sparen */
const WEB_LIMIT = 2;

type Candidate = { url: string; thumb: string; source: string; title: string };
type Msg = { type: "ok" | "info" | "error"; text: string; existingId?: number } | null;

const money = (n: number) => n.toFixed(2).replace(".", ",");
const pctStr = (s: string | null) => (s === null ? "" : String(Number(s)).replace(".", ","));

/** Neuen VK berechnen, sobald EK, Marge und MwSt bekannt sind. */
function withSalePrice(v: ArticleFormValues): ArticleFormValues {
  const ek = toNum(v.purchasePriceNet);
  const m = toNum(v.marginPercent);
  if (ek === null || m === null || m < 0) return v;
  return { ...v, salePriceGross: money(saleFromMargin(ek, m, Number(v.vatRate)).saleGross) };
}

function msgClass(t: "ok" | "info" | "error") {
  return t === "ok" ? "alert-ok" : t === "error" ? "alert-err" : "alert-info";
}

export default function ArticleForm({
  initial,
  brands,
  categories,
  suppliers,
  autoLookup = false,
}: {
  initial: ArticleFormValues;
  brands: string[];
  categories: CategoryOpt[];
  suppliers: string[];
  autoLookup?: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveArticle, {});
  const [v, setV] = useState<ArticleFormValues>(initial);
  const set = <K extends keyof ArticleFormValues>(k: K, val: ArticleFormValues[K]) => setV((p) => ({ ...p, [k]: val }));
  /** Preisfelder: VK wird automatisch neu berechnet */
  const setPrice = (patch: Partial<ArticleFormValues>) => setV((p) => withSalePrice({ ...p, ...patch }));

  const [cats, setCats] = useState<CategoryOpt[]>(categories);
  const [depositMode, setDepositMode] = useState<string>(() => {
    const d = initial.depositAmount;
    if (!d) return "";
    return DEPOSIT_PRESETS.some((p) => toNum(p.value) === toNum(d)) ? DEPOSIT_PRESETS.find((p) => toNum(p.value) === toNum(d))!.value : "custom";
  });
  const [firstMhd, setFirstMhd] = useState({ bestBefore: "", quantity: "", batchNo: "" });
  const [clientError, setClientError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<Msg>(null);
  const [lookingUp, setLookingUp] = useState(false);

  // ---- Bild ----
  const [imageData, setImageData] = useState("");
  const [imageInfo, setImageInfo] = useState<PreparedImage | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [activeCandidate, setActiveCandidate] = useState<string | null>(null);
  const activeCandidateRef = useRef<string | null>(null);
  useEffect(() => {
    activeCandidateRef.current = activeCandidate;
  }, [activeCandidate]);
  const [imgBusy, setImgBusy] = useState(false);
  const [imgMsg, setImgMsg] = useState<Msg>(null);
  const [removeBg, setRemoveBg] = useState(true);
  const userTouchedImage = useRef(false);
  /** Bild wurde automatisch gewählt (darf bei genaueren Angaben noch ersetzt werden) */
  const autoPicked = useRef(false);
  const [webSearch, setWebSearch] = useState<string | null | undefined>(undefined);
  const lastSearchKey = useRef<string>("");
  /** Websuchen (kostenpflichtige Anfragen) für diesen Artikel – höchstens WEB_LIMIT */
  const webUsed = useRef(0);
  const didAutoLookup = useRef(false);
  const hasImage = !!(imageData || v.imageUrl);

  const vat = Number(v.vatRate);
  const ek = toNum(v.purchasePriceNet);
  const margin = toNum(v.marginPercent);
  const vk = toNum(v.salePriceGross);
  const calc = ek !== null && margin !== null && margin >= 0 ? saleFromMargin(ek, margin, vat) : null;
  const info = useMemo(() => priceInfo(ek, vk, vat), [ek, vk, vat]);
  const bp = basePrice(vk, toNum(v.contentAmount), v.contentUnit);
  const rounded = calc && vk !== null && Math.abs(calc.saleGross - vk) >= 0.005;

  const applyPrepared = (p: PreparedImage, source: string) => {
    setImageData(p.dataUrl);
    setImageInfo(p);
    set("imageUrl", "");
    setImgMsg({
      type: "ok",
      text: `Bild übernommen (${source}) · ${p.size} × ${p.size} px · ${p.transparent ? "Hintergrund entfernt" : "Hintergrund nicht einfarbig, Original beibehalten"}`,
    });
  };

  const applyCandidate = useCallback(
    async (c: Candidate, quiet = false, auto = false): Promise<boolean> => {
      setImgBusy(true);
      try {
        const p = await prepareImageFromUrl(c.url, { removeBg });
        applyPrepared(p, c.source);
        setActiveCandidate(c.url);
        autoPicked.current = auto;
        return true;
      } catch {
        if (!quiet) setImgMsg({ type: "error", text: "Dieses Bild konnte nicht geladen werden. Bitte ein anderes wählen." });
        return false;
      } finally {
        setImgBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [removeBg],
  );

  /** Bilder suchen; bei auto=true wird der beste Treffer direkt übernommen. */
  const searchImages = useCallback(
    async (q: { ean: string; name: string; brand: string; menge: string }, auto: boolean) => {
      const params = new URLSearchParams({ ...q, web: webUsed.current < WEB_LIMIT ? "1" : "0" });
      setImgBusy(true);
      setImgMsg({ type: "info", text: q.name ? `Suche Produktbild für „${[q.brand, q.name, q.menge].filter(Boolean).join(" ")}“ …` : "Suche Produktbild zur EAN …" });
      try {
        const res = await fetch(`/api/bildsuche?${params}`);
        const data = (await res.json()) as { candidates?: Candidate[]; webSearch?: string | null; webUsed?: number };
        webUsed.current += data.webUsed ?? 0;
        const list = data.candidates ?? [];
        setWebSearch(data.webSearch ?? null);
        if (!list.length && activeCandidateRef.current) {
          // schon ein Bild gewählt: Bild und bisherige Vorschläge behalten
          setImgMsg({ type: "ok", text: "Keine besseren Treffer gefunden, das aktuelle Bild bleibt." });
          return;
        }
        setCandidates(list);
        if (!list.length) {
          const hint = !data.webSearch
            ? " Hinweis: Die Websuche (Google) ist noch nicht eingerichtet, siehe Einstellungen."
            : webUsed.current >= WEB_LIMIT
              ? ` Die Google-Suche wurde für diesen Artikel schon ${WEB_LIMIT}× genutzt (Limit, um Suchanfragen zu sparen).`
              : "";
          setImgMsg({
            type: "info",
            text: (q.name
              ? "Kein passendes Produktbild gefunden. Du kannst ein eigenes Foto hochladen."
              : "Zur EAN wurde kein Bild gefunden. Sobald Name und Marke eingetragen sind, wird danach gesucht.") + hint,
          });
          return;
        }
        if (auto && !userTouchedImage.current) {
          // bestes Bild ist schon gesetzt → nichts tun
          if (list[0].url === activeCandidateRef.current) {
            setImgMsg({ type: "ok", text: `Bild passt zu den Angaben (${list[0].source}). ${list.length - 1} weitere Vorschläge unten.` });
            return;
          }
          for (const c of list.slice(0, 5)) if (await applyCandidate(c, true, true)) return;
          setImgMsg({ type: "error", text: "Gefundene Bilder ließen sich nicht laden. Bitte eins aus den Vorschlägen wählen." });
        } else {
          setImgMsg({ type: "info", text: `${list.length} Vorschläge gefunden. Zum Übernehmen ein Bild anklicken.` });
        }
      } catch {
        setImgMsg({ type: "error", text: "Bildsuche fehlgeschlagen." });
      } finally {
        setImgBusy(false);
      }
    },
    [applyCandidate],
  );

  const mengeText = v.contentAmount && v.contentUnit ? `${v.contentAmount} ${UNITS.find((u) => u.value === v.contentUnit)?.label ?? v.contentUnit}` : "";

  // Ohne Bild: warten, bis Name und Marke (gern auch Menge) da sind, dann automatisch suchen
  useEffect(() => {
    if ((hasImage && !autoPicked.current) || userTouchedImage.current || lookingUp) return;
    const name = v.name.trim();
    const brand = v.brand.trim();
    if (name.length < 3 || brand.length < 2) return;
    const key = `${v.ean}|${name}|${brand}|${mengeText}`.toLowerCase();
    if (key === lastSearchKey.current) return;
    const t = setTimeout(() => {
      lastSearchKey.current = key;
      searchImages({ ean: v.ean.trim(), name, brand, menge: mengeText }, true);
    }, 1500);
    return () => clearTimeout(t);
  }, [v.name, v.brand, v.ean, mengeText, hasImage, lookingUp, searchImages]);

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
        return;
      }
      const s = data.suggestion;
      if (s) {
        setV((p) =>
          withSalePrice({
            ...p,
            name: p.name || s.name || "",
            brand: p.brand || s.brand || "",
            contentAmount: p.contentAmount || (s.contentAmount != null ? String(s.contentAmount).replace(".", ",") : ""),
            contentUnit: p.contentUnit || s.contentUnit || "",
            vatRate: p.id || p.category ? p.vatRate : String(s.suggestedVat ?? p.vatRate),
          }),
        );
        setLookupMsg({
          type: "ok",
          text: `Daten von ${s.source} übernommen${s.quantityText ? ` (Menge: ${s.quantityText})` : ""}. Bitte prüfen, Preise trägst du selbst ein.`,
        });
      } else {
        setLookupMsg({ type: "info", text: "Keine Produktdaten zur EAN gefunden. Bitte Name und Marke eingeben, das Bild wird dann automatisch gesucht." });
      }
      // Bild per EAN suchen (falls noch keins vorhanden)
      if (!hasImage && !userTouchedImage.current && /^\d{8,14}$/.test(ean)) {
        const name = (v.name || s?.name || "").trim();
        const brand = (v.brand || s?.brand || "").trim();
        lastSearchKey.current = `${ean}|${name}|${brand}|${mengeText}`.toLowerCase();
        await searchImages({ ean, name, brand, menge: s?.quantityText ?? mengeText }, true);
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

  const selectCategory = (c: CategoryOpt) => {
    setPickerOpen(false);
    setClientError(null);
    setPrice({
      category: c.name,
      categoryId: c.id ? String(c.id) : "",
      ...(c.defaultVatRate != null ? { vatRate: String(c.defaultVatRate) } : {}),
      ...(c.defaultMarginPercent && !v.marginPercent ? { marginPercent: pctStr(c.defaultMarginPercent) } : {}),
    });
  };

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (!v.categoryId) {
      e.preventDefault();
      setClientError("Bitte eine Warengruppe auswählen.");
      setPickerOpen(true);
      return;
    }
    if (firstMhd.bestBefore && !firstMhd.quantity.trim()) {
      e.preventDefault();
      setClientError("Bitte zum MHD auch die Menge (Stück) angeben.");
      return;
    }
    setClientError(null);
    noReset(action)(e);
  };

  const shownImage = imageData || v.imageUrl;

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {v.id && <input type="hidden" name="id" value={v.id} />}
      <input type="hidden" name="categoryId" value={v.categoryId} />
      <input type="hidden" name="depositAmount" value={v.depositAmount} />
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
            {lookingUp ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
            Produktdaten abrufen
          </button>
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer text-gray-600">Mit Kamera oder Scanner neu erfassen</summary>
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
          <p className={msgClass(lookupMsg.type)}>
            {lookupMsg.text}{" "}
            {lookupMsg.existingId && (
              <Link className="font-semibold underline" href={`/artikel/${lookupMsg.existingId}`}>
                Zum Artikel
              </Link>
            )}
          </p>
        )}
      </section>

      {/* Stammdaten + Bild */}
      <section className="card">
        <h2 className="h2 mb-4">Artikel</h2>
        <div className="grid gap-6 md:grid-cols-[1fr_220px]">
          <div className="grid content-start gap-4 sm:grid-cols-2">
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
              <label className="label">Warengruppe *</label>
              <button
                type="button"
                className={`input flex items-center justify-between gap-2 text-left ${!v.categoryId && clientError ? "border-red-400 ring-2 ring-red-100" : ""}`}
                onClick={() => setPickerOpen(true)}
              >
                <span className={v.categoryId ? "" : "text-gray-400"}>{v.categoryId ? v.category : "Warengruppe auswählen …"}</span>
                <ChevronDown size={16} className="shrink-0 text-gray-400" />
              </button>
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
            <div className="checker relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-md border border-gray-200">
              {shownImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={shownImage} alt="" className="h-full w-full object-contain" />
              ) : (
                <Package size={44} strokeWidth={1.25} className="text-gray-300" />
              )}
              {imgBusy && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/70">
                  <Loader2 size={28} className="animate-spin text-gray-500" />
                </div>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              <label className="btn btn-sm cursor-pointer">
                <Upload size={13} /> Eigenes Foto
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    userTouchedImage.current = true;
                    autoPicked.current = false;
                    setActiveCandidate(null);
                    setImgBusy(true);
                    try {
                      applyPrepared(await prepareImageBlob(file, { removeBg }), "eigenes Foto");
                    } catch {
                      setImgMsg({ type: "error", text: "Foto konnte nicht verarbeitet werden." });
                    } finally {
                      setImgBusy(false);
                    }
                  }}
                />
              </label>
              <button
                type="button"
                className="btn btn-sm"
                disabled={imgBusy || (!v.ean && !v.name)}
                onClick={() => searchImages({ ean: v.ean.trim(), name: v.name.trim(), brand: v.brand.trim(), menge: mengeText }, !hasImage)}
              >
                <RefreshCw size={13} /> Bild suchen
              </button>
              {shownImage && (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost text-red-600"
                  onClick={() => {
                    userTouchedImage.current = true;
                    autoPicked.current = false;
                    setActiveCandidate(null);
                    setImageData("");
                    setImageInfo(null);
                    set("imageUrl", "");
                    setImgMsg(null);
                  }}
                >
                  <ImageOff size={13} /> Entfernen
                </button>
              )}
            </div>
            <label className="mt-2 flex items-center gap-2 text-xs text-gray-600">
              <input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} />
              Hintergrund automatisch entfernen
            </label>
            {imageInfo && <p className="mt-1 text-xs text-gray-500">{Math.round(imageInfo.bytes / 1024)} KB · wird beim Speichern hochgeladen</p>}
          </div>
        </div>

        {(imgMsg || candidates.length > 0) && (
          <div className="mt-4 space-y-2 border-t border-gray-100 pt-4">
            {imgMsg && <p className={msgClass(imgMsg.type)}>{imgMsg.text}</p>}
            {candidates.length > 0 && (
              <div>
                <div className="mb-1 flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold tracking-wide text-gray-600 uppercase">Bildvorschläge, bester Treffer zuerst</span>
                  {webSearch === null && <span className="text-xs text-gray-500">Websuche nicht eingerichtet</span>}
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {candidates.map((c) => (
                    <button
                      type="button"
                      key={c.url + c.source}
                      onClick={() => {
                        userTouchedImage.current = true;
                        applyCandidate(c);
                      }}
                      title={`${c.title} (${c.source})`}
                      className={`h-20 w-20 shrink-0 overflow-hidden rounded border bg-white p-1 ${activeCandidate === c.url ? "border-brand-600 ring-2 ring-brand-100" : "border-gray-200 hover:border-gray-400"}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={c.thumb} alt="" className="h-full w-full object-contain" referrerPolicy="no-referrer" loading="lazy" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Preise */}
      <section className="card">
        <h2 className="h2 mb-1">Preise & Kalkulation</h2>
        <p className="mb-4 text-sm text-gray-500">Einkaufspreis ohne Steuer eingeben. Der Verkaufspreis wird aus Marge und MwSt berechnet und kann danach beliebig gerundet werden.</p>
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="label">EK netto (€)</label>
                <input name="purchasePriceNet" className="input" value={v.purchasePriceNet} onChange={(e) => setPrice({ purchasePriceNet: e.target.value })} inputMode="decimal" placeholder="1,00" />
              </div>
              <div>
                <label className="label">Marge (% auf EK)</label>
                <input name="marginPercent" className="input" value={v.marginPercent} onChange={(e) => setPrice({ marginPercent: e.target.value })} inputMode="decimal" placeholder="60" />
              </div>
              <div>
                <label className="label">MwSt</label>
                <select name="vatRate" className="input" value={v.vatRate} onChange={(e) => setPrice({ vatRate: e.target.value })}>
                  {VAT_RATES.map((r) => <option key={r} value={r}>{r} %</option>)}
                </select>
              </div>
            </div>

            {/* Rechenweg */}
            <div className="rounded-md border border-gray-200 bg-gray-50">
              <table className="table">
                <tbody>
                  <tr>
                    <td className="text-gray-600">Einkaufspreis netto</td>
                    <td className="text-right tabular-nums">{fmtEur(ek)}</td>
                  </tr>
                  <tr>
                    <td className="text-gray-600">+ Marge {margin !== null ? `${fmtNum(margin)} %` : ""}</td>
                    <td className="text-right tabular-nums">{calc ? fmtEur(calc.marginAmount) : "–"}</td>
                  </tr>
                  <tr className="font-medium">
                    <td>= Verkaufspreis netto</td>
                    <td className="text-right tabular-nums">{calc ? fmtEur(calc.saleNet) : "–"}</td>
                  </tr>
                  <tr>
                    <td className="text-gray-600">+ MwSt {vat} %</td>
                    <td className="text-right tabular-nums">{calc ? fmtEur(calc.vatAmount) : "–"}</td>
                  </tr>
                  <tr className="font-semibold">
                    <td>= Verkaufspreis brutto (berechnet)</td>
                    <td className="text-right tabular-nums">{calc ? fmtEur(calc.saleGross) : "–"}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="label">Verkaufspreis brutto (€)</label>
              <input
                name="salePriceGross"
                className="input py-3 text-2xl font-semibold tabular-nums"
                value={v.salePriceGross}
                onChange={(e) => set("salePriceGross", e.target.value)}
                inputMode="decimal"
                placeholder="0,00"
              />
              <p className="mt-1 text-xs text-gray-500">
                {rounded ? `Gerundet: berechnet waren ${fmtEur(calc!.saleGross)}.` : "Wird automatisch berechnet. Zum Runden einfach überschreiben."}
              </p>
            </div>
            <div className="rounded-md border border-gray-200">
              <table className="table">
                <tbody>
                  <tr>
                    <td className="text-gray-600">Tatsächliche Marge</td>
                    <td className={`text-right font-semibold tabular-nums ${info.marginPercent !== null && info.marginPercent < 0 ? "text-red-600" : ""}`}>{fmtPct(info.marginPercent)}</td>
                  </tr>
                  <tr>
                    <td className="text-gray-600">Rohertrag / Stück</td>
                    <td className={`text-right tabular-nums ${info.profit !== null && info.profit < 0 ? "text-red-600" : ""}`}>{fmtEur(info.profit)}</td>
                  </tr>
                  <tr>
                    <td className="text-gray-600">VK netto</td>
                    <td className="text-right tabular-nums">{fmtEur(info.saleNet)}</td>
                  </tr>
                  {toNum(v.depositAmount) ? (
                    <tr>
                      <td className="text-gray-600">zzgl. Pfand</td>
                      <td className="text-right tabular-nums">{fmtEur(toNum(v.depositAmount))}</td>
                    </tr>
                  ) : null}
                  <tr>
                    <td className="text-gray-600">Grundpreis</td>
                    <td className="text-right tabular-nums">{bp ? `${bp.unitLabel} = ${fmtEur(bp.price)}` : "–"}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Pfand */}
      <section className="card">
        <h2 className="h2 mb-1">Pfand</h2>
        <p className="mb-4 text-sm text-gray-500">Das Pfand ist nicht im Verkaufspreis enthalten und steht als „zzgl. … Pfand“ auf dem Regaletikett.</p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-80">
            <label className="label">Pfand</label>
            <select
              className="input"
              value={depositMode}
              onChange={(e) => {
                const m = e.target.value;
                setDepositMode(m);
                set("depositAmount", m === "custom" ? v.depositAmount : m);
              }}
            >
              <option value="">kein Pfand</option>
              {DEPOSIT_PRESETS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              <option value="custom">Benutzerdefiniert …</option>
            </select>
          </div>
          {depositMode === "custom" && (
            <div className="w-40">
              <label className="label">Betrag (€)</label>
              <input className="input" inputMode="decimal" placeholder="0,50" value={v.depositAmount} onChange={(e) => set("depositAmount", e.target.value)} autoFocus />
            </div>
          )}
          {toNum(v.depositAmount) ? (
            <span className="badge bg-gray-100 py-1 text-gray-700">Etikett: zzgl. {money(toNum(v.depositAmount)!)} € Pfand</span>
          ) : null}
        </div>
      </section>

      {/* MHD beim Anlegen */}
      {!v.id && (
        <section className="card">
          <h2 className="h2 mb-1 flex items-center gap-2"><CalendarClock size={17} /> MHD & Bestand</h2>
          <p className="mb-4 text-sm text-gray-500">Optional: gleich die erste Lieferung mit Mindesthaltbarkeitsdatum erfassen. Weitere Chargen später auf der Artikelseite.</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label">MHD</label>
              <input type="date" name="firstBestBefore" className="input" value={firstMhd.bestBefore} onChange={(e) => setFirstMhd({ ...firstMhd, bestBefore: e.target.value })} />
            </div>
            <div>
              <label className="label">Menge (Stück){firstMhd.bestBefore ? " *" : ""}</label>
              <input name="firstQuantity" className="input" inputMode="numeric" placeholder="z. B. 24" value={firstMhd.quantity} onChange={(e) => setFirstMhd({ ...firstMhd, quantity: e.target.value })} />
            </div>
            <div>
              <label className="label">Charge / Los-Nr.</label>
              <input name="firstBatchNo" className="input" value={firstMhd.batchNo} onChange={(e) => setFirstMhd({ ...firstMhd, batchNo: e.target.value })} />
            </div>
          </div>
        </section>
      )}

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

      {clientError && <p className="alert-err">{clientError}</p>}
      {state.error && <p className="alert-err">{state.error}</p>}
      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        <button className="btn btn-primary px-6" disabled={pending || imgBusy}>
          {pending ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
          {pending ? "Speichern …" : "Speichern"}
        </button>
        <Link href={v.id ? `/artikel/${v.id}` : "/artikel"} className="btn">Abbrechen</Link>
      </div>

      {pickerOpen && (
        <CategoryPicker
          categories={cats}
          value={v.category}
          onSelect={selectCategory}
          onCreated={(c) => setCats((cs) => [...cs, c].sort((a, b) => a.name.localeCompare(b.name, "de")))}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </form>
  );
}
