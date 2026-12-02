import {
  Banknote,
  CheckCircle2,
  ChevronLeft,
  CloudOff,
  CreditCard,
  House,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  PAYMENT_LABEL,
  MAX_QUANTITY,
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
import { printDocument, printHtml, receiptHtml, type LayoutBlock } from "@shared/kassedruck";
import { completeSale, hotkeysWithArticles, lookupByEan, searchArticles, type HotkeyColor, type HotkeyWithArticle } from "../lib/store";
import { fmtClock, fmtDay, useNow } from "../lib/useNow";
import BonPreview from "./BonPreview";
import Numpad, { type PadKey } from "./Numpad";
import ScreenHeader from "./ScreenHeader";

type Msg = { type: "ok" | "err" | "info"; text: string } | null;
type Mode = "sale" | "pay" | "done";

export type SyncStatus = { type: "ok" | "err" | "offline"; text: string } | null;

export const HOTKEY_CLASS: Record<HotkeyColor, string> = {
  blau: "bg-blue-600 text-white hover:bg-blue-700 border-blue-700",
  gruen: "bg-green-600 text-white hover:bg-green-700 border-green-700",
  gelb: "bg-amber-400 text-amber-950 hover:bg-amber-500 border-amber-500",
  rot: "bg-red-600 text-white hover:bg-red-700 border-red-700",
  lila: "bg-purple-600 text-white hover:bg-purple-700 border-purple-700",
  grau: "bg-slate-600 text-white hover:bg-slate-700 border-slate-700",
};

// Klicks auf Kassentasten sollen den Fokus im Eingabefeld lassen (Handscanner tippt dort hinein)
const keep = (e: React.MouseEvent) => e.preventDefault();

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
  active,
  cashier,
  cashiers,
  onCashier,
  shopName,
  autoPrint,
  receiptLayout,
  articleCount,
  dataVersion,
  syncing,
  syncStatus,
  lastSync,
  onSync,
  onHome,
  onSettings,
}: {
  active: boolean;
  cashier: string;
  cashiers: string[];
  onCashier: (c: string) => void;
  shopName: string;
  autoPrint: boolean;
  receiptLayout: LayoutBlock[];
  articleCount: number;
  dataVersion: number;
  syncing: boolean;
  syncStatus: SyncStatus;
  lastSync: string | null;
  onSync: () => void;
  onHome: () => void;
  onSettings: (section?: string) => void;
}) {
  const now = useNow();
  const [mode, setMode] = useState<Mode>("sale");
  const [lines, setLines] = useState<SaleLine[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [multiplier, setMultiplier] = useState<number | null>(null);
  const [payment, setPayment] = useState<Payment>("bar");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const [hotkeys, setHotkeys] = useState<HotkeyWithArticle[]>([]);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<KasseArticle[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);

  const focusInput = useCallback(() => requestAnimationFrame(() => inputRef.current?.focus()), []);

  useEffect(() => {
    if (!active) return;
    hotkeysWithArticles().then(setHotkeys).catch(() => setHotkeys([]));
    focusInput();
  }, [active, dataVersion, focusInput]);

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
  const given = payment === "bar" ? parseEuro(input) : null;
  const change = changeFor(totals.total, given);

  const reset = useCallback(() => {
    setMode("sale");
    setLines([]);
    setSelected(null);
    setInput("");
    setMultiplier(null);
    setPayment("bar");
    setReceipt(null);
    setMsg(null);
  }, []);

  // ---------------------------------------------------------------- Artikel

  const addArticle = (a: KasseArticle) => {
    const qty = multiplier ?? 1;
    const base = mode === "done" ? [] : lines;
    if (mode !== "sale") {
      setMode("sale");
      setReceipt(null);
      setPayment("bar");
    }
    const next = addToCart(base, a, qty);
    setLines(next);
    setSelected(null); // markiert wird nur durch Antippen, damit "Menge" sonst für den nächsten Artikel gilt
    setMultiplier(null);
    setMsg({ type: "ok", text: `${qty > 1 ? `${qty} × ` : ""}${a.name} – ${fmtCents(a.price)}${a.deposit ? ` zzgl. ${fmtCents(a.deposit)} Pfand` : ""}` });
    focusInput();
  };

  const lookup = async (code: string) => {
    if (busyRef.current) {
      setMsg({ type: "err", text: "Bitte kurz warten – der Verkauf wird gerade abgeschlossen." });
      return;
    }
    try {
      const r = await lookupByEan(code);
      if ("error" in r) {
        setMsg({ type: "err", text: r.error });
        beep(false);
      } else {
        addArticle(r.article);
        beep(true);
      }
    } catch (e) {
      setMsg({ type: "err", text: `Suche fehlgeschlagen: ${String(e)}` });
    }
  };

  // ---------------------------------------------------------------- Bezahlen

  const startPay = (p: Payment) => {
    if (mode === "done") return;
    if (!lines.length) {
      setMsg({ type: "err", text: "Der Warenkorb ist leer." });
      return;
    }
    // "20 BAR": eine vorher eingetippte Zahl gilt als gegebener Betrag
    const typed = mode === "sale" && p === "bar" && input && parseEuro(input) !== null && input.length < 8 ? input : "";
    setPayment(p);
    setMode("pay");
    setInput(typed);
    setMultiplier(null);
    setMsg(null);
    focusInput();
  };

  const finish = async () => {
    if (!lines.length || busyRef.current) return;
    if (payment === "bar" && change === null) {
      setMsg({ type: "err", text: given === null ? "Bitte den gegebenen Betrag eingeben." : `Zu wenig gegeben: Es fehlen ${fmtCents(totals.total - given)}.` });
      beep(false);
      return;
    }
    busyRef.current = true;
    setBusy(true);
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
        setMode("done");
        setInput("");
        setSelected(null);
        setMsg(null);
        if (autoPrint) printHtml(printDocument(`Bon ${r.receipt.no}`, receiptHtml(r.receipt, shopName, receiptLayout)));
      }
    } catch (e) {
      setMsg({ type: "err", text: `Abschluss fehlgeschlagen: ${String(e)}` });
    } finally {
      busyRef.current = false;
      setBusy(false);
      focusInput();
    }
  };

  // ---------------------------------------------------------------- Nummernblock

  const onEnter = () => {
    const code = input.replace(/\s+/g, "");
    if (mode === "pay") return void finish();
    if (mode === "done") {
      reset();
      if (code) lookup(code);
      focusInput();
      return;
    }
    if (!code) {
      if (lines.length) setMsg({ type: "info", text: "Zum Bezahlen BAR oder KARTE drücken." });
      return;
    }
    if (code.includes(",")) {
      setMsg({ type: "err", text: "Beträge erst nach BAR eingeben. Für Artikel bitte die EAN eingeben." });
      return;
    }
    setInput("");
    lookup(code);
  };

  const onMultiply = () => {
    const n = Number(input);
    if (!/^\d+$/.test(input) || n < 1 || n > MAX_QUANTITY) {
      setMsg({ type: "err", text: `Erst die Menge eintippen (1–${MAX_QUANTITY}), dann „Menge“ drücken.` });
      return;
    }
    setInput("");
    if (selected !== null && lines[selected]) {
      setLines((l) => setQuantity(l, selected, n));
      setMsg({ type: "ok", text: `Menge geändert: ${n} × ${lines[selected].name}` });
    } else {
      setMultiplier(n);
      setMsg({ type: "info", text: `${n} × – jetzt Artikel scannen oder Taste drücken.` });
    }
  };

  const onKey = (k: PadKey) => {
    if (k === "enter") onEnter();
    else if (k === "x") {
      if (mode === "sale") onMultiply();
    } else if (k === "C") {
      if (input) setInput("");
      else {
        setMultiplier(null);
        setMsg(null);
      }
    } else if (k === "back") setInput((i) => i.slice(0, -1));
    else if (k === ",") setInput((i) => (i.includes(",") ? i : (i || "0") + ","));
    else setInput((i) => (i + k).slice(0, 20));
    focusInput();
  };

  const changeQty = (idx: number, n: number) => {
    const next = setQuantity(lines, idx, n);
    setLines(next);
    if (n <= 0) setSelected(null);
    focusInput();
  };

  // ---------------------------------------------------------------- Ansicht

  const inputLabel = mode === "pay" ? (payment === "bar" ? "Gegeben (€)" : "Kartenzahlung") : "Eingabe / EAN";

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Kasse" onHome={onHome}>
        <span className="text-sm text-gray-500">{shopName}</span>
      </ScreenHeader>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_400px]">
        {/* ---------- links: Schnelltasten / Bezahlen / Bon ---------- */}
        <div className="flex min-h-0 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {mode === "sale" && (
              <div className="space-y-3">
                <div className="relative">
                  <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400" />
                  <input
                    className="input pl-9"
                    placeholder="Artikel per Name suchen …"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && results[0]) {
                        e.preventDefault();
                        addArticle(results[0]);
                        setQ("");
                      }
                      if (e.key === "Escape") {
                        setQ("");
                        focusInput();
                      }
                    }}
                    autoComplete="off"
                    aria-label="Artikel per Name suchen"
                  />
                </div>
                {q.trim().length >= 2 ? (
                  results.length ? (
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-2">
                      {results.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onMouseDown={keep}
                          onClick={() => {
                            addArticle(a);
                            setQ("");
                          }}
                          className="rounded-md border border-gray-300 bg-white p-3 text-left shadow-sm hover:border-brand-500 hover:bg-brand-50"
                        >
                          <div className="line-clamp-2 font-medium">
                            {a.brand ? <span className="text-gray-500">{a.brand} </span> : null}
                            {a.name}
                          </div>
                          <div className="mt-1 text-sm tabular-nums">
                            {fmtCents(a.price)}
                            {a.deposit > 0 && <span className="text-xs text-gray-500"> + {fmtCents(a.deposit)} Pfand</span>}
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500">Kein Artikel gefunden.</p>
                  )
                ) : hotkeys.length ? (
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5" data-testid="schnelltasten">
                    {hotkeys.map((h, i) => (
                      <button
                        key={`${h.articleId}-${i}`}
                        type="button"
                        onMouseDown={keep}
                        disabled={!h.article}
                        onClick={() => h.article && addArticle(h.article)}
                        className={`flex h-24 flex-col justify-between rounded-lg border p-2.5 text-left shadow-sm transition select-none active:scale-[0.98] disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-400 ${HOTKEY_CLASS[h.color]}`}
                      >
                        <span className="line-clamp-2 text-[15px] leading-tight font-semibold">{h.label || h.article?.name || "Artikel fehlt"}</span>
                        <span className="text-sm tabular-nums opacity-90">
                          {h.article ? (
                            <>
                              {fmtCents(h.article.price)}
                              {h.article.deposit > 0 && <span className="text-xs"> + Pfand</span>}
                            </>
                          ) : (
                            "nicht verfügbar"
                          )}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg border-2 border-dashed border-gray-300 p-10 text-center">
                    <p className="text-gray-600">Noch keine Schnelltasten eingerichtet.</p>
                    <p className="mt-1 text-sm text-gray-500">Hier erscheinen die Artikel-Buttons, die du in den Einstellungen festlegst.</p>
                    <button type="button" className="btn btn-primary mt-4" onClick={() => onSettings("schnelltasten")}>
                      <Settings size={16} /> Schnelltasten einrichten
                    </button>
                  </div>
                )}
                {articleCount === 0 && (
                  <p className="alert-warn">Noch keine Artikel vorhanden. Bitte unter „Server“ Website und Schlüssel eintragen und synchronisieren.</p>
                )}
              </div>
            )}

            {mode === "pay" && (
              <div className="mx-auto max-w-xl space-y-4">
                <button type="button" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800" onClick={() => { setMode("sale"); setInput(""); setMsg(null); focusInput(); }}>
                  <ChevronLeft size={15} /> Zurück zum Warenkorb
                </button>
                <div className="card space-y-4">
                  <div className="flex items-center gap-3">
                    {payment === "bar" ? <Banknote size={28} className="text-green-700" /> : <CreditCard size={28} className="text-brand-600" />}
                    <h2 className="text-2xl font-semibold">Bezahlen: {PAYMENT_LABEL[payment]}</h2>
                  </div>
                  <div className="flex items-baseline justify-between border-b border-gray-200 pb-3">
                    <span className="text-gray-600">Summe</span>
                    <span className="text-4xl font-bold tabular-nums">{fmtCents(totals.total)}</span>
                  </div>
                  {payment === "bar" ? (
                    <>
                      <div className="flex items-baseline justify-between">
                        <span className="text-gray-600">Gegeben</span>
                        <span className="text-3xl font-semibold tabular-nums" data-testid="gegeben">{given === null ? "–" : fmtCents(given)}</span>
                      </div>
                      <div className="grid grid-cols-5 gap-2">
                        {quickAmounts(totals.total).map((b) => (
                          <button
                            key={b.label}
                            type="button"
                            onMouseDown={keep}
                            className="btn py-3 text-base"
                            disabled={!b.enabled}
                            onClick={() => setInput((b.cents / 100).toFixed(2).replace(".", ","))}
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-baseline justify-between rounded-md bg-gray-50 px-3 py-3">
                        <span className="font-semibold text-gray-600">Rückgeld</span>
                        {given === null ? (
                          <span className="text-3xl font-bold text-gray-400">–</span>
                        ) : change === null ? (
                          <span className="text-lg font-semibold text-red-600">Es fehlen {fmtCents(totals.total - given)}</span>
                        ) : (
                          <span className="text-4xl font-bold text-green-700 tabular-nums" data-testid="rueckgeld">{fmtCents(change)}</span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500">Betrag über den Nummernblock eingeben (z. B. 20 oder 20,50) oder einen Schnellbetrag wählen. Enter schließt ab.</p>
                    </>
                  ) : (
                    <p className="alert-info">Kartenzahlung wird nur als Zahlart gespeichert. Es ist kein Kartenterminal angebunden.</p>
                  )}
                  <button
                    type="button"
                    onMouseDown={keep}
                    className="btn btn-primary w-full py-4 text-lg"
                    disabled={busy || (payment === "bar" && change === null)}
                    onClick={finish}
                  >
                    <CheckCircle2 size={22} /> {busy ? "Wird abgeschlossen …" : "Verkauf abschließen"}
                  </button>
                </div>
              </div>
            )}

            {mode === "done" && receipt && (
              <div className="grid gap-4 xl:grid-cols-2">
                <div className="card space-y-4 self-start text-center">
                  <CheckCircle2 size={44} className="mx-auto text-green-600" />
                  <div>
                    <div className="text-xl font-semibold">Bon-Nr. {receipt.no} abgeschlossen</div>
                    <div className="text-sm text-gray-500">
                      {PAYMENT_LABEL[receipt.payment]} · {fmtCents(saleTotals(receipt.lines).total)}
                    </div>
                  </div>
                  {receipt.payment === "bar" && (
                    <div>
                      <div className="label">Rückgeld</div>
                      <div className="text-6xl font-bold text-green-700 tabular-nums" data-testid="rueckgeld-ergebnis">{fmtCents(receipt.change)}</div>
                    </div>
                  )}
                  <button type="button" onMouseDown={keep} className="btn btn-primary px-6 py-3 text-base" onClick={() => { reset(); focusInput(); }}>
                    <ShoppingCart size={18} /> Neuer Verkauf
                  </button>
                  <p className="text-xs text-gray-500">Oder einfach den nächsten Artikel scannen bzw. eine Schnelltaste drücken.</p>
                </div>
                <div className="card">
                  <BonPreview doc={printDocument(`Bon ${receipt.no}`, receiptHtml(receipt, shopName, receiptLayout))} title={`Bon ${receipt.no}`} printLabel="Bon drucken" />
                </div>
              </div>
            )}
          </div>

          {/* ---------- Fußleiste: Einstellungen, Kassierer, Sync, Datum/Uhrzeit ---------- */}
          <footer className="flex flex-wrap items-center gap-2 bg-slate-900 px-3 py-2 text-sm text-slate-200">
            <button type="button" className="btn btn-sm border-white/15 bg-slate-800 text-white hover:bg-slate-700" onClick={onHome}>
              <House size={15} /> Start
            </button>
            <button type="button" className="btn btn-sm border-white/15 bg-slate-800 text-white hover:bg-slate-700" onClick={() => onSettings()}>
              <Settings size={15} /> Einstellungen
            </button>
            <label className="ml-2 flex items-center gap-2">
              <span className="text-slate-400">Kassierer</span>
              <select className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-slate-900" value={cashier} onChange={(e) => onCashier(e.target.value)}>
                {cashiers.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn btn-sm ml-2 border-white/15 bg-slate-800 text-white hover:bg-slate-700"
              onClick={onSync}
              disabled={syncing}
              title={syncStatus?.text ?? (lastSync ? `Stand: ${new Date(lastSync).toLocaleString("de-DE")}` : "Noch nie synchronisiert")}
            >
              {syncStatus?.type === "offline" ? <CloudOff size={15} className="text-amber-300" /> : <RefreshCw size={15} className={syncing ? "animate-spin" : ""} />}
              {syncing ? "Synchronisiere …" : syncStatus?.type === "offline" ? "Offline" : syncStatus?.type === "err" ? "Sync-Fehler" : `${articleCount} Artikel`}
            </button>
            <div className="ml-auto text-right leading-tight tabular-nums">
              <div className="text-lg font-semibold text-white">{fmtClock(now)}</div>
              <div className="text-xs text-slate-400">{fmtDay(now)}</div>
            </div>
          </footer>
        </div>

        {/* ---------- rechts: gescannte Artikel, Summe, Nummernblock ---------- */}
        <aside className="flex min-h-0 flex-col border-l border-gray-200 bg-white">
          <div className="flex items-center justify-between border-b border-gray-200 px-3 py-2">
            <span className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Artikel{mode === "done" ? "" : ` (${totals.itemCount})`}</span>
            {lines.length > 0 && mode === "sale" && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => confirm("Warenkorb wirklich leeren?") && reset()}>
                <Trash2 size={13} /> Leeren
              </button>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto" data-testid="warenkorb">
            {mode === "done" ? (
              <p className="px-3 py-8 text-center text-sm text-gray-500">Verkauf abgeschlossen.</p>
            ) : lines.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-gray-500">Artikel scannen, EAN eintippen oder Schnelltaste drücken.</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {lines.map((l, i) => (
                  <li key={`${l.articleId}-${i}`} className={selected === i ? "bg-brand-50" : ""}>
                    <button
                      type="button"
                      onMouseDown={keep}
                      className="flex w-full items-start gap-2 px-3 py-2 text-left"
                      onClick={() => setSelected(selected === i ? null : i)}
                    >
                      <span className="w-9 shrink-0 font-semibold tabular-nums">{l.quantity}×</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{l.name}</span>
                        <span className="block text-xs text-gray-500">
                          {fmtCents(l.unitPrice)}
                          {l.deposit > 0 && <> + {fmtCents(l.deposit)} Pfand</>} · MwSt {l.vatRate} %
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">{fmtCents(lineTotal(l))}</span>
                    </button>
                    {selected === i && mode === "sale" && (
                      <div className="flex gap-1.5 px-3 pb-2">
                        <button type="button" onMouseDown={keep} className="btn btn-sm" onClick={() => changeQty(i, l.quantity - 1)} aria-label="Menge verringern">
                          <Minus size={14} />
                        </button>
                        <button type="button" onMouseDown={keep} className="btn btn-sm" onClick={() => changeQty(i, l.quantity + 1)} aria-label="Menge erhöhen">
                          <Plus size={14} />
                        </button>
                        <button type="button" onMouseDown={keep} className="btn btn-sm ml-auto text-red-600" onClick={() => changeQty(i, 0)}>
                          <Trash2 size={14} /> Entfernen
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-slate-900 px-4 py-2 text-white">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">Summe</span>
              {totals.deposit > 0 && mode !== "done" && <span className="text-xs text-slate-400">inkl. {fmtCents(totals.deposit)} Pfand</span>}
            </div>
            <div className="text-right text-4xl font-bold tabular-nums xl:text-5xl" data-testid="summe">
              {fmtCents(mode === "done" && receipt ? saleTotals(receipt.lines).total : totals.total)}
            </div>
          </div>

          <div className="space-y-1.5 border-t border-gray-200 p-3">
            <div>
              <div className="mb-0.5 flex justify-between text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
                <span>{inputLabel}</span>
                {multiplier !== null && <span className="text-brand-600">Menge: {multiplier} ×</span>}
              </div>
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value.replace(/[^0-9,.\s]/g, "").replace(".", ",").slice(0, 20))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onEnter();
                  } else if (e.key === "Escape") onKey("C");
                  else if (e.key === "*" || e.key === "x") {
                    e.preventDefault();
                    onKey("x");
                  }
                }}
                className="input py-2 text-right font-mono text-2xl"
                inputMode="numeric"
                autoComplete="off"
                autoFocus
                aria-label="Eingabe"
                placeholder={mode === "pay" && payment === "bar" ? "0,00" : "EAN"}
              />
              <div className={`mt-0.5 min-h-5 truncate text-sm ${msg?.type === "err" ? "text-red-600" : msg?.type === "ok" ? "text-green-700" : "text-gray-600"}`} role="status">
                {msg?.text}
              </div>
            </div>
            <Numpad onKey={onKey} />
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onMouseDown={keep}
                onClick={() => startPay("bar")}
                disabled={mode === "done" || !lines.length}
                className={`btn py-3 text-lg font-bold ${mode === "pay" && payment === "bar" ? "border-green-700 bg-green-700 text-white hover:bg-green-800" : "border-green-600 bg-green-600 text-white hover:bg-green-700"}`}
              >
                <Banknote size={22} /> BAR
              </button>
              <button
                type="button"
                onMouseDown={keep}
                onClick={() => startPay("karte")}
                disabled={mode === "done" || !lines.length}
                className={`btn py-3 text-lg font-bold ${mode === "pay" && payment === "karte" ? "border-brand-700 bg-brand-700 text-white" : "btn-primary"}`}
              >
                <CreditCard size={22} /> KARTE
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
