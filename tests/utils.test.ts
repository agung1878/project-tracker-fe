import { test } from "node:test";
import assert from "node:assert/strict";
import { timelineRange, weekRange } from "../src/utils.js";
import { project } from "./fixtures.js";
test("timeline clipping handles projects crossing year boundaries", () => {
  const range = timelineRange(
    { ...project, mulai: "2026-11-01", selesai: "2027-01-15" },
    2027,
  )!;
  assert.equal(range.left, 0);
  assert.ok(range.width > 0 && range.width < 5);
  assert.equal(
    timelineRange(
      { ...project, mulai: "2026-01-01", selesai: "2026-12-31" },
      2027,
    ),
    null,
  );
});
test("weekly date ranges cross month/year boundaries without UTC date shifts", () => {
  assert.deepEqual(weekRange("2027-01-01"), [
    "2026-12-28",
    "2027-01-03",
    "2027-01-10",
  ]);
});
