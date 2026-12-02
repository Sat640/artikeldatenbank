import ArticleForm from "@/components/ArticleForm";
import { getMasterData } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { cleanEan } from "@/lib/ean";

export default async function NeuPage({ searchParams }: { searchParams: Promise<{ ean?: string }> }) {
  const sp = await searchParams;
  const [md, settings] = await Promise.all([getMasterData(), getSettings()]);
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
          supplier: "",
          supplierArticleNo: "",
          contentAmount: "",
          contentUnit: "",
          vatRate: "7",
          purchasePriceNet: "",
          salePriceGross: "",
          imageUrl: "",
          mhdWarnDays: "",
          minStock: "",
          active: true,
        }}
        brands={md.brands.map((b) => b.name)}
        categories={md.categories}
        suppliers={md.suppliers.map((s) => s.name)}
        defaultRounding={settings.defaultRounding}
        autoLookup={!!ean}
      />
    </div>
  );
}
