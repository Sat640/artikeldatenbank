"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import ScanInput from "./ScanInput";

/** Scannen → vorhandenen Artikel öffnen oder neuen Artikel mit der EAN anlegen. */
export default function ScanBox({ large = false, autoFocus = true }: { large?: boolean; autoFocus?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const onScan = async (code: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/lookup/${encodeURIComponent(code)}?intern=1`);
      if (res.status === 401) return router.push("/login");
      const data = await res.json();
      if (data.existingId) router.push(`/artikel/${data.existingId}`);
      else if (data.error) setMsg(data.error);
      else router.push(`/artikel/neu?ean=${encodeURIComponent(code)}`);
    } catch {
      setMsg("Suche fehlgeschlagen – bitte erneut versuchen.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <ScanInput onScan={onScan} large={large} busy={busy} autoFocus={autoFocus} />
      {msg && <p className="mt-2 text-sm text-red-600">{msg}</p>}
    </div>
  );
}
