const eur = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const num = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3 });
const pct = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1, minimumFractionDigits: 1 });

export function fmtEur(n: number | null | undefined) {
  return n === null || n === undefined || !Number.isFinite(n) ? "–" : eur.format(n);
}

/** "1,00 €" ohne geschützte Leerzeichen-Probleme beim Etikettendruck */
export function fmtPricePlain(n: number) {
  return n.toFixed(2).replace(".", ",") + " €";
}

export function fmtNum(n: number | null | undefined) {
  return n === null || n === undefined ? "–" : num.format(n);
}

export function fmtPct(n: number | null | undefined) {
  return n === null || n === undefined || !Number.isFinite(n) ? "–" : pct.format(n) + " %";
}

export function fmtDate(d: string | Date | null | undefined) {
  if (!d) return "–";
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, day] = d.split("-");
    return `${day}.${m}.${y}`;
  }
  return new Date(d).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" });
}

export function fmtDateTime(d: Date | string | null | undefined) {
  if (!d) return "–";
  return new Date(d).toLocaleString("de-DE", {
    timeZone: "Europe/Berlin",
    dateStyle: "short",
    timeStyle: "short",
  });
}

/** Heutiges Datum in deutscher Zeitzone als YYYY-MM-DD */
export function todayBerlin() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date());
}

export function daysBetween(fromIso: string, toIso: string) {
  const a = Date.UTC(+fromIso.slice(0, 4), +fromIso.slice(5, 7) - 1, +fromIso.slice(8, 10));
  const b = Date.UTC(+toIso.slice(0, 4), +toIso.slice(5, 7) - 1, +toIso.slice(8, 10));
  return Math.round((b - a) / 86400000);
}
