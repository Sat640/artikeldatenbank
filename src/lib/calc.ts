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
  saleNet: number | null; // VK netto
  vatAmount: number | null; // enthaltene MwSt
  profit: number | null; // Rohertrag pro Stück (netto)
  marginPercent: number | null; // Marge in % auf den EK (VK netto / EK - 1)
};

/**
 * Kennzahlen aus EK netto und VK brutto.
 * "Marge" ist hier – wie im Gewerbe üblich gerechnet – der Aufschlag auf den Einkaufspreis:
 * EK 1,00 € und VK netto 1,60 € = 60 % Marge.
 */
export function priceInfo(purchaseNet: number | null, saleGross: number | null, vat: number): PriceInfo {
  const saleNet = saleGross !== null ? netFromGross(saleGross, vat) : null;
  const vatAmount = saleGross !== null && saleNet !== null ? saleGross - saleNet : null;
  const profit = saleNet !== null && purchaseNet !== null ? saleNet - purchaseNet : null;
  const marginPercent = profit !== null && purchaseNet ? (profit / purchaseNet) * 100 : null;
  return { saleNet, vatAmount, profit, marginPercent };
}

export type SaleCalc = {
  marginAmount: number; // Marge in €
  saleNet: number; // VK netto
  vatAmount: number; // MwSt in €
  saleGross: number; // VK brutto, auf Cent gerundet
};

/**
 * Verkaufspreis aus EK netto + Marge (% auf EK) + MwSt.
 * Beispiel: 1,00 € + 60 % = 1,60 € netto, + 7 % MwSt = 1,712 € → 1,71 €.
 */
export function saleFromMargin(purchaseNet: number, marginPercent: number, vat: number): SaleCalc {
  const marginAmount = purchaseNet * (marginPercent / 100);
  const saleNet = purchaseNet + marginAmount;
  const vatAmount = saleNet * (vat / 100);
  return { marginAmount, saleNet, vatAmount, saleGross: round2(saleNet + vatAmount) };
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
