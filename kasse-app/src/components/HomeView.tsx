import { ArrowRight, BookOpenText, Database, FileChartColumn, KeyRound, Receipt, ReceiptText, Server, ShoppingCart, TrendingUp, Wallet, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { berlinToday, buildStats, fmtCents, type Stats } from "@shared/kasse";
import { fmtDateTimeDe } from "@shared/kassedruck";
import { useApp, type Page } from "../lib/app";
import { openCash, salesInRange } from "../lib/store";
import { fmtClock, fmtDay, useNow } from "../lib/useNow";
import { PasswortDialog } from "../ui/Passwort";
import { Kpi, useToast } from "../ui/ui";

function Tile({ icon: Icon, label, hint, warn, onClick }: { icon: LucideIcon; label: string; hint: string; warn?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group card flex flex-col items-center gap-4 px-6 py-8 text-center transition hover:-translate-y-1 hover:border-brand-500 hover:shadow-lg"
    >
      <span className="flex h-24 w-24 items-center justify-center rounded-2xl bg-ink text-white shadow-lg transition group-hover:bg-brand-600">
        <Icon size={46} strokeWidth={1.5} />
      </span>
      <span className="text-xl font-semibold text-slate-900">{label}</span>
      <span className={`text-xs ${warn ? "font-semibold text-amber-600" : "text-gray-500"}`}>{hint}</span>
    </button>
  );
}

export default function HomeView() {
  const app = useApp();
  const now = useNow();
  const [stats, setStats] = useState<Stats | null>(null);
  const [cash, setCash] = useState<number | null>(null);
  const [askPw, setAskPw] = useState(false);
  const toast = useToast();
  const s = app.settings;

  useEffect(() => {
    const today = berlinToday();
    salesInRange(today, today).then((sales) => setStats(buildStats(sales, [today])));
    openCash().then((c) => setCash(c.expected));
  }, [app.dataVersion]);

  const configured = !!(s.url && s.apiKey);
  const serverHint = !configured
    ? "Noch nicht eingerichtet"
    : app.syncStatus?.type === "offline"
      ? "Offline – letzter Stand wird genutzt"
      : app.syncStatus?.type === "err"
        ? "Sync-Fehler – bitte prüfen"
        : `Verbunden · Stand ${s.lastSync ? fmtDateTimeDe(s.lastSync) : "–"}`;
  const go = (p: Page) => () => app.navigate(p);

  // versteckter Schalter unten links: Löschmodus der Bonhistorie (an mit Passwort, aus mit einem Klick)
  const toggleDelete = () => {
    if (app.deleteMode) {
      app.setDeleteMode(false);
      toast("info", "Löschmodus aus.");
    } else setAskPw(true);
  };

  return (
    <div className="relative h-full">
      <div className="h-full overflow-y-auto">
        <div className="mx-auto max-w-6xl space-y-8 px-6 py-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm text-gray-500">{fmtDay(now)}</div>
              <h2 className="text-3xl font-semibold tracking-tight text-slate-900">Guten Tag, {app.user.name}</h2>
            </div>
            <div className="text-right">
              <div className="text-4xl font-semibold tracking-tight text-slate-900 tabular-nums">{fmtClock(now)}</div>
            </div>
          </div>

          <div className="flex justify-center">
            <div className="rounded-2xl bg-[#fff] px-8 py-5 shadow-sm ring-1 ring-gray-200">
              <img src="/logo.png" alt="Singh's Mart" className="h-20 w-auto" />
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-3">
            <Tile icon={ShoppingCart} label="Kasse" hint="Verkaufen, scannen, kassieren" onClick={go("kasse")} />
            <Tile icon={Server} label="Server" hint={serverHint} warn={!configured || (!!app.syncStatus && app.syncStatus.type !== "ok")} onClick={go(app.user.role === "admin" ? "server" : "start")} />
            <Tile icon={Database} label="Datenbank" hint={`${app.articleCount} Artikel lokal`} onClick={go(app.can("artikel") ? "artikel" : "start")} />
          </div>

          <div>
            <h3 className="mb-3 text-sm font-semibold tracking-wide text-gray-500 uppercase">Heute</h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi icon={TrendingUp} label="Umsatz" value={stats ? fmtCents(stats.revenue) : "–"} hint={stats ? `${stats.items} Artikel verkauft` : undefined} />
              <Kpi icon={Receipt} tone="green" label="Bons" value={stats?.sales ?? "–"} hint={stats?.refunds.count ? `${stats.refunds.count} Storno/Retoure` : "ohne Stornos"} />
              <Kpi icon={ReceiptText} tone="amber" label="Ø Bon" value={stats ? fmtCents(stats.average) : "–"} />
              <Kpi icon={Wallet} tone="gray" label="Kassenbestand (Soll)" value={cash === null ? "–" : fmtCents(cash)} hint="seit dem letzten Z-Bericht" />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { label: "Bonhistorie", icon: ReceiptText, page: "bons" as Page },
              { label: "Z-Bericht erstellen", icon: FileChartColumn, page: "berichte" as Page },
              { label: "Kassenbuch", icon: BookOpenText, page: "kassenbuch" as Page },
            ].map((q) => (
              <button key={q.label} type="button" onClick={go(q.page)} className="card flex items-center gap-3 py-3 text-left transition hover:border-brand-500">
                <q.icon size={18} className="text-brand-600" />
                <span className="flex-1 text-sm font-medium text-slate-900">{q.label}</span>
                <ArrowRight size={16} className="text-gray-400" />
              </button>
            ))}
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={toggleDelete}
        data-testid="loeschmodus"
        aria-label={app.deleteMode ? "Löschmodus ausschalten" : "Löschmodus"}
        aria-pressed={app.deleteMode}
        className={`absolute bottom-3 left-3 z-10 flex h-8 items-center gap-1.5 rounded-full px-2 text-xs transition ${
          app.deleteMode ? "bg-red-600 px-3 font-semibold text-white shadow-md hover:bg-red-700" : "text-gray-300 hover:text-gray-500 dark:text-gray-700"
        }`}
      >
        <KeyRound size={14} />
        {app.deleteMode && "Löschmodus an"}
      </button>
      {askPw && (
        <PasswortDialog
          title="Löschmodus"
          text="Passwort eingeben, um in der Bonhistorie Bons und einzelne Artikel löschen zu können."
          onClose={() => setAskPw(false)}
          onOk={() => {
            setAskPw(false);
            app.setDeleteMode(true);
            toast("warn", "Löschmodus an: In der Bonhistorie können jetzt Bons und Artikel gelöscht werden. Zum Ausschalten unten links erneut tippen.");
          }}
        />
      )}
    </div>
  );
}
