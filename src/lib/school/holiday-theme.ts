import { occasionsForYear } from "./holiday-wishes.ts";
// Automatic holiday background theme: detects the current holiday/season
// (Africa/Nairobi date) and returns matching greeting, motif and colours.
// Christmas season runs 1 Dec – 2 Jan: Christmas, then Christmas + New Year,
// then New Year — so the portal stays festive until the year starts.
export type HolidayMotif = "snow" | "fireworks" | "hearts" | "leaves" | "stars" | "confetti" | "crescent";
export type HolidayTheme = { key: string; greeting: string; sub: string; emoji: string; motif: HolidayMotif; colors: [string, string]; flow: string[] };
const MOTIFS: Record<string, HolidayMotif> = {
  christmas: "snow", "christmas-eve": "snow", "boxing-day": "snow", "new-year": "fireworks", "new-years-eve": "fireworks",
  valentines: "hearts", "mothers-day": "hearts", "womens-day": "hearts", mazingira: "leaves", "african-child": "confetti",
  "eid-al-fitr": "crescent", "eid-al-adha": "crescent", "good-friday": "stars", "easter-monday": "confetti",
};
export function holidayThemeFor(dateISO: string): HolidayTheme | null {
  const [y, m, d] = dateISO.split("-").map(Number);
  if (!y || !m || !d) return null;
  const today = Date.UTC(y, m - 1, d);
  // Exact-day occasion wins (e.g. Jamhuri Day inside Christmas season),
  // except the Christmas/New Year keys handled by the season below.
  const occasions = occasionsForYear(y);
  const exact = occasions.find((o) => o.month === m && o.day === d);
  const seasonKeys = ["christmas", "christmas-eve", "boxing-day", "new-year", "new-years-eve"];
  if (exact && !seasonKeys.includes(exact.key))
    return { key: exact.key, greeting: exact.headline, sub: exact.name, emoji: exact.emoji, motif: MOTIFS[exact.key] ?? "confetti", colors: exact.colors, flow: [exact.headline, exact.name] };
  if (m === 12 && d <= 26)
    return { key: "christmas-season", greeting: "🎄 Merry Christmas!", sub: "Heri ya Krismasi from Kiwanja Ndege Junior Secondary School", emoji: "🎄", motif: "snow", colors: ["#14532d", "#b91c1c"], flow: ["Merry Christmas", "Heri ya Krismasi"] };
  if (m === 12 && d >= 27)
    return { key: "christmas-new-year", greeting: `🎄 Merry Christmas & Happy New Year ${y + 1}! 🎆`, sub: "Wishing you a blessed new year — Kiwanja Ndege Junior Secondary School", emoji: "🎆", motif: "fireworks", colors: ["#14532d", "#c9a227"], flow: ["Merry Christmas", `Happy New Year ${y + 1}`] };
  if (m === 1 && d <= 2)
    return { key: "new-year-season", greeting: `🎆 Happy New Year ${y}!`, sub: "A bright new year at Kiwanja Ndege Junior Secondary School — ARISE AND SHINE THE SKY IS THE LIMIT", emoji: "🎆", motif: "fireworks", colors: ["#0b2a5b", "#c9a227"], flow: [`Happy New Year ${y}`, "ARISE AND SHINE THE SKY IS THE LIMIT"] };
  // Other holidays: theme appears up to 3 days before and on the day.
  const upcoming = occasions
    .map((o) => ({ o, diff: Math.round((Date.UTC(y, o.month - 1, o.day) - today) / 86400000) }))
    .filter(({ diff }) => diff >= 0 && diff <= 3)
    .sort((a, b) => a.diff - b.diff)[0];
  if (upcoming) {
    const { o, diff } = upcoming;
    return { key: o.key, greeting: `${o.emoji} ${o.headline}`, sub: diff === 0 ? o.name : `${o.name} in ${diff} day${diff === 1 ? "" : "s"}`, emoji: o.emoji, motif: MOTIFS[o.key] ?? "confetti", colors: o.colors, flow: [o.headline, o.name] };
  }
  return null;
}

/** Animation window: festive motion must never run endlessly. It animates
 * only on the actual holiday day (Christmas Eve/Day, Boxing Day, New Year's
 * Eve/Day for the season) and only 06:00-22:00 Africa/Nairobi. Outside that
 * the greeting ribbon shows static. Reduced-motion always static. */
export const HOLIDAY_ANIMATION_START_MIN = 6 * 60;
export const HOLIDAY_ANIMATION_END_MIN = 22 * 60;
const SEASON_ANIMATED_DAYS = new Set(["12-24", "12-25", "12-26", "12-31", "01-01"]);
export function holidayAnimationActive(dateISO: string, nairobiMinutes: number, reducedMotion = false): boolean {
  if (reducedMotion) return false;
  if (nairobiMinutes < HOLIDAY_ANIMATION_START_MIN || nairobiMinutes >= HOLIDAY_ANIMATION_END_MIN) return false;
  const theme = holidayThemeFor(dateISO);
  if (!theme) return false;
  if (theme.key.endsWith("-season") || theme.key === "christmas-new-year") return SEASON_ANIMATED_DAYS.has(dateISO.slice(5));
  // Non-season themes appear up to 3 days early; animate only on the day.
  const [, m, d] = dateISO.split("-").map(Number);
  return occasionsForYear(Number(dateISO.slice(0, 4))).some((o) => o.key === theme.key && o.month === m && o.day === d);
}
export function nairobiMinutes(now = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const min = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + min;
}
/** Ms until the next animation boundary (06:00, 22:00 or midnight Nairobi). */
export function msUntilHolidayAnimationBoundary(now = new Date()): number {
  const mins = nairobiMinutes(now);
  const next = mins < HOLIDAY_ANIMATION_START_MIN ? HOLIDAY_ANIMATION_START_MIN
    : mins < HOLIDAY_ANIMATION_END_MIN ? HOLIDAY_ANIMATION_END_MIN : 24 * 60;
  return Math.max(1000, (next - mins) * 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds()));
}
