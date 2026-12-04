export const CAMPUSFLOW_TABLE_NAME = "CampusFlow";

export type DynamoKey = {
  PK: string;
  SK: string;
};

export type DynamoGsi1Key = {
  GSI1PK: string;
  GSI1SK: string;
};

export type DynamoGsi2Key = {
  GSI2PK: string;
  GSI2SK: string;
};

function assertNonEmpty(name: string, value: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${name} must be a non-empty string.`);
  }
  return value;
}

function normEmail(email: string): string {
  return assertNonEmpty("email", email).trim().toLowerCase();
}

function normName(name: string): string {
  return assertNonEmpty("name", name).trim().toLowerCase().replace(/\s+/g, " ");
}

// ---------------------------------------------------------------------------
// Users / profiles
// ---------------------------------------------------------------------------

export function userProfileKey(userId: string): DynamoKey {
  return { PK: `USER#${assertNonEmpty("userId", userId)}`, SK: "PROFILE" };
}

export function userEmailLookupGsi1(email: string): DynamoGsi1Key {
  return { GSI1PK: `EMAIL#${normEmail(email)}`, GSI1SK: "USER" };
}

export function userCognitoLookupGsi2(cognitoSub: string): DynamoGsi2Key {
  return { GSI2PK: `COGNITO#${assertNonEmpty("cognitoSub", cognitoSub)}`, GSI2SK: "USER" };
}

export function studentProfileKey(userId: string): DynamoKey {
  return { PK: `USER#${assertNonEmpty("userId", userId)}`, SK: "PROFILE#STUDENT" };
}

export function recruiterProfileKey(userId: string): DynamoKey {
  return { PK: `USER#${assertNonEmpty("userId", userId)}`, SK: "PROFILE#RECRUITER" };
}

// ---------------------------------------------------------------------------
// Companies / drives / recruiter assignments
// ---------------------------------------------------------------------------

export function companyProfileKey(companyId: string): DynamoKey {
  return { PK: `COMPANY#${assertNonEmpty("companyId", companyId)}`, SK: "PROFILE" };
}

export function companyNameGsi1(companyName: string, companyId: string): DynamoGsi1Key {
  return {
    GSI1PK: "COMPANY",
    GSI1SK: `COMPANY#${normName(companyName)}#${assertNonEmpty("companyId", companyId)}`,
  };
}

export function driveProfileKey(driveId: string): DynamoKey {
  return { PK: `DRIVE#${assertNonEmpty("driveId", driveId)}`, SK: "PROFILE" };
}

export function driveStatusGsi1(status: string, applicationDeadlineIso: string, driveId: string): DynamoGsi1Key {
  return {
    GSI1PK: `DRIVE_STATUS#${assertNonEmpty("status", status)}`,
    GSI1SK: `DEADLINE#${assertNonEmpty("applicationDeadlineIso", applicationDeadlineIso)}#DRIVE#${assertNonEmpty("driveId", driveId)}`,
  };
}

export function driveCreatedGsi2(createdAtIso: string, driveId: string): DynamoGsi2Key {
  return {
    GSI2PK: "DRIVES",
    GSI2SK: `CREATED#${assertNonEmpty("createdAtIso", createdAtIso)}#DRIVE#${assertNonEmpty("driveId", driveId)}`,
  };
}

export function recruiterAssignmentKey(driveId: string, recruiterId: string): DynamoKey {
  return {
    PK: `DRIVE#${assertNonEmpty("driveId", driveId)}`,
    SK: `ASSIGNMENT#RECRUITER#${assertNonEmpty("recruiterId", recruiterId)}`,
  };
}

export function recruiterAssignmentGsi1(recruiterId: string, driveId: string): DynamoGsi1Key {
  return {
    GSI1PK: `USER#${assertNonEmpty("recruiterId", recruiterId)}`,
    GSI1SK: `ASSIGNMENT#DRIVE#${assertNonEmpty("driveId", driveId)}`,
  };
}

