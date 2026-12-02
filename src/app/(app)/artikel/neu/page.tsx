import ArticleForm from "@/components/ArticleForm";
import { getMasterData } from "@/lib/queries";
import { cleanEan } from "@/lib/ean";

export default async function NeuPage({ searchParams }: { searchParams: Promise<{ ean?: string }> }) {
  const sp = await searchParams;
  const md = await getMasterData();
  const ean = sp.ean ? cleanEan(sp.ean) : "";
  return (
    <div className="space-y-5">
      <h1 className="h1">Neuer Artikel</h1>
      <ArticleForm
        initial={{
          ean,
          articleNo: "",
          name: "",
          description: "",
          brand: "",
          category: "",
          categoryId: "",
          supplier: "",
          supplierArticleNo: "",
          contentAmount: "",
          contentUnit: "",
          vatRate: "7",
          purchasePriceNet: "",
          marginPercent: "",
          salePriceGross: "",
          depositAmount: "",
          imageUrl: "",
          mhdWarnDays: "",
          minStock: "",
          active: true,
        }}
        brands={md.brands.map((b) => b.name)}
        categories={md.categories}
        suppliers={md.suppliers.map((s) => s.name)}
        autoLookup={!!ean}
      />
    </div>
  );
}
