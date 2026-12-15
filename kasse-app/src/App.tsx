import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RegisterId } from "@shared/kasse";
import { fmtDateTimeDe } from "@shared/kassedruck";
import ArtikelView from "./components/ArtikelView";
import BerichteView from "./components/BerichteView";
import BonsView from "./components/BonsView";
import EinstellungenView from "./components/EinstellungenView";
import HomeView from "./components/HomeView";
import KasseView from "./components/KasseView";
import KassenbuchView from "./components/KassenbuchView";
import ServerPage from "./components/ServerPage";
import StatistikView from "./components/StatistikView";
import { AppCtx, type AppState, type Page, type SyncStatus } from "./lib/app";
import { backendKind } from "./lib/db";
import { can as canDo, getSetting, getSettings, saveSettings, type SettingKey, type Settings } from "./lib/settings";
import { articleCount } from "./lib/store";
import { SYNC_INTERVAL_MS, syncArticles } from "./lib/sync";
import { ensureUsers, listUsers, type User } from "./lib/users";
import { setPrintErrorHandler } from "./lib/print";
import { toggleFullscreen } from "./lib/window";
import UpdateDialog from "./components/UpdateDialog";
import { UPDATE_INTERVAL_MS, checkForUpdate, type UpdateInfo } from "./lib/update";
import { istFreigeschaltet } from "./lib/zugang";
import { FreischaltungView } from "./ui/Passwort";
import LoginView from "./ui/LoginView";
import Shell from "./ui/Shell";
import { ToastProvider, useToast } from "./ui/ui";

export default function App() {
  return (
    <ToastProvider>
      <Root />
    </ToastProvider>
  );
}

