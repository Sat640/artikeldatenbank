/** Dateien speichern und öffnen: im Programm über den Windows-Dialog, in der Browser-Vorschau per Download/Upload */
import { isTauri } from "./db";

export async function saveTextFile(defaultName: string, contents: string, filter: { name: string; ext: string }): Promise<boolean> {
  if (isTauri()) {
    const [{ save }, { invoke }] = await Promise.all([import("@tauri-apps/plugin-dialog"), import("@tauri-apps/api/core")]);
    const path = await save({ defaultPath: defaultName, filters: [{ name: filter.name, extensions: [filter.ext] }] });
    if (!path) return false;
    await invoke("write_text_file", { path, contents });
    return true;
  }
  const url = URL.createObjectURL(new Blob([contents], { type: filter.ext === "csv" ? "text/csv" : "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = defaultName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}

export async function openTextFile(filter: { name: string; ext: string }): Promise<string | null> {
  if (isTauri()) {
    const [{ open }, { invoke }] = await Promise.all([import("@tauri-apps/plugin-dialog"), import("@tauri-apps/api/core")]);
    const path = await open({ multiple: false, directory: false, filters: [{ name: filter.name, extensions: [filter.ext] }] });
    if (!path || Array.isArray(path)) return null;
    return invoke<string>("read_text_file", { path });
  }
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = `.${filter.ext}`;
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      f.text().then(resolve, () => resolve(null));
    };
    input.click();
  });
}

/** Dateiname mit Datum, z. B. kasse-verkaeufe-2026-12-03.csv */
export function datedName(prefix: string, ext: string) {
  return `${prefix}-${new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date())}.${ext}`;
}
