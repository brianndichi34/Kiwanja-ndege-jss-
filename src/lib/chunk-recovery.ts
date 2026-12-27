// Recovery for stale-chunk errors after a deploy: the phone holds old HTML
// referencing hashed chunks (e.g. settings-view-Bqau2n9l.js) that no longer
// exist on the server, so opening that dashboard fails to fetch its module.
// Fix: clear caches, update any service worker, reload once (guarded so a
// genuinely broken deploy cannot loop), and let the error screen offer a
// manual reload if the automatic one already ran.

export const CHUNK_RELOAD_KEY = "kiwanja-chunk-reload-at";
export const CHUNK_RELOAD_GUARD_MS = 120_000;

export function isChunkLoadError(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|failed to load module script|chunkloaderror|loading chunk \d+ failed/i.test(
    message,
  );
}

export function shouldAutoReload(lastReloadAt: number | null, now: number): boolean {
  if (lastReloadAt == null || !Number.isFinite(lastReloadAt)) return true;
  return now - lastReloadAt > CHUNK_RELOAD_GUARD_MS;
}

function readLastReload(): number | null {
  try {
    const raw = window.sessionStorage.getItem(CHUNK_RELOAD_KEY);
    return raw == null ? null : Number(raw);
  } catch {
    return null;
  }
}

/** Reload once to fetch fresh HTML/chunks. Returns false if the guard blocks it. */
export function recoverFromStaleChunk(): boolean {
  if (typeof window === "undefined") return false;
  const now = Date.now();
  if (!shouldAutoReload(readLastReload(), now)) return false;
  try {
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
  } catch {
    // Storage unavailable: still reload, the in-memory flag below guards loops.
  }
  void (async () => {
    try {
      if ("caches" in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((key) => window.caches.delete(key)));
      }
      const registration = await navigator.serviceWorker?.getRegistration();
      await registration?.update();
    } catch {
      // Cache clearing is best-effort; reload regardless.
    } finally {
      window.location.reload();
    }
  })();
  return true;
}

let installed = false;
/** Catch chunk failures anywhere (lazy views, preloads, Vite preload errors). */
export function installChunkRecovery() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    recoverFromStaleChunk();
  });
  window.addEventListener("unhandledrejection", (event) => {
    if (isChunkLoadError(event.reason)) recoverFromStaleChunk();
  });
  window.addEventListener("error", (event) => {
    if (isChunkLoadError(event.error ?? event.message)) recoverFromStaleChunk();
  });
}

/**
 * Wrap a dynamic import so a stale-chunk failure triggers the guarded
 * reload instead of crashing to the error screen. Non-chunk errors and
 * guard-blocked failures rethrow for the error boundary to show.
 */
export async function importWithChunkRecovery<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (isChunkLoadError(error) && recoverFromStaleChunk()) {
      // Reload is in flight; keep Suspense showing the skeleton meanwhile.
      return new Promise<T>(() => {});
    }
    throw error;
  }
}
