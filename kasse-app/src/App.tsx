import { Settings as SettingsIcon, ShoppingCart } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { fmtDateTimeDe } from "@shared/kassedruck";
import Banner from "./components/Banner";
import DatenbankView from "./components/DatenbankView";
import EinstellungenView, { type Section } from "./components/EinstellungenView";
import KasseView, { type SyncStatus } from "./components/KasseView";
import ScreenHeader from "./components/ScreenHeader";
import ServerView from "./components/ServerView";
import StartView, { type StartTarget } from "./components/StartView";
import { backendKind } from "./lib/db";
import { articleCount, getSettings, saveSettings, type SettingKey, type Settings } from "./lib/store";
import { SYNC_INTERVAL_MS, syncArticles } from "./lib/sync";

type Screen = "start" | StartTarget;

export default function App() {
  const [screen, setScreen] = useState<Screen>("start");
  const [section, setSection] = useState<Section>("z");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [count, setCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(null);
  const [storage, setStorage] = useState("");
  const [openZ, setOpenZ] = useState<number | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const syncingRef = useRef(false);

  const reload = useCallback(async () => {
    const [s, n] = await Promise.all([getSettings(), articleCount()]);
    setSettings(s);
    setCount(n);
    return s;
  }, []);

  const bump = useCallback(() => setDataVersion((v) => v + 1), []);

  const sync = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      const s = await getSettings();
      const r = await syncArticles(s.url, s.apiKey);
      if (r.ok) setSyncStatus({ type: "ok", text: `${r.count} Artikel synchronisiert (${fmtDateTimeDe(r.at)})` });
      else setSyncStatus({ type: r.offline ? "offline" : "err", text: r.error });
    } catch (e) {
      setSyncStatus({ type: "err", text: `Synchronisierung fehlgeschlagen: ${String(e)}` });
    } finally {
      syncingRef.current = false;
      setSyncing(false);
      await reload();
      bump();
    }
  }, [reload, bump]);

  // Start: Einstellungen laden und synchronisieren; danach alle 5 Minuten
  useEffect(() => {
    backendKind().then((k) =>
      setStorage(k === "tauri" ? "SQLite-Datei im App-Datenordner (%APPDATA%\\de.singhsmart.testkasse\\testkasse.sqlite)" : "Browser-Vorschau (localStorage)"),
    );
    reload()
      .then((s) => {
        if (s.url && s.apiKey) sync();
      })
      .catch((e) => setError(String(e)));
    const t = setInterval(() => {
      getSettings().then((s) => {
        if (s.url && s.apiKey) sync();
      });
    }, SYNC_INTERVAL_MS);
    return () => clearInterval(t);
  }, [reload, sync]);

  const save = useCallback(
    async (v: Partial<Record<SettingKey, string>>) => {
      await saveSettings(v);
      await reload();
    },
    [reload],
  );

  const openSettings = useCallback((s?: string) => {
    if (s) setSection(s as Section);
    setScreen("einstellungen");
  }, []);
  const onOpenedZ = useCallback(() => setOpenZ(null), []);

  if (error) return <div className="p-8"><p className="alert-err">Die lokale Datenbank konnte nicht geöffnet werden: {error}</p></div>;
  if (!settings) return <div className="p-8 text-sm text-gray-500">Kasse wird gestartet …</div>;

  const configured = !!(settings.url && settings.apiKey);
  const serverHint = !configured
    ? "Noch nicht eingerichtet"
    : syncStatus?.type === "offline"
      ? "Offline – letzter Stand wird genutzt"
      : syncStatus?.type === "err"
        ? "Sync-Fehler – bitte prüfen"
        : `Verbunden · Stand ${settings.lastSync ? fmtDateTimeDe(settings.lastSync) : "–"}`;
  const home = () => setScreen("start");

  return (
    <div className="flex h-full flex-col">
      <Banner />
      <div className="min-h-0 flex-1">
        {screen === "start" && (
          <StartView onOpen={(t) => setScreen(t)} serverHint={serverHint} serverWarn={!configured || (syncStatus !== null && syncStatus.type !== "ok")} dbHint={`${count} Artikel lokal`} />
        )}

        {/* Kasse bleibt eingehängt, damit der Warenkorb beim Wechseln erhalten bleibt */}
        <div className={screen === "kasse" ? "h-full" : "hidden"}>
          <KasseView
            active={screen === "kasse"}
            cashier={settings.cashier}
            cashiers={settings.cashiers}
            onCashier={(c) => save({ cashier: c })}
            shopName={settings.shopName}
            autoPrint={settings.autoPrint}
            articleCount={count}
            dataVersion={dataVersion}
            syncing={syncing}
            syncStatus={syncStatus}
            lastSync={settings.lastSync}
            onSync={sync}
            onHome={home}
            onSettings={openSettings}
          />
        </div>

        {screen === "server" && (
          <div className="flex h-full flex-col">
            <ScreenHeader title="Server" onHome={home}>
              <button type="button" className="btn btn-primary" onClick={() => setScreen("kasse")}>
                <ShoppingCart size={16} /> Zur Kasse
              </button>
            </ScreenHeader>
            <main className="min-h-0 flex-1 overflow-y-auto p-5">
              <ServerView settings={settings} syncing={syncing} syncStatus={syncStatus} articleCount={count} onSave={save} onSync={sync} />
            </main>
          </div>
        )}

        {screen === "datenbank" && (
          <div className="flex h-full flex-col">
            <ScreenHeader title="Datenbank" onHome={home}>
              <button type="button" className="btn" onClick={() => openSettings("datenbank")}>
                <SettingsIcon size={16} /> Einstellungen
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setScreen("kasse")}>
                <ShoppingCart size={16} /> Zur Kasse
              </button>
            </ScreenHeader>
            <main className="min-h-0 flex-1 overflow-y-auto p-5">
              <DatenbankView storage={storage} dataVersion={dataVersion} onHotkeysChanged={bump} />
            </main>
          </div>
        )}

        {screen === "einstellungen" && (
          <EinstellungenView
            section={section}
            onSection={setSection}
            openZ={openZ}
            onOpenZ={(id) => {
              setOpenZ(id);
              setSection("z");
            }}
            onOpenedZ={onOpenedZ}
            settings={settings}
            syncing={syncing}
            syncStatus={syncStatus}
            articleCount={count}
            storage={storage}
            dataVersion={dataVersion}
            onDataChanged={bump}
            onSaveSettings={save}
            onSync={sync}
            onHome={home}
            onKasse={() => setScreen("kasse")}
          />
        )}
      </div>
    </div>
  );
}
