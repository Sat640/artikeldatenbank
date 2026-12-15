import { isTauri } from "./db";

export type PowerAction = "neustart" | "herunterfahren";

/** PC neu starten oder herunterfahren (nur im Windows-Programm); die Kasse beendet sich vorher selbst */
export async function powerAction(action: PowerAction): Promise<void> {
  if (!isTauri()) throw new Error("Neu starten und Herunterfahren gehen nur im Windows-Programm.");
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("system_power", { action });
}

/** Startet die Kasse mit Windows? null = nicht verfügbar (Browser-Vorschau) */
export async function getAutostart(): Promise<boolean | null> {
  if (!isTauri()) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<boolean | null>("autostart_get");
}

export async function setAutostart(on: boolean): Promise<void> {
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("autostart_set", { on });
}
