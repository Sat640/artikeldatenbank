import Link from "next/link";
import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { suppliers } from "@/db/schema";
import { SupplierForm } from "@/components/MdForms";

export default async function LieferantenPage() {
  const rows = await db
    .select({
      id: suppliers.id,
      name: suppliers.name,
      contactPerson: suppliers.contactPerson,
      phone: suppliers.phone,
      email: suppliers.email,
      customerNo: suppliers.customerNo,
      count: sql<number>`(select count(*)::int from articles a where a.supplier_id = ${suppliers.id})`,
    })
    .from(suppliers)
    .orderBy(asc(suppliers.name));
  return (
    <div className="space-y-5">
      <h1 className="h1">Lieferanten</h1>
      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="card overflow-x-auto p-0 sm:p-0">
          <table className="table">
            <thead><tr><th>Name</th><th className="hidden sm:table-cell">Kontakt</th><th className="hidden md:table-cell">Kd.-Nr.</th><th className="text-right">Artikel</th></tr></thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="hover:bg-gray-50">
                  <td><Link href={`/lieferanten/${s.id}`} className="font-medium hover:text-brand-600">{s.name}</Link></td>
                  <td className="hidden sm:table-cell text-xs text-gray-600">{[s.contactPerson, s.phone, s.email].filter(Boolean).join(" · ") || "–"}</td>
                  <td className="hidden md:table-cell">{s.customerNo ?? "–"}</td>
                  <td className="text-right"><Link href={`/artikel?lief=${s.id}`} className="hover:underline">{s.count}</Link></td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={4} className="py-8 text-center text-gray-500">Noch keine Lieferanten.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h2 className="h2 mb-3">Neuer Lieferant</h2>
          <SupplierForm />
        </div>
      </div>
    </div>
  );
}
