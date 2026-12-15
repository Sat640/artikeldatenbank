/* eslint-disable react-refresh/only-export-components */
/** App-weiter Zustand: angemeldeter Benutzer, Einstellungen, Rechte, Synchronisierung */
import { createContext, useContext } from "react";
import type { Permissions, Settings, SettingKey } from "./settings";
import type { UpdateInfo } from "./update";
import type { User } from "./users";

export type SyncStatus = { type: "ok" | "err" | "offline"; text: string } | null;

export type AppState = {
  user: User;
  settings: Settings;
  articleCount: number;
  dataVersion: number;
  syncing: boolean;
  syncStatus: SyncStatus;
  storage: string;
  can: (p: keyof Permissions) => boolean;
  save: (v: Partial<Record<SettingKey, string>>) => Promise<void>;
  reload: () => Promise<void>;
  bump: () => void;
  sync: () => Promise<void>;
  navigate: (page: Page, arg?: string | number) => void;
  lock: () => void;
  goHome: () => void; // aus der Kasse zur Startseite – nur mit PIN
  deleteMode: boolean; // versteckter Löschmodus (Bonhistorie: Bons und Positionen löschen)
  setDeleteMode: (on: boolean) => void;
  pendingUpdate: UpdateInfo | null; // im Betrieb gefundenes Update → „Kasse neu starten“
  openUpdate: () => void;
};

export type Page = "start" | "kasse" | "bons" | "berichte" | "kassenbuch" | "statistik" | "artikel" | "server" | "einstellungen";

export const AppCtx = createContext<AppState | null>(null);

export function useApp() {
  const v = useContext(AppCtx);
  if (!v) throw new Error("AppCtx fehlt");
  return v;
}
