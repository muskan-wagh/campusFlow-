import { randomUUID } from "node:crypto";
import { logger } from "./logger";

export interface ApiGatewayHttpEvent {
  headers?: Record<string, string | undefined>;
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
      logger.error("request.error", {
        handler: handlerName,
        requestId: context.requestId,
        durationMs: Date.now() - start,
        errorName: error instanceof Error ? error.name : "UnknownError",
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      return jsonResponse(
        500,
        {
          error: {
            code: "INTERNAL_ERROR",
            message: "Internal server error",
            requestId: context.requestId,
          },
        },
        context.requestId,
      );
    }
  };
}
