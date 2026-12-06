import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
} from "@aws-sdk/lib-dynamodb";
import {
  ApiGatewayManagementApiClient,
  PostToConnectionCommand,
} from "@aws-sdk/client-apigatewaymanagementapi";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import {
  notificationKey,
  notificationUnreadGsi1,
  websocketConnectionKey,
} from "@campusflow/contracts";
import type { NotificationListQuery, NotificationView, RealtimeEvent } from "@campusflow/contracts";
import type { AppConfig } from "../lib/config";
import { emailTemplateFor } from "./email-templates";
import { logger } from "../lib/logger";
import { newId, nowIso } from "../lib/ids";
import type { EntityStore } from "../db/entity-store";
import { queryAll } from "../db/entity-store";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

export interface NotificationInput {
  type: string;
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  emailSubject?: string;
}

export interface NotificationRecipient {
  userId: string;
  email?: string;
  name?: string;
}

interface NotificationItem {
  PK: string;
  SK: string;
  GSI1PK?: string;
  GSI1SK?: string;
  notificationId: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  readAt?: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

function toView(item: NotificationItem): NotificationView {
  return {
    notificationId: item.notificationId,
    type: item.type,
    title: item.title,
    message: item.message,
    readAt: item.readAt,
    entityType: item.entityType,
    entityId: item.entityId,
    createdAt: item.createdAt,
  };
}

export class NotificationService {
  constructor(
    private readonly store: EntityStore,
    private readonly email: EmailService,
    private readonly realtime: RealtimePublisher,
    private readonly config: AppConfig,
  ) {}

