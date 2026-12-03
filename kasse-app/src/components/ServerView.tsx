import { CheckCircle2, CloudOff, Eye, EyeOff, RefreshCw, Save, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { fmtDateTimeDe } from "@shared/kassedruck";
import type { Settings } from "../lib/settings";
import { SYNC_INTERVAL_MS, syncUrl, validBaseUrl } from "../lib/sync";
import type { SyncStatus } from "../lib/app";

/** Verbindung zur Artikeldatenbank (Website) und Synchronisierung */
export default function ServerView({
  settings,
  syncing,
  syncStatus,
  articleCount,
  onSave,
  onSync,
}: {
  settings: Settings;
  syncing: boolean;
  syncStatus: SyncStatus;
  articleCount: number;
  onSave: (v: { url: string; apiKey: string }) => Promise<void>;
  onSync: () => Promise<void>;
}) {
  const [url, setUrl] = useState(settings.url);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setUrl(settings.url);
    setApiKey(settings.apiKey);
  }, [settings.url, settings.apiKey]);

  const save = async (andSync: boolean) => {
    if (url.trim() && !validBaseUrl(url)) {
      setMsg({ type: "err", text: "Die Website-Adresse muss mit https:// (oder http://) beginnen." });
      return;
    }
    await onSave({ url: url.trim(), apiKey: apiKey.trim() });
    setMsg({ type: "ok", text: "Gespeichert." });
    if (andSync) await onSync();
  };

  const configured = !!(settings.url && settings.apiKey);
  const status = syncing
    ? { icon: RefreshCw, cls: "alert-info", text: "Synchronisiere …" }
    : syncStatus?.type === "ok"
      ? { icon: CheckCircle2, cls: "alert-ok", text: syncStatus.text }
      : syncStatus?.type === "offline"
        ? { icon: CloudOff, cls: "alert-warn", text: syncStatus.text }
        : syncStatus?.type === "err" || settings.lastSyncError
          ? { icon: TriangleAlert, cls: "alert-err", text: syncStatus?.text ?? settings.lastSyncError ?? "" }
          : configured
            ? { icon: CheckCircle2, cls: "alert-info", text: "Eingerichtet." }
            : { icon: TriangleAlert, cls: "alert-warn", text: "Noch nicht eingerichtet: Website-Adresse und Schlüssel eintragen." };
  const StatusIcon = status.icon;

  return (
    <div className="max-w-2xl space-y-4">
      <div className="card space-y-3">
        <h2 className="h2">Status</h2>
        <div className={`${status.cls} flex items-center gap-2`}>
          <StatusIcon size={16} className={syncing ? "animate-spin" : ""} /> {status.text}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
          <dt className="text-gray-500">Artikel lokal</dt>
          <dd className="font-medium">{articleCount}</dd>
          <dt className="text-gray-500">Letzte Synchronisierung</dt>
          <dd className="font-medium">{settings.lastSync ? fmtDateTimeDe(settings.lastSync) : "noch nie"}</dd>
          <dt className="text-gray-500">Automatisch</dt>
          <dd>beim Start und alle {SYNC_INTERVAL_MS / 60000} Minuten</dd>
          {settings.url && (
            <>
              <dt className="text-gray-500">Schnittstelle</dt>
              <dd className="font-mono text-xs break-all">{syncUrl(settings.url)}</dd>
            </>
          )}
        </dl>
        <button type="button" className="btn btn-primary" onClick={onSync} disabled={syncing || !configured}>
          <RefreshCw size={16} className={syncing ? "animate-spin" : ""} /> Jetzt synchronisieren
        </button>
      </div>

      <div className="card space-y-4">
        <h2 className="h2">Verbindung zur Artikeldatenbank</h2>
        <div>
          <label className="label" htmlFor="url">Website-Adresse</label>
          <input id="url" className="input" placeholder="https://artikel.example.de" value={url} onChange={(e) => setUrl(e.target.value)} autoComplete="off" />
        </div>
        <div>
          <label className="label" htmlFor="key">Schlüssel (KASSE_API_KEY)</label>
          <div className="flex gap-2">
            <input id="key" className="input font-mono" type={show ? "text" : "password"} value={apiKey} onChange={(e) => setApiKey(e.target.value)} autoComplete="off" />
            <button type="button" className="btn" onClick={() => setShow((s) => !s)} title={show ? "Verbergen" : "Anzeigen"}>
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <p className="mt-1 text-xs text-gray-500">Derselbe Wert wie die Umgebungsvariable KASSE_API_KEY der Website (bei Vercel unter Settings → Environment Variables).</p>
        </div>
        {msg && <p className={msg.type === "ok" ? "alert-ok" : "alert-err"}>{msg.text}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={() => save(true)} disabled={syncing}>
            <RefreshCw size={16} className={syncing ? "animate-spin" : ""} /> Speichern und synchronisieren
          </button>
          <button type="button" className="btn" onClick={() => save(false)}>
            <Save size={16} /> Nur speichern
          </button>
        </div>
        <p className="text-xs text-gray-500">Die Kasse liest nur Artikel. Sie schreibt nichts in die Artikeldatenbank zurück.</p>
      </div>
    </div>
  );
}
