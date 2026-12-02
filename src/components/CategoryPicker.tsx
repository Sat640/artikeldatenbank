"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Check, ChevronDown, Plus, Search, X } from "lucide-react";
import { quickCreateCategory } from "@/app/(app)/stammdaten/actions";
import { VAT_RATES } from "@/lib/calc";

export type CategoryOpt = {
  id?: number;
  name: string;
  defaultVatRate: number | null;
  defaultMarginPercent: string | null;
};

const fmtMargin = (m: string | null) =>
  m === null ? null : `${Number(m).toLocaleString("de-DE")} %`;

/** Fenster mit allen Warengruppen: suchen, auswählen oder neu anlegen. */
export default function CategoryPicker({
  categories,
  value,
  onSelect,
  onCreated,
  onClose,
}: {
  categories: CategoryOpt[];
  value: string;
  onSelect: (c: CategoryOpt) => void;
  onCreated: (c: CategoryOpt) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [newName, setNewName] = useState("");
  const [newVat, setNewVat] = useState("7");
  const [newMargin, setNewMargin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(categories.length === 0);
  const [pending, start] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (categories.length > 5) searchRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, categories.length]);

  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return categories.filter((c) => !n || c.name.toLowerCase().includes(n));
  }, [categories, q]);

  const create = () => {
    setError(null);
    const name = (newName || q).trim();
    start(async () => {
      const res = await quickCreateCategory({
        name,
        defaultVatRate: newVat === "" ? null : Number(newVat),
        defaultMarginPercent: newMargin,
      });
      if (res.error) setError(res.error);
      else if (res.category) {
        onCreated(res.category);
        onSelect(res.category);
      }
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[8vh]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[84vh] w-full max-w-lg flex-col rounded-md bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <h2 className="h2">Warengruppe wählen</h2>
          <button
            type="button"
            className="rounded p-1 text-gray-500 hover:bg-gray-100"
            onClick={onClose}
            aria-label="Schließen"
          >
            <X size={18} />
          </button>
        </div>
        <div className="border-b border-gray-100 p-3">
          <div className="relative">
            <Search
              size={15}
              className="absolute top-1/2 left-3 -translate-y-1/2 text-gray-400"
            />
            <input
              ref={searchRef}
              className="input pl-9"
              placeholder="Warengruppe suchen …"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </div>
        <ul className="min-h-24 flex-1 overflow-y-auto">
          {list.map((c) => {
            const active = c.name.toLowerCase() === value.trim().toLowerCase();
            return (
              <li key={c.name}>
                <button
                  type="button"
                  className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-gray-50 ${active ? "bg-brand-50" : ""}`}
                  onClick={() => onSelect(c)}
                >
                  <span className="font-medium">{c.name}</span>
                  <span className="flex items-center gap-3 text-xs text-gray-500">
                    {c.defaultVatRate !== null && (
                      <span>MwSt {c.defaultVatRate} %</span>
                    )}
                    {fmtMargin(c.defaultMarginPercent) && (
                      <span>Marge {fmtMargin(c.defaultMarginPercent)}</span>
                    )}
                    {active && <Check size={15} className="text-brand-600" />}
                  </span>
                </button>
              </li>
            );
          })}
          {list.length === 0 && (
            <li className="px-4 py-6 text-center text-sm text-gray-500">
              {categories.length === 0 ? (
                <>
                  Noch keine Warengruppen angelegt.{" "}
                  <Link
                    href="/stammdaten/warengruppen"
                    className="text-brand-600 underline"
                  >
                    Warengruppen verwalten
                  </Link>
                </>
              ) : (
                "Keine Warengruppe gefunden."
              )}
            </li>
          )}
        </ul>
        <div className="space-y-2 border-t border-gray-200 bg-gray-50 p-3">
          <button
            type="button"
            className="flex w-full items-center justify-between text-xs font-semibold tracking-wide text-gray-600 uppercase"
            onClick={() => setShowNew((x) => !x)}
          >
            Neue Warengruppe anlegen
            <ChevronDown
              size={15}
              className={`transition ${showNew ? "rotate-180" : ""}`}
            />
          </button>
          {showNew && (
            <>
              <div className="grid grid-cols-[1fr_90px_110px] gap-2">
                <input
                  className="input"
                  placeholder={q || "Name, z. B. Molkereiprodukte"}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
                <select
                  className="input"
                  value={newVat}
                  onChange={(e) => setNewVat(e.target.value)}
                  title="Standard-MwSt"
                >
                  <option value="">MwSt –</option>
                  {VAT_RATES.map((r) => (
                    <option key={r} value={r}>
                      {r} %
                    </option>
                  ))}
                </select>
                <input
                  className="input"
                  placeholder="Marge %"
                  inputMode="decimal"
                  value={newMargin}
                  onChange={(e) => setNewMargin(e.target.value)}
                  title="Standard-Marge auf den EK"
                />
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={create}
                  disabled={pending || !(newName || q).trim()}
                >
                  <Plus size={14} /> Anlegen und auswählen
                </button>
                {error && <span className="text-sm text-red-600">{error}</span>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
