import { describe, expect, it, vi } from "vitest";
import { UserRole } from "@campusflow/contracts";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { DynamoDbEntityStore } from "./entity-store";
import { DynamoDbFileRepository } from "../repositories/file-repository";
import { DynamoDbStudentProfileRepository } from "../repositories/student-profile-repository";
import { DynamoDbUserRepository } from "../repositories/user-repository";

function mockDoc(...responses: unknown[]) {
  const send = vi.fn();
  for (const response of responses) send.mockResolvedValueOnce(response);
  return { send } as unknown as DynamoDBDocumentClient & { send: ReturnType<typeof vi.fn> };
}

const userItem = {
  PK: "USER#u1",
  SK: "PROFILE",
  userId: "u1",
  cognitoSub: "sub-1",
  email: "student@example.com",
  role: UserRole.STUDENT,
  status: "ACTIVE",
  name: "Sam",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("DynamoDbEntityStore", () => {
  it("gets, puts, deletes and queries with cursors", async () => {
    const doc = mockDoc(
      { Item: { PK: "A", SK: "B" } },
      {},
      {},
      {},
      { Items: [{ PK: "A", SK: "B" }], LastEvaluatedKey: { PK: "A", SK: "B" } },
      { Items: [] },
      { Items: [{ PK: "A", SK: "B" }] },
      { Items: [] },
      {},
    );
    const store = new DynamoDbEntityStore(doc, "Table");
    expect(await store.get("A", "B")).toEqual({ PK: "A", SK: "B" });
    expect(await store.get("missing", "x")).toBeNull();
    await store.put({ PK: "A", SK: "B" });
    await store.put({ PK: "A", SK: "B" }, { ifNotExists: true });
    const page = await store.query("A", "B", { limit: 10 });
    expect(page.nextCursor).toBeDefined();
    const next = await store.query("A", undefined, { cursor: page.nextCursor });
    expect(next.items).toHaveLength(0);
    expect((await store.queryGsi1("G", "P")).items).toHaveLength(1);
    await store.delete("A", "B");
    expect(doc.send).toHaveBeenCalledTimes(8);
  });

  it("maps conditional failures to conflicts and rethrows other errors", async () => {
    const conditional = mockDoc();
    conditional.send.mockRejectedValueOnce(Object.assign(new Error("exists"), { name: "ConditionalCheckFailedException" }));
    const store = new DynamoDbEntityStore(conditional, "Table");
    await expect(store.put({ PK: "A", SK: "B" }, { ifNotExists: true })).rejects.toMatchObject({ code: "CONFLICT" });

    const broken = mockDoc();
    broken.send.mockRejectedValueOnce(new Error("boom"));
    await expect(new DynamoDbEntityStore(broken, "Table").put({ PK: "A", SK: "B" })).rejects.toThrow("boom");
  });
});

describe("DynamoDbStudentProfileRepository", () => {
  it("gets and merges profile updates", async () => {
    const doc = mockDoc(
      { Item: { ...userItem, fullName: "Sam", completionPercentage: 20 } },
      {},
    );
    const repo = new DynamoDbStudentProfileRepository(doc, "Table");
    const existing = await repo.get("u1");
    expect(existing?.fullName).toBe("Sam");
    const updated = await repo.setResumeFileId("u1", "student@example.com", "sub-1", "file-1");
    expect(updated.resumeFileId).toBe("file-1");
    expect(updated.completionPercentage).toBeGreaterThan(0);
  });

  it("returns null when a profile does not exist", async () => {
    const repo = new DynamoDbStudentProfileRepository(mockDoc({}), "Table");
    expect(await repo.get("missing")).toBeNull();
  });
});

describe("DynamoDbUserRepository", () => {
  it("finds, creates, lists and updates users", async () => {
    const doc = mockDoc(
      { Items: [userItem] },
      { Item: userItem },
      { Items: [{ ...userItem, role: "RECRUITER" }] },
      { Item: userItem },
      { Item: userItem },
      { Attributes: { ...userItem, name: "Updated" } },
    );
    const repo = new DynamoDbUserRepository(doc, "Table");
    expect((await repo.getByCognitoSub("sub-1"))?.userId).toBe("u1");
    expect((await repo.getById("u1"))?.email).toBe("student@example.com");
    expect(await repo.listUsers()).toHaveLength(1);
    expect(await repo.getStudentProfile("u1")).toMatchObject({ resumeUploaded: false });
    expect((await repo.updateUserBasics("u1", { name: "Updated" }))?.name).toBe("Updated");
  });

  it("creates missing users, student profile and directory records", async () => {
    const doc = mockDoc(
      { Items: [] },
      {},
      {},
      {},
      { Items: [] },
      {},
    );
    const repo = new DynamoDbUserRepository(doc, "Table");
    const created = await repo.createUserIfMissing({ cognitoSub: "new-sub", email: "NEW@example.com", role: UserRole.STUDENT, name: "New" });
    expect(created.userId).toHaveLength(32);
    expect(doc.send).toHaveBeenCalledTimes(4);
  });

  it("retries after a creation race and handles condition failures", async () => {
    const race = mockDoc();
    race.send
      .mockResolvedValueOnce({ Items: [] })
      .mockRejectedValueOnce(Object.assign(new Error("race"), { name: "ConditionalCheckFailedException" }))
      .mockResolvedValueOnce({ Items: [userItem] });
    const repo = new DynamoDbUserRepository(race, "Table");
    const existing = await repo.createUserIfMissing({ cognitoSub: "sub-1", email: "student@example.com", role: UserRole.STUDENT });
    expect(existing.userId).toBe("u1");

    const failed = mockDoc();
    failed.send.mockRejectedValueOnce(new Error("network"));
    await expect(new DynamoDbUserRepository(failed, "Table").getByCognitoSub("x")).rejects.toThrow("network");
  });
});

describe("DynamoDbFileRepository and resume access", () => {
  it("creates pending files and marks them uploaded", async () => {
    const doc = mockDoc(
      {},
      {
        Attributes: {
          PK: "FILE#f1", SK: "META", fileId: "f1", ownerId: "u1", kind: "RESUME",
          bucket: "b", s3Key: "resumes/x.pdf", originalFileName: "cv.pdf", contentType: "application/pdf",
          sizeBytes: 10, uploadStatus: "UPLOADED", createdAt: "2026-01-01", updatedAt: "2026-01-01",
        },
      },
      { Item: { fileId: "f1", ownerId: "u1", kind: "RESUME", bucket: "b", s3Key: "k", originalFileName: "cv.pdf", contentType: "application/pdf", sizeBytes: 10, uploadStatus: "UPLOADED" } },
    );
    const repo = new DynamoDbFileRepository(doc, "Table");
    const pending = await repo.createPendingResume({ fileId: "f1", ownerId: "u1", bucket: "b", s3Key: "k", fileName: "cv.pdf", contentType: "application/pdf", sizeBytes: 10 });
    expect(pending.uploadStatus).toBe("PENDING_UPLOAD");
    const uploaded = await repo.markResumeUploaded("f1", "u1", "2026-01-01", 10);
    expect(uploaded.uploadStatus).toBe("UPLOADED");
    expect((await repo.getById("f1"))?.fileName).toBe("cv.pdf");
  });

  it("throws when the upload update returns no attributes", async () => {
    const repo = new DynamoDbFileRepository(mockDoc({}), "Table");
    await expect(repo.markResumeUploaded("f1", "u1", "now")).rejects.toThrow(/no attributes/i);
  });
});
