import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestCore, type TestCore } from "../test-support/core";
import { _resetWsHandlerState, _setWsHandlerState, wsHandler } from "./ws";

describe("websocket handler", () => {
  let core: TestCore;

  beforeEach(async () => {
    _resetWsHandlerState();
    core = await createTestCore();
    _setWsHandlerState({ services: core.services, verifier: core.verifier });
  });

  afterEach(() => {
    _resetWsHandlerState();
  });

  it("requires a connectionId", async () => {
    const result = await wsHandler({ requestContext: { routeKey: "$connect" } });
    expect(result.statusCode).toBe(400);
  });

  it("stores authenticated connections and removes them on disconnect", async () => {
    const connect = await wsHandler({
      requestContext: { connectionId: "conn-1", routeKey: "$connect" },
      queryStringParameters: { token: "local-student" },
    });
    expect(connect.statusCode).toBe(200);

    const stored = await core.services.store.queryGsi1<{ PK: string; SK: string; userId: string }>("WS#CONN#conn-1", "CONN");
    expect(stored.items).toHaveLength(1);
    const userId = stored.items[0].userId;
    expect(userId).toBeTruthy();

    const disconnect = await wsHandler({ requestContext: { connectionId: "conn-1", routeKey: "$disconnect" } });
    expect(disconnect.statusCode).toBe(200);
    const after = await core.services.store.queryGsi1("WS#CONN#conn-1", "CONN");
    expect(after.items).toHaveLength(0);
  });

  it("accepts bearer authorization headers on connect", async () => {
    const result = await wsHandler({
      requestContext: { connectionId: "conn-2", routeKey: "$connect" },
      headers: { Authorization: "Bearer local-tpo" },
    });
    expect(result.statusCode).toBe(200);
    const stored = await core.services.store.queryGsi1<{ userId: string }>("WS#CONN#conn-2", "CONN");
    expect(stored.items).toHaveLength(1);
  });

  it("rejects unauthenticated connections", async () => {
    const missing = await wsHandler({ requestContext: { connectionId: "conn-3", routeKey: "$connect" } });
    expect(missing.statusCode).toBe(401);
    const invalid = await wsHandler({
      requestContext: { connectionId: "conn-3", routeKey: "$connect" },
      queryStringParameters: { token: "not-a-token" },
    });
    expect(invalid.statusCode).toBe(401);
  });

  it("ignores unknown routes and disconnect for unknown connections", async () => {
    const ignored = await wsHandler({ requestContext: { connectionId: "conn-4", routeKey: "message" } });
    expect(ignored.statusCode).toBe(200);
    const disconnect = await wsHandler({ requestContext: { connectionId: "conn-unknown", routeKey: "$disconnect" } });
    expect(disconnect.statusCode).toBe(200);
  });
});