// ---------------------------------------------------------------------------
// Applications
// ---------------------------------------------------------------------------

export function applicationKey(driveId: string, applicationId: string): DynamoKey {
  return {
    PK: `DRIVE#${assertNonEmpty("driveId", driveId)}`,
    SK: `APP#${assertNonEmpty("applicationId", applicationId)}`,
  };
}

export function applicationLookupKey(applicationId: string): DynamoKey {
  return { PK: `APP#${assertNonEmpty("applicationId", applicationId)}`, SK: "LOOKUP" };
}

export function applicationUniquenessLockKey(driveId: string, studentId: string): DynamoKey {
  return {
    PK: `DRIVE#${assertNonEmpty("driveId", driveId)}`,
    SK: `APPLICANT#${assertNonEmpty("studentId", studentId)}`,
  };
}

export function applicationByStudentGsi1(studentId: string, createdAtIso: string, applicationId: string): DynamoGsi1Key {
  return {
    GSI1PK: `USER#${assertNonEmpty("studentId", studentId)}`,
    GSI1SK: `APP#${assertNonEmpty("createdAtIso", createdAtIso)}#${assertNonEmpty("applicationId", applicationId)}`,
  };
}

export function applicationByStatusGsi2(status: string, createdAtIso: string, applicationId: string): DynamoGsi2Key {
  return {
    GSI2PK: `APP_STATUS#${assertNonEmpty("status", status)}`,
    GSI2SK: `CREATED#${assertNonEmpty("createdAtIso", createdAtIso)}#${assertNonEmpty("applicationId", applicationId)}`,
  };
}

// ---------------------------------------------------------------------------
// Interviews / offers
// ---------------------------------------------------------------------------

export function interviewRoundKey(applicationId: string, scheduledAtIso: string, roundId: string): DynamoKey {
  return {
    PK: `APP#${assertNonEmpty("applicationId", applicationId)}`,
    SK: `ROUND#${assertNonEmpty("scheduledAtIso", scheduledAtIso)}#${assertNonEmpty("roundId", roundId)}`,
  };
}

export function interviewByStudentGsi1(studentId: string, scheduledAtIso: string, roundId: string): DynamoGsi1Key {
  return {
    GSI1PK: `USER#${assertNonEmpty("studentId", studentId)}`,
    GSI1SK: `INTERVIEW#${assertNonEmpty("scheduledAtIso", scheduledAtIso)}#${assertNonEmpty("roundId", roundId)}`,
  };
}

export function offerKey(applicationId: string): DynamoKey {
  return { PK: `APP#${assertNonEmpty("applicationId", applicationId)}`, SK: "OFFER" };
}

export function offerByStudentGsi1(studentId: string, createdAtIso: string, offerId: string): DynamoGsi1Key {
  return {
    GSI1PK: `USER#${assertNonEmpty("studentId", studentId)}`,
    GSI1SK: `OFFER#${assertNonEmpty("createdAtIso", createdAtIso)}#${assertNonEmpty("offerId", offerId)}`,
  };
}

// ---------------------------------------------------------------------------
// Files / notifications / audit
// ---------------------------------------------------------------------------

export function fileMetadataKey(fileId: string): DynamoKey {
  return { PK: `FILE#${assertNonEmpty("fileId", fileId)}`, SK: "META" };
}

export function fileByOwnerGsi1(ownerId: string, createdAtIso: string, fileId: string): DynamoGsi1Key {
  return {
    GSI1PK: `USER#${assertNonEmpty("ownerId", ownerId)}`,
    GSI1SK: `FILE#${assertNonEmpty("createdAtIso", createdAtIso)}#${assertNonEmpty("fileId", fileId)}`,
  };
}

export function notificationKey(userId: string, createdAtIso: string, notificationId: string): DynamoKey {
  return {
    PK: `USER#${assertNonEmpty("userId", userId)}`,
    SK: `NOTIF#${assertNonEmpty("createdAtIso", createdAtIso)}#${assertNonEmpty("notificationId", notificationId)}`,
  };
}

