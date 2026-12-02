import { Eye, Trash2 } from "lucide-react";
import Link from "next/link";
import ConfirmButton from "@/components/ConfirmButton";
import { requireUser } from "@/lib/auth";
import { fmtCents, PAYMENT_LABEL, type Payment } from "@/lib/kasse";
import { fmtDateTimeDe } from "@/lib/kassedruck";
import { listSales, salesCount } from "@/lib/kassequeries";
import { deleteAllSales, deleteSale } from "../actions";

const LIMIT = 500;

export default async function VerkaeufePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [rows, count] = await Promise.all([listSales(LIMIT), salesCount()]);
  const isAdmin = user.role === "admin";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">
          Verkäufe <span className="text-base font-normal text-gray-500">({count.all} Bons, davon {count.open} offen)</span>
        </h1>
        <Link href="/kasse" className="btn btn-primary">Zur Kasse</Link>
      </div>
      {sp.geloescht && <p className="alert-ok">Verkauf gelöscht.</p>}
      {sp.alle && (
        <p className="alert-ok">
          Alle Testverkäufe{sp.alle === "mitz" ? " und Z-Berichte" : ""} gelöscht. Die Bon-Nummern{sp.alle === "mitz" ? " und Z-Nummern" : ""} beginnen wieder bei 1.
        </p>
      )}

      <div className="card overflow-x-auto p-0 sm:p-0">
        {rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-gray-500">Noch keine Testverkäufe.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Bon-Nr.</th>
                <th>Zeit</th>
                <th>Kassierer</th>
                <th className="text-right">Artikel</th>
                <th className="text-right">Summe</th>
                <th>Zahlart</th>
                <th>Z-Bericht</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <td className="font-mono font-semibold">
                    <Link href={`/kasse/verkaeufe/${s.id}`} className="hover:underline">{s.id}</Link>
                  </td>
                  <td className="whitespace-nowrap">{fmtDateTimeDe(s.createdAt.toISOString())}</td>
                  <td>{s.cashierName}</td>
                  <td className="text-right tabular-nums">{s.itemCount}</td>
                  <td className="text-right font-medium tabular-nums">{fmtCents(s.total)}</td>
                  <td>{PAYMENT_LABEL[s.payment as Payment]}</td>
                  <td>
                    {s.zReportId ? (
                      <Link href={`/kasse/z-bericht/${s.zReportId}`} className="badge bg-gray-100 text-gray-700 hover:bg-gray-200">Z {s.zReportId}</Link>
                    ) : (
                      <span className="badge bg-amber-100 text-amber-800">offen</span>
                    )}
                  </td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <Link href={`/kasse/verkaeufe/${s.id}`} className="btn btn-sm" title="Bon ansehen und drucken">
                        <Eye size={14} /> Bon
                      </Link>
                      <form action={deleteSale}>
                        <input type="hidden" name="id" value={s.id} />
                        <ConfirmButton
                          message={`Testverkauf Bon-Nr. ${s.id} wirklich löschen?${s.zReportId ? " Der Z-Bericht bleibt als Momentaufnahme unverändert." : ""}`}
                          className="btn btn-ghost btn-sm text-red-600"
                        >
                          <Trash2 size={14} /> Löschen
                        </ConfirmButton>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {count.all > LIMIT && <p className="px-4 py-3 text-xs text-gray-500">Angezeigt werden die neuesten {LIMIT} Bons.</p>}
      </div>

      {isAdmin && (
        <div className="card space-y-3 border-red-200">
          <h2 className="h2">Alle Testverkäufe löschen</h2>
          <p className="text-sm text-gray-600">
            Löscht alle Bons der Testkasse. Danach beginnen die Bon-Nummern wieder bei 1. Bestand und Artikel sind davon nicht betroffen.
          </p>
          <form action={deleteAllSales} className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="withZ" /> auch alle Z-Berichte löschen (Z-Nummern beginnen wieder bei 1)
            </label>
            <ConfirmButton message="Wirklich ALLE Testverkäufe löschen? Das kann nicht rückgängig gemacht werden." className="btn btn-danger">
              <Trash2 size={15} /> Alle Testverkäufe löschen
            </ConfirmButton>
          </form>
        </div>
      )}
    </div>
  );
}
