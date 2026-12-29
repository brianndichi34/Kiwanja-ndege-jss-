import type { Band, Decorated, Exam, Grade, Profile, ReportExtras, Stream, Subject } from "@/lib/school/model";
import { fmt, formatReportMark } from "@/lib/school/model";
import { remarkBody, reportFootnote } from "@/lib/school/extras";
import { reportCardColors, reportLevelColorMap, reportMarkSegments, type ReportCardColors } from "@/lib/school/report-card-presentation";
import { chunkMarklistRows } from "@/lib/school/marklist.ts";
import { resolveReportLink } from "@/lib/school/report-link";

type DrawInput = {
  profile: Profile;
  grade: Grade;
  stream: Stream | undefined;
  subjects: Subject[];
  bands: Band[];
  exams: Exam[];
  row: Decorated;
  qr: string;
  logo: string;
  closingDate?: string;
  openingDate?: string;
  title?: string;
  publicLink?: string;
  includePublicLink?: boolean;
  includeAllExams?: boolean;
  showPathwayEstimate?: boolean;
  extras?: ReportExtras;
};

function hexRgb(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  const value = (hex || "").replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(value)) return fallback;
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
}

function drawCompactReportMark(doc: import("jspdf").jsPDF, value: string, x: number, y: number, width: number, colors: ReturnType<typeof reportCardColors>, levelColors: Record<string, string>) {
  const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  const parts = reportMarkSegments(value).map((segment) => ({ text: segment.text, color: segment.kind === "marks" ? rgb(colors.marks) : segment.kind === "points" ? rgb(colors.points) : segment.kind === "levels" ? rgb(levelColors[segment.levelCode || ""] || colors.levels) : [85, 85, 85] as [number, number, number] }));
  let fontSize = 6.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(fontSize);
  const totalWidth = () => parts.reduce((sum, part) => sum + doc.getTextWidth(part.text), 0);
  while (fontSize > 4.1 && totalWidth() > width - 2.2) {
    fontSize -= 0.2;
    doc.setFontSize(fontSize);
  }
  let cursor = x + 1.1;
  for (const part of parts) {
    doc.setTextColor(...part.color);
    doc.text(part.text, cursor, y);
    cursor += doc.getTextWidth(part.text);
  }
  doc.setTextColor(20, 20, 20);
}

function tone(level: string | null): [number, number, number] {
  if (!level) return [90, 90, 90];
  if (level.startsWith("EE")) return [31, 122, 77];
  if (level.startsWith("ME")) return [29, 78, 137];
  if (level.startsWith("AE")) return [180, 100, 20];
  return [150, 45, 45];
}

function levelCodeFromValue(value: string) {
  return value.toUpperCase().match(/\b[A-Z][A-Z0-9_-]{0,11}\b/)?.[0] || "";
}

function fittedText(doc: import("jspdf").jsPDF, value: string, maxWidth: number, fontSize = 6.5, minimum = 3.8) {
  let size = fontSize;
  doc.setFontSize(size);
  while (size > minimum && doc.getTextWidth(value) > maxWidth) {
    size = Math.max(minimum, size - 0.25);
    doc.setFontSize(size);
  }
  if (doc.getTextWidth(value) <= maxWidth) return value;
  let result = value;
  while (result.length > 1 && doc.getTextWidth(`${result}…`) > maxWidth) result = result.slice(0, -1);
  return `${result}…`;
}

function drawFittedCell(doc: import("jspdf").jsPDF, value: string, x: number, y: number, width: number, color: [number, number, number], align: "left" | "center" = "left") {
  doc.setTextColor(...color);
  const text = fittedText(doc, value, Math.max(2, width - 1.5));
  doc.text(text, align === "center" ? x + width / 2 : x + 0.75, y, { align });
}

function drawAnalysisCell(doc: import("jspdf").jsPDF, value: string, x: number, y: number, width: number, kind: "marks" | "totalMarks" | "points" | "levels" | "positions", colors: ReportCardColors, levelColors: Record<string, string>) {
  if (kind === "marks") {
    drawCompactReportMark(doc, value, x, y, width, colors, levelColors);
    return;
  }
  const levelColor = levelColors[levelCodeFromValue(value)] || colors.levels;
  const color = kind === "totalMarks" ? hexRgb(colors.totalMarks, [20, 20, 20]) : kind === "points" ? hexRgb(colors.points, [20, 20, 20]) : kind === "levels" ? hexRgb(levelColor, hexRgb(colors.levels, [20, 20, 20])) : hexRgb(colors.positions, [20, 20, 20]);
  drawFittedCell(doc, value, x, y, width, color, kind === "levels" ? "center" : "left");
}

function rowsThatFit(pageHeight: number, firstRowY: number, rowHeight: number, rowBottomOffset: number) {
  // Derive the footer reserve from the page height so portrait and landscape
  // documents use the space available to their selected orientation.
  const footerReserve = Math.max(11, pageHeight * 0.055);
  const usableBottom = pageHeight - footerReserve;
  return Math.max(1, Math.floor((usableBottom - firstRowY - rowBottomOffset) / rowHeight) + 1);
}

export async function downloadReportPdf(fileName: string, pages: DrawInput[], orientation: "landscape" | "portrait" = "landscape") {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation, unit: "mm", format: "a4", compress: true, putOnlyUsedFonts: true });
  const compactLogo = await compactReportLogo(pages[0]?.logo || "");
  pages.forEach((page, index) => {
    if (index) doc.addPage();
    const compactPage = compactLogo ? { ...page, logo: compactLogo } : page;
    if (orientation === "portrait") {
      const scaleX = doc.internal.pageSize.getWidth() / 297;
      const internal = doc.internal as typeof doc.internal & { write: (value: string) => void };
      internal.write("q");
      internal.write(`${scaleX} 0 0 1 0 0 cm`);
      drawReport(doc, compactPage);
      internal.write("Q");
    } else {
      drawReport(doc, compactPage);
    }
  });
  doc.save(fileName);
}

/**
 * Report logos are displayed at roughly 30 mm, so very large uploaded PNGs
 * add storage without adding visible detail. Keep a generous 700 px source
 * and high JPEG quality; fall back to the original when canvas conversion is
 * unavailable (for example in a non-browser test environment).
 */
async function compactReportLogo(source: string) {
  const cached = compactLogoCache.get(source);
  if (cached) return cached;
  if (!source || source.length < 120000 || typeof Image === "undefined" || typeof document === "undefined") return source;
  const result = (async () => {
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const value = new Image();
        value.onload = () => resolve(value);
        value.onerror = reject;
        value.src = source;
      });
      const scale = Math.min(1, 700 / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round((image.naturalWidth || image.width) * scale));
      canvas.height = Math.max(1, Math.round((image.naturalHeight || image.height) * scale));
      const context = canvas.getContext("2d");
      if (!context) return source;
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const compact = canvas.toDataURL("image/jpeg", 0.9);
      return compact.length < source.length ? compact : source;
    } catch {
      return source;
    }
  })();
  compactLogoCache.set(source, result);
  return result;
}

const compactLogoCache = new Map<string, Promise<string>>();

