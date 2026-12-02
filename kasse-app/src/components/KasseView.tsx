import { Banknote, CheckCircle2, CreditCard, Minus, Plus, ScanLine, Search, ShoppingCart, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MAX_QUANTITY,
  PAYMENT_LABEL,
  addToCart,
  changeFor,
  fmtCents,
  lineTotal,
  parseEuro,
  quickAmounts,
  saleTotals,
  setQuantity,
  type KasseArticle,
  type Payment,
  type Receipt,
  type SaleLine,
} from "@shared/kasse";
import { printDocument, receiptHtml } from "@shared/kassedruck";
import { completeSale, lookupByEan, searchArticles } from "../lib/store";
import BonPreview from "./BonPreview";

type Msg = { type: "ok" | "err"; text: string } | null;

function beep(ok: boolean) {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = ok ? 1200 : 300;
    g.gain.value = 0.05;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + (ok ? 0.06 : 0.25));
    o.onended = () => ctx.close();
  } catch {
    /* ohne Ton weiter */
  }
}

export default function KasseView({
  cashier,
  shopName,
  active,
  articleCount,
}: {
  cashier: string;
  shopName: string;
  active: boolean;
  articleCount: number;
}) {
  const [lines, setLines] = useState<SaleLine[]>([]);
  const [payment, setPayment] = useState<Payment>("bar");
  const [givenText, setGivenText] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [scan, setScan] = useState("");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<KasseArticle[]>([]);
  const scanRef = useRef<HTMLInputElement>(null);
  const checkingOut = useRef(false);

  const focusScan = useCallback(() => requestAnimationFrame(() => scanRef.current?.focus()), []);

  // beim Wechsel zurück auf die Kasse das Scanfeld fokussieren
  useEffect(() => {
    if (active) focusScan();
  }, [active, focusScan]);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      const r = await searchArticles(q).catch(() => []);
      if (!cancelled) setResults(r);
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);

  const totals = useMemo(() => saleTotals(lines), [lines]);
  const given = parseEuro(givenText);
  const change = changeFor(totals.total, given);

  const newSale = useCallback(() => {
    setReceipt(null);
    setLines([]);
    setGivenText("");
    setPayment("bar");
    setMsg(null);
    focusScan();
  }, [focusScan]);

  const add = (a: KasseArticle) => {
    if (receipt) {
      setReceipt(null);
      setGivenText("");
      setPayment("bar");
      setLines(addToCart([], a));
    } else {
      setLines((l) => addToCart(l, a));
    }
    setMsg({ type: "ok", text: `${a.name} – ${fmtCents(a.price)}${a.deposit ? ` zzgl. ${fmtCents(a.deposit)} Pfand` : ""}` });
  };

  const onScan = async () => {
    const code = scan.replace(/\s+/g, "");
    setScan("");
    if (!code) return;
    if (checkingOut.current) {
      setMsg({ type: "err", text: "Bitte kurz warten – der Verkauf wird gerade abgeschlossen." });
      return;
    }
    try {
      const r = await lookupByEan(code);
      if ("error" in r) {
        setMsg({ type: "err", text: r.error });
        beep(false);
      } else {
        add(r.article);
        beep(true);
      }
    } catch (e) {
      setMsg({ type: "err", text: `Suche fehlgeschlagen: ${String(e)}` });
    }
    focusScan();
  };

  const pick = (a: KasseArticle) => {
    add(a);
    setQ("");
    setResults([]);
    focusScan();
  };

  const changeQty = (idx: number, n: number) => {
    setLines((l) => setQuantity(l, idx, n));
    focusScan();
  };

  const checkout = async () => {
    if (!lines.length || busy) return;
    checkingOut.current = true;
    setBusy(true);
    setMsg(null);
    try {
      const r = await completeSale({
        cashier,
        items: lines.filter((l) => l.articleId !== null).map((l) => ({ articleId: l.articleId!, quantity: l.quantity })),
        payment,
        given: payment === "bar" ? given : null,
      });
      if ("error" in r) {
        setMsg({ type: "err", text: r.error });
        beep(false);
      } else {
        setReceipt(r.receipt);
        setLines([]);
        focusScan();
      }
    } catch (e) {
      setMsg({ type: "err", text: `Abschluss fehlgeschlagen: ${String(e)}` });
    } finally {
      checkingOut.current = false;
      setBusy(false);
    }
  };

  const canPay = lines.length > 0 && !busy && (payment === "karte" || change !== null);

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <div className="min-w-0 space-y-4 lg:col-span-3">
        <div className="card space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <ScanLine size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400" />
              <input
                ref={scanRef}
                className="input py-3 pl-10 font-mono text-lg"
                placeholder="EAN scannen oder eintippen …"
                value={scan}
                onChange={(e) => setScan(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onScan();
                  }
                }}
                inputMode="numeric"
                autoComplete="off"
                autoFocus
                aria-label="EAN scannen"
              />
            </div>
            <button type="button" className="btn btn-primary px-5" onClick={onScan}>
              Hinzufügen
            </button>
          </div>
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400" />
            <input
              className="input pl-9"
              placeholder="Oder Artikel per Name suchen …"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && results[0]) {
                  e.preventDefault();
                  pick(results[0]);
                }
                if (e.key === "Escape") {
                  setQ("");
                  focusScan();
                }
              }}
              autoComplete="off"
              aria-label="Artikel per Name suchen"
            />
            {results.length > 0 && (
              <ul className="absolute z-20 mt-1 max-h-80 w-full overflow-y-auto rounded-md border border-gray-200 bg-white shadow-lg">
                {results.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-gray-50"
                      onClick={() => pick(a)}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          {a.brand ? <span className="text-gray-500">{a.brand} </span> : null}
                          {a.name}
                        </span>
                        <span className="font-mono text-xs text-gray-500">{a.ean ?? "ohne EAN"}</span>
                      </span>
                      <span className="shrink-0 text-right tabular-nums">
                        {fmtCents(a.price)}
                        {a.deposit > 0 && <span className="block text-xs text-gray-500">zzgl. {fmtCents(a.deposit)} Pfand</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {msg && <div className={msg.type === "ok" ? "alert-ok" : "alert-err"}>{msg.text}</div>}
          {articleCount === 0 && (
            <div className="alert-warn">Noch keine Artikel vorhanden. Bitte unter „Einstellungen“ Website und Schlüssel eintragen und synchronisieren.</div>
          )}
        </div>

        {receipt ? (
          <div className="card space-y-4 text-center">
            <CheckCircle2 size={40} className="mx-auto text-green-600" />
            <div>
              <div className="text-lg font-semibold">Bon-Nr. {receipt.no} abgeschlossen</div>
              <div className="text-sm text-gray-500">
                {PAYMENT_LABEL[receipt.payment]} · {fmtCents(saleTotals(receipt.lines).total)}
              </div>
            </div>
            {receipt.payment === "bar" && (
              <div>
                <div className="label">Rückgeld</div>
                <div className="text-5xl font-bold text-green-700 tabular-nums" data-testid="rueckgeld-ergebnis">
                  {fmtCents(receipt.change)}
                </div>
              </div>
            )}
            <button type="button" className="btn btn-primary px-6 py-3 text-base" onClick={newSale}>
              <ShoppingCart size={18} /> Neuer Verkauf
            </button>
            <p className="text-xs text-gray-500">Tipp: Einfach den nächsten Artikel scannen – dann beginnt automatisch ein neuer Verkauf.</p>
          </div>
        ) : (
          <div className="card p-0 sm:p-0">
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
              <h2 className="h2">Warenkorb</h2>
              {lines.length > 0 && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => confirm("Warenkorb wirklich leeren?") && newSale()}>
                  <Trash2 size={14} /> Leeren
                </button>
              )}
            </div>
            {lines.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-gray-500">Noch keine Artikel. Bitte scannen oder suchen.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Artikel</th>
                      <th className="text-center">Menge</th>
                      <th className="text-right">Einzel</th>
                      <th className="text-right">Summe</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l, i) => (
                      <tr key={`${l.articleId}-${i}`}>
                        <td>
                          <div className="font-medium">{l.name}</div>
                          <div className="text-xs text-gray-500">
                            <span className="font-mono">{l.ean ?? "ohne EAN"}</span> · MwSt {l.vatRate} %
                            {l.deposit > 0 && <> · zzgl. {fmtCents(l.deposit)} Pfand</>}
                          </div>
                        </td>
                        <td>
                          <div className="flex items-center justify-center gap-1">
                            <button type="button" className="btn btn-sm" onClick={() => changeQty(i, l.quantity - 1)} aria-label="Menge verringern">
                              <Minus size={14} />
                            </button>
                            <input
                              className="input w-14 px-1 py-1 text-center tabular-nums"
                              inputMode="numeric"
                              value={l.quantity}
                              aria-label="Menge"
                              onChange={(e) => {
                                const n = Number(e.target.value.replace(/\D/g, ""));
                                if (n >= 1) setLines((ls) => setQuantity(ls, i, Math.min(n, MAX_QUANTITY)));
                              }}
                              onKeyDown={(e) => e.key === "Enter" && focusScan()}
                            />
                            <button type="button" className="btn btn-sm" onClick={() => changeQty(i, l.quantity + 1)} aria-label="Menge erhöhen">
                              <Plus size={14} />
                            </button>
                          </div>
                        </td>
                        <td className="text-right whitespace-nowrap tabular-nums">{fmtCents(l.unitPrice)}</td>
                        <td className="text-right font-medium whitespace-nowrap tabular-nums">{fmtCents(lineTotal(l))}</td>
                        <td className="text-right">
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => changeQty(i, 0)} aria-label="Position entfernen" title="Position entfernen">
                            <X size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="min-w-0 space-y-4 lg:col-span-2">
        {receipt ? (
          <div className="card">
            <BonPreview doc={printDocument(`Bon ${receipt.no}`, receiptHtml(receipt, shopName))} title={`Bon ${receipt.no}`} printLabel="Bon drucken" />
          </div>
        ) : (
          <>
            <div className="card bg-slate-900 text-white">
              <div className="text-xs font-semibold tracking-wider text-slate-400 uppercase">Summe</div>
              <div className="text-6xl font-bold tabular-nums" data-testid="summe">
                {fmtCents(totals.total)}
              </div>
              <div className="mt-1 text-sm text-slate-300">
                {totals.itemCount} Artikel{totals.deposit > 0 && <> · inkl. {fmtCents(totals.deposit)} Pfand</>}
              </div>
            </div>

            <div className="card space-y-4">
              <div>
                <div className="label">Zahlart</div>
                <div className="grid grid-cols-2 gap-2">
                  {(["bar", "karte"] as Payment[]).map((p) => {
                    const Icon = p === "bar" ? Banknote : CreditCard;
                    return (
                      <button
                        key={p}
                        type="button"
                        className={`btn py-3 text-base ${payment === p ? "btn-primary" : ""}`}
                        aria-pressed={payment === p}
                        onClick={() => setPayment(p)}
                      >
                        <Icon size={18} /> {PAYMENT_LABEL[p]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {payment === "bar" ? (
                <div className="space-y-3">
                  <div>
                    <label className="label" htmlFor="gegeben">Gegeben</label>
                    <input
                      id="gegeben"
                      className="input py-2.5 text-right text-xl tabular-nums"
                      inputMode="decimal"
                      placeholder="0,00"
                      value={givenText}
                      onChange={(e) => setGivenText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          if (canPay) checkout();
                        }
                      }}
                      autoComplete="off"
                    />
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {quickAmounts(totals.total).map((b) => (
                      <button
                        key={b.label}
                        type="button"
                        className="btn px-1 text-sm"
                        disabled={!b.enabled}
                        onClick={() => setGivenText((b.cents / 100).toFixed(2).replace(".", ","))}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-baseline justify-between rounded-md bg-gray-50 px-3 py-2">
                    <span className="text-sm font-semibold text-gray-600">Rückgeld</span>
                    {given === null || !lines.length ? (
                      <span className="text-2xl font-bold text-gray-400 tabular-nums">–</span>
                    ) : change === null ? (
                      <span className="text-base font-semibold text-red-600">Es fehlen {fmtCents(totals.total - given)}</span>
                    ) : (
                      <span className="text-3xl font-bold text-green-700 tabular-nums" data-testid="rueckgeld">
                        {fmtCents(change)}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <p className="alert-info">Kartenzahlung wird nur als Zahlart gespeichert. Es ist kein Kartenterminal angebunden.</p>
              )}

              <button type="button" className="btn btn-primary w-full py-3.5 text-lg" disabled={!canPay} onClick={checkout}>
                <CheckCircle2 size={20} /> {busy ? "Wird abgeschlossen …" : "Verkauf abschließen"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
