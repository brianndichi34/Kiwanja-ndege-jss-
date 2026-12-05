import { useEffect, useRef, useState } from "react";
import { getWelcomePage } from "@/lib/school/api";

type DownloadDetail = { label?: string };

export function DownloadOverlay() {
  const [enabled, setEnabled] = useState(true);
  const [active, setActive] = useState(false);
  const [label, setLabel] = useState("Preparing your file…");
  const [messageIndex, setMessageIndex] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messages = ["Preparing your file…", "Building your report…", "Downloading securely…"];

  useEffect(() => {
    getWelcomePage().then((settings) => setEnabled(settings.display?.downloadOverlayEnabled !== false)).catch(() => setEnabled(true));
    const start = (event: Event) => {
      const detail = (event as CustomEvent<DownloadDetail>).detail;
      if (!enabled) return;
      if (timer.current) clearTimeout(timer.current);
      setLabel(detail?.label || "Preparing your file…");
      setMessageIndex(0);
      setActive(true);
      // Direct Blob/anchor downloads do not emit a completion event, so never leave the notice stuck.
      timer.current = setTimeout(() => setActive(false), 10000);
    };
    const complete = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setActive(false), 450);
    };
    const settingsChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ enabled?: boolean }>).detail;
      setEnabled(detail?.enabled !== false);
      if (detail?.enabled === false) setActive(false);
    };
    const clickFallback = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const button = target?.closest("button, a") as HTMLElement | null;
      if (!button || (button as HTMLButtonElement).disabled) return;
      const text = `${button.textContent || ""} ${(button as HTMLAnchorElement).download || ""}`.toLowerCase();
      if (/download|export|backup|save as/.test(text)) start(new CustomEvent("download", { detail: { label: text.includes("report") ? "Building your report…" : undefined } }));
    };
    window.addEventListener("kiwanja-download-start", start);
    window.addEventListener("kiwanja-download-complete", complete);
    window.addEventListener("kiwanja-download-settings", settingsChanged);
    document.addEventListener("click", clickFallback, true);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      window.removeEventListener("kiwanja-download-start", start);
      window.removeEventListener("kiwanja-download-complete", complete);
      window.removeEventListener("kiwanja-download-settings", settingsChanged);
      document.removeEventListener("click", clickFallback, true);
    };
  }, [enabled]);

  useEffect(() => {
    if (!active) return;
    const interval = window.setInterval(() => setMessageIndex((current) => (current + 1) % messages.length), 1100);
    return () => window.clearInterval(interval);
  }, [active, messages.length]);

  if (!active || !enabled) return null;
  return <div className="download-overlay" role="status" aria-live="polite" aria-atomic="true">
    <div className="download-overlay-card">
      <div className="download-overlay-icon" aria-hidden="true"><span /></div>
      <div className="min-w-0"><p className="download-overlay-kicker">Kiwanja Ndege JSS</p><p className="download-overlay-message">{label === "Preparing your file…" ? messages[messageIndex] : label}</p><div className="download-overlay-track"><span /></div></div>
      <button type="button" className="download-overlay-close" aria-label="Hide download notification" onClick={() => setActive(false)}>×</button>
    </div>
  </div>;
}
