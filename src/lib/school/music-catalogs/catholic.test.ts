import assert from "node:assert/strict";
import test from "node:test";
import { extractTikTokCatholicSignal, isCatholicMusicEntry, normalizeCatholicSearchResults, prioritizeCatholicResults } from "./catholic.ts";

test("normalizes live Apple Catholic search results with numeric track IDs", () => {
  const tracks = normalizeCatholicSearchResults([{ results: [{ trackId: 1888189820, trackName: "Here I Am Lord", artistName: "Catholic Church Songs", trackViewUrl: "https://music.apple.com/ke/album/here-i-am-lord/1888189533?i=1888189820", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/example/100x100bb.jpg", previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/example.m4a" }] }], 20);
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0]?.id, "1888189820");
  assert.equal(tracks[0]?.previewUrl, "https://audio-ssl.itunes.apple.com/itunes-assets/example.m4a");
});

test("extracts the supplied TikTok song title and engagement metrics", () => {
  const signal = extractTikTokCatholicSignal('{"desc":"ROAD TO 1MILLION VIEWS ON USIOGOPE NJOO #catholicmusic","createTime":"1689314407","stats":{"diggCount":53700,"shareCount":1869,"commentCount":440,"playCount":1500000}}', "https://vt.tiktok.com/ZSsUbdbgx/");
  assert.equal(signal?.query, "USIOGOPE NJOO");
  assert.equal(signal?.playCount, 1_500_000);
  assert.equal(signal?.shareCount, 1_869);
});

test("keeps the Catholic chart limited to Catholic church-music identities", () => {
  assert.equal(isCatholicMusicEntry({ artistName: "Mtakatifu Kizito Makuburi Choir", trackName: "Jitwike Godoro" }), true);
  assert.equal(isCatholicMusicEntry({ artistName: "Kwaya Kuu Mt. Yoseph Jimbo Kuu DSM", trackName: "Bwana Utuhurumie" }), true);
  assert.equal(isCatholicMusicEntry({ artistName: "Sauti Tamu Melodies", collectionName: "Catholic Tanzania" }), true);
  assert.equal(isCatholicMusicEntry({ artistName: "Popular Gospel Artist", trackName: "Wewe ni Mungu" }), false);
  const tracks = normalizeCatholicSearchResults([{ results: [
    { trackId: 1, trackName: "Wewe ni Mungu", artistName: "Popular Gospel Artist", trackViewUrl: "https://music.apple.com/ke/song/1" },
    { trackId: 2, trackName: "Jitwike Godoro", artistName: "Mtakatifu Kizito Makuburi Choir", trackViewUrl: "https://music.apple.com/ke/song/2" },
  ] }], 20);
  assert.deepEqual(tracks.map((track) => track.id), ["2"]);
});

test("prioritizes approximately 75 percent of the Top 20 from curated Catholic artists", () => {
  const results = Array.from({ length: 15 }, (_, index) => ({
    trackId: index + 1,
    trackName: `Priority song ${index + 1}`,
    artistName: index === 0 ? "St. Hildegard Choir" : "Mtakatifu Kizito Makuburi Choir",
    trackViewUrl: `https://music.apple.com/ke/song/${index + 1}`,
  }));
  results.push(...Array.from({ length: 5 }, (_, index) => ({
    trackId: index + 16,
    trackName: `Discovery song ${index + 1}`,
    artistName: "Kwaya ya Parokia Catholic Discovery",
    trackViewUrl: `https://music.apple.com/ke/song/${index + 16}`,
  })));
  const ranked = prioritizeCatholicResults(normalizeCatholicSearchResults([{ results }], 100), 20);
  assert.equal(ranked.slice(0, 15).filter((track) => /Hildegard|Makuburi/.test(track.artist)).length, 15);
  assert.equal(ranked.length, 20);
});
