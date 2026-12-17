import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { cleanup, fireEvent, render, screen, waitFor } from "./render.js";
import { TrackerApp as App } from "../src/App.js";
import { ProjectForm } from "../src/features/forms.js";
import { ProjectDetail } from "../src/features/ProjectDetail.js";
import { TeamLoad, WeeklyReport } from "../src/features/TrackerViews.js";
import { PlaneImport } from "../src/features/PlaneImport.js";
import type { Stage } from "../src/types.js";
import { bundle, person, project, respond, workspace } from "./fixtures.js";
const originalFetch = globalThis.fetch,
  originalConfirm = window.confirm;
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  window.confirm = originalConfirm;
  history.replaceState(null, "", "/");
});
const stage: Stage = {
  id: "00000000-0000-4000-8000-000000000010",
  project_id: "00000000-0000-4000-8000-000000000001",
  position: 0,
  nama: "Tahapan fiktif",
  catatan: "",
  divisi: "Product",
  bobot: 2,
  target: "2027-01-10",
  done: false,
  doneAt: "",
  src: "",
  assignee_ids: ["00000000-0000-4000-8000-000000000002"],
};
function workspaceFetch(): typeof fetch {
  return async (input) => {
    const path = new URL(String(input), "http://localhost").pathname.replace(
      "/api/v1",
      "",
    );
    const values: Record<string, unknown> = {
      "/projects": { data: [project], limit: 100, offset: 0, has_more: false },
      "/people": { data: [person], limit: 100, offset: 0, has_more: false },
      "/stakeholders": { data: [], limit: 100, offset: 0, has_more: false },
      "/raci-activities": { data: workspace.activities },
      "/projects/00000000-0000-4000-8000-000000000001": project,
      "/projects/00000000-0000-4000-8000-000000000001/stages": {
        data: [],
        version: 3,
      },
      "/projects/00000000-0000-4000-8000-000000000001/members": {
        data: bundle.members,
        version: 3,
      },
      "/projects/00000000-0000-4000-8000-000000000001/stakeholders": {
        data: [],
        version: 3,
      },
      "/projects/00000000-0000-4000-8000-000000000001/raci": {
        data: [],
        version: 3,
      },
    };
    assert.ok(path in values, `Unexpected read: ${path}`);
    return respond(values[path]);
  };
}
test("the reference opens on Timeline, keeps filters across tabs, and opens detail from the keyboard", async () => {
  globalThis.fetch = workspaceFetch();
  render(<App />);
  await screen.findByRole("button", { name: "Buka Project fiktif" });
  assert.equal(
    screen.getByRole("tab", { name: "Timeline" }).getAttribute("aria-selected"),
    "true",
  );
  assert.equal(screen.queryByRole("complementary"), null);
  fireEvent.change(screen.getByRole("searchbox", { name: "Cari" }), {
    target: { value: "Orang fiktif" },
  });
  fireEvent.click(screen.getByRole("tab", { name: "Tabel" }));
  await screen.findByRole("columnheader", { name: "Asisten PIC" });
  assert.ok(screen.getByRole("columnheader", { name: "Catatan" }));
  assert.equal(
    (screen.getByRole("searchbox") as HTMLInputElement).value,
    "Orang fiktif",
  );
  fireEvent.keyDown(screen.getByRole("row", { name: "Buka Project fiktif" }), {
    key: "Enter",
  });
  await screen.findByRole("heading", { name: "RACI stakeholder" });
  assert.ok(screen.getByRole("heading", { name: "Tim project" }));
  fireEvent.change(screen.getByLabelText("Filter status"), {
    target: { value: "Selesai" },
  });
  assert.ok(screen.getByText(/Belum ada project yang cocok/));
});
test("new projects save the reference team fields and eleven weighted standard stages with successive versions", async () => {
  const writes: {
    path: string;
    body: Record<string, unknown>;
    version: string | null;
  }[] = [];
  let version = 1,
    saved = 0,
    created = "";
  globalThis.fetch = async (input, init) => {
    const path = String(input),
      body = JSON.parse(String(init?.body));
    writes.push({
      path,
      body,
      version: new Headers(init?.headers).get("If-Match"),
    });
    if (path === "/api/v1/projects")
      return respond({ ...project, ...body, version }, 201);
    version++;
    if (path.endsWith("/members"))
      return respond({ data: body.members, version });
    if (path.endsWith("/stages"))
      return respond(
        {
          data: {
            ...body,
            id: writes.length,
            project_id: "00000000-0000-4000-8000-000000000001",
            position: writes.length - 3,
          },
          version,
        },
        201,
      );
    throw new Error(path);
  };
  render(
    <ProjectForm
      workspace={workspace}
      close={() => {}}
      saved={() => saved++}
      created={(id) => (created = id)}
    />,
  );
  fireEvent.change(screen.getByLabelText("Nama project"), {
    target: { value: "Project baru fiktif" },
  });
  fireEvent.change(screen.getByLabelText("Mulai"), {
    target: { value: "2027-01-01" },
  });
  fireEvent.change(screen.getByLabelText("Target selesai"), {
    target: { value: "2027-02-01" },
  });
  fireEvent.focus(screen.getByRole("combobox", { name: "PIC Product" }));
  fireEvent.change(screen.getByRole("combobox", { name: "PIC Product" }), {
    target: { value: "Product Owner" },
  });
  fireEvent.click(
    screen.getByRole("option", { name: `${person.nama} - ${person.jabatan}` }),
  );
  fireEvent.focus(screen.getByRole("combobox", { name: "Programmer" }));
  fireEvent.click(
    screen.getByRole("option", { name: `${person.nama} - ${person.jabatan}` }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
  await waitFor(() => assert.equal(saved, 1));
  assert.equal(created, "00000000-0000-4000-8000-000000000001");
  assert.equal(writes.length, 13);
  assert.deepEqual(writes[1].body.members, [
    {
      person_id: "00000000-0000-4000-8000-000000000002",
      role: "pic",
      label: "",
    },
    {
      person_id: "00000000-0000-4000-8000-000000000002",
      role: "prog",
      label: "",
    },
  ]);
  assert.equal(writes[1].version, '"1"');
  assert.equal(writes.at(-1)?.version, '"12"');
  assert.equal(writes[2].body.nama, "Kick-off dan brief bersama");
  assert.equal(writes.at(-1)?.body.nama, "Retro dan catatan playbook");
  assert.ok(
    writes.slice(2).every((w) => !("id" in w.body) && !("start" in w.body)),
  );
});
test("an inline stage conflict retains the draft and requires explicit reload before another save", async () => {
  let writes = 0;
  globalThis.fetch = async () => {
    writes++;
    return respond(
      { error: { code: "version_conflict", message: "stale" } },
      409,
    );
  };
  render(
    <ProjectDetail
      bundle={{ ...bundle, stages: [stage] }}
      workspace={workspace}
      open={() => {}}
      close={() => {}}
      saved={() => {}}
      refresh={() => {}}
      disabled={false}
      markDirty={() => {}}
    />,
  );
  const name = screen.getByLabelText("Nama tahapan 1");
  fireEvent.change(name, { target: { value: "Draf tahapan yang aman" } });
  fireEvent.blur(name);
  await screen.findByRole("alert");
  assert.equal((name as HTMLTextAreaElement).value, "Draf tahapan yang aman");
  assert.equal(writes, 1);
  fireEvent.blur(name);
  assert.equal(writes, 1);
  assert.equal((name as HTMLTextAreaElement).disabled, true);
  assert.ok(
    screen.getByRole("button", { name: "Muat ulang tahapan (ganti draf)" }),
  );
});
test("workload counts unfinished projects per role, including planned and postponed projects", () => {
  const second = {
    ...project,
    id: "00000000-0000-4000-8000-000000000003",
    status: "Ditunda" as const,
  };
  const data = {
    ...workspace,
    projects: [project, second],
    bundles: {
      ...workspace.bundles,
      "00000000-0000-4000-8000-000000000003": { ...bundle, project: second },
    },
  };
  render(
    <TeamLoad
      workspace={data}
      open={() => {}}
      close={() => {}}
      saved={() => {}}
      disabled={false}
    />,
  );
  assert.ok(screen.getByRole("button", { name: person.nama }));
  assert.ok(screen.getByText("2"));
  assert.ok(screen.getByRole("heading", { name: "PIC Product" }));
});
test("weekly reports use persisted completion dates and next-week targets", () => {
  render(
    <WeeklyReport
      workspace={{
        ...workspace,
        bundles: {
          "00000000-0000-4000-8000-000000000001": {
            ...bundle,
            stages: [
              { ...stage, done: true, doneAt: "2027-01-06" },
              {
                ...stage,
                id: "00000000-0000-4000-8000-000000000011",
                nama: "Rencana fiktif",
                target: "2027-01-13",
              },
            ],
          },
        },
      }}
      initialPic=""
      close={() => {}}
    />,
  );
  fireEvent.change(screen.getByLabelText("Minggu yang berisi tanggal"), {
    target: { value: "2027-01-05" },
  });
  assert.ok(screen.getByText(/Tahapan fiktif \(Orang fiktif\)/));
  assert.ok(screen.getByText(/Rencana fiktif \(Orang fiktif\)/));
  assert.ok(screen.getByRole("button", { name: "Unduh HTML" }));
});
test("Plane preview performs no writes, then stops after a failed import without retrying accepted stages", async () => {
  let writes = 0;
  globalThis.fetch = async (input, init) => {
    if (init?.method === "POST") {
      writes++;
      if (writes === 1) return respond({ ...project, version: 1 }, 201);
      if (writes === 2)
        return respond({ data: { ...stage, src: "plane" }, version: 2 }, 201);
      throw new TypeError("Disconnected");
    }
    throw new Error(String(input));
  };
  render(
    <PlaneImport
      workspace={workspace}
      close={() => {}}
      saved={() => {}}
      select={() => {}}
    />,
  );
  const file = {
    name: "plane.csv",
    size: 100,
    text: async () =>
      "Name,Project,Status\nSatu,Project impor,Done\nDua,Project impor,Todo",
  };
  fireEvent.change(screen.getByLabelText(/File ekspor Plane/), {
    target: { files: [file] },
  });
  await screen.findByText("2 work item terbaca");
  assert.equal(writes, 0);
  fireEvent.click(screen.getByRole("button", { name: "Terapkan impor" }));
  await screen.findByRole("alert");
  assert.equal(writes, 3);
  assert.equal(
    (
      screen.getByRole("button", {
        name: "Terapkan impor",
      }) as HTMLButtonElement
    ).disabled,
    true,
  );
  assert.ok(screen.getByText(/Impor berhenti/));
});

test("profile autosaves are serialized with independent versions while keeping newer edits", async () => {
  const { ProfileForm } = await import("../src/features/forms.js");
  const writes: { version: string | null; body: Record<string, unknown> }[] =
    [];
  let release: (() => void) | undefined,
    saved = 0;
  globalThis.fetch = async (_, init) => {
    const body = JSON.parse(String(init?.body));
    writes.push({ body, version: new Headers(init?.headers).get("If-Match") });
    if (writes.length === 1)
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    return respond({ ...person, ...body, version: 7 + writes.length });
  };
  render(
    <ProfileForm
      kind="person"
      person={person}
      close={() => {}}
      saved={() => saved++}
    />,
  );
  fireEvent.change(screen.getByLabelText("Skill", { exact: false }), {
    target: { value: "PRD, Figma" },
  });
  fireEvent.blur(screen.getByLabelText("Skill", { exact: false }));
  await waitFor(() => assert.equal(writes.length, 1));
  fireEvent.change(screen.getByLabelText("Nama"), {
    target: { value: "Product lead" },
  });
  fireEvent.blur(screen.getByLabelText("Nama"));
  assert.equal(writes.length, 1);
  release!();
  await waitFor(() => assert.equal(writes.length, 2));
  await screen.findByText("Perubahan tersimpan.");
  assert.equal(writes[0].version, '"7"');
  assert.equal(writes[1].version, '"8"');
  assert.equal(writes[1].body.skill, "PRD, Figma");
  assert.equal(writes[1].body.nama, "Product lead");
  fireEvent.click(screen.getByRole("button", { name: "Selesai" }));
  await waitFor(() => assert.equal(saved, 1));
  assert.equal(writes.length, 2);
});
test("Excel Plane exports produce the same preview without sending file contents to the server", async () => {
  const X = await import("xlsx"),
    book = X.utils.book_new();
  X.utils.book_append_sheet(
    book,
    X.utils.json_to_sheet([
      { Name: "Excel fiktif", Project: "Project Excel", State: "Done" },
    ]),
    "Work items",
  );
  const bytes = X.write(book, {
    type: "array",
    bookType: "xlsx",
  }) as ArrayBuffer;
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    throw new Error("Preview must not call API");
  };
  render(
    <PlaneImport
      workspace={workspace}
      close={() => {}}
      saved={() => {}}
      select={() => {}}
    />,
  );
  const file = {
    name: "plane.xlsx",
    size: bytes.byteLength,
    arrayBuffer: async () => bytes,
  };
  fireEvent.change(screen.getByLabelText(/File ekspor Plane/), {
    target: { files: [file] },
  });
  await screen.findByText("1 work item terbaca");
  assert.ok(screen.getByText("Project Excel"));
  assert.equal(requests, 0);
});

test("a profile conflict preserves edits and stops further automatic saves", async () => {
  const { ProfileForm } = await import("../src/features/forms.js");
  let writes = 0;
  globalThis.fetch = async (_, init) => {
    if (!init?.method || init.method === "GET") return respond({ data: [] });
    writes++;
    return respond(
      { error: { code: "version_conflict", message: "stale" } },
      409,
    );
  };
  render(
    <ProfileForm
      kind="person"
      person={person}
      close={() => {}}
      saved={() => {}}
    />,
  );
  const input = screen.getByLabelText("Nama");
  fireEvent.change(input, { target: { value: "Draf jabatan" } });
  fireEvent.blur(input);
  await screen.findByRole("alert");
  assert.equal((input as HTMLInputElement).value, "Draf jabatan");
  fireEvent.blur(input);
  assert.equal(writes, 1);
  assert.ok(
    screen.getByRole("button", { name: "Muat ulang formulir (ganti draf)" }),
  );
  assert.equal(
    (
      screen.getByRole("button", {
        name: "Coba simpan lagi",
      }) as HTMLButtonElement
    ).disabled,
    true,
  );
});
test("project deletion failures remain in the dialog and do not close or retry", async () => {
  let attempts = 0,
    saved = 0;
  render(
    <ProjectForm
      project={project}
      workspace={workspace}
      close={() => {}}
      saved={() => saved++}
      remove={async (record) => {
        assert.equal(record.version, 3);
        attempts++;
        throw new Error("Penghapusan gagal");
      }}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Hapus" }));
  await screen.findByRole("alert");
  assert.equal(attempts, 1);
  assert.equal(saved, 0);
  assert.ok(screen.getByRole("dialog"));
  assert.equal(
    (screen.getByLabelText("Nama project") as HTMLInputElement).value,
    project.nama,
  );
});
