/**
 * VF-Framework v8 — SoundFont2 Sampled Orchestral Score & Acoustic Foley Renderer
 * (`framework/audio/sf2-orchestra-renderer.mjs`)
 *
 * Replaces all hand-rolled `Math.sin()` oscillators and LCG `nextRand()` PCM loops with:
 *  - `@tonejs/midi`     : Standards-compliant multi-track MIDI sequencing (tempo, tracks, CC11 expression ducking)
 *  - `spessasynth_core` : Offline SoundFont2 (`.sf2`) sampled orchestral & percussion synthesis (`TimGM6mb.sf2`)
 *  - `ffmpeg` (`lavfi`) : Native acoustic bed filtering (`anoisesrc`, `bandpass`, `aecho`, `afade`)
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import ToneMidi from "@tonejs/midi";
import {
  SpessaSynthProcessor,
  SpessaSynthSequencer,
  BasicMIDI,
  SoundBankLoader,
  audioToWav,
} from "spessasynth_core";

const { Midi } = ToneMidi;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const BUNDLED_SOUNDFONT_PATH = path.join(__dirname, "soundfonts", "TimGM6mb.sf2");

let _cachedSoundBank = null;

export function loadBundledSoundBank(cacheDir = null) {
  if (_cachedSoundBank) return _cachedSoundBank;
  const candidates = [
    BUNDLED_SOUNDFONT_PATH,
    cacheDir ? path.join(cacheDir, "soundfonts", "TimGM6mb.sf2") : null,
  ].filter(Boolean);
  for (const sfPath of candidates) {
    if (fs.existsSync(sfPath)) {
      const sfBuf = fs.readFileSync(sfPath);
      _cachedSoundBank = SoundBankLoader.fromArrayBuffer(
        sfBuf.buffer.slice(sfBuf.byteOffset, sfBuf.byteOffset + sfBuf.byteLength)
      );
      return _cachedSoundBank;
    }
  }
  throw new Error(
    `Missing bundled SoundFont2 bank at ${BUNDLED_SOUNDFONT_PATH}. Place TimGM6mb.sf2 in framework/audio/soundfonts/.`
  );
}

/**
 * Renders a `@tonejs/midi` `Midi` arrangement offline through `SpessaSynthProcessor` + `TimGM6mb.sf2`
 * and encodes the stereo/mono WAV directly to MP3 via `ffmpeg`.
 */
export function renderMidiToMp3(
  midi,
  durationSec,
  outMp3Path,
  {
    sr = 24000,
    channels = 1,
    bitrate = "48k",
    filterGraph = "loudnorm=I=-19:TP=-2.0:LRA=9",
    cacheDir = null,
    fadeIn = 0.02,
    fadeOut = 0.15,
  } = {}
) {
  const bank = loadBundledSoundBank(cacheDir);
  const synth = new SpessaSynthProcessor(sr, { enableEventSystem: false });
  synth.soundBankManager.addSoundBank(bank, "main");

  const midiBytes = midi.toArray();
  const basicMidi = BasicMIDI.fromArrayBuffer(
    midiBytes.buffer.slice(midiBytes.byteOffset, midiBytes.byteOffset + midiBytes.byteLength)
  );
  const seq = new SpessaSynthSequencer(synth);
  seq.loadNewSongList([basicMidi]);
  seq.play();

  const totalSamples = Math.max(Math.ceil(sr * 0.25), Math.ceil(sr * durationSec));
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  for (let off = 0; off < totalSamples; off += 128) {
    const len = Math.min(128, totalSamples - off);
    seq.processTick();
    synth.process(left, right, off, len);
  }

  // Gentle edge fade to guarantee zero DC clicks
  const inSamp = Math.min(totalSamples, Math.floor(fadeIn * sr));
  const outSamp = Math.min(totalSamples, Math.floor(fadeOut * sr));
  for (let i = 0; i < inSamp; i++) {
    const g = i / Math.max(1, inSamp);
    left[i] *= g;
    right[i] *= g;
  }
  for (let i = 0; i < outSamp; i++) {
    const idx = totalSamples - 1 - i;
    const g = i / Math.max(1, outSamp);
    left[idx] *= g;
    right[idx] *= g;
  }

  const wavBuf = Buffer.from(audioToWav([left, right], sr));
  fs.mkdirSync(path.dirname(outMp3Path), { recursive: true });
  const args = ["-y", "-v", "error", "-f", "wav", "-i", "pipe:0"];
  if (filterGraph) args.push("-af", filterGraph);
  args.push("-ac", String(channels), "-b:a", bitrate, outMp3Path);
  execFileSync("ffmpeg", args, { input: wavBuf, maxBuffer: 64 * 1024 * 1024 });
  return outMp3Path;
}

