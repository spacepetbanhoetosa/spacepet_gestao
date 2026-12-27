import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  maxWidth?: number;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Native top-layer <dialog> modal / Android bottom sheet following Modern Web Guidance:
 * - Opened via showModal() (never open attribute or manual role="dialog"/aria-modal)
 * - Level-1 heading linked with aria-labelledby
 * - Progressive-enhancement light dismiss (`closedby="any"` + pointer bounding-box fallback)
 */
export function ModalDialog({
  open,
  onClose,
  title,
  maxWidth,
  children,
  footer,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  const isOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const el = dialogRef.current;
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  return (
    <dialog
      ref={dialogRef}
      className="space-dialog"
      style={maxWidth ? { width: `min(${maxWidth}px, calc(100vw - 24px))` } : undefined}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      onPointerDown={(e) => {
        if (!('closedBy' in HTMLDialogElement.prototype)) {
          pressedOutsideRef.current = isOutside(e);
        }
      }}
      onPointerUp={(e) => {
        if (!('closedBy' in HTMLDialogElement.prototype)) {
          if (pressedOutsideRef.current && isOutside(e)) {
            dialogRef.current?.close();
          }
          pressedOutsideRef.current = false;
        }
      }}
    >
      <div className="space-dialog__header">
        <h1 id={titleId} className="space-dialog__title">
          {title}
        </h1>
        <button
          type="button"
          className="icon-btn"
          aria-label="Fechar janela"
          onClick={() => dialogRef.current?.close()}
        >
          <X size={18} />
        </button>
      </div>
      <div className="space-dialog__body">{children}</div>
      {footer ? <div className="space-dialog__footer">{footer}</div> : null}
    </dialog>
  );
}
