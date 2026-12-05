import { randomUUID } from "node:crypto";
import {
  RESUME_ALLOWED_CONTENT_TYPES,
  RESUME_ALLOWED_EXTENSIONS,
  RESUME_MAX_SIZE_BYTES,
  isAllowedResumeContentType,
  isAllowedResumeExtensionForContentType,
  resumeExtensionForContentType,
  sanitizeFileName,
} from "@campusflow/contracts";
import type {
  CompleteResumeUploadRequest,
  CompleteResumeUploadResponse,
  CreateFileDownloadUrlResponse,
  CreateResumeUploadUrlRequest,
  CreateResumeUploadUrlResponse,
} from "@campusflow/contracts";
import { UserRole } from "@campusflow/contracts";
import { CognitoJwtVerifier, type JwtVerifier } from "../auth/jwt";
import { requireActiveUser, requireRole } from "../auth/rbac";
import { loadConfig } from "../lib/config";
import { badRequest, forbidden, notFound } from "../lib/errors";
import { jsonResponse, parseJsonBody, withHttpLogging } from "../lib/http";
import type { ApiGatewayHttpEvent, ApiGatewayHttpResult, RequestContext } from "../lib/http";
import { createDynamoDbDocumentClient } from "../db/dynamodb";
import { DynamoDbUserRepository, InMemoryUserRepository, type UserRepository } from "../repositories/user-repository";
import { UserService } from "../services/user-service";
import {
  DynamoDbFileRepository,
  DynamoDbResumeAccessRepository,
  InMemoryFileRepository,
  InMemoryResumeAccessRepository,
  toResumeFileView,
  type FileRepository,
  type ResumeAccessRepository,
} from "../repositories/file-repository";
import { DynamoDbStudentProfileRepository, InMemoryStudentProfileRepository, type StudentProfileRepository } from "../repositories/student-profile-repository";
import { AwsS3PresignService, type S3PresignService } from "../services/s3-presign";
import { logger } from "../lib/logger";

let cachedService: UserService | null = null;
let cachedVerifier: JwtVerifier | null = null;
let cachedFiles: FileRepository | null = null;
let cachedProfiles: StudentProfileRepository | null = null;
let cachedS3: S3PresignService | null = null;
let cachedAccess: ResumeAccessRepository | null = null;

function getConfig() { return loadConfig(process.env); }
function getVerifier(): JwtVerifier { if (cachedVerifier) return cachedVerifier; cachedVerifier = new CognitoJwtVerifier(getConfig()); return cachedVerifier; }
function getState() {
  if (cachedService && cachedFiles && cachedProfiles && cachedS3 && cachedAccess) {
    return { service: cachedService, files: cachedFiles, profiles: cachedProfiles, s3: cachedS3, access: cachedAccess };
  }
  const config = getConfig();
  const authStore = (process.env.AUTH_STORE ?? "").toLowerCase();
  let users: UserRepository;
  let files: FileRepository;
  let profiles: StudentProfileRepository;
  let access: ResumeAccessRepository;
  if (authStore === "dynamodb" || (!authStore && process.env.AWS_EXECUTION_ENV)) {
    const doc = createDynamoDbDocumentClient(config.region);
    users = new DynamoDbUserRepository(doc, config.tableName);
    files = new DynamoDbFileRepository(doc, config.tableName);
    profiles = new DynamoDbStudentProfileRepository(doc, config.tableName);
    access = new DynamoDbResumeAccessRepository(doc, config.tableName);
    cachedS3 = cachedS3 ?? new AwsS3PresignService(config.documentsBucketRegion);
  } else {
    users = new InMemoryUserRepository();
    files = new InMemoryFileRepository();
    profiles = new InMemoryStudentProfileRepository();
    access = new InMemoryResumeAccessRepository();
    // local dev without real S3: still create service object? Tests inject fake.
    cachedS3 = cachedS3 ?? new AwsS3PresignService(config.documentsBucketRegion);
  }
  cachedService = new UserService(users);
  cachedFiles = files;
  cachedProfiles = profiles;
  cachedAccess = access;
  return { service: cachedService, files: cachedFiles, profiles: cachedProfiles, s3: cachedS3, access: cachedAccess };
}

export function _resetResumeFilesHandlerState() {
  cachedService = null; cachedVerifier = null; cachedFiles = null; cachedProfiles = null; cachedS3 = null; cachedAccess = null;
}
export function _setResumeFilesHandlerState(state: {
  service?: UserService; verifier?: JwtVerifier; files?: FileRepository; profiles?: StudentProfileRepository; s3?: S3PresignService; access?: ResumeAccessRepository;
}) {
  if (state.service) cachedService = state.service;
  if (state.verifier) cachedVerifier = state.verifier;
  if (state.files) cachedFiles = state.files;
  if (state.profiles) cachedProfiles = state.profiles;
  if (state.s3) cachedS3 = state.s3;
  if (state.access) cachedAccess = state.access;
}

