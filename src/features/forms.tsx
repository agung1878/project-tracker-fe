import { useRef, useState, type FormEvent } from "react";
import {
  api,
  ApiError,
  loadBundle,
  personInput,
  projectInput,
  request,
  stageInput,
  stakeholderInput,
} from "../api.js";
import {
  DIVISIONS,
  ROLES,
  STATUSES,
  type Bundle,
  type Member,
  type Person,
  type PersonInput,
  type Project,
  type ProjectInput,
  type Role,
  type Stage,
  type StageInput,
  type Stakeholder,
  type StakeholderInput,
} from "../types.js";
import {
  ErrorNotice,
  Field,
  Icon,
  Modal,
  SubmitBar,
} from "../components/ui.js";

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

export function ProjectForm({
  project,
  close,
  saved,
}: Common & { project?: Project }) {
  const empty: ProjectInput = {
    nama: "",
    kode: "",
    klien: "",
    mulai: "",
    selesai: "",
    status: "Belum mulai",
    catatan: "",
  };
  const [original, setOriginal] = useState(project),
    [form, setForm] = useState(project ? projectInput(project) : empty);
  const baseline = useRef(form),
    action = useAction(saved);
  const cancel = () => {
    if (!action.busy && (!changed(form, baseline.current) || confirmDiscard()))
      close();
  };
  const set = (key: keyof ProjectInput, value: string) =>
    setForm((old) => ({ ...old, [key]: value }));
  async function reload() {
    if (!original || !confirmDiscard()) return;
    try {
      const fresh = await request<Project>(`/projects/${original.id}`);
      const input = projectInput(fresh);
      setOriginal(fresh);
      setForm(input);
      baseline.current = input;
      action.setError(null);
    } catch (error) {
      action.setError(error);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void action.run(() => api.saveProject(form, original));
  }
  return (
    <Modal
      title={original ? "Edit project" : "Project baru"}
      close={cancel}
      busy={action.busy}
    >
      <form onSubmit={submit}>
        <div className="form-body">
          <p className="muted">
            Mulai dari informasi utama. Tambahkan tim dan tahapan setelah
            project dibuat.
          </p>
          <ErrorNotice error={action.error}>
            <ReloadDraft error={action.error} reload={() => void reload()} />
          </ErrorNotice>
          <fieldset disabled={action.busy} className="form-grid">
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
            <Field label="Kode project">
              <input
                maxLength={100}
                value={form.kode}
                onChange={(e) => set("kode", e.target.value)}
                placeholder="PRJ-01"
              />
            </Field>
            <Field label="Klien">
              <input
                maxLength={200}
                value={form.klien}
                onChange={(e) => set("klien", e.target.value)}
                placeholder="Nama klien"
              />
            </Field>
            <Field label="Tanggal mulai">
              <input
                required
                type="date"
                value={form.mulai}
                onChange={(e) => set("mulai", e.target.value)}
              />
            </Field>
            <Field label="Target selesai">
              <input
                required
                type="date"
                min={form.mulai || undefined}
                value={form.selesai}
                onChange={(e) => set("selesai", e.target.value)}
              />
            </Field>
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
        </div>
        <SubmitBar
          busy={action.busy}
          cancel={cancel}
          label={original ? undefined : "Buat project"}
        />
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
}: Common & {
  kind: "person" | "stakeholder";
  person?: Person;
  stakeholder?: Stakeholder;
}) {
  const [oldPerson, setOldPerson] = useState(person),
    [oldStakeholder, setOldStakeholder] = useState(stakeholder);
  const [p, setP] = useState<PersonInput>(
    person
      ? personInput(person)
      : { nama: "", jabatan: "", divisi: "", skill: "", catatan: "" },
  );
  const [s, setS] = useState<StakeholderInput>(
    stakeholder
      ? stakeholderInput(stakeholder)
      : {
          nama: "",
          peran: "Internal",
          fokus: "",
          gaya: "",
          kanal: "",
          frekuensi: "",
          format: "",
        },
  );
  const initial = useRef({ p, s }),
    action = useAction(saved);
  const cancel = () => {
    if (
      !action.busy &&
      (!changed({ p, s }, initial.current) || confirmDiscard())
    )
      close();
  };
  const existing = kind === "person" ? oldPerson : oldStakeholder;
  const fields =
    kind === "person"
      ? [
          { name: "jabatan", label: "Jabatan", max: 200 },
          { name: "divisi", label: "Divisi", max: 100 },
          { name: "skill", label: "Skill", max: 2000, area: true },
          {
            name: "catatan",
            label: "Catatan pengembangan",
            max: 10000,
            area: true,
          },
        ]
      : [
          {
            name: "fokus",
            label: "Fokus dan kepentingan",
            max: 10000,
            area: true,
          },
          { name: "gaya", label: "Cara berkomunikasi", max: 10000, area: true },
          { name: "kanal", label: "Kanal komunikasi", max: 200 },
          { name: "frekuensi", label: "Frekuensi", max: 100 },
          { name: "format", label: "Format laporan", max: 10000, area: true },
        ];
  const values: Record<string, string> =
    kind === "person" ? { ...p } : { ...s };
  function set(key: string, value: string) {
    if (kind === "person") setP((old) => ({ ...old, [key]: value }));
    else setS((old) => ({ ...old, [key]: value }));
  }
  async function reload() {
    if (!existing || !confirmDiscard()) return;
    try {
      if (kind === "person") {
        const fresh = await request<Person>(`/people/${existing.id}`);
        const input = personInput(fresh);
        setOldPerson(fresh);
        setP(input);
        initial.current = { p: input, s };
      } else {
        const fresh = await request<Stakeholder>(
          `/stakeholders/${existing.id}`,
        );
        const input = stakeholderInput(fresh);
        setOldStakeholder(fresh);
        setS(input);
        initial.current = { p, s: input };
      }
      action.setError(null);
    } catch (error) {
      action.setError(error);
    }
  }
  return (
    <Modal
      title={`${existing ? "Edit" : "Tambah"} ${kind === "person" ? "anggota tim" : "stakeholder"}`}
      close={cancel}
      busy={action.busy}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void action.run(() =>
            kind === "person"
              ? api.savePerson(p, oldPerson)
              : api.saveStakeholder(s, oldStakeholder),
          );
        }}
      >
        <div className="form-body">
          <p className="muted">
            Profil ini digunakan bersama di seluruh project. Tulis catatan
            secara profesional.
          </p>
          <ErrorNotice error={action.error}>
            <ReloadDraft error={action.error} reload={() => void reload()} />
          </ErrorNotice>
          <fieldset disabled={action.busy} className="form-grid">
            <Field label="Nama" wide>
              <input
                autoFocus
                required
                maxLength={200}
                value={values.nama}
                onChange={(e) => set("nama", e.target.value)}
              />
            </Field>
            {kind === "stakeholder" && (
              <Field label="Peran" wide>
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
            {fields.map((f) => (
              <Field key={f.name} label={f.label} wide={f.area}>
                {f.area ? (
                  <textarea
                    rows={3}
                    maxLength={f.max}
                    value={values[f.name]}
                    onChange={(e) => set(f.name, e.target.value)}
                  />
                ) : (
                  <input
                    maxLength={f.max}
                    value={values[f.name]}
                    onChange={(e) => set(f.name, e.target.value)}
                  />
                )}
              </Field>
            ))}
          </fieldset>
        </div>
        <SubmitBar busy={action.busy} cancel={cancel} />
      </form>
    </Modal>
  );
}

export function StageForm({
  bundle,
  stage,
  people,
  close,
  saved,
}: Common & { bundle: Bundle; stage?: Stage; people: Person[] }) {
  const [snapshot, setSnapshot] = useState(bundle),
    [old, setOld] = useState(stage);
  const [form, setForm] = useState<StageInput>(
    stage
      ? stageInput(stage)
      : {
          nama: "",
          divisi: "Product",
          target: "",
          bobot: 1,
          done: false,
          doneAt: "",
          catatan: "",
          src: "",
          assignee_ids: [],
        },
  );
  const baseline = useRef(form),
    action = useAction(saved);
  const cancel = () => {
    if (!action.busy && (!changed(form, baseline.current) || confirmDiscard()))
      close();
  };
  const set = <K extends keyof StageInput>(key: K, value: StageInput[K]) =>
    setForm((old) => ({ ...old, [key]: value }));
  async function reload() {
    if (!confirmDiscard()) return;
    try {
      const fresh = await loadBundle(snapshot.project.id),
        found = old ? fresh.stages.find((s) => s.id === old.id) : undefined;
      if (old && !found)
        throw new Error(
          "Tahapan sudah dihapus. Tutup formulir dan muat ulang project.",
        );
      const input = found ? stageInput(found) : form;
      setSnapshot(fresh);
      setOld(found);
      setForm(input);
      baseline.current = input;
      action.setError(null);
    } catch (error) {
      action.setError(error);
    }
  }
  return (
    <Modal
      title={old ? "Edit tahapan" : "Tahapan baru"}
      close={cancel}
      busy={action.busy}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void action.run(() => api.saveStage(form, snapshot, old));
        }}
      >
        <div className="form-body">
          <ErrorNotice error={action.error}>
            <ReloadDraft error={action.error} reload={() => void reload()} />
          </ErrorNotice>
          <fieldset disabled={action.busy} className="form-grid">
            <Field label="Nama tahapan" wide>
              <input
                autoFocus
                required
                maxLength={200}
                value={form.nama}
                onChange={(e) => set("nama", e.target.value)}
              />
            </Field>
            <Field label="Divisi">
              <select
                value={form.divisi}
                onChange={(e) =>
                  set("divisi", e.target.value as StageInput["divisi"])
                }
              >
                {DIVISIONS.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
            <Field label="Bobot">
              <input
                required
                type="number"
                min={1}
                max={10}
                step={1}
                value={form.bobot}
                onChange={(e) => set("bobot", Number(e.target.value))}
              />
            </Field>
            <Field label="Target selesai">
              <input
                type="date"
                value={form.target}
                onChange={(e) => set("target", e.target.value)}
              />
            </Field>
            <Field label="Status">
              <span className="checkbox-line">
                <input
                  type="checkbox"
                  checked={form.done}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      done: e.target.checked,
                      doneAt: "",
                    }))
                  }
                />
                Sudah selesai
              </span>
            </Field>
            {form.done && (
              <Field
                label="Tanggal selesai"
                hint="Kosongkan untuk menggunakan tanggal penyelesaian dari server."
              >
                <input
                  type="date"
                  value={form.doneAt}
                  onChange={(e) => set("doneAt", e.target.value)}
                />
              </Field>
            )}
            <Field
              label="Penanggung jawab"
              wide
              hint="Tahan Cmd/Ctrl untuk memilih beberapa orang. Boleh dari luar tim project."
            >
              <select
                multiple
                size={Math.min(5, Math.max(2, people.length))}
                value={form.assignee_ids.map(String)}
                onChange={(e) =>
                  set(
                    "assignee_ids",
                    [...e.target.selectedOptions].map((o) => Number(o.value)),
                  )
                }
              >
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nama}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Catatan" wide>
              <textarea
                rows={3}
                maxLength={10000}
                value={form.catatan}
                onChange={(e) => set("catatan", e.target.value)}
              />
            </Field>
          </fieldset>
        </div>
        <SubmitBar busy={action.busy} cancel={cancel} />
      </form>
    </Modal>
  );
}

