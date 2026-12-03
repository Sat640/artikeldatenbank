import { CornerDownLeft, Delete, X } from "lucide-react";

export type PadKey = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "00" | "," | "C" | "back" | "x" | "enter";

// verhindert, dass ein Klick den Fokus aus dem Eingabefeld nimmt (Handscanner tippt dort hinein)
const keep = (e: React.MouseEvent) => e.preventDefault();

const TONE = {
  normal: "border-gray-300 bg-white text-slate-800 hover:bg-gray-50 active:bg-gray-200",
  red: "border-red-300 bg-red-50 text-red-700 hover:bg-red-100 active:bg-red-200 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300",
  primary: "border-brand-600 bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-700",
};

function Key({
  k,
  onKey,
  tone = "normal",
  className = "",
  children,
  label,
}: {
  k: PadKey;
  onKey: (k: PadKey) => void;
  tone?: keyof typeof TONE;
  className?: string;
  children?: React.ReactNode;
  label?: string;
}) {
  return (
    <button
      type="button"
      onMouseDown={keep}
      onClick={() => onKey(k)}
      aria-label={label ?? k}
      className={`flex items-center justify-center gap-1 rounded-md border text-xl font-semibold shadow-sm transition select-none ${TONE[tone]} ${className}`}
    >
      {children ?? k}
    </button>
  );
}

/** Nummernblock: Ziffern, 00, Komma, C (löschen), Rücktaste, × (Menge) und Enter */
export default function Numpad({ onKey }: { onKey: (k: PadKey) => void }) {
  return (
    <div className="grid h-[clamp(11rem,30vh,17rem)] grid-cols-4 grid-rows-4 gap-1.5">
      <Key k="7" onKey={onKey} />
      <Key k="8" onKey={onKey} />
      <Key k="9" onKey={onKey} />
      <Key k="C" onKey={onKey} label="C (löschen)" tone="red">
        C
      </Key>
      <Key k="4" onKey={onKey} />
      <Key k="5" onKey={onKey} />
      <Key k="6" onKey={onKey} />
      <Key k="back" onKey={onKey} label="Zeichen löschen">
        <Delete size={22} />
      </Key>
      <Key k="1" onKey={onKey} />
      <Key k="2" onKey={onKey} />
      <Key k="3" onKey={onKey} />
      <Key k="x" onKey={onKey} label="Menge" className="text-sm">
        <X size={16} /> Menge
      </Key>
      <Key k="0" onKey={onKey} />
      <Key k="00" onKey={onKey} />
      <Key k="," onKey={onKey} label="Komma" />
      <Key k="enter" onKey={onKey} label="Enter" tone="primary">
        <CornerDownLeft size={26} />
      </Key>
    </div>
  );
}
