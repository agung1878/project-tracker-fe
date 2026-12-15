import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { ProjectForm } from "../src/features/forms.js";
import { ProjectsView } from "../src/features/views.js";
import { project, respond, workspace } from "./fixtures.js";
import App from "../src/App.js";

const original = globalThis.fetch;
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
  fireEvent.click(screen.getByRole("button", { name: /Simpan perubahan/ }));
  await screen.findByRole("alert");
  assert.equal(
    (screen.getByLabelText("Nama project") as HTMLInputElement).value,
    "Draf yang dipertahankan",
  );
  assert.equal(calls, 1);
  assert.equal(saved, 0);
  assert.ok(screen.getByRole("button", { name: /Muat ulang formulir/ }));
});
test("project filters match names of team members and display a truthful empty state", () => {
  render(
    <ProjectsView workspace={workspace} disabled={false} create={() => {}} />,
  );
  fireEvent.change(screen.getByLabelText("Cari project"), {
    target: { value: "Orang fiktif" },
  });
  assert.ok(screen.getByText("Project fiktif"));
  fireEvent.change(screen.getByLabelText("Filter status"), {
    target: { value: "Selesai" },
  });
  assert.ok(screen.getByText("Belum ada yang cocok"));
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
  fireEvent.change(screen.getByLabelText("Tanggal mulai"), {
    target: { value: "2027-01-01" },
  });
  fireEvent.change(screen.getByLabelText("Target selesai"), {
    target: { value: "2027-02-01" },
  });
  fireEvent.click(screen.getByRole("button", { name: /Buat project/ }));
  await waitFor(() => assert.equal(saved, 1));
});
