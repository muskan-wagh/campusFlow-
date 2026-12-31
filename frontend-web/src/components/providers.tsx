"use client";

import type { ReactNode } from "react";
import { ThemeProvider } from "./theme";
import { ToastProvider } from "./toast";

/** Client providers mounted only where theme switching / toasts are used. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>{children}</ToastProvider>
    </ThemeProvider>
  );
}
