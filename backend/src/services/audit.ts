import { auditByDateGsi2, auditEventKey } from "@campusflow/contracts";
import type { AuditEventView, AuditListQuery, PaginatedResponse } from "@campusflow/contracts";
import type { UserRole } from "@campusflow/contracts";
import type { EntityStore } from "../db/entity-store";
import { queryAll } from "../db/entity-store";
import { newId, nowIso } from "../lib/ids";

interface AuditItem {
  PK: string;
  SK: string;
  GSI1PK?: string;
  GSI1SK?: string;
  GSI2PK: string;
  GSI2SK: string;
  auditId: string;
  entityType: string;
  entityId: string;
  action: string;
  actorUserId: string;
  actorRole: UserRole | "SYSTEM";
  requestId: string;
  occurredAt: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  metadata: Record<string, unknown>;
}

export interface AuditActor {
  userId: string;
  role: UserRole | "SYSTEM";
}

export interface AuditInput {
  entityType: string;
  entityId: string;
  action: string;
  actor: AuditActor;
  requestId: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  metadata?: Record<string, unknown>;
}

function toView(item: AuditItem): AuditEventView {
  return {
    auditId: item.auditId,
    entityType: item.entityType,
    entityId: item.entityId,
    action: item.action,
    actorUserId: item.actorUserId,
    actorRole: item.actorRole,
    requestId: item.requestId,
    occurredAt: item.occurredAt,
    before: item.before ?? null,
    after: item.after ?? null,
    metadata: item.metadata ?? {},
  };
}

export class AuditService {
  constructor(private readonly store: EntityStore) {}

  async record(input: AuditInput): Promise<AuditEventView> {
    const auditId = newId();
    const occurredAt = nowIso();
    const ymd = occurredAt.slice(0, 10);
    const item: AuditItem = {
      ...auditEventKey(input.entityType, input.entityId, occurredAt, auditId),
      ...auditByDateGsi2(ymd, occurredAt, auditId),
      auditId,
      entityType: input.entityType.slice(0, 80),
      entityId: input.entityId.slice(0, 120),
      action: input.action.slice(0, 80),
      actorUserId: input.actor.userId,
      actorRole: input.actor.role,
      requestId: input.requestId,
      occurredAt,
      before: input.before ?? null,
      after: input.after ?? null,
      metadata: input.metadata ?? {},
    };
    await this.store.put(item as unknown as { PK: string; SK: string });
    return toView(item);
  }

  async list(query: AuditListQuery): Promise<PaginatedResponse<AuditEventView>> {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    let items: AuditItem[] = [];

    if (query.entityType) {
      const partition = query.entityId
        ? `AUDIT#${query.entityType}#${query.entityId}`
        : undefined;
      if (partition) {
        items = await queryAll<AuditItem>((opts) =>
          this.store.query<AuditItem>(partition, "TIME#", { ...opts, ascending: false }));
      } else {
        // Entity type without ID: scan recent date partitions (bounded).
        items = await this.recentItems(30);
      }
    } else {
      items = await this.recentItems(30);
    }

    items = items.filter((item) => {
      if (query.entityType && item.entityType !== query.entityType) return false;
      if (query.entityId && item.entityId !== query.entityId) return false;
      if (query.actorUserId && item.actorUserId !== query.actorUserId) return false;
      if (query.action && item.action !== query.action) return false;
      if (query.from && item.occurredAt < query.from) return false;
      if (query.to && item.occurredAt > query.to) return false;
      return true;
    }).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

    let offset = 0;
    if (query.cursor) {
      offset = Number(Buffer.from(query.cursor, "base64url").toString("utf8")) || 0;
    }
    const page = items.slice(offset, offset + limit);
    return {
      items: page.map(toView),
      nextCursor: offset + page.length < items.length
        ? Buffer.from(String(offset + page.length), "utf8").toString("base64url")
        : undefined,
    };
  }

  private async recentItems(days: number): Promise<AuditItem[]> {
    const dates: string[] = [];
    const now = new Date();
    for (let i = 0; i < days; i += 1) {
      const d = new Date(now.getTime() - i * 86400000);
      dates.push(d.toISOString().slice(0, 10));
    }
    const all: AuditItem[] = [];
    for (const date of dates) {
      const items = await queryAll<AuditItem>((opts) =>
        this.store.queryGsi2<AuditItem>(`AUDIT_DATE#${date}`, undefined, { ...opts, ascending: false }));
      all.push(...items);
    }
    return all;
  }
}
