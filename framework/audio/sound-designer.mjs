/**
 * VF-Framework v3 — Adaptive Multi-Act Film Score & Sparse Theatrical Sound Designer
 * (`framework/audio/sound-designer.mjs`)
 *
 * Principles (designed specifically for warm, cinematic clarity — ZERO harsh or fragmented bleeps!):
 *  1. Adaptive Multi-Movement Film Score (`synthesizeAdaptiveFilmScoreMp3`):
 *     - Driven by the shot-by-shot Color Script & Pacing Timeline (`winter_frost`, `royal_omen`,
 *       `poison_dungeon`, `deep_woods`, `hearth_sanctuary`, `moonlit_vigil`, `golden_dawn`).
 *     - Uses continuous phase accumulators across the entire film so harmonic changes & dynamic
 *       swells crossfade with zero clicks or phase warble!
 *  2. Sparse, Naturalistic Ambience & Foley (`ensureSfxAssets` + `buildSoundDesignTracks`):
 *     - Generates warm, heavily lowpass-filtered acoustic beds (winter breeze, hearth fire, night air)
 *       and motivated physical cues (soft footsteps, warm harp-chime magic, deep timpani omen swell).
 *     - Enforces a strict Sparse Mixing Rule (cooldowns + low -18dB..-22dB mix levels) so dialogue
 *       remains 100% intelligible and sound effects never feel choppy or intrusive.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { DEFAULT_VF_CACHE_DIR } from "./audio-synthesizer.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));

const SCORE_MODES = Object.freeze({
  winter_frost: {
    chords: [
      [220.00, 261.63, 329.63, 493.88], // Am9
      [174.61, 220.00, 261.63, 329.63], // Fmaj7
      [261.63, 329.63, 392.00, 493.88], // Cmaj7
      [196.00, 246.94, 293.66, 392.00], // G6
    ],
    stepSec: 0.72,
    padGain: 0.14,
    pluckGain: 0.13,
    bassGain: 0.08,
    arpOctave: 2.0,
  },
  royal_omen: {
    chords: [
      [146.83, 174.61, 220.00, 261.63], // Dm7
      [116.54, 174.61, 220.00, 293.66], // Bbmaj7
      [196.00, 233.08, 293.66, 349.23], // Gm7
      [110.00, 164.81, 207.65, 277.18], // A7
    ],
    stepSec: 0.62,
    padGain: 0.16,
    pluckGain: 0.08,
    bassGain: 0.15,
    arpOctave: 1.0,
  },
  poison_dungeon: {
    chords: [
      [130.81, 155.56, 196.00, 246.94], // Cm(maj7)
      [103.83, 155.56, 196.00, 261.63], // Abmaj7
      [123.47, 146.83, 185.00, 220.00], // Bm7b5
      [98.00,  146.83, 185.00, 246.94], // G7
    ],
    stepSec: 0.68,
    padGain: 0.15,
    pluckGain: 0.06,
    bassGain: 0.17,
    arpOctave: 1.0,
  },
  deep_woods: {
    chords: [
      [164.81, 196.00, 246.94, 329.63], // Em
      [130.81, 196.00, 246.94, 329.63], // Cmaj7
      [110.00, 164.81, 220.00, 261.63], // Am
      [123.47, 185.00, 246.94, 293.66], // Bm
    ],
    stepSec: 0.36, // Driving urgent pulse!
    padGain: 0.15,
    pluckGain: 0.12,
    bassGain: 0.14,
    arpOctave: 1.5,
  },
  hearth_sanctuary: {
    chords: [
      [174.61, 220.00, 261.63, 349.23], // Fmaj7
      [261.63, 329.63, 392.00, 587.33], // Cadd9
      [146.83, 220.00, 261.63, 329.63], // Dm7
      [233.08, 293.66, 349.23, 440.00], // Bbmaj7
    ],
    stepSec: 0.52,
    padGain: 0.16,
    pluckGain: 0.14,
    bassGain: 0.10,
    arpOctave: 2.0,
  },
  moonlit_vigil: {
    chords: [
      [220.00, 261.63, 329.63, 392.00], // Am7
      [174.61, 220.00, 261.63, 329.63], // Fmaj7
      [130.81, 196.00, 261.63, 329.63], // C
      [164.81, 246.94, 329.63, 392.00], // Em
    ],
    stepSec: 0.85,
    padGain: 0.17,
    pluckGain: 0.10,
    bassGain: 0.11,
    arpOctave: 2.0,
  },
  golden_dawn: {
    chords: [
      [261.63, 329.63, 392.00, 523.25], // C
      [196.00, 246.94, 293.66, 493.88], // G
      [220.00, 261.63, 329.63, 523.25], // Am7
      [174.61, 261.63, 349.23, 523.25], // Fadd9
    ],
    stepSec: 0.46,
    padGain: 0.20,
    pluckGain: 0.15,
    bassGain: 0.14,
    arpOctave: 2.0,
  },
  kurzgesagt_vibrant: {
    chords: [
      [261.63, 329.63, 392.00, 493.88],
      [220.00, 261.63, 329.63, 392.00],
      [174.61, 220.00, 261.63, 349.23],
      [196.00, 246.94, 293.66, 392.00],
    ],
    stepSec: 0.40,
    padGain: 0.15,
    pluckGain: 0.15,
    bassGain: 0.11,
    arpOctave: 2.0,
  },
});

function encodeMonoPcmToMp3(buf, sr, outPath, filterGraph = "lowpass=f=3600,aecho=0.8:0.86:60:0.20") {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  execFileSync(
    "ffmpeg",
    [
      "-y", "-v", "error",
      "-f", "s16le", "-ar", String(sr), "-ac", "1", "-i", "pipe:0",
      "-af", filterGraph,
      "-ac", "2", "-b:a", "48k",
      outPath,
    ],
    { input: buf }
  );
  return outPath;
}

/**
 * Synthesizes a full-length, multi-act adaptive film score synced to every shot's Color Script & dramatic intensity!
 */
