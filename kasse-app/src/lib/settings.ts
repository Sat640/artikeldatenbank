/** Alle Einstellungen der Kasse (Tabelle settings, Schlüssel → Text) */
import type { DiscountRule } from "@shared/kasse";
import { SERVICE_LAYOUT, parseLayout, withShopHeader, type LayoutBlock, type ShopInfo } from "@shared/kassedruck";
import type { Charset } from "@shared/escpos";
import { batch, select } from "./db";
import type { HotkeyColor } from "./store";

/** Service-Button der Augenbrauen-Kasse (MwSt immer 19 %) */
export type Service = { id: string; name: string; price: number; color: HotkeyColor };
export const SERVICE_VAT = 19;
const COLORS: HotkeyColor[] = ["blau", "gruen", "gelb", "rot", "lila", "grau", "tuerkis", "orange"];

function parseServices(v: string | undefined): Service[] {
  try {
    const a = JSON.parse(v ?? "[]") as Partial<Service>[];
    if (!Array.isArray(a)) return [];
    return a
      .filter((x) => x && typeof x.name === "string" && x.name.trim() && Number.isInteger(x.price) && x.price! > 0 && x.price! <= 1_000_000)
      .slice(0, 100)
      .map((x, i) => ({
        id: typeof x.id === "string" && x.id ? x.id.slice(0, 40) : `svc-${i}`,
        name: x.name!.trim().slice(0, 40),
        price: x.price!,
        color: COLORS.includes(x.color as HotkeyColor) ? (x.color as HotkeyColor) : "lila",
      }));
  } catch {
    return [];
  }
}

export type PrintMode = "immer" | "fragen" | "nie";
export type PrintTarget = "bondrucker" | "dialog";
export type DrawerMode = "immer" | "bar" | "nie";
export type PrintWidth = 32 | 42 | 48;
export type Theme = "hell" | "dunkel" | "system";
export type UiScale = "normal" | "gross";
export type HotkeySize = "klein" | "normal" | "gross";

/** Rechte für die Rolle „Kassierer“ (Administratoren dürfen immer alles) */
export type Permissions = {
  rabatt: boolean; // Rabatte geben
  preis: boolean; // Preis einer Position ändern
  freierArtikel: boolean; // Artikel mit freiem Betrag
  leergut: boolean; // Leergut auszahlen
  storno: boolean; // ganzen Bon stornieren
  retoure: boolean; // Artikel zurücknehmen
  kassenbuch: boolean; // Einlagen/Entnahmen
  zBericht: boolean; // Z-Bericht erstellen
  statistik: boolean; // Statistik ansehen
  artikel: boolean; // Artikel/Datenbank ansehen
};

export const PERMISSION_LABEL: Record<keyof Permissions, string> = {
  rabatt: "Rabatte geben",
  preis: "Preis einer Position ändern",
  freierArtikel: "Freien Artikel (Betrag) eingeben",
  leergut: "Leergut auszahlen",
  storno: "Ganzen Bon stornieren",
  retoure: "Artikel zurücknehmen (Retoure)",
  kassenbuch: "Einlagen und Entnahmen buchen",
  zBericht: "Z-Bericht erstellen",
  statistik: "Statistik ansehen",
  artikel: "Artikel ansehen",
};

export const DEFAULT_PERMISSIONS: Permissions = {
  rabatt: true,
  preis: false,
  freierArtikel: true,
  leergut: true,
  storno: false,
  retoure: true,
  kassenbuch: true,
  zBericht: true,
  statistik: false,
  artikel: true,
};

export type Settings = {
  // Server / Synchronisierung
  url: string;
  apiKey: string;
  lastSync: string | null;
  lastSyncError: string | null;
  syncedShopName: string;
  // Geschäft
  shop: ShopInfo;
  shopNameOverride: string;
  // Bon & Druck
  printMode: PrintMode;
  printCopies: number;
  printTarget: PrintTarget; // Bondrucker direkt (ESC/POS) oder Windows-Druckdialog
  printerName: string; // leer = Windows-Standarddrucker
  printWidth: PrintWidth; // Zeichen je Zeile
  printCharset: Charset;
  printCut: boolean; // Papier abschneiden
  drawerMode: DrawerMode; // Kassenschublade beim Abschluss öffnen
  autoReturnSeconds: number; // nach dem Abschluss automatisch zurück zum Verkauf (0 = aus)
  receiptLayout: LayoutBlock[];
  zLayout: LayoutBlock[];
  serviceLayout: LayoutBlock[]; // kompakter Bon der Augenbrauen-Kasse
  services: Service[]; // Buttons der Augenbrauen-Kasse
  // Kasse
  quickNotes: number[]; // Schnellbeträge in Cent
  cardEnabled: boolean;
  mixedEnabled: boolean;
  leergutVat: number;
  freeItemVat: number;
  discountPresets: number[]; // Prozent
  maxDiscountPct: number; // Höchstrabatt für Kassierer
  sound: boolean;
  confirmClear: boolean;
  askOpening: boolean; // nach dem Z-Bericht nach Anfangsbestand fragen
  autoLockMinutes: number; // 0 = aus
  // Darstellung
  theme: Theme;
  uiScale: UiScale;
  hotkeySize: HotkeySize;
  // Rechte
  permissions: Permissions;
};

