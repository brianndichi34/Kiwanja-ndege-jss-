import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parentLoginAction, portalLoadFailureAction, shouldEnterPortal } from "./auth-redirect.ts";

test("sign-in page only auto-enters the portal with a confirmed session", () => {
  assert.equal(shouldEnterPortal({ signedIn: true }), true);
  assert.equal(shouldEnterPortal({ signedIn: false }), false);
  assert.equal(shouldEnterPortal(null), false);
  assert.equal(shouldEnterPortal(undefined), false);
  assert.equal(shouldEnterPortal({}), false);
});

test("parent temporary password must be changed before entering", () => {
  assert.equal(parentLoginAction({ mustChangePassword: true }), "change-password");
  assert.equal(parentLoginAction({ mustChangePassword: false }), "enter-portal");
  assert.equal(parentLoginAction(null), "enter-portal");
});

test("portal only returns to sign-in on a real auth failure", () => {
  assert.equal(portalLoadFailureAction(new Error("Sign in required.")), "sign-in");
  assert.equal(portalLoadFailureAction(new Error("School profile is missing.")), "retry");
  assert.equal(portalLoadFailureAction(new Error("fetch failed")), "retry");
  assert.equal(portalLoadFailureAction(null), "retry");
});

test("no unbraced conditional navigate remains in the sign-in page", () => {
  const source = readFileSync(new URL("../../routes/index.tsx", import.meta.url), "utf8");
  // The exact loop bug: `if (...) statement; navigate(...)` navigates always.
  assert.doesNotMatch(source, /if \(r\.signedIn\) invalidateWelcomePageCache\(\); navigate/);
  assert.doesNotMatch(source, /else invalidateWelcomePageCache\(\); navigate/);
  assert.match(source, /shouldEnterPortal\(r\)/);
  assert.match(source, /parentLoginAction\(result\)/);
});

test("portal workspace failure is guarded, not an unconditional bounce", () => {
  const source = readFileSync(new URL("../../routes/portal.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /refresh\(\)\.catch\(\(\) => navigate/);
  assert.match(source, /portalLoadFailureAction\(error\)/);
});
