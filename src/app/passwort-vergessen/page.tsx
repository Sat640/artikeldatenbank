import { redirect } from "next/navigation";
import Link from "next/link";
import { isDatabaseConfigured } from "@/db";
import DbMissing from "@/components/DbMissing";
import { getCurrentUser } from "@/lib/auth";
import ResetForm from "./ResetForm";

export const dynamic = "force-dynamic";

export default async function PasswortVergessenPage() {
  if (!isDatabaseConfigured()) return <DbMissing />;
  if (await getCurrentUser()) redirect("/");
  const hasReset = !!process.env.RESET_SECRET?.trim();
  const configured = hasReset || !!process.env.SETUP_SECRET?.trim();
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-md">
        <h1 className="h1 mb-1">Passwort vergessen</h1>
        <p className="mb-5 text-sm text-gray-500">Benutzername nachsehen und ein neues Passwort setzen.</p>
        {configured ? (
          <>
            <p className="mb-4 rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-600">
              Aktiver Code: <strong className="font-mono">{hasReset ? "RESET_SECRET" : "SETUP_SECRET"}</strong>
              {!hasReset && " – RESET_SECRET ist auf dem Server nicht gesetzt. Falls du ihn gerade angelegt hast: bei Vercel neu deployen."}
            </p>
            <ResetForm />
          </>
        ) : (
          <div className="space-y-3 text-sm text-gray-700">
            <p className="alert-warn">Auf dem Server ist noch kein Wiederherstellungscode hinterlegt.</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Bei Vercel im Projekt unter <strong>Settings &gt; Environment Variables</strong> die Variable <code className="font-mono">RESET_SECRET</code> mit einem langen, geheimen Code anlegen.</li>
              <li>Unter <strong>Deployments</strong> neu deployen.</li>
              <li>Diese Seite neu laden und den Code eingeben.</li>
            </ol>
            <Link href="/login" className="text-brand-600 hover:underline">Zurück zur Anmeldung</Link>
          </div>
        )}
      </div>
    </main>
  );
}
