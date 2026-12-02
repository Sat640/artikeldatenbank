"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { saveSettings } from "@/lib/settings";
import { ROUNDINGS } from "@/lib/calc";

export type SState = { error?: string; ok?: string };

export async function saveSettingsAction(_p: SState, f: FormData): Promise<SState> {
  await requireAdmin();
  const s = (k: string) => String(f.get(k) ?? "").trim();
  const int = (k: string, min: number, max: number) => {
    const n = Number(s(k) || 0);
    return Number.isInteger(n) && n >= min && n <= max ? String(n) : null;
  };
  const warn = int("defaultWarnDays", 0, 365);
  const ox = int("labelOffsetX", -200, 200);
  const oy = int("labelOffsetY", -200, 200);
  if (warn === null) return { error: "Warnfrist: ganze Zahl 0–365." };
  if (ox === null || oy === null) return { error: "Versatz: ganze Zahl zwischen -200 und 200 Punkten." };
  const dk = s("labelDarkness");
  if (dk && (!Number.isInteger(Number(dk)) || Number(dk) < 0 || Number(dk) > 30)) return { error: "Druckdunkelheit: 0–30 oder leer." };
  const rounding = s("defaultRounding");
  if (!ROUNDINGS.some((r) => r.value === rounding)) return { error: "Ungültige Rundung." };

  await saveSettings({
    shopName: s("shopName").slice(0, 60),
    defaultWarnDays: warn,
    labelOffsetX: ox,
    labelOffsetY: oy,
    labelDarkness: dk,
    labelShowDate: f.get("labelShowDate") ? "1" : "0",
    labelShowShop: f.get("labelShowShop") ? "1" : "0",
    defaultRounding: rounding,
  });
  revalidatePath("/", "layout");
  return { ok: "Einstellungen gespeichert." };
}