function paintLogo(doc: import("jspdf").jsPDF, logo: string, x: number, y: number, w: number, h: number) {
  if (!logo) return;
  try {
    doc.addImage(logo, "PNG", x, y, w, h);
  } catch {
    try {
      doc.addImage(logo, "JPEG", x, y, w, h);
    } catch {
      /* a broken upload should not stop the download */
    }
  }
}

function drawDownloadedStampArea(doc: import("jspdf").jsPDF, profile: Profile, foot: number) {
  if (profile.showStamp === false) return;
  const position = profile.stampPosition || "lower_middle";
  const box = position === "lower_left"
    ? { x: 8, y: Math.min(foot + 3, 166) }
    : position === "top_center"
      ? { x: 118, y: 45 }
      : { x: 164, y: foot + 3 };
  doc.setDrawColor(215, 220, 225);
  doc.setLineWidth(0.18);
  doc.setFillColor(255, 255, 255);
  doc.rect(box.x, box.y, 60, 31, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(2.8);
  doc.setTextColor(225, 228, 232);
  doc.text("OFFICIAL SCHOOL STAMP", box.x + 30, box.y + 4.5, { align: "center" });
  doc.setDrawColor(235, 238, 241);
  doc.setLineWidth(0.12);
  doc.line(box.x + 3, box.y + 6.5, box.x + 57, box.y + 6.5);
  doc.setLineWidth(0.2);
}

function drawReport(doc: import("jspdf").jsPDF, input: DrawInput) {
  const { profile, grade, stream, subjects, bands, row, qr, logo } = input;
  const includePublicLink = input.includePublicLink ?? profile.showQr;
  const exams = input.includeAllExams ? input.exams : input.exams.slice(0, Math.max(1, Math.min(profile.reportExamCount || 2, input.exams.length)));
  const navy: [number, number, number] = [14, 42, 74];
  const info: [number, number, number] = [29, 78, 137];
  const brass: [number, number, number] = [154, 116, 48];
  const termColor = hexRgb(profile.activeTermId === "t1" ? profile.term1Color : profile.activeTermId === "t2" ? profile.term2Color : profile.term3Color, info);
  const reportColors = reportCardColors();
  const levelColors = reportLevelColorMap({}, bands.map((band) => band.code));
  doc.setFillColor(255, 252, 247);
  doc.rect(0, 0, 297, 210, "F");
  doc.setDrawColor(20, 20, 20);
  doc.setLineWidth(0.5);
  doc.rect(4, 4, 289, 202);
  doc.setFillColor(255, 252, 247);
  doc.rect(5, 5, 287, 30, "F");
  doc.setDrawColor(...brass);
  doc.rect(5, 5, 287, 30);
  paintLogo(doc, logo, 8, 7, 26, 19);
  paintLogo(doc, logo, 263, 7, 26, 19);
  doc.setTextColor(...navy);
  doc.setFont("times", "bold");
  doc.setFontSize(14);
  doc.text(profile.name, 148.5, 11, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(`P.O. BOX ${profile.poBox}`, 148.5, 15, { align: "center" });
  doc.setFontSize(6);
  const vision = doc.splitTextToSize(`VISION: ${profile.vision}`, 170);
  doc.text(vision, 148.5, 18.5, { align: "center" });
  const mission = doc.splitTextToSize(`MISSION: ${profile.mission}`, 170);
  doc.text(mission, 148.5, 23.5, { align: "center" });
  doc.setFont("times", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...brass);
  doc.text(`MOTTO: ${profile.motto}`, 148.5, 30.5, { align: "center" });
  const headerLink = input.includePublicLink === false ? "" : (input.publicLink || resolveReportLink(profile.publicBaseUrl, row.learner.publicCode || "", typeof window === "undefined" ? "" : window.location.origin));
  if (headerLink) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...info);
    const headerLinkText = doc.splitTextToSize(headerLink, 170)[0] ?? headerLink;
    doc.text(headerLinkText, 148.5, 34, { align: "center" });
    const headerLinkWidth = Math.min(170, doc.getTextWidth(headerLinkText));
    doc.link(148.5 - headerLinkWidth / 2, 30.5, headerLinkWidth, 5, { url: headerLink });
  }

  doc.setDrawColor(...info);
  doc.setFillColor(255, 252, 247);
  doc.rect(88, 37, 121, 7);
  doc.setTextColor(...navy);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text(input.title || grade.reportTitle || profile.reportTitle, 148.5, 41.6, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(20, 20, 20);
  doc.text("NAME:", 8, 50);
  doc.setFont("helvetica", "bold");
  doc.text(`${row.learner.fullName}  |  ADMISSION NO: ${row.learner.admissionNumber || "Not assigned"}`, 22, 50, { maxWidth: 185 });
  doc.setFont("helvetica", "normal");
  doc.text(`GENDER:  ${row.learner.gender}`, 108, 56);
  doc.text(`GRADE:  ${grade.level}`, 168, 56);
  doc.text(`STREAM:  ${stream?.name ?? ""}`, 210, 56);

  if (includePublicLink && qr) doc.addImage(qr, "PNG", 8, 55, 22, 22);
  doc.setFontSize(7.5);
  doc.text(`CLOSING DATE:   ${input.closingDate || profile.closingDate}`, 34, 64);
  doc.text(`OPENING DATE:   ${input.openingDate || profile.resumptionDate}`, 34, 70);
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7);
  doc.text(profile.catNote, 34, 76);

  if (profile.showChart) drawChart(doc, subjects, exams, row, 188, 63, 96, 23);
  drawDownloadedPathway(doc, input, navy, brass);

  const tableY = 88;
  const tableWidth = 281;
  const showRank = Boolean(profile.showSubjectRank);
  const showInitials = Boolean(profile.showSubjectTeacherInitials);
  const fixedWidths = { subject: showRank ? 52 : 58, avg: 14, points: 14, level: 15, remarks: showRank ? 34 : 40, pos: showRank ? 12 : 0, initials: showInitials ? 19 : 0 };
  // Keep CAT columns wide enough for mark + level + points, then shrink only as a last resort.
  // This prevents CAT 1 from wrapping while CAT 2 happens to fit by chance.
  const catWidth = Math.min(28, Math.max(22, 18 + exams.length));
  const remarksWidth = Math.max(24, tableWidth - fixedWidths.subject - fixedWidths.avg - fixedWidths.points - fixedWidths.level - fixedWidths.pos - fixedWidths.initials - catWidth * exams.length);
  const widths = [fixedWidths.subject, ...exams.map(() => catWidth), fixedWidths.avg, fixedWidths.points, fixedWidths.level, ...(showRank ? [fixedWidths.pos] : []), remarksWidth, ...(showInitials ? [fixedWidths.initials] : [])];
  const starts: number[] = [8];
  widths.forEach((width) => starts.push(starts[starts.length - 1] + width));
  const headers = ["SUBJECT", ...exams.map((exam) => exam.name), "AVG", "POINTS", "LEVEL", ...(showRank ? ["POS"] : []), "REMARKS", ...(showInitials ? ["TEACHER INITIALS"] : [])];
  doc.setFillColor(...termColor);
  doc.rect(8, tableY, tableWidth, 6, "F");
  doc.setTextColor(255, 252, 247);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  headers.forEach((label, i) => {
    const headerColor = i > 0 && i <= exams.length ? reportColors.marks : label === "AVG" ? reportColors.totalMarks : label === "POINTS" ? reportColors.points : label === "LEVEL" ? reportColors.levels : label === "POS" ? reportColors.positions : "#1d4e89";
    doc.setFillColor(...hexRgb(headerColor, termColor));
    doc.rect(starts[i], tableY, widths[i], 6, "F");
    doc.setTextColor(255, 252, 247);
    const lines = doc.splitTextToSize(String(label), widths[i] - 2.4).slice(0, 2);
    doc.setFontSize(lines.length > 1 ? 5.2 : 6.5);
    doc.text(lines, starts[i] + 1.2, tableY + (lines.length > 1 ? 2.4 : 4.1), { lineHeightFactor: 0.85 });
  });

  doc.setFont("helvetica", "normal");
  doc.setTextColor(20, 20, 20);
  subjects.forEach((subject, index) => {
    const y = tableY + 6 + index * 6.3;
    if (index % 2 === 0) {
      doc.setFillColor(244, 247, 252);
      doc.rect(8, y, tableWidth, 6.3, "F");
    }
    const cell = row.cells.find((item) => item.subjectId === subject.id);
    const initials = profile.showSubjectTeacherInitials ? input.extras?.initials[subject.id] ?? "" : "";
    const rank = row.subjectRanks?.[subject.id];
    const values = [
      subject.name,
      ...exams.map((exam) => cell?.byExam[exam.id] == null ? "" : formatReportMark(cell.byExam[exam.id], bands, profile.showMarkLevels !== false, Boolean(profile.showMarkPoints))),
      cell?.avg == null ? "" : fmt(cell.avg),
      cell?.points == null ? "" : String(cell.points),
      cell?.level ?? "",
      ...(showRank ? [rank?.position == null ? "" : `${rank.position}/${rank.outOf}`] : []),
      remarkBody(profile, cell?.remark, input.extras?.customRemarks[subject.id]),
      ...(showInitials ? [initials] : []),
    ];
    doc.setFontSize(6.5);
    values.forEach((value, i) => {
      const color = headers[i] === "LEVEL" ? hexRgb(levelColors[(cell?.level || "").toUpperCase()], hexRgb(reportColors.levels, tone(cell?.level ?? null))) : headers[i] === "AVG" ? hexRgb(reportColors.totalMarks, [20, 20, 20]) : headers[i] === "POINTS" ? hexRgb(reportColors.points, [20, 20, 20]) : headers[i] === "POS" ? hexRgb(reportColors.positions, [20, 20, 20]) : ([20, 20, 20] as [number, number, number]);
      doc.setTextColor(...color);
      if (headers[i] === "REMARKS" && initials && !showInitials) {
        doc.setFont("helvetica", "bold");
        const sig = initials.slice(0, 18);
        const sigWidth = doc.getTextWidth(sig);
        doc.text(sig, starts[i] + widths[i] - 1.2, y + 4.2, { align: "right" });
        doc.setFont("helvetica", "normal");
        const room = Math.max(8, widths[i] - 2.4 - sigWidth - 1.4);
        const text = doc.splitTextToSize(String(value), room)[0] ?? "";
        doc.text(text, starts[i] + 1.2, y + 4.2);
        return;
      }
      doc.setFont("helvetica", "normal");
      const maxWidth = widths[i] - 2.2;
      if (i > 0 && i <= exams.length && value) {
        drawCompactReportMark(doc, String(value), starts[i], y + 4.2, maxWidth, reportColors, levelColors);
        return;
      }
      const lines = doc.splitTextToSize(String(value), maxWidth).slice(0, 2);
      doc.setFontSize(lines.length > 1 ? 5.25 : 6.5);
      doc.text(lines, starts[i] + 1.2, y + (lines.length > 1 ? 2.35 : 4.2), { lineHeightFactor: 0.85 });
    });
  });
  const footnote = reportFootnote(profile, row, subjects, input.extras);
  const extraHeight = footnote ? 5 : 0;
  if (footnote) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(6.5);
    doc.setTextColor(20, 20, 20);
    doc.text(doc.splitTextToSize(footnote, tableWidth)[0] ?? "", 8, tableY + 6 + subjects.length * 6.3 + 3.2);
  }
  const foot = tableY + 6 + subjects.length * 6.3 + 2 + extraHeight;
  doc.setDrawColor(180, 180, 180);
  doc.line(8, foot, 289, foot);
  doc.setTextColor(20, 20, 20);
  doc.setFontSize(6.4);
  let line = foot + 4;
  if (profile.showPositions) {
    exams.forEach((exam) => {
      const slot = row.streamByExam[exam.id];
      const gender = row.genderByExam[exam.id];
      if (slot) doc.text(`${slot.position ?? "—"} out of ${slot.outOf} ${slot.label}`, 8, line);
      line += 3.4;
      if (gender) doc.text(`${gender.position ?? "—"} out of ${gender.outOf} ${gender.label} ${exam.name}`, 8, line);
      line += 3.4;
    });
  }

  doc.setFontSize(5.8);
  exams.forEach((exam, index) => {
    const position = row.streamByExam[exam.id];
    const positionLabel = position ? `${position.position ?? "—"}/${position.outOf}` : "—";
    const y = foot + 5 + index * 3.4;
    let x = 78;
    doc.setFont("helvetica", "normal");
    const totalLabel = `CAT ${index + 1} TOTAL:`;
    doc.text(totalLabel, x, y);
    x += doc.getTextWidth(totalLabel) + 1;
    doc.setFont("helvetica", "bold");
    const total = String(row.totals[exam.id] ?? 0);
    doc.text(total, x, y);
    x += doc.getTextWidth(total) + 3;
    doc.setFont("helvetica", "normal");
    const positionLabelText = "POSITION:";
    doc.text(positionLabelText, x, y);
    x += doc.getTextWidth(positionLabelText) + 1;
    doc.setFont("helvetica", "bold");
    doc.text(positionLabel, x, y);
  });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  const summaryY = foot + 5 + exams.length * 3.4 + 1;
  const drawSummaryLine = (parts: Array<{ label?: string; value?: string }>, y: number) => {
    let x = 78;
    parts.forEach((part, index) => {
      if (part.label) {
        doc.setFont("helvetica", "normal");
        doc.text(part.label, x, y);
        x += doc.getTextWidth(part.label);
      }
      if (part.value) {
        doc.setFont("helvetica", "bold");
        doc.text(part.value, x, y);
        x += doc.getTextWidth(part.value);
      }
      if (index < parts.length - 1) x += 3;
    });
  };
  drawSummaryLine([
    { label: "AVERAGE TOTAL: " },
    { value: fmt(row.avgTotal) },
    { label: "MEAN: " },
    { value: fmt(row.avgMean) },
  ], summaryY);
  drawSummaryLine([
    { label: "OVERALL POSITION: " },
    { value: `${row.overall.position ?? "—"} / ${row.overall.outOf}` },
    { label: "TOTAL POINTS: " },
    { value: String(row.totalPoints ?? "—") },
  ], summaryY + 5);
  doc.setFont("helvetica", "normal");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  const footerY = Math.max(foot + 22, summaryY + 10);
  doc.text("HEADTEACHER /", 78, footerY);
  doc.text("DEPUTY HEADTEACHER", 78, footerY + 4);
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7.5);
  doc.text(doc.splitTextToSize(row.headRemark ?? "", 88).slice(0, 2), 120, footerY + 2, { lineHeightFactor: 0.85 });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text("CLASS TEACHER'S NAME", 78, footerY + 10);
  doc.setFont("helvetica", "normal");
  doc.text(doc.splitTextToSize(stream?.classTeacherLabel || "—", 88).slice(0, 2), 120, footerY + 10, { lineHeightFactor: 0.85 });
  doc.setFont("helvetica", "bold");
  doc.text("REMARKS", 78, footerY + 15);
  doc.setFont("helvetica", "italic");
  doc.text(doc.splitTextToSize(row.classRemark ?? "", 88).slice(0, 2), 120, footerY + 15, { lineHeightFactor: 0.85 });
  if (profile.showTeacherInitials) {
    doc.setFont("helvetica", "bold");
    doc.text("TEACHER INITIALS", 78, footerY + 20);
    doc.setFont("helvetica", "normal");
    doc.text(doc.splitTextToSize(stream?.classTeacherInitials || "Not recorded", 88).slice(0, 2), 120, footerY + 20, { lineHeightFactor: 0.85 });
  }
  doc.setFont("helvetica", "normal");
  doc.text("PARENT'S SIGN  ______________________________", 8, 200);

  drawDownloadedStampArea(doc, profile, foot);

  doc.setDrawColor(...navy);
  doc.rect(226, foot + 4, 62, 27);
  const summary = [
    ["POSITION", row.overall.position == null ? "—" : String(row.overall.position)],
    ["POINTS", row.levelPoints == null ? "—" : String(row.levelPoints)],
    ["LEVEL", row.level ?? "—"],
    ["REMARKS", row.headRemark ?? "—"],
  ];
  summary.forEach((pair, index) => {
    const y = foot + 8 + index * 6;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...navy);
    doc.text(pair[0], 229, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...(pair[0] === "LEVEL" ? tone(row.level) : ([20, 20, 20] as [number, number, number])));
    const remark = doc.splitTextToSize(pair[1], 36);
    doc.text(remark, 248, y);
  });
}

