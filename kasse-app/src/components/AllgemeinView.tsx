import { Save } from "lucide-react";
import { useEffect, useState } from "react";
import type { Settings } from "../lib/store";

/** Kassierer, Ladenname auf dem Bon, automatischer Bondruck */
export default function AllgemeinView({ settings, onSave }: { settings: Settings; onSave: (v: { cashiers: string; shopNameOverride: string; autoPrint: string }) => Promise<void> }) {
  const [cashiers, setCashiers] = useState(settings.cashiers.join("\n"));
  const [shop, setShop] = useState(settings.shopNameOverride);
  const [autoPrint, setAutoPrint] = useState(settings.autoPrint);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setCashiers(settings.cashiers.join("\n"));
    setShop(settings.shopNameOverride);
    setAutoPrint(settings.autoPrint);
  }, [settings]);

  return (
    <div className="max-w-2xl space-y-4">
      <div className="card space-y-4">
        <div>
          <label className="label" htmlFor="kassierer">Kassierer (einer pro Zeile)</label>
          <textarea id="kassierer" className="input min-h-28" value={cashiers} onChange={(e) => setCashiers(e.target.value)} />
          <p className="mt-1 text-xs text-gray-500">Der aktive Kassierer wird unten auf dem Kassenbildschirm gewählt und steht auf Bon und Z-Bericht.</p>
        </div>
        <div>
          <label className="label" htmlFor="shop">Ladenname auf dem Bon</label>
          <input id="shop" className="input" placeholder="leer = Name aus der Artikeldatenbank" value={shop} onChange={(e) => setShop(e.target.value)} maxLength={60} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={autoPrint} onChange={(e) => setAutoPrint(e.target.checked)} /> Bon nach jedem Verkauf automatisch drucken
        </label>
        {saved && <p className="alert-ok">Gespeichert.</p>}
        <button
          type="button"
          className="btn btn-primary"
          onClick={async () => {
            await onSave({ cashiers, shopNameOverride: shop.trim(), autoPrint: autoPrint ? "1" : "0" });
            setSaved(true);
          }}
        >
          <Save size={16} /> Speichern
        </button>
      </div>
      <div className="card space-y-1 text-sm text-gray-600">
        <h2 className="h2 mb-2">Bondrucker</h2>
        <p>Gedruckt wird über den Windows-Druckdialog. Dort den 80-mm-Bondrucker wählen, Ränder „Keine“ und Skalierung 100 %.</p>
      </div>
    </div>
  );
}
