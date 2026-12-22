/**
 * VF-Framework v9 — Spatial Acoustic Room Reverb & EBU R128 Broadcast Loudness Mastering
 * (`framework/audio/audio-mastering.mjs`)
 *
 * Brings cinema post-production audio finishing into the automated pipeline:
 *  1. Room Acoustic Profiles (`resolveRoomAcousticProfile`):
 *     Maps scene environments (`cathedral`, `palace_hall`, `dungeon`, `cottage`, `forest`, `snow_exterior`)
 *     to calibrated FFmpeg early-reflection & air-absorption filter chains so dialogue sits naturally in space.
 *  2. EBU R128 Broadcast Loudness Mastering (`masterAudioEbuR128`):
 *     Enforces `-16 LUFS` integrated loudness, `-1.5 dBTP` true-peak ceiling, and `LRA = 11` via FFmpeg `loudnorm`
 *     so web/theater playback volume stays rock-steady across every film and episode.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

export const ROOM_ACOUSTIC_PROFILES = Object.freeze({
  cathedral: {
    id: "cathedral",
    label: "Stone Cathedral / Grand Palace Hall",
    rt60Sec: 1.85,
    ffmpegFilter: "aecho=0.84:0.86:48|112|195:0.26|0.18|0.11,lowpass=f=6800",
  },
  dungeon: {
    id: "dungeon",
    label: "Vaulted Stone Chamber / Dungeon",
    rt60Sec: 1.35,
    ffmpegFilter: "aecho=0.82:0.84:32|78|140:0.28|0.19|0.10,lowpass=f=5200",
  },
  cottage: {
    id: "cottage",
    label: "Warm Timber Cottage / Study",
    rt60Sec: 0.42,
    ffmpegFilter: "aecho=0.88:0.80:18|41:0.14|0.08,lowpass=f=8800",
  },
  forest: {
    id: "forest",
    label: "Open Woodland / Forest Clearing",
    rt60Sec: 0.55,
    ffmpegFilter: "aecho=0.90:0.78:35|88:0.10|0.05,highpass=f=85",
  },
  exterior: {
    id: "exterior",
    label: "Open Snow / Mountain Exterior",
    rt60Sec: 0.25,
    ffmpegFilter: "highpass=f=95,lowpass=f=9500",
  },
  narrator_booth: {
    id: "narrator_booth",
    label: "Intimate Storyteller Booth (Dry + Warm Presence)",
    rt60Sec: 0.12,
    ffmpegFilter: "equalizer=f=220:width_type=o:width=1.2:g=1.8,highpass=f=75",
  },
});

export function resolveRoomAcousticProfile(locationHint = "", { isNarrator = false } = {}) {
  if (isNarrator) return ROOM_ACOUSTIC_PROFILES.narrator_booth;
  const s = String(locationHint || "").toLowerCase();
  if (/cathedral|palace|throne|hall|castle|mirror|banquet|圣殿|王宫|大殿|大厅|宫殿/.test(s)) {
    return ROOM_ACOUSTIC_PROFILES.cathedral;
  }
  if (/dungeon|cellar|alchemy|mine|cave|地牢|密室|矿洞|炼金/.test(s)) {
    return ROOM_ACOUSTIC_PROFILES.dungeon;
  }
  if (/cottage|room|nursery|study|attic|hearth|cabin|小屋|卧室|书房|阁楼|木屋/.test(s)) {
    return ROOM_ACOUSTIC_PROFILES.cottage;
  }
  if (/forest|woods|glade|garden|树林|森林|林间/.test(s)) {
    return ROOM_ACOUSTIC_PROFILES.forest;
  }
  return ROOM_ACOUSTIC_PROFILES.exterior;
}

/**
 * Applies room acoustic spatialization to a single dialogue clip (producing a cached spatialized MP3).
 */
export function applyRoomAcousticsToClip(inMp3Path, outMp3Path, locationHint = "", { isNarrator = false } = {}) {
  const profile = resolveRoomAcousticProfile(locationHint, { isNarrator });
  fs.mkdirSync(path.dirname(outMp3Path), { recursive: true });
  execFileSync("ffmpeg", [
    "-y", "-v", "error",
    "-i", inMp3Path,
    "-af", profile.ffmpegFilter,
    "-ac", "1", "-ar", "24000", "-b:a", "48k",
    outMp3Path,
  ]);
  return { outMp3Path, profile };
}

export function buildEbuR128LoudnormFilter({ targetI = -16, targetTp = -1.5, targetLra = 11 } = {}) {
  return `loudnorm=I=${targetI}:TP=${targetTp}:LRA=${targetLra},alimiter=limit=0.92`;
}

/**
 * Masters a final mixed audio file to EBU R128 broadcast loudness (`-16 LUFS`, `-1.5 dBTP`, `LRA=11`)
 * using FFmpeg's `loudnorm` + `alimiter` chain.
 */
export function masterAudioEbuR128(
  inMp3Path,
  outMp3Path,
  { targetI = -16, targetTp = -1.5, targetLra = 11, bitrate = "96k" } = {}
) {
  fs.mkdirSync(path.dirname(outMp3Path), { recursive: true });
  const sameFile = path.resolve(inMp3Path) === path.resolve(outMp3Path);
  const tmpOut = sameFile ? `${outMp3Path}.r128.tmp.mp3` : outMp3Path;
  const filter = buildEbuR128LoudnormFilter({ targetI, targetTp, targetLra });
  execFileSync("ffmpeg", [
    "-y", "-v", "error",
    "-i", inMp3Path,
    "-af", filter,
    "-ac", "2", "-ar", "44100", "-b:a", bitrate,
    tmpOut,
  ]);
  if (sameFile) {
    fs.renameSync(tmpOut, outMp3Path);
  }
  return { outMp3Path, targetI, targetTp, targetLra };
}
