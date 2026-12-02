import { Database, Server, Settings, ShoppingCart, type LucideIcon } from "lucide-react";
import { fmtClock, fmtDay, useNow } from "../lib/useNow";

export type StartTarget = "kasse" | "server" | "datenbank" | "einstellungen";

function Tile({ icon: Icon, label, hint, onClick, warn }: { icon: LucideIcon; label: string; hint: string; onClick: () => void; warn?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-56 flex-col items-center gap-4 rounded-xl border border-gray-200 bg-white px-6 py-8 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-500 hover:shadow-md"
    >
      <span className="flex h-24 w-24 items-center justify-center rounded-xl bg-slate-900 text-white transition group-hover:bg-brand-600">
        <Icon size={48} strokeWidth={1.5} />
      </span>
      <span className="text-xl font-semibold text-slate-900">{label}</span>
      <span className={`text-center text-xs ${warn ? "font-semibold text-amber-700" : "text-gray-500"}`}>{hint}</span>
    </button>
  );
}

export default function StartView({
  onOpen,
  serverHint,
  serverWarn,
  dbHint,
}: {
  onOpen: (t: StartTarget) => void;
  serverHint: string;
  serverWarn: boolean;
  dbHint: string;
}) {
  const now = useNow();
  return (
    <div className="flex h-full flex-col">
      <div className="border-b-4 border-red-600 bg-white px-6 py-2 text-right text-sm text-gray-500">
        {fmtDay(now)} · <span className="font-semibold text-slate-800 tabular-nums">{fmtClock(now)}</span>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-12 p-6">
        <img src="/logo.png" alt="Singh's Mart" className="h-24 w-auto" />
        <div className="flex flex-wrap justify-center gap-6">
          <Tile icon={ShoppingCart} label="Kasse" hint="Verkaufen, scannen, kassieren" onClick={() => onOpen("kasse")} />
          <Tile icon={Server} label="Server" hint={serverHint} warn={serverWarn} onClick={() => onOpen("server")} />
          <Tile icon={Database} label="Datenbank" hint={dbHint} onClick={() => onOpen("datenbank")} />
        </div>
        <div className="flex flex-col items-center gap-2">
          <button type="button" className="btn" onClick={() => onOpen("einstellungen")}>
            <Settings size={16} /> Einstellungen
          </button>
          <span className="text-xs text-gray-400" data-testid="version">Testkasse Version {__APP_VERSION__}</span>
        </div>
      </div>
    </div>
  );
}