/**
 * Renders natural acoustic ambient textures via FFmpeg `lavfi` (`anoisesrc`) + acoustic filters.
 */
function renderLavfiFoleyToMp3(lavfiSource, durationSec, outMp3Path, filterGraph, { bitrate = "32k" } = {}) {
  fs.mkdirSync(path.dirname(outMp3Path), { recursive: true });
  execFileSync("ffmpeg", [
    "-y", "-v", "error",
    "-f", "lavfi",
    "-i", lavfiSource,
    "-t", String(durationSec),
    "-af", filterGraph,
    "-ac", "1", "-ar", "24000", "-b:a", bitrate,
    outMp3Path,
  ]);
  return outMp3Path;
}

// MIDI note numbers for each cinematic Color-Script score mode (real orchestral voice-leading)
const ORCHESTRA_MODES = Object.freeze({
  winter_frost: {
    chords: [
      [57, 60, 64, 71], // Am9
      [53, 57, 60, 64], // Fmaj7
      [60, 64, 67, 71], // Cmaj7
      [55, 59, 62, 67], // G6
    ],
    padProgram: 48,   // String Ensemble 1
    arpProgram: 8,    // Celesta
    leadProgram: 73,  // Flute
    stepSec: 0.72,
    padVel: 0.56,
    arpVel: 0.52,
    bassVel: 0.48,
    motif: [3, 2, 1, 2, 3, 1, 0, 1],
  },
  royal_omen: {
    chords: [
      [50, 53, 57, 60], // Dm7
      [46, 53, 57, 62], // Bbmaj7
      [55, 58, 62, 65], // Gm7
      [45, 52, 56, 61], // A7
    ],
    padProgram: 49,   // String Ensemble 2 (Slow)
    arpProgram: 46,   // Orchestral Harp
    leadProgram: 60,  // French Horn
    stepSec: 0.62,
    padVel: 0.62,
    arpVel: 0.44,
    bassVel: 0.64,
    motif: [0, 1, 2, 1, 3, 2, 1, 0],
  },
  poison_dungeon: {
    chords: [
      [48, 51, 55, 59], // Cm(maj7)
      [44, 51, 55, 60], // Abmaj7
      [47, 50, 54, 57], // Bm7b5
      [43, 50, 54, 59], // G7
    ],
    padProgram: 49,   // Slow Strings
    arpProgram: 45,   // Pizzicato Strings
    leadProgram: 68,  // Oboe
    stepSec: 0.68,
    padVel: 0.60,
    arpVel: 0.48,
    bassVel: 0.68,
    motif: [1, 0, 2, 1, 3, 1, 0, 1],
  },
  deep_woods: {
    chords: [
      [52, 55, 59, 64], // Em
      [48, 55, 59, 64], // Cmaj7
      [45, 52, 57, 60], // Am
      [47, 54, 59, 62], // Bm
    ],
    padProgram: 48,   // String Ensemble 1
    arpProgram: 45,   // Pizzicato Strings
    leadProgram: 71,  // Clarinet
    stepSec: 0.38,
    padVel: 0.62,
    arpVel: 0.58,
    bassVel: 0.60,
    motif: [0, 2, 1, 3, 2, 0, 1, 2],
  },
  hearth_sanctuary: {
    chords: [
      [53, 57, 60, 65], // Fmaj7
      [60, 64, 67, 74], // Cadd9
      [50, 57, 60, 64], // Dm7
      [58, 62, 65, 69], // Bbmaj7
    ],
    padProgram: 48,   // String Ensemble 1
    arpProgram: 46,   // Orchestral Harp
    leadProgram: 73,  // Flute
    stepSec: 0.52,
    padVel: 0.60,
    arpVel: 0.54,
    bassVel: 0.50,
    motif: [1, 2, 3, 2, 1, 0, 1, 2],
  },
  moonlit_vigil: {
    chords: [
      [57, 60, 64, 67], // Am7
      [53, 57, 60, 64], // Fmaj7
      [48, 55, 60, 64], // C
      [52, 59, 64, 67], // Em
    ],
    padProgram: 49,   // Slow Strings
    arpProgram: 46,   // Orchestral Harp
    leadProgram: 42,  // Cello solo
    stepSec: 0.84,
    padVel: 0.62,
    arpVel: 0.46,
    bassVel: 0.52,
    motif: [3, 2, 1, 0, 1, 2, 3, 2],
  },
  golden_dawn: {
    chords: [
      [60, 64, 67, 72], // C
      [55, 59, 62, 71], // G
      [57, 60, 64, 72], // Am7
      [53, 60, 65, 72], // Fadd9
    ],
    padProgram: 48,   // String Ensemble 1
    arpProgram: 46,   // Orchestral Harp
    leadProgram: 60,  // French Horn
    stepSec: 0.46,
    padVel: 0.68,
    arpVel: 0.58,
    bassVel: 0.58,
    motif: [0, 1, 2, 3, 2, 3, 1, 3],
  },
  kurzgesagt_vibrant: {
    chords: [
      [60, 64, 67, 71],
      [57, 60, 64, 67],
      [53, 57, 60, 65],
      [55, 59, 62, 67],
    ],
    padProgram: 48,
    arpProgram: 12,   // Marimba
    leadProgram: 8,   // Celesta
    stepSec: 0.40,
    padVel: 0.58,
    arpVel: 0.60,
    bassVel: 0.52,
    motif: [0, 2, 3, 1, 2, 3, 0, 2],
  },
});

