"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "./ui-errors";

export type AsyncState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
  setData: (value: T | null) => void;
};

/**
 * Small data-loading hook shared by dashboard pages. It keeps the last
 * successful response visible while reloading and ignores stale responses.
 *
 * State is only written from async callbacks (never synchronously inside the
 * effect) to satisfy React's set-state-in-effect rules.
 */
export function useAsyncData<T>(loader: () => Promise<T>, deps: readonly unknown[] = []): AsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => {
    setLoading(true);
    setVersion((value) => value + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    loader()
      .then((response) => {
        if (cancelled) return;
        setData(response);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Unable to load this page."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // The caller owns the dependency list; loader identity is intentionally ignored.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  // Real-time: reload when the backend pushes an entity update over WebSocket.
  useEffect(() => {
    function onRealtime() { reload(); }
    window.addEventListener("campusflow:realtime", onRealtime);
    return () => window.removeEventListener("campusflow:realtime", onRealtime);
  }, [reload]);

  return { data, loading, error, reload, setData };
}
