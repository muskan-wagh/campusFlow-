import type { StudentProfileCompletion, UpsertStudentProfileRequest } from "@campusflow/contracts";
import { UserRole } from "@campusflow/contracts";
import { CognitoJwtVerifier, type JwtVerifier } from "../auth/jwt";
import { createDevAwareVerifier } from "../auth/local-dev";
import { requireActiveUser, requireRole } from "../auth/rbac";
import { loadConfig } from "../lib/config";
import { badRequest } from "../lib/errors";
import { jsonResponse, parseJsonBody, withHttpLogging } from "../lib/http";
import type { ApiGatewayHttpEvent, ApiGatewayHttpResult, RequestContext } from "../lib/http";
import { createDynamoDbDocumentClient } from "../db/dynamodb";
import { DynamoDbUserRepository, type UserRepository } from "../repositories/user-repository";
import { UserService } from "../services/user-service";
import { computeCompletion, DynamoDbStudentProfileRepository, validateProfileInput, type StudentProfileRepository } from "../repositories/student-profile-repository";
import { isDynamoMode, localRuntime } from "../services/runtime";

let cachedService: UserService | null = null;
let cachedVerifier: JwtVerifier | null = null;
let cachedProfiles: StudentProfileRepository | null = null;

function getConfig() { return loadConfig(process.env); }
function getVerifier(): JwtVerifier {
  if (cachedVerifier) return cachedVerifier;
  cachedVerifier = createDevAwareVerifier({
    dynamoMode: isDynamoMode(process.env),
    createCognitoVerifier: () => new CognitoJwtVerifier(getConfig()),
  });
  return cachedVerifier;
}
function getRepos(): { service: UserService; profiles: StudentProfileRepository } {
  if (cachedService && cachedProfiles) return { service: cachedService, profiles: cachedProfiles };
  const config = getConfig();
  let users: UserRepository;
  let profiles: StudentProfileRepository;
  if (isDynamoMode(process.env)) {
    const doc = createDynamoDbDocumentClient(config.region);
    users = new DynamoDbUserRepository(doc, config.tableName);
    profiles = new DynamoDbStudentProfileRepository(doc, config.tableName);
  } else {
    users = localRuntime.users;
    profiles = localRuntime.profiles;
  }
  cachedService = new UserService(users);
  cachedProfiles = profiles;
  return { service: cachedService, profiles: cachedProfiles };
}

export function _resetStudentProfileHandlerState() { cachedService = null; cachedVerifier = null; cachedProfiles = null; }
export function _setStudentProfileHandlerState(state: { service?: UserService; verifier?: JwtVerifier; profiles?: StudentProfileRepository }) {
  if (state.service) cachedService = state.service;
  if (state.verifier) cachedVerifier = state.verifier;
  if (state.profiles) cachedProfiles = state.profiles;
}

export async function studentProfileHandler(event: ApiGatewayHttpEvent, request: RequestContext): Promise<ApiGatewayHttpResult> {
  const method = (event.requestContext?.http?.method ?? "GET").toUpperCase();
  const path = event.requestContext?.http?.path ?? "";
  const verifier = getVerifier();
  const identity = await verifier.verifyAuthorizationHeader(event.headers?.authorization ?? event.headers?.Authorization);
  const { service, profiles } = getRepos();
  const context = await service.authenticateAndProvision(identity);
  requireActiveUser(context.user);
  requireRole(context.user, [UserRole.STUDENT]);

  if (method === "GET" && path.endsWith("/profile/completion")) {
    const profile = await profiles.get(context.user.userId);
    const { completionPercentage, missingFields } = computeCompletion(profile ?? { fullName: context.user.name ?? "", phone: context.user.phone ?? "", department: "", graduationYear: null, cgpa: null, skills: [], resumeFileId: undefined });
    const body: StudentProfileCompletion = { userId: context.user.userId, completionPercentage, missingFields };
    return jsonResponse(200, body, request.requestId);
  }

  if (method === "GET") {
    const profile = await profiles.get(context.user.userId);
    if (!profile) {
      // return an empty profile shell
      const body = { userId: context.user.userId, fullName: context.user.name ?? "", phone: context.user.phone ?? "", email: context.user.email, department: "", graduationYear: null, cgpa: null, skills: [], completionPercentage: 0, updatedAt: context.user.updatedAt ?? new Date().toISOString() };
      return jsonResponse(200, body, request.requestId);
    }
    return jsonResponse(200, profile, request.requestId);
  }

  if (method === "PUT") {
    const input = parseJsonBody<UpsertStudentProfileRequest>(event);
    if (typeof input !== "object" || input === null || Array.isArray(input)) throw badRequest("Request body must be a JSON object");
    const validated = validateProfileInput(input);
    if (!validated.ok) throw badRequest("Invalid profile data", validated.errors);
    const saved = await profiles.put(context.user.userId, context.user.email, context.user.cognitoSub, validated.value);
    return jsonResponse(200, saved, request.requestId);
  }

  throw badRequest("Unsupported method");
}

export const handler = withHttpLogging("student-profile", studentProfileHandler);
