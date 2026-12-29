import { useEffect, useRef, useState } from "react";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import type { Gate } from "@/components/school/gate";
import { btnClass, btnGhost, errText, inputClass } from "@/components/school/gate";
import type { AppearancePalette, Band, Profile, Workspace } from "@/lib/school/model";
import { DEFAULT_WELCOME_DISPLAY, hexToRgba, normalizeWelcomeDisplay, type WelcomeDisplayOptions } from "@/lib/school/welcome-display";
import { DEFAULT_ADMISSION_NUMBER_SETTINGS, formatAdmissionNumberExample, type AdmissionNumberSettings } from "@/lib/school/admission-number";
import { ACCESS_AREAS, ACCESS_GROUPS, type AccessArea, type RoleAccessPolicy } from "@/lib/school/role-access";
import { DEFAULT_APPEARANCE, can, isAdmin } from "@/lib/school/model";
import { DISPLAY_PALETTES } from "@/lib/school/display";
import { addExam, addSubject, deleteSubject, addYear, changePassword, deleteStream, deleteExam, deleteYear, exportSchoolBackup, getEmailBackupSettings, getWelcomePage, getAppIconSettings, listBackupSnapshots, restoreSchoolBackup, saveAppIcon, saveInstallPromptSettings, saveAppearance, saveBands, saveEmailBackupSettings, saveExams, saveProfile, saveReportOptions, saveRoleAccessPolicy, unlockAllPublicReports, saveStream, saveSubjects, saveTermAssessments, saveTermDate, saveWelcomePage, setActivePeriod, saveMarkControl, getAdmissionNumberSettings, saveAdmissionNumberSettings, getQrFeedbackSettings, saveQrFeedbackSettings, getParentContactSettings, saveParentContactSettings } from "@/lib/school/api";
import { DEFAULT_MUSIC_OPTIONS, formatPlaylistText, normalizeMusicOptions, parseMusicSetting, parsePlaylistText, type MusicOptions } from "@/lib/school/music";
import { MusicStudioCard } from "@/components/school/music-studio";
import { PlaylistManagerCard } from "@/components/school/playlist-manager";
import { AdminAutomationCards } from "@/components/school/admin-automation-cards";
import { DatabaseStorageCard } from "@/components/school/database-storage-card";
import { HolidayWishesCard } from "@/components/school/holiday-wishes-card";
import { saveBlobDownload } from "@/lib/school/download-file";
import { SchoolLogo } from "@/components/school/logo";
import { DEFAULT_REPORT_CARD_COLORS, reportCardColors, reportLevelColorMap } from "@/lib/school/report-card-presentation";
import { normalizeReportDomain, reportDomainHost, reportDomainOptions, reportDomainSelection, reportDomainValue, type ReportDomainId } from "@/lib/school/report-domain";

export function SettingsView({ ws, refresh, flash, onWelcomeChange }: Gate) {
  const [manualBackupFormat, setManualBackupFormat] = useState<"zip" | "json">("zip");

  async function downloadManualBackup() {
    try {
      const backup = await exportSchoolBackup();
      const json = JSON.stringify(backup, null, 2);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const jsonName = `kiwanja-school-backup-${dateStamp}.json`;
      const isZip = manualBackupFormat === "zip";
      const blob = isZip
        ? new Blob([zipSync({ [jsonName]: strToU8(json) })], { type: "application/zip" })
        : new Blob([json], { type: "application/json" });
saveBlobDownload(blob, isZip ? `kiwanja-school-backup-${dateStamp}.zip` : jsonName);
      flash(`School records ${isZip ? "ZIP" : "JSON"} backup downloaded successfully. Store it somewhere private.`);
    } catch (error) { flash(errText(error), true); }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <header>
        <h1 className="font-serif text-3xl text-navy">Settings</h1>
        <p className="text-sm text-muted">Marks and learner records are stored by academic year and term and are not automatically deleted by this app. For protection against hosting or database failure, download and securely store periodic backups as well.</p>
        <p className="text-sm text-muted">{can(ws.me, "settings") ? "School identity, the printed report, streams, subjects, exams and the grading scale." : "Change the password for this account."}</p>
      </header>
      <PasswordCard flash={flash} />
      {isAdmin(ws.me.role) ? <section className="rounded-xl border border-sky-200 bg-gradient-to-r from-sky-50 to-indigo-50 p-4">
        <h2 className="font-serif text-xl text-navy">School records backup</h2>
        <p className="mt-1 text-sm text-muted">Export school settings, learner records, marks, years, terms, assignments and class-movement history. Daily snapshots are stored in the database; download separate copies for protection against database loss. Passwords and password hashes are excluded for security.</p>
        <div className="mt-3 flex flex-wrap items-end gap-3"><label className="block text-sm font-semibold">Backup file format<select className={inputClass + " mt-1"} value={manualBackupFormat} onChange={(event) => setManualBackupFormat(event.target.value as "zip" | "json")}><option value="zip">ZIP (compressed, default)</option><option value="json">JSON (plain alternative)</option></select></label><button className={btnClass} type="button" onClick={() => void downloadManualBackup()}>Download {manualBackupFormat.toUpperCase()} backup</button></div>
        {ws.me.role === "super_admin" ? <RestoreBackupPanel flash={flash} refresh={refresh} /> : null}
      </section> : null}
      {ws.me.role === "super_admin" ? <DatabaseStorageCard flash={flash} /> : null}
      {ws.me.role === "super_admin" ? <RoleAccessCard ws={ws} flash={flash} refresh={refresh} /> : null}
      {ws.me.role === "super_admin" ? <PlaylistManagerCard flash={flash} /> : null}
      {(ws.me.role === "super_admin" || ws.me.isDeputy) ? <ParentContactAccessCard flash={flash} /> : null}
      {ws.me.role === "super_admin" ? <AdminAutomationCards flash={flash} /> : null}
      {ws.me.role === "super_admin" ? <HolidayWishesCard flash={flash} schoolName={ws.profile.name} motto={ws.profile.motto} /> : null}
      {ws.me.role === "super_admin" ? <EmailBackupCard flash={flash} /> : null}
      {ws.me.role === "super_admin" ? <AdmissionNumberFormatCard flash={flash} /> : null}
      {ws.me.role === "super_admin" ? <AppIconCard flash={flash} /> : null}
      {ws.me.role === "super_admin" ? <InstallPromptCard flash={flash} /> : null}
      {ws.me.role === "super_admin" ? <WelcomePageCard flash={flash} refresh={refresh} onWelcomeChange={onWelcomeChange} /> : null}
      {ws.me.role === "super_admin" ? <AppearanceColorsCard flash={flash} /> : null}
      {ws.me.role === "super_admin" ? <WhatsAppGroupCard profile={ws.profile} flash={flash} refresh={refresh} /> : null}
      {can(ws.me, "settings") ? <ReportOptionsCard ws={ws} flash={flash} refresh={refresh} /> : null}
      {(ws.me.role === "super_admin" || ws.me.isDeputy) ? <MarkEntryControlsCard ws={ws} flash={flash} refresh={refresh} /> : null}
      {can(ws.me, "settings") ? (
        <>
          <ProfileCard profile={ws.profile} flash={flash} refresh={refresh} />
          <LinkPreviewLogoCard profile={ws.profile} flash={flash} refresh={refresh} />
          <StreamsCard ws={ws} flash={flash} refresh={refresh} />
          <SubjectsCard ws={ws} flash={flash} refresh={refresh} />
          <ExamsCard ws={ws} flash={flash} refresh={refresh} />
          <TermCatsCard ws={ws} flash={flash} refresh={refresh} />
          <BandsCard bands={ws.bands} flash={flash} refresh={refresh} />
        </>
      ) : null}
      {can(ws.me, "calendar") ? <CalendarCard ws={ws} flash={flash} refresh={refresh} /> : null}
    </div>
  );
}

function AppIconCard({ flash }: Pick<Gate, "flash">) {
  const [icon, setIcon] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { getAppIconSettings().then((value) => { setIcon(value.appIconData); setLoaded(true); }).catch((error) => flash(errText(error), true)); }, [flash]);
  function choose(file?: File) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/i.test(file.type)) { flash("Choose a PNG, JPEG, WebP, or SVG image for the installed app logo.", true); return; }
    if (file.size > 250000) { flash("Use an app logo smaller than 250 KB.", true); return; }
    const reader = new FileReader();
    reader.onload = () => setIcon(String(reader.result || ""));
    reader.readAsDataURL(file);
  }
  async function save() {
    setBusy(true);
    try { await saveAppIcon({ data: { appIconData: icon } }); flash("Installed app logo saved. New installs and shortcuts will use it."); }
    catch (error) { flash(errText(error), true); }
    finally { setBusy(false); }
  }
  return <section className="rounded-xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-sky-50 p-4 space-y-3">
    <p className="text-xs font-bold uppercase tracking-[.18em] text-indigo-700">Super Admin only · Installable app</p>
    <h2 className="font-serif text-xl text-navy">Portal app logo and shortcut</h2>
    <p className="text-sm text-muted">Choose the square image used by Android, iPhone, and desktop browsers when this portal is installed or saved as a shortcut. This does not change the welcome-page or report-card logo.</p>
    <label className="block text-sm font-semibold">App icon <span className="font-normal text-muted">(PNG recommended, up to 250 KB)</span><input className="mt-2 block w-full text-sm" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(event) => choose(event.target.files?.[0])} /></label>
    <div className="flex items-center gap-3"><div className="grid size-20 place-items-center rounded-2xl border border-indigo-200 bg-white p-2 shadow-sm">{icon ? <img src={icon} alt="Installed app logo preview" className="size-full object-contain" /> : <SchoolLogo className="size-full" />}</div><span className="text-xs text-muted">Preview at 192 × 192 and 512 × 512 app-icon sizes.</span></div>
    <div className="flex flex-wrap gap-2"><button className={btnClass} type="button" disabled={!loaded || busy} onClick={() => void save()}>{busy ? "Saving…" : "Save app logo"}</button><button className={btnGhost} type="button" disabled={busy || !icon} onClick={() => setIcon("")}>Restore default KNJ logo</button></div>
  </section>;
}

function InstallPromptCard({ flash }: Pick<Gate, "flash">) {
  const [enabled, setEnabled] = useState(true);
  const [forSuperAdmin, setForSuperAdmin] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { getWelcomePage().then((value) => { setEnabled(value.installPromptEnabled ?? true); setForSuperAdmin(value.installPromptForSuperAdmin ?? true); setLoaded(true); }).catch((error) => flash(errText(error), true)); }, [flash]);
  async function save() {
    setBusy(true);
    try { const value = await saveInstallPromptSettings({ data: { enabled, forSuperAdmin } }); setEnabled(value.enabled); setForSuperAdmin(value.forSuperAdmin); window.dispatchEvent(new CustomEvent("kiwanja-install-prompt-settings", { detail: value })); flash("Install popup settings saved."); }
    catch (error) { flash(errText(error), true); }
    finally { setBusy(false); }
  }
  return <section className="rounded-xl border-2 border-amber-200 bg-gradient-to-br from-amber-50 via-white to-orange-50 p-4 space-y-3">
    <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-700">Super Admin only · Install popup</p>
    <h2 className="font-serif text-xl text-navy">Install Kiwanja Ndege app prompt</h2>
    <p className="text-sm text-muted">Control whether visitors see the floating install button and whether it is shown while a Super Admin is signed in.</p>
    <label className="flex items-start gap-3 rounded-lg border border-amber-200 bg-white/80 p-3 text-sm"><input className="mt-1" type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} disabled={!loaded || busy} /><span><strong>{enabled ? "Show install popup" : "Turn off install popup"}</strong><span className="mt-1 block text-xs text-muted">{enabled ? "Visitors can use the button to install or save the portal as an app." : "The install button and popup are hidden for everyone."}</span></span></label>
    <label className="flex items-start gap-3 rounded-lg border border-amber-200 bg-white/80 p-3 text-sm"><input className="mt-1" type="checkbox" checked={forSuperAdmin} onChange={(event) => setForSuperAdmin(event.target.checked)} disabled={!loaded || busy || !enabled} /><span><strong>{forSuperAdmin ? "Show popup to Super Admin accounts" : "Hide popup from Super Admin accounts"}</strong><span className="mt-1 block text-xs text-muted">Turn this off when Super Admin accounts should not see the install prompt.</span></span></label>
    <button className={btnClass} type="button" disabled={!loaded || busy} onClick={() => void save()}>{busy ? "Saving…" : "Save install popup settings"}</button>
  </section>;
}

