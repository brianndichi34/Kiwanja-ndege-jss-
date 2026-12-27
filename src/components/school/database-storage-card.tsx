import { useCallback, useEffect, useState } from "react";
import { btnClass, errText, inputClass } from "@/components/school/gate";
import { analyseDatabaseCleanup, getDatabaseStorage, runDatabaseCleanup, saveDatabaseStorageLimit } from "@/lib/school/api";
import {
  DATABASE_CLEANUP_OPTIONS, DEFAULT_STORAGE_LIMIT_MB, formatBytes, freeStorageBytes, limitMbToBytes,
  storagePercent, storageStatus, storageStatusMessage, type DatabaseCleanupAnalysis,
  type DatabaseCleanupOptionId, type DatabaseCleanupResult, type DatabaseStorage,
} from "@/lib/school/database-storage";

const LIMIT_KEY = "kiwanja-db-storage-limit-mb";
const BAR_COLOR: Record<string, string> = {
  ok: "bg-emerald-500", watch: "bg-amber-400", warning: "bg-orange-500",
  critical: "bg-red-500", full: "bg-red-700", unknown: "bg-slate-400",
};

export function DatabaseStorageCard({ flash }: { flash: (message: string, error?: boolean) => void }) {
  const [data, setData] = useState<DatabaseStorage | null>(null);
  const [busy, setBusy] = useState(false);
  const [limitMb, setLimitMb] = useState(String(DEFAULT_STORAGE_LIMIT_MB));
  const [saving, setSaving] = useState(false);
  const [analysis, setAnalysis] = useState<DatabaseCleanupAnalysis | null>(null);
  const [analysing, setAnalysing] = useState(false);
  const [selected, setSelected] = useState<DatabaseCleanupOptionId[]>(["vacuum", "logs", "notifications", "jobs", "minify"]);
  const [confirmBackups, setConfirmBackups] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [result, setResult] = useState<DatabaseCleanupResult | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const value = await getDatabaseStorage();
      // A limit typed on this device before server saving existed wins once,
      // then is saved to the server so every device shows the same remaining.
      const deviceLimit = localStorage.getItem(LIMIT_KEY);
      if (deviceLimit && value.limitSource === "default" && limitMbToBytes(deviceLimit)) {
        const saved = await saveDatabaseStorageLimit({ data: { limitMb: Number(deviceLimit) } }).catch(() => null);
        if (saved) { value.limitBytes = saved.limitBytes; value.limitSource = "saved"; }
      }
      setData(value);
      setLimitMb(String(Math.round(value.limitBytes / 1024 / 1024)));
    } catch (error) { flash(errText(error), true); }
    finally { setBusy(false); }
  }, [flash]);

  useEffect(() => { void load(); }, [load]);

  const limitBytes = limitMbToBytes(limitMb) ?? data?.limitBytes ?? DEFAULT_STORAGE_LIMIT_MB * 1024 * 1024;
  const percent = data ? storagePercent(data.databaseBytes, limitBytes) : null;
  const status = storageStatus(percent);
  const freeBytes = data ? freeStorageBytes(data.databaseBytes, limitBytes) : null;
  const overBytes = data ? Math.max(0, data.databaseBytes - limitBytes) : 0;

  const saveLimit = async () => {
    const mb = Number(limitMb);
    if (!limitMbToBytes(mb)) { flash("Enter a plan limit in MB, e.g. 1024.", true); return; }
    setSaving(true);
    try {
      const saved = await saveDatabaseStorageLimit({ data: { limitMb: Math.round(mb) } });
      localStorage.setItem(LIMIT_KEY, String(Math.round(mb)));
      setData((current) => current ? { ...current, limitBytes: saved.limitBytes, limitSource: "saved" } : current);
      flash(`Plan limit saved: ${formatBytes(saved.limitBytes)}. Remaining space updated.`);
    } catch (error) { flash(errText(error), true); }
    finally { setSaving(false); }
  };

  const analyse = async () => {
    setAnalysing(true);
    try { setAnalysis(await analyseDatabaseCleanup()); }
    catch (error) { flash(errText(error), true); }
    finally { setAnalysing(false); }
  };

  const toggleOption = (id: DatabaseCleanupOptionId) =>
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);

  const runCleanup = async () => {
    if (!selected.length) { flash("Select at least one compression option.", true); return; }
    if (selected.includes("backups") && !confirmBackups) { flash("Tick the separate snapshot confirmation first.", true); return; }
    const preview = analysis?.options.filter((item) => selected.includes(item.id)) ?? [];
    const rows = preview.reduce((total, item) => total + item.rows, 0);
    if (!window.confirm(`Compress database now?\n\nSelected: ${selected.join(", ")}\nPreview rows affected: ${rows.toLocaleString("en-KE")}\n\nLearners, marks and core school records are NOT deleted.`)) return;
    setCleaning(true);
    try {
      const outcome = await runDatabaseCleanup({ data: { options: selected, confirm: "COMPRESS", confirmBackups } });
      setResult(outcome);
      flash(`Compression done. Freed ${formatBytes(outcome.freedBytes)} (${formatBytes(outcome.beforeBytes)} → ${formatBytes(outcome.afterBytes)}).`);
      await load();
      await analyse();
    } catch (error) { flash(errText(error), true); }
    finally { setCleaning(false); }
  };

  return (
    <section className="rounded-xl border-2 border-cyan-200 bg-gradient-to-br from-cyan-50 via-white to-sky-50 p-4 space-y-3" aria-labelledby="db-storage-title">
      <p className="text-xs font-bold uppercase tracking-[.18em] text-cyan-700">Super Admin only · Database</p>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="db-storage-title" className="font-serif text-xl text-navy">🗄️ Database storage</h2>
          <p className="mt-1 text-sm text-muted">
            {data
              ? `${data.provider === "neon" ? "Neon Postgres" : "Preview database (PGLite)"} · ${data.tableCount} tables · checked ${new Date(data.checkedAt).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" })}`
              : "Loading database size…"}
          </p>
        </div>
        <button className={btnClass} type="button" disabled={busy} onClick={() => void load()}>
          {busy ? "Checking…" : "↻ Refresh"}
        </button>
      </div>

      {data ? (
        <>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-white/80 p-3">
              <p className="text-xs font-bold uppercase text-muted">Used</p>
              <p className="text-xl font-bold text-navy sm:text-3xl">{formatBytes(data.databaseBytes)}</p>
              <p className="text-xs text-muted">{percent?.toFixed(1)}% of limit</p>
            </div>
            <div className={`rounded-lg p-3 ${overBytes ? "bg-red-100" : "bg-emerald-100"}`}>
              <p className="text-xs font-bold uppercase text-muted">Remaining free</p>
              <p className={`text-xl font-bold sm:text-3xl ${overBytes ? "text-red-700" : "text-emerald-700"}`}>{formatBytes(freeBytes ?? 0)}</p>
              <p className="text-xs text-muted">{overBytes ? `${formatBytes(overBytes)} over limit` : `${(100 - (percent ?? 0)).toFixed(1)}% left`}</p>
            </div>
            <div className="rounded-lg bg-white/80 p-3">
              <p className="text-xs font-bold uppercase text-muted">Total limit</p>
              <p className="text-xl font-bold text-navy sm:text-3xl">{formatBytes(limitBytes)}</p>
              <p className="text-xs text-muted">{data.limitSource === "default" ? "Neon Free default" : data.limitSource === "env" ? "set in Vercel" : "saved limit"}</p>
            </div>
          </div>
          <div className="h-4 overflow-hidden rounded-full bg-slate-200" role="progressbar"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent === null ? undefined : Math.min(100, Math.round(percent))}
            aria-label="Database storage used">
            <div className={`h-full rounded-full transition-[width] duration-500 ${BAR_COLOR[status]}`}
              style={{ width: `${percent === null ? 4 : Math.min(100, percent)}%` }} />
          </div>
          <p className={`rounded-lg p-3 text-sm font-semibold ${status === "ok" ? "bg-emerald-50 text-emerald-800" : status === "unknown" || status === "watch" ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-800"}`}>
            {status === "warning" || status === "critical" || status === "full" ? "⚠️ " : ""}{storageStatusMessage(status, percent)}
          </p>
          <div className="max-w-md">
            <label className="block text-sm font-semibold">
              Plan limit (MB) — editable
              <span className="mt-1 flex gap-2">
                <input className={inputClass} type="number" min="1" inputMode="numeric"
                  placeholder="1024" value={limitMb}
                  onChange={(event) => setLimitMb(event.target.value)} />
                <button className={btnClass} type="button" disabled={saving} onClick={() => void saveLimit()}>
                  {saving ? "Saving…" : "Save limit"}
                </button>
              </span>
            </label>
            <span className="mt-1 block text-xs font-normal text-muted">
              Default is Neon Free: 1 GB (1024 MB) per project. If your Neon plan is different,
              change it and tap Save limit — it is saved on the server for all devices, and
              Remaining free above updates immediately.
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="text-xs uppercase text-muted">
                <th className="p-2">Largest tables</th><th className="p-2">Size</th>
                <th className="p-2">Indexes</th><th className="p-2">Rows (est.)</th>
              </tr></thead>
              <tbody>
                {data.tables.map((table) => (
                  <tr key={table.name} className="border-t border-cyan-100">
                    <td className="p-2 font-mono text-xs">{table.name}</td>
                    <td className="p-2 font-semibold">{formatBytes(table.totalBytes)}</td>
                    <td className="p-2">{formatBytes(table.indexBytes)}</td>
                    <td className="p-2">{table.estimatedRows.toLocaleString("en-KE")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-bold text-navy">🧹 Compress / minimise space</h3>
                <p className="text-sm text-muted">Safe options only. Learners, marks, users and core records are never deleted here. Analyse first to preview counts.</p>
              </div>
              <button className={btnClass} type="button" disabled={analysing || cleaning} onClick={() => void analyse()}>
                {analysing ? "Analysing…" : analysis ? "↻ Re-analyse" : "Analyse bloat & cleanup"}
              </button>
            </div>
            {analysis ? (
              <>
                <p className="text-sm"><strong>{analysis.deadRows.toLocaleString("en-KE")}</strong> dead rows across top tables · checked {new Date(analysis.checkedAt).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" })}</p>
                {analysis.bloatTables.some((table) => table.deadRows > 0) ? (
                  <div className="overflow-x-auto"><table className="w-full text-left text-sm">
                    <thead><tr className="text-xs uppercase text-muted"><th className="p-2">Bloat table</th><th className="p-2">Size</th><th className="p-2">Dead rows</th><th className="p-2">TOAST</th></tr></thead>
                    <tbody>{analysis.bloatTables.filter((table) => table.deadRows > 0).map((table) => (
                      <tr key={table.name} className="border-t border-emerald-100"><td className="p-2 font-mono text-xs">{table.name}</td><td className="p-2">{formatBytes(table.totalBytes)}</td><td className="p-2">{table.deadRows.toLocaleString("en-KE")} ({table.deadPercent}%)</td><td className="p-2">{formatBytes(table.toastBytes)}</td></tr>
                    ))}</tbody></table></div>
                ) : <p className="text-sm text-emerald-800">No significant dead-row bloat found.</p>}
                {analysis.largePayloads.length ? <ul className="text-sm text-muted">{analysis.largePayloads.map((item) => <li key={item.label}>• {item.label}: <strong>{formatBytes(item.bytes)}</strong> in {item.rows.toLocaleString("en-KE")} rows</li>)}</ul> : null}
              </>
            ) : null}
            <div className="space-y-2">
              {DATABASE_CLEANUP_OPTIONS.map((option) => {
                const preview = analysis?.options.find((item) => item.id === option.id);
                return (
                  <label key={option.id} className="flex gap-3 rounded-lg bg-white/80 p-3 text-sm">
                    <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={selected.includes(option.id)} onChange={() => toggleOption(option.id)} />
                    <span><strong>{option.label}</strong>
                      <span className="block text-muted">{option.description}</span>
                      {preview ? <span className="block font-semibold text-emerald-800">Preview: {preview.rows.toLocaleString("en-KE")} rows{preview.estimatedBytes ? ` · about ${formatBytes(preview.estimatedBytes)}` : ""} — {preview.detail}</span> : null}
                    </span>
                  </label>
                );
              })}
            </div>
            {selected.includes("backups") ? (
              <label className="flex gap-3 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-800">
                <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={confirmBackups} onChange={(event) => setConfirmBackups(event.target.checked)} />
                Separate confirmation: I understand older database snapshots beyond the latest 3 of each kind will be deleted.
              </label>
            ) : null}
            <button className={btnClass} type="button" disabled={cleaning || !selected.length} onClick={() => void runCleanup()}>
              {cleaning ? "Compressing…" : "Compress selected options"}
            </button>
            {result ? (
              <div className="rounded-lg bg-white p-3 text-sm space-y-1" role="status">
                <p><strong>Before:</strong> {formatBytes(result.beforeBytes)} · <strong>After:</strong> {formatBytes(result.afterBytes)} · <strong className="text-emerald-700">Freed: {formatBytes(result.freedBytes)}</strong></p>
                {result.actions.map((action) => <p key={action.id}>• {action.id}: {action.rows.toLocaleString("en-KE")} rows — {action.detail}</p>)}
                {result.warnings.map((warning) => <p key={warning} className="text-amber-800">⚠️ {warning}</p>)}
                <p className="text-muted">VACUUM makes space reusable inside Postgres; Neon reported size can shrink later even if freed shows 0 B immediately.</p>
              </div>
            ) : null}
          </div>
          <p className="text-xs text-muted">Row counts are Postgres estimates (fast, no full table scan). Backups/snapshots stored in the database count towards this size.</p>
        </>
      ) : null}
    </section>
  );
}
