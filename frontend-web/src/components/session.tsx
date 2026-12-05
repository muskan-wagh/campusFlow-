"use client";

import React, { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import posthog from "posthog-js";
import { getAccessToken, signOut as clearSession } from "@/lib/auth";
import { ApiError, getMe, type MeResponse } from "@/lib/api";
import { errorMessage } from "@/lib/ui-errors";

type SessionContextValue = {
  me: MeResponse | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  signOut: () => void;
};

const SessionContext = React.createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!getAccessToken()) {
      setLoading(false);
      router.replace("/login");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await getMe();
      const userId = response.user.userId.trim();
      if (userId) {
        posthog.identify(userId, {
          email: response.user.email,
          name: response.user.name,
          role: response.user.role,
        });
      }
      setMe(response);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession();
        posthog.reset();
        router.replace("/login");
        return;
      }
      setError(errorMessage(err, "Unable to load your session."));
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    function onUnauthorized() {
      posthog.reset();
      setMe(null);
      router.replace("/login");
    }
    window.addEventListener("campusflow:unauthorized", onUnauthorized);
    return () => window.removeEventListener("campusflow:unauthorized", onUnauthorized);
  }, [router]);

  const signOut = useCallback(() => {
    clearSession();
    posthog.reset();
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
