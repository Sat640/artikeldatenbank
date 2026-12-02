import { requireUser } from "@/lib/auth";
import { OwnPasswordForm } from "@/components/UserForms";

export default async function KontoPage() {
  const me = await requireUser();
  return (
    <div className="max-w-md space-y-5">
      <h1 className="h1">Mein Konto</h1>
      <div className="card text-sm">
        <div><span className="text-gray-500">Benutzername:</span> <span className="font-mono">{me.username}</span></div>
        <div><span className="text-gray-500">Name:</span> {me.displayName}</div>
        <div><span className="text-gray-500">Rolle:</span> {me.role === "admin" ? "Administrator" : "Mitarbeiter"}</div>
      </div>
      <div className="card">
        <h2 className="h2 mb-3">Passwort ändern</h2>
        <OwnPasswordForm />
      </div>
    </div>
  );
}
