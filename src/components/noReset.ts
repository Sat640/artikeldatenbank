"use client";

import { startTransition, type FormEvent } from "react";

/**
 * React 19 setzt Formulare nach dem Absenden automatisch zurück. Bei Fehlern wären
 * die Eingaben dann weg. Dieser Handler schickt das Formular ab, ohne es zu leeren.
 */
export function noReset(action: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(e.currentTarget, submitter);
    startTransition(() => action(fd));
  };
}
