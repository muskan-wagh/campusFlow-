import { createHash } from "node:crypto";
import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import type { UserRole } from "@campusflow/contracts";
import {
  studentProfileKey,
  userCognitoLookupGsi2,
  userEmailLookupGsi1,
  userProfileKey,
} from "@campusflow/contracts";
import type { RequestUser } from "../auth/context";

export interface UserRecord extends RequestUser {
  createdAt: string;
  updatedAt: string;
}

export interface StudentProfileRecord {
  userId: string;
  completionPercentage: number;
  resumeUploaded: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUserInput {
  cognitoSub: string;
  email: string;
  role: UserRole;
  name?: string;
}

export interface UserRepository {
  getByCognitoSub(cognitoSub: string): Promise<UserRecord | null>;
  getById(userId: string): Promise<UserRecord | null>;
  createUserIfMissing(input: CreateUserInput): Promise<UserRecord>;
  getStudentProfile(userId: string): Promise<StudentProfileRecord | null>;
  updateUserBasics(userId: string, patch: { name?: string; phone?: string }): Promise<UserRecord>;
  /** Admin-only role/status mutation. Never called from user-controlled flows. */
  updateUserAdmin(
    userId: string,
    patch: { role?: UserRole; status?: "ACTIVE" | "INACTIVE" },
  ): Promise<UserRecord>;
  listUsers(role?: UserRole): Promise<UserRecord[]>;
}

export class DynamoDbUserRepository implements UserRepository {
  constructor(
    private readonly doc: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  async getByCognitoSub(cognitoSub: string): Promise<UserRecord | null> {
    const lookup = userCognitoLookupGsi2(cognitoSub);
    const result = await this.doc.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: "GSI2",
        KeyConditionExpression: "GSI2PK = :pk AND GSI2SK = :sk",
        ExpressionAttributeValues: {
          ":pk": lookup.GSI2PK,
          ":sk": lookup.GSI2SK,
        },
        Limit: 1,
      }),
    );
    const item = result.Items?.[0];
    return item ? toUserRecord(item) : null;
  }

  async getById(userId: string): Promise<UserRecord | null> {
    const key = userProfileKey(userId);
    const result = await this.doc.send(new GetCommand({ TableName: this.tableName, Key: key }));
    return result.Item ? toUserRecord(result.Item) : null;
  }

  async createUserIfMissing(input: CreateUserInput): Promise<UserRecord> {
    const existing = await this.getByCognitoSub(input.cognitoSub);
    if (existing) return existing;

    const now = new Date().toISOString();
    // Deterministic ID prevents duplicate user records for the same Cognito subject.
    const userId = createHash("sha256").update(input.cognitoSub).digest("hex").slice(0, 32);
    const key = userProfileKey(userId);
    const gsi1 = userEmailLookupGsi1(input.email);
    const gsi2 = userCognitoLookupGsi2(input.cognitoSub);

    const item: Record<string, unknown> = {
      ...key,
      ...gsi1,
      ...gsi2,
      entityType: "USER",
      userId,
      cognitoSub: input.cognitoSub,
      email: input.email.toLowerCase(),
      role: input.role,
      status: "ACTIVE",
      name: input.name ?? "",
      createdAt: now,
      updatedAt: now,
    };

    try {
      await this.doc.send(
        new PutCommand({
          TableName: this.tableName,
          Item: item,
          ConditionExpression: "attribute_not_exists(PK) AND attribute_not_exists(SK)",
        }),
      );
    } catch (err: unknown) {
      // Race: another request created it first.
      if (isConditionalCheckFailed(err)) {
        const raced = await this.getByCognitoSub(input.cognitoSub);
        if (raced) return raced;
      }
      throw err;
    }

    if (input.role === "STUDENT") {
      const spKey = studentProfileKey(userId);
      const sp: Record<string, unknown> = {
        ...spKey,
        entityType: "STUDENT_PROFILE",
        userId,
        completionPercentage: 0,
        resumeUploaded: false,
        createdAt: now,
        updatedAt: now,
      };
      try {
        await this.doc.send(
          new PutCommand({
            TableName: this.tableName,
            Item: sp,
            ConditionExpression: "attribute_not_exists(PK) AND attribute_not_exists(SK)",
          }),
        );
      } catch (err: unknown) {
        if (!isConditionalCheckFailed(err)) throw err;
      }
    }

    try {
      await this.doc.send(new PutCommand({
        TableName: this.tableName,
        Item: {
          PK: "DIRECTORY#USERS",
          SK: `USER#${input.role}#${now}#${userId}`,
          entityType: "USER_DIRECTORY",
          userId,
          role: input.role,
          email: input.email.toLowerCase(),
          name: input.name ?? "",
          status: "ACTIVE",
          createdAt: now,
          updatedAt: now,
        },
        ConditionExpression: "attribute_not_exists(PK) AND attribute_not_exists(SK)",
      }));
    } catch (err: unknown) {
      if (!isConditionalCheckFailed(err)) throw err;
    }

    return toUserRecord(item);
  }

  async getStudentProfile(userId: string): Promise<StudentProfileRecord | null> {
    const key = studentProfileKey(userId);
    const result = await this.doc.send(new GetCommand({ TableName: this.tableName, Key: key }));
    if (!result.Item) return null;
    const item = result.Item as Record<string, unknown>;
    return {
      userId: String(item.userId ?? userId),
      completionPercentage: Number(item.completionPercentage ?? 0),
      resumeUploaded: Boolean(item.resumeUploaded),
      createdAt: String(item.createdAt ?? ""),
      updatedAt: String(item.updatedAt ?? ""),
    };
  }

  async listUsers(role?: UserRole): Promise<UserRecord[]> {
    const prefix = role ? `USER#${role}#` : "USER#";
    const users: UserRecord[] = [];
    let cursor: Record<string, unknown> | undefined;
    do {
      const result = await this.doc.send(new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
        ExpressionAttributeValues: { ":pk": "DIRECTORY#USERS", ":sk": prefix },
        Limit: 100,
        ExclusiveStartKey: cursor,
      }));
      for (const item of result.Items ?? []) {
        const user = await this.getById(String(item.userId));
        // Directory entries may be stale after an admin role change; always
        // trust the canonical user record and de-duplicate by userId.
        if (user && (!role || user.role === role) && !users.some((u) => u.userId === user.userId)) users.push(user);
      }
      cursor = result.LastEvaluatedKey;
    } while (cursor && users.length < 2000);
    return users;
  }

  async updateUserBasics(userId: string, patch: { name?: string; phone?: string }): Promise<UserRecord> {
    const key = userProfileKey(userId);
    const now = new Date().toISOString();
    const names: Record<string, string> = { "#updatedAt": "updatedAt" };
    const values: Record<string, unknown> = { ":updatedAt": now };
    const sets: string[] = ["#updatedAt = :updatedAt"];

    if (patch.name !== undefined) {
      names["#name"] = "name";
      values[":name"] = patch.name;
      sets.push("#name = :name");
    }
    if (patch.phone !== undefined) {
      names["#phone"] = "phone";
      values[":phone"] = patch.phone;
      sets.push("#phone = :phone");
    }

    const result = await this.doc.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: key,
        UpdateExpression: `SET ${sets.join(", ")}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
        ConditionExpression: "attribute_exists(PK) AND attribute_exists(SK)",
        ReturnValues: "ALL_NEW",
      }),
    );

    if (!result.Attributes) {
      throw new Error("User update returned no attributes");
    }
    return toUserRecord(result.Attributes as Record<string, unknown>);
  }

  async updateUserAdmin(
    userId: string,
    patch: { role?: UserRole; status?: "ACTIVE" | "INACTIVE" },
  ): Promise<UserRecord> {
    const key = userProfileKey(userId);
    const now = new Date().toISOString();
    const names: Record<string, string> = { "#updatedAt": "updatedAt" };
    const values: Record<string, unknown> = { ":updatedAt": now };
    const sets: string[] = ["#updatedAt = :updatedAt"];
    if (patch.role !== undefined) {
      names["#role"] = "role";
      values[":role"] = patch.role;
      sets.push("#role = :role");
    }
    if (patch.status !== undefined) {
      names["#status"] = "status";
      values[":status"] = patch.status;
      sets.push("#status = :status");
    }
    const result = await this.doc.send(new UpdateCommand({
      TableName: this.tableName,
      Key: key,
      UpdateExpression: `SET ${sets.join(", ")}`,
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
      ConditionExpression: "attribute_exists(PK) AND attribute_exists(SK)",
      ReturnValues: "ALL_NEW",
    }));
    if (!result.Attributes) throw new Error("User update returned no attributes");

    // Directory entries are role-scoped; add a new one for a role change. The
    // old entry is harmless because listUsers re-reads the canonical role.
    if (patch.role !== undefined) {
      await this.doc.send(new PutCommand({
        TableName: this.tableName,
        Item: {
          PK: "DIRECTORY#USERS",
          SK: `USER#${patch.role}#${now}#${userId}`,
          entityType: "USER_DIRECTORY",
          userId,
          role: patch.role,
          email: String(result.Attributes.email ?? ""),
          name: String(result.Attributes.name ?? ""),
          status: patch.status ?? "ACTIVE",
          createdAt: String(result.Attributes.createdAt ?? now),
          updatedAt: now,
        },
        ConditionExpression: "attribute_not_exists(PK) AND attribute_not_exists(SK)",
      }));
    }
    return toUserRecord(result.Attributes as Record<string, unknown>);
  }
}

