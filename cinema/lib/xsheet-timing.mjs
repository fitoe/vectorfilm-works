/**
 * VF-Cinema X-Sheet Timing & 12-Principles Acting Modifiers
 * (Toon Boom Harmony / TVPaint / Spider-Verse On-2s & On-3s inspired)
 *
 * Features:
 *  - Stepped Hold Quantization: `on_1s` (smooth), `on_2s` (12fps stepped hold), `on_3s` (8fps stepped hold)
 *    Keeps background 2.5D camera silky smooth while giving character acting crisp hand-drawn cadence.
 *  - Lip-Sync Phoneme Pre-Roll: shifts visemes earlier by 40–80ms (default 50ms / ~1.2 frames)
 *    for natural audiovisual perception.
 *  - 12-Principles Anticipation & Overshoot keyframe injection on actor transforms/moves.
 */

function round3(n) {
  return Number(n.toFixed(3));
}

function sampleLinear(kfs, t, dur) {
  if (!Array.isArray(kfs) || kfs.length === 0) return 0;
  const wrapped = dur > 0 ? Math.min(dur, Math.max(0, t)) : 0;
  if (wrapped <= kfs[0][0]) return kfs[0][1];
  for (let i = 1; i < kfs.length; i++) {
    const [t0, v0] = kfs[i - 1];
    const [t1, v1] = kfs[i];
    if (wrapped <= t1) {
      const f = t1 > t0 ? (wrapped - t0) / (t1 - t0) : 1;
      return v0 + (v1 - v0) * f;
    }
  }
  return kfs[kfs.length - 1][1];
}

/**
 * Quantizes an animation clip's bone keyframes to On-2s (12fps) or On-3s (8fps) stepped holds.
 */
export function quantizeClipHold(clip, { hold = "on_1s", fps = 24 } = {}) {
  if (!clip || hold === "on_1s") return clip;
  const stepFrames = hold === "on_3s" ? 3 : 2;
  const stepSec = stepFrames / fps;
  const dur = clip.duration || 2.0;

  const out = JSON.parse(JSON.stringify(clip));
  for (const [, tracks] of Object.entries(out.bones || {})) {
    for (const [prop, kfs] of Object.entries(tracks)) {
      if (!Array.isArray(kfs) || kfs.length < 2) continue;
      const stepped = [];
      for (let t = 0; t < dur - 0.001; t += stepSec) {
        const val = sampleLinear(kfs, t, dur);
        stepped.push([round3(t), round3(val), "step"]);
      }
      stepped.push([round3(dur), round3(sampleLinear(kfs, dur, dur)), "step"]);
      tracks[prop] = stepped;
    }
  }
  return out;
}

/**
 * Applies Lip-Sync Phoneme Pre-Roll (default 50ms) so mouth shapes lead speech by 1–2 frames.
 */
export function applyLipSyncPreRoll(visemes, preRollMs = 50) {
  if (!Array.isArray(visemes) || visemes.length === 0 || !preRollMs) return visemes;
  const shift = preRollMs / 1000;
  return visemes.map((v) => {
    if (Array.isArray(v) && typeof v[0] === "number") {
      return [round3(Math.max(0, v[0] - shift)), ...v.slice(1)];
    }
    if (v && typeof v === "object" && typeof v.time === "number") {
      return { ...v, time: round3(Math.max(0, v.time - shift)) };
    }
    return v;
  });
}

/**
 * Injects 12-Principles Anticipation (brief counter-pull) and Overshoot (settle)
 * into a 2-point actor movement keyframe track `[t0, startPos] -> [t1, endPos]`.
 */
export function applyMovePrinciples({ startPos, endPos, t0, t1, dur, anticipation = false, overshoot = false }) {
  const dx = endPos[0] - startPos[0];
  const dy = endPos[1] - startPos[1];
  const span = Math.max(0.2, t1 - t0);
  const kfs = [];

  if (t0 > 0) kfs.push([0, [...startPos]]);
  kfs.push([round3(t0), [...startPos]]);

  if (anticipation && span >= 0.6) {
    const tAnt = round3(t0 + Math.min(0.18, span * 0.12));
    kfs.push([tAnt, [round3(startPos[0] - dx * 0.05), round3(startPos[1] - dy * 0.05)], "ease_out"]);
  }

  if (overshoot && span >= 0.6) {
    const tOver = round3(t1 - Math.min(0.16, span * 0.1));
    kfs.push([tOver, [round3(endPos[0] + dx * 0.04), round3(endPos[1] + dy * 0.04)], "ease_in_out"]);
    kfs.push([round3(Math.min(dur, t1)), [...endPos], "ease_out"]);
  } else {
    kfs.push([round3(Math.min(dur, t1)), [...endPos], "ease_in_out"]);
  }

  if (t1 < dur) kfs.push([round3(dur), [...endPos]]);
  return { keyframes: kfs };
}
