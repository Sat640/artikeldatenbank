"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { labelDataFor, type ArticleForLabel } from "@/lib/labeldata";
import type { LabelFormat } from "@/lib/label";
import { fmtEur } from "@/lib/format";
import { toNum } from "@/lib/calc";
import LabelPrinter, { FormatSwitch, LabelPreview, useFormatChoice } from "./LabelPrinter";
import ScanInput from "./ScanInput";

type Row = ArticleForLabel & { selected: boolean; copies: number; reason?: string };

export default function LabelBatch({
  initial,
  formats,
  dateStr,
}: {
  initial: (ArticleForLabel & { reason?: string; selected?: boolean })[];
  formats: LabelFormat[];
  dateStr: string;
}) {
  const [rows, setRows] = useState<Row[]>(initial.map((a) => ({ ...a, selected: a.selected ?? true, copies: 1 })));
  const [format, chooseFormat] = useFormatChoice(formats);
  const [msg, setMsg] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<number | null>(initial[0]?.id ?? null);

  const update = (id: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const addByEan = async (code: string) => {
    setMsg(null);
    const existing = rows.find((r) => r.ean === code);
    if (existing) {
      update(existing.id, { selected: true, copies: existing.copies + (existing.selected ? 1 : 0) });
      setPreviewId(existing.id);
      return;
    }
    const res = await fetch(`/api/etikett/${encodeURIComponent(code)}`);
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error ?? "Nicht gefunden");
      return;
    }
    setRows((rs) => [{ ...data.article, selected: true, copies: 1, reason: "gescannt" }, ...rs]);
    setPreviewId(data.article.id);
  };

  const items = useMemo(
    () => rows.filter((r) => r.selected).map((r) => ({ id: r.id, data: labelDataFor(r, dateStr), copies: r.copies })),
    [rows, dateStr],
  );
  const preview = rows.find((r) => r.id === previewId);
  const allSelected = rows.length > 0 && rows.every((r) => r.selected);

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        <div className="card">
          <h2 className="h2 mb-2">Artikel hinzufügen</h2>
          <ScanInput onScan={addByEan} placeholder="EAN scannen, um Artikel zur Liste hinzuzufügen" />
          {msg && <p className="mt-2 text-sm text-red-600">{msg}</p>}
        </div>

        <div className="card overflow-x-auto p-0 sm:p-0">
          <table className="table">
            <thead>
              <tr>
                <th className="w-8">
                  <input type="checkbox" checked={allSelected} onChange={(e) => setRows((rs) => rs.map((r) => ({ ...r, selected: e.target.checked })))} aria-label="Alle auswählen" />
                </th>
                <th>Artikel</th>
                <th className="text-right">VK</th>
                <th className="w-24">Anzahl</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={previewId === r.id ? "bg-brand-50" : ""}>
                  <td><input type="checkbox" checked={r.selected} onChange={(e) => update(r.id, { selected: e.target.checked })} /></td>
                  <td>
                    <button type="button" className="text-left font-medium hover:text-brand-600" onClick={() => setPreviewId(r.id)}>{r.name}</button>
                    <div className="text-xs text-gray-500">{[r.brandName, r.ean, r.reason].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td className="text-right whitespace-nowrap">{toNum(r.salePriceGross) === null ? <span className="text-amber-600">kein Preis</span> : fmtEur(toNum(r.salePriceGross))}</td>
                  <td>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      className="input py-1"
                      value={r.copies}
                      onChange={(e) => update(r.id, { copies: Math.max(1, Math.min(999, Number(e.target.value) || 1)) })}
                    />
                  </td>
                  <td className="text-right">
                    <Link href={`/artikel/${r.id}`} className="text-xs text-gray-500 hover:underline">öffnen</Link>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={5} className="py-10 text-center text-gray-500">Keine offenen Etiketten. Scanne Artikel, um sie hinzuzufügen.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <div className="card">
          <h2 className="h2 mb-3">Vorschau</h2>
          <div className="mb-3">
            <FormatSwitch formats={formats} value={format.id} onChange={chooseFormat} />
          </div>
          {preview ? <LabelPreview data={labelDataFor(preview, dateStr)} format={format} scale={0.5} /> : <p className="text-sm text-gray-500">–</p>}
        </div>
        <div className="card">
          <h2 className="h2 mb-3">Drucken</h2>
          <LabelPrinter items={items} formats={formats} fixedFormatId={format.id} showPreview={false} />
          <p className="mt-3 text-xs text-gray-500">Nach dem Drucken werden die Artikel als „gedruckt“ markiert und verschwinden aus der Liste der offenen Etiketten.</p>
        </div>
      </div>
    </div>
  );
}
