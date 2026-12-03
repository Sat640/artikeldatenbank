import { Printer } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { printHtml } from "@shared/kassedruck";

/** Bon bzw. Z-Bericht in Druckansicht (80 mm); Druck über onPrint (Bondrucker) oder den Windows-Druckdialog */
export default function BonPreview({
  doc,
  title,
  printLabel = "Drucken",
  onPrint,
  children,
}: {
  doc: string;
  title: string;
  printLabel?: string;
  onPrint?: () => void;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(400);
  const fit = useCallback(() => {
    const d = ref.current?.contentDocument;
    if (d?.body?.childElementCount) setHeight(Math.max(120, d.documentElement.scrollHeight + 4));
  }, []);
  useEffect(() => {
    if (ref.current?.contentDocument?.readyState === "complete") fit();
  }, [doc, fit]);

  return (
    <div className="space-y-3">
      <div className="mx-auto w-fit rounded-lg border border-gray-200 bg-[#fff] p-2 shadow-md">
        <iframe ref={ref} title={title} srcDoc={doc} onLoad={fit} sandbox="allow-same-origin" style={{ width: "80mm", height }} className="block border-0" />
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" className="btn" onClick={() => (onPrint ? onPrint() : printHtml(doc))}>
          <Printer size={16} /> {printLabel}
        </button>
        {children}
      </div>
    </div>
  );
}
