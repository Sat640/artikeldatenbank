import { BarChart3, Download, Percent, Receipt, RotateCcw, ShoppingBasket, TrendingUp } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { berlinToday, buildStats, centsCsv, dayRange, fmtCents, toCsv, type Stats } from "@shared/kasse";
import { useApp } from "../lib/app";
import { datedName, saveTextFile } from "../lib/files";
import { salesInRange } from "../lib/store";
import { EmptyState, Kpi, PageHeader, Segmented, useToast } from "../ui/ui";

type Range = "heute" | "gestern" | "7" | "30" | "monat" | "eigen";

function shift(day: string, days: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function rangeDays(r: Range, from: string, to: string): [string, string] {
  const t = berlinToday();
  switch (r) {
    case "heute":
      return [t, t];
    case "gestern":
      return [shift(t, -1), shift(t, -1)];
    case "7":
      return [shift(t, -6), t];
    case "30":
      return [shift(t, -29), t];
    case "monat":
      return [`${t.slice(0, 8)}01`, t];
    default:
      return [from || t, to || from || t];
  }
}

/** Säulendiagramm Umsatz je Stunde/Tag – eine Reihe, eine Farbe, Hover zeigt den Wert */
function RevenueChart({ buckets, byHour }: { buckets: Stats["buckets"]; byHour: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(0, ...buckets.map((b) => b.amount));
  const step = max <= 0 ? 1 : Math.pow(10, Math.floor(Math.log10(max)));
  const top = max <= 0 ? 1000 : Math.ceil(max / step) * step;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(top * f));
  const labelEvery = buckets.length > 16 ? Math.ceil(buckets.length / 12) : 1;
  return (
    <div className="relative">
      <div className="flex h-64 gap-3">
        <div className="flex flex-col-reverse justify-between pb-6 text-right text-[11px] text-gray-500 tabular-nums">
          {ticks.map((t) => (
            <span key={t}>{fmtCents(t).replace(",00", "")}</span>
          ))}
        </div>
        <div className="relative flex-1">
          <div className="absolute inset-x-0 top-0 bottom-6 flex flex-col-reverse justify-between">
            {ticks.map((t) => (
              <div key={t} className="border-t border-gray-200" />
            ))}
          </div>
          <div className="absolute inset-x-0 top-0 bottom-6 flex items-end gap-[2px]">
            {buckets.map((b, i) => (
              <div
                key={b.key}
                className="flex h-full flex-1 cursor-default items-end"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                aria-label={`${b.label}${byHour ? " Uhr" : ""}: ${fmtCents(b.amount)}, ${b.count} Bons`}
              >
                <div
                  className={`w-full rounded-t-[4px] transition ${hover === i ? "bg-brand-700" : "bg-brand-500"}`}
                  style={{ height: `${Math.max(0, (b.amount / top) * 100)}%`, minHeight: b.amount > 0 ? 2 : 0 }}
                />
              </div>
            ))}
          </div>
          <div className="absolute inset-x-0 bottom-0 flex gap-[2px] text-[10px] text-gray-500">
            {buckets.map((b, i) => (
              <span key={b.key} className="flex-1 truncate text-center">
                {i % labelEvery === 0 ? b.label : ""}
              </span>
            ))}
          </div>
          {hover !== null && buckets[hover] && (
            <div
              className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs shadow-lg"
              style={{ left: `${((hover + 0.5) / buckets.length) * 100}%`, top: 0 }}
            >
              <div className="font-semibold text-slate-900">
                {buckets[hover].label}
                {byHour ? " Uhr" : ""}
              </div>
              <div className="text-slate-700 tabular-nums">{fmtCents(buckets[hover].amount)}</div>
              <div className="text-gray-500">{buckets[hover].count} Bons</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function StatistikView() {
  const app = useApp();
  const toast = useToast();
  const [range, setRange] = useState<Range>("heute");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [table, setTable] = useState(false);
  const [a, b] = rangeDays(range, from, to);
  const days = useMemo(() => dayRange(a, b), [a, b]);

  useEffect(() => {
    salesInRange(a, b).then((s) => setStats(buildStats(s, days)));
  }, [a, b, days, app.dataVersion]);

  const exportCsv = async () => {
    if (!stats) return;
    const csv = toCsv([
      [days.length === 1 ? "Stunde" : "Tag", "Umsatz", "Bons"],
      ...stats.buckets.map((x) => [x.label, centsCsv(x.amount), x.count]),
      [],
      ["Artikel", "Menge", "Umsatz"],
      ...stats.topArticles.map((x) => [x.name, x.quantity, centsCsv(x.amount)]),
    ]);
    if (await saveTextFile(datedName("kasse-statistik", "csv"), csv, { name: "CSV-Datei", ext: "csv" })) toast("ok", "Export gespeichert.");
  };

  const payTotal = stats ? Math.abs(stats.payments.bar) + Math.abs(stats.payments.karte) : 0;

  return (
    <div className="h-full overflow-y-auto p-6">
      <PageHeader title="Statistik" subtitle={a === b ? new Date(`${a}T12:00:00Z`).toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }) : `${a.split("-").reverse().join(".")} – ${b.split("-").reverse().join(".")}`}>
        <button type="button" className="btn" onClick={exportCsv} disabled={!stats}>
          <Download size={16} /> CSV
        </button>
      </PageHeader>

      <div className="mb-5 flex flex-wrap items-end gap-3">
        <Segmented
          label="Zeitraum"
          value={range}
          onChange={setRange}
          options={[
            { value: "heute", label: "Heute" },
            { value: "gestern", label: "Gestern" },
            { value: "7", label: "7 Tage" },
            { value: "30", label: "30 Tage" },
            { value: "monat", label: "Dieser Monat" },
            { value: "eigen", label: "Eigener Zeitraum" },
          ]}
        />
        {range === "eigen" && (
          <>
            <input type="date" className="input w-auto" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Von" />
            <input type="date" className="input w-auto" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Bis" />
          </>
        )}
      </div>

      {stats && (
        <>
          <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Kpi icon={TrendingUp} label="Umsatz" value={fmtCents(stats.revenue)} hint={`davon Pfand ${fmtCents(stats.deposit)}`} />
            <Kpi icon={Receipt} tone="green" label="Bons" value={stats.sales} />
            <Kpi icon={BarChart3} tone="amber" label="Ø Bon" value={fmtCents(stats.average)} />
            <Kpi icon={ShoppingBasket} tone="gray" label="Artikel" value={stats.items} />
            <Kpi icon={RotateCcw} tone="red" label="Stornos/Retouren" value={fmtCents(stats.refunds.amount)} hint={`${stats.refunds.count} Bons · Rabatte ${fmtCents(stats.discount)}`} />
          </div>

          <div className="card mb-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="h2">Umsatz je {days.length === 1 ? "Stunde" : "Tag"}</h2>
              <Segmented
                label="Ansicht"
                size="sm"
                value={table ? "tabelle" : "diagramm"}
                onChange={(v) => setTable(v === "tabelle")}
                options={[
                  { value: "diagramm", label: "Diagramm" },
                  { value: "tabelle", label: "Tabelle" },
                ]}
              />
            </div>
            {stats.revenue === 0 && stats.sales === 0 ? (
              <EmptyState icon={BarChart3} title="Keine Verkäufe in diesem Zeitraum" />
            ) : table ? (
              <div className="max-h-72 overflow-y-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{days.length === 1 ? "Stunde" : "Tag"}</th>
                      <th className="text-right">Umsatz</th>
                      <th className="text-right">Bons</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.buckets
                      .filter((x) => x.amount !== 0 || x.count)
                      .map((x) => (
                        <tr key={x.key}>
                          <td>
                            {x.label}
                            {days.length === 1 ? " Uhr" : ""}
                          </td>
                          <td className="text-right tabular-nums">{fmtCents(x.amount)}</td>
                          <td className="text-right tabular-nums">{x.count}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <RevenueChart buckets={stats.buckets} byHour={days.length === 1} />
            )}
          </div>

          <div className="grid gap-5 xl:grid-cols-3">
            <div className="card overflow-hidden p-0 sm:p-0 xl:col-span-2">
              <h2 className="h2 border-b border-gray-200 px-4 py-3">Top-10-Artikel</h2>
              {stats.topArticles.length === 0 ? (
                <p className="px-4 py-6 text-sm text-gray-500">Keine Artikel.</p>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Artikel</th>
                      <th className="text-right">Menge</th>
                      <th className="text-right">Umsatz</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.topArticles.map((x, i) => (
                      <tr key={x.name}>
                        <td className="text-gray-500 tabular-nums">{i + 1}</td>
                        <td className="font-medium text-slate-900">{x.name}</td>
                        <td className="text-right tabular-nums">{x.quantity}</td>
                        <td className="text-right tabular-nums">{fmtCents(x.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="space-y-5">
              <div className="card space-y-3">
                <h2 className="h2">Zahlarten</h2>
                {(["bar", "karte"] as const).map((k) => (
                  <div key={k}>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-700">{k === "bar" ? "Bar" : "Karte"}</span>
                      <span className="font-semibold text-slate-900 tabular-nums">{fmtCents(stats.payments[k])}</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100">
                      <div className="h-full rounded-full bg-brand-500" style={{ width: `${payTotal ? (Math.abs(stats.payments[k]) / payTotal) * 100 : 0}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="card space-y-2">
                <h2 className="h2">Je Kassierer</h2>
                {stats.cashiers.length === 0 ? (
                  <p className="text-sm text-gray-500">–</p>
                ) : (
                  stats.cashiers.map((c) => (
                    <div key={c.name} className="flex justify-between text-sm">
                      <span className="text-slate-700">
                        {c.name} <span className="text-gray-500">({c.count})</span>
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">{fmtCents(c.amount)}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="card space-y-2">
                <h2 className="h2 flex items-center gap-2">
                  <Percent size={16} /> MwSt
                </h2>
                {stats.vat.map((v) => (
                  <div key={v.rate} className="flex justify-between text-sm">
                    <span className="text-slate-700">{v.rate} %</span>
                    <span className="text-gray-500 tabular-nums">
                      netto {fmtCents(v.net)} · MwSt <span className="font-semibold text-slate-900">{fmtCents(v.vat)}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
