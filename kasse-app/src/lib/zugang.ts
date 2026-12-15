/**
 * Zugangspasswort der Kasse: für die Installation, die Freischaltung beim ersten Start
 * und den versteckten Löschmodus der Bonhistorie.
 *
 * Gespeichert ist nur ein Prüfwert (SHA-256 über Salz + Passwort, 20 000-mal wiederholt);
 * derselbe Prüfwert steht im Installer (src-tauri/nsis/installer.nsi) und in der Freischaltungsdatei.
 */
import { isTauri } from "./db";
import { sha256Bytes, toHex } from "./sha256";

export const ZUGANG_SALT = "testkasse-freischaltung:";
export const ZUGANG_ROUNDS = 20_000;
export const ZUGANG_PRUEFWERT = "ff44b8d37c3bad64e4b22de45a0b09819013a56d387f28307410f1739498e469";

export function pruefwert(password: string): string {
  let h = sha256Bytes(new TextEncoder().encode(ZUGANG_SALT + password));
  for (let i = 0; i < ZUGANG_ROUNDS; i++) h = sha256Bytes(h);
  return toHex(h);
}

export const passwortRichtig = (password: string) => pruefwert(password) === ZUGANG_PRUEFWERT;

const LS_KEY = "testkasse-freischaltung";

/** Ist diese Kasse freigeschaltet (Installer oder erster Start)? */
export async function istFreigeschaltet(): Promise<boolean> {
  if (!isTauri()) return localStorage.getItem(LS_KEY) === ZUGANG_PRUEFWERT;
  const { invoke } = await import("@tauri-apps/api/core");
  return (await invoke<string>("activation_read")) === ZUGANG_PRUEFWERT;
}

/** Freischalten; false bei falschem Passwort */
export async function freischalten(password: string): Promise<boolean> {
  if (!passwortRichtig(password)) return false;
  if (!isTauri()) localStorage.setItem(LS_KEY, ZUGANG_PRUEFWERT);
  else {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("activation_write", { value: ZUGANG_PRUEFWERT });
  }
  return true;
}
