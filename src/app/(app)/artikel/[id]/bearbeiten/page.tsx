import { notFound } from "next/navigation";
import ArticleForm from "@/components/ArticleForm";
import { getArticle, getMasterData } from "@/lib/queries";
import { getSettings } from "@/lib/settings";

const dec = (s: string | null, max = 4) => {
  if (s === null) return "";
  const n = Number(s);
  return Number.isFinite(n) ? String(Number(n.toFixed(max))).replace(".", ",") : "";
};
const money = (s: string | null) => (s === null ? "" : Number(s).toFixed(2).replace(".", ","));

export default async function BearbeitenPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const row = id ? await getArticle(id) : null;
  if (!row) notFound();
  const [md, settings] = await Promise.all([getMasterData(), getSettings()]);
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
          supplier: row.supplierName ?? "",
          supplierArticleNo: a.supplierArticleNo ?? "",
          contentAmount: dec(a.contentAmount, 3),
          contentUnit: a.contentUnit ?? "",
          vatRate: String(a.vatRate),
          purchasePriceNet: dec(a.purchasePriceNet, 4),
          salePriceGross: money(a.salePriceGross),
          imageUrl: a.imageUrl ?? "",
          mhdWarnDays: a.mhdWarnDays?.toString() ?? "",
          minStock: a.minStock?.toString() ?? "",
          active: a.active,
        }}
        brands={md.brands.map((b) => b.name)}
        categories={md.categories}
        suppliers={md.suppliers.map((s) => s.name)}
        defaultRounding={settings.defaultRounding}
      />
    </div>
  );
}