function drawDownloadedPathway(
  doc: import("jspdf").jsPDF,
  input: DrawInput,
  navy: [number, number, number],
  brass: [number, number, number],
) {
  const pathway = input.extras?.pathwayScores;
  const estimate = input.showPathwayEstimate === false ? undefined : input.extras?.pathwayEstimate;
  if (!pathway && !estimate) return;
  // Mukuyu layout: upper blank area beside learner details; lower middle stays clear for the stamp.
  const x = 88;
  const y = 64;
  const width = 96;
  const height = estimate ? 25 : 19;
  const items = estimate
    ? [["ARTS & SPORTS", estimate.values.artsSports?.score ?? null], ["SOCIAL SCIENCES", estimate.values.socialSciences?.score ?? null], ["STEM", estimate.values.stem?.score ?? null]] as const
    : [["ARTS & SPORTS", pathway?.artsSports ?? null], ["SOCIAL SCIENCES", pathway?.socialSciences ?? null], ["STEM", pathway?.stem ?? null]] as const;
  doc.setDrawColor(170, 185, 202);
  doc.setFillColor(248, 251, 255);
  doc.roundedRect(x, y, width, height, 1.5, 1.5, "FD");
  doc.setFillColor(...navy);
  doc.roundedRect(x + 0.8, y + 0.8, width - 1.6, 4.2, 1, 1, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(4.5);
  doc.setTextColor(255, 255, 255);
  doc.text(estimate ? "KJSEA PATHWAY ESTIMATES" : "KJSEA PATHWAY RESULTS", x + width / 2, y + 3.7, { align: "center" });
  if (estimate) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(2.8);
    doc.setTextColor(...brass);
    doc.text("SCHOOL-BASED · NOT OFFICIAL KNEC", x + 2, y + 7.1);
  }
  const columnWidth = width / 3;
  items.forEach(([label, value], index) => {
    const columnX = x + index * columnWidth;
    if (index > 0) {
      doc.setDrawColor(220, 228, 237);
      doc.line(columnX, y + 8.2, columnX, y + height - 1.4);
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(3.7);
    doc.setTextColor(...navy);
    doc.text(label, columnX + columnWidth / 2, y + 11.3, { align: "center" });
    doc.setFontSize(4.4);
    doc.text(value == null ? "—" : Number(value).toFixed(2), columnX + columnWidth / 2, y + 15.2, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(2.8);
    doc.setTextColor(95, 105, 118);
    doc.text("/ 75", columnX + columnWidth / 2, y + 17.3, { align: "center" });
  });
}

function drawChart(
  doc: import("jspdf").jsPDF,
  subjects: Subject[],
  exams: Exam[],
  row: Decorated,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  doc.setDrawColor(210, 210, 210);
  doc.setFillColor(255, 255, 255);
  doc.rect(x, y, w, h, "FD");
  const gap = w / subjects.length;
  const colors: Array<[number, number, number]> = [
    [29, 78, 137],
    [196, 122, 44],
    [120, 130, 140],
  ];
  subjects.forEach((subject, index) => {
    const cell = row.cells.find((item) => item.subjectId === subject.id);
    const scores = [
      exams[0] ? cell?.byExam[exams[0].id] : null,
      exams[1] ? cell?.byExam[exams[1].id] : null,
      cell?.avg ?? null,
    ];
    scores.forEach((score, series) => {
      const height = Math.max(0, Math.min(100, score ?? 0)) / 100 * (h - 8);
      doc.setFillColor(...colors[series]);
      const bx = x + index * gap + 1.2 + series * 2.3;
      doc.rect(bx, y + h - 5 - height, 2.1, height, "F");
      if (score != null) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(subjects.length > 7 ? 3.1 : 3.5);
        doc.setTextColor(35, 35, 35);
        doc.text(String(Math.round(score)), bx + 1.05, Math.max(y + 2.5, y + h - 5 - height - 0.7), { align: "center" });
      }
    });
    doc.setFillColor(255, 255, 255);
    doc.rect(x + index * gap, y + h - 5.2, gap, 5.2, "F");
    doc.setFontSize(subjects.length > 7 ? 3.8 : 4.5);
    doc.setTextColor(40, 40, 40);
    doc.text(subject.shortName || subject.name, x + index * gap + gap / 2, y + h - 1.5, { align: "center", maxWidth: Math.max(4, gap - 0.5) });
  });
}

export async function downloadMarklist(options: {
  fileName: string;
  profile: Profile;
  grade: Grade;
  streamName: string;
  examName: string;
  subjects: Subject[];
  learners: Array<{ roll: number; fullName: string; gender: string; admissionNumber?: string | null; scores: Record<string, number | null> }>;
  blankRows: number;
  subjectOnly: Subject | null;
  logo: string;
  periodLabel: string;
  orientation?: "portrait" | "landscape";
}) {
  const { jsPDF } = await import("jspdf");
  const orientation = options.orientation ?? (options.subjectOnly ? "portrait" : "landscape");
  const doc = new jsPDF({ orientation, unit: "mm", format: "a4", compress: true, putOnlyUsedFonts: true });
  const compactLogo = await compactReportLogo(options.logo);
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const headY = 32;
  const rows = [
    ...options.learners.map((learner) => learner),
    ...Array.from({ length: options.blankRows }, (_, index) => ({
      roll: options.learners.length + index + 1,
      fullName: "",
      gender: "",
      admissionNumber: "",
      scores: {} as Record<string, number | null>,
    })),
  ];
  const rowHeight = options.subjectOnly ? 7 : 6.2;
  const firstRowY = headY + 6;
  const rowBottomOffset = options.subjectOnly ? 2 : 1.4;
  const pageCapacity = rowsThatFit(pageH, firstRowY, rowHeight, rowBottomOffset);
  const pages = chunkMarklistRows(rows, pageCapacity);

  function drawHeading(pageNumber: number) {
    doc.setFillColor(255, 252, 247);
    doc.rect(0, 0, pageW, 27, "F");
    doc.setDrawColor(154, 116, 48);
    doc.rect(4, 2, pageW - 8, 23);
    paintLogo(doc, compactLogo, 6, 4, 11, 11);
    paintLogo(doc, compactLogo, pageW - 17, 4, 11, 11);
    doc.setTextColor(14, 42, 74);
    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.text(options.profile.name, pageW / 2, 8, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text(`VISION: ${options.profile.vision}`, pageW / 2, 12, { align: "center", maxWidth: pageW - 60 });
    doc.text(`MISSION: ${options.profile.mission}`, pageW / 2, 15.5, { align: "center", maxWidth: pageW - 60 });
    doc.setFont("times", "bold");
    doc.setFontSize(8);
    doc.text(`MOTTO: ${options.profile.motto}`, pageW / 2, 19, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(`${options.periodLabel}  ·  ${options.grade.name}  ·  ${options.streamName}  ·  ${options.examName}  ·  ${options.subjectOnly ? options.subjectOnly.name : "ALL SUBJECTS"}`, pageW / 2, 24, { align: "center" });
    doc.setTextColor(20, 20, 20);
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text("Subject teacher ______________________     Class teacher ______________________     Date ______________", 12, pageH - 10, { maxWidth: pageW * 0.72 });
    doc.setFontSize(7);
    doc.text(`Page ${pageNumber} of ${pages.length}`, pageW - 10, pageH - 10, { align: "right" });
  }

  pages.forEach((pageRows, pageIndex) => {
    if (pageIndex > 0) doc.addPage("a4", orientation);
    drawHeading(pageIndex + 1);
    const tableBottom = Math.min(pageH - 18, firstRowY + pageRows.length * rowHeight);
    doc.setFillColor(29, 78, 77);
    doc.rect(5, headY - 5, pageW - 10, 7, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    if (options.subjectOnly) {
      const headers = ["#", "ADMISSION NO.", "LEARNER", "SCORE / 100", "LEVEL", "COMMENT"];
      const xs = [8, 20, 53, 5 + (pageW - 10) * 0.625, 5 + (pageW - 10) * 0.74, 5 + (pageW - 10) * 0.845];
      const bounds = [6, 18, 50, xs[3] - 3, xs[4] - 3, xs[5] - 3, pageW - 6];
      headers.forEach((header, index) => doc.text(header, xs[index], headY, { maxWidth: index < 3 ? undefined : xs[index + 1] ? xs[index + 1] - xs[index] - 3 : pageW - xs[index] - 8 }));
      doc.setTextColor(20, 20, 20);
      doc.setFont("helvetica", "normal");
      pageRows.forEach((learner, index) => {
        const y = firstRowY + index * rowHeight;
        doc.text(String(learner.roll), xs[0], y);
        doc.text((learner.admissionNumber || "—").slice(0, 18), xs[1], y);
        doc.text(learner.fullName.slice(0, 34), xs[2], y);
        const score = learner.scores[options.subjectOnly!.id];
        doc.text(score == null ? "" : String(score), xs[3], y);
        doc.setDrawColor(180, 190, 200);
        doc.line(5, y + 2, pageW - 5, y + 2);
      });
      doc.setDrawColor(150, 160, 170);
      bounds.forEach((x) => doc.line(x, headY - 5, x, tableBottom));
    } else {
      const subjects = options.subjects;
      const x0 = 8;
      const subjectStart = 92;
      const subjectGap = Math.max(2, Math.min(19, (pageW - subjectStart - 5) / Math.max(subjects.length, 1)));
      const tableRight = pageW - 5;
      doc.setFontSize(Math.max(4, Math.min(7, subjectGap * 0.65)));
      doc.text("#", x0, headY);
      doc.text("ADMISSION NO.", x0 + 8, headY);
      doc.text("LEARNER", x0 + 38, headY);
      subjects.forEach((subject, index) => doc.text(subject.shortName.slice(0, 12), subjectStart + index * subjectGap, headY, { maxWidth: Math.max(2, subjectGap - 0.5) }));
      doc.setTextColor(20, 20, 20);
      doc.setFont("helvetica", "normal");
      pageRows.forEach((learner, index) => {
        const y = firstRowY + index * rowHeight;
        doc.text(String(learner.roll), x0, y);
        doc.text((learner.admissionNumber || "—").slice(0, 15), x0 + 8, y);
        doc.text(learner.fullName.slice(0, 25), x0 + 38, y);
        subjects.forEach((subject, subjectIndex) => {
          const score = learner.scores[subject.id];
          doc.text(score == null ? "" : String(score), subjectStart + subjectIndex * subjectGap, y);
        });
        doc.setDrawColor(225, 220, 208);
        doc.line(5, y + 1.4, tableRight, y + 1.4);
      });
      doc.setDrawColor(150, 160, 170);
      [5, 14, 45, 89, ...subjects.map((_, index) => subjectStart - 3 + index * subjectGap), tableRight].forEach((x) => doc.line(x, headY - 5, x, tableBottom));
    }
  });
  doc.save(options.fileName);
}

export async function qrFor(text: string) {
  const cached = qrCache.get(text);
  if (cached) return cached;
  const QR = (await import("qrcode")).default;
  const result = QR.toDataURL(text, { margin: 0, width: 128, color: { dark: "#0e2a4a", light: "#ffffff" } });
  qrCache.set(text, result);
  return result;
}

const qrCache = new Map<string, Promise<string>>();

export type MeritPdfAnalytics = {
  summary: Array<{ label: string; value: string }>;
  subjectMeans: Array<{ name: string; mean: number }>;
  streamMeans: Array<{ name: string; mean: number }>;
  scoreBands: Array<{ label: string; count: number }>;
  insights: Array<{ label: string; value: string; detail: string }>;
  trend: string;
  review: string;
};

/** Merit list as a PDF: school letterhead on every page, the ranked table, and (optionally) graphs and advanced analytics. */
export async function downloadMeritListPdf(options: {
  fileName: string;
  profile: Profile;
  logo: string;
  title: string;
  periodLabel: string;
  subjects: Array<{ shortName: string }>;
  rows: Array<{ position: string; roll: number; admission: string; name: string; stream: string; scores: string[]; mean: string; level: string }>;
  streamSummary: Array<{ name: string; meanLabel: string; learnerCount: number; topLearner: string }>;
  analytics: MeritPdfAnalytics | null;
  orientation?: "landscape" | "portrait";
  meanHeader?: string;
  levelHeader?: string;
}) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: options.orientation ?? "landscape", unit: "mm", format: "a4", compress: true, putOnlyUsedFonts: true });
  const compactLogo = await compactReportLogo(options.logo);
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const reportColors = reportCardColors(options.profile);
  const levelCodes = options.rows.flatMap((row) => [row.level, ...row.scores].map(levelCodeFromValue));
  const levelColors = reportLevelColorMap(options.profile, levelCodes);

  const letterhead = () => {
    doc.setFillColor(255, 252, 247);
    doc.rect(0, 0, pageW, 30, "F");
    doc.setDrawColor(154, 116, 48);
    doc.rect(4, 2, pageW - 8, 26);
    paintLogo(doc, compactLogo, 6, 4, 12, 12);
    paintLogo(doc, compactLogo, pageW - 18, 4, 12, 12);
    doc.setTextColor(14, 42, 74);
    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.text(options.profile.name, pageW / 2, 8, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text(`P.O. BOX ${options.profile.poBox} · ${options.profile.location}`, pageW / 2, 12, { align: "center" });
    doc.text(`VISION: ${options.profile.vision}`, pageW / 2, 15.5, { align: "center", maxWidth: pageW - 60 });
    doc.text(`MISSION: ${options.profile.mission}`, pageW / 2, 19, { align: "center", maxWidth: pageW - 60 });
    doc.setFont("times", "bold");
    doc.setFontSize(8);
    doc.text(`MOTTO: ${options.profile.motto}`, pageW / 2, 22.5, { align: "center" });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text(options.title, pageW / 2, 25.5, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text(options.periodLabel, pageW / 2, 28, { align: "center" });
    doc.setTextColor(20, 20, 20);
  };

  // ---- ranked table ----
  letterhead();
  const subjects = options.subjects;
  const left = 5;
  const fixed = { pos: 10, roll: 9, adm: 20, name: 46, stream: 16, mean: 13, level: 11 };
  const subjectW = Math.max(8, Math.min(16, (pageW - 10 - Object.values(fixed).reduce((a, b) => a + b, 0)) / Math.max(subjects.length, 1)));
  const xs: number[] = [];
  let cursor = left;
  for (const width of [fixed.pos, fixed.roll, fixed.adm, fixed.name, fixed.stream, ...subjects.map(() => subjectW), fixed.mean, fixed.level]) {
    xs.push(cursor);
    cursor += width;
  }
  const tableRight = cursor;
  const heads = ["POS", "NO.", "ADM NO.", "LEARNER", "STREAM", ...subjects.map((subject) => subject.shortName.slice(0, 7)), options.meanHeader ?? "MEAN", options.levelHeader ?? "LEVEL"];
  const widths = [fixed.pos, fixed.roll, fixed.adm, fixed.name, fixed.stream, ...subjects.map(() => subjectW), fixed.mean, fixed.level];
  const drawHead = (y: number) => {
    doc.setFillColor(29, 78, 77);
    doc.rect(left, y - 4.5, tableRight - left, 6.5, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    heads.forEach((head, i) => doc.text(fittedText(doc, String(head), widths[i] - 1.5, 6.5, 4.2), xs[i] + 0.75, y));
    doc.setTextColor(20, 20, 20);
    doc.setFont("helvetica", "normal");
  };
  let y = 35;
  drawHead(y);
  y += 6;
  const rowH = 5.4;
  options.rows.forEach((row, index) => {
    if (y > pageH - 14) {
      doc.addPage();
      letterhead();
      y = 35;
      drawHead(y);
      y += 6;
    }
    if (index % 2 === 1) {
      doc.setFillColor(246, 244, 238);
      doc.rect(left, y - 3.8, tableRight - left, rowH, "F");
    }
    const cells = [row.position, String(row.roll), row.admission || "—", row.name, row.stream, ...row.scores, row.mean, row.level];
    cells.forEach((cell, i) => {
      const value = String(cell);
      if (i === 0) drawAnalysisCell(doc, value, xs[i], y, widths[i], "positions", reportColors, levelColors);
      else if (i >= 5 && i < 5 + subjects.length) drawAnalysisCell(doc, value, xs[i], y, widths[i], "marks", reportColors, levelColors);
      else if (i === 5 + subjects.length) drawAnalysisCell(doc, value, xs[i], y, widths[i], "totalMarks", reportColors, levelColors);
      else if (i === 6 + subjects.length) drawAnalysisCell(doc, value, xs[i], y, widths[i], "levels", reportColors, levelColors);
      else drawFittedCell(doc, value, xs[i], y, widths[i], [20, 20, 20]);
    });
    y += rowH;
  });
  if (!options.rows.length) doc.text("No learners in this class for the selected year and term.", left + 2, y);

  // Stream means are always included in the merit-list PDF, even when optional analytics are disabled.
  y += 2;
  if (y > pageH - 28) { doc.addPage(); letterhead(); y = 35; }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(14, 42, 74);
  doc.text("STREAM MEAN SUMMARY", left, y + 2);
  y += 6;
  doc.setFillColor(29, 78, 77);
  doc.rect(left, y - 3.5, pageW - 10, 5.5, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(6.5);
  doc.text("STREAM", left + 2, y);
  doc.text("LEARNERS", left + 62, y);
  doc.text("MEAN", left + 91, y);
  doc.text("TOP LEARNER", left + 119, y);
  y += 6;
  doc.setTextColor(20, 20, 20);
  doc.setFont("helvetica", "normal");
  options.streamSummary.forEach((item, index) => {
    if (y > pageH - 10) { doc.addPage(); letterhead(); y = 35; }
    if (index % 2 === 1) { doc.setFillColor(246, 244, 238); doc.rect(left, y - 3.5, pageW - 10, 5.5, "F"); }
    doc.setFontSize(7);
    doc.text(fittedText(doc, item.name, 56, 7), left + 2, y);
    doc.text(String(item.learnerCount), left + 62, y);
    doc.text(item.meanLabel, left + 91, y);
    doc.text(fittedText(doc, item.topLearner, pageW - 10 - 119 + left, 7), left + 119, y);
    y += 5.5;
  });
  if (!options.streamSummary.length) { doc.setFontSize(7); doc.text("No stream results available for this grade.", left + 2, y); y += 5; }

  // ---- graphs and advanced analytics (optional) ----
  const a = options.analytics;
  if (a) {
    doc.addPage();
    letterhead();
    y = 35;
    const heading = (text: string) => {
      if (y > pageH - 24) { doc.addPage(); letterhead(); y = 35; }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(14, 42, 74);
      doc.text(text, left, y);
      doc.setTextColor(20, 20, 20);
      doc.setFont("helvetica", "normal");
      y += 5;
    };
    heading("Class summary");
    doc.setFontSize(8);
    const colW = (pageW - 10) / 4;
    a.summary.forEach((item, i) => {
      const cx = left + (i % 4) * colW;
      const cy = y + Math.floor(i / 4) * 12;
      doc.setDrawColor(200, 195, 180);
      doc.rect(cx, cy - 4, colW - 3, 10);
      doc.setFontSize(6.5);
      doc.setTextColor(110, 110, 110);
      doc.text(item.label.toUpperCase(), cx + 2, cy);
      doc.setTextColor(20, 20, 20);
      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.text(item.value.slice(0, 28), cx + 2, cy + 4.5);
      doc.setFont("helvetica", "normal");
    });
    y += Math.ceil(a.summary.length / 4) * 12 + 4;

    const bars = (title: string, data: Array<{ label: string; value: number; text: string }>, max: number, color: [number, number, number]) => {
      heading(title);
      const labelW = 36;
      const barMax = pageW - 10 - labelW - 22;
      doc.setFontSize(7);
      data.forEach((item) => {
        if (y > pageH - 12) { doc.addPage(); letterhead(); y = 35; }
        doc.text(item.label.slice(0, 22), left, y);
        doc.setDrawColor(225, 220, 208);
        doc.rect(left + labelW, y - 3.2, barMax, 3.8);
        doc.setFillColor(...color);
        doc.rect(left + labelW, y - 3.2, Math.max(0.3, (Math.min(item.value, max) / max) * barMax), 3.8, "F");
        doc.text(item.text, left + labelW + barMax + 2, y);
        y += 5.2;
      });
      y += 3;
    };
    bars("Subject means", a.subjectMeans.map((item) => ({ label: item.name, value: item.mean, text: item.mean ? item.mean.toFixed(1) : "—" })), 100, [29, 78, 137]);
    bars("Stream means", a.streamMeans.map((item) => ({ label: item.name, value: item.mean, text: item.mean ? item.mean.toFixed(1) : "—" })), 100, [31, 122, 77]);
    const total = Math.max(1, a.scoreBands.reduce((sum, band) => sum + band.count, 0));
    bars("Score distribution (learners per mean-score band)", a.scoreBands.map((band) => ({ label: band.label, value: band.count, text: `${band.count} (${Math.round((band.count / total) * 100)}%)` })), total, [180, 100, 20]);

    heading("Advanced learner analytics");
    doc.setFontSize(7.5);
    a.insights.forEach((item) => {
      const detail = doc.splitTextToSize(item.detail, pageW - 10 - 85) as string[];
      const needed = Math.max(5, detail.length * 3.8 + 1.5);
      if (y + needed > pageH - 10) { doc.addPage(); letterhead(); y = 35; }
      doc.setFont("helvetica", "bold");
      doc.text(item.label, left, y);
      doc.text(item.value.slice(0, 30), left + 52, y);
      doc.setFont("helvetica", "normal");
      doc.text(detail, left + 85, y);
      doc.setDrawColor(230, 226, 214);
      doc.line(left, y + needed - 3.2, pageW - 5, y + needed - 3.2);
      y += needed;
    });
    y += 3;
    heading("Term trend");
    doc.setFontSize(8);
    doc.text(doc.splitTextToSize(a.trend || "No term results available.", pageW - 10) as string[], left, y);
    y += 8;
    heading("Learners needing review");
    doc.setFontSize(8);
    doc.text(doc.splitTextToSize(a.review || "No learners currently fall below the intervention threshold.", pageW - 10) as string[], left, y);
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(110, 110, 110);
    doc.text(`${options.profile.name} · ${options.title} · Page ${page} of ${pages}`, pageW / 2, pageH - 5, { align: "center" });
  }
  doc.save(options.fileName);
}

/** Landscape class merit list showing a mark and performance level for every subject and learner. */
export async function downloadSubjectLevelMeritListPdf(options: {
  fileName: string;
  profile: Profile;
  logo: string;
  title: string;
  periodLabel: string;
  subjects: Array<{ id: string; shortName: string; name: string }>;
  rows: Array<{ position: string; roll: number; admission: string; name: string; stream: string; subjectScores: string[]; mean: string; level: string }>;
  orientation?: "landscape" | "portrait";
  analytics?: MeritPdfAnalytics | null;
}) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: options.orientation ?? "landscape", unit: "mm", format: "a4", compress: true, putOnlyUsedFonts: true });
  const compactLogo = await compactReportLogo(options.logo);
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const reportColors = reportCardColors(options.profile);
  const levelCodes = options.rows.flatMap((row) => [row.level, ...row.subjectScores].map(levelCodeFromValue));
  const levelColors = reportLevelColorMap(options.profile, levelCodes);
  const left = 5;
  const tableW = pageW - left * 2;
  const subjectsPerSection = 12;
  const subjectSections = options.subjects.length
    ? Array.from({ length: Math.ceil(options.subjects.length / subjectsPerSection) }, (_, index) => options.subjects.slice(index * subjectsPerSection, (index + 1) * subjectsPerSection))
    : [[]];
  function letterhead(sectionNumber: number, sectionCount: number) {
    doc.setFillColor(255, 252, 247);
    doc.rect(0, 0, pageW, 30, "F");
    doc.setDrawColor(154, 116, 48);
    doc.rect(4, 2, pageW - 8, 26);
    paintLogo(doc, compactLogo, 6, 4, 12, 12);
    paintLogo(doc, compactLogo, pageW - 18, 4, 12, 12);
    doc.setTextColor(14, 42, 74);
    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.text(options.profile.name, pageW / 2, 8, { align: "center", maxWidth: pageW - 55 });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text(`P.O. BOX ${options.profile.poBox} · ${options.profile.location}`, pageW / 2, 12, { align: "center" });
    doc.text(`VISION: ${options.profile.vision}`, pageW / 2, 15.5, { align: "center", maxWidth: pageW - 60 });
    doc.text(`MISSION: ${options.profile.mission}`, pageW / 2, 19, { align: "center", maxWidth: pageW - 60 });
    doc.setFont("times", "bold");
    doc.setFontSize(8);
    doc.text(`MOTTO: ${options.profile.motto}`, pageW / 2, 22.5, { align: "center" });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text(options.title, pageW / 2, 25.5, { align: "center", maxWidth: pageW - 65 });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text(`${options.periodLabel} · Subject group ${sectionNumber}/${sectionCount}`, pageW / 2, 28, { align: "center" });
  }

  let firstPage = true;
  subjectSections.forEach((section, sectionIndex) => {
    const identityWidths = [10, 9, 21, 49, 18, 14, 14];
    const subjectWidth = Math.max(8, (tableW - identityWidths.reduce((sum, width) => sum + width, 0)) / Math.max(section.length, 1));
    const widths = [...identityWidths.slice(0, 5), ...section.map(() => subjectWidth), ...identityWidths.slice(5)];
    const heads = ["POS", "NO.", "ADM NO.", "LEARNER", "STREAM", ...section.map((subject) => (subject.shortName || subject.name).slice(0, 12)), "MEAN", "OVERALL"];
    const xPositions = widths.reduce<number[]>((positions, width, index) => [...positions, index === 0 ? left : positions[index - 1] + widths[index - 1]], []);
    const tableTop = 35;
    const rowHeight = 5.6;
    const firstRowY = tableTop + 5.8;
    const rowsPerPage = rowsThatFit(pageH, firstRowY, rowHeight, 0);
    const pageChunks = options.rows.length ? Array.from({ length: Math.ceil(options.rows.length / rowsPerPage) }, (_, index) => options.rows.slice(index * rowsPerPage, (index + 1) * rowsPerPage)) : [[]];
    pageChunks.forEach((pageRows, pageIndex) => {
      if (!firstPage) doc.addPage();
      firstPage = false;
      letterhead(sectionIndex + 1, subjectSections.length);
      doc.setFillColor(14, 42, 74);
      doc.rect(left, tableTop - 4.2, tableW, 6.2, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(5.8);
      doc.setTextColor(255, 255, 255);
      heads.forEach((head, index) => {
        const centered = index >= 5;
        doc.text(fittedText(doc, head, widths[index] - 1.5, 5.8, 3.8), centered ? xPositions[index] + widths[index] / 2 : xPositions[index] + 0.75, tableTop, { align: centered ? "center" : "left" });
      });
      pageRows.forEach((row, rowIndex) => {
        const y = tableTop + 5.8 + rowIndex * rowHeight;
        if (rowIndex % 2 === 1) {
          doc.setFillColor(246, 244, 238);
          doc.rect(left, y - 3.9, tableW, rowHeight, "F");
        }
        const cells = [row.position, String(row.roll), row.admission || "—", row.name, row.stream, ...section.map((subject) => row.subjectScores[options.subjects.findIndex((item) => item.id === subject.id)] || "—"), row.mean, row.level || "—"];
        // The column header is white; explicitly restore dark body text so
        // learner names and identity fields are visible on every page.
        doc.setTextColor(20, 20, 20);
        cells.forEach((cell, index) => {
          if (index >= 5 && index < 5 + section.length) {
            doc.setFont("helvetica", "bold");
            drawAnalysisCell(doc, String(cell), xPositions[index], y, widths[index], "marks", reportColors, levelColors);
            doc.setFont("helvetica", "normal");
            doc.setTextColor(20, 20, 20);
          } else if (index === 0) {
            drawAnalysisCell(doc, String(cell), xPositions[index], y, widths[index], "positions", reportColors, levelColors);
          } else if (index === 5 + section.length) {
            drawAnalysisCell(doc, String(cell), xPositions[index], y, widths[index], "totalMarks", reportColors, levelColors);
          } else if (index === 6 + section.length) {
            drawAnalysisCell(doc, String(cell), xPositions[index], y, widths[index], "levels", reportColors, levelColors);
          } else {
            const value = String(cell || (index === 3 ? "—" : ""));
            if (index === 3) doc.setFont("helvetica", "bold");
            drawFittedCell(doc, value, xPositions[index], y, widths[index], [20, 20, 20]);
            if (index === 3) doc.setFont("helvetica", "normal");
          }
        });
      });
      if (!pageRows.length) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(90, 90, 90);
        doc.text("No learners are available for the selected class and period.", left + 2, tableTop + 12);
      }
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.5);
      doc.setTextColor(100, 100, 100);
      doc.text(`Rows ${pageIndex * rowsPerPage + 1}–${Math.min((pageIndex + 1) * rowsPerPage, options.rows.length)} of ${options.rows.length} · Subject level values follow the configured assessment-band scale.`, left, pageH - 8);
    });
  });

  if (options.analytics) drawMeritAnalyticsPages(doc, options.analytics, letterhead, pageW, pageH, left);
  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 100, 100);
    doc.text(`Page ${page} of ${pageCount}`, pageW - left, pageH - 4, { align: "right" });
  }
  doc.save(options.fileName);
}

