import ScanBox from "@/components/ScanBox";

export default function ScanPage() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="h1">Scannen</h1>
      <div className="card space-y-3">
        <ScanBox large />
        <ul className="list-disc space-y-1 pl-5 text-sm text-gray-600">
          <li><strong>Handscanner:</strong> Cursor steht im Feld – einfach scannen, Enter kommt automatisch.</li>
          <li><strong>Handy/Tablet:</strong> „Kamera“ antippen und den Barcode in den Rahmen halten.</li>
          <li>Ist der Artikel schon angelegt, öffnet er sich direkt. Sonst wird ein neuer Artikel mit den Produktdaten vorbereitet.</li>
        </ul>
      </div>
    </div>
  );
}