export function synthesizeAdaptiveFilmScoreMp3(
  outMp3Path,
  { solvedShots = [], totalDuration = 45, style = "storybook", cacheDir = DEFAULT_VF_CACHE_DIR } = {}
) {
  const sr = 24000;
  const totalSamples = Math.ceil((totalDuration + 1.2) * sr);

  // Build lookup segments: [{ start, end, modeKey, intensity }] AND active speech intervals for Sidechain Ducking!
  const segments = [];
  const speechIntervals = [];
  let cursor = 2.6; // Title card [0..2.6]
  segments.push({
    start: 0,
    end: 2.6,
    modeKey: style === "kurzgesagt" ? "kurzgesagt_vibrant" : (solvedShots[0]?.color_script?.id || "winter_frost"),
    intensity: 0.55,
  });
  for (const sh of solvedShots) {
    const dur = sh.duration || 3.0;
    const end = cursor + dur;
    segments.push({
      start: cursor,
      end,
      modeKey: sh.color_script?.id || (style === "kurzgesagt" ? "kurzgesagt_vibrant" : "hearth_sanctuary"),
      intensity: Number(sh.intensity ?? 0.55),
    });
    if (sh.audio_start_track && sh.audio_start_track.duration > 0) {
      const voStart = Math.max(0, cursor + (sh.audio_preroll ?? 0.22) - 0.16);
      const voEnd = voStart + sh.audio_start_track.duration + 0.22;
      speechIntervals.push([r2(voStart), r2(voEnd)]);
    }
    cursor = end;
  }
  segments.push({
    start: cursor,
    end: totalDuration + 2,
    modeKey: segments[segments.length - 1]?.modeKey || "golden_dawn",
    intensity: 0.65,
  });

  // Content-addressable score cache (includes speech ducking intervals!)
  const scoreSig = segments.map((s) => `${s.modeKey}:${s.end.toFixed(2)}:${s.intensity.toFixed(2)}`).join("|");
  const duckSig = speechIntervals.map(([a, b]) => `${a}-${b}`).join(",");
  const scoreHash = crypto
    .createHash("sha256")
    .update(`vf-score-v2|${style}|${totalDuration.toFixed(2)}|${scoreSig}|${duckSig}`)
    .digest("hex")
    .slice(0, 24);
  const scoreCacheDir = path.join(cacheDir, "score");
  fs.mkdirSync(scoreCacheDir, { recursive: true });
  const cachedScoreMp3 = path.join(scoreCacheDir, `${scoreHash}.mp3`);
  if (fs.existsSync(cachedScoreMp3)) {
    fs.mkdirSync(path.dirname(outMp3Path), { recursive: true });
    fs.copyFileSync(cachedScoreMp3, outMp3Path);
    return outMp3Path;
  }

  const pcm16 = new Int16Array(totalSamples);
  let segIdx = 0;
  const phases = [0, 0, 0, 0];
  let bassPhase = 0;
  let arpPhase = 0;
  let smoothPadGain = 0.14;
  let smoothPluckGain = 0.12;
  let smoothBassGain = 0.10;
  let smoothDuckGain = 1.24; // Swelled up on silent opening title card!
  let speechIdx = 0;
  let arpTimer = 0;
  let arpNoteIdx = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    while (segIdx + 1 < segments.length && t >= segments[segIdx].end) {
      segIdx++;
    }
    while (speechIdx < speechIntervals.length && t > speechIntervals[speechIdx][1]) {
      speechIdx++;
    }
    const isSpeakingNow =
      speechIdx < speechIntervals.length &&
      t >= speechIntervals[speechIdx][0] &&
      t <= speechIntervals[speechIdx][1];
    // Sidechain ducking target: 0.56 under active dialogue, swelling up to 1.26 during silent breaths/transitions!
    const targetDuck = isSpeakingNow ? 0.56 : 1.26;
    const duckAlpha = targetDuck < smoothDuckGain ? 1 / (sr * 0.14) : 1 / (sr * 0.68);
    smoothDuckGain += (targetDuck - smoothDuckGain) * duckAlpha;
    const seg = segments[segIdx];
    const mode = SCORE_MODES[seg.modeKey] || SCORE_MODES.hearth_sanctuary;
    const dynBoost = 0.85 + seg.intensity * 0.32;

    // Smooth parameter glide across scene cuts (zero pops!)
    const alpha = 1 / (sr * 0.85);
    smoothPadGain += (mode.padGain * dynBoost - smoothPadGain) * alpha;
    smoothPluckGain += (mode.pluckGain * dynBoost - smoothPluckGain) * alpha;
    smoothBassGain += (mode.bassGain * dynBoost - smoothBassGain) * alpha;

    const barSec = 4.2;
    const chordIdx = Math.floor(t / barSec) % mode.chords.length;
    const chord = mode.chords[chordIdx];
    const barLocal = t % barSec;
    const barEnv = Math.min(1, barLocal / 0.45) * Math.min(1, (barSec - barLocal) / 0.45);

    // 1. Warm String/Choir Harmonic Pad
    let pad = 0;
    for (let v = 0; v < chord.length; v++) {
      phases[v] += (2 * Math.PI * chord[v]) / sr;
      if (phases[v] > Math.PI * 2) phases[v] -= Math.PI * 2;
      pad += Math.sin(phases[v]) * 0.78 + Math.sin(phases[v] * 2) * 0.16;
    }
    pad = (pad / chord.length) * smoothPadGain * (0.45 + 0.55 * barEnv);

    // 2. Deep Contrabass Pedal Root
    const rootHz = chord[0] * 0.5;
    bassPhase += (2 * Math.PI * rootHz) / sr;
    if (bassPhase > Math.PI * 2) bassPhase -= Math.PI * 2;
    const bass = Math.sin(bassPhase) * smoothBassGain * (0.5 + 0.5 * barEnv);

    // 3. Adaptive Tempo Celesta / Harp Arpeggio
    arpTimer += 1 / sr;
    if (arpTimer >= mode.stepSec) {
      arpTimer -= mode.stepSec;
      arpNoteIdx = (arpNoteIdx + 1) % chord.length;
    }
    const pluckEnv = Math.exp(-arpTimer * 5.2);
    const arpHz = chord[arpNoteIdx] * (mode.arpOctave === 1.5 ? (arpNoteIdx % 2 === 0 ? 1 : 2) : mode.arpOctave);
    arpPhase += (2 * Math.PI * arpHz) / sr;
    if (arpPhase > Math.PI * 2) arpPhase -= Math.PI * 2;
    const pluck = (Math.sin(arpPhase) * 0.85 + Math.sin(arpPhase * 2) * 0.15) * pluckEnv * smoothPluckGain;

    const masterFade = Math.min(1, t / 1.4) * Math.min(1, Math.max(0, (totalDuration + 0.9 - t) / 1.8));
    const sample = Math.max(-0.90, Math.min(0.90, (pad + bass + pluck) * smoothDuckGain * masterFade));
    pcm16[i] = (sample * 32767) | 0;
  }

  const buf = Buffer.from(pcm16.buffer, pcm16.byteOffset, pcm16.byteLength);
  encodeMonoPcmToMp3(buf, sr, cachedScoreMp3, "lowpass=f=3400,aecho=0.8:0.86:72:0.24");
  fs.mkdirSync(path.dirname(outMp3Path), { recursive: true });
  fs.copyFileSync(cachedScoreMp3, outMp3Path);
  return outMp3Path;
}

