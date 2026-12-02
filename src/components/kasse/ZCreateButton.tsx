"use client";

import { FileCheck2 } from "lucide-react";
import { useActionState } from "react";
import { createZReport, type ZState } from "@/app/(app)/kasse/actions";
import { noReset } from "@/components/noReset";

export default function ZCreateButton({ openCount }: { openCount: number }) {
  const [state, action, pending] = useActionState<ZState, FormData>(createZReport, {});
  return (
    <form
      onSubmit={(e) => {
        const what = openCount === 1 ? "1 offener Verkauf wird" : `${openCount} offene Verkäufe werden`;
        if (!confirm(`Z-Bericht jetzt erstellen? ${what} damit abgeschlossen.`)) {
          e.preventDefault();
          return;
        }
        noReset(action)(e);
      }}
      className="space-y-2"
    >
      <button className="btn btn-primary" disabled={pending || openCount === 0}>
        <FileCheck2 size={16} /> {pending ? "Wird erstellt …" : "Z-Bericht erstellen"}
      </button>
      {state.error && <p className="alert-err">{state.error}</p>}
    </form>
  );
}
