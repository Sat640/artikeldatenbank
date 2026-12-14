import { ArrowBigUp, Delete, Image as ImageIcon, Search, X } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { fmtCents, type KasseArticle } from "@shared/kasse";
import { articlesAlphabetical, letterGroup } from "../lib/store";

const STEP = 120; // so viele Karten auf einmal; beim Scrollen kommen weitere dazu

/** Tastenbelegung der Bildschirmtastatur (deutsches Layout) */
const ROWS = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "ß"],
  ["q", "w", "e", "r", "t", "z", "u", "i", "o", "p", "ü"],
  ["a", "s", "d", "f", "g", "h", "j", "k", "l", "ö", "ä"],
  ["y", "x", "c", "v", "b", "n", "m", ",", ".", "-", "&"],
];

// Klicks auf Tasten nehmen dem Suchfeld nicht den Fokus (physische Tastatur bleibt nutzbar)
const keep = (e: React.MouseEvent) => e.preventDefault();

function Key({ label, onPress, className = "", aria, active }: { label: React.ReactNode; onPress: () => void; className?: string; aria?: string; active?: boolean }) {
  return (
    <button
      type="button"
      onMouseDown={keep}
      onClick={onPress}
      aria-label={aria}
      className={`flex h-14 min-w-0 flex-1 items-center justify-center rounded-lg border text-xl font-semibold shadow-sm transition select-none active:scale-95 ${
        active ? "border-brand-600 bg-brand-600 text-white" : "border-gray-300 bg-white text-slate-800 hover:bg-gray-50 active:bg-gray-200"
      } ${className}`}
    >
      {label}
    </button>
  );
}

function ArticleCard({ a, onPick }: { a: KasseArticle; onPick: () => void }) {
  const [failed, setFailed] = useState(false);
  const showImage = !!a.image && !failed;
  return (
    <button
      type="button"
      onMouseDown={keep}
      onClick={onPick}
      className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white text-left shadow-xs transition hover:border-brand-500 hover:shadow-md active:scale-[0.98]"
    >
      <div className="flex h-32 items-center justify-center bg-white p-2">
        {showImage ? (
          <img src={a.image!} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-contain" onError={() => setFailed(true)} />
        ) : (
          <ImageIcon size={34} className="text-gray-300" aria-hidden />
        )}
      </div>
      <div className="flex flex-1 flex-col border-t border-gray-100 p-2.5">
        <div className="line-clamp-2 text-sm leading-tight font-semibold text-slate-900">{a.name}</div>
        {a.brand && <div className="truncate text-xs text-gray-500">{a.brand}</div>}
        <div className="mt-auto pt-1.5 text-base font-semibold text-slate-900 tabular-nums">
          {fmtCents(a.price)}
          {a.deposit > 0 && <span className="text-xs font-normal text-gray-500"> + {fmtCents(a.deposit)} Pfand</span>}
        </div>
        <div className="font-mono text-[11px] text-gray-400">{a.ean ?? "ohne EAN"}</div>
      </div>
    </button>
  );
}

