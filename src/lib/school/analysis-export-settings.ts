export const ANALYSIS_EXPORT_SETTINGS_KEY = "kiwanja-analysis-export-settings-v1";

export type AnalysisExportFormat = "merit-pdf" | "points-pdf" | "subject-levels-pdf" | "merit-excel" | "merit-csv";

export type AnalysisExportSettings = {
  format: AnalysisExportFormat;
  orientation: "landscape" | "portrait";
  includeUnmarked: boolean;
  includeAnalytics: boolean;
};

export const DEFAULT_ANALYSIS_EXPORT_SETTINGS: AnalysisExportSettings = {
  format: "merit-pdf",
  orientation: "landscape",
  includeUnmarked: true,
  includeAnalytics: true,
};

const formats = new Set<AnalysisExportFormat>(["merit-pdf", "points-pdf", "subject-levels-pdf", "merit-excel", "merit-csv"]);

export function normalizeAnalysisExportSettings(value: unknown): AnalysisExportSettings {
  if (value == null || typeof value !== "object" || Array.isArray(value)) return { ...DEFAULT_ANALYSIS_EXPORT_SETTINGS };
  const candidate = value as Partial<Record<keyof AnalysisExportSettings, unknown>>;
  return {
    format: formats.has(candidate.format as AnalysisExportFormat) ? candidate.format as AnalysisExportFormat : DEFAULT_ANALYSIS_EXPORT_SETTINGS.format,
    orientation: candidate.orientation === "portrait" ? "portrait" : "landscape",
    includeUnmarked: typeof candidate.includeUnmarked === "boolean" ? candidate.includeUnmarked : DEFAULT_ANALYSIS_EXPORT_SETTINGS.includeUnmarked,
    includeAnalytics: typeof candidate.includeAnalytics === "boolean" ? candidate.includeAnalytics : DEFAULT_ANALYSIS_EXPORT_SETTINGS.includeAnalytics,
  };
}
