import http from "node:http";
import { randomUUID } from "node:crypto";
import { getHealth } from "./health";
import { logger } from "./lib/logger";
import type { ApiGatewayHttpEvent, ApiGatewayHttpResult } from "./lib/http";
import { localRuntime } from "./services/runtime";

/**
 * Local dev server only (no AWS). This helps verify the backend package runs.
 * Real deployment uses AWS Lambda behind API Gateway (SAM template in infra/sam).
 *
 * Auth in local mode accepts `Authorization: Bearer local-student`,
 * `local-tpo`, or `local-recruiter` (see auth/local-dev.ts).
 */
const port = Number(process.env.PORT ?? 4000);
const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS ?? "http://localhost:3000,http://localhost:3010,http://localhost:8081")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

function readRawBody(req: http.IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function corsHeaders(origin: string | undefined): Record<string, string> {
  const allowOrigin = origin && (allowedOrigins.includes(origin) || allowedOrigins.includes("*"))
    ? origin
    : allowedOrigins[0] ?? "*";
  return {
    "access-control-allow-origin": allowOrigin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "Content-Type,Authorization,Idempotency-Key,X-Request-Id",
    "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "access-control-expose-headers": "x-request-id",
    vary: "Origin",
  };
}

function sendJson(res: http.ServerResponse, statusCode: number, body: unknown, requestId: string, origin?: string) {
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-request-id": requestId,
    ...corsHeaders(origin),
  });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  const requestId = randomUUID();
  const start = Date.now();
  const url = req.url ?? "/";
  const method = (req.method ?? "GET").toUpperCase();
  const origin = typeof req.headers.origin === "string" ? req.headers.origin : undefined;
  const parsed = new URL(url, `http://localhost:${port}`);
  const path = parsed.pathname;

  try {
    if (method === "OPTIONS") {
      res.writeHead(204, { "x-request-id": requestId, ...corsHeaders(origin) });
      res.end();
      return;
    }

    if (method === "GET" && path === "/v1/health") {
      sendJson(res, 200, getHealth({ stage: "local", requestId }), requestId, origin);
      logger.info("request.end", { handler: "local.health", requestId, method, path, statusCode: 200, durationMs: Date.now() - start });
      return;
    }

    // Local signed object storage endpoints (dev-only replacement for S3 presign).
    if (path === "/v1/local-files/upload" || path === "/v1/local-files/download") {
      const key = parsed.searchParams.get("key") ?? "";
      const bucket = parsed.searchParams.get("bucket") ?? "";
      const exp = Number(parsed.searchParams.get("exp") ?? "0");
      const token = parsed.searchParams.get("token") ?? "";
      const action = path.endsWith("/upload") ? "put" : "get";
      if (!key || !bucket || !localRuntime.localS3.verify(key, exp, token, action)) {
        sendJson(res, 403, { error: { code: "FORBIDDEN", message: "Invalid or expired local file URL", requestId } }, requestId, origin);
        return;
      }
      if (action === "put") {
        if (method !== "PUT" && method !== "POST") {
          sendJson(res, 405, { error: { code: "METHOD_NOT_ALLOWED", message: "Use PUT to upload", requestId } }, requestId, origin);
          return;
        }
        const body = await readRawBody(req);
        const contentType = typeof req.headers["content-type"] === "string" ? req.headers["content-type"] : undefined;
        await localRuntime.localS3.writeObject(bucket, key, body, contentType);
        sendJson(res, 200, { ok: true, sizeBytes: body.length }, requestId, origin);
        return;
      }
      if (method !== "GET") {
        sendJson(res, 405, { error: { code: "METHOD_NOT_ALLOWED", message: "Use GET to download", requestId } }, requestId, origin);
        return;
      }
      try {
        const object = await localRuntime.localS3.readObject(bucket, key);
        res.writeHead(200, {
          "content-type": object.contentType,
          "content-length": String(object.body.length),
          "cache-control": "private, no-store",
          "x-request-id": requestId,
          ...corsHeaders(origin),
        });
        res.end(object.body);
      } catch {
        sendJson(res, 404, { error: { code: "NOT_FOUND", message: "File not found", requestId } }, requestId, origin);
      }
      return;
    }

    if (path.startsWith("/v1/")) {
      const rawBody = await readRawBody(req);
      const event: ApiGatewayHttpEvent = {
        headers: Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])),
        body: rawBody.length > 0 ? rawBody.toString("base64") : undefined,
        isBase64Encoded: rawBody.length > 0,
        rawQueryString: parsed.searchParams.toString() || undefined,
        queryStringParameters: Object.fromEntries(parsed.searchParams.entries()),
        requestContext: {
          requestId,
          stage: "local",
          http: { method, path, sourceIp: req.socket.remoteAddress },
        },
      };
      let result: ApiGatewayHttpResult;
      if (path === "/v1/me") {
        const { handler: meLambda } = await import("./handlers/me");
        result = await meLambda(event);
      } else if (path.startsWith("/v1/students/me/profile")) {
        const { handler: studentProfileLambda } = await import("./handlers/student-profile");
        result = await studentProfileLambda(event);
      } else if (path.startsWith("/v1/files/")) {
        const { handler: resumeFilesLambda } = await import("./handlers/resume-files");
        result = await resumeFilesLambda(event);
      } else {
        const { handler: coreApiLambda } = await import("./handlers/core-api");
        result = await coreApiLambda(event);
      }
      res.writeHead(result.statusCode, { ...result.headers, ...corsHeaders(origin) });
      res.end(result.body);
      logger.info("request.end", { handler: "local", requestId, method, path, statusCode: result.statusCode, durationMs: Date.now() - start });
      return;
    }

    sendJson(res, 404, { error: { code: "NOT_FOUND", message: "Not found", requestId } }, requestId, origin);
    logger.warn("request.end", { handler: "local.notFound", requestId, method, path, statusCode: 404, durationMs: Date.now() - start });
  } catch (err) {
    logger.error("request.error", { requestId, method, path, errorMessage: err instanceof Error ? err.message : String(err) });
    if (!res.headersSent) {
      sendJson(res, 500, { error: { code: "INTERNAL_ERROR", message: "Internal server error", requestId } }, requestId, origin);
    }
  }
});

server.listen(port, () => {
  logger.info("local.server.start", { port, url: `http://localhost:${port}` });
});
