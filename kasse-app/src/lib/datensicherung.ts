/**
 * Automatische Datensicherung nach jedem Z-Bericht im Programmordner der Kasse (Ordner „Datensicherung“):
 * komplette Datenbank (SQLite und JSON zum Einspielen), jeder Z-Bericht als HTML, Übersicht als CSV.
 * Nur im Windows-Programm; in der Browser-Vorschau passiert nichts.
 */
import { parseZSummary } from "@shared/kasse";
import { isTauri } from "./db";
import { zDoc } from "./print";
import type { Settings } from "./settings";
import { createBackup, exportSalesCsv, exportZCsv, listZReports } from "./store";

const pad = (n: number) => String(n).padStart(4, "0");

/** "2026-12-15_18-30" in deutscher Zeit */
export function stamp(iso: string): string {
  const s = new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Berlin", hour12: false });
  return s.slice(0, 16).replace(" ", "_").replace(":", "-");
}

export const zFileName = (id: number, createdAt: string) => `Z-Bericht-${pad(id)}_${stamp(createdAt).slice(0, 10)}.html`;

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

/** Sicherungsordner (nur im Windows-Programm) */
export async function backupDir(): Promise<string | null> {
  return isTauri() ? invoke<string>("backup_dir") : null;
}

/**
 * Sicherung schreiben. `zId` = gerade erstellter Z-Bericht (für den Dateinamen), sonst „manuell“.
 * Liefert den Ordner oder null (Browser-Vorschau).
 */
export async function sichern(settings: Settings, zId: number | null): Promise<string | null> {
  if (!isTauri()) return null;
  const now = new Date().toISOString();
  const base = `Kasse_${zId ? `Z-${pad(zId)}` : "manuell"}_${stamp(now)}`;
  const files: { path: string; contents: string }[] = [];
  // alle Z-Berichte, die noch nicht als HTML im Ordner liegen
  const have = new Set(await invoke<string[]>("backup_existing", { sub: "Z-Berichte" }));
  for (const r of await listZReports()) {
    const name = zFileName(r.id, r.created_at);
    const z = parseZSummary(r.summary);
    if (z && (!have.has(name) || r.id === zId)) files.push({ path: `Z-Berichte/${name}`, contents: zDoc(z, settings) });
  }
  files.push({ path: "Z-Berichte.csv", contents: await exportZCsv() });
  files.push({ path: "Bons.csv", contents: await exportSalesCsv({}, true) });
  files.push({ path: `Datenbank/${base}.json`, contents: await createBackup(__APP_VERSION__) });
  return invoke<string>("backup_write", { dbName: base, files });
}
