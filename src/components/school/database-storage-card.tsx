import { useCallback, useEffect, useState } from "react";
import { btnClass, errText, inputClass } from "@/components/school/gate";
import { getDatabaseStorage } from "@/lib/school/api";
import {
  formatBytes, limitMbToBytes, storagePercent, storageStatus, storageStatusMessage,
  type DatabaseStorage,
} from "@/lib/school/database-storage";

const LIMIT_KEY = "kiwanja-db-storage-limit-mb";
const BAR_COLOR: Record<string, string> = {
  ok: "bg-emerald-500", watch: "bg-amber-400", warning: "bg-orange-500",
  critical: "bg-red-500", full: "bg-red-700", unknown: "bg-slate-400",
};

export function DatabaseStorageCard({ flash }: { flash: (message: string, error?: boolean) => void }) {
  const [data, setData] = useState<DatabaseStorage | null>(null);
  const [busy, setBusy] = useState(false);
  const [limitMb, setLimitMb] = useState("");

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const value = await getDatabaseStorage();
      setData(value);
      setLimitMb((current) => current
        || localStorage.getItem(LIMIT_KEY)
        || (value.limitBytes ? String(Math.round(value.limitBytes / 1024 / 1024)) : ""));
    } catch (error) { flash(errText(error), true); }
    finally { setBusy(false); }
  }, [flash]);

  useEffect(() => { void load(); }, [load]);

  const limitBytes = limitMbToBytes(limitMb) ?? data?.limitBytes ?? null;
  const percent = data ? storagePercent(data.databaseBytes, limitBytes) : null;
  const status = storageStatus(percent);
  const freeBytes = data && limitBytes ? Math.max(0, limitBytes - data.databaseBytes) : null;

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
          <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
            <span className="text-3xl font-bold text-navy">{formatBytes(data.databaseBytes)}</span>
            <span className="text-sm text-muted">
              used{limitBytes ? ` of ${formatBytes(limitBytes)} · ${formatBytes(freeBytes ?? 0)} free` : ""}
            </span>
            {percent !== null ? <span className="text-lg font-bold text-navy">{percent.toFixed(1)}%</span> : null}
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
          <label className="block max-w-xs text-sm font-semibold">
            Plan limit (MB)
            <input className={inputClass + " mt-1"} type="number" min="1" inputMode="numeric"
              placeholder="e.g. 500" value={limitMb}
              onChange={(event) => {
                setLimitMb(event.target.value);
                if (event.target.value) localStorage.setItem(LIMIT_KEY, event.target.value);
                else localStorage.removeItem(LIMIT_KEY);
              }} />
            <span className="mt-1 block text-xs font-normal text-muted">
              Your Neon plan limit — check it in the Neon dashboard. Saved on this device; or set DATABASE_STORAGE_LIMIT_MB in Vercel for all devices.
            </span>
          </label>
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
          <p className="text-xs text-muted">Row counts are Postgres estimates (fast, no full table scan). Backups/snapshots stored in the database count towards this size.</p>
        </>
      ) : null}
    </section>
  );
}