function ParentContactAccessCard({ flash }: Pick<Gate, "flash">) {
  const [teachersEnabled, setTeachersEnabled] = useState(false);
  const [adminsEnabled, setAdminsEnabled] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { getParentContactSettings().then((value) => { setTeachersEnabled(value.teachersCanView); setAdminsEnabled(value.adminsCanView); setLoaded(true); }).catch((error) => flash(errText(error), true)); }, [flash]);
  return <section className="rounded-xl border-2 border-red-200 bg-gradient-to-br from-red-50 via-white to-rose-50 p-4 space-y-3"><p className="text-xs font-bold uppercase tracking-[.18em] text-red-700">Super Admin / Deputy Super Admin</p><h2 className="font-serif text-xl text-navy">Parent contact access</h2><p className="text-sm text-muted">Use the checkboxes to allow or block regular admins and assigned teachers from viewing parent names and phone details. Super admins and deputy super admins retain access.</p><label className="flex items-start gap-3 rounded-lg border border-red-200 bg-white/80 p-3 text-sm"><input className="mt-1" type="checkbox" checked={adminsEnabled} onChange={(event) => setAdminsEnabled(event.target.checked)} disabled={!loaded || busy} /><span><strong>{adminsEnabled ? "Allow regular admins with staff permission" : "Block regular admin access"}</strong><span className="mt-1 block text-xs text-muted">{adminsEnabled ? "Admins with the staff permission can view the Parent phone directory." : "Regular admins cannot view parent details."}</span></span></label><label className="flex items-start gap-3 rounded-lg border border-red-200 bg-white/80 p-3 text-sm"><input className="mt-1" type="checkbox" checked={teachersEnabled} onChange={(event) => setTeachersEnabled(event.target.checked)} disabled={!loaded || busy} /><span><strong>{teachersEnabled ? "Allow assigned teachers" : "Block teacher access"}</strong><span className="mt-1 block text-xs text-muted">{teachersEnabled ? "Assigned teachers can view their own classes." : "Teachers cannot view parent details."}</span></span></label><button className={btnClass} type="button" disabled={!loaded || busy} onClick={async () => { setBusy(true); try { const value = await saveParentContactSettings({ data: { teachersCanView: teachersEnabled, adminsCanView: adminsEnabled } }); setTeachersEnabled(value.teachersCanView); setAdminsEnabled(value.adminsCanView); flash("Parent contact access settings saved."); } catch (error) { flash(errText(error), true); } finally { setBusy(false); } }}>{busy ? "Saving…" : "Save parent contact access"}</button></section>;
}
function EmailBackupCard({ flash }: Pick<Gate, "flash">) {
  const [enabled, setEnabled] = useState(true);
  const [frequency, setFrequency] = useState<"daily" | "weekly" | "monthly">("weekly");
  const [recipients, setRecipients] = useState("brianndichi340@gmail.com");
  const [alsoOnManual, setAlsoOnManual] = useState(false);
  const [backupFormat, setBackupFormat] = useState<"zip" | "json">("zip");
  const [lastEmailedAt, setLastEmailedAt] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getEmailBackupSettings()
      .then((data) => {
        setEnabled(data.enabled);
        setFrequency(data.frequency);
        setRecipients(data.recipients || "brianndichi340@gmail.com");
        setAlsoOnManual(data.alsoOnManual);
        setBackupFormat(data.backupFormat || "zip");
        setLastEmailedAt(data.lastEmailedAt);
        setLoaded(true);
      })
      .catch((error) => flash(errText(error), true));
  }, [flash]);

  if (!loaded) return null;

  return (
    <section className="rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 p-4 space-y-3">
      <h2 className="font-serif text-xl text-navy">Automatic email backup</h2>
      <p className="text-sm text-muted">
        In addition to the daily in-database snapshots, optionally email a full school-records backup (ZIP by default, with JSON as an alternative; passwords excluded) to one or more addresses.
        Requires <code className="text-xs">RESEND_API_KEY</code> and <code className="text-xs">EMAIL_FROM</code> on Vercel. Does not replace or disable the existing database backups.
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        Enable automatic email backup
      </label>
      <label className="block text-sm">
        Frequency
        <select className={inputClass + " mt-1"} value={frequency} onChange={(e) => setFrequency(e.target.value as "daily" | "weekly" | "monthly")} disabled={!enabled}>
          <option value="daily">Daily (with the 02:00 UTC cron)</option>
          <option value="weekly">Weekly (every Sunday UTC)</option>
          <option value="monthly">Monthly (1st of each month UTC)</option>
        </select>
      </label>
      <label className="block text-sm">
        Recipient email(s)
        <input
          className={inputClass + " mt-1"}
          value={recipients}
          onChange={(e) => setRecipients(e.target.value)}
          placeholder="brianndichi340@gmail.com"
          disabled={!enabled}
        />
        <span className="mt-1 block text-xs text-muted">Separate multiple addresses with commas. Maximum 5.</span>
      </label>
      <label className="block text-sm">
        Automatic backup file format
        <select className={inputClass + " mt-1"} value={backupFormat} onChange={(e) => setBackupFormat(e.target.value as "zip" | "json")} disabled={!enabled}>
          <option value="zip">ZIP (compressed, default)</option>
          <option value="json">JSON (plain alternative)</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={alsoOnManual} onChange={(e) => setAlsoOnManual(e.target.checked)} disabled={!enabled} />
        Also email a copy when an admin downloads a manual backup
      </label>
      {lastEmailedAt ? (
        <p className="text-xs text-muted">Last emailed: {new Date(lastEmailedAt).toLocaleString()}</p>
      ) : (
        <p className="text-xs text-muted">No email backup has been sent yet.</p>
      )}
      <button
        className={btnClass}
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await saveEmailBackupSettings({ data: { enabled, frequency, recipients, alsoOnManual, backupFormat } });
            flash("Automatic email backup settings saved.");
            const refreshed = await getEmailBackupSettings();
            setLastEmailedAt(refreshed.lastEmailedAt);
          } catch (error) {
            flash(errText(error), true);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Saving…" : "Save email backup settings"}
      </button>
    </section>
  );
}

