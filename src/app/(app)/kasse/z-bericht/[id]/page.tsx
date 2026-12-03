import { ChevronLeft, Trash2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import BonPreview from "@/components/kasse/BonPreview";
import ConfirmButton from "@/components/ConfirmButton";
import { requireUser } from "@/lib/auth";
import { parseZSummary } from "@/lib/kasse";
import { printDocument, zReportHtml, TESTKASSE_LAYOUTS } from "@/lib/kassedruck";
import { getZReport } from "@/lib/kassequeries";
import { getSettings } from "@/lib/settings";
import { deleteZReport } from "../../actions";

export default async function ZDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requireUser();
  const id = Number((await params).id);
  const sp = await searchParams;
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [report, settings] = await Promise.all([getZReport(id), getSettings()]);
  if (!report) notFound();
  const z = parseZSummary(report.summary);

  return (
    <div className="space-y-5">
      <div>
        <Link href="/kasse/z-bericht" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
          <ChevronLeft size={15} /> Z-Bericht
        </Link>
        <h1 className="h1">Z-Bericht Nr. {report.id}</h1>
      </div>
      {sp.neu && <p className="alert-ok">Z-Bericht erstellt. Alle offenen Verkäufe sind damit abgeschlossen.</p>}
      {z ? (
        <BonPreview doc={printDocument(`Z-Bericht ${report.id}`, zReportHtml(z, settings.shopName || "Singh's Mart", TESTKASSE_LAYOUTS.z))} title={`Z-Bericht ${report.id}`} printLabel="Z-Bericht drucken">
          {user.role === "admin" && (
            <form action={deleteZReport}>
              <input type="hidden" name="id" value={report.id} />
              <ConfirmButton
                message={`Z-Bericht Nr. ${report.id} wirklich löschen? Die enthaltenen Verkäufe werden wieder offen und kommen in den nächsten Z-Bericht.`}
                className="btn text-red-600"
              >
                <Trash2 size={15} /> Z-Bericht löschen
              </ConfirmButton>
            </form>
          )}
        </BonPreview>
      ) : (
        <p className="alert-err">Die gespeicherten Daten dieses Z-Berichts sind beschädigt.</p>
      )}
      {!z && user.role === "admin" && (
        <form action={deleteZReport}>
          <input type="hidden" name="id" value={report.id} />
          <ConfirmButton message={`Z-Bericht Nr. ${report.id} wirklich löschen?`} className="btn text-red-600">
            <Trash2 size={15} /> Z-Bericht löschen
          </ConfirmButton>
        </form>
      )}
    </div>
  );
}
