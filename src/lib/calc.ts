/** Preis- und Margenberechnungen. Alle Funktionen sind rein (ohne Seiteneffekte). */

export const VAT_RATES = [19, 7, 0] as const;

export const UNITS = [
  { value: "g", label: "g" },
  { value: "kg", label: "kg" },
  { value: "ml", label: "ml" },
  { value: "l", label: "l" },
  { value: "stk", label: "Stück" },
] as const;

export function toNum(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function netFromGross(gross: number, vat: number) {
  return gross / (1 + vat / 100);
}

export function grossFromNet(net: number, vat: number) {
  return net * (1 + vat / 100);
}

export type PriceInfo = {
  saleNet: number | null;
  vatAmount: number | null;
  profit: number | null; // Rohertrag pro Stück (netto)
  marginPercent: number | null; // Handelsspanne in % vom VK netto
  markupPercent: number | null; // Kalkulationsaufschlag in % vom EK
  purchaseGross: number | null;
};

export function priceInfo(purchaseNet: number | null, saleGross: number | null, vat: number): PriceInfo {
  const saleNet = saleGross !== null ? netFromGross(saleGross, vat) : null;
  const vatAmount = saleGross !== null && saleNet !== null ? saleGross - saleNet : null;
  const profit = saleNet !== null && purchaseNet !== null ? saleNet - purchaseNet : null;
  const marginPercent = profit !== null && saleNet ? (profit / saleNet) * 100 : null;
  const markupPercent = profit !== null && purchaseNet ? (profit / purchaseNet) * 100 : null;
  const purchaseGross = purchaseNet !== null ? grossFromNet(purchaseNet, vat) : null;
  return { saleNet, vatAmount, profit, marginPercent, markupPercent, purchaseGross };
}

export type Rounding = "none" | "x9" | "x99" | "x49_99" | "x05";

export const ROUNDINGS: { value: Rounding; label: string }[] = [
  { value: "none", label: "nicht runden" },
  { value: "x99", label: "auf ,99 (z. B. 1,99)" },
  { value: "x49_99", label: "auf ,49 / ,99" },
  { value: "x9", label: "auf ,x9 (z. B. 1,29)" },
  { value: "x05", label: "auf 5 Cent" },
];

/** Rundet einen Bruttopreis auf eine Preisschwelle (immer aufwärts). */
export function roundPrice(gross: number, mode: Rounding): number {
  const cents = Math.round(gross * 100);
  switch (mode) {
    case "x99": {
      let c = Math.floor(cents / 100) * 100 + 99;
      if (c < cents) c += 100;
      return c / 100;
    }
    case "x49_99": {
      const base = Math.floor(cents / 100) * 100;
      if (cents <= base + 49) return (base + 49) / 100;
      if (cents <= base + 99) return (base + 99) / 100;
      return (base + 149) / 100;
    }
    case "x9": {
      let c = Math.floor(cents / 10) * 10 + 9;
      if (c < cents) c += 10;
      return c / 100;
    }
    case "x05":
      return (Math.ceil(cents / 5) * 5) / 100;
    default:
      return cents / 100;
  }
}

/** VK brutto aus EK netto und gewünschter Handelsspanne (Marge in % vom VK netto). */
export function saleFromMargin(purchaseNet: number, marginPercent: number, vat: number): number | null {
  if (marginPercent >= 100) return null;
  return grossFromNet(purchaseNet / (1 - marginPercent / 100), vat);
}

/** VK brutto aus EK netto und Aufschlag in % vom EK. */
export function saleFromMarkup(purchaseNet: number, markupPercent: number, vat: number): number {
  return grossFromNet(purchaseNet * (1 + markupPercent / 100), vat);
}

/** Grundpreis nach Preisangabenverordnung (je 1 kg bzw. 1 l). */
export function basePrice(
  saleGross: number | null,
  amount: number | null,
  unit: string | null,
): { price: number; unitLabel: string } | null {
  if (saleGross === null || amount === null || !unit || amount <= 0) return null;
  switch (unit) {
    case "g":
      return { price: (saleGross / amount) * 1000, unitLabel: "1 kg" };
    case "kg":
      return { price: saleGross / amount, unitLabel: "1 kg" };
    case "ml":
      return { price: (saleGross / amount) * 1000, unitLabel: "1 l" };
    case "l":
      return { price: saleGross / amount, unitLabel: "1 l" };
    case "stk":
      return amount > 1 ? { price: saleGross / amount, unitLabel: "1 Stück" } : null;
    default:
      return null;
  }
}

export function unitLabel(unit: string | null | undefined) {
  return UNITS.find((u) => u.value === unit)?.label ?? unit ?? "";
}