export type SettingKey =
  | "url"
  | "apiKey"
  | "lastSync"
  | "lastSyncError"
  | "shopName"
  | "shopNameOverride"
  | "shopStreet"
  | "shopCity"
  | "shopPhone"
  | "shopEmail"
  | "shopTaxNo"
  | "shopVatId"
  | "printMode"
  | "printCopies"
  | "printTarget"
  | "printerName"
  | "printWidth"
  | "printCharset"
  | "printCut"
  | "drawerMode"
  | "autoReturnSeconds"
  | "autoPrint"
  | "receiptLayout"
  | "zLayout"
  | "serviceLayout"
  | "services"
  | "layoutVersion"
  | "hotkeys"
  | "quickNotes"
  | "cardEnabled"
  | "mixedEnabled"
  | "leergutVat"
  | "freeItemVat"
  | "discountPresets"
  | "maxDiscountPct"
  | "sound"
  | "confirmClear"
  | "askOpening"
  | "autoLockMinutes"
  | "theme"
  | "uiScale"
  | "hotkeySize"
  | "permissions"
  | "cashiers"
  | "cashier"
  | "lastUserId";

const DEFAULT_SHOP = "Singh's Mart";

function jsonArray(v: string | undefined, fallback: number[], ok: (n: number) => boolean) {
  try {
    const a = JSON.parse(v ?? "") as unknown;
    if (Array.isArray(a)) {
      const nums = a.map(Number).filter((n) => Number.isFinite(n) && ok(n));
      if (nums.length) return nums.slice(0, 8);
    }
  } catch {
    /* Standard */
  }
  return fallback;
}

