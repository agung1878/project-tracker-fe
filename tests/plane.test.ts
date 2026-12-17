import { test } from "node:test";
import assert from "node:assert/strict";
import { jsonRows, parseCSV, planImport } from "../src/plane.js";
import { workspace } from "./fixtures.js";
test("Plane CSV preserves quoted separators, newlines, escaped quotes, and BOM", () => {
  assert.deepEqual(
    parseCSV('\uFEFFName;Description\r\n"Uji; QA";"Baris satu\nBaris ""dua"""'),
    [{ Name: "Uji; QA", Description: 'Baris satu\nBaris "dua"' }],
  );
  assert.throws(() => parseCSV('Name\n"unfinished'), /belum ditutup/);
});
test("Plane import groups modules, skips cancelled work, matches projects, and resolves assignees", () => {
  const rows = jsonRows({
    work_items: [
      {
        Title: "Desain",
        Project: "Project fiktif",
        Module: "Design",
        Assignee: { name: "Orang fiktif" },
        State: "Done",
        "Due Date": "2027-01-10",
      },
      {
        Title: "Review",
        Project: "Project fiktif",
        Module: "Design",
        State: "Todo",
        "Due Date": "2027-01-12",
      },
      { Title: "Dibatalkan", Project: "Project fiktif", State: "Cancelled" },
    ],
  });
  const preview = planImport(rows, "module", "auto", workspace);
  assert.equal(preview.used, 2);
  assert.equal(preview.skipped, 1);
  assert.equal(
    preview.plans[0].existing?.id,
    "00000000-0000-4000-8000-000000000001",
  );
  const stage = preview.plans[0].stages[0];
  assert.equal(stage.nama, "Design");
  assert.equal(stage.divisi, "UI/UX");
  assert.equal(stage.done, false);
  assert.equal(stage.target, "2027-01-12");
  assert.deepEqual(stage.assignee_ids, [
    "00000000-0000-4000-8000-000000000002",
  ]);
  assert.equal(stage.src, "plane");
});
test("Plane completion uses state groups ahead of misleading state names and rejects missing title columns", () => {
  const preview = planImport(
    [
      { Name: "Satu", State: "Done", "State Group": "started" },
      {
        Name: "Dua",
        "State Group": "completed",
        "Completed At": "2027-01-04T12:00:00Z",
      },
    ],
    "item",
    "1",
    workspace,
  );
  assert.equal(
    preview.plans[0].stages.find((s) => s.nama === "Dua")?.done,
    true,
  );
  assert.equal(
    preview.plans[0].stages.find((s) => s.nama === "Dua")?.doneAt,
    "2027-01-04",
  );
  assert.equal(
    preview.plans[0].stages.find((s) => s.nama === "Satu")?.done,
    false,
  );
  assert.throws(
    () =>
      planImport([{ description: "tanpa judul" }], "item", "auto", workspace),
    /Kolom nama/,
  );
});
