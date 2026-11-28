import type { MusicCatalogResult } from "./types.ts";

export const KENYA_TOP_SONGS_URL = "https://rss.applemarketingtools.com/api/v2/ke/music/most-played/100/songs.json";

type AppleChartEntry = {
  artistName?: unknown;
  id?: unknown;
  name?: unknown;
  artworkUrl100?: unknown;
  genres?: unknown;
  url?: unknown;
};

function text(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function safeHttpsUrl(value: unknown, host: string): string {
  const raw = text(value, 500);
  if (!raw) return "";
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && url.hostname === host ? url.toString() : "";
  } catch {
    return "";
  }
}

function genre(value: unknown): string {
  if (!Array.isArray(value)) return "Kenya chart";
  const first = value.find((item) => item && typeof item === "object" && typeof (item as { name?: unknown }).name === "string") as { name: string } | undefined;
  return first?.name?.trim().slice(0, 100) || "Kenya chart";
}

export function normalizeAppleKenyaChart(payload: unknown): { updatedAt: string; tracks: MusicCatalogResult[] } {
  const feed = payload && typeof payload === "object" ? (payload as { feed?: unknown }).feed : undefined;
  const source = feed && typeof feed === "object" ? feed as { updated?: unknown; results?: unknown } : {};
  const entries = Array.isArray(source.results) ? source.results : [];
  const tracks = entries.flatMap((raw, index): MusicCatalogResult[] => {
    if (!raw || typeof raw !== "object") return [];
    const entry = raw as AppleChartEntry;
    const id = text(entry.id, 100);
    const title = text(entry.name, 180);
    const artist = text(entry.artistName, 180);
    const sourcePageUrl = safeHttpsUrl(entry.url, "music.apple.com");
    const artworkUrl = safeHttpsUrl(entry.artworkUrl100, "is1-ssl.mzstatic.com");
    if (!id || !title || !artist || !sourcePageUrl) return [];
    return [{
      provider: "Apple Music",
      id,
      title,
      artist,
      genre: genre(entry.genres),
      playbackUrl: sourcePageUrl,
      artworkUrl,
      sourcePageUrl,
      credit: `${artist} · Apple Music Kenya chart`,
      licenseName: "Apple Music preview / link",
      licenseUrl: sourcePageUrl,
      rank: index + 1,
    }];
  }).slice(0, 100);
  return { updatedAt: text(source.updated, 120), tracks };
}
