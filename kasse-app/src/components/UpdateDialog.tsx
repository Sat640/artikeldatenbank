import { CircleAlert, Download, LoaderCircle, RefreshCw } from "lucide-react";
import { useState } from "react";
import { installUpdate, type UpdateInfo } from "../lib/update";

const mb = (n: number) => `${(n / 1024 / 1024).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;

/**
 * Hinweis „Update erforderlich“ beim Start. Ein Klick lädt die neue Version von GitHub und installiert sie.
 * Weiterarbeiten ohne Update geht nur, wenn `optional` gesetzt ist oder der Download fehlschlägt.
 */
export default function UpdateDialog({ info, optional = false, onLater }: { info: UpdateInfo; optional?: boolean; onLater: () => void }) {
  const [state, setState] = useState<"bereit" | "laden" | "start" | "fehler">("bereit");
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: info.size });
  const [error, setError] = useState("");
  const total = progress.total || info.size;
  const pct = total > 0 ? Math.min(100, Math.round((progress.done / total) * 100)) : 0;

  const start = async () => {
    setState("laden");
    setError("");
    setProgress({ done: 0, total: info.size });
    try {
      await installUpdate(info, (done, t) => setProgress({ done, total: t }));
      setState("start");
    } catch (e) {
      setError(String(e).replace(/^Error:\s*/, ""));
      setState("fehler");
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
      <div role="dialog" aria-modal="true" aria-label="Update" className="w-full max-w-lg overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-gray-200 px-5 py-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
            <Download size={20} />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{optional ? "Kasse neu starten – Update verfügbar" : "Update erforderlich"}</h2>
            <p className="text-sm text-gray-500">
              Neue Version <strong className="text-slate-900">{info.version}</strong> · installiert ist {info.current}
            </p>
          </div>
        </div>

        <div className="space-y-4 px-5 py-4 text-sm text-gray-700">
          {state === "bereit" && (
            <>
              <p>
                {optional ? "Während die Kasse lief, ist eine neue Version erschienen. Am besten zwischen zwei Kunden aktualisieren: " : "Eine neue Version der Kasse ist erschienen. "}
                Ein Klick lädt sie herunter und installiert sie. Die Kasse startet danach von selbst neu.
              </p>
              <p className="rounded-lg bg-green-50 px-3 py-2 text-green-800 dark:bg-green-950/50 dark:text-green-300">
                Alle Daten bleiben erhalten: Verkäufe, Z-Berichte, Kassenbuch, Benutzer, Schnelltasten und Einstellungen. Vorher wird automatisch eine Sicherung angelegt.
              </p>
            </>
          )}
          {(state === "laden" || state === "start") && (
            <div className="space-y-2" aria-live="polite">
              <div className="flex items-center gap-2 font-medium text-slate-900">
                <LoaderCircle size={16} className="animate-spin text-brand-600" />
                {state === "laden" ? (pct < 100 ? "Update wird heruntergeladen …" : "Download fertig, Prüfsumme wird kontrolliert …") : "Installation startet – die Kasse schließt sich und startet neu."}
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-gray-200">
                <div className="h-full rounded-full bg-brand-600 transition-[width]" style={{ width: `${state === "start" ? 100 : pct}%` }} data-testid="update-fortschritt" />
              </div>
              <div className="text-xs text-gray-500 tabular-nums">
                {mb(progress.done)} von {mb(total)} · {state === "start" ? 100 : pct} %
              </div>
            </div>
          )}
          {state === "fehler" && (
            <p className="alert-err flex items-start gap-2">
              <CircleAlert size={16} className="mt-0.5 shrink-0" />
              <span>{error || "Das Update ist fehlgeschlagen."} Die Kasse funktioniert weiter mit Version {info.current}.</span>
            </p>
          )}
        </div>

        {state !== "laden" && state !== "start" && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 bg-gray-50 px-5 py-3">
            {(optional || state === "fehler") && (
              <button type="button" className="btn" onClick={onLater}>
                {state === "fehler" ? "Ohne Update weiterarbeiten" : "Später"}
              </button>
            )}
            <button type="button" className="btn btn-primary btn-lg" onClick={start} autoFocus>
              {state === "fehler" ? (
                <>
                  <RefreshCw size={16} /> Erneut versuchen
                </>
              ) : (
                <>
                  <Download size={16} /> {optional ? "Jetzt aktualisieren und neu starten" : "Herunterladen und installieren"}
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
