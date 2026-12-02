import { Eye, EyeOff, RefreshCw, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { validBaseUrl } from "../lib/sync";
import type { Settings } from "../lib/store";

export default function EinstellungenView({
  settings,
  onSave,
  onSync,
  syncing,
  articleCount,
  storage,
}: {
  settings: Settings;
  onSave: (v: { url: string; apiKey: string; cashiers: string }) => Promise<void>;
  onSync: () => Promise<void>;
  syncing: boolean;
  articleCount: number;
  storage: string;
}) {
  const [url, setUrl] = useState(settings.url);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [cashiers, setCashiers] = useState(settings.cashiers.join("\n"));
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setUrl(settings.url);
    setApiKey(settings.apiKey);
    setCashiers(settings.cashiers.join("\n"));
  }, [settings.url, settings.apiKey, settings.cashiers]);

  const save = async (andSync: boolean) => {
    if (url.trim() && !validBaseUrl(url)) {
      setMsg({ type: "err", text: "Die Website-Adresse muss mit https:// (oder http://) beginnen." });
      return;
    }
    await onSave({ url: url.trim(), apiKey: apiKey.trim(), cashiers });
    setMsg({ type: "ok", text: "Gespeichert." });
    if (andSync) await onSync();
  };

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="h1">Einstellungen</h1>
      <div className="card space-y-4">
        <h2 className="h2">Verbindung zur Artikeldatenbank</h2>
        <div>
          <label className="label" htmlFor="url">Website-Adresse</label>
          <input id="url" className="input" placeholder="https://artikel.example.de" value={url} onChange={(e) => setUrl(e.target.value)} autoComplete="off" />
        </div>
        <div>
          <label className="label" htmlFor="key">Schlüssel (KASSE_API_KEY)</label>
          <div className="flex gap-2">
            <input
              id="key"
              className="input font-mono"
              type={show ? "text" : "password"}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              autoComplete="off"
            />
            <button type="button" className="btn" onClick={() => setShow((s) => !s)} title={show ? "Verbergen" : "Anzeigen"}>
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <p className="mt-1 text-xs text-gray-500">Derselbe Wert wie die Umgebungsvariable KASSE_API_KEY der Website (bei Vercel unter Settings → Environment Variables).</p>
        </div>
        <div>
          <label className="label" htmlFor="kassierer">Kassierer (einer pro Zeile)</label>
          <textarea id="kassierer" className="input min-h-28" value={cashiers} onChange={(e) => setCashiers(e.target.value)} />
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
      </div>
      <div className="card space-y-1 text-sm text-gray-600">
        <h2 className="h2 mb-2">Hinweise</h2>
        <p>Artikel lokal: <strong>{articleCount}</strong>. Synchronisiert wird beim Start, alle 5 Minuten und per „Jetzt synchronisieren“.</p>
        <p>Ohne Internet arbeitet die Kasse mit den zuletzt synchronisierten Artikeln weiter.</p>
        <p>Die Kasse schreibt nichts in die Artikeldatenbank zurück. Bestand und MHD-Chargen bleiben unverändert.</p>
        <p>Speicherort der Verkäufe: {storage}</p>
      </div>
    </div>
  );
}
