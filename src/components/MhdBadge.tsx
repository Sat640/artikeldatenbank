import { daysBetween } from "@/lib/format";

export default function MhdBadge({ date, today, warnDays }: { date: string | null; today: string; warnDays: number }) {
  if (!date) return <span className="text-gray-400">–</span>;
  const d = daysBetween(today, date);
  const [y, m, day] = date.split("-");
  const label = `${day}.${m}.${y}`;
  if (d < 0) return <span className="badge bg-red-100 text-red-800">{label} · abgelaufen</span>;
  if (d === 0) return <span className="badge bg-red-100 text-red-800">{label} · heute</span>;
  if (d <= warnDays) return <span className="badge bg-amber-100 text-amber-800">{label} · {d} T.</span>;
  return <span className="badge bg-gray-100 text-gray-700">{label}</span>;
}
