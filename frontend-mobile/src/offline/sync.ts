import {
  ApiError,
  applyToDrive,
  getMyApplications,
  isNetworkError,
  type ApplicationView,
} from "../api";
import {
  getPendingOperations,
  markCachedDriveApplied,
  markPendingOperationFailed,
  markPendingOperationInSync,
  markPendingOperationSynced,
  resetPendingOperationForRetry,
} from "./db";
import { classifyApplyError, type PendingApplicationRecord } from "./offline-utils";
import { getQueueSummary, saveCachedApplication, saveCachedApplications } from "./service";

export type ApplicationSyncSummary = {
  attempted: number;
  synced: number;
  alreadyApplied: number;
  failed: number;
  retryableFailed: number;
  remaining: number;
  error?: string;
};

function isSyncable(operation: PendingApplicationRecord): boolean {
  if (operation.status === "PENDING" || operation.status === "IN_SYNC") return true;
  return operation.status === "FAILED" && operation.retryable;
}

async function refreshApplicationsCache(userId: string): Promise<void> {
  try {
    const result = await getMyApplications({ limit: 100 });
    await saveCachedApplications(userId, result.items);
  } catch {
    // Refreshing the cache is best-effort; the sync outcome still stands.
  }
}

export async function syncPendingApplications(userId: string): Promise<ApplicationSyncSummary> {
  const summary: ApplicationSyncSummary = {
    attempted: 0,
    synced: 0,
    alreadyApplied: 0,
    failed: 0,
    retryableFailed: 0,
    remaining: 0,
  };

  const operations = (await getPendingOperations(userId)).filter(isSyncable);
  for (const operation of operations) {
    summary.attempted += 1;
    await markPendingOperationInSync(operation.id);
    try {
      const application: ApplicationView = await applyToDrive(
        operation.driveId,
        { coverNote: operation.payload.coverNote },
        operation.idempotencyKey,
      );
      await saveCachedApplication(userId, application);
      await markCachedDriveApplied(userId, operation.driveId, application.applicationId);
      await markPendingOperationSynced(operation.id, "CREATED");
      summary.synced += 1;
    } catch (error) {
      const outcome = classifyApplyError({
        status: error instanceof ApiError ? error.status : undefined,
        code: error instanceof ApiError ? error.code : undefined,
        message: error instanceof Error ? error.message : "Application sync failed.",
      });

      if (outcome.kind === "already-applied") {
        await markPendingOperationSynced(operation.id, "ALREADY_APPLIED", outcome.message);
        await refreshApplicationsCache(userId);
        summary.alreadyApplied += 1;
      } else if (outcome.kind === "retry") {
        await markPendingOperationFailed(operation.id, outcome.message, true);
        summary.failed += 1;
        summary.retryableFailed += 1;
        summary.error = outcome.message;
        if (isNetworkError(error)) {
          // Everything after this will likely fail with the same network error.
          break;
        }
      } else {
        await markPendingOperationFailed(operation.id, outcome.message, false);
        summary.failed += 1;
        summary.error = outcome.message;
      }
    }
  }

  const queue = await getQueueSummary(userId);
  summary.remaining = queue.active;
  return summary;
}

export async function retryPendingApplication(userId: string, operationId: string): Promise<ApplicationSyncSummary> {
  await resetPendingOperationForRetry(operationId);
  return syncPendingApplications(userId);
}
