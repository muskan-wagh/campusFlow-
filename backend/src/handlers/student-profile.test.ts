import { beforeEach, describe, expect, it } from "vitest";
import { studentProfileHandler, _resetStudentProfileHandlerState, _setStudentProfileHandlerState } from "./student-profile";
import { InMemoryUserRepository } from "../repositories/user-repository";
import { InMemoryStudentProfileRepository, computeCompletion, validateProfileInput } from "../repositories/student-profile-repository";
import { UserService } from "../services/user-service";
import type { JwtVerifier } from "../auth/jwt";
import type { AuthenticatedIdentity } from "../auth/context";

const identity: AuthenticatedIdentity = {
  sub: "sub-student-1",
  email: "student@example.edu",
  emailVerified: true,
  tokenUse: "id",
  issuer: "iss",
  clientId: "c1",
  groups: [],
  rawClaims: {},
};
const recruiterIdentity: AuthenticatedIdentity = { ...identity, sub: "sub-rec-1", email: "rec@company.com", groups: ["RECRUITER"] };

class FakeVerifier implements JwtVerifier {
  constructor(private identity: AuthenticatedIdentity) {}
  async verifyAuthorizationHeader() { return this.identity; }
}

function event(method: string, path: string, body?: unknown) {
  return { headers: { authorization: "Bearer x" }, body: body ? JSON.stringify(body) : undefined, requestContext: { requestId: "r1", stage: "test", http: { method, path } } };
}
const ctx = { requestId: "r1", stage: "test", method: "GET", path: "/v1/students/me/profile" };

describe("student profile validation/completion", () => {
  it("computes completion percentage", () => {
    const r = computeCompletion({ fullName: "A", phone: "+919999999999", department: "CSE", graduationYear: 2026, cgpa: 8.2, skills: ["TS"], resumeFileId: "f1" });
    expect(r.completionPercentage).toBe(100);
    expect(r.missingFields).toEqual([]);
  });
  it("rejects invalid cgpa", () => {
    const r = validateProfileInput({ cgpa: 11 });
    expect(r.ok).toBe(false);
  });
});

describe("studentProfileHandler", () => {
  beforeEach(() => { _resetStudentProfileHandlerState(); });

  it("student can update own profile and read it back", async () => {
    const users = new InMemoryUserRepository();
    const profiles = new InMemoryStudentProfileRepository();
    const service = new UserService(users);
    _setStudentProfileHandlerState({ service, profiles, verifier: new FakeVerifier(identity) });
    // provision
    await service.authenticateAndProvision(identity);

    const put = await studentProfileHandler(event("PUT", "/v1/students/me/profile", { fullName: "Mahi", department: "CSE", graduationYear: 2026, cgpa: 8.5, skills: ["React"] }), { ...ctx, method: "PUT" });
    expect(put.statusCode).toBe(200);
    const saved = JSON.parse(put.body);
    expect(saved.fullName).toBe("Mahi");
    expect(saved.completionPercentage).toBeGreaterThan(0);

    const get = await studentProfileHandler(event("GET", "/v1/students/me/profile"), ctx);
    const got = JSON.parse(get.body);
    expect(got.fullName).toBe("Mahi");
    expect(got.email).toBe("student@example.edu");
  });

  it("blocks recruiter from student profile endpoint", async () => {
    const users = new InMemoryUserRepository();
    const profiles = new InMemoryStudentProfileRepository();
    const service = new UserService(users);
    _setStudentProfileHandlerState({ service, profiles, verifier: new FakeVerifier(recruiterIdentity) });
    await expect(studentProfileHandler(event("GET", "/v1/students/me/profile"), ctx)).rejects.toMatchObject({ statusCode: 403 });
  });
});
