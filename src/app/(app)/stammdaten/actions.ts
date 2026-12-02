"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { brands, categories, suppliers } from "@/db/schema";
import { requireAdmin, requireUser } from "@/lib/auth";
import { toNum } from "@/lib/calc";

export type MdState = { error?: string; ok?: string };

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const o = (f: FormData, k: string) => s(f, k) || null;

function isUniqueViolation(e: unknown) {
  return typeof e === "object" && e !== null && "code" in e && (e as { code: string }).code === "23505";
}

// ---- Warengruppen ----
export async function saveCategory(_p: MdState, f: FormData): Promise<MdState> {
  await requireUser();
  const id = Number(f.get("id")) || null;
  const name = s(f, "name");
  if (!name) return { error: "Name fehlt." };
  const vatRaw = s(f, "defaultVatRate");
  const defaultVatRate = vatRaw ? Number(vatRaw) : null;
  const marginRaw = toNum(s(f, "defaultMarginPercent"));
  if (marginRaw !== null && (marginRaw < 0 || marginRaw > 1000)) return { error: "Marge muss zwischen 0 und 1000 % liegen." };
  const values = { name, defaultVatRate, defaultMarginPercent: marginRaw === null ? null : marginRaw.toFixed(2) };
  try {
    if (id) await db.update(categories).set(values).where(eq(categories.id, id));
    else await db.insert(categories).values(values);
  } catch (e) {
    if (isUniqueViolation(e)) return { error: `„${name}“ gibt es schon.` };
    throw e;
  }
  revalidatePath("/stammdaten/warengruppen");
  return { ok: "Gespeichert." };
}

export async function deleteCategory(f: FormData) {
  await requireAdmin();
  await db.delete(categories).where(eq(categories.id, Number(f.get("id"))));
  revalidatePath("/stammdaten/warengruppen");
}

// ---- Marken ----
export async function saveBrand(_p: MdState, f: FormData): Promise<MdState> {
  await requireUser();
  const id = Number(f.get("id")) || null;
  const name = s(f, "name");
  if (!name) return { error: "Name fehlt." };
  try {
    if (id) await db.update(brands).set({ name }).where(eq(brands.id, id));
    else await db.insert(brands).values({ name });
  } catch (e) {
    if (isUniqueViolation(e)) return { error: `„${name}“ gibt es schon.` };
    throw e;
  }
  revalidatePath("/stammdaten/marken");
  return { ok: "Gespeichert." };
}

export async function deleteBrand(f: FormData) {
  await requireAdmin();
  await db.delete(brands).where(eq(brands.id, Number(f.get("id"))));
  revalidatePath("/stammdaten/marken");
}

// ---- Lieferanten ----
export async function saveSupplier(_p: MdState, f: FormData): Promise<MdState> {
  await requireUser();
  const id = Number(f.get("id")) || null;
  const name = s(f, "name");
  if (!name) return { error: "Name fehlt." };
  const values = {
    name,
    customerNo: o(f, "customerNo"),
    contactPerson: o(f, "contactPerson"),
    phone: o(f, "phone"),
    email: o(f, "email"),
    address: o(f, "address"),
    notes: o(f, "notes"),
  };
  let newId = id;
  try {
    if (id) await db.update(suppliers).set(values).where(eq(suppliers.id, id));
    else [{ id: newId }] = await db.insert(suppliers).values(values).returning({ id: suppliers.id });
  } catch (e) {
    if (isUniqueViolation(e)) return { error: `Lieferant „${name}“ gibt es schon.` };
    throw e;
  }
  revalidatePath("/lieferanten");
  if (!id) redirect(`/lieferanten/${newId}`);
  return { ok: "Gespeichert." };
}

export async function deleteSupplier(f: FormData) {
  await requireAdmin();
  await db.delete(suppliers).where(eq(suppliers.id, Number(f.get("id"))));
  revalidatePath("/lieferanten");
  redirect("/lieferanten");
}

/** Schnell-Anlage aus dem Artikelformular heraus; gibt die neue Warengruppe zurück. */
export async function quickCreateCategory(input: {
  name: string;
  defaultVatRate: number | null;
  defaultMarginPercent: string;
}): Promise<{ error?: string; category?: { id: number; name: string; defaultVatRate: number | null; defaultMarginPercent: string | null } }> {
  await requireUser();
  const name = input.name.trim().slice(0, 80);
  if (!name) return { error: "Bitte einen Namen eingeben." };
  const vat = input.defaultVatRate;
  if (vat !== null && ![0, 7, 19].includes(vat)) return { error: "Ungültiger MwSt-Satz." };
  const margin = toNum(input.defaultMarginPercent);
  if (margin !== null && (margin < 0 || margin > 1000)) return { error: "Marge muss zwischen 0 und 1000 % liegen." };
  try {
    const [c] = await db
      .insert(categories)
      .values({ name, defaultVatRate: vat, defaultMarginPercent: margin === null ? null : margin.toFixed(2) })
      .returning();
    revalidatePath("/stammdaten/warengruppen");
    return { category: c };
  } catch (e) {
    if (isUniqueViolation(e)) return { error: `„${name}“ gibt es schon.` };
    throw e;
  }
}
