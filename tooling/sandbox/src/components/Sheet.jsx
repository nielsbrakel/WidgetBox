import { useEffect, useRef } from "react";
import { CloseIcon } from "./Icons";

/**
 * A modal panel on a phone (bottom sheet) or tablet (side drawer), built on <dialog>: the
 * browser traps focus, makes the page behind it inert, closes it on Escape and gives focus back
 * to the button that opened it. Tapping the backdrop closes it too.
 */
export default function Sheet({ id, open, onClose, title, className = "", children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) {
      dialog.showModal();
      // The content marks what should have focus (WidgetList: the current widget).
      dialog.querySelector("[data-autofocus]")?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    // The dialog itself only receives clicks on its backdrop; Escape is handled by <dialog>.
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes the dialog natively
    <dialog
      ref={ref}
      id={id}
      className={`sheet ${className}`}
      aria-labelledby={`${id}-title`}
      onClose={() => {
        // Also fires after the effect above closed it; only report a close the user made.
        if (open) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="sheet-header">
        <h2 id={`${id}-title`} className="panel-title">
          {title}
        </h2>
        <button type="button" className="toolbar-btn" onClick={onClose} aria-label="Close">
          <CloseIcon />
        </button>
      </div>
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}
