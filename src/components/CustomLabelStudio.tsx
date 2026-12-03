"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { FilePlus2, Loader2, Save, Trash2, Wand2 } from "lucide-react";
import { deleteTemplate, saveTemplate } from "@/app/(app)/etiketten/gestalten/actions";
import { SIZE_PRESETS, type LabelFormat, type LayoutItem } from "@/lib/label";
import { barcodeHint, CUSTOM_LABELS, CUSTOM_TYPES, customLabelData, defaultCustomLayout, EMPTY_CONTENT, parsePrice, type CustomContent } from "@/lib/customlabel";
import LabelDesigner from "./LabelDesigner";
import LabelPrinter from "./LabelPrinter";

export type TemplateRow = {
  id: number;
  name: string;
  widthMm: number;
  heightMm: number;
  baseFormatId: string;
  content: CustomContent;
  layout: LayoutItem[];
};

const num = (v: string) => {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

/** Eigene Etiketten gestalten und drucken – unabhängig von den Artikeln. */
export default function CustomLabelStudio({ formats, templates }: { formats: LabelFormat[]; templates: TemplateRow[] }) {
  const [baseId, setBaseId] = useState("klebe");
  const base = formats.find((f) => f.id === baseId) ?? formats[0];
  const [size, setSize] = useState({ w: base.widthMm, h: base.heightMm });
  const [content, setContent] = useState<CustomContent>({ ...EMPTY_CONTENT });
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [copies, setCopies] = useState(1);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [resetKey, setResetKey] = useState(0);

  /** Format für Druck und Vorschau: Druckereinstellungen vom Basisformat, Größe und Layout eigen */
  const format = useMemo<LabelFormat>(
    () => ({ ...base, name: "Etikett", widthMm: size.w, heightMm: size.h, barcode: true, showDate: true, layout: null }),
    [base, size],
  );
  const [items, setItems] = useState<LayoutItem[]>(() => defaultCustomLayout(format));
  const autoItems = useRef<string>(JSON.stringify(items));
  const [sizeChanged, setSizeChanged] = useState(false);

  const data = useMemo(() => customLabelData(content), [content]);
  const printFormat = useMemo(() => ({ ...format, layout: items }), [format, items]);
  const validSize = size.w >= 20 && size.w <= 104 && size.h >= 10 && size.h <= 150;
  const hint = barcodeHint(content.barcode);
  const priceInvalid = content.price.trim() !== "" && parsePrice(content.price) === null;
  const empty = !data.name && data.price === null && !data.basePrice && !data.brand && !data.ean && !items.some((i) => i.type === "text" && i.text);

  const arrange = () => {
    const next = defaultCustomLayout(format);
    setItems(next);
    autoItems.current = JSON.stringify(next);
    setSizeChanged(false);
    setResetKey((k) => k + 1);
  };

  // Größe geändert: unberührtes Layout neu anordnen, sonst nur Hinweis
  const lastSize = useRef(`${size.w}x${size.h}`);
  useEffect(() => {
    const key = `${size.w}x${size.h}`;
    if (key === lastSize.current || !validSize) return;
    lastSize.current = key;
    if (JSON.stringify(items) === autoItems.current) arrange();
    else setSizeChanged(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w, size.h, validSize]);

  const set = <K extends keyof CustomContent>(k: K, v: CustomContent[K]) => setContent((c) => ({ ...c, [k]: v }));
  const preset = SIZE_PRESETS.find((p) => p.w === size.w && p.h === size.h);

  const loadTemplate = (id: number | null) => {
    setMsg(null);
    if (id === null) {
      setTemplateId(null);
      setTemplateName("");
      setContent({ ...EMPTY_CONTENT });
      const f = { ...format, widthMm: base.widthMm, heightMm: base.heightMm };
      setSize({ w: base.widthMm, h: base.heightMm });
      lastSize.current = `${base.widthMm}x${base.heightMm}`;
      const next = defaultCustomLayout(f);
      setItems(next);
      autoItems.current = JSON.stringify(next);
      setSizeChanged(false);
      setResetKey((k) => k + 1);
      return;
    }
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    setTemplateId(t.id);
    setTemplateName(t.name);
    setBaseId(t.baseFormatId);
    setSize({ w: t.widthMm, h: t.heightMm });
    lastSize.current = `${t.widthMm}x${t.heightMm}`;
    setContent(t.content);
    setItems(t.layout);
    autoItems.current = "";
    setSizeChanged(false);
    setResetKey((k) => k + 1);
  };

  const save = (asNew: boolean) => {
    let name = templateName;
    if (asNew || !templateId) {
      const n = prompt("Name der Vorlage:", templateName || content.name || "Neue Vorlage");
      if (!n) return;
      name = n;
    }
    start(async () => {
      const res = await saveTemplate({ id: asNew ? null : templateId, name, widthMm: size.w, heightMm: size.h, baseFormatId: baseId, content, layout: items });
      setMsg({ ok: !res.error, text: res.error ?? res.ok ?? "" });
      if (res.id) {
        setTemplateId(res.id);
        setTemplateName(name);
      }
    });
  };

  const remove = () => {
    if (!templateId || !confirm(`Vorlage „${templateName}“ löschen?`)) return;
    start(async () => {
      const res = await deleteTemplate(templateId);
      if (!res.error) loadTemplate(null); // setzt das Formular zurück (und die Meldung) – Meldung danach setzen
      setMsg({ ok: !res.error, text: res.error ?? res.ok ?? "" });
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h1">Etiketten gestalten</h1>
          <p className="text-sm text-gray-500">Eigene Etiketten mit beliebigem Text, Preis und Barcode, unabhängig von den Artikeln in der Datenbank.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="input w-auto" value={templateId ?? ""} onChange={(e) => loadTemplate(e.target.value ? Number(e.target.value) : null)} aria-label="Vorlage">
            <option value="">{templates.length ? "Vorlage laden …" : "Keine Vorlagen"}</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.widthMm}×{t.heightMm})
              </option>
            ))}
          </select>
          <button type="button" className="btn" onClick={() => loadTemplate(null)} title="Leeres Etikett">
            <FilePlus2 size={15} /> Neu
          </button>
          {templateId && (
            <button type="button" className="btn" onClick={() => save(true)} disabled={pending}>
              Speichern unter …
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={() => save(false)} disabled={pending || !validSize}>
            {pending ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} {templateId ? "Vorlage speichern" : "Als Vorlage speichern"}
          </button>
          {templateId && (
            <button type="button" className="btn btn-ghost text-red-600" onClick={remove} disabled={pending} title="Vorlage löschen">
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>
      {msg && <p className={msg.ok ? "alert-ok" : "alert-err"}>{msg.text}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Größe & Drucker */}
        <div className="card space-y-3">
          <h2 className="h2">Etikett</h2>
          <div className="grid gap-3 sm:grid-cols-[1fr_90px_90px]">
            <div>
              <label className="label">Größe</label>
              <select
                className="input"
                value={preset ? `${preset.w}x${preset.h}` : "custom"}
                onChange={(e) => {
                  if (e.target.value === "custom") return;
                  const [w, h] = e.target.value.split("x").map(Number);
                  setSize({ w, h });
                }}
              >
                {SIZE_PRESETS.map((p) => (
                  <option key={`${p.w}x${p.h}`} value={`${p.w}x${p.h}`}>
                    {p.label}
                  </option>
                ))}
                <option value="custom">Eigene Größe</option>
              </select>
            </div>
            <div>
              <label className="label">Breite mm</label>
              <input className="input" inputMode="decimal" value={size.w} onChange={(e) => setSize((s) => ({ ...s, w: num(e.target.value) }))} />
            </div>
            <div>
              <label className="label">Höhe mm</label>
              <input className="input" inputMode="decimal" value={size.h} onChange={(e) => setSize((s) => ({ ...s, h: num(e.target.value) }))} />
            </div>
          </div>
          {!validSize && <p className="alert-err">Breite 20–104 mm, Höhe 10–150 mm.</p>}
          <div>
            <label className="label">Drucker und Kalibrierung wie</label>
            <select className="input" value={baseId} onChange={(e) => setBaseId(e.target.value)}>
              {formats.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.widthMm}×{f.heightMm} mm, Versatz {f.offsetX}/{f.offsetY})
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-gray-500">Übernimmt Druckermodell, Etikettenart, Dunkelheit, Versatz und den gewählten Drucker dieses Formats.</p>
          </div>
          <button type="button" className="btn btn-sm" onClick={arrange} disabled={!validSize}>
            <Wand2 size={14} /> Automatisch anordnen
          </button>
          {sizeChanged && <p className="alert-warn">Die Größe wurde geändert. Elemente bei Bedarf verschieben oder „Automatisch anordnen“ klicken.</p>}
        </div>

        {/* Inhalt */}
        <div className="card space-y-3">
          <h2 className="h2">Inhalt</h2>
          <div>
            <label className="label">Bezeichnung</label>
            <input className="input" value={content.name} maxLength={120} onChange={(e) => set("name", e.target.value)} placeholder="z. B. Hausgemachte Samosa" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Zeile 2</label>
              <input className="input" value={content.line2} maxLength={120} onChange={(e) => set("line2", e.target.value)} placeholder="z. B. 4 Stück · vegetarisch" />
            </div>
            <div>
              <label className="label">Preis (€)</label>
              <input className="input" inputMode="decimal" value={content.price} maxLength={20} onChange={(e) => set("price", e.target.value)} placeholder="2,99" />
              {priceInvalid && <p className="mt-1 text-xs text-red-600">Bitte eine Zahl eingeben, z. B. 2,99.</p>}
            </div>
            <div>
              <label className="label">Zusatzzeile</label>
              <input className="input" value={content.extra} maxLength={120} onChange={(e) => set("extra", e.target.value)} placeholder="z. B. 1 kg = 11,96 € oder Angebot" />
            </div>
            <div>
              <label className="label">Barcode</label>
              <input className="input font-mono" value={content.barcode} maxLength={30} onChange={(e) => set("barcode", e.target.value)} placeholder="EAN oder eigener Code" />
            </div>
          </div>
          {hint && <p className="alert-warn">{hint}</p>}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={content.showDate} onChange={(e) => set("showDate", e.target.checked)} /> Druckdatum aufs Etikett
          </label>
          <p className="text-xs text-gray-500">Leere Felder werden nicht gedruckt. Weitere Texte, Linien und Rahmen fügst du unten in der Werkzeugleiste hinzu.</p>
        </div>
      </div>

      {validSize && (
        <LabelDesigner
          format={format}
          data={data}
          items={items}
          setItems={setItems}
          allowedTypes={CUSTOM_TYPES}
          typeLabels={CUSTOM_LABELS}
          resetKey={resetKey}
          sidebarExtra={
            <div className="card space-y-3">
              <h2 className="h2">Drucken</h2>
              <div className="flex items-center gap-2">
                <label className="text-sm text-gray-600" htmlFor="cl-copies">
                  Anzahl
                </label>
                <input
                  id="cl-copies"
                  type="number"
                  min={1}
                  max={999}
                  className="input w-24 py-1"
                  value={copies}
                  onChange={(e) => setCopies(Math.max(1, Math.min(999, Number(e.target.value) || 1)))}
                />
              </div>
              {empty ? (
                <p className="text-sm text-gray-500">Zuerst einen Inhalt eingeben.</p>
              ) : (
                <LabelPrinter items={[{ id: 0, data, copies }]} formats={[printFormat]} fixedFormatId={printFormat.id} showPreview={false} markAsPrinted={false} requirePrice={false} />
              )}
            </div>
          }
        />
      )}
    </div>
  );
}