/**
 * Deterministically synthesizes (and caches) 6 organic, non-intrusive acoustic SFX & ambience files.
 */
export function ensureSfxAssets(sfxDir, cacheDir = DEFAULT_VF_CACHE_DIR) {
  fs.mkdirSync(sfxDir, { recursive: true });
  const globalSfxDir = path.join(cacheDir, "sfx");
  fs.mkdirSync(globalSfxDir, { recursive: true });
  const sr = 24000;
  let rng = 1337;
  const nextRand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return (rng / 4294967296) * 2 - 1;
  };

  // 1. Soft Winter Breeze Ambience (`amb_wind_snow.mp3`, 7.0s)
  const windCache = path.join(globalSfxDir, "amb_wind_snow.mp3");
  if (!fs.existsSync(windCache)) {
    const n = sr * 7;
    const p = new Int16Array(n);
    let lp1 = 0;
    let lp2 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const swell = 0.55 + 0.45 * Math.sin(t * 1.15);
      const cut = 0.032 + 0.018 * Math.sin(t * 0.85);
      lp1 += (nextRand() - lp1) * cut;
      lp2 += (lp1 - lp2) * cut;
      const env = Math.min(1, t / 1.2) * Math.min(1, (7 - t) / 1.4);
      p[i] = (Math.max(-0.8, Math.min(0.8, lp2 * 1.8 * swell * env)) * 32767) | 0;
    }
    encodeMonoPcmToMp3(Buffer.from(p.buffer), sr, windCache, "lowpass=f=950,highpass=f=110");
  }

  // 2. Warm Fireplace Hearth Ambience (`amb_hearth_warm.mp3`, 7.0s)
  const hearthCache = path.join(globalSfxDir, "amb_hearth_warm.mp3");
  if (!fs.existsSync(hearthCache)) {
    const n = sr * 7;
    const p = new Int16Array(n);
    let rumble = 0;
    let crackleEnv = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      rumble += (nextRand() - rumble) * 0.018;
      if (Math.abs(nextRand()) > 0.9992) crackleEnv = 0.28;
      crackleEnv *= 0.988;
      const crackle = nextRand() * crackleEnv;
      const env = Math.min(1, t / 1.0) * Math.min(1, (7 - t) / 1.2);
      const val = (rumble * 1.1 + crackle * 0.5) * env;
      p[i] = (Math.max(-0.8, Math.min(0.8, val)) * 32767) | 0;
    }
    encodeMonoPcmToMp3(Buffer.from(p.buffer), sr, hearthCache, "lowpass=f=1800");
  }

  // 3. Soft Muted Footstep Cadence (`sfx_footsteps.mp3`, 2.2s, 4 gentle steps at 0.48s spacing)
  const stepCache = path.join(globalSfxDir, "sfx_footsteps.mp3");
  if (!fs.existsSync(stepCache)) {
    const n = Math.floor(sr * 2.2);
    const p = new Int16Array(n);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let hit = 0;
      for (const st of [0.12, 0.58, 1.04, 1.50]) {
        const dt = t - st;
        if (dt >= 0 && dt < 0.18) {
          hit += Math.exp(-dt * 32) * (Math.sin(2 * Math.PI * 82 * dt) * 0.5 + nextRand() * 0.35);
        }
      }
      lp += (hit - lp) * 0.14;
      p[i] = (Math.max(-0.8, Math.min(0.8, lp)) * 32767) | 0;
    }
    encodeMonoPcmToMp3(Buffer.from(p.buffer), sr, stepCache, "lowpass=f=620");
  }

  // 4. Crystalline Harp/Chime Awakening & Vision Shimmer (`sfx_magic_shimmer.mp3`, 2.5s)
  const magicCache = path.join(globalSfxDir, "sfx_magic_shimmer.mp3");
  if (!fs.existsSync(magicCache)) {
    const n = Math.floor(sr * 2.5);
    const p = new Int16Array(n);
    const notes = [
      [0.05, 523.25],
      [0.18, 659.25],
      [0.31, 783.99],
      [0.44, 987.77],
      [0.58, 1046.5],
    ];
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let sum = 0;
      for (const [nt, hz] of notes) {
        const dt = t - nt;
        if (dt >= 0) {
          sum += Math.sin(2 * Math.PI * hz * dt) * Math.exp(-dt * 2.4) * 0.18;
        }
      }
      p[i] = (Math.max(-0.85, Math.min(0.85, sum)) * 32767) | 0;
    }
    encodeMonoPcmToMp3(Buffer.from(p.buffer), sr, magicCache, "lowpass=f=4200,aecho=0.8:0.85:90:0.28");
  }

  // 5. Deep Timpani / Low Cello Dramatic Omen Swell (`sfx_omen_swell.mp3`, 2.4s)
  const omenCache = path.join(globalSfxDir, "sfx_omen_swell.mp3");
  if (!fs.existsSync(omenCache)) {
    const n = Math.floor(sr * 2.4);
    const p = new Int16Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const hz = 65.41 - t * 4.5;
      ph += (2 * Math.PI * hz) / sr;
      const env = Math.min(1, t / 0.22) * Math.exp(-Math.max(0, t - 0.22) * 1.45);
      const val = (Math.sin(ph) * 0.72 + Math.sin(ph * 2) * 0.22) * env * 0.55;
      p[i] = (Math.max(-0.85, Math.min(0.85, val)) * 32767) | 0;
    }
    encodeMonoPcmToMp3(Buffer.from(p.buffer), sr, omenCache, "lowpass=f=380");
  }

  const names = [
    "amb_wind_snow.mp3",
    "amb_hearth_warm.mp3",
    "sfx_footsteps.mp3",
    "sfx_magic_shimmer.mp3",
    "sfx_omen_swell.mp3",
  ];
  for (const fn of names) {
    const dst = path.join(sfxDir, fn);
    if (!fs.existsSync(dst)) {
      fs.copyFileSync(path.join(globalSfxDir, fn), dst);
    }
  }

  return {
    wind: "amb_wind_snow.mp3",
    hearth: "amb_hearth_warm.mp3",
    footsteps: "sfx_footsteps.mp3",
    magic: "sfx_magic_shimmer.mp3",
    omen: "sfx_omen_swell.mp3",
  };
}

