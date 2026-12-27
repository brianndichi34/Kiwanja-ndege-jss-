import { useEffect, useRef, useState } from "react";
import { getWelcomePage } from "@/lib/school/api";
import { introDurationMs } from "@/lib/school/intro-animation";

const INTRO_SEEN_KEY = "kiwanja-ndege-portal-intro-seen-v1";
const INTRO_DURATION = 5200;

const VARIATIONS = [
  { id: "rainbow", name: "Rainbow Light" },
  { id: "golden", name: "Golden Light" },
  { id: "neon", name: "Neon" },
  { id: "rotating", name: "Rotating 3D" },
  { id: "ultimate", name: "Ultimate Welcome" },
] as const;

type IntroVariation = (typeof VARIATIONS)[number];
type IntroConfig = {
  enabled: boolean;
  variation: string;
  durationMs: number;
  repeatMode: string;
  skipEnabled: boolean;
  revision: number;
};

const DEFAULT_CONFIG: IntroConfig = {
  enabled: true,
  variation: "random",
  durationMs: INTRO_DURATION,
  repeatMode: "once",
  skipEnabled: true,
  revision: 1,
};

function randomVariation() {
  return VARIATIONS[Math.floor(Math.random() * VARIATIONS.length)] ?? VARIATIONS[0];
}

function selectedVariation(value: string) {
  return value === "random" ? randomVariation() : VARIATIONS.find((item) => item.id === value) ?? randomVariation();
}

function canUseStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function hasSeenIntro(key: string) {
  if (!canUseStorage()) return false;
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function rememberIntro(key: string) {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Private browsing or blocked storage should never block the login page.
  }
}

function normalizeConfig(data: Awaited<ReturnType<typeof getWelcomePage>>): IntroConfig {
  return {
    enabled: data.introEnabled ?? true,
    variation: data.introVariation || "random",
    durationMs: Math.max(1000, Math.min(10000, Number(data.introDurationMs) || INTRO_DURATION)),
    repeatMode: data.introRepeatMode === "every_visit" ? "every_visit" : "once",
    skipEnabled: data.introSkipEnabled ?? true,
    revision: Math.max(1, Number(data.introRevision) || 1),
  };
}

export function PortalIntro() {
  // Keep the server-rendered first frame deterministic; the configured/random
  // variation is selected once the client has loaded the welcome settings.
  const [variation, setVariation] = useState<IntroVariation>(VARIATIONS[0]);
  // Visible from the very first paint (login loads underneath, non-blocking).
  // The previous perf change hid it until settings loaded and skipped it
  // entirely once seen, so it looked removed.
  const [visible, setVisible] = useState(true);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("Initializing School Portal...");
  const [skipEnabled, setSkipEnabled] = useState(true);
  const [storageKey, setStorageKey] = useState(`${INTRO_SEEN_KEY}-${DEFAULT_CONFIG.revision}`);
  const dismissedRef = useRef(false);
  const storageKeyRef = useRef(`${INTRO_SEEN_KEY}-${DEFAULT_CONFIG.revision}`);

  useEffect(() => {
    let cancelled = false;
    let frame = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let duration = introDurationMs({ reducedMotion: reduced });
    let elapsed = 0;
    let last = performance.now();
    let lastPaint = 0;
    const messages = [
      [0, "Initializing School Portal..."],
      [34, "Preparing Your Login Environment..."],
      [72, "Aligning the school day..."],
      [96, "Loading Complete."],
    ] as const;
    const finish = () => { if (!cancelled) { rememberIntro(storageKeyRef.current); setProgress(100); setVisible(false); } };
    const tick = (now: number) => {
      if (cancelled || dismissedRef.current) return;
      if (!document.hidden) elapsed += now - last;
      last = now;
      const nextProgress = Math.min(100, (elapsed / duration) * 100);
      if (now - lastPaint >= 100 || nextProgress >= 100) {
        lastPaint = now;
        setProgress(nextProgress);
        const nextMessage = [...messages].reverse().find(([t]) => nextProgress >= t)?.[1];
        if (nextMessage) setMessage(nextMessage);
      }
      if (elapsed >= duration + 150) { finish(); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const onVisibility = () => { setPaused(document.hidden); last = performance.now(); };
    document.addEventListener("visibilitychange", onVisibility);
    // Settings load in parallel; they only tune variation/skip/duration.
    getWelcomePage().then((data) => {
      if (cancelled || dismissedRef.current) return;
      const config = normalizeConfig(data);
      if (!config.enabled) { setVisible(false); return; }
      const key = `${INTRO_SEEN_KEY}-${config.revision}`;
      storageKeyRef.current = key;
      setStorageKey(key);
      setVariation(selectedVariation(config.variation));
      setSkipEnabled(config.skipEnabled);
      duration = introDurationMs({ configuredMs: config.durationMs, repeatMode: config.repeatMode, seen: hasSeenIntro(key), reducedMotion: reduced });
    }).catch(() => undefined);
    return () => { cancelled = true; cancelAnimationFrame(frame); document.removeEventListener("visibilitychange", onVisibility); };
  }, []);

  function continueToLogin() {
    dismissedRef.current = true;
    rememberIntro(storageKey);
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className={`portal-intro${paused ? " portal-intro-paused" : ""}`} data-variation={variation.id} role="status" aria-label="Loading Kiwanja Ndege JSS portal">
      <div className="portal-intro-stars" aria-hidden="true">
        {Array.from({ length: 16 }, (_, index) => <i key={index} style={{
          "--star-index": index,
          "--star-top": `${(index * 37 + 9) % 100}%`,
          "--star-left": `${(index * 61 + 4) % 100}%`,
          "--star-size": `${0.12 + (index % 3) * 0.1}rem`,
          "--star-duration": `${1.7 + index * 0.11}s`,
          "--star-delay": `${index * -0.14}s`,
        } as React.CSSProperties} />)}
      </div>
      <div className="portal-intro-orbit portal-intro-orbit-one" aria-hidden="true" />
      <div className="portal-intro-orbit portal-intro-orbit-two" aria-hidden="true" />
      <div className="portal-intro-beams" aria-hidden="true" />
      <div className="portal-intro-content">
        <p className="portal-intro-kicker">KIWANJA NDEGE PORTAL</p>
        <img className="portal-intro-logo" src="/logo.png" alt="Kiwanja Ndege Junior Secondary School logo" />
        <div className="portal-intro-monogram" aria-label="KNJ">
          <span className="portal-intro-monogram-glow" aria-hidden="true" />
          <strong>KNJ</strong>
        </div>
        <p className="portal-intro-school-name">KIWANJA NDEGE JUNIOR SECONDARY SCHOOL</p>
        <p className="portal-intro-motto">ARISE AND SHINE <span>—</span> THE SKY IS THE LIMIT.</p>
        <p className="portal-intro-welcome">WELCOME TO KIWANJA NDEGE JSS</p>
        <div className="portal-intro-progress-wrap" aria-live="polite">
          <div className="portal-intro-progress-track"><span style={{ width: `${progress}%` }} /></div>
          <div className="portal-intro-progress-meta"><span>{message}</span><span>{Math.round(progress)}%</span></div>
        </div>
        {skipEnabled ? <button type="button" className="portal-intro-skip" onClick={continueToLogin}>Continue to login</button> : null}
        <p className="portal-intro-variation">{variation.name} introduction</p>
      </div>
    </div>
  );
}
