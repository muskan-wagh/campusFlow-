import {
  websocketConnectionKey,
  websocketConnectionLookupGsi1,
} from "@campusflow/contracts";
import type { RequestAuthContext } from "../auth/context";
import type { JwtVerifier } from "../auth/jwt";
import { extractBearerToken } from "../auth/jwt";
import { logger } from "../lib/logger";
import { nowIso } from "../lib/ids";
import { createCoreServices, type CoreServices } from "../services/core-services";
import { createDevAwareVerifier } from "../auth/local-dev";
import { isDynamoMode } from "../services/runtime";
import { UserService } from "../services/user-service";

let cachedServices: CoreServices | null = null;
let cachedVerifier: JwtVerifier | null = null;

function services(): CoreServices {
  cachedServices ??= createCoreServices();
  return cachedServices;
}
function verifier(): JwtVerifier {
  cachedVerifier ??= createDevAwareVerifier({
    dynamoMode: isDynamoMode(process.env),
    createCognitoVerifier: () => services().createVerifier(),
  });
  return cachedVerifier;
}

export function _resetWsHandlerState(): void {
  cachedServices = null;
  cachedVerifier = null;
}
export function _setWsHandlerState(state: { services?: CoreServices; verifier?: JwtVerifier }): void {
  if (state.services) cachedServices = state.services;
  if (state.verifier) cachedVerifier = state.verifier;
}

interface WebSocketEvent {
  requestContext?: {
    connectionId?: string;
    routeKey?: string;
    eventType?: string;
    stage?: string;
    requestId?: string;
  };
  queryStringParameters?: Record<string, string | undefined>;
  headers?: Record<string, string | undefined>;
}

export interface WebSocketResult {
  statusCode: number;
  body?: string;
}

function header(event: WebSocketEvent, name: string): string | undefined {
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(event.headers ?? {})) {
    if (key.toLowerCase() === target) return value;
  }
  return undefined;
}

export async function wsHandler(event: WebSocketEvent): Promise<WebSocketResult> {
  const routeKey = event.requestContext?.routeKey ?? "";
  const connectionId = event.requestContext?.connectionId ?? "";
  if (!connectionId) return { statusCode: 400, body: "Missing connectionId" };
  const svc = services();

  if (routeKey === "$connect" || routeKey === "CONNECT") {
    try {
      const token = event.queryStringParameters?.token ?? extractBearerToken(header(event, "authorization"));
      const authorization = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
      const identity = await verifier().verifyAuthorizationHeader(authorization);
      const ctx: RequestAuthContext = await new UserService(svc.users).authenticateAndProvision(identity);
      if (ctx.user.status !== "ACTIVE") return { statusCode: 403, body: "Inactive user" };
      const now = nowIso();
      await svc.store.put({
        ...websocketConnectionKey(ctx.user.userId, connectionId),
        ...websocketConnectionLookupGsi1(connectionId),
        entityType: "WEBSOCKET_CONNECTION",
        connectionId,
        userId: ctx.user.userId,
        connectedAt: now,
        lastSeenAt: now,
        ttl: Math.floor(Date.now() / 1000) + 24 * 60 * 60,
      });
      logger.info("ws.connect", { connectionId, userId: ctx.user.userId });
      return { statusCode: 200, body: "Connected" };
    } catch (err) {
      logger.warn("ws.connect.denied", { connectionId, error: err instanceof Error ? err.message : String(err) });
      return { statusCode: 401, body: "Unauthorized" };
    }
  }

  if (routeKey === "$disconnect" || routeKey === "DISCONNECT") {
    const lookup = await svc.store.queryGsi1<{ PK: string; SK: string; userId: string }>(
      `WS#CONN#${connectionId}`,
      "CONN",
      { limit: 1 },
    );
    const item = lookup.items[0];
    if (item) {
      await svc.store.delete(item.PK, item.SK);
      logger.info("ws.disconnect", { connectionId, userId: item.userId });
    }
    return { statusCode: 200, body: "Disconnected" };
  }

  return { statusCode: 200, body: "Ignored" };
}

export const handler = wsHandler;
