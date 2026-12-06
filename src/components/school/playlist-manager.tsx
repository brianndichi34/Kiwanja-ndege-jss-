import { useEffect, useState } from "react";
import { btnClass, btnGhost, errText, inputClass } from "@/components/school/gate";
import { getCatholicTrendingMusic, getCriteriaTrendingMusic, getKenyanTrendingMusic, getWelcomePage, saveMusicPlaylist } from "@/lib/school/api";
import { DEFAULT_MUSIC_OPTIONS, normalizeMusicOptions, parseMusicSetting, type MusicOptions, type MusicTrack } from "@/lib/school/music";
import type { MusicCatalogResult } from "@/lib/school/music-catalogs/types";

function blankTrack(genre: string): MusicTrack { return { title: "", genre: genre || "Mixed", url: "" }; }

export function PlaylistManagerCard({ flash }: { flash: (message: string, bad?: boolean) => void }) {
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [genre, setGenre] = useState("Mixed");
  const [enabled, setEnabled] = useState(false);
  const [options, setOptions] = useState<MusicOptions>(DEFAULT_MUSIC_OPTIONS);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [chart, setChart] = useState<MusicCatalogResult[]>([]);
  const [chartName, setChartName] = useState("Top 100 · TikTok + YouTube");
  const [selectedChartIds, setSelectedChartIds] = useState<string[]>([]);
  const [chartBusy, setChartBusy] = useState(false);
  const [chartUpdatedAt, setChartUpdatedAt] = useState("");
  const [chartStatus, setChartStatus] = useState("");

  useEffect(() => {
    getWelcomePage().then((settings) => {
      const saved = parseMusicSetting(settings.musicUrl || "");
      setTracks(saved.tracks); setGenre(saved.genre); setEnabled(Boolean(settings.musicEnabled)); setOptions(normalizeMusicOptions(saved.options)); setLoaded(true);
    }).catch((error) => flash(errText(error), true));
  }, [flash]);

  function updateTrack(index: number, patch: Partial<MusicTrack>) { setTracks((current) => current.map((track, trackIndex) => trackIndex === index ? { ...track, ...patch } : track)); }
  function moveTrack(index: number, direction: -1 | 1) { setTracks((current) => { const target = index + direction; if (target < 0 || target >= current.length) return current; const next = [...current]; [next[index], next[target]] = [next[target], next[index]]; return next; }); }

  async function save() {
    setBusy(true);
    try {
      const result = await saveMusicPlaylist({ data: { enabled, genre, tracks, options } });
      setTracks(result.tracks); setGenre(result.genre); setEnabled(result.enabled); setOptions(result.options); setEditing(null);
      flash(result.enabled ? `Published ${result.tracks.length} playlist song${result.tracks.length === 1 ? "" : "s"} to allowed portal roles.` : "Playlist saved but publishing is turned off.");
    } catch (error) { flash(errText(error), true); } finally { setBusy(false); }
  }

  async function loadChart(kind: "apple" | "criteria" | "catholic") {
    setChartBusy(true); setChartStatus("");
    try {
      const result = kind === "apple" ? await getKenyanTrendingMusic() : kind === "criteria" ? await getCriteriaTrendingMusic() : await getCatholicTrendingMusic();
      setChart(result.tracks); setChartName(kind === "apple" ? "Top 100 · Apple Music" : kind === "criteria" ? "Top 100 · TikTok + YouTube" : "Top 20 · Catholic TikTok + YouTube"); setChartUpdatedAt(result.updatedAt || new Date().toISOString()); setSelectedChartIds([]);
      setChartStatus(kind === "criteria" && "youtubeConfigured" in result && !result.youtubeConfigured ? "YouTube API is not configured; this refresh used available TikTok signals and the Kenya chart fallback." : kind === "catholic" && "youtubeConfigured" in result && !result.youtubeConfigured ? "YouTube is not configured. Apple Music links are discovery links and may play only a 30-second preview unless the listener has Apple Music access; use full YouTube links for uninterrupted playback." : `${result.tracks.length} fresh chart songs loaded.`);
    } catch (error) { setChartStatus(errText(error)); } finally { setChartBusy(false); }
  }

  function addSelectedChartSongs() {
    const chosen = chart.filter((track) => selectedChartIds.includes(track.id));
    const available = Math.max(0, 30 - tracks.length);
    if (!chosen.length) return flash("Select at least one chart song first.", true);
    if (!available) return flash("The playlist already has 30 songs.", true);
    const existing = new Set(tracks.map((track) => track.url));
    const additions = chosen.filter((track) => !existing.has(track.playbackUrl)).slice(0, available).map((track) => ({ title: `${track.title}${track.artist ? ` — ${track.artist}` : ""}`.slice(0, 180), genre: track.genre || genre || "Mixed", url: track.playbackUrl }));
    if (!additions.length) return flash("The selected chart songs are already in this playlist.", true);
    setTracks((current) => [...current, ...additions]); setSelectedChartIds([]); flash(`${additions.length} chart song${additions.length === 1 ? "" : "s"} added. Save the playlist to publish them.`);
  }

  const allChartSelected = chart.length > 0 && selectedChartIds.length === chart.length;

  if (!loaded) return null;
  return <section className="rounded-2xl border-2 border-violet-200 bg-gradient-to-br from-violet-50 via-white to-indigo-50 p-4 space-y-4" aria-labelledby="playlist-manager-title">
    <div className="flex flex-wrap items-start gap-3"><div className="grid size-11 shrink-0 place-items-center rounded-xl bg-violet-700 text-xl text-white shadow" aria-hidden="true">♫</div><div className="min-w-0 flex-1"><p className="text-xs font-bold uppercase tracking-[.18em] text-violet-700">Super Admin only · Dedicated control panel</p><h2 id="playlist-manager-title" className="font-serif text-xl text-navy">School playlist manager</h2><p className="text-sm text-muted">Manage songs for every role currently allowed Music access. Changes here update only the playlist.</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${enabled && tracks.length ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>{enabled && tracks.length ? "PUBLISHED" : "NOT PUBLISHED"}</span></div>
    <details className="rounded-xl border-2 border-violet-300 bg-violet-50/70 p-3">
      <summary className="cursor-pointer list-none rounded-lg bg-violet-700 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-violet-800 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:ring-offset-2 [&::-webkit-details-marker]:hidden"><span className="inline-flex items-center gap-2"><span aria-hidden="true" className="text-lg leading-none">▸</span> Preview all / more music controls <span className="font-normal text-violet-100">({tracks.length}/30 songs, {enabled ? "published" : "not published"})</span></span></summary>
      <div className="mt-4 space-y-4">
    <div className="grid gap-3 sm:grid-cols-[1fr_auto]"><label className="block text-sm font-medium">Playlist genre or label<input className={`${inputClass} mt-1`} value={genre} maxLength={80} onChange={(event) => setGenre(event.target.value)} /></label><label className="flex items-center gap-2 rounded-xl border border-violet-200 bg-white/80 px-3 py-2 text-sm font-semibold"><input type="checkbox" checked={enabled} disabled={!tracks.length || busy} onChange={(event) => setEnabled(event.target.checked)} /> Publish to allowed roles</label></div>
    <div className="rounded-xl border border-violet-200 bg-white/80 p-3"><p className="text-sm font-bold text-navy">Staff playback control</p><p className="mt-1 text-xs text-muted">These controls apply to Admin and Teacher Music docks after this playlist is published. Browser autoplay rules may still require one tap on Play.</p><div className="mt-3 grid gap-2 sm:grid-cols-2"><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={options.staffAutoStartMusic} disabled={busy} onChange={(event) => setOptions((current) => ({ ...current, staffAutoStartMusic: event.target.checked }))} /><span><strong>Start published music automatically</strong><span className="block text-xs text-muted">Try the published school playlist when the staff portal opens.</span></span></label><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={options.staffAutoStartMusicEnforced} disabled={busy} onChange={(event) => setOptions((current) => ({ ...current, staffAutoStartMusicEnforced: event.target.checked }))} /><span><strong>Enforce this music decision globally</strong><span className="block text-xs text-muted">Override each Teacher/Admin device’s Auto-play preference. Use this when the Super Admin decision must be authoritative.</span></span></label><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={options.staffAutoStartRadio} disabled={busy} onChange={(event) => setOptions((current) => ({ ...current, staffAutoStartRadio: event.target.checked }))} /><span><strong>Resume live radio automatically</strong><span className="block text-xs text-muted">Resume the last station selected on that device; turn off to stop automatic radio startup.</span></span></label></div></div>
    {tracks.length ? <ol className="space-y-2" aria-label="School playlist songs">{tracks.map((track, index) => editing === index ? <li key={`edit-${index}`} className="rounded-xl border border-violet-300 bg-white p-3 shadow-sm"><div className="grid gap-2 sm:grid-cols-2"><label className="text-sm font-medium">Song title<input className={`${inputClass} mt-1`} value={track.title} onChange={(event) => updateTrack(index, { title: event.target.value })} /></label><label className="text-sm font-medium">Genre<input className={`${inputClass} mt-1`} value={track.genre} onChange={(event) => updateTrack(index, { genre: event.target.value })} /></label><label className="text-sm font-medium sm:col-span-2">Audio or provider URL<input className={`${inputClass} mt-1`} value={track.url} onChange={(event) => updateTrack(index, { url: event.target.value })} /></label><label className="text-sm font-medium sm:col-span-2">Backup URL <span className="font-normal text-muted">(optional)</span><input className={`${inputClass} mt-1`} value={track.fallbackUrl || ""} onChange={(event) => updateTrack(index, { fallbackUrl: event.target.value })} /></label></div><div className="mt-3 flex flex-wrap gap-2"><button className={btnClass} type="button" onClick={() => setEditing(null)}>Done editing</button><button className={btnGhost + " text-bad"} type="button" onClick={() => { setTracks((current) => current.filter((_, trackIndex) => trackIndex !== index)); setEditing(null); }}>Remove song</button></div></li> : <li key={`${track.url}-${index}`} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white/80 p-3"><span className="w-7 text-center text-sm font-bold text-violet-700">{index + 1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-navy">{track.title || "Untitled song"}</p><p className="truncate text-xs text-muted">{track.genre || genre} · {track.url || "No source yet"}</p></div><div className="flex flex-wrap gap-1"><button className={btnGhost} type="button" onClick={() => moveTrack(index, -1)} disabled={index === 0}>Up</button><button className={btnGhost} type="button" onClick={() => moveTrack(index, 1)} disabled={index === tracks.length - 1}>Down</button><button className={btnGhost} type="button" onClick={() => setEditing(index)}>Edit</button><button className={btnGhost + " text-bad"} type="button" onClick={() => setTracks((current) => current.filter((_, trackIndex) => trackIndex !== index))}>Remove</button></div></li>)}</ol> : <p className="rounded-xl border border-dashed border-violet-300 bg-white/70 p-4 text-sm text-muted">No playlist songs yet. Select songs from a live chart below or add a supported provider URL.</p>}
    <div className="space-y-3 rounded-xl border border-indigo-200 bg-white/80 p-3"><div><p className="text-sm font-bold text-navy">Select from live chart playlists</p><p className="text-xs text-muted">Refresh a source, select songs, then add them to this school playlist. Results are not copied automatically.</p></div><div className="flex flex-wrap gap-2"><button className={btnGhost} type="button" disabled={chartBusy} onClick={() => void loadChart("criteria")}>Refresh Top 100 · TikTok + YouTube</button><button className={btnGhost} type="button" disabled={chartBusy} onClick={() => void loadChart("apple")}>Load Top 100 · Apple</button><button className={btnGhost} type="button" disabled={chartBusy} onClick={() => void loadChart("catholic")}>Refresh Catholic Top 20</button></div>{chart.length ? <><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold text-indigo-800">{chartName} · refreshed {chartUpdatedAt ? new Date(chartUpdatedAt).toLocaleString() : "now"}</p><div className="flex gap-2"><label className="flex items-center gap-2 rounded-lg border border-indigo-200 px-2 py-1 text-xs font-semibold"><input type="checkbox" checked={allChartSelected} onChange={(event) => setSelectedChartIds(event.target.checked ? chart.map((track) => track.id) : [])} /> Select all</label><button className={btnGhost + " px-2 py-1 text-xs"} type="button" onClick={() => setSelectedChartIds([])} disabled={!selectedChartIds.length}>Clear</button></div></div><div className="max-h-64 space-y-1 overflow-auto rounded-lg border border-line p-2">{chart.map((track) => <label key={track.id} className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-indigo-50"><input type="checkbox" checked={selectedChartIds.includes(track.id)} onChange={(event) => setSelectedChartIds((current) => event.target.checked ? [...current, track.id] : current.filter((id) => id !== track.id))} /><span className="min-w-0"><span className="block truncate font-medium">{track.rank}. {track.title}</span><span className="block truncate text-xs text-muted">{track.artist} · {track.genre}</span></span></label>)}</div><button className={btnClass} type="button" disabled={!selectedChartIds.length || tracks.length >= 30} onClick={addSelectedChartSongs}>Add selected songs ({selectedChartIds.length})</button></> : null}{chartStatus ? <p className="text-xs text-muted" role="status">{chartStatus}</p> : null}</div>
    <div className="flex flex-wrap gap-2 border-t border-violet-200 pt-3"><button className={btnGhost} type="button" disabled={tracks.length >= 30 || busy} onClick={() => { setTracks((current) => [...current, blankTrack(genre)]); setEditing(tracks.length); }}>Add song</button><button className={btnClass} type="button" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save playlist changes"}</button><span className="self-center text-xs text-muted">{tracks.length}/30 songs · provider links open inside the portal</span></div>
    <p className="text-xs text-muted">Automatic online music remains available in Music Studio. Staff choose their own live-radio station from the Music dock.</p>
      </div>
    </details>
  </section>;
}
