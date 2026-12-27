export type DatabaseTableStorage = {
  name: string;
  totalBytes: number;
  tableBytes: number;
  indexBytes: number;
  estimatedRows: number;
};

export type DatabaseStorage = {
  provider: "neon" | "pglite";
  databaseBytes: number;
  tableCount: number;
  tables: DatabaseTableStorage[];
  /** Effective plan limit in bytes — always set (saved, env, or default). */
  limitBytes: number;
  limitSource: "saved" | "env" | "default";
  defaultLimitBytes: number;
  checkedAt: string;
};

/** Neon Free plan storage, verified on neon.com/docs/introduction/plans (Dec 2026): 1 GB/project. */
export const DEFAULT_STORAGE_LIMIT_MB = 1024;
export const DEFAULT_STORAGE_LIMIT_BYTES = DEFAULT_STORAGE_LIMIT_MB * 1024 * 1024;

export function resolveStorageLimit(savedMb: unknown, envMb: unknown): { limitBytes: number; limitSource: DatabaseStorage["limitSource"] } {
  const saved = limitMbToBytes(savedMb);
  if (saved) return { limitBytes: saved, limitSource: "saved" };
  const env = limitMbToBytes(envMb);
  if (env) return { limitBytes: env, limitSource: "env" };
  return { limitBytes: DEFAULT_STORAGE_LIMIT_BYTES, limitSource: "default" };
}

export function freeStorageBytes(usedBytes: number, limitBytes: number): number {
  return Math.max(0, limitBytes - Math.max(0, usedBytes));
}

export type StorageStatus = "unknown" | "ok" | "watch" | "warning" | "critical" | "full";

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** index;
  return `${value >= 100 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

export function storagePercent(usedBytes: number, limitBytes: number | null): number | null {
  if (!limitBytes || !Number.isFinite(limitBytes) || limitBytes <= 0) return null;
  return Math.max(0, (usedBytes / limitBytes) * 100);
}

export function storageStatus(percent: number | null): StorageStatus {
  if (percent === null || !Number.isFinite(percent)) return "unknown";
  if (percent >= 100) return "full";
  if (percent >= 90) return "critical";
  if (percent >= 75) return "warning";
  if (percent >= 60) return "watch";
  return "ok";
}

export function storageStatusMessage(status: StorageStatus, percent: number | null): string {
  const pct = percent === null ? "" : `${percent.toFixed(1)}% used. `;
  switch (status) {
    case "full": return `${pct}Database is at or over the set limit — upgrade the plan or clear old data now.`;
    case "critical": return `${pct}Almost full — plan an upgrade or cleanup very soon.`;
    case "warning": return `${pct}Getting full — check the largest tables below and plan ahead.`;
    case "watch": return `${pct}More than half full — keep an eye on growth.`;
    case "ok": return `${pct}Storage looks healthy.`;
    default: return "Storage looks healthy.";
  }
}

/** Parse a limit given in MB (env var or typed in the card). Null if invalid/empty. */
export function limitMbToBytes(value: unknown): number | null {
  const mb = typeof value === "string" ? Number(value.trim()) : Number(value);
  if (!Number.isFinite(mb) || mb <= 0) return null;
  return Math.round(mb * 1024 * 1024);
}

export const DATABASE_CLEANUP_OPTIONS = [
  { id: "vacuum", label: "Compress free space (VACUUM ANALYZE)", description: "Reclaims space from deleted/updated rows and refreshes planner statistics. Deletes nothing.", deletesData: false, needsSeparateConfirm: false },
  { id: "logs", label: "Clear old logs", description: "Mail log older than 90 days, audit log older than 1 year, holiday delivery records from previous years.", deletesData: true, needsSeparateConfirm: false },
  { id: "notifications", label: "Clear old read notifications", description: "Read deliveries older than 90 days and notifications older than 180 days with no unread deliveries.", deletesData: true, needsSeparateConfirm: false },
  { id: "jobs", label: "Clear expired requests & old jobs", description: "Expired/rejected parent registrations over 30 days, timetable import/export/optimisation jobs and undo history over 90 days, extra sync snapshots (keeps latest 5 per timetable).", deletesData: true, needsSeparateConfirm: false },
  { id: "minify", label: "Minify large JSON payloads", description: "Removes whitespace from stored backup/timetable JSON and whitespace in logo data URLs. Content is unchanged.", deletesData: false, needsSeparateConfirm: false },
  { id: "backups", label: "Trim old database snapshots", description: "Keeps only the latest 3 snapshots of each kind in office_backups. Download a backup first if you may need older snapshots.", deletesData: true, needsSeparateConfirm: true },
  { id: "reindex", label: "Rebuild large indexes", description: "REINDEX CONCURRENTLY for up to 10 largest indexes over 1 MB. No data deleted; may take a while.", deletesData: false, needsSeparateConfirm: false },
] as const;

export type DatabaseCleanupOptionId = (typeof DATABASE_CLEANUP_OPTIONS)[number]["id"];

export type DatabaseCleanupPreviewItem = {
  id: DatabaseCleanupOptionId;
  rows: number;
  estimatedBytes: number;
  detail: string;
};

export type DatabaseBloatTable = {
  name: string;
  totalBytes: number;
  toastBytes: number;
  liveRows: number;
  deadRows: number;
  deadPercent: number;
  lastVacuum: string | null;
  lastAnalyze: string | null;
};

export type DatabaseCleanupAnalysis = {
  databaseBytes: number;
  deadRows: number;
  bloatTables: DatabaseBloatTable[];
  largePayloads: { label: string; rows: number; bytes: number }[];
  options: DatabaseCleanupPreviewItem[];
  checkedAt: string;
};

export type DatabaseCleanupResult = {
  beforeBytes: number;
  afterBytes: number;
  freedBytes: number;
  actions: { id: DatabaseCleanupOptionId; rows: number; detail: string }[];
  warnings: string[];
  finishedAt: string;
};

export function validateCleanupSelection(ids: unknown, confirmBackups: unknown): DatabaseCleanupOptionId[] {
  if (!Array.isArray(ids) || !ids.length) throw new Error("Select at least one compression option.");
  const allowed = new Set(DATABASE_CLEANUP_OPTIONS.map((option) => option.id));
  const selected = [...new Set(ids.map(String))] as DatabaseCleanupOptionId[];
  if (selected.some((id) => !allowed.has(id))) throw new Error("Unknown compression option.");
  if (selected.includes("backups") && confirmBackups !== true) {
    throw new Error("Trimming database snapshots needs its separate confirmation tick.");
  }
  return selected;
}

export function freedBytes(beforeBytes: number, afterBytes: number): number {
  return Math.max(0, Math.round(beforeBytes) - Math.round(afterBytes));
}
