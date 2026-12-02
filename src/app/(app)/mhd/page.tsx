import { Check } from "lucide-react";
import Link from "next/link";
import { mhdWarnings } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { fmtDate, todayBerlin } from "@/lib/format";
import ConfirmButton from "@/components/ConfirmButton";
import { deleteBatch, updateBatchQuantity } from "../artikel/actions";

export default async function MhdPage({ searchParams }: { searchParams: Promise<{ tage?: string }> }) {
  const sp = await searchParams;
  const extra = Math.max(0, Math.min(365, Number(sp.tage) || 0));
  const settings = await getSettings();
  const today = todayBerlin();
  const rows = await mhdWarnings(today, settings.defaultWarnDays, extra);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h1">MHD & Chargen</h1>
          <p className="text-sm text-gray-500">
            Chargen mit Bestand, deren MHD abgelaufen ist oder in die Warnfrist fällt (Standard: {settings.defaultWarnDays} Tage, pro Artikel einstellbar).
          </p>
        </div>
        <form className="flex items-center gap-2 text-sm">
          <span className="text-gray-600">zusätzlich vorausschauen:</span>
          <select name="tage" defaultValue={String(extra)} className="input w-auto">
            <option value="0">nur Warnfrist</option>
            <option value="7">+ 7 Tage</option>
            <option value="14">+ 14 Tage</option>
            <option value="30">+ 30 Tage</option>
            <option value="90">+ 90 Tage</option>
          </select>
          <button className="btn">Anzeigen</button>
        </form>
      </div>

      <div className="card overflow-x-auto p-0 sm:p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Status</th>
              <th>Artikel</th>
              <th>MHD</th>
              <th className="hidden sm:table-cell">Charge</th>
              <th>Menge</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const tone =
                r.daysLeft < 0 ? "bg-red-100 text-red-800" : r.daysLeft <= r.warnDays ? "bg-amber-100 text-amber-800" : "bg-gray-100 text-gray-700";
              const text = r.daysLeft < 0 ? `abgelaufen (${-r.daysLeft} T.)` : r.daysLeft === 0 ? "läuft heute ab" : `noch ${r.daysLeft} Tage`;
              return (
                <tr key={r.batchId}>
                  <td><span className={`badge whitespace-nowrap ${tone}`}>{text}</span></td>
                  <td>
                    <Link href={`/artikel/${r.articleId}`} className="font-medium hover:text-brand-600">{r.articleName}</Link>
                    <div className="text-xs text-gray-500">{[r.brandName, r.ean].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td className="whitespace-nowrap">{fmtDate(r.bestBefore)}</td>
                  <td className="hidden sm:table-cell">{r.batchNo ?? "–"}</td>
                  <td>
                    <form action={updateBatchQuantity} className="flex items-center gap-1">
                      <input type="hidden" name="id" value={r.batchId} />
                      <input name="quantity" defaultValue={r.quantity} className="input w-20 py-1" inputMode="numeric" />
                      <button className="btn btn-sm" title="Menge speichern"><Check size={14} /></button>
                    </form>
                  </td>
                  <td className="text-right">
                    <form action={deleteBatch}>
                      <input type="hidden" name="id" value={r.batchId} />
                      <ConfirmButton className="btn btn-sm text-red-600" message="Charge ausbuchen (entfernen)?">Ausbuchen</ConfirmButton>
                    </form>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={6} className="py-10 text-center text-gray-500">Keine Ware in der Warnfrist.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
