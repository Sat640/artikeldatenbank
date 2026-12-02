"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq, inArray, and, ne } from "drizzle-orm";
import { db } from "@/db";
import { articles, batches, categories, images } from "@/db/schema";
import { requireAdmin, requireUser } from "@/lib/auth";
import { toNum, VAT_RATES } from "@/lib/calc";
import { cleanEan } from "@/lib/ean";
import { brandIdFor, supplierIdFor } from "@/lib/masterdata";

export type FormState = { error?: string; ok?: string };

const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v.trim() : "";
};
const optStr = (f: FormData, k: string) => str(f, k) || null;

function optNumStr(f: FormData, k: string, decimals: number): string | null | "invalid" {
  const raw = str(f, k);
  if (!raw) return null;
  const n = toNum(raw);
  if (n === null || n < 0) return "invalid";
  return n.toFixed(decimals);
}

function optInt(f: FormData, k: string): number | null | "invalid" {
  const raw = str(f, k);
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) return "invalid";
  return n;
}

async function storeImage(dataUrl: string): Promise<string | null> {
  const m = /^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) return null;
  const buf = Buffer.from(m[3], "base64");
  if (buf.length > 3 * 1024 * 1024) return null;
  const [img] = await db.insert(images).values({ mime: m[1], data: buf }).returning({ id: images.id });
  return `/api/images/${img.id}`;
}

export async function saveArticle(_prev: FormState, f: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = Number(str(f, "id")) || null;

  const name = str(f, "name");
  if (!name) return { error: "Bitte einen Artikelnamen eingeben." };
  const ean = cleanEan(str(f, "ean")) || null;
  if (ean && !/^[0-9A-Za-z-]{4,20}$/.test(ean)) return { error: "Die EAN enthält ungültige Zeichen." };

  const vatRate = Number(str(f, "vatRate") || 19);
  if (!(VAT_RATES as readonly number[]).includes(vatRate)) return { error: "Ungültiger MwSt-Satz." };

  const purchasePriceNet = optNumStr(f, "purchasePriceNet", 4);
  const salePriceGross = optNumStr(f, "salePriceGross", 2);
  const marginPercent = optNumStr(f, "marginPercent", 2);
  const depositAmount = optNumStr(f, "depositAmount", 2);
  if (depositAmount === "invalid" || (depositAmount !== null && Number(depositAmount) > 99))
    return { error: "Bitte einen gültigen Pfandbetrag eingeben." };

  // Warengruppe: Pflicht, nur aus den angelegten Warengruppen
  const categoryId = Number(str(f, "categoryId")) || null;
  if (!categoryId) return { error: "Bitte eine Warengruppe auswählen." };
  const [cat] = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, categoryId)).limit(1);
  if (!cat) return { error: "Die gewählte Warengruppe gibt es nicht mehr. Bitte neu auswählen." };

  // Optional beim Anlegen: erste Charge mit MHD
  const firstBestBefore = str(f, "firstBestBefore") || null;
  const firstQtyRaw = str(f, "firstQuantity");
  const firstQuantity = firstQtyRaw ? Number(firstQtyRaw) : null;
  if (firstBestBefore && !/^\d{4}-\d{2}-\d{2}$/.test(firstBestBefore)) return { error: "Ungültiges MHD." };
  if (firstQuantity !== null && (!Number.isInteger(firstQuantity) || firstQuantity < 0))
    return { error: "Die Menge muss eine ganze Zahl sein." };
  if (firstBestBefore && firstQuantity === null) return { error: "Bitte zum MHD auch die Menge (Stück) angeben." };
  const contentAmount = optNumStr(f, "contentAmount", 3);
  const mhdWarnDays = optInt(f, "mhdWarnDays");
  const minStock = optInt(f, "minStock");
  if ([purchasePriceNet, salePriceGross, contentAmount, marginPercent].includes("invalid"))
    return { error: "Bitte gültige Zahlen für Preise und Inhalt eingeben." };
  if (mhdWarnDays === "invalid" || minStock === "invalid")
    return { error: "Warnfrist und Mindestbestand müssen ganze Zahlen sein." };

  const contentUnit = optStr(f, "contentUnit");
  if (contentUnit && !["g", "kg", "ml", "l", "stk"].includes(contentUnit)) return { error: "Ungültige Einheit." };

  if (ean) {
    const dup = await db
      .select({ id: articles.id, name: articles.name })
      .from(articles)
      .where(id ? and(eq(articles.ean, ean), ne(articles.id, id)) : eq(articles.ean, ean))
      .limit(1);
    if (dup[0]) return { error: `Diese EAN ist bereits beim Artikel „${dup[0].name}“ (Nr. ${dup[0].id}) vergeben.` };
  }

  let imageUrl = optStr(f, "imageUrl");
  const imageData = str(f, "imageData");
  if (imageData) {
    const stored = await storeImage(imageData);
    if (!stored) return { error: "Das Bild konnte nicht gespeichert werden (nur JPG/PNG/WebP bis 3 MB)." };
    imageUrl = stored;
  }
  if (imageUrl && !/^(https:\/\/|\/api\/images\/\d+$)/.test(imageUrl)) imageUrl = null;

  const values = {
    name,
    ean,
    articleNo: optStr(f, "articleNo"),
    description: optStr(f, "description"),
    brandId: await brandIdFor(str(f, "brand")),
    categoryId,
    supplierId: await supplierIdFor(str(f, "supplier")),
    supplierArticleNo: optStr(f, "supplierArticleNo"),
    contentAmount: contentAmount as string | null,
    contentUnit,
    vatRate,
    purchasePriceNet: purchasePriceNet as string | null,
    salePriceGross: salePriceGross as string | null,
    marginPercent: marginPercent as string | null,
    depositAmount: depositAmount !== null && Number(depositAmount) > 0 ? depositAmount : null,
    imageUrl,
    mhdWarnDays: mhdWarnDays as number | null,
    minStock: minStock as number | null,
    active: str(f, "active") !== "0",
    updatedAt: new Date(),
  };

  let articleId: number;
  if (id) {
    const [old] = await db.select().from(articles).where(eq(articles.id, id)).limit(1);
    if (!old) return { error: "Artikel nicht gefunden." };
    // Etikett muss neu gedruckt werden, wenn sich etwas Sichtbares geändert hat
    const labelChanged =
      old.salePriceGross !== values.salePriceGross ||
      old.name !== values.name ||
      old.contentAmount !== values.contentAmount ||
      old.contentUnit !== values.contentUnit ||
      old.ean !== values.ean ||
      old.brandId !== values.brandId ||
      (old.depositAmount ?? null) !== values.depositAmount;
    await db
      .update(articles)
      .set({ ...values, ...(labelChanged ? { priceChangedAt: new Date() } : {}) })
      .where(eq(articles.id, id));
    // altes hochgeladenes Bild löschen, wenn ersetzt
    if (old.imageUrl && old.imageUrl !== values.imageUrl && old.imageUrl.startsWith("/api/images/")) {
      const oldImg = Number(old.imageUrl.split("/").pop());
      if (oldImg) await db.delete(images).where(eq(images.id, oldImg));
    }
    articleId = id;
  } else {
    const [created] = await db
      .insert(articles)
      .values({ ...values, priceChangedAt: new Date() })
      .returning({ id: articles.id });
    articleId = created.id;
    if (firstBestBefore || firstQuantity !== null) {
      await db.insert(batches).values({
        articleId,
        bestBefore: firstBestBefore,
        quantity: firstQuantity ?? 0,
        batchNo: optStr(f, "firstBatchNo"),
        supplierId: values.supplierId,
        purchasePriceNet: values.purchasePriceNet,
        createdBy: user.id,
      });
      revalidatePath("/mhd");
    }
  }

  revalidatePath("/artikel");
  revalidatePath("/");
  // Neuer Artikel: Detailseite fragt, ob das Etikett gleich gedruckt werden soll
  redirect(`/artikel/${articleId}?gespeichert=1${id ? "" : "&neu=1"}`);
}