/** Artikelsuche mit Bildschirmtastatur und Fotos. Ein Tipp auf einen Artikel legt ihn in den Warenkorb. */
export default function SearchDialog({ onPick, onClose, multiplier }: { onPick: (a: KasseArticle) => void; onClose: () => void; multiplier: number | null }) {
  const [q, setQ] = useState("");
  const [shift, setShift] = useState(false);
  const [results, setResults] = useState<KasseArticle[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [shown, setShown] = useState(STEP);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      const r = await articlesAlphabetical(q).catch(() => []);
      if (!cancelled) {
        setResults(r);
        setShown(STEP);
        setLoaded(true);
        listRef.current?.scrollTo({ top: 0 });
      }
    }, q ? 120 : 0);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);

  // Weitere Artikel nachladen, sobald das Ende der Liste sichtbar wird
  useEffect(() => {
    const el = moreRef.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && setShown((n) => n + STEP), { root: listRef.current, rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [results, shown]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const type = (ch: string) => {
    setQ((v) => (v + (shift ? ch.toUpperCase() : ch)).slice(0, 60));
    setShift(false);
    inputRef.current?.focus();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Artikel suchen" className="flex h-[96vh] w-full max-w-[1280px] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-gray-50 shadow-2xl">
        {/* Suchfeld */}
        <div className="flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3">
          <Search size={22} className="shrink-0 text-brand-600" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value.slice(0, 60))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && results[0]) {
                e.preventDefault();
                onPick(results[0]);
              }
            }}
            className="input flex-1 py-3 text-2xl"
            placeholder="Artikel suchen – Name, Marke oder EAN"
            autoComplete="off"
            aria-label="Suchbegriff"
          />
          {multiplier !== null && <span className="badge bg-brand-50 text-brand-700">Menge {multiplier} ×</span>}
          <button type="button" className="btn btn-lg" onClick={onClose} aria-label="Suche schließen">
            <X size={20} /> Schließen
          </button>
        </div>

        {/* Alle Artikel alphabetisch (Zahlen zuerst, dann A–Z), mit Fotos */}
        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-4" data-testid="suchergebnisse">
          {results.length ? (
            <>
              <p className="mb-2 text-sm text-gray-500">
                {results.length} Artikel
                {q.trim() ? ` mit „${q.trim()}“` : ""} · alphabetisch · ein Tipp legt den Artikel in den Warenkorb
              </p>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3">
                {results.slice(0, shown).map((a, i, list) => {
                  const g = letterGroup(a.name);
                  return (
                    <Fragment key={a.id}>
                      {(i === 0 || letterGroup(list[i - 1].name) !== g) && (
                        <h3 className="col-span-full mt-2 border-b border-gray-200 pb-1 text-lg font-bold text-slate-700 first:mt-0" data-testid="buchstabe">
                          {g}
                        </h3>
                      )}
                      <ArticleCard a={a} onPick={() => onPick(a)} />
                    </Fragment>
                  );
                })}
              </div>
              {shown < results.length && <div ref={moreRef} className="h-10" aria-hidden />}
            </>
          ) : loaded ? (
            <div className="flex h-full flex-col items-center justify-center text-center text-gray-500">
              <Search size={40} className="mb-3 text-gray-300" />
              <p className="text-lg">{q.trim() ? "Kein Artikel gefunden." : "Noch keine Artikel vorhanden. Bitte zuerst synchronisieren."}</p>
            </div>
          ) : null}
        </div>

        {/* Bildschirmtastatur */}
        <div className="space-y-1.5 border-t border-gray-200 bg-gray-100 p-3" aria-label="Bildschirmtastatur">
          {ROWS.map((row, i) => (
            <div key={i} className="flex gap-1.5">
              {row.map((k) => (
                <Key key={k} label={shift && /\p{L}/u.test(k) ? k.toUpperCase() : k} onPress={() => type(k)} />
              ))}
              {i === 0 && <Key label={<Delete size={24} />} aria="Zeichen löschen" className="flex-[1.6]" onPress={() => setQ((v) => v.slice(0, -1))} />}
              {i === 1 && <Key label="Leeren" className="flex-[1.6] text-base text-red-700" onPress={() => setQ("")} />}
              {i === 2 && <Key label={<ArrowBigUp size={26} />} aria="Großbuchstabe" active={shift} className="flex-[1.6]" onPress={() => setShift((v) => !v)} />}
              {i === 3 && <Key label="'" className="flex-[1.6]" onPress={() => type("'")} />}
            </div>
          ))}
          <div className="flex gap-1.5">
            <Key label="Leertaste" className="flex-[6] text-base" onPress={() => type(" ")} />
            <Key label="Schließen" className="flex-[2] text-base" onPress={onClose} />
          </div>
        </div>
      </div>
    </div>
  );
}