function RestoreBackupPanel({ flash, refresh }: Pick<Gate, "flash" | "refresh">) {
  const [payload, setPayload] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sourceLabel, setSourceLabel] = useState("");
  const [selectedDbId, setSelectedDbId] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<Array<{ id: string; kind: string; note: string; payload: string; createdAt: string }>>([]);
  const [snapshotsLoaded, setSnapshotsLoaded] = useState(false);

  useEffect(() => {
    listBackupSnapshots()
      .then((rows) => { setSnapshots(rows); setSnapshotsLoaded(true); })
      .catch((error) => { setSnapshotsLoaded(true); flash(errText(error), true); });
  }, [flash]);

  async function runRestore() {
    if (confirmText !== "RESTORE" || !payload.trim()) return;
    if (!confirm("Restore this backup into the live database? A safety snapshot will be saved first. Newer records are not deleted; passwords are not restored.")) return;
    setBusy(true);
    try {
      const result = await restoreSchoolBackup({ data: { payload, confirm: "RESTORE" } });
      const fromDb = selectedDbId ? " (from database snapshot)" : "";
      flash(`Restore merged ${result.restored.learners} learners and ${result.restored.marks} marks${fromDb}. ${result.note}`);
      setPayload("");
      setConfirmText("");
      setSourceLabel("");
      setSelectedDbId(null);
      const rows = await listBackupSnapshots();
      setSnapshots(rows);
      await refresh();
    } catch (error) {
      flash(errText(error), true);
    } finally {
      setBusy(false);
    }
  }

  const canRestore = confirmText === "RESTORE" && !busy && Boolean(payload.trim());

  return (
    <div className="mt-4 border-t border-line pt-4 space-y-4">
      <h3 className="font-semibold text-navy">Restore options</h3>
      <p className="text-sm text-muted">
        Super admin only. Choose a source below, type <strong>RESTORE</strong>, then merge.
        A safety snapshot is saved first. Newer records are not deleted and account passwords are not restored.
        Prefer a separate Neon backup for major disasters. Web restore limit is about 4 MB for pasted/uploaded JSON.
      </p>

      <div className="rounded-lg border border-line bg-white/70 p-3 space-y-2">
        <h4 className="text-sm font-semibold text-navy">1. Restore from database snapshots</h4>
        <p className="text-xs text-muted">Daily scheduled snapshots, pre-restore safety copies, and recent manual exports stored in this database.</p>
        {!snapshotsLoaded ? <p className="text-sm text-muted">Loading snapshots…</p> : null}
        {snapshotsLoaded && !snapshots.length ? <p className="text-sm text-muted">No in-database snapshots yet. They appear after the daily cron runs or after a manual export / restore.</p> : null}
        <ul className="space-y-2">
          {snapshots.map((snap) => {
            const selected = selectedDbId === snap.id && !payload;
            const label = `${snap.kind} · ${new Date(snap.createdAt).toLocaleString()}`;
            return (
              <li key={snap.id} className={`flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm ${selected ? "border-navy bg-sky-50" : "border-line"}`}>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-navy">{label}</p>
                  <p className="truncate text-xs text-muted">{snap.note || snap.id}</p>
                </div>
                <button
                  className={btnGhost}
                  type="button"
                  onClick={() => {
                    const blob = new Blob([snap.payload], { type: "application/json" });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement("a");
                    link.href = url;
                    link.download = `kiwanja-${snap.kind}-${new Date(snap.createdAt).toISOString().slice(0, 10)}.json`;
                    link.click();
                    URL.revokeObjectURL(url);
                    flash("Snapshot downloaded.");
                  }}
                >
                  Download
                </button>
                <button
                  className={btnClass}
                  type="button"
                  onClick={() => {
                    setSelectedDbId(snap.id);
                    setPayload(snap.payload);
                    setSourceLabel(`Database: ${label}`);
                    flash(`Selected database snapshot (${snap.kind}). Type RESTORE to merge it.`);
                  }}
                >
                  Use for restore
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="rounded-lg border border-line bg-white/70 p-3 space-y-2">
        <h4 className="text-sm font-semibold text-navy">2. Upload a JSON or ZIP file</h4>
        <p className="text-xs text-muted">Use a file from email, a previous download, or another machine. ZIP files are opened automatically.</p>
        <input
          className="block text-sm"
          type="file"
          accept="application/json,.json,application/zip,.zip"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (file.size > 4_000_000) {
              flash("Backup must be 4 MB or smaller for web restore; use a database-level restore for larger files.", true);
              return;
            }
            try {
              let text: string;
              if (file.name.toLowerCase().endsWith(".zip") || file.type === "application/zip") {
                const files = unzipSync(new Uint8Array(await file.arrayBuffer()));
                const jsonEntry = Object.entries(files).find(([name]) => name.toLowerCase().endsWith(".json"));
                if (!jsonEntry) throw new Error("The ZIP backup does not contain a JSON backup file.");
                text = strFromU8(jsonEntry[1]);
              } else {
                text = await file.text();
              }
              if (text.length > 4_000_000) throw new Error("The extracted backup is larger than the 4 MB web-restore limit.");
              setPayload(text);
              setSelectedDbId(null);
              setSourceLabel(`File: ${file.name}`);
              flash("Backup file loaded. Type RESTORE only when you are ready.");
            } catch (error) {
              flash(errText(error), true);
            }
          }}
        />
      </div>

      <div className="rounded-lg border border-line bg-white/70 p-3 space-y-2">
        <h4 className="text-sm font-semibold text-navy">3. Paste JSON</h4>
        <p className="text-xs text-muted">Paste the full backup JSON (for example copied from an email attachment opened as text).</p>
        <textarea
          className={inputClass + " min-h-28 font-mono text-xs"}
          value={payload}
          placeholder='{"format":"kiwanja-school-backup-v1", ... }'
          onChange={(event) => {
            setPayload(event.target.value);
            setSelectedDbId(null);
            if (event.target.value.trim()) setSourceLabel("Pasted JSON");
            else setSourceLabel("");
          }}
        />
      </div>

      {sourceLabel ? <p className="text-sm text-navy">Selected source: <strong>{sourceLabel}</strong></p> : null}

      <label className="block text-sm">
        Type RESTORE to confirm
        <input className={inputClass + " mt-1 max-w-xs"} value={confirmText} onChange={(event) => setConfirmText(event.target.value)} placeholder="RESTORE" />
      </label>
      <button
        className="inline-flex h-11 items-center justify-center rounded-md border border-bad/40 px-4 text-sm font-semibold text-bad disabled:opacity-50"
        type="button"
        disabled={!canRestore}
        onClick={runRestore}
      >
        {busy ? "Restoring…" : "Restore backup (merge records)"}
      </button>
    </div>
  );
}

function AdmissionNumberFormatCard({ flash }: Pick<Gate, "flash">) {
  const [settings, setSettings] = useState<AdmissionNumberSettings>(DEFAULT_ADMISSION_NUMBER_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { getAdmissionNumberSettings().then((value) => { setSettings(value); setLoaded(true); }).catch((error) => flash(errText(error), true)); }, [flash]);
  return <form className="rounded-xl border border-violet-200 bg-gradient-to-br from-violet-50 via-white to-cyan-50 p-4 space-y-3" onSubmit={async (event) => { event.preventDefault(); try { const saved = await saveAdmissionNumberSettings({ data: settings }); setSettings(saved); flash("Admission-number appearance saved for new learners. Existing numbers were not changed."); } catch (error) { flash(errText(error), true); } }}><p className="text-xs font-bold uppercase tracking-[.18em] text-violet-800">Super Admin · learner identity</p><h2 className="font-serif text-xl text-navy">Admission-number appearance</h2><p className="text-sm text-muted">Set the format automatically assigned to new learners. Existing admission numbers are never rewritten.</p><div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-semibold">Prefix<input className={inputClass + " mt-1"} value={settings.prefix} onChange={(event) => setSettings({ ...settings, prefix: event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12) })} maxLength={12} required /></label><label className="block text-sm font-semibold">Number section width<select className={inputClass + " mt-1"} value={settings.numberDigits} onChange={(event) => setSettings({ ...settings, numberDigits: Number(event.target.value) })}>{[4,5,6,7,8].map((digits) => <option key={digits} value={digits}>{digits} digits</option>)}</select></label></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.includeYear} onChange={(event) => setSettings({ ...settings, includeYear: event.target.checked })} /> Include the current year</label><p className="rounded-lg border border-violet-200 bg-white/80 p-3 font-mono text-lg font-bold text-navy">Example: {formatAdmissionNumberExample(settings)}</p><button className={btnClass} type="submit" disabled={!loaded}>Save admission-number format</button></form>;
}

type WelcomeForm = { title: string; subtitle: string; announcement: string; contact: string; logoData: string; backgroundStart: string; backgroundEnd: string; backgroundMode: string; backgroundEnabled: boolean; rainbowSpeed: number; titleSize: number; fontFamily: string; animationStyle: string; animated: boolean; musicEnabled: boolean; musicUrl: string; highlights: string; certification: string; footerText: string; paragraphColoursEnabled: boolean; paragraphColourInterval: number; introEnabled: boolean; introVariation: string; introDurationMs: number; introRepeatMode: string; introSkipEnabled: boolean; introRevision: number; display: WelcomeDisplayOptions };

function WelcomePageCard({ flash, refresh, onWelcomeChange }: Pick<Gate, "flash" | "refresh" | "onWelcomeChange">) {
  const [form, setForm] = useState<WelcomeForm>({ title: "Kiwanja Ndege JSS", subtitle: "Learner Progress Portal", announcement: "", contact: "", logoData: "", backgroundStart: "#0e2a4a", backgroundEnd: "#245b82", backgroundMode: "specific", backgroundEnabled: true, rainbowSpeed: 12, titleSize: 48, fontFamily: "serif", animationStyle: "aurora", animated: true, musicEnabled: false, musicUrl: "", highlights: "", certification: "© 2026 Certified", footerText: "", paragraphColoursEnabled: true, paragraphColourInterval: 4, introEnabled: true, introVariation: "random", introDurationMs: 5200, introRepeatMode: "once", introSkipEnabled: true, introRevision: 1, display: DEFAULT_WELCOME_DISPLAY });
  const [loaded, setLoaded] = useState(false);
  const [playlistText, setPlaylistText] = useState("");
  const [musicGenre, setMusicGenre] = useState("Mixed");
  const [musicOptions, setMusicOptions] = useState<MusicOptions>(DEFAULT_MUSIC_OPTIONS);
  const [automaticMusic, setAutomaticMusic] = useState(false);
  const [saving, setSaving] = useState(false);
  function updateDisplay(patch: Partial<WelcomeDisplayOptions>) { setForm((current) => ({ ...current, display: { ...current.display, ...patch } })); }
  useEffect(() => { getWelcomePage().then((data) => { setForm({ title: data.title, subtitle: data.subtitle, announcement: data.announcement, contact: data.contact, logoData: data.logoData || "", backgroundStart: data.backgroundStart || "#0e2a4a", backgroundEnd: data.backgroundEnd || "#245b82", backgroundMode: data.backgroundMode || "specific", backgroundEnabled: data.backgroundEnabled ?? true, rainbowSpeed: data.rainbowSpeed || 12, titleSize: data.titleSize || 48, fontFamily: data.fontFamily || "serif", animationStyle: data.animationStyle || "aurora", animated: data.animated ?? true, musicEnabled: data.musicEnabled ?? false, musicUrl: data.musicUrl || "", highlights: data.highlights || "", certification: data.certification || "© 2026 Certified", footerText: data.footerText || "", paragraphColoursEnabled: data.paragraphColoursEnabled ?? true, paragraphColourInterval: data.paragraphColourInterval || 4, introEnabled: data.introEnabled ?? true, introVariation: data.introVariation || "random", introDurationMs: data.introDurationMs || 5200, introRepeatMode: data.introRepeatMode || "once", introSkipEnabled: data.introSkipEnabled ?? true, introRevision: data.introRevision || 1, display: normalizeWelcomeDisplay(data.display) }); const savedMusic = parseMusicSetting(data.musicUrl || ""); setPlaylistText(savedMusic.isPlaylist ? formatPlaylistText(savedMusic.tracks) : ""); setMusicGenre(savedMusic.genre); setMusicOptions(normalizeMusicOptions(savedMusic.options)); setAutomaticMusic(savedMusic.autoSearch); setLoaded(true); }).catch((error) => flash(errText(error), true)); }, [flash]);
  function uploadLogo(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { flash("Choose an image file for the welcome logo.", true); return; }
    if (file.size > 250000) { flash("Use a logo smaller than 250 KB.", true); return; }
    const reader = new FileReader(); reader.onload = () => setForm((current) => ({ ...current, logoData: String(reader.result || "") })); reader.readAsDataURL(file);
  }
  async function saveDesign() {
    if (saving) return;
    setSaving(true);
    try {
      const tracks = parsePlaylistText(playlistText, musicGenre);
      const finalTracks = tracks.length ? tracks : (form.musicUrl && !form.musicUrl.startsWith("{") ? [{ title: "Selected audio", genre: musicGenre, url: form.musicUrl }] : []);
      const musicUrl = automaticMusic ? JSON.stringify({ kind: "kiwanja-auto-music", genre: musicGenre, options: musicOptions }) : finalTracks.length ? JSON.stringify({ kind: "kiwanja-playlist", genre: musicGenre, tracks: finalTracks, options: musicOptions }) : (form.musicUrl.startsWith("{") ? "" : form.musicUrl);
      await saveWelcomePage({ data: { ...form, musicUrl } });
      const latest = await getWelcomePage(true);
      window.dispatchEvent(new CustomEvent("kiwanja-download-settings", { detail: { enabled: latest.display?.downloadOverlayEnabled !== false } }));
      onWelcomeChange?.({ enabled: Boolean(latest.musicEnabled), url: latest.musicUrl || "" });
      flash("Welcome design and music settings saved for the whole school.");
      await refresh();
    } catch (error) {
      flash(errText(error), true);
    } finally {
      setSaving(false);
    }
  }
  const saveButton = (label = "Save welcome design changes") => <button className={btnClass} type="button" disabled={!loaded || saving} onClick={saveDesign}>{saving ? "Saving…" : label}</button>;
  return <form className="rounded-md border border-line bg-card p-4 space-y-3" onSubmit={(event) => { event.preventDefault(); void saveDesign(); }}>
    <h2 className="font-serif text-xl text-navy">Welcome screen designer</h2>
    <p className="text-sm text-muted">Super Admin only. Changes are saved centrally and appear to everyone who opens the site.</p>
    <details className="rounded-lg border-2 border-sky-300 bg-sky-50/70 p-3">
      <summary className="cursor-pointer list-none rounded-lg bg-sky-700 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-sky-800 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 [&::-webkit-details-marker]:hidden"><span className="inline-flex items-center gap-2"><span aria-hidden="true" className="text-lg leading-none">▸</span> Preview all / more welcome-page controls <span className="font-normal text-sky-100">(design, display, animation and Music Studio)</span></span></summary>
      <div className="mt-4 space-y-3">
    <label className="block text-sm">Page title<input className={inputClass + " mt-1"} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required maxLength={100} /></label>
    <label className="block text-sm">Subtitle<input className={inputClass + " mt-1"} value={form.subtitle} onChange={(event) => setForm({ ...form, subtitle: event.target.value })} maxLength={160} /></label>
    <label className="block text-sm">Announcement<textarea className={inputClass + " mt-1 h-24 py-2"} value={form.announcement} onChange={(event) => setForm({ ...form, announcement: event.target.value })} maxLength={2000} /></label>
    <label className="block text-sm">Additional welcome-page details / highlights<textarea className={inputClass + " mt-1 h-24 py-2"} value={form.highlights} onChange={(event) => setForm({ ...form, highlights: event.target.value })} maxLength={3000} /></label>
    <label className="block text-sm">Certification message<input className={inputClass + " mt-1"} value={form.certification} onChange={(event) => setForm({ ...form, certification: event.target.value })} maxLength={200} /></label>
    <label className="block text-sm">Footer details<input className={inputClass + " mt-1"} value={form.footerText} onChange={(event) => setForm({ ...form, footerText: event.target.value })} maxLength={1000} /></label>
    <label className="block text-sm">Public contact details<input className={inputClass + " mt-1"} value={form.contact} onChange={(event) => setForm({ ...form, contact: event.target.value })} maxLength={200} /></label>
    <label className="block text-sm">Welcome screen logo <span className="text-muted">(image up to 250 KB)</span><input className="mt-2 block w-full text-sm" type="file" accept="image/*" onChange={(event) => uploadLogo(event.target.files?.[0])} /></label>
    {form.logoData ? <div className="flex items-center gap-3"><img src={form.logoData} alt="Welcome logo preview" className="size-16 rounded-full bg-white object-contain p-1"/><button className={btnGhost} type="button" onClick={() => setForm({ ...form, logoData: "" })}>Use default logo</button></div> : null}
    <section className="rounded-lg border border-sky-200 bg-sky-50 p-3 space-y-3"><div><h3 className="font-semibold text-navy">Login background colour modes</h3><p className="mt-1 text-xs text-muted">Select or deselect the background. Specific uses your chosen colours, Random chooses a branded pair for each visit, Automatic cycles branded pairs while the login page is open, and Rainbow rotation continuously moves through a vivid multi-colour spectrum.</p></div><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={form.backgroundEnabled} onChange={(event) => setForm({ ...form, backgroundEnabled: event.target.checked })} /> Enable animated login background</label><div className="flex flex-wrap gap-2"><button type="button" className={form.backgroundMode === "specific" ? btnClass : btnGhost} onClick={() => setForm({ ...form, backgroundMode: "specific" })}>Specific colours</button><button type="button" className={form.backgroundMode === "random" ? btnClass : btnGhost} onClick={() => setForm({ ...form, backgroundMode: "random" })}>Random colours</button><button type="button" className={form.backgroundMode === "automatic" ? btnClass : btnGhost} onClick={() => setForm({ ...form, backgroundMode: "automatic" })}>Automatic cycle</button><button type="button" className={form.backgroundMode === "rainbow" ? btnClass : btnGhost} onClick={() => setForm({ ...form, backgroundMode: "rainbow" })}>Rainbow rotation</button></div><label className="block text-sm">Rainbow rotation speed · {form.rainbowSpeed}s per rotation <span className="text-xs text-muted">(lower is faster)</span><input className="mt-2 w-full" type="range" min={4} max={30} step={1} value={form.rainbowSpeed} onChange={(event) => setForm({ ...form, rainbowSpeed: Number(event.target.value) })} disabled={form.backgroundMode !== "rainbow"} /></label>{saveButton("Save background changes")}</section>
    <div className="grid gap-3 sm:grid-cols-2"><label className="flex items-center gap-3 text-sm">Background colour 1<input type="color" value={form.backgroundStart} onChange={(event) => setForm({ ...form, backgroundStart: event.target.value })} /></label><label className="flex items-center gap-3 text-sm">Background colour 2<input type="color" value={form.backgroundEnd} onChange={(event) => setForm({ ...form, backgroundEnd: event.target.value })} /></label></div>
    <label className="block text-sm">Title font size: {form.titleSize}px<input className="mt-2 w-full" type="range" min={28} max={72} step={2} value={form.titleSize} onChange={(event) => setForm({ ...form, titleSize: Number(event.target.value) })} /></label>
    <label className="block text-sm">Font type<select className={inputClass + " mt-1"} value={(form as any).fontFamily || "serif"} onChange={(event) => setForm({ ...form, fontFamily: event.target.value } as any)}>
      <option value="serif">Serif (classic)</option>
      <option value="sans-serif">Sans-serif (modern)</option>
      <option value="Georgia, serif">Georgia</option>
      <option value="Inter, system-ui, sans-serif">Inter / System</option>
      <option value="monospace">Monospace</option>
    </select></label>
    <section className="rounded-lg border border-line bg-paper p-3 space-y-3"><div><h3 className="font-semibold text-navy">Automatic paragraph colours</h3><p className="mt-1 text-xs text-muted">Each announcement and highlights paragraph gets its own colour and automatically changes to the next colour while the welcome page is open.</p></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.paragraphColoursEnabled} onChange={(event) => setForm({ ...form, paragraphColoursEnabled: event.target.checked })} /> Automatically cycle each paragraph colour</label><label className="block text-sm">Change every {form.paragraphColourInterval} seconds<input className="mt-2 w-full" type="range" min={2} max={30} step={1} value={form.paragraphColourInterval} onChange={(event) => setForm({ ...form, paragraphColourInterval: Number(event.target.value) })} /></label></section>
    <label className="block text-sm">Animation style<select className={inputClass + " mt-1"} value={form.animationStyle} onChange={(event) => setForm({ ...form, animationStyle: event.target.value })}><option value="aurora">Aurora gradient</option><option value="ribbons">Moving ribbons</option><option value="pulse">Colour pulse</option><option value="none">Static</option></select></label>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.animated} onChange={(event) => setForm({ ...form, animated: event.target.checked })} /> Use animated welcome colours</label>
    <WelcomeDisplayControls value={form.display} onChange={updateDisplay} />
    <section className="rounded-lg border border-sky-200 bg-sky-50 p-3 space-y-2" aria-labelledby="download-animation-control-title"><div><h3 id="download-animation-control-title" className="font-semibold text-navy">Download feedback animation</h3><p className="mt-1 text-xs text-muted">Show a small animated “preparing your file” notification whenever a school download or export starts. This setting applies to teachers, admins and other portal users.</p></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.display.downloadOverlayEnabled} onChange={(event) => updateDisplay({ downloadOverlayEnabled: event.target.checked })} /> Show animated download progress notification</label></section>
    <div className="rounded-lg border border-line bg-paper p-3">{saveButton("Save welcome display changes")}</div>
    <section className="rounded-lg border border-violet-200 bg-gradient-to-r from-violet-50 to-sky-50 p-3 space-y-3"><div><h3 className="font-semibold text-navy">Animated Kiwanja Ndege loading introduction</h3><p className="mt-1 text-xs text-muted">Control the branded introduction shown before the login page. These settings apply centrally to visitors and do not change the login form or authentication.</p></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.introEnabled} onChange={(event) => setForm({ ...form, introEnabled: event.target.checked })} /> Show the Kiwanja Ndege loading introduction</label><div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm">Variation<select className={inputClass + " mt-1"} value={form.introVariation} onChange={(event) => setForm({ ...form, introVariation: event.target.value })} disabled={!form.introEnabled}><option value="random">Random variation</option><option value="rainbow">Rainbow Light</option><option value="golden">Golden Light</option><option value="neon">Neon</option><option value="rotating">Rotating 3D</option><option value="ultimate">Ultimate Welcome</option></select></label><label className="block text-sm">Duration: {(form.introDurationMs / 1000).toFixed(1)} seconds<input className="mt-2 w-full" type="range" min={1000} max={10000} step={100} value={form.introDurationMs} onChange={(event) => setForm({ ...form, introDurationMs: Number(event.target.value) })} disabled={!form.introEnabled} /></label></div><label className="block text-sm">Display frequency<select className={inputClass + " mt-1"} value={form.introRepeatMode} onChange={(event) => setForm({ ...form, introRepeatMode: event.target.value })} disabled={!form.introEnabled}><option value="once">Once per device (recommended)</option><option value="every_visit">Every visit</option></select></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.introSkipEnabled} onChange={(event) => setForm({ ...form, introSkipEnabled: event.target.checked })} disabled={!form.introEnabled} /> Allow visitors to continue to login immediately</label><button className={btnGhost} type="button" onClick={() => setForm({ ...form, introRevision: form.introRevision + 1 })} disabled={!form.introEnabled}>Replay intro for everyone on next visit</button></section>
    <WelcomeDesignerPreview form={form} />
    <MusicStudioCard musicEnabled={form.musicEnabled} musicUrl={form.musicUrl} automaticMusic={automaticMusic} setAutomaticMusic={setAutomaticMusic} onFormChange={(patch) => setForm((current) => ({ ...current, ...patch }))} playlistText={playlistText} setPlaylistText={setPlaylistText} musicGenre={musicGenre} setMusicGenre={setMusicGenre} musicOptions={musicOptions} setMusicOptions={setMusicOptions} flash={flash} />
    <div className="sticky bottom-3 z-10 rounded-lg border border-navy/15 bg-card/95 p-3 shadow-lg backdrop-blur"><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted">You can save from any section above; publish is also available here.</p>{saveButton("Publish welcome design")}</div></div>
      </div>
    </details>
  </form>;
}

