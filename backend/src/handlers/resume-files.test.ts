import { beforeEach, describe, expect, it } from "vitest";
import { resumeFilesHandler, _resetResumeFilesHandlerState, _setResumeFilesHandlerState } from "./resume-files";
import { InMemoryUserRepository } from "../repositories/user-repository";
import { InMemoryFileRepository, InMemoryResumeAccessRepository } from "../repositories/file-repository";
import { InMemoryStudentProfileRepository } from "../repositories/student-profile-repository";
import { UserService } from "../services/user-service";
import { FakeS3PresignService } from "../services/s3-presign";
import type { JwtVerifier } from "../auth/jwt";
import type { AuthenticatedIdentity } from "../auth/context";

const student: AuthenticatedIdentity = {
  sub: "sub-student-1", email: "student@example.edu", emailVerified: true, tokenUse: "id", issuer: "iss", clientId: "c1", groups: [], rawClaims: {},
};
const otherStudent: AuthenticatedIdentity = { ...student, sub: "sub-student-2", email: "other@example.edu" };
const recruiter: AuthenticatedIdentity = { ...student, sub: "sub-recruiter-1", email: "rec@company.com", groups: ["RECRUITER"] };
const tpo: AuthenticatedIdentity = { ...student, sub: "sub-tpo-1", email: "tpo@college.edu", groups: ["TPO"] };

class FakeVerifier implements JwtVerifier {
  constructor(private identity: AuthenticatedIdentity) {}
  async verifyAuthorizationHeader() { return this.identity; }
}

function event(method: string, path: string, body?: unknown) {
  return { headers: { authorization: "Bearer x" }, body: body ? JSON.stringify(body) : undefined, requestContext: { requestId: "r1", stage: "test", http: { method, path } } };
}
const ctx = (method: string, path: string) => ({ requestId: "r1", stage: "test", method, path });

async function setup(identity: AuthenticatedIdentity) {
  const users = new InMemoryUserRepository();
  const files = new InMemoryFileRepository();
  const profiles = new InMemoryStudentProfileRepository();
  const access = new InMemoryResumeAccessRepository();
  const s3 = new FakeS3PresignService();
  const service = new UserService(users);
  _setResumeFilesHandlerState({ service, verifier: new FakeVerifier(identity), files, profiles, s3, access });
  await service.authenticateAndProvision(identity);
  return { users, files, profiles, access, s3, service };
}

