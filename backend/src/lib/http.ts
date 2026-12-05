import { randomUUID } from "node:crypto";
import { logger } from "./logger";

export interface ApiGatewayHttpEvent {
  headers?: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
  rawQueryString?: string;
  queryStringParameters?: Record<string, string | undefined>;
  pathParameters?: Record<string, string | undefined>;
  requestContext?: {
    requestId?: string;
    stage?: string;
    http?: {
      method?: string;
      path?: string;
      sourceIp?: string;
      userAgent?: string;
    };
  };
}

export interface ApiGatewayHttpResult {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

export interface RequestContext {
  requestId: string;
  stage: string;
  method?: string;
  path?: string;
  sourceIp?: string;
}

const REQUEST_ID_HEADER = "x-request-id";

export function getRequestContext(event: ApiGatewayHttpEvent): RequestContext {
  const headerRequestId =
    event.headers?.[REQUEST_ID_HEADER] ??
    event.headers?.[REQUEST_ID_HEADER.toLowerCase()] ??
    event.headers?.["X-Request-Id"];
  const requestId =
    (typeof headerRequestId === "string" && headerRequestId.trim()) ||
    event.requestContext?.requestId ||
    randomUUID();

  return {
    requestId,
    stage: event.requestContext?.stage ?? process.env.STAGE ?? "local",
    method: event.requestContext?.http?.method,
    path: event.requestContext?.http?.path,
    sourceIp: event.requestContext?.http?.sourceIp,
  };
}

export function jsonResponse(
  statusCode: number,
  body: unknown,
  requestId: string,
): ApiGatewayHttpResult {
  return {
    statusCode,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      [REQUEST_ID_HEADER]: requestId,
    },
    body: JSON.stringify(body),
  };
}

export function withHttpLogging(
  handlerName: string,
  handler: (event: ApiGatewayHttpEvent, context: RequestContext) => Promise<ApiGatewayHttpResult> | ApiGatewayHttpResult,
): (event: ApiGatewayHttpEvent) => Promise<ApiGatewayHttpResult> {
  return async (event: ApiGatewayHttpEvent) => {
    const context = getRequestContext(event);
    const start = Date.now();
    logger.info("request.start", {
      handler: handlerName,
      requestId: context.requestId,
      method: context.method,
      path: context.path,
      sourceIp: context.sourceIp,
    });

    try {
      const result = await handler(event, context);
      logger.info("request.end", {
        handler: handlerName,
        requestId: context.requestId,
        statusCode: result.statusCode,
        durationMs: Date.now() - start,
      });
      return result;
    } catch (error) {
      const appErr = asAppError(error);
      if (appErr.statusCode >= 500) {
        logger.error("request.error", {
          handler: handlerName,
          requestId: context.requestId,
          durationMs: Date.now() - start,
          errorName: error instanceof Error ? error.name : "UnknownError",
          errorMessage: error instanceof Error ? error.message : String(error),
        });
      } else {
        logger.warn("request.rejected", {
          handler: handlerName,
          requestId: context.requestId,
          statusCode: appErr.statusCode,
          code: appErr.code,
          durationMs: Date.now() - start,
        });
      }
      return jsonResponse(
        appErr.statusCode,
        {
          error: {
            code: appErr.code,
            message: appErr.message,
            requestId: context.requestId,
            ...(appErr.details !== undefined ? { details: appErr.details } : {}),
          },
        },
        context.requestId,
      );
    }
  };
}

interface AppErrorLike { statusCode: number; code: string; message: string; details?: unknown }

function asAppError(error: unknown): AppErrorLike {
  if (typeof error === "object" && error !== null && "statusCode" in error && "code" in error) {
    const e = error as { statusCode?: unknown; code?: unknown; message?: unknown; details?: unknown };
    if (typeof e.statusCode === "number" && typeof e.code === "string") {
      return {
        statusCode: e.statusCode,
        code: e.code,
        message: typeof e.message === "string" ? e.message : "Request failed",
        details: e.details,
      };
    }
  }
  return { statusCode: 500, code: "INTERNAL_ERROR", message: "Internal server error" };
}

export function parseJsonBody<T>(event: ApiGatewayHttpEvent): T {
  if (!event.body) return {} as T;
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
    return JSON.parse(raw) as T;
  } catch {
    const err = { statusCode: 400, code: "VALIDATION_ERROR", message: "Request body must be valid JSON" };
    throw err;
  }
}
