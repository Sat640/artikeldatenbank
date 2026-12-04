import { ArrowDown, ArrowUp, Check, Lock, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { REGISTERS, buildZSummary, type Receipt, type SaleLine, type ZSale } from "@shared/kasse";
import {
  BLOCK_DEFS,
  DEFAULT_LAYOUTS,
  printDocument,
  receiptHtml,
  zReportHtml,
  type BlockAlign,
  type BlockSize,
  type LayoutBlock,
  type LayoutKind,
  type ShopInfo,
} from "@shared/kassedruck";
import { useApp } from "../lib/app";
import { printReceipt, printZ } from "../lib/print";
import BonPreview from "./BonPreview";

// ---------------------------------------------------------------- Beispieldaten für die Vorschau

const L = (name: string, quantity: number, unitPrice: number, deposit: number, vatRate: number, id: number): SaleLine => ({
  articleId: id,
  ean: null,
  name,
  quantity,
  unitPrice,
  deposit,
  vatRate,
});
const SAMPLE_LINES = [L("Cola 0,5 l", 2, 129, 25, 19, 1), L("Basmati Reis 1 kg", 1, 399, 0, 7, 2), L("Tragetasche", 1, 10, 0, 0, 3)];
export const SAMPLE_RECEIPT: Receipt = {
  no: 123,
  createdAt: new Date().toISOString(),
  cashier: "Anna",
  payment: "bar",
  given: 1000,
  change: 1000 - (2 * 154 + 399 + 10),
  lines: SAMPLE_LINES,
  zReportNo: null,
};
/** Beispiel für den kompakten Bon der Augenbrauen-Kasse */
export const SAMPLE_SERVICE_RECEIPT: Receipt = {
  no: 7,
  register: REGISTERS.augenbrauen,
  createdAt: new Date().toISOString(),
  cashier: "Anna",
  payment: "bar",
  given: 2000,
  change: 2000 - 1500,
  lines: [L("Augenbrauen zupfen", 1, 1200, 0, 19, 0), L("Augenbrauen färben", 1, 300, 0, 19, 0)].map((l) => ({ ...l, articleId: null })),
  zReportNo: null,
};
const SAMPLE_SALES: ZSale[] = [
  { id: 121, createdAt: new Date().toISOString(), cashier: "Anna", payment: "bar", lines: SAMPLE_LINES },
  { id: 122, createdAt: new Date().toISOString(), cashier: "Ben", payment: "karte", lines: [L("Mangosaft 1 l", 2, 249, 15, 19, 4)] },
];

const ALIGN_LABEL: Record<BlockAlign, string> = { links: "Links", mitte: "Mitte", rechts: "Rechts" };
const SIZE_LABEL: Record<BlockSize, string> = { klein: "Klein", normal: "Normal", gross: "Groß" };

function Segmented<T extends string>({ value, options, labels, onChange, name }: { value: T; options: T[]; labels: Record<T, string>; onChange: (v: T) => void; name: string }) {
  return (
    <div className="inline-flex overflow-hidden rounded-md border border-gray-300" role="radiogroup" aria-label={name}>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          onClick={() => onChange(o)}
          className={`px-3 py-1 text-sm ${value === o ? "bg-slate-900 text-white" : "bg-white text-slate-700 hover:bg-gray-50"}`}
        >
          {labels[o]}
        </button>
      ))}
    </div>
  );
}

let idCounter = 0;
const newId = (type: string) => `${type}-${Date.now().toString(36)}-${(idCounter++).toString(36)}`;

