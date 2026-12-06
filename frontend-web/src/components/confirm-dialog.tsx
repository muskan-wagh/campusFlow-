"use client";

import type { ReactNode } from "react";
import { Icon } from "./icon";
import { Modal } from "./ui";

/**
 * Reusable confirmation dialog. Use for hard-to-undo actions; it preserves the
 * caller's existing action — confirmation only gates whether it runs.
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  busy = false,
  icon,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "warning" | "primary";
  busy?: boolean;
  icon?: ReactNode;
  children?: ReactNode;
}) {
  const confirmClass = tone === "danger" ? "btn-danger" : "btn-primary";
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </button>
          <button type="button" className={`btn ${confirmClass}`} onClick={onConfirm} disabled={busy}>
            {busy ? "Working…" : confirmLabel}
          </button>
        </>
      }
    >
      <div>
        {icon ?? (
          <span className={`confirm-icon ${tone === "danger" ? "confirm-danger" : "confirm-warning"}`} aria-hidden="true">
            <Icon name={tone === "danger" ? "alert" : "alert"} size={22} />
          </span>
        )}
        {description ? <p className="muted" style={{ fontSize: 13, lineHeight: 1.6 }}>{description}</p> : null}
        {children}
      </div>
    </Modal>
  );
}