function toUserRecord(item: Record<string, unknown>): UserRecord {
  return {
    userId: String(item.userId),
    cognitoSub: String(item.cognitoSub),
    email: String(item.email),
    role: String(item.role) as UserRole,
    status: (item.status as "ACTIVE" | "INACTIVE") ?? "ACTIVE",
    name: typeof item.name === "string" && item.name ? item.name : undefined,
    phone: typeof item.phone === "string" && item.phone ? item.phone : undefined,
    createdAt: String(item.createdAt ?? ""),
    updatedAt: String(item.updatedAt ?? ""),
  };
}

function isConditionalCheckFailed(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "name" in err &&
    (err as { name?: string }).name === "ConditionalCheckFailedException"
  );
}

export class InMemoryUserRepository implements UserRepository {
  private readonly usersBySub = new Map<string, UserRecord>();
  private readonly usersById = new Map<string, UserRecord>();
  private readonly studentProfiles = new Map<string, StudentProfileRecord>();

  async getByCognitoSub(cognitoSub: string): Promise<UserRecord | null> {
    return this.usersBySub.get(cognitoSub) ?? null;
  }
  async getById(userId: string): Promise<UserRecord | null> {
    return this.usersById.get(userId) ?? null;
  }
  async createUserIfMissing(input: CreateUserInput): Promise<UserRecord> {
    const existing = this.usersBySub.get(input.cognitoSub);
    if (existing) return existing;
    const now = new Date().toISOString();
    const userId = createHash("sha256").update(input.cognitoSub).digest("hex").slice(0, 32);
    const record: UserRecord = {
      userId,
      cognitoSub: input.cognitoSub,
      email: input.email.toLowerCase(),
      role: input.role,
      status: "ACTIVE",
      name: input.name,
      createdAt: now,
      updatedAt: now,
    };
    this.usersBySub.set(record.cognitoSub, record);
    this.usersById.set(record.userId, record);
    if (input.role === "STUDENT") {
      this.studentProfiles.set(record.userId, {
        userId: record.userId,
        completionPercentage: 0,
        resumeUploaded: false,
        createdAt: now,
        updatedAt: now,
      });
    }
    return record;
  }
  async getStudentProfile(userId: string): Promise<StudentProfileRecord | null> {
    return this.studentProfiles.get(userId) ?? null;
  }
  async listUsers(role?: UserRole): Promise<UserRecord[]> {
    return Array.from(this.usersById.values()).filter((user) => !role || user.role === role);
  }

  async updateUserBasics(userId: string, patch: { name?: string; phone?: string }): Promise<UserRecord> {
    const existing = this.usersById.get(userId);
    if (!existing) throw new Error("User not found");
    const updated: UserRecord = {
      ...existing,
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
      updatedAt: new Date().toISOString(),
    };
    this.usersById.set(userId, updated);
    this.usersBySub.set(updated.cognitoSub, updated);
    return updated;
  }

  async updateUserAdmin(
    userId: string,
    patch: { role?: UserRole; status?: "ACTIVE" | "INACTIVE" },
  ): Promise<UserRecord> {
    const existing = this.usersById.get(userId);
    if (!existing) throw new Error("User not found");
    const updated: UserRecord = {
      ...existing,
      ...(patch.role !== undefined ? { role: patch.role } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      updatedAt: new Date().toISOString(),
    };
    this.usersById.set(userId, updated);
    this.usersBySub.set(updated.cognitoSub, updated);
    return updated;
  }
}
