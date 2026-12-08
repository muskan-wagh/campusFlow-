import type { MeResponse, UpdateMeRequest } from "@campusflow/contracts";
import { CognitoJwtVerifier, type JwtVerifier } from "../auth/jwt";
import { CognitoUserInfoResolver } from "../auth/cognito-user-info";
import { createDevAwareVerifier } from "../auth/local-dev";
import { requireActiveUser } from "../auth/rbac";
import { loadConfig } from "../lib/config";
import { badRequest } from "../lib/errors";
import { jsonResponse, parseJsonBody, withHttpLogging } from "../lib/http";
import type { ApiGatewayHttpEvent, ApiGatewayHttpResult, RequestContext } from "../lib/http";
import { createDynamoDbDocumentClient } from "../db/dynamodb";
import { DynamoDbUserRepository, type UserRepository } from "../repositories/user-repository";
import { UserService } from "../services/user-service";
import { isDynamoMode, localRuntime } from "../services/runtime";

let cachedService: UserService | null = null;
let cachedVerifier: JwtVerifier | null = null;

function getConfig() {
  return loadConfig(process.env);
}

function getVerifier(): JwtVerifier {
  if (cachedVerifier) return cachedVerifier;
  const config = getConfig();
  cachedVerifier = createDevAwareVerifier({
    dynamoMode: isDynamoMode(process.env),
    createCognitoVerifier: () => new CognitoJwtVerifier(config),
  });
  return cachedVerifier;
}

function getService(): UserService {
  if (cachedService) return cachedService;
  const config = getConfig();
  const authStore = (process.env.AUTH_STORE ?? "").toLowerCase();
  let repo: UserRepository;
  if (isDynamoMode(process.env)) {
    const doc = createDynamoDbDocumentClient(config.region);
    repo = new DynamoDbUserRepository(doc, config.tableName);
  } else {
    repo = localRuntime.users;
  }
  void authStore;
  cachedService = new UserService(repo, undefined, new CognitoUserInfoResolver(config.cognitoRegion));
  return cachedService;
}

// For tests / local injection.
export function _resetAuthHandlerState() {
  cachedService = null;
  cachedVerifier = null;
}
export function _setAuthHandlerState(state: { service?: UserService; verifier?: JwtVerifier }) {
  if (state.service) cachedService = state.service;
  if (state.verifier) cachedVerifier = state.verifier;
}

async function authenticate(event: ApiGatewayHttpEvent) {
  const verifier = getVerifier();
  const identity = await verifier.verifyAuthorizationHeader(event.headers?.authorization ?? event.headers?.Authorization);
  const service = getService();
  const context = await service.authenticateAndProvision(identity);
  requireActiveUser(context.user);
  return { service, context };
}

export async function meHandler(event: ApiGatewayHttpEvent, request: RequestContext): Promise<ApiGatewayHttpResult> {
  const method = event.requestContext?.http?.method?.toUpperCase();
  const { service, context } = await authenticate(event);

  if (method === "GET") {
    const body: MeResponse = await service.getMe(context);
    return jsonResponse(200, body, request.requestId);
  }

  if (method === "PATCH") {
    const input = parseJsonBody<UpdateMeRequest>(event);
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
      throw badRequest("Request body must be a JSON object");
    }
    const body = await service.updateMe(context, input);
    return jsonResponse(200, body, request.requestId);
  }

  throw badRequest("Unsupported method");
}

export const handler = withHttpLogging("me", meHandler);
