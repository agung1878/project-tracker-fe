import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import App from "../src/App.js";
import type { Assignment, Stage } from "../src/types.js";
import { person, project, respond } from "./fixtures.js";

const originalFetch = globalThis.fetch;
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  history.replaceState(null, "", "/");
});

test("a loaded workspace completes a stage and saves RACI using successive project versions", async () => {
  let version = project.version;
  let stage: Stage = {
    id: 10,
    project_id: 1,
    position: 0,
    nama: "Tahapan uji",
    divisi: "Product",
    target: "2027-01-10",
    bobot: 1,
    done: false,
    doneAt: "",
    catatan: "",
    src: "",
    assignee_ids: [2],
  };
  let assignments: Assignment[] = [];
  const writes: {
    path: string;
    version: string | null;
    body: Record<string, unknown>;
  }[] = [];
  globalThis.fetch = async (input, init) => {
    const path = new URL(
      String(input),
      "http://127.0.0.1:5173",
    ).pathname.replace("/api/v1", "");
    if (init?.method === "PUT") {
      const body = JSON.parse(String(init.body));
      writes.push({
        path,
        version: new Headers(init.headers).get("If-Match"),
        body,
      });
      version++;
      if (path.endsWith("/stages/10")) stage = { ...stage, ...body };
      else if (path.endsWith("/raci")) assignments = body.assignments;
      else throw new Error(`Unexpected write: ${path}`);
      return respond({
        data: path.endsWith("/raci") ? assignments : stage,
        version,
      });
    }
    const currentProject = {
      ...project,
      version,
      total_stages: 1,
      completed_stages: stage.done ? 1 : 0,
      progress: stage.done ? 100 : 0,
    };
    const lists: Record<string, unknown[]> = {
      "/projects": [currentProject],
      "/people": [person],
      "/stakeholders": [],
    };
    if (path in lists)
      return respond({
        data: lists[path],
        limit: 100,
        offset: 0,
        has_more: false,
      });
    if (path === "/raci-activities")
      return respond({
        data: [{ key: "scope", label: "Persetujuan scope dan anggaran" }],
      });
    if (path === "/projects/1") return respond(currentProject);
    const children: Record<string, unknown[]> = {
      stages: [stage],
      members: [{ person_id: 2, role: "pic", label: "" }],
      stakeholders: [],
      raci: assignments,
    };
    const child = path.split("/").at(-1)!;
    if (child in children) return respond({ data: children[child], version });
    throw new Error(`Unexpected read: ${path}`);
  };
  history.replaceState(null, "", "/#projects/1");
  render(<App />);
  await screen.findByRole("heading", { name: "Project fiktif" });
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Selesai: Tahapan uji" }),
  );
  await waitFor(() =>
    assert.equal(
      (
        screen.getByRole("checkbox", {
          name: "Selesai: Tahapan uji",
        }) as HTMLInputElement
      ).checked,
      true,
    ),
  );
  await screen.findByText("100%");
  assert.equal(writes[0].version, '"3"');
  assert.equal(writes[0].body.done, true);
  assert.equal("id" in writes[0].body, false);
  fireEvent.click(screen.getByRole("tab", { name: "Matriks RACI" }));
  fireEvent.change(
    screen.getByLabelText("Persetujuan scope dan anggaran, Orang fiktif"),
    { target: { value: "A" } },
  );
  fireEvent.click(screen.getByRole("button", { name: "Simpan RACI" }));
  await waitFor(() => assert.equal(writes.length, 2));
  assert.equal(writes[1].version, '"4"');
  assert.deepEqual(writes[1].body, {
    assignments: [{ activity: "scope", subject: "pic", value: "A" }],
  });
  await waitFor(() =>
    assert.equal(
      (screen.getByRole("button", { name: "Simpan RACI" }) as HTMLButtonElement)
        .disabled,
      true,
    ),
  );
});
