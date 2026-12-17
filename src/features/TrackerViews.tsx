import { useRef, useState, type ReactNode } from "react";
import { Modal, Progress, StatusBadge } from "../components/ui.js";
import { ProfileForm } from "./forms.js";
import {
  ROLES,
  STATUSES,
  type Person,
  type Project,
  type Workspace,
} from "../types.js";
import {
  dateOnly,
  projectRelation,
  formatDate,
  memberLabel,
  picName,
  personName,
  timelineRange,
  weekRange,
} from "../utils.js";
export const STATUS_COLORS = {
  "Belum mulai": "#6b7080",
  Berjalan: "#2b59c3",
  Berisiko: "#b26a00",
  Terlambat: "#c93a26",
  Selesai: "#1f7a4f",
  Ditunda: "#7a5aa8",
};
const position = (date: string) =>
  ((Date.parse(`${date}T00:00:00Z`) - Date.UTC(2027, 0, 1)) /
    (Date.UTC(2028, 0, 1) - Date.UTC(2027, 0, 1))) *
  100;
export function TrackerProjects({
  workspace,
  projects,
  timeline,
  select,
}: {
  workspace: Workspace;
  projects: Project[];
  timeline: boolean;
  select: (id: string) => void;
}) {
  const today = dateOnly(new Date());
  const activate = (e: React.KeyboardEvent, id: string) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      select(id);
    }
  };
  return (
    <section className="panel">
      {timeline ? (
        <>
          <div className="scroll">
            <div className="gt">
              <div className="gh">
                <div className="gl">Project · PIC</div>
                <div className="months">
                  {[
                    "Jan",
                    "Feb",
                    "Mar",
                    "Apr",
                    "Mei",
                    "Jun",
                    "Jul",
                    "Agu",
                    "Sep",
                    "Okt",
                    "Nov",
                    "Des",
                  ].map((m) => (
                    <span key={m}>{m} 2027</span>
                  ))}
                </div>
              </div>
              {projects.map((p) => {
                const range = timelineRange(p, 2027),
                  b = workspace.bundles[p.id];
                return (
                  <div
                    key={p.id}
                    className="gr"
                    role="button"
                    tabIndex={0}
                    aria-label={`Buka ${p.nama}`}
                    onClick={() => select(p.id)}
                    onKeyDown={(e) => activate(e, p.id)}
                  >
                    <div className="gl">
                      <b>{p.nama}</b>
                      <small>{projectRelation(p, workspace.projects)}</small>
                      <small>
                        {picName(b, workspace.people)}
                        {b.members
                          .filter((m) => m.role === "apic")
                          .map(
                            (m) =>
                              ` + ${personName(m.person_id, workspace.people)}`,
                          )
                          .join("")}
                      </small>
                    </div>
                    <div className="trk">
                      {today.startsWith("2027") && (
                        <i
                          className="today-line"
                          style={{ left: `${position(today)}%` }}
                        />
                      )}
                      {range ? (
                        <>
                          <div
                            className="gb"
                            style={{
                              left: `${range.left}%`,
                              width: `${Math.min(100 - range.left, Math.max(1.2, range.width))}%`,
                              background: STATUS_COLORS[p.status],
                            }}
                          >
                            <span
                              className="pg"
                              style={{ width: `${p.progress}%` }}
                            />
                            <span className="t">
                              {p.mulai < "2027-01-01" ? "◂ " : ""}
                              {p.progress}%
                            </span>
                          </div>
                          {b.stages
                            .filter((s) => s.target.startsWith("2027"))
                            .map((s) => (
                              <i
                                key={s.id}
                                className={`ms ${s.done ? "ok" : ""}`}
                                style={{ left: `${position(s.target)}%` }}
                                title={`${s.nama} · ${formatDate(s.target)}`}
                              />
                            ))}
                        </>
                      ) : (
                        <span className="outside-year">
                          Di luar 2027 ({formatDate(p.selesai)})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
              {!projects.length && (
                <p className="empty">
                  Tidak ada project yang cocok dengan filter.
                </p>
              )}
            </div>
          </div>
          <div className="lgd">
            {STATUSES.map((s) => (
              <span key={s}>
                <i style={{ background: STATUS_COLORS[s] }} />
                {s}
              </span>
            ))}
            <span>
              <i style={{ width: 2, background: "var(--accf)" }} />
              Target tahapan selesai
            </span>
            <span>
              <i style={{ width: 2, background: "var(--mute)" }} />
              Target tahapan belum selesai
            </span>
            <span>◂ dimulai sebelum 2027</span>
          </div>
        </>
      ) : (
        <div className="scroll">
          <table className="project-table">
            <thead>
              <tr>
                {[
                  "Project",
                  "PIC Product",
                  "Asisten PIC",
                  "Programmer",
                  "UI/UX",
                  "QA",
                  "Tim lain",
                  "Timeline",
                  "Status & progres",
                  "Tahapan",
                  "Catatan",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => {
                const b = workspace.bundles[p.id],
                  next = b.stages.find((s) => !s.done);
                return (
                  <tr
                    key={p.id}
                    tabIndex={0}
                    onClick={() => select(p.id)}
                    onKeyDown={(e) => activate(e, p.id)}
                    aria-label={`Buka ${p.nama}`}
                  >
                    <td className="nm">
                      <b>{p.nama}</b>
                      <small>{projectRelation(p, workspace.projects)}</small>
                      <small>{p.klien}</small>
                    </td>
                    {Object.keys(ROLES).map((role) => (
                      <td key={role}>
                        {b.members.some((m) => m.role === role) ? (
                          <div
                            className={
                              role === "pic" || role === "apic" ? "" : "ppl"
                            }
                          >
                            {b.members
                              .filter((m) => m.role === role)
                              .map((m) => (
                                <span key={m.person_id}>
                                  {memberLabel(m, workspace.people)}
                                </span>
                              ))}
                          </div>
                        ) : (
                          "–"
                        )}
                      </td>
                    ))}
                    <td className="nowrap">
                      {formatDate(p.mulai)}
                      <br />
                      <span className="mute">s.d. {formatDate(p.selesai)}</span>
                    </td>
                    <td>
                      <StatusBadge status={p.status} />
                      <Progress value={p.progress} />
                    </td>
                    <td className="stg">
                      <b>
                        {p.completed_stages}/{p.total_stages}
                      </b>{" "}
                      selesai
                      <small>
                        {next
                          ? `Berikutnya: ${next.nama}`
                          : b.stages.length
                            ? "Semua tahapan selesai"
                            : "Belum ada tahapan"}
                      </small>
                    </td>
                    <td className="cat">{p.catatan || "–"}</td>
                  </tr>
                );
              })}
              {!projects.length && (
                <tr>
                  <td colSpan={11}>
                    Tidak ada project yang cocok dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
export function PersonProfile({
  person,
  workspace,
  close,
  saved,
}: {
  person: Person;
  workspace: Workspace;
  close: () => void;
  saved: () => void;
}) {
  const projects = Object.values(workspace.bundles).filter(
    (b) =>
      b.members.some((m) => m.person_id === person.id) ||
      b.stages.some((s) => s.assignee_ids.includes(person.id)),
  );
  const todo = projects
    .flatMap((b) =>
      b.stages
        .filter((s) => !s.done && s.assignee_ids.includes(person.id))
        .map((s) => ({ s, p: b.project })),
    )
    .sort(
      (a, b) =>
        Number(["Berjalan", "Berisiko", "Terlambat"].includes(b.p.status)) -
          Number(["Berjalan", "Berisiko", "Terlambat"].includes(a.p.status)) ||
        (a.s.target || "9").localeCompare(b.s.target || "9"),
    );
  return (
    <ProfileForm
      kind="person"
      person={person}
      close={close}
      saved={saved}
      context={(finish) => (
        <div className="profile-work">
          <h3>Sedang dikerjakan</h3>
          {todo.length ? (
            <ul className="wl">
              {todo.slice(0, 6).map(({ p, s }, i) => (
                <li key={s.id} className={i === 0 ? "now" : ""}>
                  <b>{s.nama}</b>
                  <small>
                    {p.nama} · target {formatDate(s.target)}
                    {s.target && s.target < dateOnly(new Date())
                      ? " · lewat target"
                      : ""}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mute">
              Tidak ada tahapan terbuka yang ditugaskan ke orang ini.
            </p>
          )}
          {todo.length > 6 && (
            <p>+{todo.length - 6} tahapan lain di antrian.</p>
          )}
          <h3>Project yang dijalani</h3>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Peran</th>
                  <th>Status</th>
                  <th>Selesai</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((b) => (
                  <tr key={b.project.id}>
                    <td>
                      <a
                        href={`#projects/${b.project.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          void finish().then((ok) => {
                            if (ok) location.hash = `projects/${b.project.id}`;
                          });
                        }}
                        className="pn"
                      >
                        {b.project.nama}
                      </a>
                      <small className="mute">
                        {projectRelation(b.project, workspace.projects)}
                      </small>
                    </td>
                    <td>
                      {b.members
                        .filter((m) => m.person_id === person.id)
                        .map((m) => ROLES[m.role])
                        .join(", ") || "Penanggung jawab tahapan"}
                    </td>
                    <td>
                      <StatusBadge status={b.project.status} />
                    </td>
                    <td>{formatDate(b.project.selesai)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    />
  );
}
export function TeamLoad({
  workspace,
  open,
  close,
  saved,
  disabled,
}: {
  workspace: Workspace;
  open: (node: ReactNode) => void;
  close: () => void;
  saved: () => void;
  disabled: boolean;
}) {
  return (
    <>
      <p className="mute" style={{ margin: "0 0 14px" }}>
        Jumlah project aktif (belum selesai) yang dipegang tiap orang. Merah: 4
        project atau lebih, perlu dicek kapasitasnya. Klik nama untuk melihat
        profil, skill, project dan pekerjaan yang sedang berjalan.
      </p>
      <div className="ld">
        {Object.entries(ROLES).map(([role, label]) => {
          const counts = workspace.people
              .map((person) => ({
                person,
                n: workspace.projects.filter(
                  (p) =>
                    p.status !== "Selesai" &&
                    workspace.bundles[p.id].members.some(
                      (m) => m.person_id === person.id && m.role === role,
                    ),
                ).length,
              }))
              .filter((x) => x.n)
              .sort((a, b) => b.n - a.n),
            max = Math.max(4, ...counts.map((x) => x.n));
          return (
            <div className="panel" key={role}>
              <h3 style={{ fontSize: 17 }}>{label}</h3>
              {counts.map(({ person, n }) => (
                <div className="lr" key={person.id}>
                  <button
                    className="pn"
                    disabled={disabled}
                    onClick={() =>
                      open(
                        <PersonProfile
                          person={person}
                          workspace={workspace}
                          close={close}
                          saved={saved}
                        />,
                      )
                    }
                  >
                    {person.nama}
                  </button>
                  <div className="t">
                    <i
                      className={n >= 4 ? "hi" : ""}
                      style={{ width: `${(n / max) * 100}%` }}
                    />
                  </div>
                  <b>{n}</b>
                </div>
              ))}
              {!counts.length && <p className="mute">Belum ada.</p>}
            </div>
          );
        })}
      </div>
    </>
  );
}
export function WeeklyReport({
  workspace,
  initialPic,
  close,
}: {
  workspace: Workspace;
  initialPic: string;
  close: () => void;
}) {
  const [date, setDate] = useState(dateOnly(new Date())),
    [pic, setPic] = useState(initialPic),
    [all, setAll] = useState(false),
    [message, setMessage] = useState("");
  const ref = useRef<HTMLDivElement>(null),
    [start, end, next] = weekRange(date || dateOnly(new Date()));
  const projects = workspace.projects
    .filter(
      (p) =>
        !pic ||
        workspace.bundles[p.id].members.some(
          (m) => m.role === "pic" && m.person_id === pic,
        ),
    )
    .sort((a, b) => a.selesai.localeCompare(b.selesai));
  const active = projects.filter(
    (p) =>
      ["Berjalan", "Berisiko", "Terlambat"].includes(p.status) ||
      workspace.bundles[p.id].stages.some(
        (s) => s.doneAt >= start && s.doneAt <= end,
      ),
  );
  const rows = active.map((p) => ({
    p,
    done: workspace.bundles[p.id].stages.filter(
      (s) => s.done && s.doneAt >= start && s.doneAt <= end,
    ),
    plan: workspace.bundles[p.id].stages.filter(
      (s) => !s.done && s.target > end && s.target <= next,
    ),
    late: workspace.bundles[p.id].stages.filter(
      (s) => !s.done && s.target && s.target <= end,
    ),
  }));
  const others = projects.filter(
    (p) =>
      !active.includes(p) &&
      (all ||
        (p.status === "Selesai" && p.selesai >= start && p.selesai <= end)),
  );
  const report = (
    <div className="rp">
      <h2>Laporan mingguan tim Product</h2>
      <p className="mute">
        {formatDate(start, true)} – {formatDate(end, true)}
        {pic ? ` · PIC ${personName(pic, workspace.people)}` : ""}
      </p>
      <div className="kv">
        {[
          [active.length, "Project aktif"],
          [
            rows.reduce((n, r) => n + r.done.length, 0),
            "Tahapan selesai minggu ini",
          ],
          [
            `${active.length ? Math.round(active.reduce((n, p) => n + p.progress, 0) / active.length) : 0}%`,
            "Rata-rata progres",
          ],
          [projects.filter((p) => p.status === "Berisiko").length, "Berisiko"],
          [
            projects.filter((p) => p.status === "Terlambat").length,
            "Terlambat",
          ],
        ].map(([value, label]) => (
          <div key={label}>
            <b>{value}</b>
            {label}
          </div>
        ))}
      </div>
      <h3>Perlu perhatian</h3>
      <ul>
        {rows
          .filter(
            (r) =>
              r.late.length || ["Berisiko", "Terlambat"].includes(r.p.status),
          )
          .map((r) => (
            <li key={r.p.id}>
              <b>{r.p.nama}</b> · {r.p.status}
              {r.late.length ? ` · ${r.late.length} tahapan lewat target` : ""}
              {r.p.catatan ? ` — ${r.p.catatan}` : ""}
            </li>
          ))}
      </ul>
      <h3>Detail per project</h3>
      {rows.map((r) => (
        <div className="pj" key={r.p.id}>
          <h4>{r.p.nama}</h4>
          <div className="mute">
            PIC {picName(workspace.bundles[r.p.id], workspace.people)} ·{" "}
            {r.p.status} · progres {r.p.progress}% · target{" "}
            {formatDate(r.p.selesai)}
          </div>
          {[
            ["Selesai minggu ini", r.done],
            ["Rencana minggu depan", r.plan],
            ["Lewat target", r.late],
          ].map(([title, stages]) => (
            <div key={String(title)}>
              <div className="lb">{String(title)}</div>
              {Array.isArray(stages) && stages.length ? (
                <ul>
                  {stages.map((s) => (
                    <li key={s.id}>
                      {s.nama}
                      {s.assignee_ids.length
                        ? ` (${s.assignee_ids.map((id) => personName(id, workspace.people)).join(", ")})`
                        : ""}
                      {s.target ? ` · ${formatDate(s.target)}` : ""}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>–</p>
              )}
            </div>
          ))}
          {r.p.catatan && (
            <>
              <div className="lb">Catatan</div>
              <p>{r.p.catatan}</p>
            </>
          )}
        </div>
      ))}
      {!rows.length && (
        <p className="mute">Tidak ada project aktif di minggu ini.</p>
      )}
      {others.length > 0 && (
        <>
          <h3>Project lain</h3>
          <ul>
            {others.map((p) => (
              <li key={p.id}>
                {p.nama} · {p.status} · mulai {formatDate(p.mulai)}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
  return (
    <Modal title="Laporan mingguan" close={close}>
      <div className="report-controls">
        <label className="field">
          Minggu yang berisi tanggal
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label className="field">
          PIC Product
          <select value={pic} onChange={(e) => setPic(e.target.value)}>
            <option value="">Semua PIC</option>
            {workspace.people
              .filter((p) =>
                workspace.projects.some((project) =>
                  workspace.bundles[project.id].members.some(
                    (m) => m.role === "pic" && m.person_id === p.id,
                  ),
                ),
              )
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nama}
                </option>
              ))}
          </select>
        </label>
        <label className="checkbox-line">
          <input
            type="checkbox"
            checked={all}
            onChange={(e) => setAll(e.target.checked)}
          />
          Sertakan project belum mulai dan ditunda
        </label>
      </div>
      <div ref={ref} className="report-body">
        {report}
      </div>
      <div className="form-footer">
        <span className="mute" role="status">
          {message ||
            "Progres minggu ini dihitung dari tahapan yang dicentang selesai pada minggu tersebut."}
        </span>
        <div className="button-group">
          <button
            className="btn"
            onClick={() => {
              void navigator.clipboard
                .writeText(
                  ref.current?.innerText || ref.current?.textContent || "",
                )
                .then(
                  () => setMessage("Teks tersalin."),
                  () =>
                    setMessage(
                      "Salin diblokir browser. Pilih teks laporan untuk menyalinnya.",
                    ),
                );
            }}
          >
            Salin teks
          </button>
          <button
            className="btn"
            onClick={() => {
              document.body.classList.add("printing");
              window.print();
              document.body.classList.remove("printing");
            }}
          >
            Cetak / PDF
          </button>
          <button
            className="btn p"
            onClick={() => {
              const html = `<!doctype html><html lang="id"><meta charset="utf-8"><title>Laporan mingguan</title><style>body{font:15px/1.5 system-ui;max-width:900px;margin:32px auto;padding:20px;color:#15171c}.kv{display:flex;gap:24px;flex-wrap:wrap}.kv b{display:block;font-size:28px}.pj{border:1px solid #ddd;border-radius:12px;padding:16px;margin:12px 0;break-inside:avoid}.mute{color:#4b505a}.lb{font-weight:600;margin-top:12px}</style><body>${ref.current?.innerHTML || ""}</body></html>`;
              const url = URL.createObjectURL(
                new Blob([html], { type: "text/html;charset=utf-8" }),
              );
              const a = document.createElement("a");
              a.href = url;
              a.download = `laporan-mingguan-${start}.html`;
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            Unduh HTML
          </button>
        </div>
      </div>
    </Modal>
  );
}
