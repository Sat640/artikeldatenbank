import { asc } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { MAX_USERS, requireAdmin } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { CreateUserForm, EditUserForm } from "@/components/UserForms";
import ConfirmButton from "@/components/ConfirmButton";
import { deleteUser } from "./actions";

export default async function BenutzerPage() {
  const me = await requireAdmin();
  const rows = await db.select().from(users).orderBy(asc(users.username));
  const full = rows.length >= MAX_USERS;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="h1">Benutzer <span className="text-base font-normal text-gray-500">({rows.length} / {MAX_USERS})</span></h1>
        <p className="text-sm text-gray-500">
          <strong>Administrator:</strong> alles, inkl. Benutzer, Einstellungen und Löschen. <strong>Mitarbeiter:</strong> Artikel anlegen/bearbeiten, scannen, Chargen, Etiketten drucken – aber nichts löschen und keine Benutzer/Einstellungen.
        </p>
      </div>
      <div className="card">
        <h2 className="h2 mb-3">Neuer Benutzer</h2>
        {full && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Das Maximum von {MAX_USERS} Benutzern ist erreicht.</p>}
        <CreateUserForm disabled={full} />
      </div>
      <div className="space-y-3">
        {rows.map((u) => (
          <div key={u.id} className={`card ${u.active ? "" : "opacity-60"}`}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <span className="font-mono font-semibold">{u.username}</span>
                {u.id === me.id && <span className="badge ml-2 bg-brand-100 text-brand-700">du</span>}
                <span className={`badge ml-2 ${u.role === "admin" ? "bg-purple-100 text-purple-800" : "bg-gray-100 text-gray-700"}`}>
                  {u.role === "admin" ? "Administrator" : "Mitarbeiter"}
                </span>
                {!u.active && <span className="badge ml-2 bg-red-100 text-red-700">gesperrt</span>}
                <span className="ml-2 text-xs text-gray-400">seit {fmtDate(u.createdAt)}</span>
              </div>
              {u.id !== me.id && (
                <form action={deleteUser}>
                  <input type="hidden" name="id" value={u.id} />
                  <ConfirmButton className="btn btn-sm btn-ghost text-red-600" message={`Benutzer „${u.username}“ endgültig löschen?`}>Löschen</ConfirmButton>
                </form>
              )}
            </div>
            <EditUserForm u={u} isMe={u.id === me.id} />
          </div>
        ))}
      </div>
    </div>
  );
}
