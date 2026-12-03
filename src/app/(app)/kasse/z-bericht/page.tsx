import { Eye } from "lucide-react";
import Link from "next/link";
import BonPreview from "@/components/kasse/BonPreview";
import ZCreateButton from "@/components/kasse/ZCreateButton";
import { requireUser } from "@/lib/auth";
import { buildZSummary, fmtCents, parseZSummary } from "@/lib/kasse";
import { fmtDateTimeDe, printDocument, zReportHtml, TESTKASSE_LAYOUTS } from "@/lib/kassedruck";
import { listZReports, openPeriodStart, openSales } from "@/lib/kassequeries";
import { getSettings } from "@/lib/settings";

export default async function ZBerichtPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [open, reports, settings] = await Promise.all([openSales(), listZReports(), getSettings()]);
  const now = new Date().toISOString();
  const x = buildZSummary(open, { zNo: null, createdAt: now, createdBy: user.displayName, periodFrom: await openPeriodStart(open), periodTo: now });
  const doc = printDocument("X-Bericht", zReportHtml(x, settings.shopName || "Singh's Mart", TESTKASSE_LAYOUTS.z));

  return (
    <div className="space-y-5">
      <h1 className="h1">Z-Bericht</h1>
      {sp.geloescht && <p className="alert-ok">Z-Bericht gelöscht. Die enthaltenen Verkäufe sind wieder offen.</p>}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card space-y-4">
          <div>
            <h2 className="h2">X-Vorschau des offenen Zeitraums</h2>
            <p className="text-sm text-gray-500">
              Seit {x.periodFrom ? fmtDateTimeDe(x.periodFrom) : "Beginn"}: {x.receiptCount} Bons, Umsatz {fmtCents(x.totalGross)}.
              Die Vorschau schließt nichts ab.
            </p>
          </div>
          <ZCreateButton openCount={open.length} />
          {open.length === 0 && <p className="alert-info">Keine offenen Verkäufe seit dem letzten Z-Bericht.</p>}
        </div>
        <div className="card">
          <BonPreview doc={doc} title="X-Bericht" printLabel="X-Bericht drucken" />
        </div>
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
                    <td className="whitespace-nowrap">{fmtDateTimeDe(r.createdAt.toISOString())}{z?.createdBy ? ` · ${z.createdBy}` : ""}</td>
                    <td className="text-xs whitespace-nowrap text-gray-600">
                      {r.periodFrom ? fmtDateTimeDe(r.periodFrom.toISOString()) : "Beginn"} – {fmtDateTimeDe(r.periodTo.toISOString())}
                    </td>
                    <td className="text-right tabular-nums">{z?.receiptCount ?? "–"}</td>
                    <td className="text-right font-medium tabular-nums">{z ? fmtCents(z.totalGross) : "–"}</td>
                    <td className="text-right">
                      <Link href={`/kasse/z-bericht/${r.id}`} className="btn btn-sm"><Eye size={14} /> Ansehen</Link>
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
