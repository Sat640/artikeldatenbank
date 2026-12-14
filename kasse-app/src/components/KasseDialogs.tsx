import { Archive, BadgePercent, Banknote, Euro, PackagePlus, Recycle, ScanLine, Tag, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { centsInputText, discountAmount, finalizeLines, fmtCents, lineTotal, parseEuro, type DiscountRule } from "@shared/kasse";
import { fmtDateTimeDe } from "@shared/kassedruck";
import { listParked, type Parked } from "../lib/store";
import { Field, Modal, Segmented } from "../ui/ui";

const VAT_OPTIONS = [
  { value: "19", label: "19 %" },
  { value: "7", label: "7 %" },
  { value: "0", label: "0 %" },
];

function useAutofocus<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    requestAnimationFrame(() => {
      ref.current?.focus();
      if (ref.current instanceof HTMLInputElement) ref.current.select();
    });
  }, []);
  return ref;
}

// ---------------------------------------------------------------- Rabatt

export function DiscountDialog({
  title,
  base,
  initial,
  presets,
  maxPct,
  onApply,
  onClose,
}: {
  title: string;
  base: number; // Grundbetrag in Cent
  initial: DiscountRule | null;
  presets: number[];
  maxPct: number | null; // null = unbegrenzt
  onApply: (r: DiscountRule | null) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<DiscountRule["kind"]>(initial?.kind ?? "prozent");
  const [text, setText] = useState(initial ? (initial.kind === "prozent" ? String(initial.value).replace(".", ",") : (initial.value / 100).toFixed(2).replace(".", ",")) : "");
  const ref = useAutofocus<HTMLInputElement>();
  const value = kind === "prozent" ? Number(text.replace(",", ".")) : (parseEuro(text) ?? NaN);
  const rule: DiscountRule | null = Number.isFinite(value) && value > 0 ? { kind, value } : null;
  const amount = discountAmount(base, rule);
  const pct = base > 0 ? (amount / base) * 100 : 0;
  const tooHigh = maxPct !== null && pct > maxPct + 1e-9;
  const invalid = rule !== null && kind === "prozent" && value > 100;
  const apply = () => {
    if (!rule || tooHigh || invalid) return;
    onApply(rule);
  };
  return (
    <Modal
      title={title}
      icon={BadgePercent}
      onClose={onClose}
      footer={
        <>
          {initial && (
            <button type="button" className="btn mr-auto text-red-600" onClick={() => onApply(null)}>
              <Trash2 size={15} /> Rabatt entfernen
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" disabled={!rule || tooHigh || invalid} onClick={apply}>
            Übernehmen
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented
          label="Art des Rabatts"
          value={kind}
          onChange={(k) => {
            setKind(k);
            setText("");
            ref.current?.focus();
          }}
          options={[
            { value: "prozent", label: "Prozent", icon: BadgePercent },
            { value: "betrag", label: "Betrag", icon: Euro },
          ]}
        />
        <Field label={kind === "prozent" ? "Rabatt in %" : "Rabatt in €"} htmlFor="rabatt">
          <input
            id="rabatt"
            ref={ref}
            className="input py-3 text-right text-2xl tabular-nums"
            inputMode="decimal"
            value={text}
            onChange={(e) => setText(kind === "prozent" ? e.target.value.replace(/[^0-9,.]/g, "") : centsInputText(e.target.value))}
            onKeyDown={(e) => e.key === "Enter" && apply()}
            placeholder={kind === "prozent" ? "10" : "0,50"}
          />
        </Field>
        {kind === "prozent" && (
          <div className="flex flex-wrap gap-2">
            {presets.map((p) => (
              <button key={p} type="button" className={`btn ${text === String(p) ? "btn-primary" : ""}`} onClick={() => setText(String(p))}>
                {p} %
              </button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-3 gap-2 rounded-lg bg-gray-50 p-3 text-sm">
          <div>
            <div className="text-xs text-gray-500">Vorher</div>
            <div className="font-semibold tabular-nums">{fmtCents(base)}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Rabatt</div>
            <div className="font-semibold text-red-600 tabular-nums">−{fmtCents(amount)}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Nachher</div>
            <div className="font-semibold text-green-600 tabular-nums">{fmtCents(base - amount)}</div>
          </div>
        </div>
        {tooHigh && <p className="alert-err">Höchstens {maxPct} % Rabatt erlaubt. Für mehr bitte einen Administrator anmelden.</p>}
        {invalid && <p className="alert-err">Mehr als 100 % geht nicht.</p>}
        <p className="text-xs text-gray-500">Pfand wird nie rabattiert. Bon-Rabatte werden für die MwSt anteilig auf die Artikel verteilt.</p>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- Preis ändern

export function PriceDialog({ name, price, onApply, onClose }: { name: string; price: number; onApply: (cents: number) => void; onClose: () => void }) {
  const [text, setText] = useState((price / 100).toFixed(2).replace(".", ","));
  const ref = useAutofocus<HTMLInputElement>();
  const cents = parseEuro(text);
  return (
    <Modal
      title="Preis ändern"
      icon={Tag}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" disabled={cents === null} onClick={() => cents !== null && onApply(cents)}>
            Übernehmen
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-gray-600">
          Neuer Stückpreis für <strong className="text-slate-900">{name}</strong> (bisher {fmtCents(price)}). Gilt nur für diesen Verkauf.
        </p>
        <input
          ref={ref}
          className="input py-3 text-right text-2xl tabular-nums"
          inputMode="decimal"
          aria-label="Neuer Preis"
          value={text}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setText(centsInputText(e.target.value))}
          onKeyDown={(e) => e.key === "Enter" && cents !== null && onApply(cents)}
        />
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- Freier Artikel

export function FreeItemDialog({
  defaultVat,
  initialAmount,
  onAdd,
  onClose,
}: {
  defaultVat: number;
  initialAmount: number | null;
  onAdd: (v: { name: string; price: number; vat: number; quantity: number }) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [text, setText] = useState(initialAmount ? (initialAmount / 100).toFixed(2).replace(".", ",") : "");
  const [vat, setVat] = useState(String(defaultVat));
  const [qty, setQty] = useState("1");
  const ref = useAutofocus<HTMLInputElement>();
  const price = parseEuro(text);
  const q = Math.trunc(Number(qty));
  const ok = price !== null && price > 0 && q >= 1 && q <= 999;
  const add = () => ok && onAdd({ name: name.trim() || `Sonstiges ${vat} %`, price: price!, vat: Number(vat), quantity: q });
  return (
    <Modal
      title="Freier Artikel"
      icon={PackagePlus}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" disabled={!ok} onClick={add}>
            Hinzufügen
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-[1fr_96px] gap-3">
          <Field label="Preis (€)" htmlFor="free-price">
            <input id="free-price" ref={ref} className="input py-2.5 text-right text-xl tabular-nums" inputMode="decimal" value={text} onFocus={(e) => e.target.select()} onChange={(e) => setText(centsInputText(e.target.value))} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="0,00" />
          </Field>
          <Field label="Menge" htmlFor="free-qty">
            <input id="free-qty" className="input py-2.5 text-right text-xl tabular-nums" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))} onKeyDown={(e) => e.key === "Enter" && add()} />
          </Field>
        </div>
        <Field label="Bezeichnung (optional)" htmlFor="free-name">
          <input id="free-name" className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={`Sonstiges ${vat} %`} onKeyDown={(e) => e.key === "Enter" && add()} />
        </Field>
        <div>
          <div className="label">MwSt</div>
          <Segmented label="MwSt" value={vat} onChange={setVat} options={VAT_OPTIONS} />
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- Leergut

export function LeergutDialog({ defaultVat, onAdd, onClose }: { defaultVat: number; onAdd: (v: { perPiece: number; quantity: number; vat: number; name: string }) => void; onClose: () => void }) {
  const [per, setPer] = useState("0,25");
  const [qty, setQty] = useState("1");
  const [vat, setVat] = useState(String(defaultVat));
  const ref = useAutofocus<HTMLInputElement>();
  const cents = parseEuro(per);
  const q = Math.trunc(Number(qty));
  const ok = cents !== null && cents > 0 && q >= 1 && q <= 999;
  const add = () => ok && onAdd({ perPiece: cents!, quantity: q, vat: Number(vat), name: "Leergut" });
  return (
    <Modal
      title="Leergut zurücknehmen"
      icon={Recycle}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" disabled={!ok} onClick={add}>
            {ok ? `−${fmtCents(cents! * q)} buchen` : "Buchen"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {[
            ["0,08", "Mehrweg Glas"],
            ["0,15", "Mehrweg"],
            ["0,25", "Einweg"],
            ["3,10", "Kasten"],
          ].map(([v, l]) => (
            <button key={v} type="button" className={`btn ${per === v ? "btn-primary" : ""}`} onClick={() => setPer(v)}>
              {v} € <span className="text-xs opacity-75">{l}</span>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Anzahl" htmlFor="lg-qty">
            <input id="lg-qty" ref={ref} className="input py-2.5 text-right text-xl tabular-nums" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))} onKeyDown={(e) => e.key === "Enter" && add()} />
          </Field>
          <Field label="Pfand je Stück (€)" htmlFor="lg-per">
            <input id="lg-per" className="input py-2.5 text-right text-xl tabular-nums" inputMode="decimal" value={per} onFocus={(e) => e.target.select()} onChange={(e) => setPer(centsInputText(e.target.value))} onKeyDown={(e) => e.key === "Enter" && add()} />
          </Field>
        </div>
        <div>
          <div className="label">MwSt auf das Pfand</div>
          <Segmented label="MwSt" value={vat} onChange={setVat} options={VAT_OPTIONS} />
        </div>
        <p className="text-xs text-gray-500">Leergut wird als negative Position gebucht. Ist die Summe negativ, wird der Betrag ausgezahlt.</p>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- Geparkte Bons

export function ParkedDialog({ onResume, onDelete, onClose }: { onResume: (p: Parked, pay: boolean) => void; onDelete: (p: Parked) => void; onClose: () => void }) {
  const [list, setList] = useState<Parked[] | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => {
    listParked().then((l) => {
      setList(l);
      setSel(l[0]?.id ?? null);
    });
  }, []);
  const p = list?.find((x) => x.id === sel) ?? null;
  const lines = p ? finalizeLines(p.data.lines, p.data.cartDiscount) : [];
  const time = (iso: string) => new Date(iso).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  return (
    <Modal title="Geparkte Bons" icon={Archive} onClose={onClose} width="max-w-4xl">
      {!list ? (
        <p className="text-sm text-gray-500">Lädt …</p>
      ) : list.length === 0 ? (
        <p className="py-10 text-center text-sm text-gray-500">Keine geparkten Bons.</p>
      ) : (
        <div className="grid min-h-[420px] grid-cols-[280px_1fr] gap-4">
          <ul className="space-y-1.5 overflow-y-auto pr-1" aria-label="Geparkte Bons">
            {list.map((x, i) => (
              <li key={x.id}>
                <button
                  type="button"
                  onClick={() => setSel(x.id)}
                  aria-current={sel === x.id}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                    sel === x.id ? "border-brand-500 bg-brand-50 ring-2 ring-brand-500/20" : "border-gray-200 bg-white hover:border-brand-500"
                  }`}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink text-sm font-semibold text-white">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900">{x.note || `Geparkt um ${time(x.created_at)}`}</span>
                    <span className="block text-xs text-gray-500">
                      {x.items} Artikel · {x.cashier}
                    </span>
                  </span>
                  <span className="text-sm font-semibold text-slate-900 tabular-nums">{fmtCents(x.total)}</span>
                </button>
              </li>
            ))}
          </ul>
          {p && (
            <div className="flex min-h-0 flex-col rounded-xl border border-gray-200">
              <div className="flex items-end justify-between border-b border-gray-200 px-4 py-3">
                <div>
                  <div className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Betrag</div>
                  <div className="text-4xl font-bold text-slate-900 tabular-nums">{fmtCents(p.total)}</div>
                </div>
                <div className="text-right text-xs text-gray-500">
                  {fmtDateTimeDe(p.created_at)}
                  <br />
                  {p.cashier}
                </div>
              </div>
              <ul className="max-h-72 min-h-0 flex-1 divide-y divide-gray-100 overflow-y-auto" aria-label="Artikel im geparkten Bon">
                {lines.map((l, i) => (
                  <li key={i} className="flex items-start gap-2 px-4 py-2 text-sm">
                    <span className="w-9 shrink-0 font-semibold text-slate-900 tabular-nums">{l.quantity}×</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-slate-900">{l.name}</span>
                      {!!l.discount && <span className="block text-xs text-red-600">Rabatt −{fmtCents(l.discount)}</span>}
                    </span>
                    <span className="font-semibold text-slate-900 tabular-nums">{fmtCents(lineTotal(l))}</span>
                  </li>
                ))}
              </ul>
              <div className="grid grid-cols-3 gap-2 border-t border-gray-200 p-3">
                <button type="button" className="btn btn-success py-3" onClick={() => onResume(p, true)}>
                  <Banknote size={18} /> Abkassieren
                </button>
                <button type="button" className="btn btn-primary py-3" onClick={() => onResume(p, false)}>
                  <ScanLine size={18} /> Bearbeiten
                </button>
                <button
                  type="button"
                  className="btn py-3 text-red-600"
                  onClick={() => {
                    if (!confirm("Geparkten Bon löschen?")) return;
                    onDelete(p);
                    const rest = list.filter((x) => x.id !== p.id);
                    setList(rest);
                    setSel(rest[0]?.id ?? null);
                  }}
                >
                  <Trash2 size={18} /> Löschen
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

/** Aktuellen (noch nicht abgeschlossenen) Bon löschen – mit Bestätigung */
export function ClearBonDialog({ count, total, onClose, onConfirm }: { count: number; total: number; onClose: () => void; onConfirm: () => void }) {
  return (
    <Modal
      title="Aktuellen Bon löschen?"
      icon={Trash2}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-lg" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-lg bg-red-600 text-white hover:bg-red-700" onClick={onConfirm} autoFocus>
            <Trash2 size={16} /> Bon löschen
          </button>
        </>
      }
    >
      <p className="text-base text-gray-700">
        Alle {count} Artikel im Warenkorb über <strong className="tabular-nums">{fmtCents(total)}</strong> werden entfernt. Es wird kein Bon gespeichert oder gedruckt.
      </p>
    </Modal>
  );
}
