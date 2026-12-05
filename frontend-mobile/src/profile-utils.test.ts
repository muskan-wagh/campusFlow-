import test from "node:test";
import assert from "node:assert/strict";
import { normalizeProfilePayload, profileToForm, validateProfileForm, validateResumeFile } from "./profile-utils.ts";

test("profileToForm maps nulls to empty strings", () => {
  const form = profileToForm({ fullName: "Mahi", phone: "", department: "CSE", graduationYear: null, cgpa: null, skills: ["TS"] });
  assert.equal(form.fullName, "Mahi");
  assert.equal(form.graduationYear, "");
  assert.equal(form.cgpa, "");
  assert.equal(form.skills, "TS");
});

test("validateProfileForm catches invalid values and accepts valid ones", () => {
  const bad = validateProfileForm({ fullName: "", phone: "x", department: "CSE", graduationYear: "20", cgpa: "99", skills: "A" });
  assert.ok(bad.fullName);
  assert.ok(bad.phone);
  assert.ok(bad.graduationYear);
  assert.ok(bad.cgpa);

  const ok = validateProfileForm({ fullName: "Mahi", phone: "+919999999999", department: "CSE", graduationYear: "2026", cgpa: "8.5", skills: "React, TS" });
  assert.deepEqual(ok, {});
});

test("normalizeProfilePayload trims and converts", () => {
  const out = normalizeProfilePayload({ fullName: " Mahi ", phone: " 1 ", department: " CSE ", graduationYear: "2026", cgpa: "8.2", skills: "A, B,,C " });
  assert.deepEqual(out, { fullName: "Mahi", phone: "1", department: "CSE", graduationYear: 2026, cgpa: 8.2, skills: ["A", "B", "C"] });
});

test("validateResumeFile accepts PDF/JPG/PNG and rejects invalid", () => {
  assert.equal(validateResumeFile({ name: "cv.pdf", type: "application/pdf", size: 100 }), null);
  assert.equal(validateResumeFile({ name: "cv.jpg", type: "image/jpeg", size: 100 }), null);
  assert.equal(validateResumeFile({ name: "cv.png", type: "image/png", size: 100 }), null);
  assert.match(validateResumeFile({ name: "cv.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", size: 100 }) ?? "", /PDF, JPG, or PNG/);
  assert.match(validateResumeFile({ name: "cv.png", type: "image/png", size: 6 * 1024 * 1024 }) ?? "", /5 MB/);
});
