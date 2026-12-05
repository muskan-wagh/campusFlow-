import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { fileByOwnerGsi1, fileMetadataKey } from "@campusflow/contracts";
import type { ResumeFileView } from "@campusflow/contracts";

export type UploadStatus = "PENDING_UPLOAD" | "UPLOADED";

export interface FileRecord {
  fileId: string;
  ownerId: string;
  kind: "RESUME";
  bucket: string;
  s3Key: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadStatus: UploadStatus;
  createdAt: string;
  updatedAt: string;
  uploadedAt?: string;
}

export interface CreatePendingResumeFileInput {
  fileId: string;
  ownerId: string;
  bucket: string;
  s3Key: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

export interface FileRepository {
  createPendingResume(input: CreatePendingResumeFileInput): Promise<FileRecord>;
  getById(fileId: string): Promise<FileRecord | null>;
  markResumeUploaded(fileId: string, ownerId: string, uploadedAt: string, actualSizeBytes?: number): Promise<FileRecord>;
}

export class DynamoDbFileRepository implements FileRepository {
  constructor(private readonly doc: DynamoDBDocumentClient, private readonly tableName: string) {}

  async createPendingResume(input: CreatePendingResumeFileInput): Promise<FileRecord> {
    const now = new Date().toISOString();
    const key = fileMetadataKey(input.fileId);
    const gsi1 = fileByOwnerGsi1(input.ownerId, now, input.fileId);
    const item: Record<string, unknown> = {
      ...key,
      ...gsi1,
      entityType: "FILE",
      fileId: input.fileId,
      ownerId: input.ownerId,
      kind: "RESUME",
      bucket: input.bucket,
      s3Key: input.s3Key,
      originalFileName: input.fileName,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      uploadStatus: "PENDING_UPLOAD",
      scanStatus: "NOT_SCANNED",
      createdAt: now,
      updatedAt: now,
    };
    await this.doc.send(new PutCommand({
      TableName: this.tableName,
      Item: item,
      ConditionExpression: "attribute_not_exists(PK) AND attribute_not_exists(SK)",
    }));
    return toRecord(item);
  }

  async getById(fileId: string): Promise<FileRecord | null> {
    const res = await this.doc.send(new GetCommand({ TableName: this.tableName, Key: fileMetadataKey(fileId) }));
    return res.Item ? toRecord(res.Item as Record<string, unknown>) : null;
  }

  async markResumeUploaded(fileId: string, ownerId: string, uploadedAt: string, actualSizeBytes?: number): Promise<FileRecord> {
    const now = uploadedAt;
    const names: Record<string, string> = { "#uploadStatus": "uploadStatus", "#updatedAt": "updatedAt", "#uploadedAt": "uploadedAt", "#ownerId": "ownerId", "#kind": "kind" };
    const values: Record<string, unknown> = {
      ":uploaded": "UPLOADED",
      ":pending": "PENDING_UPLOAD",
      ":now": now,
      ":ownerId": ownerId,
      ":kind": "RESUME",
    };
    let update = "SET #uploadStatus = :uploaded, #updatedAt = :now, #uploadedAt = :now";
    if (typeof actualSizeBytes === "number") {
      names["#sizeBytes"] = "sizeBytes";
      values[":sizeBytes"] = actualSizeBytes;
      update += ", #sizeBytes = :sizeBytes";
    }
    const res = await this.doc.send(new UpdateCommand({
      TableName: this.tableName,
      Key: fileMetadataKey(fileId),
      UpdateExpression: update,
      ConditionExpression: "attribute_exists(PK) AND #ownerId = :ownerId AND #kind = :kind AND (#uploadStatus = :pending OR #uploadStatus = :uploaded)",
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
      ReturnValues: "ALL_NEW",
    }));
    if (!res.Attributes) throw new Error("File update returned no attributes");
    return toRecord(res.Attributes as Record<string, unknown>);
  }
}

function toRecord(item: Record<string, unknown>): FileRecord {
  return {
    fileId: String(item.fileId ?? ""),
    ownerId: String(item.ownerId ?? ""),
    kind: "RESUME",
    bucket: String(item.bucket ?? ""),
    s3Key: String(item.s3Key ?? ""),
    fileName: String(item.originalFileName ?? item.fileName ?? "resume"),
    contentType: String(item.contentType ?? "application/octet-stream"),
    sizeBytes: Number(item.sizeBytes ?? 0),
    uploadStatus: (item.uploadStatus as UploadStatus) === "UPLOADED" ? "UPLOADED" : "PENDING_UPLOAD",
    createdAt: String(item.createdAt ?? ""),
    updatedAt: String(item.updatedAt ?? ""),
    uploadedAt: typeof item.uploadedAt === "string" ? item.uploadedAt : undefined,
  };
}

export function toResumeFileView(record: FileRecord): ResumeFileView {
  return {
    fileId: record.fileId,
    ownerId: record.ownerId,
    kind: "RESUME",
    fileName: record.fileName,
    contentType: record.contentType,
    sizeBytes: record.sizeBytes,
    uploadedAt: record.uploadedAt ?? record.updatedAt,
    status: record.uploadStatus,
  };
}

export class InMemoryFileRepository implements FileRepository {
  private readonly byId = new Map<string, FileRecord>();

