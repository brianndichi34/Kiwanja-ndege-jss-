import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { PortalIntro } from "@/components/school/portal-intro";
import { getWelcomePage } from "@/lib/school/api";
import { applyDisplayPreferences, readDisplayPreferences } from "@/lib/school/display";
import appCss from "../styles.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Kiwanja Ndege Portal" },
      { name: "theme-color", content: "#0e2a4a" },
    ],
    links: [
      { rel: "icon", href: "/api/app-icon" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,560;8..60,700&display=swap",
      },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/api/app-manifest" },
      { rel: "apple-touch-icon", href: "/api/app-icon" },
    ],
  }),
  component: () => (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <AppearanceBootstrap />
        <PreviewHostBridge />
        <AuthProvider>
          <PortalIntro />
          <Outlet />
        </AuthProvider>
        <InstallPortalButton />
        <Scripts />
      </body>
    </html>
  ),
});


function AppearanceBootstrap() {
  useEffect(() => {
    const variables: Record<string, string> = {
      navy: "--color-navy", navy2: "--color-navy-2", brass: "--color-brass", brassSoft: "--color-brass-soft", paper: "--color-paper", card: "--color-card",
      ink: "--color-ink", muted: "--color-muted", line: "--color-line", good: "--color-good",
      warn: "--color-warn", bad: "--color-bad", info: "--color-info",
    };
    const apply = (colors: Record<string, unknown>) => {
      const saved: Record<string, string> = {};
      for (const [key, variable] of Object.entries(variables)) {
        const value = colors[key];
        if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) {
          document.documentElement.style.setProperty(variable, value);
          saved[key] = value;
        }
      }
      document.documentElement.dataset.schoolAppearance = JSON.stringify(saved);
    };
    applyDisplayPreferences(readDisplayPreferences());
    getWelcomePage().then((settings) => apply(settings.appearance || {})).catch(() => {
      try {
        const raw = localStorage.getItem("kiwanja-super-admin-appearance-v1");
        if (raw) apply(JSON.parse(raw) as Record<string, unknown>);
      } catch {
        // Invalid or unavailable browser storage should not prevent the portal from loading.
      }
    }).finally(() => applyDisplayPreferences(readDisplayPreferences()));
  }, []);
  return null;
}

function InstallPortalButton() {
  const [installEvent, setInstallEvent] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showInstallSteps, setShowInstallSteps] = useState(false);
  useEffect(() => {
    const runningAsApp = window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (runningAsApp) return;
    let viewerIsSuperAdmin = false;
    const handler = (event: Event) => { event.preventDefault(); setInstallEvent(event); };
    const settingsChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ enabled?: boolean; forSuperAdmin?: boolean }>).detail;
      const nextAllowed = detail.enabled !== false && (detail.forSuperAdmin !== false || !viewerIsSuperAdmin);
      setAllowed(nextAllowed);
      if (!nextAllowed) setOpen(false);
    };
    window.addEventListener("beforeinstallprompt", handler);
    getWelcomePage().then((settings) => {
      viewerIsSuperAdmin = Boolean(settings.viewerIsSuperAdmin);
      const nextAllowed = Boolean(settings.installPromptEnabled && (settings.installPromptForSuperAdmin || !settings.viewerIsSuperAdmin));
      setAllowed(nextAllowed);
      if (nextAllowed) setOpen(true);
    }).catch(() => setAllowed(false));
    window.addEventListener("kiwanja-install-prompt-settings", settingsChanged);
    return () => { window.removeEventListener("beforeinstallprompt", handler); window.removeEventListener("kiwanja-install-prompt-settings", settingsChanged); };
  }, []);
  if (dismissed || !allowed) return null;
  async function install() {
    if (installEvent) {
      await installEvent.prompt();
      setInstallEvent(null);
      return;
    }
    setShowInstallSteps(true);
    setOpen(true);
  }
  async function updateApp() {
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      await registration?.update();
    } finally {
      window.location.reload();
    }
  }
  return <>
    {!open ? <button type="button" onClick={() => void install()} className="fixed bottom-4 right-4 z-[70] rounded-full border border-white/40 bg-navy px-4 py-2 text-xs font-bold text-white shadow-xl transition hover:-translate-y-0.5">Install Kiwanja Ndege app</button> : null}
    {open ? <div className="fixed inset-0 z-[80] grid place-items-center bg-navy/50 px-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}><div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-line bg-card shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="install-portal-title"><div className="border-t-4 border-brass px-5 pb-5 pt-4 sm:px-6"><button className="absolute right-3 top-3 grid size-9 place-items-center rounded-full border border-line bg-white text-xl leading-none text-muted transition hover:bg-paper hover:text-navy" type="button" aria-label="Close install popup" onClick={() => { setOpen(false); setDismissed(true); }}>×</button><div className="flex items-center gap-3 pr-10"><img className="size-12 rounded-xl object-cover" src="/api/app-icon" alt="Kiwanja Ndege app logo" /><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-muted">Kiwanja Ndege JSS</p><h2 id="install-portal-title" className="font-serif text-xl font-bold text-navy">School app access</h2><p className="text-xs text-muted">Install the school portal or refresh an older installed version.</p></div></div><div className="mt-5 grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-paper"><button className="bg-white px-3 py-3 text-sm font-semibold text-navy shadow-sm" type="button" onClick={() => void install()}>⇩&nbsp; Install app</button><button className="px-3 py-3 text-sm font-semibold text-muted transition hover:bg-white hover:text-navy" type="button" disabled={busy} onClick={() => void updateApp()}>⟳&nbsp; {busy ? "Updating…" : "Update app"}</button></div><p className="mt-4 text-sm leading-6 text-muted">Add the secure school portal to your home screen for quick access. It is the same website; no app-store account or new school login is needed.</p><button className="mt-4 w-full rounded-xl bg-good px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:brightness-95 disabled:opacity-60" type="button" onClick={() => void install()}>⇩&nbsp; Install app</button><p className="mt-3 text-center text-xs text-muted">If the browser install prompt is not available, this button shows the steps for your device.</p>{showInstallSteps ? <p className="mt-2 rounded-lg bg-paper p-3 text-xs leading-5 text-muted">On Android Chrome, open the browser menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>. On iPhone Safari, choose <strong>Share</strong>, then <strong>Add to Home Screen</strong>.</p> : null}</div><div className="border-t border-line bg-paper px-5 py-3 text-center text-[10px] font-bold uppercase tracking-[.25em] text-muted">Developed by Ian Tech</div></div></div> : null}
  </>;
}
