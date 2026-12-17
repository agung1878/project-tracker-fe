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
import { request, setCSRF } from "../src/api.js";
import { person, respond } from "./fixtures.js";
const original = globalThis.fetch;
afterEach(() => {
  cleanup();
  globalThis.fetch = original;
  setCSRF("");
  history.replaceState(null, "", "/");
});
test("login gates workspace requests and requires initial password change", async () => {
  const writes: {
    path: string;
    headers: Headers;
    body: Record<string, string>;
  }[] = [];
  globalThis.fetch = async (input, init) => {
    const path = String(input);
    if (path.endsWith("/auth/me"))
      return respond(
        { error: { code: "unauthenticated", message: "expired" } },
        401,
      );
    writes.push({
      path,
      headers: new Headers(init?.headers),
      body: JSON.parse(String(init?.body)),
    });
    if (path.endsWith("/auth/login"))
      return respond({
        person: { ...person, must_change_password: true },
        permissions: [],
        is_superadmin: false,
        csrf_token: "csrf-test",
      });
    if (path.endsWith("/auth/password"))
      return new Response(null, { status: 204 });
    throw new Error(path);
  };
  render(<App />);
  await screen.findByRole("heading", { name: "Masuk" });
  assert.equal(writes.length, 0);
  fireEvent.change(screen.getByLabelText("Username"), {
    target: { value: "reader" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "initial-password-test" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Masuk" }));
  await screen.findByRole("heading", { name: "Ganti password awal" });
  fireEvent.change(screen.getByLabelText("Password saat ini"), {
    target: { value: "initial-password-test" },
  });
  fireEvent.change(screen.getByLabelText("Password baru", { exact: true }), {
    target: { value: "new-password-test" },
  });
  fireEvent.change(screen.getByLabelText("Konfirmasi password baru"), {
    target: { value: "new-password-test" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Simpan dan masuk kembali" }),
  );
  await screen.findByRole("heading", { name: "Masuk" });
  assert.equal(writes[1].headers.get("X-CSRF-Token"), "csrf-test");
});
test("users without project permission see no workspace data or master controls", async () => {
  let reads = 0;
  globalThis.fetch = async (input) => {
    reads++;
    assert.equal(String(input), "/api/v1/auth/me");
    return respond({
      person,
      permissions: [],
      is_superadmin: false,
      csrf_token: "csrf",
    });
  };
  render(<App />);
  await screen.findByText("Akses workspace belum diberikan");
  assert.equal(reads, 1);
  assert.equal(screen.queryByRole("link", { name: "Master Jabatan" }), null);
  assert.equal(
    (
      screen.getByRole("button", {
        name: "+ Project baru",
      }) as HTMLButtonElement
    ).disabled,
    true,
  );
});
test("mutations send the current CSRF token without browser token storage", async () => {
  setCSRF("csrf-current");
  let header = "";
  globalThis.fetch = async (_, init) => {
    header = new Headers(init?.headers).get("X-CSRF-Token") || "";
    return respond({});
  };
  await request("/projects", { method: "POST", body: {} });
  assert.equal(header, "csrf-current");
});

test("Jabatan master saves selected permission UUIDs and retains drafts on conflict", async () => {
  const { MasterData } = await import("../src/features/MasterData.js");
  const { AuthContext } = await import("../src/auth.js");
  const permission = {
    id: "00000000-0000-4000-8000-000000000042",
    version: 1,
    created_at: "",
    updated_at: "",
    code: "projects.view",
    nama: "Lihat project",
    is_system: true,
  };
  let body: Record<string, unknown> | null = null;
  globalThis.fetch = async (input, init) => {
    if (init?.method === "POST") {
      body = JSON.parse(String(init.body));
      return respond(
        { error: { code: "version_conflict", message: "changed" } },
        409,
      );
    }
    return respond({
      data: String(input).endsWith("/permissions") ? [permission] : [],
    });
  };
  render(
    <AuthContext.Provider
      value={{ session: null, can: () => true, logout: () => {} }}
    >
      <MasterData kind="jabatan" />
    </AuthContext.Provider>,
  );
  const add = await screen.findByRole("button", { name: "+ Tambah Jabatan" });
  await waitFor(() => assert.equal((add as HTMLButtonElement).disabled, false));
  fireEvent.click(add);
  fireEvent.change(screen.getByLabelText("Nama"), {
    target: { value: "Reader fiktif" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: /Lihat project/ }));
  fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
  await screen.findByRole("alert");
  assert.deepEqual(
    (body as unknown as { permission_ids: string[] }).permission_ids,
    [permission.id],
  );
  assert.equal(
    (screen.getByLabelText("Nama") as HTMLInputElement).value,
    "Reader fiktif",
  );
  assert.equal(
    (screen.getByRole("button", { name: "Simpan" }) as HTMLButtonElement)
      .disabled,
    true,
  );
});
