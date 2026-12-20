import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Gate } from "@/components/school/gate";
import { canActorAccess } from "@/lib/school/role-access";
import { btnGhost, errText, inputClass } from "@/components/school/gate";
import { logoDataUrl } from "@/lib/school/brand";
import { writeXlsxFromMatrix } from "@/lib/school/sheet";
import { downloadMeritListPdf, downloadSubjectLevelMeritListPdf } from "@/lib/school/pdf";
import { saveProfile, saveReportOptions } from "@/lib/school/api";
import { ANALYSIS_EXPORT_SETTINGS_KEY, DEFAULT_ANALYSIS_EXPORT_SETTINGS, normalizeAnalysisExportSettings, type AnalysisExportFormat, type AnalysisExportSettings } from "@/lib/school/analysis-export-settings";
import { PeriodBar, useSchoolPeriod } from "@/components/school/period-bar";
import { bandFor, buildBoards, decorate, fmt, meanOf, periodMarks, sortByPerformance, type Decorated, learnersForYear } from "@/lib/school/model";
import { DEFAULT_REPORT_CARD_COLORS, reportCardColors, reportLevelColor, reportLevelColorMap, type ReportCardColors } from "@/lib/school/report-card-presentation";

export function AnalysisView({ ws, flash, refresh: refreshWorkspace }: Gate) {
  const savedColors = reportCardColors(ws.profile);
  const levelCodes = [...new Set(ws.bands.map((band) => band.code.trim().toUpperCase()).filter(Boolean))];
  const [analysisColorDraft, setAnalysisColorDraft] = useState<ReportCardColors>(() => savedColors);
  const [analysisLevelColors, setAnalysisLevelColors] = useState<Record<string, string>>(() => reportLevelColorMap(ws.profile, levelCodes));
  const [analysisColoursSaved, setAnalysisColoursSaved] = useState(false);
  const colors = analysisColorDraft;
  const analysisProfile = { ...ws.profile, reportMarksColor: colors.marks, reportTotalMarksColor: colors.totalMarks, reportPointsColor: colors.points, reportLevelsColor: colors.levels, reportPositionColor: colors.positions, reportLevelColors: analysisLevelColors };
  const subjects = [...ws.subjects].sort((a, b) => a.sort - b.sort);
  const canDownload = canActorAccess(ws.roleAccess, ws.me.role, "analysis", "download");
  const canManageAnalysisColours = ws.me.role === "super_admin" || ws.me.isDeputy || (ws.me.role === "admin" && ws.me.privSettings);
  const allExams = [...ws.exams].sort((a, b) => a.sort - b.sort);
  const period = useSchoolPeriod(ws);
  const configuredAssessments = ws.termAssessments.filter((item) => item.yearId === period.yearId && item.termId === period.termId);
  const activeExamIds = configuredAssessments.length ? new Set(configuredAssessments.filter((item) => item.active).map((item) => item.examId)) : null;
  const exams = allExams.filter((exam) => !activeExamIds || activeExamIds.has(exam.id));
  const [gradeId, setGradeId] = useState(ws.grades[1]?.id ?? ws.grades[0]?.id ?? "");
  const [streamId, setStreamId] = useState("");
  const [mode, setMode] = useState(exams[0]?.id ?? "avg");
  const [learnerSearch, setLearnerSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState("all");
  const [learnerFocus, setLearnerFocus] = useState<"all" | "at-risk" | "high-achievers" | "unscored">("all");
  const [rankSort, setRankSort] = useState<"performance" | "name" | "roll">("performance");
  const [showAdmission, setShowAdmission] = useState(true);
  const [tableDensity, setTableDensity] = useState<"comfortable" | "compact">("comfortable");
  const [gradeAnalysisShowPosition, setGradeAnalysisShowPosition] = useState(ws.profile.gradeAnalysisShowPosition !== false);
  const [gradeAnalysisSettingSaved, setGradeAnalysisSettingSaved] = useState(false);
  const [exportTab, setExportTab] = useState<"selections" | "colours" | "grade-position" | "download" | "preview">("selections");
  const [exportSettingsDraft, setExportSettingsDraft] = useState<AnalysisExportSettings>(() => readAnalysisExportSettings());
  const [exportSettings, setExportSettings] = useState<AnalysisExportSettings>(() => readAnalysisExportSettings());
  const [exportSettingsSaved, setExportSettingsSaved] = useState(false);
  const grade = ws.grades.find((item) => item.id === gradeId);
  const yearLearners = useMemo(() => learnersForYear(ws, period.yearId), [ws, period.yearId]);
  const gradeIds = useMemo(() => new Set(yearLearners.filter((learner) => learner.gradeId === gradeId).map((learner) => learner.id)), [yearLearners, gradeId]);
  const learners = useMemo(() => yearLearners.filter((learner) => learner.gradeId === gradeId && (!streamId || learner.streamId === streamId)), [yearLearners, gradeId, streamId]);
  const marksForGrade = period.marks.filter((mark) => gradeIds.has(mark.learnerId) && (!mark.gradeId || mark.gradeId === gradeId));
  const decorated = useMemo(() => sortByPerformance(decorate(buildBoards(learners, marksForGrade, subjects, exams, ws.bands), ws.streams, exams)), [learners, marksForGrade, subjects, exams, ws.bands, ws.streams]);
  const gradeDecorated = useMemo(() => decorate(buildBoards(yearLearners.filter((learner) => learner.gradeId === gradeId), marksForGrade, subjects, exams, ws.bands), ws.streams, exams), [yearLearners, gradeId, marksForGrade, subjects, exams, ws.bands, ws.streams]);
  const gradeWiseRows = useMemo(() => {
    const rows = ws.grades.map((item) => {
      const group = yearLearners.filter((learner) => learner.gradeId === item.id);
      const ids = new Set(group.map((learner) => learner.id));
      const marks = period.marks.filter((mark) => ids.has(mark.learnerId) && (!mark.gradeId || mark.gradeId === item.id));
      const board = decorate(buildBoards(group, marks, subjects, exams, ws.bands), ws.streams, exams);
      const scores = board.map((row) => mode === "avg" ? row.avgMean : row.means[mode]).filter((value): value is number => value != null);
      const leaders = [...board].filter((row) => (mode === "avg" ? row.avgMean : row.means[mode]) != null).sort((a, b) => ((mode === "avg" ? b.avgMean : b.means[mode]) ?? -1) - ((mode === "avg" ? a.avgMean : a.means[mode]) ?? -1) || a.learner.fullName.localeCompare(b.learner.fullName));
      const entered = board.reduce((sum, row) => sum + row.cells.reduce((cellSum, cell) => cellSum + exams.filter((exam) => cell.byExam[exam.id] != null).length, 0), 0);
      const expected = group.length * subjects.length * exams.length;
      const passCount = scores.filter((score) => score >= 50).length;
      return { id: item.id, name: item.name, mean: meanOf(scores), learnerCount: group.length, coverage: expected ? Math.round(entered / expected * 100) : 0, passRate: scores.length ? Math.round(passCount / scores.length * 100) : null, highAchievers: scores.filter((score) => score >= 80).length, topLearner: leaders[0]?.learner.fullName ?? "—", topScore: leaders[0] ? (mode === "avg" ? leaders[0].avgMean : leaders[0].means[mode]) : null };
    });
    const ranked = [...rows].filter((row) => row.mean != null).sort((a, b) => (b.mean ?? -1) - (a.mean ?? -1) || a.name.localeCompare(b.name));
    return rows.map((row) => ({ ...row, position: row.mean == null ? null : (ranked.findIndex((item) => item.mean === row.mean) + 1), outOf: ranked.length }));
  }, [ws.grades, ws.streams, yearLearners, period.marks, subjects, exams, ws.bands, mode]);
  const bestGrade = gradeWiseRows.filter((row) => row.mean != null).sort((a, b) => (b.mean ?? -1) - (a.mean ?? -1))[0];
  const recordedGradeMeans = gradeWiseRows.map((row) => row.mean).filter((value): value is number => value != null);

  function valueOf(row: Decorated) {
    if (mode === "avg" || !exams.some((exam) => exam.id === mode)) return row.avgMean;
    return row.means[mode];
  }
  function totalOf(row: Decorated) {
    return mode === "avg" ? row.avgTotal : row.totals[mode];
  }
  const rankedAll = [...decorated].sort((a, b) => (valueOf(b) ?? -1) - (valueOf(a) ?? -1));
  const ranked = rankedAll.filter((row) => {
    const query = learnerSearch.trim().toLocaleLowerCase();
    const matchesSearch = !query || [row.learner.fullName, row.learner.admissionNumber ?? "", String(row.learner.roll)].some((value) => value.toLocaleLowerCase().includes(query));
    const matchesFocus = learnerFocus === "all" || (learnerFocus === "at-risk" && row.avgMean != null && row.avgMean < 50) || (learnerFocus === "high-achievers" && row.avgMean != null && row.avgMean >= 80) || (learnerFocus === "unscored" && row.avgMean == null);
    return matchesSearch && matchesFocus && (levelFilter === "all" || (row.level ?? "Unassigned") === levelFilter);
  }).sort((a, b) => rankSort === "name" ? a.learner.fullName.localeCompare(b.learner.fullName) : rankSort === "roll" ? a.learner.roll - b.learner.roll : (valueOf(b) ?? -1) - (valueOf(a) ?? -1));
  const rankOf = (row: Decorated) => {
    const score = valueOf(row);
    return score == null ? "—" : String(rankedAll.findIndex((item) => valueOf(item) === score) + 1);
  };
  const classMean = meanOf(ranked.map(valueOf));
  const subjectChart = subjects.map((subject) => {
    const scores = decorated.flatMap((row) => {
      const cell = row.cells.find((item) => item.subjectId === subject.id);
      const score = mode === "avg" ? cell?.avg : cell?.byExam[mode];
      return score == null ? [] : [score];
    });
    return { name: subject.shortName, mean: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : 0 };
  });
  const subjectDetailsBase = subjects.map((subject) => {
    const values = gradeDecorated.map((row) => { const cell = row.cells.find((item) => item.subjectId === subject.id); return mode === "avg" ? cell?.avg : cell?.byExam[mode]; }).filter((value): value is number => value != null);
    const leaders = gradeDecorated.map((row) => ({ row, value: mode === "avg" ? row.cells.find((cell) => cell.subjectId === subject.id)?.avg : row.cells.find((cell) => cell.subjectId === subject.id)?.byExam[mode] })).filter((item): item is { row: Decorated; value: number } => item.value != null).sort((a, b) => b.value - a.value || a.row.learner.fullName.localeCompare(b.row.learner.fullName));
    return { subject, total: values.reduce((sum, value) => sum + value, 0), mean: meanOf(values), top: leaders[0]?.row.learner.fullName ?? "—" };
  });
  const subjectDetailsRanked = [...subjectDetailsBase].filter((item) => item.mean != null).sort((a, b) => (b.mean ?? -1) - (a.mean ?? -1) || a.subject.sort - b.subject.sort);
  const subjectPosition = new Map(subjectDetailsRanked.map((item, index) => [item.subject.id, index + 1]));
  const subjectDetails = subjectDetailsBase.map((item) => ({ ...item, position: item.mean == null ? "—" : `${subjectPosition.get(item.subject.id) ?? "—"} of ${subjectDetailsRanked.length}` }));
  const streams = ws.streams.filter((stream) => stream.gradeId === gradeId);
  const streamCompare = streams.map((stream) => {
    const group = decorate(buildBoards(yearLearners.filter((learner) => learner.gradeId === gradeId && learner.streamId === stream.id), marksForGrade.filter((mark) => yearLearners.some((learner) => learner.id === mark.learnerId && learner.streamId === stream.id)), subjects, exams, ws.bands), ws.streams, exams);
    const mean = meanOf(group.map((row) => (mode === "avg" ? row.avgMean : row.means[mode])));
    const streamLeader = [...group].sort((a, b) => ((mode === "avg" ? b.avgMean : b.means[mode]) ?? -1) - ((mode === "avg" ? a.avgMean : a.means[mode]) ?? -1))[0];
    return { name: stream.name, mean: mean ?? 0, meanLabel: fmt(mean), learnerCount: group.length, topLearner: streamLeader?.learner.fullName ?? "—", assessmentMeans: exams.map((exam) => ({ name: exam.name, mean: meanOf(group.map((row) => row.means[exam.id])) })) };
  });
  const streamRank = new Map([...streamCompare].sort((a, b) => b.mean - a.mean || a.name.localeCompare(b.name)).map((stream, index) => [stream.name, index + 1]));
  const subjectPointChart = subjects.map((subject) => {
    const values = ranked.flatMap((row) => {
      const points = row.cells.find((cell) => cell.subjectId === subject.id)?.points;
      return points == null ? [] : [points];
    });
    return { name: subject.shortName, mean: values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : 0 };
  });
  const pointsStreamCompare = streams.map((stream) => {
    const group = ranked.filter((row) => row.learner.streamId === stream.id && row.totalPoints != null);
    const mean = meanOf(group.map((row) => row.totalPoints));
    const leader = [...group].sort((a, b) => (b.totalPoints ?? -1) - (a.totalPoints ?? -1))[0];
    return { name: stream.name, mean: mean ?? 0, meanLabel: fmt(mean, 0), learnerCount: group.length, topLearner: leader?.learner.fullName ?? "—" };
  });
  const pointsRanked = [...ranked].sort((a, b) => (b.totalPoints ?? -1) - (a.totalPoints ?? -1) || a.learner.fullName.localeCompare(b.learner.fullName));
  const pointsRankOf = (row: Decorated) => {
    if (row.totalPoints == null) return "—";
    return String(pointsRanked.findIndex((item) => item.totalPoints === row.totalPoints) + 1);
  };
  const classPointsMean = meanOf(pointsRanked.map((row) => row.totalPoints));
  const bestStream = [...streamCompare].sort((a, b) => b.mean - a.mean)[0];
  const girls = meanOf(ranked.filter((row) => row.learner.gender === "FEMALE").map(valueOf));
  const boys = meanOf(ranked.filter((row) => row.learner.gender === "MALE").map(valueOf));

  const meritTitle = `CLASS ANALYSIS / MERIT LIST — ${grade?.name ?? "Class"}${streamId ? ` · ${ws.streams.find((item) => item.id === streamId)?.name ?? ""}` : " · All streams"}`;
  const meritPeriod = `${ws.terms.find((item) => item.id === period.termId)?.name ?? ws.profile.termName} · ${ws.years.find((item) => item.id === period.yearId)?.name ?? ws.profile.academicYear}`;
  const [pdfWithAnalytics, setPdfWithAnalytics] = useState(true);
  const [includeGradeAnalysisInPdf, setIncludeGradeAnalysisInPdf] = useState(() => readGradeAnalysisPdfSetting());
  const [gradeAnalysisPdfSettingSaved, setGradeAnalysisPdfSettingSaved] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const exportRows = (exportSettings.includeUnmarked ? rankedAll : rankedAll.filter((row) => valueOf(row) != null));
  const exportFormatLabel = ({ "merit-pdf": "General Merit List · PDF", "points-pdf": "Points Merit List · PDF", "subject-levels-pdf": "Subject Levels · PDF", "merit-excel": "Merit List · Excel", "merit-csv": "Merit List · CSV" } as Record<AnalysisExportFormat, string>)[exportSettings.format];
  const exportSettingsDirty = JSON.stringify(exportSettingsDraft) !== JSON.stringify(exportSettings);

  function readAnalysisExportSettings(): AnalysisExportSettings {
    try {
      const saved = window.localStorage.getItem(ANALYSIS_EXPORT_SETTINGS_KEY);
      return saved ? normalizeAnalysisExportSettings(JSON.parse(saved)) : { ...DEFAULT_ANALYSIS_EXPORT_SETTINGS };
    } catch { return { ...DEFAULT_ANALYSIS_EXPORT_SETTINGS }; }
  }

  function readGradeAnalysisPdfSetting() {
    try { return window.localStorage.getItem("kiwanja-analysis-include-grade-analysis-pdf-v1") === "true"; }
    catch { return false; }
  }

  function applyAndSaveExportSettings() {
    setExportSettings(exportSettingsDraft);
    setExportSettingsSaved(true);
    try { window.localStorage.setItem(ANALYSIS_EXPORT_SETTINGS_KEY, JSON.stringify(exportSettingsDraft)); } catch { setExportSettingsSaved(false); }
    setExportTab("preview");
    flash("Analysis download settings applied and saved for this browser.");
  }

  function saveGradeAnalysisPdfSetting() {
    try {
      window.localStorage.setItem("kiwanja-analysis-include-grade-analysis-pdf-v1", String(includeGradeAnalysisInPdf));
      setGradeAnalysisPdfSettingSaved(true);
      flash("Grade analysis PDF setting saved for this browser.");
    } catch { setGradeAnalysisPdfSettingSaved(false); flash("Unable to save the grade analysis PDF setting.", true); }
  }

  async function downloadSelectedAnalysis() {
    if (exportSettings.format === "points-pdf") return downloadPointsPdf();
    if (exportSettings.format === "subject-levels-pdf") return downloadSubjectLevelsPdf();
    if (exportSettings.format === "merit-excel") return downloadExcel();
    if (exportSettings.format === "merit-csv") return download();
    return downloadPdf();
  }

  async function saveGradeAnalysisSettings() {
    try {
      await saveProfile({ data: { ...ws.profile, gradeAnalysisShowPosition } });
      setGradeAnalysisSettingSaved(true);
      flash("Grade analysis download setting saved.");
      await refreshWorkspace();
    } catch (error) { flash(errText(error), true); }
  }

  async function saveAnalysisColours() {
    if (!canManageAnalysisColours) return;
    try {
      await saveReportOptions({ data: {
        reportExamCount: ws.profile.reportExamCount || 1,
        showTeacherInitials: Boolean(ws.profile.showTeacherInitials),
        showMarkLevels: ws.profile.showMarkLevels !== false,
        showMarkPoints: Boolean(ws.profile.showMarkPoints),
        showSubjectTeacherInitials: Boolean(ws.profile.showSubjectTeacherInitials),
        showSubjectRank: Boolean(ws.profile.showSubjectRank),
        showSubjectSpotlight: Boolean(ws.profile.showSubjectSpotlight),
        showPreviousTerm: Boolean(ws.profile.showPreviousTerm),
        showAttendance: Boolean(ws.profile.showAttendance),
        showCustomRemarks: Boolean(ws.profile.showCustomRemarks),
        showStamp: ws.profile.showStamp !== false,
        stampPosition: ws.profile.stampPosition || "lower_middle",
        reportMarksColor: analysisColorDraft.marks,
        reportTotalMarksColor: analysisColorDraft.totalMarks,
        reportPointsColor: analysisColorDraft.points,
        reportLevelsColor: analysisColorDraft.levels,
        reportPositionColor: analysisColorDraft.positions,
        reportLevelColors: analysisLevelColors,
      } });
      setAnalysisColoursSaved(true);
      flash("Analysis colours saved for the whole school.");
      await refreshWorkspace();
    } catch (error) { flash(errText(error), true); }
  }

  function resetAnalysisColours() {
    setAnalysisColorDraft({ ...DEFAULT_REPORT_CARD_COLORS });
    setAnalysisLevelColors(reportLevelColorMap({}, levelCodes));
    setAnalysisColoursSaved(false);
  }

  function downloadGradeAnalysis() {
    const csvCell = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""').replaceAll("\r", " ").replaceAll("\n", " ")}"`;
    const includePosition = ws.profile.gradeAnalysisShowPosition !== false;
    const header = ["Grade", ...(includePosition ? ["Position"] : []), "Learners", "Mean", "Pass rate", "Marks coverage", "High achievers", "Top learner", "Top score"];
    const lines = gradeWiseRows.map((row) => [row.name, ...(includePosition ? [row.mean == null ? "—" : `${row.position} of ${row.outOf}`] : []), row.learnerCount, fmt(row.mean), row.passRate == null ? "—" : `${row.passRate}%`, `${row.coverage}%`, row.highAchievers, row.topLearner, fmt(row.topScore)].map(csvCell).join(","));
    const metadata = [["School", ws.profile.name], ["Report", "GRADE-WISE PERFORMANCE ANALYSIS"], ["Period", meritPeriod], ["Best grade", bestGrade ? `${bestGrade.name} (${bestGrade.position} of ${bestGrade.outOf})` : "—"]].map((row) => row.map(csvCell).join(","));
    const blob = new Blob(["\uFEFF" + [header.map(csvCell).join(","), ...lines, ...metadata].join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `grade-wise-analysis-${period.yearId}-${period.termId}.csv`; link.click(); URL.revokeObjectURL(link.href);
    flash("Grade-wise analysis downloaded.");
  }

  function downloadGradeAnalysisExcel() {
    const includePosition = ws.profile.gradeAnalysisShowPosition !== false;
    const rows = [[ws.profile.name.toUpperCase()], [`P.O. BOX ${ws.profile.poBox} · ${ws.profile.location}`], ["GRADE-WISE PERFORMANCE ANALYSIS"], [meritPeriod], [], ["Grade", ...(includePosition ? ["Position"] : []), "Learners", "Mean", "Pass rate", "Marks coverage", "High achievers", "Top learner", "Top score"], ...gradeWiseRows.map((row) => [row.name, ...(includePosition ? [row.mean == null ? "—" : `${row.position} of ${row.outOf}`] : []), row.learnerCount, fmt(row.mean), row.passRate == null ? "—" : `${row.passRate}%`, `${row.coverage}%`, row.highAchievers, row.topLearner, fmt(row.topScore)]), [], ["BEST PERFORMING GRADE", bestGrade ? `${bestGrade.name} · ${fmt(bestGrade.mean)} · ${bestGrade.position} of ${bestGrade.outOf}` : "—"]];
    const bytes = writeXlsxFromMatrix(rows, { sheetName: "Grade analysis", headerRow: 6, orientation: exportSettings.orientation, logo: ws.profile.logoData || "/logo.png" });
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const link = document.createElement("a"); link.href = url; link.download = `grade-wise-analysis-${period.yearId}-${period.termId}.xlsx`; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 0);
    flash("Grade-wise analysis Excel workbook downloaded.");
  }

  function download() {
    const header = ["Position", "Roll", "Admission Number", "Name", "Gender", "Stream", ...subjects.map((subject) => subject.shortName), "Mean", "Level"];
    const csvCell = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""').replaceAll("\r", " ").replaceAll("\n", " ")}"`;
    const lines = ranked.map((row) => {
      const stream = ws.streams.find((item) => item.id === row.learner.streamId)?.name ?? "";
      const scores = subjects.map((subject) => {
        const cell = row.cells.find((item) => item.subjectId === subject.id);
        const score = mode === "avg" ? cell?.avg : cell?.byExam[mode];
        return score == null ? "" : score.toFixed(2);
      });
      return [rankOf(row), row.learner.roll, row.learner.admissionNumber ?? "", row.learner.fullName, row.learner.gender, stream, ...scores, valueOf(row)?.toFixed(2) ?? "", row.level ?? ""].map(csvCell).join(",");
    });
    // Keep the learner table rectangular: the header is first and each learner is one complete CSV row.
    const metadata = [["School", ws.profile.name], ["Report", meritTitle], ["Period", meritPeriod]].map((row) => row.map(csvCell).join(","));
    const streamLines = ["", ["STREAM PERFORMANCE SUMMARY", "", "", ""].map(csvCell).join(","), ["Stream", "Learners", "Mean", "Top learner"].map(csvCell).join(","), ...streamCompare.map((item) => [item.name, item.learnerCount, item.meanLabel, item.topLearner].map(csvCell).join(","))];
    const blob = new Blob(["\uFEFF" + [header.map(csvCell).join(","), ...lines, ...metadata, ...streamLines].join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${grade?.name ?? "class"}-${mode}-merit.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    flash("Analysis merit list downloaded successfully with one learner per row.");
  }

  const termBook = ws.terms.map((term) => {
    const marks = periodMarks(ws.marks, period.yearId, term.id).filter((mark) => gradeIds.has(mark.learnerId) && (!mark.gradeId || mark.gradeId === gradeId));
    const mean = meanOf(buildBoards(learners, marks, subjects, exams, ws.bands).map((row) => row.avgMean));
    return { term, mean };
  });
  const streamTermTrends = streams.map((stream) => {
    const termMeans = ws.terms.map((term) => {
      const termLearners = yearLearners.filter((learner) => learner.gradeId === gradeId && learner.streamId === stream.id);
      const termMarks = periodMarks(ws.marks, period.yearId, term.id).filter((mark) => termLearners.some((learner) => learner.id === mark.learnerId));
      const termRows = decorate(buildBoards(termLearners, termMarks, subjects, exams, ws.bands), ws.streams, exams);
      return { name: term.name, mean: meanOf(termRows.map((row) => row.avgMean)) };
    });
    return { name: stream.name, termMeans };
  });
  const possibleMarks = ranked.length * subjects.length * exams.length;
  const enteredMarks = ranked.reduce((sum, row) => sum + row.cells.reduce((cellSum, cell) => cellSum + exams.filter((exam) => cell.byExam[exam.id] != null).length, 0), 0);
  const coverage = possibleMarks ? Math.round((enteredMarks / possibleMarks) * 100) : 0;
  const atRisk = ranked.filter((row) => row.avgMean != null && row.avgMean < 50);
  const unscored = ranked.filter((row) => row.avgMean == null);
  const highAchievers = ranked.filter((row) => row.avgMean != null && row.avgMean >= 80);
  const subjectRanked = [...subjectChart].sort((a, b) => b.mean - a.mean);
  const strongestSubject = subjectRanked[0];
  const supportSubject = subjectRanked.filter((item) => item.mean > 0).at(-1);
  const scoreValues = ranked.map((row) => row.avgMean).filter((value): value is number => value != null);
  const scoreSpread = scoreValues.length ? Math.max(...scoreValues) - Math.min(...scoreValues) : 0;
  const sortedScores = [...scoreValues].sort((a, b) => a - b);
  const medianScore = sortedScores.length ? (sortedScores.length % 2 ? sortedScores[Math.floor(sortedScores.length / 2)] : (sortedScores[sortedScores.length / 2 - 1] + sortedScores[sortedScores.length / 2]) / 2) : null;
  const passCount = scoreValues.filter((score) => score >= 50).length;
  const passRate = scoreValues.length ? Math.round((passCount / scoreValues.length) * 100) : null;
  const subjectCoverage = subjects.length && ranked.length ? Math.round((ranked.reduce((sum, row) => sum + row.cells.filter((cell) => cell.avg != null).length, 0) / (subjects.length * ranked.length)) * 100) : 0;
  const subjectMeansAvailable = subjectChart.filter((item) => item.mean > 0);
  const subjectMeanSpread = subjectMeansAvailable.length > 1 ? Math.max(...subjectMeansAvailable.map((item) => item.mean)) - Math.min(...subjectMeansAvailable.map((item) => item.mean)) : 0;
  const learnersBelowClassMean = classMean == null ? 0 : scoreValues.filter((score) => score < classMean).length;
  const examMeans = exams.map((exam) => ({ name: exam.name, mean: meanOf(ranked.map((row) => row.means[exam.id])) }));
  const bestExam = [...examMeans].filter((item) => item.mean != null).sort((a, b) => (b.mean ?? 0) - (a.mean ?? 0))[0];
  const catDelta = examMeans.length > 1 && examMeans[0].mean != null && examMeans[1].mean != null ? examMeans[1].mean - examMeans[0].mean : null;
  const streamGap = streamCompare.length > 1 ? Math.max(...streamCompare.map((row) => row.mean)) - Math.min(...streamCompare.map((row) => row.mean)) : 0;
  const scoreBands = [
    { label: "Below 40", count: ranked.filter((row) => row.avgMean != null && row.avgMean < 40).length },
    { label: "40–59", count: ranked.filter((row) => row.avgMean != null && row.avgMean >= 40 && row.avgMean < 60).length },
    { label: "60–79", count: ranked.filter((row) => row.avgMean != null && row.avgMean >= 60 && row.avgMean < 80).length },
    { label: "80+", count: highAchievers.length },
  ];
  const trend = termBook.map((item) => `${item.term.name}: ${fmt(item.mean)}`).join(" · ");
  const bestRows = (items: Decorated[]) => {
    const valid = items.map((row) => ({ row, score: valueOf(row) })).filter((item): item is { row: Decorated; score: number } => item.score != null);
    const topScore = valid.length ? Math.max(...valid.map((item) => item.score)) : null;
    return topScore == null ? [] : valid.filter((item) => item.score === topScore).map((item) => item.row);
  };
  const bestBoyNorth = bestRows(ranked.filter((row) => row.learner.gender === "MALE" && /north/i.test(ws.streams.find((stream) => stream.id === row.learner.streamId)?.name ?? "")));
  const bestBoySouth = bestRows(ranked.filter((row) => row.learner.gender === "MALE" && /south/i.test(ws.streams.find((stream) => stream.id === row.learner.streamId)?.name ?? "")));
  const bestGirlNorth = bestRows(ranked.filter((row) => row.learner.gender === "FEMALE" && /north/i.test(ws.streams.find((stream) => stream.id === row.learner.streamId)?.name ?? "")));
  const bestGirlSouth = bestRows(ranked.filter((row) => row.learner.gender === "FEMALE" && /south/i.test(ws.streams.find((stream) => stream.id === row.learner.streamId)?.name ?? "")));
  const bestBoysOverall = bestRows(ranked.filter((row) => row.learner.gender === "MALE"));
  const bestGirlsOverall = bestRows(ranked.filter((row) => row.learner.gender === "FEMALE"));
  const bestOverall = bestRows(ranked);
  const bestBySubject = subjects.map((subject) => {
    const candidates = ranked.map((row) => ({ row, score: mode === "avg" ? row.cells.find((cell) => cell.subjectId === subject.id)?.avg ?? null : row.cells.find((cell) => cell.subjectId === subject.id)?.byExam[mode] ?? null })).filter((item): item is { row: Decorated; score: number } => item.score != null);
    const high = candidates.length ? Math.max(...candidates.map((item) => item.score)) : null;
    return { subject, rows: high == null ? [] : candidates.filter((item) => item.score === high).map((item) => item.row), score: high, position: high == null ? null : subjectPosition.get(subject.id) ?? null, outOf: subjectDetailsRanked.length };
  });
  const names = (rows: Decorated[]) => rows.map((row) => row.learner.fullName).join(", ") || "—";
  const gradeAnalysisPdfRows = gradeWiseRows.map((row) => ({ label: `${row.name} position`, value: row.mean == null ? "—" : `${row.position} of ${row.outOf}`, detail: `${row.learnerCount} learners · mean ${fmt(row.mean)} · pass rate ${row.passRate == null ? "—" : `${row.passRate}%`}` }));

  async function downloadPdf() {
    setPdfBusy(true);
    try {
      const modeName = mode === "avg" ? "average" : exams.find((exam) => exam.id === mode)?.name ?? mode;
      await downloadMeritListPdf({
        fileName: `${grade?.name ?? "class"}-${modeName}-merit-list.pdf`.replace(/[^a-zA-Z0-9._-]+/g, "_"),
        profile: analysisProfile,
        logo: await logoDataUrl(ws.profile.logoData),
        title: `${meritTitle} (${modeName})`,
        periodLabel: meritPeriod,
        orientation: exportSettings.orientation,
        subjects,
        rows: ranked.map((row) => ({
          position: rankOf(row),
          roll: row.learner.roll,
          admission: row.learner.admissionNumber ?? "",
          name: row.learner.fullName,
          stream: ws.streams.find((item) => item.id === row.learner.streamId)?.name ?? "",
          scores: subjects.map((subject) => {
            const cell = row.cells.find((item) => item.subjectId === subject.id);
            const score = mode === "avg" ? cell?.avg : cell?.byExam[mode];
            return score == null ? "—" : mode === "avg" ? score.toFixed(0) : String(score);
          }),
          mean: fmt(valueOf(row)),
          level: row.level ?? "—",
        })),
        streamSummary: streamCompare.map((item) => ({ name: item.name, meanLabel: item.meanLabel, learnerCount: item.learnerCount, topLearner: item.topLearner })),
        analytics: pdfWithAnalytics || exportSettings.includeAnalytics || includeGradeAnalysisInPdf
          ? {
              summary: [
                { label: "Class mean", value: fmt(classMean) },
                { label: "Top learner", value: names(bestOverall) },
                { label: "Best boy — North", value: names(bestBoyNorth) },
                { label: "Best boy — South", value: names(bestBoySouth) },
                { label: "Best boy overall", value: names(bestBoysOverall) },
                { label: "Best girl — North", value: names(bestGirlNorth) },
                { label: "Best girl — South", value: names(bestGirlSouth) },
                { label: "Best girl overall", value: names(bestGirlsOverall) },
                { label: "Best student overall", value: names(bestOverall) },
                { label: "Top stream", value: bestStream?.name ?? "—" },
                { label: "Girls / boys", value: `${fmt(girls)} / ${fmt(boys)}` },
                ...(includeGradeAnalysisInPdf ? gradeAnalysisPdfRows.map(({ label, value }) => ({ label, value })) : []),
              ],
              subjectMeans: subjectChart,
              streamMeans: streamCompare,
              scoreBands,
              insights: [
                { label: "Marks coverage", value: `${coverage}%`, detail: `${enteredMarks} of ${possibleMarks} expected score cells entered` },
                { label: "Learners at risk", value: String(atRisk.length), detail: "Mean below 50; review support needs" },
                { label: "High achievers", value: String(highAchievers.length), detail: "Mean of 80 or above" },
                { label: "No recorded marks", value: String(unscored.length), detail: "No scored subjects in this period" },
                { label: "Strongest subject", value: strongestSubject?.name ?? "—", detail: strongestSubject ? `Mean ${fmt(strongestSubject.mean)}` : "No scores yet" },
                { label: "Priority subject", value: supportSubject?.name ?? "—", detail: supportSubject ? `Mean ${fmt(supportSubject.mean)}; consider intervention` : "No scores yet" },
                { label: "Score spread", value: fmt(scoreSpread), detail: "Difference between highest and lowest learner mean" },
                { label: "Stream performance gap", value: fmt(streamGap), detail: "Difference between highest and lowest stream means" },
                { label: "CAT improvement", value: catDelta == null ? "—" : `${catDelta > 0 ? "+" : ""}${fmt(catDelta)}`, detail: examMeans.length > 1 ? `${examMeans[0].name} compared with ${examMeans[1].name}` : "Add another CAT to compare" },
                { label: "Female / male mean", value: `${fmt(girls)} / ${fmt(boys)}`, detail: girls != null && boys != null ? `Difference ${fmt(girls - boys)}` : "Not enough gender-separated scores" },
                { label: "Best boy North", value: names(bestBoyNorth), detail: "Tied leaders are all included" },
                { label: "Best boy South", value: names(bestBoySouth), detail: "Tied leaders are all included" },
                { label: "Best boy overall", value: names(bestBoysOverall), detail: "Tied leaders are all included" },
                { label: "Best girl North", value: names(bestGirlNorth), detail: "Tied leaders are all included" },
                { label: "Best girl South", value: names(bestGirlSouth), detail: "Tied leaders are all included" },
                { label: "Best girl overall", value: names(bestGirlsOverall), detail: "Tied leaders are all included" },
                { label: "Best student overall", value: names(bestOverall), detail: "Tied leaders are all included" },
                ...bestBySubject.map((item) => ({ label: `Best ${item.subject.name}`, value: names(item.rows), detail: item.score == null ? "No recorded subject scores" : `Score ${fmt(item.score)}; all ties included` })),
                { label: "Class average", value: fmt(classMean), detail: `${ranked.length} learners in current filter` },
                ...(includeGradeAnalysisInPdf ? gradeAnalysisPdfRows : []),
              ],
              trend,
              review: atRisk.slice(0, 12).map((row) => `${row.learner.fullName} (${fmt(row.avgMean)})`).join(" · "),
            }
          : null,
      });
      flash("Merit list PDF downloaded.");
    } catch (error) {
      flash(errText(error), true);
    } finally {
      setPdfBusy(false);
    }
  }

  async function downloadPointsPdf() {
    if (!grade) return;
    setPdfBusy(true);
    try {
      const pointRows = pointsRanked.map((row) => ({
        position: pointsRankOf(row),
        roll: row.learner.roll,
        admission: row.learner.admissionNumber ?? "",
        name: row.learner.fullName,
        stream: ws.streams.find((item) => item.id === row.learner.streamId)?.name ?? "",
        scores: subjects.map((subject) => {
          const cell = row.cells.find((item) => item.subjectId === subject.id);
          const score = mode === "avg" ? cell?.avg : cell?.byExam[mode];
          return `${score == null ? "—" : Number(score.toFixed(0))} (${cell?.level ?? "—"} · ${cell?.points ?? "—"} pts)`;
        }),
        mean: row.totalPoints == null ? "—" : String(row.totalPoints),
        level: `${row.level ?? "—"} · ${row.levelPoints ?? "—"} pts`,
      }));
      await downloadMeritListPdf({
        fileName: `${grade.name}-${mode}-points-merit-list.pdf`.replace(/[^a-zA-Z0-9._-]+/g, "_"),
        profile: analysisProfile,
        logo: await logoDataUrl(ws.profile.logoData),
        title: `POINTS-BASED MERIT LIST — ${grade.name}${streamId ? ` · ${ws.streams.find((item) => item.id === streamId)?.name ?? ""}` : " · All streams"}`,
        periodLabel: `${meritPeriod} · Rank by total subject points; level points shown`,
        orientation: exportSettings.orientation,
        subjects,
        rows: pointRows,
        streamSummary: pointsStreamCompare,
        meanHeader: "TOTAL POINTS",
        levelHeader: "LEVEL / PTS",
        analytics: pdfWithAnalytics || exportSettings.includeAnalytics || includeGradeAnalysisInPdf ? {
          summary: [
            { label: "Average total points", value: classPointsMean == null ? "—" : fmt(classPointsMean, 0) },
            { label: "Top learner", value: names(pointsRanked.length ? [pointsRanked[0]] : []) },
            { label: "Highest points", value: pointsRanked[0]?.totalPoints == null ? "—" : String(pointsRanked[0].totalPoints) },
            { label: "Learners ranked", value: String(pointsRanked.length) },
            { label: "Top stream", value: [...pointsStreamCompare].sort((a, b) => b.mean - a.mean)[0]?.name ?? "—" },
            { label: "Score graph", value: "Included" },
            ...(includeGradeAnalysisInPdf ? gradeAnalysisPdfRows.map(({ label, value }) => ({ label, value })) : []),
          ],
          subjectMeans: subjectChart,
          streamMeans: pointsStreamCompare,
          scoreBands,
          insights: [
            { label: "Average total points", value: classPointsMean == null ? "—" : fmt(classPointsMean, 0), detail: "Total of the points awarded for each recorded subject level" },
            { label: "Top learner", value: names(pointsRanked.length ? [pointsRanked[0]] : []), detail: "Highest total subject points; ties remain visible in the merit table" },
            { label: "Highest level points", value: pointsRanked[0]?.levelPoints == null ? "—" : String(pointsRanked[0].levelPoints), detail: "Overall band points for the learner" },
            { label: "Learners without points", value: String(pointsRanked.filter((row) => row.totalPoints == null).length), detail: "No recorded subject levels available for points ranking" },
            { label: "Points range", value: pointsRanked.length ? `${pointsRanked.at(-1)?.totalPoints ?? "—"}–${pointsRanked[0]?.totalPoints ?? "—"}` : "—", detail: "Lowest to highest total points" },
            { label: "Marks coverage", value: `${coverage}%`, detail: `${enteredMarks} of ${possibleMarks} expected score cells entered` },
            { label: "Strongest subject", value: strongestSubject?.name ?? "—", detail: strongestSubject ? `Score mean ${fmt(strongestSubject.mean)}` : "No scores yet" },
            { label: "Top stream", value: [...pointsStreamCompare].sort((a, b) => b.mean - a.mean)[0]?.name ?? "—", detail: "Stream with the highest average total points" },
            ...(includeGradeAnalysisInPdf ? gradeAnalysisPdfRows : []),
          ],
          trend,
          review: pointsRanked.filter((row) => row.totalPoints == null).slice(0, 12).map((row) => `${row.learner.fullName} (no points)`).join(" · "),
        } : null,
      });
      flash("Points-based merit list PDF downloaded with levels, total points, graphs, and advanced analytics.");
    } catch (error) {
      flash(errText(error), true);
    } finally {
      setPdfBusy(false);
    }
  }

  async function downloadExcel() {
    const quoteRows = [
      [ws.profile.name.toUpperCase()],
      [`P.O. BOX ${ws.profile.poBox} · ${ws.profile.location}`],
      [`VISION: ${ws.profile.vision}`],
      [`MISSION: ${ws.profile.mission}`],
      [`MOTTO: ${ws.profile.motto}`],
      [meritTitle],
      [meritPeriod],
      [],
      ["Position", "Roll", "Admission Number", "Name", "Gender", "Stream", ...subjects.map((subject) => subject.shortName), "Mean", "Level"],
      ...ranked.map((row) => {
        const stream = ws.streams.find((item) => item.id === row.learner.streamId)?.name ?? "";
        const scores = subjects.map((subject) => {
          const cell = row.cells.find((item) => item.subjectId === subject.id);
          const score = mode === "avg" ? cell?.avg : cell?.byExam[mode];
          return score == null ? "" : Number(score.toFixed(2));
        });
        return [rankOf(row), row.learner.roll, row.learner.admissionNumber ?? "", row.learner.fullName, row.learner.gender, stream, ...scores, valueOf(row) == null ? "" : Number(valueOf(row)!.toFixed(2)), row.level ?? ""];
      }),
      [],
      ["STREAM PERFORMANCE SUMMARY"],
      ["Stream", "Learners", "Mean", "Top learner"],
      ...streamCompare.map((item) => [item.name, item.learnerCount, item.meanLabel, item.topLearner]),
    ];
    const bytes = writeXlsxFromMatrix(quoteRows, { sheetName: "Merit list", headerRow: 9, orientation: exportSettings.orientation, logo: ws.profile.logoData || "/logo.png" });
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const link = document.createElement("a"); link.href = url; link.download = `${grade?.name ?? "class"}-${mode}-merit-list.xlsx`.replace(/[^a-zA-Z0-9._-]+/g, "_"); link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 0);
    flash("Merit list Excel workbook downloaded with school letterhead, logo, headers, learners, and stream summary.");
  }
  async function downloadSubjectLevelsPdf() {
    if (!grade) return;
    setPdfBusy(true);
    try {
      const modeName = mode === "avg" ? "average" : exams.find((exam) => exam.id === mode)?.name ?? mode;
      await downloadSubjectLevelMeritListPdf({
        fileName: `${grade.name}-${modeName}-subject-level-merit-list.pdf`.replace(/[^a-zA-Z0-9._-]+/g, "_"),
        profile: analysisProfile,
        logo: await logoDataUrl(ws.profile.logoData),
        title: `SUBJECT LEVEL MERIT LIST — ${grade.name}${streamId ? ` · ${ws.streams.find((item) => item.id === streamId)?.name ?? ""}` : " · All streams"}`,
        periodLabel: `${meritPeriod} · Overall merit ranked, subject levels averaged across the active assessments`,
        orientation: exportSettings.orientation,
        analytics: pdfWithAnalytics || exportSettings.includeAnalytics || includeGradeAnalysisInPdf ? {
          summary: [
            { label: "Class mean", value: fmt(classMean) },
            { label: "Top learner", value: names(bestOverall) },
            { label: "Top stream", value: bestStream?.name ?? "—" },
            { label: "Girls / boys", value: `${fmt(girls)} / ${fmt(boys)}` },
            { label: "Pass rate", value: passRate == null ? "—" : `${passRate}%` },
            { label: "Marks coverage", value: `${coverage}%` },
            ...(includeGradeAnalysisInPdf ? gradeAnalysisPdfRows.map(({ label, value }) => ({ label, value })) : []),
          ],
          subjectMeans: subjectChart,
          streamMeans: streamCompare,
          scoreBands,
          insights: [
            { label: "Learners at risk", value: String(atRisk.length), detail: "Mean below 50; review support needs" },
            { label: "High achievers", value: String(highAchievers.length), detail: "Mean of 80 or above" },
            { label: "Strongest subject", value: strongestSubject?.name ?? "—", detail: strongestSubject ? `Mean ${fmt(strongestSubject.mean)}` : "No scores yet" },
            { label: "Priority subject", value: supportSubject?.name ?? "—", detail: supportSubject ? `Mean ${fmt(supportSubject.mean)}` : "No scores yet" },
            { label: "Median learner score", value: fmt(medianScore), detail: "Middle score after ordering learner averages" },
            { label: "Below class mean", value: String(learnersBelowClassMean), detail: "Learners below the selected class mean" },
            ...bestBySubject.map((item) => ({ label: `Best ${item.subject.name}`, value: names(item.rows), detail: item.score == null ? "No recorded subject scores" : `Score ${fmt(item.score)}` })),
            ...(includeGradeAnalysisInPdf ? gradeAnalysisPdfRows : []),
          ],
          trend,
          review: atRisk.slice(0, 12).map((row) => `${row.learner.fullName} (${fmt(row.avgMean)})`).join(" · "),
        } : null,
        subjects: subjects.map(({ id, shortName, name }) => ({ id, shortName, name })),
        rows: ranked.map((row) => ({
          position: rankOf(row),
          roll: row.learner.roll,
          admission: row.learner.admissionNumber ?? "",
          name: row.learner.fullName,
          stream: ws.streams.find((item) => item.id === row.learner.streamId)?.name ?? "",
          subjectScores: subjects.map((subject) => { const cell = row.cells.find((item) => item.subjectId === subject.id); const score = mode === "avg" ? cell?.avg : cell?.byExam[mode]; const level = score == null ? null : bandFor(score, ws.bands)?.code ?? null; return `${score == null ? "—" : Number.isInteger(score) ? score : Number(score.toFixed(2))} (${level ?? "—"})`; }),
          mean: fmt(valueOf(row)),
          level: row.level ?? "—",
        })),
      });
      flash("Subject-level merit list downloaded with marks and levels in the same merit-list format.");
    } catch (error) {
      flash(errText(error), true);
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div className="analysis-print-area space-y-5">
      <header className="analysis-school-header hidden grid-cols-[3.5rem_1fr_3.5rem] items-center gap-2 border-b-2 border-amber-500 pb-2 text-slate-900">
        <img src={ws.profile.logoData || "/logo.png"} alt="School logo" className="h-12 w-12 object-contain" />
        <div className="text-center">
          <h1 className="text-lg font-bold uppercase">{ws.profile.name}</h1>
          <p className="text-xs">P.O. BOX {ws.profile.poBox} · {ws.profile.location}</p>
          <p className="mt-1 text-xs"><strong>VISION:</strong> {ws.profile.vision}</p>
          <p className="text-xs"><strong>MISSION:</strong> {ws.profile.mission}</p>
          <p className="mt-1 text-xs font-semibold"><strong>MOTTO:</strong> {ws.profile.motto}</p>
          <p className="mt-1 text-xs font-bold">CLASS ANALYSIS / MERIT LIST — {grade?.name ?? "Class"}{streamId ? ` · ${ws.streams.find((item) => item.id === streamId)?.name ?? ""}` : " · All streams"}</p>
          <p className="text-xs">{ws.terms.find((item) => item.id === period.termId)?.name ?? ws.profile.termName} · {ws.years.find((item) => item.id === period.yearId)?.name ?? ws.profile.academicYear}</p>
        </div>
        <img src={ws.profile.logoData || "/logo.png"} alt="School logo" className="h-12 w-12 object-contain" />
      </header>
      <header className="no-print flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-navy">Analysis</h1>
          <p className="text-sm text-muted">Merit order for one year and term. Compare CAT 1, CAT 2, or the average, and see the other terms beside it.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pdfWithAnalytics} onChange={(event) => setPdfWithAnalytics(event.target.checked)} />Include graphs and advanced analytics in PDF</label>{canDownload ? <><button className={btnGhost} type="button" onClick={download}>Download merit list (CSV)</button><button className={btnGhost} type="button" onClick={downloadGradeAnalysis}>Download grade analysis (CSV)</button><button className={btnGhost} type="button" onClick={downloadGradeAnalysisExcel}>Download grade analysis (Excel)</button><button className={btnGhost} type="button" onClick={() => void downloadExcel()}>Download merit list (Excel)</button><button className={btnGhost} type="button" disabled={pdfBusy} onClick={downloadPdf}>{pdfBusy ? "Preparing PDF…" : "Download merit list (PDF)"}</button><button className={btnGhost} type="button" disabled={pdfBusy || !ranked.length} onClick={downloadPointsPdf}>{pdfBusy ? "Preparing PDF…" : "Download points merit list (PDF)"}</button><button className={btnGhost} type="button" disabled={pdfBusy || !ranked.length} onClick={downloadSubjectLevelsPdf}>{pdfBusy ? "Preparing PDF…" : "Download subject levels (landscape PDF)"}</button></> : null}<button className={btnGhost} type="button" onClick={() => { flash("Print dialog opened for the class analysis."); window.print(); }}>Print analysis</button></div>
      </header>
      {canDownload ? <div className="no-print -mt-3 flex flex-wrap items-center gap-2 rounded-md border border-cyan-200 bg-cyan-50 px-3 py-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeGradeAnalysisInPdf} onChange={(event) => { setIncludeGradeAnalysisInPdf(event.target.checked); setGradeAnalysisPdfSettingSaved(false); }} />Include grade analysis in downloads</label><button className={btnGhost} type="button" onClick={saveGradeAnalysisPdfSetting}>Save grade analysis setting</button>{gradeAnalysisPdfSettingSaved ? <span role="status" className="text-xs text-good">Saved.</span> : null}</div> : null}
      {canDownload ? <section className="no-print rounded-md border border-line bg-card p-4 space-y-4">
        <div><h2 className="font-serif text-xl text-navy">Analysis downloads</h2><p className="text-sm text-muted">Choose a report, save your settings, then preview the learner rows and analytics before downloading.</p></div>
        <div role="tablist" aria-label="Analysis download setup" className="flex flex-wrap gap-2 border-b border-line">
          <button type="button" role="tab" aria-selected={exportTab === "selections"} className={`rounded-t-md border-b-2 px-3 py-2 text-sm font-semibold ${exportTab === "selections" ? "border-indigo-700 bg-indigo-50 text-indigo-900" : "border-transparent text-indigo-700 hover:bg-indigo-50"}`} onClick={() => setExportTab("selections")}>Selections</button>
          <button type="button" role="tab" aria-selected={exportTab === "colours"} className={`rounded-t-md border-b-2 px-3 py-2 text-sm font-semibold ${exportTab === "colours" ? "border-fuchsia-700 bg-fuchsia-50 text-fuchsia-900" : "border-transparent text-fuchsia-700 hover:bg-fuchsia-50"}`} onClick={() => setExportTab("colours")}>Colour settings</button>
          <button type="button" role="tab" aria-selected={exportTab === "grade-position"} className={`rounded-t-md border-b-2 px-3 py-2 text-sm font-semibold ${exportTab === "grade-position" ? "border-cyan-700 bg-cyan-50 text-cyan-900" : "border-transparent text-cyan-700 hover:bg-cyan-50"}`} onClick={() => setExportTab("grade-position")}>Grade position</button>
          <button type="button" role="tab" aria-selected={exportTab === "download"} className={`rounded-t-md border-b-2 px-3 py-2 text-sm font-semibold ${exportTab === "download" ? "border-emerald-700 bg-emerald-50 text-emerald-900" : "border-transparent text-emerald-800 hover:bg-emerald-50"}`} onClick={() => setExportTab("download")}>Download Merit List</button>
          <button type="button" role="tab" aria-selected={exportTab === "preview"} className={`rounded-t-md border-b-2 px-3 py-2 text-sm font-semibold ${exportTab === "preview" ? "border-amber-600 bg-amber-50 text-amber-900" : "border-transparent text-amber-800 hover:bg-amber-50"}`} onClick={() => setExportTab("preview")}>Preview & analytics ({exportRows.length})</button>
        </div>
        {exportTab === "selections" ? <div role="tabpanel" className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-semibold text-muted">Report type<select className={inputClass + " mt-1 block w-full"} value={exportSettingsDraft.format} onChange={(event) => { setExportSettingsDraft((current) => ({ ...current, format: event.target.value as AnalysisExportFormat })); setExportSettingsSaved(false); }}><option value="merit-pdf">General Merit List · PDF</option><option value="points-pdf">Points Merit List · PDF</option><option value="subject-levels-pdf">Subject Levels · PDF</option><option value="merit-excel">Merit List · Excel</option><option value="merit-csv">Merit List · CSV</option></select></label>
            <label className="text-xs font-semibold text-muted">Page layout<select className={inputClass + " mt-1 block w-full"} value={exportSettingsDraft.orientation} onChange={(event) => { setExportSettingsDraft((current) => ({ ...current, orientation: event.target.value as AnalysisExportSettings["orientation"] })); setExportSettingsSaved(false); }}><option value="landscape">Landscape</option><option value="portrait">Portrait</option></select></label>
            <label className="flex items-center gap-2 rounded-md border border-line bg-paper px-3 py-2 text-sm"><input type="checkbox" checked={exportSettingsDraft.includeUnmarked} onChange={(event) => { setExportSettingsDraft((current) => ({ ...current, includeUnmarked: event.target.checked })); setExportSettingsSaved(false); }} />Include learners with no marks</label>
            <label className="flex items-center gap-2 rounded-md border border-line bg-paper px-3 py-2 text-sm"><input type="checkbox" checked={exportSettingsDraft.includeAnalytics} onChange={(event) => { setExportSettingsDraft((current) => ({ ...current, includeAnalytics: event.target.checked })); setExportSettingsSaved(false); }} />Include graphs and analytics in PDF</label>
          </div>
          <p className="text-xs text-muted">The preview always reflects the selected class, stream, term and assessment above. The analytics option controls PDF content; the on-screen preview remains available before downloading.</p>
          <button type="button" className="rounded-md border border-navy bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800" onClick={applyAndSaveExportSettings}>Apply & save settings</button>{exportSettingsSaved ? <span role="status" className="ml-3 text-sm text-emerald-700">Applied and saved for this browser.</span> : null}
        </div> : exportTab === "colours" ? <div role="tabpanel" className="space-y-4">
          <div><h3 className="font-serif text-xl text-navy">Analysis colour dashboard</h3><p className="text-sm text-muted">Choose a separate colour for marks, points, levels, totals and positions. These colours are used in the live Analysis tables and downloaded reports.</p></div>
          {!canManageAnalysisColours ? <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Only the Super Admin, Deputy Super Admin, or an Admin with Settings permission can save school-wide colour changes. You can still preview the current palette.</p> : null}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{([['marks', 'Marks'], ['totalMarks', 'Total marks'], ['points', 'Points'], ['levels', 'Levels'], ['positions', 'Positions']] as const).map(([key, label]) => <ColorField key={key} label={label} value={analysisColorDraft[key]} onChange={(value) => { setAnalysisColorDraft((current) => ({ ...current, [key]: value })); setAnalysisColoursSaved(false); }} />)}</div>
          <div><p className="text-sm font-semibold text-navy">Individual grading-level colours</p><p className="text-xs text-muted">Each level can have its own colour, so ME1, ME2, AE1 and other bands remain easy to scan.</p><div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{levelCodes.map((code) => <ColorField key={code} label={code} value={analysisLevelColors[code] || analysisColorDraft.levels} onChange={(value) => { setAnalysisLevelColors((current) => ({ ...current, [code]: value })); setAnalysisColoursSaved(false); }} />)}</div></div>
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-paper p-3"><span className="text-xs font-semibold text-muted">Live legend</span><span className="rounded border px-2 py-1 text-xs font-semibold" style={{ color: colors.marks, borderColor: colors.marks, backgroundColor: `color-mix(in srgb, ${colors.marks} 10%, white)` }}>Marks</span><span className="rounded border px-2 py-1 text-xs font-semibold" style={{ color: colors.points, borderColor: colors.points, backgroundColor: `color-mix(in srgb, ${colors.points} 10%, white)` }}>Points</span><span className="rounded border px-2 py-1 text-xs font-semibold" style={{ color: colors.levels, borderColor: colors.levels, backgroundColor: `color-mix(in srgb, ${colors.levels} 10%, white)` }}>Levels</span><span className="rounded border px-2 py-1 text-xs font-semibold" style={{ color: colors.positions, borderColor: colors.positions, backgroundColor: `color-mix(in srgb, ${colors.positions} 10%, white)` }}>Positions</span></div>
          <div className="flex flex-wrap items-center gap-2"><button type="button" className="rounded-md border border-navy bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60" disabled={!canManageAnalysisColours} onClick={() => void saveAnalysisColours()}>Save colour settings</button><button type="button" className={btnGhost} onClick={resetAnalysisColours}>Restore defaults</button>{analysisColoursSaved ? <span role="status" className="text-sm text-emerald-700">Saved school-wide.</span> : null}</div>
        </div> : exportTab === "grade-position" ? <div role="tabpanel" className="space-y-4 rounded-md border border-cyan-200 bg-cyan-50/40 p-4">
          <div><h3 className="font-serif text-xl text-navy">Grade position in downloaded analysis</h3><p className="text-sm text-muted">This setting applies to the dedicated <strong>Download grade analysis (CSV)</strong> and <strong>Download grade analysis (Excel)</strong> buttons at the top of this page. It controls the Position column for the three-grade comparison; it does not change learner positions in Merit List downloads.</p></div>
          <label className="flex items-center gap-2 rounded-md border border-line bg-card px-3 py-3 text-sm font-semibold text-navy"><input type="checkbox" checked={gradeAnalysisShowPosition} onChange={(event) => { setGradeAnalysisShowPosition(event.target.checked); setGradeAnalysisSettingSaved(false); }} />Include grade position in downloaded documents</label>
          <div className="flex flex-wrap items-center gap-2"><button type="button" className="rounded-md border border-cyan-800 bg-cyan-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-800" onClick={() => void saveGradeAnalysisSettings()}>Save grade position setting</button>{gradeAnalysisSettingSaved ? <span role="status" className="text-sm text-emerald-700">Saved for the school.</span> : null}</div>
        </div> : exportTab === "preview" ? <div role="tabpanel" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-paper p-3"><div><p className="font-semibold text-navy">{exportFormatLabel}</p><p className="text-xs text-muted">{grade?.name ?? "Selected class"}{streamId ? ` · ${ws.streams.find((item) => item.id === streamId)?.name ?? ""}` : " · All streams"} · {meritPeriod} · {exportRows.length} learners · {exportSettings.orientation}</p></div><button type="button" disabled={pdfBusy || !exportRows.length} className="rounded-md border border-emerald-800 bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60" onClick={() => void downloadSelectedAnalysis()}>{pdfBusy ? "Preparing report…" : `Download ${exportFormatLabel}`}</button></div>
          {exportSettingsDirty ? <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">You have changed selections. Apply and save them in the Selections tab to update this preview and the next download.</p> : null}
          <div className="flex flex-wrap gap-2 text-[11px] font-semibold"><span className="rounded border px-2 py-1" style={{ color: colors.marks, backgroundColor: `color-mix(in srgb, ${colors.marks} 12%, white)`, borderColor: colors.marks }}>Marks</span><span className="rounded border px-2 py-1" style={{ color: colors.points, backgroundColor: `color-mix(in srgb, ${colors.points} 12%, white)`, borderColor: colors.points }}>Points</span><span className="rounded border px-2 py-1" style={{ color: colors.levels, backgroundColor: `color-mix(in srgb, ${colors.levels} 12%, white)`, borderColor: colors.levels }}>Levels</span></div>
          <div className="max-h-[30rem] overflow-auto rounded border border-line"><table className="min-w-max w-full text-left text-xs"><thead className="sticky top-0 bg-paper text-[10px] uppercase text-muted"><tr><th className="whitespace-nowrap px-2 py-2">Pos</th><th className="whitespace-nowrap px-2 py-2">No.</th><th className="whitespace-nowrap px-2 py-2">Admission</th><th className="whitespace-nowrap px-2 py-2">Learner</th><th className="whitespace-nowrap px-2 py-2">Stream</th>{subjects.map((subject) => <th key={subject.id} className="whitespace-nowrap px-2 py-2 text-white" style={{ backgroundColor: colors.marks }}>{subject.shortName}</th>)}<th className="whitespace-nowrap px-2 py-2 text-white" style={{ backgroundColor: colors.marks }}>Mean</th><th className="whitespace-nowrap px-2 py-2 text-white" style={{ backgroundColor: colors.points }}>Points</th><th className="whitespace-nowrap px-2 py-2 text-white" style={{ backgroundColor: colors.levels }}>Level</th></tr></thead><tbody>{exportRows.map((row, index) => <tr key={row.learner.id} className={`border-t border-line ${index % 2 ? "bg-paper/60" : ""}`}><td className="whitespace-nowrap px-2 py-1.5" style={{ color: colors.positions }}>{rankOf(row)}</td><td className="whitespace-nowrap px-2 py-1.5">{row.learner.roll}</td><td className="whitespace-nowrap px-2 py-1.5">{row.learner.admissionNumber || "—"}</td><td className="whitespace-nowrap px-2 py-1.5 font-medium">{row.learner.fullName}</td><td className="whitespace-nowrap px-2 py-1.5">{ws.streams.find((stream) => stream.id === row.learner.streamId)?.name ?? "—"}</td>{subjects.map((subject) => { const cell = row.cells.find((item) => item.subjectId === subject.id); const score = mode === "avg" ? cell?.avg : cell?.byExam[mode]; return <td key={subject.id} className="whitespace-nowrap px-2 py-1.5 font-medium" style={{ color: colors.marks, backgroundColor: `color-mix(in srgb, ${colors.marks} 8%, white)` }}>{score == null ? "—" : <SemanticScore value={`${mode === "avg" ? score.toFixed(0) : score} · ${cell?.level ?? "—"} · ${cell?.points ?? "—"}p`} profile={analysisProfile} knownCodes={levelCodes} />}</td>; })}<td className="whitespace-nowrap px-2 py-1.5 font-semibold" style={{ color: colors.marks, backgroundColor: `color-mix(in srgb, ${colors.marks} 8%, white)` }}>{fmt(valueOf(row))}</td><td className="whitespace-nowrap px-2 py-1.5 font-semibold" style={{ color: colors.points, backgroundColor: `color-mix(in srgb, ${colors.points} 8%, white)` }}>{row.totalPoints ?? "—"}</td><td className="whitespace-nowrap px-2 py-1.5" style={{ color: reportLevelColor(row.level ?? "", analysisProfile, levelCodes), backgroundColor: `color-mix(in srgb, ${colors.levels} 8%, white)` }}>{row.level ?? "—"}</td></tr>)}</tbody></table></div>
        </div> : <div role="tabpanel" className="rounded-md border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-teal-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Quick download · one tap</p><h3 className="mt-1 font-serif text-xl text-navy">Download Merit List</h3><p className="mt-1 text-sm text-muted">Download the selected class and stream using the last applied settings. You can preview it first at any time.</p><div className="mt-3 flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-indigo-100 px-2.5 py-1 font-semibold text-indigo-900">{exportFormatLabel}</span><span className="rounded-full bg-sky-100 px-2.5 py-1 font-semibold text-sky-900">{grade?.name ?? "Selected class"}{streamId ? ` · ${ws.streams.find((item) => item.id === streamId)?.name ?? ""}` : " · All streams"}</span><span className="rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-900">{exportRows.length} learners · {exportSettings.orientation}</span></div><button type="button" disabled={pdfBusy || !exportRows.length} className="mt-4 rounded-md border border-emerald-800 bg-emerald-700 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60" onClick={() => void downloadSelectedAnalysis()}>{pdfBusy ? "Preparing report…" : `Download ${exportFormatLabel}`}</button></div>}
      </section> : null}
      <div className="no-print"><PeriodBar ws={ws} yearId={period.yearId} termId={period.termId} onYear={period.setYearId} onTerm={period.setTermId} gradeId={gradeId} onGrade={(id) => { setGradeId(id); setStreamId(""); }} /></div>
      <div className="grid gap-2 sm:grid-cols-3">
        {termBook.map((item) => (
          <button key={item.term.id} type="button" className={`rounded-md border px-3 py-2 text-left ${item.term.id === period.termId ? "border-navy bg-navy text-paper" : "border-line bg-card"}`} onClick={() => period.setTermId(item.term.id)}>
            <p className="text-xs uppercase tracking-wide opacity-80">{item.term.name}</p>
            <p className="font-serif text-2xl">{fmt(item.mean)}</p>
          </button>
        ))}
      </div>
      <div className="no-print flex flex-wrap gap-2">
        <select aria-label="Analysis grade" className={inputClass} value={gradeId} onChange={(event) => { setGradeId(event.target.value); setStreamId(""); }}>
          {ws.grades.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select aria-label="Analysis stream" className={inputClass} value={streamId} onChange={(event) => setStreamId(event.target.value)}>
          <option value="">All streams</option>
          {streams.map((stream) => <option key={stream.id} value={stream.id}>{stream.name}</option>)}
        </select>
        <div className="flex rounded-md border border-line bg-card p-1">
          {[...exams.map((exam) => ({ id: exam.id, label: exam.name })), { id: "avg", label: "Average" }].map((item) => (
            <button key={item.id} type="button" className={`h-9 rounded-md px-3 text-sm ${mode === item.id ? "bg-navy text-paper" : "text-ink"}`} onClick={() => setMode(item.id)}>{item.label}</button>
          ))}
        </div>
      </div>
      <section className="no-print flex flex-wrap items-end gap-3 rounded-md border border-line bg-card p-3">
        <label className="min-w-[13rem] flex-1 text-xs font-semibold text-muted">Find learner
          <input className={inputClass + " mt-1 w-full"} value={learnerSearch} onChange={(event) => setLearnerSearch(event.target.value)} placeholder="Name, admission number or roll no." />
        </label>
            <label className="text-xs font-semibold text-muted">Filter level
              <select className={inputClass + " mt-1 block"} value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)}>
                <option value="all">All levels</option>
                {[...new Set(decorated.map((row) => row.level ?? "Unassigned"))].sort().map((level) => <option key={level} value={level}>{level}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-muted">Learner focus
              <select className={inputClass + " mt-1 block"} value={learnerFocus} onChange={(event) => setLearnerFocus(event.target.value as typeof learnerFocus)}><option value="all">All learners</option><option value="at-risk">At risk · below 50</option><option value="high-achievers">High achievers · 80+</option><option value="unscored">No recorded marks</option></select>
            </label>
        <label className="text-xs font-semibold text-muted">Sort learners
          <select className={inputClass + " mt-1 block"} value={rankSort} onChange={(event) => setRankSort(event.target.value as typeof rankSort)}>
            <option value="performance">Best to lowest</option><option value="name">Name A–Z</option><option value="roll">Roll number</option>
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={showAdmission} onChange={(event) => setShowAdmission(event.target.checked)} />Show admission numbers</label>
        <label className="text-xs font-semibold text-muted">Table density
          <select className={inputClass + " mt-1 block"} value={tableDensity} onChange={(event) => setTableDensity(event.target.value as typeof tableDensity)}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select>
        </label>
        <button type="button" className={btnGhost} onClick={() => { setLearnerSearch(""); setLevelFilter("all"); setLearnerFocus("all"); setRankSort("performance"); setShowAdmission(true); setTableDensity("comfortable"); }}>Reset filters</button>
        <p className="w-full text-xs text-muted">Showing {ranked.length} of {rankedAll.length} learners. Merit positions remain based on performance, including shared positions for tied scores.</p>
      </section>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Info label="Class mean" value={fmt(classMean)} />
        <Info label="Top learner" value={ranked[0]?.learner.fullName ?? "—"} hint={ranked[0] ? fmt(valueOf(ranked[0])) : ""} />
        <Info label="Top stream" value={bestStream?.name ?? "—"} hint={bestStream ? fmt(bestStream.mean) : ""} />
        <Info label="Girls / boys" value={`${fmt(girls)} / ${fmt(boys)}`} />
      </section>
      <section className="rounded-md border border-line bg-card p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-serif text-xl text-navy">Grade-wise performance analysis</h2><p className="text-sm text-muted">All streams are combined for each grade in the selected year, term and assessment view. Use the Grade position tab above to configure the downloaded grade-wise CSV and Excel files.</p></div></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Info label="Best-performing grade" value={bestGrade?.name ?? "—"} hint={bestGrade ? `${fmt(bestGrade.mean)} mean · ${bestGrade.position} of ${bestGrade.outOf}` : "No recorded grade results"} /><Info label="Grade position" value={bestGrade ? `${bestGrade.position} of ${bestGrade.outOf}` : "—"} hint="Ranked by grade mean" /><Info label="Mean spread" value={fmt(recordedGradeMeans.length ? Math.max(...recordedGradeMeans) - Math.min(...recordedGradeMeans) : null)} hint="Difference between strongest and weakest recorded grade" /><Info label="Learners covered" value={String(gradeWiseRows.reduce((sum, row) => sum + row.learnerCount, 0))} hint="Active learners in this academic year" /></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[58rem] text-left text-sm"><thead className="bg-paper text-xs uppercase text-muted"><tr><th className="px-2 py-2">Grade</th><th className="px-2 py-2">Position</th><th className="px-2 py-2">Learners</th><th className="px-2 py-2">Mean</th><th className="px-2 py-2">Pass rate</th><th className="px-2 py-2">Marks coverage</th><th className="px-2 py-2">High achievers</th><th className="px-2 py-2">Top learner</th></tr></thead><tbody>{gradeWiseRows.map((row) => <tr key={row.id} className="border-t border-line"><td className="px-2 py-2 font-semibold">{row.name}</td><td className="px-2 py-2">{row.position == null ? "—" : `${row.position} of ${row.outOf}`}</td><td className="px-2 py-2">{row.learnerCount}</td><td className="px-2 py-2 font-semibold">{fmt(row.mean)}</td><td className="px-2 py-2">{row.passRate == null ? "—" : `${row.passRate}%`}</td><td className="px-2 py-2">{row.coverage}%</td><td className="px-2 py-2">{row.highAchievers}</td><td className="px-2 py-2">{row.topLearner}{row.topScore == null ? "" : ` (${fmt(row.topScore)})`}</td></tr>)}</tbody></table></div>
      </section>
      <section className="grid gap-4 lg:grid-cols-2">
        <Chart title="Subject means" data={subjectChart} color={colors.marks} />
        <Chart title="Stream means" data={streamCompare} color={colors.positions} />
      </section>
      <section className="rounded-md border border-line bg-card p-4"><h2 className="font-serif text-xl text-navy">Subject performance summary</h2><p className="mb-3 text-xs text-muted">Grade-wide totals, means and learning-area positions for the selected assessment view. Position compares each subject with the other subjects that have marks.</p><div className="overflow-x-auto"><table className="w-full min-w-[38rem] text-left text-sm"><thead className="bg-paper text-xs uppercase text-muted"><tr><th className="px-2 py-2">Learning area</th><th className="px-2 py-2">Total marks</th><th className="px-2 py-2">Mean / average</th><th className="px-2 py-2">Subject position</th><th className="px-2 py-2">Top learner</th></tr></thead><tbody>{subjectDetails.map((item) => <tr key={item.subject.id} className="border-t border-line"><td className="px-2 py-2 font-semibold">{item.subject.name}</td><td className="px-2 py-2">{item.total || "—"}</td><td className="px-2 py-2">{fmt(item.mean)}</td><td className="px-2 py-2">{item.position}</td><td className="px-2 py-2">{item.top}</td></tr>)}</tbody></table></div></section>
      <section className="rounded-md border border-line bg-card p-4">
        <h2 className="font-serif text-xl text-navy">Stream performance summary</h2>
        <p className="mb-3 text-xs text-muted">Mean, learner count, current assessment means, stream position and top performer for each stream in this grade.</p>
        <div className="overflow-x-auto"><table className="w-full min-w-[42rem] text-left text-sm"><thead className="bg-paper text-xs uppercase text-muted"><tr><th className="px-2 py-2">Stream</th><th className="px-2 py-2">Position</th><th className="px-2 py-2">Learners</th><th className="px-2 py-2">Overall mean</th>{exams.map((exam) => <th key={exam.id} className="px-2 py-2">{exam.name} mean</th>)}<th className="px-2 py-2">Top learner</th></tr></thead><tbody>
          {streamCompare.map((item) => <tr key={item.name} className="border-t border-line"><td className="px-2 py-2 font-semibold">{item.name}</td><td className="px-2 py-2">{streamRank.get(item.name)} of {streamCompare.length}</td><td className="px-2 py-2">{item.learnerCount}</td><td className="px-2 py-2 font-semibold">{item.meanLabel}</td>{item.assessmentMeans.map((assessment) => <td key={assessment.name} className="px-2 py-2">{fmt(assessment.mean)}</td>)}<td className="px-2 py-2">{item.topLearner}</td></tr>)}
        </tbody></table></div>
      </section>
      <section className="rounded-md border border-line bg-card p-4">
        <h2 className="font-serif text-xl text-navy">Stream performance trends</h2>
        <p className="mb-3 text-xs text-muted">Compare how each stream’s average learner performance changes across the available terms for the selected academic year. A dash means that stream has no recorded marks for that term.</p>
        <div className="overflow-x-auto"><table className="w-full min-w-[34rem] text-left text-sm"><thead className="bg-paper text-xs uppercase text-muted"><tr><th className="px-2 py-2">Stream</th>{streamTermTrends[0]?.termMeans.map((term) => <th key={term.name} className="px-2 py-2">{term.name}</th>)}<th className="px-2 py-2">Latest change</th></tr></thead><tbody>
          {streamTermTrends.map((stream) => { const recorded = stream.termMeans.filter((term) => term.mean != null); const first = recorded[0]?.mean; const latest = recorded.at(-1)?.mean; const change = first != null && latest != null ? latest - first : null; return <tr key={stream.name} className="border-t border-line"><td className="px-2 py-2 font-semibold">{stream.name}</td>{stream.termMeans.map((term) => <td key={term.name} className="px-2 py-2">{fmt(term.mean)}</td>)}<td className={`px-2 py-2 font-semibold ${change == null ? "text-muted" : change >= 0 ? "text-good" : "text-bad"}`}>{change == null ? "—" : `${change >= 0 ? "+" : ""}${fmt(change)}`}</td></tr>; })}
        </tbody></table></div>
      </section>
      <section className="rounded-md border border-line bg-card p-4 space-y-4">
        <div><h2 className="font-serif text-xl text-navy">Advanced learner analytics</h2><p className="text-sm text-muted">More than ten decision-support indicators calculated from the selected grade, academic year and term. Use these to plan intervention; they do not replace teacher judgement.</p></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <Insight label="Marks coverage" value={`${coverage}%`} detail={`${enteredMarks} of ${possibleMarks} expected score cells entered`} />
          <Insight label="Learners at risk" value={String(atRisk.length)} detail="Mean below 50; review support needs" />
          <Insight label="High achievers" value={String(highAchievers.length)} detail="Mean of 80 or above" />
          <Insight label="No recorded marks" value={String(unscored.length)} detail="No scored subjects in this period" />
          <Insight label="Strongest subject" value={strongestSubject?.name ?? "—"} detail={strongestSubject ? `Mean ${fmt(strongestSubject.mean)}` : "No scores yet"} />
          <Insight label="Priority subject" value={supportSubject?.name ?? "—"} detail={supportSubject ? `Mean ${fmt(supportSubject.mean)}; consider intervention` : "No scores yet"} />
          <Insight label="Score spread" value={fmt(scoreSpread)} detail="Difference between highest and lowest learner mean" />
          <Insight label="Stream performance gap" value={fmt(streamGap)} detail="Difference between highest and lowest stream means" />
          <Insight label="CAT improvement" value={catDelta == null ? "—" : `${catDelta > 0 ? "+" : ""}${fmt(catDelta)}`} detail={examMeans.length > 1 ? `${examMeans[0].name} compared with ${examMeans[1].name}` : "Add another CAT to compare"} />
          <Insight label="Female / male mean" value={`${fmt(girls)} / ${fmt(boys)}`} detail={girls != null && boys != null ? `Difference ${fmt(girls - boys)}` : "Not enough gender-separated scores"} />
          <Insight label="Class average" value={fmt(classMean)} detail={`${ranked.length} learners in current filter`} />
          <Insight label="Top learner" value={ranked[0]?.learner.fullName ?? "—"} detail={ranked[0] ? `Mean ${fmt(valueOf(ranked[0]))}` : "No scores yet"} />
          <Insight label="Median learner score" value={fmt(medianScore)} detail="Middle score after ordering learner averages" />
          <Insight label="Pass rate" value={passRate == null ? "—" : `${passRate}%`} detail={`${passCount} of ${scoreValues.length} scored learners at 50 or above`} />
          <Insight label="Subject mark coverage" value={`${subjectCoverage}%`} detail="Learner-subject averages recorded in the selected class" />
          <Insight label="Subject mean spread" value={fmt(subjectMeanSpread)} detail="Difference between strongest and weakest recorded subject mean" />
          <Insight label="Below class mean" value={String(learnersBelowClassMean)} detail="Learners whose average is below the class mean" />
          <Insight label="Strongest assessment" value={bestExam?.name ?? "—"} detail={bestExam ? `Mean ${fmt(bestExam.mean)}` : "No assessment means available"} />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-md border border-line bg-paper p-3"><h3 className="font-semibold text-navy">Top and support learners</h3><div className="mt-2 grid gap-3 sm:grid-cols-2 text-sm"><div><strong>Top 5</strong>{rankedAll.filter((row) => valueOf(row) != null).slice(0, 5).map((row) => <p key={row.learner.id}>{rankOf(row)}. {row.learner.fullName} — {fmt(valueOf(row))}</p>)}</div><div><strong>Bottom 5</strong>{[...rankedAll].filter((row) => valueOf(row) != null).sort((a, b) => (valueOf(a) ?? 0) - (valueOf(b) ?? 0)).slice(0, 5).map((row) => <p key={row.learner.id}>{row.learner.fullName} — {fmt(valueOf(row))}</p>)}</div></div></div>
          <div className="rounded-md border border-line bg-paper p-3"><h3 className="font-semibold text-navy">Subject coverage</h3><div className="mt-2 space-y-2 text-sm">{subjects.map((subject) => { const scored = ranked.filter((row) => row.cells.find((cell) => cell.subjectId === subject.id)?.avg != null).length; const pct = ranked.length ? Math.round(scored / ranked.length * 100) : 0; return <div key={subject.id}><div className="flex justify-between"><span>{subject.name}</span><strong>{pct}%</strong></div><div className="h-2 rounded bg-paper"><div className="h-2 rounded bg-info" style={{ width: `${pct}%` }} /></div></div>; })}</div></div>
          <div className="rounded-md border border-line bg-paper p-3"><h3 className="font-semibold text-navy">Class awards and subject leaders</h3><div className="mt-2 space-y-1 text-sm">
            <p><strong>Best boy North:</strong> {names(bestBoyNorth)}</p><p><strong>Best boy South:</strong> {names(bestBoySouth)}</p><p><strong>Best boy overall:</strong> {names(bestBoysOverall)}</p>
            <p><strong>Best girl North:</strong> {names(bestGirlNorth)}</p><p><strong>Best girl South:</strong> {names(bestGirlSouth)}</p><p><strong>Best girl overall:</strong> {names(bestGirlsOverall)}</p><p><strong>Best student overall:</strong> {names(bestOverall)}</p>
            <div className="mt-2 overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b border-line text-muted"><th className="py-1 pr-2">Learning area</th><th className="py-1 pr-2">Champion(s)</th><th className="py-1 pr-2">Mark</th><th className="py-1">Position</th></tr></thead><tbody>{bestBySubject.map((item) => <tr key={item.subject.id} className="border-b border-line/70"><td className="py-1 pr-2 font-semibold">{item.subject.name}</td><td className="py-1 pr-2">{names(item.rows)}</td><td className="py-1 pr-2">{item.score == null ? "—" : fmt(item.score)}</td><td className="py-1">{item.position == null ? "—" : `${item.position} of ${item.outOf}`}</td></tr>)}</tbody></table></div>
          </div></div>
          <div><h3 className="font-semibold text-navy">Score distribution</h3><div className="mt-2 space-y-2">{scoreBands.map((band) => <div key={band.label} className="grid grid-cols-[5rem_1fr_2rem] items-center gap-2 text-sm"><span>{band.label}</span><div className="h-2 rounded bg-paper"><div className="h-2 rounded bg-info" style={{ width: `${ranked.length ? band.count / ranked.length * 100 : 0}%` }} /></div><strong>{band.count}</strong></div>)}</div></div>
          <div><h3 className="font-semibold text-navy">Term trend snapshot</h3><p className="mt-2 text-sm text-muted">{trend || "No term results available."}</p><h3 className="mt-4 font-semibold text-navy">Learners needing review</h3><p className="mt-1 text-sm">{atRisk.slice(0, 8).map((row) => `${row.learner.fullName} (${fmt(row.avgMean)})`).join(" · ") || "No learners currently fall below the intervention threshold."}</p></div>
        </div>
      </section>
      <div data-testid="analysis-merit-list" data-learner-count={ranked.length} data-total-learner-count={rankedAll.length} className="overflow-x-auto rounded-md border border-line bg-card">
        <table className="w-full min-w-[48rem] text-left text-sm">
          <thead className="sticky top-0 z-10 bg-paper text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-2 py-2">Pos</th><th className="px-2 py-2">No.</th>{showAdmission && <th className="px-2 py-2">Admission No.</th>}<th className="px-2 py-2">Learner</th><th className="px-2 py-2">Stream</th>
              {subjects.map((subject) => <th key={subject.id} className="px-2 py-2">{subject.shortName}<span className="block text-[9px] font-normal normal-case">mark · subject pos</span></th>)}
              <th className="px-2 py-2">Total</th><th className="px-2 py-2">Mean / average</th><th className="px-2 py-2">Dev</th><th className="px-2 py-2">Level</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((row) => {
              const score = valueOf(row);
              return (
                <tr data-testid="analysis-learner" key={row.learner.id} className="border-t border-line">
                  <td className={`${tableDensity === "compact" ? "px-2 py-1" : "px-2 py-1.5"} font-semibold`} style={{ color: colors.positions }}>{rankOf(row)}</td>
                  <td className={tableDensity === "compact" ? "px-2 py-1" : "px-2 py-1.5"}>{row.learner.roll}</td>
                  {showAdmission && <td className={`${tableDensity === "compact" ? "px-2 py-1" : "px-2 py-1.5"} font-medium`}>{row.learner.admissionNumber || "—"}</td>}
                  <td className={tableDensity === "compact" ? "px-2 py-1" : "px-2 py-1.5"}>{row.learner.fullName}</td>
                  <td className={tableDensity === "compact" ? "px-2 py-1" : "px-2 py-1.5"}>{ws.streams.find((stream) => stream.id === row.learner.streamId)?.name}</td>
                  {subjects.map((subject) => {
                    const cell = row.cells.find((item) => item.subjectId === subject.id);
                    const cellScore = mode === "avg" ? cell?.avg : cell?.byExam[mode];
                    const gradeRow = gradeDecorated.find((candidate) => candidate.learner.id === row.learner.id);
                    const subjectPosition = gradeRow?.subjectRanks?.[subject.id];
                    return <td key={subject.id} className={tableDensity === "compact" ? "px-2 py-1" : "px-2 py-1.5"} style={cellScore == null ? undefined : { backgroundColor: `color-mix(in srgb, ${colors.marks} 7%, white)` }}><span>{cellScore == null ? "—" : <SemanticScore value={`${mode === "avg" ? cellScore.toFixed(0) : cellScore} · ${cell?.level ?? "—"} · ${cell?.points ?? "—"}p`} profile={analysisProfile} knownCodes={levelCodes} />}</span><span className="block text-[10px]" style={{ color: colors.positions }}>{subjectPosition?.position == null ? "—" : `${subjectPosition.position}/${subjectPosition.outOf}`}</span></td>;
                  })}
                  <td className={`${tableDensity === "compact" ? "px-2 py-1" : "px-2 py-1.5"} font-semibold`} style={{ color: colors.totalMarks }}>{fmt(totalOf(row))}</td><td className={`${tableDensity === "compact" ? "px-2 py-1" : "px-2 py-1.5"} font-semibold`} style={{ color: colors.marks }}>{fmt(score)}</td>
                  <td className={tableDensity === "compact" ? "px-2 py-1" : "px-2 py-1.5"} style={{ color: colors.positions }}>{score == null || classMean == null ? "—" : (score - classMean).toFixed(1)}</td>
                  <td className={tableDensity === "compact" ? "px-2 py-1" : "px-2 py-1.5"} style={{ color: reportLevelColor(row.level ?? "", analysisProfile, levelCodes), backgroundColor: `color-mix(in srgb, ${colors.levels} 7%, white)` }}>{row.level ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Insight({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className="rounded-md border border-line bg-paper p-3"><p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p><p className="mt-1 text-lg font-semibold text-navy">{value}</p><p className="mt-1 text-xs text-muted">{detail}</p></div>;
}

function Info({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <article className="rounded-md border border-line bg-card p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 font-serif text-2xl text-navy">{value}</p>
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </article>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="block text-sm font-semibold text-navy">{label}<span className="mt-1 flex items-center gap-2"><input aria-label={`${label} colour`} className="h-10 w-14 cursor-pointer rounded border border-line bg-white p-1" type="color" value={value} onChange={(event) => onChange(event.target.value)} /><code className="text-xs font-normal text-muted">{value}</code></span></label>;
}

function SemanticScore({ value, profile, knownCodes = [] }: { value: string; profile: { reportLevelColors?: Record<string, string>; reportMarksColor?: string; reportPointsColor?: string; reportLevelsColor?: string }; knownCodes?: string[] }) {
  const colors = reportCardColors(profile);
  return <>{value.split(/\s*·\s*/).map((part, index) => { const points = /p(?:ts?)?$/i.test(part); const level = index > 0 && !points; const color = points ? colors.points : level ? reportLevelColor(part, profile, knownCodes) : colors.marks; return <span key={`${index}-${part}`} style={{ color }}>{index ? <span className="px-0.5 text-muted">·</span> : null}{part}</span>; })}</>;
}

function Chart({ title, data, color }: { title: string; data: Array<{ name: string; mean: number }>; color: string }) {
  return (
    <article className="rounded-md border border-line bg-card p-4">
      <h2 className="font-serif text-xl text-navy">{title}</h2>
      <div className="mt-3 h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid stroke="#e3dac8" vertical={false} />
            <XAxis dataKey="name" tick={{ fill: "#6b6258", fontSize: 12 }} />
            <YAxis domain={[0, 100]} tick={{ fill: "#6b6258", fontSize: 12 }} />
            <Tooltip />
            <Bar dataKey="mean" fill={color} radius={3} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </article>
  );
}
