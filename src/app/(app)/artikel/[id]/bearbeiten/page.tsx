import { notFound } from "next/navigation";
import ArticleForm from "@/components/ArticleForm";
import { getArticle, getMasterData } from "@/lib/queries";
import { priceInfo, toNum } from "@/lib/calc";

const dec = (s: string | null, max = 4) => {
  if (s === null) return "";
  const n = Number(s);
  return Number.isFinite(n) ? String(Number(n.toFixed(max))).replace(".", ",") : "";
};
/** Für ältere Artikel ohne gespeicherte Marge: aus EK und VK zurückrechnen */
const actualMargin = (ek: string | null, vk: string | null, vat: number) => {
  const m = priceInfo(toNum(ek), toNum(vk), vat).marginPercent;
  return m === null ? "" : String(Math.round(m * 10) / 10).replace(".", ",");
};
const money = (s: string | null) => (s === null ? "" : Number(s).toFixed(2).replace(".", ","));

export default async function BearbeitenPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const row = id ? await getArticle(id) : null;
  if (!row) notFound();
  const md = await getMasterData();
  const a = row.a;
  return (
    <div className="space-y-5">
      <h1 className="h1">Artikel bearbeiten</h1>
      <ArticleForm
        initial={{
          id: a.id,
          ean: a.ean ?? "",
          articleNo: a.articleNo ?? "",
          name: a.name,
          description: a.description ?? "",
          brand: row.brandName ?? "",
          category: row.categoryName ?? "",
          categoryId: a.categoryId ? String(a.categoryId) : "",
          supplier: row.supplierName ?? "",
          supplierArticleNo: a.supplierArticleNo ?? "",
          contentAmount: dec(a.contentAmount, 3),
          contentUnit: a.contentUnit ?? "",
          vatRate: String(a.vatRate),
          purchasePriceNet: dec(a.purchasePriceNet, 4),
          marginPercent: a.marginPercent !== null ? dec(a.marginPercent, 2) : actualMargin(a.purchasePriceNet, a.salePriceGross, a.vatRate),
          salePriceGross: money(a.salePriceGross),
          depositAmount: a.depositAmount !== null && Number(a.depositAmount) > 0 ? money(a.depositAmount) : "",
          imageUrl: a.imageUrl ?? "",
          mhdWarnDays: a.mhdWarnDays?.toString() ?? "",
          minStock: a.minStock?.toString() ?? "",
          active: a.active,
        }}
        brands={md.brands.map((b) => b.name)}
        categories={md.categories}
        suppliers={md.suppliers.map((s) => s.name)}
      />
    </div>
  );
}
