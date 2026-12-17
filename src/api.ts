import type {
  Activity,
  Assignment,
  Bundle,
  Collection,
  Member,
  Person,
  PersonInput,
  Project,
  ProjectInput,
  Stage,
  StageInput,
  Stakeholder,
  StakeholderInput,
  Versioned,
  Workspace,
} from "./types.js";

let csrfToken = "";
export const setCSRF = (token: string) => {
  csrfToken = token;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public field?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "version_conflict")
      return "Data ini berubah di server. Draf Anda tetap tersimpan di formulir. Muat ulang formulir untuk meninjau versi terbaru sebelum menyimpan lagi.";
    if (error.code === "invalid_parent")
      return "Parent project tidak boleh project itu sendiri atau subproject di bawahnya.";
    if (error.code === "reference_conflict")
      return "Data masih dipakai atau salah satu referensinya sudah dihapus. Periksa parent project, subproject, tim, tahapan, dan stakeholder sebelum mencoba lagi.";
    if (error.code === "invalid_credentials")
      return "Username atau password tidak benar.";
    if (error.code === "forbidden")
      return "Anda tidak memiliki izin untuk tindakan ini.";
    if (error.status === 401)
      return "Sesi Anda berakhir. Masuk kembali sebelum melanjutkan.";
    return `${error.field ? `${error.field}: ` : ""}${error.message}`;
  }
  if (error instanceof Error && error.name !== "TypeError")
    return error.message;
  return "Backend belum dapat dihubungi. Pastikan API Go berjalan, lalu coba lagi.";
}

export async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    version?: number;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const headers = new Headers({ Accept: "application/json" });
  if (options.body !== undefined)
    headers.set("Content-Type", "application/json");
  if (options.version !== undefined)
    headers.set("If-Match", `"${options.version}"`);
  if (options.method && options.method !== "GET" && csrfToken)
    headers.set("X-CSRF-Token", csrfToken);
  const response = await fetch(`/api/v1${path}`, {
    method: options.method || "GET",
    headers,
    credentials: "same-origin",
    signal: options.signal,
    ...(options.body !== undefined
      ? { body: JSON.stringify(options.body) }
      : {}),
  });
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new ApiError(
      response.status,
      "invalid_response",
      response.ok
        ? "Respons API tidak valid."
        : "API tidak merespons dengan benar. Periksa server dan konfigurasi proxy.",
    );
  }
  if (!response.ok) {
    const detail = (
      value as { error?: { code?: string; message?: string; field?: string } }
    )?.error;
    if (
      response.status === 401 &&
      detail?.code === "unauthenticated" &&
      path !== "/auth/me" &&
      typeof window !== "undefined"
    )
      window.dispatchEvent(new Event("auth-expired"));
    throw new ApiError(
      response.status,
      detail?.code || "request_failed",
      detail?.message || "Permintaan gagal.",
      detail?.field,
    );
  }
  return value as T;
}
export async function listAll<T>(
  path: string,
  signal?: AbortSignal,
): Promise<T[]> {
  const result: T[] = [];
  for (let offset = 0; offset <= 1_000_000; offset += 100) {
    const page = await request<Collection<T>>(
      `${path}?limit=100&offset=${offset}`,
      { signal },
    );
    if (
      !Array.isArray(page.data) ||
      (page.has_more && page.data.length !== 100)
    )
      throw new Error("Halaman data API tidak konsisten.");
    result.push(...page.data);
    if (!page.has_more) return result;
  }
  throw new Error(
    "Batas pemuatan data tercapai. Persempit workspace sebelum melanjutkan.",
  );
}
export async function loadBundle(
  id: string,
  signal?: AbortSignal,
): Promise<Bundle> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const path = `/projects/${id}`;
    const [project, stages, members, stakeholders, raci] = await Promise.all([
      request<Project>(path, { signal }),
      request<Versioned<Stage[]>>(`${path}/stages`, { signal }),
      request<Versioned<Member[]>>(`${path}/members`, { signal }),
      request<Versioned<string[]>>(`${path}/stakeholders`, { signal }),
      request<Versioned<Assignment[]>>(`${path}/raci`, { signal }),
    ]);
    if (
      [
        stages.version,
        members.version,
        stakeholders.version,
        raci.version,
      ].every((v) => v === project.version)
    ) {
      return {
        project,
        version: project.version,
        stages: stages.data,
        members: members.data,
        stakeholderIds: stakeholders.data,
        raci: raci.data,
      };
    }
  }
  throw new Error(
    "Data berubah saat dimuat. Muat ulang untuk mendapatkan versi yang konsisten.",
  );
}
export async function loadWorkspace(
  signal?: AbortSignal,
  allowed: (permission: string) => boolean = () => true,
): Promise<Workspace> {
  const [projects, people, stakeholders, activities] = await Promise.all([
    listAll<Project>("/projects", signal),
    allowed("people.view")
      ? listAll<Person>("/people", signal)
      : Promise.resolve([] as Person[]),
    allowed("stakeholders.view")
      ? listAll<Stakeholder>("/stakeholders", signal)
      : Promise.resolve([] as Stakeholder[]),
    request<{ data: Activity[] }>("/raci-activities", { signal }),
  ]);
  const bundles: Record<string, Bundle> = {};
  // Bound concurrent aggregate reads so larger workspaces do not flood the API.
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, projects.length) }, async () => {
      while (next < projects.length) {
        const project = projects[next++];
        bundles[project.id] = await loadBundle(project.id, signal);
      }
    }),
  );
  return {
    people,
    stakeholders,
    activities: activities.data,
    bundles,
    projects: projects.map((p) => bundles[p.id].project),
  };
}

