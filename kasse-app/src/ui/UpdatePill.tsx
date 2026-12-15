import { RotateCw } from "lucide-react";
import type { UpdateInfo } from "../lib/update";

/** Hinweis „Kasse neu starten“, wenn im laufenden Betrieb ein Update gefunden wurde */
export default function UpdatePill({ info, onClick, large = false }: { info: UpdateInfo; onClick: () => void; large?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="update-hinweis"
      title={`Version ${info.version} ist verfügbar (installiert: ${info.current}). Ein Klick lädt sie und startet die Kasse neu.`}
      className={`inline-flex items-center gap-2 rounded-full bg-brand-600 font-semibold text-white shadow-sm ring-4 ring-brand-600/20 transition hover:bg-brand-700 ${large ? "px-5 py-2.5 text-sm" : "px-3 py-1 text-xs"}`}
    >
      <RotateCw size={large ? 16 : 13} className="animate-[spin_3s_linear_infinite]" />
      Kasse neu starten · Update {info.version}
    </button>
  );
}
