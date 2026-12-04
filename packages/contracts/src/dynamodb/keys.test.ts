import { describe, expect, it } from "vitest";
import {
  CAMPUSFLOW_TABLE_NAME,
  applicationByStatusGsi2,
  applicationByStudentGsi1,
  applicationKey,
  applicationLookupKey,
  applicationUniquenessLockKey,
  auditByDateGsi2,
  auditEventKey,
  companyNameGsi1,
  driveCreatedGsi2,
  driveProfileKey,
  driveStatusGsi1,
  fileByOwnerGsi1,
  idempotencyRecordKey,
  interviewByStudentGsi1,
  interviewRoundKey,
  notificationKey,
  notificationUnreadGsi1,
  offerByStudentGsi1,
  offerKey,
  paymentByStatusGsi2,
  paymentKey,
  paymentLookupGsi1,
  recruiterAssignmentGsi1,
  recruiterAssignmentKey,
  refundKey,
  refundLookupGsi1,
  studentProfileKey,
  userCognitoLookupGsi2,
  userEmailLookupGsi1,
  userProfileKey,
  websocketConnectionKey,
  websocketConnectionLookupGsi1,
} from "./keys";

describe("DynamoDB key builders", () => {
  it("exposes the logical table name", () => {
    expect(CAMPUSFLOW_TABLE_NAME).toBe("CampusFlow");
  });

  it("builds user/profile keys", () => {
    expect(userProfileKey("u1")).toEqual({ PK: "USER#u1", SK: "PROFILE" });
    expect(studentProfileKey("u1")).toEqual({ PK: "USER#u1", SK: "PROFILE#STUDENT" });
    expect(userEmailLookupGsi1("  Student@Example.COM ")).toEqual({
      GSI1PK: "EMAIL#student@example.com",
      GSI1SK: "USER",
    });
    expect(userCognitoLookupGsi2("sub-123")).toEqual({
      GSI2PK: "COGNITO#sub-123",
      GSI2SK: "USER",
    });
  });

  it("builds drive and recruiter assignment keys", () => {
    expect(driveProfileKey("drv1")).toEqual({ PK: "DRIVE#drv1", SK: "PROFILE" });
    expect(driveStatusGsi1("PUBLISHED", "2026-12-31T18:30:00.000Z", "drv1")).toEqual({
      GSI1PK: "DRIVE_STATUS#PUBLISHED",
      GSI1SK: "DEADLINE#2026-12-31T18:30:00.000Z#DRIVE#drv1",
    });
    expect(driveCreatedGsi2("2026-12-01T10:00:00.000Z", "drv1")).toEqual({
      GSI2PK: "DRIVES",
      GSI2SK: "CREATED#2026-12-01T10:00:00.000Z#DRIVE#drv1",
    });
    expect(recruiterAssignmentKey("drv1", "rec1")).toEqual({
      PK: "DRIVE#drv1",
      SK: "ASSIGNMENT#RECRUITER#rec1",
    });
    expect(recruiterAssignmentGsi1("rec1", "drv1")).toEqual({
      GSI1PK: "USER#rec1",
      GSI1SK: "ASSIGNMENT#DRIVE#drv1",
    });
  });

  it("builds application keys including uniqueness lock and lookup", () => {
    expect(applicationKey("drv1", "app1")).toEqual({ PK: "DRIVE#drv1", SK: "APP#app1" });
    expect(applicationLookupKey("app1")).toEqual({ PK: "APP#app1", SK: "LOOKUP" });
    expect(applicationUniquenessLockKey("drv1", "stu1")).toEqual({
      PK: "DRIVE#drv1",
      SK: "APPLICANT#stu1",
    });
    expect(applicationByStudentGsi1("stu1", "2026-12-04T12:00:00.000Z", "app1")).toEqual({
      GSI1PK: "USER#stu1",
      GSI1SK: "APP#2026-12-04T12:00:00.000Z#app1",
    });
    expect(applicationByStatusGsi2("APPLIED", "2026-12-04T12:00:00.000Z", "app1")).toEqual({
      GSI2PK: "APP_STATUS#APPLIED",
      GSI2SK: "CREATED#2026-12-04T12:00:00.000Z#app1",
    });
  });

  it("builds interview/offer/file/notification/audit keys", () => {
    expect(interviewRoundKey("app1", "2026-12-10T09:00:00.000Z", "rnd1")).toEqual({
      PK: "APP#app1",
      SK: "ROUND#2026-12-10T09:00:00.000Z#rnd1",
    });
    expect(interviewByStudentGsi1("stu1", "2026-12-10T09:00:00.000Z", "rnd1")).toEqual({
      GSI1PK: "USER#stu1",
      GSI1SK: "INTERVIEW#2026-12-10T09:00:00.000Z#rnd1",
    });
    expect(offerKey("app1")).toEqual({ PK: "APP#app1", SK: "OFFER" });
    expect(offerByStudentGsi1("stu1", "2026-12-11T09:00:00.000Z", "off1")).toEqual({
      GSI1PK: "USER#stu1",
      GSI1SK: "OFFER#2026-12-11T09:00:00.000Z#off1",
    });
    expect(fileByOwnerGsi1("stu1", "2026-12-04T12:00:00.000Z", "file1")).toEqual({
      GSI1PK: "USER#stu1",
      GSI1SK: "FILE#2026-12-04T12:00:00.000Z#file1",
    });
    expect(notificationKey("stu1", "2026-12-04T12:00:00.000Z", "n1")).toEqual({
      PK: "USER#stu1",
      SK: "NOTIF#2026-12-04T12:00:00.000Z#n1",
    });
    expect(notificationUnreadGsi1("stu1", "2026-12-04T12:00:00.000Z", "n1")).toEqual({
      GSI1PK: "USER#stu1#NOTIF_UNREAD",
      GSI1SK: "2026-12-04T12:00:00.000Z#n1",
    });
    expect(auditEventKey("APPLICATION", "app1", "2026-12-04T12:00:00.000Z", "aud1")).toEqual({
      PK: "AUDIT#APPLICATION#app1",
      SK: "TIME#2026-12-04T12:00:00.000Z#aud1",
    });
    expect(auditByDateGsi2("2026-12-04", "2026-12-04T12:00:00.000Z", "aud1")).toEqual({
      GSI2PK: "AUDIT_DATE#2026-12-04",
      GSI2SK: "TIME#2026-12-04T12:00:00.000Z#aud1",
    });
  });

  it("builds payment/refund/websocket/idempotency keys", () => {
    expect(paymentKey("stu1", "2026-12-04T12:00:00.000Z", "pay1")).toEqual({
      PK: "USER#stu1",
      SK: "PAYMENT#2026-12-04T12:00:00.000Z#pay1",
    });
    expect(paymentLookupGsi1("pay1")).toEqual({ GSI1PK: "PAYMENT#pay1", GSI1SK: "PAYMENT" });
    expect(paymentByStatusGsi2("CAPTURED", "2026-12-04T12:00:00.000Z", "pay1")).toEqual({
      GSI2PK: "PAYMENT_STATUS#CAPTURED",
      GSI2SK: "CREATED#2026-12-04T12:00:00.000Z#pay1",
    });
    expect(refundKey("pay1", "2026-12-05T12:00:00.000Z", "ref1")).toEqual({
      PK: "PAYMENT#pay1",
      SK: "REFUND#2026-12-05T12:00:00.000Z#ref1",
    });
    expect(refundLookupGsi1("ref1")).toEqual({ GSI1PK: "REFUND#ref1", GSI1SK: "REFUND" });
    expect(websocketConnectionKey("stu1", "conn1")).toEqual({
      PK: "WS#USER#stu1",
      SK: "CONN#conn1",
    });
    expect(websocketConnectionLookupGsi1("conn1")).toEqual({
      GSI1PK: "WS#CONN#conn1",
      GSI1SK: "CONN",
    });
    expect(idempotencyRecordKey("stu1", "APPLY_TO_DRIVE", "idem-123")).toEqual({
      PK: "IDEMP#stu1#APPLY_TO_DRIVE",
      SK: "KEY#idem-123",
    });
  });

  it("normalizes company names for GSI keys", () => {
    expect(companyNameGsi1("  Acme   Corp  ", "c1").GSI1SK).toBe("COMPANY#acme corp#c1");
  });

  it("rejects empty key inputs", () => {
    expect(() => userProfileKey("")).toThrow(/userId must be a non-empty string/);
    expect(() => idempotencyRecordKey("u1", "OP", " ")).toThrow(/idempotencyKey/);
  });
});