function isTimeInIntervals(t, intervals) {
  for (let i = 0; i < intervals.length; i++) {
    if (t >= intervals[i][0] && t <= intervals[i][1]) return true;
  }
  return false;
}

/**
 * Renders a full-length, multi-act sampled orchestral film score synced to Color Script & dialogue ducking.
 */
export function renderOrchestralScoreMp3(
  outMp3Path,
  { segments = [], speechIntervals = [], totalDuration = 45, style = "storybook", cacheDir = null } = {}
) {
  const scoreSig = segments.map((s) => `${s.modeKey}:${s.end.toFixed(2)}:${s.intensity.toFixed(2)}`).join("|");
  const duckSig = speechIntervals.map(([a, b]) => `${a}-${b}`).join(",");
  const scoreHash = crypto
    .createHash("sha256")
    .update(`vf-score-sf2-v4|${style}|${totalDuration.toFixed(2)}|${scoreSig}|${duckSig}`)
    .digest("hex")
    .slice(0, 24);
  const scoreCacheDir = path.join(cacheDir, "score-sf2-v4");
  fs.mkdirSync(scoreCacheDir, { recursive: true });
  const cachedScoreMp3 = path.join(scoreCacheDir, `${scoreHash}.mp3`);
  if (fs.existsSync(cachedScoreMp3)) {
    fs.mkdirSync(path.dirname(outMp3Path), { recursive: true });
    fs.copyFileSync(cachedScoreMp3, outMp3Path);
    return outMp3Path;
  }

  const midi = new Midi();
  midi.header.setTempo(120);

  const padTrack = midi.addTrack();
  padTrack.channel = 0;
  padTrack.instrument.number = 48; // String Ensemble 1

  const bassTrack = midi.addTrack();
  bassTrack.channel = 1;
  bassTrack.instrument.number = 43; // Contrabass

  const arpTrack = midi.addTrack();
  arpTrack.channel = 2;
  arpTrack.instrument.number = 46; // Orchestral Harp

  const leadTrack = midi.addTrack();
  leadTrack.channel = 3;
  leadTrack.instrument.number = 73; // Flute / Leitmotif solo

  const timpaniTrack = midi.addTrack();
  timpaniTrack.channel = 4;
  timpaniTrack.instrument.number = 47; // Timpani

  const allTracks = [padTrack, bassTrack, arpTrack, leadTrack, timpaniTrack];
  // Set warm hall reverb (CC 91) and stereo pan spread across orchestral seating
  padTrack.addCC({ number: 91, value: 0.58, time: 0 });
  padTrack.addCC({ number: 10, value: 0.45, time: 0 });
  bassTrack.addCC({ number: 91, value: 0.42, time: 0 });
  bassTrack.addCC({ number: 10, value: 0.62, time: 0 });
  arpTrack.addCC({ number: 91, value: 0.68, time: 0 });
  arpTrack.addCC({ number: 10, value: 0.30, time: 0 });
  leadTrack.addCC({ number: 91, value: 0.62, time: 0 });
  leadTrack.addCC({ number: 10, value: 0.55, time: 0 });
  timpaniTrack.addCC({ number: 91, value: 0.50, time: 0 });

  // Expressive sidechain ducking via MIDI CC 11 (Expression) sampled every 0.25s
  let prevDuck = -1;
  for (let t = 0; t <= totalDuration + 0.5; t += 0.25) {
    const speaking = isTimeInIntervals(t, speechIntervals);
    const expr = speaking ? 0.52 : 0.96;
    if (expr !== prevDuck) {
      for (const tr of allTracks) {
        tr.addCC({ number: 11, value: expr, time: t });
      }
      prevDuck = expr;
    }
  }

  const findSeg = (t) => {
    for (let i = 0; i < segments.length; i++) {
      if (t < segments[i].end) return segments[i];
    }
    return segments[segments.length - 1] || { modeKey: "hearth_sanctuary", intensity: 0.55 };
  };

  const barSec = 4.0;
  let barIdx = 0;
  for (let t = 0; t < totalDuration; t += barSec) {
    const seg = findSeg(t);
    const mode = ORCHESTRA_MODES[seg.modeKey] || ORCHESTRA_MODES.hearth_sanctuary;
    const chord = mode.chords[barIdx % mode.chords.length];
    const dur = Math.min(barSec - 0.08, Math.max(0.5, totalDuration - t));
    const dyn = 0.82 + (Number(seg.intensity) || 0.55) * 0.28;

    // 1. Warm String Ensemble harmonic pad
    for (const midiNote of chord) {
      padTrack.addNote({
        midi: midiNote,
        time: t,
        duration: dur,
        velocity: Math.min(0.92, mode.padVel * dyn),
      });
    }

    // 2. Deep Contrabass pedal root
    bassTrack.addNote({
      midi: Math.max(28, chord[0] - 12),
      time: t,
      duration: dur,
      velocity: Math.min(0.92, mode.bassVel * dyn),
    });

    // 3. Harp / Celesta / Pizzicato arpeggio across the bar
    const step = Math.max(0.32, mode.stepSec);
    let stepIdx = 0;
    for (let at = t; at < t + dur - 0.1; at += step) {
      const note = chord[stepIdx % chord.length] + 12;
      arpTrack.addNote({
        midi: Math.min(92, note),
        time: at,
        duration: Math.min(step * 1.4, totalDuration - at),
        velocity: Math.min(0.85, mode.arpVel * dyn),
      });
      stepIdx++;
    }

    // 4. Mode-specific Leitmotif solo phrase (softer during speech, soaring in silent breaths)
    const leadStep = step * 2.0;
    let lIdx = 0;
    for (let lt = t; lt < t + dur - 0.15; lt += leadStep) {
      const speaking = isTimeInIntervals(lt, speechIntervals);
      const deg = mode.motif[(barIdx * 2 + lIdx) % mode.motif.length] % chord.length;
      const leadNote = Math.min(88, chord[deg] + 12);
      leadTrack.addNote({
        midi: leadNote,
        time: lt,
        duration: Math.min(leadStep * 0.92, totalDuration - lt),
        velocity: Math.min(0.88, (speaking ? 0.34 : 0.66) * dyn),
      });
      lIdx++;
    }

    // 5. High-tension Timpani pulse when scene dramatic intensity >= 0.76
    if ((Number(seg.intensity) || 0) >= 0.76) {
      const pulseStep = Math.max(0.75, step * 2.0);
      for (let pt = t; pt < t + dur - 0.1; pt += pulseStep) {
        timpaniTrack.addNote({
          midi: Math.max(36, chord[0] - 12),
          time: pt,
          duration: 0.45,
          velocity: Math.min(0.86, 0.45 + (seg.intensity - 0.72) * 1.2),
        });
      }
    }

    barIdx++;
  }

  renderMidiToMp3(midi, totalDuration + 1.2, cachedScoreMp3, {
    sr: 24000,
    channels: 1,
    bitrate: "40k",
    filterGraph: "lowpass=f=5200,aecho=0.8:0.86:68:0.22",
    cacheDir,
    fadeIn: 1.2,
    fadeOut: 1.6,
  });
  fs.mkdirSync(path.dirname(outMp3Path), { recursive: true });
  fs.copyFileSync(cachedScoreMp3, outMp3Path);
  return outMp3Path;
}

