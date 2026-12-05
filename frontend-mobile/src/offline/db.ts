import * as SQLite from "expo-sqlite";
import type {
  ApplicationView,
  DriveView,
  InterviewView,
  NotificationView,
  OfferView,
  StudentProfile,
} from "../api";
import type {
  PendingApplicationPayload,
  PendingApplicationRecord,
  PendingOperationResolution,
  PendingOperationStatus,
  PendingOperationType,
} from "./offline-utils";

const DATABASE_NAME = "campusflow-offline.db";

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS cached_drives (
      user_id TEXT NOT NULL,
      drive_id TEXT NOT NULL,
      payload TEXT NOT NULL,
      cached_at TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, drive_id)
    );

    CREATE TABLE IF NOT EXISTS cached_applications (
      user_id TEXT NOT NULL,
      application_id TEXT NOT NULL,
      payload TEXT NOT NULL,
      sync_state TEXT NOT NULL DEFAULT 'SYNCED',
      cached_at TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, application_id)
    );

    CREATE TABLE IF NOT EXISTS cached_profile (
      user_id TEXT NOT NULL PRIMARY KEY,
      payload TEXT NOT NULL,
      cached_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cached_notifications (
      user_id TEXT NOT NULL,
      notification_id TEXT NOT NULL,
      payload TEXT NOT NULL,
      cached_at TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, notification_id)
    );

    CREATE TABLE IF NOT EXISTS cached_interviews (
      user_id TEXT NOT NULL,
      round_id TEXT NOT NULL,
      payload TEXT NOT NULL,
      cached_at TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, round_id)
    );

    CREATE TABLE IF NOT EXISTS cached_offers (
      user_id TEXT NOT NULL,
      offer_id TEXT NOT NULL,
      payload TEXT NOT NULL,
      cached_at TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, offer_id)
    );

    CREATE TABLE IF NOT EXISTS pending_operations (
      id TEXT NOT NULL PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      drive_id TEXT NOT NULL,
      payload TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      retryable INTEGER NOT NULL DEFAULT 1,
      resolution TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_pending_operations_user_status
      ON pending_operations (user_id, status, created_at);

    CREATE TABLE IF NOT EXISTS sync_meta (
      user_id TEXT NOT NULL,
      resource TEXT NOT NULL,
      last_synced_at TEXT NOT NULL,
      PRIMARY KEY (user_id, resource)
    );
  `);
}

export async function getOfflineDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = SQLite.openDatabaseAsync(DATABASE_NAME)
      .then(async (db) => {
        await migrate(db);
        return db;
      })
      .catch((error: unknown) => {
        databasePromise = null;
        throw error;
      });
  }
  return databasePromise;
}

type PayloadRow = { payload: string; cached_at: string };

function parsePayload<T>(row: PayloadRow | null): T | null {
  if (!row) return null;
  try {
    return JSON.parse(row.payload) as T;
  } catch {
    return null;
  }
}

type CollectionConfig = {
  table: string;
  idColumn: string;
};

const DRIVES: CollectionConfig = { table: "cached_drives", idColumn: "drive_id" };
const APPLICATIONS: CollectionConfig = { table: "cached_applications", idColumn: "application_id" };
const NOTIFICATIONS: CollectionConfig = { table: "cached_notifications", idColumn: "notification_id" };
const INTERVIEWS: CollectionConfig = { table: "cached_interviews", idColumn: "round_id" };
const OFFERS: CollectionConfig = { table: "cached_offers", idColumn: "offer_id" };

async function replaceCollection<T>(
  config: CollectionConfig,
  userId: string,
  items: T[],
  getId: (item: T) => string,
): Promise<void> {
  const db = await getOfflineDatabase();
  const cachedAt = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync(`DELETE FROM ${config.table} WHERE user_id = ?`, [userId]);
    let position = 0;
    for (const item of items) {
      await db.runAsync(
        `INSERT OR REPLACE INTO ${config.table} (user_id, ${config.idColumn}, payload, cached_at, position) VALUES (?, ?, ?, ?, ?)`,
        [userId, getId(item), JSON.stringify(item), cachedAt, position],
      );
      position += 1;
    }
  });
}

async function readCollection<T>(config: CollectionConfig, userId: string): Promise<{ items: T[]; cachedAt: string | null }> {
  const db = await getOfflineDatabase();
  const rows = await db.getAllAsync<PayloadRow>(
    `SELECT payload, cached_at FROM ${config.table} WHERE user_id = ? ORDER BY position ASC`,
    [userId],
  );
  const items: T[] = [];
  for (const row of rows) {
    const parsed = parsePayload<T>(row);
    if (parsed) items.push(parsed);
  }
  return { items, cachedAt: rows[0]?.cached_at ?? null };
}

// ---------------------------------------------------------------------------
// Drives
// ---------------------------------------------------------------------------

export function replaceCachedDrives(userId: string, drives: DriveView[]): Promise<void> {
  return replaceCollection(DRIVES, userId, drives, (drive) => drive.driveId);
}

export async function readCachedDrives(userId: string): Promise<{ items: DriveView[]; cachedAt: string | null }> {
  return readCollection<DriveView>(DRIVES, userId);
}

export async function readCachedDrive(userId: string, driveId: string): Promise<DriveView | null> {
  const db = await getOfflineDatabase();
  const row = await db.getFirstAsync<PayloadRow>(
    "SELECT payload, cached_at FROM cached_drives WHERE user_id = ? AND drive_id = ?",
    [userId, driveId],
  );
  return parsePayload<DriveView>(row);
}

export async function markCachedDriveApplied(userId: string, driveId: string, applicationId: string): Promise<void> {
  const db = await getOfflineDatabase();
  const row = await db.getFirstAsync<PayloadRow>(
    "SELECT payload, cached_at FROM cached_drives WHERE user_id = ? AND drive_id = ?",
    [userId, driveId],
  );
  const drive = parsePayload<DriveView>(row);
  if (!drive) return;
  const updated: DriveView = { ...drive, hasApplied: true, applicationId };
  await db.runAsync("UPDATE cached_drives SET payload = ?, cached_at = ? WHERE user_id = ? AND drive_id = ?", [
    JSON.stringify(updated),
    new Date().toISOString(),
    userId,
    driveId,
  ]);
}

// ---------------------------------------------------------------------------
// Applications
// ---------------------------------------------------------------------------

export function replaceCachedApplications(userId: string, applications: ApplicationView[]): Promise<void> {
  return replaceCollection(APPLICATIONS, userId, applications, (application) => application.applicationId);
}

export async function readCachedApplications(userId: string): Promise<{ items: ApplicationView[]; cachedAt: string | null }> {
  return readCollection<ApplicationView>(APPLICATIONS, userId);
}

export async function upsertCachedApplication(userId: string, application: ApplicationView): Promise<void> {
  const db = await getOfflineDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO cached_applications
      (user_id, application_id, payload, sync_state, cached_at, position)
      VALUES (?, ?, ?, 'SYNCED', ?, 0)`,
    [userId, application.applicationId, JSON.stringify(application), new Date().toISOString()],
  );
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

