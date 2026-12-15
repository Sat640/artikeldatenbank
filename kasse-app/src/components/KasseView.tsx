import {
  Archive,
  BadgePercent,
  Banknote,
  CheckCircle2,
  ChevronLeft,
  CreditCard,
  House,
  Lock,
  Minus,
  PackagePlus,
  PauseCircle,
  Plus,
  Printer,
  Receipt as ReceiptIcon,
  Recycle,
  Scissors,
  Search,
  Settings,
  ShoppingCart,
  Tag,
  ListX,
  Trash2,
  WalletCards,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MAX_QUANTITY,
  PAYMENT_LABEL,
  REGISTERS,
  addToCart,
  amountFromInput,
  centsInputText,
  fmtCents,
  finalizeLines,
  lineGoods,
  lineTotal,
  parseEuro,
  saleTotals,
  setQuantity,
  settle,
  type DiscountRule,
  type KasseArticle,
  type Payment,
  type Receipt,
  type RegisterId,
} from "@shared/kasse";
import { useApp } from "../lib/app";
import { drawerFor, openDrawer, printReceipt } from "../lib/print";
import { completeSale, deleteParked, hotkeysWithArticles, lastReceipt, listParked, lookupByEan, parkSale, type CartLine, type HotkeyColor, type HotkeyWithArticle } from "../lib/store";
import { fmtClock, fmtDay, useNow } from "../lib/useNow";
import { beep, keepFocus, useToast } from "../ui/ui";
import { ClearBonDialog, DiscountDialog, FreeItemDialog, LeergutDialog, ParkedDialog, PriceDialog } from "./KasseDialogs";
import Numpad, { type PadKey } from "./Numpad";
import SearchDialog from "./SearchDialog";
import ServerStatus from "../ui/ServerStatus";

/** Augenbrauen: ein Button, Preis wird vorher eingetippt (700 = 7,00 €); MwSt immer 19 % */
const SERVICE_NAME = "Augenbrauen";
const SERVICE_VAT = 19;

type Mode = "sale" | "pay" | "done";
type Dialog = "rabatt" | "bonrabatt" | "preis" | "frei" | "leergut" | "parked" | "suche" | "bonLoeschen" | null;

export const HOTKEY_CLASS: Record<HotkeyColor, string> = {
  blau: "bg-blue-600 text-white hover:bg-blue-700 border-blue-700",
  gruen: "bg-green-600 text-white hover:bg-green-700 border-green-700",
  gelb: "bg-amber-400 text-amber-950 hover:bg-amber-500 border-amber-500",
  rot: "bg-red-600 text-white hover:bg-red-700 border-red-700",
  lila: "bg-purple-600 text-white hover:bg-purple-700 border-purple-700",
  grau: "bg-slate-600 text-white hover:bg-slate-700 border-slate-700 dark:bg-[#475569] dark:text-[#fff]",
  tuerkis: "bg-teal-600 text-white hover:bg-teal-700 border-teal-700",
  orange: "bg-orange-500 text-white hover:bg-orange-600 border-orange-600",
};

const HOTKEY_SIZE = { klein: "h-20 text-sm", normal: "h-24 text-[15px]", gross: "h-32 text-lg" };
const HOTKEY_MIN = { klein: "130px", normal: "150px", gross: "190px" };

