import http from "node:http";
import { getHealth } from "./health";

/**
 * Local dev server only (no AWS). This helps verify the backend package runs.
 * Real deployment uses AWS Lambda behind API Gateway (later SAM tasks).
 */
const port = Number(process.env.PORT ?? 4000);

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/v1/health") {
    const body = JSON.stringify(getHealth());
    res.writeHead(200, { "content-type": "application/json" });
    res.end(body);
    return;
  }

  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ message: "Not found" }));
});

server.listen(port, () => {
  console.log(`CampusFlow backend local server listening on http://localhost:${port}`);
});
