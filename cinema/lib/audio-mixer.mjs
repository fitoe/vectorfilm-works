/**
 * VF-Cinema Dynamic Audio Mixer & Spatial Bus Engine (Wwise / EBU R128 inspired)
 *
 * Features:
 *  - Multi-bus gain staging: voice / sfx / ambience / bgm
 *  - Sidechain Auto-Ducking envelope synthesis for BGM around all VO spans
 *  - Screen-space stereo panning (-0.65 .. +0.65) derived from on-screen speaker X position
 *  - Optional FFmpeg master mixdown command with real volume ducking + EBU R128 loudnorm (-14 LUFS)
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

function round3(n) {
  return Number(n.toFixed(3));
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Merges voice intervals that are closer than minGap so BGM doesn't pump unnaturally.
 */
function mergeIntervals(spans, minGap = 0.65) {
  if (spans.length === 0) return [];
  const sorted = [...spans].sort((a, b) => a.start - b.start);
  const merged = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const cur = sorted[i];
    if (cur.start <= prev.end + minGap) {
      prev.end = Math.max(prev.end, cur.end);
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

/**
 * Computes a sidechain auto-ducking gain envelope [[t, gain], ...] for a BGM track.
 */
export function buildAutoDuckEnvelope({
  totalDuration,
  voiceSpans,
  baseVolume = 0.42,
  duckVolume = 0.16,
  attack = 0.22,
  release = 0.45,
}) {
  const merged = mergeIntervals(voiceSpans, attack + release);
  if (merged.length === 0) return [[0, baseVolume], [round3(totalDuration), baseVolume]];

  const kfs = [[0, round3(baseVolume)]];
  for (const span of merged) {
    const tPre = Math.max(0, round3(span.start - attack));
    const tIn = round3(span.start);
    const tOut = round3(span.end);
    const tPost = Math.min(round3(totalDuration), round3(span.end + release));

    if (tPre > kfs[kfs.length - 1][0]) {
      kfs.push([tPre, round3(baseVolume)]);
    } else {
      kfs[kfs.length - 1][1] = round3(duckVolume);
    }
    if (tIn > kfs[kfs.length - 1][0]) kfs.push([tIn, round3(duckVolume)]);
    if (tOut > kfs[kfs.length - 1][0]) kfs.push([tOut, round3(duckVolume)]);
    if (tPost > kfs[kfs.length - 1][0]) kfs.push([tPost, round3(baseVolume)]);
  }
  if (kfs[kfs.length - 1][0] < totalDuration) {
    kfs.push([round3(totalDuration), round3(baseVolume)]);
  }
  return kfs;
}

/**
 * Computes screen-space stereo pan [-0.65 .. +0.65] for a voice clip based on speaker position.
 */
export function computeSpatialPan(speaker, shotTimeline, stages, cast, canvasWidth = 1280) {
  if (!speaker || speaker === "narrator") return 0;
  for (const { shot } of shotTimeline) {
    const st = stages[shot.stage];
    if (!st) continue;
    for (const b of shot.blocking || []) {
      const c = cast?.[b.actor];
      if ((c?.speaker || b.actor) === speaker && st.marks?.[b.mark]) {
        const x = st.marks[b.mark].pos[0];
        const norm = (x - canvasWidth / 2) / (canvasWidth / 2);
        return round3(clamp(norm * 0.55, -0.65, 0.65));
      }
    }
  }
  return 0;
}

/**
 * Generates a full Mix Sheet & applies bus gain staging + auto-ducking metadata.
 */
export function buildAudioMixPlan({ audioClips, bgmConfigs = [], shotTimeline = [], stages = {}, cast = {}, totalDuration, canvasWidth = 1280 }) {
  const voiceSpans = audioClips
    .filter((a) => a.kind === "voice")
    .map((a) => ({ id: a.id, start: a.start, end: a.start + (a.duration || 0) }));

  const bgmCfgMap = new Map(bgmConfigs.map((b) => [b.id, b]));
  const mixTracks = [];

  for (const clip of audioClips) {
    if (clip.kind === "bgm") {
      const cfg = bgmCfgMap.get(clip.id) || {};
      const baseVol = cfg.volume ?? clip.volume ?? 0.42;
      const duckVol = cfg.duck_volume ?? round3(baseVol * 0.4);
      const envelope = buildAutoDuckEnvelope({
        totalDuration,
        voiceSpans,
        baseVolume: baseVol,
        duckVolume: duckVol,
        attack: cfg.duck_attack ?? 0.22,
        release: cfg.duck_release ?? 0.45,
      });
      mixTracks.push({
        id: clip.id,
        bus: "bgm",
        source: clip.source,
        start: clip.start,
        duration: clip.duration,
        base_volume: baseVol,
        duck_volume: duckVol,
        pan: 0,
        duck_envelope: envelope,
      });
    } else if (clip.kind === "voice") {
      const pan = computeSpatialPan(clip.speaker, shotTimeline, stages, cast, canvasWidth);
      mixTracks.push({
        id: clip.id,
        bus: "voice",
        speaker: clip.speaker || "narrator",
        source: clip.source,
        start: clip.start,
        duration: clip.duration,
        volume: clip.volume ?? 1.0,
        pan,
      });
    } else {
      mixTracks.push({
        id: clip.id,
        bus: "sfx",
        source: clip.source,
        start: clip.start,
        duration: clip.duration,
        volume: clip.volume ?? 0.34,
        pan: 0,
      });
    }
  }

  return {
    schema: "vf-cinema.mix-plan/v1",
    loudness_target_lufs: -14.0,
    true_peak_db: -1.5,
    total_duration: round3(totalDuration),
    buses: {
      voice: { priority: 1, gain: 1.0 },
      sfx: { priority: 2, gain: 0.92 },
      bgm: { priority: 3, gain: 1.0, sidechain_from: "voice" },
    },
    tracks: mixTracks,
  };
}

/**
 * Optional FFmpeg master audio bounce with real EBU R128 loudnorm (-14 LUFS) & sidechain ducking.
 */
export function renderMasterAudioMix({ mixPlan, outputDir, outAudioPath }) {
  const ff = spawnSync("ffmpeg", ["-version"], { encoding: "utf8" });
  if (ff.status !== 0) {
    return { ok: false, skipped: true, reason: "ffmpeg not found in PATH" };
  }

  const inputs = [];
  const filterParts = [];
  const validTracks = [];

  for (const tr of mixPlan.tracks) {
    const abs = path.resolve(outputDir, tr.source);
    if (!fs.existsSync(abs)) continue;
    validTracks.push({ ...tr, abs });
  }
  if (validTracks.length === 0) {
    return { ok: false, skipped: true, reason: "no audio files resolved" };
  }

  validTracks.forEach((tr, idx) => {
    inputs.push("-i", tr.abs);
    const delayMs = Math.max(0, Math.round((tr.start || 0) * 1000));
    const pan = clamp(tr.pan || 0, -1, 1);
    const leftGain = round3(Math.cos(((pan + 1) * Math.PI) / 4));
    const rightGain = round3(Math.sin(((pan + 1) * Math.PI) / 4));

    let volExpr = String(tr.volume ?? tr.base_volume ?? 1.0);
    if (tr.bus === "bgm" && Array.isArray(tr.duck_envelope) && tr.duck_envelope.length >= 2) {
      // Build piecewise-linear FFmpeg volume expression for real sidechain ducking
      let expr = String(tr.base_volume ?? 0.42);
      for (let k = tr.duck_envelope.length - 2; k >= 0; k--) {
        const [t0, v0] = tr.duck_envelope[k];
        const [t1, v1] = tr.duck_envelope[k + 1];
        const dt = Math.max(0.001, t1 - t0);
        const seg = v0 === v1 ? `${v0}` : `${v0}+(${v1 - v0})*(t-${t0})/${round3(dt)}`;
        expr = `if(between(t,${t0},${t1}),${seg},${expr})`;
      }
      volExpr = `'${expr}'`;
    }

    const evalMode = tr.bus === "bgm" ? ":eval=frame" : "";
    filterParts.push(
      `[${idx}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${volExpr}${evalMode},pan=stereo|c0=${leftGain}*c0|c1=${rightGain}*c1,adelay=${delayMs}|${delayMs}[a${idx}]`
    );
  });

  const mixIn = validTracks.map((_, idx) => `[a${idx}]`).join("");
  filterParts.push(
    `${mixIn}amix=inputs=${validTracks.length}:duration=longest:dropout_transition=0:normalize=0,loudnorm=I=${mixPlan.loudness_target_lufs}:TP=${mixPlan.true_peak_db}:LRA=11[out]`
  );

  fs.mkdirSync(path.dirname(path.resolve(outAudioPath)), { recursive: true });
  const args = [
    "-y",
    ...inputs,
    "-filter_complex",
    filterParts.join(";"),
    "-map",
    "[out]",
    "-t",
    String(mixPlan.total_duration),
    "-c:a",
    "libmp3lame",
    "-b:a",
    "192k",
    path.resolve(outAudioPath),
  ];

  const res = spawnSync("ffmpeg", args, { encoding: "utf8" });
  return {
    ok: res.status === 0,
    skipped: false,
    output: outAudioPath,
    stderr: res.status === 0 ? "" : (res.stderr || "").slice(-400),
  };
}
