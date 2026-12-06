"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Icon } from "./icon";

export type Theme = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

const STORAGE_KEY = "campusflow.theme";

type ThemeContextValue = {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function systemTheme(): ResolvedTheme {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function resolve(theme: Theme): ResolvedTheme {
  return theme === "system" ? systemTheme() : theme;
}

function applyTheme(resolved: ResolvedTheme) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", resolved);
}

/** Inline script run before paint to avoid a flash of the wrong theme. */
export const themeBootScript = `(function(){try{var k="${STORAGE_KEY}";var t=localStorage.getItem(k)||"system";var r=t==="dark"||t==="light"?t:(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.setAttribute("data-theme",r);}catch(e){document.documentElement.setAttribute("data-theme","light");}})();`;

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("system");
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>("light");

  // Read persisted choice after mount (SSR-safe). State writes happen inside a
  // microtask callback, never synchronously in the effect body.
  useEffect(() => {
    let stored: Theme = "system";
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw === "light" || raw === "dark" || raw === "system") stored = raw;
    } catch {
      stored = "system";
    }
    const resolved = resolve(stored);
    applyTheme(resolved);
    queueMicrotask(() => {
      setThemeState(stored);
      setResolvedTheme(resolved);
    });
  }, []);

  // Follow OS changes while in "system" mode.
  useEffect(() => {
    if (theme !== "system" || !window.matchMedia) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    function onChange() {
      const resolved = resolve("system");
      setResolvedTheme(resolved);
      applyTheme(resolved);
    }
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    const resolved = resolve(next);
    setResolvedTheme(resolved);
    applyTheme(resolved);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Persistence is best-effort; theme still applies for this session.
    }
  }, []);

  const value = useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme must be used inside ThemeProvider");
  return value;
}

/** Compact cycling toggle: light → dark → system. */
export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme();

  function cycle() {
    const order: Theme[] = ["light", "dark", "system"];
    const index = order.indexOf(theme);
    setTheme(order[(index + 1) % order.length]);
  }

  const iconName = theme === "system" ? "monitor" : resolvedTheme === "dark" ? "moon" : "sun";
  const label =
    theme === "system"
      ? `Theme: system (${resolvedTheme}). Switch to light.`
      : theme === "dark"
        ? "Theme: dark. Switch to system."
        : "Theme: light. Switch to dark.";

  return (
    <button type="button" className="icon-button" onClick={cycle} aria-label={label} title={label}>
      <Icon name={iconName} size={18} />
    </button>
  );
}
