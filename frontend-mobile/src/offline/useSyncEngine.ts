import { useCallback, useEffect, useRef, useState } from "react";
import { resetPendingOperationForRetry } from "./db";
import { syncPendingApplications, type ApplicationSyncSummary } from "./sync";
import { recoverInterruptedQueue } from "./service";

export type SyncEngineState = {
  syncing: boolean;
  lastResult: ApplicationSyncSummary | null;
  error: string | null;
  syncNow: () => Promise<ApplicationSyncSummary | null>;
  retryOperation: (operationId: string) => Promise<ApplicationSyncSummary | null>;
};

export function useSyncEngine(
  userId: string | null,
  online: boolean,
  onSynced?: (result: ApplicationSyncSummary) => void,
): SyncEngineState {
  const [syncing, setSyncing] = useState(false);
  const [lastResult, setLastResult] = useState<ApplicationSyncSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const runningRef = useRef(false);
  const syncedCallbackRef = useRef(onSynced);
  syncedCallbackRef.current = onSynced;

  const run = useCallback(async (): Promise<ApplicationSyncSummary | null> => {
    if (!userId || runningRef.current) return null;
    runningRef.current = true;
    setSyncing(true);
    setError(null);
    try {
      const result = await syncPendingApplications(userId);
      setLastResult(result);
      if (result.error) setError(result.error);
      if (result.attempted > 0) syncedCallbackRef.current?.(result);
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Application sync failed.");
      return null;
    } finally {
      runningRef.current = false;
      setSyncing(false);
    }
  }, [userId]);

  const retryOperation = useCallback(
    async (operationId: string): Promise<ApplicationSyncSummary | null> => {
      if (!userId) return null;
      try {
        await resetPendingOperationForRetry(operationId);
      } catch {
        // syncNow will still surface any store errors.
      }
      return run();
    },
    [run, userId],
  );

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void (async () => {
      await recoverInterruptedQueue(userId);
      if (!cancelled && online) await run();
    })();
    return () => {
      cancelled = true;
    };
    // Recover once per signed-in user; connectivity itself is handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    if (!userId || !online) return;
    void run();
  }, [userId, online, run]);

  return { syncing, lastResult, error, syncNow: run, retryOperation };
}