function ActionButton({ icon: Icon, label, kbd, onClick, disabled, title, badge }: { icon: typeof Tag; label: string; kbd?: string; onClick: () => void; disabled?: boolean; title?: string; badge?: number }) {
  return (
    <button
      type="button"
      onMouseDown={keepFocus}
      onClick={onClick}
      disabled={disabled}
      title={title ?? (kbd ? `${label} (${kbd})` : label)}
      className="relative flex min-w-[84px] flex-1 flex-col items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-2 text-xs font-medium text-slate-700 shadow-xs transition hover:border-brand-500 hover:text-brand-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-gray-200 disabled:hover:text-slate-700"
    >
      <Icon size={18} />
      <span className="leading-tight">{label}</span>
      {kbd && <span className="absolute top-1 right-1.5 text-[9px] text-gray-400">{kbd}</span>}
      {!!badge && <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">{badge}</span>}
    </button>
  );
}

export default function KasseView({ active, register = "verkauf", onRegister }: { active: boolean; register?: RegisterId; onRegister?: (r: RegisterId) => void }) {
  const app = useApp();
  const toast = useToast();
  const s = app.settings;
  const svc = register !== "verkauf"; // Augenbrauen: nur Service-Buttons, kein Scannen
  const now = useNow();
  const [mode, setMode] = useState<Mode>("sale");
  const [lines, setLines] = useState<CartLine[]>([]);
  const [cartDiscount, setCartDiscount] = useState<DiscountRule | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [multiplier, setMultiplier] = useState<number | null>(null);
  const [payment, setPayment] = useState<Payment>("bar");
  const [cardText, setCardText] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [printAsked, setPrintAsked] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [hotkeys, setHotkeys] = useState<HotkeyWithArticle[]>([]);
  const [group, setGroup] = useState("");
  const [parkedCount, setParkedCount] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);

  const focusInput = useCallback(() => requestAnimationFrame(() => inputRef.current?.focus()), []);
  const sound = (ok: boolean) => beep(ok, s.sound);

  useEffect(() => {
    if (!active) return;
    hotkeysWithArticles().then(setHotkeys).catch(() => setHotkeys([]));
    listParked().then((l) => setParkedCount(l.length));
    focusInput();
  }, [active, app.dataVersion, focusInput]);

  // nach dem Abschluss automatisch zurück zum Verkauf (Einstellungen → Kasse)
  const [returnLeft, setReturnLeft] = useState<number | null>(null);
  useEffect(() => {
    if (mode !== "done" || !receipt || !active || s.autoReturnSeconds <= 0) {
      setReturnLeft(null);
      return;
    }
    const until = Date.now() + s.autoReturnSeconds * 1000;
    setReturnLeft(s.autoReturnSeconds);
    const t = setInterval(() => {
      const left = Math.ceil((until - Date.now()) / 1000);
      if (left > 0) return setReturnLeft(left);
      clearInterval(t);
      setMode("sale");
      setPayment("bar");
      setLines([]);
      setCartDiscount(null);
      setReceipt(null);
      setPrintAsked(false);
      setMsg(null);
      requestAnimationFrame(() => inputRef.current?.focus());
    }, 250);
    return () => clearInterval(t);
  }, [mode, receipt, active, s.autoReturnSeconds]);

  const final = useMemo(() => finalizeLines(lines, cartDiscount), [lines, cartDiscount]);
  const totals = useMemo(() => saleTotals(final), [final]);
  const payout = totals.total < 0;
  const given = parseEuro(input);
  const cardAmount = parseEuro(cardText);
  const check = settle(totals.total, payout ? (payment === "karte" ? "karte" : "bar") : payment, { given, cardAmount });
  const groups = useMemo(() => [...new Set(hotkeys.map((h) => h.group).filter(Boolean))], [hotkeys]);
  const shownHotkeys = group ? hotkeys.filter((h) => h.group === group) : hotkeys;
  const target = selected ?? (lines.length ? lines.length - 1 : null); // Ziel für Rabatt/Preis

  const reset = useCallback(() => {
    setMode("sale");
    setLines([]);
    setCartDiscount(null);
    setSelected(null);
    setInput("");
    setMultiplier(null);
    setPayment("bar");
    setCardText("");
    setReceipt(null);
    setPrintAsked(false);
    setMsg(null);
  }, []);

  // ---------------------------------------------------------------- Artikel

  const addArticle = (a: KasseArticle) => {
    const qty = multiplier ?? 1;
    const base = mode === "done" ? [] : lines;
    if (mode === "done") {
      setCartDiscount(null);
      setReceipt(null);
      setPrintAsked(false);
    }
    setMode("sale");
    setPayment("bar");
    setLines(addToCart(base, a, qty) as CartLine[]);
    setSelected(null);
    setMultiplier(null);
    setMsg({ type: "ok", text: `${qty > 1 ? `${qty} × ` : ""}${a.name} – ${fmtCents(a.price)}${a.deposit ? ` zzgl. ${fmtCents(a.deposit)} Pfand` : ""}` });
    focusInput();
  };

  const addLine = (l: CartLine) => {
    const base = mode === "done" ? [] : lines;
    if (mode === "done") {
      setCartDiscount(null);
      setReceipt(null);
      setPrintAsked(false);
    }
    setMode("sale");
    setLines([...base, l]);
    setSelected(null);
    setMultiplier(null);
    focusInput();
  };

  const lookup = async (code: string) => {
    if (busyRef.current) return setMsg({ type: "err", text: "Bitte kurz warten – der Verkauf wird gerade abgeschlossen." });
    try {
      const r = await lookupByEan(code);
      if ("error" in r) {
        setMsg({ type: "err", text: r.error });
        sound(false);
      } else {
        addArticle(r.article);
        sound(true);
      }
    } catch (e) {
      setMsg({ type: "err", text: `Suche fehlgeschlagen: ${String(e)}` });
    }
  };

  const changeQty = (idx: number, n: number) => {
    setLines((l) => setQuantity(l, idx, n) as CartLine[]);
    if (n <= 0) setSelected(null);
    focusInput();
  };

  // ---------------------------------------------------------------- Bezahlen

  const startPay = (p: Payment) => {
    if (mode === "done") return;
    if (!lines.length) return setMsg({ type: "err", text: "Der Warenkorb ist leer." });
    if (p === "karte" && !s.cardEnabled) return;
    // vorher eingetippter Betrag wird als „gegeben“ übernommen (1010 → 10,10 €)
    const typed = mode === "sale" && p !== "karte" && !payout ? amountFromInput(input) : null;
    setPayment(payout && p === "gemischt" ? "bar" : p);
    setMode("pay");
    setInput(typed ? centsInputText(String(typed)) : "");
    setCardText("");
    setMultiplier(null);
    setMsg(null);
    focusInput();
  };

  const finish = async () => {
    if (!lines.length || busyRef.current) return;
    if (!check.ok) {
      setMsg({ type: "err", text: check.error });
      sound(false);
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const r = await completeSale({
        user: { id: app.user.id, name: app.user.name },
        register,
        lines,
        cartDiscount,
        payment: payout ? (payment === "karte" ? "karte" : "bar") : payment,
        given,
        cardAmount,
      });
      if ("error" in r) {
        setMsg({ type: "err", text: r.error });
        sound(false);
      } else {
        setReceipt(r.receipt);
        setMode("done");
        setInput("");
        setSelected(null);
        setMsg(null);
        setPrintAsked(false);
        // Bon automatisch auf dem Bondrucker, Schublade geht dabei auf
        const drawer = drawerFor(r.receipt, s);
        if (s.printMode === "immer") void printReceipt(r.receipt, s, s.printCopies, drawer);
        else if (drawer) void openDrawer(s, s.printTarget !== "bondrucker");
        app.bump();
      }
    } catch (e) {
      setMsg({ type: "err", text: `Abschluss fehlgeschlagen: ${String(e)}` });
    } finally {
      busyRef.current = false;
      setBusy(false);
      focusInput();
    }
  };

  // ---------------------------------------------------------------- Nummernblock & Tasten

  const onEnter = () => {
    const code = input.replace(/\s+/g, "");
    if (mode === "pay") return void finish();
    if (mode === "done") {
      reset();
      if (code) {
        if (svc) setInput(input); // eingetippter Preis bleibt für den nächsten Bon stehen
        else lookup(code);
      }
      return focusInput();
    }
    if (!code) {
      if (lines.length) setMsg({ type: "info", text: "Zum Bezahlen BAR oder KARTE drücken." });
      return;
    }
    if (svc) return setMsg({ type: "info", text: `Jetzt auf „${SERVICE_NAME}“ tippen, um ${input} € zu buchen.` });
    if (code.includes(",")) return setMsg({ type: "err", text: "Für einen Betrag ohne Artikel „Freier Artikel“ nutzen. Für Artikel bitte die EAN eingeben." });
    setInput("");
    lookup(code);
  };

  const onMultiply = () => {
    const n = Number(input);
    if (!/^\d+$/.test(input) || n < 1 || n > MAX_QUANTITY) return setMsg({ type: "err", text: `Erst die Menge eintippen (1–${MAX_QUANTITY}), dann „Menge“ drücken.` });
    setInput("");
    if (selected !== null && lines[selected]) {
      changeQty(selected, n);
      setMsg({ type: "ok", text: `Menge geändert: ${n} × ${lines[selected].name}` });
    } else {
      setMultiplier(n);
      setMsg({ type: "info", text: `${n} × – jetzt Artikel scannen oder Taste drücken.` });
    }
  };

  const onKey = (k: PadKey) => {
    if (k === "enter") onEnter();
    else if (k === "x") {
      if (svc) setMsg({ type: "info", text: `Jede Buchung ist eine eigene Zeile – einfach erneut auf „${SERVICE_NAME}“ tippen.` });
      else if (mode === "sale") onMultiply();
    } else if (k === "C") {
      if (input) setInput("");
      else {
        setMultiplier(null);
        setMsg(null);
      }
    } else if (mode === "pay" || svc) {
      // Beträge (auch der Preis in der Augenbrauen-Kasse): Ziffern laufen in die Cent-Stellen (1010 → 10,10)
      if (k === "back") setInput((i) => centsInputText(i.slice(0, -1)));
      else if (k !== ",") setInput((i) => centsInputText(i + k));
    } else if (k === "back") setInput((i) => i.slice(0, -1));
    else if (k === ",") setInput((i) => (i.includes(",") ? i : (i || "0") + ","));
    else setInput((i) => (i + k).slice(0, 20));
    focusInput();
  };

  const parkNow = async () => {
    if (!lines.length) return;
    await parkSale(app.user.name, { lines, cartDiscount }, null);
    reset();
    setParkedCount((n) => n + 1);
    toast("ok", "Bon geparkt.");
    focusInput();
  };

  const can = app.can;
  const isAdmin = app.user.role === "admin";
  const open = (d: Dialog) => {
    if (mode !== "sale" && d !== "parked" && d !== "frei" && d !== "leergut") return;
    setDialog(d);
  };

  // Funktionstasten
  useEffect(() => {
    if (!active || dialog) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const map: Record<string, () => void> = {
        F2: () => !svc && mode !== "pay" && setDialog("suche"),
        F3: () => !svc && can("freierArtikel") && setDialog("frei"),
        F4: () => !svc && mode === "sale" && lines.length && parkNow(),
        F5: () => startPay("bar"),
        F6: () => s.cardEnabled && startPay("karte"),
        F7: () => !svc && can("leergut") && setDialog("leergut"),
        F8: () => !svc && mode === "sale" && target !== null && can("rabatt") && setDialog("rabatt"),
        F9: () => !svc && mode === "sale" && lines.length && can("rabatt") && setDialog("bonrabatt"),
      };
      if (map[e.key]) {
        e.preventDefault();
        map[e.key]();
      } else if (e.key === "Delete" && mode === "sale" && selected !== null && document.activeElement === inputRef.current) {
        e.preventDefault();
        changeQty(selected, 0);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // ---------------------------------------------------------------- Ansicht

  const inputLabel = mode === "pay" ? (payout ? "Auszahlung" : payment === "karte" ? "Kartenzahlung" : "Gegeben bar (€)") : svc ? "Eingabe" : "Eingabe / EAN";

  const printLast = async () => {
    const r = await lastReceipt(register);
    if (r) void printReceipt(r, s, 1);
    else toast("info", "Es gibt noch keinen Bon.");
  };

  /** Augenbrauen-Button: Preis aus der Eingabe (700 = 7,00 €), jede Buchung eine eigene Zeile */
  const servicePrice = svc && mode !== "pay" ? amountFromInput(input) : null;
  const addService = () => {
    const price = amountFromInput(input);
    if (price === null || price <= 0) {
      sound(false);
      setMsg({ type: "err", text: `Erst den Preis eintippen (z. B. 700 = 7,00 €), dann auf „${SERVICE_NAME}“ tippen.` });
      return focusInput();
    }
    const base = mode === "done" ? [] : lines;
    if (mode === "done") {
      setCartDiscount(null);
      setReceipt(null);
      setPrintAsked(false);
    }
    setMode("sale");
    setPayment("bar");
    setLines([...base, { articleId: null, ean: null, name: SERVICE_NAME, quantity: 1, unitPrice: price, deposit: 0, vatRate: SERVICE_VAT, free: true, discountRule: null }]);
    setSelected(null);
    setMultiplier(null);
    setInput("");
    setMsg({ type: "ok", text: `${SERVICE_NAME} – ${fmtCents(price)}` });
    sound(true);
    focusInput();
  };
  const modalBase = target !== null && final[target] ? lineGoods(final[target]) : 0;

  return (
    <div className="flex h-full flex-col">
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_400px]">
        {/* ---------- links: Funktionen, Schnelltasten, Bezahlen, Bon ---------- */}
        <div className="flex min-h-0 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {mode === "sale" && svc && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2" aria-label="Kassenfunktionen">
                  <ActionButton icon={Banknote} label="Schublade" onClick={() => void openDrawer(s)} disabled={!can("kassenbuch")} title="Kassenschublade öffnen" />
                  <ActionButton icon={Printer} label="Letzter Bon" onClick={printLast} />
                </div>
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={addService}
                  data-testid="augenbrauen-button"
                  className={`flex h-48 w-full max-w-md flex-col justify-between rounded-2xl border p-5 text-left shadow-sm transition select-none active:scale-[0.98] ${HOTKEY_CLASS.lila}`}
                >
                  <span className="flex items-center gap-2 text-2xl font-bold">
                    <Scissors size={26} /> {SERVICE_NAME}
                  </span>
                  <span className="text-4xl font-bold tabular-nums">{servicePrice !== null && servicePrice > 0 ? fmtCents(servicePrice) : "Preis eintippen"}</span>
                </button>
                <p className="text-sm text-gray-500">Preis über den Nummernblock eintippen (700 = 7,00 €) und auf „{SERVICE_NAME}“ tippen. Jede Buchung wird eine eigene Zeile auf dem Bon, MwSt 19 %.</p>
              </div>
            )}

            {mode === "sale" && !svc && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2" aria-label="Kassenfunktionen">
                  <ActionButton icon={Search} label="Suchen" kbd="F2" onClick={() => setDialog("suche")} />
                  <ActionButton icon={BadgePercent} label="Rabatt" kbd="F8" onClick={() => open("rabatt")} disabled={target === null || !can("rabatt")} />
                  <ActionButton icon={ReceiptIcon} label="Bon-Rabatt" kbd="F9" onClick={() => open("bonrabatt")} disabled={!lines.length || !can("rabatt")} />
                  <ActionButton icon={Tag} label="Preis ändern" onClick={() => open("preis")} disabled={target === null || !can("preis") || !!lines[target ?? -1]?.free || !!lines[target ?? -1]?.leergut} />
                  <ActionButton icon={PackagePlus} label="Freier Artikel" kbd="F3" onClick={() => open("frei")} disabled={!can("freierArtikel")} />
                  <ActionButton icon={Recycle} label="Leergut" kbd="F7" onClick={() => open("leergut")} disabled={!can("leergut")} />
                  <ActionButton icon={PauseCircle} label="Parken" kbd="F4" onClick={() => mode === "sale" && parkNow()} disabled={!lines.length || mode !== "sale"} />
                  <ActionButton icon={Archive} label="Geparkt" onClick={() => setDialog("parked")} badge={parkedCount} disabled={!parkedCount} />
                  <ActionButton icon={Banknote} label="Schublade" onClick={() => void openDrawer(s)} disabled={!can("kassenbuch")} title="Kassenschublade öffnen" />
                  <ActionButton icon={Printer} label="Letzter Bon" onClick={printLast} />
                </div>

                  <>
                    {groups.length > 0 && (
                      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Schnelltasten-Gruppen">
                        {["", ...groups].map((g) => (
                          <button
                            key={g || "alle"}
                            type="button"
                            role="tab"
                            aria-selected={group === g}
                            onMouseDown={keepFocus}
                            onClick={() => setGroup(g)}
                            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${group === g ? "bg-ink text-white" : "bg-white text-slate-700 ring-1 ring-gray-200 hover:ring-brand-500"}`}
                          >
                            {g || "Alle"}
                          </button>
                        ))}
                      </div>
                    )}
                    {shownHotkeys.length ? (
                      <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${HOTKEY_MIN[s.hotkeySize]}, 1fr))` }} data-testid="schnelltasten">
                        {shownHotkeys.map((h, i) => (
                          <button
                            key={`${h.articleId}-${i}`}
                            type="button"
                            onMouseDown={keepFocus}
                            disabled={!h.article}
                            onClick={() => h.article && addArticle(h.article)}
                            className={`flex ${HOTKEY_SIZE[s.hotkeySize]} flex-col justify-between rounded-xl border p-2.5 text-left shadow-sm transition select-none active:scale-[0.97] disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-400 ${HOTKEY_CLASS[h.color]}`}
                          >
                            <span className="line-clamp-2 leading-tight font-semibold">{h.label || h.article?.name || "Artikel fehlt"}</span>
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
                      <div className="flex flex-col items-center rounded-xl border-2 border-dashed border-gray-300 p-10 text-center">
                        <p className="text-gray-600">Noch keine Schnelltasten eingerichtet.</p>
                        <p className="mt-1 text-sm text-gray-500">Hier erscheinen die Artikel-Buttons, die du in den Einstellungen festlegst.</p>
                        {isAdmin && (
                          <button type="button" className="btn btn-primary mt-4" onClick={() => app.navigate("einstellungen", "schnelltasten")}>
                            <Settings size={16} /> Schnelltasten einrichten
                          </button>
                        )}
                      </div>
                    )}
                  </>
                {app.articleCount === 0 && <p className="alert-warn">Noch keine Artikel vorhanden. Bitte unter „Server“ Website und Schlüssel eintragen und synchronisieren.</p>}
              </div>
            )}

            {mode === "pay" && (
              <div className="mx-auto max-w-xl space-y-4">
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-slate-900"
                  onClick={() => {
                    setMode("sale");
                    setInput("");
                    setMsg(null);
                    focusInput();
                  }}
                >
                  <ChevronLeft size={15} /> Zurück zum Warenkorb (Esc)
                </button>
                <div className="card space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-2xl font-semibold text-slate-900">{payout ? "Auszahlung" : "Bezahlen"}</h2>
                    <div className="inline-flex rounded-lg border border-gray-300 bg-gray-100 p-0.5" role="radiogroup" aria-label="Zahlart">
                      {(payout ? (["bar", "karte"] as Payment[]) : (["bar", "karte", "gemischt"] as Payment[]))
                        .filter((p) => (p === "karte" ? s.cardEnabled : p === "gemischt" ? s.cardEnabled && s.mixedEnabled : true))
                        .map((p) => {
                          const I = p === "bar" ? Banknote : p === "karte" ? CreditCard : WalletCards;
                          return (
                            <button
                              key={p}
                              type="button"
                              role="radio"
                              aria-checked={payment === p}
                              onMouseDown={keepFocus}
                              onClick={() => {
                                setPayment(p);
                                setMsg(null);
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition ${payment === p ? "bg-white text-slate-900 shadow-sm" : "text-gray-600 hover:text-slate-900"}`}
                            >
                              <I size={15} /> {payout && p === "karte" ? "Auf Karte" : PAYMENT_LABEL[p]}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between border-b border-gray-200 pb-4">
                    <span className="text-gray-500">{payout ? "Auszuzahlen" : "Summe"}</span>
                    <span className="text-5xl font-bold text-slate-900 tabular-nums">{fmtCents(Math.abs(totals.total))}</span>
                  </div>

                  {payout ? (
                    <p className="alert-info">{payment === "karte" ? "Der Betrag wird auf die Karte zurückgebucht (ohne Terminal)." : "Den Betrag bar aus der Kasse auszahlen."}</p>
                  ) : (
                    <>
                      {payment === "gemischt" && (
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="label" htmlFor="kartenbetrag">Kartenbetrag (€)</label>
                            <input
                              id="kartenbetrag"
                              className="input py-2.5 text-right text-xl tabular-nums"
                              inputMode="decimal"
                              value={cardText}
                              onChange={(e) => setCardText(centsInputText(e.target.value))}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  focusInput();
                                }
                              }}
                              placeholder="0,00"
                            />
                          </div>
                          <div>
                            <div className="label">Rest bar</div>
                            <div className="flex h-[46px] items-center justify-end rounded-lg bg-gray-50 px-3 text-xl font-semibold tabular-nums">
                              {cardAmount !== null && cardAmount < totals.total ? fmtCents(totals.total - cardAmount) : "–"}
                            </div>
                          </div>
                        </div>
                      )}
                      {payment !== "karte" && (
                        <>
                          <div className="flex items-baseline justify-between">
                            <span className="text-gray-500">Gegeben bar</span>
                            <span className="text-3xl font-semibold text-slate-900 tabular-nums" data-testid="gegeben">
                              {given === null ? "–" : fmtCents(given)}
                            </span>
                          </div>
                          <div className="grid grid-cols-5 gap-2">
                            {(() => {
                              const due = payment === "gemischt" ? Math.max(0, totals.total - (cardAmount ?? 0)) : totals.total;
                              return [{ label: "Passend", cents: due, enabled: due > 0 }, ...s.quickNotes.map((c) => ({ label: `${(c / 100).toLocaleString("de-DE")} €`, cents: c, enabled: c >= due && due > 0 }))].map((b) => (
                                <button key={b.label} type="button" onMouseDown={keepFocus} className="btn py-3 text-base" disabled={!b.enabled} onClick={() => setInput((b.cents / 100).toFixed(2).replace(".", ","))}>
                                  {b.label}
                                </button>
                              ));
                            })()}
                          </div>
                          <div className="flex items-baseline justify-between rounded-xl bg-gray-50 px-4 py-3">
                            <span className="font-semibold text-gray-600">Rückgeld</span>
                            {check.ok ? (
                              <span className="text-4xl font-bold text-green-600 tabular-nums" data-testid="rueckgeld">
                                {fmtCents(check.change)}
                              </span>
                            ) : given === null ? (
                              <span className="text-3xl font-bold text-gray-400">–</span>
                            ) : (
                              <span className="text-base font-semibold text-red-600">{check.error}</span>
                            )}
                          </div>
                        </>
                      )}
                      {payment === "karte" && <p className="alert-info">Kartenzahlung wird gespeichert. Es ist kein Kartenterminal angebunden.</p>}
                    </>
                  )}

                  <button type="button" onMouseDown={keepFocus} className="btn btn-success w-full py-4 text-lg" disabled={busy || !check.ok} onClick={finish}>
                    <CheckCircle2 size={22} /> {busy ? "Wird abgeschlossen …" : payout ? "Auszahlen" : "Verkauf abschließen"} <span className="text-xs opacity-80">(Enter)</span>
                  </button>
                </div>
              </div>
            )}

            {mode === "done" && receipt && (
              <div className="flex min-h-full items-center justify-center">
                <div className="card w-full max-w-lg space-y-5 text-center">
                  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-50 text-green-600 dark:bg-green-950/60">
                    <CheckCircle2 size={32} />
                  </span>
                  <div>
                    <div className="text-xl font-semibold text-slate-900">Bon-Nr. {receipt.no} abgeschlossen</div>
                    <div className="text-sm text-gray-500">
                      {PAYMENT_LABEL[receipt.payment]} · {fmtCents(saleTotals(receipt.lines).total)}
                    </div>
                  </div>
                  {receipt.payment !== "karte" && (
                    <div>
                      <div className="label">{saleTotals(receipt.lines).total < 0 ? "Auszahlen" : "Rückgeld"}</div>
                      <div className="text-7xl font-bold text-green-600 tabular-nums" data-testid="rueckgeld-ergebnis">
                        {fmtCents(receipt.change)}
                      </div>
                    </div>
                  )}
                  {s.printMode === "fragen" && !printAsked ? (
                    <div className="space-y-2 rounded-xl bg-gray-50 p-3">
                      <div className="text-sm font-medium text-slate-900">Bon drucken?</div>
                      <div className="flex justify-center gap-2">
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => {
                            void printReceipt(receipt, s);
                            setPrintAsked(true);
                            focusInput();
                          }}
                        >
                          <Printer size={16} /> Ja, drucken
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => {
                            setPrintAsked(true);
                            focusInput();
                          }}
                        >
                          Kein Bon
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500">{s.printMode === "immer" ? "Der Bon wird gedruckt." : ""}</p>
                  )}
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onMouseDown={keepFocus}
                      className="btn btn-primary btn-lg"
                      onClick={() => {
                        reset();
                        focusInput();
                      }}
                    >
                      <ShoppingCart size={18} /> Neuer Verkauf
                    </button>
                    {(s.printMode !== "fragen" || printAsked) && (
                      <button type="button" onMouseDown={keepFocus} className="btn btn-lg" onClick={() => void printReceipt(receipt, s, 1)}>
                        <Printer size={18} /> {s.printMode === "immer" ? "Nochmal drucken" : "Bon drucken"}
                      </button>
                    )}
                  </div>
                  {returnLeft !== null ? (
                    <p className="text-sm font-medium text-brand-600" data-testid="auto-zurueck">
                      Automatisch zurück zum Verkauf in {returnLeft} s
                    </p>
                  ) : (
                    <p className="text-xs text-gray-500">{svc ? "Für den nächsten Kunden auf „Neuer Verkauf“ tippen." : "Oder einfach den nächsten Artikel scannen bzw. eine Schnelltaste drücken."}</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ---------- Fußleiste ---------- */}
          <footer className="flex flex-wrap items-center gap-2 bg-ink px-3 py-2 text-sm text-ink-muted">
            <button type="button" className="btn border-ink-line bg-ink-soft px-4 text-white hover:bg-ink-line" onClick={app.goHome} title="Zur Startseite (mit PIN)">
              <House size={17} /> Home
            </button>
            {onRegister && (
              <div className="inline-flex rounded-lg border border-ink-line bg-ink-soft p-0.5" role="radiogroup" aria-label="Kasse wechseln">
                {(Object.keys(REGISTERS) as RegisterId[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={register === r}
                    onMouseDown={keepFocus}
                    onClick={() => onRegister(r)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition ${register === r ? "bg-white text-slate-900 shadow-sm" : "text-white hover:bg-ink-line"}`}
                  >
                    {r === "verkauf" ? <ShoppingCart size={15} /> : <Scissors size={15} />} {REGISTERS[r].label}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onMouseDown={keepFocus}
              className="btn h-10 w-12 justify-center border-teal-400/40 bg-teal-600 px-0 text-white shadow-sm hover:bg-teal-500 disabled:opacity-40"
              onClick={() => setDialog("bonLoeschen")}
              disabled={!lines.length || mode === "done"}
              title="Aktuellen Bon löschen"
              aria-label="Bon löschen"
              data-testid="bon-loeschen"
            >
              <ListX size={20} />
            </button>
            <span className="ml-2 text-xs">Kassierer</span>
            <span className="font-semibold text-white">{app.user.name}</span>
            <button type="button" className="btn btn-sm border-ink-line bg-ink-soft text-white hover:bg-ink-line" onClick={app.lock} title="Kasse sperren (F12)">
              <Lock size={14} /> Sperren
            </button>
            <span className="ml-1">
              <ServerStatus dark />
            </span>
            <div className="ml-auto text-right leading-tight tabular-nums">
              <div className="text-lg font-semibold text-white">{fmtClock(now)}</div>
              <div className="text-xs">{fmtDay(now)}</div>
            </div>
          </footer>
        </div>

        {/* ---------- rechts: Artikel, Summe, Nummernblock ---------- */}
        <aside className="flex min-h-0 flex-col border-l border-gray-200 bg-white">
          <div className="flex items-center justify-between border-b border-gray-200 px-3 py-2">
            <span className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Artikel{mode === "done" ? "" : ` (${totals.itemCount})`}</span>
            {lines.length > 0 && mode === "sale" && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => (!s.confirmClear || confirm("Warenkorb wirklich leeren?")) && reset()}>
                <Trash2 size={13} /> Leeren
              </button>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto" data-testid="warenkorb">
            {mode === "done" ? (
              <p className="px-3 py-8 text-center text-sm text-gray-500">Verkauf abgeschlossen.</p>
            ) : lines.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-10 text-center text-sm text-gray-500">
                <ShoppingCart size={28} className="mb-2 text-gray-300" />
                {svc ? `Preis eintippen und auf „${SERVICE_NAME}“ tippen.` : "Artikel scannen, EAN eintippen oder Schnelltaste drücken."}
              </div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {final.map((l, i) => {
                  const raw = lines[i];
                  const leergut = raw.leergut;
                  return (
                    <li key={`${l.articleId}-${i}`} className={selected === i ? "bg-brand-50" : ""}>
                      <button type="button" onMouseDown={keepFocus} className="flex w-full items-start gap-2 px-3 py-2 text-left" onClick={() => setSelected(selected === i ? null : i)}>
                        <span className="w-9 shrink-0 font-semibold text-slate-900 tabular-nums">{l.quantity}×</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-slate-900">
                            {l.name}
                            {raw.priceChanged && <span className="badge ml-1 bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">Preis geändert</span>}
                          </span>
                          <span className="block text-xs text-gray-500">
                            {leergut ? `${fmtCents(l.deposit)} je Stück` : fmtCents(l.unitPrice)}
                            {!leergut && l.deposit > 0 && <> + {fmtCents(l.deposit)} Pfand</>} · MwSt {l.vatRate} %
                          </span>
                          {!!l.discount && (
                            <span className="block text-xs font-medium text-red-600">
                              Rabatt {raw.discountRule?.kind === "prozent" ? `${String(raw.discountRule.value).replace(".", ",")} % ` : ""}−{fmtCents(l.discount)}
                            </span>
                          )}
                        </span>
                        <span className={`shrink-0 font-semibold tabular-nums ${lineTotal(l) < 0 ? "text-red-600" : "text-slate-900"}`}>{fmtCents(lineTotal(l))}</span>
                      </button>
                      {selected === i && mode === "sale" && (
                        <div className="flex gap-1.5 px-3 pb-2">
                          <button type="button" onMouseDown={keepFocus} className="btn btn-sm" onClick={() => changeQty(i, l.quantity - 1)} aria-label="Menge verringern">
                            <Minus size={14} />
                          </button>
                          <button type="button" onMouseDown={keepFocus} className="btn btn-sm" onClick={() => changeQty(i, l.quantity + 1)} aria-label="Menge erhöhen">
                            <Plus size={14} />
                          </button>
                          {can("rabatt") && !leergut && !svc && (
                            <button type="button" onMouseDown={keepFocus} className="btn btn-sm" onClick={() => setDialog("rabatt")}>
                              <BadgePercent size={14} /> Rabatt
                            </button>
                          )}
                          <button type="button" onMouseDown={keepFocus} className="btn btn-sm ml-auto text-red-600" onClick={() => changeQty(i, 0)}>
                            <Trash2 size={14} /> Entfernen
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Summe: eine schmale Zeile, damit mehr gescannte Artikel sichtbar sind */}
          <div className="flex items-center gap-3 bg-ink px-4 py-1.5 text-white">
            <div className="min-w-0 leading-tight">
              <div className="text-xs font-semibold tracking-wider text-ink-muted uppercase">{payout && mode !== "done" ? "Auszahlung" : "Summe"}</div>
              {mode !== "done" && (totals.discount > 0 || totals.deposit !== 0) && (
                <div className="truncate text-[11px] text-ink-muted">
                  {totals.discount > 0 && <span className="text-red-300">Rabatt −{fmtCents(totals.discount)}</span>}
                  {totals.discount > 0 && totals.deposit !== 0 && " · "}
                  {totals.deposit !== 0 && <>Pfand {fmtCents(totals.deposit)}</>}
                </div>
              )}
            </div>
            <div className="ml-auto text-3xl font-bold tabular-nums" data-testid="summe">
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
                onChange={(e) => setInput(mode === "pay" || svc ? centsInputText(e.target.value) : e.target.value.replace(/[^0-9,.\s]/g, "").replace(".", ",").slice(0, 20))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onEnter();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    if (mode === "pay") {
                      setMode("sale");
                      setInput("");
                    } else onKey("C");
                  } else if (e.key === "*" || e.key === "x") {
                    e.preventDefault();
                    onKey("x");
                  } else if ((e.key === "+" || e.key === "-") && mode === "sale" && target !== null && !input) {
                    e.preventDefault();
                    changeQty(target, lines[target].quantity + (e.key === "+" ? 1 : -1));
                  }
                }}
                className="input py-2 text-right font-mono text-2xl"
                inputMode="numeric"
                autoComplete="off"
                autoFocus
                aria-label="Eingabe"
                placeholder={(mode === "pay" && payment !== "karte") || svc ? "0,00" : "EAN"}
              />
              <div className={`mt-0.5 min-h-5 truncate text-sm ${msg?.type === "err" ? "text-red-600" : msg?.type === "ok" ? "text-green-600" : "text-gray-600"}`} role="status">
                {msg?.text}
              </div>
            </div>
            <Numpad onKey={onKey} />
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" onMouseDown={keepFocus} onClick={() => startPay("bar")} disabled={mode === "done" || !lines.length} className="btn btn-success py-3 text-lg font-bold" title="Bar (F5)">
                <Banknote size={22} /> BAR
              </button>
              <button type="button" onMouseDown={keepFocus} onClick={() => startPay("karte")} disabled={mode === "done" || !lines.length || !s.cardEnabled} className="btn btn-primary py-3 text-lg font-bold" title="Karte (F6)">
                <CreditCard size={22} /> KARTE
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* ---------- Dialoge ---------- */}
      {dialog === "rabatt" && target !== null && final[target] && (
        <DiscountDialog
          title={`Rabatt: ${final[target].name}`}
          base={modalBase}
          initial={lines[target].discountRule ?? null}
          presets={s.discountPresets}
          maxPct={isAdmin ? null : s.maxDiscountPct}
          onClose={() => {
            setDialog(null);
            focusInput();
          }}
          onApply={(r) => {
            setLines((l) => l.map((x, i) => (i === target ? { ...x, discountRule: r } : x)));
            setDialog(null);
            focusInput();
          }}
        />
      )}
      {dialog === "bonrabatt" && (
        <DiscountDialog
          title="Rabatt auf den ganzen Bon"
          base={finalizeLines(lines, null).reduce((a, l) => a + Math.max(0, lineGoods(l) - (l.discount ?? 0)), 0)}
          initial={cartDiscount}
          presets={s.discountPresets}
          maxPct={isAdmin ? null : s.maxDiscountPct}
          onClose={() => {
            setDialog(null);
            focusInput();
          }}
          onApply={(r) => {
            setCartDiscount(r);
            setDialog(null);
            focusInput();
          }}
        />
      )}
      {dialog === "preis" && target !== null && lines[target] && (
        <PriceDialog
          name={lines[target].name}
          price={lines[target].unitPrice}
          onClose={() => {
            setDialog(null);
            focusInput();
          }}
          onApply={(cents) => {
            setLines((l) => l.map((x, i) => (i === target ? { ...x, unitPrice: cents, priceChanged: true } : x)));
            setDialog(null);
            focusInput();
          }}
        />
      )}
      {dialog === "frei" && (
        <FreeItemDialog
          defaultVat={s.freeItemVat}
          initialAmount={mode === "sale" ? amountFromInput(input) : null}
          onClose={() => {
            setDialog(null);
            focusInput();
          }}
          onAdd={(v) => {
            setInput("");
            addLine({ articleId: null, ean: null, name: v.name, quantity: v.quantity, unitPrice: v.price, deposit: 0, vatRate: v.vat, free: true, discountRule: null });
            setMsg({ type: "ok", text: `${v.name} – ${fmtCents(v.price)}` });
            setDialog(null);
          }}
        />
      )}
      {dialog === "leergut" && (
        <LeergutDialog
          defaultVat={s.leergutVat}
          onClose={() => {
            setDialog(null);
            focusInput();
          }}
          onAdd={(v) => {
            addLine({ articleId: null, ean: null, name: v.name, quantity: v.quantity, unitPrice: 0, deposit: -v.perPiece, vatRate: v.vat, leergut: true, discountRule: null });
            setMsg({ type: "ok", text: `Leergut −${fmtCents(v.perPiece * v.quantity)}` });
            setDialog(null);
          }}
        />
      )}
      {dialog === "bonLoeschen" && (
        <ClearBonDialog
          count={totals.itemCount}
          total={totals.total}
          onClose={() => {
            setDialog(null);
            focusInput();
          }}
          onConfirm={() => {
            reset();
            setDialog(null);
            focusInput();
            toast("ok", "Bon gelöscht.");
          }}
        />
      )}
      {dialog === "suche" && (
        <SearchDialog
          multiplier={multiplier}
          onClose={() => {
            setDialog(null);
            focusInput();
          }}
          onPick={(a) => {
            addArticle(a);
            sound(true);
            setDialog(null);
          }}
        />
      )}
      {dialog === "parked" && (
        <ParkedDialog
          onClose={() => {
            setDialog(null);
            focusInput();
          }}
          onDelete={async (p) => {
            await deleteParked(p.id);
            setParkedCount((n) => Math.max(0, n - 1));
            toast("ok", "Geparkter Bon gelöscht.");
          }}
          onResume={async (p, pay) => {
            if (lines.length && mode === "sale") {
              if (!confirm("Der aktuelle Warenkorb wird dafür geparkt. Fortfahren?")) return;
              await parkSale(app.user.name, { lines, cartDiscount }, null);
            }
            await deleteParked(p.id);
            reset();
            setLines(p.data.lines);
            setCartDiscount(p.data.cartDiscount);
            setDialog(null);
            listParked().then((l) => setParkedCount(l.length));
            if (pay) {
              // direkt abkassieren
              const t = saleTotals(finalizeLines(p.data.lines, p.data.cartDiscount)).total;
              setPayment("bar");
              setMode("pay");
              setMsg(t < 0 ? null : { type: "info", text: "Betrag eingeben oder Schnellbetrag wählen." });
            } else toast("ok", "Geparkter Bon geöffnet – weiter scannen.");
            focusInput();
          }}
        />
      )}
    </div>
  );
}
