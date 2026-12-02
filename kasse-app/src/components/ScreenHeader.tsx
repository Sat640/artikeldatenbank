import { House } from "lucide-react";

/** Kopfzeile jedes Bildschirms mit roter Trennlinie */
export default function ScreenHeader({ title, onHome, children }: { title: string; onHome?: () => void; children?: React.ReactNode }) {
  return (
    <header className="flex items-center gap-3 border-b-4 border-red-600 bg-white px-4 py-2.5">
      {onHome && (
        <button type="button" className="btn btn-ghost px-2" onClick={onHome} title="Zum Startbildschirm" aria-label="Zum Startbildschirm">
          <House size={20} />
        </button>
      )}
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
      <span className="rounded border border-red-300 px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-red-700 uppercase" title="Testkasse – kein gültiger Beleg">
        Testkasse
      </span>
      <div className="ml-auto flex items-center gap-3">{children}</div>
    </header>
  );
}
