import { Trash2 } from "lucide-react";
import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { brands } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { BrandForm } from "@/components/MdForms";
import ConfirmButton from "@/components/ConfirmButton";
import { deleteBrand } from "../actions";

export default async function MarkenPage() {
  const user = await requireUser();
  const rows = await db
    .select({
      id: brands.id,
      name: brands.name,
      count: sql<number>`(select count(*)::int from articles a where a.brand_id = ${brands.id})`,
    })
    .from(brands)
    .orderBy(asc(brands.name));
  return (
    <div className="space-y-5">
      <h1 className="h1">Marken</h1>
      <div className="card"><BrandForm /></div>
      <div className="card divide-y divide-gray-100 p-0 sm:p-0">
        {rows.map((b) => (
          <div key={b.id} className="flex flex-wrap items-center gap-2 p-3">
            <div className="flex-1"><BrandForm b={b} /></div>
            <a href={`/artikel?marke=${b.id}`} className="text-xs text-gray-500 hover:underline">{b.count} Artikel</a>
            {user.role === "admin" && (
              <form action={deleteBrand}>
                <input type="hidden" name="id" value={b.id} />
                <ConfirmButton className="btn btn-sm btn-ghost text-red-600" message={`Marke „${b.name}“ löschen? Artikel bleiben erhalten.`}><Trash2 size={14} /></ConfirmButton>
              </form>
            )}
          </div>
        ))}
        {rows.length === 0 && <p className="p-6 text-center text-sm text-gray-500">Noch keine Marken – sie entstehen auch automatisch beim Anlegen von Artikeln.</p>}
      </div>
    </div>
  );
}