export function TeamForm({
  bundle,
  people,
  close,
  saved,
}: Common & { bundle: Bundle; people: Person[] }) {
  const [snapshot, setSnapshot] = useState(bundle),
    [members, setMembers] = useState(bundle.members);
  const baseline = useRef(members),
    action = useAction(saved);
  const cancel = () => {
    if (
      !action.busy &&
      (!changed(members, baseline.current) || confirmDiscard())
    )
      close();
  };
  function set(index: number, update: Partial<Member>) {
    setMembers((old) =>
      old.map((m, i) => (i === index ? { ...m, ...update } : m)),
    );
  }
  async function reload() {
    if (confirmDiscard())
      try {
        const fresh = await loadBundle(bundle.project.id);
        setSnapshot(fresh);
        setMembers(fresh.members);
        baseline.current = fresh.members;
        action.setError(null);
      } catch (error) {
        action.setError(error);
      }
  }
  return (
    <Modal title="Atur tim project" close={cancel} busy={action.busy}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void action.run(() => api.members(snapshot, members));
        }}
      >
        <div className="form-body">
          <p className="muted">
            Tetapkan satu PIC Product dan paling banyak satu asisten PIC. Satu
            orang boleh memiliki beberapa peran.
          </p>
          <ErrorNotice error={action.error}>
            <ReloadDraft error={action.error} reload={() => void reload()} />
          </ErrorNotice>
          <fieldset disabled={action.busy}>
            {members.map((m, index) => (
              <div className="member-row" key={index}>
                <Field label={`Orang ${index + 1}`}>
                  <select
                    required
                    value={m.person_id || ""}
                    onChange={(e) =>
                      set(index, { person_id: Number(e.target.value) })
                    }
                  >
                    <option value="">Pilih orang</option>
                    {people.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nama}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Peran">
                  <select
                    value={m.role}
                    onChange={(e) =>
                      set(index, { role: e.target.value as Role, label: "" })
                    }
                  >
                    {Object.entries(ROLES).map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
                <button
                  type="button"
                  className="icon-button danger"
                  aria-label={`Keluarkan anggota ${index + 1}`}
                  onClick={() =>
                    setMembers((old) => old.filter((_, i) => i !== index))
                  }
                >
                  <Icon name="close" />
                </button>
                {m.role === "lain" && (
                  <Field label="Label divisi">
                    <input
                      maxLength={200}
                      value={m.label}
                      onChange={(e) => set(index, { label: e.target.value })}
                      placeholder="Hardware, Sales…"
                    />
                  </Field>
                )}
              </div>
            ))}
            {!people.length && (
              <p>
                Belum ada orang. Tambahkan profil melalui menu Tim & orang
                terlebih dahulu.
              </p>
            )}
            <button
              type="button"
              className="button"
              disabled={!people.length || members.length >= 1000}
              onClick={() =>
                setMembers((old) => [
                  ...old,
                  { person_id: 0, role: "prog", label: "" },
                ])
              }
            >
              <Icon name="plus" />
              Tambah anggota
            </button>
          </fieldset>
        </div>
        <SubmitBar busy={action.busy} cancel={cancel} />
      </form>
    </Modal>
  );
}

