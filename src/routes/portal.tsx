import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { importWithChunkRecovery, isChunkLoadError, recoverFromStaleChunk } from "@/lib/chunk-recovery";
import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, Menu, Palette, SlidersHorizontal, X } from "lucide-react";
import { SchoolLogo } from "@/components/school/logo";
import { getNotificationUnreadCount, getStaffMusic, getWelcomePage, getWorkspace, invalidateWelcomePageCache, logout } from "@/lib/school/api";
import { visibleViews, type Workspace } from "@/lib/school/model";
import { parseMusicSetting, type MusicOptions } from "@/lib/school/music";
import { canActorAccess } from "@/lib/school/role-access";
import { portalPreloadOrder } from "@/lib/school/portal-preload";
import { portalLoadFailureAction } from "@/lib/school/auth-redirect";
import { applyDisplayPreferences, DEFAULT_DISPLAY_PREFERENCES, DISPLAY_PALETTES, readDisplayPreferences, saveDisplayPreferences, type LocalDisplayPreferences } from "@/lib/school/display";

const AnalysisView = lazy(() => importWithChunkRecovery(() => import("@/components/school/analysis-view").then((x) => ({ default: x.AnalysisView }))));
const DashboardView = lazy(() => importWithChunkRecovery(() => import("@/components/school/dashboard-view").then((x) => ({ default: x.DashboardView }))));
const LearnersView = lazy(() => importWithChunkRecovery(() => import("@/components/school/learners-view").then((x) => ({ default: x.LearnersView }))));
const MailView = lazy(() => importWithChunkRecovery(() => import("@/components/school/mail-view").then((x) => ({ default: x.MailView }))));
const MarklistsView = lazy(() => importWithChunkRecovery(() => import("@/components/school/marklists-view").then((x) => ({ default: x.MarklistsView }))));
const MarksView = lazy(() => importWithChunkRecovery(() => import("@/components/school/marks-view").then((x) => ({ default: x.MarksView }))));
const ReportsView = lazy(() => importWithChunkRecovery(() => import("@/components/school/reports-view").then((x) => ({ default: x.ReportsView }))));
const ResultsView = lazy(() => importWithChunkRecovery(() => import("@/components/school/results-view").then((x) => ({ default: x.ResultsView }))));
const SettingsView = lazy(() => importWithChunkRecovery(() => import("@/components/school/settings-view").then((x) => ({ default: x.SettingsView }))));
const StaffView = lazy(() => importWithChunkRecovery(() => import("@/components/school/staff-view").then((x) => ({ default: x.StaffView }))));
const TimetableView = lazy(() => importWithChunkRecovery(() => import("@/components/school/timetable-view").then((x) => ({ default: x.TimetableView }))));
const SchoolServicesView = lazy(() => importWithChunkRecovery(() => import("@/components/school/school-services-view").then((x) => ({ default: x.SchoolServicesView }))));
const ParentFeedbackView = lazy(() => importWithChunkRecovery(() => import("@/components/school/parent-feedback-view").then((x) => ({ default: x.ParentFeedbackView }))));
const NotificationsView = lazy(() => importWithChunkRecovery(() => import("@/components/school/notifications-view").then((x) => ({ default: x.NotificationsView }))));
const StudentsProgressView = lazy(() => importWithChunkRecovery(() => import("@/components/school/students-progress-view").then((x) => ({ default: x.StudentsProgressView }))));
const StaffMusicDock = lazy(() => importWithChunkRecovery(() => import("@/components/school/music-dock").then((x) => ({ default: x.StaffMusicDock }))));
const HolidayCalendar = lazy(() => importWithChunkRecovery(() => import("@/components/school/holiday-calendar").then((m) => ({ default: m.HolidayCalendar }))));
const VIEW_PRELOAD: Record<string, () => Promise<unknown>> = {
  home: () => import("@/components/school/dashboard-view"), learners: () => import("@/components/school/learners-view"),
  marks: () => import("@/components/school/marks-view"), analysis: () => import("@/components/school/analysis-view"),
  "students-progress": () => import("@/components/school/students-progress-view"), reports: () => import("@/components/school/reports-view"),
  marklists: () => import("@/components/school/marklists-view"), staff: () => import("@/components/school/staff-view"),
  mail: () => import("@/components/school/mail-view"), timetable: () => import("@/components/school/timetable-view"),
  services: () => import("@/components/school/school-services-view"), feedback: () => import("@/components/school/parent-feedback-view"),
  notifications: () => import("@/components/school/notifications-view"), settings: () => import("@/components/school/settings-view"),
  results: () => import("@/components/school/results-view"), calendar: () => import("@/components/school/holiday-calendar"),
};
const LABELS: Record<string, string> = {
  home: "Overview",
  calendar: "📅 Calendar",
  learners: "Learners",
  marks: "Enter marks",
  analysis: "Analysis",
  "students-progress": "Students progress",
  reports: "Report cards",
  marklists: "Mark lists",
  staff: "Staff",
  mail: "Mail log",
  timetable: "Timetable",
  services: "School Services",
  feedback: "Parent Feedback",
  notifications: "Notifications",
  settings: "Settings",
  results: "My results",
};

