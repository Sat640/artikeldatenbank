import { isTauri } from "./db";

export type PowerAction = "neustart" | "herunterfahren";

/** PC neu starten oder herunterfahren (nur im Windows-Programm); die Kasse beendet sich vorher selbst */
export async function powerAction(action: PowerAction): Promise<void> {
  if (!isTauri()) throw new Error("Neu starten und Herunterfahren gehen nur im Windows-Programm.");
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("system_power", { action });
}
