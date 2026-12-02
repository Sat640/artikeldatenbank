import { ChevronLeft, Eye, FileCheck2, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { fmtCents, parseZSummary, type ZSummary } from "@shared/kasse";
import { fmtDateTimeDe, printDocument, zReportHtml, type LayoutBlock } from "@shared/kassedruck";
import { createZReport, deleteZReport, getZReport, listZReports, xPreview, type ZRow } from "../lib/store";
import BonPreview from "./BonPreview";

export default function ZBerichtView({
  shopName,
  layout,
  cashier,
  active,
  openId,
  onOpened,
}: {
  shopName: string;
  layout: LayoutBlock[];
  cashier: string;
  active: boolean;
  openId: number | null;
  onOpened: () => void;
}) {
  const [x, setX] = useState<ZSummary | null>(null);
  const [reports, setReports] = useState<ZRow[]>([]);
  const [detail, setDetail] = useState<{ id: number; z: ZSummary | null; neu?: boolean } | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [xp, list] = await Promise.all([xPreview(cashier), listZReports()]);
    setX(xp);
    setReports(list);
  }, [cashier]);

  useEffect(() => {
    if (active) load();
  }, [active, load]);

  useEffect(() => {
    if (active && openId !== null) {
      getZReport(openId).then((z) => setDetail({ id: openId, z }));
      onOpened();
    }
  }, [active, openId, onOpened]);

  const create = async () => {
    if (!x) return;
    const what = x.receiptCount === 1 ? "1 offener Verkauf wird" : `${x.receiptCount} offene Verkäufe werden`;
    if (!confirm(`Z-Bericht jetzt erstellen? ${what} damit abgeschlossen.`)) return;
    setBusy(true);
    try {
      const r = await createZReport(cashier);
      if ("error" in r) setMsg({ type: "err", text: r.error });
      else {
        setDetail({ id: r.id, z: await getZReport(r.id), neu: true });
        setMsg(null);
      }
    } catch (e) {
      setMsg({ type: "err", text: String(e) });
    } finally {
      setBusy(false);
      load();
    }
  };

  const remove = async (id: number) => {
    if (!confirm(`Z-Bericht Nr. ${id} wirklich löschen? Die enthaltenen Verkäufe werden wieder offen und kommen in den nächsten Z-Bericht.`)) return;
    await deleteZReport(id);
    setDetail(null);
    setMsg({ type: "ok", text: "Z-Bericht gelöscht. Die enthaltenen Verkäufe sind wieder offen." });
    load();
  };

  if (detail) {
    return (
      <div className="space-y-4">
        <div>
          <button type="button" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800" onClick={() => setDetail(null)}>
            <ChevronLeft size={15} /> Z-Bericht
          </button>
          <h1 className="h1">Z-Bericht Nr. {detail.id}</h1>
        </div>
        {detail.neu && <p className="alert-ok">Z-Bericht erstellt. Alle offenen Verkäufe sind damit abgeschlossen.</p>}
        {detail.z ? (
          <BonPreview doc={printDocument(`Z-Bericht ${detail.id}`, zReportHtml(detail.z, shopName, layout))} title={`Z-Bericht ${detail.id}`} printLabel="Z-Bericht drucken">
            <button type="button" className="btn text-red-600" onClick={() => remove(detail.id)}>
              <Trash2 size={15} /> Z-Bericht löschen
            </button>
          </BonPreview>
        ) : (
          <p className="alert-err">Die gespeicherten Daten dieses Z-Berichts sind beschädigt.</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="h1">Z-Bericht</h1>
      {msg && <p className={msg.type === "ok" ? "alert-ok" : "alert-err"}>{msg.text}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card space-y-4">
          <div>
            <h2 className="h2">X-Vorschau des offenen Zeitraums</h2>
            {x && (
              <p className="text-sm text-gray-500">
                Seit {x.periodFrom ? fmtDateTimeDe(x.periodFrom) : "Beginn"}: {x.receiptCount} Bons, Umsatz {fmtCents(x.totalGross)}. Die Vorschau schließt nichts ab.
              </p>
            )}
          </div>
          <button type="button" className="btn btn-primary" onClick={create} disabled={busy || !x || x.receiptCount === 0}>
            <FileCheck2 size={16} /> {busy ? "Wird erstellt …" : "Z-Bericht erstellen"}
          </button>
          {x && x.receiptCount === 0 && <p className="alert-info">Keine offenen Verkäufe seit dem letzten Z-Bericht.</p>}
        </div>
        <div className="card">{x && <BonPreview doc={printDocument("X-Bericht", zReportHtml(x, shopName, layout))} title="X-Bericht" printLabel="X-Bericht drucken" />}</div>
      </div>

      <div className="card overflow-x-auto p-0 sm:p-0">
        <h2 className="h2 border-b border-gray-200 px-4 py-3">Bisherige Z-Berichte</h2>
        {reports.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-gray-500">Noch keine Z-Berichte.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Z-Nr.</th>
                <th>Erstellt</th>
                <th>Zeitraum</th>
                <th className="text-right">Bons</th>
                <th className="text-right">Umsatz</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => {
                const z = parseZSummary(r.summary);
                return (
                  <tr key={r.id}>
                    <td className="font-mono font-semibold">{r.id}</td>
                    <td className="whitespace-nowrap">
                      {fmtDateTimeDe(r.created_at)}
                      {r.created_by ? ` · ${r.created_by}` : ""}
                    </td>
                    <td className="text-xs whitespace-nowrap text-gray-600">
                      {r.period_from ? fmtDateTimeDe(r.period_from) : "Beginn"} – {fmtDateTimeDe(r.period_to)}
                    </td>
                    <td className="text-right tabular-nums">{z?.receiptCount ?? "–"}</td>
                    <td className="text-right font-medium tabular-nums">{z ? fmtCents(z.totalGross) : "–"}</td>
                    <td className="text-right">
                      <button type="button" className="btn btn-sm" onClick={() => setDetail({ id: r.id, z })}>
                        <Eye size={14} /> Ansehen
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
