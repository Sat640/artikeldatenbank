import {
  BarChart3,
  BookOpenText,
  CloudOff,
  FileChartColumn,
  House,
  Lock,
  Maximize,
  Power,
  Moon,
  Package,
  ReceiptText,
  RefreshCw,
  Server,
  Settings,
  ShoppingCart,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { useApp, type Page } from "../lib/app";
import { ROLE_LABEL } from "../lib/users";
import { quitApp, toggleFullscreen } from "../lib/window";

type NavItem = { page: Page; label: string; icon: LucideIcon; show?: (a: ReturnType<typeof useApp>) => boolean };

export const NAV: NavItem[] = [
  { page: "start", label: "Start", icon: House },
  { page: "bons", label: "Bons", icon: ReceiptText },
  { page: "berichte", label: "Berichte", icon: FileChartColumn },
  { page: "kassenbuch", label: "Kassenbuch", icon: BookOpenText },
  { page: "statistik", label: "Statistik", icon: BarChart3, show: (a) => a.can("statistik") },
  { page: "artikel", label: "Artikel", icon: Package, show: (a) => a.can("artikel") },
  { page: "server", label: "Server", icon: Server, show: (a) => a.user.role === "admin" },
  { page: "einstellungen", label: "Einstellungen", icon: Settings },
];

export const PAGE_TITLE: Record<Page, string> = {
  start: "Start",
  kasse: "Kasse",
  bons: "Bonhistorie",
  berichte: "Berichte",
  kassenbuch: "Kassenbuch",
  statistik: "Statistik",
  artikel: "Artikel",
  server: "Server",
  einstellungen: "Einstellungen",
};

const initials = (n: string) =>
  n
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

export default function Shell({ page, children, dark, onToggleDark }: { page: Page; children: React.ReactNode; dark: boolean; onToggleDark: () => void }) {
  const app = useApp();
  const items = NAV.filter((i) => !i.show || i.show(app));
  const s = app.syncStatus;
  // Im Verkaufsbildschirm keine Seitenleiste – zurück geht es über „Home“ (mit PIN)
  const showNav = page !== "kasse";
  return (
    <div className="flex h-full">
      {showNav && <aside className="flex w-[88px] shrink-0 flex-col items-center gap-1 bg-ink py-3 text-ink-muted" aria-label="Hauptnavigation">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white shadow-lg shadow-brand-600/30">
          <ShoppingCart size={22} />
        </div>
        <nav className="flex w-full flex-1 flex-col gap-1 overflow-y-auto px-2">
          {items.map((i) => {
            const I = i.icon;
            const active = i.page === page;
            return (
              <button
                key={i.page}
                type="button"
                onClick={() => app.navigate(i.page)}
                aria-current={active ? "page" : undefined}
                title={PAGE_TITLE[i.page]}
                className={`flex w-full flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-medium transition ${
                  active ? "bg-ink-soft text-white shadow-inner" : "hover:bg-ink-soft/60 hover:text-white"
                }`}
              >
                <I size={20} strokeWidth={active ? 2.2 : 1.8} className={active ? "text-brand-500" : ""} />
                {i.label}
              </button>
            );
          })}
        </nav>
        <div className="flex w-full flex-col items-center gap-1 border-t border-ink-line px-2 pt-2">
          <button type="button" onClick={onToggleDark} className="flex w-full flex-col items-center gap-1 rounded-xl py-2 text-[11px] hover:bg-ink-soft/60 hover:text-white" title="Hell/Dunkel umschalten">
            {dark ? <Sun size={18} /> : <Moon size={18} />}
            {dark ? "Hell" : "Dunkel"}
          </button>
          <button type="button" onClick={() => toggleFullscreen()} className="flex w-full flex-col items-center gap-1 rounded-xl py-2 text-[11px] hover:bg-ink-soft/60 hover:text-white" title="Vollbild ein/aus (F11)">
            <Maximize size={18} />
            Vollbild
          </button>
          <button
            type="button"
            onClick={() => confirm("Kassenprogramm beenden?") && quitApp()}
            className="flex w-full flex-col items-center gap-1 rounded-xl py-2 text-[11px] hover:bg-ink-soft/60 hover:text-white"
            title="Programm beenden"
          >
            <Power size={18} />
            Beenden
          </button>
          <button type="button" onClick={app.lock} className="flex w-full flex-col items-center gap-1 rounded-xl py-2 text-[11px] hover:bg-ink-soft/60 hover:text-white" title="Kasse sperren (F12)">
            <Lock size={18} />
            Sperren
          </button>
          <div className="mt-1 flex flex-col items-center gap-1 pb-1" title={`${app.user.name} · ${ROLE_LABEL[app.user.role]}`}>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600/25 text-xs font-semibold text-white ring-2 ring-brand-500/40">{initials(app.user.name)}</span>
            <span className="max-w-[80px] truncate text-[10px]">{app.user.name}</span>
          </div>
        </div>
      </aside>}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b-2 border-red-600 bg-white px-5">
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">{PAGE_TITLE[page]}</h1>
          <span className="text-sm text-gray-400">·</span>
          <span className="truncate text-sm text-gray-500">{app.settings.shop.name}</span>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={app.sync}
              disabled={app.syncing}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                s?.type === "err"
                  ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
                  : s?.type === "offline"
                    ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300"
                    : "border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100"
              }`}
              title={s?.text ?? "Artikel jetzt synchronisieren"}
            >
              {s?.type === "offline" ? <CloudOff size={13} /> : <RefreshCw size={13} className={app.syncing ? "animate-spin" : ""} />}
              {app.syncing ? "Synchronisiere …" : s?.type === "offline" ? "Offline" : s?.type === "err" ? "Sync-Fehler" : `${app.articleCount} Artikel`}
            </button>
          </div>
        </header>
        <div className="min-h-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
