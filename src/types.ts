export const STATUSES = [
  "Belum mulai",
  "Berjalan",
  "Berisiko",
  "Terlambat",
  "Selesai",
  "Ditunda",
] as const;
export const DIVISIONS = [
  "Product",
  "UI/UX",
  "Programmer",
  "QA",
  "Lainnya",
] as const;
export const ROLES = {
  pic: "PIC Product",
  apic: "Asisten PIC",
  prog: "Programmer",
  uiux: "UI/UX",
  qa: "QA",
  lain: "Tim lain",
} as const;
export type Status = (typeof STATUSES)[number];
export type Role = keyof typeof ROLES;
export interface Meta {
  id: number;
  version: number;
  created_at: string;
  updated_at: string;
}
export interface ProjectInput {
  kode: string;
  nama: string;
  klien: string;
  mulai: string;
  selesai: string;
  status: Status;
  catatan: string;
}
export interface Project extends Meta, ProjectInput {
  progress: number;
  total_stages: number;
  completed_stages: number;
}
export interface PersonInput {
  nama: string;
  jabatan: string;
  divisi: string;
  skill: string;
  catatan: string;
}
export interface Person extends Meta, PersonInput {}
export interface StakeholderInput {
  nama: string;
  peran: "BOD" | "Klien" | "Internal" | "Lainnya";
  fokus: string;
  gaya: string;
  kanal: string;
  frekuensi: string;
  format: string;
}
export interface Stakeholder extends Meta, StakeholderInput {}
export interface StageInput {
  nama: string;
  divisi: (typeof DIVISIONS)[number];
  target: string;
  bobot: number;
  done: boolean;
  doneAt: string;
  catatan: string;
  src: "" | "plane";
  assignee_ids: number[];
}
export interface Stage extends StageInput {
  id: number;
  project_id: number;
  position: number;
}
export interface Member {
  person_id: number;
  role: Role;
  label: string;
}
export interface Assignment {
  activity: string;
  subject: "pic" | "stakeholder";
  stakeholder_id?: number;
  value: "R" | "A" | "C" | "I";
}
export interface Activity {
  key: string;
  label: string;
}
export interface Collection<T> {
  data: T[];
  limit: number;
  offset: number;
  has_more: boolean;
}
export interface Versioned<T> {
  data: T;
  version: number;
}
export interface Bundle {
  project: Project;
  stages: Stage[];
  members: Member[];
  stakeholderIds: number[];
  raci: Assignment[];
  version: number;
}
export interface Workspace {
  projects: Project[];
  people: Person[];
  stakeholders: Stakeholder[];
  activities: Activity[];
  bundles: Record<number, Bundle>;
}
