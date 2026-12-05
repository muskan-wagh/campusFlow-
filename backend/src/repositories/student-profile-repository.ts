import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { studentProfileKey, userEmailLookupGsi1, userCognitoLookupGsi2 } from "@campusflow/contracts";
import type { StudentProfileView, UpsertStudentProfileRequest } from "@campusflow/contracts";

export interface StudentProfileRepository {
  get(userId: string): Promise<StudentProfileView | null>;
  put(userId: string, email: string, cognitoSub: string, input: UpsertStudentProfileRequest): Promise<StudentProfileView>;
  setResumeFileId(userId: string, email: string, cognitoSub: string, resumeFileId: string): Promise<StudentProfileView>;
}

export function computeCompletion(p: { fullName?: string; phone?: string; department?: string; graduationYear?: number | null; cgpa?: number | null; skills?: string[]; resumeFileId?: string }): { completionPercentage: number; missingFields: string[] } {
  const checks: Array<[string, boolean]> = [
    ["fullName", Boolean(p.fullName && p.fullName.trim())],
    ["phone", Boolean(p.phone && p.phone.trim())],
    ["department", Boolean(p.department && p.department.trim())],
    ["graduationYear", typeof p.graduationYear === "number"],
    ["cgpa", typeof p.cgpa === "number"],
    ["skills", Array.isArray(p.skills) && p.skills.length > 0],
    ["resumeFileId", Boolean(p.resumeFileId && p.resumeFileId.trim())],
  ];
  const missing = checks.filter(([, ok]) => !ok).map(([name]) => name);
  const completionPercentage = Math.round(((checks.length - missing.length) / checks.length) * 100);
  return { completionPercentage, missingFields: missing };
}

export function validateProfileInput(input: UpsertStudentProfileRequest): { ok: true; value: RequiredForValidation } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const fullName = input.fullName?.trim();
  const phone = input.phone?.trim();
  const department = input.department?.trim();
  const graduationYear = input.graduationYear;
  const cgpa = input.cgpa;
  const skills = input.skills?.map((s) => s.trim()).filter(Boolean);
  const resumeFileId = input.resumeFileId?.trim();

  if (fullName !== undefined && (fullName.length < 1 || fullName.length > 100)) errors.fullName = "Full name must be 1-100 characters";
  if (phone !== undefined && phone.length > 0 && !/^\+?[0-9\- ]{7,20}$/.test(phone)) errors.phone = "Phone must be a valid number";
  if (department !== undefined && (department.length < 1 || department.length > 100)) errors.department = "Department must be 1-100 characters";
  if (graduationYear !== undefined && (!Number.isInteger(graduationYear) || graduationYear < 1990 || graduationYear > 2100)) errors.graduationYear = "Graduation year must be a valid year";
  if (cgpa !== undefined && (typeof cgpa !== "number" || Number.isNaN(cgpa) || cgpa < 0 || cgpa > 10)) errors.cgpa = "CGPA must be between 0 and 10";
  if (skills !== undefined && (skills.length > 30 || skills.some((s) => s.length > 50))) errors.skills = "Skills must be up to 30 items, 50 chars each";
  if (resumeFileId !== undefined && resumeFileId.length > 200) errors.resumeFileId = "resumeFileId is too long";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { fullName, phone, department, graduationYear, cgpa, skills, resumeFileId } };
}

type RequiredForValidation = {
  fullName?: string; phone?: string; department?: string; graduationYear?: number; cgpa?: number; skills?: string[]; resumeFileId?: string;
};

export class DynamoDbStudentProfileRepository implements StudentProfileRepository {
  constructor(private readonly doc: DynamoDBDocumentClient, private readonly tableName: string) {}

  async get(userId: string): Promise<StudentProfileView | null> {
    const res = await this.doc.send(new GetCommand({ TableName: this.tableName, Key: studentProfileKey(userId) }));
    return res.Item ? toView(res.Item as Record<string, unknown>) : null;
  }

