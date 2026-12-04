import { ArrowLeft, ArrowRight, Check, Pencil, Plus, Scissors, Trash2 } from "lucide-react";
import { useState } from "react";
import { centsInputText, fmtCents, parseEuro } from "@shared/kasse";
import { SERVICE_VAT, type Service } from "../lib/settings";
import { HOTKEY_COLORS, type HotkeyColor } from "../lib/store";
import { Field, Modal, keepFocus } from "../ui/ui";
import { HOTKEY_CLASS } from "./KasseView";

const COLOR_LABEL: Record<HotkeyColor, string> = {
  blau: "Blau",
  gruen: "Grün",
  gelb: "Gelb",
  rot: "Rot",
  lila: "Lila",
  grau: "Grau",
  tuerkis: "Türkis",
  orange: "Orange",
};

let counter = 0;
const newId = () => `svc-${Date.now().toString(36)}-${(counter++).toString(36)}`;

/** Buttons der Augenbrauen-Kasse; Administratoren können sie direkt hier anlegen, ändern, verschieben und löschen */
export default function ServiceGrid({
  services,
  canEdit,
  onPick,
  onSave,
}: {
  services: Service[];
  canEdit: boolean;
  onPick: (s: Service) => void;
  onSave: (list: Service[]) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<Partial<Service> | null>(null);

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= services.length) return;
    const next = [...services];
    [next[i], next[j]] = [next[j], next[i]];
    void onSave(next);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
          <Scissors size={18} className="text-brand-600" /> Augenbrauen
        </h2>
        <span className="text-sm text-gray-500">Service antippen · MwSt {SERVICE_VAT} %</span>
        {canEdit && (
          <button type="button" onMouseDown={keepFocus} className={`btn btn-sm ml-auto ${editing ? "btn-primary" : ""}`} onClick={() => setEditing((v) => !v)}>
            {editing ? (
              <>
                <Check size={14} /> Fertig
              </>
            ) : (
              <>
                <Pencil size={14} /> Buttons bearbeiten
              </>
            )}
          </button>
        )}
      </div>

      {services.length === 0 && !editing ? (
        <div className="flex flex-col items-center rounded-xl border-2 border-dashed border-gray-300 p-10 text-center">
          <p className="text-gray-600">Noch keine Service-Buttons angelegt.</p>
          <p className="mt-1 text-sm text-gray-500">Zum Beispiel „Augenbrauen zupfen“ für 12,00 €.</p>
          {canEdit ? (
            <button type="button" className="btn btn-primary mt-4" onClick={() => setDialog({ color: "lila" })}>
              <Plus size={16} /> Ersten Button anlegen
            </button>
          ) : (
            <p className="mt-3 text-sm text-gray-500">Buttons kann ein Administrator anlegen.</p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-2.5" data-testid="service-buttons">
          {services.map((svc, i) => (
            <div key={svc.id} className="relative">
              <button
                type="button"
                onMouseDown={keepFocus}
                onClick={() => (editing ? setDialog(svc) : onPick(svc))}
                className={`flex h-28 w-full flex-col justify-between rounded-xl border p-3 text-left shadow-sm transition select-none active:scale-[0.97] ${HOTKEY_CLASS[svc.color]} ${editing ? "ring-2 ring-brand-500 ring-offset-2" : ""}`}
              >
                <span className="line-clamp-2 text-base leading-tight font-semibold">{svc.name}</span>
                <span className="text-lg font-bold tabular-nums">{fmtCents(svc.price)}</span>
              </button>
              {editing && (
                <div className="absolute top-1.5 right-1.5 flex gap-1">
                  <button type="button" className="btn btn-sm bg-white/90 px-1.5" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`${svc.name} nach vorne`}>
                    <ArrowLeft size={13} />
                  </button>
                  <button type="button" className="btn btn-sm bg-white/90 px-1.5" disabled={i === services.length - 1} onClick={() => move(i, 1)} aria-label={`${svc.name} nach hinten`}>
                    <ArrowRight size={13} />
                  </button>
                </div>
              )}
            </div>
          ))}
          {editing && (
            <button
              type="button"
              onClick={() => setDialog({ color: "lila" })}
              className="flex h-28 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-gray-300 text-gray-500 transition hover:border-brand-500 hover:text-brand-600"
            >
              <Plus size={22} /> Neuer Button
            </button>
          )}
        </div>
      )}
      {editing && <p className="text-xs text-gray-500">Zum Ändern oder Löschen auf einen Button tippen. Mit den Pfeilen die Reihenfolge ändern.</p>}

      {dialog && (
        <ServiceDialog
          service={dialog}
          onClose={() => setDialog(null)}
          onSave={async (svc) => {
            const exists = services.some((x) => x.id === svc.id);
            await onSave(exists ? services.map((x) => (x.id === svc.id ? svc : x)) : [...services, svc]);
            setDialog(null);
          }}
          onDelete={async (id) => {
            await onSave(services.filter((x) => x.id !== id));
            setDialog(null);
          }}
        />
      )}
    </div>
  );
}

function ServiceDialog({
  service,
  onClose,
  onSave,
  onDelete,
}: {
  service: Partial<Service>;
  onClose: () => void;
  onSave: (s: Service) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [name, setName] = useState(service.name ?? "");
  const [price, setPrice] = useState(service.price ? centsInputText(String(service.price)) : "");
  const [color, setColor] = useState<HotkeyColor>(service.color ?? "lila");
  const cents = parseEuro(price);
  const ok = name.trim().length > 0 && cents !== null && cents > 0;
  const save = () => ok && onSave({ id: service.id ?? newId(), name: name.trim().slice(0, 40), price: cents!, color });
  return (
    <Modal
      title={service.id ? "Service-Button ändern" : "Neuer Service-Button"}
      icon={Scissors}
      onClose={onClose}
      footer={
        <>
          {service.id && (
            <button
              type="button"
              className="btn mr-auto text-red-600"
              onClick={() => confirm(`Button „${service.name}“ löschen?`) && onDelete(service.id!)}
            >
              <Trash2 size={15} /> Löschen
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" disabled={!ok} onClick={save}>
            Speichern
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Name des Service (steht auf Button und Bon)" htmlFor="svc-name">
          <input id="svc-name" autoFocus className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} placeholder="z. B. Augenbrauen zupfen" />
        </Field>
        <Field label="Preis (€)" htmlFor="svc-price" hint={`Inkl. ${SERVICE_VAT} % MwSt. Ziffern laufen in die Cent-Stellen: 1200 = 12,00 €.`}>
          <input
            id="svc-price"
            className="input py-2.5 text-right text-xl tabular-nums"
            inputMode="numeric"
            value={price}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setPrice(centsInputText(e.target.value))}
            onKeyDown={(e) => e.key === "Enter" && save()}
            placeholder="0,00"
          />
        </Field>
        <div>
          <div className="label">Farbe</div>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Farbe">
            {HOTKEY_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={color === c}
                aria-label={COLOR_LABEL[c]}
                title={COLOR_LABEL[c]}
                onClick={() => setColor(c)}
                className={`h-9 w-9 rounded-full border-2 ${HOTKEY_CLASS[c]} ${color === c ? "ring-2 ring-brand-500 ring-offset-2" : ""}`}
              />
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
