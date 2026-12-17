import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  api,
  ApiError,
  loadBundle,
  personInput,
  projectInput,
  request,
  stakeholderInput,
} from "../api.js";
import {
  ROLES,
  STATUSES,
  type Bundle,
  type Member,
  type Person,
  type PersonInput,
  type Project,
  type ProjectInput,
  type Role,
  type StageInput,
  type Stakeholder,
  type StakeholderInput,
  type Workspace,
  type Versioned,
} from "../types.js";
import { useAuth } from "../auth.js";
import { standardStages, appendStages } from "../templates.js";
import { addMonths, parentCandidates, projectPath } from "../utils.js";
import { PeopleSelect } from "../components/PeopleSelect.js";
import { ErrorNotice, Field, Modal } from "../components/ui.js";

export function useAction(onSaved: () => void) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(null);
  // Ref guards the interval before React has rendered the disabled controls.
  const pending = useRef(false);
  async function run(action: () => Promise<unknown>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
      onSaved();
    } catch (error) {
      setError(error);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}
type Common = { close: () => void; saved: () => void };
const changed = (a: unknown, b: unknown) =>
  JSON.stringify(a) !== JSON.stringify(b);
const confirmDiscard = () =>
  window.confirm("Buang perubahan yang belum disimpan?");
function ReloadDraft({
  error,
  reload,
}: {
  error: unknown;
  reload: () => void;
}) {
  return error instanceof ApiError && error.code === "version_conflict" ? (
    <button type="button" className="button small" onClick={reload}>
      Muat ulang formulir (ganti draf)
    </button>
  ) : null;
}

type PeopleRole = Exclude<Role, "lain">;
const peopleRoles = Object.keys(ROLES).filter(
  (role): role is PeopleRole => role !== "lain",
);
function teamSelections(members: Member[]): Record<PeopleRole, string[]> {
  return Object.fromEntries(
    peopleRoles.map((role) => [
      role,
      members
        .filter((member) => member.role === role)
        .map((member) => member.person_id),
    ]),
  ) as Record<PeopleRole, string[]>;
}
function otherTeamText(members: Member[], people: Person[]): string {
  return members
    .filter((member) => member.role === "lain")
    .map(
      (member) =>
        `${member.label ? member.label + ": " : ""}${people.find((person) => person.id === member.person_id)?.nama || ""}`,
    )
    .join(", ");
}

