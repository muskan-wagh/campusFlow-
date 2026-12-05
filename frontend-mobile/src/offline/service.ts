import type {
  ApplicationView,
  DriveView,
  InterviewView,
  NotificationView,
  OfferView,
  StudentProfile,
} from "../api";
import {
  clearAllOfflineData,
  findActivePendingApplication,
  getPendingOperations,
  getSyncMeta,
  insertPendingApplication,
  latestSyncMeta,
  markAllCachedNotificationsRead,
  markCachedNotificationRead,
  readCachedApplications,
  readCachedDrives,
  readCachedInterviews,
  readCachedNotifications,
  readCachedOffers,
  readCachedProfile,
  replaceCachedApplications,
  replaceCachedDrives,
  replaceCachedInterviews,
  replaceCachedNotifications,
  replaceCachedOffers,
  resetInterruptedSyncOperations,
  setCachedProfile,
  setSyncMeta,
  upsertCachedApplication,
} from "./db";
import {
  createIdempotencyKey,
  pendingApplicationViews,
  summarizePendingOperations,
  type PendingApplicationRecord,
  type PendingApplicationView,
  type QueueSummary,
} from "./offline-utils";

export type CachedReadResult<T> = {
  items: T[];
  cachedAt: string | null;
  available: boolean;
};

export type CachedProfileResult = {
  profile: StudentProfile | null;
  cachedAt: string | null;
  available: boolean;
};

async function safeRead<T>(load: () => Promise<{ items: T[]; cachedAt: string | null }>): Promise<CachedReadResult<T>> {
  try {
    const result = await load();
    return { ...result, available: true };
  } catch {
    return { items: [], cachedAt: null, available: false };
  }
}

async function safeWrite(write: () => Promise<void>): Promise<boolean> {
  try {
    await write();
    return true;
  } catch {
    return false;
  }
}

function nowIso(): string {
  return new Date().toISOString();
}

// ---------------------------------------------------------------------------
// Resource caches
// ---------------------------------------------------------------------------

export async function saveCachedDrives(userId: string, drives: DriveView[]): Promise<boolean> {
  const syncedAt = nowIso();
  return safeWrite(async () => {
    await replaceCachedDrives(userId, drives);
    await setSyncMeta(userId, "drives", syncedAt);
  });
}

export function loadCachedDrives(userId: string): Promise<CachedReadResult<DriveView>> {
  return safeRead(() => readCachedDrives(userId));
}

export async function saveCachedApplications(userId: string, applications: ApplicationView[]): Promise<boolean> {
  const syncedAt = nowIso();
  return safeWrite(async () => {
    await replaceCachedApplications(userId, applications);
    await setSyncMeta(userId, "applications", syncedAt);
  });
}

export function loadCachedApplications(userId: string): Promise<CachedReadResult<ApplicationView>> {
  return safeRead(() => readCachedApplications(userId));
}

export async function saveCachedApplication(userId: string, application: ApplicationView): Promise<boolean> {
  const syncedAt = nowIso();
  return safeWrite(async () => {
    await upsertCachedApplication(userId, application);
    await setSyncMeta(userId, "applications", syncedAt);
  });
}

export async function saveCachedProfile(userId: string, profile: StudentProfile): Promise<boolean> {
  const syncedAt = nowIso();
  return safeWrite(async () => {
    await setCachedProfile(userId, profile);
    await setSyncMeta(userId, "profile", syncedAt);
  });
}

export async function loadCachedProfile(userId: string): Promise<CachedProfileResult> {
  try {
    const result = await readCachedProfile(userId);
    return { ...result, available: true };
  } catch {
    return { profile: null, cachedAt: null, available: false };
  }
}

export async function saveCachedNotifications(userId: string, notifications: NotificationView[]): Promise<boolean> {
  const syncedAt = nowIso();
  return safeWrite(async () => {
    await replaceCachedNotifications(userId, notifications);
    await setSyncMeta(userId, "notifications", syncedAt);
  });
}

