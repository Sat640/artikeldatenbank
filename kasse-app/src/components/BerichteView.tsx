import { Calculator, Download, Eye, FileCheck2, FileChartColumn, Printer, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { centsInputText, fmtCents, parseEuro, parseZSummary, type ZSummary } from "@shared/kasse";
import { fmtDateTimeDe } from "@shared/kassedruck";
import { useApp } from "../lib/app";
import { datedName, saveTextFile } from "../lib/files";
import { printZ, zDoc } from "../lib/print";
import { sichern } from "../lib/datensicherung";
import { addCashMovement, createZReport, deleteZReport, exportZCsv, getZReport, listZReports, xPreview, type ZRow } from "../lib/store";
import { EmptyState, Kpi, Modal, PageHeader, Segmented, useToast } from "../ui/ui";
import BonPreview from "./BonPreview";

const DENOMS = [50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1];

/** Kassensturz: Bargeld zählen (nach Scheinen/Münzen oder als Betrag) */
export function CountDialog({ expected, onDone, onClose, confirmLabel }: { expected: number; onDone: (counted: number) => void; onClose: () => void; confirmLabel: string }) {
  const [mode, setMode] = useState<"stueck" | "betrag">("stueck");
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [text, setText] = useState("");
  const total = mode === "stueck" ? DENOMS.reduce((a, d) => a + d * (Number(counts[d]) || 0), 0) : (parseEuro(text) ?? 0);
  const diff = total - expected;
  return (
    <Modal
      title="Kassensturz – Bargeld zählen"
      icon={Calculator}
      onClose={onClose}
      width="max-w-2xl"
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onDone(total)}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented
          label="Zählart"
          value={mode}
          onChange={setMode}
          options={[
            { value: "stueck", label: "Scheine & Münzen zählen" },
            { value: "betrag", label: "Betrag eingeben" },
          ]}
        />
        {mode === "stueck" ? (
          <div className="grid grid-cols-3 gap-x-4 gap-y-2 sm:grid-cols-5">
            {DENOMS.map((d) => (
              <label key={d} className="text-sm">
                <span className="mb-0.5 block text-xs font-semibold text-gray-500">{d >= 100 ? `${d / 100} €` : `${d} ct`}</span>
                <input
                  className="input py-1.5 text-right tabular-nums"
                  inputMode="numeric"
                  value={counts[d] ?? ""}
                  placeholder="0"
                  aria-label={`Anzahl ${d >= 100 ? `${d / 100} Euro` : `${d} Cent`}`}
                  onChange={(e) => setCounts((c) => ({ ...c, [d]: e.target.value.replace(/\D/g, "").slice(0, 5) }))}
                />
              </label>
            ))}
          </div>
        ) : (
          <input className="input py-3 text-right text-2xl tabular-nums" inputMode="decimal" autoFocus aria-label="Gezählter Betrag" value={text} onChange={(e) => setText(centsInputText(e.target.value))} placeholder="0,00" />
        )}
        <div className="grid grid-cols-3 gap-3 rounded-xl bg-gray-50 p-4">
          <div>
            <div className="text-xs text-gray-500">Soll</div>
            <div className="text-lg font-semibold tabular-nums">{fmtCents(expected)}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Gezählt</div>
            <div className="text-lg font-semibold tabular-nums">{fmtCents(total)}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Differenz</div>
            <div className={`text-lg font-semibold tabular-nums ${diff === 0 ? "text-green-600" : "text-red-600"}`}>{fmtCents(diff)}</div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export default function BerichteView({ openId }: { openId: number | null }) {
  const app = useApp();
  const toast = useToast();
  const s = app.settings;
  const [x, setX] = useState<ZSummary | null>(null);
  const [reports, setReports] = useState<ZRow[]>([]);
  const [detail, setDetail] = useState<{ id: number; z: ZSummary | null } | null>(null);
  const [counting, setCounting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState<number | null>(null);
  const [lockAfterOpening, setLockAfterOpening] = useState(false);

  const load = useCallback(async () => {
    const [xp, list] = await Promise.all([xPreview(app.user.name), listZReports()]);
    setX(xp);
    setReports(list);
  }, [app.user.name]);

  useEffect(() => {
    load();
  }, [load, app.dataVersion]);
  useEffect(() => {
    if (openId) getZReport(openId).then((z) => setDetail({ id: openId, z }));
  }, [openId]);

  const create = async (counted: number | null) => {
    setCounting(false);
    setBusy(true);
    try {
      const r = await createZReport(app.user.name, counted);
      if ("error" in r) toast("err", r.error);
      else {
        toast("ok", `Z-Bericht Nr. ${r.id} erstellt.`);
        const z = await getZReport(r.id);
        setDetail({ id: r.id, z });
        if (z && s.printMode !== "nie") printZ(z, s);
        // Datensicherung im Programmordner (Datenbank, alle Z-Berichte, Bons)
        try {
          const dir = await sichern(s, r.id);
          if (dir) toast("ok", `Datensicherung gespeichert: ${dir}`);
        } catch (e) {
          toast("err", `Datensicherung fehlgeschlagen: ${String(e)}`);
        }
        app.bump();
        // Tagesabschluss fertig: Kasse sperren (vorher ggf. noch das Wechselgeld für morgen buchen)
        if (s.askOpening) {
          setLockAfterOpening(true);
          setOpening(0);
        } else app.lock();
      }
    } finally {
      setBusy(false);
      load();
    }
  };

  const nothingOpen = !x || (x.receiptCount === 0 && !x.cash?.opening && !x.cash?.deposits && !x.cash?.withdrawals);

  return (
    <div className="flex h-full">
      <div className="min-w-0 flex-1 overflow-y-auto p-6">
        <PageHeader title="Berichte" subtitle="X-Bericht (Zwischenstand) und Z-Bericht (Tagesabschluss) für den ganzen Standort – Verkauf und Augenbrauen zusammen">
          <button
            type="button"
            className="btn"
            onClick={async () => {
              if (await saveTextFile(datedName("kasse-z-berichte", "csv"), await exportZCsv(), { name: "CSV-Datei", ext: "csv" })) toast("ok", "Export gespeichert.");
            }}
          >
            <Download size={16} /> Z-Berichte als CSV
          </button>
        </PageHeader>

        {x && (
          <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi icon={FileChartColumn} label="Umsatz offen" value={fmtCents(x.totalGross)} hint={`${x.receiptCount} Bons seit ${x.periodFrom ? fmtDateTimeDe(x.periodFrom) : "Beginn"}`} />
            <Kpi icon={FileChartColumn} tone="green" label="Bar" value={fmtCents(x.payments.bar.amount)} hint={`${x.payments.bar.count} Bons`} />
            <Kpi icon={FileChartColumn} tone="amber" label="Karte" value={fmtCents(x.payments.karte.amount)} hint={`${x.payments.karte.count} Bons`} />
            <Kpi icon={Calculator} tone="gray" label="Kassenbestand (Soll)" value={x.cash ? fmtCents(x.cash.expected) : "–"} hint="Anfang + Bar + Einlagen − Entnahmen" />
          </div>
        )}

        <div className="grid gap-5 xl:grid-cols-[1fr_auto]">
          <div className="card space-y-4">
            <div>
              <h2 className="h2">Tagesabschluss</h2>
              <p className="text-sm text-gray-500">Der Z-Bericht schließt alle offenen Verkäufe und Kassenbuchungen ab. Davor wird das Bargeld gezählt (Kassensturz).</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={() => setCounting(true)} disabled={busy || nothingOpen || !app.can("zBericht")}>
                <FileCheck2 size={16} /> Kassensturz & Z-Bericht
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => confirm("Z-Bericht ohne Kassensturz erstellen?") && create(null)}
                disabled={busy || nothingOpen || !app.can("zBericht")}
              >
                Ohne Zählen erstellen
              </button>
              {x && (
                <button type="button" className="btn" onClick={() => printZ(x, s)}>
                  <Printer size={16} /> X-Bericht drucken
                </button>
              )}
            </div>
            {!app.can("zBericht") && <p className="alert-warn">Z-Berichte darf nur ein Administrator erstellen.</p>}
            {nothingOpen && <p className="alert-info">Keine offenen Verkäufe seit dem letzten Z-Bericht.</p>}
          </div>
          <div className="card">{x && <BonPreview doc={zDoc(x, s)} title="X-Bericht" printLabel="X-Bericht drucken" onPrint={() => printZ(x, s)} />}</div>
        </div>

        <div className="card mt-5 overflow-hidden p-0 sm:p-0">
          <h2 className="h2 border-b border-gray-200 px-4 py-3">Bisherige Z-Berichte</h2>
          {reports.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={FileChartColumn} title="Noch keine Z-Berichte" />
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Z-Nr.</th>
                  <th>Erstellt</th>
                  <th>Zeitraum</th>
                  <th className="text-right">Bons</th>
                  <th className="text-right">Umsatz</th>
                  <th className="text-right">Differenz</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => {
                  const z = parseZSummary(r.summary);
                  const d = z?.cash?.difference;
                  return (
                    <tr key={r.id} className="cursor-pointer" onClick={() => setDetail({ id: r.id, z })}>
                      <td className="font-mono font-semibold text-slate-900">{r.id}</td>
                      <td className="whitespace-nowrap">{fmtDateTimeDe(r.created_at)}</td>
                      <td className="text-xs whitespace-nowrap text-gray-600">
                        {r.period_from ? fmtDateTimeDe(r.period_from) : "Beginn"} – {fmtDateTimeDe(r.period_to)}
                      </td>
                      <td className="text-right tabular-nums">{z?.receiptCount ?? "–"}</td>
                      <td className="text-right font-semibold tabular-nums">{z ? fmtCents(z.totalGross) : "–"}</td>
                      <td className={`text-right tabular-nums ${d ? "text-red-600" : "text-gray-500"}`}>{d === null || d === undefined ? "–" : fmtCents(d)}</td>
                      <td className="text-right">
                        <Eye size={16} className="inline text-gray-400" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {detail && (
        <aside className="flex w-[420px] shrink-0 flex-col border-l border-gray-200 bg-white" aria-label="Z-Bericht-Details">
          <div className="flex items-center gap-2 border-b border-gray-200 px-4 py-3">
            <div className="flex-1 font-semibold text-slate-900">Z-Bericht Nr. {detail.id}</div>
            <button type="button" className="btn btn-ghost px-2" onClick={() => setDetail(null)} aria-label="Details schließen">
              <X size={18} />
            </button>
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
            {detail.z ? (
              <BonPreview doc={zDoc(detail.z, s)} title={`Z-Bericht ${detail.id}`} printLabel="Z-Bericht drucken" onPrint={() => printZ(detail.z!, s)}>
                {app.user.role === "admin" && (
                  <button
                    type="button"
                    className="btn text-red-600"
                    onClick={async () => {
                      if (!confirm(`Z-Bericht Nr. ${detail.id} löschen? Die enthaltenen Verkäufe und Buchungen werden wieder offen.`)) return;
                      await deleteZReport(detail.id);
                      setDetail(null);
                      app.bump();
                      toast("ok", "Z-Bericht gelöscht.");
                    }}
                  >
                    <Trash2 size={15} /> Löschen
                  </button>
                )}
              </BonPreview>
            ) : (
              <p className="alert-err">Die gespeicherten Daten dieses Z-Berichts sind beschädigt.</p>
            )}
          </div>
        </aside>
      )}

      {counting && x?.cash && <CountDialog expected={x.cash.expected} confirmLabel="Z-Bericht erstellen" onClose={() => setCounting(false)} onDone={create} />}
      {opening !== null && (
        <OpeningDialog
          onClose={() => {
            setOpening(null);
            if (lockAfterOpening) {
              setLockAfterOpening(false);
              app.lock();
            }
          }}
        />
      )}
    </div>
  );
}

/** Nach dem Z-Bericht: Anfangsbestand für den nächsten Tag buchen */
export function OpeningDialog({ onClose }: { onClose: () => void }) {
  const app = useApp();
  const toast = useToast();
  const [text, setText] = useState("");
  const cents = parseEuro(text);
  const save = async () => {
    if (!cents) return onClose();
    await addCashMovement("anfang", cents, "Anfangsbestand", app.user.name);
    app.bump();
    toast("ok", `Anfangsbestand ${fmtCents(cents)} gebucht.`);
    onClose();
  };
  return (
    <Modal
      title="Anfangsbestand für die nächste Schicht"
      icon={Calculator}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Später
          </button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={!cents}>
            Buchen
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm text-gray-600">Wie viel Wechselgeld bleibt in der Kasse?</p>
      <input className="input py-3 text-right text-2xl tabular-nums" inputMode="decimal" autoFocus aria-label="Anfangsbestand" value={text} onChange={(e) => setText(centsInputText(e.target.value))} onKeyDown={(e) => e.key === "Enter" && save()} placeholder="0,00" />
    </Modal>
  );
}
