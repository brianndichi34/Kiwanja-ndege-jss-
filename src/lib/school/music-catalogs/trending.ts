import type { MusicCatalogResult } from "./types.ts";
import { KENYA_TOP_SONGS_URL, normalizeAppleKenyaChart } from "./apple.ts";

const YOUTUBE_SEARCH_ENDPOINT = "https://www.googleapis.com/youtube/v3/search";
const YOUTUBE_VIDEOS_ENDPOINT = "https://www.googleapis.com/youtube/v3/videos";
export const TIKTOK_TRENDING_DISCOVERY_URLS = [
  "https://www.tiktok.com/discover/kenya-trending-songs",
  "https://www.tiktok.com/discover/east-africa-trending-songs",
  "https://www.tiktok.com/discover/tanzanian-trending-songs",
];
export const TRENDING_QUERIES = [
  "Kenya trending songs",
  "Kenyan TikTok songs",
  "Kenya YouTube challenge songs",
  "East Africa trending songs",
  "Tanzania trending songs",
  "new Kenyan music",
];

type TrendEntry = {
  title: string;
  artist: string;
  youtubeUrl: string;
  artworkUrl: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  publishedAt: string;
  query: string;
  searchRank: number;
};
export type TikTokTrendSignal = {
  title: string;
  playCount: number;
  likeCount: number;
  shareCount: number;
  commentCount: number;
  createTime: number;
  sourceUrl: string;
};

function text(value: unknown, limit: number): string {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}
function number(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function safeHttps(value: unknown, hosts: string[]): string {
  const raw = text(value, 600);
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && hosts.includes(url.hostname) ? url.toString() : "";
  } catch {
    return "";
  }
}
function safeArtwork(thumbnails: unknown): string {
  if (!isRecord(thumbnails)) return "";
  for (const candidate of Object.values(thumbnails)) {
    if (!isRecord(candidate)) continue;
    const url = safeHttps(candidate.url, ["i.ytimg.com", "yt3.ggpht.com"]);
    if (url) return url;
  }
  return "";
}
function normalizedKey(title: string, artist: string): string {
  return `${title} ${artist}`.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function youtubeTrendingSearchUrl(query: string, apiKey: string): string {
  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    order: "viewCount",
    maxResults: "25",
    videoEmbeddable: "true",
    safeSearch: "strict",
    q: query.trim().slice(0, 200),
    key: apiKey,
  });
  return `${YOUTUBE_SEARCH_ENDPOINT}?${params.toString()}`;
}
export function youtubeVideoStatsUrl(ids: string[], apiKey: string): string {
  const params = new URLSearchParams({ part: "snippet,statistics", id: ids.slice(0, 50).join(","), key: apiKey });
  return `${YOUTUBE_VIDEOS_ENDPOINT}?${params.toString()}`;
}

export function normalizeYouTubeTrendingResults(payload: unknown, query: string): TrendEntry[] {
  if (!isRecord(payload) || !Array.isArray(payload.items)) return [];
  return payload.items.flatMap((item, index): TrendEntry[] => {
    if (!isRecord(item) || !isRecord(item.id) || !isRecord(item.snippet)) return [];
    const id = text(item.id.videoId, 80);
    const snippet = item.snippet;
    const title = text(snippet.title, 200);
    const artist = text(snippet.channelTitle, 120);
    if (!id || !title || !artist) return [];
    return [{
      title,
      artist,
      youtubeUrl: `https://www.youtube.com/watch?v=${id}`,
      artworkUrl: safeArtwork(snippet.thumbnails),
      viewCount: 0,
      likeCount: 0,
      commentCount: 0,
      publishedAt: text(snippet.publishedAt, 40),
      query,
      searchRank: index + 1,
    }];
  });
}
export function applyYouTubeVideoStatistics(entries: TrendEntry[], payload: unknown): TrendEntry[] {
  if (!isRecord(payload) || !Array.isArray(payload.items)) return entries;
  const statsById = new Map<string, { viewCount: number; likeCount: number; commentCount: number; title: string; artist: string; artworkUrl: string; publishedAt: string }>();
  for (const item of payload.items) {
    if (!isRecord(item) || !isRecord(item.id) || !isRecord(item.statistics) || !isRecord(item.snippet)) continue;
    const id = text(item.id, 80);
    if (!id) continue;
    statsById.set(id, {
      viewCount: number(item.statistics.viewCount),
      likeCount: number(item.statistics.likeCount),
      commentCount: number(item.statistics.commentCount),
      title: text(item.snippet.title, 200),
      artist: text(item.snippet.channelTitle, 120),
      artworkUrl: safeArtwork(item.snippet.thumbnails),
      publishedAt: text(item.snippet.publishedAt, 40),
    });
  }
  return entries.map((entry) => {
    const id = new URL(entry.youtubeUrl).searchParams.get("v") || "";
    const stats = statsById.get(id);
    return stats ? { ...entry, ...stats } : entry;
  });
}

