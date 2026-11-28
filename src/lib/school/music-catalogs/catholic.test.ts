import assert from "node:assert/strict";
import test from "node:test";
import { normalizeCatholicSearchResults } from "./catholic.ts";

test("normalizes live Apple Catholic search results with numeric track IDs", () => {
  const tracks = normalizeCatholicSearchResults([{ results: [{ trackId: 1888189820, trackName: "Here I Am Lord", artistName: "Catholic Church Songs", trackViewUrl: "https://music.apple.com/ke/album/here-i-am-lord/1888189533?i=1888189820", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/example/100x100bb.jpg", previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/example.m4a" }] }], 20);
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0]?.id, "1888189820");
  assert.equal(tracks[0]?.previewUrl, "https://audio-ssl.itunes.apple.com/itunes-assets/example.m4a");
});
