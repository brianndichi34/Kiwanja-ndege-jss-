import assert from "node:assert/strict";
import test from "node:test";
import { formatBytes, limitMbToBytes, storagePercent, storageStatus } from "./database-storage.ts";

test("formatBytes", () => {
  assert.equal(formatBytes(0), "0 B");
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(1536), "1.5 KB");
  assert.equal(formatBytes(500 * 1024 * 1024), "500 MB");
  assert.equal(formatBytes(2.5 * 1024 ** 3), "2.5 GB");
});

test("percent and warning thresholds", () => {
  assert.equal(storagePercent(50, null), null);
  assert.equal(storageStatus(null), "unknown");
  assert.equal(storageStatus(storagePercent(50, 100)), "ok");
  assert.equal(storageStatus(storagePercent(65, 100)), "watch");
  assert.equal(storageStatus(storagePercent(80, 100)), "warning");
  assert.equal(storageStatus(storagePercent(95, 100)), "critical");
  assert.equal(storageStatus(storagePercent(120, 100)), "full");
});

test("limit MB parsing rejects junk", () => {
  assert.equal(limitMbToBytes("500"), 500 * 1024 * 1024);
  assert.equal(limitMbToBytes(""), null);
  assert.equal(limitMbToBytes("abc"), null);
  assert.equal(limitMbToBytes(-5), null);
  assert.equal(limitMbToBytes(undefined), null);
});

import { DEFAULT_STORAGE_LIMIT_BYTES, DEFAULT_STORAGE_LIMIT_MB, freeStorageBytes, resolveStorageLimit } from "./database-storage.ts";

test("remaining space always shows: default Neon Free 1024 MB limit", () => {
  assert.equal(DEFAULT_STORAGE_LIMIT_MB, 1024);
  const resolved = resolveStorageLimit(null, undefined);
  assert.equal(resolved.limitSource, "default");
  assert.equal(resolved.limitBytes, DEFAULT_STORAGE_LIMIT_BYTES);
  const used = 128 * 1024 * 1024;
  assert.equal(freeStorageBytes(used, resolved.limitBytes), 896 * 1024 * 1024);
  assert.equal(storagePercent(used, resolved.limitBytes), 12.5);
});

test("saved limit beats env, env beats default, over-limit free is zero", () => {
  assert.deepEqual(resolveStorageLimit(2048, "512"), { limitBytes: 2048 * 1024 * 1024, limitSource: "saved" });
  assert.deepEqual(resolveStorageLimit(null, "512"), { limitBytes: 512 * 1024 * 1024, limitSource: "env" });
  assert.equal(freeStorageBytes(600, 500), 0);
});

import { freedBytes, validateCleanupSelection } from "./database-storage.ts";

test("cleanup selection is allowlisted and backups need separate confirm", () => {
  assert.deepEqual(validateCleanupSelection(["vacuum", "logs", "vacuum"], false), ["vacuum", "logs"]);
  assert.throws(() => validateCleanupSelection([], false), /at least one/);
  assert.throws(() => validateCleanupSelection(["learners"], false), /Unknown/);
  assert.throws(() => validateCleanupSelection(["backups"], false), /separate confirmation/);
  assert.deepEqual(validateCleanupSelection(["backups"], true), ["backups"]);
  assert.equal(freedBytes(1000, 250), 750);
  assert.equal(freedBytes(250, 1000), 0);
});
