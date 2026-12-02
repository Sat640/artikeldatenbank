"use client";
/**
 * Druck über "Zebra Browser Print" (kostenloses Programm von Zebra, läuft auf dem PC,
 * an dem die Drucker per USB hängen). Es lauscht lokal auf Port 9100 (http) / 9101 (https).
 * Welcher Drucker für welches Etikettenformat benutzt wird, merkt sich jeder PC selbst.
 */

export type ZebraDevice = {
  name: string;
  uid: string;
  connection: string;
  deviceType: string;
  provider: string;
  manufacturer: string;
  version?: number;
};

const BASES = ["http://127.0.0.1:9100", "https://127.0.0.1:9101", "http://localhost:9100"];
const STORE_KEY = (formatId: string) => `adb.drucker.${formatId}`;

async function tryFetch(url: string, init?: RequestInit, timeoutMs = 4000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

let cachedBase: string | null = null;

async function findBase(): Promise<string> {
  if (cachedBase) return cachedBase;
  for (const base of BASES) {
    try {
      const res = await tryFetch(`${base}/available`);
      if (res.ok) {
        cachedBase = base;
        return base;
      }
    } catch {
      // nächsten Port probieren
    }
  }
  throw new Error(
    "Zebra Browser Print wurde nicht gefunden. Bitte das Programm auf diesem PC installieren und starten (siehe Einstellungen) – oder 'Über Browser drucken' verwenden.",
  );
}

/** Alle Drucker, die Browser Print auf diesem PC sieht. */
export async function listZebraPrinters(): Promise<ZebraDevice[]> {
  const base = await findBase();
  const res = await tryFetch(`${base}/available`);
  const data = (await res.json()) as { printer?: ZebraDevice[] };
  return data.printer ?? [];
}

export function getChosenPrinter(formatId: string): string | null {
  try {
    return localStorage.getItem(STORE_KEY(formatId));
  } catch {
    return null;
  }
}

export function setChosenPrinter(formatId: string, uid: string | null) {
  try {
    if (uid) localStorage.setItem(STORE_KEY(formatId), uid);
    else localStorage.removeItem(STORE_KEY(formatId));
  } catch {
    // privater Modus o. Ä.
  }
}

async function resolveDevice(formatId: string): Promise<{ base: string; device: ZebraDevice }> {
  const base = await findBase();
  const chosen = getChosenPrinter(formatId);
  const printers = await listZebraPrinters().catch(() => [] as ZebraDevice[]);
  if (chosen) {
    const d = printers.find((p) => p.uid === chosen);
    if (d) return { base, device: d };
  }
  // Standarddrucker von Browser Print
  try {
    const res = await tryFetch(`${base}/default?type=printer`);
    const text = res.ok ? await res.text() : "";
    if (text.trim().startsWith("{")) {
      const d = JSON.parse(text) as ZebraDevice;
      if (d?.uid) return { base, device: d };
    }
  } catch {
    // weiter unten
  }
  const p = printers.find((d) => /zebra|gk420|zdesigner/i.test(d.name)) ?? printers[0];
  if (p) return { base, device: p };
  throw new Error("Zebra Browser Print läuft, aber es ist kein Drucker eingerichtet. Bitte im Browser-Print-Programm den Drucker hinzufügen.");
}

/**
 * Etiketten neu einmessen (~JC): Der Drucker schiebt einige Etiketten vor und misst
 * Etikettenlänge und Lücke. Hilft, wenn der Druck zu hoch oder zu tief sitzt.
 */
export async function calibratePrinter(formatId: string): Promise<string> {
  return printZpl("~JC", formatId);
}

/** Sendet ZPL an den Drucker, der für dieses Format gewählt ist. Gibt den Druckernamen zurück. */
export async function printZpl(zpl: string, formatId = "regal"): Promise<string> {
  const { base, device } = await resolveDevice(formatId);
  // text/plain vermeidet einen CORS-Preflight; so macht es auch die offizielle Zebra-Bibliothek
  const res = await tryFetch(
    `${base}/write`,
    { method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify({ device, data: zpl }) },
    10000,
  );
  if (!res.ok) {
    cachedBase = null;
    throw new Error(`Drucken fehlgeschlagen (${res.status}): ${await res.text().catch(() => "")}`);
  }
  return device.name;
}
