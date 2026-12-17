import type { Project, StageInput, Workspace } from "./types.js";
import { dateOnly } from "./utils.js";
export type PlaneRow = Record<string, unknown>;
const normalize = (s: string) => s.toLowerCase().replace(/[\s_\-.]+/g, "");
const aliases: Record<string, string[]> = {
  name: [
    "name",
    "title",
    "workitem",
    "workitemname",
    "issue",
    "issuename",
    "nama",
  ],
  project: ["project", "projectname"],
  ident: ["identifier", "projectidentifier", "id", "sequenceid", "workitemid"],
  state: ["state", "statename", "status"],
  group: ["stategroup", "group"],
  assignee: ["assignee", "assignees", "assigneename", "assigneenames"],
  start: ["startdate"],
  due: ["duedate", "targetdate", "enddate"],
  done: ["completedat", "completeddate"],
  module: ["module", "modulename", "modules"],
  cycle: ["cycle", "cyclename"],
  labels: ["labels", "label", "labelnames"],
  desc: ["description", "descriptionstripped"],
};
export function parseCSV(text: string): PlaneRow[] {
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false;
  text = text.replace(/^\uFEFF/, "");
  const header = text.split(/\r?\n/, 1)[0],
    separator = header.includes(",") || !header.includes(";") ? "," : ";";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === separator) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else field += c;
  }
  if (quoted) throw new Error("Tanda kutip CSV belum ditutup.");
  row.push(field);
  if (row.some(Boolean)) rows.push(row);
  const columns = rows.shift() || [];
  return rows.map((values) =>
    Object.fromEntries(columns.map((key, i) => [key, values[i] || ""])),
  );
}
export function jsonRows(input: unknown): PlaneRow[] {
  const isRow = (v: unknown): v is PlaneRow =>
    typeof v === "object" && v !== null && !Array.isArray(v);
  if (Array.isArray(input)) return input.filter(isRow);
  if (isRow(input)) {
    for (const key of ["results", "data", "work_items", "issues", "items"])
      if (Array.isArray(input[key]))
        return (input[key] as unknown[]).filter(isRow);
    return Object.values(input).filter(Array.isArray).flat().filter(isRow);
  }
  return [];
}
const value = (v: unknown): string =>
  v == null
    ? ""
    : Array.isArray(v)
      ? v.map(value).filter(Boolean).join(" | ")
      : typeof v === "object"
        ? value(
            (v as PlaneRow).name ||
              (v as PlaneRow).display_name ||
              (v as PlaneRow).title ||
              (v as PlaneRow).email ||
              "",
          )
        : String(v).trim();
function calendarDate(s: string) {
  if (!s) return "";
  const iso = s.match(/^\d{4}-\d{2}-\d{2}/);
  if (iso) return iso[0];
  const dmy = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})/);
  if (dmy)
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  const d = new Date(s);
  return isNaN(d.getTime()) ? "" : dateOnly(d);
}
export interface ImportStage extends StageInput {
  start: string;
  names: string[];
}
export interface ImportPlan {
  key: string;
  existing?: Project;
  stages: ImportStage[];
}
export function planImport(
  rows: PlaneRow[],
  mode: string,
  target: string,
  workspace: Workspace,
): {
  plans: ImportPlan[];
  recognized: string[];
  used: number;
  skipped: number;
} {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))],
    map: Record<string, string> = {};
  for (const [key, options] of Object.entries(aliases)) {
    const found = keys.find((k) => options.includes(normalize(k)));
    if (found) map[key] = found;
  }
  if (!rows.length || !map.name)
    throw new Error(
      "Kolom nama work item (Name atau Title) tidak ditemukan. Pastikan file berasal dari menu Exports di Plane.",
    );
  const get = (r: PlaneRow, k: string) => value(r[map[k]]);
  const done = (r: PlaneRow) =>
    get(r, "group")
      ? get(r, "group").toLowerCase() === "completed"
      : /done|selesai|complete|closed|finish|resolved/.test(
          get(r, "state").toLowerCase(),
        ) || Boolean(get(r, "done"));
  const used = rows.filter(
    (r) =>
      get(r, "name") &&
      !/cancel|batal/.test(
        `${get(r, "group")} ${get(r, "state")}`.toLowerCase(),
      ),
  );
  const groups = new Map<string, PlaneRow[]>();
  for (const row of used) {
    const key =
      target !== "auto"
        ? `#${target}`
        : get(row, "project") ||
          (get(row, "ident").match(/^[A-Za-z]+(?=-\d)/) || [])[0] ||
          "(tanpa nama project)";
    groups.set(key, [...(groups.get(key) || []), row]);
  }
  const division = (r: PlaneRow): StageInput["divisi"] => {
    const s = `${get(r, "labels")} ${get(r, "module")}`.toLowerCase();
    return /ui|ux|design|desain/.test(s)
      ? "UI/UX"
      : /qa|test|uji/.test(s)
        ? "QA"
        : /dev|backend|frontend|api|mobile|program/.test(s)
          ? "Programmer"
          : /product|brief|prd|klien|client/.test(s)
            ? "Product"
            : "Lainnya";
  };
  const plans = [...groups].map(([key, rs]) => {
    const existing = key.startsWith("#")
      ? workspace.projects.find((p) => p.id === key.slice(1))
      : workspace.projects.find(
          (p) => p.nama.toLowerCase() === key.toLowerCase(),
        );
    const stageGroups =
      mode === "item"
        ? rs.map((r) => [get(r, "name"), [r]] as const)
        : [
            ...rs.reduce((map, r) => {
              const name = get(r, mode) || `Tanpa ${mode}`,
                group = map.get(name) || [];
              map.set(name, [...group, r]);
              return map;
            }, new Map<string, PlaneRow[]>()),
          ];
    const stages = stageGroups
      .map(([nama, group]): ImportStage => {
        const names = [
          ...new Set(
            group
              .map((r) => get(r, "assignee").split(/\s*[|,]\s*/)[0])
              .filter(Boolean),
          ),
        ];
        const allDone = group.every(done);
        return {
          nama,
          divisi: division(group[0]),
          target:
            group
              .map((r) => calendarDate(get(r, "due")))
              .filter(Boolean)
              .sort()
              .pop() || "",
          start:
            group
              .map((r) => calendarDate(get(r, "start")))
              .filter(Boolean)
              .sort()[0] || "",
          bobot: 1,
          done: allDone,
          doneAt: allDone
            ? group
                .map((r) => calendarDate(get(r, "done")))
                .filter(Boolean)
                .sort()
                .pop() || dateOnly(new Date())
            : "",
          catatan:
            mode === "item"
              ? get(group[0], "desc")
                  .replace(/<[^>]+>/g, " ")
                  .replace(/\s+/g, " ")
                  .trim()
                  .slice(0, 400)
              : `${group.length} work item di Plane: ${group
                  .slice(0, 5)
                  .map((r) => get(r, "name"))
                  .join("; ")}${group.length > 5 ? "; …" : ""}`,
          src: "plane",
          names,
          assignee_ids: names.flatMap((name) => {
            const matches = workspace.people.filter(
              (p) => p.nama.toLowerCase() === name.toLowerCase(),
            );
            return matches.length === 1 ? [matches[0].id] : [];
          }),
        };
      })
      .sort((a, b) =>
        (a.start || a.target || "9").localeCompare(b.start || b.target || "9"),
      );
    return { key, existing, stages };
  });
  return {
    plans,
    recognized: Object.values(map),
    used: used.length,
    skipped: rows.length - used.length,
  };
}