  async createPendingResume(input: CreatePendingResumeFileInput): Promise<FileRecord> {
    if (this.byId.has(input.fileId)) throw new Error("File already exists");
    const now = new Date().toISOString();
    const record: FileRecord = { ...input, kind: "RESUME", uploadStatus: "PENDING_UPLOAD", createdAt: now, updatedAt: now };
    this.byId.set(record.fileId, record);
    return record;
  }
  async getById(fileId: string): Promise<FileRecord | null> { return this.byId.get(fileId) ?? null; }
  async markResumeUploaded(fileId: string, ownerId: string, uploadedAt: string, actualSizeBytes?: number): Promise<FileRecord> {
    const existing = this.byId.get(fileId);
    if (!existing) throw new Error("File not found");
    if (existing.ownerId !== ownerId || existing.kind !== "RESUME") throw new Error("File ownership mismatch");
    const updated: FileRecord = { ...existing, uploadStatus: "UPLOADED", uploadedAt, updatedAt: uploadedAt, sizeBytes: actualSizeBytes ?? existing.sizeBytes };
    this.byId.set(fileId, updated);
    return updated;
  }
}

/** Evidence lookup for recruiter resume access. Returns true only when a provable
 *  applicant/assignment relationship exists. Secure default: false. */
export interface ResumeAccessRepository {
  canRecruiterAccessStudentResume(input: { recruiterId: string; studentOwnerId: string; fileId: string }): Promise<boolean>;
}

export class DynamoDbResumeAccessRepository implements ResumeAccessRepository {
  constructor(private readonly doc: DynamoDBDocumentClient, private readonly tableName: string) {}

  async canRecruiterAccessStudentResume(input: { recruiterId: string; studentOwnerId: string; fileId: string }): Promise<boolean> {
    // Secure conservative check: recruiter must be assigned to at least one drive
    // where this student has an application lock/record referencing this resume.
    // We query recruiter's assignments via GSI1 and then check the application
    // uniqueness lock + application lookup by student. This works once application
    // records exist (Tasks 4.2/5.2); until then it safely returns false.
    const assignments = await this.doc.send(new QueryCommand({
      TableName: this.tableName,
      IndexName: "GSI1",
      KeyConditionExpression: "GSI1PK = :pk AND begins_with(GSI1SK, :sk)",
      ExpressionAttributeValues: { ":pk": `USER#${input.recruiterId}`, ":sk": "ASSIGNMENT#DRIVE#" },
      Limit: 100,
    }));
    for (const item of assignments.Items ?? []) {
      const driveId = String(item.driveId ?? (item.GSI1SK as string | undefined)?.replace("ASSIGNMENT#DRIVE#", "") ?? "");
      if (!driveId) continue;
      // Check uniqueness lock (created at apply time): PK=DRIVE#driveId SK=APPLICANT#studentId
      const lock = await this.doc.send(new GetCommand({
        TableName: this.tableName,
        Key: { PK: `DRIVE#${driveId}`, SK: `APPLICANT#${input.studentOwnerId}` },
      }));
      if (!lock.Item) continue;
      // If lock has resumeFileId, require match; if absent, presence of application on assigned drive is enough.
      const lockResume = typeof lock.Item.resumeFileId === "string" ? lock.Item.resumeFileId : undefined;
      if (!lockResume || lockResume === input.fileId) return true;
    }
    return false;
  }
}

export class InMemoryResumeAccessRepository implements ResumeAccessRepository {
  public readonly recruiterAccess = new Set<string>(); // key: recruiterId|studentId|fileId
  allow(recruiterId: string, studentOwnerId: string, fileId: string) {
    this.recruiterAccess.add(`${recruiterId}|${studentOwnerId}|${fileId}`);
  }
  async canRecruiterAccessStudentResume(input: { recruiterId: string; studentOwnerId: string; fileId: string }): Promise<boolean> {
    return this.recruiterAccess.has(`${input.recruiterId}|${input.studentOwnerId}|${input.fileId}`);
  }
}
