import "server-only";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { DEFAULT_FORMATS, MEDIA, PRINTERS, sanitizeLayout, type LabelFormat } from "./label";

/** Etikettenformat, wie es gespeichert wird (Datum/Shopname kommen aus den allgemeinen Einstellungen). */
export type StoredFormat = Omit<LabelFormat, "showDate" | "shopName">;

export type AppSettings = {
  shopName: string;
  defaultWarnDays: number;
  labelShowDate: boolean;
  labelShowShop: boolean;
  labelFormats: StoredFormat[];
};

function strip(f: LabelFormat): StoredFormat {
  const { showDate, shopName, ...rest } = f;
  void showDate;
  void shopName;
  return rest;
}

/** Prüft ein gespeichertes Format und füllt fehlende/ungültige Werte mit Standardwerten auf. */
export function sanitizeFormat(raw: Partial<StoredFormat> | undefined, fallback: StoredFormat): StoredFormat {
  const r = raw ?? {};
  const num = (v: unknown, lo: number, hi: number, d: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= lo && n <= hi ? n : d;
  };
  return {
    id: fallback.id,
    name: typeof r.name === "string" && r.name.trim() ? r.name.trim().slice(0, 40) : fallback.name,
    widthMm: num(r.widthMm, 20, 104, fallback.widthMm),
    heightMm: num(r.heightMm, 10, 150, fallback.heightMm),
    printer: PRINTERS.some((p) => p.value === r.printer) ? r.printer! : fallback.printer,
    media: MEDIA.some((m) => m.value === r.media) ? r.media! : fallback.media,
    barcode: typeof r.barcode === "boolean" ? r.barcode : fallback.barcode,
    offsetX: Math.round(num(r.offsetX, -200, 200, fallback.offsetX)),
    offsetY: Math.round(num(r.offsetY, -200, 200, fallback.offsetY)),
    darkness: r.darkness === null || r.darkness === undefined ? null : Math.round(num(r.darkness, 0, 30, 15)),
    layout: "layout" in r ? sanitizeLayout(r.layout) : (fallback.layout ?? null),
  };
}

export async function getSettings(): Promise<AppSettings> {
  const rows = await db.select().from(settings);
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const num = (k: string, d: number) => {
    const v = map.get(k);
    const n = v === undefined ? NaN : Number(v);
    return Number.isFinite(n) ? n : d;
  };

  const defaults = DEFAULT_FORMATS.map(strip);
  // Altdaten (vor den Formaten): Versatz/Dunkelheit gehörten zum Regaletikett
  const dk = map.get("labelDarkness");
  defaults[0] = {
    ...defaults[0],
    offsetX: num("labelOffsetX", 0),
    offsetY: num("labelOffsetY", 0),
    darkness: dk && Number.isFinite(Number(dk)) ? Number(dk) : null,
  };
  let stored: Partial<StoredFormat>[] = [];
  try {
    const parsed = JSON.parse(map.get("labelFormats") ?? "[]");
    if (Array.isArray(parsed)) stored = parsed;
  } catch {
    stored = [];
  }
  const labelFormats = defaults.map((d) => sanitizeFormat(stored.find((s) => s?.id === d.id), d));

  return {
    shopName: map.get("shopName") ?? "",
    defaultWarnDays: num("defaultWarnDays", 7),
    labelShowDate: (map.get("labelShowDate") ?? "1") === "1",
    labelShowShop: (map.get("labelShowShop") ?? "0") === "1",
    labelFormats,
  };
}

export async function saveSettings(values: Record<string, string>) {
  for (const [key, value] of Object.entries(values)) {
    await db
      .insert(settings)
      .values({ key, value })
      .onConflictDoUpdate({ target: settings.key, set: { value } });
  }
}
