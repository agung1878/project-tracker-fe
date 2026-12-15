import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api, loadBundle } from "../api.js";
import {
  Avatar,
  EmptyState,
  ErrorNotice,
  Icon,
  Progress,
  StatusBadge,
} from "../components/ui.js";
import {
  ProjectForm,
  StageForm,
  StakeholderLinksForm,
  TeamForm,
  useAction,
} from "./forms.js";
import {
  ROLES,
  type Assignment,
  type Bundle,
  type Workspace,
} from "../types.js";
import { formatDate, memberLabel, picName, personName } from "../utils.js";

export function ProjectDetail({
  bundle,
  workspace,
  open,
  close,
  saved,
  remove,
  disabled,
  markDirty,
}: {
  bundle: Bundle;
  workspace: Workspace;
  open: (node: ReactNode) => void;
  close: () => void;
  saved: () => void;
  remove: () => void;
  disabled: boolean;
  markDirty: (value: boolean) => void;
}) {
  const [tab, setTab] = useState("stages"),
    action = useAction(saved);
  const [raciDirty, setRaciDirty] = useState(false);
  const dirtyChanged = useCallback(
    (value: boolean) => {
      setRaciDirty(value);
      markDirty(value);
    },
    [markDirty],
  );
  const p = bundle.project,
    busy = disabled || action.busy;
  const props = { close, saved };
  function reorder(index: number, direction: number) {
    const ids = bundle.stages.map((s) => s.id);
    [ids[index], ids[index + direction]] = [ids[index + direction], ids[index]];
    void action.run(() => api.reorder(bundle, ids));
  }
  return (
    <>
      <a href="#projects" className="back-link">
        <Icon name="back" size={16} />
        Kembali ke semua project
      </a>
      <div className="page-heading">
        <div>
          <p className="eyebrow">
            {p.kode || `PROJECT #${p.id}`} · {p.klien || "KLIEN BELUM DIATUR"}
          </p>
          <h1>{p.nama}</h1>
          <p className="muted">
            Satu tempat untuk tim, keputusan, dan setiap langkah berikutnya.
          </p>
        </div>
        <div className="button-group">
          <button
            className="button"
            disabled={busy}
            onClick={() => open(<ProjectForm project={p} {...props} />)}
          >
            <Icon name="edit" />
            Edit project
          </button>
          <button
            className="icon-button danger"
            disabled={busy}
            aria-label="Hapus project"
            onClick={remove}
          >
            <Icon name="trash" />
          </button>
        </div>
      </div>
      <ErrorNotice error={action.error} />
      <div className="project-summary">
        <div>
          <span className="meta-label">STATUS PROJECT</span>
          <StatusBadge status={p.status} />
        </div>
        <div>
          <span className="meta-label">PERIODE</span>
          <b>
            {formatDate(p.mulai)} — {formatDate(p.selesai)}
          </b>
        </div>
        <div>
          <span className="meta-label">PIC PRODUCT</span>
          <b>{picName(bundle, workspace.people)}</b>
        </div>
        <div className="summary-progress">
          <span className="meta-label">
            {p.completed_stages}/{p.total_stages} TAHAPAN SELESAI
          </span>
          <Progress value={p.progress} />
        </div>
      </div>
      {p.catatan && (
        <div className="project-note">
          <Icon name="report" />
          <p>{p.catatan}</p>
        </div>
      )}
      <div className="detail-tabs" role="tablist" aria-label="Bagian project">
        {[
          ["stages", "Tahapan", bundle.stages.length],
          ["team", "Tim & stakeholder", bundle.members.length],
          ["raci", "Matriks RACI", ""],
        ].map(([key, label, count]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            aria-controls={`panel-${key}`}
            id={`tab-${key}`}
            onClick={() => {
              if (
                tab === key ||
                !raciDirty ||
                window.confirm("Buang draf RACI yang belum disimpan?")
              )
                setTab(String(key));
            }}
          >
            {label}
            {count !== "" && <span>{count}</span>}
          </button>
        ))}
      </div>
      {tab === "stages" && (
        <section
          className="panel"
          role="tabpanel"
          id="panel-stages"
          aria-labelledby="tab-stages"
        >
          <div className="panel-heading">
            <div>
              <h2>Tahapan pengerjaan</h2>
              <p>
                Setiap langkah berarti. Bobot menentukan kontribusinya pada
                progres.
              </p>
            </div>
            <button
              className="button primary"
              disabled={busy}
              onClick={() =>
                open(
                  <StageForm
                    bundle={bundle}
                    people={workspace.people}
                    {...props}
                  />,
                )
              }
            >
              <Icon name="plus" />
              Tambah tahapan
            </button>
          </div>
          {!bundle.stages.length ? (
            <EmptyState title="Langkah pertama dimulai di sini">
              Tambahkan tahapan agar progres project dapat dihitung.
            </EmptyState>
          ) : (
            <div className="stage-list">
              {bundle.stages.map((s, index) => (
                <div
                  key={s.id}
                  className={`stage-row ${s.done ? "completed" : ""}`}
                >
                  <input
                    type="checkbox"
                    aria-label={`Selesai: ${s.nama}`}
                    checked={s.done}
                    disabled={busy}
                    onChange={(e) =>
                      void action.run(() =>
                        api.saveStage(
                          {
                            ...s,
                            done: e.target.checked,
                            doneAt: e.target.checked ? "" : s.doneAt,
                          },
                          bundle,
                          s,
                        ),
                      )
                    }
                  />
                  <span className="stage-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="stage-content">
                    <button
                      className="text-button stage-title"
                      disabled={busy}
                      onClick={() =>
                        open(
                          <StageForm
                            bundle={bundle}
                            stage={s}
                            people={workspace.people}
                            {...props}
                          />,
                        )
                      }
                    >
                      {s.nama}
                    </button>
                    {s.catatan && <p>{s.catatan}</p>}
                    <div className="stage-meta">
                      <span>{s.divisi}</span>
                      <span>Bobot {s.bobot}</span>
                      {s.target && (
                        <span>
                          <Icon name="clock" size={12} />
                          {formatDate(s.target)}
                        </span>
                      )}
                      {s.done && s.doneAt && (
                        <span>Selesai {formatDate(s.doneAt)}</span>
                      )}
                      {s.assignee_ids.length > 0 && (
                        <span>
                          {s.assignee_ids
                            .map((id) => personName(id, workspace.people))
                            .join(", ")}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="stage-actions">
                    <button
                      className="icon-button"
                      aria-label={`Naikkan ${s.nama}`}
                      disabled={busy || index === 0}
                      onClick={() => reorder(index, -1)}
                    >
                      <Icon name="up" size={15} />
                    </button>
                    <button
                      className="icon-button"
                      aria-label={`Turunkan ${s.nama}`}
                      disabled={busy || index === bundle.stages.length - 1}
                      onClick={() => reorder(index, 1)}
                    >
                      <Icon name="down" size={15} />
                    </button>
                    <button
                      className="icon-button danger"
                      aria-label={`Hapus ${s.nama}`}
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Hapus tahapan “${s.nama}”?`))
                          void action.run(() => api.removeStage(bundle, s));
                      }}
                    >
                      <Icon name="trash" size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
      {tab === "team" && (
        <section
          role="tabpanel"
          id="panel-team"
          aria-labelledby="tab-team"
          className="team-panels"
        >
          <div className="panel">
            <div className="panel-heading">
              <div>
                <h2>Tim project</h2>
                <p>Orang yang menggerakkan project ini.</p>
              </div>
              <button
                className="button"
                disabled={busy}
                onClick={() =>
                  open(
                    <TeamForm
                      bundle={bundle}
                      people={workspace.people}
                      {...props}
                    />,
                  )
                }
              >
                Atur tim
              </button>
            </div>
            <div className="team-grid">
              {Object.entries(ROLES).map(([role, label]) => (
                <div key={role}>
                  <span className="meta-label">{label}</span>
                  {bundle.members
                    .filter((m) => m.role === role)
                    .map((m) => (
                      <p key={m.person_id}>
                        <Avatar
                          small
                          name={personName(m.person_id, workspace.people)}
                        />
                        {memberLabel(m, workspace.people)}
                      </p>
                    ))}
                  {!bundle.members.some((m) => m.role === role) && (
                    <p className="muted">Belum ditetapkan</p>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div className="panel">
            <div className="panel-heading">
              <div>
                <h2>Stakeholder</h2>
                <p>Pemangku kepentingan di luar tim.</p>
              </div>
              <button
                className="button"
                disabled={busy}
                onClick={() =>
                  open(
                    <StakeholderLinksForm
                      bundle={bundle}
                      stakeholders={workspace.stakeholders}
                      {...props}
                    />,
                  )
                }
              >
                Atur stakeholder
              </button>
            </div>
            <div className="linked-stakeholders">
              {bundle.stakeholderIds
                .map((id) => workspace.stakeholders.find((s) => s.id === id))
                .filter((s) => s !== undefined)
                .map((s) => (
                  <div key={s.id}>
                    <Avatar name={s.nama} />
                    <div>
                      <b>{s.nama}</b>
                      <p>
                        {s.peran} · {s.kanal || "Kanal belum diatur"} ·{" "}
                        {s.frekuensi || "Frekuensi belum diatur"}
                      </p>
                    </div>
                  </div>
                ))}
              {!bundle.stakeholderIds.length && (
                <p className="muted">Belum ada stakeholder di project ini.</p>
              )}
            </div>
          </div>
        </section>
      )}
      {tab === "raci" && (
        <RaciEditor
          key={p.id}
          bundle={bundle}
          workspace={workspace}
          saved={saved}
          disabled={busy}
          onDirty={dirtyChanged}
        />
      )}
    </>
  );
}

function RaciEditor({
  bundle,
  workspace,
  saved,
  disabled,
  onDirty,
}: {
  bundle: Bundle;
  workspace: Workspace;
  saved: () => void;
  disabled: boolean;
  onDirty: (value: boolean) => void;
}) {
  const [snapshot, setSnapshot] = useState(bundle),
    [items, setItems] = useState(bundle.raci),
    action = useAction(saved);
  const dirty = JSON.stringify(items) !== JSON.stringify(snapshot.raci);
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
  useEffect(() => {
    if (!dirty && !action.busy && snapshot.version !== bundle.version) {
      setSnapshot(bundle);
      setItems(bundle.raci);
    }
  }, [bundle, dirty, action.busy, snapshot.version]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const columns = [
    { id: undefined, name: picName(snapshot, workspace.people) },
    ...snapshot.stakeholderIds.map((id) => ({
      id,
      name:
        workspace.stakeholders.find((s) => s.id === id)?.nama ||
        `Stakeholder #${id}`,
    })),
  ];
  function change(
    activity: string,
    stakeholderId: number | undefined,
    value: string,
  ) {
    setItems((old) => [
      ...old.filter(
        (r) => !(r.activity === activity && r.stakeholder_id === stakeholderId),
      ),
      ...(value
        ? [
            {
              activity,
              subject:
                stakeholderId === undefined
                  ? ("pic" as const)
                  : ("stakeholder" as const),
              ...(stakeholderId === undefined
                ? {}
                : { stakeholder_id: stakeholderId }),
              value: value as Assignment["value"],
            },
          ]
        : []),
    ]);
  }
  async function reload() {
    if (dirty && !window.confirm("Ganti draf RACI dengan versi terbaru?"))
      return;
    try {
      const fresh = await loadBundle(bundle.project.id);
      setSnapshot(fresh);
      setItems(fresh.raci);
      action.setError(null);
    } catch (error) {
      action.setError(error);
    }
  }
  return (
    <section
      role="tabpanel"
      id="panel-raci"
      aria-labelledby="tab-raci"
      className="panel"
    >
      <div className="panel-heading">
        <div>
          <h2>Siapa mengerjakan, siapa memutuskan?</h2>
          <p>
            R: mengerjakan · A: memutuskan · C: konsultasi · I: diberi info.
          </p>
        </div>
        <button
          className="button primary"
          disabled={disabled || action.busy || !dirty}
          onClick={() =>
            void action.run(async () => {
              await api.raci(snapshot, items);
              setSnapshot((old) => ({ ...old, raci: items }));
            })
          }
        >
          {action.busy ? "Menyimpan…" : "Simpan RACI"}
        </button>
      </div>
      <div className="raci-notices">
        <ErrorNotice error={action.error} />
        {(action.error || dirty) && (
          <button
            className="text-button"
            disabled={action.busy}
            onClick={() => void reload()}
          >
            Muat ulang RACI dari server
          </button>
        )}
      </div>
      <div className="table-scroll">
        <table className="raci-table">
          <thead>
            <tr>
              <th>Aktivitas / keputusan</th>
              {columns.map((c) => (
                <th key={c.id ?? "pic"}>
                  {c.name}
                  <small>
                    {c.id === undefined ? "PIC Product" : "Stakeholder"}
                  </small>
                </th>
              ))}
              <th>Pemeriksaan</th>
            </tr>
          </thead>
          <tbody>
            {workspace.activities.map((a) => {
              const accountable = items.filter(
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
                        <select
                          className={`raci-cell raci-${value}`}
                          aria-label={`${a.label}, ${c.name}`}
                          value={value}
                          disabled={disabled || action.busy}
                          onChange={(e) => change(a.key, c.id, e.target.value)}
                        >
                          {["", "R", "A", "C", "I"].map((v) => (
                            <option key={v} value={v}>
                              {v || "—"}
                            </option>
                          ))}
                        </select>
                      </td>
                    );
                  })}
                  <td>
                    <span
                      className={
                        accountable === 1 ? "check-ok" : "check-warning"
                      }
                    >
                      {accountable === 1
                        ? "✓ 1 A"
                        : accountable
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
    </section>
  );
}
