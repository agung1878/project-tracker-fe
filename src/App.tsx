import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AuthGate, useAuth } from "./auth.js";
import { MasterData } from "./features/MasterData.js";
import { api, loadWorkspace } from "./api.js";
import { EmptyState, ErrorNotice, Modal } from "./components/ui.js";
import { ProjectForm } from "./features/forms.js";
import { ProjectDetail } from "./features/ProjectDetail.js";
import {
  TrackerProjects,
  TeamLoad,
  WeeklyReport,
  STATUS_COLORS,
} from "./features/TrackerViews.js";
import { PlaneImport } from "./features/PlaneImport.js";
import { STATUSES, type Workspace } from "./types.js";
import { filterProjects, projectPath } from "./utils.js";

const tabs = [
  ["timeline", "Timeline"],
  ["projects", "Tabel"],
  ["detail", "Detail project"],
  ["workload", "Beban tim"],
];
export default function App() {
  return (
    <AuthGate>
      <TrackerApp />
    </AuthGate>
  );
}
export function TrackerApp() {
  const { session, can, logout } = useAuth();
  const [route, setRoute] = useState(location.hash.slice(1) || "timeline");
  const routeRef = useRef(route),
    dirty = useRef(false);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState<unknown>(null);
  const [modal, setModal] = useState<ReactNode>(null),
    [notice, setNotice] = useState("");
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState(""),
    [pic, setPic] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const reader = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    reader.current?.abort();
    const controller = new AbortController();
    reader.current = controller;
    setLoading(true);
    setError(null);
    try {
      const data = await loadWorkspace(controller.signal, can);
      if (!controller.signal.aborted) setWorkspace(data);
    } catch (e) {
      if (!controller.signal.aborted) setError(e);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (can("projects.view")) void refresh();
    else setLoading(false);
    const resume = () => {
      void refresh();
    };
    window.addEventListener("auth-resumed", resume);
    return () => {
      reader.current?.abort();
      window.removeEventListener("auth-resumed", resume);
    };
  }, [refresh]);
  useEffect(() => {
    const navigate = () => {
      const next = location.hash.slice(1) || "timeline";
      if (next === routeRef.current) return;
      if (
        dirty.current &&
        !window.confirm("Buang perubahan yang belum disimpan?")
      ) {
        history.replaceState(null, "", `#${routeRef.current}`);
        return;
      }
      dirty.current = false;
      routeRef.current = next;
      setRoute(next);
    };
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  const markDirty = useCallback((value: boolean) => {
    dirty.current = value;
  }, []);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  const allowFilter = () =>
    !dirty.current || window.confirm("Buang perubahan yang belum disimpan?");
  const close = () => setModal(null);
  const saved = () => {
    close();
    setNotice("Perubahan berhasil disimpan.");
    void refresh();
  };
  const blocked = loading || Boolean(error) || Boolean(modal);
  const current =
    route.startsWith("projects/") || route === "detail" ? "detail" : route;
  const filtered = workspace
    ? filterProjects(workspace, query, status, pic).sort(
        (a, b) => a.mulai.localeCompare(b.mulai) || a.id.localeCompare(b.id),
      )
    : [];
  const routeId = /^projects\/[0-9a-f-]{36}$/.test(route)
    ? route.split("/")[1]
    : null;
  const chosenId = routeId ?? selectedId;
  const selected = filtered.find((p) => p.id === chosenId) ?? filtered[0];
  const selectProject = (id: string) => {
    setSelectedId(id);
    location.hash = `projects/${id}`;
  };
  const pics =
    workspace?.people.filter((p) =>
      workspace.projects.some((project) =>
        workspace.bundles[project.id].members.some(
          (m) => m.role === "pic" && m.person_id === p.id,
        ),
      ),
    ) ?? [];
  async function copyJSON() {
    if (!workspace) return;
    const json = JSON.stringify(
      {
        projects: workspace.projects.map((p) => ({
          ...p,
          tahapan: workspace.bundles[p.id].stages,
          members: workspace.bundles[p.id].members,
          stake: workspace.bundles[p.id].stakeholderIds,
          raci: workspace.bundles[p.id].raci,
        })),
        stakeholders: workspace.stakeholders,
        people: workspace.people,
      },
      null,
      2,
    );
    try {
      await navigator.clipboard.writeText(json);
      setNotice("Data JSON tersalin.");
    } catch {
      setModal(
        <Modal title="Data JSON" close={close}>
          <div className="form-body">
            <p className="mute">
              Salin manual bila tombol salin diblokir browser.
            </p>
            <textarea
              aria-label="Data JSON"
              rows={14}
              readOnly
              value={json}
              onFocus={(e) => e.target.select()}
              className="json-output"
            />
          </div>
        </Modal>,
      );
    }
  }
  return (
    <>
      <a
        className="skip-link"
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main-content")?.focus();
        }}
      >
        Lewati ke konten
      </a>
      <header className="band">
        <div className="wrap">
          <div className="account-bar">
            <span>
              {session?.person.nama} · {session?.person.jabatan}
            </span>
            <div className="button-group">
              {can("accounts.manage") && (
                <a className="btn sm" href="#accounts">
                  People & akun
                </a>
              )}
              {can("jabatan.manage") && (
                <a className="btn sm" href="#jabatan">
                  Master Jabatan
                </a>
              )}
              {can("permissions.manage") && (
                <a className="btn sm" href="#permissions">
                  Master Permission
                </a>
              )}
              <button
                className="btn sm"
                onClick={() => {
                  if (
                    !dirty.current ||
                    window.confirm(
                      "Keluar dan buang perubahan yang belum disimpan?",
                    )
                  )
                    logout();
                }}
              >
                Keluar
              </button>
            </div>
          </div>
          <div className="top">
            <div>
              <h1>Tracker project 2027</h1>
              <p>
                Tim Product · PIC, tim lintas divisi, tahapan, timeline, status
                dan catatan semua project klien
              </p>
            </div>
            <div className="button-group">
              <button
                className="btn"
                disabled={!workspace || loading || !can("reports.view")}
                onClick={() =>
                  workspace &&
                  setModal(
                    <WeeklyReport
                      workspace={workspace}
                      initialPic={pic}
                      close={close}
                    />,
                  )
                }
              >
                Laporan mingguan
              </button>
              <button
                className="btn"
                disabled={
                  blocked ||
                  !workspace ||
                  !can("imports.manage") ||
                  !can("projects.edit")
                }
                onClick={() =>
                  workspace &&
                  setModal(
                    <PlaneImport
                      workspace={workspace}
                      close={close}
                      saved={saved}
                      select={selectProject}
                    />,
                  )
                }
              >
                Impor dari Plane
              </button>
              <button
                className="btn"
                disabled={!workspace || loading || !can("exports.view")}
                onClick={() => void copyJSON()}
              >
                Salin data JSON
              </button>
              <button
                className="btn p"
                disabled={blocked || !workspace || !can("projects.create")}
                onClick={() =>
                  setModal(
                    <ProjectForm
                      workspace={workspace!}
                      close={close}
                      saved={saved}
                      created={selectProject}
                    />,
                  )
                }
              >
                + Project baru
              </button>
            </div>
          </div>
          <div className="kp">
            {[
              "Total project",
              "Berjalan",
              "Berisiko",
              "Terlambat",
              "Belum mulai",
              "Selesai",
            ].map((label) => (
              <div key={label}>
                <b>
                  {workspace
                    ? label === "Total project"
                      ? workspace.projects.length
                      : workspace.projects.filter((p) => p.status === label)
                          .length
                    : "–"}
                </b>
                <span>
                  {label !== "Total project" && (
                    <i
                      style={{
                        background:
                          STATUS_COLORS[label as keyof typeof STATUS_COLORS],
                      }}
                    />
                  )}
                  {label}
                </span>
              </div>
            ))}
          </div>
          <div className="note">
            {error
              ? "API tidak terhubung."
              : loading
                ? "Memuat data project…"
                : "Data tersimpan di server kantor."}{" "}
            Perubahan profil dipakai bersama di semua project.
          </div>
        </div>
      </header>
      <div className="band bar" style={{ paddingBlock: 12 }}>
        <div className="wrap">
          <input
            type="search"
            placeholder="Cari project, klien, orang, catatan…"
            aria-label="Cari"
            value={query}
            onChange={(e) => {
              if (allowFilter()) setQuery(e.target.value);
            }}
          />
          <select
            aria-label="Filter status"
            value={status}
            onChange={(e) => {
              if (allowFilter()) setStatus(e.target.value);
            }}
          >
            <option value="">Semua status</option>
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            aria-label="Filter PIC"
            value={pic}
            onChange={(e) => {
              if (allowFilter()) setPic(e.target.value);
            }}
          >
            <option value="">Semua PIC product</option>
            {pics.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nama}
              </option>
            ))}
          </select>
          <div className="tabs" role="tablist" aria-label="Tampilan tracker">
            {tabs.map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={current === key}
                id={`view-tab-${key}`}
                tabIndex={current === key ? 0 : -1}
                aria-controls="tracker-view"
                onKeyDown={(e) => {
                  const index = tabs.findIndex(([id]) => id === key);
                  const next =
                    e.key === "ArrowRight"
                      ? (index + 1) % tabs.length
                      : e.key === "ArrowLeft"
                        ? (index + tabs.length - 1) % tabs.length
                        : e.key === "Home"
                          ? 0
                          : e.key === "End"
                            ? tabs.length - 1
                            : -1;
                  if (next >= 0) {
                    e.preventDefault();
                    location.hash = tabs[next][0];
                    document
                      .getElementById(`view-tab-${tabs[next][0]}`)
                      ?.focus();
                  }
                }}
                onClick={() => {
                  location.hash = key;
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <main
        className="band"
        id="main-content"
        tabIndex={-1}
        style={{ paddingTop: 20 }}
      >
        <div className="wrap">
          {notice && (
            <div className="success-notice" role="status">
              {notice}
              <button
                className="text-button"
                aria-label="Tutup pemberitahuan"
                onClick={() => setNotice("")}
              >
                ✕
              </button>
            </div>
          )}
          <ErrorNotice error={error}>
            {workspace && (
              <p>
                Data terakhir tetap ditampilkan. Penyuntingan dinonaktifkan
                sampai pemuatan berhasil.
              </p>
            )}
            <button
              className="btn sm"
              disabled={loading}
              onClick={() => void refresh()}
            >
              Coba lagi
            </button>
          </ErrorNotice>
          {["accounts", "jabatan", "permissions"].includes(current) ? (
            <MasterData kind={current} />
          ) : !can("projects.view") ? (
            <EmptyState title="Akses workspace belum diberikan">
              Hubungi administrator untuk mengatur permission Jabatan Anda.
            </EmptyState>
          ) : !workspace ? (
            loading ? (
              <p role="status">Memuat workspace…</p>
            ) : (
              <div className="panel">
                <EmptyState title="Hubungkan workspace Anda">
                  Jalankan backend Go dan PostgreSQL, lalu muat ulang. Tidak ada
                  data contoh yang menggantikan data Anda.
                </EmptyState>
              </div>
            )
          ) : (
            <div
              id="tracker-view"
              role="tabpanel"
              aria-labelledby={`view-tab-${current}`}
            >
              {current === "timeline" || current === "projects" ? (
                <TrackerProjects
                  workspace={workspace}
                  projects={filtered}
                  timeline={current === "timeline"}
                  select={selectProject}
                />
              ) : current === "detail" ? (
                <>
                  <div className="dsel">
                    <select
                      aria-label="Pilih project"
                      value={selected?.id ?? ""}
                      onChange={(e) => selectProject(e.target.value)}
                    >
                      {!filtered.length && (
                        <option value="">Tidak ada project</option>
                      )}
                      {filtered.map((p) => (
                        <option key={p.id} value={p.id}>
                          {projectPath(p, workspace.projects)}
                        </option>
                      ))}
                    </select>
                    <button
                      className="btn"
                      disabled={blocked || !selected || !can("projects.edit")}
                      onClick={() =>
                        selected &&
                        setModal(
                          <ProjectForm
                            project={selected}
                            workspace={workspace}
                            close={close}
                            saved={saved}
                            remove={async (record) => {
                              await api.remove("projects", record);
                              location.hash = "timeline";
                            }}
                          />,
                        )
                      }
                    >
                      Edit info project
                    </button>
                  </div>
                  {selected ? (
                    <ProjectDetail
                      key={selected.id}
                      bundle={workspace.bundles[selected.id]}
                      workspace={workspace}
                      open={setModal}
                      close={close}
                      saved={saved}
                      refresh={() => void refresh()}
                      disabled={blocked}
                      markDirty={markDirty}
                    />
                  ) : (
                    <div className="panel empty">
                      Belum ada project yang cocok. Tambahkan lewat tombol
                      Project baru atau impor dari Plane.
                    </div>
                  )}
                </>
              ) : current === "workload" ? (
                <TeamLoad
                  workspace={workspace}
                  open={setModal}
                  close={close}
                  saved={saved}
                  disabled={blocked}
                />
              ) : (
                <EmptyState
                  title="Halaman tidak ditemukan"
                  action={
                    <a className="btn" href="#timeline">
                      Kembali ke Timeline
                    </a>
                  }
                />
              )}
            </div>
          )}
          {workspace && loading && (
            <div className="refresh-status" role="status">
              Memperbarui data…
            </div>
          )}
        </div>
      </main>
      {modal}
    </>
  );
}