function WelcomeDesignerPreview({ form }: { form: WelcomeForm }) {
  const display = form.display;
  const contentWidth = display.contentWidth === "narrow" ? "14rem" : display.contentWidth === "wide" ? "24rem" : "19rem";
  const palette = form.backgroundMode === "rainbow"
    ? ["#ff1744", "#ff8f00", "#ffe600", "#20d66b", "#00b8ff", "#7048ff", "#e83e8c"]
    : form.backgroundMode === "automatic"
    ? [form.backgroundStart, "#7b2cbf", form.backgroundEnd, "#0f766e", form.backgroundStart]
    : form.backgroundMode === "random"
      ? [form.backgroundStart, form.backgroundEnd, "#7b2cbf", "#be123c"]
      : [form.backgroundStart, form.backgroundEnd];
  const gradient = `linear-gradient(${display.gradientAngle}deg, ${palette.join(", ")})`;
  const paragraphLines = (form.announcement || "Marks, streams, merit lists and report cards stay in one office.").split(/\n\n+/);
  const paragraphColour = (index: number) => form.paragraphColoursEnabled ? `hsl(${(index * 47 + 28) % 360}, 72%, 86%)` : display.bodyTextColor;
  const heroClass = form.backgroundEnabled && form.animated && form.animationStyle !== "none"
    ? `welcome-animated welcome-animation-${form.animationStyle} ${form.backgroundMode === "automatic" ? "welcome-designer-auto" : ""} ${form.backgroundMode === "rainbow" ? "welcome-animation-rainbow" : ""}`
    : "welcome-static";
  return <section className="rounded-xl border border-violet-200 bg-violet-50 p-3 space-y-3" aria-label="Advanced live welcome preview">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold text-navy">Advanced live preview</h3><p className="text-xs text-muted">This simulator updates as you edit and does not publish until you save.</p></div><span className="rounded-full border border-violet-200 bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-violet-800">{form.backgroundMode} · {form.animationStyle}</span></div>
    <div className="grid overflow-hidden rounded-xl border border-black/10 bg-card shadow-card lg:grid-cols-[1.1fr_.9fr]" style={{ minHeight: "23rem" }}>
      <section className={`welcome-hero relative flex min-h-[23rem] flex-col justify-between overflow-hidden px-4 py-4 text-paper ${heroClass}`} style={{ backgroundColor: palette[0], backgroundImage: form.backgroundEnabled ? gradient : "none", backgroundSize: form.animated ? "220% 220%" : "100% 100%", fontFamily: form.fontFamily, "--welcome-rainbow-duration": `${form.rainbowSpeed}s` } as React.CSSProperties}>
        {display.showRibbons ? <div className="welcome-ribbon-field" aria-hidden="true"><span className="welcome-ribbon welcome-ribbon-one" /><span className="welcome-ribbon welcome-ribbon-two" /><span className="welcome-ribbon welcome-ribbon-three" /><span className="welcome-ribbon welcome-ribbon-four" /><span className="welcome-ribbon-orb welcome-ribbon-orb-one" /><span className="welcome-ribbon-orb welcome-ribbon-orb-two" /></div> : null}
        <div className="relative z-10 flex items-center gap-2"><SchoolLogo src={form.logoData || undefined} className="size-8" /><span className="welcome-eyebrow text-[8px] tracking-[.18em]" style={{ color: display.eyebrowColor }}>JUNIOR SECONDARY</span></div>
        <div className="relative z-10 py-4" style={{ maxWidth: contentWidth, marginInline: display.contentAlignment === "center" ? "auto" : undefined, textAlign: display.contentAlignment }}>
          <p className="text-[8px] uppercase tracking-[.18em] opacity-70">Live welcome screen</p>
          <h1 className="welcome-title mt-1 font-serif font-black leading-tight" style={{ color: display.titleColor, fontSize: `${Math.min(form.titleSize * .55, 28)}px`, letterSpacing: `${display.titleLetterSpacing}em`, textShadow: display.titleShadow ? "0 3px 18px rgba(4,16,35,.42)" : "none" }}>{form.title || "School title"}</h1>
          <p className="welcome-subtitle mt-1 text-[10px] font-semibold" style={{ color: display.subtitleColor }}>{form.subtitle || "Learner Progress Portal"}</p>
          <div className="welcome-heading-rule !mt-2"><span /><span /><span /></div>
          <p className="welcome-section-heading !mt-3 !text-[8px]">A brighter school day starts here</p>
          <div className="mt-2 space-y-1">{paragraphLines.slice(0, 3).map((paragraph, index) => <p key={index} className="welcome-copy !text-[10px] leading-relaxed" style={{ color: paragraphColour(index) }}>{paragraph || "\u00a0"}</p>)}</div>
          {form.highlights ? <div className="welcome-highlights mt-3 !p-2"><p className="welcome-section-heading !text-[8px]">School highlights</p><p className="welcome-copy !text-[9px]">{form.highlights.split(/\n\n+/)[0]}</p></div> : null}
          <p className="mt-3 font-serif text-[10px]" style={{ color: display.accentColor }}>Motto · ARISE AND SHINE</p>
        </div>
        <p className="relative z-10 text-[7px] uppercase tracking-[.2em]" style={{ color: display.accentAltColor }}>Secure school office</p>
      </section>
      <section className="welcome-login-panel flex min-h-[23rem] items-center justify-center p-4" style={{ backgroundColor: hexToRgba(display.panelColor, display.panelOpacity) }}>
        <div className="w-full max-w-[13rem]"><div className="flex items-center justify-between gap-2"><h4 className="font-serif text-xl text-navy">Sign in</h4><span className="text-[8px] font-bold uppercase tracking-wide text-muted">Preview</span></div><p className="mt-1 text-[9px] leading-relaxed text-muted">Use the email and password issued by the school.</p><label className="mt-4 block text-[9px] font-medium">Email<div className="mt-1 h-7 rounded-md border border-line bg-white/70" /></label><label className="mt-2 block text-[9px] font-medium">Password<div className="mt-1 h-7 rounded-md border border-line bg-white/70" /></label><div className="mt-3 h-8 rounded-md" style={{ backgroundColor: display.accentColor }} /><div className="mt-2 h-8 rounded-md border border-line bg-white/60" /><p className="mt-3 text-center text-[8px] text-muted">{form.certification || "© 2026 Certified"}</p></div>
      </section>
    </div>
  </section>;
}

function WelcomeDisplayControls({ value, onChange }: { value: WelcomeDisplayOptions; onChange: (patch: Partial<WelcomeDisplayOptions>) => void }) {
  const colors: Array<[keyof Pick<WelcomeDisplayOptions, "titleColor" | "subtitleColor" | "eyebrowColor" | "bodyTextColor" | "accentColor" | "accentAltColor" | "panelColor">, string]> = [["titleColor", "Title colour"], ["subtitleColor", "Subtitle colour"], ["eyebrowColor", "Top label colour"], ["bodyTextColor", "Paragraph colour"], ["accentColor", "Primary accent"], ["accentAltColor", "Secondary accent"], ["panelColor", "Sign-in panel"]];
  return <section className="space-y-3 rounded-lg border border-line bg-paper p-3" aria-labelledby="welcome-display-controls-title"><div><h3 id="welcome-display-controls-title" className="font-semibold text-navy">Welcome display and colour controls</h3><p className="mt-1 text-xs text-muted">These saved controls apply to the public Kiwanja Ndege welcome screen for everyone.</p></div><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{colors.map(([key, label]) => <label key={key} className="flex items-center gap-3 rounded-lg border border-line bg-card p-2 text-xs font-semibold">{label}<input className="ml-auto h-9 w-11 cursor-pointer rounded border-0 bg-transparent p-0" type="color" value={value[key]} onChange={(event) => onChange({ [key]: event.target.value })} /></label>)}</div><div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm">Panel opacity · {Math.round(value.panelOpacity * 100)}%<input className="mt-2 w-full" type="range" min={0.55} max={1} step={0.01} value={value.panelOpacity} onChange={(event) => onChange({ panelOpacity: Number(event.target.value) })} /></label><label className="block text-sm">Gradient angle · {value.gradientAngle}°<input className="mt-2 w-full" type="range" min={0} max={360} step={5} value={value.gradientAngle} onChange={(event) => onChange({ gradientAngle: Number(event.target.value) })} /></label><label className="block text-sm">Content alignment<select className={inputClass + " mt-1"} value={value.contentAlignment} onChange={(event) => onChange({ contentAlignment: event.target.value as WelcomeDisplayOptions["contentAlignment"] })}><option value="left">Left</option><option value="center">Center</option></select></label><label className="block text-sm">Content width<select className={inputClass + " mt-1"} value={value.contentWidth} onChange={(event) => onChange({ contentWidth: event.target.value as WelcomeDisplayOptions["contentWidth"] })}><option value="narrow">Narrow</option><option value="standard">Standard</option><option value="wide">Wide</option></select></label><label className="block text-sm">Title letter spacing · {value.titleLetterSpacing.toFixed(2)}em<input className="mt-2 w-full" type="range" min={-0.08} max={0.12} step={0.005} value={value.titleLetterSpacing} onChange={(event) => onChange({ titleLetterSpacing: Number(event.target.value) })} /></label><div className="space-y-2 pt-1"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.titleShadow} onChange={(event) => onChange({ titleShadow: event.target.checked })} /> Add title shadow</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.showRibbons} onChange={(event) => onChange({ showRibbons: event.target.checked })} /> Show decorative ribbons</label></div></div></section>;
}

const APPEARANCE_LABELS: Array<{ key: keyof AppearancePalette; label: string; description: string }> = [
  { key: "navy", label: "Main brand / headings", description: "Navigation, headings and primary actions" },
  { key: "navy2", label: "Active navigation", description: "Selected sidebar item and secondary navy surfaces" },
  { key: "brass", label: "Secondary / highlight", description: "Highlights and secondary accents" },
  { key: "brassSoft", label: "Soft highlight", description: "Light accent text and badges" },
  { key: "paper", label: "Page background", description: "Main page background" },
  { key: "card", label: "Cards and panels", description: "Content panels and cards" },
  { key: "ink", label: "Main text", description: "Primary text colour" },
  { key: "muted", label: "Muted text", description: "Supporting labels and hints" },
  { key: "line", label: "Borders", description: "Panel and table borders" },
  { key: "good", label: "Success colour", description: "Positive status indicators" },
  { key: "warn", label: "Warning colour", description: "Warnings and attention indicators" },
  { key: "bad", label: "Error colour", description: "Errors and critical indicators" },
  { key: "info", label: "Information colour", description: "Information indicators and progress bars" },
];

function applyAppearance(colors: AppearancePalette) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const cssNames: Record<keyof AppearancePalette, string> = {
    navy: "--color-navy", navy2: "--color-navy-2", brass: "--color-brass", brassSoft: "--color-brass-soft", paper: "--color-paper", card: "--color-card",
    ink: "--color-ink", muted: "--color-muted", line: "--color-line", good: "--color-good",
    warn: "--color-warn", bad: "--color-bad", info: "--color-info",
  };
  (Object.keys(cssNames) as Array<keyof AppearancePalette>).forEach((key) => root.style.setProperty(cssNames[key], colors[key]));
  root.dataset.schoolAppearance = JSON.stringify(colors);
}

