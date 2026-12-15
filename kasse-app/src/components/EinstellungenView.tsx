import {
  Banknote,
  Building2,
  Database,
  FileText,
  Info,
  Keyboard,
  KeyRound,
  LayoutGrid,
  Monitor,
  Moon,
  Palette,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Scissors,
  ScrollText,
  Server,
  ShieldCheck,
  ShoppingCart,
  Sun,
  Trash2,
  Upload,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { backupDir, sichern } from "../lib/datensicherung";
import { getAutostart, setAutostart } from "../lib/system";
import { fmtCents, parseEuro } from "@shared/kasse";
import { SERVICE_LAYOUT, printDocument, receiptHtml, withShopHeader, type LayoutBlock } from "@shared/kassedruck";
import { useApp } from "../lib/app";
import { isTauri } from "../lib/db";
import { listPrinters, openDrawer, printReceipt, printTest, type PrinterList } from "../lib/print";
import { datedName, openTextFile, saveTextFile } from "../lib/files";
import { PERMISSION_LABEL, type Permissions } from "../lib/settings";
import { checkForUpdate, updatesSupported, type UpdateInfo } from "../lib/update";
import { createBackup, dbStats, deleteAllSales, exportArticlesCsv, exportZCsv, restoreBackup } from "../lib/store";
import { ROLE_LABEL, changeOwnPin, deleteUser, listUsers, saveUser, type Role, type User } from "../lib/users";
import { Field, Modal, Segmented, Toggle, useToast } from "../ui/ui";
import BonPreview from "./BonPreview";
import UpdateDialog from "./UpdateDialog";
import LayoutEditor, { SAMPLE_RECEIPT, SAMPLE_SERVICE_RECEIPT } from "./LayoutEditor";
import SchnelltastenView from "./SchnelltastenView";
import ServerView from "./ServerView";

type SectionId = "konto" | "geschaeft" | "benutzer" | "kasse" | "schnelltasten" | "druck" | "bonLayout" | "serviceLayout" | "zLayout" | "darstellung" | "server" | "daten" | "tasten" | "info";

const SECTIONS: { id: SectionId; label: string; icon: LucideIcon; hint: string; admin?: boolean; group: string }[] = [
  { id: "konto", label: "Mein Konto", icon: KeyRound, hint: "PIN ändern", group: "Persönlich" },
  { id: "darstellung", label: "Darstellung", icon: Palette, hint: "Hell/Dunkel, Größe", group: "Persönlich" },
  { id: "tasten", label: "Tastenkürzel", icon: Keyboard, hint: "F-Tasten der Kasse", group: "Persönlich" },
  { id: "geschaeft", label: "Geschäft", icon: Building2, hint: "Name, Adresse, Steuernummer", admin: true, group: "Kasse" },
  { id: "kasse", label: "Kasse & Zahlung", icon: ShoppingCart, hint: "Zahlarten, Rabatte, Leergut", admin: true, group: "Kasse" },
  { id: "schnelltasten", label: "Schnelltasten", icon: LayoutGrid, hint: "Buttons auf der Kasse", admin: true, group: "Kasse" },
  { id: "druck", label: "Bon & Druck", icon: Printer, hint: "Bondrucker, Schublade, nach dem Verkauf", admin: true, group: "Kasse" },
  { id: "bonLayout", label: "Bon-Layout", icon: ScrollText, hint: "Aufbau des Kassenbons", admin: true, group: "Kasse" },
  { id: "serviceLayout", label: "Augenbrauen-Bon", icon: Scissors, hint: "Kompakter Bon der Augenbrauen-Kasse", admin: true, group: "Kasse" },
  { id: "zLayout", label: "Z-Bericht-Layout", icon: FileText, hint: "Aufbau des Z-Berichts", admin: true, group: "Kasse" },
  { id: "benutzer", label: "Benutzer & Rechte", icon: Users, hint: "Kassierer, PINs, Rechte", admin: true, group: "Verwaltung" },
  { id: "server", label: "Server", icon: Server, hint: "Verbindung & Synchronisierung", admin: true, group: "Verwaltung" },
  { id: "daten", label: "Daten & Sicherung", icon: Database, hint: "Sicherung, Export, Löschen", admin: true, group: "Verwaltung" },
  { id: "info", label: "Über", icon: Info, hint: "Version, Hinweise", group: "Verwaltung" },
];

export default function EinstellungenView({ section: initial }: { section?: string }) {
  const app = useApp();
  const isAdmin = app.user.role === "admin";
  const visible = SECTIONS.filter((s) => !s.admin || isAdmin);
  const [section, setSection] = useState<SectionId>(() => (visible.some((s) => s.id === initial) ? (initial as SectionId) : isAdmin ? "geschaeft" : "konto"));
  useEffect(() => {
    if (initial && visible.some((s) => s.id === initial)) setSection(initial as SectionId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);
  const current = SECTIONS.find((s) => s.id === section)!;
  const groups = [...new Set(visible.map((s) => s.group))];

  return (
    <div className="flex h-full">
      <nav className="w-64 shrink-0 overflow-y-auto border-r border-gray-200 bg-white p-3" aria-label="Einstellungen">
        {groups.map((g) => (
          <div key={g} className="mb-3">
            <div className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-gray-400 uppercase">{g}</div>
            {visible
              .filter((s) => s.group === g)
              .map((s) => {
                const I = s.icon;
                const active = s.id === section;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSection(s.id)}
                    aria-current={active ? "page" : undefined}
                    className={`flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left transition ${active ? "bg-brand-50 text-brand-700" : "text-slate-700 hover:bg-gray-100"}`}
                  >
                    <I size={17} className="mt-0.5 shrink-0" />
                    <span>
                      <span className="block text-sm font-semibold">{s.label}</span>
                      <span className="block text-xs text-gray-500">{s.hint}</span>
                    </span>
                  </button>
                );
              })}
          </div>
        ))}
      </nav>
      <main className="min-w-0 flex-1 overflow-y-auto p-6">
        <h1 className="h1 mb-1">{current.label}</h1>
        <p className="mb-5 text-sm text-gray-500">{current.hint}</p>
        {section === "konto" && <KontoSection />}
        {section === "geschaeft" && <GeschaeftSection />}
        {section === "benutzer" && <BenutzerSection />}
        {section === "kasse" && <KasseSection />}
        {section === "schnelltasten" && <SchnelltastenView onChanged={app.bump} />}
        {section === "druck" && <DruckSection onLayout={setSection} />}
        {section === "bonLayout" && <LayoutSection kind="bon" />}
        {section === "zLayout" && <LayoutSection kind="z" />}
        {section === "serviceLayout" && <ServiceLayoutSection />}
        {section === "darstellung" && <DarstellungSection />}
        {section === "server" && <ServerView settings={app.settings} syncing={app.syncing} syncStatus={app.syncStatus} articleCount={app.articleCount} onSave={app.save} onSync={app.sync} />}
        {section === "daten" && <DatenSection />}
        {section === "tasten" && <TastenSection />}
        {section === "info" && <InfoSection />}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------- Mein Konto

function KontoSection() {
  const app = useApp();
  const toast = useToast();
  const [oldPin, setOld] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setError(null);
    if (pin !== pin2) return setError("Die neuen PINs stimmen nicht überein.");
    try {
      await changeOwnPin(app.user.id, oldPin, pin);
      setOld("");
      setPin("");
      setPin2("");
      toast("ok", "PIN geändert.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const pinInput = (id: string, label: string, v: string, set: (s: string) => void) => (
    <Field label={label} htmlFor={id}>
      <input id={id} type="password" inputMode="numeric" autoComplete="off" className="input tracking-[0.4em]" value={v} maxLength={8} onChange={(e) => set(e.target.value.replace(/\D/g, ""))} />
    </Field>
  );
  return (
    <div className="max-w-xl space-y-4">
      <div className="card flex items-center gap-4">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-100 text-lg font-semibold text-brand-700">{app.user.name.slice(0, 2).toUpperCase()}</span>
        <div>
          <div className="font-semibold text-slate-900">{app.user.name}</div>
          <div className="text-sm text-gray-500">{ROLE_LABEL[app.user.role]}</div>
        </div>
      </div>
      <div className="card space-y-4">
        <h2 className="h2">PIN ändern</h2>
        {pinInput("pin-old", "Bisherige PIN", oldPin, setOld)}
        <div className="grid grid-cols-2 gap-3">
          {pinInput("pin-new", "Neue PIN (4–8 Ziffern)", pin, setPin)}
          {pinInput("pin-new2", "Neue PIN wiederholen", pin2, setPin2)}
        </div>
        {error && <p className="alert-err">{error}</p>}
        <button type="button" className="btn btn-primary" onClick={save} disabled={!oldPin || pin.length < 4}>
          <Save size={16} /> PIN speichern
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Geschäft

function GeschaeftSection() {
  const app = useApp();
  const toast = useToast();
  const s = app.settings;
  const [v, setV] = useState({
    shopNameOverride: s.shopNameOverride,
    shopStreet: s.shop.street ?? "",
    shopCity: s.shop.city ?? "",
    shopPhone: s.shop.phone ?? "",
    shopEmail: s.shop.email ?? "",
    shopTaxNo: s.shop.taxNo ?? "",
    shopVatId: s.shop.vatId ?? "",
  });
  const f = (key: keyof typeof v, label: string, placeholder = "", hint?: string) => (
    <Field label={label} htmlFor={key} hint={hint}>
      <input id={key} className="input" value={v[key]} placeholder={placeholder} maxLength={80} onChange={(e) => setV((x) => ({ ...x, [key]: e.target.value }))} />
    </Field>
  );
  // Vorschau mit den eingegebenen (noch nicht gespeicherten) Angaben
  const shop = {
    name: v.shopNameOverride.trim() || s.syncedShopName || "Singh's Mart",
    street: v.shopStreet.trim(),
    city: v.shopCity.trim(),
    phone: v.shopPhone.trim(),
    email: v.shopEmail.trim(),
    taxNo: v.shopTaxNo.trim(),
    vatId: v.shopVatId.trim(),
  };
  const missing = ["firma", "steuer"].filter((t) => !s.receiptLayout.some((b) => b.type === t));
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_auto]">
      <div className="max-w-2xl space-y-4">
        <div className="card space-y-4">
          {f("shopNameOverride", "Name des Geschäfts", s.syncedShopName || "Singh's Mart", "Leer = Name aus der Artikeldatenbank")}
          <div className="grid gap-4 sm:grid-cols-2">
            {f("shopStreet", "Straße und Hausnummer", "Hauptstraße 1")}
            {f("shopCity", "PLZ und Ort", "12345 Musterstadt")}
            {f("shopPhone", "Telefon", "0123 456789")}
            {f("shopEmail", "E-Mail", "info@example.de")}
            {f("shopTaxNo", "Steuernummer", "12/345/67890")}
            {f("shopVatId", "USt-IdNr.", "DE123456789")}
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              await app.save(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()])));
              toast("ok", "Gespeichert. Die Angaben stehen ab sofort oben auf jedem Bon.");
            }}
          >
            <Save size={16} /> Speichern
          </button>
        </div>
        <p className="text-sm text-gray-600">
          Alle ausgefüllten Angaben stehen automatisch oben auf jedem Bon, in dieser Reihenfolge: Name, Straße, PLZ und Ort, Telefon, E-Mail, Steuernummer, USt-IdNr. Leere Felder werden
          weggelassen.
        </p>
        {missing.length > 0 && (
          <div className="alert-warn flex flex-wrap items-center gap-3">
            <span className="flex-1">Im Bon-Layout fehlen Bausteine für die Firmendaten. Ein Klick stellt sie wieder oben auf den Bon.</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={async () => {
                await app.save({ receiptLayout: JSON.stringify(withShopHeader(s.receiptLayout)) });
                toast("ok", "Firmendaten stehen wieder oben auf dem Bon.");
              }}
            >
              Wiederherstellen
            </button>
          </div>
        )}
      </div>
      <div className="xl:sticky xl:top-0 xl:self-start">
        <div className="label mb-2 text-center">Vorschau Bon</div>
        <BonPreview doc={printDocument("Bon-Vorschau", receiptHtml(SAMPLE_RECEIPT, shop, s.receiptLayout))} title="Bon-Vorschau" printLabel="Probedruck" onPrint={() => void printReceipt(SAMPLE_RECEIPT, { ...s, shop }, 1)} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Benutzer & Rechte

function BenutzerSection() {
  const app = useApp();
  const toast = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [edit, setEdit] = useState<Partial<User> & { pin?: string } | null>(null);
  const load = useCallback(() => listUsers().then(setUsers), []);
  useEffect(() => {
    load();
  }, [load]);
  const perms = app.settings.permissions;

  return (
    <div className="max-w-3xl space-y-5">
      <div className="card overflow-hidden p-0 sm:p-0">
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <h2 className="h2">Benutzer</h2>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setEdit({ name: "", role: "kassierer", active: true, pin: "" })}>
            <Plus size={14} /> Neuer Benutzer
          </button>
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Rolle</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td className="font-medium text-slate-900">
                  {u.name} {u.id === app.user.id && <span className="badge ml-1 bg-brand-100 text-brand-700">du</span>}
                </td>
                <td>
                  <span className={`badge ${u.role === "admin" ? "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300" : "bg-gray-100 text-gray-700"}`}>
                    {u.role === "admin" && <ShieldCheck size={12} />} {ROLE_LABEL[u.role]}
                  </span>
                </td>
                <td>{u.active ? <span className="text-sm text-green-600">aktiv</span> : <span className="text-sm text-gray-500">gesperrt</span>}</td>
                <td className="text-right">
                  <button type="button" className="btn btn-sm" onClick={() => setEdit({ ...u, pin: "" })}>
                    <UserCog size={14} /> Bearbeiten
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2 className="h2">Rechte für Kassierer</h2>
        <p className="mb-2 text-sm text-gray-500">Administratoren dürfen immer alles. Einstellungen, Benutzer, Server und das Löschen von Daten sind nur für Administratoren.</p>
        <div className="divide-y divide-gray-100">
          {(Object.keys(PERMISSION_LABEL) as (keyof Permissions)[]).map((k) => (
            <Toggle key={k} label={PERMISSION_LABEL[k]} checked={perms[k]} onChange={(v) => app.save({ permissions: JSON.stringify({ ...perms, [k]: v }) })} />
          ))}
        </div>
        <div className="mt-3 max-w-xs">
          <Field label="Höchstrabatt für Kassierer (%)" htmlFor="maxrabatt">
            <input
              id="maxrabatt"
              className="input"
              inputMode="numeric"
              defaultValue={app.settings.maxDiscountPct}
              onBlur={(e) => {
                const n = Math.max(0, Math.min(100, Math.trunc(Number(e.target.value) || 0)));
                app.save({ maxDiscountPct: String(n) });
              }}
            />
          </Field>
        </div>
      </div>

      {edit && (
        <UserDialog
          user={edit}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            load();
            app.reload();
            toast("ok", "Benutzer gespeichert.");
          }}
          onDeleted={() => {
            setEdit(null);
            load();
            app.reload();
            toast("ok", "Benutzer gelöscht.");
          }}
        />
      )}
    </div>
  );
}