function getPath(event: ApiGatewayHttpEvent): string {
  return event.requestContext?.http?.path ?? "/";
}
function getMethod(event: ApiGatewayHttpEvent): string {
  return (event.requestContext?.http?.method ?? "GET").toUpperCase();
}

function parseFileIdFromDownloadPath(path: string): string | null {
  // /v1/files/{fileId}/download-url
  const m = path.match(/^\/v1\/files\/([^/]+)\/download-url\/?$/);
  return m?.[1] ? decodeURIComponent(m[1]) : null;
}

function validateUploadRequest(input: CreateResumeUploadUrlRequest): { fileName: string; contentType: string; sizeBytes: number } {
  if (typeof input !== "object" || input === null || Array.isArray(input)) throw badRequest("Request body must be a JSON object");
  const rawName = String(input.fileName ?? "");
  const fileName = sanitizeFileName(rawName);
  const contentType = String(input.contentType ?? "").trim().toLowerCase();
  const sizeBytes = Number(input.sizeBytes);

  if (!rawName.trim()) throw badRequest("fileName is required");
  if (!isAllowedResumeContentType(contentType)) {
    throw badRequest("Invalid resume file type. Only PDF, JPG, and PNG are allowed.", { allowedContentTypes: RESUME_ALLOWED_CONTENT_TYPES, allowedExtensions: RESUME_ALLOWED_EXTENSIONS });
  }
  if (!isAllowedResumeExtensionForContentType(fileName, contentType)) {
    throw badRequest("File extension does not match allowed resume type.", { allowedExtensions: RESUME_ALLOWED_EXTENSIONS, allowedContentTypes: RESUME_ALLOWED_CONTENT_TYPES });
  }
  if (!Number.isInteger(sizeBytes) || sizeBytes <= 0) {
    throw badRequest("sizeBytes must be a positive integer");
  }
  if (sizeBytes > RESUME_MAX_SIZE_BYTES) {
    throw badRequest("Resume file is too large", { maxSizeBytes: RESUME_MAX_SIZE_BYTES });
  }

  const ext = resumeExtensionForContentType(contentType);
  const hasAllowedExt = isAllowedResumeExtensionForContentType(fileName, contentType);
  const normalizedName = hasAllowedExt ? fileName : (ext ? `${fileName}${ext}` : fileName);
  return { fileName: normalizedName.slice(0, 120), contentType, sizeBytes };
}

