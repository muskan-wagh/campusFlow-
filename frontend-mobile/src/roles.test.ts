import assert from "node:assert/strict";
import test from "node:test";
import { canAccessTab, defaultTabForRole, tabsForRole } from "./roles.ts";

test("each role gets only its implemented tabs", () => {
  assert.deepEqual(tabsForRole("STUDENT").map((tab) => tab.key), [
    "drives",
    "applications",
    "interviews",
    "offers",
    "inbox",
    "profile",
  ]);
  assert.deepEqual(tabsForRole("RECRUITER").map((tab) => tab.key), ["review", "inbox", "profile"]);
  assert.deepEqual(tabsForRole("TPO").map((tab) => tab.key), ["inbox", "profile"]);
});

test("cross-role tabs are denied", () => {
  assert.equal(canAccessTab("STUDENT", "drives"), true);
  assert.equal(canAccessTab("STUDENT", "review"), false);
  assert.equal(canAccessTab("RECRUITER", "drives"), false);
  assert.equal(canAccessTab("RECRUITER", "review"), true);
  assert.equal(canAccessTab("TPO", "review"), false);
  assert.equal(canAccessTab("TPO", "inbox"), true);
  for (const role of ["STUDENT", "TPO", "RECRUITER"] as const) {
    assert.equal(canAccessTab(role, "inbox"), true);
    assert.equal(canAccessTab(role, "profile"), true);
  }
});

test("default tab is the first allowed tab", () => {
  assert.equal(defaultTabForRole("STUDENT"), "drives");
  assert.equal(defaultTabForRole("RECRUITER"), "review");
  assert.equal(defaultTabForRole("TPO"), "inbox");
});
