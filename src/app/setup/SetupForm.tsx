"use client";

import { noReset } from "@/components/noReset";
import { useActionState } from "react";
import { setupAction, type SetupState } from "./actions";

export default function SetupForm() {
  const [state, action, pending] = useActionState<SetupState, FormData>(setupAction, {});
  return (
    <form onSubmit={noReset(action)} className="space-y-4">
      <div>
        <label className="label">Einrichtungs-Code (SETUP_SECRET)</label>
        <input name="secret" type="password" className="input" required />
      </div>
      <div>
        <label className="label">Benutzername</label>
        <input name="username" className="input" autoCapitalize="none" required />
      </div>
      <div>
        <label className="label">Anzeigename</label>
        <input name="displayName" className="input" placeholder="z. B. Max Mustermann" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Passwort</label>
          <input name="password" type="password" className="input" autoComplete="new-password" required minLength={8} />
        </div>
        <div>
          <label className="label">Wiederholen</label>
          <input name="password2" type="password" className="input" autoComplete="new-password" required minLength={8} />
        </div>
      </div>
      {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <button className="btn btn-primary w-full" disabled={pending}>
        Admin-Konto anlegen
      </button>
    </form>
  );
}
