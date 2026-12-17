import { api } from "./api.js";
import type { Assignment, Bundle, StageInput, Workspace } from "./types.js";
import { dateOnly } from "./utils.js";
const STANDARD: [string, StageInput["divisi"], number, number][] = [
  ["Kick-off dan brief bersama", "Product", 1, 0],
  ["Kebutuhan dan PRD terkunci", "Product", 1, 0.08],
  ["Desain UI/UX dan prototipe", "UI/UX", 2, 0.25],
  ["Review desain dengan klien", "Product", 1, 0.3],
  ["Development sprint 1", "Programmer", 2, 0.5],
  ["Review tengah", "Product", 1, 0.52],
  ["Development sprint 2", "Programmer", 2, 0.75],
  ["Uji QA dan perbaikan", "QA", 2, 0.85],
  ["Pra serah terima (UAT)", "Product", 1, 0.9],
  ["Serah terima dan dokumentasi", "Product", 1, 1],
  ["Retro dan catatan playbook", "Product", 1, 1],
];
export function standardStages(project: {
  mulai: string;
  selesai: string;
}): StageInput[] {
  const start = new Date(`${project.mulai}T12:00:00`),
    end = new Date(`${project.selesai}T12:00:00`);
  return STANDARD.map(([nama, divisi, bobot, fraction]) => ({
    nama,
    divisi,
    bobot,
    target: dateOnly(
      new Date(start.getTime() + (end.getTime() - start.getTime()) * fraction),
    ),
    done: false,
    doneAt: "",
    catatan: "",
    src: "",
    assignee_ids: [],
  }));
}
export function standardRaci(
  bundle: Bundle,
  workspace: Workspace,
): Assignment[] {
  const stakeholders = bundle.stakeholderIds
    .map((id) => workspace.stakeholders.find((s) => s.id === id))
    .filter((s) => s !== undefined);
  const manager =
      stakeholders.find((s) => s.peran === "BOD") ??
      stakeholders.find((s) => s.peran === "Internal"),
    client = stakeholders.find((s) => s.peran === "Klien");
  return workspace.activities.flatMap(({ key }): Assignment[] => {
    const assignments: Assignment[] =
      key === "kom" ? [] : [{ activity: key, subject: "pic", value: "R" }];
    if (manager)
      assignments.push({
        activity: key,
        subject: "stakeholder",
        stakeholder_id: manager.id,
        value: key === "kom" ? "R" : ["uat", "bast"].includes(key) ? "I" : "A",
      });
    if (client && key !== "esk" && key !== "kom")
      assignments.push({
        activity: key,
        subject: "stakeholder",
        stakeholder_id: client.id,
        value: ["uat", "bast"].includes(key) ? "A" : key === "rpt" ? "I" : "C",
      });
    return assignments;
  });
}
// Keep a cursor after every accepted write. A failed request stops the operation;
// callers retain this state and must reload before reconciling a conflict.
export async function appendStages(
  bundle: Bundle,
  inputs: StageInput[],
  advance: (next: Bundle, index: number) => void,
) {
  let current = bundle;
  for (let i = 0; i < inputs.length; i++) {
    const result = await api.saveStage(inputs[i], current);
    current = {
      ...current,
      version: result.version,
      project: { ...current.project, version: result.version },
      stages: [...current.stages, result.data],
    };
    advance(current, i + 1);
  }
  return current;
}