/**
 * Generates sparse, motivated ambience & Foley `AudioTrack` entries across compiled shots.
 */
export function buildSoundDesignTracks(solvedShots, sfxFiles, sfxRelPrefix = "./audio/sfx", titleOffset = 2.6) {
  const tracks = [];
  let tCursor = titleOffset;
  let prevSceneId = null;
  let lastPunctualSfxTime = -10;

  for (const sh of solvedShots) {
    const shotStart = r2(tCursor);
    const dur = r2(sh.duration);
    const paletteId = sh.color_script?.id || "";

    // 1. Scene-Opening Atmospheric Ambience Bed (at most 1 gentle bed per scene entrance!)
    if (sh.scene_id !== prevSceneId) {
      prevSceneId = sh.scene_id;
      if (paletteId === "winter_frost" || paletteId === "moonlit_vigil" || sh.stage_prefab?.weather === "snow") {
        tracks.push({
          id: `amb_${sh.id}_wind`,
          kind: "sfx",
          source: `${sfxRelPrefix}/${sfxFiles.wind}`,
          start: shotStart,
          volume: 0.11,
          stop_at: r2(shotStart + Math.min(7.0, dur + 2.5)),
        });
      } else if (paletteId === "hearth_sanctuary") {
        tracks.push({
          id: `amb_${sh.id}_hearth`,
          kind: "sfx",
          source: `${sfxRelPrefix}/${sfxFiles.hearth}`,
          start: shotStart,
          volume: 0.12,
          stop_at: r2(shotStart + Math.min(7.0, dur + 2.5)),
        });
      }
    }

    // 2. Motivated Punctual Foley / Cinema Cues (strictly rate-limited >= 4.5s apart so NEVER choppy!)
    if (shotStart - lastPunctualSfxTime >= 4.5) {
      const hasMover = (sh.placed_actors || []).some((a) => a.is_moving && a.dist_px > 95 && a.locomotion === "walk");
      if (
        sh.shot_type === "awaken_flutter" ||
        sh.placed_pip_vision ||
        sh.transition?.kind === "iris_circle" ||
        sh.vfx === "magic_burst" ||
        sh.vfx === "shatter_burst" ||
        sh.vfx === "petal_wind"
      ) {
        tracks.push({
          id: `sfx_${sh.id}_magic`,
          kind: "sfx",
          source: `${sfxRelPrefix}/${sfxFiles.magic}`,
          start: r2(shotStart + 0.15),
          volume: 0.16,
        });
        lastPunctualSfxTime = shotStart;
      } else if (
        sh.shot_type === "collapse_aftermath" ||
        sh.camera_rig === "IMPACT_SHAKE" ||
        paletteId === "poison_dungeon" ||
        sh.vfx === "lightning" ||
        sh.vfx === "shockwave"
      ) {
        tracks.push({
          id: `sfx_${sh.id}_omen`,
          kind: "sfx",
          source: `${sfxRelPrefix}/${sfxFiles.omen}`,
          start: r2(shotStart + 0.08),
          volume: 0.17,
        });
        lastPunctualSfxTime = shotStart;
      } else if (hasMover) {
        tracks.push({
          id: `sfx_${sh.id}_steps`,
          kind: "sfx",
          source: `${sfxRelPrefix}/${sfxFiles.footsteps}`,
          start: r2(shotStart + 0.10),
          volume: 0.13,
          stop_at: r2(shotStart + Math.min(2.1, dur - 0.1)),
        });
        lastPunctualSfxTime = shotStart;
      }
    }

    tCursor = r2(tCursor + dur);
  }

  return tracks;
}

