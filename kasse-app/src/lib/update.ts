/**
 * Updates über GitHub-Releases: Beim Start fragt die Kasse die neueste Version ab. Ist sie neuer,
 * wird der Installer heruntergeladen (Prüfsumme wird kontrolliert) und im Update-Modus gestartet.
 * Vorher wird automatisch eine Datensicherung im Datenordner abgelegt. Die Daten bleiben erhalten.
 */
import { isTauri } from "./db";
import { createBackup } from "./store";

export type UpdateInfo = {
  version: string; // neue Version
  current: string; // installierte Version
  url: string;
  sha256: string | null;
  size: number;
  notes: string;
};

/** Prüfabstand im laufenden Betrieb */
export const UPDATE_INTERVAL_MS = 30 * 60 * 1000;

type Progress = (done: number, total: number) => void;

/** Nur in der Entwicklungs-Vorschau: Update-Ablauf ohne Windows-Programm durchspielen */
type Mock = { check: () => Promise<UpdateInfo | null>; install: (info: UpdateInfo, progress: Progress) => Promise<void> };
const mock = (): Mock | undefined => (import.meta.env.DEV ? (window as unknown as { __updateMock?: Mock }).__updateMock : undefined);

/** Neuere Version auf GitHub? Ohne Internet oder im Browser: null */
export async function checkForUpdate(): Promise<UpdateInfo | null> {
  const m = mock();
  if (m) return m.check();
  if (!isTauri()) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<UpdateInfo | null>("update_check");
}

/** Gibt es Updates in dieser Umgebung? (nur im Windows-Programm) */
export const updatesSupported = () => isTauri() || !!mock();

/** Sicherung ablegen, Installer laden und starten; die Kasse beendet sich danach selbst */
export async function installUpdate(info: UpdateInfo, progress: Progress): Promise<void> {
  const m = mock();
  if (m) return m.install(info, progress);
  const { invoke } = await import("@tauri-apps/api/core");
  const { listen } = await import("@tauri-apps/api/event");
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  await invoke("save_backup", { name: `vor-update-${info.current}-${stamp}.json`, contents: await createBackup(__APP_VERSION__) });
  const stop = await listen<[number, number]>("update-progress", (e) => progress(e.payload[0], e.payload[1]));
  try {
    await invoke("update_install", { url: info.url, sha256: info.sha256, version: info.version });
  } finally {
    stop();
  }
}
