import { createHash, createHmac, timingSafeEqual } from "crypto";

/** Mindestlänge für KASSE_API_KEY */
export const MIN_KEY_LENGTH = 24;

/** Liest "Authorization: Bearer <key>" */
export function bearerToken(header: string | null): string | null {
  const m = /^Bearer\s+(\S+)\s*$/i.exec(header ?? "");
  return m ? m[1] : null;
}

/** Vergleicht zwei Schlüssel in konstanter Zeit (über SHA-256, damit auch die Länge nichts verrät). */
export function keysMatch(given: string | null, expected: string | null | undefined): boolean {
  if (!given || !expected) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * Signatur für Artikelfotos der Windows-Kasse: /api/kasse/bild/<id>?sig=…
 * Die Kasse kann Bilder so per <img> laden, ohne den Schlüssel selbst mitzuschicken.
 */
export function imageSig(imageId: number, key: string): string {
  return createHmac("sha256", key).update(`kasse-bild:${imageId}`).digest("hex").slice(0, 32);
}

export function imageSigValid(imageId: number, sig: string | null, key: string): boolean {
  if (!sig || !/^[0-9a-f]{32}$/.test(sig)) return false;
  return timingSafeEqual(Buffer.from(imageSig(imageId, key)), Buffer.from(sig));
}

/** Bild-Adresse eines Artikels für die Kasse: eigene Bilder signiert (relativ), fremde https-Bilder unverändert */
export function kasseImageUrl(imageUrl: string | null | undefined, key: string): string | null {
  if (!imageUrl) return null;
  const own = /^\/api\/images\/(\d+)$/.exec(imageUrl);
  if (own) return `/api/kasse/bild/${own[1]}?sig=${imageSig(Number(own[1]), key)}`;
  return /^https:\/\//.test(imageUrl) ? imageUrl : null;
}
