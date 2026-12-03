import { Archive, BadgePercent, Euro, PackagePlus, PauseCircle, PlayCircle, Recycle, Tag, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { discountAmount, fmtCents, parseEuro, type DiscountRule } from "@shared/kasse";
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
            onChange={(e) => setText(e.target.value.replace(/[^0-9,.]/g, ""))}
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
          onChange={(e) => setText(e.target.value.replace(/[^0-9,.]/g, ""))}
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
            <input id="free-price" ref={ref} className="input py-2.5 text-right text-xl tabular-nums" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value.replace(/[^0-9,.]/g, ""))} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="0,00" />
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
            <input id="lg-per" className="input py-2.5 text-right text-xl tabular-nums" inputMode="decimal" value={per} onChange={(e) => setPer(e.target.value.replace(/[^0-9,.]/g, ""))} onKeyDown={(e) => e.key === "Enter" && add()} />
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

// ---------------------------------------------------------------- Parken

export function ParkDialog({ onPark, onClose }: { onPark: (note: string) => void; onClose: () => void }) {
  const [note, setNote] = useState("");
  const ref = useAutofocus<HTMLInputElement>();
  return (
    <Modal
      title="Bon parken"
      icon={PauseCircle}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onPark(note.trim())}>
            Parken
          </button>
        </>
      }
    >
      <Field label="Notiz (optional)" hint="Z. B. Name des Kunden. Der Bon kann später fortgesetzt werden." htmlFor="park-note">
        <input id="park-note" ref={ref} className="input" maxLength={60} value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onPark(note.trim())} />
      </Field>
    </Modal>
  );
}

export function ParkedDialog({ onResume, onDelete, onClose }: { onResume: (p: Parked) => void; onDelete: (p: Parked) => void; onClose: () => void }) {
  const [list, setList] = useState<Parked[] | null>(null);
  useEffect(() => {
    listParked().then(setList);
  }, []);
  return (
    <Modal title="Geparkte Bons" icon={Archive} onClose={onClose} width="max-w-2xl">
      {!list ? (
        <p className="text-sm text-gray-500">Lädt …</p>
      ) : list.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-500">Keine geparkten Bons.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {list.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="font-medium text-slate-900">
                  {p.note || `Bon von ${p.cashier}`} <span className="text-sm font-normal text-gray-500">· {p.items} Artikel</span>
                </div>
                <div className="text-xs text-gray-500">
                  {fmtDateTimeDe(p.created_at)} · {p.cashier}
                </div>
              </div>
              <div className="text-right font-semibold tabular-nums">{fmtCents(p.total)}</div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onResume(p)}>
                <PlayCircle size={14} /> Fortsetzen
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm text-red-600"
                onClick={() => {
                  if (confirm("Geparkten Bon verwerfen?")) {
                    onDelete(p);
                    setList((l) => l?.filter((x) => x.id !== p.id) ?? null);
                  }
                }}
                aria-label="Geparkten Bon verwerfen"
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