function Root() {
  const toast = useToast();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [user, setUser] = useState<User | null>(null); // angemeldet
  const [sessionUser, setSessionUser] = useState<User | null>(null); // bleibt beim Sperren erhalten (Warenkorb!)
  const [lastUserId, setLastUserId] = useState<number | null>(null);
  const [page, setPage] = useState<Page>("start");
  const [pageArg, setPageArg] = useState<string | number | undefined>(undefined);
  const [count, setCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(null);
  const [storage, setStorage] = useState("");
  const [dataVersion, setDataVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false);
  const [homeRequest, setHomeRequest] = useState(false);
  const [register, setRegister] = useState<RegisterId>("verkauf");
  const [update, setUpdate] = useState<UpdateInfo | null>(null); // Dialog offen
  const [pendingUpdate, setPendingUpdate] = useState<UpdateInfo | null>(null); // im Betrieb gefunden: „Kasse neu starten“
  const [freigeschaltet, setFreigeschaltet] = useState<boolean | null>(null);
  const [deleteMode, setDeleteMode] = useState(false); // versteckter Löschmodus der Bonhistorie
  const syncingRef = useRef(false);
  const announced = useRef<string | null>(null); // zuletzt gemeldete neue Version
  const lastActivity = useRef(Date.now());

  const reload = useCallback(async () => {
    const [s, n, u] = await Promise.all([getSettings(), articleCount(), listUsers()]);
    setSettings(s);
    setCount(n);
    setUsers(u);
  }, []);

  const bump = useCallback(() => setDataVersion((v) => v + 1), []);

  // Freischaltung (Installer oder erster Start)
  useEffect(() => {
    istFreigeschaltet()
      .then(setFreigeschaltet)
      .catch(() => setFreigeschaltet(false));
  }, []);

  // Beim Start nach einer neuen Version auf GitHub fragen (ohne Internet: kein Hinweis)
  useEffect(() => {
    checkForUpdate()
      .then(setUpdate)
      .catch(() => {});
  }, []);

  // Im laufenden Betrieb alle 30 Minuten nachsehen; ein Fund erscheint als „Kasse neu starten“
  useEffect(() => {
    const t = setInterval(() => {
      checkForUpdate()
        .then((u) => {
          if (!u || u.version === announced.current) return;
          announced.current = u.version;
          setPendingUpdate(u);
          toast("info", `Neue Version ${u.version} verfügbar – bitte oben rechts auf „Kasse neu starten“ tippen.`);
        })
        .catch(() => {});
    }, UPDATE_INTERVAL_MS);
    return () => clearInterval(t);
  }, [toast]);
  const openUpdate = useCallback(() => setUpdate(pendingUpdate), [pendingUpdate]);

  // Druckfehler (Bondrucker nicht erreichbar …) als Meldung anzeigen
  useEffect(() => setPrintErrorHandler((m) => toast("err", m)), [toast]);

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

  // Start: Datenbank öffnen, Benutzer anlegen, Einstellungen laden, synchronisieren; danach alle 5 Minuten
  useEffect(() => {
    backendKind().then((k) =>
      setStorage(k === "tauri" ? "SQLite-Datei im App-Datenordner (%APPDATA%\\de.singhsmart.testkasse\\testkasse.sqlite)" : "Browser-Vorschau (localStorage)"),
    );
    ensureUsers()
      .then(reload)
      .then(async () => {
        const last = Number(await getSetting("lastUserId"));
        if (Number.isInteger(last) && last > 0) setLastUserId(last);
        const s = await getSettings();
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

  // Internet weg: sofort rot „Offline“; Internet wieder da: gleich neu verbinden
  useEffect(() => {
    const off = () => setSyncStatus({ type: "offline", text: "Keine Internetverbindung" });
    const on = () => {
      getSettings().then((s) => {
        if (s.url && s.apiKey) sync();
      });
    };
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    return () => {
      window.removeEventListener("offline", off);
      window.removeEventListener("online", on);
    };
  }, [sync]);

  // Darstellung: Hell/Dunkel und Schriftgröße
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const on = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq?.addEventListener("change", on);
    return () => mq?.removeEventListener("change", on);
  }, []);
  const dark = settings ? settings.theme === "dunkel" || (settings.theme === "system" && systemDark) : false;
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.style.fontSize = settings?.uiScale === "gross" ? "17.5px" : "16px";
  }, [dark, settings?.uiScale]);

  // Fokus vom Knopf nehmen, sonst löst Enter bei der PIN-Eingabe den Knopf erneut aus
  const blur = () => (document.activeElement as HTMLElement | null)?.blur?.();
  const lock = useCallback(() => {
    blur();
    setDeleteMode(false);
    setUser(null);
  }, []);
  const goHome = useCallback(() => {
    blur();
    setDeleteMode(false);
    setHomeRequest(true);
    setUser(null);
  }, []);

  // automatische Sperre nach Inaktivität
  useEffect(() => {
    const mark = () => (lastActivity.current = Date.now());
    window.addEventListener("pointerdown", mark);
    window.addEventListener("keydown", mark);
    const t = setInterval(() => {
      const min = settings?.autoLockMinutes ?? 0;
      if (user && min > 0 && Date.now() - lastActivity.current > min * 60_000) {
        setDeleteMode(false);
        setUser(null);
      }
    }, 15_000);
    return () => {
      window.removeEventListener("pointerdown", mark);
      window.removeEventListener("keydown", mark);
      clearInterval(t);
    };
  }, [user, settings?.autoLockMinutes]);

  // F12 sperrt überall, F11 schaltet Vollbild um
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12" && user) {
        e.preventDefault();
        lock();
      } else if (e.key === "F11") {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [user, lock]);

  const save = useCallback(
    async (v: Partial<Record<SettingKey, string>>) => {
      await saveSettings(v);
      await reload();
    },
    [reload],
  );

  const navigate = useCallback((p: Page, arg?: string | number) => {
    setPage(p);
    setPageArg(arg);
  }, []);

  const onLogin = useCallback(
    (u: User, defaultPin: boolean) => {
      // „Home“ aus der Kasse oder anderer Benutzer → Startseite, sonst weiter, wo er war
      if (homeRequest || (sessionUser && sessionUser.id !== u.id)) {
        setPage("start");
        setPageArg(undefined);
      }
      setHomeRequest(false);
      setUser(u);
      setSessionUser(u);
      setLastUserId(u.id);
      lastActivity.current = Date.now();
      saveSettings({ lastUserId: String(u.id) });
      toast(defaultPin ? "warn" : "ok", defaultPin ? `Willkommen, ${u.name}. Bitte die Standard-PIN 0000 unter Einstellungen → Mein Konto ändern.` : `Willkommen, ${u.name}.`);
    },
    [sessionUser, homeRequest, toast],
  );

  const state: AppState | null = useMemo(() => {
    if (!settings || !sessionUser) return null;
    return {
      user: sessionUser,
      settings,
      articleCount: count,
      dataVersion,
      syncing,
      syncStatus,
      storage,
      can: (p) => canDo(sessionUser, p, settings),
      save,
      reload,
      bump,
      sync,
      navigate,
      lock,
      goHome,
      deleteMode,
      setDeleteMode,
      pendingUpdate,
      openUpdate,
    };
  }, [settings, sessionUser, count, dataVersion, syncing, syncStatus, storage, save, reload, bump, sync, navigate, lock, goHome, deleteMode, pendingUpdate, openUpdate]);

  if (error) return <div className="p-8"><p className="alert-err">Die lokale Datenbank konnte nicht geöffnet werden: {error}</p></div>;
  if (!settings || freigeschaltet === null) return <div className="flex h-full items-center justify-center text-sm text-gray-500">Kasse wird gestartet …</div>;
  if (!freigeschaltet)
    return (
      <>
        <FreischaltungView onDone={() => setFreigeschaltet(true)} />
        {update && <UpdateDialog info={update} onLater={() => setUpdate(null)} />}
      </>
    );

  return (
    <>
      {state && (
        <AppCtx.Provider value={state}>
          <Shell page={page} dark={dark} onToggleDark={() => save({ theme: dark ? "hell" : "dunkel" })}>
            {page === "start" && <HomeView />}
            {/* Kasse bleibt eingehängt, damit der Warenkorb beim Seitenwechsel und Sperren erhalten bleibt */}
            <div className={page === "kasse" ? "h-full" : "hidden"}>
              {/* je Kasse eigener Warenkorb (Verkauf, Augenbrauen); unten links umschaltbar */}
              {(["verkauf", "augenbrauen"] as const).map((r) => (
                <div key={r} className={register === r ? "h-full" : "hidden"}>
                  <KasseView register={r} active={page === "kasse" && !!user && register === r} onRegister={setRegister} />
                </div>
              ))}
            </div>
            {page === "bons" && <BonsView openId={typeof pageArg === "number" ? pageArg : null} />}
            {page === "berichte" && <BerichteView openId={typeof pageArg === "number" ? pageArg : null} />}
            {page === "kassenbuch" && <KassenbuchView />}
            {page === "statistik" && <StatistikView />}
            {page === "artikel" && <ArtikelView />}
            {page === "server" && <ServerPage />}
            {page === "einstellungen" && <EinstellungenView section={typeof pageArg === "string" ? pageArg : undefined} />}
          </Shell>
        </AppCtx.Provider>
      )}
      {!user && (
        <LoginView
          users={users}
          locked={!!sessionUser}
          home={homeRequest}
          lastUserId={lastUserId}
          pendingUpdate={pendingUpdate}
          onUpdate={openUpdate}
          onLogin={onLogin}
          onCancel={
            homeRequest && sessionUser
              ? () => {
                  setHomeRequest(false);
                  setUser(sessionUser);
                }
              : undefined
          }
        />
      )}
      {update && <UpdateDialog info={update} optional={update === pendingUpdate} onLater={() => setUpdate(null)} />}
    </>
  );
}