const preloadedViews = new Set<string>();
function preloadView(item: string) {
  if (preloadedViews.has(item)) return;
  preloadedViews.add(item);
  void VIEW_PRELOAD[item]?.().catch((error) => { preloadedViews.delete(item); if (isChunkLoadError(error)) recoverFromStaleChunk(); });
}
const ViewSkeleton = memo(function ViewSkeleton({ label }: { label: string }) {
  return <div className="portal-view-skeleton" role="status" aria-label={`Opening ${label}`}>
    <p className="text-sm font-semibold text-navy">Opening {label}…</p>
    <div className="kiwanja-loading-track" aria-hidden="true"><span /></div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2" aria-hidden="true">{[0,1,2,3].map((i)=><div key={i} className="portal-skeleton-card" />)}</div>
  </div>;
});

export const Route = createFileRoute("/portal")({
  validateSearch: (search: Record<string, unknown>) => ({
    view: typeof search.view === "string" ? search.view : "home",
  }),
  component: PortalPage,
});

function PortalPage() {
  const navigate = useNavigate();
  const { view } = Route.useSearch();
  const [ws, setWs] = useState<Workspace | null>(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState(false);
  const [staffMusic, setStaffMusic] = useState<{ enabled: boolean; url: string; options?: Partial<MusicOptions> }>({ enabled: false, url: "" });
  const [display, setDisplay] = useState<LocalDisplayPreferences>(DEFAULT_DISPLAY_PREFERENCES);
  const [displaySettingsOpen, setDisplaySettingsOpen] = useState(false);
  const [displayEnhancements, setDisplayEnhancements] = useState<Record<string, boolean>>({ gradients: true, accents: true, shadows: true, rounded: true, stripes: true, focus: true, tapTargets: true, contrast: false, print: false, sticky: true, hover: true, status: true, ribbons: true, reportHighlights: true, animatedWelcome: true });
  const displayControlsRef = useRef<HTMLDivElement>(null);
  const [pendingView, setPendingView] = useState<string | null>(null);
  const notificationBaseline = useRef<number | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationPopupCount, setNotificationPopupCount] = useState<number | null>(null);

  const refreshInFlight = useRef<Promise<void> | null>(null);
  const refresh = useCallback(async () => {
    if (refreshInFlight.current) return refreshInFlight.current;
    refreshInFlight.current = getWorkspace()
      .then((workspace) => { setWs(workspace); setLoadError(""); })
      .finally(() => { refreshInFlight.current = null; });
    return refreshInFlight.current;
  }, []);

  const loadWorkspace = useCallback(() => {
    setLoadError("");
    return refresh().catch((error: unknown) => {
      // Only a real auth failure returns to sign-in. Bouncing on any error
      // looped signed-in users: / saw their session and sent them back here.
      if (portalLoadFailureAction(error) === "sign-in") {
        navigate({ to: "/", search: { c: undefined } });
      } else {
        setLoadError(error instanceof Error ? error.message : "The portal could not load. Check your connection and try again.");
      }
    });
  }, [refresh, navigate]);

  useEffect(() => {
    void loadWorkspace();
    const applyMusic = (enabled: boolean, url: string) => {
      const music = parseMusicSetting(url || "");
      setStaffMusic({ enabled, url: url || "", options: music.options });
    };
    const loadMusic = () => getStaffMusic({ data: { refresh: Date.now() } }).then((settings) => {
      if (settings.url) applyMusic(Boolean(settings.enabled), settings.url);
      else return getWelcomePage().then((fallback) => applyMusic(Boolean(fallback.musicEnabled), fallback.musicUrl || ""));
    }).catch(() => getWelcomePage().then((fallback) => applyMusic(Boolean(fallback.musicEnabled), fallback.musicUrl || "")).catch(() => undefined));
    void loadMusic();
    let lastMusicLoad = Date.now();
    const loadMusicThrottled = () => { if (Date.now() - lastMusicLoad < 300_000) return; lastMusicLoad = Date.now(); void loadMusic(); };
    const interval = window.setInterval(() => { if (document.visibilityState === "visible") loadMusicThrottled(); }, 900_000);
    const handleVisibility = () => { if (document.visibilityState === "visible") loadMusicThrottled(); };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => { window.clearInterval(interval); document.removeEventListener("visibilitychange", handleVisibility); };
  }, [loadWorkspace]);

  useEffect(() => {
    const preferences = readDisplayPreferences();
    setDisplay(preferences);
    applyDisplayPreferences(preferences);
  }, []);

  useEffect(() => {
    if (!display.automaticColourChange) return;
    const timer = window.setInterval(() => {
      setDisplay((current) => {
        const choices = DISPLAY_PALETTES.filter((palette) => palette.id !== current.theme);
        const next = choices[Math.floor(Math.random() * choices.length)] ?? DISPLAY_PALETTES[0];
        const updated = { ...current, theme: next.id };
        saveDisplayPreferences(updated);
        return updated;
      });
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [display.automaticColourChange]);

  useEffect(() => {
    if (!ws || !["teacher", "admin", "super_admin"].includes(ws.me.role)) return;
    let active = true;
    const loadUnread = async () => {
      try {
        const result = await getNotificationUnreadCount();
        if (!active) return;
        const count = Number(result.count || 0);
        setUnreadNotifications(count);
        if (notificationBaseline.current == null) {
          notificationBaseline.current = count;
          if (count > 0) setNotificationPopupCount(count);
        } else if (count > notificationBaseline.current) {
          notificationBaseline.current = count;
          setNotificationPopupCount(count);
        } else {
          notificationBaseline.current = count;
        }
      } catch { /* Keep the portal usable if a background count check fails. */ }
    };
    void loadUnread();
    let lastUnreadLoad = Date.now();
    const loadUnreadThrottled = () => { if (Date.now() - lastUnreadLoad < 30_000) return; lastUnreadLoad = Date.now(); void loadUnread(); };
    const refreshOnFocus = () => { loadUnreadThrottled(); };
    const refreshWhenOnline = () => { loadUnreadThrottled(); };
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") loadUnreadThrottled(); }, 120_000);
    window.addEventListener("focus", refreshOnFocus);
    window.addEventListener("online", refreshWhenOnline);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshOnFocus);
      window.removeEventListener("online", refreshWhenOnline);
    };
  }, [ws?.me.id, ws?.me.role]);

  useEffect(() => {
    if (!displaySettingsOpen) return;
    const closeOnOutsideTap = (event: PointerEvent) => {
      if (!displayControlsRef.current?.contains(event.target as Node)) setDisplaySettingsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDisplaySettingsOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideTap);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideTap);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [displaySettingsOpen]);

  useEffect(() => {
    setPendingView(null);
  }, [view]);

  // Preload dashboard chunks at idle after login (calendar first), one by
  // one, so tapping a dashboard does not wait for its chunk download.
  useEffect(() => {
    if (!ws) return;
    const order = portalPreloadOrder(visibleViews(ws.me, ws.roleAccess), view);
    let cancelled = false, timer = 0, idle = 0;
    const step = (index: number) => {
      if (cancelled || index >= order.length) return;
      preloadView(order[index]);
      timer = window.setTimeout(() => step(index + 1), 350);
    };
    const start = () => { timer = window.setTimeout(() => step(0), 600); };
    if ("requestIdleCallback" in window) idle = window.requestIdleCallback(start, { timeout: 2500 });
    else start();
    return () => { cancelled = true; window.clearTimeout(timer); if (idle && "cancelIdleCallback" in window) window.cancelIdleCallback(idle); };
  }, [ws?.me.id, ws?.me.role]);

  // Pause expensive background/blur animations while scrolling.
  useEffect(() => {
    let timer = 0, ticking = false;
    const onScroll = () => {
      if (!ticking) { ticking = true; requestAnimationFrame(() => { document.documentElement.classList.add("portal-scrolling"); ticking = false; }); }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => document.documentElement.classList.remove("portal-scrolling"), 160);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); window.clearTimeout(timer); document.documentElement.classList.remove("portal-scrolling"); };
  }, []);

  const onWelcomeChange = useCallback((settings: { enabled: boolean; url: string }) => setStaffMusic({ ...settings, options: parseMusicSetting(settings.url || "").options }), []);
  const flash = useCallback((message: string, bad?: boolean) => {
    if (bad) {
      setError(message);
      setNotice("");
    } else {
      setNotice(message);
      setError("");
    }
    window.setTimeout(() => {
      setError("");
      setNotice("");
    }, 4200);
  }, []);

  function updateDisplay(patch: Partial<LocalDisplayPreferences>) {
    const next = { ...display, ...patch };
    setDisplay(next);
    saveDisplayPreferences(next);
  }
  function chooseRandomPalette() {
    const choices = DISPLAY_PALETTES.filter((palette) => palette.id !== display.theme);
    const palette = choices[Math.floor(Math.random() * choices.length)] ?? DISPLAY_PALETTES[0];
    updateDisplay({ theme: palette.id });
  }

  const paletteIndex = DISPLAY_PALETTES.findIndex((palette) => palette.id === display.theme);
  const nextPalette = DISPLAY_PALETTES[(paletteIndex + 1 + DISPLAY_PALETTES.length) % DISPLAY_PALETTES.length];
  const currentPaletteName = DISPLAY_PALETTES.find((palette) => palette.id === display.theme)?.name ?? "School colours";

  if (!ws) {
    return (
      <main className="grid min-h-screen place-items-center bg-paper">
        <div className="text-center">
          <SchoolLogo className="mx-auto size-20 welcome-logo-animated" />
          <p className="mt-4 font-serif text-lg font-bold text-navy">Kiwanja Ndege JSS</p>
          {loadError ? (
            <>
              <p className="mx-auto mt-2 max-w-sm text-sm text-bad" role="alert">{loadError}</p>
              <div className="mt-4 flex justify-center gap-2">
                <button type="button" className="rounded-md bg-navy px-4 py-2 text-sm font-semibold text-white" onClick={() => void loadWorkspace()}>Try again</button>
                <button type="button" className="rounded-md border border-line bg-card px-4 py-2 text-sm font-semibold text-navy" onClick={() => navigate({ to: "/", search: { c: undefined } })}>Go to sign in</button>
              </div>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-muted" role="status">Opening the school office…</p>
              <div className="kiwanja-loading-track" aria-hidden="true"><span /></div>
            </>
          )}
        </div>
      </main>
    );
  }

  const views = visibleViews(ws.me, ws.roleAccess);
  const current = views.includes(view) ? view : views[0];
  const gate = { ws, refresh, flash, onWelcomeChange };

  return (
    <div className="portal-animated-background min-h-screen bg-paper lg:grid lg:grid-cols-[16rem_1fr]">
      {notificationPopupCount != null ? <section className="fixed right-4 top-4 z-50 w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-violet-300 bg-card p-4 shadow-2xl" role="status" aria-live="polite"><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-violet-700 text-white"><Bell size={18} aria-hidden="true" /></span><div className="min-w-0 flex-1"><p className="font-semibold text-navy">New portal messages</p><p className="mt-1 text-sm text-muted">You have {notificationPopupCount} unread message{notificationPopupCount === 1 ? "" : "s"}.</p><button type="button" className="mt-3 rounded-md bg-violet-700 px-3 py-2 text-sm font-semibold text-white" onClick={() => { setNotificationPopupCount(null); navigate({ to: "/portal", search: { view: "notifications" } }); }}>Open messages</button></div><button type="button" className="text-lg text-muted" aria-label="Dismiss message notification" onClick={() => setNotificationPopupCount(null)}>×</button></div></section> : null}
      <aside className={`${open ? "fixed inset-0 z-20" : "hidden"} bg-navy text-paper lg:sticky lg:top-0 lg:block lg:h-screen`}>
        <div className="flex items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2">
            <SchoolLogo src={ws.profile.logoData || undefined} className="size-10" />
            <div>
              <p className="font-serif text-sm leading-tight">Kiwanja Ndege Portal</p>
              <p className="text-xs text-brass-soft">School office</p>
            </div>
          </div>
          <button className="lg:hidden" type="button" onClick={() => setOpen(false)} aria-label="Close menu">
            <X />
          </button>
        </div>
        <nav className="px-3">
          {views.map((item) => (
            <button
              key={item}
              type="button"
              aria-current={current === item ? "page" : undefined}
              aria-busy={pendingView === item}
              className={`mb-1 flex h-11 w-full items-center rounded-md px-3 text-left text-sm ${current === item ? "bg-navy-2 text-brass-soft" : "text-paper/85"} ${pendingView === item ? "opacity-80" : ""}`}
              onPointerEnter={() => preloadView(item)}
              onPointerDown={() => preloadView(item)}
              onTouchStart={() => preloadView(item)}
              onFocus={() => preloadView(item)}
              onClick={() => {
                setOpen(false);
                if (current !== item) setPendingView(item);
                navigate({ to: "/portal", search: { view: item } });
              }}
            >
              {pendingView === item ? "Opening…" : LABELS[item] ?? item}
            </button>
          ))}
        </nav>
        <div className="mt-6 border-t border-white/10 px-4 py-4 text-xs text-paper/70">
          <p className="font-semibold text-paper">{ws.me.fullName}</p>
          <p>{ws.me.email}</p>
          <button
            className="mt-3 text-sm font-semibold text-brass-soft"
            type="button"
            onClick={async () => {
              await logout(); invalidateWelcomePageCache();
              navigate({ to: "/", search: { c: undefined } });
            }}
          >
            Sign out
          </button>
        </div>
      </aside>
      <div>
        <header className="relative flex items-center justify-between border-b border-line bg-card px-4 py-3 lg:px-8">
          <button className="lg:hidden" type="button" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu />
          </button>
          <p className="text-sm text-muted">
            {ws.profile.termName} {ws.profile.academicYear}
          </p>
          <div className="relative flex items-center gap-2" ref={displayControlsRef}>
            <p className="hidden pr-1 text-sm font-medium sm:block" role="status" aria-live="polite">{pendingView ? `Opening ${LABELS[pendingView] ?? pendingView}…` : LABELS[current]}</p>
            <button type="button" className="relative inline-flex h-10 items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3 text-xs font-semibold text-violet-900 shadow-sm" aria-label={`Notifications${unreadNotifications ? `, ${unreadNotifications} unread` : ""}`} title="Open notifications and messages" onClick={() => navigate({ to: "/portal", search: { view: "notifications" } })}>
              <Bell size={16} aria-hidden="true" /><span className="hidden sm:inline">Messages</span>{unreadNotifications ? <span className="grid min-w-5 place-items-center rounded-full bg-violet-700 px-1.5 py-0.5 text-[10px] text-white">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span> : null}
            </button>
            <button
              type="button"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-card px-3 text-xs font-semibold text-navy shadow-sm"
              aria-label={`One-tap colour change. Current theme: ${currentPaletteName}. Next theme: ${nextPalette.name}.`}
              title={`Tap once to switch to ${nextPalette.name}`}
              onClick={() => updateDisplay({ theme: nextPalette.id })}
            >
              <Palette size={16} aria-hidden="true" />
              <span className="hidden sm:inline">Colour</span>
            </button>
            <button
              type="button"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-card px-3 text-xs font-semibold text-navy shadow-sm"
              aria-expanded={displaySettingsOpen}
              aria-controls="quick-display-controls"
              onClick={() => setDisplaySettingsOpen((value) => !value)}
            >
              <SlidersHorizontal size={16} aria-hidden="true" />
              <span className="hidden sm:inline">Display</span>
            </button>
            {displaySettingsOpen ? <section id="quick-display-controls" className="absolute right-0 top-[calc(100%+0.75rem)] z-40 w-[min(21rem,calc(100vw-1.5rem))] rounded-2xl border border-line bg-card p-4 shadow-2xl" aria-label="Quick display settings">
              <div className="mb-3"><h2 className="font-semibold text-navy">Quick display</h2><p className="text-xs text-muted">Changes apply immediately and are saved on this device.</p></div>
              {(() => {
                const previewPalette = DISPLAY_PALETTES.find((palette) => palette.id === display.theme);
                const previewColors = previewPalette?.colors ?? { navy: "#0e2a4a", info: "#1d4e89", brass: "#9a7430" };
                return <div className={`portal-background-preview mb-3 overflow-hidden rounded-xl p-3 text-white ${display.motion ? `portal-preview-${display.backgroundMotion}` : "portal-preview-still"}`} style={{ background: `linear-gradient(120deg, ${previewColors.navy}, ${previewColors.info}, ${previewColors.brass}, ${previewColors.navy})`, backgroundSize: "240% 240%" }} aria-label="Live overview background preview">
                  <div className="relative z-[1] flex items-center justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-white/70">Overview preview</p><p className="mt-1 text-sm font-semibold">{previewPalette?.name ?? "School colours"}</p></div><span className="rounded-full bg-white/20 px-2 py-1 text-[10px] font-semibold">{display.automaticColourChange ? "Auto change" : display.backgroundMotion === "still" ? "Still" : "Motion on"}</span></div>
                </div>;
              })()}
              <div className="mb-3 grid grid-cols-2 gap-2">
                <label className="rounded-xl border border-line px-3 py-2 text-xs font-semibold">Background motion<select className="mt-1 w-full bg-transparent text-xs" value={display.backgroundMotion} onChange={(event) => updateDisplay({ backgroundMotion: event.target.value as LocalDisplayPreferences["backgroundMotion"] })}><option value="aurora">Aurora drift</option><option value="spectrum">Rainbow spectrum</option><option value="pulse">Soft pulse</option><option value="still">Still background</option></select></label>
                <button type="button" className="rounded-xl border border-line px-3 py-2 text-left text-xs font-semibold" aria-pressed={display.automaticColourChange} onClick={() => updateDisplay({ automaticColourChange: !display.automaticColourChange })}>{display.automaticColourChange ? "Automatic colour: on ✓" : "Automatic colour: off"}<span className="mt-1 block text-[10px] font-normal text-muted">Changes palette every 8 seconds</span></button>
              </div>
              <div className="space-y-2" role="group" aria-label="Choose a colour theme">
                <button type="button" className="flex w-full items-center gap-3 rounded-xl border border-dashed border-violet-300 bg-violet-50 px-3 py-2 text-left text-sm font-semibold text-violet-900" onClick={() => { chooseRandomPalette(); setDisplaySettingsOpen(false); }}>
                  <span className="size-8 shrink-0 rounded-full border border-black/10 bg-[conic-gradient(from_45deg,#ef4444,#f59e0b,#eab308,#22c55e,#06b6d4,#3b82f6,#8b5cf6,#ef4444)]" aria-hidden="true" />
                  <span className="flex-1">Random rainbow / colour mix</span>
                </button>
                <button type="button" className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left text-sm ${display.theme === null ? "border-navy bg-navy/5 font-semibold text-navy" : "border-line hover:bg-paper"}`} aria-pressed={display.theme === null} onClick={() => { updateDisplay({ theme: null }); setDisplaySettingsOpen(false); }}>
                  <span className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-paper text-xs" aria-hidden="true">S</span>
                  <span className="flex-1">Follow school colours</span>
                  {display.theme === null ? <span aria-hidden="true">✓</span> : null}
                </button>
                {DISPLAY_PALETTES.map((palette) => <button key={palette.id} type="button" className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left text-sm ${display.theme === palette.id ? "border-navy bg-navy/5 font-semibold text-navy" : "border-line hover:bg-paper"}`} aria-pressed={display.theme === palette.id} onClick={() => { updateDisplay({ theme: palette.id }); setDisplaySettingsOpen(false); }}>
                  <span className="size-8 shrink-0 rounded-full border border-black/10 shadow-sm" style={{ background: `linear-gradient(135deg, ${palette.colors.navy}, ${palette.colors.info}, ${palette.colors.brass})` }} aria-hidden="true" />
                  <span className="flex-1">{palette.name}</span>
                  {display.theme === palette.id ? <span aria-hidden="true">✓</span> : null}
                </button>)}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2"><label className="rounded-xl border border-line px-3 py-2 text-xs font-semibold">Font<select className="mt-1 w-full bg-transparent text-xs" value={display.fontFamily} onChange={(event) => updateDisplay({ fontFamily: event.target.value as LocalDisplayPreferences["fontFamily"] })}><option value="sans">Source Sans</option><option value="serif">Serif</option><option value="system">System</option><option value="mono">Mono</option></select></label><label className="rounded-xl border border-line px-3 py-2 text-xs font-semibold">Text size<select className="mt-1 w-full bg-transparent text-xs" value={display.fontScale} onChange={(event) => updateDisplay({ fontScale: event.target.value as LocalDisplayPreferences["fontScale"] })}><option value="small">Small</option><option value="normal">Normal</option><option value="large">Large</option></select></label>
                <button type="button" className="rounded-xl border border-line px-3 py-2 text-left text-xs font-semibold" aria-pressed={display.density === "compact"} onClick={() => updateDisplay({ density: display.density === "compact" ? "comfortable" : "compact" })}>{display.density === "compact" ? "Compact spacing ✓" : "Comfortable spacing"}</button>
                <button type="button" className="rounded-xl border border-line px-3 py-2 text-left text-xs font-semibold" aria-pressed={display.accentMotion} onClick={() => updateDisplay({ accentMotion: !display.accentMotion })}>{display.accentMotion ? "Moving colours: on" : "Moving colours: off"}</button><button type="button" className="rounded-xl border border-line px-3 py-2 text-left text-xs font-semibold" aria-pressed={display.motion} onClick={() => updateDisplay({ motion: !display.motion })}>{display.motion ? "Colour motion: on" : "Colour motion: off"}</button>
              </div>
              <div className="mt-4 border-t border-line pt-3"><h3 className="text-xs font-bold uppercase tracking-wide text-navy">15 advanced display features</h3><div className="mt-2 grid grid-cols-2 gap-2">{[["gradients","Animated gradients"],["accents","Moving accent colours"],["shadows","Soft card shadows"],["rounded","Rounded panels"],["stripes","Table row stripes"],["focus","Visible focus rings"],["tapTargets","Large tap targets"],["contrast","High contrast mode"],["print","Print-friendly mode"],["sticky","Sticky portal header"],["hover","Hover lift effects"],["status","Colour-coded status"],["ribbons","Welcome ribbons"],["reportHighlights","Report highlights"],["animatedWelcome","Animated welcome page"]].map(([key, label]) => <label key={key} className="flex items-center gap-2 rounded-lg border border-line px-2 py-2 text-[11px] font-semibold"><input type="checkbox" checked={Boolean(displayEnhancements[key])} onChange={(event) => setDisplayEnhancements((current) => ({ ...current, [key]: event.target.checked }))} />{label}</label>)}</div></div><button type="button" className="mt-3 w-full rounded-xl border border-line px-3 py-2 text-xs font-semibold text-navy" onClick={() => updateDisplay(DEFAULT_DISPLAY_PREFERENCES)}>Reset display and follow school defaults</button>
            </section> : null}
          </div>
        </header>
        <div className="portal-page-content px-4 py-6 lg:px-8">
          {error ? <p className="mb-4 rounded-md border border-bad/30 bg-card px-3 py-2 text-sm text-bad">{error}</p> : null}
          {notice ? <p className="mb-4 rounded-md border border-good/30 bg-card px-3 py-2 text-sm text-good">{notice}</p> : null}
          {pendingView && pendingView !== current ? <ViewSkeleton label={LABELS[pendingView] ?? pendingView} /> : null}
          <Suspense fallback={<ViewSkeleton label={LABELS[current] ?? current} />}>
          {current === "home" ? <DashboardView {...gate} /> : null}
          {current === "calendar" ? <Suspense fallback={<ViewSkeleton label="Calendar" />}><HolidayCalendar schoolName={ws.profile.name} motto={ws.profile.motto} /></Suspense> : null}
          {current === "learners" ? <LearnersView {...gate} /> : null}
          {current === "marks" ? <MarksView {...gate} /> : null}
          {current === "analysis" ? <AnalysisView {...gate} /> : null}
          {current === "students-progress" ? <StudentsProgressView {...gate} /> : null}
          {current === "reports" ? <ReportsView {...gate} /> : null}
          {current === "marklists" ? <MarklistsView {...gate} /> : null}
          {current === "staff" ? <StaffView {...gate} /> : null}
          {current === "mail" ? <MailView {...gate} /> : null}
          {current === "timetable" ? <TimetableView {...gate} /> : null}
          {current === "services" ? <SchoolServicesView {...gate} /> : null}
          {current === "feedback" ? <ParentFeedbackView {...gate} /> : null}
          {current === "notifications" ? <NotificationsView {...gate} /> : null}
          {current === "settings" ? <SettingsView {...gate} /> : null}
          {current === "results" ? <ResultsView {...gate} /> : null}
          </Suspense>
        </div>
      </div>
      {ws.me.active && staffMusic.enabled && staffMusic.url && canActorAccess(ws.roleAccess, ws.me.role, "music", "view") ? <Suspense fallback={null}><StaffMusicDock url={staffMusic.url} options={staffMusic.options || {}} /></Suspense> : null}
    </div>
  );
}
