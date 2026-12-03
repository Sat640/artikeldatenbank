import { ChevronLeft, Trash2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import BonPreview from "@/components/kasse/BonPreview";
import ConfirmButton from "@/components/ConfirmButton";
import { requireUser } from "@/lib/auth";
import { printDocument, receiptHtml, TESTKASSE_LAYOUTS } from "@/lib/kassedruck";
import { getReceipt } from "@/lib/kassequeries";
import { getSettings } from "@/lib/settings";
import { deleteSale } from "../../actions";

export default async function BonPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [receipt, settings] = await Promise.all([getReceipt(id), getSettings()]);
  if (!receipt) notFound();
  const doc = printDocument(`Bon ${receipt.no}`, receiptHtml(receipt, settings.shopName || "Singh's Mart", TESTKASSE_LAYOUTS.bon));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/kasse/verkaeufe" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
            <ChevronLeft size={15} /> Verkäufe
          </Link>
          <h1 className="h1">Bon-Nr. {receipt.no}</h1>
        </div>
      </div>
      <BonPreview doc={doc} title={`Bon ${receipt.no}`} printLabel="Bon drucken">
        <form action={deleteSale}>
          <input type="hidden" name="id" value={receipt.no} />
          <ConfirmButton message={`Testverkauf Bon-Nr. ${receipt.no} wirklich löschen?`} className="btn text-red-600">
            <Trash2 size={15} /> Verkauf löschen
          </ConfirmButton>
        </form>
      </BonPreview>
    </div>
  );
}
