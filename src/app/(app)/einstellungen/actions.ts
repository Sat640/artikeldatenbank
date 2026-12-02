"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { getSettings, sanitizeFormat, saveSettings, type StoredFormat } from "@/lib/settings";
import { sanitizeLayout, type LayoutItem } from "@/lib/label";

export type SState = { error?: string; ok?: string };

export async function saveSettingsAction(_p: SState, f: FormData): Promise<SState> {
  await requireAdmin();
  const s = (k: string) => String(f.get(k) ?? "").trim();
  const warn = Number(s("defaultWarnDays") || 0);
  if (!Number.isInteger(warn) || warn < 0 || warn > 365) return { error: "MHD-Warnung: ganze Zahl von 0 bis 365." };

  let incoming: Partial<StoredFormat>[];
  try {
    incoming = JSON.parse(s("labelFormats") || "[]");
    if (!Array.isArray(incoming)) throw new Error();
  } catch {
    return { error: "Etikettenformate konnten nicht gelesen werden." };
  }
  for (const fm of incoming) {
    const w = Number(fm.widthMm);
    const h = Number(fm.heightMm);
    if (!(w >= 20 && w <= 104)) return { error: `${fm.name ?? "Etikett"}: Breite muss zwischen 20 und 104 mm liegen.` };
    if (!(h >= 10 && h <= 150)) return { error: `${fm.name ?? "Etikett"}: Höhe muss zwischen 10 und 150 mm liegen.` };
    if (fm.darkness !== null && fm.darkness !== undefined && !(fm.darkness >= 0 && fm.darkness <= 30))
      return { error: `${fm.name ?? "Etikett"}: Druckdunkelheit 0–30 oder leer.` };
    if (Math.abs(Number(fm.offsetX ?? 0)) > 200 || Math.abs(Number(fm.offsetY ?? 0)) > 200)
      return { error: `${fm.name ?? "Etikett"}: Versatz zwischen -200 und 200 Punkten.` };
  }
  const current = await getSettings();
  const formats = current.labelFormats.map((d) => sanitizeFormat(incoming.find((x) => x?.id === d.id), d));

  await saveSettings({
    shopName: s("shopName").slice(0, 60),
    defaultWarnDays: String(warn),
    labelShowDate: f.get("labelShowDate") ? "1" : "0",
    labelShowShop: f.get("labelShowShop") ? "1" : "0",
    labelFormats: JSON.stringify(formats),
  });
  revalidatePath("/", "layout");
  return { ok: "Einstellungen gespeichert." };
}

/** Speichert das im Editor gestaltete Layout eines Etikettenformats (null = Automatik). */
export async function saveLabelLayout(formatId: string, layout: LayoutItem[] | null): Promise<SState> {
  await requireAdmin();
  const current = await getSettings();
  if (!current.labelFormats.some((f) => f.id === formatId)) return { error: "Unbekanntes Etikettenformat." };
  const clean = layout === null ? null : sanitizeLayout(layout);
  if (layout !== null && !clean) return { error: "Das Layout ist leer." };
  const formats = current.labelFormats.map((f) => (f.id === formatId ? { ...f, layout: clean } : f));
  await saveSettings({ labelFormats: JSON.stringify(formats) });
  revalidatePath("/", "layout");
  return { ok: clean ? "Layout gespeichert. Alle Etiketten dieses Formats werden jetzt so gedruckt." : "Automatisches Layout wiederhergestellt." };
}
