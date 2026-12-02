import "server-only";
import { db } from "@/db";
import { settings } from "@/db/schema";
import type { Rounding } from "./calc";

export type AppSettings = {
  shopName: string;
  defaultWarnDays: number;
  labelOffsetX: number;
  labelOffsetY: number;
  labelDarkness: number | null;
  labelShowDate: boolean;
  labelShowShop: boolean;
  defaultRounding: Rounding;
};

export const DEFAULT_SETTINGS: AppSettings = {
  shopName: "",
  defaultWarnDays: 7,
  labelOffsetX: 0,
  labelOffsetY: 0,
  labelDarkness: null,
  labelShowDate: true,
  labelShowShop: false,
  defaultRounding: "x9",
};

export async function getSettings(): Promise<AppSettings> {
  const rows = await db.select().from(settings);
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const num = (k: string, d: number) => {
    const v = map.get(k);
    const n = v === undefined ? NaN : Number(v);
    return Number.isFinite(n) ? n : d;
  };
  const dk = map.get("labelDarkness");
  return {
    shopName: map.get("shopName") ?? DEFAULT_SETTINGS.shopName,
    defaultWarnDays: num("defaultWarnDays", DEFAULT_SETTINGS.defaultWarnDays),
    labelOffsetX: num("labelOffsetX", 0),
    labelOffsetY: num("labelOffsetY", 0),
    labelDarkness: dk && dk !== "" && Number.isFinite(Number(dk)) ? Number(dk) : null,
    labelShowDate: (map.get("labelShowDate") ?? "1") === "1",
    labelShowShop: (map.get("labelShowShop") ?? "0") === "1",
    defaultRounding: (map.get("defaultRounding") as Rounding) ?? DEFAULT_SETTINGS.defaultRounding,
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