function AppearanceColorsCard({ flash }: Pick<Gate, "flash">) {
  const [colors, setColors] = useState<AppearancePalette>(DEFAULT_APPEARANCE);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    getWelcomePage().then((settings) => {
      const next = { ...DEFAULT_APPEARANCE, ...(settings.appearance || {}) } as AppearancePalette;
      setColors(next);
      applyAppearance(next);
      setLoaded(true);
    }).catch(() => {
      applyAppearance(DEFAULT_APPEARANCE);
      setLoaded(true);
    });
  }, []);

  function updateColor(key: keyof AppearancePalette, value: string) {
    const next = { ...colors, [key]: value };
    setColors(next);
    applyAppearance(next);
  }

  async function saveColors() {
    try {
      await saveAppearance({ data: { appearance: colors } });
      flash("Display colours saved centrally for the whole school.");
    } catch (error) {
      flash(errText(error), true);
    }
  }

  async function choosePreset(preset: AppearancePalette) {
    setColors(preset);
    applyAppearance(preset);
    try {
      await saveAppearance({ data: { appearance: preset } });
      flash("Display colour preset applied and saved for the whole school.");
    } catch (error) {
      flash(errText(error), true);
    }
  }

  return <section className="rounded-md border border-line bg-card p-4 space-y-4">
    <div>
      <h2 className="font-serif text-xl text-navy">Display colours and appearance</h2>
      <p className="mt-1 text-sm text-muted">Super admin only. Choose a preset or change each colour with the colour picker. Changes apply immediately and are saved centrally for the welcome page, portal, and every staff device.</p>
    </div>
    <div className="flex flex-wrap gap-2">{DISPLAY_PALETTES.map((preset) => <button key={preset.id} type="button" className={btnGhost} onClick={() => choosePreset(preset.colors)}>{preset.name}</button>)}</div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{APPEARANCE_LABELS.map(({ key, label, description }) => <label key={key} className="flex items-center gap-3 rounded-md border border-line p-3 text-sm">
      <input aria-label={label} className="h-11 w-12 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0" type="color" value={colors[key]} disabled={!loaded} onChange={(event) => updateColor(key, event.target.value)} />
      <span className="min-w-0"><span className="block font-semibold">{label}</span><span className="block text-xs text-muted">{description}</span><span className="mt-1 block font-mono text-xs uppercase">{colors[key]}</span></span>
    </label>)}</div>
    <button className={btnClass} type="button" onClick={saveColors} disabled={!loaded}>Save colour changes</button>
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-line p-3">
      <span className="text-sm font-semibold">Live preview</span>
      <span className="rounded px-3 py-2 text-sm font-semibold text-white" style={{ backgroundColor: colors.navy }}>Main colour</span>
      <span className="rounded px-3 py-2 text-sm font-semibold" style={{ backgroundColor: colors.brass, color: colors.card }}>Highlight</span>
      <span className="rounded border px-3 py-2 text-sm" style={{ backgroundColor: colors.card, borderColor: colors.line, color: colors.ink }}>Card and text</span>
    </div>
    <button className={btnGhost} type="button" onClick={() => choosePreset(DEFAULT_APPEARANCE)}>Reset to Kiwanja classic</button>
  </section>;
}

function WhatsAppGroupCard({ profile, flash, refresh }: { profile: Profile; flash: Gate["flash"]; refresh: Gate["refresh"] }) {
  const [form, setForm] = useState({ enabled: profile.whatsappGroupEnabled, url: profile.whatsappGroupUrl, label: profile.whatsappGroupLabel || `Join ${profile.name} WhatsApp group` });
  return <form className="rounded-md border border-emerald-200 bg-emerald-50/60 p-4 space-y-3" onSubmit={async (event) => { event.preventDefault(); try { await saveProfile({ data: { ...profile, whatsappGroupEnabled: form.enabled, whatsappGroupUrl: form.url, whatsappGroupLabel: form.label } }); flash("Scanned report WhatsApp group settings saved."); await refresh(); } catch (error) { flash(errText(error), true); } }}>
    <h2 className="font-serif text-xl text-navy">Scanned report WhatsApp group</h2><p className="text-sm text-muted">When enabled, scanned public report cards show a clear “Tap to join” link. The group link is not shown when disabled.</p>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.enabled} onChange={(event) => setForm({ ...form, enabled: event.target.checked })} />Show WhatsApp group button on scanned reports</label>
    <input className={inputClass} type="url" placeholder="https://chat.whatsapp.com/..." value={form.url} onChange={(event) => setForm({ ...form, url: event.target.value })} />
    <input className={inputClass} maxLength={100} placeholder={`Join ${profile.name} WhatsApp group`} value={form.label} onChange={(event) => setForm({ ...form, label: event.target.value })} />
    <button className={btnClass} type="submit">Save WhatsApp group setting</button>
  </form>;
}
function ReportOptionsCard({ ws, flash, refresh }: Pick<Gate, "ws" | "flash" | "refresh">) {
  const [count, setCount] = useState(String(ws.profile.reportExamCount || 2));
  const [showInitials, setShowInitials] = useState(Boolean(ws.profile.showTeacherInitials));
  const [showMarkLevels, setShowMarkLevels] = useState(ws.profile.showMarkLevels !== false);
  const [showMarkPoints, setShowMarkPoints] = useState(Boolean(ws.profile.showMarkPoints));
  const [showSubjectInitials, setShowSubjectInitials] = useState(Boolean(ws.profile.showSubjectTeacherInitials));
  const [showRank, setShowRank] = useState(Boolean(ws.profile.showSubjectRank));
  const [showSpotlight, setShowSpotlight] = useState(Boolean(ws.profile.showSubjectSpotlight));
  const [showPrevious, setShowPrevious] = useState(Boolean(ws.profile.showPreviousTerm));
  const [showAttendance, setShowAttendance] = useState(Boolean(ws.profile.showAttendance));
  const [showCustom, setShowCustom] = useState(Boolean(ws.profile.showCustomRemarks));
  const [showStamp, setShowStamp] = useState(ws.profile.showStamp !== false);
  const [stampPosition, setStampPosition] = useState<"lower_left" | "lower_middle" | "top_center">(ws.profile.stampPosition || "lower_middle");
  const savedColors = reportCardColors(ws.profile);
  const levelCodes = [...new Set(ws.bands.map((band) => band.code.trim().toUpperCase()).filter(Boolean))];
  const [reportMarksColor, setReportMarksColor] = useState(savedColors.marks);
  const [reportTotalMarksColor, setReportTotalMarksColor] = useState(savedColors.totalMarks);
  const [reportPointsColor, setReportPointsColor] = useState(savedColors.points);
  const [reportLevelsColor, setReportLevelsColor] = useState(savedColors.levels);
  const [reportPositionColor, setReportPositionColor] = useState(savedColors.positions);
  const [reportLevelColors, setReportLevelColors] = useState(() => reportLevelColorMap(ws.profile, levelCodes));
  const missingInitials = [...new Map(ws.assignments
    .filter((assignment) => (assignment.kind === "subject_teacher" || assignment.kind === "hod") && assignment.subjectId)
    .map((assignment) => {
      const person = ws.staff.find((member) => member.id === assignment.userId);
      return person && !person.initials?.trim() ? [person.id, person.fullName] as const : null;
    })
    .filter((row): row is readonly [string, string] => Boolean(row))).values()];
  return <form className="rounded-md border border-line bg-card p-4 space-y-3" onSubmit={async (event) => {
    event.preventDefault();
    try {
      await saveReportOptions({ data: {
        reportExamCount: Number(count),
        showTeacherInitials: showInitials,
        showMarkLevels,
        showMarkPoints,
        showSubjectTeacherInitials: showSubjectInitials,
        showSubjectRank: showRank,
        showSubjectSpotlight: showSpotlight,
        showPreviousTerm: showPrevious,
        showAttendance,
        showCustomRemarks: showCustom,
        showStamp,
        stampPosition,
        reportMarksColor,
        reportTotalMarksColor,
        reportPointsColor,
        reportLevelsColor,
        reportPositionColor,
        reportLevelColors,
      } });
      flash("Report layout and Analysis colours saved for the whole school."); await refresh();
    } catch (error) { flash(errText(error), true); }
  }}>
    <h2 className="font-serif text-xl text-navy">Advanced report layout</h2>
    <p className="text-xs text-muted">Super Admin controls these school-wide mark-display defaults. Individual Admins can use this card only when the Super Admin grants them the existing <strong>Report card</strong> privilege in Staff.</p>
    <p className="text-sm text-muted">Super admin and deputy super admins can control how many CAT/exam columns appear on report cards. Add the CAT entries under Exams first. New lines below stay off until you tick them, so cards you already print do not change.</p>
    <label className="block text-sm font-medium">Number of CATs/exams to show on report cards
      <select className={inputClass + " mt-1 block w-full max-w-xs"} value={count} onChange={(event) => setCount(event.target.value)}>
        {Array.from({ length: Math.max(1, Math.min(10, ws.exams.length)) }, (_, i) => String(i + 1)).map((n) => <option key={n} value={n}>{n} {Number(n) === 1 ? "CAT" : "CATs"}</option>)}
      </select>
    </label>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showMarkLevels} onChange={(event) => setShowMarkLevels(event.target.checked)} /> Show each CAT/exam mark&apos;s grade level beside the mark</label>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showMarkPoints} onChange={(event) => setShowMarkPoints(event.target.checked)} /> Show each CAT/exam mark&apos;s points beside the mark</label>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showInitials} onChange={(event) => setShowInitials(event.target.checked)} /> Show assigned class-teacher initials after the remarks section</label>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showSubjectInitials} onChange={(event) => setShowSubjectInitials(event.target.checked)} /> Show each subject teacher's initials after that subject's remarks</label>
    <p className="text-xs text-muted">Class-teacher initials stay where they are, after the class-teacher remarks. Subject-teacher initials are different: they sit at the end of each subject row, after that subject's remark. Untick the box to remove them.</p>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showRank} onChange={(event) => setShowRank(event.target.checked)} /> Show each subject's position in the stream</label>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showSpotlight} onChange={(event) => setShowSpotlight(event.target.checked)} /> Show the best subject and the subject that needs attention</label>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showPrevious} onChange={(event) => setShowPrevious(event.target.checked)} /> Show the previous term mean</label>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showAttendance} onChange={(event) => setShowAttendance(event.target.checked)} /> Show attendance, conduct and the class-teacher comment</label>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showCustom} onChange={(event) => setShowCustom(event.target.checked)} /> Use a teacher's own subject remark when one has been written</label>
    {missingInitials.length ? <p className="text-sm text-warn">These subject teachers have no initials yet, so nothing will appear after their subject remarks: {missingInitials.join(", ")}.</p> : null}
    <div className="rounded-md border border-dashed border-brass/60 bg-amber-50/50 p-3 space-y-2">
      <div><h3 className="font-semibold text-navy">Downloaded report rubber stamp</h3><p className="text-xs text-muted">Show or hide the reserved stamp box on downloaded report cards. The school can stamp this area after printing.</p></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showStamp} onChange={(event) => setShowStamp(event.target.checked)} /> Show the rubber-stamp area</label>
      <label className="block text-sm">Stamp position
        <select className={inputClass + " mt-1 block w-full max-w-xs"} value={stampPosition} onChange={(event) => setStampPosition(event.target.value as "lower_left" | "lower_middle" | "top_center")}>
          <option value="lower_middle">Lower middle (Mukuyu layout)</option>
          <option value="lower_left">Lower left</option>
          <option value="top_center">Top centre</option>
        </select>
      </label>
    </div>
    <div className="rounded-md border border-sky-200 bg-sky-50/60 p-3 space-y-3">
      <div><h3 className="font-semibold text-navy">Analysis & report colours</h3><p className="text-xs text-muted">These Mukuyu-style semantic colours are used in Analysis previews and report-card mark presentation. They are saved school-wide.</p></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <ReportColorField label="Marks" value={reportMarksColor} onChange={setReportMarksColor} />
        <ReportColorField label="Total marks" value={reportTotalMarksColor} onChange={setReportTotalMarksColor} />
        <ReportColorField label="Points" value={reportPointsColor} onChange={setReportPointsColor} />
        <ReportColorField label="Levels" value={reportLevelsColor} onChange={setReportLevelsColor} />
        <ReportColorField label="Positions" value={reportPositionColor} onChange={setReportPositionColor} />
      </div>
      {levelCodes.length ? <div><p className="text-sm font-semibold">Grading-level colours</p><div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{levelCodes.map((code) => <ReportColorField key={code} label={code} value={reportLevelColors[code] || reportLevelsColor} onChange={(color) => setReportLevelColors((current) => ({ ...current, [code]: color }))} />)}</div></div> : null}
      <div className="flex flex-wrap items-center gap-2"><div className="flex flex-wrap gap-2 text-[11px] font-semibold">{[["Marks", reportMarksColor], ["Total", reportTotalMarksColor], ["Points", reportPointsColor], ["Levels", reportLevelsColor], ["Positions", reportPositionColor]].map(([label, color]) => <span key={label} className="rounded border border-white px-2 py-1" style={{ color: color as string, backgroundColor: `color-mix(in srgb, ${color as string} 12%, white)` }}>{label}</span>)}</div><button className={btnGhost} type="button" onClick={() => { setReportMarksColor(DEFAULT_REPORT_CARD_COLORS.marks); setReportTotalMarksColor(DEFAULT_REPORT_CARD_COLORS.totalMarks); setReportPointsColor(DEFAULT_REPORT_CARD_COLORS.points); setReportLevelsColor(DEFAULT_REPORT_CARD_COLORS.levels); setReportPositionColor(DEFAULT_REPORT_CARD_COLORS.positions); setReportLevelColors(reportLevelColorMap({}, levelCodes)); }}>Restore default colours</button></div>
    </div>
    <button className={btnClass} type="submit">Save report layout and colour settings</button>
  </form>;
}

function ReportColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="block text-sm">{label}<span className="mt-1 flex items-center gap-2"><input className="h-10 w-14 cursor-pointer rounded border border-line bg-white p-1" type="color" value={value} onChange={(event) => onChange(event.target.value)} /><code className="text-xs text-muted">{value}</code></span></label>;
}

