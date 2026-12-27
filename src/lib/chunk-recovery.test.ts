import assert from "node:assert/strict";
import test from "node:test";
import { CHUNK_RELOAD_GUARD_MS, isChunkLoadError, shouldAutoReload } from "./chunk-recovery.ts";

test("detects stale chunk errors across browsers", () => {
  assert.equal(isChunkLoadError(new Error("Failed to fetch dynamically imported module: https://kiwanja.briantech.eu.cc/assets/settings-view-Bqau2n9l.js")), true);
  assert.equal(isChunkLoadError(new Error("Importing a module script failed.")), true);
  assert.equal(isChunkLoadError("ChunkLoadError: Loading chunk 42 failed"), true);
  assert.equal(isChunkLoadError(new Error("Network request failed")), false);
  assert.equal(isChunkLoadError(null), false);
});

test("auto-reload guard prevents reload loops", () => {
  const now = 1_000_000;
  assert.equal(shouldAutoReload(null, now), true);
  assert.equal(shouldAutoReload(now - 1000, now), false);
  assert.equal(shouldAutoReload(now - CHUNK_RELOAD_GUARD_MS - 1, now), true);
});
