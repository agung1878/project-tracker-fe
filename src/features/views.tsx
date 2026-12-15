import { useState } from "react";
import {
  Avatar,
  EmptyState,
  Icon,
  Progress,
  StatusBadge,
} from "../components/ui.js";
import {
  dateOnly,
  filterProjects,
  formatDate,
  picName,
  timelineRange,
  weekRange,
} from "../utils.js";
import {
  STATUSES,
  type Person,
  type Stakeholder,
  type Workspace,
} from "../types.js";

export function ProjectsView({
  workspace,
  timeline = false,
  create,
  disabled,
}: {
  workspace: Workspace;
  timeline?: boolean;
  create: () => void;
  disabled: boolean;
}) {
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState(""),
    [pic, setPic] = useState(""),
    [page, setPage] = useState(0),
    [year, setYear] = useState(2027);
  const filtered = filterProjects(workspace, query, status, pic),
    pageIndex = Math.min(
      page,
      Math.max(0, Math.ceil(filtered.length / 12) - 1),
    );
  const pics = workspace.people.filter((p) =>
    Object.values(workspace.bundles).some((b) =>
      b.members.some((m) => m.role === "pic" && m.person_id === p.id),
    ),
  );
  const counts = [
    {
      label: "Total project",
      count: workspace.projects.length,
      className: "blue",
      caption: "Semua inisiatif tim Product",
      icon: "grid",
    },
    {
      label: "Sedang berjalan",
      count: workspace.projects.filter((p) => p.status === "Berjalan").length,
      className: "green",
      caption: "Bergerak menuju target",
      icon: "timeline",
    },
    {
      label: "Perlu perhatian",
      count: workspace.projects.filter((p) =>
        ["Berisiko", "Terlambat"].includes(p.status),
      ).length,
      className: "amber",
      caption: "Berisiko atau terlambat",
      icon: "alert",
    },
    {
      label: "Project selesai",
      count: workspace.projects.filter((p) => p.status === "Selesai").length,
      className: "purple",
      caption: "Pencapaian bersama tim",
      icon: "check",
    },
  ];
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">WORKSPACE PRODUCT · 2027</p>
          <h1>
            {timeline ? "Timeline project" : "Semua project"}
            <span className="heading-dot">.</span>
          </h1>
          <p className="muted">
            {timeline
              ? "Lihat gambaran besar. Jaga setiap project tetap pada jalurnya."
              : "Dari ide ke hasil. Kelola progres dan prioritas tim dalam satu tempat."}
          </p>
        </div>
        <button className="button primary" disabled={disabled} onClick={create}>
          <Icon name="plus" />
          Project baru
        </button>
      </div>
      <div className="stats-grid">
        {counts.map((s) => (
          <div className="stat" key={s.label}>
            <div className="stat-top">
              <span>{s.label}</span>
              <span className={`stat-icon ${s.className}`}>
                <Icon name={s.icon} />
              </span>
            </div>
            <b>{s.count.toString().padStart(2, "0")}</b>
            <p>{s.caption}</p>
          </div>
        ))}
      </div>
      <section className="panel project-panel">
        <div className="project-panel-top">
          <div>
            <h2>
              {timeline ? `Rencana kerja ${year}` : "Daftar project"}{" "}
              <span className="count-pill">{filtered.length}</span>
            </h2>
            <p>Terhubung langsung ke workspace tim Anda.</p>
          </div>
          <div className="view-toggle">
            <a
              href="#projects"
              className={!timeline ? "active" : ""}
              aria-label="Tampilan tabel"
            >
              <Icon name="grid" />
            </a>
            <a
              href="#timeline"
              className={timeline ? "active" : ""}
              aria-label="Tampilan timeline"
            >
              <Icon name="timeline" />
            </a>
          </div>
        </div>
        <div className="filters">
          <label className="search-box">
            <Icon name="search" />
            <input
              aria-label="Cari project"
              placeholder="Cari project, klien, atau anggota tim…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
            {query && (
              <button
                className="icon-button"
                aria-label="Hapus pencarian"
                onClick={() => setQuery("")}
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </label>
          <select
            aria-label="Filter status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
          >
            <option value="">Semua status</option>
            {STATUSES.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <select
            aria-label="Filter PIC"
            value={pic}
            onChange={(e) => {
              setPic(e.target.value);
              setPage(0);
            }}
          >
            <option value="">Semua PIC</option>
            {pics.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nama}
              </option>
            ))}
          </select>
          {timeline && (
            <select
              aria-label="Tahun timeline"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
            >
              {[2026, 2027, 2028, 2029, 2030].map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          )}
        </div>
        {!filtered.length ? (
          <EmptyState
            title={
              workspace.projects.length
                ? "Belum ada yang cocok"
                : "Ruang untuk project besar berikutnya"
            }
            action={
              !workspace.projects.length && (
                <button
                  className="button primary"
                  disabled={disabled}
                  onClick={create}
                >
                  <Icon name="plus" />
                  Buat project pertama
                </button>
              )
            }
          >
            {workspace.projects.length
              ? "Coba kata kunci atau filter yang berbeda."
              : "Mulai dengan membuat project, lalu tentukan tim dan langkah pengerjaannya."}
          </EmptyState>
        ) : timeline ? (
          <div className="table-scroll">
            <div className="gantt">
              <div className="gantt-heading">
                <b>Project / PIC</b>
                <div className="months">
                  {[
                    "JAN",
                    "FEB",
                    "MAR",
                    "APR",
                    "MEI",
                    "JUN",
                    "JUL",
                    "AGU",
                    "SEP",
                    "OKT",
                    "NOV",
                    "DES",
                  ].map((m) => (
                    <span key={m}>{m}</span>
                  ))}
                </div>
              </div>
              {filtered.map((p) => {
                const range = timelineRange(p, year);
                return (
                  <a
                    className="gantt-row"
                    key={p.id}
                    href={`#projects/${p.id}`}
                  >
                    <div>
                      <b>{p.nama}</b>
                      <small>
                        {picName(workspace.bundles[p.id], workspace.people)}
                      </small>
                    </div>
                    <div className="gantt-track">
                      {range ? (
                        <span
                          className={`gantt-bar status-${p.status.replaceAll(" ", "-").toLowerCase()}`}
                          style={{
                            left: `${range.left}%`,
                            width: `${Math.max(range.width, 0.5)}%`,
                          }}
                          title={`${p.nama}: ${formatDate(p.mulai)} — ${formatDate(p.selesai)}`}
                        >
                          <i style={{ width: `${p.progress}%` }} />
                          <b>{p.progress}%</b>
                        </span>
                      ) : (
                        <span className="outside-year">Di luar {year}</span>
                      )}
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            <div className="table-scroll">
              <table className="projects-table">
                <thead>
                  <tr>
                    <th>PROJECT</th>
                    <th>PIC PRODUCT</th>
                    <th>TARGET SELESAI</th>
                    <th>PROGRES</th>
                    <th>STATUS</th>
                    <th>
                      <span className="sr-only">Buka</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered
                    .slice(pageIndex * 12, pageIndex * 12 + 12)
                    .map((p) => {
                      const picNameValue = picName(
                        workspace.bundles[p.id],
                        workspace.people,
                      );
                      return (
                        <tr key={p.id}>
                          <td>
                            <a
                              href={`#projects/${p.id}`}
                              className="project-name"
                            >
                              <span className="project-symbol">
                                {p.nama.charAt(0).toUpperCase()}
                              </span>
                              <span>
                                <b>{p.nama}</b>
                                <small>
                                  {p.kode || `#${p.id}`}
                                  <i /> {p.klien || "Tanpa klien"}
                                </small>
                              </span>
                            </a>
                          </td>
                          <td>
                            <div className="person-inline">
                              <Avatar name={picNameValue} small />
                              <span>{picNameValue}</span>
                            </div>
                          </td>
                          <td>
                            <span className="date-cell">
                              {formatDate(p.selesai)}
                            </span>
                            <small className="muted">
                              Mulai {formatDate(p.mulai)}
                            </small>
                          </td>
                          <td>
                            <Progress value={p.progress} />
                            <small className="muted">
                              {p.completed_stages} dari {p.total_stages} tahapan
                            </small>
                          </td>
                          <td>
                            <StatusBadge status={p.status} />
                          </td>
                          <td>
                            <a
                              href={`#projects/${p.id}`}
                              className="icon-button"
                              aria-label={`Buka ${p.nama}`}
                            >
                              <Icon name="arrow" />
                            </a>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
            <footer className="table-footer">
              <span>
                Menampilkan {pageIndex * 12 + 1}–
                {Math.min((pageIndex + 1) * 12, filtered.length)} dari{" "}
                {filtered.length} project
              </span>
              <div>
                <button
                  className="button small"
                  disabled={pageIndex === 0}
                  onClick={() => setPage(pageIndex - 1)}
                >
                  Sebelumnya
                </button>
                <button
                  className="button small"
                  disabled={(pageIndex + 1) * 12 >= filtered.length}
                  onClick={() => setPage(pageIndex + 1)}
                >
                  Berikutnya
                </button>
              </div>
            </footer>
          </>
        )}
      </section>
      <div className="below-panel">
        <span>
          <span className="tiny-dot" />
          Data bersumber dari backend. Muat ulang untuk perubahan dari anggota
          tim lain.
        </span>
        <span>PRODUCT TEAM / 2027</span>
      </div>
    </>
  );
}

export function DirectoryView({
  workspace,
  kind,
  edit,
  remove,
  disabled,
}: {
  workspace: Workspace;
  kind: "people" | "stakeholders";
  edit: (p?: Person | Stakeholder) => void;
  remove: (p: Person | Stakeholder) => void;
  disabled: boolean;
}) {
  const [query, setQuery] = useState("");
  const records = (
    kind === "people" ? workspace.people : workspace.stakeholders
  ).filter((p) => p.nama.toLowerCase().includes(query.toLowerCase()));
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">ORANG DI BALIK SETIAP PROJECT</p>
          <h1>
            {kind === "people" ? "Tim & orang" : "Stakeholder"}
            <span className="heading-dot">.</span>
          </h1>
          <p className="muted">
            {kind === "people"
              ? "Kenali keahlian tim dan jaga pembagian kerja tetap seimbang."
              : "Komunikasi yang tepat dimulai dari memahami pemangku kepentingan."}
          </p>
        </div>
        <button
          className="button primary"
          disabled={disabled}
          onClick={() => edit()}
        >
          <Icon name="plus" />
          {kind === "people" ? "Tambah orang" : "Tambah stakeholder"}
        </button>
      </div>
      <div className="directory-search search-box">
        <Icon name="search" />
        <input
          aria-label="Cari nama"
          placeholder="Cari nama…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {!records.length ? (
        <div className="panel">
          <EmptyState title="Belum ada profil yang cocok">
            Tambahkan profil pertama atau gunakan kata kunci lain.
          </EmptyState>
        </div>
      ) : (
        <div className="directory-grid">
          {records.map((record) => {
            const person = "jabatan" in record ? record : undefined,
              stakeholder = "peran" in record ? record : undefined;
            const projects = workspace.projects.filter((p) =>
              person
                ? workspace.bundles[p.id].members.some(
                    (m) => m.person_id === person.id,
                  ) ||
                  workspace.bundles[p.id].stages.some((s) =>
                    s.assignee_ids.includes(person.id),
                  )
                : workspace.bundles[p.id].stakeholderIds.includes(record.id),
            );
            return (
              <article className="profile-card panel" key={record.id}>
                <div className="profile-top">
                  <Avatar name={record.nama} />
                  <div>
                    <h2>{record.nama}</h2>
                    <p>
                      {person?.jabatan ||
                        stakeholder?.peran ||
                        "Jabatan belum diatur"}
                    </p>
                  </div>
                  <button
                    className="icon-button"
                    disabled={disabled}
                    aria-label={`Edit ${record.nama}`}
                    onClick={() => edit(record)}
                  >
                    <Icon name="edit" size={16} />
                  </button>
                </div>
                {person ? (
                  <>
                    <span className="label-chip">
                      {person.divisi || "Divisi belum diatur"}
                    </span>
                    <p className="profile-description">
                      {person.skill || "Belum ada skill yang dicatat."}
                    </p>
                    {person.catatan && (
                      <p className="profile-notes">{person.catatan}</p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="profile-description">
                      {stakeholder?.fokus || "Fokus belum dicatat."}
                    </p>
                    <dl>
                      <dt>Kanal</dt>
                      <dd>{stakeholder?.kanal || "—"}</dd>
                      <dt>Frekuensi</dt>
                      <dd>{stakeholder?.frekuensi || "—"}</dd>
                    </dl>
                  </>
                )}
                <div className="profile-projects">
                  {projects.map((p) => (
                    <a key={p.id} href={`#projects/${p.id}`}>
                      {p.kode || p.nama}
                      <Icon name="arrow" size={12} />
                    </a>
                  ))}
                </div>
                <footer>
                  <span>
                    {projects.filter((p) => p.status !== "Selesai").length}{" "}
                    project aktif
                  </span>
                  <button
                    className="text-button danger"
                    disabled={disabled}
                    onClick={() => remove(record)}
                  >
                    Hapus profil
                  </button>
                </footer>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

export function WorkloadView({ workspace }: { workspace: Workspace }) {
  const rows = workspace.people
    .map((person) => {
      const active = workspace.projects.filter(
        (p) =>
          p.status !== "Selesai" &&
          workspace.bundles[p.id].members.some(
            (m) => m.person_id === person.id,
          ),
      );
      const assigned = workspace.projects.flatMap((p) =>
        workspace.bundles[p.id].stages
          .filter((s) => !s.done && s.assignee_ids.includes(person.id))
          .map((stage) => ({ project: p, stage })),
      );
      return {
        person,
        active,
        assigned: assigned.sort((a, b) =>
          (a.stage.target || "9999").localeCompare(b.stage.target || "9999"),
        ),
      };
    })
    .sort(
      (a, b) =>
        b.active.length - a.active.length ||
        a.person.nama.localeCompare(b.person.nama),
    );
  const maximum = Math.max(4, ...rows.map((r) => r.active.length));
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">KAPASITAS TIM</p>
          <h1>
            Beban kerja<span className="heading-dot">.</span>
          </h1>
          <p className="muted">
            Lihat siapa menangani apa, dan di mana bantuan paling dibutuhkan.
          </p>
        </div>
      </div>
      <div className="panel">
        <div className="panel-heading">
          <div>
            <h2>Distribusi project aktif</h2>
            <p>
              Jumlah project dengan penugasan tim, di luar project berstatus
              Selesai.
            </p>
          </div>
        </div>
        {!rows.length ? (
          <EmptyState title="Tim Anda akan tampil di sini">
            Tambahkan orang dan tetapkan perannya di project.
          </EmptyState>
        ) : (
          <div className="workload-list">
            {rows.map(({ person, active, assigned }) => (
              <div className="workload-row" key={person.id}>
                <div className="person-inline">
                  <Avatar name={person.nama} />
                  <div>
                    <b>{person.nama}</b>
                    <small>
                      {person.jabatan || person.divisi || "Anggota tim"}
                    </small>
                  </div>
                </div>
                <div className="workload-bar">
                  <i
                    className={active.length >= 4 ? "high" : ""}
                    style={{ width: `${(active.length / maximum) * 100}%` }}
                  />
                </div>
                <span className="workload-count">{active.length} project</span>
                <div className="next-task">
                  <span className="meta-label">
                    {assigned.length} TAHAPAN TERBUKA
                  </span>
                  {assigned[0] ? (
                    <a href={`#projects/${assigned[0].project.id}`}>
                      {assigned[0].stage.nama}
                      <small>
                        {assigned[0].stage.target
                          ? formatDate(assigned[0].stage.target)
                          : "Tanpa target"}
                      </small>
                    </a>
                  ) : (
                    <span className="muted">Belum ada penugasan tahapan</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export function ReportsView({ workspace }: { workspace: Workspace }) {
  const [date, setDate] = useState(dateOnly(new Date())),
    [pic, setPic] = useState("");
  const [start, end, nextEnd] = weekRange(date),
    projects = workspace.projects.filter(
      (p) =>
        !pic ||
        workspace.bundles[p.id].members.some(
          (m) => m.role === "pic" && m.person_id === Number(pic),
        ),
    );
  const rows = projects
    .map((project) => {
      const b = workspace.bundles[project.id];
      return {
        project,
        bundle: b,
        completed: b.stages.filter(
          (s) => s.done && s.doneAt >= start && s.doneAt <= end,
        ),
        planned: b.stages.filter(
          (s) => !s.done && s.target > end && s.target <= nextEnd,
        ),
        overdue: b.stages.filter((s) => !s.done && s.target && s.target <= end),
      };
    })
    .filter(
      (r) =>
        ["Berjalan", "Berisiko", "Terlambat"].includes(r.project.status) ||
        r.completed.length ||
        r.planned.length,
    );
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">CATATAN KEMAJUAN TIM</p>
          <h1>
            Laporan mingguan<span className="heading-dot">.</span>
          </h1>
          <p className="muted">
            {formatDate(start, true)} — {formatDate(end, true)}
          </p>
        </div>
        <button className="button" onClick={() => window.print()}>
          <Icon name="report" />
          Cetak / simpan PDF
        </button>
      </div>
      <div className="filters report-controls">
        <label className="field">
          <span>Tanggal dalam minggu</span>
          <input
            aria-label="Tanggal laporan"
            required
            type="date"
            value={date}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value);
            }}
          />
        </label>
        <label className="field">
          <span>PIC Product</span>
          <select
            aria-label="PIC laporan"
            value={pic}
            onChange={(e) => setPic(e.target.value)}
          >
            <option value="">Semua PIC</option>
            {workspace.people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nama}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="report-summary">
        <b>{rows.length}</b> project dalam laporan
        <span />
        <b>{rows.reduce((n, r) => n + r.completed.length, 0)}</b> tahapan
        selesai minggu ini
      </div>
      {rows.length ? (
        rows.map((r) => (
          <article className="panel report-project" key={r.project.id}>
            <div>
              <h2>{r.project.nama}</h2>
              <StatusBadge status={r.project.status} />
            </div>
            <p className="muted">
              {r.project.kode} · PIC {picName(r.bundle, workspace.people)} ·{" "}
              {r.project.progress}% selesai
            </p>
            <div className="report-columns">
              {[
                ["Selesai minggu ini", r.completed],
                ["Rencana minggu depan", r.planned],
                ["Lewat target", r.overdue],
              ].map(([title, stages]) => (
                <section key={String(title)}>
                  <h3>{String(title)}</h3>
                  {(stages as typeof r.completed).length ? (
                    <ul>
                      {(stages as typeof r.completed).map((s) => (
                        <li key={s.id}>
                          {s.nama}
                          {s.target && <small>{formatDate(s.target)}</small>}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">Tidak ada.</p>
                  )}
                </section>
              ))}
            </div>
            {r.project.catatan && (
              <p className="project-note">{r.project.catatan}</p>
            )}
          </article>
        ))
      ) : (
        <div className="panel">
          <EmptyState title="Belum ada aktivitas di minggu ini">
            Pilih minggu atau PIC lain untuk melihat laporan.
          </EmptyState>
        </div>
      )}
    </>
  );
}