export function notificationUnreadGsi1(userId: string, createdAtIso: string, notificationId: string): DynamoGsi1Key {
  return {
    GSI1PK: `USER#${assertNonEmpty("userId", userId)}#NOTIF_UNREAD`,
    GSI1SK: `${assertNonEmpty("createdAtIso", createdAtIso)}#${assertNonEmpty("notificationId", notificationId)}`,
  };
}

export function auditEventKey(entityType: string, entityId: string, occurredAtIso: string, auditId: string): DynamoKey {
  return {
    PK: `AUDIT#${assertNonEmpty("entityType", entityType)}#${assertNonEmpty("entityId", entityId)}`,
    SK: `TIME#${assertNonEmpty("occurredAtIso", occurredAtIso)}#${assertNonEmpty("auditId", auditId)}`,
  };
}

export function auditByDateGsi2(yyyyMmDd: string, occurredAtIso: string, auditId: string): DynamoGsi2Key {
  return {
    GSI2PK: `AUDIT_DATE#${assertNonEmpty("yyyyMmDd", yyyyMmDd)}`,
    GSI2SK: `TIME#${assertNonEmpty("occurredAtIso", occurredAtIso)}#${assertNonEmpty("auditId", auditId)}`,
  };
}

// ---------------------------------------------------------------------------
// Payments / refunds / websocket / idempotency
// ---------------------------------------------------------------------------

export function paymentKey(userId: string, createdAtIso: string, paymentId: string): DynamoKey {
  return {
    PK: `USER#${assertNonEmpty("userId", userId)}`,
    SK: `PAYMENT#${assertNonEmpty("createdAtIso", createdAtIso)}#${assertNonEmpty("paymentId", paymentId)}`,
  };
}

export function paymentLookupGsi1(paymentId: string): DynamoGsi1Key {
  return { GSI1PK: `PAYMENT#${assertNonEmpty("paymentId", paymentId)}`, GSI1SK: "PAYMENT" };
}

export function paymentByStatusGsi2(status: string, createdAtIso: string, paymentId: string): DynamoGsi2Key {
  return {
    GSI2PK: `PAYMENT_STATUS#${assertNonEmpty("status", status)}`,
    GSI2SK: `CREATED#${assertNonEmpty("createdAtIso", createdAtIso)}#${assertNonEmpty("paymentId", paymentId)}`,
  };
}

export function refundKey(paymentId: string, createdAtIso: string, refundId: string): DynamoKey {
  return {
    PK: `PAYMENT#${assertNonEmpty("paymentId", paymentId)}`,
    SK: `REFUND#${assertNonEmpty("createdAtIso", createdAtIso)}#${assertNonEmpty("refundId", refundId)}`,
  };
}

export function refundLookupGsi1(refundId: string): DynamoGsi1Key {
  return { GSI1PK: `REFUND#${assertNonEmpty("refundId", refundId)}`, GSI1SK: "REFUND" };
}

export function websocketConnectionKey(userId: string, connectionId: string): DynamoKey {
  return {
    PK: `WS#USER#${assertNonEmpty("userId", userId)}`,
    SK: `CONN#${assertNonEmpty("connectionId", connectionId)}`,
  };
}

export function websocketConnectionLookupGsi1(connectionId: string): DynamoGsi1Key {
  return { GSI1PK: `WS#CONN#${assertNonEmpty("connectionId", connectionId)}`, GSI1SK: "CONN" };
}

export function idempotencyRecordKey(actorId: string, operation: string, idempotencyKey: string): DynamoKey {
  return {
    PK: `IDEMP#${assertNonEmpty("actorId", actorId)}#${assertNonEmpty("operation", operation)}`,
    SK: `KEY#${assertNonEmpty("idempotencyKey", idempotencyKey)}`,
  };
}