export function loadCachedNotifications(userId: string): Promise<CachedReadResult<NotificationView>> {
  return safeRead(() => readCachedNotifications(userId));
}

export async function saveCachedInterviews(userId: string, interviews: InterviewView[]): Promise<boolean> {
  const syncedAt = nowIso();
  return safeWrite(async () => {
    await replaceCachedInterviews(userId, interviews);
    await setSyncMeta(userId, "interviews", syncedAt);
  });
}

export function loadCachedInterviews(userId: string): Promise<CachedReadResult<InterviewView>> {
  return safeRead(() => readCachedInterviews(userId));
}

export async function saveCachedOffers(userId: string, offers: OfferView[]): Promise<boolean> {
  const syncedAt = nowIso();
  return safeWrite(async () => {
    await replaceCachedOffers(userId, offers);
    await setSyncMeta(userId, "offers", syncedAt);
  });
}

export function loadCachedOffers(userId: string): Promise<CachedReadResult<OfferView>> {
  return safeRead(() => readCachedOffers(userId));
}

export async function markNotificationReadInCache(userId: string, notificationId: string): Promise<boolean> {
  return safeWrite(() => markCachedNotificationRead(userId, notificationId, nowIso()));
}

export async function markAllNotificationsReadInCache(userId: string): Promise<boolean> {
  return safeWrite(() => markAllCachedNotificationsRead(userId, nowIso()));
}

export async function readCachedUnreadCount(userId: string): Promise<number> {
  try {
    const { items } = await readCachedNotifications(userId);
    return items.filter((notification) => !notification.readAt).length;
  } catch {
    return 0;
  }
}

// ---------------------------------------------------------------------------
// Queue
// ---------------------------------------------------------------------------

export async function enqueuePendingApplication(input: {
  userId: string;
  drive: DriveView;
  coverNote?: string;
  idempotencyKey?: string;
}): Promise<PendingApplicationRecord> {
  const existing = await findActivePendingApplication(input.userId, input.drive.driveId);
  if (existing) return existing;

  const now = nowIso();
  const record: PendingApplicationRecord = {
    id: createIdempotencyKey(),
    userId: input.userId,
    type: "APPLY_TO_DRIVE",
    driveId: input.drive.driveId,
    payload: {
      coverNote: input.coverNote?.trim() || undefined,
      driveTitle: input.drive.title,
      companyName: input.drive.companyName,
    },
    idempotencyKey: input.idempotencyKey ?? createIdempotencyKey(),
    status: "PENDING",
    attempts: 0,
    retryable: true,
    createdAt: now,
    updatedAt: now,
  };
  return insertPendingApplication(record);
}

export async function listPendingOperations(userId: string): Promise<PendingApplicationRecord[]> {
  try {
    return await getPendingOperations(userId);
  } catch {
    return [];
  }
}

export async function listPendingApplicationViews(userId: string): Promise<PendingApplicationView[]> {
  return pendingApplicationViews(await listPendingOperations(userId));
}

export async function getQueueSummary(userId: string): Promise<QueueSummary> {
  return summarizePendingOperations(await listPendingOperations(userId));
}

export async function recoverInterruptedQueue(userId: string): Promise<void> {
  try {
    await resetInterruptedSyncOperations(userId);
  } catch {
    // The offline store may be unavailable (for example on web).
  }
}

export async function getLastSyncedAt(userId: string): Promise<string | null> {
  try {
    return await latestSyncMeta(userId);
  } catch {
    return null;
  }
}

export async function getResourceSyncMeta(userId: string): Promise<Record<string, string>> {
  try {
    return await getSyncMeta(userId);
  } catch {
    return {};
  }
}

export async function clearOfflineCache(): Promise<void> {
  try {
    await clearAllOfflineData();
  } catch {
    // Sign-out must never be blocked by a cache cleanup failure.
  }
}
