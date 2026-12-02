import { type ReactNode, useEffect, useRef } from 'react';
import { X } from 'lucide-react';

/**
 * Modal dialog on the native <dialog> element: focus is trapped, Esc closes, and the rest of the
 * page is inert while it is open.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="dialog-title"
      className="m-auto w-[min(520px,calc(100vw-32px))] rounded-[var(--radius-dialog)] border border-rule bg-surface p-0 text-ink shadow-dialog backdrop:bg-ink/30"
    >
      <div className="flex flex-col gap-4 p-6">
        <div className="flex items-start gap-3">
          <div className="flex flex-1 flex-col gap-1">
            <h2 id="dialog-title" className="m-0 text-lg font-semibold">
              {title}
            </h2>
            {description ? <p className="m-0 text-ink-2">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1 text-ink-2 hover:bg-canvas"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
