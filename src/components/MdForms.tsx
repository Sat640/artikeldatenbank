"use client";

import { noReset } from "@/components/noReset";
import { useActionState, useEffect, useRef } from "react";
import { saveBrand, saveCategory, saveSupplier, type MdState } from "@/app/(app)/stammdaten/actions";
import { VAT_RATES } from "@/lib/calc";

function Msg({ state }: { state: MdState }) {
  if (state.error) return <span className="text-sm text-red-600">{state.error}</span>;
  if (state.ok) return <span className="text-sm text-green-700">{state.ok}</span>;
  return null;
}

export function CategoryForm({ c }: { c?: { id: number; name: string; defaultVatRate: number | null; defaultMarginPercent: string | null } }) {
  const [state, action, pending] = useActionState<MdState, FormData>(saveCategory, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && !c) ref.current?.reset();
  }, [state, c]);
  return (
    <form ref={ref} onSubmit={noReset(action)} className="flex flex-wrap items-center gap-2">
      {c && <input type="hidden" name="id" value={c.id} />}
      <input name="name" defaultValue={c?.name} className="input min-w-40 flex-1" placeholder="Neue Warengruppe, z. B. Molkereiprodukte" required />
      <select name="defaultVatRate" defaultValue={c?.defaultVatRate?.toString() ?? ""} className="input w-32" title="Standard-MwSt">
        <option value="">MwSt –</option>
        {VAT_RATES.map((r) => <option key={r} value={r}>{r} %</option>)}
      </select>
      <input
        name="defaultMarginPercent"
        defaultValue={c?.defaultMarginPercent ? Number(c.defaultMarginPercent).toString().replace(".", ",") : ""}
        className="input w-32"
        placeholder="Marge % auf EK"
        inputMode="decimal"
        title="Standard-Marge (Aufschlag auf den EK) für die VK-Berechnung"
      />
      <button className="btn" disabled={pending}>{c ? "Speichern" : "+ Hinzufügen"}</button>
      <Msg state={state} />
    </form>
  );
}

export function BrandForm({ b }: { b?: { id: number; name: string } }) {
  const [state, action, pending] = useActionState<MdState, FormData>(saveBrand, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && !b) ref.current?.reset();
  }, [state, b]);
  return (
    <form ref={ref} onSubmit={noReset(action)} className="flex flex-wrap items-center gap-2">
      {b && <input type="hidden" name="id" value={b.id} />}
      <input name="name" defaultValue={b?.name} className="input min-w-40 flex-1" placeholder="Neue Marke" required />
      <button className="btn" disabled={pending}>{b ? "Speichern" : "+ Hinzufügen"}</button>
      <Msg state={state} />
    </form>
  );
}

type SupplierValues = {
  id?: number;
  name: string;
  customerNo: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
};

export function SupplierForm({ s }: { s?: SupplierValues }) {
  const [state, action, pending] = useActionState<MdState, FormData>(saveSupplier, {});
  return (
    <form onSubmit={noReset(action)} className="space-y-3">
      {s?.id && <input type="hidden" name="id" value={s.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><label className="label">Name *</label><input name="name" defaultValue={s?.name} className="input" required /></div>
        <div><label className="label">Kundennummer</label><input name="customerNo" defaultValue={s?.customerNo ?? ""} className="input" /></div>
        <div><label className="label">Ansprechpartner</label><input name="contactPerson" defaultValue={s?.contactPerson ?? ""} className="input" /></div>
        <div><label className="label">Telefon</label><input name="phone" defaultValue={s?.phone ?? ""} className="input" type="tel" /></div>
        <div><label className="label">E-Mail</label><input name="email" defaultValue={s?.email ?? ""} className="input" type="email" /></div>
        <div className="sm:col-span-2"><label className="label">Adresse</label><textarea name="address" defaultValue={s?.address ?? ""} className="input" rows={2} /></div>
        <div className="sm:col-span-2"><label className="label">Notizen (Liefertage, Mindestbestellwert …)</label><textarea name="notes" defaultValue={s?.notes ?? ""} className="input" rows={2} /></div>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn btn-primary" disabled={pending}>Speichern</button>
        <Msg state={state} />
      </div>
    </form>
  );
}
