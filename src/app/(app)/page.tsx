import Link from "next/link";
import { sql, eq } from "drizzle-orm";
import { db } from "@/db";
import { articles } from "@/db/schema";
import { articlesNeedingLabel, mhdWarnings } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { requireUser } from "@/lib/auth";
import { fmtDate, todayBerlin } from "@/lib/format";
import ScanBox from "@/components/ScanBox";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ fehler?: string; passwort?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const settings = await getSettings();
  const today = todayBerlin();
  const [warnings, needLabel, [{ n: articleCount }], lowStock] = await Promise.all([
    mhdWarnings(today, settings.defaultWarnDays),
    articlesNeedingLabel(500),
    db.select({ n: sql<number>`count(*)::int` }).from(articles).where(eq(articles.active, true)),
    db.execute<{ id: number; name: string; stock: number; min_stock: number }>(sql`
      select a.id, a.name, a.min_stock, coalesce(sum(b.quantity),0)::int as stock
      from articles a left join batches b on b.article_id = a.id
      where a.active and a.min_stock is not null
      group by a.id having coalesce(sum(b.quantity),0) < a.min_stock
      order by a.name limit 20`),
  ]);
  const expired = warnings.filter((w) => w.daysLeft < 0);
  const soon = warnings.filter((w) => w.daysLeft >= 0);

  const tiles = [
    { label: "Aktive Artikel", value: articleCount, href: "/artikel", tone: "text-gray-900" },
    { label: "MHD abgelaufen", value: expired.length, href: "/mhd", tone: expired.length ? "text-red-600" : "text-gray-900" },
    { label: "MHD bald fällig", value: soon.length, href: "/mhd", tone: soon.length ? "text-amber-600" : "text-gray-900" },
    { label: "Etiketten offen", value: needLabel.length, href: "/etiketten", tone: needLabel.length ? "text-brand-600" : "text-gray-900" },
  ];

  return (
    <div className="space-y-6">
      {sp.passwort === "neu" && <p className="alert-ok">Neues Passwort gespeichert. Du bist angemeldet.</p>}
      {sp.fehler === "keine-berechtigung" && (
        <p className="alert-err">Für diese Seite brauchst du Administrator-Rechte.</p>
      )}
      <div>
        <h1 className="h1">Übersicht</h1>
        <p className="text-sm text-gray-500">Angemeldet als {user.displayName} · {fmtDate(today)}</p>
      </div>

      <div className="card">
        <h2 className="h2 mb-3">Artikel scannen</h2>
        <ScanBox large />
        <p className="mt-2 text-xs text-gray-500">Handscanner einfach in das Feld scannen lassen – oder Kamera-Button am Handy benutzen.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="card transition hover:border-brand-500">
            <div className="text-xs font-semibold tracking-wide text-gray-500 uppercase">{t.label}</div>
            <div className={`mt-1 text-3xl font-bold ${t.tone}`}>{t.value}</div>
          </Link>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="h2">MHD-Warnungen</h2>
            <Link href="/mhd" className="text-sm text-brand-600 hover:underline">Alle anzeigen</Link>
          </div>
          {warnings.length === 0 ? (
            <p className="text-sm text-gray-500">Keine Ware läuft bald ab.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {warnings.slice(0, 8).map((w) => (
                <li key={w.batchId} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <Link href={`/artikel/${w.articleId}`} className="font-medium hover:text-brand-600">
                    {w.articleName}
                    <span className="ml-1 text-xs text-gray-500">({w.quantity} Stk.)</span>
                  </Link>
                  <span className={`badge whitespace-nowrap ${w.daysLeft < 0 ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}>
                    {fmtDate(w.bestBefore)} · {w.daysLeft < 0 ? `seit ${-w.daysLeft} T.` : w.daysLeft === 0 ? "heute" : `noch ${w.daysLeft} T.`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="h2">Etiketten neu drucken</h2>
            <Link href="/etiketten" className="text-sm text-brand-600 hover:underline">Zum Druck</Link>
          </div>
          {needLabel.length === 0 ? (
            <p className="text-sm text-gray-500">Alle Etiketten sind aktuell.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {needLabel.slice(0, 8).map((a) => (
                <li key={a.id} className="py-2 text-sm">
                  <Link href={`/artikel/${a.id}`} className="font-medium hover:text-brand-600">{a.name}</Link>
                  <span className="ml-2 text-xs text-gray-500">{a.labelPrintedAt ? "Preis/Daten geändert" : "noch nie gedruckt"}</span>
                </li>
              ))}
            </ul>
          )}
          {lowStock.length > 0 && (
            <div className="mt-4 border-t border-gray-100 pt-3">
              <h3 className="mb-2 text-sm font-semibold text-red-700">Unter Mindestbestand</h3>
              <ul className="space-y-1 text-sm">
                {lowStock.map((r) => (
                  <li key={r.id}>
                    <Link href={`/artikel/${r.id}`} className="hover:text-brand-600">{r.name}</Link>{" "}
                    <span className="text-gray-500">({r.stock} / {r.min_stock})</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
