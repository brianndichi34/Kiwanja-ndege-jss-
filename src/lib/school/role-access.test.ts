import assert from "node:assert/strict";
import test from "node:test";
import { canActorAccess, DEFAULT_ROLE_ACCESS, normalizeRoleAccess } from "./role-access.ts";

test("music access defaults on for teachers and admins", () => {
  assert.equal(DEFAULT_ROLE_ACCESS.teacher.music.view, true);
  assert.equal(DEFAULT_ROLE_ACCESS.admin.music.view, true);
});

test("legacy role policies receive the safe music default", () => {
  const policy = normalizeRoleAccess({ teacher: { reports: { view: false, download: false } } });
  assert.equal(policy.teacher.reports.view, false);
  assert.equal(policy.teacher.music.view, true);
});

test("music access follows the selected role policy and keeps super admin access", () => {
  const policy = normalizeRoleAccess({ admin: { music: { view: false, download: false } }, teacher: { music: { view: true, download: true } } });
  assert.equal(canActorAccess(policy, "admin", "music", "view"), false);
  assert.equal(canActorAccess(policy, "teacher", "music", "view"), true);
  assert.equal(canActorAccess(policy, "super_admin", "music", "view"), true);
});