export function StakeholderLinksForm({
  bundle,
  stakeholders,
  close,
  saved,
}: Common & { bundle: Bundle; stakeholders: Stakeholder[] }) {
  const [snapshot, setSnapshot] = useState(bundle),
    [ids, setIds] = useState(bundle.stakeholderIds);
  const baseline = useRef(ids),
    action = useAction(saved);
  const cancel = () => {
    if (!action.busy && (!changed(ids, baseline.current) || confirmDiscard()))
      close();
  };
  async function reload() {
    if (confirmDiscard())
      try {
        const fresh = await loadBundle(bundle.project.id);
        setSnapshot(fresh);
        setIds(fresh.stakeholderIds);
        baseline.current = fresh.stakeholderIds;
        action.setError(null);
      } catch (error) {
        action.setError(error);
      }
  }
  return (
    <Modal title="Stakeholder project" close={cancel} busy={action.busy}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void action.run(() => api.stakeholders(snapshot, ids));
        }}
      >
        <div className="form-body">
          <p className="muted">
            Mengeluarkan stakeholder juga menghapus tugas RACI miliknya pada
            project ini. Profil bersama tetap ada.
          </p>
          <ErrorNotice error={action.error}>
            <ReloadDraft error={action.error} reload={() => void reload()} />
          </ErrorNotice>
          <fieldset disabled={action.busy} className="check-list">
            {stakeholders.map((s) => (
              <label key={s.id}>
                <input
                  type="checkbox"
                  checked={ids.includes(s.id)}
                  onChange={(e) =>
                    setIds((old) =>
                      e.target.checked
                        ? [...old, s.id]
                        : old.filter((id) => id !== s.id),
                    )
                  }
                />
                <span>
                  <b>{s.nama}</b>
                  <small>
                    {s.peran} · {s.kanal || "Kanal belum diatur"}
                  </small>
                </span>
              </label>
            ))}
            {!stakeholders.length && (
              <p>
                Tambahkan profil stakeholder melalui menu Stakeholder terlebih
                dahulu.
              </p>
            )}
          </fieldset>
        </div>
        <SubmitBar busy={action.busy} cancel={cancel} />
      </form>
    </Modal>
  );
}
