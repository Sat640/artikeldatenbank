import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { brands, categories, suppliers } from "@/db/schema";

/** Sucht einen Eintrag per Name (Groß/Klein egal) oder legt ihn an. Leerer Name => null. */
export async function brandIdFor(name: string | null | undefined) {
  const n = name?.trim();
  if (!n) return null;
  const [found] = await db.select({ id: brands.id }).from(brands).where(sql`lower(${brands.name}) = lower(${n})`).limit(1);
  if (found) return found.id;
  const [created] = await db.insert(brands).values({ name: n }).onConflictDoNothing().returning({ id: brands.id });
  if (created) return created.id;
  const [again] = await db.select({ id: brands.id }).from(brands).where(eq(brands.name, n)).limit(1);
  return again?.id ?? null;
}

export async function categoryIdFor(name: string | null | undefined) {
  const n = name?.trim();
  if (!n) return null;
  const [found] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(sql`lower(${categories.name}) = lower(${n})`)
    .limit(1);
  if (found) return found.id;
  const [created] = await db.insert(categories).values({ name: n }).onConflictDoNothing().returning({ id: categories.id });
  if (created) return created.id;
  const [again] = await db.select({ id: categories.id }).from(categories).where(eq(categories.name, n)).limit(1);
  return again?.id ?? null;
}

export async function supplierIdFor(name: string | null | undefined) {
  const n = name?.trim();
  if (!n) return null;
  const [found] = await db
    .select({ id: suppliers.id })
    .from(suppliers)
    .where(sql`lower(${suppliers.name}) = lower(${n})`)
    .limit(1);
  if (found) return found.id;
  const [created] = await db.insert(suppliers).values({ name: n }).onConflictDoNothing().returning({ id: suppliers.id });
  if (created) return created.id;
  const [again] = await db.select({ id: suppliers.id }).from(suppliers).where(eq(suppliers.name, n)).limit(1);
  return again?.id ?? null;
}