// Select writable fields explicitly: the Go API rejects response metadata.
export const projectInput = (p: ProjectInput): ProjectInput => ({
  parent_project_id: p.parent_project_id ?? null,
  nama: p.nama,
  klien: p.klien,
  mulai: p.mulai,
  selesai: p.selesai,
  status: p.status,
  catatan: p.catatan,
});
export const personInput = (p: PersonInput): PersonInput => ({
  nama: p.nama,
  jabatan_id: p.jabatan_id ?? null,
  divisi: p.divisi,
  skill: p.skill,
  catatan: p.catatan,
});
export const stakeholderInput = (s: StakeholderInput): StakeholderInput => ({
  nama: s.nama,
  peran: s.peran,
  fokus: s.fokus,
  gaya: s.gaya,
  kanal: s.kanal,
  frekuensi: s.frekuensi,
  format: s.format,
});
export const stageInput = (s: StageInput): StageInput => ({
  nama: s.nama,
  divisi: s.divisi,
  target: s.target,
  bobot: s.bobot,
  done: s.done,
  doneAt: s.doneAt,
  catatan: s.catatan,
  src: s.src,
  assignee_ids: [...s.assignee_ids],
});
export const api = {
  saveProject: (input: ProjectInput, old?: Project) =>
    request<Project>(`/projects${old ? `/${old.id}` : ""}`, {
      method: old ? "PUT" : "POST",
      body: projectInput(input),
      version: old?.version,
    }),
  savePerson: (input: PersonInput, old?: Person) =>
    request<Person>(`/people${old ? `/${old.id}` : ""}`, {
      method: old ? "PUT" : "POST",
      body: personInput(input),
      version: old?.version,
    }),
  saveStakeholder: (input: StakeholderInput, old?: Stakeholder) =>
    request<Stakeholder>(`/stakeholders${old ? `/${old.id}` : ""}`, {
      method: old ? "PUT" : "POST",
      body: stakeholderInput(input),
      version: old?.version,
    }),
  saveStage: (input: StageInput, bundle: Bundle, old?: Stage) =>
    request<Versioned<Stage>>(
      `/projects/${bundle.project.id}/stages${old ? `/${old.id}` : ""}`,
      {
        method: old ? "PUT" : "POST",
        body: stageInput(input),
        version: bundle.version,
      },
    ),
  remove: (
    resource: "projects" | "people" | "stakeholders",
    item: { id: string; version: number },
  ) =>
    request<void>(`/${resource}/${item.id}`, {
      method: "DELETE",
      version: item.version,
    }),
  removeStage: (bundle: Bundle, stage: Stage) =>
    request<void>(`/projects/${bundle.project.id}/stages/${stage.id}`, {
      method: "DELETE",
      version: bundle.version,
    }),
  reorder: (bundle: Bundle, ids: string[]) =>
    request(`/projects/${bundle.project.id}/stages/order`, {
      method: "PUT",
      body: { ids },
      version: bundle.version,
    }),
  members: (bundle: Bundle, members: Member[]) =>
    request(`/projects/${bundle.project.id}/members`, {
      method: "PUT",
      body: { members },
      version: bundle.version,
    }),
  stakeholders: (bundle: Bundle, ids: string[]) =>
    request(`/projects/${bundle.project.id}/stakeholders`, {
      method: "PUT",
      body: { ids },
      version: bundle.version,
    }),
  raci: (bundle: Bundle, assignments: Assignment[]) =>
    request(`/projects/${bundle.project.id}/raci`, {
      method: "PUT",
      body: { assignments },
      version: bundle.version,
    }),
};