export async function resumeFilesHandler(event: ApiGatewayHttpEvent, request: RequestContext): Promise<ApiGatewayHttpResult> {
  const method = getMethod(event);
  const path = getPath(event);
  const config = getConfig();
  const verifier = getVerifier();
  const { service, files, profiles, s3, access } = getState();
  const identity = await verifier.verifyAuthorizationHeader(event.headers?.authorization ?? event.headers?.Authorization);
  const ctx = await service.authenticateAndProvision(identity);
  requireActiveUser(ctx.user);

  // POST /v1/files/resume/upload-url
  if (method === "POST" && path === "/v1/files/resume/upload-url") {
    requireRole(ctx.user, [UserRole.STUDENT]);
    const body = parseJsonBody<CreateResumeUploadUrlRequest>(event);
    const input = validateUploadRequest(body);

    const fileId = randomUUID();
    const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120);
    const s3Key = `resumes/${ctx.user.userId}/${fileId}/${safeName}`;
    const expiresInSeconds = config.resumePresignUploadExpiresSeconds;

    await files.createPendingResume({
      fileId,
      ownerId: ctx.user.userId,
      bucket: config.documentsBucketName,
      s3Key,
      fileName: input.fileName,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
    });

    const uploadUrl = await s3.presignPut({
      bucket: config.documentsBucketName,
      key: s3Key,
      contentType: input.contentType,
      contentLength: input.sizeBytes,
      expiresInSeconds,
    });

    logger.info("resume.upload_url.created", { requestId: request.requestId, userId: ctx.user.userId, fileId, contentType: input.contentType, sizeBytes: input.sizeBytes });
    const response: CreateResumeUploadUrlResponse = {
      fileId,
      uploadUrl,
      method: "PUT",
      expiresInSeconds,
      requiredHeaders: {
        "Content-Type": input.contentType,
      },
      maxSizeBytes: RESUME_MAX_SIZE_BYTES,
      allowedContentTypes: RESUME_ALLOWED_CONTENT_TYPES,
    };
    return jsonResponse(200, response, request.requestId);
  }

  // POST /v1/files/resume/complete
  if (method === "POST" && path === "/v1/files/resume/complete") {
    requireRole(ctx.user, [UserRole.STUDENT]);
    const body = parseJsonBody<CompleteResumeUploadRequest>(event);
    const fileId = typeof body?.fileId === "string" ? body.fileId.trim() : "";
    if (!fileId) throw badRequest("fileId is required");

    const record = await files.getById(fileId);
    if (!record || record.kind !== "RESUME") throw notFound("Resume file not found");
    if (record.ownerId !== ctx.user.userId) {
      logger.warn("resume.complete.forbidden", { requestId: request.requestId, userId: ctx.user.userId, fileId, ownerId: record.ownerId });
      throw forbidden("You do not have access to this file");
    }

    const head = await s3.headObject(record.bucket, record.s3Key);
    if (!head.exists) {
      throw badRequest("Uploaded file was not found in storage. Upload the file to the presigned URL before completing.");
    }
    if (!isAllowedResumeContentType(record.contentType)) {
      throw badRequest("Stored resume content type is invalid");
    }
    if (typeof head.contentLength === "number") {
      if (head.contentLength <= 0) throw badRequest("Uploaded file is empty");
      if (head.contentLength > RESUME_MAX_SIZE_BYTES) throw badRequest("Uploaded file exceeds maximum allowed size", { maxSizeBytes: RESUME_MAX_SIZE_BYTES });
      if (head.contentLength !== record.sizeBytes) {
        throw badRequest("Uploaded file size does not match the presigned upload request", { expected: record.sizeBytes, actual: head.contentLength });
      }
    } else {
      // Conservative: require known size metadata when available via headObject; if missing, still enforce declared size limit.
      if (record.sizeBytes > RESUME_MAX_SIZE_BYTES) throw badRequest("Uploaded file exceeds maximum allowed size", { maxSizeBytes: RESUME_MAX_SIZE_BYTES });
    }
    if (head.contentType) {
      const normalized = head.contentType.split(";")[0].trim().toLowerCase();
      if (!normalized || !isAllowedResumeContentType(normalized)) {
        throw badRequest("Uploaded file content type is not allowed", { allowedContentTypes: RESUME_ALLOWED_CONTENT_TYPES });
      }
      if (normalized !== record.contentType) {
        throw badRequest("Uploaded file content type does not match the presigned upload request", { expected: record.contentType, actual: normalized });
      }
    }

    const uploaded = await files.markResumeUploaded(record.fileId, ctx.user.userId, new Date().toISOString(), head.contentLength ?? record.sizeBytes);
    const profile = await profiles.setResumeFileId(ctx.user.userId, ctx.user.email, ctx.user.cognitoSub, uploaded.fileId);

    logger.info("resume.upload.completed", { requestId: request.requestId, userId: ctx.user.userId, fileId: uploaded.fileId, s3Key: uploaded.s3Key });
    const response: CompleteResumeUploadResponse = {
      file: toResumeFileView(uploaded),
      profileResumeFileId: profile.resumeFileId ?? uploaded.fileId,
    };
    return jsonResponse(200, response, request.requestId);
  }

  // GET /v1/files/{fileId}/download-url
  if (method === "GET") {
    const fileId = parseFileIdFromDownloadPath(path);
    if (!fileId) throw notFound("Not found");

    const record = await files.getById(fileId);
    if (!record) throw notFound("File not found");

    const isOwner = record.ownerId === ctx.user.userId;
    const isTpo = ctx.user.role === UserRole.TPO;
    const isRecruiter = ctx.user.role === UserRole.RECRUITER;
    let allowed = isOwner || isTpo;
    if (!allowed && isRecruiter) {
      allowed = await access.canRecruiterAccessStudentResume({ recruiterId: ctx.user.userId, studentOwnerId: record.ownerId, fileId: record.fileId });
    }

    if (!allowed) {
      logger.warn("resume.download.denied", { requestId: request.requestId, userId: ctx.user.userId, role: ctx.user.role, fileId: record.fileId, ownerId: record.ownerId });
      throw forbidden("You do not have access to this file");
    }
    if (record.uploadStatus !== "UPLOADED") {
      throw badRequest("File upload is not complete");
    }

    const downloadUrl = await s3.presignGet({
      bucket: record.bucket,
      key: record.s3Key,
      expiresInSeconds: config.resumePresignDownloadExpiresSeconds,
      responseContentDisposition: `inline; filename="${record.fileName.replace(/"/g, "")}"`,
      responseContentType: record.contentType,
    });

    logger.info("resume.download_url.created", { requestId: request.requestId, userId: ctx.user.userId, role: ctx.user.role, fileId: record.fileId, ownerAccess: isOwner });
    const response: CreateFileDownloadUrlResponse = {
      fileId: record.fileId,
      downloadUrl,
      expiresInSeconds: config.resumePresignDownloadExpiresSeconds,
      fileName: record.fileName,
      contentType: record.contentType,
    };
    return jsonResponse(200, response, request.requestId);
  }

  throw notFound("Not found");
}

export const handler = withHttpLogging("resume-files", resumeFilesHandler);
