"use client";

import { useEffect, useRef, useState } from "react";
import type { IScannerControls } from "@zxing/browser";

/** Kamera-Scanner (Handy/Tablet/Webcam). Erkennt EAN-13, EAN-8, UPC und Code 128. */
export default function CameraScanner({ onDetected, onClose }: { onDetected: (code: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    let controls: IScannerControls | null = null;
    let cancelled = false;
    (async () => {
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import("@zxing/browser"),
          import("@zxing/library"),
        ]);
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
        ]);
        hints.set(DecodeHintType.TRY_HARDER, true);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 });
        if (cancelled || !videoRef.current) return;
        controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
          videoRef.current,
          (result) => {
            if (result && !doneRef.current) {
              doneRef.current = true;
              if (navigator.vibrate) navigator.vibrate(80);
              controls?.stop();
              onDetected(result.getText());
            }
          },
        );
        if (cancelled) controls.stop();
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/Permission|NotAllowed/i.test(msg)) setError("Kein Kamerazugriff. Bitte im Browser die Kamera für diese Seite erlauben.");
        else if (/secure|https/i.test(msg) || !window.isSecureContext) setError("Die Kamera funktioniert nur über HTTPS.");
        else if (/NotFound|Requested device not found/i.test(msg)) setError("Keine Kamera gefunden.");
        else setError("Kamera konnte nicht gestartet werden: " + msg);
      }
    })();
    return () => {
      cancelled = true;
      controls?.stop();
    };
  }, [onDetected]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={onClose}>
      <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-black" onClick={(e) => e.stopPropagation()}>
        <div className="relative aspect-[4/3] w-full">
          <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
          <div className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-lg border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
          <div className="pointer-events-none absolute inset-x-10 top-1/2 h-0.5 -translate-y-1/2 animate-pulse bg-red-500" />
        </div>
        <div className="flex items-center justify-between gap-3 bg-white p-3">
          <p className="text-sm text-gray-600">{error ?? "Barcode in den Rahmen halten …"}</p>
          <button type="button" className="btn" onClick={onClose}>Schließen</button>
        </div>
      </div>
    </div>
  );
}
