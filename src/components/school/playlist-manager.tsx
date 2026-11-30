import { useEffect, useState } from "react";
import { btnClass, btnGhost, errText, inputClass } from "@/components/school/gate";
import { getWelcomePage, saveMusicPlaylist } from "@/lib/school/api";
import { DEFAULT_MUSIC_OPTIONS, normalizeMusicOptions, parseMusicSetting, type MusicOptions, type MusicTrack } from "@/lib/school/music";

function blankTrack(genre: string): MusicTrack {
  return { title: "", genre: genre || "Mixed", url: "" };
}

export function PlaylistManagerCard({ flash }: { flash: (message: string, bad?: boolean) => void }) {
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [genre, setGenre] = useState("Mixed");
  const [enabled, setEnabled] = useState(false);
  const [options, setOptions] = useState<MusicOptions>(DEFAULT_MUSIC_OPTIONS);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);

  useEffect(() => {
    getWelcomePage().then((settings) => {
      const saved = parseMusicSetting(settings.musicUrl || "");
      setTracks(saved.tracks);
      setGenre(saved.genre);
      setEnabled(Boolean(settings.musicEnabled));
      setOptions(normalizeMusicOptions(saved.options));
      setLoaded(true);
    }).catch((error) => flash(errText(error), true));
  }, [flash]);

  function updateTrack(index: number, patch: Partial<MusicTrack>) {
    setTracks((current) => current.map((track, trackIndex) => trackIndex === index ? { ...track, ...patch } : track));
  }

  function moveTrack(index: number, direction: -1 | 1) {
    setTracks((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function save() {
    setBusy(true);
    try {
      const result = await saveMusicPlaylist({ data: { enabled, genre, tracks, options } });
      setTracks(result.tracks);
      setGenre(result.genre);
      setEnabled(result.enabled);
      setOptions(result.options);
      setEditing(null);
      flash(result.enabled ? `Published ${result.tracks.length} playlist song${result.tracks.length === 1 ? "" : "s"} to allowed portal roles.` : "Playlist saved but publishing is turned off.");
    } catch (error) {
      flash(errText(error), true);
    } finally {
      setBusy(false);
    }
  }

  if (!loaded) return null;
  return <section className="rounded-2xl border-2 border-violet-200 bg-gradient-to-br from-violet-50 via-white to-indigo-50 p-4 space-y-4" aria-labelledby="playlist-manager-title">
    <div className="flex flex-wrap items-start gap-3">
      <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-violet-700 text-xl text-white shadow" aria-hidden="true">♫</div>
      <div className="min-w-0 flex-1"><p className="text-xs font-bold uppercase tracking-[.18em] text-violet-700">Super Admin only · Dedicated control panel</p><h2 id="playlist-manager-title" className="font-serif text-xl text-navy">School playlist manager</h2><p className="text-sm text-muted">Manage the songs that appear in the Music dock for every role currently allowed Music access. Changes here update only the playlist, not the rest of the welcome page.</p></div>
      <span className={`rounded-full px-3 py-1 text-xs font-bold ${enabled && tracks.length ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>{enabled && tracks.length ? "PUBLISHED" : "NOT PUBLISHED"}</span>
    </div>
    <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
      <label className="block text-sm font-medium">Playlist genre or label<input className={`${inputClass} mt-1`} value={genre} maxLength={80} onChange={(event) => setGenre(event.target.value)} /></label>
      <label className="flex items-center gap-2 rounded-xl border border-violet-200 bg-white/80 px-3 py-2 text-sm font-semibold"><input type="checkbox" checked={enabled} disabled={!tracks.length || busy} onChange={(event) => setEnabled(event.target.checked)} /> Publish to allowed roles</label>
    </div>
    {tracks.length ? <ol className="space-y-2" aria-label="School playlist songs">{tracks.map((track, index) => editing === index ? <li key={`edit-${index}`} className="rounded-xl border border-violet-300 bg-white p-3 shadow-sm">
      <div className="grid gap-2 sm:grid-cols-2"><label className="text-sm font-medium">Song title<input className={`${inputClass} mt-1`} value={track.title} onChange={(event) => updateTrack(index, { title: event.target.value })} /></label><label className="text-sm font-medium">Genre<input className={`${inputClass} mt-1`} value={track.genre} onChange={(event) => updateTrack(index, { genre: event.target.value })} /></label><label className="text-sm font-medium sm:col-span-2">Audio or provider URL<input className={`${inputClass} mt-1`} value={track.url} onChange={(event) => updateTrack(index, { url: event.target.value })} /></label><label className="text-sm font-medium sm:col-span-2">Backup URL <span className="font-normal text-muted">(optional)</span><input className={`${inputClass} mt-1`} value={track.fallbackUrl || ""} onChange={(event) => updateTrack(index, { fallbackUrl: event.target.value })} /></label></div>
      <div className="mt-3 flex flex-wrap gap-2"><button className={btnClass} type="button" onClick={() => setEditing(null)}>Done editing</button><button className={btnGhost + " text-bad"} type="button" onClick={() => { setTracks((current) => current.filter((_, trackIndex) => trackIndex !== index)); setEditing(null); }}>Remove song</button></div>
    </li> : <li key={`${track.url}-${index}`} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white/80 p-3"><span className="w-7 text-center text-sm font-bold text-violet-700">{index + 1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-navy">{track.title || "Untitled song"}</p><p className="truncate text-xs text-muted">{track.genre || genre} · {track.url || "No source yet"}</p></div><div className="flex flex-wrap gap-1"><button className={btnGhost} type="button" onClick={() => moveTrack(index, -1)} disabled={index === 0}>Up</button><button className={btnGhost} type="button" onClick={() => moveTrack(index, 1)} disabled={index === tracks.length - 1}>Down</button><button className={btnGhost} type="button" onClick={() => setEditing(index)}>Edit</button><button className={btnGhost + " text-bad"} type="button" onClick={() => setTracks((current) => current.filter((_, trackIndex) => trackIndex !== index))}>Remove</button></div></li>)}</ol> : <p className="rounded-xl border border-dashed border-violet-300 bg-white/70 p-4 text-sm text-muted">No playlist songs yet. Add a title and a direct audio or supported provider URL below.</p>}
    <div className="flex flex-wrap gap-2 border-t border-violet-200 pt-3"><button className={btnGhost} type="button" disabled={tracks.length >= 30 || busy} onClick={() => { setTracks((current) => [...current, blankTrack(genre)]); setEditing(tracks.length); }}>Add song</button><button className={btnClass} type="button" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save playlist changes"}</button><span className="self-center text-xs text-muted">{tracks.length}/30 songs · provider links open inside the portal</span></div>
    <p className="text-xs text-muted">Automatic online music remains available in Music Studio. This panel manages the school playlist mode only. Staff choose their own live-radio station from the Music dock.</p>
  </section>;
}