/**
 * Renders a clean SF2 orchestral BGM bed (replaces hand-rolled `synthesizeCleanBgmMp3`).
 */
export function renderSimpleBgmMp3(outMp3Path, { durationSec = 45, style = "storybook", cacheDir = null } = {}) {
  const modeKey = style === "kurzgesagt" ? "kurzgesagt_vibrant" : "winter_frost";
  const midi = new Midi();
  midi.header.setTempo(120);
  const mode = ORCHESTRA_MODES[modeKey];
  const padTrack = midi.addTrack();
  padTrack.channel = 0;
  padTrack.instrument.number = mode.padProgram;
  const arpTrack = midi.addTrack();
  arpTrack.channel = 1;
  arpTrack.instrument.number = mode.arpProgram;

  const barSec = style === "kurzgesagt" ? 3.2 : 4.4;
  let barIdx = 0;
  for (let t = 0; t < durationSec; t += barSec) {
    const chord = mode.chords[barIdx % mode.chords.length];
    const dur = Math.min(barSec - 0.06, Math.max(0.4, durationSec - t));
    for (const note of chord) {
      padTrack.addNote({ midi: note, time: t, duration: dur, velocity: 0.56 });
    }
    const step = mode.stepSec;
    let si = 0;
    for (let at = t; at < t + dur - 0.08; at += step) {
      arpTrack.addNote({
        midi: chord[si % chord.length] + 12,
        time: at,
        duration: Math.min(step * 1.3, durationSec - at),
        velocity: 0.50,
      });
      si++;
    }
    barIdx++;
  }
  return renderMidiToMp3(midi, durationSec + 1.2, outMp3Path, {
    sr: 24000,
    channels: 2,
    bitrate: "48k",
    filterGraph: "lowpass=f=5200,aecho=0.8:0.85:65:0.20",
    cacheDir,
    fadeIn: 1.2,
    fadeOut: 1.6,
  });
}

