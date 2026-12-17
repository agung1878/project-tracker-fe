import { useRef, useState } from "react";
import { api, loadBundle } from "../api.js";
import { ErrorNotice, Field, Modal } from "../components/ui.js";
import { jsonRows, parseCSV, planImport, type PlaneRow } from "../plane.js";
import { appendStages } from "../templates.js";
import { dateOnly } from "../utils.js";
import type { Bundle, Workspace } from "../types.js";
export function PlaneImport({
  workspace,
  close,
  saved,
  select,
}: {
  workspace: Workspace;
  close: () => void;
  saved: () => void;
  select: (id: string) => void;
}) {
  const [rows, setRows] = useState<PlaneRow[]>([]),
    [mode, setMode] = useState("item"),
    [target, setTarget] = useState("auto"),
    [replace, setReplace] = useState(true);
  const [error, setError] = useState<unknown>(null),
    [busy, setBusy] = useState(false),
    [reading, setReading] = useState(false),
    [progress, setProgress] = useState("");
  const [started, setStarted] = useState(false);
  const pending = useRef(false),
    readId = useRef(0);
  let preview: ReturnType<typeof planImport> | null = null,
    previewError: unknown = null;
  if (rows.length)
    try {
      preview = planImport(rows, mode, target, workspace);
    } catch (e) {
      previewError = e;
    }
  const cancel = () => {
    if (
      !busy &&
      (!started ||
        window.confirm(
          "Tutup impor? Perubahan yang sudah diterima server tetap tersimpan.",
        ))
    ) {
      if (started) saved();
      else close();
    }
  };
  async function read(file?: File) {
    const id = ++readId.current;
    setRows([]);
    setError(null);
    if (!file) return;
    setReading(true);
    try {
      if (file.size > 10 * 1024 * 1024)
        throw new Error("File terlalu besar. Batasi ekspor hingga 10 MB.");
      const ext = file.name.split(".").pop()?.toLowerCase();
      let result: PlaneRow[];
      if (ext === "json") result = jsonRows(JSON.parse(await file.text()));
      else if (ext === "xlsx" || ext === "xls") {
        const X = await import("xlsx"),
          book = X.read(await file.arrayBuffer(), { type: "array" });
        result = book.SheetNames.flatMap((name) =>
          X.utils.sheet_to_json<PlaneRow>(book.Sheets[name], {
            defval: "",
            raw: false,
          }),
        );
      } else result = parseCSV(await file.text());
      if (!result.length) throw new Error("File tidak berisi work item.");
      if (id === readId.current) setRows(result);
    } catch (e) {
      if (id === readId.current) setError(e);
    } finally {
      if (id === readId.current) setReading(false);
    }
  }
  async function apply() {
    if (!preview || pending.current || started) return;
    pending.current = true;
    setBusy(true);
    setStarted(true);
    setError(null);
    try {
      let last: string | undefined;
      for (const plan of preview.plans) {
        setProgress(`Mengimpor ${plan.existing?.nama || plan.key}…`);
        if (plan.stages.length > 1000)
          throw new Error(
            "Maksimal 1000 tahapan per project. Gunakan pengelompokan Module atau Cycle.",
          );
        let bundle: Bundle;
        if (plan.existing) {
          bundle = await loadBundle(plan.existing.id);
          if (bundle.version !== workspace.bundles[plan.existing.id].version)
            throw new Error(
              "Project berubah setelah pratinjau. Tutup impor, muat ulang, dan tinjau file lagi.",
            );
        } else {
          const dates = plan.stages
              .flatMap((s) => [s.start, s.target])
              .filter(Boolean)
              .sort(),
            today = dateOnly(new Date());
          const project = await api.saveProject({
            nama: plan.key,
            parent_project_id: null,
            klien: "",
            mulai: dates[0] || today,
            selesai: dates.at(-1) || today,
            status: plan.stages.some((s) => s.done)
              ? "Berjalan"
              : "Belum mulai",
            catatan:
              "Diimpor dari Plane. Lengkapi PIC dan tim lewat Edit info project.",
          });
          bundle = {
            project,
            version: project.version,
            stages: [],
            members: [],
            stakeholderIds: [],
            raci: [],
          };
        }
        const people = [...workspace.people];
        for (const stage of plan.stages)
          for (const name of stage.names) {
            if (
              !people.some((p) => p.nama.toLowerCase() === name.toLowerCase())
            )
              people.push(
                await api.savePerson({
                  nama: name,
                  jabatan_id: null,
                  divisi: stage.divisi,
                  skill: "",
                  catatan: "",
                }),
              );
          }
        const remove = bundle.stages.filter(
          (s) => replace || s.src === "plane",
        );
        if (bundle.stages.length - remove.length + plan.stages.length > 1000)
          throw new Error("Hasil impor melebihi 1000 tahapan per project.");
        for (const stage of remove) {
          await api.removeStage(bundle, stage);
          bundle = {
            ...bundle,
            version: bundle.version + 1,
            stages: bundle.stages.filter((s) => s.id !== stage.id),
          };
        }
        const inputs = plan.stages.map(({ start, names, ...s }) => ({
          ...s,
          assignee_ids: names.flatMap((name) => {
            const matches = people.filter(
              (p) => p.nama.toLowerCase() === name.toLowerCase(),
            );
            return matches.length === 1 ? [matches[0].id] : [];
          }),
        }));
        await appendStages(bundle, inputs, (_, index) =>
          setProgress(
            `${plan.existing?.nama || plan.key}: ${index}/${inputs.length} tahapan tersimpan.`,
          ),
        );
        last = bundle.project.id;
      }
      if (last) select(last);
      saved();
    } catch (e) {
      setError(e);
      setProgress(
        "Impor berhenti. Perubahan yang telah diterima tetap tersimpan. Tutup dan tinjau data terbaru sebelum membuat pratinjau baru.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal title="Impor dari Plane" close={cancel} busy={busy}>
      <div className="form-body">
        <ol className="steps">
          <li>
            Di Plane, buka pengaturan workspace lalu menu Exports (butuh akses
            Workspace Admin).
          </li>
          <li>
            Pilih project, ekspor sebagai CSV, JSON atau Excel, lalu unduh
            filenya.
          </li>
          <li>
            Pilih file itu di bawah. Tiap work item jadi satu tahapan, dan
            statusnya menentukan centang.
          </li>
        </ol>
        <ErrorNotice error={error || previewError} />
        <fieldset className="form-grid" disabled={busy || started}>
          <Field label="File ekspor Plane (.csv, .json, .xlsx)" wide>
            <input
              type="file"
              accept=".csv,.json,.xlsx,.xls,text/csv,application/json"
              onChange={(e) => void read(e.target.files?.[0])}
            />
          </Field>
          <Field label="Jadikan tahapan dari">
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="item">Tiap work item</option>
              <option value="module">
                Tiap Module (selesai bila semua work item selesai)
              </option>
              <option value="cycle">
                Tiap Cycle (selesai bila semua work item selesai)
              </option>
            </select>
          </Field>
          <Field label="Masukkan ke project">
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="auto">Otomatis, cocokkan nama project</option>
              {workspace.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nama}
                </option>
              ))}
            </select>
          </Field>
          <label className="checkbox-line wide">
            <input
              type="checkbox"
              checked={replace}
              onChange={(e) => setReplace(e.target.checked)}
            />
            Ganti semua tahapan project yang cocok dengan data Plane (hapus
            centang untuk mempertahankan tahapan manual)
          </label>
        </fieldset>
        {reading ? (
          <p role="status">Membaca file…</p>
        ) : preview ? (
          <>
            <p>
              <span className="ok">{preview.used} work item terbaca</span>
              {preview.skipped
                ? ` · ${preview.skipped} dilewati (dibatalkan atau tanpa nama)`
                : ""}
            </p>
            <p className="mute">
              Kolom dikenali: {preview.recognized.join(", ")}
            </p>
            <div className="pv">
              <table>
                <thead>
                  <tr>
                    <th>Project di Plane</th>
                    <th>Masuk ke</th>
                    <th>Tahapan</th>
                    <th>Selesai</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.plans.map((p) => (
                    <tr key={p.key}>
                      <td>{p.key.startsWith("#") ? "(semua baris)" : p.key}</td>
                      <td>
                        {p.existing ? p.existing.nama : <b>Project baru</b>}
                      </td>
                      <td>{p.stages.length}</td>
                      <td>{p.stages.filter((s) => s.done).length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="mute">Belum ada file dipilih.</p>
        )}
        {progress && <p role="status">{progress}</p>}
      </div>
      <div className="form-footer">
        <span className="mute">
          Tahapan hasil impor Plane sebelumnya selalu diganti dengan data
          terbaru.
        </span>
        <button
          className="btn p"
          disabled={busy || reading || started || !preview?.plans.length}
          onClick={() => void apply()}
        >
          Terapkan impor
        </button>
      </div>
    </Modal>
  );
}