  async put(userId: string, email: string, cognitoSub: string, input: UpsertStudentProfileRequest): Promise<StudentProfileView> {
    const existing = await this.get(userId);
    const now = new Date().toISOString();
    const merged = {
      fullName: input.fullName?.trim() ?? existing?.fullName ?? "",
      phone: input.phone?.trim() ?? existing?.phone ?? "",
      department: input.department?.trim() ?? existing?.department ?? "",
      graduationYear: input.graduationYear ?? existing?.graduationYear ?? null,
      cgpa: input.cgpa ?? existing?.cgpa ?? null,
      skills: input.skills?.map(s => s.trim()).filter(Boolean) ?? existing?.skills ?? [],
      resumeFileId: input.resumeFileId?.trim() ?? existing?.resumeFileId,
    };
    const { completionPercentage } = computeCompletion(merged);
    const key = studentProfileKey(userId);
    const item: Record<string, unknown> = {
      ...key,
      // keep GSI attrs on profile record for convenience (also present on USER profile record)
      ...userEmailLookupGsi1(email),
      ...userCognitoLookupGsi2(cognitoSub),
      entityType: "STUDENT_PROFILE",
      userId,
      email,
      ...merged,
      completionPercentage,
      createdAt: (existing as (StudentProfileView & { createdAt?: string }) | null)?.createdAt ?? now,
      updatedAt: now,
    };
    await this.doc.send(new PutCommand({ TableName: this.tableName, Item: item }));
    return toView(item);
  }

  async setResumeFileId(userId: string, email: string, cognitoSub: string, resumeFileId: string): Promise<StudentProfileView> {
    return this.put(userId, email, cognitoSub, { resumeFileId });
  }
}

function toView(item: Record<string, unknown>): StudentProfileView {
  return {
    userId: String(item.userId ?? ""),
    fullName: String(item.fullName ?? ""),
    phone: String(item.phone ?? ""),
    email: String(item.email ?? ""),
    department: String(item.department ?? ""),
    graduationYear: typeof item.graduationYear === "number" ? item.graduationYear : null,
    cgpa: typeof item.cgpa === "number" ? item.cgpa : null,
    skills: Array.isArray(item.skills) ? item.skills.filter((s): s is string => typeof s === "string") : [],
    resumeFileId: typeof item.resumeFileId === "string" && item.resumeFileId ? item.resumeFileId : undefined,
    completionPercentage: typeof item.completionPercentage === "number" ? item.completionPercentage : 0,
    updatedAt: String(item.updatedAt ?? ""),
  };
}

export class InMemoryStudentProfileRepository implements StudentProfileRepository {
  private store = new Map<string, StudentProfileView>();
  async get(userId: string) { return this.store.get(userId) ?? null; }
  async put(userId: string, email: string, _cognitoSub: string, input: UpsertStudentProfileRequest) {
    const existing = await this.get(userId);
    const merged = {
      fullName: input.fullName?.trim() ?? existing?.fullName ?? "",
      phone: input.phone?.trim() ?? existing?.phone ?? "",
      department: input.department?.trim() ?? existing?.department ?? "",
      graduationYear: input.graduationYear ?? existing?.graduationYear ?? null,
      cgpa: input.cgpa ?? existing?.cgpa ?? null,
      skills: input.skills?.map(s => s.trim()).filter(Boolean) ?? existing?.skills ?? [],
      resumeFileId: input.resumeFileId?.trim() ?? existing?.resumeFileId,
    };
    const { completionPercentage } = computeCompletion(merged);
    const view: StudentProfileView = { userId, email, ...merged, completionPercentage, updatedAt: new Date().toISOString() };
    this.store.set(userId, view);
    return view;
  }
  async setResumeFileId(userId: string, email: string, cognitoSub: string, resumeFileId: string) {
    return this.put(userId, email, cognitoSub, { resumeFileId });
  }
}
