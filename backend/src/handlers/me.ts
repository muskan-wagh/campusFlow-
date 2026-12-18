import type { MeResponse, UpdateMeRequest } from "@campusflow/contracts";
import { CognitoJwtVerifier, type JwtVerifier } from "../auth/jwt";
import { CognitoUserInfoResolver } from "../auth/cognito-user-info";
import { requireActiveUser } from "../auth/rbac";
import { loadConfig } from "../lib/config";
import { badRequest } from "../lib/errors";
import { jsonResponse, parseJsonBody, withHttpLogging } from "../lib/http";
import type { ApiGatewayHttpEvent, ApiGatewayHttpResult, RequestContext } from "../lib/http";
import { createDynamoDbDocumentClient } from "../db/dynamodb";
import { DynamoDbUserRepository } from "../repositories/user-repository";
import { UserService } from "../services/user-service";

let cachedService: UserService | null = null;
let cachedVerifier: JwtVerifier | null = null;

function getConfig() {
  return loadConfig(process.env);
}

function getVerifier(): JwtVerifier {
  if (cachedVerifier) return cachedVerifier;
  cachedVerifier = new CognitoJwtVerifier(getConfig());
  return cachedVerifier;
}

function getService(): UserService {
  if (cachedService) return cachedService;
  const config = getConfig();
  const doc = createDynamoDbDocumentClient(config.region);
  const repo = new DynamoDbUserRepository(doc, config.tableName);
  cachedService = new UserService(repo, undefined, new CognitoUserInfoResolver(config.cognitoRegion));
  return cachedService;
}

// Test-only state injection hooks.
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
