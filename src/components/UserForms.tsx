"use client";

import { noReset } from "@/components/noReset";
import { useActionState, useEffect, useRef } from "react";
import { changeOwnPassword, createUser, updateUser, type UState } from "@/app/(app)/benutzer/actions";

function Msg({ state }: { state: UState }) {
  if (state.error) return <span className="text-sm text-red-600">{state.error}</span>;
  if (state.ok) return <span className="text-sm text-green-700">{state.ok}</span>;
  return null;
}

export function CreateUserForm({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState<UState, FormData>(createUser, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} onSubmit={noReset(action)} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div><label className="label">Benutzername</label><input name="username" className="input" autoCapitalize="none" required disabled={disabled} /></div>
        <div><label className="label">Anzeigename</label><input name="displayName" className="input" disabled={disabled} /></div>
        <div><label className="label">Passwort (min. 8)</label><input name="password" type="password" className="input" autoComplete="new-password" required minLength={8} disabled={disabled} /></div>
        <div>
          <label className="label">Rolle</label>
          <select name="role" className="input" disabled={disabled}>
            <option value="mitarbeiter">Mitarbeiter</option>
            <option value="admin">Administrator</option>
          </select>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn btn-primary" disabled={pending || disabled}>+ Benutzer anlegen</button>
        <Msg state={state} />
      </div>
    </form>
  );
}

export function EditUserForm({ u, isMe }: { u: { id: number; displayName: string; role: string; active: boolean }; isMe: boolean }) {
  const [state, action, pending] = useActionState<UState, FormData>(updateUser, {});
  return (
    <form onSubmit={noReset(action)} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={u.id} />
      <div className="min-w-36 flex-1"><label className="label">Anzeigename</label><input name="displayName" defaultValue={u.displayName} className="input" /></div>
      <div>
        <label className="label">Rolle</label>
        <select name="role" defaultValue={u.role} className="input">
          <option value="mitarbeiter">Mitarbeiter</option>
          <option value="admin">Administrator</option>
        </select>
      </div>
      <div>
        <label className="label">Status</label>
        <select name="active" defaultValue={u.active ? "1" : "0"} className="input" disabled={isMe}>
          <option value="1">aktiv</option>
          <option value="0">gesperrt</option>
        </select>
        {isMe && <input type="hidden" name="active" value="1" />}
      </div>
      <div className="min-w-36"><label className="label">Neues Passwort</label><input name="password" type="password" className="input" placeholder="unverändert" autoComplete="new-password" /></div>
      <button className="btn" disabled={pending}>Speichern</button>
      <div className="w-full"><Msg state={state} /></div>
    </form>
  );
}

export function OwnPasswordForm() {
  const [state, action, pending] = useActionState<UState, FormData>(changeOwnPassword, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} onSubmit={noReset(action)} className="space-y-3">
      <div><label className="label">Aktuelles Passwort</label><input name="current" type="password" className="input" autoComplete="current-password" required /></div>
      <div><label className="label">Neues Passwort (min. 8 Zeichen)</label><input name="next" type="password" className="input" autoComplete="new-password" required minLength={8} /></div>
      <div><label className="label">Neues Passwort wiederholen</label><input name="next2" type="password" className="input" autoComplete="new-password" required minLength={8} /></div>
      <div className="flex items-center gap-3">
        <button className="btn btn-primary" disabled={pending}>Passwort ändern</button>
        <Msg state={state} />
      </div>
    </form>
  );
}
