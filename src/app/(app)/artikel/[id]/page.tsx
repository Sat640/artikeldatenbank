import { Check, ChevronLeft, Package, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getArticle, getBatches, getMasterData } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { requireUser } from "@/lib/auth";
import { priceInfo, toNum, unitLabel } from "@/lib/calc";
import { fmtDate, fmtDateTime, fmtEur, fmtNum, fmtPct, todayBerlin } from "@/lib/format";
import { basePriceText, depositText, labelDataFor, labelFormatsFrom, shortDateBerlin } from "@/lib/labeldata";
import LabelPrinter from "@/components/LabelPrinter";
import PrintAfterCreate from "@/components/PrintAfterCreate";
import BatchForm from "@/components/BatchForm";
import MhdBadge from "@/components/MhdBadge";
import ConfirmButton from "@/components/ConfirmButton";
import { deleteArticle, deleteBatch, updateBatchQuantity } from "../actions";

export default async function ArtikelDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ gespeichert?: string; neu?: string }>;
}) {
  const user = await requireUser();
  const id = Number((await params).id);
  const sp = await searchParams;
  const row = id ? await getArticle(id) : null;
  if (!row) notFound();
  const [batchRows, settings, md] = await Promise.all([getBatches(id), getSettings(), getMasterData()]);
  const a = row.a;
  const today = todayBerlin();
  const ek = toNum(a.purchasePriceNet);
  const vk = toNum(a.salePriceGross);
  const info = priceInfo(ek, vk, a.vatRate);
  const bp = basePriceText(vk, a.contentAmount, a.contentUnit);
  const stock = batchRows.reduce((s, b) => s + b.quantity, 0);
  const nextMhd = batchRows.filter((b) => b.quantity > 0 && b.bestBefore).map((b) => b.bestBefore!).sort()[0] ?? null;
  const deposit = depositText(a.depositAmount);
  const warnDays = a.mhdWarnDays ?? settings.defaultWarnDays;
  const labelData = labelDataFor({ ...a, brandName: row.brandName }, shortDateBerlin());
  const labelFormats = labelFormatsFrom(settings);
  const needsLabel = vk !== null && (!a.labelPrintedAt || (a.priceChangedAt && a.priceChangedAt > a.labelPrintedAt));

  return (
    <div className="space-y-5">
      {sp.gespeichert && <p className="alert-ok">Gespeichert.</p>}
      {sp.neu && vk !== null && <PrintAfterCreate item={{ id: a.id, data: labelData, copies: 1 }} formats={labelFormats} />}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/artikel" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:underline"><ChevronLeft size={15} /> Artikel</Link>
          <h1 className="h1">{a.name}</h1>
          <p className="text-sm text-gray-500">
            {[row.brandName, a.contentAmount ? `${fmtNum(toNum(a.contentAmount))} ${unitLabel(a.contentUnit)}` : null, row.categoryName]
              .filter(Boolean)
              .join(" · ")}
            {!a.active && <span className="badge ml-2 bg-gray-200 text-gray-700">inaktiv</span>}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/artikel/${a.id}/bearbeiten`} className="btn btn-primary"><Pencil size={15} /> Bearbeiten</Link>
          {user.role === "admin" && (
            <form action={deleteArticle}>
              <input type="hidden" name="id" value={a.id} />
              <ConfirmButton className="btn text-red-600" message={`„${a.name}“ wirklich löschen? Alle Chargen werden mitgelöscht.`}>
                Löschen
              </ConfirmButton>
            </form>
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Übersicht */}
        <div className="card lg:col-span-2">
          <div className="grid gap-5 sm:grid-cols-[160px_1fr]">
            <div className="mx-auto flex aspect-square w-36 items-center justify-center self-start overflow-hidden rounded-md border border-gray-100 bg-white sm:w-full">
              {a.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={a.imageUrl} alt="" className="h-full w-full object-contain" />
              ) : (
                <Package size={48} strokeWidth={1.25} className="text-gray-300" />
              )}
            </div>
            <div>
              <div className="mb-3 flex items-end gap-3">
                <div className="text-4xl font-bold">{fmtEur(vk)}</div>
                <div className="pb-1 text-sm text-gray-600">
                  {bp && <div>{bp}</div>}
                  {deposit && <div className="font-medium text-gray-800">{deposit}</div>}
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
                <div><dt className="text-gray-500">EAN</dt><dd className="font-mono">{a.ean ?? "–"}</dd></div>
                <div><dt className="text-gray-500">Art.-Nr.</dt><dd>{a.articleNo ?? "–"}</dd></div>
                <div><dt className="text-gray-500">MwSt</dt><dd>{a.vatRate} %</dd></div>
                <div><dt className="text-gray-500">EK netto</dt><dd>{fmtEur(ek)}</dd></div>
                <div><dt className="text-gray-500">VK netto</dt><dd>{fmtEur(info.saleNet)}</dd></div>
                <div><dt className="text-gray-500">Rohertrag</dt><dd className={info.profit !== null && info.profit < 0 ? "text-red-600" : ""}>{fmtEur(info.profit)}</dd></div>
                <div><dt className="text-gray-500">Marge (auf EK)</dt><dd className="font-semibold">{fmtPct(info.marginPercent)}</dd></div>
                <div><dt className="text-gray-500">MwSt-Betrag</dt><dd>{fmtEur(info.vatAmount)}</dd></div>
                <div><dt className="text-gray-500">Nächstes MHD</dt><dd><MhdBadge date={nextMhd} today={today} warnDays={warnDays} /></dd></div>
                <div><dt className="text-gray-500">Pfand</dt><dd>{deposit ? fmtEur(toNum(a.depositAmount)) : "–"}</dd></div>
                <div><dt className="text-gray-500">Bestand</dt><dd className={a.minStock !== null && stock < a.minStock ? "font-semibold text-red-600" : ""}>{stock}{a.minStock !== null ? ` (min. ${a.minStock})` : ""}</dd></div>
                <div><dt className="text-gray-500">Lieferant</dt><dd>{row.supplierName ?? "–"}</dd></div>
                <div><dt className="text-gray-500">Lief.-Art.-Nr.</dt><dd>{a.supplierArticleNo ?? "–"}</dd></div>
                <div><dt className="text-gray-500">MHD-Warnung</dt><dd>{warnDays} Tage vorher</dd></div>
              </dl>
              {a.description && <p className="mt-3 text-sm whitespace-pre-line text-gray-700">{a.description}</p>}
            </div>
          </div>
        </div>

        {/* Etikett */}
        <div className="card">
          <h2 className="h2 mb-1">Etikett</h2>
          <p className="mb-3 text-xs text-gray-500">
            Zuletzt gedruckt: {fmtDateTime(a.labelPrintedAt)}
            {needsLabel && <span className="badge ml-1 bg-amber-100 text-amber-800">neu drucken</span>}
          </p>
          <LabelPrinter items={[{ id: a.id, data: labelData, copies: 1 }]} formats={labelFormats} />
        </div>
      </div>

      {/* Chargen */}
      <div className="card">
        <h2 className="h2 mb-3">Chargen / MHD <span className="text-sm font-normal text-gray-500">Bestand gesamt: {stock}</span></h2>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>MHD</th>
                <th>Charge</th>
                <th>Eingang</th>
                <th className="hidden sm:table-cell">Lieferant</th>
                <th className="hidden md:table-cell">EK</th>
                <th>Menge</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {batchRows.map((b) => (
                <tr key={b.id} className={b.quantity === 0 ? "opacity-50" : ""}>
                  <td><MhdBadge date={b.bestBefore} today={today} warnDays={warnDays} /></td>
                  <td>{b.batchNo ?? "–"}{b.note && <div className="text-xs text-gray-500">{b.note}</div>}</td>
                  <td>{fmtDate(b.receivedAt)}</td>
                  <td className="hidden sm:table-cell">{b.supplierName ?? "–"}</td>
                  <td className="hidden md:table-cell">{fmtEur(toNum(b.purchasePriceNet))}</td>
                  <td>
                    <form action={updateBatchQuantity} className="flex items-center gap-1">
                      <input type="hidden" name="id" value={b.id} />
                      <input name="quantity" defaultValue={b.quantity} className="input w-20 py-1" inputMode="numeric" />
                      <button className="btn btn-sm" title="Menge speichern"><Check size={14} /></button>
                    </form>
                  </td>
                  <td className="text-right">
                    <form action={deleteBatch}>
                      <input type="hidden" name="id" value={b.id} />
                      <ConfirmButton className="btn btn-sm btn-ghost text-red-600" message="Charge wirklich entfernen?"><Trash2 size={14} /></ConfirmButton>
                    </form>
                  </td>
                </tr>
              ))}
              {batchRows.length === 0 && (
                <tr><td colSpan={7} className="py-6 text-center text-gray-500">Noch keine Chargen erfasst.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-5 border-t border-gray-100 pt-4">
          <h3 className="mb-3 font-semibold">Neue Charge / Wareneingang</h3>
          <BatchForm articleId={a.id} suppliers={md.suppliers.map((s) => s.name)} defaultSupplier={row.supplierName ?? ""} today={today} />
        </div>
      </div>

      <p className="text-xs text-gray-400">
        Angelegt {fmtDateTime(a.createdAt)} · zuletzt geändert {fmtDateTime(a.updatedAt)}
      </p>
    </div>
  );
}
