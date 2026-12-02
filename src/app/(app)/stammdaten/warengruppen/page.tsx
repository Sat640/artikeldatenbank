import { Trash2 } from "lucide-react";
import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { CategoryForm } from "@/components/MdForms";
import ConfirmButton from "@/components/ConfirmButton";
import { deleteCategory } from "../actions";

export default async function WarengruppenPage() {
  const user = await requireUser();
  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
      defaultVatRate: categories.defaultVatRate,
      defaultMarginPercent: categories.defaultMarginPercent,
      count: sql<number>`(select count(*)::int from articles a where a.category_id = ${categories.id})`,
    })
    .from(categories)
    .orderBy(asc(categories.name));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="h1">Warengruppen</h1>
        <p className="text-sm text-gray-500">Standard-MwSt und Marge (Aufschlag auf den EK) werden beim Anlegen eines Artikels automatisch übernommen.</p>
      </div>
      <div className="card"><CategoryForm /></div>
      <div className="card divide-y divide-gray-100 p-0 sm:p-0">
        {rows.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-2 p-3">
            <div className="flex-1"><CategoryForm c={c} /></div>
            <a href={`/artikel?wg=${c.id}`} className="text-xs text-gray-500 hover:underline">{c.count} Artikel</a>
            {user.role === "admin" && (
              <form action={deleteCategory}>
                <input type="hidden" name="id" value={c.id} />
                <ConfirmButton className="btn btn-sm btn-ghost text-red-600" message={`Warengruppe „${c.name}“ löschen? Artikel bleiben erhalten.`}><Trash2 size={14} /></ConfirmButton>
              </form>
            )}
          </div>
        ))}
        {rows.length === 0 && <p className="p-6 text-center text-sm text-gray-500">Noch keine Warengruppen.</p>}
      </div>
    </div>
  );
}
