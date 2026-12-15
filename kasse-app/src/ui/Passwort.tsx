import { Eye, EyeOff, KeyRound, LoaderCircle, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { freischalten, passwortRichtig } from "../lib/zugang";
import { Modal } from "./ui";

/** Passwortfeld mit Auge zum Anzeigen */
function PasswortFeld({ id, value, onChange, invalid }: { id: string; value: string; onChange: (v: string) => void; invalid: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? "text" : "password"}
        autoFocus
        autoComplete="off"
        spellCheck={false}
        className={`input h-12 pr-12 text-lg ${invalid ? "border-red-400 ring-2 ring-red-100" : ""}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid}
      />
      <button type="button" className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-gray-400 hover:text-gray-700" onClick={() => setShow((v) => !v)} aria-label={show ? "Passwort verbergen" : "Passwort anzeigen"}>
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

/** Erster Start: Kasse mit dem Zugangspasswort freischalten */
export function FreischaltungView({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pw) return setError("Bitte das Passwort eingeben.");
    setBusy(true);
    try {
      if (await freischalten(pw)) onDone();
      else setError("Das Passwort ist falsch.");
    } catch (err) {
      setError(`Freischaltung fehlgeschlagen: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] grid grid-cols-1 bg-gray-100 lg:grid-cols-[1fr_520px]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-ink p-10 text-white lg:flex">
        <div className="absolute -top-32 -right-32 h-96 w-96 rounded-full bg-brand-600/30 blur-3xl" />
        <div className="absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-green-500/20 blur-3xl" />
        <div className="relative self-start rounded-2xl bg-[#fff] p-4 shadow-xl">
          <img src="/logo.png" alt="Singh's Mart" className="h-14 w-auto" />
        </div>
        <div className="relative max-w-md space-y-3">
          <div className="text-4xl font-semibold tracking-tight">Willkommen</div>
          <p className="text-lg text-ink-muted">Diese Kasse ist noch nicht freigeschaltet. Nach der Freischaltung ist sie auf diesem Computer dauerhaft nutzbar.</p>
        </div>
        <div className="relative text-sm text-ink-muted">Kassensystem · Version {__APP_VERSION__}</div>
      </div>
      <div className="flex items-center justify-center p-6">
        <form className="w-full max-w-md" onSubmit={submit}>
          <div className="mb-6 text-center">
            <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-white">
              <ShieldCheck size={22} />
            </span>
            <h1 className="text-2xl font-semibold text-slate-900">Kasse freischalten</h1>
            <p className="mt-1 text-sm text-gray-500">Bitte das Zugangspasswort eingeben.</p>
          </div>
          <div className="card space-y-4 p-6">
            <label htmlFor="freischaltung-pw" className="label">
              Passwort
            </label>
            <PasswortFeld
              id="freischaltung-pw"
              value={pw}
              invalid={!!error}
              onChange={(v) => {
                setPw(v);
                setError("");
              }}
            />
            {error && <p className="alert-err">{error}</p>}
            <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
              {busy ? <LoaderCircle size={18} className="animate-spin" /> : <KeyRound size={18} />} Freischalten
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/** Passwort abfragen (z. B. für den Löschmodus); onOk nur bei richtigem Passwort */
export function PasswortDialog({ title, text, onClose, onOk }: { title: string; text: string; onClose: () => void; onOk: () => void }) {
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (passwortRichtig(pw)) onOk();
    else setError(pw ? "Das Passwort ist falsch." : "Bitte das Passwort eingeben.");
  };
  return (
    <Modal
      title={title}
      icon={KeyRound}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" form="passwort-form" className="btn btn-primary">
            Bestätigen
          </button>
        </>
      }
    >
      <form id="passwort-form" className="space-y-3" onSubmit={submit}>
        <p className="text-sm text-gray-600">{text}</p>
        <PasswortFeld
          id="passwort-dialog"
          value={pw}
          invalid={!!error}
          onChange={(v) => {
            setPw(v);
            setError("");
          }}
        />
        {error && <p className="alert-err">{error}</p>}
      </form>
    </Modal>
  );
}
