import { test } from "node:test";
import assert from "node:assert/strict";
import { addMonths, timelineRange, weekRange } from "../src/utils.js";
import { project } from "./fixtures.js";
test("date shortcuts clamp month ends and leap days without rolling into the next month", () => {
  assert.equal(addMonths("2027-01-31", 3), "2027-04-30");
  assert.equal(addMonths("2028-02-29", 12), "2029-02-28");
  assert.equal(addMonths("2027-09-30", 6), "2028-03-30");
  assert.equal(addMonths("2027-09-30", 9), "2028-06-30");
  assert.equal(addMonths("", 3), "");
});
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

test("parent choices exclude the current project and descendants and label ancestry", async () => {
  const { parentCandidates, projectPath } = await import("../src/utils.js");
  const child = {
    ...project,
    id: "00000000-0000-4000-8000-000000000002",
    nama: "Child",
    parent_project_id: "00000000-0000-4000-8000-000000000001",
  };
  const grandchild = {
    ...project,
    id: "00000000-0000-4000-8000-000000000003",
    nama: "Grandchild",
    parent_project_id: "00000000-0000-4000-8000-000000000002",
  };
  const other = {
    ...project,
    id: "00000000-0000-4000-8000-000000000004",
    nama: "Other",
    parent_project_id: null,
  };
  const projects = [project, grandchild, child, other];
  assert.deepEqual(
    parentCandidates(projects, "00000000-0000-4000-8000-000000000002").map(
      (p) => p.id,
    ),
    [
      "00000000-0000-4000-8000-000000000001",
      "00000000-0000-4000-8000-000000000004",
    ],
  );
  assert.equal(
    projectPath(grandchild, projects),
    "Project fiktif / Child / Grandchild",
  );
});
