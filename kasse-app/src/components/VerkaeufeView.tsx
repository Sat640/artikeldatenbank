import { ChevronLeft, Eye, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { PAYMENT_LABEL, fmtCents, type Receipt } from "@shared/kasse";
import { fmtDateTimeDe, printDocument, receiptHtml, type LayoutBlock } from "@shared/kassedruck";
import { deleteAllSales, deleteSale, getReceipt, listSales, type SaleListRow } from "../lib/store";
import BonPreview from "./BonPreview";

export default function VerkaeufeView({
  shopName,
  layout,
  active,
  onOpenZ,
}: {
  shopName: string;
  layout: LayoutBlock[];
  active: boolean;
  onOpenZ: (id: number) => void;
}) {
  const [rows, setRows] = useState<SaleListRow[]>([]);
  const [detail, setDetail] = useState<Receipt | null>(null);
  const [withZ, setWithZ] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => setRows(await listSales()), []);
  useEffect(() => {
    if (active) load();
  }, [active, load]);

  const remove = async (id: number) => {
    if (!confirm(`Testverkauf Bon-Nr. ${id} wirklich löschen?`)) return;
    await deleteSale(id);
    setDetail(null);
    setMsg("Verkauf gelöscht.");
    load();
  };

  const removeAll = async () => {
    if (!confirm("Wirklich ALLE Testverkäufe löschen? Das kann nicht rückgängig gemacht werden.")) return;
    await deleteAllSales(withZ);
    setMsg(`Alle Testverkäufe${withZ ? " und Z-Berichte" : ""} gelöscht. Die Bon-Nummern${withZ ? " und Z-Nummern" : ""} beginnen wieder bei 1.`);
    setWithZ(false);
    load();
  };

  if (detail) {
    return (
      <div className="space-y-4">
        <div>
          <button type="button" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800" onClick={() => setDetail(null)}>
            <ChevronLeft size={15} /> Bonhistorie
          </button>
          <h1 className="h1">Bon-Nr. {detail.no}</h1>
        </div>
        <BonPreview doc={printDocument(`Bon ${detail.no}`, receiptHtml(detail, shopName, layout))} title={`Bon ${detail.no}`} printLabel="Bon drucken">
          <button type="button" className="btn text-red-600" onClick={() => remove(detail.no)}>
            <Trash2 size={15} /> Verkauf löschen
          </button>
        </BonPreview>
      </div>
    );
  }

  const open = rows.filter((r) => r.z_report_id === null).length;
  return (
    <div className="space-y-4">
      <h1 className="h1">
        Bonhistorie <span className="text-base font-normal text-gray-500">({rows.length} Bons, davon {open} offen)</span>
      </h1>
      {msg && <p className="alert-ok">{msg}</p>}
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
                  <td className="font-mono font-semibold">{s.id}</td>
                  <td className="whitespace-nowrap">{fmtDateTimeDe(s.created_at)}</td>
                  <td>{s.cashier}</td>
                  <td className="text-right tabular-nums">{s.item_count}</td>
                  <td className="text-right font-medium tabular-nums">{fmtCents(s.total)}</td>
                  <td>{PAYMENT_LABEL[s.payment]}</td>
                  <td>
                    {s.z_report_id ? (
                      <button type="button" className="badge bg-gray-100 text-gray-700 hover:bg-gray-200" onClick={() => onOpenZ(s.z_report_id!)}>
                        Z {s.z_report_id}
                      </button>
                    ) : (
                      <span className="badge bg-amber-100 text-amber-800">offen</span>
                    )}
                  </td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <button type="button" className="btn btn-sm" onClick={async () => setDetail(await getReceipt(s.id))}>
                        <Eye size={14} /> Bon
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm text-red-600" onClick={() => remove(s.id)}>
                        <Trash2 size={14} /> Löschen
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card space-y-3 border-red-200">
        <h2 className="h2">Alle Testverkäufe löschen</h2>
        <p className="text-sm text-gray-600">Löscht alle Bons dieser Kasse. Danach beginnen die Bon-Nummern wieder bei 1.</p>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={withZ} onChange={(e) => setWithZ(e.target.checked)} /> auch alle Z-Berichte löschen (Z-Nummern beginnen wieder bei 1)
          </label>
          <button type="button" className="btn btn-danger" onClick={removeAll} disabled={rows.length === 0 && !withZ}>
            <Trash2 size={15} /> Alle Testverkäufe löschen
          </button>
        </div>
      </div>
    </div>
  );
}
