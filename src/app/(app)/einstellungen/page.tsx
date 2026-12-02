import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { shortDateBerlin } from "@/lib/labeldata";
import SettingsForm from "@/components/SettingsForm";

export default async function EinstellungenPage() {
  await requireAdmin();
  const settings = await getSettings();
  return (
    <div className="space-y-5">
      <h1 className="h1">Einstellungen</h1>
      <SettingsForm initial={settings} dateStr={shortDateBerlin()} />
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
