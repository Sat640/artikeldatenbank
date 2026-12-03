/**
 * ESC/POS-Befehle für Bondrucker (Epson TM und kompatible 58/80-mm-Drucker):
 * Text mit Ausrichtung/Fett/Größe, Papierschnitt und Kassenschublade.
 * Rein und ohne Abhängigkeiten – die Windows-Kasse schickt die Bytes roh an den Drucker.
 */
import type { TextLine } from "./kassedruck";

export type Charset = "pc858" | "pc437";

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

/** Zeichen der Codepage 437/858 (Umlaute, ß und gängige Sonderzeichen) */
const CP: Record<string, number> = {
  Ç: 0x80, ü: 0x81, é: 0x82, â: 0x83, ä: 0x84, à: 0x85, å: 0x86, ç: 0x87, ê: 0x88, ë: 0x89, è: 0x8a, ï: 0x8b, î: 0x8c, ì: 0x8d,
  Ä: 0x8e, Å: 0x8f, É: 0x90, æ: 0x91, Æ: 0x92, ô: 0x93, ö: 0x94, ò: 0x95, û: 0x96, ù: 0x97, ÿ: 0x98, Ö: 0x99, Ü: 0x9a,
  "£": 0x9c, á: 0xa0, í: 0xa1, ó: 0xa2, ú: 0xa3, ñ: 0xa4, Ñ: 0xa5, "¿": 0xa8, "½": 0xab, "¼": 0xac, "¡": 0xad, "«": 0xae, "»": 0xaf,
  ß: 0xe1, "µ": 0xe6, "±": 0xf1, "°": 0xf8, "²": 0xfd,
};

/** Ersatz für Zeichen, die es auf dem Drucker nicht gibt */
const REPLACE: Record<string, string> = {
  " ": " ", " ": " ", "–": "-", "—": "-", "−": "-", "„": '"', "“": '"', "”": '"', "‚": "'", "‘": "'", "’": "'",
  "×": "x", "…": "...", "·": "-", "•": "*", "§": "S", "€": "EUR",
};

export function encodeText(text: string, charset: Charset = "pc858"): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (code >= 0x20 && code < 0x7f) out.push(code);
    else if (ch === "€" && charset === "pc858") out.push(0xd5);
    else if (CP[ch] !== undefined) out.push(CP[ch]);
    else if (REPLACE[ch] !== undefined) for (const r of REPLACE[ch]) out.push(r.charCodeAt(0));
    else if (code >= 0x20) out.push(0x3f); // ?
  }
  return out;
}

/** Kassenschublade öffnen (Impuls an Pin 2 und Pin 5 des Schubladen-Anschlusses am Drucker) */
export const DRAWER_KICK = [ESC, 0x70, 0x00, 0x19, 0xfa, ESC, 0x70, 0x01, 0x19, 0xfa];

export function escposDocument(lines: TextLine[], opts: { charset?: Charset; cut?: boolean; drawer?: boolean; feed?: number } = {}): Uint8Array {
  const charset = opts.charset ?? "pc858";
  const b: number[] = [ESC, 0x40, ESC, 0x74, charset === "pc858" ? 19 : 0];
  // Schublade zuerst, damit sie sofort aufgeht
  if (opts.drawer) b.push(...DRAWER_KICK);
  let align = -1;
  let bold = false;
  let big = false;
  for (const l of lines) {
    const a = l.align === "c" ? 1 : l.align === "r" ? 2 : 0;
    if (a !== align) b.push(ESC, 0x61, (align = a));
    if (!!l.bold !== bold) b.push(ESC, 0x45, (bold = !!l.bold) ? 1 : 0);
    if (!!l.big !== big) b.push(GS, 0x21, (big = !!l.big) ? 0x11 : 0x00);
    b.push(...encodeText(l.text, charset), LF);
  }
  b.push(ESC, 0x61, 0, ESC, 0x45, 0, GS, 0x21, 0);
  b.push(ESC, 0x64, Math.max(0, Math.min(10, opts.feed ?? 4)));
  if (opts.cut) b.push(GS, 0x56, 0x42, 0x00); // vorschieben und (teil-)schneiden
  return Uint8Array.from(b);
}

/** Nur die Schublade öffnen */
export function escposDrawerOnly(): Uint8Array {
  return Uint8Array.from([ESC, 0x40, ...DRAWER_KICK]);
}