function drawMeritAnalyticsPages(doc: import("jspdf").jsPDF, analytics: MeritPdfAnalytics, letterhead: (sectionNumber: number, sectionCount: number) => void, pageW: number, pageH: number, left: number) {
  doc.addPage();
  letterhead(1, 1);
  let y = 35;
  const heading = (text: string) => { if (y > pageH - 22) { doc.addPage(); letterhead(1, 1); y = 35; } doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(14, 42, 74); doc.text(text, left, y); y += 5; };
  const bars = (title: string, data: Array<{ label: string; value: number; text: string }>, max: number, color: [number, number, number]) => { heading(title); const labelW = 42; const barMax = pageW - left - 10 - labelW - 22; doc.setFont("helvetica", "normal"); doc.setFontSize(7); for (const item of data) { if (y > pageH - 12) { doc.addPage(); letterhead(1, 1); y = 35; } doc.text(item.label.slice(0, 24), left, y); doc.setDrawColor(225, 220, 208); doc.rect(left + labelW, y - 3.2, barMax, 3.8); doc.setFillColor(...color); doc.rect(left + labelW, y - 3.2, Math.max(0.3, Math.min(1, item.value / Math.max(max, 1)) * barMax), 3.8, "F"); doc.text(item.text, left + labelW + barMax + 2, y); y += 5.2; } y += 3; };
  heading("Class summary"); doc.setFontSize(8); analytics.summary.forEach((item, index) => { const x = left + (index % 4) * ((pageW - left - 5) / 4); const yy = y + Math.floor(index / 4) * 12; doc.setDrawColor(200, 195, 180); doc.rect(x, yy - 4, (pageW - left - 5) / 4 - 3, 10); doc.setFontSize(6.5); doc.setTextColor(110, 110, 110); doc.text(item.label.toUpperCase(), x + 2, yy); doc.setTextColor(20, 20, 20); doc.setFontSize(8.5); doc.setFont("helvetica", "bold"); doc.text(item.value.slice(0, 25), x + 2, yy + 4.5); doc.setFont("helvetica", "normal"); }); y += Math.ceil(analytics.summary.length / 4) * 12 + 4;
  bars("Subject means", analytics.subjectMeans.map((item) => ({ label: item.name, value: item.mean, text: item.mean ? item.mean.toFixed(1) : "—" })), 100, [29, 78, 137]);
  bars("Stream means", analytics.streamMeans.map((item) => ({ label: item.name, value: item.mean, text: item.mean ? item.mean.toFixed(1) : "—" })), 100, [31, 122, 77]);
  const total = Math.max(1, analytics.scoreBands.reduce((sum, item) => sum + item.count, 0)); bars("Score distribution", analytics.scoreBands.map((item) => ({ label: item.label, value: item.count, text: `${item.count} (${Math.round(item.count / total * 100)}%)` })), total, [180, 100, 20]);
  heading("Advanced learner analytics"); doc.setFontSize(7.5); for (const item of analytics.insights) { const detail = doc.splitTextToSize(item.detail, pageW - left - 90) as string[]; const needed = Math.max(5, detail.length * 3.8 + 1.5); if (y + needed > pageH - 10) { doc.addPage(); letterhead(1, 1); y = 35; } doc.setFont("helvetica", "bold"); doc.text(item.label, left, y); doc.text(item.value.slice(0, 30), left + 52, y); doc.setFont("helvetica", "normal"); doc.text(detail, left + 85, y); doc.setDrawColor(230, 226, 214); doc.line(left, y + needed - 3.2, pageW - 5, y + needed - 3.2); y += needed; }
  heading("Term trend"); doc.setFontSize(8); doc.text(doc.splitTextToSize(analytics.trend || "No term results available.", pageW - left - 5) as string[], left, y); y += 8; heading("Learners needing review"); doc.text(doc.splitTextToSize(analytics.review || "No learners currently fall below the intervention threshold.", pageW - left - 5) as string[], left, y);
}
