import type { Bundle, Member, Person, Project, Workspace } from "./types.js";
export function formatDate(value: string, long = false): string {
  if (!value) return "Belum ditentukan";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: long ? "long" : "short",
    year: "numeric",
  }).format(new Date(`${value}T12:00:00`));
}
export function dateOnly(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0])
      .join("")
      .toUpperCase() || "—"
  );
}
export const personName = (id: number, people: Person[]) =>
  people.find((p) => p.id === id)?.nama || `Orang #${id}`;
export function picName(bundle: Bundle, people: Person[]): string {
  const pic = bundle.members.find((m) => m.role === "pic");
  return pic ? personName(pic.person_id, people) : "Belum ada PIC";
}
export function timelineRange(
  project: Project,
  year: number,
): { left: number; width: number } | null {
  const start = Date.UTC(year, 0, 1),
    end = Date.UTC(year + 1, 0, 1);
  const from = new Date(`${project.mulai}T00:00:00Z`).getTime(),
    to = new Date(`${project.selesai}T00:00:00Z`).getTime() + 86400000;
  if (to <= start || from >= end) return null;
  const left = ((Math.max(start, from) - start) / (end - start)) * 100;
  return {
    left,
    width: ((Math.min(end, to) - Math.max(start, from)) / (end - start)) * 100,
  };
}
export function weekRange(value: string): [string, string, string] {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  const monday = dateOnly(date);
  date.setDate(date.getDate() + 6);
  const sunday = dateOnly(date);
  date.setDate(date.getDate() + 7);
  return [monday, sunday, dateOnly(date)];
}
export function memberLabel(member: Member, people: Person[]): string {
  return `${member.label ? `${member.label}: ` : ""}${personName(member.person_id, people)}`;
}
export function filterProjects(
  workspace: Workspace,
  query: string,
  status: string,
  picId: string,
): Project[] {
  const needle = query.trim().toLocaleLowerCase("id");
  return workspace.projects.filter(
    (p) =>
      (!status || p.status === status) &&
      (!picId ||
        workspace.bundles[p.id].members.some(
          (m) => m.role === "pic" && m.person_id === Number(picId),
        )) &&
      (!needle ||
        [
          p.nama,
          p.kode,
          p.klien,
          p.catatan,
          ...workspace.bundles[p.id].members.map((m) =>
            personName(m.person_id, workspace.people),
          ),
        ]
          .join(" ")
          .toLocaleLowerCase("id")
          .includes(needle)),
  );
}
