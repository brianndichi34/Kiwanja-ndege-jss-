import type { ErrorComponentProps } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { isChunkLoadError, recoverFromStaleChunk } from "./chunk-recovery";

const FALLBACK_MESSAGE = "An unexpected error occurred. Try reloading the page.";

function errorMessage(error: unknown): string {
  if (isChunkLoadError(error)) {
    return "The portal was updated and this page is holding an old version. Reload to get the latest one — your login stays saved.";
  }
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return FALLBACK_MESSAGE;
}

export function AppErrorComponent({ error, reset }: ErrorComponentProps) {
  const chunkError = isChunkLoadError(error);
  const [reloading, setReloading] = useState(false);

  // Stale chunk after a deploy: reload once automatically (guarded).
  useEffect(() => {
    if (chunkError && recoverFromStaleChunk()) setReloading(true);
  }, [chunkError]);

  return (
    <main
      className={
        "flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center " +
        "bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50"
      }
    >
      <span className="text-red-500" aria-hidden="true">
        <TriangleAlert className="size-10" strokeWidth={2} />
      </span>
      <h1 className="text-lg font-semibold">Something went wrong</h1>
      <p className="max-w-md text-sm break-words text-zinc-500 dark:text-zinc-400">
        {reloading ? "Updating to the latest portal version…" : errorMessage(error)}
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          className="rounded-lg bg-[#0e2a4a] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:brightness-110"
          onClick={() => {
            setReloading(true);
            // Manual tap always reloads, even if the auto-reload guard ran.
            try {
              window.sessionStorage.removeItem("kiwanja-chunk-reload-at");
            } catch { /* ignore */ }
            if (!recoverFromStaleChunk()) window.location.reload();
          }}
        >
          ⟳ Reload portal
        </button>
        {!chunkError && reset ? (
          <button
            type="button"
            className="rounded-lg border border-zinc-300 px-4 py-2.5 text-sm font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
            onClick={() => reset()}
          >
            Try again
          </button>
        ) : null}
        <a
          href="/portal?view=home"
          className="rounded-lg border border-zinc-300 px-4 py-2.5 text-sm font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          Go to dashboard
        </a>
      </div>
    </main>
  );
}