export function extractTikTokTrendSignals(html: string, sourceUrl: string): TikTokTrendSignal[] {
  const signals: TikTokTrendSignal[] = [];
  const pattern = /"desc":"([^"\\]*(?:\\.[^"\\]*)*)"[\s\S]{0,2200}?"stats":\{"diggCount":(\d+),"shareCount":(\d+),"commentCount":(\d+),"playCount":(\d+)/g;
  for (const match of html.matchAll(pattern)) {
    const title = match[1]?.replaceAll("\\\"", '"').split("#")[0].replace(/\s+/g, " ").trim().slice(0, 180) || "";
    if (title.length < 3) continue;
    signals.push({ title, likeCount: Number(match[2]), shareCount: Number(match[3]), commentCount: Number(match[4]), playCount: Number(match[5]), createTime: 0, sourceUrl });
  }
  const unique = new Map<string, TikTokTrendSignal>();
  for (const signal of signals) unique.set(signal.title.toLowerCase(), signal);
  return [...unique.values()].slice(0, 50);
}

function youtubeScore(entry: TrendEntry): number {
  const views = Math.log10(entry.viewCount + 1) * 140;
  const likes = Math.log10(entry.likeCount + 1) * 90;
  const comments = Math.log10(entry.commentCount + 1) * 55;
  const searchSignal = Math.max(0, 26 - entry.searchRank) * 3;
  const freshness = entry.publishedAt && Date.now() - Date.parse(entry.publishedAt) < 1000 * 60 * 60 * 24 * 730 ? 35 : 0;
  return views + likes + comments + searchSignal + freshness;
}
function tiktokScore(signal: TikTokTrendSignal): number {
  return Math.log10(signal.playCount + 1) * 160 + Math.log10(signal.likeCount + 1) * 110 + Math.log10(signal.shareCount + 1) * 80 + Math.log10(signal.commentCount + 1) * 45;
}

export function buildCriteriaTrendingChart(applePayload: unknown, youtubeEntries: TrendEntry[], tiktokSignals: TikTokTrendSignal[], max = 100): { updatedAt: string; tracks: MusicCatalogResult[]; sources: string[] } {
  const apple = normalizeAppleKenyaChart(applePayload).tracks;
  const tiktokByTitle = tiktokSignals.slice().sort((a, b) => tiktokScore(b) - tiktokScore(a));
  const youtubeByKey = new Map<string, TrendEntry>();
  for (const entry of youtubeEntries) {
    const key = normalizedKey(entry.title, entry.artist);
    const current = youtubeByKey.get(key);
    if (!current || youtubeScore(entry) > youtubeScore(current)) youtubeByKey.set(key, entry);
  }
  const social = [...youtubeByKey.values()].sort((a, b) => youtubeScore(b) - youtubeScore(a));
  const tracks: MusicCatalogResult[] = [];
  const seen = new Set<string>();
  const push = (track: MusicCatalogResult) => {
    const key = normalizedKey(track.title, track.artist) || track.playbackUrl;
    if (seen.has(key) || tracks.length >= max) return;
    seen.add(key);
    tracks.push({ ...track, rank: tracks.length + 1 });
  };
  for (const entry of social) {
    const matchingTikTok = tiktokByTitle.find((signal) => normalizedKey(signal.title, "").includes(normalizedKey(entry.title, "").slice(0, 24)));
    const signals = [`YouTube views ${entry.viewCount.toLocaleString()}`, `YouTube likes ${entry.likeCount.toLocaleString()}`, `YouTube comments ${entry.commentCount.toLocaleString()}`, `search: ${entry.query}`];
    if (matchingTikTok) signals.push(`TikTok plays ${matchingTikTok.playCount.toLocaleString()}`, `TikTok likes ${matchingTikTok.likeCount.toLocaleString()}`);
    push({ provider: "YouTube", id: new URL(entry.youtubeUrl).searchParams.get("v") || entry.youtubeUrl, title: entry.title, artist: entry.artist, genre: "Criteria trend", playbackUrl: entry.youtubeUrl, artworkUrl: entry.artworkUrl, sourcePageUrl: entry.youtubeUrl, credit: `${entry.artist} · TikTok/YouTube criteria ranking`, licenseName: "YouTube link", licenseUrl: entry.youtubeUrl, trendScore: youtubeScore(entry) + (matchingTikTok ? tiktokScore(matchingTikTok) : 0), trendSignals: signals });
  }
  for (const track of apple) push({ ...track, genre: track.genre || "Kenya chart", credit: `${track.artist} · Apple fallback in criteria ranking`, trendScore: Math.max(1, 100 - (track.rank || 100)), trendSignals: ["Apple Music Kenya fallback", "No duplicate social result"] });
  return { updatedAt: new Date().toISOString(), tracks, sources: [KENYA_TOP_SONGS_URL, ...TIKTOK_TRENDING_DISCOVERY_URLS, "https://www.youtube.com/results?search_query=Kenya+trending+songs"] };
}
