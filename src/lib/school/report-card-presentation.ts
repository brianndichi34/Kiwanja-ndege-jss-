export type ReportMarkColorKind = "marks" | "points" | "levels" | "neutral";
export type ReportMarkSegment = { text: string; kind: ReportMarkColorKind; levelCode?: string };

export const DEFAULT_REPORT_CARD_COLORS = {
  marks: "#1d4ed8",
  totalMarks: "#0e7490",
  points: "#7e22ce",
  levels: "#b45309",
  positions: "#0e2a4a",
} as const;

export type ReportCardColors = Record<keyof typeof DEFAULT_REPORT_CARD_COLORS, string>;
export type ReportLevelColorProfile = { reportLevelColors?: Record<string, string> };

const REPORT_LEVEL_PALETTE = ["#be123c", "#1d4ed8", "#047857", "#7e22ce", "#c2410c", "#0369a1", "#4d7c0f", "#a21caf", "#b45309", "#0f766e", "#4338ca", "#be185d", "#15803d", "#6d28d9", "#9a3412", "#0e7490"] as const;

function validColor(value: unknown, fallback: string) {
  return typeof value === "string" && /^#[\da-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
}

export function reportCardColors(profile: { reportMarksColor?: string; reportTotalMarksColor?: string; reportPointsColor?: string; reportLevelsColor?: string; reportPositionColor?: string } = {}): ReportCardColors {
  return {
    marks: validColor(profile.reportMarksColor, DEFAULT_REPORT_CARD_COLORS.marks),
    totalMarks: validColor(profile.reportTotalMarksColor, DEFAULT_REPORT_CARD_COLORS.totalMarks),
    points: validColor(profile.reportPointsColor, DEFAULT_REPORT_CARD_COLORS.points),
    levels: validColor(profile.reportLevelsColor, DEFAULT_REPORT_CARD_COLORS.levels),
    positions: validColor(profile.reportPositionColor, DEFAULT_REPORT_CARD_COLORS.positions),
  };
}

function normalizedCodes(codes: string[]) {
  return [...new Set(codes.map((code) => code.trim().toUpperCase()).filter((code) => /^[A-Z0-9_-]{1,12}$/.test(code)))].sort();
}

export function reportLevelColorMap(profile: ReportLevelColorProfile = {}, codes: string[] = []): Record<string, string> {
  const result: Record<string, string> = {};
  normalizedCodes(codes).forEach((code, index) => { result[code] = REPORT_LEVEL_PALETTE[index % REPORT_LEVEL_PALETTE.length]; });
  Object.entries(profile.reportLevelColors || {}).forEach(([rawCode, value]) => {
    const code = rawCode.trim().toUpperCase();
    if ((!codes.length || result[code]) && /^[\da-f]{6}$/i.test(value)) result[code] = value.toLowerCase();
  });
  return result;
}

export function reportLevelColor(code: string, profile: ReportLevelColorProfile = {}, knownCodes: string[] = []) {
  const normalized = code.trim().toUpperCase();
  return reportLevelColorMap(profile, [...knownCodes, normalized])[normalized] || DEFAULT_REPORT_CARD_COLORS.levels;
}

export function reportMarkSegments(formattedMark: string): ReportMarkSegment[] {
  const match = /^([^()]+?)(?:\s+\((.*)\))?$/.exec(formattedMark.trim());
  if (!match) return [{ text: formattedMark, kind: "marks" }];
  const details = match[2];
  if (!details) return [{ text: match[1]?.trim() || formattedMark, kind: "marks" }];
  const segments: ReportMarkSegment[] = [{ text: match[1]?.trim() || "", kind: "marks" }, { text: " (", kind: "neutral" }];
  details.split(" · ").forEach((detail, index) => {
    if (index) segments.push({ text: " · ", kind: "neutral" });
    const points = /\bpts?\b/i.test(detail);
    const levelCode = !points ? /^([A-Z0-9_-]{1,12})$/i.exec(detail.trim())?.[1]?.toUpperCase() : undefined;
    segments.push({ text: detail, kind: points ? "points" : "levels", ...(levelCode ? { levelCode } : {}) });
  });
  segments.push({ text: ")", kind: "neutral" });
  return segments;
}
