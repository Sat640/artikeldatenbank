import { CloudOff, FileChartColumn, ReceiptText, RefreshCw, Settings as SettingsIcon, ShoppingCart, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { fmtDateTimeDe } from "@shared/kassedruck";
import Banner from "./components/Banner";
import EinstellungenView from "./components/EinstellungenView";
import KasseView from "./components/KasseView";
import VerkaeufeView from "./components/VerkaeufeView";
import ZBerichtView from "./components/ZBerichtView";
import { backendKind } from "./lib/db";
import { articleCount, getSettings, saveSettings, type Settings } from "./lib/store";
import { SYNC_INTERVAL_MS, syncArticles } from "./lib/sync";

type Tab = "kasse" | "verkaeufe" | "z" | "einstellungen";
const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: "kasse", label: "Kasse", icon: ShoppingCart },
  { id: "verkaeufe", label: "Verkäufe", icon: ReceiptText },
  { id: "z", label: "Z-Bericht", icon: FileChartColumn },
  { id: "einstellungen", label: "Einstellungen", icon: SettingsIcon },
];

export default function App() {
  const [tab, setTab] = useState<Tab>("kasse");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [count, setCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncInfo, setSyncInfo] = useState<{ type: "ok" | "err" | "offline"; text: string } | null>(null);
  const [storage, setStorage] = useState("");
  const [openZ, setOpenZ] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const syncingRef = useRef(false);

  const reload = useCallback(async () => {
    const [s, n] = await Promise.all([getSettings(), articleCount()]);
    setSettings(s);
    setCount(n);
    return s;
  }, []);

  const sync = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      const s = await getSettings();
      const r = await syncArticles(s.url, s.apiKey);
      if (r.ok) setSyncInfo({ type: "ok", text: `${r.count} Artikel synchronisiert` });
      else setSyncInfo({ type: r.offline ? "offline" : "err", text: r.error });
    } catch (e) {
      setSyncInfo({ type: "err", text: `Synchronisierung fehlgeschlagen: ${String(e)}` });
    } finally {
      syncingRef.current = false;
      setSyncing(false);
      await reload();
    }
  }, [reload]);

  // Start: Einstellungen laden, synchronisieren; danach alle 5 Minuten
  useEffect(() => {
    backendKind().then((k) => setStorage(k === "tauri" ? "SQLite-Datei im App-Datenordner (%APPDATA%\\de.singhsmart.testkasse)" : "Browser-Vorschau (localStorage)"));
    reload()
      .then((s) => {
        if (s.url && s.apiKey) sync();
        else setTab("einstellungen");
      })
      .catch((e) => setError(String(e)));
    const t = setInterval(() => {
      getSettings().then((s) => {
        if (s.url && s.apiKey) sync();
      });
    }, SYNC_INTERVAL_MS);
    return () => clearInterval(t);
  }, [reload, sync]);

  const onOpened = useCallback(() => setOpenZ(null), []);

  if (error) return <div className="p-8"><p className="alert-err">Die lokale Datenbank konnte nicht geöffnet werden: {error}</p></div>;
  if (!settings) return <div className="p-8 text-sm text-gray-500">Kasse wird gestartet …</div>;

  return (
    <div className="flex h-full flex-col">
      <Banner />
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-slate-900 px-4 py-2 text-white">
        <div className="leading-tight">
          <div className="text-[15px] font-semibold tracking-tight">Testkasse</div>
          <div className="text-[11px] tracking-wider text-slate-400 uppercase">{settings.shopName}</div>
        </div>
        <nav className="flex gap-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition ${
                  tab === t.id ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon size={17} strokeWidth={1.75} /> {t.label}
              </button>
            );
          })}
        </nav>
        <div className="ml-auto flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-2 text-slate-300">
            Kassierer
            <select
              className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-slate-900"
              value={settings.cashier}
              onChange={async (e) => {
                await saveSettings({ cashier: e.target.value });
                reload();
              }}
            >
              {settings.cashiers.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <div className="text-right text-slate-400" title={syncInfo?.text ?? settings.lastSyncError ?? ""}>
            <div className={syncInfo?.type === "err" ? "text-red-300" : syncInfo?.type === "offline" ? "text-amber-300" : ""}>
              {syncInfo?.type === "offline" && <CloudOff size={12} className="mr-1 inline" />}
              {syncing ? "Synchronisiere …" : syncInfo?.type === "ok" ? syncInfo.text : syncInfo ? (syncInfo.type === "offline" ? "Offline" : "Sync-Fehler") : `${count} Artikel`}
            </div>
            <div>Stand: {settings.lastSync ? fmtDateTimeDe(settings.lastSync) : "nie"}</div>
          </div>
          <button type="button" className="btn btn-sm border-white/20 bg-slate-800 text-white hover:bg-slate-700" onClick={sync} disabled={syncing}>
            <RefreshCw size={14} className={syncing ? "animate-spin" : ""} /> Jetzt synchronisieren
          </button>
        </div>
      </header>
      {syncInfo && syncInfo.type !== "ok" && tab !== "einstellungen" && (
        <div className={`px-4 py-1.5 text-sm ${syncInfo.type === "offline" ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-700"}`}>{syncInfo.text}</div>
      )}
      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        <div className={tab === "kasse" ? "" : "hidden"}>
          <KasseView cashier={settings.cashier} shopName={settings.shopName} active={tab === "kasse"} articleCount={count} />
        </div>
        {tab === "verkaeufe" && (
          <VerkaeufeView
            shopName={settings.shopName}
            active
            onOpenZ={(id) => {
              setOpenZ(id);
              setTab("z");
            }}
          />
        )}
        {tab === "z" && <ZBerichtView shopName={settings.shopName} cashier={settings.cashier} active openId={openZ} onOpened={onOpened} />}
        {tab === "einstellungen" && (
          <EinstellungenView
            settings={settings}
            syncing={syncing}
            articleCount={count}
            storage={storage}
            onSync={sync}
            onSave={async (v) => {
              await saveSettings(v);
              await reload();
            }}
          />
        )}
      </main>
    </div>
  );
}
