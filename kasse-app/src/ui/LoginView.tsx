import { ArrowLeft, Delete, House, Lock, LogIn, Power, RotateCcw, ShieldCheck, User as UserIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { fmtClock, fmtDay, useNow } from "../lib/useNow";
import { powerAction, type PowerAction } from "../lib/system";
import { DEFAULT_PIN, ROLE_LABEL, login, type User } from "../lib/users";
import type { UpdateInfo } from "../lib/update";
import { Modal, useToast } from "./ui";
import UpdatePill from "./UpdatePill";

const initials = (n: string) =>
  n
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

/** Anmeldung bzw. Sperrbildschirm mit PIN */
export default function LoginView({
  users,
  locked,
  home = false,
  lastUserId,
  pendingUpdate = null,
  onUpdate,
  onLogin,
  onCancel,
}: {
  users: User[];
  locked: boolean;
  home?: boolean; // aus der Kasse zur Startseite
  lastUserId: number | null;
  pendingUpdate?: UpdateInfo | null;
  onUpdate?: () => void;
  onLogin: (u: User, defaultPin: boolean) => void;
  onCancel?: () => void;
}) {
  const now = useNow();
  const active = users.filter((u) => u.active);
  const [selected, setSelected] = useState<User | null>(() => active.find((u) => u.id === lastUserId) ?? (active.length === 1 ? active[0] : null));
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [power, setPower] = useState<PowerAction | null>(null);
  const toast = useToast();

  const submit = useCallback(
    async (p: string) => {
      if (!selected || p.length < 4 || busy) return;
      setBusy(true);
      const u = await login(selected.id, p);
      setBusy(false);
      if (u) onLogin(u, p === DEFAULT_PIN);
      else {
        setError("Falsche PIN. Bitte erneut versuchen.");
        setPin("");
      }
    },
    [selected, busy, onLogin],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!selected || power) return;
      if (/^\d$/.test(e.key) || ["Backspace", "Enter", "Escape"].includes(e.key)) e.preventDefault();
      if (/^\d$/.test(e.key)) {
        setError(null);
        setPin((p) => (p + e.key).slice(0, 8));
      } else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
      else if (e.key === "Enter") submit(pin);
      else if (e.key === "Escape") {
        if (pin) setPin("");
        else onCancel?.();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, pin, submit, onCancel, power]);

  const press = (k: string) => {
    setError(null);
    if (k === "back") setPin((p) => p.slice(0, -1));
    else if (k === "ok") submit(pin);
    else setPin((p) => (p + k).slice(0, 8));
  };

  return (
    <div className="fixed inset-0 z-40 grid grid-cols-1 bg-gray-100 lg:grid-cols-[1fr_520px]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-ink p-10 text-white lg:flex">
        <div className="absolute -top-32 -right-32 h-96 w-96 rounded-full bg-brand-600/30 blur-3xl" />
        <div className="absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-green-500/20 blur-3xl" />
        <div className="relative rounded-2xl bg-[#fff] p-4 shadow-xl self-start">
          <img src="/logo.png" alt="Singh's Mart" className="h-14 w-auto" />
        </div>
        <div className="relative">
          <div className="text-6xl font-semibold tracking-tight tabular-nums">{fmtClock(now).slice(0, 5)}</div>
          <div className="mt-2 text-lg text-ink-muted">{fmtDay(now)}</div>
        </div>
        <div className="relative text-sm text-ink-muted">Kassensystem · Version {__APP_VERSION__}</div>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-6 text-center">
            <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-white">
              {home ? <House size={22} /> : locked ? <Lock size={22} /> : <LogIn size={22} />}
            </span>
            <h1 className="text-2xl font-semibold text-slate-900">{home ? "Zur Startseite" : locked ? "Kasse gesperrt" : "Anmelden"}</h1>
            <p className="text-sm text-gray-500">{selected ? `PIN für ${selected.name} eingeben` : "Bitte wählen Sie Ihren Namen."}</p>
          </div>

          {!selected ? (
            <div className="grid grid-cols-2 gap-3">
              {active.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setSelected(u);
                    setPin("");
                    setError(null);
                  }}
                  className="card flex flex-col items-center gap-2 p-4 transition hover:-translate-y-0.5 hover:border-brand-500 hover:shadow-md"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-lg font-semibold text-brand-700">{initials(u.name)}</span>
                  <span className="font-semibold text-slate-900">{u.name}</span>
                  <span className="flex items-center gap-1 text-xs text-gray-500">
                    {u.role === "admin" ? <ShieldCheck size={12} /> : <UserIcon size={12} />} {ROLE_LABEL[u.role]}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="card space-y-5 p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-700">{initials(selected.name)}</span>
                <div className="flex-1">
                  <div className="font-semibold text-slate-900">{selected.name}</div>
                  <div className="text-xs text-gray-500">{ROLE_LABEL[selected.role]}</div>
                </div>
                {active.length > 1 && (
                  <button type="button" className="btn btn-sm" onClick={() => setSelected(null)}>
                    Wechseln
                  </button>
                )}
              </div>
              <div className="flex justify-center gap-3" aria-label="PIN-Eingabe">
                {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
                  <span key={i} className={`h-4 w-4 rounded-full border-2 transition ${i < pin.length ? "border-brand-600 bg-brand-600" : "border-gray-300"}`} />
                ))}
              </div>
              <div className="min-h-5 text-center text-sm text-red-600" role="alert">
                {error}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9", "back", "0", "ok"].map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => press(k)}
                    disabled={busy || (k === "ok" && pin.length < 4)}
                    aria-label={k === "back" ? "Löschen" : k === "ok" ? "Anmelden" : k}
                    className={`flex h-14 items-center justify-center rounded-xl border text-xl font-semibold transition active:scale-95 disabled:opacity-40 ${
                      k === "ok" ? "border-brand-600 bg-brand-600 text-white hover:bg-brand-700" : "border-gray-200 bg-gray-50 text-slate-800 hover:bg-gray-100"
                    }`}
                  >
                    {k === "back" ? <Delete size={20} /> : k === "ok" ? <LogIn size={20} /> : k}
                  </button>
                ))}
              </div>
              <p className="text-center text-xs text-gray-500">Tastatur geht auch: Ziffern und Enter.</p>
            </div>
          )}
          {onCancel && (
            <button type="button" className="btn mx-auto mt-4 flex" onClick={onCancel}>
              <ArrowLeft size={16} /> Zurück zur Kasse
            </button>
          )}
          {pendingUpdate && onUpdate && (
            <div className="mt-6 flex justify-center">
              <UpdatePill info={pendingUpdate} onClick={onUpdate} large />
            </div>
          )}
          {!home && (
            <div className="mt-6 flex justify-center gap-2" aria-label="PC">
              <button type="button" className="btn" onClick={() => setPower("neustart")}>
                <RotateCcw size={16} /> PC neu starten
              </button>
              <button type="button" className="btn" onClick={() => setPower("herunterfahren")}>
                <Power size={16} /> PC herunterfahren
              </button>
            </div>
          )}
        </div>
      </div>

      {power && (
        <Modal
          title={power === "neustart" ? "PC neu starten?" : "PC herunterfahren?"}
          icon={power === "neustart" ? RotateCcw : Power}
          onClose={() => setPower(null)}
          footer={
            <>
              <button type="button" className="btn btn-lg" onClick={() => setPower(null)}>
                Abbrechen
              </button>
              <button
                type="button"
                className="btn btn-lg bg-red-600 text-white hover:bg-red-700"
                autoFocus
                onClick={async () => {
                  try {
                    await powerAction(power);
                  } catch (e) {
                    toast("err", String(e).replace(/^Error:\s*/, ""));
                    setPower(null);
                  }
                }}
              >
                {power === "neustart" ? <RotateCcw size={16} /> : <Power size={16} />} {power === "neustart" ? "Neu starten" : "Herunterfahren"}
              </button>
            </>
          }
        >
          <p className="text-base text-gray-700">
            Die Kasse wird beendet und der Computer {power === "neustart" ? "startet neu" : "schaltet sich aus"}. Alle Verkäufe sind bereits gespeichert. Ein nicht abgeschlossener Warenkorb geht
            verloren.
          </p>
        </Modal>
      )}
    </div>
  );
}
