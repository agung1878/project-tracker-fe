import type { Bundle, Person, Project, Workspace } from "../src/types.js";
export const project: Project = {
  id: "00000000-0000-4000-8000-000000000001",
  version: 3,
  created_at: "2027-01-01T00:00:00Z",
  updated_at: "2027-01-01T00:00:00Z",
  nama: "Project fiktif",
  parent_project_id: null,
  klien: "Klien uji",
  mulai: "2027-01-04",
  selesai: "2027-03-31",
  status: "Berjalan",
  catatan: "Catatan awal",
  progress: 0,
  total_stages: 0,
  completed_stages: 0,
};
export const person: Person = {
  id: "00000000-0000-4000-8000-000000000002",
  version: 7,
  created_at: project.created_at,
  updated_at: project.updated_at,
  nama: "Orang fiktif",
  jabatan: "Product Owner",
  jabatan_id: null,
  username: "",
  email: "",
  is_active: true,
  must_change_password: false,
  has_password: false,
  divisi: "Product",
  skill: "PRD",
  catatan: "",
};
export const bundle: Bundle = {
  project,
  version: 3,
  stages: [],
  members: [
    {
      person_id: "00000000-0000-4000-8000-000000000002",
      role: "pic",
      label: "",
    },
  ],
  stakeholderIds: [],
  raci: [],
};
export const workspace: Workspace = {
  projects: [project],
  people: [person],
  stakeholders: [],
  activities: [{ key: "scope", label: "Persetujuan scope dan anggaran" }],
  bundles: { "00000000-0000-4000-8000-000000000001": bundle },
};
export function respond(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
