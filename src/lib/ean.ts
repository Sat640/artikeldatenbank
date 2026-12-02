/** Prüft und normalisiert EAN/GTIN-Codes. */
export function cleanEan(input: string) {
  return input.replace(/\s+/g, "").trim();
}

export function isValidGtin(code: string) {
  if (!/^\d{8}$|^\d{12}$|^\d{13}$|^\d{14}$/.test(code)) return false;
  const digits = code.split("").map(Number);
  const check = digits.pop()!;
  let sum = 0;
  digits.reverse().forEach((d, i) => {
    sum += d * (i % 2 === 0 ? 3 : 1);
  });
  return (10 - (sum % 10)) % 10 === check;
}
