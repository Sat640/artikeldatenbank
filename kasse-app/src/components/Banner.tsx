import { TriangleAlert } from "lucide-react";
import { TEST_NOTICE } from "@shared/kasse";

export default function Banner() {
  return (
    <div role="note" className="flex items-center justify-center gap-2 bg-amber-400 px-4 py-1.5 text-amber-950">
      <TriangleAlert size={18} className="shrink-0" />
      <span className="text-sm font-bold tracking-wide uppercase">{TEST_NOTICE}</span>
      <span className="hidden text-xs md:inline">· Nur für private Tests, ohne TSE, kein Einfluss auf den Lagerbestand</span>
    </div>
  );
}
