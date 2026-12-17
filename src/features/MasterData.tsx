import { useCallback, useEffect, useState } from "react";
import { ApiError, api, listAll, request } from "../api.js";
import { useAuth } from "../auth.js";
import { EmptyState, ErrorNotice, Field, Modal } from "../components/ui.js";
import { useAction } from "./forms.js";
import type { Jabatan, Permission, Person } from "../types.js";
export function MasterData({ kind }: { kind: string }) {
  const { can } = useAuth(),
    permission = kind === "accounts" ? "accounts.manage" : `${kind}.manage`;
  const [people, setPeople] = useState<Person[]>([]),
    [roles, setRoles] = useState<Jabatan[]>([]),
    [permissions, setPermissions] = useState<Permission[]>([]),
    [error, setError] = useState<unknown>(null),
    [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState<
    Person | Jabatan | Permission | "new" | null
  >(null);
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const roles = await request<{ data: Jabatan[] }>("/jabatan");
      setRoles(roles.data);
      if (kind === "accounts") setPeople(await listAll<Person>("/people"));
      else {
        const result = await request<{ data: Permission[] }>("/permissions");
        setPermissions(result.data);
      }
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [kind]);
  useEffect(() => {
    if (can(permission)) void load();
  }, [load, permission]);
  const saved = () => {
      setEdit(null);
      void load();
    },
    action = useAction(() => void load());
  if (!can(permission))
    return (
      <EmptyState title="Akses ditolak">
        Jabatan Anda belum memiliki permission untuk halaman ini.
      </EmptyState>
    );
  const records =
      kind === "accounts" ? people : kind === "jabatan" ? roles : permissions,
    title =
      kind === "accounts"
        ? "People & akun"
        : kind === "jabatan"
          ? "Master Jabatan"
          : "Master Permission";
  return (
    <>
      <div className="sh">
        <div>
          <h2>{title}</h2>
          <p className="mute">
            {kind === "accounts"
              ? "Kelola profil, username, email, dan Jabatan untuk akses login."
              : kind === "jabatan"
                ? "Tentukan role dan permission yang dimiliki setiap Jabatan."
                : "Permission sistem mengatur akses fitur. Permission tambahan tersedia untuk pengembangan fitur."}
          </p>
        </div>
        <div className="button-group">
          <a className="btn" href="#timeline">
            Kembali ke tracker
          </a>
          <button
            className="btn p"
            disabled={loading || Boolean(error)}
            onClick={() => setEdit("new")}
          >
            + Tambah{" "}
            {kind === "accounts"
              ? "people"
              : kind === "jabatan"
                ? "Jabatan"
                : "permission"}
          </button>
        </div>
      </div>
      <ErrorNotice error={error}>
        <button className="btn sm" onClick={() => void load()}>
          Muat ulang
        </button>
      </ErrorNotice>
      <ErrorNotice error={action.error} />
      <div className="panel scroll">
        <table>
          <thead>
            <tr>
              <th>Nama</th>
              <th>
                {kind === "accounts"
                  ? "Username / email"
                  : kind === "jabatan"
                    ? "Status"
                    : "Kode"}
              </th>
              <th>{kind === "accounts" ? "Jabatan" : "Permission / jenis"}</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr key={record.id}>
                <td>{record.nama}</td>
                <td>
                  {"username" in record ? (
                    <>
                      {record.username || "Belum memiliki login"}
                      <br />
                      {record.email}
                    </>
                  ) : "permission_ids" in record ? (
                    record.is_active ? (
                      "Aktif"
                    ) : (
                      "Nonaktif"
                    )
                  ) : (
                    record.code
                  )}
                </td>
                <td>
                  {"username" in record
                    ? `${record.jabatan || "Belum ditetapkan"} · ${record.is_active ? "Aktif" : "Nonaktif"}`
                    : "permission_ids" in record
                      ? record.is_superadmin
                        ? "Semua permission (Superadmin)"
                        : `${record.permission_ids.length} permission`
                      : record.is_system
                        ? "Sistem"
                        : "Tambahan"}
                </td>
                <td>
                  <div className="button-group">
                    <button
                      className="btn sm"
                      disabled={
                        "is_superadmin" in record && record.is_superadmin
                      }
                      onClick={() => setEdit(record)}
                    >
                      Edit
                    </button>
                    {kind !== "accounts" && (
                      <button
                        className="btn sm danger"
                        disabled={
                          action.busy ||
                          ("is_superadmin" in record && record.is_superadmin) ||
                          ("is_system" in record && record.is_system)
                        }
                        onClick={() => {
                          if (window.confirm(`Hapus ${record.nama}?`))
                            void action.run(() =>
                              request(`/${kind}/${record.id}`, {
                                method: "DELETE",
                                version: record.version,
                              }),
                            );
                        }}
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!records.length && (
              <tr>
                <td colSpan={4}>{loading ? "Memuat…" : "Belum ada data."}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {edit && (
        <MasterForm
          key={edit === "new" ? "new" : edit.id}
          kind={kind}
          record={edit === "new" ? undefined : edit}
          roles={roles}
          permissions={permissions}
          close={() => setEdit(null)}
          saved={saved}
        />
      )}
    </>
  );
}
function MasterForm({
  kind,
  record,
  roles,
  permissions,
  close,
  saved,
}: {
  kind: string;
  record?: Person | Jabatan | Permission;
  roles: Jabatan[];
  permissions: Permission[];
  close: () => void;
  saved: () => void;
}) {
  const person = record && "username" in record ? record : undefined,
    role = record && "permission_ids" in record ? record : undefined,
    permission = record && "code" in record ? record : undefined;
  const [nama, setNama] = useState(record?.nama || ""),
    [notes, setNotes] = useState(role?.catatan || ""),
    [active, setActive] = useState(
      person?.is_active ?? role?.is_active ?? true,
    ),
    [ids, setIds] = useState(role?.permission_ids || []),
    [code, setCode] = useState(permission?.code || ""),
    [username, setUsername] = useState(person?.username || ""),
    [email, setEmail] = useState(person?.email || ""),
    [jabatan, setJabatan] = useState(person?.jabatan_id || ""),
    [password, setPassword] = useState("");
  const [created, setCreated] = useState<Person | undefined>(person),
    action = useAction(saved);
  const conflict =
    action.error instanceof ApiError && action.error.status === 409;
  const cancel = () => {
    if (
      !action.busy &&
      window.confirm(
        "Tutup formulir? Perubahan yang belum disimpan akan dibuang.",
      )
    )
      close();
  };
  return (
    <Modal
      title={`${record ? "Edit" : "Tambah"} ${kind === "accounts" ? "people & akun" : kind === "jabatan" ? "Jabatan" : "permission"}`}
      close={cancel}
      busy={action.busy}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void action.run(async () => {
            if (kind === "accounts") {
              let current = created;
              if (!current) {
                current = await api.savePerson({
                  nama,
                  jabatan_id: null,
                  divisi: "",
                  skill: "",
                  catatan: "",
                });
                setCreated(current);
              } else if (current.nama !== nama) {
                current = await api.savePerson({ ...current, nama }, current);
                setCreated(current);
              }
              await request(`/people/${current.id}/account`, {
                method: "PUT",
                version: current.version,
                body: {
                  username,
                  email,
                  jabatan_id: jabatan || null,
                  is_active: active,
                  ...(password ? { password } : {}),
                },
              });
            } else
              await request(`/${kind}${record ? `/${record.id}` : ""}`, {
                method: record ? "PUT" : "POST",
                version: record?.version,
                body:
                  kind === "jabatan"
                    ? {
                        nama,
                        catatan: notes,
                        is_active: active,
                        permission_ids: ids,
                      }
                    : { nama, code },
              });
          });
        }}
      >
        <div className="form-body">
          <ErrorNotice error={action.error}>
            {conflict && (
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  if (window.confirm("Buang draf dan muat ulang data terbaru?"))
                    saved();
                }}
              >
                Muat ulang (ganti draf)
              </button>
            )}
          </ErrorNotice>
          <fieldset className="form-grid" disabled={action.busy}>
            <Field label="Nama" wide>
              <input
                required
                maxLength={200}
                value={nama}
                onChange={(e) => setNama(e.target.value)}
              />
            </Field>
            {kind === "permissions" ? (
              <Field label="Kode permission" wide>
                <input
                  required
                  maxLength={100}
                  disabled={permission?.is_system}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </Field>
            ) : (
              <>
                <label className="checkbox-line wide">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                  />
                  Aktif
                </label>
                {kind === "accounts" ? (
                  <>
                    <Field label="Username">
                      <input
                        maxLength={200}
                        autoComplete="off"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                      />
                    </Field>
                    <Field label="Email">
                      <input
                        type="email"
                        maxLength={254}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </Field>
                    <Field label="Jabatan">
                      <select
                        value={jabatan}
                        onChange={(e) => setJabatan(e.target.value)}
                      >
                        <option value="">Tanpa Jabatan / tanpa akses</option>
                        {roles.map((role) => (
                          <option key={role.id} value={role.id}>
                            {role.nama}
                            {role.is_active ? "" : " (nonaktif)"}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field
                      label={
                        created?.has_password
                          ? "Reset password (opsional)"
                          : "Password awal (opsional)"
                      }
                      hint="Minimal 12 karakter. Password baru wajib diganti saat login."
                    >
                      <input
                        type="password"
                        autoComplete="new-password"
                        minLength={12}
                        maxLength={256}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                    </Field>
                  </>
                ) : (
                  <>
                    <Field label="Catatan" wide>
                      <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        maxLength={10000}
                      />
                    </Field>
                    <div className="wide permission-grid">
                      <h3>Permission</h3>
                      {permissions.map((p) => (
                        <label className="checkbox-line" key={p.id}>
                          <input
                            type="checkbox"
                            checked={ids.includes(p.id)}
                            onChange={(e) =>
                              setIds((old) =>
                                e.target.checked
                                  ? [...old, p.id]
                                  : old.filter((id) => id !== p.id),
                              )
                            }
                          />
                          <span>
                            {p.nama}
                            <small className="mute">{p.code}</small>
                          </span>
                        </label>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
          </fieldset>
        </div>
        <footer className="form-footer">
          <button
            type="button"
            className="btn"
            disabled={action.busy}
            onClick={cancel}
          >
            Batal
          </button>
          <button className="btn p" disabled={action.busy || conflict}>
            {action.busy ? "Menyimpan…" : "Simpan"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
