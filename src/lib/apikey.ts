import { createHash, timingSafeEqual } from "crypto";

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
