"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { saleItems, sales, zReports } from "@/db/schema";
import { requireAdmin, requireUser } from "@/lib/auth";
import { cleanEan } from "@/lib/ean";
import {
  MAX_QUANTITY,
  buildZSummary,
  checkPayment,
  kasseArticleFrom,
  lineFromArticle,
  saleTotals,
  type KasseArticle,
  type Receipt,
} from "@/lib/kasse";
import {
  kasseArticleByEan,
  kasseArticlesByIds,
  openPeriodStart,
  openSales,
  searchKasseArticles,
} from "@/lib/kassequeries";

/*
 * Testkasse: schreibt ausschließlich in sales / sale_items / z_reports.
 * Bestand und MHD-Chargen (batches) werden bewusst NICHT verändert.
 */

export type LookupResult = { article: KasseArticle } | { error: string };

export async function lookupKasseArticle(code: string): Promise<LookupResult> {
  await requireUser();
  const ean = cleanEan(String(code ?? ""));
  if (!/^[0-9A-Za-z-]{4,20}$/.test(ean)) return { error: `Ungültige EAN „${ean.slice(0, 30)}“.` };
  const row = await kasseArticleByEan(ean);
  if (!row) return { error: `Kein Artikel mit EAN ${ean} gefunden.` };
  if (!row.active) return { error: `„${row.name}“ ist inaktiv und kann nicht verkauft werden.` };
  const article = kasseArticleFrom(row);
  if (!article) return { error: `„${row.name}“ hat keinen Verkaufspreis.` };
  return { article };
}

export async function searchKasse(q: string): Promise<KasseArticle[]> {
  await requireUser();
  const term = String(q ?? "").trim().slice(0, 60);
  if (term.length < 2) return [];
  return searchKasseArticles(term);
}

const saleInput = z.object({
  items: z
    .array(z.object({ articleId: z.number().int().positive(), quantity: z.number().int().min(1).max(MAX_QUANTITY) }))
    .min(1)
    .max(200),
  payment: z.enum(["bar", "karte"]),
  given: z.number().int().min(0).nullable(),
});

export type SaleResult = { receipt: Receipt } | { error: string };

/** Verkauf abschließen. Preise, Pfand und MwSt kommen aus der Datenbank, nicht vom Gerät. */
export async function completeSale(input: z.input<typeof saleInput>): Promise<SaleResult> {
  const user = await requireUser();
  const parsed = saleInput.safeParse(input);
  if (!parsed.success) return { error: "Ungültige Eingabe – bitte den Warenkorb prüfen." };
  const { items, payment, given } = parsed.data;

  // gleiche Artikel zusammenfassen
  const qty = new Map<number, number>();
  for (const i of items) qty.set(i.articleId, (qty.get(i.articleId) ?? 0) + i.quantity);
  const found = new Map((await kasseArticlesByIds([...qty.keys()])).map((a) => [a.id, a]));
  const missing = [...qty.keys()].filter((id) => !found.has(id));
  if (missing.length) {
    return { error: "Mindestens ein Artikel ist nicht mehr verkäuflich (inaktiv oder ohne Preis). Bitte entfernen und neu scannen." };
  }
  const lines = [...qty.entries()].map(([id, q]) => lineFromArticle(found.get(id)!, Math.min(q, MAX_QUANTITY)));
  const totals = saleTotals(lines);
  const pay = checkPayment(totals.total, payment, payment === "bar" ? given : null);
  if (!pay.ok) return { error: pay.error };

  const sale = await db.transaction(async (tx) => {
    const [s] = await tx
      .insert(sales)
      .values({
        userId: user.id,
        cashierName: user.displayName,
        payment,
        total: totals.total,
        given: pay.given,
        change: pay.change,
      })
      .returning();
    await tx.insert(saleItems).values(lines.map((l) => ({ saleId: s.id, ...l })));
    return s;
  });

  revalidatePath("/kasse/verkaeufe");
  revalidatePath("/kasse/z-bericht");
  return {
    receipt: {
      no: sale.id,
      createdAt: sale.createdAt.toISOString(),
      cashier: sale.cashierName,
      payment,
      given: sale.given,
      change: sale.change,
      lines,
      zReportNo: null,
    },
  };
}

export async function deleteSale(f: FormData) {
  await requireUser();
  const id = Number(f.get("id"));
  if (Number.isInteger(id) && id > 0) await db.delete(sales).where(eq(sales.id, id));
  revalidatePath("/kasse/verkaeufe");
  revalidatePath("/kasse/z-bericht");
  redirect("/kasse/verkaeufe?geloescht=1");
}

/** Alle Testverkäufe löschen (optional mit Z-Berichten). Bon- und Z-Nummern beginnen danach wieder bei 1. */
export async function deleteAllSales(f: FormData) {
  await requireAdmin();
  const withZ = f.get("withZ") === "on";
  await db.transaction(async (tx) => {
    await tx.execute(sql`truncate table ${saleItems}, ${sales} restart identity`);
    if (withZ) await tx.execute(sql`truncate table ${zReports} restart identity cascade`);
  });
  revalidatePath("/kasse", "layout");
  redirect(`/kasse/verkaeufe?alle=${withZ ? "mitz" : "1"}`);
}

export type ZState = { error?: string };

export async function createZReport(): Promise<ZState> {
  const user = await requireUser();
  const zId = await db.transaction(async (tx) => {
    // verhindert, dass zwei Z-Berichte gleichzeitig dieselben Verkäufe abschließen
    await tx.execute(sql`select pg_advisory_xact_lock(470211)`);
    const open = await openSales(tx);
    if (!open.length) return null;
    const periodFrom = await openPeriodStart(open, tx);
    const now = new Date();
    const [z] = await tx
      .insert(zReports)
      .values({ createdBy: user.id, periodFrom: periodFrom ? new Date(periodFrom) : null, periodTo: now, summary: "{}" })
      .returning({ id: zReports.id });
    const summary = buildZSummary(open, {
      zNo: z.id,
      createdAt: now.toISOString(),
      createdBy: user.displayName,
      periodFrom,
      periodTo: now.toISOString(),
    });
    await tx.update(zReports).set({ summary: JSON.stringify(summary) }).where(eq(zReports.id, z.id));
    await tx
      .update(sales)
      .set({ zReportId: z.id })
      .where(inArray(
        sales.id,
        open.map((s) => s.id),
      ));
    return z.id;
  });
  if (zId === null) return { error: "Es gibt keine offenen Verkäufe seit dem letzten Z-Bericht." };
  revalidatePath("/kasse", "layout");
  redirect(`/kasse/z-bericht/${zId}?neu=1`);
}

/** Z-Bericht löschen (nur Admin). Die enthaltenen Verkäufe werden wieder offen. */
export async function deleteZReport(f: FormData) {
  await requireAdmin();
  const id = Number(f.get("id"));
  if (Number.isInteger(id) && id > 0) {
    await db.transaction(async (tx) => {
      await tx.update(sales).set({ zReportId: null }).where(eq(sales.zReportId, id));
      await tx.delete(zReports).where(eq(zReports.id, id));
      // Gibt es danach keinen Z-Bericht mehr, beginnt die Z-Nummer wieder bei 1
      const [last] = await tx.select({ id: zReports.id }).from(zReports).orderBy(desc(zReports.id)).limit(1);
      if (!last) await tx.execute(sql`alter sequence z_reports_id_seq restart with 1`);
    });
  }
  revalidatePath("/kasse", "layout");
  redirect("/kasse/z-bericht?geloescht=1");
}
