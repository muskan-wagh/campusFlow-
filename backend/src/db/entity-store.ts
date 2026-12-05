import { DeleteCommand, GetCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { conflict } from "../lib/errors";

export interface StoredItem {
  PK: string;
  SK: string;
  GSI1PK?: string;
  GSI1SK?: string;
  GSI2PK?: string;
  GSI2SK?: string;
  [key: string]: unknown;
}

export interface PageOptions {
  limit?: number;
  cursor?: string;
  ascending?: boolean;
}

export interface StorePage<T> {
  items: T[];
  nextCursor?: string;
}

export interface EntityStore {
  get<T = StoredItem>(pk: string, sk: string): Promise<T | null>;
  put(item: StoredItem, opts?: { ifNotExists?: boolean }): Promise<void>;
  delete(pk: string, sk: string): Promise<void>;
  query<T = StoredItem>(pk: string, skPrefix?: string, opts?: PageOptions): Promise<StorePage<T>>;
  queryGsi1<T = StoredItem>(gsi1pk: string, skPrefix?: string, opts?: PageOptions): Promise<StorePage<T>>;
  queryGsi2<T = StoredItem>(gsi2pk: string, skPrefix?: string, opts?: PageOptions): Promise<StorePage<T>>;
}

function encodeCursor(value: unknown): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

function decodeCursor(cursor: string): unknown {
  try {
    return JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    return undefined;
  }
}

export class DynamoDbEntityStore implements EntityStore {
  constructor(private readonly doc: DynamoDBDocumentClient, private readonly tableName: string) {}

  async get<T = StoredItem>(pk: string, sk: string): Promise<T | null> {
    const res = await this.doc.send(new GetCommand({ TableName: this.tableName, Key: { PK: pk, SK: sk } }));
    return (res.Item as T | undefined) ?? null;
  }

  async put(item: StoredItem, opts?: { ifNotExists?: boolean }): Promise<void> {
    try {
      await this.doc.send(new PutCommand({
        TableName: this.tableName,
        Item: item,
        ...(opts?.ifNotExists
          ? { ConditionExpression: "attribute_not_exists(PK) AND attribute_not_exists(SK)" }
          : {}),
      }));
    } catch (err: unknown) {
      if (opts?.ifNotExists && isConditionalFailure(err)) {
        throw conflict("Resource already exists");
      }
      throw err;
    }
  }

  async delete(pk: string, sk: string): Promise<void> {
    await this.doc.send(new DeleteCommand({ TableName: this.tableName, Key: { PK: pk, SK: sk } }));
  }

  async query<T = StoredItem>(pk: string, skPrefix?: string, opts?: PageOptions): Promise<StorePage<T>> {
    const values: Record<string, unknown> = { ":pk": pk };
    let keyCondition = "PK = :pk";
    if (skPrefix) {
      values[":sk"] = skPrefix;
      keyCondition += " AND begins_with(SK, :sk)";
    }
    const res = await this.doc.send(new QueryCommand({
      TableName: this.tableName,
      KeyConditionExpression: keyCondition,
      ExpressionAttributeValues: values,
      Limit: opts?.limit ?? 100,
      ExclusiveStartKey: opts?.cursor ? (decodeCursor(opts.cursor) as Record<string, unknown>) : undefined,
      ScanIndexForward: opts?.ascending ?? true,
    }));
    return {
      items: (res.Items ?? []) as T[],
      nextCursor: res.LastEvaluatedKey ? encodeCursor(res.LastEvaluatedKey) : undefined,
    };
  }

  async queryGsi1<T = StoredItem>(gsi1pk: string, skPrefix?: string, opts?: PageOptions): Promise<StorePage<T>> {
    return this.queryIndex<T>("GSI1", "GSI1PK", "GSI1SK", gsi1pk, skPrefix, opts);
  }

  async queryGsi2<T = StoredItem>(gsi2pk: string, skPrefix?: string, opts?: PageOptions): Promise<StorePage<T>> {
    return this.queryIndex<T>("GSI2", "GSI2PK", "GSI2SK", gsi2pk, skPrefix, opts);
  }

  private async queryIndex<T>(
    indexName: string,
    pkName: string,
    skName: string,
    pkValue: string,
    skPrefix: string | undefined,
    opts?: PageOptions,
  ): Promise<StorePage<T>> {
    const values: Record<string, unknown> = { ":pk": pkValue };
    let keyCondition = `${pkName} = :pk`;
    if (skPrefix) {
      values[":sk"] = skPrefix;
      keyCondition += ` AND begins_with(${skName}, :sk)`;
    }
    const res = await this.doc.send(new QueryCommand({
      TableName: this.tableName,
      IndexName: indexName,
      KeyConditionExpression: keyCondition,
      ExpressionAttributeValues: values,
      Limit: opts?.limit ?? 100,
      ExclusiveStartKey: opts?.cursor ? (decodeCursor(opts.cursor) as Record<string, unknown>) : undefined,
      ScanIndexForward: opts?.ascending ?? true,
    }));
    return {
      items: (res.Items ?? []) as T[],
      nextCursor: res.LastEvaluatedKey ? encodeCursor(res.LastEvaluatedKey) : undefined,
    };
  }
}

function isConditionalFailure(err: unknown): boolean {
  return typeof err === "object" && err !== null && "name" in err &&
    (err as { name?: string }).name === "ConditionalCheckFailedException";
}

export class InMemoryEntityStore implements EntityStore {
  private readonly items = new Map<string, StoredItem>();

  private key(pk: string, sk: string): string {
    return `${pk}\u0000${sk}`;
  }

  async get<T = StoredItem>(pk: string, sk: string): Promise<T | null> {
    const item = this.items.get(this.key(pk, sk));
    return item ? (structuredClone(item) as T) : null;
  }

  async put(item: StoredItem, opts?: { ifNotExists?: boolean }): Promise<void> {
    const key = this.key(item.PK, item.SK);
    if (opts?.ifNotExists && this.items.has(key)) throw conflict("Resource already exists");
    this.items.set(key, structuredClone(item));
  }

  async delete(pk: string, sk: string): Promise<void> {
    this.items.delete(this.key(pk, sk));
  }

  async query<T = StoredItem>(pk: string, skPrefix?: string, opts?: PageOptions): Promise<StorePage<T>> {
    return this.page(
      Array.from(this.items.values()).filter((item) => item.PK === pk && (!skPrefix || item.SK.startsWith(skPrefix))),
      opts,
    );
  }

  async queryGsi1<T = StoredItem>(gsi1pk: string, skPrefix?: string, opts?: PageOptions): Promise<StorePage<T>> {
    return this.gsiPage("GSI1PK", "GSI1SK", gsi1pk, skPrefix, opts);
  }

  async queryGsi2<T = StoredItem>(gsi2pk: string, skPrefix?: string, opts?: PageOptions): Promise<StorePage<T>> {
    return this.gsiPage("GSI2PK", "GSI2SK", gsi2pk, skPrefix, opts);
  }

  private gsiPage<T>(pkField: string, skField: string, pk: string, skPrefix: string | undefined, opts?: PageOptions): StorePage<T> {
    return this.page(
      Array.from(this.items.values()).filter((item) =>
        item[pkField] === pk && (!skPrefix || String(item[skField] ?? "").startsWith(skPrefix))
      ),
      { ...opts, gsiSk: skField },
    );
  }

  private page<T>(matching: StoredItem[], opts?: PageOptions & { gsiSk?: string }): StorePage<T> {
    const skField = opts?.gsiSk ?? "SK";
    const sorted = matching.sort((a, b) => String(a[skField]).localeCompare(String(b[skField])));
    if (opts?.ascending === false) sorted.reverse();
    const offset = opts?.cursor ? Number(Buffer.from(opts.cursor, "base64url").toString("utf8")) : 0;
    const limit = opts?.limit ?? 100;
    const items = sorted.slice(offset, offset + limit);
    const nextOffset = offset + items.length;
    return {
      items: structuredClone(items) as T[],
      nextCursor: nextOffset < sorted.length ? Buffer.from(String(nextOffset), "utf8").toString("base64url") : undefined,
    };
  }
}

export async function queryAll<T = StoredItem>(
  loader: (opts: { limit: number; cursor?: string }) => Promise<StorePage<T>>,
  maxItems = 5000,
): Promise<T[]> {
  const all: T[] = [];
  let cursor: string | undefined;
  do {
    const page = await loader({ limit: 100, cursor });
    all.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor && all.length < maxItems);
  return all.slice(0, maxItems);
}
