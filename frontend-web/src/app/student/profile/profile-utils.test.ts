import { describe, expect, it } from "vitest";
import { normalizeProfilePayload, validateProfileForm, validateResumeFile } from "./profile-utils";

describe("validateProfileForm", () => {
  it("requires full name and validates field formats", () => {
    const errors = validateProfileForm({
      fullName: "",
      phone: "bad",
      department: "CSE",
      graduationYear: "20",
      cgpa: "11",
      skills: "React",
    });
    expect(errors.fullName).toBeTruthy();
    expect(errors.phone).toBeTruthy();
    expect(errors.graduationYear).toBeTruthy();
    expect(errors.cgpa).toBeTruthy();
  });

  it("accepts a valid profile form", () => {
    const errors = validateProfileForm({
      fullName: "Mahi Student",
      phone: "+919876543210",
      department: "Computer Science",
      graduationYear: "2026",
      cgpa: "8.5",
      skills: "React, TypeScript, SQL",
    });
    expect(errors).toEqual({});
  });
});

describe("normalizeProfilePayload", () => {
  it("trims values and converts numeric fields", () => {
    expect(normalizeProfilePayload({
      fullName: " Mahi ",
      phone: " 99999 ",
      department: " CSE ",
      graduationYear: "2026",
      cgpa: "8.25",
      skills: "React, TypeScript,, SQL ",
    })).toEqual({
      fullName: "Mahi",
      phone: "99999",
      department: "CSE",
      graduationYear: 2026,
      cgpa: 8.25,
      skills: ["React", "TypeScript", "SQL"],
    });
  });
});

describe("validateResumeFile", () => {
  it("accepts PDF/JPG/PNG within size limit", () => {
    expect(validateResumeFile({ name: "resume.pdf", type: "application/pdf", size: 1024 })).toBeNull();
    expect(validateResumeFile({ name: "resume.jpg", type: "image/jpeg", size: 1024 })).toBeNull();
    expect(validateResumeFile({ name: "resume.png", type: "image/png", size: 1024 })).toBeNull();
  });

  it("rejects DOCX, mismatched types, and oversized files", () => {
    expect(validateResumeFile({ name: "resume.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", size: 100 })).toMatch(/PDF, JPG, or PNG/);
    expect(validateResumeFile({ name: "resume.pdf", type: "image/png", size: 100 })).toMatch(/extension/i);
    expect(validateResumeFile({ name: "resume.png", type: "image/png", size: 6 * 1024 * 1024 })).toMatch(/5 MB/);
  });
});