/** Aufbau von Bon bzw. Z-Bericht bearbeiten: Bausteine von oben nach unten verschieben, löschen, hinzufügen, ändern */
export default function LayoutEditor({
  kind,
  layout,
  shop,
  onSave,
  defaults,
  sample = SAMPLE_RECEIPT,
}: {
  kind: LayoutKind;
  layout: LayoutBlock[];
  shop: ShopInfo;
  onSave: (layout: LayoutBlock[]) => Promise<void>;
  defaults?: LayoutBlock[]; // Standard für „Standard“-Knopf (sonst je Art)
  sample?: Receipt; // Beispielbon für die Vorschau
}) {
  const defs = BLOCK_DEFS[kind];
  const [blocks, setBlocks] = useState<LayoutBlock[]>(layout);
  const [open, setOpen] = useState<string | null>(null);
  const [addType, setAddType] = useState("text");
  const [saved, setSaved] = useState<"ok" | "pending" | null>(null);
  const dirty = useRef(false);

  // automatisch speichern (kurz verzögert, damit beim Tippen nicht jede Taste gespeichert wird)
  useEffect(() => {
    if (!dirty.current) return;
    setSaved("pending");
    const t = setTimeout(async () => {
      await onSave(blocks);
      dirty.current = false;
      setSaved("ok");
    }, 400);
    return () => clearTimeout(t);
  }, [blocks, onSave]);

  const change = (next: LayoutBlock[]) => {
    dirty.current = true;
    setBlocks(next);
  };
  const update = (id: string, patch: Partial<LayoutBlock>) => change(blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    change(next);
  };
  const add = () => {
    const def = defs[addType];
    const blk: LayoutBlock = { id: newId(addType), type: addType };
    if (def.textField === "text") blk.text = def.defaultText ?? "";
    // unter dem gerade geöffneten Baustein einfügen, sonst ans Ende
    const at = open ? blocks.findIndex((b) => b.id === open) + 1 : blocks.length;
    const next = [...blocks];
    next.splice(at > 0 ? at : blocks.length, 0, blk);
    change(next);
    setOpen(def.textField || def.style ? blk.id : null);
  };

  const app = useApp();
  const zSample = useMemo(
    () =>
      buildZSummary(SAMPLE_SALES, {
        zNo: 5,
        createdAt: new Date().toISOString(),
        createdBy: "Anna",
        periodFrom: new Date(Date.now() - 8 * 3600_000).toISOString(),
        periodTo: new Date().toISOString(),
        cash: { opening: 10000, deposits: 0, withdrawals: 2000, counted: 8930 },
      }),
    [],
  );
  const doc = useMemo(
    () => (kind === "bon" ? printDocument("Bon-Vorschau", receiptHtml(sample, shop, blocks)) : printDocument("Z-Bericht-Vorschau", zReportHtml(zSample, shop, blocks))),
    [kind, blocks, shop, zSample, sample],
  );
  // Probedruck mit dem gerade bearbeiteten Layout (Bondrucker bzw. Druckdialog laut Einstellungen)
  const testPrint = () => {
    const s = { ...app.settings, shop };
    void (kind === "bon" ? printReceipt(sample, { ...s, receiptLayout: blocks, serviceLayout: blocks }, 1) : printZ(zSample, { ...s, zLayout: blocks }));
  };

  const addable = Object.entries(defs).filter(([, d]) => !d.locked);

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0 space-y-3">
        <p className="text-sm text-gray-600">
          Der {kind === "bon" ? "Bon" : "Z-Bericht"} wird von oben nach unten aus diesen Bausteinen aufgebaut. Mit den Pfeilen verschieben, mit dem Stift bearbeiten, mit dem
          Papierkorb löschen. Änderungen werden sofort gespeichert und gelten für alle neuen Ausdrucke.
        </p>

        <div className="card flex flex-wrap items-end gap-2">
          <div className="min-w-56 flex-1">
            <label className="label" htmlFor={`add-${kind}`}>Baustein hinzufügen</label>
            <select id={`add-${kind}`} className="input" value={addType} onChange={(e) => setAddType(e.target.value)}>
              {addable.map(([type, d]) => (
                <option key={type} value={type}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
          <button type="button" className="btn btn-primary" onClick={add}>
            <Plus size={16} /> Hinzufügen
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (confirm("Standard-Layout wiederherstellen? Eigene Änderungen gehen verloren.")) {
                change((defaults ?? DEFAULT_LAYOUTS[kind]).map((b) => ({ ...b })));
                setOpen(null);
              }
            }}
          >
            <RotateCcw size={16} /> Standard
          </button>
          <span className="ml-auto self-center text-xs text-gray-500" role="status">
            {saved === "pending" ? "Speichert …" : saved === "ok" ? "Gespeichert" : ""}
          </span>
        </div>

        <ol className="space-y-1.5" data-testid={`layout-${kind}`}>
          {blocks.map((blk, i) => {
            const def = defs[blk.type];
            const editable = !def.locked && (def.textField || def.style);
            const isOpen = open === blk.id;
            const preview = def.textField === "text" ? blk.text?.split("\n")[0] || "(leer)" : def.textField === "titel" ? blk.text || def.defaultText : def.hint;
            return (
              <li key={blk.id} className={`rounded-md border bg-white ${isOpen ? "border-brand-500 ring-2 ring-brand-100" : "border-gray-200"}`}>
                <div className="flex items-center gap-2 px-3 py-2">
                  <span className="w-6 text-right text-xs text-gray-400 tabular-nums">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-sm font-semibold">
                      {def.locked && <Lock size={13} className="text-gray-400" />}
                      {def.label}
                    </div>
                    <div className="truncate text-xs text-gray-500">{preview}</div>
                  </div>
                  <button type="button" className="btn btn-sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`${def.label} nach oben`}>
                    <ArrowUp size={14} />
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => move(i, 1)} disabled={i === blocks.length - 1} aria-label={`${def.label} nach unten`}>
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${isOpen ? "btn-primary" : ""}`}
                    onClick={() => setOpen(isOpen ? null : blk.id)}
                    disabled={!editable}
                    aria-label={`${def.label} bearbeiten`}
                    title={editable ? "Bearbeiten" : "Dieser Baustein hat keine Einstellungen"}
                  >
                    {isOpen ? <Check size={14} /> : <Pencil size={14} />}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm text-red-600"
                    onClick={() => {
                      change(blocks.filter((b) => b.id !== blk.id));
                      if (isOpen) setOpen(null);
                    }}
                    disabled={def.locked}
                    aria-label={`${def.label} löschen`}
                    title={def.locked ? "Pflichtbaustein" : "Löschen"}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                {isOpen && editable && (
                  <div className="space-y-3 border-t border-gray-100 px-3 py-3 pl-11">
                    {def.textField === "text" && (
                      <div>
                        <label className="label" htmlFor={`txt-${blk.id}`}>Text (mehrere Zeilen möglich)</label>
                        <textarea
                          id={`txt-${blk.id}`}
                          className="input min-h-20 font-mono"
                          value={blk.text ?? ""}
                          maxLength={500}
                          onChange={(e) => update(blk.id, { text: e.target.value })}
                        />
                      </div>
                    )}
                    {def.textField === "titel" && (
                      <div>
                        <label className="label" htmlFor={`txt-${blk.id}`}>Überschrift</label>
                        <input
                          id={`txt-${blk.id}`}
                          className="input"
                          value={blk.text ?? ""}
                          placeholder={def.defaultText}
                          maxLength={60}
                          onChange={(e) => update(blk.id, { text: e.target.value })}
                        />
                      </div>
                    )}
                    {def.style && (
                      <div className="flex flex-wrap items-center gap-4">
                        <Segmented
                          name="Ausrichtung"
                          value={blk.align ?? (blk.type === "laden" ? "mitte" : "links")}
                          options={["links", "mitte", "rechts"]}
                          labels={ALIGN_LABEL}
                          onChange={(v) => update(blk.id, { align: v })}
                        />
                        <Segmented
                          name="Schriftgröße"
                          value={blk.size ?? (blk.type === "laden" ? "gross" : "normal")}
                          options={["klein", "normal", "gross"]}
                          labels={SIZE_LABEL}
                          onChange={(v) => update(blk.id, { size: v })}
                        />
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={blk.bold ?? blk.type === "laden"}
                            onChange={(e) => update(blk.id, { bold: e.target.checked })}
                          />
                          Fett
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      <div className="xl:sticky xl:top-0 xl:self-start">
        <div className="label mb-2 text-center">Vorschau (Beispieldaten)</div>
        <BonPreview doc={doc} title={kind === "bon" ? "Bon-Vorschau" : "Z-Bericht-Vorschau"} printLabel="Probedruck" onPrint={testPrint} />
      </div>
    </div>
  );
}
