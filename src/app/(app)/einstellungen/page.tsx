import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { shortDateBerlin } from "@/lib/labeldata";
import { FileSpreadsheet } from "lucide-react";
import SettingsForm from "@/components/SettingsForm";
import { webSearchProvider } from "@/lib/productsources";

export default async function EinstellungenPage() {
  await requireAdmin();
  const settings = await getSettings();
  const provider = webSearchProvider();
  return (
    <div className="space-y-5">
      <h1 className="h1">Einstellungen</h1>
      <div className="card flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="h2">Daten exportieren</h2>
          <p className="text-sm text-gray-500">
            Kompletter Datenbestand als Excel-Datei: Artikel mit Preisen und Kalkulation, Chargen/MHD, Warengruppen, Marken und Lieferanten, je ein Tabellenblatt.
          </p>
        </div>
        <a href="/api/export/excel" className="btn btn-primary" download>
          <FileSpreadsheet size={16} /> Als Excel herunterladen
        </a>
      </div>
      <SettingsForm initial={settings} dateStr={shortDateBerlin()} />
      <div className="card text-sm text-gray-700">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="h2">Produktbilder aus der Websuche</h2>
          {provider ? (
            <span className="badge bg-green-100 text-green-800">aktiv: {provider === "Google" ? "Google (Serper)" : "Brave"}</span>
          ) : (
            <span className="badge bg-amber-100 text-amber-800">nicht eingerichtet</span>
          )}
        </div>
        <p>
          Produkte, die in den freien Produktdatenbanken fehlen, findet die Bildsuche nur über eine Websuche, so wie bei einer Google-Suche nach der
          EAN. Dafür wird ein kostenloser Zugang zur Google-Bildersuche benötigt:
        </p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Auf <strong>serper.dev</strong> ein Konto anlegen (2.500 Suchen gratis, keine Kreditkarte).</li>
          <li>Im Serper-Dashboard den <strong>API Key</strong> kopieren.</li>
          <li>
            Bei Vercel unter <strong>Settings &gt; Environment Variables</strong> den Key als <code className="font-mono">SERPER_API_KEY</code> eintragen
            (Production und Preview).
          </li>
          <li>Unter <strong>Deployments</strong> neu deployen.</li>
        </ol>
        <p className="mt-2 text-gray-500">Pro Artikel werden höchstens 2 Suchen verbraucht, und nur wenn die kostenlosen Produktdatenbanken kein passendes Bild haben.</p>
      </div>

      <div className="card text-sm text-gray-700">
        <h2 className="h2 mb-2">Drucker einrichten (einmalig pro PC)</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Zebra-Treiber (ZDesigner) installieren und den Drucker per USB anschließen. Das geht auch mit zwei Druckern, z. B. ein GK420d für Klebeetiketten und einer für Regaletiketten.</li>
          <li>
            <strong>Zebra Browser Print</strong> von der Zebra-Webseite herunterladen, installieren und starten. Dort die Drucker hinzufügen.
          </li>
          <li>Oben beim jeweiligen Etikettenformat auf „Drucker suchen“ klicken und den passenden Drucker wählen.</li>
          <li>Ein Testetikett drucken und beim ersten Mal die Anfrage im Browser-Print-Fenster bzw. Browser erlauben.</li>
          <li>
            Nach jedem Rollenwechsel kalibrieren: Drucker an, die Feed-Taste gedrückt halten, bis die LED zweimal blinkt, dann loslassen. Der Drucker misst
            dann die neue Etikettengröße.
          </li>
          <li>Der <strong>GK420d</strong> druckt ohne Farbband (Thermodirekt). Dafür Thermodirekt-Etiketten verwenden, sonst bleibt das Etikett weiß.</li>
        </ol>
        <p className="mt-2 text-gray-500">
          Ohne Browser Print geht „Über Browser drucken“ über den normalen Windows-Druckdialog. Dort im Druckertreiber das Papierformat passend zum Etikett und Ränder
          „Keine“ wählen.
        </p>
      </div>
    </div>
  );
}
