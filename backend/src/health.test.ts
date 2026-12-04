import { describe, expect, it } from "vitest";
import { getHealth } from "./health";
import { healthHandler } from "./handlers/health";

describe("getHealth", () => {
  it("returns ok health response with stage", () => {
    const result = getHealth({ stage: "test", requestId: "req-123" });
    expect(result.status).toBe("ok");
    expect(result.service).toBe("campusflow-api");
    expect(result.stage).toBe("test");
    expect(result.requestId).toBe("req-123");
    expect(typeof result.timestamp).toBe("string");
  });

  it("defaults stage to local when not provided", () => {
    const result = getHealth();
    expect(result.stage).toBe("local");
    expect(result.requestId).toBeUndefined();
  });
});

describe("healthHandler (Lambda)", () => {
  it("returns 200 with JSON health payload and request id header", async () => {
    const response = await healthHandler(
      {
        headers: {},
        requestContext: {
          requestId: "aws-req-1",
          stage: "$default",
          http: { method: "GET", path: "/v1/health" },
        },
      },
      { requestId: "aws-req-1", stage: "dev", method: "GET", path: "/v1/health" },
    );

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.headers["x-request-id"]).toBe("aws-req-1");

    const body = JSON.parse(response.body) as Record<string, unknown>;
    expect(body.status).toBe("ok");
    expect(body.service).toBe("campusflow-api");
    expect(body.stage).toBe("dev");
    expect(body.requestId).toBe("aws-req-1");
    expect(typeof body.timestamp).toBe("string");
  });
});