function CalendarCard({ ws, flash, refresh }: Pick<Gate, "ws" | "flash" | "refresh">) {
  const [yearId, setYearId] = useState(ws.profile.activeYearId || ws.years[0]?.id || "");
  const [termId, setTermId] = useState(ws.profile.activeTermId || "t3");
  const [nextYear, setNextYear] = useState("");
  const found = ws.calendars.find((row) => row.yearId === yearId && row.termId === termId);
  const [closing, setClosing] = useState(found?.closingDate ?? "");
  const [opening, setOpening] = useState(found?.openingDate ?? "");
  const [title, setTitle] = useState(found?.reportTitle ?? "");
  const [requirements, setRequirements] = useState(found?.requirements ?? "");
  function load(nextYearId: string, nextTermId: string) {
    const row = ws.calendars.find((item) => item.yearId === nextYearId && item.termId === nextTermId);
    setClosing(row?.closingDate ?? "");
    setOpening(row?.openingDate ?? "");
    setTitle(row?.reportTitle ?? "");
    setRequirements(row?.requirements ?? "");
  }
  return (
    <form className="space-y-3 rounded-md border border-line bg-card p-4" onSubmit={async (event) => {
      event.preventDefault();
      try {
        await saveTermDate({ data: { yearId, termId, closingDate: closing, openingDate: opening, reportTitle: title, requirements } });
        flash("Term dates saved.");
        await refresh();
      } catch (error) { flash(errText(error), true); }
    }}>
      <h2 className="font-serif text-xl text-navy">Years, terms, closing and opening</h2>
      <p className="text-sm text-muted">Four years are ready, from 2024 to 2027. Each has Term 1, Term 2 and Term 3. The current term is what parents see first.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <select className={inputClass} value={yearId} onChange={(event) => { setYearId(event.target.value); load(event.target.value, termId); }}>
          {ws.years.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}
        </select>
        <select className={inputClass} value={termId} onChange={(event) => { setTermId(event.target.value); load(yearId, event.target.value); }}>
          {ws.terms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
        </select>
        <label className="text-sm">Closing date<input className={`${inputClass} mt-1`} value={closing} onChange={(event) => setClosing(event.target.value)} placeholder="23/10/2026" /></label>
        <label className="text-sm">Opening date<input className={`${inputClass} mt-1`} value={opening} onChange={(event) => setOpening(event.target.value)} placeholder="4/1/2027" /></label>
      </div>
      <label className="block text-sm">Report title for this term<input className={`${inputClass} mt-1`} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
      <label className="block text-sm">Requirements for this term<textarea className={`${inputClass} mt-1 h-16 py-2`} value={requirements} onChange={(event) => setRequirements(event.target.value)} /></label>
      <div className="flex flex-wrap gap-2">
        <button className={btnClass} type="submit">Save these dates</button>
        <button className={btnGhost} type="button" onClick={async () => {
          try { await setActivePeriod({ data: { yearId, termId } }); flash("This is now the current term."); await refresh(); }
          catch (error) { flash(errText(error), true); }
        }}>Make this the current term</button>
      </div>
      <div className="flex flex-wrap gap-2 border-t border-line pt-3">
        <input className={`${inputClass} max-w-[10rem]`} placeholder="2028" value={nextYear} onChange={(event) => setNextYear(event.target.value)} />
        <button className={btnGhost} type="button" onClick={async () => {
          try { await addYear({ data: { name: nextYear } }); setNextYear(""); flash("Year added with Term 1, 2 and 3."); await refresh(); }
          catch (error) { flash(errText(error), true); }
        }}>Add a year</button>
        {ws.years.length > 1 ? <button className={btnGhost + " text-bad"} type="button" onClick={async () => {
          if (!confirm(`Delete year ${ws.years.find(y => y.id === yearId)?.name || yearId}? This cannot be undone if no marks exist.`)) return;
          try { await deleteYear({ data: { id: yearId } }); flash("Year deleted."); await refresh(); }
          catch (error) { flash(errText(error), true); }
        }}>Remove selected year</button> : null}
      </div>
    </form>
  );
}

function PasswordCard({ flash }: { flash: Gate["flash"] }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  return (
    <form className="grid gap-3 rounded-md border border-line bg-card p-4 sm:grid-cols-2" onSubmit={async (event) => {
      event.preventDefault();
      try {
        await changePassword({ data: { current, next } });
        setCurrent(""); setNext("");
        flash("Password successfully changed.");
      } catch (error) { flash(errText(error), true); }
    }}>
      <h2 className="font-serif text-xl text-navy sm:col-span-2">Your password</h2>
      <input className={inputClass} type="password" placeholder="Current password" value={current} onChange={(event) => setCurrent(event.target.value)} required />
      <input className={inputClass} type="password" placeholder="New password" value={next} onChange={(event) => setNext(event.target.value)} required />
      <button className={btnClass} type="submit">Update password</button>
    </form>
  );
}

function ProfileCard({ profile, flash, refresh }: { profile: Profile; flash: Gate["flash"]; refresh: () => Promise<void> }) {
  const [form, setForm] = useState(profile);
  const [logoName, setLogoName] = useState("");
  const currentOrigin = typeof window === "undefined" ? "" : window.location.origin;
  const [domainPanelOpen, setDomainPanelOpen] = useState(false);
  const [domainChoice, setDomainChoice] = useState<ReportDomainId>(() => reportDomainSelection(profile.publicBaseUrl, currentOrigin));
  const [customDomain, setCustomDomain] = useState(() => reportDomainSelection(profile.publicBaseUrl) === "custom" ? profile.publicBaseUrl : "");
  const domainPanelRef = useRef<HTMLDivElement>(null);
  const domainOptions = reportDomainOptions(currentOrigin);
  const selectedDomainHost = domainChoice === "custom" ? (reportDomainHost(customDomain) || "your custom domain") : (domainOptions.find((option) => option.id === domainChoice)?.host || reportDomainHost(form.publicBaseUrl, currentOrigin));
  function openDomainPanel() {
    setDomainPanelOpen(true);
    // Move focus into the panel that just opened so the choice is obvious on phones too.
    window.setTimeout(() => domainPanelRef.current?.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.focus(), 50);
  }
  function chooseDomain(id: ReportDomainId) {
    setDomainChoice(id);
    setForm((current) => ({ ...current, publicBaseUrl: reportDomainValue(id, customDomain) }));
  }
  const fields: Array<["name" | "poBox" | "motto" | "headTeacher" | "dos" | "location" | "contact" | "email" | "academicYear" | "termName" | "reportTitle" | "closingDate" | "resumptionDate" | "catNote", string]> = [
    ["name", "School name"], ["poBox", "P.O. Box"], ["motto", "Motto"], ["headTeacher", "Head teacher"],
    ["dos", "DOS"], ["location", "Location"], ["contact", "Contact"], ["email", "School email"],
    ["academicYear", "Academic year"], ["termName", "Term"], ["reportTitle", "Report title"],
    ["closingDate", "Closing date"], ["resumptionDate", "Opening date"], ["catNote", "CAT note"],
  ];
  return (
    <form className="space-y-3 rounded-md border border-line bg-card p-4" onSubmit={async (event) => {
      event.preventDefault();
      if (domainChoice === "custom" && !normalizeReportDomain(customDomain)) { openDomainPanel(); flash("Enter a valid custom domain for the report card, or choose one of the available links.", true); return; }
      try { await saveProfile({ data: { ...form, publicBaseUrl: reportDomainValue(domainChoice, customDomain) } }); flash("School details successfully saved."); await refresh(); }
      catch (error) { flash(errText(error), true); }
    }}>
      <h2 className="font-serif text-xl text-navy">Report card and school details</h2>
      <p className="text-sm text-muted">What you save here is what prints between the two logos. Select the domain below and a panel opens to choose the exact link that appears on report cards and opens from a scanned QR code.</p>
      <div className="flex flex-wrap items-center gap-4 rounded-lg border border-sky-200 bg-sky-50 p-3">
        <img src={form.logoData || "/logo.png"} alt="Report card logo preview" className="size-20 rounded-lg border border-sky-200 bg-white object-contain p-1 shadow-sm" />
        <div className="space-y-2">
          <p className="text-sm font-semibold text-navy">Report card logo</p>
          <p className="text-xs text-muted">Choose any common image logo. Large images are optimized automatically while keeping the report display clear.</p>
          <input id="report-card-logo-upload" className="sr-only" type="file" accept="image/*" onChange={async (event) => {
            const file = event.target.files?.[0];
            event.currentTarget.value = "";
            if (!file) return;
            if (!file.type.startsWith("image/")) { flash("Choose an image file for the report card logo.", true); return; }
            try {
              const raw = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ""));
                reader.onerror = () => reject(reader.error || new Error("Unable to read that image."));
                reader.readAsDataURL(file);
              });
              const compact = await compactReportLogo(raw);
              setForm((current) => ({ ...current, logoData: compact }));
              setLogoName(file.name);
            } catch (error) { flash(errText(error), true); }
          }} />
          <label htmlFor="report-card-logo-upload" className={`${btnClass} inline-flex cursor-pointer items-center gap-2 bg-info hover:bg-navy`}><span aria-hidden="true">▣</span> Choose photo</label>
          <p className="text-xs text-muted">{logoName || (form.logoData ? "Updated logo selected" : "No new logo selected")}</p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map(([key, label]) => (
          <label key={key} className="text-sm">{label}
            <input className={`${inputClass} mt-1`} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
          </label>
        ))}
      </div>
      <div className="rounded-lg border border-sky-200 bg-sky-50 p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-navy">Domain to appear on report card</p>
            <p className="text-xs text-muted">Currently selected: <strong className="text-info">{selectedDomainHost}</strong>. Selecting this opens the link choices.</p>
          </div>
          <button className={btnClass} type="button" aria-expanded={domainPanelOpen} aria-controls="report-domain-panel" onClick={openDomainPanel}>Select domain</button>
        </div>
        {domainPanelOpen ? (
          <div ref={domainPanelRef} id="report-domain-panel" role="tabpanel" aria-label="Choose the specific report-card link" className="mt-3 space-y-2 rounded-lg border border-info/30 bg-card p-3">
            <p className="text-sm font-semibold text-navy">Choose the specific link</p>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Report card domain">
              {domainOptions.map((option) => (
                <label key={option.id} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${domainChoice === option.id ? "border-info bg-sky-50 ring-2 ring-info/30" : "border-line hover:border-info/50"}`}>
                  <input className="mt-1 h-4 w-4 accent-sky-700" type="radio" name="report-card-domain" value={option.id} checked={domainChoice === option.id} onChange={() => chooseDomain(option.id)} />
                  <span>
                    <strong className="block text-sm text-navy">{option.label}</strong>
                    <span className="block break-all text-sm font-semibold text-info">{option.id === "custom" ? (reportDomainHost(customDomain) || "Type your domain below") : option.host}</span>
                    <span className="mt-1 block text-xs text-muted">{option.description}</span>
                  </span>
                </label>
              ))}
            </div>
            {domainChoice === "custom" ? (
              <label className="block text-sm font-medium">Custom domain
                <input className={`${inputClass} mt-1`} value={customDomain} placeholder="school.example.co.ke" onChange={(event) => { setCustomDomain(event.target.value); setForm((current) => ({ ...current, publicBaseUrl: normalizeReportDomain(event.target.value) })); }} />
                <span className="mt-1 block text-xs text-muted">{normalizeReportDomain(customDomain) ? `Report cards will use ${normalizeReportDomain(customDomain)}` : "Enter a valid domain, for example school.example.co.ke"}</span>
              </label>
            ) : null}
            <p className="text-xs text-muted">Preview link: <span className="break-all font-semibold text-info">https://{selectedDomainHost}/?c=learner-code</span>. This choice is saved with “Save report card” and is used on the report card, downloaded PDF, QR code and copied report link.</p>
            <button className={btnGhost} type="button" onClick={() => setDomainPanelOpen(false)}>Done choosing domain</button>
          </div>
        ) : null}
      </div>
      <label className="block text-sm">Mission
        <textarea className={`${inputClass} mt-1 h-20 py-2`} value={form.mission} onChange={(event) => setForm({ ...form, mission: event.target.value })} />
      </label>
      <label className="block text-sm">Vision (prints under the school name)
        <textarea className={`${inputClass} mt-1 h-20 py-2`} value={form.vision} onChange={(event) => setForm({ ...form, vision: event.target.value })} />
      </label>
      <label className="block text-sm">Next-term requirements
        <textarea className={`${inputClass} mt-1 h-16 py-2`} value={form.requirements} onChange={(event) => setForm({ ...form, requirements: event.target.value })} />
      </label>
      <div className="grid gap-3 sm:grid-cols-3"><label className="text-sm">Term 1 display colour<input className="mt-1 block h-10 w-full" type="color" value={form.term1Color || "#1d4e89"} onChange={(event) => setForm({ ...form, term1Color: event.target.value })} /></label><label className="text-sm">Term 2 display colour<input className="mt-1 block h-10 w-full" type="color" value={form.term2Color || "#9a7430"} onChange={(event) => setForm({ ...form, term2Color: event.target.value })} /></label><label className="text-sm">Term 3 display colour<input className="mt-1 block h-10 w-full" type="color" value={form.term3Color || "#1f7a4d"} onChange={(event) => setForm({ ...form, term3Color: event.target.value })} /></label></div>
      <label className="block text-sm">Greeting on the report
        <input className={`${inputClass} mt-1`} value={form.greeting} onChange={(event) => setForm({ ...form, greeting: event.target.value })} />
      </label>
      <label className="block text-sm">Note to the learner
        <input className={`${inputClass} mt-1`} value={form.homeNote} onChange={(event) => setForm({ ...form, homeNote: event.target.value })} />
      </label>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={domainPanelOpen} onChange={(event) => event.target.checked ? openDomainPanel() : setDomainPanelOpen(false)} /> Domain</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.showQr} onChange={(event) => setForm({ ...form, showQr: event.target.checked })} /> QR code</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.showChart} onChange={(event) => setForm({ ...form, showChart: event.target.checked })} /> Subject chart</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.showRemarks} onChange={(event) => setForm({ ...form, showRemarks: event.target.checked })} /> Remarks</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.showPositions} onChange={(event) => setForm({ ...form, showPositions: event.target.checked })} /> Stream and gender positions</label>
      </div>
      <button className={btnClass} type="submit">Save report card</button>
    </form>
  );
}

function LinkPreviewLogoCard({ profile, flash, refresh }: { profile: Profile; flash: Gate["flash"]; refresh: () => Promise<void> }) {
  const [logo, setLogo] = useState(profile.linkLogoData || "");
  const [logoName, setLogoName] = useState("");
  const [busy, setBusy] = useState(false);
  const preview = logo || "/kiwanja-ndege-report-logo-v2.png";

  async function choose(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { flash("Choose an image file for the link-preview logo.", true); return; }
    try {
      const raw = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(reader.error || new Error("Unable to read that image."));
        reader.readAsDataURL(file);
      });
      const compact = await compactReportLogo(raw);
      if (compact.length > 1000000) { flash("That image is still too large after optimization. Choose a smaller image.", true); return; }
      setLogo(compact);
      setLogoName(file.name);
    } catch (error) { flash(errText(error), true); }
  }

  async function save() {
    setBusy(true);
    try {
      await saveProfile({ data: { ...profile, linkLogoData: logo } });
      flash("Link-preview logo saved. New WhatsApp and social previews will use this logo.");
      await refresh();
    } catch (error) { flash(errText(error), true); }
    finally { setBusy(false); }
  }

  return <section className="rounded-xl border-2 border-cyan-200 bg-gradient-to-r from-cyan-50 via-white to-blue-50 p-4 space-y-3">
    <p className="text-xs font-bold uppercase tracking-[.18em] text-cyan-800">Public link previews</p>
    <h2 className="font-serif text-xl text-navy">Link-preview logo</h2>
    <p className="text-sm text-muted">This is the logo shown when the portal link is pasted into WhatsApp, Facebook, or another social platform. It is separate from the report-card logo and the installed app icon.</p>
    <div className="flex flex-wrap items-center gap-4 rounded-lg border border-cyan-200 bg-white p-3">
      <img src={preview} alt="Link-preview logo" className="size-28 rounded-full border border-cyan-200 bg-white object-contain p-1 shadow-sm" />
      <div className="space-y-2">
        <label className={`${btnClass} inline-flex cursor-pointer items-center gap-2 bg-info hover:bg-navy`}><span aria-hidden="true">▣</span> Choose link logo<input className="sr-only" type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0]; event.currentTarget.value = ""; void choose(file); }} /></label>
        <p className="text-xs text-muted">{logoName || (logo ? "Updated logo selected" : "Using the official Kiwanja Ndege logo with P.O. Box 32 - 50108 Lugari")}</p>
      </div>
    </div>
    <div className="flex flex-wrap gap-2"><button className={btnClass} type="button" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save link-preview logo"}</button><button className={btnGhost} type="button" disabled={busy || !logo} onClick={() => { setLogo(""); setLogoName(""); }}>Restore official logo</button></div>
  </section>;
}


async function compactReportLogo(source: string) {
  if (!source || typeof Image === "undefined" || typeof document === "undefined") return source;
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const value = new Image();
      value.onload = () => resolve(value);
      value.onerror = reject;
      value.src = source;
    });
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    const scale = Math.min(1, 900 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) return source;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const compact = canvas.toDataURL("image/jpeg", 0.92);
    return compact.length < source.length ? compact : source;
  } catch {
    return source;
  }
}

function StreamsCard({ ws, flash, refresh }: Pick<Gate, "ws" | "flash" | "refresh">) {
  const [gradeId, setGradeId] = useState(ws.grades[0]?.id ?? "");
  const [name, setName] = useState("");
  const [teacher, setTeacher] = useState("");
  const streams = ws.streams.filter((stream) => stream.gradeId === gradeId);
  return (
    <section className="rounded-md border border-line bg-card p-4">
      <h2 className="font-serif text-xl text-navy">Streams</h2>
      <p className="mt-1 text-sm text-muted">North and South can be renamed. The class teacher line is what prints on the report card.</p>
      <select className={`${inputClass} mt-3 max-w-xs`} value={gradeId} onChange={(event) => setGradeId(event.target.value)}>
        {ws.grades.map((grade) => <option key={grade.id} value={grade.id}>{grade.name}</option>)}
      </select>
      <ul className="mt-3 space-y-2">
        {streams.map((stream) => <StreamRow key={stream.id} stream={stream} gradeId={gradeId} flash={flash} refresh={refresh} />)}
      </ul>
      <form className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={async (event) => {
        event.preventDefault();
        try { await saveStream({ data: { gradeId, name, classTeacherLabel: teacher } }); setName(""); setTeacher(""); flash("Stream added."); await refresh(); }
        catch (error) { flash(errText(error), true); }
      }}>
        <input className={inputClass} placeholder="New stream name" value={name} onChange={(event) => setName(event.target.value)} required />
        <input className={inputClass} placeholder="Class teacher on reports" value={teacher} onChange={(event) => setTeacher(event.target.value)} />
        <button className={btnClass} type="submit">Add stream</button>
      </form>
    </section>
  );
}

function StreamRow({ stream, gradeId, flash, refresh }: { stream: Gate["ws"]["streams"][number]; gradeId: string; flash: Gate["flash"]; refresh: () => Promise<void> }) {
  const [name, setName] = useState(stream.name);
  const [teacher, setTeacher] = useState(stream.classTeacherLabel);
  return (
    <li className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
      <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
      <input className={inputClass} value={teacher} onChange={(event) => setTeacher(event.target.value)} />
      <button className={btnGhost} type="button" onClick={async () => {
        try { await saveStream({ data: { id: stream.id, gradeId, name, classTeacherLabel: teacher } }); flash("Stream saved."); await refresh(); }
        catch (error) { flash(errText(error), true); }
      }}>Save</button>
      <button className={btnGhost} type="button" onClick={async () => {
        try { await deleteStream({ data: { id: stream.id } }); flash("Stream removed."); await refresh(); }
        catch (error) { flash(errText(error), true); }
      }}>Delete</button>
    </li>
  );
}

function SubjectsCard({ ws, flash, refresh }: Pick<Gate, "ws" | "flash" | "refresh">) {
  const [rows, setRows] = useState(ws.subjects);
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  return (
    <section className="rounded-md border border-line bg-card p-4">
      <h2 className="font-serif text-xl text-navy">Learning areas</h2>
      <div className="mt-3 space-y-2">
        {rows.map((subject, index) => (
          <div key={subject.id} className="grid gap-2 sm:grid-cols-[1fr_8rem_auto]">
            <input className={inputClass} value={subject.name} onChange={(event) => setRows(rows.map((item) => item.id === subject.id ? { ...item, name: event.target.value } : item))} />
            <input className={inputClass} value={subject.shortName} onChange={(event) => setRows(rows.map((item) => item.id === subject.id ? { ...item, shortName: event.target.value, sort: index + 1 } : item))} />
            <button type="button" className="rounded-lg border border-bad/30 px-3 py-2 text-sm font-semibold text-bad" onClick={async () => {
              if (!confirm(`Remove ${subject.name}? This is allowed only when it has no marks or teacher/class assignments.`)) return;
              try { await deleteSubject({ data: { id: subject.id } }); setRows(rows.filter((item) => item.id !== subject.id)); flash(`${subject.name} removed.`); await refresh(); }
              catch (error) { flash(errText(error), true); }
            }}>Remove</button>
          </div>
        ))}
      </div>
      <button className={`${btnClass} mt-3`} type="button" onClick={async () => {
        try { await saveSubjects({ data: { subjects: rows.map((subject, index) => ({ ...subject, sort: index + 1 })) } }); flash("Subjects saved."); await refresh(); }
        catch (error) { flash(errText(error), true); }
      }}>Save subjects</button>
      <form className="mt-4 grid gap-2 sm:grid-cols-[1fr_8rem_auto]" onSubmit={async (event) => {
        event.preventDefault();
        try { await addSubject({ data: { name, shortName } }); setName(""); setShortName(""); flash("Subject added."); await refresh(); }
        catch (error) { flash(errText(error), true); }
      }}>
        <input className={inputClass} placeholder="New learning area" value={name} onChange={(event) => setName(event.target.value)} required />
        <input className={inputClass} placeholder="Short" value={shortName} onChange={(event) => setShortName(event.target.value)} required />
        <button className={btnGhost} type="submit">Add</button>
      </form>
    </section>
  );
}

function ExamsCard({ ws, flash, refresh }: Pick<Gate, "ws" | "flash" | "refresh">) {
  const [rows, setRows] = useState(ws.exams);
  const [newName, setNewName] = useState(`CAT ${ws.exams.length + 1}`);
  return (
    <section className="rounded-md border border-line bg-card p-4">
      <h2 className="font-serif text-xl text-navy">Exams</h2>
      <div className="mt-3 space-y-2">
        {rows.map((exam) => (
          <div key={exam.id} className="flex gap-2">
            <input className={inputClass + " flex-1"} value={exam.name} onChange={(event) => setRows(rows.map((item) => item.id === exam.id ? { ...item, name: event.target.value } : item))} />
            <button type="button" className="text-bad text-sm font-semibold px-2" onClick={async () => {
              if (!confirm(`Remove ${exam.name}? Marks for this CAT will also be deleted.`)) return;
              try { await deleteExam({ data: { id: exam.id } }); flash(`${exam.name} removed.`); await refresh(); }
              catch (error) { flash(errText(error), true); }
            }}>Remove</button>
          </div>
        ))}
      </div>
      <button className={`${btnClass} mt-3`} type="button" onClick={async () => {
        try { await saveExams({ data: { exams: rows.map((exam) => ({ id: exam.id, name: exam.name })) } }); flash("Exam names saved."); await refresh(); }
        catch (error) { flash(errText(error), true); }
      }}>Save exams</button>
      <form className="mt-4 flex flex-wrap gap-2" onSubmit={async (event) => { event.preventDefault(); try { await addExam({ data: { name: newName } }); setNewName(`CAT ${rows.length + 2}`); flash("New CAT/exam added. You can now include it on report cards."); await refresh(); } catch (error) { flash(errText(error), true); } }}>
        <input className={inputClass + " flex-1"} value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="e.g. CAT 3" required />
        <button className={btnGhost} type="submit">Add CAT / exam</button>
      </form>
    </section>
  );
}

function TermCatsCard({ ws, flash, refresh }: Pick<Gate, "ws" | "flash" | "refresh">) {
  const [yearId, setYearId] = useState(ws.profile.activeYearId || ws.years[0]?.id || "");
  const [termId, setTermId] = useState(ws.profile.activeTermId || ws.terms[0]?.id || "");
  const configured = ws.termAssessments.filter((item) => item.yearId === yearId && item.termId === termId);
  const [selected, setSelected] = useState<string[]>(configured.length ? configured.filter((item) => item.active).map((item) => item.examId) : ws.exams.map((exam) => exam.id));
  function load(nextYear: string, nextTerm: string) {
    const rows = ws.termAssessments.filter((item) => item.yearId === nextYear && item.termId === nextTerm);
    setSelected(rows.length ? rows.filter((item) => item.active).map((item) => item.examId) : ws.exams.map((exam) => exam.id));
  }
  return <section className="rounded-md border border-line bg-card p-4 space-y-3">
    <h2 className="font-serif text-xl text-navy">CATs for a specific year and term</h2>
    <p className="text-sm text-muted">Choose which CATs were actually conducted for each period. This list is used by historical report cards and missing-marks checks. If no CAT list is saved for a period, all CATs remain enabled by default.</p>
    <div className="grid gap-2 sm:grid-cols-2"><select className={inputClass} value={yearId} onChange={(event) => { setYearId(event.target.value); load(event.target.value, termId); }}>{ws.years.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}</select><select className={inputClass} value={termId} onChange={(event) => { setTermId(event.target.value); load(yearId, event.target.value); }}>{ws.terms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}</select></div>
    <div className="flex flex-wrap gap-3">{ws.exams.map((exam) => <label key={exam.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.includes(exam.id)} onChange={(event) => setSelected(event.target.checked ? [...selected, exam.id] : selected.filter((id) => id !== exam.id))} />{exam.name}</label>)}</div>
    <button className={btnClass} type="button" onClick={async () => { try { const result = await saveTermAssessments({ data: { yearId, termId, examIds: selected } }); flash(`${result.activeCount} CAT(s) enabled for the selected period.`); await refresh(); } catch (error) { flash(errText(error), true); } }}>Save CATs for this term</button>
  </section>;
}

function MarkEntryControlsCard({ ws, flash, refresh }: Pick<Gate, "ws" | "flash" | "refresh">) {
  const [yearId, setYearId] = useState(ws.profile.activeYearId || ws.years[0]?.id || "");
  const [termId, setTermId] = useState(ws.profile.activeTermId || ws.terms[0]?.id || "");
  const [examId, setExamId] = useState(ws.exams[0]?.id || "");
  const [entryAllowed, setEntryAllowed] = useState(true);
  const [editAllowed, setEditAllowed] = useState(true);
  const [reason, setReason] = useState("");
  const loaded = true;
  // Read the saved lock for the chosen year, term and CAT straight from the workspace so the switches always match what is stored.
  useEffect(() => {
    const saved = ws.markControls.find((row) => row.yearId === yearId && row.termId === termId && row.examId === examId);
    setEntryAllowed(saved ? saved.entryAllowed : true);
    setEditAllowed(saved ? saved.editAllowed : true);
    setReason(saved?.reason ?? "");
  }, [ws.markControls, yearId, termId, examId]);
  return <section className="rounded-md border border-amber-300 bg-card p-4 space-y-3">
    <h2 className="font-serif text-xl text-navy">Lock or allow marks by year, term and CAT</h2>
    <p className="text-sm text-muted">Only the Super Admin and the three Deputy Super Admins can change these controls. The server checks them for both manual entry and Excel/CSV uploads.</p>
    <div className="grid gap-2 sm:grid-cols-3">
      <label className="block text-sm">Academic year<select className={inputClass + " mt-1"} value={yearId} onChange={(event) => setYearId(event.target.value)}>{ws.years.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}</select></label>
      <label className="block text-sm">Term<select className={inputClass + " mt-1"} value={termId} onChange={(event) => setTermId(event.target.value)}>{ws.terms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}</select></label>
      <label className="block text-sm">Specific CAT / exam<select className={inputClass + " mt-1"} value={examId} onChange={(event) => setExamId(event.target.value)}>{ws.exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.name}</option>)}</select></label>
    </div>
    <label className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" checked={entryAllowed} onChange={(event) => setEntryAllowed(event.target.checked)} /><span><strong>Allow new marks to be entered</strong><br/><span className="text-muted">Turn off to block blank/new mark cells for this CAT.</span></span></label>
    <label className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" checked={editAllowed} onChange={(event) => setEditAllowed(event.target.checked)} /><span><strong>Allow existing results to be edited or cleared</strong><br/><span className="text-muted">Turn off to protect results already saved for this CAT.</span></span></label>
    <label className="block text-sm">Reason / instruction (optional)<input className={inputClass + " mt-1"} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={300} placeholder="e.g. Results closed after approval" /></label>
    <div className="rounded bg-paper p-3 text-sm"><strong>Current selection:</strong> {entryAllowed ? "new entry allowed" : "new entry locked"}; {editAllowed ? "existing results editable" : "existing results protected"}.</div>
    <button className={btnClass} type="button" disabled={!loaded || !yearId || !termId || !examId} onClick={async () => { try { await saveMarkControl({ data: { yearId, termId, examId, entryAllowed, editAllowed, reason } }); flash("Mark-entry and editing controls saved for the selected year, term and CAT."); await refresh(); } catch (error) { flash(errText(error), true); } }}>Save mark controls</button>
  </section>;
}

function BandsCard({ bands, flash, refresh }: { bands: Band[]; flash: Gate["flash"]; refresh: () => Promise<void> }) {
  const [rows, setRows] = useState([...bands].sort((a, b) => b.minScore - a.minScore));
  function edit(index: number, patch: Partial<Band>) {
    setRows(rows.map((row, i) => i === index ? { ...row, ...patch } : row));
  }
  return (
    <section className="rounded-md border border-line bg-card p-4">
      <h2 className="font-serif text-xl text-navy">Grading scale</h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="text-xs text-muted"><tr><th>From</th><th>Level</th><th>Pts</th><th>Subject remark</th><th>Head teacher</th><th>Class teacher</th></tr></thead>
          <tbody>
            {rows.map((band, index) => (
              <tr key={band.code + index}>
                {(["minScore", "code", "points", "subjectRemark", "headRemark", "classRemark"] as const).map((key) => (
                  <td key={key} className="py-1 pr-2">
                    <input className={inputClass} value={String(band[key])} onChange={(event) => edit(index, { [key]: key === "minScore" || key === "points" ? Number(event.target.value) : event.target.value })} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className={`${btnClass} mt-3`} type="button" onClick={async () => {
        try { await saveBands({ data: { bands: rows } }); flash("Grading scale saved."); await refresh(); }
        catch (error) { flash(errText(error), true); }
      }}>Save grading scale</button>
    </section>
  );
}

function RoleAccessCard({ ws, flash, refresh }: { ws: Workspace; flash: Gate["flash"]; refresh: Gate["refresh"] }) {
  const [policy, setPolicy] = useState<RoleAccessPolicy>(ws.roleAccess);
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [unlockAllPending, setUnlockAllPending] = useState(false);
  useEffect(() => setPolicy(ws.roleAccess), [ws.roleAccess]);
  const canEditAll = ws.me.role === "super_admin";
  const canEditParent = canEditAll || (ws.me.role === "admin" && (ws.me.isDeputy || ws.me.privSettings));
  const labels: Record<AccessArea, string> = { reports: "Report cards", analysis: "Analysis", marklists: "Mark lists", familyResults: "Parent/student results", music: "Music player" };
  const groupLabels: Record<string, string> = { admin: "Admin", teacher: "Teacher", parent: "Parent / guardian", student: "Student", qr_guest: "QR guest" };
  function update(group: typeof ACCESS_GROUPS[number], area: AccessArea, key: "view" | "download", value: boolean) {
    setPolicy((current) => ({ ...current, [group]: { ...current[group], [area]: { ...current[group][area], [key]: value, ...(key === "view" && !value ? { download: false } : {}) } } }));
  }
  async function save(unlockAll = false) {
    setBusy(true);
    try {
      if (unlockAll) await unlockAllPublicReports();
      else await saveRoleAccessPolicy({ data: policy });
      await refresh();
      flash("Role-group viewing and download permissions saved.");
      return true;
    } catch (error) { flash(errText(error), true); return false; }
    finally { setBusy(false); }
  }
  const criticalChanges = ACCESS_GROUPS.flatMap((group) => ACCESS_AREAS.flatMap((area) => (area === "music" ? (["view"] as const) : (["view", "download"] as const)).filter((key) => policy[group][area][key] !== ws.roleAccess[group][area][key]).map((key) => `${groupLabels[group]} · ${labels[area]} · ${key === "view" ? "Access" : "Download"}: ${policy[group][area][key] ? "On" : "Off"}`)));
  const visibleCriticalChanges = criticalChanges.slice(0, 6);
  return <section className="rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50 to-sky-50 p-4 space-y-3">
    <div><h2 className="font-serif text-xl text-navy">Role-group access</h2><p className="text-sm text-muted">Super Admin controls every group, including who can use the Music icon and choose from the school's playlists, radio and music sources. An administrator with the assigned Settings privilege can control the Parent / guardian view and download permissions only.</p></div>
    <div className="overflow-x-auto rounded-lg border border-line bg-card"><table className="min-w-[720px] w-full text-sm"><thead><tr className="border-b border-line text-left"><th className="p-2">Group</th>{ACCESS_AREAS.map((area) => <th className="p-2" key={area}>{labels[area]}</th>)}</tr></thead><tbody>{ACCESS_GROUPS.map((group) => <tr className="border-b border-line last:border-0" key={group}><td className="p-2 font-medium">{groupLabels[group]}</td>{ACCESS_AREAS.map((area) => <td className="p-2" key={area}>{area === "music" ? <label className="inline-flex items-center gap-1"><input type="checkbox" checked={policy[group][area].view} disabled={!canEditAll} onChange={(event) => update(group, area, "view", event.target.checked)} /> Allow music</label> : <><label className="mr-3 inline-flex items-center gap-1"><input type="checkbox" checked={policy[group][area].view} disabled={!canEditAll && !(canEditParent && group === "parent")} onChange={(event) => update(group, area, "view", event.target.checked)} /> View</label><label className="inline-flex items-center gap-1"><input type="checkbox" checked={policy[group][area].download} disabled={!policy[group][area].view || (!canEditAll && !(canEditParent && group === "parent"))} onChange={(event) => update(group, area, "download", event.target.checked)} /> Download</label></>}</td>)}</tr>)}</tbody></table></div>
    <section className="rounded-lg border border-info/30 bg-sky-50/70 p-3 space-y-3" aria-labelledby="qr-access-lock-title"><div><h3 id="qr-access-lock-title" className="font-semibold text-navy">Public QR report access</h3><p className="text-sm text-muted">Only the Super Admin can control whether families can open reports using a QR code or link.</p></div><div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Public QR report access setting"><label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${!policy.qr_guest.reports.view ? "border-rose-400 bg-rose-50 ring-2 ring-rose-200" : "border-line bg-card hover:border-rose-300"}`}><input className="mt-1 h-4 w-4 accent-rose-600" type="radio" name="qr-report-access" checked={!policy.qr_guest.reports.view} disabled={!canEditAll} onChange={() => update("qr_guest", "reports", "view", false)} /><span><strong className="text-rose-800">Lock public reports</strong><span className="mt-1 block text-xs text-muted">Block public QR codes and report links from opening report cards.</span></span></label><label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${policy.qr_guest.reports.view ? "border-emerald-400 bg-emerald-50 ring-2 ring-emerald-200" : "border-line bg-card hover:border-emerald-300"}`}><input className="mt-1 h-4 w-4 accent-emerald-600" type="radio" name="qr-report-access" checked={policy.qr_guest.reports.view} disabled={!canEditAll} onChange={() => update("qr_guest", "reports", "view", true)} /><span><strong className="text-emerald-800">Unlock public reports</strong><span className="mt-1 block text-xs text-muted">Allow valid learner QR codes and report links to open reports.</span></span></label></div><div className="flex flex-wrap items-center gap-2"><button className={btnClass} type="button" disabled={!canEditAll || busy} onClick={() => { update("qr_guest", "reports", "view", true); setUnlockAllPending(true); setConfirmOpen(true); }}>Unlock all public reports</button><span className="text-xs text-muted">Use this button even when the status already says UNLOCKED; it repairs and saves the server setting after confirmation.</span></div><p className="text-xs text-muted">Current status: <strong className={policy.qr_guest.reports.view ? "text-emerald-700" : "text-rose-700"}>{policy.qr_guest.reports.view ? "UNLOCKED" : "LOCKED"}</strong>. Your choice is applied only after you press “Save role-group access.” The server enforces the setting; it does not delete report cards or learner QR codes.</p></section>
    <button className={btnClass} type="button" disabled={!canEditParent || busy} onClick={() => setConfirmOpen(true)}>{busy ? "Saving…" : "Save role-group access"}</button>
    {confirmOpen ? <div className="fixed inset-0 z-50 grid place-items-center bg-navy/50 px-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) { setConfirmOpen(false); setUnlockAllPending(false); } }}><div className="w-full max-w-lg rounded-xl border border-line bg-card p-5 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="role-access-confirm-title"><h3 id="role-access-confirm-title" className="font-serif text-xl text-navy">Confirm role-group access changes</h3><p className="mt-2 text-sm text-muted">Review the critical access changes below before saving. The list is limited to six items.</p>{visibleCriticalChanges.length ? <ul className="mt-3 space-y-1 rounded-lg border border-line bg-paper p-3 text-sm">{visibleCriticalChanges.map((change) => <li key={change}>• {change}</li>)}</ul> : <p className="mt-3 rounded-lg border border-line bg-paper p-3 text-sm text-muted">No critical permission changes detected.</p>}{criticalChanges.length > 6 ? <p className="text-xs text-muted">{criticalChanges.length - 6} additional permission change(s) will also be saved.</p> : null}<p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-muted">This includes the public QR report setting: <strong>{policy.qr_guest.reports.view ? "UNLOCKED — valid QR links can open reports" : "LOCKED — public QR links will be blocked"}</strong>. No learner records, report cards, or learner QR codes will be deleted.</p><div className="mt-5 flex justify-end gap-2"><button className={btnGhost} type="button" disabled={busy} onClick={() => { setConfirmOpen(false); setUnlockAllPending(false); }}>Cancel</button><button className={btnClass} type="button" disabled={busy} onClick={async () => { if (await save(unlockAllPending)) { setConfirmOpen(false); setUnlockAllPending(false); } }}>{busy ? "Saving…" : "Confirm and save"}</button></div></div></div> : null}
  </section>;
}

function QrFeedbackSettingsCard({ flash }: Pick<Gate, "flash">) {
  const [settings, setSettings] = useState<{ recipientScope: "teacher" | "class_teacher" | "admin" | "super_admin"; allowTeacherSelection: boolean; autoreplyEnabled: boolean }>({ recipientScope: "class_teacher", allowTeacherSelection: true, autoreplyEnabled: false });
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { getQrFeedbackSettings().then((value) => { setSettings(value as typeof settings); setLoaded(true); }).catch((error) => flash(errText(error), true)); }, [flash]);
  async function save() {
    setBusy(true);
    try { await saveQrFeedbackSettings({ data: settings }); flash("Parent feedback routing settings saved."); }
    catch (error) { flash(errText(error), true); }
    finally { setBusy(false); }
  }
  if (!loaded) return null;
  return <section className="rounded-xl border border-cyan-200 bg-gradient-to-r from-cyan-50 to-sky-50 p-4 space-y-3"><div><h2 className="font-serif text-xl text-navy">Parent feedback routing</h2><p className="text-sm text-muted">Control who receives messages submitted below public report cards and from the Parent Feedback page.</p></div><label className="block text-sm">Default recipient<select className={inputClass + " mt-1"} value={settings.recipientScope} onChange={(event) => setSettings({ ...settings, recipientScope: event.target.value as typeof settings.recipientScope })}><option value="teacher">Assigned teacher</option><option value="class_teacher">Class teacher</option><option value="admin">Administrators</option><option value="super_admin">Super admin only</option></select></label><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={settings.allowTeacherSelection} onChange={(event) => setSettings({ ...settings, allowTeacherSelection: event.target.checked })} /><span>Allow parents to choose an assigned teacher when teacher routing is active.</span></label><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={settings.autoreplyEnabled} onChange={(event) => setSettings({ ...settings, autoreplyEnabled: event.target.checked })} /><span>Send an automatic receipt when a parent provides an email address.</span></label><button className={btnClass} type="button" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save feedback routing"}</button></section>;
}
