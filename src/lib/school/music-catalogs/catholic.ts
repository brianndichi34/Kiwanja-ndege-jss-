import type { MusicCatalogResult } from "./types.ts";

export const TIKTOK_CATHOLIC_DISCOVERY_URL = "https://www.tiktok.com/discover/trending-catholic-songs-in-tiktok";
export type TikTokCatholicSignal = { query: string; playCount: number; diggCount: number; shareCount: number; createTime: number; sourceUrl: string };
const ITUNES_SEARCH_URL = "https://itunes.apple.com/search";

type AppleSearchEntry = { trackId?: unknown; trackName?: unknown; artistName?: unknown; trackViewUrl?: unknown; artworkUrl100?: unknown; collectionName?: unknown; previewUrl?: unknown };

function text(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function safeUrl(value: unknown, hosts: string[]): string {
  const raw = text(value, 600);
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && hosts.includes(url.hostname) ? url.toString() : "";
  } catch {
    return "";
  }
}

export function catholicSearchUrl(term: string, country = "ke"): string {
  const params = new URLSearchParams({ term, country, media: "music", entity: "song", limit: "25" });
  return `${ITUNES_SEARCH_URL}?${params.toString()}`;
}

export function extractTikTokCatholicSongQueries(html: string): string[] {
  const candidates = [
    ...Array.from(html.matchAll(/song ['"]([^'"]{3,100})['"] trending/gi), (match) => match[1]),
    ...Array.from(html.matchAll(/([A-Z][^|\n]{3,100})\s+\|\s+(?:Latest|Catholic)/gi), (match) => match[1]),
  ];
  return [...new Set(candidates.map((value) => value.replace(/\s+/g, " ").trim()).filter((value) => value.length >= 3))].slice(0, 6);
}

export function extractTikTokCatholicSignal(html: string, sourceUrl: string): TikTokCatholicSignal | null {
  const description = html.match(/"desc":"([^"\\]*(?:\\.[^"\\]*)*)"/)?.[1]?.replaceAll('\\"', '"') || "";
  const stats = html.match(/"stats":\{"diggCount":(\d+),"shareCount":(\d+),"commentCount":(\d+),"playCount":(\d+)/);
  const createTime = Number(html.match(/"createTime":"?(\d+)"?/)?.[1] || 0);
  if (!description || !stats) return null;
  const candidate = description.split("#")[0].replace(/^ROAD TO .*?\bON\s+/i, "").trim();
  if (candidate.length < 3) return null;
  return { query: candidate, playCount: Number(stats[4]), diggCount: Number(stats[1]), shareCount: Number(stats[2]), createTime, sourceUrl };
}

/** Keep generic Apple Music search results out of the Catholic chart. */
export function isCatholicMusicEntry(entry: { artistName?: unknown; collectionName?: unknown; trackName?: unknown }): boolean {
  const identity = [entry.artistName, entry.collectionName]
    .map((value) => text(value, 240).toLocaleLowerCase())
    .join(" ");
  return /catholic|kwaya|choir|church|cathedral|parish|diocese|seminary|mtakatifu|\bsaint\b|\bst\.?\b|makuburi|holy trinity|sauti tamu|maria goreth/.test(identity);
}

export function normalizeCatholicSearchResults(payloads: unknown[], max = 10): MusicCatalogResult[] {
  const seen = new Set<string>();
  const tracks: MusicCatalogResult[] = [];
  for (const payload of payloads) {
    const results = payload && typeof payload === "object" && Array.isArray((payload as { results?: unknown }).results) ? (payload as { results: unknown[] }).results : [];
    for (const raw of results) {
      if (!raw || typeof raw !== "object") continue;
      const entry = raw as AppleSearchEntry;
      const id = typeof entry.trackId === "number" && Number.isSafeInteger(entry.trackId) ? String(entry.trackId) : text(entry.trackId, 80);
      const title = text(entry.trackName, 180);
      const artist = text(entry.artistName, 180);
      if (!isCatholicMusicEntry(entry)) continue;
      const sourcePageUrl = safeUrl(entry.trackViewUrl, ["music.apple.com"]);
      if (!id || !title || !artist || !sourcePageUrl || seen.has(id)) continue;
      const artworkUrl = safeUrl(entry.artworkUrl100, ["is1-ssl.mzstatic.com"]);
      const previewUrl = safeUrl(entry.previewUrl, ["audio-ssl.itunes.apple.com"]);
      seen.add(id);
      tracks.push({ provider: "Apple Music", id, title, artist, genre: "Catholic / worship", playbackUrl: sourcePageUrl, artworkUrl, sourcePageUrl, credit: `${artist} · live Catholic discovery`, licenseName: "Apple Music link", licenseUrl: sourcePageUrl, rank: tracks.length + 1, ...(previewUrl ? { previewUrl } : {}) });
      if (tracks.length >= max) return tracks;
    }
  }
  return tracks;
}
