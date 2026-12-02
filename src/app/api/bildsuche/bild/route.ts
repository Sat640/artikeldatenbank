import { lookup } from "dns/promises";
import { isIP } from "net";
import { getCurrentUser } from "@/lib/auth";

/**
 * Lädt ein externes Produktbild serverseitig, damit der Browser es bearbeiten kann
 * (Hintergrund entfernen). Nur für angemeldete Benutzer, nur https, nur öffentliche
 * Adressen, nur Bilder bis 8 MB.
 */
const MAX_BYTES = 8 * 1024 * 1024;

/** Vercel: genug Zeit für langsame Bildserver */
export const maxDuration = 30;

function isPrivateIp(ip: string) {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return isPrivateIp(v.slice(7));
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  );
}

async function isAllowed(url: URL) {
  if (url.protocol !== "https:" || url.port || url.username || url.password) return false;
  const host = url.hostname;
  if (isIP(host) || !host.includes(".") || /(^|\.)(localhost|local|internal)$/i.test(host)) return false;
  try {
    const addrs = await lookup(host, { all: true });
    return addrs.length > 0 && addrs.every((a) => !isPrivateIp(a.address));
  } catch {
    return false;
  }
}

export async function GET(req: Request) {
  if (!(await getCurrentUser())) return new Response("Nicht angemeldet", { status: 401 });
  let target: URL;
  try {
    target = new URL(new URL(req.url).searchParams.get("url") ?? "");
  } catch {
    return new Response("Ungültige URL", { status: 400 });
  }

  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 25000); // manche Bildserver (z. B. Open Food Facts) sind zeitweise langsam
  try {
    let res: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      if (!(await isAllowed(target))) return new Response("URL nicht erlaubt", { status: 400 });
      res = await fetch(target, {
        headers: { "User-Agent": "Mozilla/5.0 (Artikeldatenbank)", Accept: "image/*" },
        redirect: "manual",
        signal: ctrl.signal,
        cache: "no-store",
      });
      const loc = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && loc) {
        target = new URL(loc, target);
        continue;
      }
      break;
    }
    if (!res || !res.ok) return new Response("Bild nicht gefunden", { status: 404 });
    const type = res.headers.get("content-type") ?? "";
    if (!/^image\/(jpeg|png|webp|gif|avif)/i.test(type)) return new Response("Kein Bild", { status: 415 });
    if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) return new Response("Bild zu groß", { status: 413 });
    const buf = await res.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) return new Response("Bild zu groß", { status: 413 });
    return new Response(buf, { headers: { "Content-Type": type, "Cache-Control": "private, max-age=3600" } });
  } catch {
    return new Response("Bild konnte nicht geladen werden", { status: 502 });
  } finally {
    clearTimeout(t);
  }
}
