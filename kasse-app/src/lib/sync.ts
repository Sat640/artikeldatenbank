/**
 * Holt die aktiven Artikel von der Artikeldatenbank (GET /api/kasse/sync, Bearer-Schlüssel).
 * Die Kasse schreibt nichts zurück.
 */
import { kasseArticleFrom, type KasseArticle } from "@shared/kasse";
import { replaceArticles, saveSettings } from "./store";

export const SYNC_INTERVAL_MS = 5 * 60 * 1000;

type ApiArticle = {
  id: number;
  ean: string | null;
  name: string;
  brand: string | null;
  price: number | string | null;
  deposit: number | string | null;
  vatRate: number;
  active?: boolean;
};

export function syncUrl(base: string) {
  return `${base.trim().replace(/\/+$/, "")}/api/kasse/sync`;
}

export function validBaseUrl(base: string) {
  try {
    const u = new URL(base.trim());
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export type SyncResult = { ok: true; count: number; at: string } | { ok: false; error: string; offline: boolean };

export async function syncArticles(base: string, apiKey: string): Promise<SyncResult> {
  if (!base.trim() || !apiKey.trim()) {
    return { ok: false, offline: false, error: "Bitte in den Einstellungen Website-Adresse und Schlüssel eintragen." };
  }
  if (!validBaseUrl(base)) return { ok: false, offline: false, error: "Die Website-Adresse ist ungültig (z. B. https://artikel.example.de)." };

  let res: Response;
  try {
    res = await fetch(syncUrl(base), {
      headers: { Authorization: `Bearer ${apiKey.trim()}` },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    const error = "Website nicht erreichbar – die Kasse arbeitet offline mit den zuletzt synchronisierten Artikeln.";
    await saveSettings({ lastSyncError: error });
    return { ok: false, offline: true, error };
  }

  let body: { articles?: ApiArticle[]; shopName?: string | null; error?: string } = {};
  try {
    body = await res.json();
  } catch {
    /* kein JSON */
  }
  if (!res.ok || !Array.isArray(body.articles)) {
    const error =
      res.status === 401
        ? "Der Schlüssel ist ungültig."
        : res.status === 404
          ? "Unter dieser Adresse gibt es keine Kassen-Schnittstelle. Adresse prüfen."
          : (body.error ?? `Synchronisierung fehlgeschlagen (HTTP ${res.status}).`);
    await saveSettings({ lastSyncError: error });
    return { ok: false, offline: false, error };
  }

  const list: KasseArticle[] = [];
  for (const a of body.articles) {
    if (a.active === false || !Number.isInteger(a.id) || typeof a.name !== "string") continue;
    const k = kasseArticleFrom({
      id: a.id,
      ean: a.ean ?? null,
      name: a.name,
      brand: a.brand ?? null,
      salePriceGross: a.price,
      depositAmount: a.deposit,
      vatRate: Number(a.vatRate),
    });
    if (k) list.push(k);
  }
  await replaceArticles(list);
  const at = new Date().toISOString();
  await saveSettings({ lastSync: at, lastSyncError: "", ...(body.shopName ? { shopName: body.shopName } : {}) });
  return { ok: true, count: list.length, at };
}
