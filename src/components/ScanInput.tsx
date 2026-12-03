"use client";

import { Camera } from "lucide-react";
import { useCallback, useRef, useState, type RefObject } from "react";
import CameraScanner from "./CameraScanner";

/**
 * Eingabefeld für EAN: funktioniert mit USB-/Bluetooth-Handscanner (tippt + Enter),
 * per Hand oder per Kamera.
 */
export default function ScanInput({
  onScan,
  autoFocus = true,
  placeholder = "EAN scannen oder eintippen …",
  large = false,
  busy = false,
  inputRef: externalRef,
  buttonLabel = "Suchen",
}: {
  onScan: (code: string) => void;
  autoFocus?: boolean;
  placeholder?: string;
  large?: boolean;
  busy?: boolean;
  /** optional: Zugriff auf das Eingabefeld, z. B. um den Fokus zurückzusetzen */
  inputRef?: RefObject<HTMLInputElement | null>;
  buttonLabel?: string;
}) {
  const [value, setValue] = useState("");
  const [camera, setCamera] = useState(false);
  const ownRef = useRef<HTMLInputElement>(null);
  const inputRef = externalRef ?? ownRef;

  const submit = (code: string) => {
    const c = code.replace(/\s+/g, "").trim();
    if (!c) return;
    setValue("");
    onScan(c);
  };

  const onDetected = useCallback(
    (code: string) => {
      setCamera(false);
      submit(code);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onScan],
  );

  return (
    <>
      {/* bewusst kein <form>, damit das Feld auch innerhalb anderer Formulare funktioniert */}
      <div className="flex gap-2">
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            // Handscanner schicken nach dem Code ein Enter
            if (e.key === "Enter") {
              e.preventDefault();
              submit(value);
            }
          }}
          className={`input font-mono ${large ? "py-3 text-lg" : ""}`}
          placeholder={placeholder}
          inputMode="numeric"
          autoComplete="off"
          autoFocus={autoFocus}
          enterKeyHint="search"
        />
        <button type="button" className={`btn ${large ? "px-4" : ""}`} onClick={() => setCamera(true)} title="Mit Kamera scannen">
          <Camera size={16} /><span className="hidden sm:inline">Kamera</span>
        </button>
        <button type="button" className={`btn btn-primary ${large ? "px-5" : ""}`} disabled={busy} onClick={() => submit(value)}>
          {busy ? "…" : buttonLabel}
        </button>
      </div>
      {camera && <CameraScanner onDetected={onDetected} onClose={() => setCamera(false)} />}
    </>
  );
}
