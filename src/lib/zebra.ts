"use client";
/**
 * Druck über "Zebra Browser Print" (kostenloses Programm von Zebra, läuft auf dem PC,
 * an dem der GK420 per USB hängt). Es lauscht lokal auf Port 9100 (http) / 9101 (https).
 */

type ZebraDevice = {
  name: string;
  uid: string;
  connection: string;
  deviceType: string;
  provider: string;
  manufacturer: string;
  version?: number;
};

const BASES = ["http://127.0.0.1:9100", "https://127.0.0.1:9101", "http://localhost:9100"];

async function tryFetch(url: string, init?: RequestInit, timeoutMs = 4000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

let cached: { base: string; device: ZebraDevice } | null = null;

export async function findZebraPrinter(): Promise<{ base: string; device: ZebraDevice }> {
  if (cached) return cached;
  let reachable = false;
  for (const base of BASES) {
    try {
      const res = await tryFetch(`${base}/default?type=printer`);
      reachable = true;
      if (!res.ok) continue;
      const text = await res.text();
      if (text && text.trim().startsWith("{")) {
        const device = JSON.parse(text) as ZebraDevice;
        if (device?.uid) {
          cached = { base, device };
          return cached;
        }
      }
      // kein Standarddrucker -> Liste der verfügbaren Drucker holen
      const avail = await tryFetch(`${base}/available`);
      if (avail.ok) {
        const data = (await avail.json()) as { printer?: ZebraDevice[] };
        const p = data.printer?.find((d) => /zebra|gk420|zdesigner/i.test(d.name)) ?? data.printer?.[0];
        if (p) {
          cached = { base, device: p };
          return cached;
        }
      }
    } catch {
      // nächsten Port probieren
    }
  }
  if (reachable) throw new Error("Zebra Browser Print läuft, aber es ist kein Drucker eingerichtet. Bitte im Browser-Print-Programm den GK420 als Standarddrucker wählen.");
  throw new Error(
    "Zebra Browser Print wurde nicht gefunden. Bitte das Programm auf diesem PC installieren und starten (siehe Anleitung) – oder 'Über Browser drucken' verwenden.",
  );
}

export async function printZpl(zpl: string): Promise<string> {
  const { base, device } = await findZebraPrinter();
  // text/plain vermeidet einen CORS-Preflight; so macht es auch die offizielle Zebra-Bibliothek
  const res = await tryFetch(
    `${base}/write`,
    {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ device, data: zpl }),
    },
    10000,
  );
  if (!res.ok) {
    cached = null;
    throw new Error(`Drucken fehlgeschlagen (${res.status}): ${await res.text().catch(() => "")}`);
  }
  return device.name;
}