const num = (v: string | undefined, d: number, lo: number, hi: number) => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isFinite(n) && n >= lo && n <= hi ? n : d;
};
const flag = (v: string | undefined, d: boolean) => (v === undefined ? d : v === "1");
const oneOf = <T extends string>(v: string | undefined, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const vat = (v: string | undefined, d: number) => ([19, 7, 0].includes(Number(v)) && v !== "" && v !== undefined ? Number(v) : d);

export async function getSettings(): Promise<Settings> {
  const rows = await select<{ key: string; value: string }>("SELECT key, value FROM settings");
  const m = new Map(rows.map((r) => [r.key, r.value]));

  // Einmalige Anpassungen gespeicherter Layouts (layoutVersion)
  let receiptLayout = parseLayout(m.get("receiptLayout"), "bon");
  let zLayout = parseLayout(m.get("zLayout"), "z");
  const layoutVersion = Number(m.get("layoutVersion") ?? 0) || 0;
  if (layoutVersion < 3) {
    if (layoutVersion < 2) {
      // ab 0.4: keine Testkassen-Hinweise mehr
      const strip = (l: LayoutBlock[]) => l.filter((b) => b.type !== "testHinweis" && b.type !== "fussHinweis");
      receiptLayout = strip(receiptLayout);
      zLayout = strip(zLayout);
    }
    // ab 0.7: Name, Adresse, Telefon, E-Mail und Steuernummer stehen oben auf dem Bon
    receiptLayout = withShopHeader(receiptLayout);
    await saveSettings({
      layoutVersion: "3",
      ...(m.has("receiptLayout") ? { receiptLayout: JSON.stringify(receiptLayout) } : {}),
      ...(m.has("zLayout") ? { zLayout: JSON.stringify(zLayout) } : {}),
    });
  }

  let permissions = DEFAULT_PERMISSIONS;
  try {
    const p = JSON.parse(m.get("permissions") ?? "{}") as Partial<Permissions>;
    permissions = Object.fromEntries(
      Object.keys(DEFAULT_PERMISSIONS).map((k) => [k, typeof p[k as keyof Permissions] === "boolean" ? p[k as keyof Permissions] : DEFAULT_PERMISSIONS[k as keyof Permissions]]),
    ) as Permissions;
  } catch {
    /* Standard */
  }

  const syncedShopName = m.get("shopName") ?? "";
  const shopNameOverride = m.get("shopNameOverride") ?? "";
  return {
    url: m.get("url") ?? "",
    apiKey: m.get("apiKey") ?? "",
    lastSync: m.get("lastSync") ?? null,
    lastSyncError: m.get("lastSyncError") || null,
    syncedShopName,
    shopNameOverride,
    shop: {
      name: shopNameOverride || syncedShopName || DEFAULT_SHOP,
      street: m.get("shopStreet") ?? "",
      city: m.get("shopCity") ?? "",
      phone: m.get("shopPhone") ?? "",
      email: m.get("shopEmail") ?? "",
      taxNo: m.get("shopTaxNo") ?? "",
      vatId: m.get("shopVatId") ?? "",
    },
    printMode: oneOf(m.get("printMode"), ["immer", "fragen", "nie"] as const, m.get("autoPrint") === "0" ? "nie" : "immer"),
    printCopies: num(m.get("printCopies"), 1, 1, 3),
    printTarget: oneOf(m.get("printTarget"), ["bondrucker", "dialog"] as const, "bondrucker"),
    printerName: m.get("printerName") ?? "",
    printWidth: ([32, 42, 48] as const).find((w) => String(w) === m.get("printWidth")) ?? 42,
    printCharset: oneOf(m.get("printCharset"), ["pc858", "pc437"] as const, "pc858"),
    printCut: flag(m.get("printCut"), true),
    drawerMode: oneOf(m.get("drawerMode"), ["immer", "bar", "nie"] as const, "immer"),
    autoReturnSeconds: num(m.get("autoReturnSeconds"), 0, 0, 120),
    receiptLayout,
    zLayout,
    serviceLayout: m.has("serviceLayout") ? parseLayout(m.get("serviceLayout"), "bon") : SERVICE_LAYOUT.map((x) => ({ ...x })),
    services: parseServices(m.get("services")),
    quickNotes: jsonArray(m.get("quickNotes"), [500, 1000, 2000, 5000], (n) => n > 0 && n <= 100_000 && Number.isInteger(n)),
    cardEnabled: flag(m.get("cardEnabled"), true),
    mixedEnabled: flag(m.get("mixedEnabled"), true),
    leergutVat: vat(m.get("leergutVat"), 19),
    freeItemVat: vat(m.get("freeItemVat"), 19),
    discountPresets: jsonArray(m.get("discountPresets"), [5, 10, 20, 50], (n) => n > 0 && n <= 100),
    maxDiscountPct: num(m.get("maxDiscountPct"), 30, 0, 100),
    sound: flag(m.get("sound"), true),
    confirmClear: flag(m.get("confirmClear"), true),
    askOpening: flag(m.get("askOpening"), true),
    autoLockMinutes: num(m.get("autoLockMinutes"), 0, 0, 240),
    theme: oneOf(m.get("theme"), ["hell", "dunkel", "system"] as const, "hell"),
    uiScale: oneOf(m.get("uiScale"), ["normal", "gross"] as const, "normal"),
    hotkeySize: oneOf(m.get("hotkeySize"), ["klein", "normal", "gross"] as const, "normal"),
    permissions,
  };
}

export async function saveSettings(values: Partial<Record<SettingKey, string>>) {
  await batch(
    Object.entries(values).map(([key, value]) => ({
      sql: "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      params: [key, value ?? ""],
    })),
  );
}

export async function getSetting(key: SettingKey): Promise<string | null> {
  const [r] = await select<{ value: string }>("SELECT value FROM settings WHERE key = ?", [key]);
  return r?.value ?? null;
}

/** Darf der Benutzer das? Administratoren immer, Kassierer laut Rechte-Einstellung */
export function can(user: { role: string } | null, perm: keyof Permissions, s: Settings) {
  if (!user) return false;
  return user.role === "admin" || s.permissions[perm];
}

/** Höchstrabatt prüfen (nur Kassierer) */
export function discountAllowed(user: { role: string } | null, rule: DiscountRule, base: number, s: Settings) {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (!s.permissions.rabatt) return false;
  const pct = rule.kind === "prozent" ? rule.value : base > 0 ? (rule.value / base) * 100 : 100;
  return pct <= s.maxDiscountPct + 1e-9;
}
