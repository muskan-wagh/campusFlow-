import http from "node:http";
import { randomUUID } from "node:crypto";
import { getHealth } from "./health";
import { logger } from "./lib/logger";

/**
 * Local dev server only (no AWS). This helps verify the backend package runs.
 * Real deployment uses AWS Lambda behind API Gateway (SAM template in infra/sam).
 */
const port = Number(process.env.PORT ?? 4000);

const server = http.createServer((req, res) => {
  const requestId = randomUUID();
  const start = Date.now();

  if (req.method === "GET" && req.url === "/v1/health") {
    const body = JSON.stringify(getHealth({ stage: "local", requestId }));
    res.writeHead(200, {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-request-id": requestId,
    });
    res.end(body);
    logger.info("request.end", {
      handler: "local.health",
      requestId,
      method: req.method,
      path: req.url,
      statusCode: 200,
      durationMs: Date.now() - start,
    });
    return;
  }

  res.writeHead(404, {
    "content-type": "application/json; charset=utf-8",
    "x-request-id": requestId,
  });
  res.end(JSON.stringify({ error: { code: "NOT_FOUND", message: "Not found", requestId } }));
  logger.warn("request.end", {
    handler: "local.notFound",
    requestId,
    method: req.method,
    path: req.url,
    statusCode: 404,
    durationMs: Date.now() - start,
  });
});

server.listen(port, () => {
  logger.info("local.server.start", { port, url: `http://localhost:${port}` });
});
