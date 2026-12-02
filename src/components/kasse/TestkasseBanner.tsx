import { TriangleAlert } from "lucide-react";
import { TEST_NOTICE } from "@/lib/kasse";

/** Deutlicher Hinweis auf allen Kassenseiten */
export default function TestkasseBanner({ compact = false }: { compact?: boolean }) {
  return (
    <div
      role="note"
      className={`flex items-center gap-3 rounded-md border-2 border-amber-400 bg-amber-50 text-amber-900 print:hidden ${compact ? "px-3 py-1.5" : "px-4 py-2.5"}`}
    >
      <TriangleAlert size={compact ? 18 : 22} className="shrink-0 text-amber-600" />
      <div className="min-w-0">
        <div className={`font-bold tracking-wide uppercase ${compact ? "text-sm" : "text-base"}`}>{TEST_NOTICE}</div>
        {!compact && (
          <div className="text-xs text-amber-800">
            Nur für private Tests. Ohne TSE, ohne Finanzamt-Anbindung. Bestand und MHD-Chargen werden nicht verändert.
          </div>
        )}
      </div>
    </div>
  );
}
