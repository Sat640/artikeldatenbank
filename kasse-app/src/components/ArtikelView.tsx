import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Package, RefreshCw, Search, Star } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { fmtCents, type KasseArticle } from "@shared/kasse";
import { fmtDateTimeDe } from "@shared/kassedruck";
import { useApp } from "../lib/app";
import { datedName, saveTextFile } from "../lib/files";
import { dbStats, exportArticlesCsv, getHotkeys, listArticles, saveHotkeys, type ArticleSort, type Hotkey } from "../lib/store";
import { EmptyState, Kpi, PageHeader, Segmented, useToast } from "../ui/ui";

const PAGE = 100;

export default function ArtikelView() {
  const app = useApp();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<ArticleSort>("name");
  const [desc, setDesc] = useState(false);
  const [vat, setVat] = useState<"alle" | "19" | "7" | "0">("alle");
  const [deposit, setDeposit] = useState(false);
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ rows: KasseArticle[]; total: number }>({ rows: [], total: 0 });
  const [hotkeys, setHotkeys] = useState<Hotkey[]>([]);
  const [stats, setStats] = useState<Awaited<ReturnType<typeof dbStats>> | null>(null);

  const load = useCallback(async () => {
    setData(await listArticles({ q, sort, desc, vat: vat === "alle" ? null : Number(vat), deposit, limit: PAGE, offset: page * PAGE }));
  }, [q, sort, desc, vat, deposit, page]);
  useEffect(() => {
    const t = setTimeout(load, 120);
    return () => clearTimeout(t);
  }, [load, app.dataVersion]);
  useEffect(() => {
    getHotkeys().then(setHotkeys);
    dbStats().then(setStats);
  }, [app.dataVersion]);

  const toggleHotkey = async (a: KasseArticle) => {
    const has = hotkeys.some((h) => h.articleId === a.id);
    const next: Hotkey[] = has ? hotkeys.filter((h) => h.articleId !== a.id) : [...hotkeys, { articleId: a.id, label: "", color: "blau", group: "" }];
    await saveHotkeys(next);
    setHotkeys(next);
    app.bump();
    toast("ok", has ? `„${a.name}“ von den Schnelltasten entfernt.` : `„${a.name}“ als Schnelltaste hinzugefügt.`);
  };

  const th = (key: ArticleSort, label: string, right = false) => (
    <th className={right ? "text-right" : ""}>
      <button
        type="button"
        className={`inline-flex items-center gap-1 uppercase ${sort === key ? "text-slate-900" : ""}`}
        onClick={() => {
          if (sort === key) setDesc((d) => !d);
          else {
            setSort(key);
            setDesc(false);
          }
          setPage(0);
        }}
      >
        {label}
        {sort === key && (desc ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
      </button>
    </th>
  );
  const pages = Math.max(1, Math.ceil(data.total / PAGE));
  const isAdmin = app.user.role === "admin";

  return (
    <div className="h-full overflow-y-auto p-6">
      <PageHeader title="Artikel" subtitle={`Aus der Artikeldatenbank synchronisiert · Stand ${app.settings.lastSync ? fmtDateTimeDe(app.settings.lastSync) : "noch nie"}`}>
        <button
          type="button"
          className="btn"
          onClick={async () => {
            if (await saveTextFile(datedName("kasse-artikel", "csv"), await exportArticlesCsv(), { name: "CSV-Datei", ext: "csv" })) toast("ok", "Export gespeichert.");
          }}
        >
          <Download size={16} /> CSV
        </button>
        <button type="button" className="btn btn-primary" onClick={app.sync} disabled={app.syncing}>
          <RefreshCw size={16} className={app.syncing ? "animate-spin" : ""} /> Jetzt synchronisieren
        </button>
      </PageHeader>

      {stats && (
        <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi icon={Package} label="Artikel" value={stats.articles} />
          <Kpi icon={Star} tone="amber" label="Schnelltasten" value={hotkeys.length} />
          <Kpi icon={Package} tone="green" label="Bons gesamt" value={stats.sales} hint={`${stats.open} offen`} />
          <Kpi icon={Package} tone="gray" label="Z-Berichte" value={stats.z} />
        </div>
      )}

      <div className="card mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-64 flex-1">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400" />
          <input
            className="input pl-9"
            placeholder="Name, Marke oder EAN …"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
            aria-label="Artikel durchsuchen"
          />
        </div>
        <Segmented
          label="MwSt"
          size="sm"
          value={vat}
          onChange={(v) => {
            setVat(v);
            setPage(0);
          }}
          options={[
            { value: "alle", label: "Alle MwSt" },
            { value: "19", label: "19 %" },
            { value: "7", label: "7 %" },
            { value: "0", label: "0 %" },
          ]}
        />
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={deposit} onChange={(e) => setDeposit(e.target.checked)} /> nur mit Pfand
        </label>
      </div>

      <div className="card overflow-hidden p-0 sm:p-0">
        {data.rows.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={Package} title={q ? "Kein Artikel gefunden" : "Noch keine Artikel"} text={q ? undefined : "Unter „Server“ die Verbindung einrichten und synchronisieren."} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  {th("ean", "EAN")}
                  {th("name", "Artikel")}
                  {th("marke", "Marke")}
                  {th("preis", "VK brutto", true)}
                  <th className="text-right">Pfand</th>
                  <th className="text-right">MwSt</th>
                  <th className="text-center">Schnelltaste</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((a) => {
                  const on = hotkeys.some((h) => h.articleId === a.id);
                  return (
                    <tr key={a.id}>
                      <td className="font-mono text-xs text-gray-600">{a.ean ?? "–"}</td>
                      <td className="font-medium text-slate-900">{a.name}</td>
                      <td className="text-gray-600">{a.brand ?? "–"}</td>
                      <td className="text-right font-semibold tabular-nums">{fmtCents(a.price)}</td>
                      <td className="text-right tabular-nums">{a.deposit ? fmtCents(a.deposit) : "–"}</td>
                      <td className="text-right tabular-nums">{a.vatRate} %</td>
                      <td className="text-center">
                        <button
                          type="button"
                          className={`btn btn-ghost btn-sm ${on ? "text-amber-500" : "text-gray-400"}`}
                          onClick={() => toggleHotkey(a)}
                          disabled={!isAdmin}
                          title={isAdmin ? (on ? "Schnelltaste entfernen" : "Als Schnelltaste auf der Kasse anzeigen") : "Nur Administratoren"}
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
          </div>
        )}
        {data.total > PAGE && (
          <div className="flex items-center justify-between border-t border-gray-200 px-4 py-2 text-sm text-gray-600">
            <span>
              {data.total} Artikel · Seite {page + 1} von {pages}
            </span>
            <div className="flex gap-1">
              <button type="button" className="btn btn-sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)} aria-label="Vorherige Seite">
                <ChevronLeft size={14} />
              </button>
              <button type="button" className="btn btn-sm" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Nächste Seite">
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
