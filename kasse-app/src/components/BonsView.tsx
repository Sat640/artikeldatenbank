import { Ban, ChevronLeft, ChevronRight, Download, FileX2, Printer, ReceiptText, RotateCcw, Search, Trash2, Undo2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { KIND_LABEL, PAYMENT_LABEL, REGISTERS, berlinToday, fmtCents, lineTotal, registerInfo, saleTotals, type Receipt, type RegisterId } from "@shared/kasse";
import { fmtDateTimeDe } from "@shared/kassedruck";
import { useApp } from "../lib/app";
import { datedName, saveTextFile } from "../lib/files";
import { drawerFor, openDrawer, printReceipt, receiptDoc } from "../lib/print";
import { createRefund, deleteSale, deleteSaleItem, exportSalesCsv, getReceipt, listCashierNames, listSales, refundable, type RefundLine, type SaleFilter, type SaleListRow } from "../lib/store";
import { EmptyState, Modal, PageHeader, Segmented, useToast } from "../ui/ui";
import BonPreview from "./BonPreview";

const PAGE = 50;

const kindBadge = (k: string) =>
  k === "storno"
    ? "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300"
    : k === "retoure"
      ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
      : "bg-gray-100 text-gray-700";

export default function BonsView({ openId }: { openId: number | null }) {
  const app = useApp();
  const toast = useToast();
  const [filter, setFilter] = useState<SaleFilter>({ from: "", to: "", cashier: "", payment: "", kind: "", status: "", q: "", register: "verkauf" });
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ rows: SaleListRow[]; total: number; sum: number }>({ rows: [], total: 0, sum: 0 });
  const [cashiers, setCashiers] = useState<string[]>([]);
  const [detail, setDetail] = useState<Receipt | null>(null);
  const [refund, setRefund] = useState<"storno" | "retoure" | null>(null);

  // Ohne Datum nur die offenen Bons seit dem letzten Z-Bericht; ältere Bons erscheinen erst, wenn ein Tag gewählt ist
  const noDate = !filter.from && !filter.to;
  const effective: SaleFilter = noDate ? { ...filter, status: "offen" } : filter;

  const load = useCallback(async () => {
    setData(await listSales(effective, PAGE, page * PAGE));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, page]);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load, app.dataVersion]);
  useEffect(() => {
    listCashierNames().then(setCashiers);
  }, [app.dataVersion]);
  useEffect(() => {
    if (openId) getReceipt(openId).then(setDetail);
  }, [openId]);

  const set = (patch: Partial<SaleFilter>) => {
    setFilter((f) => ({ ...f, ...patch }));
    setPage(0);
  };
  const today = berlinToday();
  const pages = Math.max(1, Math.ceil(data.total / PAGE));

  const exportCsv = async (perItem: boolean) => {
    const csv = await exportSalesCsv(effective, perItem);
    if (await saveTextFile(datedName(perItem ? "kasse-positionen" : "kasse-bons", "csv"), csv, { name: "CSV-Datei", ext: "csv" })) toast("ok", "Export gespeichert.");
  };

  return (
    <div className="flex h-full">
      <div className="min-w-0 flex-1 overflow-y-auto p-6">
        <PageHeader title="Bonhistorie" subtitle={`${filter.register ? REGISTERS[filter.register].label : "Alle Kassen"} · ${noDate ? "seit dem letzten Z-Bericht · " : ""}${data.total} Bons · Summe ${fmtCents(data.sum)}`}>
          <button type="button" className="btn" onClick={() => exportCsv(false)}>
            <Download size={16} /> CSV (Bons)
          </button>
          <button type="button" className="btn" onClick={() => exportCsv(true)}>
            <Download size={16} /> CSV (Positionen)
          </button>
        </PageHeader>

        <div className="card mb-4 space-y-3">
          <Segmented
            label="Kasse"
            value={filter.register || "alle"}
            onChange={(v) => set({ register: v === "alle" ? "" : v })}
            options={[...Object.values(REGISTERS).map((r) => ({ value: r.id as RegisterId | "alle", label: r.label })), { value: "alle", label: "Alle Kassen" }]}
          />
          <div className="flex flex-wrap items-end gap-3">
            <div className="relative min-w-60 flex-1">
              <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400" />
              <input className="input pl-9" placeholder="Bon-Nr., EAN oder Artikelname …" value={filter.q} onChange={(e) => set({ q: e.target.value })} aria-label="Bons durchsuchen" />
            </div>
            <div>
              <label className="label" htmlFor="f-von">Von</label>
              <input id="f-von" type="date" className="input" value={filter.from} onChange={(e) => set({ from: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="f-bis">Bis</label>
              <input id="f-bis" type="date" className="input" value={filter.to} onChange={(e) => set({ to: e.target.value })} />
            </div>
            <div className="flex gap-1">
              <button type="button" className="btn btn-sm" onClick={() => set({ from: today, to: today })}>
                Heute
              </button>
              <button type="button" className="btn btn-sm" onClick={() => set({ from: "", to: "" })}>
                Seit Z-Bericht
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <select className="input w-auto" value={filter.cashier} onChange={(e) => set({ cashier: e.target.value })} aria-label="Kassierer">
              <option value="">Alle Kassierer</option>
              {cashiers.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select className="input w-auto" value={filter.payment} onChange={(e) => set({ payment: e.target.value as SaleFilter["payment"] })} aria-label="Zahlart">
              <option value="">Alle Zahlarten</option>
              <option value="bar">Bar</option>
              <option value="karte">Karte</option>
              <option value="gemischt">Bar + Karte</option>
            </select>
            <select className="input w-auto" value={filter.kind} onChange={(e) => set({ kind: e.target.value as SaleFilter["kind"] })} aria-label="Art">
              <option value="">Alle Arten</option>
              <option value="verkauf">Verkauf</option>
              <option value="storno">Storno</option>
              <option value="retoure">Retoure</option>
            </select>
            {!noDate && (
            <Segmented
              label="Status"
              size="sm"
              value={filter.status || "alle"}
              onChange={(v) => set({ status: v === "alle" ? "" : (v as SaleFilter["status"]) })}
              options={[
                { value: "alle", label: "Alle" },
                { value: "offen", label: "Offen" },
                { value: "abgeschlossen", label: "Im Z-Bericht" },
              ]}
            />
            )}
          </div>
          {noDate && <p className="text-xs text-gray-500">Es werden nur Bons seit dem letzten Z-Bericht angezeigt. Ältere Bons erscheinen, wenn oben bei „Von“/„Bis“ ein Tag gewählt wird.</p>}
        </div>

        <div className="card overflow-hidden p-0 sm:p-0">
          {data.rows.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={ReceiptText}
                title={noDate ? "Keine offenen Bons" : "Keine Bons gefunden"}
                text={noDate ? "Seit dem letzten Z-Bericht wurde nichts verkauft. Für ältere Bons oben einen Tag wählen." : "Andere Filter wählen oder an der Kasse verkaufen."}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Bon-Nr.</th>
                    {!filter.register && <th>Kasse</th>}
                    <th>Zeit</th>
                    <th>Kassierer</th>
                    <th>Art</th>
                    <th className="text-right">Artikel</th>
                    <th className="text-right">Summe</th>
                    <th>Zahlart</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.id} className={`cursor-pointer ${detail?.no === r.id ? "[&>td]:bg-brand-50" : ""}`} onClick={() => getReceipt(r.id).then(setDetail)}>
                      <td className="font-mono font-semibold text-slate-900">{r.id}</td>
                      {!filter.register && <td>{registerInfo(r.register).label}</td>}
                      <td className="whitespace-nowrap text-gray-600">{fmtDateTimeDe(r.created_at)}</td>
                      <td>{r.cashier}</td>
                      <td>
                        <span className={`badge ${kindBadge(r.kind)}`}>
                          {KIND_LABEL[r.kind]}
                          {r.ref_sale_id ? ` zu ${r.ref_sale_id}` : ""}
                        </span>
                        {r.cancelled_by && <span className="badge ml-1 bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300">storniert</span>}
                      </td>
                      <td className="text-right tabular-nums">{r.item_count}</td>
                      <td className={`text-right font-semibold tabular-nums ${r.total < 0 ? "text-red-600" : "text-slate-900"}`}>{fmtCents(r.total)}</td>
                      <td>{PAYMENT_LABEL[r.payment]}</td>
                      <td>{r.z_report_id ? <span className="badge bg-gray-100 text-gray-700">Z {r.z_report_id}</span> : <span className="badge bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">offen</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.total > PAGE && (
            <div className="flex items-center justify-between border-t border-gray-200 px-4 py-2 text-sm text-gray-600">
              <span>
                Seite {page + 1} von {pages}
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

      {detail && (
        <aside className="flex w-[420px] shrink-0 flex-col border-l border-gray-200 bg-white" aria-label="Bon-Details">
          <div className="flex items-center gap-2 border-b border-gray-200 px-4 py-3">
            <div className="flex-1">
              <div className="font-semibold text-slate-900">
                Bon-Nr. {detail.no}{" "}
                {detail.register && detail.register.id !== "verkauf" && <span className="badge ml-1 bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">{detail.register.label}</span>}{" "}
                <span className={`badge ml-1 ${kindBadge(detail.kind ?? "verkauf")}`}>{KIND_LABEL[detail.kind ?? "verkauf"]}</span>
              </div>
              <div className="text-xs text-gray-500">
                {fmtDateTimeDe(detail.createdAt)} · {detail.cashier}
              </div>
            </div>
            <button type="button" className="btn btn-ghost px-2" onClick={() => setDetail(null)} aria-label="Details schließen">
              <X size={18} />
            </button>
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-sm" onClick={() => printReceipt(detail, app.settings, 1)}>
                <Printer size={14} /> Drucken
              </button>
              {(detail.kind ?? "verkauf") === "verkauf" && !detail.cancelledBy && app.can("storno") && (
                <button type="button" className="btn btn-sm text-red-600" onClick={() => setRefund("storno")}>
                  <Ban size={14} /> Stornieren
                </button>
              )}
              {(detail.kind ?? "verkauf") === "verkauf" && !detail.cancelledBy && app.can("retoure") && (
                <button type="button" className="btn btn-sm" onClick={() => setRefund("retoure")}>
                  <Undo2 size={14} /> Retoure
                </button>
              )}
              {detail.refNo && (
                <button type="button" className="btn btn-sm" onClick={() => getReceipt(detail.refNo!).then(setDetail)}>
                  <RotateCcw size={14} /> Original Bon {detail.refNo}
                </button>
              )}
              {detail.cancelledBy && (
                <button type="button" className="btn btn-sm" onClick={() => getReceipt(detail.cancelledBy!).then(setDetail)}>
                  <FileX2 size={14} /> Storno-Bon {detail.cancelledBy}
                </button>
              )}
              {app.user.role === "admin" && (
                <button
                  type="button"
                  className="btn btn-sm ml-auto text-red-600"
                  title="Nur für Testdaten"
                  onClick={async () => {
                    await deleteSale(detail.no);
                    setDetail(null);
                    app.bump();
                    toast("ok", "Bon gelöscht, Bon-Nummern neu durchnummeriert.");
                  }}
                >
                  <Trash2 size={14} /> Löschen
                </button>
              )}
            </div>
            <section aria-label="Positionen" data-testid="bon-positionen">
              <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">Positionen</h3>
              <ol className="divide-y divide-gray-100 rounded-lg border border-gray-200">
                {detail.lines.map((l, i) => (
                  <li key={`${detail.no}-${i}-${l.name}`} className="flex items-center gap-2 px-2.5 py-2 text-sm" data-testid="bon-position">
                    <span className="w-6 shrink-0 text-right font-mono text-xs text-gray-400">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-slate-900">{l.name}</div>
                      <div className="text-xs text-gray-500 tabular-nums">
                        {l.quantity} × {fmtCents(l.unitPrice + l.deposit)}
                        {l.discount ? ` · Rabatt ${fmtCents(l.discount)}` : ""}
                      </div>
                    </div>
                    <span className={`shrink-0 font-semibold tabular-nums ${lineTotal(l) < 0 ? "text-red-600" : "text-slate-900"}`}>{fmtCents(lineTotal(l))}</span>
                    {app.user.role === "admin" && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm shrink-0 px-2 text-red-600"
                        aria-label={`Position ${i + 1} löschen`}
                        title="Position löschen"
                        onClick={async () => {
                          const no = detail.no;
                          const r = await deleteSaleItem(no, i);
                          setDetail(r);
                          app.bump();
                          toast("ok", r ? `Position gelöscht, Bon ${no} neu berechnet.` : "Letzte Position gelöscht – Bon entfernt, Bon-Nummern neu durchnummeriert.");
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </li>
                ))}
              </ol>
              <div className="mt-1.5 flex justify-between px-1 text-sm font-semibold text-slate-900">
                <span>Summe</span>
                <span className="tabular-nums">{fmtCents(saleTotals(detail.lines).total)}</span>
              </div>
            </section>
            <BonPreview doc={receiptDoc(detail, app.settings)} title={`Bon ${detail.no}`} printLabel="Bon drucken" onPrint={() => printReceipt(detail, app.settings, 1)} />
          </div>
        </aside>
      )}

      {refund && detail && (
        <RefundDialog
          mode={refund}
          saleId={detail.no}
          onClose={() => setRefund(null)}
          onDone={async (r) => {
            setRefund(null);
            app.bump();
            toast("ok", `${refund === "storno" ? "Storno" : "Retoure"} gebucht: Bon-Nr. ${r.no}`);
            setDetail(await getReceipt(r.no));
            // Auszahlung: Schublade öffnen (Einstellung „Kassenschublade“)
            const drawer = drawerFor(r, app.settings) && saleTotals(r.lines).total !== 0;
            if (app.settings.printMode !== "nie") void printReceipt(r, app.settings, app.settings.printCopies, drawer);
            else if (drawer) void openDrawer(app.settings, app.settings.printTarget !== "bondrucker");
          }}
        />
      )}
    </div>
  );
}

function RefundDialog({ mode, saleId, onClose, onDone }: { mode: "storno" | "retoure"; saleId: number; onClose: () => void; onDone: (r: Receipt) => void }) {
  const app = useApp();
  const [lines, setLines] = useState<RefundLine[] | null>(null);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [payment, setPayment] = useState<"bar" | "karte">("bar");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    refundable(saleId).then((d) => {
      if (!d) return;
      setLines(d.lines);
      setPayment(d.receipt.payment === "karte" ? "karte" : "bar");
      if (mode === "storno") setQty(Object.fromEntries(d.lines.map((l) => [l.index, l.quantity])));
    });
  }, [saleId, mode]);

  const preview = (lines ?? [])
    .filter((l) => (qty[l.index] ?? 0) > 0)
    .map((l) => {
      const q = qty[l.index];
      return { ...l, quantity: -q, discount: -Math.round(((l.discount ?? 0) * q) / l.quantity) };
    });
  const total = saleTotals(preview).total;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const r = await createRefund({ saleId, user: { id: app.user.id, name: app.user.name }, quantities: mode === "storno" ? "alle" : qty, payment, note: note.trim() || null });
    setBusy(false);
    if ("error" in r) setError(r.error);
    else onDone(r.receipt);
  };

  return (
    <Modal
      title={mode === "storno" ? `Bon-Nr. ${saleId} stornieren` : `Retoure zu Bon-Nr. ${saleId}`}
      icon={mode === "storno" ? Ban : Undo2}
      onClose={onClose}
      width="max-w-2xl"
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-danger" disabled={busy || !preview.length} onClick={submit}>
            {mode === "storno" ? <Ban size={16} /> : <Undo2 size={16} />} {fmtCents(Math.abs(total))} {payment === "bar" ? "bar auszahlen" : "auf Karte erstatten"}
          </button>
        </>
      }
    >
      {!lines ? (
        <p className="text-sm text-gray-500">Lädt …</p>
      ) : (
        <div className="space-y-4">
          <table className="table">
            <thead>
              <tr>
                <th>Artikel</th>
                <th className="text-right">Verkauft</th>
                <th className="text-right">Noch möglich</th>
                <th className="text-right">Zurück</th>
                <th className="text-right">Betrag</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => {
                const q = qty[l.index] ?? 0;
                return (
                  <tr key={l.index}>
                    <td className="font-medium text-slate-900">{l.name}</td>
                    <td className="text-right tabular-nums">{l.quantity}</td>
                    <td className="text-right tabular-nums">{l.returnable}</td>
                    <td className="text-right">
                      {mode === "storno" ? (
                        <span className="tabular-nums">{l.quantity}</span>
                      ) : (
                        <input
                          className="input ml-auto w-20 py-1 text-right tabular-nums"
                          inputMode="numeric"
                          aria-label={`Menge zurück: ${l.name}`}
                          value={q || ""}
                          disabled={l.returnable === 0}
                          onChange={(e) => setQty((x) => ({ ...x, [l.index]: Math.min(l.returnable, Number(e.target.value.replace(/\D/g, "")) || 0) }))}
                        />
                      )}
                    </td>
                    <td className="text-right tabular-nums">{q ? fmtCents(-lineTotal({ ...l, quantity: q, discount: Math.round(((l.discount ?? 0) * q) / l.quantity) })) : "–"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {mode === "retoure" && (
            <button type="button" className="btn btn-sm" onClick={() => setQty(Object.fromEntries(lines.map((l) => [l.index, l.returnable])))}>
              Alles Mögliche zurücknehmen
            </button>
          )}
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <div className="label">Erstattung</div>
              <Segmented
                label="Erstattung"
                value={payment}
                onChange={setPayment}
                options={[
                  { value: "bar", label: "Bar" },
                  ...(app.settings.cardEnabled ? [{ value: "karte" as const, label: "Auf Karte" }] : []),
                ]}
              />
            </div>
            <div className="min-w-60 flex-1">
              <label className="label" htmlFor="refund-note">Grund (optional)</label>
              <input id="refund-note" className="input" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} placeholder="z. B. Fehlbon, Ware defekt" />
            </div>
          </div>
          {error && <p className="alert-err">{error}</p>}
          <p className="text-xs text-gray-500">Es wird ein neuer Bon mit negativen Mengen erstellt. Der Original-Bon bleibt erhalten{mode === "storno" ? " und wird als storniert markiert" : ""}.</p>
        </div>
      )}
    </Modal>
  );
}
