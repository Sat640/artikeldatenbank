"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { AlignCenter, AlignLeft, AlignRight, ChevronLeft, Loader2, Minus, Plus, RotateCcw, Save, Square, Trash2, Type, Undo2, Wand2 } from "lucide-react";
import { saveLabelLayout } from "@/app/(app)/einstellungen/actions";
import { autoLayoutItems, barcodeSpec, buildLabelHtml, fieldText, labelDots, LAYOUT_TYPES, type LabelData, type LabelFormat, type LayoutItem, type LayoutType } from "@/lib/label";
import LabelPrinter, { barcodeSvg } from "./LabelPrinter";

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

const typeLabel = (t: LayoutType) => LAYOUT_TYPES.find((x) => x.type === t)?.label ?? t;
const newId = () => Math.random().toString(36).slice(2, 10);
const mm = (dots: number) => (dots / 8).toLocaleString("de-DE", { maximumFractionDigits: 1 });
const isText = (t: LayoutType) => t !== "barcode" && t !== "line" && t !== "box";

/** Größe eines Elements im Editor (für Rahmen & Ziehen) */
function bounds(it: LayoutItem, d: LabelData) {
  if (it.type === "barcode") {
    const spec = barcodeSpec(d.ean);
    const mod = it.module ?? 2;
    const modules = !spec ? 106 : spec.type === "EAN13" || spec.type === "UPCA" ? 105 : spec.type === "EAN8" ? 67 : 11 * spec.data.length + 35;
    return { w: modules * mod, h: it.h + 10 * mod + 4 };
  }
  if (it.type === "line") return { w: it.w, h: Math.max(it.thick ?? 2, 6) };
  if (it.type === "box") return { w: it.w, h: it.h };
  return { w: it.w, h: it.h * it.lines };
}

type Drag = { id: string; mode: "move" | "resize"; px: number; py: number; orig: LayoutItem };

