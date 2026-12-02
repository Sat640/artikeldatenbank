import { inArray, eq } from "drizzle-orm";
import { db } from "@/db";
import { articles, brands } from "@/db/schema";
import { articlesNeedingLabel } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { labelFormatsFrom, shortDateBerlin } from "@/lib/labeldata";
import LabelBatch from "@/components/LabelBatch";

export default async function EtikettenPage({ searchParams }: { searchParams: Promise<{ ids?: string | string[] }> }) {
  const sp = await searchParams;
  const ids = (Array.isArray(sp.ids) ? sp.ids : sp.ids ? sp.ids.split(",") : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 500);
  const settings = await getSettings();

  let initial;
  if (ids.length) {
    const rows = await db
      .select({
        id: articles.id,
        name: articles.name,
        brandName: brands.name,
        ean: articles.ean,
        articleNo: articles.articleNo,
        contentAmount: articles.contentAmount,
        contentUnit: articles.contentUnit,
        salePriceGross: articles.salePriceGross,
      depositAmount: articles.depositAmount,
      })
      .from(articles)
      .leftJoin(brands, eq(brands.id, articles.brandId))
      .where(inArray(articles.id, ids))
      .orderBy(articles.name);
    initial = rows.map((r) => ({ ...r, reason: "ausgewählt" }));
  } else {
    const rows = await articlesNeedingLabel(500);
    initial = rows.map((r) => ({
      id: r.id,
      name: r.name,
      brandName: r.brandName,
      ean: r.ean,
      articleNo: r.articleNo,
      contentAmount: r.contentAmount,
      contentUnit: r.contentUnit,
      salePriceGross: r.salePriceGross,
      depositAmount: r.depositAmount,
      reason: r.labelPrintedAt ? "geändert" : "neu",
    }));
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="h1">Etiketten drucken</h1>
        <p className="text-sm text-gray-500">
          {ids.length
            ? `${initial.length} ausgewählte Artikel.`
            : "Artikel, die neu sind oder deren Preis/Daten sich seit dem letzten Druck geändert haben."}{" "}
          Format (Regal- oder Klebeetikett) rechts wählen.
        </p>
      </div>
      <LabelBatch initial={initial} formats={labelFormatsFrom(settings)} dateStr={shortDateBerlin()} />
    </div>
  );
}
