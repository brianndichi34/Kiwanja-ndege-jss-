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
