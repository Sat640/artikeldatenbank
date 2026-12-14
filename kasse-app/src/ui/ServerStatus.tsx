import { useApp } from "../lib/app";

/**
 * Verbindung zum Server: grün „Online“, wenn die letzte Synchronisierung geklappt hat, sonst rot „Offline“.
 * Ein Klick synchronisiert die Artikel sofort von Hand.
 */
export default function ServerStatus({ dark = false }: { dark?: boolean }) {
  const app = useApp();
  const s = app.syncStatus;
  const online = s?.type === "ok";
  const connecting = app.syncing && !s;
  const label = connecting ? "Verbinde …" : online ? "Online" : "Offline";
  const title = [
    connecting ? "Verbindung zum Server wird aufgebaut" : online ? "Mit dem Server verbunden" : "Nicht mit dem Server verbunden",
    s?.text ?? (app.settings.url ? "" : "Kein Server eingerichtet (Einstellungen → Server)"),
    `${app.articleCount} Artikel auf der Kasse`,
    "Klicken zum Synchronisieren",
  ]
    .filter(Boolean)
    .join("\n");
  const tone = connecting
    ? dark
      ? "border-ink-line bg-ink-soft text-ink-muted"
      : "border-gray-200 bg-gray-50 text-gray-600"
    : online
      ? dark
        ? "border-green-700/60 bg-green-950/50 text-green-300 hover:bg-green-900/50"
        : "border-green-200 bg-green-50 text-green-700 hover:bg-green-100 dark:border-green-900 dark:bg-green-950/60 dark:text-green-300"
      : dark
        ? "border-red-700/60 bg-red-950/50 text-red-300 hover:bg-red-900/50"
        : "border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300";
  const dot = connecting ? "bg-gray-400" : online ? "bg-green-500" : "bg-red-500";
  return (
    <button
      type="button"
      onClick={app.sync}
      disabled={app.syncing}
      title={title}
      aria-label={`${label} – jetzt synchronisieren`}
      data-testid="server-status"
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold transition disabled:cursor-wait ${tone}`}
    >
      <span className="relative flex h-2.5 w-2.5">
        {(app.syncing || online) && <span className={`absolute inline-flex h-full w-full rounded-full opacity-60 ${dot} ${app.syncing ? "animate-ping" : ""}`} />}
        <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${dot}`} />
      </span>
      {label}
    </button>
  );
}
