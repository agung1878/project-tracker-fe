import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { cleanup, fireEvent, render, screen, waitFor } from "./render.js";
import { ProjectForm } from "../src/features/forms.js";
import { project, respond } from "./fixtures.js";
import { TrackerApp as App } from "../src/App.js";

const original = globalThis.fetch;
test("target date shortcuts fill from the start date and preserve manual control", () => {
  render(<ProjectForm close={() => {}} saved={() => {}} />);
  const start = screen.getByLabelText("Mulai") as HTMLInputElement;
  const target = screen.getByLabelText("Target selesai") as HTMLInputElement;
  assert.equal(
    (screen.getByRole("button", { name: "+3 bulan" }) as HTMLButtonElement)
      .disabled,
    true,
  );
  fireEvent.change(start, { target: { value: "2027-01-31" } });
  for (const [label, date] of [
    ["+3 bulan", "2027-04-30"],
    ["+6 bulan", "2027-07-31"],
    ["+9 bulan", "2027-10-31"],
    ["+1 tahun", "2028-01-31"],
  ]) {
    fireEvent.click(screen.getByRole("button", { name: label }));
    assert.equal(target.value, date);
  }
  fireEvent.change(target, { target: { value: "2028-02-15" } });
  fireEvent.change(start, { target: { value: "2027-02-01" } });
  assert.equal(target.value, "2028-02-15");
  assert.equal(target.disabled, false);
});
afterEach(() => {
  cleanup();
  globalThis.fetch = original;
  history.replaceState(null, "", "/");
});
test("a failed save keeps the edited draft open and does not retry the write", async () => {
  let calls = 0,
    saved = 0;
  globalThis.fetch = async () => {
    calls++;
    return respond(
      { error: { code: "version_conflict", message: "stale" } },
      409,
    );
  };
  render(
    <ProjectForm project={project} close={() => {}} saved={() => saved++} />,
  );
  fireEvent.change(screen.getByLabelText("Nama project"), {
    target: { value: "Draf yang dipertahankan" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
  await screen.findByRole("alert");
  assert.equal(
    (screen.getByLabelText("Nama project") as HTMLInputElement).value,
    "Draf yang dipertahankan",
  );
  assert.equal(calls, 1);
  assert.equal(saved, 0);
  assert.ok(screen.getByRole("button", { name: /Muat ulang formulir/ }));
});
test("a disconnected backend shows recovery controls without demo records", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("Failed to fetch");
  };
  render(<App />);
  await screen.findByText("Hubungkan workspace Anda");
  assert.ok(screen.getByRole("button", { name: "Coba lagi" }));
  assert.equal(screen.queryByText("Project fiktif"), null);
});
test("successful project creation closes only after the API accepts it", async () => {
  let saved = 0;
  globalThis.fetch = async () => respond(project, 201);
  render(<ProjectForm close={() => {}} saved={() => saved++} />);
  fireEvent.change(screen.getByLabelText("Nama project"), {
    target: { value: "Baru" },
  });
  fireEvent.change(screen.getByLabelText("Mulai"), {
    target: { value: "2027-01-01" },
  });
  fireEvent.change(screen.getByLabelText("Target selesai"), {
    target: { value: "2027-02-01" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
  await waitFor(() => assert.equal(saved, 1));
});

test("projects save an optional parent, clear it to become top-level, and omit project codes", async () => {
  const { workspace } = await import("./fixtures.js");
  const bodies: Record<string, unknown>[] = [];
  globalThis.fetch = async (_, init) => {
    const body = JSON.parse(String(init?.body));
    bodies.push(body);
    return respond({ ...project, ...body });
  };
  render(
    <ProjectForm close={() => {}} saved={() => {}} workspace={undefined} />,
  );
  assert.equal(screen.queryByLabelText("Kode"), null);
  assert.equal(
    (screen.getByLabelText("Parent project (opsional)") as HTMLSelectElement)
      .value,
    "",
  );
  cleanup();
  const child = {
    ...project,
    id: "00000000-0000-4000-8000-000000000003",
    nama: "Child fiktif",
    parent_project_id: "00000000-0000-4000-8000-000000000001",
  };
  const descendant = {
    ...project,
    id: "00000000-0000-4000-8000-000000000004",
    nama: "Descendant fiktif",
    parent_project_id: "00000000-0000-4000-8000-000000000003",
  };
  const data = {
    ...workspace,
    projects: [project, child, descendant],
    bundles: {
      ...workspace.bundles,
      "00000000-0000-4000-8000-000000000003": {
        ...workspace.bundles["00000000-0000-4000-8000-000000000001"],
        project: child,
      },
    },
  };
  render(
    <ProjectForm
      project={child}
      workspace={data}
      close={() => {}}
      saved={() => {}}
    />,
  );
  const parent = screen.getByLabelText(
    "Parent project (opsional)",
  ) as HTMLSelectElement;
  assert.equal(parent.value, "00000000-0000-4000-8000-000000000001");
  assert.equal(parent.options.length, 2);
  fireEvent.change(parent, { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
  await waitFor(() => assert.ok(bodies.length));
  assert.equal(bodies[0].parent_project_id, null);
  assert.equal("kode" in bodies[0], false);
});

test("searchable people selectors use UUIDs, support multiple choices, and keep Tim lain as text", async () => {
  const { workspace, person } = await import("./fixtures.js");
  const second = {
    ...person,
    id: "00000000-0000-4000-8000-000000000003",
    jabatan: "Engineer",
  };
  const other = {
    ...person,
    id: "00000000-0000-4000-8000-000000000004",
    nama: "Sinta fiktif",
    jabatan: "Hardware",
  };
  const data = { ...workspace, people: [person, second, other] };
  const writes: { path: string; body: Record<string, unknown> }[] = [];
  let version = project.version,
    saved = 0;
  globalThis.fetch = async (input, init) => {
    const body = JSON.parse(String(init?.body));
    const path = String(input);
    writes.push({ path, body });
    version++;
    return respond(
      path.endsWith("/members")
        ? { data: body.members, version }
        : { ...project, ...body, version },
    );
  };
  render(
    <ProjectForm
      project={project}
      workspace={data}
      close={() => {}}
      saved={() => saved++}
    />,
  );
  const pic = screen.getByRole("combobox", {
    name: "PIC Product",
  }) as HTMLInputElement;
  assert.equal(pic.value, `${person.nama} - ${person.jabatan}`);
  fireEvent.focus(pic);
  fireEvent.change(pic, { target: { value: "Engineer" } });
  assert.equal(
    screen.queryByRole("option", {
      name: `${person.nama} - ${person.jabatan}`,
    }),
    null,
  );
  fireEvent.keyDown(pic, { key: "ArrowDown" });
  fireEvent.keyDown(pic, { key: "Enter" });
  assert.equal(pic.value, `${second.nama} - ${second.jabatan}`);
  const programmer = screen.getByRole("combobox", { name: "Programmer" });
  fireEvent.focus(programmer);
  fireEvent.click(
    screen.getByRole("option", { name: `${person.nama} - ${person.jabatan}` }),
  );
  fireEvent.click(
    screen.getByRole("option", { name: `${second.nama} - ${second.jabatan}` }),
  );
  fireEvent.click(
    screen.getByRole("button", {
      name: `Hapus ${person.nama} - ${person.jabatan} dari Programmer`,
    }),
  );
  fireEvent.keyDown(programmer, { key: "Escape" });
  assert.equal(programmer.getAttribute("aria-expanded"), "false");
  assert.equal(screen.getByLabelText(/Tim lain/).tagName, "INPUT");
  fireEvent.change(screen.getByLabelText(/Tim lain/), {
    target: { value: "Hardware: Sinta fiktif" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
  await waitFor(() => assert.equal(saved, 1));
  assert.deepEqual(writes[1].body.members, [
    { person_id: second.id, role: "pic", label: "" },
    { person_id: second.id, role: "prog", label: "" },
    { person_id: other.id, role: "lain", label: "Hardware" },
  ]);
  assert.equal(
    writes.some((write) => write.path.includes("/people")),
    false,
  );
});
test("people searches show empty results and do not turn typed names into selections", async () => {
  const { workspace } = await import("./fixtures.js");
  render(
    <ProjectForm
      project={project}
      workspace={workspace}
      close={() => {}}
      saved={() => {}}
    />,
  );
  const pic = screen.getByRole("combobox", { name: "PIC Product" });
  fireEvent.focus(pic);
  fireEvent.change(pic, { target: { value: "Tidak terdaftar" } });
  assert.ok(screen.getByText("Tidak ada orang yang cocok."));
  fireEvent.keyDown(pic, { key: "Escape" });
  assert.equal((pic as HTMLInputElement).value, "Orang fiktif - Product Owner");
  fireEvent.click(
    screen.getByRole("button", { name: "Kosongkan PIC Product" }),
  );
  assert.equal((pic as HTMLInputElement).value, "");
});