export async function setCachedProfile(userId: string, profile: StudentProfile): Promise<void> {
  const db = await getOfflineDatabase();
  await db.runAsync(
    "INSERT OR REPLACE INTO cached_profile (user_id, payload, cached_at) VALUES (?, ?, ?)",
    [userId, JSON.stringify(profile), new Date().toISOString()],
  );
}

export async function readCachedProfile(userId: string): Promise<{ profile: StudentProfile | null; cachedAt: string | null }> {
  const db = await getOfflineDatabase();
  const row = await db.getFirstAsync<PayloadRow>(
    "SELECT payload, cached_at FROM cached_profile WHERE user_id = ?",
    [userId],
  );
  return { profile: parsePayload<StudentProfile>(row), cachedAt: row?.cached_at ?? null };
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export function replaceCachedNotifications(userId: string, notifications: NotificationView[]): Promise<void> {
  return replaceCollection(NOTIFICATIONS, userId, notifications, (notification) => notification.notificationId);
}

export async function readCachedNotifications(userId: string): Promise<{ items: NotificationView[]; cachedAt: string | null }> {
  return readCollection<NotificationView>(NOTIFICATIONS, userId);
}

export async function markCachedNotificationRead(userId: string, notificationId: string, readAt: string): Promise<void> {
  const db = await getOfflineDatabase();
  const row = await db.getFirstAsync<PayloadRow>(
    "SELECT payload, cached_at FROM cached_notifications WHERE user_id = ? AND notification_id = ?",
    [userId, notificationId],
  );
  const notification = parsePayload<NotificationView>(row);
  if (!notification) return;
  await db.runAsync(
    "UPDATE cached_notifications SET payload = ?, cached_at = ? WHERE user_id = ? AND notification_id = ?",
    [JSON.stringify({ ...notification, readAt }), new Date().toISOString(), userId, notificationId],
  );
}

export async function markAllCachedNotificationsRead(userId: string, readAt: string): Promise<void> {
  const { items } = await readCachedNotifications(userId);
  const db = await getOfflineDatabase();
  await db.withTransactionAsync(async () => {
    for (const notification of items) {
      if (notification.readAt) continue;
      await db.runAsync(
        "UPDATE cached_notifications SET payload = ?, cached_at = ? WHERE user_id = ? AND notification_id = ?",
        [JSON.stringify({ ...notification, readAt }), new Date().toISOString(), userId, notification.notificationId],
      );
    }
  });
}

// ---------------------------------------------------------------------------
// Interviews and offers (offline reads for student screens)
// ---------------------------------------------------------------------------

export function replaceCachedInterviews(userId: string, interviews: InterviewView[]): Promise<void> {
  return replaceCollection(INTERVIEWS, userId, interviews, (interview) => interview.roundId);
}

export async function readCachedInterviews(userId: string): Promise<{ items: InterviewView[]; cachedAt: string | null }> {
  return readCollection<InterviewView>(INTERVIEWS, userId);
}

export function replaceCachedOffers(userId: string, offers: OfferView[]): Promise<void> {
  return replaceCollection(OFFERS, userId, offers, (offer) => offer.offerId);
}

export async function readCachedOffers(userId: string): Promise<{ items: OfferView[]; cachedAt: string | null }> {
  return readCollection<OfferView>(OFFERS, userId);
}

// ---------------------------------------------------------------------------
// Pending application operations
// ---------------------------------------------------------------------------

type PendingRow = {
  id: string;
  user_id: string;
  type: string;
  drive_id: string;
  payload: string;
  idempotency_key: string;
  status: string;
  attempts: number;
  last_error: string | null;
  retryable: number;
  resolution: string | null;
  created_at: string;
  updated_at: string;
};

function rowToPendingOperation(row: PendingRow): PendingApplicationRecord {
  let payload: PendingApplicationPayload = { driveTitle: "Placement drive", companyName: "Company" };
  try {
    payload = JSON.parse(row.payload) as PendingApplicationPayload;
  } catch {
    // Keep the fallback snapshot.
  }
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type as PendingOperationType,
    driveId: row.drive_id,
    payload,
    idempotencyKey: row.idempotency_key,
    status: row.status as PendingOperationStatus,
    attempts: row.attempts,
    lastError: row.last_error ?? undefined,
    retryable: row.retryable === 1,
    resolution: (row.resolution as PendingOperationResolution | null) ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function insertPendingApplication(record: PendingApplicationRecord): Promise<PendingApplicationRecord> {
  const db = await getOfflineDatabase();
  await db.runAsync(
    `INSERT OR IGNORE INTO pending_operations
      (id, user_id, type, drive_id, payload, idempotency_key, status, attempts, last_error, retryable, resolution, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      record.id,
      record.userId,
      record.type,
      record.driveId,
      JSON.stringify(record.payload),
      record.idempotencyKey,
      record.status,
      record.attempts,
      record.lastError ?? null,
      record.retryable ? 1 : 0,
      record.resolution ?? null,
      record.createdAt,
      record.updatedAt,
    ],
  );
  const existing = await findPendingByIdempotencyKey(record.idempotencyKey);
  if (!existing) throw new Error("Failed to persist pending application operation");
  return existing;
}

export async function findPendingByIdempotencyKey(idempotencyKey: string): Promise<PendingApplicationRecord | null> {
  const db = await getOfflineDatabase();
  const row = await db.getFirstAsync<PendingRow>(
    "SELECT * FROM pending_operations WHERE idempotency_key = ?",
    [idempotencyKey],
  );
  return row ? rowToPendingOperation(row) : null;
}

export async function findActivePendingApplication(userId: string, driveId: string): Promise<PendingApplicationRecord | null> {
  const db = await getOfflineDatabase();
  const row = await db.getFirstAsync<PendingRow>(
    `SELECT * FROM pending_operations
      WHERE user_id = ? AND drive_id = ? AND type = 'APPLY_TO_DRIVE'
        AND status IN ('PENDING', 'IN_SYNC', 'FAILED')
      ORDER BY created_at DESC LIMIT 1`,
    [userId, driveId],
  );
  return row ? rowToPendingOperation(row) : null;
}

export async function getPendingOperations(userId: string): Promise<PendingApplicationRecord[]> {
  const db = await getOfflineDatabase();
  const rows = await db.getAllAsync<PendingRow>(
    "SELECT * FROM pending_operations WHERE user_id = ? ORDER BY created_at DESC",
    [userId],
  );
  return rows.map(rowToPendingOperation);
}

export async function getPendingOperation(id: string): Promise<PendingApplicationRecord | null> {
  const db = await getOfflineDatabase();
  const row = await db.getFirstAsync<PendingRow>("SELECT * FROM pending_operations WHERE id = ?", [id]);
  return row ? rowToPendingOperation(row) : null;
}

export async function markPendingOperationInSync(id: string): Promise<void> {
  const db = await getOfflineDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    "UPDATE pending_operations SET status = 'IN_SYNC', attempts = attempts + 1, last_error = NULL, updated_at = ? WHERE id = ?",
    [now, id],
  );
}

export async function markPendingOperationSynced(
  id: string,
  resolution: PendingOperationResolution,
  note?: string,
): Promise<void> {
  const db = await getOfflineDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    "UPDATE pending_operations SET status = 'SYNCED', retryable = 0, resolution = ?, last_error = ?, updated_at = ? WHERE id = ?",
    [resolution, note ?? null, now, id],
  );
}

export async function markPendingOperationFailed(
  id: string,
  message: string,
  retryable: boolean,
): Promise<void> {
  const db = await getOfflineDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    "UPDATE pending_operations SET status = 'FAILED', retryable = ?, last_error = ?, updated_at = ? WHERE id = ?",
    [retryable ? 1 : 0, message, now, id],
  );
}

export async function resetPendingOperationForRetry(id: string): Promise<void> {
  const db = await getOfflineDatabase();
  await db.runAsync(
    "UPDATE pending_operations SET status = 'PENDING', retryable = 1, last_error = NULL, updated_at = ? WHERE id = ?",
    [new Date().toISOString(), id],
  );
}

/**
 * If the app was killed mid-sync, operations can be left IN_SYNC. Reset them
 * when the app starts so the queue survives restarts and is retried.
 */
export async function resetInterruptedSyncOperations(userId: string): Promise<number> {
  const db = await getOfflineDatabase();
  const result = await db.runAsync(
    "UPDATE pending_operations SET status = 'PENDING', updated_at = ? WHERE user_id = ? AND status = 'IN_SYNC'",
    [new Date().toISOString(), userId],
  );
  return result.changes ?? 0;
}

// ---------------------------------------------------------------------------
// Sync metadata
// ---------------------------------------------------------------------------

export async function setSyncMeta(userId: string, resource: string, lastSyncedAt: string): Promise<void> {
  const db = await getOfflineDatabase();
  await db.runAsync(
    "INSERT OR REPLACE INTO sync_meta (user_id, resource, last_synced_at) VALUES (?, ?, ?)",
    [userId, resource, lastSyncedAt],
  );
}

export async function getSyncMeta(userId: string): Promise<Record<string, string>> {
  const db = await getOfflineDatabase();
  const rows = await db.getAllAsync<{ resource: string; last_synced_at: string }>(
    "SELECT resource, last_synced_at FROM sync_meta WHERE user_id = ?",
    [userId],
  );
  const meta: Record<string, string> = {};
  for (const row of rows) meta[row.resource] = row.last_synced_at;
  return meta;
}

export async function latestSyncMeta(userId: string): Promise<string | null> {
  const db = await getOfflineDatabase();
  const row = await db.getFirstAsync<{ last_synced_at: string }>(
    "SELECT MAX(last_synced_at) AS last_synced_at FROM sync_meta WHERE user_id = ?",
    [userId],
  );
  return row?.last_synced_at ?? null;
}

// ---------------------------------------------------------------------------
// Sign-out cleanup
// ---------------------------------------------------------------------------

export async function clearAllOfflineData(): Promise<void> {
  const db = await getOfflineDatabase();
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM cached_drives;
      DELETE FROM cached_applications;
      DELETE FROM cached_profile;
      DELETE FROM cached_notifications;
      DELETE FROM cached_interviews;
      DELETE FROM cached_offers;
      DELETE FROM pending_operations;
      DELETE FROM sync_meta;
    `);
  });
}
