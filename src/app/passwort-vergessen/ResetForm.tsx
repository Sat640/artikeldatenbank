"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ChevronLeft, KeyRound, Loader2 } from "lucide-react";
import { checkResetCode, resetPassword, type ResetUser } from "./actions";

export default function ResetForm() {
  const [code, setCode] = useState("");
  const [list, setList] = useState<ResetUser[] | null>(null);
  const [username, setUsername] = useState("");
  const [pw, setPw] = useState({ a: "", b: "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const check = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await checkResetCode(code);
      if (res.error) setError(res.error);
      else if (res.users) {
        setList(res.users);
        const admins = res.users.filter((u) => u.role === "admin");
        setUsername((admins.length === 1 ? admins[0] : res.users[0])?.username ?? "");
      }
    });
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await resetPassword({ code, username, password: pw.a, password2: pw.b });
      if (res?.error) setError(res.error);
    });
  };

  return (
    <div className="space-y-4">
      {!list ? (
        <form onSubmit={check} className="space-y-4">
          <p className="text-sm text-gray-600">
            Gib den <strong>Wiederherstellungscode</strong> ein. Das ist der geheime Code, der bei Vercel als <code className="font-mono">RESET_SECRET</code> hinterlegt
            ist, sonst dein Einrichtungs-Code <code className="font-mono">SETUP_SECRET</code>.
          </p>
          <div>
            <label className="label" htmlFor="reset-code">Wiederherstellungscode</label>
            <input id="reset-code" type="password" className="input" value={code} onChange={(e) => { setCode(e.target.value); setError(null); }} autoComplete="off" required autoFocus />
          </div>
          {error && <p className="alert-err">{error}</p>}
          <button className="btn btn-primary w-full" disabled={pending || !code}>
            {pending ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />} Weiter
          </button>
        </form>
      ) : (
        <form onSubmit={save} className="space-y-4">
          <div>
            <label className="label" htmlFor="reset-user">Benutzer</label>
            <select id="reset-user" className="input" value={username} onChange={(e) => setUsername(e.target.value)}>
              {list.map((u) => (
                <option key={u.username} value={u.username}>
                  {u.username} – {u.displayName} ({u.role === "admin" ? "Administrator" : "Mitarbeiter"}
                  {u.active ? "" : ", gesperrt"})
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-gray-500">Dein Benutzername zum Anmelden ist der Teil vor dem Strich.</p>
          </div>
          <div>
            <label className="label" htmlFor="reset-pw">Neues Passwort (min. 8 Zeichen)</label>
            <input id="reset-pw" type="password" className="input" value={pw.a} onChange={(e) => { setPw({ ...pw, a: e.target.value }); setError(null); }} autoComplete="new-password" required minLength={8} autoFocus />
          </div>
          <div>
            <label className="label" htmlFor="reset-pw2">Neues Passwort wiederholen</label>
            <input id="reset-pw2" type="password" className="input" value={pw.b} onChange={(e) => { setPw({ ...pw, b: e.target.value }); setError(null); }} autoComplete="new-password" required minLength={8} />
          </div>
          {error && <p className="alert-err">{error}</p>}
          <button className="btn btn-primary w-full" disabled={pending}>
            {pending && <Loader2 size={15} className="animate-spin" />} Passwort speichern und anmelden
          </button>
        </form>
      )}
      <Link href="/login" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:underline">
        <ChevronLeft size={15} /> Zurück zur Anmeldung
      </Link>
    </div>
  );
}
