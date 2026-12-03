import { ArrowDown, ArrowUp, Plus, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { fmtCents, type KasseArticle } from "@shared/kasse";
import { HOTKEY_COLORS, hotkeysWithArticles, saveHotkeys, searchArticles, type Hotkey, type HotkeyColor, type HotkeyWithArticle } from "../lib/store";
import { HOTKEY_CLASS } from "./KasseView";

const COLOR_LABEL: Record<HotkeyColor, string> = { blau: "Blau", gruen: "Grün", gelb: "Gelb", rot: "Rot", lila: "Lila", grau: "Grau", tuerkis: "Türkis", orange: "Orange" };

/** Festlegen, welche Artikel-Buttons auf der Kasse angezeigt werden */
export default function SchnelltastenView({ onChanged }: { onChanged: () => void }) {
  const [list, setList] = useState<HotkeyWithArticle[]>([]);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<KasseArticle[]>([]);

  const load = useCallback(async () => setList(await hotkeysWithArticles()), []);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    const t = setTimeout(() => searchArticles(q).then(setResults), 150);
    return () => clearTimeout(t);
  }, [q]);

  const persist = async (next: HotkeyWithArticle[]) => {
    setList(next);
    await saveHotkeys(next.map(({ articleId, label, color, group }): Hotkey => ({ articleId, label, color, group })));
    onChanged();
  };

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    persist(next);
  };

  return (
    <div className="max-w-3xl space-y-4">
      <p className="text-sm text-gray-600">
        Diese Artikel erscheinen als große Buttons links auf dem Kassenbildschirm – praktisch für Ware ohne Barcode (z. B. Tüten, Obst, Backwaren). Reihenfolge, Beschriftung und Farbe sind frei wählbar.
        Artikel lassen sich auch unter „Datenbank“ mit dem Stern hinzufügen.
      </p>

      <div className="card space-y-3">
        <h2 className="h2">Artikel hinzufügen</h2>
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400" />
          <input className="input pl-9" placeholder="Artikel suchen (Name, Marke oder EAN) …" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Artikel für Schnelltaste suchen" />
        </div>
        {results.length > 0 && (
          <ul className="divide-y divide-gray-100 rounded-md border border-gray-200">
            {results.map((a) => {
              const has = list.some((h) => h.articleId === a.id);
              return (
                <li key={a.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="font-medium">
                      {a.brand && <span className="text-gray-500">{a.brand} </span>}
                      {a.name}
                    </span>
                    <span className="ml-2 text-gray-500 tabular-nums">{fmtCents(a.price)}</span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={has}
                    onClick={() => persist([...list, { articleId: a.id, label: "", color: "blau", group: "", article: a }])}
                  >
                    <Plus size={14} /> {has ? "Schon vorhanden" : "Hinzufügen"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="card space-y-3">
        <h2 className="h2">Schnelltasten auf der Kasse ({list.length})</h2>
        <p className="text-xs text-gray-500">Mit „Gruppe“ werden die Tasten auf der Kasse in Reiter aufgeteilt (z. B. Obst, Backwaren, Getränke).</p>
        <datalist id="hotkey-groups">
          {[...new Set(list.map((h) => h.group).filter(Boolean))].map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
        {list.length === 0 ? (
          <p className="text-sm text-gray-500">Noch keine Schnelltasten.</p>
        ) : (
          <ul className="space-y-2">
            {list.map((h, i) => (
              <li key={`${h.articleId}-${i}`} className="flex flex-wrap items-center gap-2 rounded-md border border-gray-200 p-2">
                <span className={`flex h-12 w-28 shrink-0 items-center rounded-md border px-2 text-xs leading-tight font-semibold ${h.article ? HOTKEY_CLASS[h.color] : "border-gray-200 bg-gray-100 text-gray-400"}`}>
                  <span className="line-clamp-2">{h.label || h.article?.name || "Artikel fehlt"}</span>
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{h.article ? h.article.name : `Artikel Nr. ${h.articleId} ist nicht mehr vorhanden`}</div>
                  <input
                    className="input mt-1 py-1"
                    placeholder="Eigene Beschriftung (optional)"
                    value={h.label}
                    maxLength={40}
                    onChange={(e) => setList((l) => l.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))}
                    onBlur={() => persist(list)}
                    aria-label="Beschriftung"
                  />
                  <input
                    className="input mt-1 py-1"
                    placeholder="Gruppe, z. B. Obst, Getränke (optional)"
                    value={h.group}
                    maxLength={30}
                    list="hotkey-groups"
                    onChange={(e) => setList((l) => l.map((x, k) => (k === i ? { ...x, group: e.target.value } : x)))}
                    onBlur={() => persist(list)}
                    aria-label="Gruppe"
                  />
                </div>
                <div className="flex gap-1" role="radiogroup" aria-label="Farbe">
                  {HOTKEY_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={h.color === c}
                      title={COLOR_LABEL[c]}
                      aria-label={COLOR_LABEL[c]}
                      onClick={() => persist(list.map((x, k) => (k === i ? { ...x, color: c } : x)))}
                      className={`h-7 w-7 rounded-full border-2 ${HOTKEY_CLASS[c]} ${h.color === c ? "ring-2 ring-slate-900 ring-offset-1" : ""}`}
                    />
                  ))}
                </div>
                <div className="flex gap-1">
                  <button type="button" className="btn btn-sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Nach oben">
                    <ArrowUp size={14} />
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="Nach unten">
                    <ArrowDown size={14} />
                  </button>
                  <button type="button" className="btn btn-sm text-red-600" onClick={() => persist(list.filter((_, k) => k !== i))} aria-label="Schnelltaste entfernen">
                    <Trash2 size={14} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
