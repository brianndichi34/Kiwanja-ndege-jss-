export const INTRO_MAX_MS = 2600;
export const INTRO_REPEAT_MS = 1400;
export const INTRO_REDUCED_MS = 700;

/** Visible on every fresh load, but always capped so it can never hang login. */
export function introDurationMs(opts: { configuredMs?: number; repeatMode?: string; seen?: boolean; reducedMotion?: boolean }) {
  if (opts.reducedMotion) return INTRO_REDUCED_MS;
  if (opts.repeatMode === "once" && opts.seen) return INTRO_REPEAT_MS;
  const configured = Number(opts.configuredMs) || INTRO_MAX_MS;
  return Math.max(1200, Math.min(INTRO_MAX_MS, configured));
}
