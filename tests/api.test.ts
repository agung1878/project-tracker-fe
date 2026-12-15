import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { api, ApiError, listAll, loadBundle, request } from "../src/api.js";
import { bundle, person, project, respond } from "./fixtures.js";

const original = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = original;
});
test("collection loading follows pagination instead of silently truncating at the first page", async () => {
  const calls: string[] = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return respond({
      data:
        calls.length === 1
          ? Array.from({ length: 100 }, (_, id) => ({ id }))
          : [{ id: 100 }],
      has_more: calls.length === 1,
      limit: 100,
      offset: calls.length === 1 ? 0 : 100,
    });
  };
  assert.equal((await listAll("/people")).length, 101);
  assert.deepEqual(calls, [
    "/api/v1/people?limit=100&offset=0",
    "/api/v1/people?limit=100&offset=100",
  ]);
});
test("project and profile writes use independent versions and exclude server-owned fields", async () => {
  const calls: { path: string; options?: RequestInit }[] = [];
  globalThis.fetch = async (path, options) => {
    calls.push({ path: String(path), options });
    return respond(project);
  };
  await api.saveProject({ ...project, nama: "Edited" }, project);
  await api.savePerson(person, person);
  assert.equal(new Headers(calls[0].options?.headers).get("If-Match"), '"3"');
  assert.equal(new Headers(calls[1].options?.headers).get("If-Match"), '"7"');
  const body = JSON.parse(String(calls[0].options?.body));
  assert.equal(body.nama, "Edited");
  for (const key of [
    "id",
    "version",
    "created_at",
    "updated_at",
    "progress",
    "total_stages",
  ])
    assert.equal(key in body, false);
});
test("child writes use the parent version and keep stage completion fields", async () => {
  let options: RequestInit | undefined;
  globalThis.fetch = async (_, init) => {
    options = init;
    return respond({ data: {}, version: 4 });
  };
  await api.saveStage(
    {
      nama: "QA",
      divisi: "QA",
      target: "",
      bobot: 2,
      done: true,
      doneAt: "",
      src: "",
      catatan: "",
      assignee_ids: [2],
    },
    bundle,
  );
  assert.equal(new Headers(options?.headers).get("If-Match"), '"3"');
  assert.equal(JSON.parse(String(options?.body)).doneAt, "");
});
test("a version conflict is surfaced once with no automatic retry", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return respond(
      { error: { code: "version_conflict", message: "stale" } },
      409,
    );
  };
  await assert.rejects(
    api.saveProject(project, project),
    (error: unknown) =>
      error instanceof ApiError && error.code === "version_conflict",
  );
  assert.equal(calls, 1);
});
test("empty deletes and non-JSON upstream failures are handled correctly", async () => {
  globalThis.fetch = async () => new Response(null, { status: 204 });
  assert.equal(await api.remove("projects", project), undefined);
  globalThis.fetch = async () => new Response("Bad Gateway", { status: 502 });
  await assert.rejects(
    request("/projects"),
    (error: unknown) => error instanceof ApiError && error.status === 502,
  );
});
test("aggregate loads reject mixed versions instead of attaching a newer version to stale data", async () => {
  let calls = 0;
  globalThis.fetch = async (path) => {
    calls++;
    return String(path).endsWith("/1")
      ? respond(project)
      : respond({ data: [], version: 4 });
  };
  await assert.rejects(loadBundle(1), /konsisten/);
  assert.equal(calls, 10);
});