function buildMidiCue(setupFn) {
  const midi = new Midi();
  midi.header.setTempo(120);
  setupFn(midi);
  return midi;
}

/**
 * Renders and caches all 18 organic acoustic SFX & ambience cues using real sampled SF2 instruments/SFX
 * and FFmpeg `lavfi` acoustic noise beds (ZERO `Math.sin()` or `nextRand()` PCM loops!).
 */
export function ensureSf2FoleyAssets(sfxDir, cacheDir) {
  fs.mkdirSync(sfxDir, { recursive: true });
  const globalSfxDir = path.join(cacheDir, "sfx-sf2-v4");
  fs.mkdirSync(globalSfxDir, { recursive: true });

  const ensureMidi = (filename, durSec, filterGraph, setupFn) => {
    const dst = path.join(globalSfxDir, filename);
    if (!fs.existsSync(dst)) {
      renderMidiToMp3(buildMidiCue(setupFn), durSec, dst, {
        sr: 24000,
        channels: 1,
        bitrate: "32k",
        filterGraph,
        cacheDir,
        fadeIn: 0.015,
        fadeOut: 0.12,
      });
    }
  };

  const ensureLavfi = (filename, durSec, lavfiSrc, filterGraph) => {
    const dst = path.join(globalSfxDir, filename);
    if (!fs.existsSync(dst)) {
      renderLavfiFoleyToMp3(lavfiSrc, durSec, dst, filterGraph);
    }
  };

  // 1. Soft Winter Breeze Ambience (FFmpeg brown acoustic wind bed with gentle slow tremolo)
  ensureLavfi(
    "amb_wind_snow.mp3",
    7.0,
    "anoisesrc=color=brown:amplitude=0.42:sample_rate=24000:seed=101",
    "bandpass=f=320:width_type=h:w=420,tremolo=f=0.22:d=0.45,afade=t=in:d=1.2,afade=t=out:st=5.6:d=1.4"
  );

  // 2. Warm Fireplace Hearth Ambience (FFmpeg pink/brown warm rumble bed)
  ensureLavfi(
    "amb_hearth_warm.mp3",
    7.0,
    "anoisesrc=color=pink:amplitude=0.32:sample_rate=24000:seed=202",
    "lowpass=f=1100,highpass=f=85,tremolo=f=3.2:d=0.35,afade=t=in:d=1.0,afade=t=out:st=5.8:d=1.2"
  );

  // 3. Soft Muted Footstep Cadence (SF2 Taiko / Low Floor Tom soft muted steps)
  ensureMidi("sfx_footsteps.mp3", 2.2, "lowpass=f=580", (m) => {
    const tr = m.addTrack();
    tr.channel = 9; // GM Drum Kit
    for (const t of [0.12, 0.58, 1.04, 1.50]) {
      tr.addNote({ midi: 41, time: t, duration: 0.14, velocity: 0.42 }); // Low Floor Tom
      tr.addNote({ midi: 35, time: t + 0.01, duration: 0.12, velocity: 0.28 }); // Acoustic Bass Drum
    }
  });

  // 4. Crystalline Harp & Celesta Awakening Shimmer (SF2 Orchestral Harp + Celesta)
  ensureMidi("sfx_magic_shimmer.mp3", 2.5, "lowpass=f=5200,aecho=0.8:0.85:90:0.28", (m) => {
    const harp = m.addTrack();
    harp.channel = 0;
    harp.instrument.number = 46; // Orchestral Harp
    const cel = m.addTrack();
    cel.channel = 1;
    cel.instrument.number = 8; // Celesta
    const notes = [72, 76, 79, 83, 84];
    notes.forEach((n, idx) => {
      harp.addNote({ midi: n, time: 0.05 + idx * 0.13, duration: 1.1, velocity: 0.65 });
      cel.addNote({ midi: n + 12, time: 0.07 + idx * 0.13, duration: 0.9, velocity: 0.42 });
    });
  });

  // 5. Deep Timpani & Contrabass Dramatic Omen Swell (SF2 Timpani + Contrabass)
  ensureMidi("sfx_omen_swell.mp3", 2.4, "lowpass=f=480,aecho=0.8:0.85:90:0.25", (m) => {
    const tp = m.addTrack();
    tp.channel = 0;
    tp.instrument.number = 47; // Timpani
    tp.addNote({ midi: 38, time: 0.04, duration: 1.9, velocity: 0.82 });
    const cb = m.addTrack();
    cb.channel = 1;
    cb.instrument.number = 43; // Contrabass
    cb.addNote({ midi: 38, time: 0.06, duration: 2.0, velocity: 0.68 });
  });

  // 6. Rolling Thunder Crack (SF2 Taiko + Timpani + Reverse Cymbal)
  ensureMidi("sfx_thunder_crack.mp3", 2.4, "lowpass=f=960,aecho=0.8:0.84:95:0.28", (m) => {
    const taiko = m.addTrack();
    taiko.channel = 0;
    taiko.instrument.number = 116; // Taiko Drum
    taiko.addNote({ midi: 36, time: 0.03, duration: 1.8, velocity: 0.92 });
    taiko.addNote({ midi: 34, time: 0.16, duration: 1.9, velocity: 0.78 });
    const gun = m.addTrack();
    gun.channel = 1;
    gun.instrument.number = 127; // Gun Shot (lowpassed crack transient)
    gun.addNote({ midi: 42, time: 0.02, duration: 0.45, velocity: 0.62 });
  });

  // 7. Physical Stumble / Collapse Thud (SF2 Taiko + Drum Kick)
  ensureMidi("sfx_impact_thud.mp3", 1.5, "lowpass=f=520", (m) => {
    const dr = m.addTrack();
    dr.channel = 9;
    dr.addNote({ midi: 36, time: 0.03, duration: 0.25, velocity: 0.85 });
    dr.addNote({ midi: 41, time: 0.08, duration: 0.22, velocity: 0.55 });
  });

  // 8. Furnace / Ember Flame Flare (FFmpeg filtered brown/pink flame whoosh)
  ensureLavfi(
    "sfx_fire_crackle.mp3",
    2.4,
    "anoisesrc=color=pink:amplitude=0.45:sample_rate=24000:seed=303",
    "bandpass=f=680:width_type=h:w=900,tremolo=f=6.5:d=0.42,afade=t=in:d=0.18,afade=t=out:st=0.4:d=1.9"
  );

  // 9. Delicate Liquid / Blood / Tear Droplet Resonance (SF2 Celesta + Tinker Bell)
  ensureMidi("sfx_droplet_chime.mp3", 1.7, "lowpass=f=3600,aecho=0.8:0.82:75:0.24", (m) => {
    const tr = m.addTrack();
    tr.channel = 0;
    tr.instrument.number = 112; // Tinker Bell
    tr.addNote({ midi: 77, time: 0.06, duration: 0.35, velocity: 0.42 });
    tr.addNote({ midi: 80, time: 0.48, duration: 0.35, velocity: 0.45 });
    tr.addNote({ midi: 74, time: 0.92, duration: 0.42, velocity: 0.38 });
  });

  // 10. Soft Garment / Cloak Swish Foley (SF2 Breath Noise / Brush Swish)
  ensureMidi("sfx_cloth_swish.mp3", 0.9, "lowpass=f=1750,highpass=f=240", (m) => {
    const tr = m.addTrack();
    tr.channel = 0;
    tr.instrument.number = 121; // Breath Noise
    tr.addNote({ midi: 60, time: 0.04, duration: 0.48, velocity: 0.52 });
  });

  // 11. Forest Canopy Breeze & Distant Woodland Birdsong (SF2 Seashore Breeze + Bird Tweet)
  ensureMidi("amb_forest_breeze.mp3", 7.0, "lowpass=f=2800,highpass=f=180,aecho=0.8:0.84:85:0.18", (m) => {
    const breeze = m.addTrack();
    breeze.channel = 0;
    breeze.instrument.number = 122; // Seashore (filtered into gentle leaf breeze)
    breeze.addNote({ midi: 54, time: 0.1, duration: 6.7, velocity: 0.34 });
    const bird = m.addTrack();
    bird.channel = 1;
    bird.instrument.number = 123; // Bird Tweet
    bird.addNote({ midi: 72, time: 1.45, duration: 0.35, velocity: 0.28 });
    bird.addNote({ midi: 74, time: 4.35, duration: 0.32, velocity: 0.24 });
  });

  // 12. Resonant Stone Cathedral / Castle Hall Room Tone (SF2 Deep Contrabass + Breath Air)
  ensureMidi("amb_cathedral_hall.mp3", 7.0, "lowpass=f=540,aecho=0.8:0.88:110:0.28", (m) => {
    const air = m.addTrack();
    air.channel = 0;
    air.instrument.number = 121; // Breath Noise
    air.addNote({ midi: 42, time: 0.05, duration: 6.8, velocity: 0.36 });
    const drone = m.addTrack();
    drone.channel = 1;
    drone.instrument.number = 43; // Contrabass
    drone.addNote({ midi: 38, time: 0.1, duration: 6.6, velocity: 0.28 });
  });

  // 13. Stone Hall Heel-Toe Footsteps (SF2 Wood Block + Drum Rimshot on stone reverb)
  ensureMidi("sfx_footsteps_stone.mp3", 2.2, "lowpass=f=1500,highpass=f=95,aecho=0.8:0.82:75:0.22", (m) => {
    const wb = m.addTrack();
    wb.channel = 0;
    wb.instrument.number = 115; // Wood Block
    for (const t of [0.12, 0.60, 1.08, 1.56]) {
      wb.addNote({ midi: 48, time: t, duration: 0.08, velocity: 0.56 });
      wb.addNote({ midi: 53, time: t + 0.04, duration: 0.06, velocity: 0.34 });
    }
  });

  // 14. Crisp Snow-Crunch Footsteps (SF2 Maracas / Cabasa / Brush steps)
  ensureMidi("sfx_footsteps_snow.mp3", 2.2, "lowpass=f=1950,highpass=f=220", (m) => {
    const dr = m.addTrack();
    dr.channel = 9;
    for (const t of [0.12, 0.62, 1.12, 1.62]) {
      dr.addNote({ midi: 69, time: t, duration: 0.16, velocity: 0.52 }); // Cabasa
      dr.addNote({ midi: 70, time: t + 0.04, duration: 0.14, velocity: 0.38 }); // Maracas
    }
  });

  // 15. Tactile Prop Handoff / Ceramic-Wood-Glass Foley (SF2 Wood Block + Glockenspiel)
  ensureMidi("sfx_prop_clink.mp3", 1.1, "lowpass=f=2800,highpass=f=140", (m) => {
    const wb = m.addTrack();
    wb.channel = 0;
    wb.instrument.number = 115; // Wood Block
    wb.addNote({ midi: 60, time: 0.04, duration: 0.10, velocity: 0.52 });
    const gl = m.addTrack();
    gl.channel = 1;
    gl.instrument.number = 9; // Glockenspiel
    gl.addNote({ midi: 84, time: 0.08, duration: 0.25, velocity: 0.34 });
  });

  // 16. Crisp Apple / Fruit Bite Crunch Foley (SF2 Guiro / Cabasa crisp snap)
  ensureMidi("sfx_bite_crunch.mp3", 0.85, "bandpass=f=1450:width_type=h:w=1600", (m) => {
    const dr = m.addTrack();
    dr.channel = 9;
    dr.addNote({ midi: 73, time: 0.05, duration: 0.14, velocity: 0.72 }); // Short Guiro
    dr.addNote({ midi: 69, time: 0.12, duration: 0.18, velocity: 0.60 }); // Cabasa
  });

  // 17. Timber Door Knock / Latch Creak Foley (SF2 Wood Block knocks + Fret Noise creak)
  ensureMidi("sfx_door_creak.mp3", 1.3, "lowpass=f=1900,highpass=f=95", (m) => {
    const wb = m.addTrack();
    wb.channel = 0;
    wb.instrument.number = 115; // Wood Block
    wb.addNote({ midi: 45, time: 0.04, duration: 0.12, velocity: 0.68 });
    wb.addNote({ midi: 47, time: 0.24, duration: 0.12, velocity: 0.62 });
    const creak = m.addTrack();
    creak.channel = 1;
    creak.instrument.number = 120; // Guitar Fret Noise (timber creak)
    creak.addNote({ midi: 52, time: 0.48, duration: 0.58, velocity: 0.45 });
  });

  // 18. Crystalline Glass / Mirror / Scissors Snip Foley (SF2 Triangle + Tinker Bell)
  ensureMidi("sfx_glass_snip.mp3", 1.0, "highpass=f=650,lowpass=f=4800", (m) => {
    const dr = m.addTrack();
    dr.channel = 9;
    dr.addNote({ midi: 80, time: 0.04, duration: 0.18, velocity: 0.58 }); // Mute Triangle
    const bell = m.addTrack();
    bell.channel = 0;
    bell.instrument.number = 112; // Tinker Bell
    bell.addNote({ midi: 88, time: 0.06, duration: 0.22, velocity: 0.42 });
  });

  const names = [
    "amb_wind_snow.mp3",
    "amb_hearth_warm.mp3",
    "amb_forest_breeze.mp3",
    "amb_cathedral_hall.mp3",
    "sfx_footsteps.mp3",
    "sfx_footsteps_stone.mp3",
    "sfx_footsteps_snow.mp3",
    "sfx_magic_shimmer.mp3",
    "sfx_omen_swell.mp3",
    "sfx_thunder_crack.mp3",
    "sfx_impact_thud.mp3",
    "sfx_fire_crackle.mp3",
    "sfx_droplet_chime.mp3",
    "sfx_cloth_swish.mp3",
    "sfx_prop_clink.mp3",
    "sfx_bite_crunch.mp3",
    "sfx_door_creak.mp3",
    "sfx_glass_snip.mp3",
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
    forest: "amb_forest_breeze.mp3",
    cathedral: "amb_cathedral_hall.mp3",
    footsteps: "sfx_footsteps.mp3",
    footstepsStone: "sfx_footsteps_stone.mp3",
    footstepsSnow: "sfx_footsteps_snow.mp3",
    magic: "sfx_magic_shimmer.mp3",
    omen: "sfx_omen_swell.mp3",
    thunder: "sfx_thunder_crack.mp3",
    impact: "sfx_impact_thud.mp3",
    fire: "sfx_fire_crackle.mp3",
    droplet: "sfx_droplet_chime.mp3",
    cloth: "sfx_cloth_swish.mp3",
    propClink: "sfx_prop_clink.mp3",
    biteCrunch: "sfx_bite_crunch.mp3",
    doorCreak: "sfx_door_creak.mp3",
    glassSnip: "sfx_glass_snip.mp3",
  };
}