export async function deleteArticle(f: FormData) {
  await requireAdmin();
  const id = Number(f.get("id"));
  if (!id) return;
  const [old] = await db.select({ imageUrl: articles.imageUrl }).from(articles).where(eq(articles.id, id));
  await db.delete(articles).where(eq(articles.id, id));
  if (old?.imageUrl?.startsWith("/api/images/")) {
    const imgId = Number(old.imageUrl.split("/").pop());
    if (imgId) await db.delete(images).where(eq(images.id, imgId));
  }
  revalidatePath("/artikel");
  redirect("/artikel?geloescht=1");
}

// ---------- Chargen ----------

export async function addBatch(_prev: FormState, f: FormData): Promise<FormState> {
  const user = await requireUser();
  const articleId = Number(f.get("articleId"));
  if (!articleId) return { error: "Artikel fehlt." };
  const quantity = Number(str(f, "quantity"));
  if (!Number.isInteger(quantity) || quantity < 0) return { error: "Bitte eine gültige Menge eingeben." };
  const bestBefore = str(f, "bestBefore") || null;
  if (bestBefore && !/^\d{4}-\d{2}-\d{2}$/.test(bestBefore)) return { error: "Ungültiges MHD." };
  const receivedAt = str(f, "receivedAt") || undefined;
  const pp = optNumStr(f, "purchasePriceNet", 4);
  if (pp === "invalid") return { error: "Ungültiger Einkaufspreis." };

  await db.insert(batches).values({
    articleId,
    quantity,
    bestBefore,
    receivedAt,
    batchNo: optStr(f, "batchNo"),
    note: optStr(f, "note"),
    supplierId: await supplierIdFor(str(f, "supplier")),
    purchasePriceNet: pp,
    createdBy: user.id,
  });
  revalidatePath(`/artikel/${articleId}`);
  revalidatePath("/mhd");
  revalidatePath("/");
  return { ok: "Charge gespeichert." };
}

export async function updateBatchQuantity(f: FormData) {
  await requireUser();
  const id = Number(f.get("id"));
  const quantity = Number(f.get("quantity"));
  if (!id || !Number.isInteger(quantity) || quantity < 0) return;
  const [b] = await db.update(batches).set({ quantity }).where(eq(batches.id, id)).returning({ articleId: batches.articleId });
  if (b) revalidatePath(`/artikel/${b.articleId}`);
  revalidatePath("/mhd");
  revalidatePath("/");
}

export async function deleteBatch(f: FormData) {
  await requireUser();
  const id = Number(f.get("id"));
  if (!id) return;
  const [b] = await db.delete(batches).where(eq(batches.id, id)).returning({ articleId: batches.articleId });
  if (b) revalidatePath(`/artikel/${b.articleId}`);
  revalidatePath("/mhd");
  revalidatePath("/");
}

// ---------- Etiketten ----------

export async function markLabelsPrinted(ids: number[]) {
  await requireUser();
  const clean = ids.filter((n) => Number.isInteger(n) && n > 0).slice(0, 1000);
  if (!clean.length) return;
  await db.update(articles).set({ labelPrintedAt: new Date() }).where(inArray(articles.id, clean));
  revalidatePath("/etiketten");
  revalidatePath("/");
}