export default function LabelEditor({ format }: { format: LabelFormat }) {
  const { W, H } = labelDots(format);
  const [sampleOpts, setSampleOpts] = useState({ deposit: true, longName: false });
  const data: LabelData = useMemo(
    () => ({ ...SAMPLE, date: new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" }), name: sampleOpts.longName ? LONG_NAME : SAMPLE.name, deposit: sampleOpts.deposit ? SAMPLE.deposit : null }),
    [sampleOpts],
  );
  const initialItems = useMemo(() => format.layout ?? autoLayoutItems({ ...SAMPLE }, { ...format, layout: null }), [format]);
  const [items, setItems] = useState<LayoutItem[]>(initialItems);
  const [savedItems, setSavedItems] = useState<LayoutItem[] | null>(format.layout ?? null);
  const [history, setHistory] = useState<LayoutItem[][]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [scale, setScale] = useState(1);
  const wrapRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [bcSvg, setBcSvg] = useState<string | null>(null);

  const dirty = JSON.stringify(items) !== JSON.stringify(savedItems ?? initialItems);
  const sel = items.find((i) => i.id === selected) ?? null;
  const editFormat = useMemo(() => ({ ...format, layout: items }), [format, items]);

  useEffect(() => setBcSvg(barcodeSvg(data.ean)), [data.ean]);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.max(0.4, Math.min(2.2, (el.clientWidth - 4) / W))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [W]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const html = useMemo(() => buildLabelHtml(data, editFormat, scale, bcSvg), [data, editFormat, scale, bcSvg]);

  const pushHistory = useCallback(() => setHistory((h) => [...h.slice(-49), items]), [items]);
  const update = (id: string, patch: Partial<LayoutItem>, record = true) => {
    if (record) pushHistory();
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  };
  const remove = (id: string) => {
    pushHistory();
    setItems((xs) => xs.filter((x) => x.id !== id));
    setSelected(null);
  };
  const undo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    setItems(last);
    setHistory((h) => h.slice(0, -1));
  };
  const add = (type: LayoutType) => {
    pushHistory();
    const base: LayoutItem = { id: newId(), type, x: 16, y: Math.round(H / 2 - 12), w: Math.round(W / 2), h: 24, lines: 1, align: "L" };
    if (type === "text") base.text = "Neuer Text";
    if (type === "line") Object.assign(base, { h: 2, thick: 2, w: W - 32, y: Math.round(H / 2) });
    if (type === "box") Object.assign(base, { x: 4, y: 4, w: W - 8, h: H - 8, thick: 3 });
    if (type === "barcode") Object.assign(base, { h: 50, module: 2, y: Math.round(H / 2 - 30) });
    if (type === "price") Object.assign(base, { h: 70, align: "R", x: W - 16 - 260, w: 260 });
    setItems((xs) => [...xs, base]);
    setSelected(base.id);
  };

  // ---- Ziehen & Größe ändern ----
  const onPointerDown = (e: React.PointerEvent, id: string, mode: Drag["mode"]) => {
    e.stopPropagation();
    e.preventDefault();
    const it = items.find((x) => x.id === id);
    if (!it) return;
    pushHistory();
    setSelected(id);
    drag.current = { id, mode, px: e.clientX, py: e.clientY, orig: { ...it } };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const dg = drag.current;
    if (!dg) return;
    const dx = Math.round((e.clientX - dg.px) / scale);
    const dy = Math.round((e.clientY - dg.py) / scale);
    const o = dg.orig;
    if (dg.mode === "move") {
      const b = bounds(o, data);
      update(dg.id, { x: Math.max(0, Math.min(W - Math.min(b.w, W), o.x + dx)), y: Math.max(0, Math.min(H - Math.min(b.h, H), o.y + dy)) }, false);
    } else if (o.type === "barcode") {
      update(dg.id, { h: Math.max(16, o.h + dy) }, false);
    } else if (o.type === "line") {
      update(dg.id, { w: Math.max(10, Math.min(W - o.x, o.w + dx)) }, false);
    } else if (o.type === "box") {
      update(dg.id, { w: Math.max(10, Math.min(W - o.x, o.w + dx)), h: Math.max(10, Math.min(H - o.y, o.h + dy)) }, false);
    } else {
      update(dg.id, { w: Math.max(16, Math.min(W - o.x, o.w + dx)), h: Math.max(8, Math.round(o.h + dy / o.lines)) }, false);
    }
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  // ---- Tastatur ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
        return;
      }
      if (!sel) return;
      const step = e.shiftKey ? 8 : 1;
      const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (moves[e.key]) {
        e.preventDefault();
        update(sel.id, { x: sel.x + moves[e.key][0], y: sel.y + moves[e.key][1] });
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        remove(sel.id);
      } else if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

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
        const auto = autoLayoutItems({ ...SAMPLE }, { ...format, layout: null });
        setItems(auto);
        setSavedItems(null);
        setHistory([]);
        setSelected(null);
      }
    });
  };

  const usedTypes = new Set(items.map((i) => i.type));
  const addable = LAYOUT_TYPES.filter((t) => !["text", "line", "box"].includes(t.type));
  const num = (v: string) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);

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
          <button type="button" className="btn" onClick={undo} disabled={!history.length} title="Rückgängig (Strg+Z)">
            <Undo2 size={15} /> Rückgängig
          </button>
          <button type="button" className="btn" onClick={() => { pushHistory(); setItems(savedItems ?? initialItems); setSelected(null); }} disabled={!dirty}>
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

      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          {/* Werkzeugleiste */}
          <div className="card flex flex-wrap items-center gap-2 py-3">
            <button type="button" className="btn btn-sm" onClick={() => add("text")}>
              <Type size={14} /> Text
            </button>
            <button type="button" className="btn btn-sm" onClick={() => add("line")}>
              <Minus size={14} /> Linie
            </button>
            <button type="button" className="btn btn-sm" onClick={() => add("box")}>
              <Square size={14} /> Rahmen
            </button>
            <select
              className="input w-auto py-1 text-sm"
              value=""
              onChange={(e) => {
                if (e.target.value) add(e.target.value as LayoutType);
              }}
            >
              <option value="">+ Feld hinzufügen …</option>
              {addable.map((t) => (
                <option key={t.type} value={t.type}>
                  {t.label}
                  {usedTypes.has(t.type) ? " (noch einmal)" : ""}
                </option>
              ))}
            </select>
            <span className="ml-auto flex flex-wrap gap-3 text-xs text-gray-600">
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={sampleOpts.deposit} onChange={(e) => setSampleOpts({ ...sampleOpts, deposit: e.target.checked })} /> Beispiel mit Pfand
              </label>
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={sampleOpts.longName} onChange={(e) => setSampleOpts({ ...sampleOpts, longName: e.target.checked })} /> langer Name
              </label>
            </span>
          </div>

          {/* Arbeitsfläche */}
          <div className="card bg-gray-100">
            <div ref={wrapRef} className="w-full overflow-hidden">
              <div
                className="relative mx-auto bg-white shadow-md ring-1 ring-gray-300 select-none"
                style={{ width: W * scale, height: H * scale, touchAction: "none" }}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerDown={() => setSelected(null)}
              >
                <div className="pointer-events-none absolute inset-0" dangerouslySetInnerHTML={{ __html: html }} />
                {items.map((it) => {
                  const b = bounds(it, data);
                  const active = it.id === selected;
                  const empty = isText(it.type) && !fieldText(it.type, data, editFormat, it.text);
                  return (
                    <div
                      key={it.id}
                      className={`absolute cursor-move ${active ? "outline-2 outline-brand-600" : "outline-1 outline-transparent outline-dashed hover:outline-gray-400"} ${empty ? "bg-amber-100/50" : ""}`}
                      style={{ left: it.x * scale, top: it.y * scale, width: Math.max(6, b.w * scale), height: Math.max(6, b.h * scale), touchAction: "none" }}
                      onPointerDown={(e) => onPointerDown(e, it.id, "move")}
                      title={typeLabel(it.type)}
                    >
                      {active && (
                        <>
                          <span className="pointer-events-none absolute -top-5 left-0 rounded bg-brand-600 px-1.5 text-[10px] whitespace-nowrap text-white">
                            {typeLabel(it.type)}
                          </span>
                          <span
                            className="absolute -right-2 -bottom-2 h-4 w-4 cursor-nwse-resize rounded-sm border-2 border-white bg-brand-600 shadow"
                            onPointerDown={(e) => onPointerDown(e, it.id, "resize")}
                          />
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <p className="mt-3 text-center text-xs text-gray-500">
              Element anklicken und ziehen zum Verschieben, die blaue Ecke ziehen zum Vergrößern/Verkleinern. Pfeiltasten verschieben um 1 Punkt (mit Umschalt um 1 mm), Entf löscht.
            </p>
          </div>
        </div>

        {/* Eigenschaften */}
        <div className="space-y-4">
          <div className="card space-y-3">
            <h2 className="h2">{sel ? typeLabel(sel.type) : "Eigenschaften"}</h2>
            {!sel ? (
              <p className="text-sm text-gray-500">Ein Element auf dem Etikett anklicken, um es zu bearbeiten.</p>
            ) : (
              <>
                {sel.type === "text" && (
                  <div>
                    <label className="label">Text</label>
                    <input className="input" value={sel.text ?? ""} maxLength={120} onChange={(e) => update(sel.id, { text: e.target.value })} />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="label">X ({mm(sel.x)} mm)</label>
                    <input className="input" inputMode="numeric" value={sel.x} onChange={(e) => update(sel.id, { x: num(e.target.value) })} />
                  </div>
                  <div>
                    <label className="label">Y ({mm(sel.y)} mm)</label>
                    <input className="input" inputMode="numeric" value={sel.y} onChange={(e) => update(sel.id, { y: num(e.target.value) })} />
                  </div>
                  {sel.type !== "barcode" && (
                    <div>
                      <label className="label">Breite ({mm(sel.w)} mm)</label>
                      <input className="input" inputMode="numeric" value={sel.w} onChange={(e) => update(sel.id, { w: Math.max(4, num(e.target.value)) })} />
                    </div>
                  )}
                  {sel.type !== "line" && (
                    <div>
                      <label className="label">
                        {isText(sel.type) ? "Schriftgröße" : sel.type === "barcode" ? "Balkenhöhe" : "Höhe"} ({mm(sel.h)} mm)
                      </label>
                      <div className="flex gap-1">
                        <input className="input" inputMode="numeric" value={sel.h} onChange={(e) => update(sel.id, { h: Math.max(4, num(e.target.value)) })} />
                        <button type="button" className="btn shrink-0 px-2" onClick={() => update(sel.id, { h: Math.max(4, sel.h - 2) })} title="kleiner">
                          <Minus size={14} />
                        </button>
                        <button type="button" className="btn shrink-0 px-2" onClick={() => update(sel.id, { h: sel.h + 2 })} title="größer">
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                  )}
                  {isText(sel.type) && (
                    <div>
                      <label className="label">Zeilen</label>
                      <select className="input" value={sel.lines} onChange={(e) => update(sel.id, { lines: Number(e.target.value) })}>
                        {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </div>
                  )}
                  {(sel.type === "line" || sel.type === "box") && (
                    <div>
                      <label className="label">Strichstärke</label>
                      <input className="input" inputMode="numeric" value={sel.thick ?? 2} onChange={(e) => update(sel.id, { thick: Math.max(1, Math.min(20, num(e.target.value))) })} />
                    </div>
                  )}
                  {sel.type === "barcode" && (
                    <div>
                      <label className="label">Strichbreite</label>
                      <select className="input" value={sel.module ?? 2} onChange={(e) => update(sel.id, { module: Number(e.target.value) })}>
                        <option value={1}>schmal (schlecht scanbar)</option>
                        <option value={2}>normal (empfohlen)</option>
                        <option value={3}>breit</option>
                      </select>
                    </div>
                  )}
                </div>
                {isText(sel.type) && (
                  <div>
                    <label className="label">Ausrichtung</label>
                    <div className="inline-flex rounded-md border border-gray-300 p-0.5">
                      {(
                        [
                          ["L", AlignLeft],
                          ["C", AlignCenter],
                          ["R", AlignRight],
                        ] as const
                      ).map(([a, Icon]) => (
                        <button
                          key={a}
                          type="button"
                          className={`rounded px-2.5 py-1 ${sel.align === a ? "bg-slate-900 text-white" : "text-gray-700 hover:bg-gray-100"}`}
                          onClick={() => update(sel.id, { align: a })}
                        >
                          <Icon size={15} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <button type="button" className="btn btn-sm text-red-600" onClick={() => remove(sel.id)}>
                  <Trash2 size={14} /> Element entfernen
                </button>
              </>
            )}
          </div>

          <div className="card space-y-2">
            <h2 className="h2">Elemente</h2>
            <ul className="divide-y divide-gray-100 text-sm">
              {items.map((it) => (
                <li key={it.id}>
                  <button type="button" className={`flex w-full items-center justify-between px-1 py-1.5 text-left hover:bg-gray-50 ${it.id === selected ? "font-semibold text-brand-700" : ""}`} onClick={() => setSelected(it.id)}>
                    <span className="truncate">{it.type === "text" ? `„${it.text}“` : typeLabel(it.type)}</span>
                    <span className="text-xs text-gray-400">{mm(it.x)} / {mm(it.y)} mm</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="card space-y-2">
            <h2 className="h2">Testdruck</h2>
            <p className="text-xs text-gray-500">Druckt das Beispiel mit dem aktuellen, auch ungespeicherten Layout.</p>
            <LabelPrinter items={[{ id: 0, data, copies: 1 }]} formats={[editFormat]} fixedFormatId={format.id} showPreview={false} markAsPrinted={false} />
          </div>
        </div>
      </div>
    </div>
  );
}
