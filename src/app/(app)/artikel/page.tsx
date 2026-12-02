import { ChevronLeft, ChevronRight, Package, Plus, Tags } from "lucide-react";
import Link from "next/link";
import { listArticles, getMasterData } from "@/lib/queries";
import { toNum } from "@/lib/calc";
import { fmtEur, todayBerlin } from "@/lib/format";
import { basePriceText, contentText, depositText } from "@/lib/labeldata";
import { getSettings } from "@/lib/settings";
import MhdBadge from "@/components/MhdBadge";
import ScanBox from "@/components/ScanBox";

const PAGE = 50;

export default async function ArtikelPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.seite) || 1);
  const filter = {
    q: sp.q?.trim() || undefined,
    categoryId: Number(sp.wg) || undefined,
    brandId: Number(sp.marke) || undefined,
    supplierId: Number(sp.lief) || undefined,
    inactive: sp.inaktiv === "1",
  };
  const [{ rows, total }, md, settings] = await Promise.all([listArticles(filter, PAGE, (page - 1) * PAGE), getMasterData(), getSettings()]);
  const today = todayBerlin();
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const qs = (p: number) => {
    const u = new URLSearchParams();
    Object.entries(sp).forEach(([k, v]) => v && k !== "seite" && u.set(k, v));
    if (p > 1) u.set("seite", String(p));
    return `?${u.toString()}`;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">Artikel <span className="text-base font-normal text-gray-500">({total})</span></h1>
        <Link href="/artikel/neu" className="btn btn-primary"><Plus size={15} /> Neuer Artikel</Link>
      </div>
      {sp.geloescht && <p className="alert-ok">Artikel gelöscht.</p>}

      <div className="card space-y-3">
        <ScanBox autoFocus={false} />
        <form className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <input name="q" defaultValue={sp.q} className="input lg:col-span-2" placeholder="Suche: Name, EAN, Marke, Art.-Nr." />
          <select name="wg" defaultValue={sp.wg} className="input">
            <option value="">Alle Warengruppen</option>
            {md.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select name="marke" defaultValue={sp.marke} className="input">
            <option value="">Alle Marken</option>
            {md.brands.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select name="lief" defaultValue={sp.lief} className="input">
            <option value="">Alle Lieferanten</option>
            {md.suppliers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1 text-sm whitespace-nowrap">
              <input type="checkbox" name="inaktiv" value="1" defaultChecked={sp.inaktiv === "1"} /> inaktive
            </label>
            <button className="btn flex-1">Filtern</button>
          </div>
        </form>
      </div>

      <form action="/etiketten" className="card overflow-x-auto p-0 sm:p-0">
        <table className="table">
          <thead>
            <tr>
              <th className="w-8"></th>
              <th className="w-14"></th>
              <th>Artikel</th>
              <th className="hidden md:table-cell">EAN</th>
              <th className="hidden lg:table-cell">Warengruppe</th>
              <th className="text-right">VK</th>
              <th className="hidden text-right sm:table-cell">Bestand</th>
              <th className="hidden md:table-cell">nächstes MHD</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => {
              const price = toNum(a.salePriceGross);
              const content = contentText(a.contentAmount, a.contentUnit);
              const bp = basePriceText(price, a.contentAmount, a.contentUnit);
              return (
                <tr key={a.id} className={`hover:bg-gray-50 ${a.active ? "" : "opacity-50"}`}>
                  <td><input type="checkbox" name="ids" value={a.id} aria-label="Für Etikettendruck auswählen" /></td>
                  <td>
                    <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded bg-gray-50">
                      {a.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.imageUrl} alt="" className="h-full w-full object-contain" loading="lazy" />
                      ) : (
                        <Package size={18} strokeWidth={1.25} className="text-gray-300" />
                      )}
                    </div>
                  </td>
                  <td>
                    <Link href={`/artikel/${a.id}`} className="font-semibold text-gray-900 hover:text-brand-600">{a.name}</Link>
                    <div className="text-xs text-gray-500">{[a.brandName, content].filter(Boolean).join(" · ")}</div>
                    {a.nextMhd && (
                      <div className="mt-1 md:hidden">
                        <MhdBadge date={a.nextMhd} today={today} warnDays={settings.defaultWarnDays} />
                      </div>
                    )}
                  </td>
                  <td className="hidden font-mono text-xs md:table-cell">{a.ean ?? "–"}</td>
                  <td className="hidden lg:table-cell">{a.categoryName ?? "–"}</td>
                  <td className="text-right whitespace-nowrap">
                    <div className="font-semibold">{fmtEur(price)}</div>
                    {bp && <div className="text-xs text-gray-500">{bp}</div>}
                    {depositText(a.depositAmount) && <div className="text-xs text-gray-500">{depositText(a.depositAmount)}</div>}
                  </td>
                  <td className="hidden text-right sm:table-cell">{a.stock}</td>
                  <td className="hidden md:table-cell"><MhdBadge date={a.nextMhd} today={today} warnDays={settings.defaultWarnDays} /></td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={8} className="py-10 text-center text-gray-500">Keine Artikel gefunden.</td></tr>
            )}
          </tbody>
        </table>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 p-3">
          <button className="btn btn-sm"><Tags size={14} /> Etiketten für ausgewählte</button>
          {pages > 1 && (
            <div className="flex items-center gap-2 text-sm">
              {page > 1 && <Link className="btn btn-sm" href={qs(page - 1)}><ChevronLeft size={14} /> zurück</Link>}
              <span className="text-gray-600">Seite {page} / {pages}</span>
              {page < pages && <Link className="btn btn-sm" href={qs(page + 1)}>weiter <ChevronRight size={14} /></Link>}
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
