import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAppleKenyaChart } from "./apple.ts";

test("normalizes the Kenya chart and preserves rank and safe Apple links", () => {
  const result = normalizeAppleKenyaChart({ feed: { updated: "Sat, 28 Nov 2026 19:42:41 +0000", results: [{ id: "123", name: "Song", artistName: "Artist", url: "https://music.apple.com/ke/album/song/1?i=123", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/a/100x100bb.jpg", genres: [{ name: "Afrobeats" }] }] } });
  assert.equal(result.updatedAt, "Sat, 28 Nov 2026 19:42:41 +0000");
  assert.deepEqual(result.tracks[0], { provider: "Apple Music", id: "123", title: "Song", artist: "Artist", genre: "Afrobeats", playbackUrl: "https://music.apple.com/ke/album/song/1?i=123", artworkUrl: "https://is1-ssl.mzstatic.com/image/thumb/a/100x100bb.jpg", sourcePageUrl: "https://music.apple.com/ke/album/song/1?i=123", credit: "Artist · Apple Music Kenya chart", licenseName: "Apple Music preview / link", licenseUrl: "https://music.apple.com/ke/album/song/1?i=123", rank: 1 });
});

test("caps the chart at 100 and drops unsafe or incomplete entries", () => {
  const results = Array.from({ length: 105 }, (_, index) => ({ id: String(index), name: `Song ${index}`, artistName: "Artist", url: index === 0 ? "http://music.apple.com/ke/song" : `https://music.apple.com/ke/song/${index}`, artworkUrl100: "https://evil.example/art.jpg" }));
  const result = normalizeAppleKenyaChart({ feed: { results } });
  assert.equal(result.tracks.length, 100);
  assert.equal(result.tracks[0]?.rank, 2);
  assert.equal(result.tracks[0]?.artworkUrl, "");
});
