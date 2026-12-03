/* eslint-disable react-refresh/only-export-components */
import { CheckCircle2, Info, TriangleAlert, X, XCircle, type LucideIcon } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

// ---------------------------------------------------------------- Meldungen (Toasts)

type ToastType = "ok" | "err" | "info" | "warn";
type Toast = { id: number; type: ToastType; text: string };
const ToastCtx = createContext<(type: ToastType, text: string) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const idRef = useRef(0);
  const push = useCallback((type: ToastType, text: string) => {
    const id = ++idRef.current;
    setList((l) => [...l.slice(-3), { id, type, text }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), type === "err" ? 6000 : 2800);
  }, []);
  const icon: Record<ToastType, LucideIcon> = { ok: CheckCircle2, err: XCircle, info: Info, warn: TriangleAlert };
  const color: Record<ToastType, string> = { ok: "text-green-600", err: "text-red-600", info: "text-brand-600", warn: "text-amber-600" };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed top-16 left-1/2 z-[60] flex w-96 -translate-x-1/2 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
        {list.map((t) => {
          const I = icon[t.type];
          return (
            <div key={t.id} role="status" className="toast-in pointer-events-auto flex items-start gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm shadow-lg">
              <I size={18} className={`mt-0.5 shrink-0 ${color[t.type]}`} />
              <span className="flex-1 text-slate-800">{t.text}</span>
              <button type="button" className="text-gray-400 hover:text-gray-700" onClick={() => setList((l) => l.filter((x) => x.id !== t.id))} aria-label="Meldung schließen">
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

// ---------------------------------------------------------------- Dialog

export function Modal({
  title,
  icon: Icon,
  onClose,
  children,
  footer,
  width = "max-w-lg",
}: {
  title: string;
  icon?: LucideIcon;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`flex max-h-[92vh] w-full ${width} flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl`}>
        <div className="flex items-center gap-3 border-b border-gray-200 px-5 py-3.5">
          {Icon && (
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
              <Icon size={18} />
            </span>
          )}
          <h2 className="flex-1 text-lg font-semibold text-slate-900">{title}</h2>
          <button type="button" className="btn btn-ghost px-2" onClick={onClose} aria-label="Schließen">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 bg-gray-50 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Seitenkopf

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="h1">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- Kleine Bausteine

export function Kpi({ label, value, hint, icon: Icon, tone = "brand" }: { label: string; value: React.ReactNode; hint?: React.ReactNode; icon?: LucideIcon; tone?: "brand" | "green" | "amber" | "red" | "gray" }) {
  const tones = {
    brand: "bg-brand-50 text-brand-600",
    green: "bg-green-50 text-green-600 dark:bg-green-950/60",
    amber: "bg-amber-50 text-amber-600 dark:bg-amber-950/60",
    red: "bg-red-50 text-red-600 dark:bg-red-950/60",
    gray: "bg-gray-100 text-gray-600",
  };
  return (
    <div className="card flex items-start gap-4">
      {Icon && (
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}>
          <Icon size={20} />
        </span>
      )}
      <div className="min-w-0">
        <div className="text-xs font-semibold tracking-wide text-gray-500 uppercase">{label}</div>
        <div className="mt-0.5 truncate text-2xl font-semibold text-slate-900 tabular-nums">{value}</div>
        {hint && <div className="mt-0.5 text-xs text-gray-500">{hint}</div>}
      </div>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label, size = "md" }: { value: T; options: { value: T; label: string; icon?: LucideIcon }[]; onChange: (v: T) => void; label: string; size?: "sm" | "md" }) {
  return (
    <div className="inline-flex rounded-lg border border-gray-300 bg-gray-100 p-0.5" role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const I = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={`inline-flex items-center gap-1.5 rounded-md font-medium transition ${size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm"} ${
              value === o.value ? "bg-white text-slate-900 shadow-sm" : "text-gray-600 hover:text-slate-900"
            }`}
          >
            {I && <I size={14} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={`flex items-start justify-between gap-4 py-2 ${disabled ? "opacity-50" : ""}`}>
      <span>
        <span className="block text-sm font-medium text-slate-900">{label}</span>
        {hint && <span className="block text-xs text-gray-500">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 rounded-full transition ${checked ? "bg-brand-600" : "bg-gray-300"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-[#fff] shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </label>
  );
}

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: React.ReactNode; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-200 px-6 py-12 text-center">
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100 text-gray-500">
        <Icon size={22} />
      </span>
      <div className="font-semibold text-slate-900">{title}</div>
      {text && <p className="mt-1 max-w-md text-sm text-gray-500">{text}</p>}
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

/** Klick auf eine Kassentaste soll den Fokus im Eingabefeld lassen (Handscanner tippt dort hinein) */
export const keepFocus = (e: React.MouseEvent) => e.preventDefault();

let audioCtx: AudioContext | null = null;
export function beep(ok: boolean, enabled = true) {
  if (!enabled) return;
  try {
    audioCtx ??= new AudioContext();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = ok ? 1200 : 300;
    g.gain.value = 0.05;
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + (ok ? 0.06 : 0.25));
  } catch {
    /* ohne Ton weiter */
  }
}