describe("resume files handler", () => {
  beforeEach(() => { _resetResumeFilesHandlerState(); process.env.DOCUMENTS_BUCKET_NAME = "test-bucket"; });

  it("student gets presigned upload URL for valid PDF", async () => {
    const { s3 } = await setup(student);
    const res = await resumeFilesHandler(event("POST", "/v1/files/resume/upload-url", { fileName: "my resume.pdf", contentType: "application/pdf", sizeBytes: 1024 }), ctx("POST", "/v1/files/resume/upload-url"));
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.fileId).toBeTruthy();
    expect(body.method).toBe("PUT");
    expect(body.uploadUrl).toContain("s3.example.test");
    expect(body.requiredHeaders["Content-Type"]).toBe("application/pdf");
    expect(body.expiresInSeconds).toBe(300);
    expect(body.maxSizeBytes).toBe(5 * 1024 * 1024);
    expect(s3.puts).toHaveLength(1);
    expect(s3.puts[0].bucket).toBe("test-bucket");
    expect(s3.puts[0].key).toContain("resumes/");
    expect(s3.puts[0].contentLength).toBe(1024);
  });

  it("allows valid JPG and PNG upload URL requests", async () => {
    const { s3 } = await setup(student);
    const jpg = await resumeFilesHandler(event("POST", "/v1/files/resume/upload-url", { fileName: "resume.jpg", contentType: "image/jpeg", sizeBytes: 2048 }), ctx("POST", "/v1/files/resume/upload-url"));
    expect(jpg.statusCode).toBe(200);
    const jpgBody = JSON.parse(jpg.body);
    expect(jpgBody.requiredHeaders["Content-Type"]).toBe("image/jpeg");

    const png = await resumeFilesHandler(event("POST", "/v1/files/resume/upload-url", { fileName: "resume.png", contentType: "image/png", sizeBytes: 2048 }), ctx("POST", "/v1/files/resume/upload-url"));
    expect(png.statusCode).toBe(200);
    const pngBody = JSON.parse(png.body);
    expect(pngBody.requiredHeaders["Content-Type"]).toBe("image/png");
    expect(s3.puts).toHaveLength(2);
  });

  it("rejects DOCX, invalid mime type, and mismatched extension", async () => {
    await setup(student);
    await expect(
      resumeFilesHandler(event("POST", "/v1/files/resume/upload-url", { fileName: "resume.docx", contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", sizeBytes: 100 }), ctx("POST", "/v1/files/resume/upload-url"))
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      resumeFilesHandler(event("POST", "/v1/files/resume/upload-url", { fileName: "x.exe", contentType: "application/x-msdownload", sizeBytes: 100 }), ctx("POST", "/v1/files/resume/upload-url"))
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      resumeFilesHandler(event("POST", "/v1/files/resume/upload-url", { fileName: "resume.pdf", contentType: "image/png", sizeBytes: 100 }), ctx("POST", "/v1/files/resume/upload-url"))
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("rejects oversized files on upload URL creation", async () => {
    await setup(student);
    await expect(
      resumeFilesHandler(event("POST", "/v1/files/resume/upload-url", { fileName: "x.pdf", contentType: "application/pdf", sizeBytes: 6 * 1024 * 1024 }), ctx("POST", "/v1/files/resume/upload-url"))
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("student can complete upload and profile resumeFileId is set (PDF)", async () => {
    const { s3, profiles, service } = await setup(student);
    const create = await resumeFilesHandler(event("POST", "/v1/files/resume/upload-url", { fileName: "cv.pdf", contentType: "application/pdf", sizeBytes: 1234 }), ctx("POST", "/v1/files/resume/upload-url"));
    const created = JSON.parse(create.body);
    s3.headResult = { exists: true, contentLength: 1234, contentType: "application/pdf" };

    const complete = await resumeFilesHandler(event("POST", "/v1/files/resume/complete", { fileId: created.fileId }), ctx("POST", "/v1/files/resume/complete"));
    expect(complete.statusCode).toBe(200);
    const completed = JSON.parse(complete.body);
    expect(completed.file.status).toBe("UPLOADED");
    expect(completed.profileResumeFileId).toBe(created.fileId);

    const identity = student;
    const ctxUser = await service.authenticateAndProvision(identity);
    const profile = await profiles.get(ctxUser.user.userId);
    expect(profile?.resumeFileId).toBe(created.fileId);
  });

  it("complete fails when object was not uploaded to S3", async () => {
    const { s3 } = await setup(student);
    const create = await resumeFilesHandler(event("POST", "/v1/files/resume/upload-url", { fileName: "cv.pdf", contentType: "application/pdf", sizeBytes: 100 }), ctx("POST", "/v1/files/resume/upload-url"));
    const created = JSON.parse(create.body);
    s3.headResult = { exists: false };
    await expect(
      resumeFilesHandler(event("POST", "/v1/files/resume/complete", { fileId: created.fileId }), ctx("POST", "/v1/files/resume/complete"))
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("complete rejects mismatched/invalid uploaded object metadata (type/size)", async () => {
    const { s3 } = await setup(student);
    const create = await resumeFilesHandler(event("POST", "/v1/files/resume/upload-url", { fileName: "cv.pdf", contentType: "application/pdf", sizeBytes: 100 }), ctx("POST", "/v1/files/resume/upload-url"));
    const created = JSON.parse(create.body);

    s3.headResult = { exists: true, contentLength: 100, contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
    await expect(
      resumeFilesHandler(event("POST", "/v1/files/resume/complete", { fileId: created.fileId }), ctx("POST", "/v1/files/resume/complete"))
    ).rejects.toMatchObject({ statusCode: 400 });

    s3.headResult = { exists: true, contentLength: 999, contentType: "application/pdf" };
    await expect(
      resumeFilesHandler(event("POST", "/v1/files/resume/complete", { fileId: created.fileId }), ctx("POST", "/v1/files/resume/complete"))
    ).rejects.toMatchObject({ statusCode: 400 });

    s3.headResult = { exists: true, contentLength: 6 * 1024 * 1024, contentType: "application/pdf" };
    await expect(
      resumeFilesHandler(event("POST", "/v1/files/resume/complete", { fileId: created.fileId }), ctx("POST", "/v1/files/resume/complete"))
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("supports JPG/PNG completion when uploaded metadata is valid", async () => {
    const { s3 } = await setup(student);
    const jpg = await resumeFilesHandler(event("POST", "/v1/files/resume/upload-url", { fileName: "photo-id.jpg", contentType: "image/jpeg", sizeBytes: 500 }), ctx("POST", "/v1/files/resume/upload-url"));
    const jpgBody = JSON.parse(jpg.body);
    s3.headResult = { exists: true, contentLength: 500, contentType: "image/jpeg" };
    const jpgComplete = await resumeFilesHandler(event("POST", "/v1/files/resume/complete", { fileId: jpgBody.fileId }), ctx("POST", "/v1/files/resume/complete"));
    expect(jpgComplete.statusCode).toBe(200);

    const png = await resumeFilesHandler(event("POST", "/v1/files/resume/upload-url", { fileName: "scan.png", contentType: "image/png", sizeBytes: 600 }), ctx("POST", "/v1/files/resume/upload-url"));
    const pngBody = JSON.parse(png.body);
    s3.headResult = { exists: true, contentLength: 600, contentType: "image/png" };
    const pngComplete = await resumeFilesHandler(event("POST", "/v1/files/resume/complete", { fileId: pngBody.fileId }), ctx("POST", "/v1/files/resume/complete"));
    expect(pngComplete.statusCode).toBe(200);
  });

  it("unauthorized user cannot download another student's resume", async () => {
    // owner creates and completes
    const ownerState = await setup(student);
    const create = await resumeFilesHandler(event("POST", "/v1/files/resume/upload-url", { fileName: "cv.pdf", contentType: "application/pdf", sizeBytes: 100 }), ctx("POST", "/v1/files/resume/upload-url"));
    const created = JSON.parse(create.body);
    ownerState.s3.headResult = { exists: true, contentLength: 100, contentType: "application/pdf" };
    await resumeFilesHandler(event("POST", "/v1/files/resume/complete", { fileId: created.fileId }), ctx("POST", "/v1/files/resume/complete"));

    // other student tries to download
    _resetResumeFilesHandlerState();
    const users = new InMemoryUserRepository();
    const service = new UserService(users);
    _setResumeFilesHandlerState({ service, verifier: new FakeVerifier(otherStudent), files: ownerState.files, profiles: ownerState.profiles, s3: ownerState.s3, access: ownerState.access });
    await service.authenticateAndProvision(otherStudent);
    await expect(
      resumeFilesHandler(event("GET", `/v1/files/${created.fileId}/download-url`), ctx("GET", `/v1/files/${created.fileId}/download-url`))
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("owner and TPO can download; assigned recruiter can download; unassigned recruiter denied", async () => {
    const ownerState = await setup(student);
    const create = await resumeFilesHandler(event("POST", "/v1/files/resume/upload-url", { fileName: "cv.pdf", contentType: "application/pdf", sizeBytes: 100 }), ctx("POST", "/v1/files/resume/upload-url"));
    const created = JSON.parse(create.body);
    ownerState.s3.headResult = { exists: true, contentLength: 100, contentType: "application/pdf" };
    await resumeFilesHandler(event("POST", "/v1/files/resume/complete", { fileId: created.fileId }), ctx("POST", "/v1/files/resume/complete"));

    // owner
    _resetResumeFilesHandlerState();
    const ownerService = new UserService(new InMemoryUserRepository());
    _setResumeFilesHandlerState({ service: ownerService, verifier: new FakeVerifier(student), files: ownerState.files, profiles: ownerState.profiles, s3: ownerState.s3, access: ownerState.access });
    await ownerService.authenticateAndProvision(student);
    const ownerDl = await resumeFilesHandler(event("GET", `/v1/files/${created.fileId}/download-url`), ctx("GET", `/v1/files/${created.fileId}/download-url`));
    expect(ownerDl.statusCode).toBe(200);
    expect(JSON.parse(ownerDl.body).expiresInSeconds).toBe(300);

    // TPO
    _resetResumeFilesHandlerState();
    const tpoService = new UserService(new InMemoryUserRepository());
    _setResumeFilesHandlerState({ service: tpoService, verifier: new FakeVerifier(tpo), files: ownerState.files, profiles: ownerState.profiles, s3: ownerState.s3, access: ownerState.access });
    await tpoService.authenticateAndProvision(tpo);
    const tpoDl = await resumeFilesHandler(event("GET", `/v1/files/${created.fileId}/download-url`), ctx("GET", `/v1/files/${created.fileId}/download-url`));
    expect(tpoDl.statusCode).toBe(200);

    // unassigned recruiter denied
    _resetResumeFilesHandlerState();
    const recService = new UserService(new InMemoryUserRepository());
    _setResumeFilesHandlerState({ service: recService, verifier: new FakeVerifier(recruiter), files: ownerState.files, profiles: ownerState.profiles, s3: ownerState.s3, access: ownerState.access });
    const recUser = await recService.authenticateAndProvision(recruiter);
    await expect(
      resumeFilesHandler(event("GET", `/v1/files/${created.fileId}/download-url`), ctx("GET", `/v1/files/${created.fileId}/download-url`))
    ).rejects.toMatchObject({ statusCode: 403 });

    // assigned recruiter allowed (simulated assignment evidence)
    const fileRec = await ownerState.files.getById(created.fileId);
    expect(fileRec).not.toBeNull();
    ownerState.access.allow(recUser.user.userId, fileRec!.ownerId, created.fileId);
    const allowed = await resumeFilesHandler(event("GET", `/v1/files/${created.fileId}/download-url`), ctx("GET", `/v1/files/${created.fileId}/download-url`));
    expect(allowed.statusCode).toBe(200);
    const allowedBody = JSON.parse(allowed.body);
    expect(allowedBody.downloadUrl).toContain("s3.example.test");
  });
});
