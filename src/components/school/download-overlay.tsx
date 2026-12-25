import { useEffect, useRef, useState } from "react";
import { getWelcomePage } from "@/lib/school/api";

type DownloadDetail = { label?: string; fileName?: string };

export function DownloadOverlay() {
  const [enabled, setEnabled] = useState(true);
  const [active, setActive] = useState(false);
  const [label, setLabel] = useState("Preparing your file…");
  const [fileName, setFileName] = useState("");
  const [complete, setComplete] = useState(false);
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
      setFileName(detail?.fileName || "");
      setComplete(false);
      setMessageIndex(0);
      setActive(true);
      // Direct Blob/anchor downloads do not emit a completion event, so never leave the notice stuck.
      timer.current = setTimeout(() => finish(), 10000);
    };
    const finish = (detail?: DownloadDetail) => {
      if (timer.current) clearTimeout(timer.current);
      setComplete(true);
      if (detail?.fileName) setFileName(detail.fileName);
      setLabel("Download started. Check your browser Downloads folder.");
      timer.current = setTimeout(() => setActive(false), 2600);
    };
    const handleComplete = (event: Event) => finish((event as CustomEvent<DownloadDetail>).detail);
    const settingsChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ enabled?: boolean }>).detail;
      setEnabled(detail?.enabled !== false);
      if (detail?.enabled === false) setActive(false);
    };
    const clickFallback = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const button = target?.closest("button, a") as HTMLElement | null;
      if (!button || (button as HTMLButtonElement).disabled) return;
      const downloadName = (button as HTMLAnchorElement).download || "";
      const text = `${button.textContent || ""} ${downloadName}`.toLowerCase();
      if (/download|export|backup|save as/.test(text)) {
        start(new CustomEvent("download", { detail: { label: text.includes("report") ? "Building your report…" : undefined, fileName: downloadName } }));
        window.setTimeout(() => finish({ fileName: downloadName }), 1800);
      }
    };
    window.addEventListener("kiwanja-download-start", start);
    window.addEventListener("kiwanja-download-complete", handleComplete);
    window.addEventListener("kiwanja-download-ready", handleComplete);
    window.addEventListener("kiwanja-download-settings", settingsChanged);
    document.addEventListener("click", clickFallback, true);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      window.removeEventListener("kiwanja-download-start", start);
      window.removeEventListener("kiwanja-download-complete", handleComplete);
      window.removeEventListener("kiwanja-download-ready", handleComplete);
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
    <div className={`download-overlay-card${complete ? " download-overlay-complete" : ""}`}>
      <div className="download-overlay-icon" aria-hidden="true"><span>{complete ? "✓" : ""}</span></div>
      <div className="min-w-0"><p className="download-overlay-kicker">Kiwanja Ndege JSS</p><p className="download-overlay-message">{label === "Preparing your file…" ? messages[messageIndex] : label}</p>{fileName ? <p className="download-overlay-file" title={fileName}>{fileName}</p> : null}{complete ? null : <div className="download-overlay-track"><span /></div>}</div>
      <button type="button" className="download-overlay-close" aria-label="Hide download notification" onClick={() => setActive(false)}>×</button>
    </div>
  </div>;
}