export function ProjectForm({
  project,
  close,
  saved,
  workspace,
  created,
  remove,
}: Common & {
  project?: Project;
  workspace?: Workspace;
  created?: (id: string) => void;
  remove?: (record: Project) => Promise<void>;
}) {
  const { can } = useAuth();
  const empty: ProjectInput = {
    nama: "",
    parent_project_id: null,
    klien: "",
    mulai: "",
    selesai: "",
    status: "Belum mulai",
    catatan: "",
  };
  const [original, setOriginal] = useState(project),
    [form, setForm] = useState(project ? projectInput(project) : empty);
  const initialMembers =
    workspace && project ? workspace.bundles[project.id].members : [];
  const [team, setTeam] = useState(() => teamSelections(initialMembers));
  const [otherTeam, setOtherTeam] = useState(() =>
    otherTeamText(initialMembers, workspace?.people ?? []),
  );
  const teamBaseline = useRef({ team, otherTeam });
  const peopleCache = useRef([...(workspace?.people ?? [])]);
  const cursor = useRef<Bundle | null>(null),
    remaining = useRef<StageInput[] | null>(null),
    teamSaved = useRef(false);
  const baseline = useRef(form),
    action = useAction(saved);
  const cancel = () => {
    if (
      !action.busy &&
      ((!changed(form, baseline.current) &&
        !changed({ team, otherTeam }, teamBaseline.current)) ||
        confirmDiscard())
    ) {
      if (
        cursor.current ||
        peopleCache.current.length !== (workspace?.people.length ?? 0)
      )
        saved();
      else close();
    }
  };
  const set = (key: keyof ProjectInput, value: string) =>
    setForm((old) => ({ ...old, [key]: value }));
  async function reload() {
    if (!original || !confirmDiscard()) return;
    try {
      const freshBundle = await loadBundle(original.id);
      const fresh = freshBundle.project;
      const input = projectInput(fresh);
      setOriginal(fresh);
      setForm(input);
      baseline.current = input;
      const freshTeam = teamSelections(freshBundle.members);
      const freshOtherTeam = otherTeamText(
        freshBundle.members,
        workspace?.people ?? [],
      );
      setTeam(freshTeam);
      setOtherTeam(freshOtherTeam);
      teamBaseline.current = { team: freshTeam, otherTeam: freshOtherTeam };
      cursor.current = null;
      remaining.current = null;
      teamSaved.current = false;
      action.setError(null);
    } catch (error) {
      action.setError(error);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void action.run(async () => {
      const people = peopleCache.current;
      const members: Member[] = [];
      if (workspace && !teamSaved.current) {
        for (const role of peopleRoles) {
          if ((role === "pic" || role === "apic") && team[role].length > 1)
            throw new Error(
              "PIC dan asisten PIC masing-masing hanya boleh satu orang.",
            );
          for (const id of team[role]) {
            if (!people.some((person) => person.id === id))
              throw new Error(
                "Profil yang dipilih tidak tersedia. Muat ulang data people sebelum menyimpan.",
              );
            members.push({ person_id: id, role, label: "" });
          }
        }
        // Tim lain retains the free-text input and its existing label/name format.
        for (const entry of otherTeam
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean)) {
          const separator = entry.indexOf(":"),
            nama = (separator >= 0 ? entry.slice(separator + 1) : entry).trim(),
            label = separator >= 0 ? entry.slice(0, separator).trim() : "";
          const matches = people.filter(
            (person) =>
              person.nama.toLocaleLowerCase() === nama.toLocaleLowerCase(),
          );
          const existing = initialMembers.find(
            (member) =>
              member.role === "lain" &&
              matches.some((person) => person.id === member.person_id) &&
              member.label === label,
          );
          if (matches.length > 1 && !existing)
            throw new Error(
              `Nama “${nama}” memiliki lebih dari satu profil. Periksa anggota Tim lain.`,
            );
          let person = existing
            ? people.find((person) => person.id === existing.person_id)
            : matches[0];
          if (!person) {
            person = await api.savePerson({
              nama,
              jabatan_id: null,
              divisi: ROLES.lain,
              skill: "",
              catatan: "",
            });
            people.push(person);
          }
          if (
            !members.some(
              (member) =>
                member.person_id === person.id && member.role === "lain",
            )
          )
            members.push({ person_id: person.id, role: "lain", label });
        }
      }
      let current = cursor.current;
      if (!current) {
        const result = await api.saveProject(form, original);
        setOriginal(result);
        current =
          workspace && original && workspace.bundles[original.id]
            ? {
                ...workspace.bundles[original.id],
                project: result,
                version: result.version,
              }
            : {
                project: result,
                version: result.version,
                stages: [],
                members: [],
                stakeholderIds: [],
                raci: [],
              };
        cursor.current = current;
        if (!original && workspace) remaining.current = standardStages(form);
      }
      if (workspace && !teamSaved.current) {
        const result = (await api.members(current, members)) as Versioned<
          Member[]
        >;
        current = {
          ...current,
          version: result.version,
          project: { ...current.project, version: result.version },
          members,
        };
        cursor.current = current;
        teamSaved.current = true;
      }
      if (remaining.current?.length) {
        const plan = remaining.current;
        current = await appendStages(current, plan, (next, index) => {
          cursor.current = next;
          remaining.current = plan.slice(index);
        });
      }
      created?.(current.project.id);
    });
  }
  return (
    <Modal
      title={project ? "Edit info project" : "Project baru"}
      close={cancel}
      busy={action.busy}
    >
      <form onSubmit={submit}>
        <div className="form-body">
          <ErrorNotice error={action.error}>
            {cursor.current ? (
              <button
                type="button"
                className="btn sm"
                onClick={() => void reload()}
              >
                Muat ulang formulir (ganti draf)
              </button>
            ) : (
              <ReloadDraft error={action.error} reload={() => void reload()} />
            )}
          </ErrorNotice>
          <fieldset
            disabled={action.busy || Boolean(cursor.current)}
            className="form-grid"
          >
            <Field label="Nama project" wide>
              <input
                autoFocus
                required
                maxLength={200}
                value={form.nama}
                onChange={(e) => set("nama", e.target.value)}
                placeholder="Apa yang sedang dikerjakan?"
              />
            </Field>
            <Field label="Parent project (opsional)">
              <select
                value={form.parent_project_id ?? ""}
                onChange={(e) =>
                  setForm((old) => ({
                    ...old,
                    parent_project_id: e.target.value ? e.target.value : null,
                  }))
                }
              >
                <option value="">Tanpa parent — project utama</option>
                {parentCandidates(workspace?.projects ?? [], original?.id).map(
                  (p) => (
                    <option key={p.id} value={p.id}>
                      {projectPath(p, workspace?.projects ?? [])}
                    </option>
                  ),
                )}
              </select>
            </Field>
            <Field label="Klien">
              <input
                maxLength={200}
                value={form.klien}
                onChange={(e) => set("klien", e.target.value)}
                placeholder="Nama klien"
              />
            </Field>
            {workspace && (
              <>
                {peopleRoles.map((role) => (
                  <PeopleSelect
                    key={role}
                    label={
                      role === "apic" ? "Asisten PIC Product" : ROLES[role]
                    }
                    people={workspace.people}
                    value={team[role]}
                    multiple={role !== "pic" && role !== "apic"}
                    disabled={action.busy || Boolean(cursor.current)}
                    onChange={(ids) =>
                      setTeam((old) => ({ ...old, [role]: ids }))
                    }
                  />
                ))}
                <Field label="Tim lain" hint="contoh: Hardware: Sinta">
                  <input
                    value={otherTeam}
                    onChange={(event) => setOtherTeam(event.target.value)}
                  />
                </Field>
              </>
            )}
            <Field label="Mulai">
              <input
                required
                type="date"
                value={form.mulai}
                onChange={(e) => set("mulai", e.target.value)}
              />
            </Field>
            <div className="target-date-field">
              <Field label="Target selesai">
                <input
                  required
                  type="date"
                  min={form.mulai || undefined}
                  value={form.selesai}
                  onChange={(e) => set("selesai", e.target.value)}
                />
              </Field>
              <div
                className="date-shortcuts"
                role="group"
                aria-label="Pintasan target selesai"
              >
                {[3, 6, 9, 12].map((months) => (
                  <button
                    key={months}
                    type="button"
                    className="btn sm"
                    disabled={!form.mulai}
                    onClick={() =>
                      set("selesai", addMonths(form.mulai, months))
                    }
                  >
                    {months === 12 ? "+1 tahun" : `+${months} bulan`}
                  </button>
                ))}
              </div>
              <p className="date-shortcut-hint">
                Dari tanggal mulai. Target tetap bisa diubah manual.
              </p>
            </div>
            <Field label="Status" wide>
              <select
                value={form.status}
                onChange={(e) => set("status", e.target.value)}
              >
                {STATUSES.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
            <Field label="Catatan" wide>
              <textarea
                rows={3}
                maxLength={10000}
                value={form.catatan}
                onChange={(e) => set("catatan", e.target.value)}
                placeholder="Konteks, keputusan, atau hal yang perlu diperhatikan…"
              />
            </Field>
          </fieldset>
          {!project && workspace && (
            <p className="mute">
              Project baru otomatis diberi tahapan standar. Tahapan bisa diubah
              di tab Detail project.
            </p>
          )}
          {cursor.current && Boolean(action.error) && (
            <p className="mute">
              Sebagian perubahan sudah tersimpan. Draf tetap ada; muat ulang
              formulir untuk meninjau sebelum melanjutkan.
            </p>
          )}
        </div>
        <footer className="form-footer">
          <button
            type="button"
            className="btn danger"
            disabled={!project || action.busy || !can("projects.delete")}
            onClick={() => {
              if (
                remove &&
                window.confirm(
                  `Hapus project “${original?.nama}” beserta seluruh tahapan dan penugasannya?`,
                )
              )
                void action.run(() => remove(original!));
            }}
          >
            Hapus
          </button>
          <div className="button-group">
            <button
              type="button"
              className="btn"
              disabled={action.busy}
              onClick={cancel}
            >
              Batal
            </button>
            <button
              type="submit"
              className="btn p"
              disabled={
                action.busy ||
                Boolean(action.error && cursor.current) ||
                (action.error instanceof ApiError &&
                  action.error.code === "version_conflict")
              }
            >
              {action.busy ? "Menyimpan…" : "Simpan"}
            </button>
          </div>
        </footer>
      </form>
    </Modal>
  );
}

export function ProfileForm({
  kind,
  person,
  stakeholder,
  close,
  saved,
  context,
  remove,
  linkedBundle,
}: Common & {
  kind: "person" | "stakeholder";
  person?: Person;
  stakeholder?: Stakeholder;
  context?: ReactNode | ((finish: () => Promise<boolean>) => ReactNode);
  remove?: () => Promise<void>;
  linkedBundle?: Bundle;
}) {
  const { can } = useAuth();
  const [roles, setRoles] = useState<import("../types.js").Jabatan[]>([]);
  useEffect(() => {
    if (kind === "person")
      void request<{ data: import("../types.js").Jabatan[] }>("/jabatan")
        .then((v) => setRoles(v.data))
        .catch(() => {});
  }, [kind]);
  const emptyPerson: PersonInput = {
    nama: "",
    jabatan_id: null,
    divisi: "",
    skill: "",
    catatan: "",
  };
  const emptyStakeholder: StakeholderInput = {
    nama: "",
    peran: "Internal",
    fokus: "",
    gaya: "",
    kanal: "",
    frekuensi: "",
    format: "",
  };
  const [unlinkFailed, setUnlinkFailed] = useState(false);
  const [p, setP] = useState(person ? personInput(person) : emptyPerson),
    [s, setS] = useState(
      stakeholder ? stakeholderInput(stakeholder) : emptyStakeholder,
    );
  const [error, setError] = useState<unknown>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const existing = useRef<Person | Stakeholder | undefined>(
      person || stakeholder,
    ),
    baseline = useRef({ p, s }),
    live = useRef({ p, s });
  const blocked = useRef(false),
    pending = useRef<Promise<boolean> | null>(null),
    link = useRef(linkedBundle),
    linked = useRef(!linkedBundle);
  live.current = { p, s };
  const dirty = changed(live.current, baseline.current),
    conflict = error instanceof ApiError && error.code === "version_conflict";
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (changed(live.current, baseline.current)) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  function set(key: string, value: string) {
    if (kind === "person") setP((old) => ({ ...old, [key]: value }));
    else setS((old) => ({ ...old, [key]: value }));
  }
  async function persist(manual = false): Promise<boolean> {
    if (pending.current) {
      await pending.current;
      return blocked.current ? false : persist(manual);
    }
    if (blocked.current && !manual) return false;
    if (manual) blocked.current = false;
    if (!changed(live.current, baseline.current) && linked.current) return true;
    if (
      !(kind === "person" ? live.current.p.nama : live.current.s.nama).trim()
    ) {
      setError(new Error("Nama wajib diisi."));
      blocked.current = true;
      return false;
    }
    setBusy(true);
    setError(null);
    const save = (async () => {
      try {
        do {
          const input = live.current;
          if (changed(input, baseline.current) || !existing.current) {
            existing.current =
              kind === "person"
                ? await api.savePerson(
                    input.p,
                    existing.current as Person | undefined,
                  )
                : await api.saveStakeholder(
                    input.s,
                    existing.current as Stakeholder | undefined,
                  );
            baseline.current = input;
          }
          if (!linked.current && link.current && existing.current) {
            await api.stakeholders(link.current, [
              ...link.current.stakeholderIds,
              existing.current.id,
            ]);
            linked.current = true;
          }
        } while (changed(live.current, baseline.current));
        setMessage("Perubahan tersimpan.");
        return true;
      } catch (e) {
        blocked.current = true;
        setError(e);
        return false;
      } finally {
        setBusy(false);
        pending.current = null;
      }
    })();
    pending.current = save;
    return save;
  }
  async function finish() {
    if (await persist()) {
      saved();
      return true;
    }
    return false;
  }
  function cancel() {
    if (busy) return;
    if (blocked.current) {
      if (!dirty || confirmDiscard()) saved();
    } else void finish();
  }
  async function reload() {
    if (!existing.current || !confirmDiscard()) return;
    try {
      if (kind === "person") {
        const fresh = await request<Person>(`/people/${existing.current.id}`);
        existing.current = fresh;
        const input = personInput(fresh);
        setP(input);
        baseline.current = { p: input, s };
      } else {
        const fresh = await request<Stakeholder>(
          `/stakeholders/${existing.current.id}`,
        );
        existing.current = fresh;
        const input = stakeholderInput(fresh);
        setS(input);
        baseline.current = { p, s: input };
      }
      if (link.current && !linked.current)
        link.current = await loadBundle(link.current.project.id);
      blocked.current = false;
      setError(null);
    } catch (e) {
      setError(e);
    }
  }
  const values: Record<string, string> =
    kind === "person" ? { ...p, jabatan_id: p.jabatan_id || "" } : { ...s };
  const fields =
    kind === "person"
      ? [
          { key: "divisi", label: "Divisi" },
          { key: "skill", label: "Skill", area: true },
          { key: "catatan", label: "Catatan pengembangan", area: true },
        ]
      : [
          { key: "fokus", label: "Fokus dan kepentingan", area: true },
          { key: "gaya", label: "Karakter dan cara berkomunikasi", area: true },
          { key: "kanal", label: "Kanal lapor" },
          { key: "frekuensi", label: "Frekuensi" },
          { key: "format", label: "Format laporan yang disukai", area: true },
        ];
  return (
    <Modal
      title={
        values.nama ||
        `Tambah ${kind === "person" ? "anggota tim" : "stakeholder"}`
      }
      close={cancel}
      busy={busy}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!conflict)
            void persist(true).then((ok) => {
              if (ok) saved();
            });
        }}
        onBlur={(e) => {
          const element = e.target as HTMLElement;
          if (["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName))
            void persist();
        }}
      >
        <div className={`form-body ${context ? "profile-columns" : ""}`}>
          <div>
            <p className="mute" style={{ fontSize: 13 }}>
              Profil dipakai bersama di semua project. Perubahan langsung
              tersimpan. Tulis catatan secara profesional.
            </p>
            <ErrorNotice error={error}>
              {unlinkFailed ? (
                <button type="button" className="btn sm" onClick={saved}>
                  Muat ulang project
                </button>
              ) : (
                <ReloadDraft error={error} reload={() => void reload()} />
              )}
            </ErrorNotice>
            <fieldset
              className="form-grid"
              disabled={
                conflict ||
                !can(
                  kind === "person"
                    ? person
                      ? "people.edit"
                      : "people.create"
                    : stakeholder
                      ? "stakeholders.edit"
                      : "stakeholders.create",
                )
              }
            >
              <Field
                label={kind === "person" ? "Nama" : "Nama atau jabatan"}
                wide
              >
                <input
                  autoFocus
                  required
                  maxLength={200}
                  value={values.nama}
                  onChange={(e) => set("nama", e.target.value)}
                />
              </Field>
              {kind === "stakeholder" && (
                <Field label="Peran">
                  <select
                    value={s.peran}
                    onChange={(e) => set("peran", e.target.value)}
                  >
                    {["BOD", "Klien", "Internal", "Lainnya"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </Field>
              )}
              {kind === "person" && (
                <Field label="Jabatan" wide>
                  <select
                    disabled={!can("accounts.manage")}
                    value={p.jabatan_id || ""}
                    onChange={(e) =>
                      setP((old) => ({
                        ...old,
                        jabatan_id: e.target.value || null,
                      }))
                    }
                  >
                    <option value="">Belum ditetapkan</option>
                    {roles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.nama}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              {fields.map((f) => (
                <Field
                  key={f.key}
                  label={f.label}
                  wide={f.area}
                  hint={f.key === "skill" ? "pisahkan dengan koma" : undefined}
                >
                  {f.area ? (
                    <textarea
                      rows={3}
                      maxLength={f.key === "skill" ? 2000 : 10000}
                      value={values[f.key]}
                      onChange={(e) => set(f.key, e.target.value)}
                    />
                  ) : (
                    <input
                      maxLength={200}
                      value={values[f.key]}
                      onChange={(e) => set(f.key, e.target.value)}
                    />
                  )}
                </Field>
              ))}
            </fieldset>
            {kind === "person" && (
              <div className="ppl" style={{ marginTop: 12 }}>
                {p.skill
                  .split(",")
                  .map((v) => v.trim())
                  .filter(Boolean)
                  .map((skill, i) => (
                    <span key={i}>{skill}</span>
                  ))}
              </div>
            )}
            <p className="mute" role="status">
              {busy ? "Menyimpan…" : message}
            </p>
          </div>
          {typeof context === "function" ? context(finish) : context}
        </div>
        <footer className="form-footer">
          {remove ? (
            <button
              type="button"
              className="btn danger"
              disabled={busy || dirty || Boolean(error)}
              onClick={() => {
                if (
                  remove &&
                  window.confirm("Keluarkan stakeholder dari project ini?")
                ) {
                  setBusy(true);
                  void remove()
                    .catch((e) => {
                      blocked.current = true;
                      setUnlinkFailed(true);
                      setError(e);
                    })
                    .finally(() => setBusy(false));
                }
              }}
            >
              Keluarkan dari project
            </button>
          ) : (
            <span />
          )}
          <button type="submit" className="btn p" disabled={busy || conflict}>
            {error ? "Coba simpan lagi" : "Selesai"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
