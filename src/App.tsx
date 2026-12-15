import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, loadWorkspace } from "./api.js";
import { EmptyState, ErrorNotice, Icon } from "./components/ui.js";
import { ProfileForm, ProjectForm, useAction } from "./features/forms.js";
import { ProjectDetail } from "./features/ProjectDetail.js";
import {
  DirectoryView,
  ProjectsView,
  ReportsView,
  WorkloadView,
} from "./features/views.js";
import type { Person, Stakeholder, Workspace } from "./types.js";

const navItems = [
  { id: "projects", label: "Semua project", icon: "grid" },
  { id: "timeline", label: "Timeline", icon: "timeline" },
  { id: "workload", label: "Beban kerja", icon: "clock" },
  { id: "people", label: "Tim & orang", icon: "people" },
  { id: "stakeholders", label: "Stakeholder", icon: "people" },
  { id: "reports", label: "Laporan mingguan", icon: "report" },
];

export default function App() {
  const [route, setRoute] = useState(location.hash.slice(1) || "projects"),
    routeRef = useRef(route),
    dirtyRef = useRef(false);
  const [workspace, setWorkspace] = useState<Workspace | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState<unknown>(null);
  const [modal, setModal] = useState<ReactNode>(null),
    [notice, setNotice] = useState("");
  const reader = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    reader.current?.abort();
    const controller = new AbortController();
    reader.current = controller;
    setLoading(true);
    setError(null);
    try {
      const data = await loadWorkspace(controller.signal);
      if (!controller.signal.aborted) setWorkspace(data);
    } catch (error) {
      if (!controller.signal.aborted) setError(error);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
    return () => reader.current?.abort();
  }, [refresh]);
  useEffect(() => {
    const navigate = () => {
      const next = location.hash.slice(1) || "projects";
      if (next === routeRef.current) return;
      if (
        dirtyRef.current &&
        !window.confirm("Buang draf RACI yang belum disimpan?")
      ) {
        history.replaceState(null, "", `#${routeRef.current}`);
        return;
      }
      dirtyRef.current = false;
      routeRef.current = next;
      setRoute(next);
    };
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  const markDirty = useCallback((value: boolean) => {
    dirtyRef.current = value;
  }, []);
  const close = () => setModal(null);
  const saved = () => {
    close();
    setNotice("Perubahan berhasil disimpan.");
    void refresh();
  };
  const action = useAction(saved),
    blocked = loading || Boolean(error) || action.busy;
  const current = route.split("/")[0],
    selectedId = /^projects\/\d+$/.test(route)
      ? Number(route.split("/")[1])
      : null;
  const selected = selectedId ? workspace?.bundles[selectedId] : null;
  function removeProfile(
    kind: "people" | "stakeholders",
    record: Person | Stakeholder,
  ) {
    if (
      window.confirm(
        `Hapus profil “${record.nama}”? Profil yang masih dipakai tidak dapat dihapus.`,
      )
    )
      void action.run(() => api.remove(kind, record));
  }
  function editProfile(
    kind: "people" | "stakeholders",
    record?: Person | Stakeholder,
  ) {
    setModal(
      <ProfileForm
        kind={kind === "people" ? "person" : "stakeholder"}
        person={record && "jabatan" in record ? record : undefined}
        stakeholder={record && "peran" in record ? record : undefined}
        close={close}
        saved={saved}
      />,
    );
  }
  return (
    <div className="app-shell">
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
      <aside className="sidebar">
        <a className="brand" href="#projects">
          <span className="brand-mark">
            t<span>↗</span>
          </span>
          <div>
            tracker<span>PRODUCT WORKSPACE</span>
          </div>
        </a>
        <div className="workspace-switch">
          <span className="workspace-letter">P</span>
          <div>
            <b>Tim Product</b>
            <small>Project tracker 2027</small>
          </div>
          <span className="workspace-year">27</span>
        </div>
        <p className="nav-label">WORKSPACE</p>
        <nav aria-label="Navigasi utama">
          {navItems.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={current === item.id ? "active" : ""}
              aria-current={current === item.id ? "page" : undefined}
            >
              <Icon name={item.icon} />
              {item.label}
              {item.id === "projects" && workspace && (
                <span>{workspace.projects.length}</span>
              )}
            </a>
          ))}
        </nav>
        <div className="sidebar-note">
          <span>FOKUS HARI INI</span>
          <p>
            Progres kecil.
            <br />
            Dampak besar.
          </p>
          <i>↗</i>
        </div>
        <footer className="sidebar-footer">
          <span
            className={`connection-dot ${error ? "offline" : loading ? "loading" : ""}`}
          />
          <div>
            <b>
              {error
                ? "API tidak terhubung"
                : loading
                  ? "Memuat workspace…"
                  : "Backend terhubung"}
            </b>
            <small>Lingkungan pengembangan lokal</small>
          </div>
        </footer>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <span className="breadcrumb">
            Workspace <span>/</span>{" "}
            <b>{navItems.find((n) => n.id === current)?.label || "Project"}</b>
          </span>
          <div>
            <span className="local-badge">LOCAL WORKSPACE</span>
            <button
              className="icon-button"
              disabled={loading || Boolean(modal) || action.busy}
              aria-label="Muat ulang workspace"
              title="Muat ulang workspace"
              onClick={() => void refresh()}
            >
              <Icon name="refresh" />
            </button>
            <span className="top-avatar" aria-label="Tim Product">
              TP
            </span>
          </div>
        </header>
        <main id="main-content" tabIndex={-1}>
          {notice && (
            <div className="success-notice" role="status">
              <Icon name="check" />
              {notice}
              <button
                className="icon-button"
                aria-label="Tutup pemberitahuan"
                onClick={() => setNotice("")}
              >
                <Icon name="close" size={14} />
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
              className="button small"
              disabled={loading}
              onClick={() => void refresh()}
            >
              Coba lagi
            </button>
          </ErrorNotice>
          <ErrorNotice error={action.error} />
          {!workspace && loading ? (
            <div className="loading-screen" role="status">
              <span className="spinner" />
              <h2>Menyiapkan workspace Anda</h2>
              <p>Memuat project, tim, dan setiap langkah berikutnya.</p>
            </div>
          ) : !workspace ? (
            <div className="panel connection-panel">
              <EmptyState title="Hubungkan workspace Anda">
                Jalankan backend Go dan PostgreSQL, lalu muat ulang. Tidak ada
                data contoh yang menggantikan data Anda.
              </EmptyState>
              <code>API_PROXY_TARGET=http://127.0.0.1:8080</code>
            </div>
          ) : selectedId ? (
            selected ? (
              <ProjectDetail
                key={selectedId}
                bundle={selected}
                workspace={workspace}
                open={setModal}
                close={close}
                saved={saved}
                disabled={blocked}
                markDirty={markDirty}
                remove={() => {
                  if (
                    window.confirm(
                      `Hapus project “${selected.project.nama}” beserta seluruh tahapan dan penugasannya?`,
                    )
                  )
                    void action.run(async () => {
                      await api.remove("projects", selected.project);
                      location.hash = "projects";
                    });
                }}
              />
            ) : (
              <div className="panel">
                <EmptyState
                  title="Project tidak ditemukan"
                  action={
                    <a className="button" href="#projects">
                      Kembali ke daftar
                    </a>
                  }
                >
                  Project mungkin sudah dihapus oleh anggota tim lain.
                </EmptyState>
              </div>
            )
          ) : ["projects", "timeline"].includes(current) ? (
            <ProjectsView
              workspace={workspace}
              timeline={current === "timeline"}
              disabled={blocked}
              create={() =>
                setModal(<ProjectForm close={close} saved={saved} />)
              }
            />
          ) : current === "people" || current === "stakeholders" ? (
            <DirectoryView
              key={current}
              workspace={workspace}
              kind={current}
              disabled={blocked}
              edit={(record) => editProfile(current, record)}
              remove={(record) => removeProfile(current, record)}
            />
          ) : current === "workload" ? (
            <WorkloadView workspace={workspace} />
          ) : current === "reports" ? (
            <ReportsView workspace={workspace} />
          ) : (
            <EmptyState
              title="Halaman tidak ditemukan"
              action={
                <a className="button" href="#projects">
                  Ke semua project
                </a>
              }
            />
          )}
          {workspace && loading && (
            <div className="refresh-status" role="status">
              <span className="spinner small" />
              Memperbarui data…
            </div>
          )}
        </main>
      </div>
      {modal}
    </div>
  );
}
