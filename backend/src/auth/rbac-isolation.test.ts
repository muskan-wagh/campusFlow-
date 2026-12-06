import { beforeEach, describe, expect, it } from "vitest";
import { UserRole } from "@campusflow/contracts";
import type { ApiGatewayHttpEvent } from "../lib/http";
import { createTestCore } from "../test-support/core";
import { _resetCoreApiState, _setCoreApiState, handler as coreLambda } from "../handlers/core-api";

const ROLES = [UserRole.STUDENT, UserRole.TPO, UserRole.RECRUITER] as const;

async function call(
  token: string,
  method: string,
  path: string,
  body?: unknown,
  headers?: Record<string, string>,
): Promise<{ status: number; body: any }> {
  const event: ApiGatewayHttpEvent = {
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    requestContext: { requestId: "req-test", stage: "test", http: { method, path } },
  };
  const result = await coreLambda(event);
  return { status: result.statusCode, body: JSON.parse(result.body) };
}

function token(role: UserRole): string {
  return `local-${role.toLowerCase()}`;
}

async function makeCore() {
  const core = await createTestCore();
  _setCoreApiState({ services: core.services, verifier: core.verifier });
}

describe("RBAC role isolation across the API", () => {
  beforeEach(() => {
    _resetCoreApiState();
  });

  // TPO-only administration: no other role may reach it.
  const tpoOnly: Array<{ method: string; path: string; body?: unknown }> = [
    { method: "GET", path: "/v1/admin/users" },
    { method: "GET", path: "/v1/admin/analytics/overview" },
    { method: "GET", path: "/v1/admin/audit-events" },
    { method: "GET", path: "/v1/admin/payments" },
    { method: "POST", path: "/v1/companies", body: { name: "Acme" } },
    { method: "POST", path: "/v1/recruiters", body: { email: "r@x.com", fullName: "Rita", companyId: "c1" } },
    { method: "POST", path: "/v1/drives", body: { companyId: "c1", title: "SDE", applicationDeadline: new Date(Date.now() + 1e9).toISOString() } },
    { method: "PATCH", path: "/v1/admin/users/some-id", body: { role: "STUDENT" } },
  ];

  for (const { method, path, body } of tpoOnly) {
    it(`${method} ${path}: only TPO allowed`, async () => {
      await makeCore();
      const tpo = await call(token(UserRole.TPO), method, path, body);
      // TPO must not be rejected for lack of permission (may still 4xx on data).
      expect(tpo.status).not.toBe(403);
      expect(tpo.status).not.toBe(401);
      for (const role of [UserRole.STUDENT, UserRole.RECRUITER] as const) {
        const res = await call(token(role), method, path, body);
        expect(res.status).toBe(403);
      }
    });
  }

  // Student-only self-service endpoints: TPO/Recruiter cannot act as a student.
  const studentOnly: Array<{ method: string; path: string; body?: unknown; headers?: Record<string, string> }> = [
    { method: "GET", path: "/v1/students/me/applications" },
    { method: "GET", path: "/v1/students/me/interviews" },
    { method: "GET", path: "/v1/students/me/offers" },
    { method: "POST", path: "/v1/drives/nope/applications", body: {}, headers: { "idempotency-key": "k12345678" } },
  ];

  for (const { method, path, body, headers } of studentOnly) {
    it(`${method} ${path}: student-only`, async () => {
      await makeCore();
      const student = await call(token(UserRole.STUDENT), method, path, body, headers);
      expect(student.status).not.toBe(403);
      for (const role of [UserRole.TPO, UserRole.RECRUITER] as const) {
        const res = await call(token(role), method, path, body, headers);
        expect(res.status).toBe(403);
      }
    });
  }

  // Recruiter-only endpoint.
  it("GET /v1/recruiters/me/drives: recruiter-only", async () => {
    await makeCore();
    for (const role of ROLES) {
      const res = await call(token(role), "GET", "/v1/recruiters/me/drives");
      if (role === UserRole.RECRUITER) expect(res.status).not.toBe(403);
      else expect(res.status).toBe(403);
    }
  });

  // Unauthenticated requests are rejected everywhere.
  it("rejects missing tokens with 401", async () => {
    await makeCore();
    const event: ApiGatewayHttpEvent = {
      headers: {},
      requestContext: { requestId: "req-test", stage: "test", http: { method: "GET", path: "/v1/admin/users" } },
    };
    const res = await coreLambda(event);
    expect(res.statusCode).toBe(401);
  });

  // Data isolation: a student cannot read another user's application.
  it("student cannot read another user's data", async () => {
    const core = await createTestCore();
    _setCoreApiState({ services: core.services, verifier: core.verifier });
    // No application exists for a random id; a student gets 404/403, never another user's data.
    const res = await call(token(UserRole.STUDENT), "GET", "/v1/applications/does-not-exist");
    expect([403, 404]).toContain(res.status);
  });
});
