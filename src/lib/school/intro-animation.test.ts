import test from "node:test";
import assert from "node:assert/strict";
import { introDurationMs, INTRO_MAX_MS } from "./intro-animation.ts";

test("intro animation is visible but capped", () => {
  assert.equal(introDurationMs({ configuredMs: 5200 }), INTRO_MAX_MS);
  assert.equal(introDurationMs({ configuredMs: 5200, repeatMode: "once", seen: true }), 1400);
  assert.equal(introDurationMs({ configuredMs: 5200, reducedMotion: true }), 700);
  assert.ok(introDurationMs({}) >= 1200);
});
