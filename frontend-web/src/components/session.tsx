"use client";

import React, { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { getAccessToken, signOut as clearSession } from "@/lib/auth";
import { ApiError, getMe, type MeResponse } from "@/lib/api";
import { errorMessage } from "@/lib/ui-errors";

type SessionContextValue = {
  me: MeResponse | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
  signOut: () => void;
};

const SessionContext = React.createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const refresh = useCallback(() => {
    setLoading(true);
    setVersion((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!getAccessToken()) {
      router.replace("/login");
      return;
    }
    let cancelled = false;
    getMe()
      .then((response) => {
        if (cancelled) return;
        setMe(response);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          clearSession();
          router.replace("/login");
          return;
        }
        setError(errorMessage(err, "Unable to load your session."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [router, version]);

  useEffect(() => {
    function onUnauthorized() {
      router.replace("/login");
    }
    window.addEventListener("campusflow:unauthorized", onUnauthorized);
    return () => window.removeEventListener("campusflow:unauthorized", onUnauthorized);
  }, [router]);

  const signOut = useCallback(() => {
    clearSession();
    setMe(null);
    router.replace("/login");
  }, [router]);

  const value = useMemo(
    () => ({ me, loading, error, refresh, signOut }),
    [me, loading, error, refresh, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const value = React.useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
