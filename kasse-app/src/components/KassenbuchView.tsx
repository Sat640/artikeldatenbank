import { ArrowDownCircle, ArrowUpCircle, BookOpenText, Calculator, Coins, PiggyBank, Trash2, Wallet } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { centsInputText, fmtCents, parseEuro } from "@shared/kasse";
import { fmtDateTimeDe } from "@shared/kassedruck";
import { useApp } from "../lib/app";
import { CASH_KIND_LABEL, addCashMovement, deleteCashMovement, listCashMovements, openCash, type CashKind, type CashMovement } from "../lib/store";
import { EmptyState, Field, Kpi, Modal, PageHeader, Segmented, useToast } from "../ui/ui";
import { CountDialog } from "./BerichteView";

const REASONS: Record<CashKind, string[]> = {
  anfang: ["Wechselgeld"],
  einlage: ["Wechselgeld", "Privateinlage", "Sonstiges"],
  entnahme: ["Bankeinzahlung", "Einkauf", "Privatentnahme", "Sonstiges"],
};

export default function KassenbuchView() {
  const app = useApp();
  const toast = useToast();
  const [cash, setCash] = useState<Awaited<ReturnType<typeof openCash>> | null>(null);
  const [list, setList] = useState<CashMovement[]>([]);
  const [all, setAll] = useState(false);
  const [booking, setBooking] = useState<CashKind | null>(null);
  const [counting, setCounting] = useState(false);

  const load = useCallback(async () => {
    const [c, l] = await Promise.all([openCash(), listCashMovements(!all)]);
    setCash(c);
    setList(l);
  }, [all]);
  useEffect(() => {
    load();
  }, [load, app.dataVersion]);

  const allowed = app.can("kassenbuch");

  return (
    <div className="h-full overflow-y-auto p-6">
      <PageHeader title="Kassenbuch" subtitle="Bargeld in der Kasse seit dem letzten Z-Bericht">
        <button type="button" className="btn" onClick={() => setBooking("anfang")} disabled={!allowed}>
          <PiggyBank size={16} /> Anfangsbestand
        </button>
        <button type="button" className="btn" onClick={() => setBooking("einlage")} disabled={!allowed}>
          <ArrowDownCircle size={16} className="text-green-600" /> Einlage
        </button>
        <button type="button" className="btn" onClick={() => setBooking("entnahme")} disabled={!allowed}>
          <ArrowUpCircle size={16} className="text-red-600" /> Entnahme
        </button>
        <button type="button" className="btn btn-primary" onClick={() => setCounting(true)}>
          <Calculator size={16} /> Kasse zählen
        </button>
      </PageHeader>

      {cash && (
        <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <Kpi icon={PiggyBank} tone="gray" label="Anfangsbestand" value={fmtCents(cash.opening)} hint={cash.hasOpening ? undefined : "noch nicht gebucht"} />
          <Kpi
            icon={Coins}
            tone="green"
            label="Bar-Umsatz"
            value={fmtCents(cash.cashSales + cash.other.reduce((x, o) => x + o.amount, 0))}
            hint={cash.other.length ? `Verkauf ${fmtCents(cash.cashSales)} · ${cash.other.map((o) => `${o.label} ${fmtCents(o.amount)}`).join(" · ")}` : "nach Rückgeld und Auszahlungen"}
          />
          <Kpi icon={ArrowDownCircle} tone="green" label="Einlagen" value={fmtCents(cash.deposits)} />
          <Kpi icon={ArrowUpCircle} tone="red" label="Entnahmen" value={fmtCents(-cash.withdrawals)} />
          <Kpi icon={Wallet} label="Soll-Bestand" value={fmtCents(cash.expected)} hint="so viel Bargeld sollte in der Kasse sein" />
        </div>
      )}
      {cash && !cash.hasOpening && <p className="alert-warn mb-4">Für diese Schicht ist noch kein Anfangsbestand gebucht. Ohne Anfangsbestand stimmt der Soll-Bestand nicht.</p>}

      <div className="card overflow-hidden p-0 sm:p-0">
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <h2 className="h2">Buchungen</h2>
          <Segmented
            label="Zeitraum"
            size="sm"
            value={all ? "alle" : "offen"}
            onChange={(v) => setAll(v === "alle")}
            options={[
              { value: "offen", label: "Seit letztem Z-Bericht" },
              { value: "alle", label: "Alle" },
            ]}
          />
        </div>
        {list.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={BookOpenText} title="Keine Buchungen" text="Einlagen, Entnahmen und Anfangsbestände erscheinen hier." />
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Zeit</th>
                <th>Art</th>
                <th>Grund</th>
                <th>Kassierer</th>
                <th className="text-right">Betrag</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap text-gray-600">{fmtDateTimeDe(m.created_at)}</td>
                  <td>{CASH_KIND_LABEL[m.kind]}</td>
                  <td>{m.note ?? "–"}</td>
                  <td>{m.cashier}</td>
                  <td className={`text-right font-semibold tabular-nums ${m.kind === "entnahme" ? "text-red-600" : "text-green-600"}`}>{fmtCents(m.kind === "entnahme" ? -m.amount : m.amount)}</td>
                  <td>{m.z_report_id ? <span className="badge bg-gray-100 text-gray-700">Z {m.z_report_id}</span> : <span className="badge bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">offen</span>}</td>
                  <td className="text-right">
                    {!m.z_report_id && app.user.role === "admin" && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm text-red-600"
                        aria-label="Buchung löschen"
                        onClick={async () => {
                          if (!confirm("Buchung löschen?")) return;
                          await deleteCashMovement(m.id);
                          app.bump();
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {booking && (
        <BookingDialog
          kind={booking}
          onClose={() => setBooking(null)}
          onSave={async (amount, note) => {
            try {
              await addCashMovement(booking, amount, note, app.user.name);
              setBooking(null);
              app.bump();
              toast("ok", `${CASH_KIND_LABEL[booking]} ${fmtCents(amount)} gebucht.`);
            } catch (e) {
              toast("err", e instanceof Error ? e.message : String(e));
            }
          }}
        />
      )}
      {counting && cash && (
        <CountDialog
          expected={cash.expected}
          confirmLabel="Fertig"
          onClose={() => setCounting(false)}
          onDone={(counted) => {
            setCounting(false);
            const d = counted - cash.expected;
            toast(d === 0 ? "ok" : "warn", d === 0 ? "Die Kasse stimmt." : `Differenz: ${fmtCents(d)} (gezählt ${fmtCents(counted)}, Soll ${fmtCents(cash.expected)})`);
          }}
        />
      )}
    </div>
  );
}

function BookingDialog({ kind, onSave, onClose }: { kind: CashKind; onSave: (amount: number, note: string | null) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const [note, setNote] = useState(REASONS[kind][0]);
  const cents = parseEuro(text);
  const save = () => cents && cents > 0 && onSave(cents, note.trim() || null);
  return (
    <Modal
      title={CASH_KIND_LABEL[kind]}
      icon={kind === "entnahme" ? ArrowUpCircle : kind === "einlage" ? ArrowDownCircle : PiggyBank}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" disabled={!cents} onClick={save}>
            Buchen
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Betrag (€)" htmlFor="cash-amount">
          <input id="cash-amount" autoFocus className="input py-3 text-right text-2xl tabular-nums" inputMode="decimal" value={text} onChange={(e) => setText(centsInputText(e.target.value))} onKeyDown={(e) => e.key === "Enter" && save()} placeholder="0,00" />
        </Field>
        <Field label="Grund" htmlFor="cash-note">
          <input id="cash-note" className="input" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
        </Field>
        <div className="flex flex-wrap gap-2">
          {REASONS[kind].map((r) => (
            <button key={r} type="button" className={`btn btn-sm ${note === r ? "btn-primary" : ""}`} onClick={() => setNote(r)}>
              {r}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