/**
 * Mixes all multi-bus project `AudioTrack`s (`voice`, sidechain-ducked `bgm`, and `sfx` with exact `stop_at` fades)
 * into a single `-16 LUFS` broadcast-normalized stereo master soundtrack (`master_mix.mp3`) for `.mp4` delivery!
 */
export function mixBroadcastMasterAudioMp3(sceneDoc, baseDir, outMasterMp3Path) {
  const validTracks = (sceneDoc.audio || []).filter((t) => {
    if (t.kind === "master" || !t.source) return false;
    return fs.existsSync(path.resolve(baseDir, t.source));
  });
  if (validTracks.length === 0) return null;

  const args = ["-y", "-v", "error"];
  const filterParts = [];
  const mixLabels = [];

  validTracks.forEach((tr, idx) => {
    args.push("-i", path.resolve(baseDir, tr.source));
    const delayMs = Math.max(0, Math.round((Number(tr.start) || 0) * 1000));
    const vol = Number(tr.volume ?? 1.0);
    const chain = [];
    if (typeof tr.stop_at === "number" && tr.stop_at > (tr.start || 0) + 0.15) {
      const clipDur = r2(tr.stop_at - (tr.start || 0));
      const fadeOutStart = r2(Math.max(0.05, clipDur - 0.35));
      chain.push(`atrim=0:${clipDur}`, `afade=t=out:st=${fadeOutStart}:d=0.35`);
    }
    chain.push(`volume=${vol.toFixed(3)}`);
    if (delayMs > 0) {
      chain.push(`adelay=${delayMs}|${delayMs}`);
    }
    const lbl = `a${idx}`;
    filterParts.push(`[${idx}:a]${chain.join(",")}[${lbl}]`);
    mixLabels.push(`[${lbl}]`);
  });

  const totalDur = Number(sceneDoc.duration || 10).toFixed(2);
  filterParts.push(
    `${mixLabels.join("")}amix=inputs=${validTracks.length}:duration=longest:dropout_transition=0:normalize=0,apad=whole_dur=${totalDur},atrim=0:${totalDur},loudnorm=I=-16:TP=-1.5:LRA=11[aout]`
  );

  fs.mkdirSync(path.dirname(outMasterMp3Path), { recursive: true });
  args.push(
    "-filter_complex",
    filterParts.join(";"),
    "-map",
    "[aout]",
    "-ar",
    "48000",
    "-ac",
    "2",
    "-b:a",
    "128k",
    outMasterMp3Path
  );
  execFileSync("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
  return outMasterMp3Path;
}
