import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { suppliers } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { SupplierForm } from "@/components/MdForms";
import ConfirmButton from "@/components/ConfirmButton";
import { deleteSupplier } from "../../stammdaten/actions";

export default async function LieferantPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const [s] = id ? await db.select().from(suppliers).where(eq(suppliers.id, id)).limit(1) : [];
  if (!s) notFound();
  return (
    <div className="max-w-2xl space-y-5">
      <Link href="/lieferanten" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:underline"><ChevronLeft size={15} /> Lieferanten</Link>
      <div className="flex items-center justify-between">
        <h1 className="h1">{s.name}</h1>
        <Link href={`/artikel?lief=${s.id}`} className="btn">Artikel anzeigen</Link>
      </div>
      <div className="card"><SupplierForm s={s} /></div>
      {user.role === "admin" && (
        <form action={deleteSupplier}>
          <input type="hidden" name="id" value={s.id} />
          <ConfirmButton className="btn text-red-600" message={`Lieferant „${s.name}“ löschen? Artikel bleiben erhalten.`}>Lieferant löschen</ConfirmButton>
        </form>
      )}
    </div>
  );
}
