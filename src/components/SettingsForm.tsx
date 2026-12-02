"use client";

import { noReset } from "@/components/noReset";
import { useActionState, useMemo, useState } from "react";
import { saveSettingsAction, type SState } from "@/app/(app)/einstellungen/actions";
import { ROUNDINGS, type Rounding } from "@/lib/calc";
import type { LabelData, LabelOptions } from "@/lib/label";
import LabelPrinter from "./LabelPrinter";

type S = {
  shopName: string;
  defaultWarnDays: number;
  labelOffsetX: number;
  labelOffsetY: number;
  labelDarkness: number | null;
  labelShowDate: boolean;
  labelShowShop: boolean;
  defaultRounding: Rounding;
};

const SAMPLE: LabelData = {
  name: "Frische Vollmilch 3,5 % Fett",
  brand: "Musterhof",
  content: "500 ml",
  price: 1.0,
  basePrice: "1 l = 2,00 €",
  ean: "4012345678901",
  articleNo: "1001",
  date: "",
};

export default function SettingsForm({ initial, dateStr }: { initial: S; dateStr: string }) {
  const [state, action, pending] = useActionState<SState, FormData>(saveSettingsAction, {});
  const [v, setV] = useState(initial);
  const opts: LabelOptions = useMemo(
    () => ({
      offsetX: v.labelOffsetX,
      offsetY: v.labelOffsetY,
      darkness: v.labelDarkness ?? undefined,
      showDate: v.labelShowDate,
      shopName: v.labelShowShop ? v.shopName || null : null,
    }),
    [v],
  );
  const items = useMemo(() => [{ id: 0, data: { ...SAMPLE, date: dateStr }, copies: 1 }], [dateStr]);

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <form onSubmit={noReset(action)} className="card space-y-4">
        <h2 className="h2">Allgemein</h2>
        <div>
          <label className="label">Name des Geschäfts</label>
          <input name="shopName" className="input" value={v.shopName} onChange={(e) => setV({ ...v, shopName: e.target.value })} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">MHD-Warnung (Tage vorher)</label>
            <input name="defaultWarnDays" className="input" inputMode="numeric" value={v.defaultWarnDays} onChange={(e) => setV({ ...v, defaultWarnDays: Number(e.target.value) || 0 })} />
          </div>
          <div>
            <label className="label">Standard-Preisrundung</label>
            <select name="defaultRounding" className="input" value={v.defaultRounding} onChange={(e) => setV({ ...v, defaultRounding: e.target.value as Rounding })}>
              {ROUNDINGS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
        </div>

        <h2 className="h2 pt-2">Etikett (Zebra GK420, 80 × 34 mm)</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label">Versatz X (Punkte)</label>
            <input name="labelOffsetX" className="input" inputMode="numeric" value={v.labelOffsetX} onChange={(e) => setV({ ...v, labelOffsetX: Number(e.target.value) || 0 })} />
          </div>
          <div>
            <label className="label">Versatz Y (Punkte)</label>
            <input name="labelOffsetY" className="input" inputMode="numeric" value={v.labelOffsetY} onChange={(e) => setV({ ...v, labelOffsetY: Number(e.target.value) || 0 })} />
          </div>
          <div>
            <label className="label">Dunkelheit 0–30</label>
            <input
              name="labelDarkness"
              className="input"
              inputMode="numeric"
              placeholder="Drucker"
              value={v.labelDarkness ?? ""}
              onChange={(e) => setV({ ...v, labelDarkness: e.target.value === "" ? null : Number(e.target.value) })}
            />
          </div>
        </div>
        <p className="text-xs text-gray-500">8 Punkte = 1 mm. Wenn der Druck verschoben ist, hier korrigieren (negativ = nach links/oben).</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="labelShowDate" checked={v.labelShowDate} onChange={(e) => setV({ ...v, labelShowDate: e.target.checked })} />
          Druckdatum auf dem Etikett
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="labelShowShop" checked={v.labelShowShop} onChange={(e) => setV({ ...v, labelShowShop: e.target.checked })} />
          Geschäftsname auf dem Etikett
        </label>
        <div className="flex items-center gap-3">
          <button className="btn btn-primary" disabled={pending}>Speichern</button>
          {state.error && <span className="text-sm text-red-600">{state.error}</span>}
          {state.ok && <span className="text-sm text-green-700">{state.ok}</span>}
        </div>
      </form>

      <div className="card space-y-3">
        <h2 className="h2">Testetikett</h2>
        <p className="text-sm text-gray-500">Zum Ausrichten ein Muster-Etikett drucken (mit den Werten links, auch ungespeichert).</p>
        <LabelPrinter items={items} options={opts} />
      </div>
    </div>
  );
}
