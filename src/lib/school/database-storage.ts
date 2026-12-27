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
  /** Configured plan limit in bytes, or null when not known/configured. */
  limitBytes: number | null;
  checkedAt: string;
};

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
    default: return "Set your database plan limit (MB) to see how full it is and get warnings.";
  }
}

/** Parse a limit given in MB (env var or typed in the card). Null if invalid/empty. */
export function limitMbToBytes(value: unknown): number | null {
  const mb = typeof value === "string" ? Number(value.trim()) : Number(value);
  if (!Number.isFinite(mb) || mb <= 0) return null;
  return Math.round(mb * 1024 * 1024);
}
