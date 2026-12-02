import { Search, Star } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { fmtCents, type KasseArticle } from "@shared/kasse";
import { dbStats, getHotkeys, listArticles, saveHotkeys, type Hotkey } from "../lib/store";

/** Lokale Datenbank: synchronisierte Artikel und Kennzahlen */
export default function DatenbankView({ storage, dataVersion, onHotkeysChanged }: { storage: string; dataVersion: number; onHotkeysChanged: () => void }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<KasseArticle[]>([]);
  const [stats, setStats] = useState<{ articles: number; sales: number; open: number; z: number } | null>(null);
  const [hotkeys, setHotkeys] = useState<Hotkey[]>([]);

  const loadStats = useCallback(async () => {
    const [s, h] = await Promise.all([dbStats(), getHotkeys()]);
    setStats(s);
    setHotkeys(h);
  }, []);
  useEffect(() => {
    loadStats();
  }, [loadStats, dataVersion]);
  useEffect(() => {
    const t = setTimeout(() => listArticles(q, 500).then(setRows), 150);
    return () => clearTimeout(t);
  }, [q, dataVersion]);

  const toggleHotkey = async (a: KasseArticle) => {
    const has = hotkeys.some((h) => h.articleId === a.id);
    const next: Hotkey[] = has ? hotkeys.filter((h) => h.articleId !== a.id) : [...hotkeys, { articleId: a.id, label: "", color: "blau" }];
    await saveHotkeys(next);
    setHotkeys(next);
    onHotkeysChanged();
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          ["Artikel", stats?.articles],
          ["Bons gesamt", stats?.sales],
          ["Bons offen", stats?.open],
          ["Z-Berichte", stats?.z],
        ].map(([label, n]) => (
          <div key={label as string} className="card">
            <div className="label">{label}</div>
            <div className="text-3xl font-semibold tabular-nums">{n ?? "–"}</div>
          </div>
        ))}
      </div>
      <p className="text-xs text-gray-500">Speicherort: {storage}</p>

      <div className="card space-y-3 p-0 sm:p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-gray-200 px-4 py-3">
          <h2 className="h2">Artikel (aus der Artikeldatenbank)</h2>
          <div className="relative ml-auto w-72">
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400" />
            <input className="input pl-9" placeholder="Name, Marke oder EAN …" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Artikel durchsuchen" />
          </div>
        </div>
        {rows.length === 0 ? (
          <p className="px-4 pb-6 text-center text-sm text-gray-500">{q ? "Kein Artikel gefunden." : "Noch keine Artikel. Bitte unter „Server“ synchronisieren."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>EAN</th>
                  <th>Artikel</th>
                  <th className="text-right">VK brutto</th>
                  <th className="text-right">Pfand</th>
                  <th className="text-right">MwSt</th>
                  <th className="text-center">Schnelltaste</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const on = hotkeys.some((h) => h.articleId === a.id);
                  return (
                    <tr key={a.id}>
                      <td className="font-mono text-xs">{a.ean ?? "–"}</td>
                      <td>
                        {a.brand && <span className="text-gray-500">{a.brand} </span>}
                        {a.name}
                      </td>
                      <td className="text-right tabular-nums">{fmtCents(a.price)}</td>
                      <td className="text-right tabular-nums">{a.deposit ? fmtCents(a.deposit) : "–"}</td>
                      <td className="text-right tabular-nums">{a.vatRate} %</td>
                      <td className="text-center">
                        <button
                          type="button"
                          className={`btn btn-ghost btn-sm ${on ? "text-amber-500" : "text-gray-400"}`}
                          onClick={() => toggleHotkey(a)}
                          title={on ? "Schnelltaste entfernen" : "Als Schnelltaste auf der Kasse anzeigen"}
                          aria-label={on ? `Schnelltaste ${a.name} entfernen` : `${a.name} als Schnelltaste`}
                        >
                          <Star size={16} fill={on ? "currentColor" : "none"} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rows.length >= 500 && <p className="px-4 py-3 text-xs text-gray-500">Es werden höchstens 500 Artikel angezeigt. Bitte die Suche nutzen.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
