import { redirect } from "next/navigation";
import { isDatabaseConfigured } from "@/db";
import DbMissing from "@/components/DbMissing";
import { userCount } from "@/lib/auth";
import SetupForm from "./SetupForm";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (!isDatabaseConfigured()) return <DbMissing />;
  if ((await userCount()) > 0) redirect("/login");
  const hasSecret = !!process.env.SETUP_SECRET;
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-md">
        <h1 className="h1 mb-1">Ersteinrichtung</h1>
        <p className="mb-6 text-sm text-gray-500">
          Lege das erste Administrator-Konto an. Diese Seite ist nur erreichbar, solange noch kein Benutzer existiert.
        </p>
        {hasSecret ? (
          <SetupForm />
        ) : (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            Bitte zuerst die Umgebungsvariable <code className="font-mono">SETUP_SECRET</code> setzen (bei Vercel unter
            Settings &gt; Environment Variables) und neu deployen. Den Wert gibst du dann hier als Einrichtungs-Code ein.
          </p>
        )}
      </div>
    </main>
  );
}
