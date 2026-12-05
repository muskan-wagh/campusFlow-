import http from "node:http";
import { randomUUID } from "node:crypto";
import { getHealth } from "./health";
import { logger } from "./lib/logger";
import { meHandler } from "./handlers/me";
import type { ApiGatewayHttpEvent } from "./lib/http";

/**
 * Local dev server only (no AWS). This helps verify the backend package runs.
 * Real deployment uses AWS Lambda behind API Gateway (SAM template in infra/sam).
 */
const port = Number(process.env.PORT ?? 4000);

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const requestId = randomUUID();
  const start = Date.now();
  const url = req.url ?? "/";
  const method = (req.method ?? "GET").toUpperCase();

  try {
    if (method === "GET" && url === "/v1/health") {
      const body = JSON.stringify(getHealth({ stage: "local", requestId }));
      res.writeHead(200, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "x-request-id": requestId,
      });
      res.end(body);
      logger.info("request.end", { handler: "local.health", requestId, method, path: url, statusCode: 200, durationMs: Date.now() - start });
      return;
    }

    if (url === "/v1/me") {
      const rawBody = await readBody(req);
      const event: ApiGatewayHttpEvent = {
        headers: Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])),
        body: rawBody || undefined,
        requestContext: {
          requestId,
          stage: "local",
          http: { method, path: url, sourceIp: req.socket.remoteAddress },
        },
      };
      const result = await meHandler(event, { requestId, stage: "local", method, path: url, sourceIp: req.socket.remoteAddress });
      res.writeHead(result.statusCode, result.headers);
      res.end(result.body);
      return;
    }

    if (url.startsWith("/v1/students/me/profile")) {
      const rawBody = await readBody(req);
      const event: ApiGatewayHttpEvent = {
        headers: Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])),
        body: rawBody || undefined,
        requestContext: {
          requestId,
          stage: "local",
          http: { method, path: url, sourceIp: req.socket.remoteAddress },
        },
      };
      const { studentProfileHandler } = await import("./handlers/student-profile");
      const result = await studentProfileHandler(event, { requestId, stage: "local", method, path: url, sourceIp: req.socket.remoteAddress });
      res.writeHead(result.statusCode, result.headers);
      res.end(result.body);
      return;
    }

    if (url.startsWith("/v1/files/")) {
      const rawBody = await readBody(req);
      const event: ApiGatewayHttpEvent = {
        headers: Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])),
        body: rawBody || undefined,
        requestContext: {
          requestId,
          stage: "local",
          http: { method, path: url, sourceIp: req.socket.remoteAddress },
        },
      };
      const { resumeFilesHandler } = await import("./handlers/resume-files");
      const result = await resumeFilesHandler(event, { requestId, stage: "local", method, path: url, sourceIp: req.socket.remoteAddress });
      res.writeHead(result.statusCode, result.headers);
      res.end(result.body);
      return;
    }

    res.writeHead(404, { "content-type": "application/json; charset=utf-8", "x-request-id": requestId });
    res.end(JSON.stringify({ error: { code: "NOT_FOUND", message: "Not found", requestId } }));
    logger.warn("request.end", { handler: "local.notFound", requestId, method, path: url, statusCode: 404, durationMs: Date.now() - start });
  } catch (err) {
    logger.error("request.error", { requestId, method, path: url, errorMessage: err instanceof Error ? err.message : String(err) });
    if (!res.headersSent) {
      res.writeHead(500, { "content-type": "application/json; charset=utf-8", "x-request-id": requestId });
      res.end(JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "Internal server error", requestId } }));
    }
  }
});

server.listen(port, () => {
  logger.info("local.server.start", { port, url: `http://localhost:${port}` });
});
