"use client";

/**
 * Bereitet Produktbilder einheitlich auf:
 * 1. Hintergrund entfernen (transparent), wenn er einfarbig ist – typisch für Produktfotos
 * 2. Auf das Produkt zuschneiden
 * 3. Quadratisch mit etwas Rand zentrieren, Ausgabe 400–1000 px, WebP (oder PNG) mit Transparenz
 */

export type PreparedImage = {
  dataUrl: string;
  size: number; // Kantenlänge in px
  transparent: boolean; // Hintergrund wurde entfernt
  bytes: number;
};

const MAX_WORK = 1200; // Arbeitsauflösung
const TOL = 34; // Farbtoleranz für den Hintergrund

async function loadBitmap(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ("createImageBitmap" in window) {
    try {
      return await createImageBitmap(blob);
    } catch {
      /* Fallback unten */
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Bild konnte nicht gelesen werden"));
      img.src = url;
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function dist(d: Uint8ClampedArray, i: number, r: number, g: number, b: number) {
  const dr = d[i] - r;
  const dg = d[i + 1] - g;
  const db = d[i + 2] - b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/** Entfernt einen einfarbigen Hintergrund per Flutfüllung vom Bildrand aus. */
function removeBackground(img: ImageData): boolean {
  const { width: w, height: h, data: d } = img;
  // Randpixel sammeln
  const border: number[] = [];
  const step = Math.max(1, Math.floor((w + h) / 400));
  for (let x = 0; x < w; x += step) border.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y += step) border.push(y * w, y * w + w - 1);
  // bereits transparente Ränder → nichts zu tun
  const opaque = border.filter((p) => d[p * 4 + 3] > 200);
  if (opaque.length < border.length * 0.5) return true;
  // Hintergrundfarbe = Median der Randpixel
  const med = (k: number) => {
    const v = opaque.map((p) => d[p * 4 + k]).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)];
  };
  const [r, g, b] = [med(0), med(1), med(2)];
  const uniform = opaque.filter((p) => dist(d, p * 4, r, g, b) < TOL).length / opaque.length;
  if (uniform < 0.7) return false; // Hintergrund nicht einfarbig (z. B. Foto im Regal)

  const bg = new Uint8Array(w * h);
  const stack: number[] = [];
  const tryPush = (p: number) => {
    if (bg[p]) return;
    if (d[p * 4 + 3] < 20 || dist(d, p * 4, r, g, b) < TOL) {
      bg[p] = 1;
      stack.push(p);
    }
  };
  for (let x = 0; x < w; x++) {
    tryPush(x);
    tryPush((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    tryPush(y * w);
    tryPush(y * w + w - 1);
  }
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w;
    if (x > 0) tryPush(p - 1);
    if (x < w - 1) tryPush(p + 1);
    if (p >= w) tryPush(p - w);
    if (p < w * (h - 1)) tryPush(p + w);
  }
  let removed = 0;
  for (let p = 0; p < w * h; p++) if (bg[p]) removed++;
  const frac = removed / (w * h);
  if (frac > 0.97) return false; // fast alles wäre weg → lieber nicht

  // Hintergrund transparent, Kanten weich auslaufen lassen
  for (let p = 0; p < w * h; p++) {
    if (bg[p]) {
      d[p * 4 + 3] = 0;
      continue;
    }
    const x = p % w;
    const nearBg = (x > 0 && bg[p - 1]) || (x < w - 1 && bg[p + 1]) || (p >= w && bg[p - w]) || (p < w * (h - 1) && bg[p + w]);
    if (nearBg) {
      const dd = dist(d, p * 4, r, g, b);
      const a = Math.max(0, Math.min(1, (dd - TOL) / (TOL * 1.5)));
      d[p * 4 + 3] = Math.round(d[p * 4 + 3] * (0.35 + 0.65 * a));
    }
  }
  return true;
}

function bbox(img: ImageData) {
  const { width: w, height: h, data: d } = img;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return { x: 0, y: 0, w, h };
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

export async function prepareImageBlob(blob: Blob, opts: { removeBg?: boolean } = {}): Promise<PreparedImage> {
  const src = await loadBitmap(blob);
  const sw = "naturalWidth" in src ? src.naturalWidth : src.width;
  const sh = "naturalHeight" in src ? src.naturalHeight : src.height;
  const scale = Math.min(1, MAX_WORK / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));

  const work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const ctx = work.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const transparent = opts.removeBg !== false ? removeBackground(img) : false;
  ctx.putImageData(img, 0, 0);
  const box = transparent ? bbox(img) : { x: 0, y: 0, w, h };

  // quadratisch mit 6 % Rand, 400–1000 px
  const longest = Math.max(box.w, box.h);
  const size = Math.max(400, Math.min(1000, Math.round(longest * 1.12)));
  const inner = size * 0.88;
  const s = inner / longest;
  const out = document.createElement("canvas");
  out.width = size;
  out.height = size;
  const octx = out.getContext("2d")!;
  if (!transparent) {
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, size, size);
  }
  octx.imageSmoothingQuality = "high";
  const dw = box.w * s;
  const dh = box.h * s;
  octx.drawImage(work, box.x, box.y, box.w, box.h, (size - dw) / 2, (size - dh) / 2, dw, dh);

  let dataUrl = out.toDataURL("image/webp", 0.9);
  if (!dataUrl.startsWith("data:image/webp")) dataUrl = transparent ? out.toDataURL("image/png") : out.toDataURL("image/jpeg", 0.9);
  const bytes = Math.round((dataUrl.length - dataUrl.indexOf(",") - 1) * 0.75);
  return { dataUrl, size, transparent, bytes };
}

/** Externes Bild über den eigenen Server laden (CORS) und aufbereiten. */
export async function prepareImageFromUrl(url: string, opts: { removeBg?: boolean } = {}): Promise<PreparedImage> {
  // OFF-Originale (.full.) sind groß und manchmal langsam → nach 12 s die 400er-Version nehmen
  const fallback = url.replace(/\.full\.(jpg|png|webp)$/i, ".400.$1");
  const ctrl = new AbortController();
  const timer = fallback !== url ? setTimeout(() => ctrl.abort(), 12000) : null;
  let res: Response | null = null;
  try {
    res = await fetch(`/api/bildsuche/bild?url=${encodeURIComponent(url)}`, { signal: ctrl.signal });
  } catch {
    res = null;
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (!res || !res.ok) {
    if (fallback !== url) return prepareImageFromUrl(fallback, opts);
    throw new Error("Bild konnte nicht geladen werden");
  }
  return prepareImageBlob(await res.blob(), opts);
}
