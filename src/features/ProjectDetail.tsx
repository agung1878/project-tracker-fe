import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "../auth.js";
import { api, ApiError, loadBundle, stageInput } from "../api.js";
import { ErrorNotice, Progress, StatusBadge } from "../components/ui.js";
import { ProfileForm, useAction } from "./forms.js";
import { PersonProfile } from "./TrackerViews.js";
import { appendStages, standardRaci, standardStages } from "../templates.js";
import {
  DIVISIONS,
  ROLES,
  type Assignment,
  type Bundle,
  type Stage,
  type StageInput,
  type Workspace,
} from "../types.js";
import { dateOnly, formatDate, personName, picName } from "../utils.js";
export function ProjectDetail({
  bundle,
  workspace,
  open,
  close,
  saved,
  refresh,
  disabled,
  markDirty,
}: {
  bundle: Bundle;
  workspace: Workspace;
  open: (node: ReactNode) => void;
  close: () => void;
  saved: () => void;
  refresh: () => void;
  disabled: boolean;
  markDirty: (dirty: boolean) => void;
}) {
  const { can } = useAuth();
  const action = useAction(refresh),
    p = bundle.project,
    busy = disabled || action.busy || !can("projects.edit");
  const drafts = useRef(new Set<number | string>());
  const dirtyChanged = useCallback(
    (id: string | string, value: boolean) => {
      if (value) drafts.current.add(id);
      else drafts.current.delete(id);
      markDirty(drafts.current.size > 0);
    },
    [markDirty],
  );
  useEffect(() => () => markDirty(false), [markDirty]);
  const today = dateOnly(new Date()),
    next = bundle.stages.find((s) => !s.done),
    late = bundle.stages.filter((s) => !s.done && s.target && s.target < today);
  const [templateCursor, setTemplateCursor] = useState<Bundle | null>(null);
  const [templateRemaining, setTemplateRemaining] = useState<
    StageInput[] | null
  >(null);
  async function replaceTemplate() {
    let current = templateCursor ?? bundle;
    let inputs = templateRemaining;
    if (!inputs) {
      if (
        bundle.stages.length &&
        !window.confirm("Ganti semua tahapan dengan tahapan standar?")
      )
        return;
      inputs = standardStages(p);
      setTemplateRemaining(inputs);
      setTemplateCursor(current);
    }
    await action.run(async () => {
      for (const stage of [...current.stages]) {
        await api.removeStage(current, stage);
        current = {
          ...current,
          version: current.version + 1,
          stages: current.stages.filter((s) => s.id !== stage.id),
        };
        setTemplateCursor(current);
      }
      const plan = inputs!;
      await appendStages(current, plan, (next, index) => {
        current = next;
        setTemplateCursor(next);
        setTemplateRemaining(plan.slice(index));
      });
      setTemplateCursor(null);
      setTemplateRemaining(null);
    });
  }
  return (
    <>
      <ErrorNotice error={action.error}>
        {templateCursor && (
          <p>
            Operasi berhenti. Perubahan yang sudah diterima tetap tersimpan;
            muat ulang project untuk meninjaunya.
          </p>
        )}
        <button
          className="btn sm"
          onClick={() => {
            setTemplateCursor(null);
            setTemplateRemaining(null);
            action.setError(null);
            refresh();
          }}
        >
          Muat ulang project
        </button>
      </ErrorNotice>
      <div className="dgrid">
        <div className="panel">
          <div className="detail-title">
            <h2>{p.nama}</h2>
            <StatusBadge status={p.status} />
          </div>
          <div className="info">
            <div>
              <small>Parent project</small>
              {p.parent_project_id ? (
                <a className="pn" href={`#projects/${p.parent_project_id}`}>
                  {workspace.projects.find(
                    (parent) => parent.id === p.parent_project_id,
                  )?.nama || "Project #" + p.parent_project_id}
                </a>
              ) : (
                "Project utama"
              )}
            </div>
            <div>
              <small>Klien</small>
              {p.klien || "–"}
            </div>
            <div>
              <small>Mulai</small>
              {formatDate(p.mulai)}
            </div>
            <div>
              <small>Target selesai</small>
              {formatDate(p.selesai)}
            </div>
          </div>
          <div className="detail-note">
            <small className="mute">Catatan</small>
            <p>{p.catatan || "Belum ada catatan."}</p>
          </div>
        </div>
        <div className="panel">
          <div className="prog">
            <div className="n">{p.progress}%</div>
            <div style={{ flex: 1 }}>
              <b>Progres dari tahapan</b>
              <div className="pb">
                <i style={{ width: `${p.progress}%` }} />
              </div>
              <span className="mute">
                {p.completed_stages} dari {p.total_stages} tahapan selesai,
                dihitung berdasarkan bobot.
              </span>
            </div>
          </div>
          <p style={{ margin: "16px 0 0" }}>
            {next ? (
              <>
                Tahap berikutnya: <b>{next.nama}</b>
                {next.target ? ` · target ${formatDate(next.target)}` : ""}
              </>
            ) : bundle.stages.length ? (
              "Semua tahapan selesai."
            ) : (
              "Belum ada tahapan."
            )}
          </p>
          {late.length > 0 && (
            <p className="warn">
              {late.length} tahapan lewat target dan belum dicentang.
            </p>
          )}
        </div>
      </div>
      <div className="panel detail-team">
        <h3>Tim project</h3>
        <div className="team">
          {Object.entries(ROLES).map(([role, label]) => (
            <div key={role}>
              <small>{label}</small>
              <div className="ppl">
                {bundle.members
                  .filter((m) => m.role === role)
                  .map((m) => (
                    <button
                      key={m.person_id}
                      className="pn"
                      disabled={busy}
                      onClick={() => {
                        const person = workspace.people.find(
                          (p) => p.id === m.person_id,
                        );
                        if (person)
                          open(
                            <PersonProfile
                              person={person}
                              workspace={workspace}
                              close={close}
                              saved={saved}
                            />,
                          );
                      }}
                    >
                      {m.label ? `${m.label}: ` : ""}
                      {personName(m.person_id, workspace.people)}
                    </button>
                  ))}
                {!bundle.members.some((m) => m.role === role) && (
                  <span className="mute">–</span>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="stakeholder-line">
          <small className="mute">Stakeholder di luar tim</small>
          <div className="button-group">
            <div className="ppl">
              {bundle.stakeholderIds
                .map((id) => workspace.stakeholders.find((s) => s.id === id))
                .filter((s) => s !== undefined)
                .map((s) => (
                  <button
                    key={s.id}
                    className="pn sk"
                    disabled={busy}
                    onClick={() =>
                      open(
                        <ProfileForm
                          kind="stakeholder"
                          stakeholder={s}
                          close={close}
                          saved={saved}
                          remove={async () => {
                            await api.stakeholders(
                              bundle,
                              bundle.stakeholderIds.filter((id) => id !== s.id),
                            );
                            saved();
                          }}
                          context={
                            <>
                              <h3>Peran di RACI project ini</h3>
                              <ul>
                                {bundle.raci
                                  .filter((r) => r.stakeholder_id === s.id)
                                  .map((r) => (
                                    <li key={r.activity}>
                                      {r.value}:{" "}
                                      {
                                        workspace.activities.find(
                                          (a) => a.key === r.activity,
                                        )?.label
                                      }
                                    </li>
                                  ))}
                              </ul>
                            </>
                          }
                        />,
                      )
                    }
                  >
                    {s.nama}
                  </button>
                ))}
              {!bundle.stakeholderIds.length && (
                <span className="mute">Belum ada.</span>
              )}
            </div>
            <select
              aria-label="Tambah stakeholder"
              disabled={busy}
              value=""
              onChange={(e) => {
                const value = e.target.value;
                if (value === "new")
                  open(
                    <ProfileForm
                      kind="stakeholder"
                      close={close}
                      saved={saved}
                      linkedBundle={bundle}
                    />,
                  );
                else if (value)
                  void action.run(() =>
                    api.stakeholders(bundle, [...bundle.stakeholderIds, value]),
                  );
              }}
            >
              <option value="">+ Tambah stakeholder…</option>
              {workspace.stakeholders
                .filter((s) => !bundle.stakeholderIds.includes(s.id))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama} · {s.peran}
                  </option>
                ))}
              <option value="new">Stakeholder baru…</option>
            </select>
          </div>
        </div>
        <p className="mute" style={{ fontSize: 13 }}>
          Klik nama untuk melihat profil. Stakeholder bisa diedit langsung dari
          namanya.
        </p>
      </div>
      <div className="panel">
        <div className="sh">
          <div>
            <h3>Tahapan pengerjaan</h3>
            <span className="mute">
              Centang tahapan yang selesai. Bobot menentukan porsinya di
              progres.
            </span>
          </div>
          <div className="button-group">
            <button
              className="btn sm"
              disabled={busy || Boolean(templateCursor)}
              onClick={() => void replaceTemplate()}
            >
              Pakai tahapan standar
            </button>
            <button
              className="btn sm p"
              disabled={busy}
              onClick={() =>
                void action.run(() =>
                  api.saveStage(
                    {
                      nama: "Tahapan baru",
                      divisi: "Product",
                      target: "",
                      bobot: 1,
                      done: false,
                      doneAt: "",
                      catatan: "",
                      src: "",
                      assignee_ids: [],
                    },
                    bundle,
                  ),
                )
              }
            >
              + Tambah tahapan
            </button>
          </div>
        </div>
        <div className="scroll">
          <table className="st">
            <thead>
              <tr>
                <th className="ck">Selesai</th>
                <th className="num">#</th>
                <th>Tahapan dan catatan</th>
                <th>Divisi</th>
                <th>Penanggung jawab</th>
                <th>Target</th>
                <th>Bobot</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {bundle.stages.map((stage, index) => (
                <StageRow
                  key={stage.id}
                  stage={stage}
                  index={index}
                  bundle={bundle}
                  workspace={workspace}
                  disabled={busy}
                  refresh={refresh}
                  dirtyChanged={dirtyChanged}
                />
              ))}
              {!bundle.stages.length && (
                <tr>
                  <td colSpan={8} className="mute">
                    Belum ada tahapan. Pakai tahapan standar, tambah manual,
                    atau impor dari Plane.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <RaciEditor
        bundle={bundle}
        workspace={workspace}
        disabled={busy}
        refresh={refresh}
        dirtyChanged={dirtyChanged}
      />
    </>
  );
}
function StageRow({
  stage,
  index,
  bundle,
  workspace,
  disabled,
  refresh,
  dirtyChanged,
}: {
  stage: Stage;
  index: number;
  bundle: Bundle;
  workspace: Workspace;
  disabled: boolean;
  refresh: () => void;
  dirtyChanged: (id: string | string, value: boolean) => void;
}) {
  const [snapshot, setSnapshot] = useState(bundle),
    [draft, setDraft] = useState(stageInput(stage));
  const baseline = useRef(stageInput(stage)),
    action = useAction(refresh);
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline.current);
  const conflict =
    action.error instanceof ApiError &&
    action.error.code === "version_conflict";
  useEffect(() => {
    dirtyChanged(stage.id, dirty);
    return () => dirtyChanged(stage.id, false);
  }, [dirty, stage.id, dirtyChanged]);
  useEffect(() => {
    if (!dirty && !action.busy) {
      setDraft(stageInput(stage));
      baseline.current = stageInput(stage);
      setSnapshot(bundle);
    }
  }, [bundle, stage, dirty, action.busy]);
  async function save(input: StageInput) {
    if (JSON.stringify(input) === JSON.stringify(baseline.current) || conflict)
      return;
    await action.run(async () => {
      const result = await api.saveStage(input, snapshot, stage);
      baseline.current = stageInput(result.data);
      setDraft(stageInput(result.data));
      setSnapshot({ ...snapshot, version: result.version });
    });
  }
  const change = <K extends keyof StageInput>(
    key: K,
    value: StageInput[K],
    immediate = false,
  ) => {
    const next = { ...draft, [key]: value };
    setDraft(next);
    if (immediate) void save(next);
  };
  async function reload() {
    if (!window.confirm("Ganti draf tahapan dengan versi terbaru?")) return;
    try {
      const fresh = await loadBundle(bundle.project.id),
        found = fresh.stages.find((s) => s.id === stage.id);
      if (!found) {
        refresh();
        return;
      }
      baseline.current = stageInput(found);
      setDraft(stageInput(found));
      setSnapshot(fresh);
      action.setError(null);
      refresh();
    } catch (e) {
      action.setError(e);
    }
  }
  const busy = disabled || action.busy || conflict;
  function reorder(direction: number) {
    if (dirty) {
      action.setError(
        new Error("Simpan draf tahapan sebelum mengubah urutan."),
      );
      return;
    }
    const ids = bundle.stages.map((s) => s.id);
    [ids[index], ids[index + direction]] = [ids[index + direction], ids[index]];
    void action.run(() => api.reorder(bundle, ids));
  }
  return (
    <tr className={draft.done ? "done" : ""}>
      <td className="ck">
        <input
          type="checkbox"
          checked={draft.done}
          aria-label={`Selesai: ${draft.nama}`}
          disabled={busy}
          onChange={(e) => {
            const next = { ...draft, done: e.target.checked, doneAt: "" };
            setDraft(next);
            void save(next);
          }}
        />
      </td>
      <td className="num">{index + 1}</td>
      <td className="nmc">
        <textarea
          className="tn"
          rows={2}
          aria-label={`Nama tahapan ${index + 1}`}
          maxLength={200}
          disabled={busy}
          value={draft.nama}
          onChange={(e) => change("nama", e.target.value)}
          onBlur={() => void save(draft)}
        />
        <textarea
          className="tc"
          rows={2}
          aria-label={`Catatan tahapan ${index + 1}`}
          placeholder="Catatan tahapan: kendala, keputusan, link dokumen…"
          maxLength={10000}
          disabled={busy}
          value={draft.catatan}
          onChange={(e) => change("catatan", e.target.value)}
          onBlur={() => void save(draft)}
        />
        {stage.src === "plane" && <span className="src">Dari Plane</span>}
        <ErrorNotice error={action.error}>
          <button
            className="btn sm"
            disabled={action.busy}
            onClick={() => void reload()}
          >
            Muat ulang tahapan (ganti draf)
          </button>
        </ErrorNotice>
        {dirty && !conflict && (
          <button
            className="btn sm"
            disabled={disabled || action.busy}
            onClick={() => void save(draft)}
          >
            Simpan tahapan
          </button>
        )}
      </td>
      <td>
        <select
          aria-label={`Divisi ${index + 1}`}
          disabled={busy}
          value={draft.divisi}
          onChange={(e) =>
            change("divisi", e.target.value as StageInput["divisi"], true)
          }
        >
          {DIVISIONS.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </td>
      <td>
        <select
          multiple={draft.assignee_ids.length > 1}
          aria-label={`Penanggung jawab ${index + 1}`}
          disabled={busy}
          value={
            draft.assignee_ids.length > 1
              ? draft.assignee_ids.map(String)
              : String(draft.assignee_ids[0] || "")
          }
          onChange={(e) =>
            change(
              "assignee_ids",
              [...e.target.selectedOptions].map((o) => o.value).filter(Boolean),
              true,
            )
          }
        >
          <option value="">Pilih penanggung jawab</option>
          {workspace.people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nama}
            </option>
          ))}
        </select>
      </td>
      <td
        className={
          !draft.done && draft.target && draft.target < dateOnly(new Date())
            ? "late"
            : ""
        }
      >
        <input
          type="date"
          aria-label={`Target ${index + 1}`}
          disabled={busy}
          value={draft.target}
          onChange={(e) => change("target", e.target.value)}
          onBlur={() => void save(draft)}
        />
      </td>
      <td>
        <input
          type="number"
          min={1}
          max={10}
          aria-label={`Bobot ${index + 1}`}
          disabled={busy}
          value={draft.bobot}
          onChange={(e) => change("bobot", Number(e.target.value))}
          onBlur={() => void save(draft)}
        />
      </td>
      <td className="act">
        <button
          aria-label={`Naikkan ${draft.nama}`}
          disabled={disabled || action.busy || index === 0}
          onClick={() => reorder(-1)}
        >
          ↑
        </button>{" "}
        <button
          aria-label={`Turunkan ${draft.nama}`}
          disabled={
            disabled || action.busy || index === bundle.stages.length - 1
          }
          onClick={() => reorder(1)}
        >
          ↓
        </button>{" "}
        <button
          className="danger"
          aria-label={`Hapus ${draft.nama}`}
          disabled={disabled || action.busy}
          onClick={() => {
            if (window.confirm(`Hapus tahapan “${draft.nama}”?`))
              void action.run(() => api.removeStage(bundle, stage));
          }}
        >
          ✕
        </button>
      </td>
    </tr>
  );
}
function RaciEditor({
  bundle,
  workspace,
  disabled,
  refresh,
  dirtyChanged,
}: {
  bundle: Bundle;
  workspace: Workspace;
  disabled: boolean;
  refresh: () => void;
  dirtyChanged: (id: string | string, value: boolean) => void;
}) {
  const [snapshot, setSnapshot] = useState(bundle),
    [items, setItems] = useState(bundle.raci),
    action = useAction(refresh);
  const baseline = useRef(bundle.raci),
    dirty = JSON.stringify(items) !== JSON.stringify(baseline.current),
    conflict =
      action.error instanceof ApiError &&
      action.error.code === "version_conflict";
  useEffect(() => {
    dirtyChanged("raci", dirty);
    return () => dirtyChanged("raci", false);
  }, [dirty, dirtyChanged]);
  useEffect(() => {
    if (!dirty && !action.busy) {
      setItems(bundle.raci);
      baseline.current = bundle.raci;
      setSnapshot(bundle);
    }
  }, [bundle, dirty, action.busy]);
  const columns = [
    {
      id: undefined,
      nama: picName(bundle, workspace.people),
      peran: "PIC Product project",
    },
    ...bundle.stakeholderIds
      .map((id) => workspace.stakeholders.find((s) => s.id === id))
      .filter((s) => s !== undefined),
  ];
  function save(next: Assignment[]) {
    setItems(next);
    void action.run(async () => {
      const result = (await api.raci(dirty ? snapshot : bundle, next)) as {
        version: number;
      };
      baseline.current = next;
      setSnapshot({ ...snapshot, version: result.version, raci: next });
    });
  }
  return (
    <div className="panel" style={{ marginTop: 16 }}>
      <div className="sh">
        <div>
          <h3>RACI stakeholder</h3>
          <span className="mute">
            Klik sel untuk ganti: – → R → A → C → I. Tiap keputusan sebaiknya
            punya tepat satu A.
          </span>
        </div>
        <button
          className="btn sm"
          disabled={disabled || action.busy || conflict}
          onClick={() => {
            if (window.confirm("Ganti RACI project ini dengan RACI standar?"))
              save(standardRaci(bundle, workspace));
          }}
        >
          Pakai RACI standar
        </button>
      </div>
      <ErrorNotice error={action.error}>
        <button
          className="btn sm"
          disabled={action.busy}
          onClick={() => {
            if (window.confirm("Ganti draf RACI dengan versi terbaru?")) {
              baseline.current = bundle.raci;
              setItems(bundle.raci);
              setSnapshot(bundle);
              action.setError(null);
              refresh();
            }
          }}
        >
          Muat ulang RACI (ganti draf)
        </button>
      </ErrorNotice>
      <div className="scroll">
        <table className="rc">
          <thead>
            <tr>
              <th>Keputusan atau aktivitas</th>
              {columns.map((c) => (
                <th key={c.id ?? "pic"}>
                  {c.nama}
                  <small>{c.peran}</small>
                </th>
              ))}
              <th>Cek</th>
            </tr>
          </thead>
          <tbody>
            {workspace.activities.map((a) => {
              const count = items.filter(
                (r) => r.activity === a.key && r.value === "A",
              ).length;
              return (
                <tr key={a.key}>
                  <td>{a.label}</td>
                  {columns.map((c) => {
                    const value =
                      items.find(
                        (r) =>
                          r.activity === a.key && r.stakeholder_id === c.id,
                      )?.value || "";
                    return (
                      <td key={c.id ?? "pic"}>
                        <button
                          className={value}
                          disabled={disabled || action.busy || conflict}
                          aria-label={`${a.label}, ${c.nama}: ${value || "tidak terlibat"}`}
                          onClick={() => {
                            const values = ["", "R", "A", "C", "I"] as const,
                              nextValue =
                                values[(values.indexOf(value) + 1) % 5];
                            save([
                              ...items.filter(
                                (r) =>
                                  !(
                                    r.activity === a.key &&
                                    r.stakeholder_id === c.id
                                  ),
                              ),
                              ...(nextValue
                                ? [
                                    {
                                      activity: a.key,
                                      subject:
                                        c.id === undefined
                                          ? ("pic" as const)
                                          : ("stakeholder" as const),
                                      ...(c.id === undefined
                                        ? {}
                                        : { stakeholder_id: c.id }),
                                      value: nextValue,
                                    },
                                  ]
                                : []),
                            ]);
                          }}
                        >
                          {value || "–"}
                        </button>
                      </td>
                    );
                  })}
                  <td className="chk">
                    <span className={count === 1 ? "ok" : "warn"}>
                      {count === 1
                        ? "✓ 1 A"
                        : count
                          ? "A lebih dari satu"
                          : "Belum ada A"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="raci-legend">
        R mengerjakan · A memutuskan dan bertanggung jawab akhir · C dimintai
        masukan · I diberi info
      </p>
      {dirty && !conflict && (
        <button
          className="btn sm"
          disabled={disabled || action.busy}
          onClick={() => save(items)}
        >
          Simpan RACI
        </button>
      )}
    </div>
  );
}
