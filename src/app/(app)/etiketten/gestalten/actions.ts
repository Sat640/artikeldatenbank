"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { labelTemplates } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { sanitizeLayout, type LayoutItem } from "@/lib/label";
import { sanitizeContent, type CustomContent } from "@/lib/customlabel";

export type TplState = { error?: string; ok?: string; id?: number };

export async function saveTemplate(input: {
  id?: number | null;
  name: string;
  widthMm: number;
  heightMm: number;
  baseFormatId: string;
  content: CustomContent;
  layout: LayoutItem[];
}): Promise<TplState> {
  const user = await requireUser();
  const name = String(input.name ?? "").trim().slice(0, 60);
  if (!name) return { error: "Bitte einen Namen für die Vorlage eingeben." };
  const w = Number(input.widthMm);
  const h = Number(input.heightMm);
  if (!(w >= 20 && w <= 104)) return { error: "Breite muss zwischen 20 und 104 mm liegen." };
  if (!(h >= 10 && h <= 150)) return { error: "Höhe muss zwischen 10 und 150 mm liegen." };
  const baseFormatId = input.baseFormatId === "regal" ? "regal" : "klebe";
  const layout = sanitizeLayout(input.layout);
  if (!layout) return { error: "Das Etikett ist leer." };
  const values = {
    name,
    widthMm: w.toFixed(1),
    heightMm: h.toFixed(1),
    baseFormatId,
    content: JSON.stringify(sanitizeContent(input.content)),
    layout: JSON.stringify(layout),
    updatedAt: new Date(),
  };
  let id = Number(input.id) || null;
  if (id) {
    const res = await db.update(labelTemplates).set(values).where(eq(labelTemplates.id, id)).returning({ id: labelTemplates.id });
    if (!res.length) id = null; // gelöscht → neu anlegen
  }
  if (!id) [{ id }] = await db.insert(labelTemplates).values({ ...values, createdBy: user.id }).returning({ id: labelTemplates.id });
  revalidatePath("/etiketten/gestalten");
  return { ok: `Vorlage „${name}“ gespeichert.`, id: id! };
}

export async function deleteTemplate(id: number): Promise<TplState> {
  await requireUser();
  if (!Number.isInteger(id)) return { error: "Unbekannte Vorlage." };
  await db.delete(labelTemplates).where(eq(labelTemplates.id, id));
  revalidatePath("/etiketten/gestalten");
  return { ok: "Vorlage gelöscht." };
}
