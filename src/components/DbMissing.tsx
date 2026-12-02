/** Hinweis, wenn die Website noch nicht mit einer Datenbank verbunden ist. */
export default function DbMissing() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-lg space-y-3 text-sm text-gray-700">
        <h1 className="h1">Datenbank nicht verbunden</h1>
        <p>Die Website läuft, aber es ist noch keine Datenbank eingerichtet. So behebst du das bei Vercel:</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Im Projekt auf <strong>Storage</strong> &gt; <strong>Neon</strong> (Postgres) &gt; Datenbank anlegen bzw. auswählen.</li>
          <li>Beim Verbinden <strong>Production und Preview</strong> anhaken.</li>
          <li>
            Unter <strong>Settings &gt; Environment Variables</strong> prüfen, dass <code className="font-mono">DATABASE_URL</code> und{" "}
            <code className="font-mono">SETUP_SECRET</code> vorhanden sind.
          </li>
          <li>
            Unter <strong>Deployments</strong> beim letzten Eintrag <strong>Redeploy</strong> klicken.
          </li>
        </ol>
      </div>
    </main>
  );
}
