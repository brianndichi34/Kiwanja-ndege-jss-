import { useEffect, useState } from "react";
import { btnGhost, inputClass } from "@/components/school/gate";
import { formatPlaylistText, normalizeMusicOptions, parseMusicSetting, parsePlaylistText, resolveMusicSource, type MusicOptions, type MusicTrack } from "@/lib/school/music";
import { getCatholicTrendingMusic, getCriteriaTrendingMusic, getKenyanTrendingMusic, searchMusicCatalog, searchSpotifyCatalog } from "@/lib/school/api";
import type { MusicCatalogProvider, MusicCatalogResult } from "@/lib/school/music-catalogs/types";
import type { SpotifyCatalogTrack } from "@/lib/school/spotify";

export function MusicStudioCard({
  musicEnabled,
  musicUrl,
  automaticMusic,
  setAutomaticMusic,
  onFormChange,
  playlistText,
  setPlaylistText,
  musicGenre,
  setMusicGenre,
  musicOptions,
  setMusicOptions,
  flash,
}: {
  musicEnabled: boolean;
  musicUrl: string;
  automaticMusic: boolean;
  setAutomaticMusic: (value: boolean) => void;
  onFormChange: (patch: { musicEnabled?: boolean; musicUrl?: string }) => void;
  playlistText: string;
  setPlaylistText: (value: string) => void;
  musicGenre: string;
  setMusicGenre: (value: string) => void;
  musicOptions: MusicOptions;
  setMusicOptions: (value: MusicOptions | ((current: MusicOptions) => MusicOptions)) => void;
  flash: (message: string, bad?: boolean) => void;
}) {
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const [spotifyQuery, setSpotifyQuery] = useState("");
  const [spotifyResults, setSpotifyResults] = useState<SpotifyCatalogTrack[]>([]);
  const [spotifySearching, setSpotifySearching] = useState(false);
  const [spotifyError, setSpotifyError] = useState("");
  const [catalogProvider, setCatalogProvider] = useState<MusicCatalogProvider>("Internet Archive");
  const [catalogQuery, setCatalogQuery] = useState("");
  const [catalogResults, setCatalogResults] = useState<MusicCatalogResult[]>([]);
  const [catalogSearching, setCatalogSearching] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [kenyaChart, setKenyaChart] = useState<MusicCatalogResult[]>([]);
  const [kenyaChartUpdatedAt, setKenyaChartUpdatedAt] = useState("");
  const [kenyaChartLoading, setKenyaChartLoading] = useState(false);
  const [kenyaChartError, setKenyaChartError] = useState("");
  const [criteriaChart, setCriteriaChart] = useState<MusicCatalogResult[]>([]);
  const [criteriaChartUpdatedAt, setCriteriaChartUpdatedAt] = useState("");
  const [criteriaChartLoading, setCriteriaChartLoading] = useState(false);
  const [criteriaChartError, setCriteriaChartError] = useState("");
  const [top100Mode, setTop100Mode] = useState<"apple" | "criteria">("apple");
  const [catholicChart, setCatholicChart] = useState<MusicCatalogResult[]>([]);
  const [catholicChartUpdatedAt, setCatholicChartUpdatedAt] = useState("");
  const [catholicChartLoading, setCatholicChartLoading] = useState(false);
  const [catholicChartError, setCatholicChartError] = useState("");
  const [catholicPreviewTrackId, setCatholicPreviewTrackId] = useState<string | null>(null);
  const [selectedCatholicTrackIds, setSelectedCatholicTrackIds] = useState<string[]>([]);
  const parsedTracks = parsePlaylistText(playlistText, musicGenre);
  const nonEmptyLineCount = playlistText.split(/\r?\n/).filter((line) => line.trim()).length;
  const saved = parseMusicSetting(musicUrl);
  const previewTrack: MusicTrack | null = parsedTracks[0] || saved.tracks[0] || null;
  const previewUrl = previewTrack?.url || "";
  const previewSource = previewUrl ? resolveMusicSource(previewUrl, musicOptions.useProviderEmbeds) : null;
  const updateOption = <K extends keyof MusicOptions>(key: K, value: MusicOptions[K]) => {
    setMusicOptions((current) => ({ ...current, [key]: value }));
  };

  async function searchSpotify() {
    const query = spotifyQuery.trim();
    if (query.length < 2) {
      setSpotifyError("Enter at least two characters to search Spotify.");
      return;
    }
    setSpotifySearching(true);
    setSpotifyError("");
    try {
      const results = await searchSpotifyCatalog({ data: { query } });
      setSpotifyResults(results);
      if (!results.length) setSpotifyError("No matching Spotify tracks were found in the Kenya catalog.");
    } catch (error) {
      setSpotifyResults([]);
      setSpotifyError(error instanceof Error ? error.message : "Spotify search could not be completed.");
    } finally {
      setSpotifySearching(false);
    }
  }

  async function searchCatalog() {
    const query = catalogQuery.trim();
    if (query.length < 2) {
      setCatalogError("Enter at least two characters to search.");
      return;
    }
    setCatalogSearching(true);
    setCatalogError("");
    try {
      const results = await searchMusicCatalog({ data: { provider: catalogProvider, query } });
      setCatalogResults(results);
      if (!results.length) setCatalogError(`No matching ${catalogProvider} results were found.`);
    } catch (error) {
      setCatalogResults([]);
      setCatalogError(error instanceof Error ? error.message : `${catalogProvider} search could not be completed.`);
    } finally {
      setCatalogSearching(false);
    }
  }

  async function refreshKenyaChart() {
    setKenyaChartLoading(true);
    setKenyaChartError("");
    try {
      const result = await getKenyanTrendingMusic();
      setKenyaChart(result.tracks);
      setKenyaChartUpdatedAt(result.updatedAt || new Date().toISOString());
    } catch (error) {
      setKenyaChartError(error instanceof Error ? error.message : "The Kenya Top 100 could not be refreshed.");
    } finally {
      setKenyaChartLoading(false);
    }
  }

  async function refreshCriteriaChart() {
    setCriteriaChartLoading(true);
    setCriteriaChartError("");
    try {
      const result = await getCriteriaTrendingMusic();
      setCriteriaChart(result.tracks);
      setCriteriaChartUpdatedAt(result.updatedAt || new Date().toISOString());
    } catch (error) {
      setCriteriaChartError(error instanceof Error ? error.message : "The criteria-based Top 100 could not be refreshed.");
    } finally {
      setCriteriaChartLoading(false);
    }
  }

  async function refreshCatholicChart() {
    setCatholicChartLoading(true);
    setCatholicChartError("");
    try {
      const result = await getCatholicTrendingMusic();
      setCatholicChart(result.tracks);
      setSelectedCatholicTrackIds([]);
      setCatholicChartUpdatedAt(result.updatedAt || new Date().toISOString());
    } catch (error) {
      setCatholicChartError(error instanceof Error ? error.message : "Catholic trending songs could not be refreshed.");
    } finally {
      setCatholicChartLoading(false);
    }
  }

  useEffect(() => {
    void refreshKenyaChart();
    void refreshCriteriaChart();
    void refreshCatholicChart();
    const interval = window.setInterval(() => {
      void refreshKenyaChart();
      void refreshCriteriaChart();
      void refreshCatholicChart();
    }, 30 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, []);
  const activeTop100Chart = top100Mode === "apple" ? kenyaChart : criteriaChart;

  function addActiveTop100ToPlaylist() {
    const availableSlots = Math.max(0, 30 - nonEmptyLineCount);
    if (!activeTop100Chart.length) {
      flash(`Load the ${top100Mode === "apple" ? "Apple Music" : "criteria-based"} Top 100 first.`, true);
      return;
    }
    if (!availableSlots) {
      flash("The playlist already has 30 tracks. Remove a track before adding chart music.", true);
      return;
    }
    const existingUrls = new Set(parsedTracks.map((track) => track.url));
    const tracksToAdd = activeTop100Chart.filter((track) => !existingUrls.has(track.playbackUrl)).slice(0, availableSlots);
    if (!tracksToAdd.length) {
      flash("All loaded Top 100 tracks are already in the playlist.", true);
      return;
    }
    const lines = tracksToAdd.map((track) => `${`${track.title}${track.artist ? ` — ${track.artist}` : ""}`.replaceAll("|", "—")} | ${(track.genre || musicGenre || "Mixed").replaceAll("|", "—")} | ${track.playbackUrl}`);
    const existing = playlistText.split(/\r?\n/).filter((item) => item.trim());
    setPlaylistText([...existing, ...lines].join("\n"));
    onFormChange({ musicUrl: "" });
    setPreviewLoaded(false);
    flash(`${tracksToAdd.length} Top 100 track${tracksToAdd.length === 1 ? "" : "s"} added. Save the welcome-page settings to publish the playlist.`);
  }

  function addCatholicChartToPlaylist() {
    const availableSlots = Math.max(0, 30 - nonEmptyLineCount);
    if (!catholicChart.length) {
      flash("Load the Catholic Top 20 first.", true);
      return;
    }
    if (!availableSlots) {
      flash("The playlist already has 30 tracks. Remove a track before adding Catholic music.", true);
      return;
    }
    const existingUrls = new Set(parsedTracks.map((track) => track.url));
    const tracksToAdd = catholicChart.filter((track) => !existingUrls.has(track.playbackUrl)).slice(0, availableSlots);
    if (!tracksToAdd.length) {
      flash("All loaded Catholic chart tracks are already in the playlist.", true);
      return;
    }
    const lines = tracksToAdd.map((track) => `${`${track.title}${track.artist ? ` — ${track.artist}` : ""}`.replaceAll("|", "—")} | ${(track.genre || "Catholic / worship").replaceAll("|", "—")} | ${track.playbackUrl}`);
    const existing = playlistText.split(/\r?\n/).filter((item) => item.trim());
    setPlaylistText([...existing, ...lines].join("\n"));
    onFormChange({ musicUrl: "" });
    setPreviewLoaded(false);
    flash(`${tracksToAdd.length} Catholic track${tracksToAdd.length === 1 ? "" : "s"} added. Save the welcome-page settings to publish the playlist.`);
  }

  function addSelectedCatholicTracksToPlaylist() {
    const selectedTracks = catholicChart.filter((track) => selectedCatholicTrackIds.includes(track.id));
    const availableSlots = Math.max(0, 30 - nonEmptyLineCount);
    if (!selectedTracks.length) {
      flash("Select at least one Catholic song first.", true);
      return;
    }
    if (!availableSlots) {
      flash("The playlist already has 30 tracks. Remove a track before adding Catholic music.", true);
      return;
    }
    const existingUrls = new Set(parsedTracks.map((track) => track.url));
    const tracksToAdd = selectedTracks.filter((track) => !existingUrls.has(track.playbackUrl)).slice(0, availableSlots);
    if (!tracksToAdd.length) {
      flash("The selected Catholic songs are already in the playlist.", true);
      return;
    }
    const lines = tracksToAdd.map((track) => `${`${track.title}${track.artist ? ` — ${track.artist}` : ""}`.replaceAll("|", "—")} | ${(track.genre || "Catholic / worship").replaceAll("|", "—")} | ${track.playbackUrl}`);
    const existing = playlistText.split(/\r?\n/).filter((item) => item.trim());
    setPlaylistText([...existing, ...lines].join("\n"));
    setSelectedCatholicTrackIds([]);
    onFormChange({ musicUrl: "" });
    setPreviewLoaded(false);
    flash(`${tracksToAdd.length} selected Catholic track${tracksToAdd.length === 1 ? "" : "s"} added. Save the welcome-page settings to publish the playlist.`);
  }

  function addCatalogTrack(track: MusicCatalogResult) {
    if (parsedTracks.some((item) => item.url === track.playbackUrl)) {
      flash("That selection is already in the playlist.", true);
      return;
    }
    if (nonEmptyLineCount >= 30) {
      flash("The playlist supports up to 30 tracks. Remove a track before adding another.", true);
      return;
    }
    const title = `${track.title}${track.artist ? ` — ${track.artist}` : ""}`.replaceAll("|", "—");
    const genre = (track.genre || musicGenre || "Mixed").replaceAll("|", "—");
    const line = track.provider === "Jamendo"
      ? [title, genre, track.playbackUrl, "", track.credit, track.sourcePageUrl, track.licenseName, track.licenseUrl].join(" | ")
      : `${title} | ${genre} | ${track.playbackUrl}`;
    const existing = playlistText.split(/\r?\n/).filter((item) => item.trim());
    setPlaylistText([...existing, line].join("\n"));
    onFormChange({ musicUrl: "" });
    setPreviewLoaded(false);
    flash(track.provider === "Jamendo"
      ? "Jamendo track added with its creator credit, source link, and license. Review the track license, then save the welcome settings."
      : `${track.provider} selection added. Save the welcome-page settings to publish it.`);
  }

  function addSpotifyTrack(track: SpotifyCatalogTrack) {
    if (parsedTracks.some((item) => item.url === track.spotifyUrl)) {
      flash("That Spotify track is already in the playlist.", true);
      return;
    }
    if (nonEmptyLineCount >= 30) {
      flash("The playlist supports up to 30 tracks. Remove a track before adding another.", true);
      return;
    }
    const title = `${track.title}${track.artists ? ` — ${track.artists}` : ""}`.replaceAll("|", "—");
    const line = `${title} | ${musicGenre || "Mixed"} | ${track.spotifyUrl}`;
    const existing = playlistText.split(/\r?\n/).filter((item) => item.trim());
    setPlaylistText([...existing, line].join("\n"));
    onFormChange({ musicUrl: "" });
    setPreviewLoaded(false);
    flash("Spotify track added to the playlist. Save the welcome-page settings to publish it.");
  }

  function uploadAudio(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("audio/")) {
      flash("Choose a browser-recognized audio file.", true);
      return;
    }
    if (file.size > 500_000) {
      flash("Choose an audio file smaller than 500 KB so it can be saved safely with the website settings.", true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPlaylistText("");
      onFormChange({ musicUrl: String(reader.result || "") });
      setPreviewLoaded(false);
    };
    reader.onerror = () => flash("Could not read that audio file. Please try another file.", true);
    reader.readAsDataURL(file);
  }

  async function importPlaylist(file?: File) {
    if (!file) return;
    if (file.size > 800_000) {
      flash("Playlist JSON must be smaller than 800 KB.", true);
      return;
    }
    try {
      const imported = parseMusicSetting(await file.text());
      if (!imported.isPlaylist || !imported.tracks.length) {
        throw new Error("Choose a Kiwanja Ndege music playlist JSON file containing at least one supported track.");
      }
      setPlaylistText(formatPlaylistText(imported.tracks));
      setMusicGenre(imported.genre);
      setMusicOptions(imported.options);
      onFormChange({ musicUrl: "" });
      setPreviewLoaded(false);
      flash(`Imported ${imported.tracks.length} playlist track${imported.tracks.length === 1 ? "" : "s"}. Save the welcome design to publish.`);
    } catch (error) {
      flash(error instanceof Error ? error.message : "Could not read that playlist JSON file.", true);
    }
  }

  function exportPlaylist() {
    const tracks = parsedTracks.length ? parsedTracks : saved.tracks;
    if (!tracks.length) {
      flash("Add at least one playable track before exporting a playlist.", true);
      return;
    }
    const payload = {
      kind: "kiwanja-playlist",
      version: 1,
      genre: musicGenre || saved.genre,
      tracks,
      options: normalizeMusicOptions(musicOptions),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `kiwanja-music-playlist-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    flash("Music playlist exported as JSON.");
  }

  function testSource() {
    if (!previewUrl) {
      flash("Add a playable source or playlist track before testing.", true);
      return;
    }
    if (!previewSource || previewSource.kind === "invalid") {
      flash(previewSource?.message || "This source is not supported.", true);
      return;
    }
    setPreviewKey((key) => key + 1);
    setPreviewLoaded(true);
    if (previewSource.kind === "embed") flash(`${previewSource.provider} player loaded inside this page. Press Play in its player to test it.`);
    else flash("Audio preview loaded inside this page. Press Play to test the source.");
  }

  return <section className="overflow-hidden rounded-2xl border border-line bg-gradient-to-br from-navy/5 via-card to-brass/10">
    <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-4">
      <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-navy text-2xl text-white shadow" aria-hidden="true">♫</div>
      <div className="min-w-0 flex-1"><h3 className="font-semibold text-navy">Music studio</h3><p className="text-xs text-muted">Publish songs here for every portal role that the Super Admin allows. Staff can play this school playlist or choose a station from the live-radio finder in their own Music dock.</p></div>
      <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={musicEnabled} onChange={(event) => onFormChange({ musicEnabled: event.target.checked })} /> Enable</label>
    </div>
    <div className="space-y-4 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium">Upload audio <span className="font-normal text-muted">(browser-supported audio · up to 500 KB)</span><input className="mt-2 block w-full text-sm" type="file" accept="audio/*" onChange={(event) => { uploadAudio(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>
        <label className="block text-sm font-medium">Single audio or provider share URL<input className={inputClass + " mt-1"} type="text" inputMode="url" autoCapitalize="off" placeholder="https://… or spotify:track:…" value={musicUrl.startsWith("data:audio/") || musicUrl.startsWith("{") ? "" : musicUrl} onChange={(event) => { setPlaylistText(""); onFormChange({ musicUrl: event.target.value.trim() }); setPreviewLoaded(false); }} /></label>
      </div>
      {musicUrl.startsWith("data:audio/") ? <p className="rounded-lg border border-line bg-card p-3 text-sm text-muted">Uploaded audio is ready. The player uses the browser's native audio support for this format.</p> : null}
      <section className="space-y-3 rounded-xl border border-line bg-card p-3" aria-labelledby="music-playback-title">
        <div><h4 id="music-playback-title" className="font-semibold text-navy">Advanced playback settings</h4><p className="text-xs text-muted">These school-wide preferences are saved with the welcome-page music configuration.</p></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">Default volume: {Math.round(musicOptions.defaultVolume * 100)}%<input className="mt-2 w-full" type="range" min="0" max="1" step="0.05" value={musicOptions.defaultVolume} onChange={(event) => updateOption("defaultVolume", Number(event.target.value))} /></label>
          <label className="block text-sm">Playback speed<select className={inputClass + " mt-1"} value={musicOptions.playbackRate} onChange={(event) => updateOption("playbackRate", Number(event.target.value))}><option value="0.75">0.75×</option><option value="1">Normal</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label>
          <label className="block text-sm">Repeat mode<select className={inputClass + " mt-1"} value={musicOptions.repeatMode} onChange={(event) => updateOption("repeatMode", event.target.value as MusicOptions["repeatMode"])}><option value="all">Repeat playlist</option><option value="one">Repeat current track</option><option value="off">No repeat</option></select></label>
          <label className="block text-sm">Default player position<select className={inputClass + " mt-1"} value={musicOptions.playerPosition} onChange={(event) => updateOption("playerPosition", event.target.value as MusicOptions["playerPosition"])}><option value="bottom">Bottom-right corner</option><option value="top">Top-right corner</option></select></label>
          <label className="block text-sm">Failed-source retries: {musicOptions.maxRetries}<input className="mt-2 w-full" type="range" min="0" max="3" step="1" value={musicOptions.maxRetries} onChange={(event) => updateOption("maxRetries", Number(event.target.value))} /></label>
          <label className="block text-sm">Retry delay: {musicOptions.retryDelayMs} ms<input className="mt-2 w-full" type="range" min="0" max="5000" step="250" value={musicOptions.retryDelayMs} onChange={(event) => updateOption("retryDelayMs", Number(event.target.value))} /></label>
          <label className="block text-sm">Audio preload<select className={inputClass + " mt-1"} value={musicOptions.preload} onChange={(event) => updateOption("preload", event.target.value as MusicOptions["preload"])}><option value="none">None (data saver)</option><option value="metadata">Metadata only</option><option value="auto">Browser default</option></select></label>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={musicOptions.shuffle} onChange={(event) => updateOption("shuffle", event.target.checked)} /> Shuffle playlist by default</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={musicOptions.rememberTrack} onChange={(event) => updateOption("rememberTrack", event.target.checked)} /> Remember last track on this device</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={musicOptions.autoNext} onChange={(event) => updateOption("autoNext", event.target.checked)} /> Automatically play next track</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={musicOptions.compact} onChange={(event) => updateOption("compact", event.target.checked)} /> Compact player layout</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={musicOptions.showQueue} onChange={(event) => updateOption("showQueue", event.target.checked)} /> Show queue by default</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={musicOptions.retryOnError} onChange={(event) => updateOption("retryOnError", event.target.checked)} /> Retry after a source error</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={musicOptions.useProviderEmbeds} onChange={(event) => updateOption("useProviderEmbeds", event.target.checked)} /> Play recognized provider links in-page</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={musicOptions.rememberVolume} onChange={(event) => updateOption("rememberVolume", event.target.checked)} /> Remember volume on each staff device</label>
        </div>
      </section>
      <section className="space-y-3 rounded-xl border border-line bg-card p-3" aria-labelledby="music-playlist-title">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h4 id="music-playlist-title" className="font-semibold text-navy">Playlist library</h4><p className="text-xs text-muted">Mix licensed direct streams and supported provider share links. Up to 30 tracks. Save the welcome-page settings to publish these songs to permitted staff.</p></div><div className="flex flex-wrap gap-2"><label className={btnGhost + " cursor-pointer"}>Import playlist JSON<input className="sr-only" type="file" accept="application/json,.json" onChange={(event) => { void importPlaylist(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label><button className={btnGhost} type="button" onClick={exportPlaylist}>Export playlist JSON</button></div></div>
        <section className="space-y-3 rounded-xl border border-line bg-navy/5 p-3" aria-labelledby="music-catalog-title">
          <div>
            <h5 id="music-catalog-title" className="font-semibold text-navy">Find music to add</h5>
            <p className="text-xs text-muted">Internet Archive search works without API keys. Other providers remain available when their server-side credentials are configured.</p>
          </div>
          <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); void searchCatalog(); }}>
            <label className="text-sm font-medium">Source<select className={inputClass + " mt-1 min-w-36"} value={catalogProvider} onChange={(event) => { setCatalogProvider(event.target.value as MusicCatalogProvider); setCatalogResults([]); setCatalogError(""); }}>
              <option value="Jamendo">Jamendo (licensed tracks)</option>
              <option value="YouTube">YouTube</option>
              <option value="SoundCloud">SoundCloud</option>
              <option value="Internet Archive">Internet Archive (no key)</option>
            </select></label>
            <label className="min-w-48 flex-1 text-sm font-medium">Track or artist<input className={inputClass + " mt-1"} value={catalogQuery} maxLength={100} onChange={(event) => setCatalogQuery(event.target.value)} placeholder="Search songs or artists" /></label>
            <button className={btnGhost} type="submit" disabled={catalogSearching}>{catalogSearching ? "Searching…" : `Search ${catalogProvider}`}</button>
          </form>
          {catalogError ? <p role="status" className="text-sm text-muted">{catalogError}</p> : null}
          {catalogResults.length ? <ul className="grid gap-2 sm:grid-cols-2">{catalogResults.map((track) => {
            const alreadyAdded = parsedTracks.some((item) => item.url === track.playbackUrl);
            return <li key={`${track.provider}-${track.id}`} className="flex min-w-0 items-center gap-3 rounded-lg border border-line bg-card p-2">
              {track.artworkUrl ? <img className="size-12 shrink-0 rounded object-cover" src={track.artworkUrl} alt="" loading="lazy" /> : <span className="grid size-12 shrink-0 place-items-center rounded bg-navy/10 text-xl" aria-hidden="true">♫</span>}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{track.title}</p>
                <p className="truncate text-xs text-muted">{track.artist}{track.genre ? ` · ${track.genre}` : ""} · {track.provider}</p>
                {track.licenseName ? <p className="truncate text-xs text-muted">License: {track.licenseUrl ? <a className="underline" href={track.licenseUrl} target="_blank" rel="noreferrer">{track.licenseName}</a> : track.licenseName}</p> : null}
                {track.sourcePageUrl ? <a className="text-xs font-semibold text-navy underline" href={track.sourcePageUrl} target="_blank" rel="noreferrer">Open source page ↗</a> : null}
              </div>
              <button className={btnGhost} type="button" disabled={alreadyAdded || nonEmptyLineCount >= 30} onClick={() => addCatalogTrack(track)}>{alreadyAdded ? "Added" : "Add"}</button>
            </li>;
          })}</ul> : null}
          <p className="text-xs text-muted">Internet Archive needs no key and returns public audio items with a source page for license review. Keys for the other catalogs stay server-side and are never sent to the browser.</p>
        </section>
        <section className="space-y-3 rounded-xl border border-brass/40 bg-brass/10 p-3" aria-labelledby="kenya-top-100-title">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h5 id="kenya-top-100-title" className="font-semibold text-navy">Kenya Top 100 trending music</h5><p className="text-xs text-muted">Choose Apple Music’s current storefront chart or a general TikTok/YouTube criteria chart. Both sources refresh automatically on entry and every 30 minutes, and each can also be refreshed manually.</p></div><div className="flex flex-wrap gap-2"><button className={top100Mode === "apple" ? btnGhost + " bg-navy text-white" : btnGhost} type="button" onClick={() => setTop100Mode("apple")}>Apple Music Top 100</button><button className={top100Mode === "criteria" ? btnGhost + " bg-navy text-white" : btnGhost} type="button" onClick={() => setTop100Mode("criteria")}>TikTok/YouTube criteria Top 100</button><button className={btnGhost} type="button" disabled={top100Mode === "apple" ? kenyaChartLoading : criteriaChartLoading} onClick={() => { void (top100Mode === "apple" ? refreshKenyaChart() : refreshCriteriaChart()); }}>{(top100Mode === "apple" ? kenyaChartLoading : criteriaChartLoading) ? "Refreshing…" : "Refresh selected chart"}</button><button className={btnGhost} type="button" disabled={!activeTop100Chart.length || nonEmptyLineCount >= 30} onClick={addActiveTop100ToPlaylist}>Add all available ({Math.max(0, 30 - nonEmptyLineCount)})</button></div></div>
          <p className="text-xs text-muted">{top100Mode === "apple" ? `${kenyaChart.length} Apple Music tracks loaded${kenyaChartUpdatedAt ? ` · updated ${kenyaChartUpdatedAt}` : ""}` : `${criteriaChart.length} criteria-ranked tracks loaded${criteriaChartUpdatedAt ? ` · updated ${criteriaChartUpdatedAt}` : ""}`}</p>
          {kenyaChartError && top100Mode === "apple" ? <p role="status" className="rounded-lg border border-bad/30 bg-bad/5 p-2 text-sm text-bad">{kenyaChartError}</p> : null}
          {criteriaChartError && top100Mode === "criteria" ? <p role="status" className="rounded-lg border border-bad/30 bg-bad/5 p-2 text-sm text-bad">{criteriaChartError}</p> : null}
          {activeTop100Chart.length ? <ul className="grid max-h-[38rem] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">{activeTop100Chart.map((track) => { const alreadyAdded = parsedTracks.some((item) => item.url === track.playbackUrl); return <li key={`${track.id}-${track.rank}`} className="flex min-w-0 items-center gap-3 rounded-lg border border-line bg-card p-2"><span className="w-7 shrink-0 text-center text-sm font-bold text-navy">{track.rank}</span>{track.artworkUrl ? <img className="size-12 shrink-0 rounded object-cover" src={track.artworkUrl} alt="" loading="lazy" /> : <span className="grid size-12 shrink-0 place-items-center rounded bg-navy/10 text-xl" aria-hidden="true">♫</span>}<div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{track.title}</p><p className="truncate text-xs text-muted">{track.artist} · {track.genre}</p>{track.trendSignals?.length ? <p className="truncate text-xs text-muted" title={track.trendSignals.join(" · ")}>{track.trendSignals.slice(0, 2).join(" · ")}</p> : null}<a className="text-xs font-semibold text-navy underline" href={track.sourcePageUrl} target="_blank" rel="noreferrer">Open {top100Mode === "apple" ? "Apple Music" : track.provider} ↗</a></div><button className={btnGhost} type="button" disabled={alreadyAdded || nonEmptyLineCount >= 30} onClick={() => addCatalogTrack(track)}>{alreadyAdded ? "Added" : "Add"}</button></li>; })}</ul> : <p className="text-sm text-muted">No chart loaded yet. Use either chart button above to refresh it.</p>}
        </section>
        <section className="space-y-3 rounded-xl border border-line bg-card p-3" aria-labelledby="catholic-top-10-title">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h5 id="catholic-top-10-title" className="font-semibold text-navy">East African Kiswahili Catholic Top 20</h5><p className="text-xs text-muted">Automatically loads on entry and refreshes every 30 minutes. It prioritizes Kiswahili, Kenyan, Tanzanian, Kikuyu, and TikTok-style Catholic song searches, then fills remaining places from Apple Music.</p></div><div className="flex flex-wrap items-center gap-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={catholicChart.length > 0 && selectedCatholicTrackIds.length === catholicChart.length} disabled={!catholicChart.length} onChange={(event) => setSelectedCatholicTrackIds(event.target.checked ? catholicChart.map((track) => track.id) : [])} /> Select all</label><button className={btnGhost} type="button" disabled={catholicChartLoading} onClick={() => { void refreshCatholicChart(); }}>{catholicChartLoading ? "Refreshing…" : catholicChart.length ? "Refresh Kiswahili Top 20" : "Load Kiswahili Top 20"}</button><button className={btnGhost} type="button" disabled={!selectedCatholicTrackIds.length || nonEmptyLineCount >= 30} onClick={addSelectedCatholicTracksToPlaylist}>Add selected ({selectedCatholicTrackIds.length})</button><button className={btnGhost} type="button" disabled={!catholicChart.length || nonEmptyLineCount >= 30} onClick={addCatholicChartToPlaylist}>Add all available ({Math.max(0, 30 - nonEmptyLineCount)})</button></div></div>
          {catholicChartUpdatedAt ? <p className="text-xs text-muted">{catholicChart.length} ranked tracks loaded · refreshed {catholicChartUpdatedAt}</p> : null}
          {catholicChartError ? <p role="status" className="rounded-lg border border-bad/30 bg-bad/5 p-2 text-sm text-bad">{catholicChartError}</p> : null}
          {catholicChart.length ? <ul className="grid gap-2 sm:grid-cols-2">{catholicChart.map((track) => { const alreadyAdded = parsedTracks.some((item) => item.url === track.playbackUrl); const previewing = catholicPreviewTrackId === track.id; return <li key={`${track.id}-${track.rank}`} className="flex min-w-0 flex-wrap items-center gap-3 rounded-lg border border-line bg-paper p-2"><input className="size-4 shrink-0" type="checkbox" aria-label={`Select ${track.title} by ${track.artist}`} checked={selectedCatholicTrackIds.includes(track.id)} disabled={alreadyAdded} onChange={(event) => setSelectedCatholicTrackIds((current) => event.target.checked ? [...new Set([...current, track.id])] : current.filter((id) => id !== track.id))} /><span className="w-7 shrink-0 text-center text-sm font-bold text-navy">{track.rank}</span>{track.artworkUrl ? <img className="size-12 shrink-0 rounded object-cover" src={track.artworkUrl} alt="" loading="lazy" /> : <span className="grid size-12 shrink-0 place-items-center rounded bg-navy/10 text-xl" aria-hidden="true">✝</span>}<div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{track.title}</p><p className="truncate text-xs text-muted">{track.artist}</p><a className="text-xs font-semibold text-navy underline" href={track.sourcePageUrl} target="_blank" rel="noreferrer">Open source ↗</a></div><div className="flex shrink-0 gap-2"><button className={btnGhost} type="button" disabled={!track.previewUrl} title={track.previewUrl ? "Play a short Apple Music preview" : "No short preview is available for this song"} onClick={() => setCatholicPreviewTrackId(previewing ? null : track.id)}>{previewing ? "Stop" : track.previewUrl ? "Preview" : "No preview"}</button><button className={btnGhost} type="button" disabled={alreadyAdded || nonEmptyLineCount >= 30} onClick={() => addCatalogTrack(track)}>{alreadyAdded ? "Added" : "Add"}</button></div>{previewing && track.previewUrl ? <audio className="w-full basis-full" controls autoPlay preload="metadata" src={track.previewUrl} onEnded={() => setCatholicPreviewTrackId(null)} onError={() => { setCatholicPreviewTrackId(null); flash("This Apple Music preview is temporarily unavailable.", true); }} /> : null}</li>; })}</ul> : <p className="text-sm text-muted">No East African Kiswahili Catholic songs loaded yet. It will load automatically, or use the refresh button above.</p>}
        </section>
        <div className="space-y-3 rounded-xl border border-line bg-navy/5 p-3">
          <div><h5 className="font-semibold text-navy">Search Spotify tracks (optional)</h5><p className="text-xs text-muted">Spotify catalog search is optional and depends on Spotify app/account eligibility. You do not need Spotify Premium to use the Jamendo, YouTube, or SoundCloud options above; Spotify selections still use Spotify’s own embedded player.</p></div>
          <div className="flex flex-wrap gap-2"><label className="min-w-48 flex-1 text-sm font-medium">Track or artist<input className={inputClass + " mt-1"} value={spotifyQuery} maxLength={100} onChange={(event) => setSpotifyQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void searchSpotify(); } }} placeholder="Search songs or artists" /></label><button className={btnGhost + " self-end"} type="button" disabled={spotifySearching} onClick={() => { void searchSpotify(); }}>{spotifySearching ? "Searching…" : "Search Spotify"}</button></div>
          {spotifyError ? <p role="status" className="text-sm text-muted">{spotifyError}</p> : null}
          {spotifyResults.length ? <ul className="grid gap-2 sm:grid-cols-2">{spotifyResults.map((track) => {
            const alreadyAdded = parsedTracks.some((item) => item.url === track.spotifyUrl);
            return <li key={track.id} className="flex min-w-0 items-center gap-3 rounded-lg border border-line bg-card p-2">
              {track.artwork ? <img className="size-12 shrink-0 rounded object-cover" src={track.artwork} alt={track.album ? `${track.album} cover` : "Album artwork"} loading="lazy" /> : <div className="grid size-12 shrink-0 place-items-center rounded bg-navy/10 text-xl" aria-hidden="true">♫</div>}
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{track.title}</p><p className="truncate text-xs text-muted">{track.artists}{track.album ? ` · ${track.album}` : ""}</p></div>
              <button className={btnGhost} type="button" disabled={alreadyAdded || nonEmptyLineCount >= 30} onClick={() => addSpotifyTrack(track)}>{alreadyAdded ? "Added" : "Add"}</button>
            </li>;
          })}</ul> : null}
          <p className="text-xs text-muted">Search credentials stay server-side. Add <span className="font-mono">SPOTIFY_CLIENT_ID</span> and <span className="font-mono">SPOTIFY_CLIENT_SECRET</span> as deployment secrets to enable catalog search; never place them in browser code or a public ZIP.</p>
        </div>
        <label className="flex items-center gap-2 rounded-lg border border-brass/40 bg-brass/10 p-3 text-sm"><input type="checkbox" checked={automaticMusic} onChange={(event) => { setAutomaticMusic(event.target.checked); if (event.target.checked) { setPlaylistText(""); onFormChange({ musicUrl: "" }); } }} /> <span><strong>Automatic online music</strong><span className="block text-xs text-muted">No upload, URL, or API key required. Updates from the selected option: Catholic uses Kiswahili/East African Catholic YouTube + TikTok trending signals; Trending uses Kenya YouTube/TikTok; other genres search that genre trending. Refreshes every 30 minutes in the dock.</span></span></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-medium">Music genre or style<select className={inputClass + " mt-1"} value={musicGenre} onChange={(event) => setMusicGenre(event.target.value)}><option>Mixed</option><option>Catholic</option><option>Catholic Kiswahili</option><option>Kenya Trending</option><option>TikTok/YouTube Trending</option><option>Gospel</option><option>Bongo Flava</option><option>Afrobeats</option><option>Gengetone</option><option>Kapuka</option><option>Kenyan Hip Hop</option><option>Wakadinali</option><option>East African</option><option>Amapiano</option><option>Afro House</option><option>Dancehall</option><option>Reggae</option><option>Reggaeton</option><option>Rhumba</option><option>Kizomba</option><option>Zouk</option><option>Highlife</option><option>Soukous</option><option>World</option><option>Pop</option><option>R&amp;B</option><option>Soul</option><option>Blues</option><option>Jazz</option><option>Classical</option><option>Opera</option><option>Folk</option><option>Country</option><option>Rock</option><option>Metal</option><option>House</option><option>Techno</option><option>EDM</option><option>Lo-fi</option><option>Ambient</option><option>Instrumental</option><option>School / Calm</option></select></label><label className="block text-sm font-medium">Custom genre or artist <span className="font-normal text-muted">(for example: Wakadinali)</span><input className={inputClass + " mt-1"} value={musicGenre} maxLength={60} onChange={(event) => setMusicGenre(event.target.value)} placeholder="Type any genre, artist, or style" /></label></div>
        <label className="block text-sm font-medium">Playlist, one track per line<textarea className={inputClass + " mt-1 min-h-32 w-full"} value={playlistText} onChange={(event) => setPlaylistText(event.target.value)} placeholder={"Morning Song | Gospel | https://cdn.example/song.mp3 | https://backup.example/song.mp3\nClassical selection | Classical | https://open.spotify.com/track/…"} /></label>
        <a className="text-sm font-semibold text-navy underline" href="https://kaino.dev/library/music" target="_blank" rel="noreferrer">Browse a CC0 royalty-free music library ↗</a>
        <p className="text-xs text-muted">Line format: <span className="font-mono">Title | Genre | Audio or provider URL | Optional fallback | Optional credit | Source page | License name | License URL</span>. YouTube, Spotify, SoundCloud, Apple Music, Mixcloud, Deezer, and TIDAL links use official in-page embeds; Jamendo tracks use their HTTPS audio stream and retain creator/source/license attribution. Direct sources must be browser-playable. Automatic retries/fallback detection apply to direct audio; embedded providers control their own errors and volume.</p>
        <div className="flex flex-wrap items-center gap-2"><button className={btnGhost} type="button" onClick={testSource} disabled={!previewUrl}>Load / test selected source</button><span className="text-xs text-muted">{parsedTracks.length} valid track{parsedTracks.length === 1 ? "" : "s"} in the editor</span></div>
        {nonEmptyLineCount > 30 ? <p role="status" className="text-xs text-bad">The playlist supports 30 tracks. The extra non-empty lines will not be saved.</p> : null}
        {previewLoaded && previewSource?.kind === "embed" ? <div key={previewKey} className="rounded-xl border border-line bg-white p-2"><p className="mb-2 text-xs font-semibold text-muted">{previewSource.provider} preview · playback stays on this page</p><iframe className="w-full rounded-lg" style={{ height: `${Math.max(200, previewSource.height)}px` }} src={previewSource.url} title={`${previewSource.provider} music preview`} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; clipboard-write; web-share" allowFullScreen /></div> : null}
        {previewLoaded && previewSource?.kind === "audio" ? <div key={previewKey} className="rounded-xl border border-line bg-white p-3"><p className="mb-2 text-xs font-semibold text-muted">Direct audio preview · playback stays on this page</p><audio className="w-full" controls preload={musicOptions.preload} src={previewSource.url} onError={() => flash("This source could not be played here. Check the direct media URL, browser codec support, and provider access rules.", true)} /></div> : null}
        {previewLoaded && previewSource?.kind === "invalid" ? <p className="rounded-xl border border-bad/30 bg-bad/5 p-3 text-sm text-bad">{previewSource.message}</p> : null}
      </section>
      <p className="rounded-xl bg-navy/5 p-3 text-xs text-muted">The portal does not redirect the player to another site. Tap Play in the dock to start direct audio/Jamendo streams or a live radio station; embedded services must be started with their official in-page Play control. Browser autoplay policies, provider account/region rules, codec support, and stream availability still apply. Jamendo search is for non-commercial use under its API terms, and each track’s license must be checked. Use music the school is authorized to play.</p>
    </div>
  </section>;
}
