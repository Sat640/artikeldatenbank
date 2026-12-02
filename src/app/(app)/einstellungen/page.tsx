import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { shortDateBerlin } from "@/lib/labeldata";
import SettingsForm from "@/components/SettingsForm";
import { webSearchProvider } from "@/lib/productsources";

export default async function EinstellungenPage() {
  await requireAdmin();
  const settings = await getSettings();
  const provider = webSearchProvider();
  return (
    <div className="space-y-5">
      <h1 className="h1">Einstellungen</h1>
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
        <p className="mt-2 text-gray-500">Pro neuem Artikel werden meist 1–2 Suchen verbraucht.</p>
      </div>

      <div className="card text-sm text-gray-700">
        <h2 className="h2 mb-2">Drucker einrichten (einmalig pro PC)</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Zebra-Treiber (ZDesigner) installieren und den GK420 per USB anschließen.</li>
          <li>
            <strong>Zebra Browser Print</strong> von der Zebra-Webseite herunterladen, installieren und starten.
          </li>
          <li>Im Browser-Print-Programm den GK420 als Standarddrucker auswählen.</li>
          <li>Hier ein Testetikett drucken und beim ersten Mal die Anfrage im Browser-Print-Fenster bzw. Browser erlauben.</li>
          <li>Drucker auf die Etiketten kalibrieren: bei eingeschaltetem Drucker die Feed-Taste gedrückt halten, bis die LED 2× blinkt, dann loslassen.</li>
        </ol>
        <p className="mt-2 text-gray-500">Ohne Browser Print geht „Über Browser drucken“ über den normalen Windows-Druckdialog – dort Papierformat 80 × 34 mm und Ränder „Keine“ wählen.</p>
      </div>
    </div>
  );
}
