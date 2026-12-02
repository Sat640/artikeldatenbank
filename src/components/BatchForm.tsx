"use client";

import { noReset } from "@/components/noReset";
import { useActionState, useEffect, useRef } from "react";
import { addBatch, type FormState } from "@/app/(app)/artikel/actions";

export default function BatchForm({ articleId, suppliers, defaultSupplier, today }: { articleId: number; suppliers: string[]; defaultSupplier: string; today: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addBatch, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);
  return (
    <form ref={formRef} onSubmit={noReset(action)} className="space-y-3">
      <input type="hidden" name="articleId" value={articleId} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="label">MHD</label>
          <input type="date" name="bestBefore" className="input" />
        </div>
        <div>
          <label className="label">Menge (Stück) *</label>
          <input name="quantity" className="input" inputMode="numeric" required defaultValue="" placeholder="z. B. 24" />
        </div>
        <div>
          <label className="label">Charge / Los-Nr.</label>
          <input name="batchNo" className="input" />
        </div>
        <div>
          <label className="label">Wareneingang</label>
          <input type="date" name="receivedAt" className="input" defaultValue={today} />
        </div>
        <div>
          <label className="label">Lieferant</label>
          <input name="supplier" className="input" list="batch-supplier-list" defaultValue={defaultSupplier} />
          <datalist id="batch-supplier-list">{suppliers.map((s) => <option key={s} value={s} />)}</datalist>
        </div>
        <div>
          <label className="label">EK netto dieser Lieferung</label>
          <input name="purchasePriceNet" className="input" inputMode="decimal" />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Notiz</label>
          <input name="note" className="input" />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn btn-primary" disabled={pending}>+ Charge hinzufügen</button>
        {state.error && <span className="text-sm text-red-600">{state.error}</span>}
        {state.ok && <span className="text-sm text-green-700">{state.ok}</span>}
      </div>
    </form>
  );
}