  async notify(recipient: NotificationRecipient, input: NotificationInput): Promise<NotificationView> {
    const notificationId = newId();
    const createdAt = nowIso();
    const key = notificationKey(recipient.userId, createdAt, notificationId);
    const gsi = notificationUnreadGsi1(recipient.userId, createdAt, notificationId);
    const item: NotificationItem = {
      ...key,
      ...gsi,
      notificationId,
      userId: recipient.userId,
      type: input.type,
      title: input.title.slice(0, 120),
      message: input.message.slice(0, 500),
      entityType: input.entityType,
      entityId: input.entityId,
      metadata: input.metadata,
      createdAt,
      updatedAt: createdAt,
    };
    await this.store.put(item as unknown as { PK: string; SK: string });

    const event: RealtimeEvent = {
      type: "notification",
      entityType: input.entityType,
      entityId: input.entityId,
      title: input.title,
      message: input.message,
      occurredAt: createdAt,
    };
    // Real-time delivery is best-effort: a websocket failure must not undo the
    // persisted notification or fail the originating operation.
    try {
      await this.realtime.publish(recipient.userId, event);
    } catch (err) {
      logger.warn("notification.realtime.failed", {
        userId: recipient.userId,
        errorMessage: err instanceof Error ? err.message : String(err),
      });
    }

    if (this.config.emailEnabled && recipient.email && this.config.sesFromEmail) {
      try {
        const template = emailTemplateFor(
          { type: input.type, title: input.title, message: input.message, metadata: input.metadata },
          { recipientName: recipient.name, appUrl: this.config.appBaseUrl },
        );
        await this.email.send({
          to: recipient.email,
          subject: input.emailSubject ?? template.subject,
          text: template.text,
        });
      } catch (err) {
        logger.warn("notification.email.failed", {
          userId: recipient.userId,
          errorMessage: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return toView(item);
  }

  async list(userId: string, query: NotificationListQuery): Promise<{ items: NotificationView[]; nextCursor?: string }> {
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const cursor = query.cursor;
    const offset = cursor ? Number(Buffer.from(cursor, "base64url").toString("utf8")) || 0 : 0;

    if (query.unreadOnly) {
      const items = await queryAll<NotificationItem>((opts) =>
        this.store.queryGsi1<NotificationItem>(
          `USER#${userId}#NOTIF_UNREAD`,
          undefined,
          { ...opts, ascending: false },
        ));
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const page = items.slice(offset, offset + limit);
      return {
        items: page.map(toView),
        nextCursor: offset + page.length < items.length
          ? Buffer.from(String(offset + page.length), "utf8").toString("base64url")
          : undefined,
      };
    }

    const items = await queryAll<NotificationItem>((opts) =>
      this.store.query<NotificationItem>(`USER#${userId}`, "NOTIF#", { ...opts, ascending: false }));
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const page = items.slice(offset, offset + limit);
    return {
      items: page.map(toView),
      nextCursor: offset + page.length < items.length
        ? Buffer.from(String(offset + page.length), "utf8").toString("base64url")
        : undefined,
    };
  }

  async markRead(userId: string, ids: string[]): Promise<number> {
    let count = 0;
    const requested = new Set(ids);
    const items = await queryAll<NotificationItem>((opts) =>
      this.store.query<NotificationItem>(`USER#${userId}`, "NOTIF#", opts));
    for (const item of items) {
      if (!requested.has(item.notificationId) || item.readAt) continue;
      const readAt = nowIso();
      const updated: NotificationItem = { ...item, readAt, updatedAt: readAt };
      delete updated.GSI1PK;
      delete updated.GSI1SK;
      await this.store.put(updated as unknown as { PK: string; SK: string });
      count += 1;
    }
    return count;
  }

  async markAllRead(userId: string): Promise<number> {
    const items = await queryAll<NotificationItem>((opts) =>
      this.store.query<NotificationItem>(`USER#${userId}`, "NOTIF#", opts));
    let count = 0;
    for (const item of items) {
      if (item.readAt) continue;
      const readAt = nowIso();
      const updated: NotificationItem = { ...item, readAt, updatedAt: readAt };
      delete updated.GSI1PK;
      delete updated.GSI1SK;
      await this.store.put(updated as unknown as { PK: string; SK: string });
      count += 1;
    }
    return count;
  }

  async unreadCount(userId: string): Promise<number> {
    const items = await queryAll<NotificationItem>((opts) =>
      this.store.queryGsi1<NotificationItem>(`USER#${userId}#NOTIF_UNREAD`, undefined, opts));
    return items.filter((n) => !n.readAt).length;
  }
}

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface EmailService {
  send(message: EmailMessage): Promise<void>;
}

export class LogEmailService implements EmailService {
  async send(message: EmailMessage): Promise<void> {
    // Email delivery is disabled by default (zero-cost mode). Never log the raw
    // recipient address; mask it so logs stay useful without storing PII.
    const masked = message.to.replace(/^(.)[^@]*(@.*)$/, "$1***$2");
    logger.info("email.disabled", { to: masked, subject: message.subject });
  }
}

/** Minimal SES sender surface so tests can capture commands without AWS calls. */
export interface SesEmailSender {
  send(command: SendEmailCommand): Promise<unknown>;
}

export class SesEmailService implements EmailService {
  private client: SesEmailSender | null;
  constructor(
    private readonly region: string,
    private readonly from: string,
    sender?: SesEmailSender,
  ) {
    if (!from) throw new Error("SES_FROM_EMAIL is required when SES email is enabled");
    this.client = sender ?? null;
  }
  async send(message: EmailMessage): Promise<void> {
    this.client ??= new SESv2Client({ region: this.region });
    await this.client.send(new SendEmailCommand({
      FromEmailAddress: this.from,
      Destination: { ToAddresses: [message.to] },
      Content: {
        Simple: {
          Subject: { Data: message.subject.slice(0, 200), Charset: "UTF-8" },
          Body: { Text: { Data: message.text.slice(0, 5000), Charset: "UTF-8" } },
        },
      },
    }));
  }
}

export function createEmailService(config: AppConfig): EmailService {
  if (config.emailEnabled && config.sesFromEmail) {
    return new SesEmailService(config.sesRegion, config.sesFromEmail);
  }
  return new LogEmailService();
}

export interface RealtimePublisher {
  publish(userId: string, event: RealtimeEvent): Promise<void>;
}

export class NoopRealtimePublisher implements RealtimePublisher {
  async publish(): Promise<void> {}
}

export class ApiGatewayRealtimePublisher implements RealtimePublisher {
  private client: ApiGatewayManagementApiClient | null = null;
  constructor(
    private readonly doc: DynamoDBDocumentClient,
    private readonly tableName: string,
    private readonly endpoint: string,
  ) {}

  async publish(userId: string, event: RealtimeEvent): Promise<void> {
    if (!this.endpoint) return;
    this.client ??= new ApiGatewayManagementApiClient({ endpoint: this.endpoint });
    const result = await this.doc.send(new QueryCommand({
      TableName: this.tableName,
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
      ExpressionAttributeValues: { ":pk": `WS#USER#${userId}`, ":sk": "CONN#" },
      Limit: 50,
    }));
    const connections = result.Items ?? [];
    await Promise.all(connections.map(async (connection) => {
      try {
        await this.client!.send(new PostToConnectionCommand({
          ConnectionId: String(connection.connectionId),
          Data: Buffer.from(JSON.stringify(event)),
        }));
      } catch {
        logger.warn("realtime.post.failed", { userId, connectionId: connection.connectionId });
        const key = websocketConnectionKey(userId, String(connection.connectionId));
        await this.doc.send(new DeleteCommand({
          TableName: this.tableName,
          Key: { PK: key.PK, SK: key.SK },
        })).catch(() => undefined);
      }
    }));
  }
}

export class InMemoryRealtimePublisher implements RealtimePublisher {
  private readonly listeners = new Map<string, Array<(event: RealtimeEvent) => void>>();
  async publish(userId: string, event: RealtimeEvent): Promise<void> {
    for (const listener of this.listeners.get(userId) ?? []) listener(event);
  }
  subscribe(userId: string, listener: (event: RealtimeEvent) => void): () => void {
    const list = this.listeners.get(userId) ?? [];
    list.push(listener);
    this.listeners.set(userId, list);
    return () => {
      this.listeners.set(userId, (this.listeners.get(userId) ?? []).filter((l) => l !== listener));
    };
  }
}

export async function getNotificationById(
  doc: DynamoDBDocumentClient,
  tableName: string,
  userId: string,
  createdAt: string,
  notificationId: string,
): Promise<NotificationItem | null> {
  const key = notificationKey(userId, createdAt, notificationId);
  const res = await doc.send(new GetCommand({ TableName: tableName, Key: key }));
  return (res.Item as NotificationItem | undefined) ?? null;
}

export async function createConnection(
  doc: DynamoDBDocumentClient,
  tableName: string,
  userId: string,
  connectionId: string,
): Promise<void> {
  const now = nowIso();
  await doc.send(new PutCommand({
    TableName: tableName,
    Item: {
      ...websocketConnectionKey(userId, connectionId),
      entityType: "WEBSOCKET_CONNECTION",
      connectionId,
      userId,
      connectedAt: now,
      lastSeenAt: now,
      ttl: Math.floor(Date.now() / 1000) + 24 * 60 * 60,
    },
  }));
}