function UserDialog({ user, onClose, onSaved, onDeleted }: { user: Partial<User> & { pin?: string }; onClose: () => void; onSaved: () => void; onDeleted: () => void }) {
  const app = useApp();
  const [name, setName] = useState(user.name ?? "");
  const [role, setRole] = useState<Role>(user.role ?? "kassierer");
  const [active, setActive] = useState(user.active ?? true);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    try {
      await saveUser({ id: user.id, name, role, active, pin: pin || undefined });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <Modal
      title={user.id ? `Benutzer: ${user.name}` : "Neuer Benutzer"}
      icon={UserCog}
      onClose={onClose}
      footer={
        <>
          {user.id && user.id !== app.user.id && (
            <button
              type="button"
              className="btn mr-auto text-red-600"
              onClick={async () => {
                if (!confirm(`${user.name} löschen? Verkäufe bleiben mit dem Namen erhalten.`)) return;
                try {
                  await deleteUser(user.id!);
                  onDeleted();
                } catch (e) {
                  setError(e instanceof Error ? e.message : String(e));
                }
              }}
            >
              <Trash2 size={15} /> Löschen
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={save}>
            Speichern
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Name" htmlFor="u-name">
          <input id="u-name" autoFocus className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div>
          <div className="label">Rolle</div>
          <Segmented
            label="Rolle"
            value={role}
            onChange={setRole}
            options={[
              { value: "kassierer", label: "Kassierer" },
              { value: "admin", label: "Administrator" },
            ]}
          />
        </div>
        <Field label={user.id ? "Neue PIN (leer = unverändert)" : "PIN (4–8 Ziffern)"} htmlFor="u-pin">
          <input id="u-pin" type="password" inputMode="numeric" autoComplete="off" className="input tracking-[0.4em]" value={pin} maxLength={8} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
        </Field>
        <Toggle label="Aktiv" hint="Gesperrte Benutzer können sich nicht anmelden." checked={active} onChange={setActive} />
        {error && <p className="alert-err">{error}</p>}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- Kasse & Zahlung

/** Automatische Sicherung nach jedem Z-Bericht im Programmordner */
function AutoSicherung() {
  const app = useApp();
  const toast = useToast();
  const [dir, setDir] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    backupDir()
      .then(setDir)
      .catch(() => setDir(null));
  }, []);
  return (
    <div className="card space-y-3">
      <h2 className="h2">Automatische Sicherung</h2>
      <p className="text-sm text-gray-600">
        Nach jedem Z-Bericht sichert die Kasse die komplette Datenbank, alle Z-Berichte (zum Ansehen und Drucken) und alle Bons in den Ordner{" "}
        <strong>Datensicherung</strong> im Programmordner. Der Ordner bleibt auch beim Update und beim Deinstallieren erhalten. Zum Schutz bei einem
        PC-Defekt den Ordner ab und zu auf einen USB-Stick kopieren.
      </p>
      <p className="rounded-lg bg-gray-50 px-3 py-2 font-mono text-xs break-all text-gray-700" data-testid="sicherungsordner">
        {dir ?? "Nur im Windows-Programm."}
      </p>
      <button
        type="button"
        className="btn"
        disabled={!dir || busy}
        onClick={async () => {
          setBusy(true);
          try {
            const d = await sichern(app.settings, null);
            if (d) toast("ok", `Sicherung gespeichert: ${d}`);
          } catch (e) {
            toast("err", `Sicherung fehlgeschlagen: ${String(e)}`);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Save size={16} /> Jetzt sichern
      </button>
    </div>
  );
}

/** Kasse beim Einschalten des PCs automatisch starten (Windows, mit hoher Priorität) */
function AutostartToggle() {
  const toast = useToast();
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    getAutostart()
      .then(setOn)
      .catch(() => setOn(null));
  }, []);
  return (
    <Toggle
      label="Mit Windows starten"
      hint={on === null ? "Nur im Windows-Programm." : "Die Kasse startet nach dem Einschalten des PCs automatisch und läuft mit hoher Priorität."}
      checked={!!on}
      disabled={on === null}
      onChange={async (v) => {
        try {
          await setAutostart(v);
          setOn(v);
          toast("ok", v ? "Die Kasse startet jetzt mit Windows." : "Autostart ausgeschaltet.");
        } catch (e) {
          toast("err", `Autostart konnte nicht geändert werden: ${String(e)}`);
        }
      }}
    />
  );
}

function KasseSection() {
  const app = useApp();
  const toast = useToast();
  const s = app.settings;
  const [notes, setNotes] = useState(s.quickNotes.map((c) => (c / 100).toString().replace(".", ",")).join("; "));
  const [presets, setPresets] = useState(s.discountPresets.join("; "));
  const vatOpts = [
    { value: "19", label: "19 %" },
    { value: "7", label: "7 %" },
    { value: "0", label: "0 %" },
  ];
  return (
    <div className="max-w-2xl space-y-5">
      <div className="card divide-y divide-gray-100">
        <Toggle label="Kartenzahlung" hint="Zahlart „Karte“ anbieten (ohne Terminal-Anbindung)." checked={s.cardEnabled} onChange={(v) => app.save({ cardEnabled: v ? "1" : "0" })} />
        <Toggle label="Gemischte Zahlung (Bar + Karte)" checked={s.mixedEnabled} disabled={!s.cardEnabled} onChange={(v) => app.save({ mixedEnabled: v ? "1" : "0" })} />
        <Toggle label="Töne beim Scannen" checked={s.sound} onChange={(v) => app.save({ sound: v ? "1" : "0" })} />
        <Toggle label="Leeren des Warenkorbs bestätigen" checked={s.confirmClear} onChange={(v) => app.save({ confirmClear: v ? "1" : "0" })} />
        <Toggle label="Nach dem Z-Bericht nach Anfangsbestand fragen" checked={s.askOpening} onChange={(v) => app.save({ askOpening: v ? "1" : "0" })} />
        <AutostartToggle />
      </div>
      <div className="card space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="label">MwSt für freie Artikel</div>
            <Segmented label="MwSt freie Artikel" value={String(s.freeItemVat)} onChange={(v) => app.save({ freeItemVat: v })} options={vatOpts} />
          </div>
          <div>
            <div className="label">MwSt auf Leergut</div>
            <Segmented label="MwSt Leergut" value={String(s.leergutVat)} onChange={(v) => app.save({ leergutVat: v })} options={vatOpts} />
          </div>
        </div>
        <Field label="Schnellbeträge beim Bezahlen (€, mit ; getrennt)" htmlFor="notes" hint="Standard: 5; 10; 20; 50">
          <input id="notes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <Field label="Rabatt-Vorschläge (%, mit ; getrennt)" htmlFor="presets" hint="Standard: 5; 10; 20; 50">
          <input id="presets" className="input" value={presets} onChange={(e) => setPresets(e.target.value)} />
        </Field>
        <Field label="Automatisch sperren nach (Minuten, 0 = nie)" htmlFor="autolock">
          <input
            id="autolock"
            className="input max-w-32"
            inputMode="numeric"
            defaultValue={s.autoLockMinutes}
            onBlur={(e) => app.save({ autoLockMinutes: String(Math.max(0, Math.min(240, Math.trunc(Number(e.target.value) || 0)))) })}
          />
        </Field>
        <button
          type="button"
          className="btn btn-primary"
          onClick={async () => {
            const n = notes
              .split(/[;\s]+/)
              .map((x) => parseEuro(x))
              .filter((x): x is number => x !== null && x > 0);
            const p = presets
              .split(/[;\s]+/)
              .map((x) => Number(x.replace(",", ".")))
              .filter((x) => x > 0 && x <= 100);
            await app.save({ quickNotes: JSON.stringify(n.length ? n : [500, 1000, 2000, 5000]), discountPresets: JSON.stringify(p.length ? p : [5, 10, 20, 50]) });
            toast("ok", `Gespeichert: ${(n.length ? n : [500, 1000, 2000, 5000]).map(fmtCents).join(", ")}`);
          }}
        >
          <Save size={16} /> Speichern
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Bon & Druck

function DruckSection({ onLayout }: { onLayout: (s: SectionId) => void }) {
  const app = useApp();
  const toast = useToast();
  const s = app.settings;
  const [printers, setPrinters] = useState<PrinterList | null>(null);
  const [busy, setBusy] = useState(false);
  const native = isTauri();
  const loadPrinters = useCallback(() => {
    listPrinters()
      .then(setPrinters)
      .catch((e) => {
        setPrinters({ printers: [], default: null });
        toast("err", `Drucker konnten nicht gelesen werden: ${String(e)}`);
      });
  }, [toast]);
  useEffect(() => {
    if (native) loadPrinters();
  }, [native, loadPrinters]);
  const names = printers ? [...new Set([...printers.printers, ...(s.printerName ? [s.printerName] : [])])] : [];
  const test = async (what: "druck" | "schublade") => {
    setBusy(true);
    const r = what === "druck" ? await printTest(s) : await openDrawer(s);
    setBusy(false);
    if (r.ok) toast("ok", what === "druck" ? "Testdruck gesendet." : "Schublade geöffnet.");
  };
  return (
    <div className="max-w-2xl space-y-5">
      <div className="card space-y-4">
        <h2 className="h2">Bondrucker</h2>
        <div>
          <div className="label">Druckart</div>
          <Segmented
            label="Druckart"
            value={s.printTarget}
            onChange={(v) => app.save({ printTarget: v })}
            options={[
              { value: "bondrucker", label: "Bondrucker direkt (ohne Dialog)" },
              { value: "dialog", label: "Windows-Druckdialog" },
            ]}
          />
          <p className="mt-1 text-xs text-gray-500">
            {s.printTarget === "bondrucker"
              ? "Der Bon wird sofort und ohne Nachfrage auf dem Bondrucker gedruckt (ESC/POS, z. B. Epson TM, Bixolon, Star im ESC/POS-Modus und die meisten 58/80-mm-Bondrucker)."
              : "Es öffnet sich der Windows-Druckdialog. Dort den Bondrucker wählen, Ränder „Keine“, Skalierung 100 %."}
          </p>
        </div>
        <Field label="Drucker (an diesem Drucker hängt auch die Kassenschublade)" htmlFor="drucker">
          {native ? (
            <div className="flex gap-2">
              <select id="drucker" className="input" value={s.printerName} onChange={(e) => app.save({ printerName: e.target.value })}>
                <option value="">Windows-Standarddrucker{printers?.default ? ` (${printers.default})` : ""}</option>
                {names.map((n) => (
                  <option key={n} value={n}>
                    {n}
                    {printers && !printers.printers.includes(n) ? " (nicht gefunden)" : ""}
                  </option>
                ))}
              </select>
              <button type="button" className="btn" onClick={loadPrinters} title="Druckerliste neu laden">
                <RefreshCw size={16} />
              </button>
            </div>
          ) : (
            <p className="alert-info">Die Druckerauswahl gibt es nur im Windows-Programm.</p>
          )}
        </Field>
        {s.printTarget === "bondrucker" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="label">Papierbreite</div>
              <Segmented
                label="Papierbreite"
                value={String(s.printWidth) as "32" | "42" | "48"}
                onChange={(v) => app.save({ printWidth: v })}
                options={[
                  { value: "32", label: "58 mm" },
                  { value: "42", label: "80 mm" },
                  { value: "48", label: "80 mm breit" },
                ]}
              />
              <p className="mt-1 text-xs text-gray-500">{s.printWidth} Zeichen je Zeile. Abgeschnittene Zeilen: kleinere Breite wählen.</p>
            </div>
            <div>
              <div className="label">Zeichensatz</div>
              <Segmented
                label="Zeichensatz"
                value={s.printCharset}
                onChange={(v) => app.save({ printCharset: v })}
                options={[
                  { value: "pc858", label: "PC858 (mit €)" },
                  { value: "pc437", label: "PC437" },
                ]}
              />
              <p className="mt-1 text-xs text-gray-500">Erscheint statt „€“ ein falsches Zeichen: PC437 wählen (dann „EUR“).</p>
            </div>
          </div>
        )}
        {s.printTarget === "bondrucker" && <Toggle label="Papier nach dem Bon abschneiden" hint="Für Drucker mit Abschneider" checked={s.printCut} onChange={(v) => app.save({ printCut: v ? "1" : "0" })} />}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" disabled={busy || !native || s.printTarget !== "bondrucker"} onClick={() => test("druck")}>
            <Printer size={16} /> Testdruck
          </button>
          <button type="button" className="btn" disabled={busy || !native} onClick={() => test("schublade")}>
            <Banknote size={16} /> Schublade testen
          </button>
        </div>
      </div>

      <div className="card space-y-4">
        <h2 className="h2">Nach dem Verkauf</h2>
        <div>
          <div className="label">Bon drucken</div>
          <Segmented
            label="Bon drucken"
            value={s.printMode}
            onChange={(v) => app.save({ printMode: v })}
            options={[
              { value: "immer", label: "Automatisch" },
              { value: "fragen", label: "Nachfragen" },
              { value: "nie", label: "Nie" },
            ]}
          />
          <p className="mt-1 text-xs text-gray-500">Bei „Nie“ kann der Bon trotzdem jederzeit gedruckt werden („Letzter Bon“, Bons).</p>
        </div>
        <div>
          <div className="label">Anzahl Exemplare</div>
          <Segmented
            label="Kopien"
            value={String(s.printCopies)}
            onChange={(v) => app.save({ printCopies: v })}
            options={[
              { value: "1", label: "1" },
              { value: "2", label: "2" },
              { value: "3", label: "3" },
            ]}
          />
        </div>
        <div>
          <div className="label">Kassenschublade öffnen</div>
          <Segmented
            label="Kassenschublade"
            value={s.drawerMode}
            onChange={(v) => app.save({ drawerMode: v })}
            options={[
              { value: "immer", label: "Bei jedem Verkauf" },
              { value: "bar", label: "Nur bei Barzahlung" },
              { value: "nie", label: "Nie" },
            ]}
          />
          <p className="mt-1 text-xs text-gray-500">Die Schublade wird über den Bondrucker geöffnet (Kabel vom Drucker zur Schublade).</p>
        </div>
        <Toggle
          label="Automatisch zurück zum Verkauf"
          hint="Nach dem Abschluss erscheint nach der eingestellten Zeit wieder der leere Verkaufsbildschirm."
          checked={s.autoReturnSeconds > 0}
          onChange={(v) => app.save({ autoReturnSeconds: v ? "5" : "0" })}
        />
        {s.autoReturnSeconds > 0 && (
          <div>
            <div className="label">Zurück nach</div>
            <Segmented
              label="Zurück nach Sekunden"
              value={String(s.autoReturnSeconds)}
              onChange={(v) => app.save({ autoReturnSeconds: v })}
              options={["2", "3", "5", "10", "15", "30", "60"].map((v) => ({ value: v, label: `${v} s` }))}
            />
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" className="card flex items-center gap-3 text-left transition hover:border-brand-500" onClick={() => onLayout("bonLayout")}>
          <ScrollText size={20} className="text-brand-600" /> <span className="font-medium text-slate-900">Bon-Layout bearbeiten</span>
        </button>
        <button type="button" className="card flex items-center gap-3 text-left transition hover:border-brand-500" onClick={() => onLayout("zLayout")}>
          <FileText size={20} className="text-brand-600" /> <span className="font-medium text-slate-900">Z-Bericht-Layout bearbeiten</span>
        </button>
      </div>
    </div>
  );
}

function ServiceLayoutSection() {
  const app = useApp();
  const save = useCallback((l: LayoutBlock[]) => app.save({ serviceLayout: JSON.stringify(l) }), [app]);
  return (
    <div className="space-y-4">
      <p className="alert-info">
        Dieser Bon kommt in der Kasse <strong>Augenbrauen</strong> heraus und wird beim Personal eingelöst. In der Kasse unten links auf „Augenbrauen“ wechseln, den Preis eintippen (700 = 7,00 €) und auf den Button „Augenbrauen“ tippen.
      </p>
      <LayoutEditor key="service" kind="bon" layout={app.settings.serviceLayout} defaults={SERVICE_LAYOUT} sample={SAMPLE_SERVICE_RECEIPT} shop={app.settings.shop} onSave={save} />
    </div>
  );
}

function LayoutSection({ kind }: { kind: "bon" | "z" }) {
  const app = useApp();
  const save = useCallback((l: LayoutBlock[]) => app.save(kind === "bon" ? { receiptLayout: JSON.stringify(l) } : { zLayout: JSON.stringify(l) }), [app, kind]);
  return <LayoutEditor key={kind} kind={kind} layout={kind === "bon" ? app.settings.receiptLayout : app.settings.zLayout} shop={app.settings.shop} onSave={save} />;
}

// ---------------------------------------------------------------- Darstellung

function DarstellungSection() {
  const app = useApp();
  const s = app.settings;
  return (
    <div className="max-w-2xl space-y-5">
      <div className="card space-y-5">
        <div>
          <div className="label">Farbschema</div>
          <Segmented
            label="Farbschema"
            value={s.theme}
            onChange={(v) => app.save({ theme: v })}
            options={[
              { value: "hell", label: "Hell", icon: Sun },
              { value: "dunkel", label: "Dunkel", icon: Moon },
              { value: "system", label: "Wie Windows", icon: Monitor },
            ]}
          />
        </div>
        <div>
          <div className="label">Schriftgröße</div>
          <Segmented
            label="Schriftgröße"
            value={s.uiScale}
            onChange={(v) => app.save({ uiScale: v })}
            options={[
              { value: "normal", label: "Normal" },
              { value: "gross", label: "Groß" },
            ]}
          />
        </div>
        <div>
          <div className="label">Größe der Schnelltasten</div>
          <Segmented
            label="Schnelltasten-Größe"
            value={s.hotkeySize}
            onChange={(v) => app.save({ hotkeySize: v })}
            options={[
              { value: "klein", label: "Klein" },
              { value: "normal", label: "Normal" },
              { value: "gross", label: "Groß" },
            ]}
          />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Daten & Sicherung

function DatenSection() {
  const app = useApp();
  const toast = useToast();
  const [stats, setStats] = useState<Awaited<ReturnType<typeof dbStats>> | null>(null);
  const [withZ, setWithZ] = useState(false);
  useEffect(() => {
    dbStats().then(setStats);
  }, [app.dataVersion]);
  const csv = async (name: string, data: Promise<string>) => {
    if (await saveTextFile(datedName(name, "csv"), await data, { name: "CSV-Datei", ext: "csv" })) toast("ok", "Export gespeichert.");
  };
  return (
    <div className="max-w-3xl space-y-5">
      {stats && (
        <div className="card grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
          {[
            ["Artikel", stats.articles],
            ["Bons", stats.sales],
            ["davon offen", stats.open],
            ["Z-Berichte", stats.z],
            ["Benutzer", stats.users],
            ["Geparkte Bons", stats.parked],
          ].map(([l, n]) => (
            <div key={l as string}>
              <div className="text-xs text-gray-500">{l}</div>
              <div className="text-xl font-semibold text-slate-900 tabular-nums">{n}</div>
            </div>
          ))}
          <div className="col-span-full text-xs text-gray-500">Speicherort: {app.storage}</div>
        </div>
      )}

      <AutoSicherung />

      <div className="card space-y-3">
        <h2 className="h2">Datensicherung</h2>
        <p className="text-sm text-gray-600">Sichert alle Verkäufe, Z-Berichte, Kassenbuch, Benutzer, Schnelltasten und Einstellungen in einer Datei. Regelmäßig auf einem USB-Stick oder in der Cloud ablegen.</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              if (await saveTextFile(datedName("kasse-sicherung", "json"), await createBackup(__APP_VERSION__), { name: "Datensicherung", ext: "json" })) toast("ok", "Datensicherung gespeichert.");
            }}
          >
            <Save size={16} /> Sicherung erstellen
          </button>
          <button
            type="button"
            className="btn"
            onClick={async () => {
              const text = await openTextFile({ name: "Datensicherung", ext: "json" });
              if (!text) return;
              if (!confirm("Datensicherung einspielen? ALLE aktuellen Daten der Kasse werden dadurch ersetzt.")) return;
              try {
                await restoreBackup(text);
                toast("ok", "Datensicherung eingespielt. Bitte neu anmelden.");
                await app.reload();
                app.bump();
                app.lock();
              } catch (e) {
                toast("err", e instanceof Error ? e.message : String(e));
              }
            }}
          >
            <Upload size={16} /> Sicherung einspielen
          </button>
        </div>
      </div>

      <div className="card space-y-3">
        <h2 className="h2">Export (CSV für Excel)</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => app.navigate("bons")}>
            Bons & Positionen (in der Bonhistorie)
          </button>
          <button type="button" className="btn" onClick={() => csv("kasse-z-berichte", exportZCsv())}>
            Z-Berichte
          </button>
          <button type="button" className="btn" onClick={() => csv("kasse-artikel", exportArticlesCsv())}>
            Artikel
          </button>
        </div>
      </div>

      <div className="card space-y-3 border-red-200 dark:border-red-900">
        <h2 className="h2 text-red-700 dark:text-red-400">Testdaten löschen</h2>
        <p className="text-sm text-gray-600">Löscht alle Bons. Danach beginnen die Bon-Nummern wieder bei 1. Vorher eine Datensicherung erstellen! Für echte Verkäufe nicht zulässig – dort wird storniert.</p>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={withZ} onChange={(e) => setWithZ(e.target.checked)} /> auch alle Z-Berichte und Kassenbuchungen löschen (Z-Nummern beginnen wieder bei 1)
        </label>
        <button
          type="button"
          className="btn btn-danger"
          onClick={async () => {
            if (!confirm("Wirklich ALLE Verkäufe löschen? Das kann nicht rückgängig gemacht werden.")) return;
            await deleteAllSales(withZ);
            app.bump();
            toast("ok", "Alle Verkäufe gelöscht.");
          }}
        >
          <Trash2 size={16} /> Alle Verkäufe löschen
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Tastenkürzel & Über

function TastenSection() {
  const keys: [string, string][] = [
    ["Enter", "EAN suchen / Verkauf abschließen"],
    ["Zahl + * oder „Menge“", "Menge für den nächsten Artikel (bzw. angetippte Zeile)"],
    ["+ / −", "Menge der markierten bzw. letzten Position ändern"],
    ["Entf", "Markierte Position entfernen"],
    ["Esc", "Eingabe löschen / zurück zum Warenkorb"],
    ["F2", "Artikelsuche"],
    ["F3", "Freier Artikel"],
    ["F4", "Bon parken"],
    ["F5", "Bar bezahlen"],
    ["F6", "Mit Karte bezahlen"],
    ["F7", "Leergut"],
    ["F8", "Rabatt auf Position"],
    ["F9", "Rabatt auf den ganzen Bon"],
    ["F11", "Vollbild ein/aus"],
    ["F12", "Kasse sperren"],
  ];
  return (
    <div className="card max-w-2xl overflow-hidden p-0 sm:p-0">
      <table className="table">
        <tbody>
          {keys.map(([k, t]) => (
            <tr key={k}>
              <td className="w-56">
                <kbd className="rounded-md border border-gray-300 bg-gray-50 px-2 py-0.5 font-mono text-xs text-slate-800 shadow-xs">{k}</kbd>
              </td>
              <td>{t}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function UpdateCheck() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  if (!updatesSupported()) return <p className="text-sm text-gray-500">Updates gibt es nur im Windows-Programm.</p>;
  return (
    <>
      <button
        type="button"
        className="btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const u = await checkForUpdate();
            if (u) setInfo(u);
            else toast("ok", `Die Kasse ist auf dem neuesten Stand (Version ${__APP_VERSION__}).`);
          } catch (e) {
            toast("err", String(e).replace(/^Error:\s*/, ""));
          } finally {
            setBusy(false);
          }
        }}
      >
        <RefreshCw size={16} className={busy ? "animate-spin" : ""} /> Nach Updates suchen
      </button>
      {info && <UpdateDialog info={info} optional onLater={() => setInfo(null)} />}
    </>
  );
}

function InfoSection() {
  const app = useApp();
  return (
    <div className="max-w-2xl space-y-4">
      <div className="card flex items-center gap-4">
        <div className="rounded-xl bg-[#fff] p-3 ring-1 ring-gray-200">
          <img src="/logo.png" alt="Singh's Mart" className="h-10 w-auto" />
        </div>
        <div>
          <div className="font-semibold text-slate-900">Kassensystem Singh&apos;s Mart</div>
          <div className="text-sm text-gray-500">Version {__APP_VERSION__}</div>
        </div>
        <div className="ml-auto">
          <UpdateCheck />
        </div>
      </div>
      <p className="text-sm text-gray-600">
        Beim Start prüft die Kasse, ob es eine neue Version gibt, und bietet das Update an. Daten und Einstellungen bleiben beim Update erhalten; vorher wird automatisch eine Sicherung im
        Datenordner unter „Sicherungen“ abgelegt.
      </p>
      <div className="alert-warn">
        <strong>Noch ohne TSE:</strong> Eine zertifizierte technische Sicherheitseinrichtung (TSE) ist noch nicht angebunden. Bis dahin sind die Bons keine gültigen Kassenbelege und das Programm
        darf nicht für echte Verkäufe genutzt werden.
      </div>
      <div className="card text-sm text-gray-600">
        <div>Speicherort der Daten: {app.storage}</div>
        <div>Artikel lokal: {app.articleCount}</div>
      </div>
    </div>
  );
}
