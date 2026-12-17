import {
  createContext,
  useContext,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import { request, setCSRF } from "./api.js";
import { ErrorNotice } from "./components/ui.js";
import type { Session } from "./types.js";
export const AuthContext = createContext<{
  session: Session | null;
  can: (permission: string) => boolean;
  logout: () => void;
}>({ session: null, can: () => false, logout: () => {} });
export const useAuth = () => useContext(AuthContext);
export function AuthGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null),
    [checking, setChecking] = useState(true),
    [expired, setExpired] = useState(false),
    [error, setError] = useState<unknown>(null);
  const accept = (value: Session) => {
    setCSRF(value.csrf_token);
    setSession(value);
    setExpired(false);
    window.dispatchEvent(new Event("auth-resumed"));
  };
  useEffect(() => {
    void request<Session>("/auth/me")
      .then(accept, (e) => {
        if (e?.status !== 401) setError(e);
      })
      .finally(() => setChecking(false));
    const expire = () => setExpired(true);
    window.addEventListener("auth-expired", expire);
    return () => window.removeEventListener("auth-expired", expire);
  }, []);
  const logout = () => {
    void request("/auth/logout", { method: "POST", body: {} }).then(() => {
      setSession(null);
      setCSRF("");
      setExpired(false);
    }, setError);
  };
  if (checking)
    return (
      <div className="auth-screen" role="status">
        Memeriksa sesi…
      </div>
    );
  if (!session) return <Login accept={accept} initialError={error} />;
  if (session.person.must_change_password && !expired)
    return (
      <PasswordChange
        logout={logout}
        done={() => {
          setSession(null);
          setCSRF("");
        }}
      />
    );
  return (
    <AuthContext.Provider
      value={{
        session,
        can: (permission) =>
          !expired &&
          (session.is_superadmin || session.permissions.includes(permission)),
        logout,
      }}
    >
      <ErrorNotice error={error} />
      <div key={session.person.id} hidden={expired}>
        {children}
      </div>
      {expired && <Login accept={accept} />}
    </AuthContext.Provider>
  );
}
function Login({
  accept,
  initialError,
}: {
  accept: (session: Session) => void;
  initialError?: unknown;
}) {
  const [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(initialError);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      accept(
        await request<Session>("/auth/login", {
          method: "POST",
          body: { username, password },
        }),
      );
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-screen">
      <section className="auth-card panel">
        <div className="auth-brand">Tracker project 2027</div>
        <h1>Masuk</h1>
        <p className="mute">Masuk dengan akun tim Anda untuk melanjutkan.</p>
        <ErrorNotice error={error} />
        <form onSubmit={(e) => void submit(e)}>
          <fieldset disabled={busy}>
            <label className="field">
              Username
              <input
                autoFocus
                required
                autoComplete="username"
                maxLength={200}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </label>
            <label className="field">
              Password
              <input
                required
                type="password"
                autoComplete="current-password"
                maxLength={256}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <button className="btn p" type="submit">
              {busy ? "Memproses…" : "Masuk"}
            </button>
          </fieldset>
        </form>
      </section>
    </main>
  );
}
function PasswordChange({
  done,
  logout,
}: {
  done: () => void;
  logout: () => void;
}) {
  const [old, setOld] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(null);
  return (
    <main className="auth-screen">
      <section className="auth-card panel">
        <h1>Ganti password awal</h1>
        <p className="mute">Buat password baru sebelum membuka workspace.</p>
        <ErrorNotice error={error} />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (password !== confirm) {
              setError(new Error("Konfirmasi password tidak cocok."));
              return;
            }
            setBusy(true);
            void request("/auth/password", {
              method: "POST",
              body: { current_password: old, new_password: password },
            })
              .then(done, setError)
              .finally(() => setBusy(false));
          }}
        >
          <fieldset disabled={busy}>
            <label className="field">
              Password saat ini
              <input
                required
                type="password"
                autoComplete="current-password"
                value={old}
                onChange={(e) => setOld(e.target.value)}
              />
            </label>
            <label className="field">
              Password baru
              <input
                required
                type="password"
                minLength={12}
                maxLength={256}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <label className="field">
              Konfirmasi password baru
              <input
                required
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
            <button className="btn p">
              {busy ? "Menyimpan…" : "Simpan dan masuk kembali"}
            </button>
            <button className="btn" type="button" onClick={logout}>
              Keluar
            </button>
          </fieldset>
        </form>
      </section>
    </main>
  );
}
