import assert from "node:assert/strict";
import test from "node:test";
import { portalPreloadOrder } from "./portal-preload.ts";

test("calendar preloads first, current view excluded", () => {
  assert.deepEqual(portalPreloadOrder(["home", "settings", "calendar", "marks"], "home"), ["calendar", "marks", "settings"]);
});
test("unknown views keep after prioritised views", () => {
  assert.equal(portalPreloadOrder(["zzz", "calendar"], "home")[0], "calendar");
});
