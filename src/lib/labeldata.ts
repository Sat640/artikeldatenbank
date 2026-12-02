import { basePrice, toNum, unitLabel } from "./calc";
import { fmtNum } from "./format";
import type { LabelData, LabelOptions } from "./label";

export type ArticleForLabel = {
  id: number;
  name: string;
  brandName: string | null;
  ean: string | null;
  articleNo: string | null;
  contentAmount: string | null;
  contentUnit: string | null;
  salePriceGross: string | null;
  depositAmount?: string | null;
};

/** "zzgl. 0,25 € Pfand" – oder null ohne Pfand */
export function depositText(amount: string | number | null | undefined) {
  const n = toNum(amount ?? null);
  if (n === null || n <= 0) return null;
  return `zzgl. ${n.toFixed(2).replace(".", ",")} € Pfand`;
}

export function contentText(amount: string | number | null, unit: string | null) {
  const a = toNum(amount);
  if (a === null || !unit) return null;
  return `${fmtNum(a)} ${unitLabel(unit)}`;
}

export function basePriceText(price: number | null, amount: string | number | null, unit: string | null) {
  const bp = basePrice(price, toNum(amount), unit);
  if (!bp) return null;
  const n = bp.price.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${bp.unitLabel} = ${n} €`;
}

export function labelDataFor(a: ArticleForLabel, dateStr: string): LabelData {
  const price = toNum(a.salePriceGross);
  return {
    name: a.name,
    brand: a.brandName,
    content: contentText(a.contentAmount, a.contentUnit),
    price,
    basePrice: basePriceText(price, a.contentAmount, a.contentUnit),
    deposit: depositText(a.depositAmount),
    ean: a.ean,
    articleNo: a.articleNo,
    date: dateStr,
  };
}

export function labelOptionsFrom(s: {
  labelOffsetX: number;
  labelOffsetY: number;
  labelDarkness: number | null;
  labelShowDate: boolean;
  labelShowShop: boolean;
  shopName: string;
}): LabelOptions {
  return {
    offsetX: s.labelOffsetX,
    offsetY: s.labelOffsetY,
    darkness: s.labelDarkness ?? undefined,
    showDate: s.labelShowDate,
    shopName: s.labelShowShop ? s.shopName || null : null,
  };
}

/** Kurzes Datum "02.12.26" in deutscher Zeit */
export function shortDateBerlin() {
  return new Date().toLocaleDateString("de-DE", {
    timeZone: "Europe/Berlin",
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });
}
