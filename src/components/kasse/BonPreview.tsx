"use client";

import { Printer } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { printHtml } from "@/lib/kassedruck";

/**
 * Zeigt einen Bon oder Z-Bericht so an, wie er gedruckt wird (80 mm), und druckt ihn über den Browser.
 * `doc` ist ein vollständiges HTML-Dokument aus src/lib/kassedruck.ts.
 */
export default function BonPreview({
  doc,
  title,
  showPrint = true,
  printLabel = "Drucken",
  children,
}: {
  doc: string;
  title: string;
  showPrint?: boolean;
  printLabel?: string;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(400);
  const fit = useCallback(() => {
    const d = ref.current?.contentDocument;
    if (d?.body?.childElementCount) setHeight(Math.max(120, d.documentElement.scrollHeight + 4));
  }, []);
  // Das iframe kann schon vor der Hydrierung geladen sein – dann kommt kein onLoad mehr an
  useEffect(() => {
    if (ref.current?.contentDocument?.readyState === "complete") fit();
  }, [doc, fit]);

  return (
    <div className="space-y-3">
      <div className="mx-auto w-fit rounded-md border border-gray-200 bg-white p-2 shadow-sm">
        <iframe
          ref={ref}
          title={title}
          srcDoc={doc}
          onLoad={fit}
          sandbox="allow-same-origin"
          style={{ width: "80mm", height }}
          className="block border-0"
        />
      </div>
      {(showPrint || children) && (
        <div className="flex flex-wrap justify-center gap-2">
          {showPrint && (
            <button type="button" className="btn" onClick={() => printHtml(doc)}>
              <Printer size={16} /> {printLabel}
            </button>
          )}
          {children}
        </div>
      )}
    </div>
  );
}
