"use client";

import { useEffect, useRef } from "react";
import { Icon } from "@/components/Icon";

export type Alert = { title: string; message: string };

/**
 * A popup for a message the reader has to deal with before going on — a refused sign-in
 * (D-199, the client asked for one in place of the red strip). A native <dialog> opened
 * modally, so the page behind cannot be clicked, focus stays inside it, and Escape closes
 * it, with nothing added to the bundle. Closing it hands focus back to whatever `onClose`
 * chooses, which for a sign-in is the field that needs fixing.
 */
export function AlertDialog({ alert, onClose }: { alert: Alert | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (alert && !dialog.open) dialog.showModal();
    if (!alert && dialog.open) dialog.close();
  }, [alert]);

  return (
    <dialog
      ref={ref}
      className="alert-dialog"
      aria-labelledby="alert-dialog-title"
      aria-describedby="alert-dialog-message"
      onClose={onClose}
      onClick={(event) => {
        // A click on the dimmed backdrop lands on the <dialog> itself.
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      {alert && (
        <div className="alert-dialog-body">
          <span className="alert-dialog-icon" aria-hidden>
            <Icon name="warning" />
          </span>
          <h2 id="alert-dialog-title">{alert.title}</h2>
          <p id="alert-dialog-message">{alert.message}</p>
          <button type="button" className="btn pri" autoFocus onClick={() => ref.current?.close()}>
            Try again
          </button>
        </div>
      )}
    </dialog>
  );
}
