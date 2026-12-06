"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icon";

export type ToastTone = "success" | "error" | "info";
export type ToastInput = { title: string; message?: string; tone?: ToastTone; durationMs?: number };
type ToastItem = ToastInput & { id: string; tone: ToastTone };

type ToastContextValue = { toast: (input: ToastInput) => void };

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_ICON: Record<ToastTone, IconName> = { success: "check", error: "alert", info: "sparkles" };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (input: ToastInput) => {
      const id = `toast-${Date.now()}-${counter.current++}`;
      const tone: ToastTone = input.tone ?? "info";
      setItems((current) => [...current, { ...input, id, tone }]);
      const duration = input.durationMs ?? (tone === "error" ? 6000 : 4000);
      window.setTimeout(() => dismiss(id), duration);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toaster" role="region" aria-label="Notifications" aria-live="polite">
        {items.map((item) => (
          <div key={item.id} className={`toast toast-${item.tone}`} role={item.tone === "error" ? "alert" : "status"}>
            <span className="toast-icon" aria-hidden="true">
              <Icon name={TONE_ICON[item.tone]} size={15} />
            </span>
            <div>
              <p className="toast-title">{item.title}</p>
              {item.message ? <p className="toast-msg">{item.message}</p> : null}
            </div>
            <button type="button" className="toast-close" aria-label="Dismiss" onClick={() => dismiss(item.id)}>
              <Icon name="x" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useToast must be used inside ToastProvider");
  return value;
}
