/**
 * VF-Framework v2 — Stage 4: Deterministic Multiplane & Setpiece Timeline Baker
 * (`framework/compiler/04-timeline-baker.mjs`)
 *
 * Bakes all dynamic tracks, sandwich setpieces, multi-shot sliced lip-sync visemes,
 * unconscious/awakening eye states, 2.5D camera rolls, CameraShake, and PostProcess grading
 * into self-contained `.vf` (`vectorfilm.scene/v0`) master files.
 */
import fs from "node:fs";
import path from "node:path";
import { renderGpuFrame, validateVfScene } from "../core/engine-bridge.mjs";
import {
  applyDepthOfFieldToStageLayer,
  buildActorLightingRig,
  buildEnvironmentalLightingLayers,
  buildPracticalVolumetricLightLayers,
  resolveStagePracticalLights,
} from "../lighting/color-script-lighting.mjs";
import { buildActorPerformanceTransform } from "../animation/acting-physics.mjs";
import { buildArticulatedInstancePlayback } from "../animation/subpart-rig.mjs";
import { buildAnimatedInfographicLayers } from "../infographics/infographic-builder.mjs";
import { buildContactInteractiveVfxLayers, buildShotVfxLayers } from "../vfx/vfx-library.mjs";
import {
  buildShotRig3DActorLayer,
  isEligibleForRig3D,
  synthesizeRig3DSymbolForActor,
} from "../rig3d/story-rig3d-director.mjs";
import { evaluateRig3DTrackAt } from "../rig3d/parametric-3d-rig.mjs";
import {
  evaluateExactRig3DWorldBoundsAt,
  refineShotCameraWithCassowary,
} from "./cassowary-camera-solver.mjs";
import { buildProjectedStage3DLayers } from "../stage3d/parametric-3d-stage.mjs";
import { buildMacroProp3DLayers } from "../stage3d/parametric-3d-prop.mjs";
import { buildIllustrated25DStageLayers } from "../illustrated25d/vtracer-compiler.mjs";
import { buildShotIllustrated25DActorLayer } from "../illustrated25d/puppet25d-actor-rig.mjs";
import {
  buildDesignerHeldPropLayers,
  synthesizeDesigner2DActorSuite,
} from "../designer2d/designer-character-rig.mjs";
import {
  buildDesigner2DCrystalBierSymbols,
  buildDesigner2DMacroPropLayers,
  buildDesigner2DStageLayers,
} from "../designer2d/designer-stage-composer.mjs";
import { ShotDagStore, computeShotDagHash, rebaseCachedShotEntry } from "../series/incremental-dag.mjs";
import { validateVfSceneSchemaStrict } from "../contracts/vf-schema-guard.mjs";

function lookupIllustratedActor(illReg, actorId, form = "default", basePrefabId = "") {
  if (!illReg?.actors) return null;
  return (
    illReg.actors.get(`${actorId}__${form}`) ||
    illReg.actors.get(`${actorId}__default`) ||
    (basePrefabId ? illReg.actors.get(`${basePrefabId}__${form}`) : null) ||
    (basePrefabId ? illReg.actors.get(`${basePrefabId}__default`) : null) ||
    null
  );
}

function registerIllustratedActorSymbols(symbolMap, compAct) {
  if (!compAct) return;
  symbolMap.set(compAct.mainSymbolDef.id, compAct.mainSymbolDef);
  if (compAct.supineSymbolDef) {
    symbolMap.set(compAct.supineSymbolDef.id, compAct.supineSymbolDef);
  }
  for (const sub of compAct.subSymbols || []) {
    symbolMap.set(sub.id, sub);
  }
}

const r2 = (n) => Number(Number(n).toFixed(2));
const r3 = (n) => Number(Number(n).toFixed(3));

function mapMoodToExpression(mood, hasFuryVariant = false) {
  const m = String(mood || "").toLowerCase();
  if (m.includes("joy") || m.includes("warm") || m.includes("bright") || m.includes("radiant") || m.includes("dawn")) return "joy";
  if (hasFuryVariant && (m.includes("fury") || m.includes("angry") || m.includes("rage"))) return "fury";
  if (m.includes("sorrow") || m.includes("cold") || m.includes("plea") || m.includes("sad") || m.includes("fury") || m.includes("ominous") || m.includes("poison")) return "sorrow";
  if (m.includes("gentle") || m.includes("calm") || m.includes("wonder") || m.includes("vigil")) return "gentle";
  return "neutral";
}

function buildExpressionSlot(actorPlacement, duration, hasFuryVariant = false, speakerAccentTime = null) {
  const targetExpr = mapMoodToExpression(actorPlacement.mood, hasFuryVariant);
  if (targetExpr === "neutral" || duration < 0.75) return targetExpr;
  // FACS Micro-Expression Arc: brief neutral/gentle baseline before brow emotion commits at onset / reaction!
  const commitT =
    typeof speakerAccentTime === "number" && speakerAccentTime > 0.08 && speakerAccentTime < duration - 0.35
      ? r2(Math.max(0.10, speakerAccentTime + 0.08))
      : typeof actorPlacement.act_delay === "number" && actorPlacement.act_delay > 0.06
        ? r2(Math.min(duration - 0.25, actorPlacement.act_delay + 0.08))
        : null;
  if (!commitT) return targetExpr;
  const preExpr = targetExpr === "fury" || targetExpr === "sorrow" ? "neutral" : "gentle";
  return {
    keyframes: [
      [0, preExpr],
      [commitT, targetExpr],
    ],
  };
}

function buildEyesSlot(actorPlacement, duration, seedIdx = 0, reactionBlinkAt = null) {
  if (typeof actorPlacement.awaken_eye_open_at === "number") {
    return {
      keyframes: [
        [0, "blink"],
        [r2(Math.min(duration - 0.15, actorPlacement.awaken_eye_open_at)), "open"],
      ],
    };
  }
  if (actorPlacement.eyes_locked) {
    return actorPlacement.eyes_locked;
  }
  const m = String(actorPlacement.mood || "").toLowerCase();
  const isAnxiousOrSorrow = /sorrow|ominous|plea|weep|cold|poison/.test(m);
  const isFury = /fury|angry|rage/.test(m);

  const kfs = [[0, "open"]];
  // Pixar FACS Cognitive Blink: blink right at thought/reaction inflection (`reactionBlinkAt`)!
  if (typeof reactionBlinkAt === "number" && reactionBlinkAt > 0.14 && reactionBlinkAt + 0.22 < duration) {
    kfs.push([r2(reactionBlinkAt), "blink"], [r2(reactionBlinkAt + 0.12), "open"]);
  }

  const firstGap = isFury ? 2.45 : isAnxiousOrSorrow ? 1.15 : 1.65;
  const period = isFury ? 3.65 : isAnxiousOrSorrow ? 1.95 : 2.85;
  let t = firstGap + (seedIdx % 3) * 0.45;
  while (t + 0.16 < duration) {
    if (!kfs.some(([kt]) => Math.abs(kt - t) < 0.35)) {
      kfs.push([r2(t), "blink"]);
      kfs.push([r2(t + 0.13), "open"]);
    }
    t += period + ((seedIdx * 7) % 3) * 0.35;
  }
  kfs.sort((a, b) => a[0] - b[0]);
  return { keyframes: kfs };
}

function buildPoseKeyframes(actorPlacement, shotDuration) {
  const poses = new Set(actorPlacement.poses_available || ["idle"]);
  if (actorPlacement.posture === "lying_supine" && poses.has("lying_supine")) {
    return "lying_supine";
  }
  if (actorPlacement.posture === "kneeling") {
    if (poses.has("kneel")) return "kneel";
    if (poses.has("kneeling")) return "kneeling";
  }
  if (actorPlacement.posture === "seated" && poses.has("seated")) {
    return "seated";
  }
  if (actorPlacement.vitality && actorPlacement.vitality !== "awake") {
    return poses.has(actorPlacement.pose_requested) ? actorPlacement.pose_requested : "idle";
  }

  let targetHold = "idle";
  const req = actorPlacement.pose_requested;
  if (req && poses.has(req)) {
    targetHold = req;
  } else if (req === "recoil" || req === "raise_high" || req === "lean_over") {
    targetHold = poses.has("gesture") ? "gesture" : "idle";
  } else if (req === "weep" || req === "kneel" || req === "seated") {
    targetHold = "idle";
  }
  if (actorPlacement.held_item && actorPlacement.vitality === "awake" && poses.has("hold_light") && req !== "weep" && req !== "recoil") {
    targetHold = "hold_light";
  }

  if (actorPlacement.is_moving && actorPlacement.move_dur > 0.2 && poses.has("walk_a") && poses.has("walk_b")) {
    const kfs = [];
    const stepDur = 0.23;
    let t = 0;
    let step = 0;
    while (t + 0.08 < actorPlacement.move_dur) {
      kfs.push([r2(t), step % 2 === 0 ? "walk_a" : "walk_b"]);
      t += stepDur;
      step++;
    }
    kfs.push([r2(actorPlacement.move_dur), targetHold]);
    return { keyframes: kfs };
  }

  const delay = typeof actorPlacement.act_delay === "number" && actorPlacement.act_delay > 0.06
    ? actorPlacement.act_delay
    : 0;

  if (targetHold !== "idle" && (targetHold === "gesture" || targetHold === "recoil" || targetHold === "raise_high" || delay > 0)) {
    const swT = r2(Math.min(shotDuration - 0.15, delay + Math.min(0.24, shotDuration * 0.18)));
    return {
      keyframes: [
        [0, "idle"],
        [swT, targetHold],
      ],
    };
  }

  return targetHold;
}

function restingMouthForMood(mood, vitality = "awake", poseRequested = "", useDesignerStern = false) {
  if (vitality && vitality !== "awake") return "X";
  const p = String(poseRequested || "").toLowerCase();
  if (p === "weep" || p === "recoil") return "A";
  const m = String(mood || "").toLowerCase();
  if (useDesignerStern && (m.includes("fury") || m.includes("ominous") || m.includes("sorrow") || m.includes("cold") || m.includes("poison"))) {
    return "S";
  }
  return "X";
}

function buildHeldPropHandLayers(shotId, pa, actorLayerId, actorDef) {
  if (!pa.held_item || pa.vitality !== "awake" || pa.posture === "lying_supine") return [];
  if (pa.pose_requested === "recoil" || pa.pose_requested === "weep" || pa.pose_requested === "raise_high") return [];
  const item = String(pa.held_item).toLowerCase();
  const chestY = actorDef?.bounds?.chest_y ?? -175;
  const hx = 44;
  const hy = r2(chestY + 22);
  const baseTf = { position: [hx, hy], scale: [1, 1], rotation: 0, opacity: 1, z: 0.08 };

  if (/苹果|apple|果/.test(item)) {
    return [
      {
        id: `${shotId}_held_${pa.actor_id}_apple_l`,
        parent: actorLayerId,
        vector_shape: {
          d: "M 0,-11 C -11,-14 -18,-5 -15,7 C -13,16 -6,19 0,16 Z",
          fill: { kind: "solid", color: [132, 204, 22, 255] },
        },
        transform: baseTf,
      },
      {
        id: `${shotId}_held_${pa.actor_id}_apple_r`,
        parent: actorLayerId,
        vector_shape: {
          d: "M 0,-11 C 11,-14 18,-5 15,7 C 13,16 6,19 0,16 Z",
          fill: { kind: "solid", color: [220, 38, 38, 255] },
        },
        transform: { ...baseTf, z: 0.085 },
      },
      {
        id: `${shotId}_held_${pa.actor_id}_apple_leaf`,
        parent: actorLayerId,
        vector_shape: {
          d: "M 0,-12 C 5,-19 13,-17 11,-11 C 7,-10 3,-11 0,-12 Z",
          fill: { kind: "solid", color: [77, 124, 15, 255] },
        },
        transform: { ...baseTf, z: 0.09 },
      },
    ];
  }
  if (/灯|火|烛|lantern|match|flame/.test(item)) {
    return [
      {
        id: `${shotId}_held_${pa.actor_id}_lantern`,
        parent: actorLayerId,
        vector_shape: {
          d: "M -9,-12 L 9,-12 L 11,14 L -11,14 Z",
          fill: { kind: "solid", color: [255, 198, 72, 235] },
          stroke: { color: [72, 48, 32, 255], width: 2.2, ink: false },
        },
        transform: baseTf,
      },
    ];
  }
  if (/信|书|卷轴|scroll|letter/.test(item)) {
    return [
      {
        id: `${shotId}_held_${pa.actor_id}_scroll`,
        parent: actorLayerId,
        vector_shape: {
          d: "M -16,-6 L 16,-6 L 16,6 L -16,6 Z",
          fill: { kind: "solid", color: [247, 235, 210, 255] },
          stroke: { color: [168, 32, 50, 255], width: 2.0, ink: false },
        },
        transform: { ...baseTf, rotation: -18 },
      },
    ];
  }
  if (/剑|刀|匕首|sword|dagger|blade/.test(item)) {
    return [
      {
        id: `${shotId}_held_${pa.actor_id}_blade`,
        parent: actorLayerId,
        vector_shape: {
          d: "M -4,8 L 0,-28 L 4,8 Z",
          fill: { kind: "solid", color: [226, 232, 240, 255] },
          stroke: { color: [100, 116, 139, 255], width: 1.5, ink: false },
        },
        transform: { ...baseTf, rotation: 22 },
      },
    ];
  }
  return [
    {
      id: `${shotId}_held_${pa.actor_id}_token`,
      parent: actorLayerId,
      vector_shape: {
        d: "M 0,-10 C 6,-10 10,-6 10,0 C 10,6 6,10 0,10 C -6,10 -10,6 -10,0 C -10,-6 -6,-10 0,-10 Z",
        fill: { kind: "solid", color: [250, 204, 21, 245] },
      },
      transform: baseTf,
    },
  ];
}

/**
 * Slices continuous beat-level waveform visemes onto `[0 .. shotDur]` for multi-shot L-cuts & reactions!
 */
function sliceAudioVisemesForShot(audioMeta, audioOffsetInShot, shotDur, restCode = "X") {
  const mapRest = (c) => (c === "X" ? restCode : c);
  const visemes = audioMeta?.visemes;
  if (!Array.isArray(visemes) || visemes.length <= 1) {
    return { mouthSlot: restCode, peakSpeechLocalTime: null };
  }

  const audioDur = audioMeta.duration || 0;
  // Determine initial mouth state at shot local t = 0
  let initCode = restCode;
  const audioTimeAtShotZero = -audioOffsetInShot;
  if (audioTimeAtShotZero > 0 && audioTimeAtShotZero < audioDur) {
    for (const [vt, rawCode] of visemes) {
      if (vt <= audioTimeAtShotZero) initCode = mapRest(rawCode);
      else break;
    }
  }

  const shifted = [[0, initCode]];
  let peakSpeechLocalTime = (initCode === "D" || initCode === "C" || initCode === "E") ? 0.06 : null;

  for (const [vt, rawCode] of visemes) {
    const code = mapRest(rawCode);
    const localT = r3(audioOffsetInShot + vt);
    if (localT > 0.015 && localT < shotDur - 0.15) {
      if (shifted[shifted.length - 1][1] !== code) {
        shifted.push([localT, code]);
      }
      if (peakSpeechLocalTime === null && (code === "D" || code === "C" || code === "E")) {
        peakSpeechLocalTime = r3(Math.min(shotDur - 0.18, localT + 0.025));
      }
    }
  }

  const audioEndLocal = r3(audioOffsetInShot + audioDur + 0.02);
  if (audioEndLocal > 0.02 && audioEndLocal < shotDur - 0.14) {
    if (shifted[shifted.length - 1][1] !== restCode) {
      shifted.push([audioEndLocal, restCode]);
    }
  } else if (shifted[shifted.length - 1][1] !== restCode && shotDur > 0.35) {
    shifted.push([r3(shotDur - 0.15), restCode]);
  }

  if (shifted.length === 1 && shifted[0][1] === restCode) {
    return { mouthSlot: restCode, peakSpeechLocalTime: null };
  }
  return { mouthSlot: { keyframes: shifted }, peakSpeechLocalTime };
}

function buildWeatherLayer(shotId, weatherKind, W, H, sceneElapsed = 0) {
  if (!weatherKind || weatherKind === "none" || weatherKind === "gold_dust") return null;
  const continuousVis = { from: -r2(6.5 + Math.max(0, sceneElapsed)), to: 1e31 };
  if (weatherKind === "snow") {
    return {
      id: `${shotId}_weather_snow`,
      visibility: continuousVis,
      particles: {
        seed: 707,
        rate: 22,
        lifetime: 6.2,
        spread: [W + 160, 80],
        velocity: [-16, 56],
        velocity_jitter: [14, 12],
        gravity: [0, 4],
        color: [242, 248, 255, 175],
        size: 2.3,
        scale_range: [0.45, 1.15],
      },
      transform: { position: [W * 0.5, -10], scale: [1, 1], rotation: 0, opacity: 1, z: 28 },
    };
  }
  if (weatherKind === "rain") {
    return {
      id: `${shotId}_weather_rain`,
      visibility: continuousVis,
      particles: {
        seed: 808,
        rate: 38,
        lifetime: 2.2,
        spread: [W + 180, 60],
        velocity: [-28, 320],
        velocity_jitter: [10, 35],
        gravity: [0, 40],
        color: [190, 218, 245, 135],
        size: 1.8,
        scale_range: [0.6, 1.1],
      },
      transform: { position: [W * 0.5, -20], scale: [1, 1], rotation: 0, opacity: 1, z: 28 },
    };
  }
  if (weatherKind === "poison_mist") {
    return {
      id: `${shotId}_weather_mist`,
      visibility: continuousVis,
      particles: {
        seed: 909,
        rate: 14,
        lifetime: 4.6,
        spread: [W * 0.78, H * 0.36],
        velocity: [5, -18],
        velocity_jitter: [14, 8],
        gravity: [0, -1.5],
        color: [72, 245, 172, 118],
        size: 3.2,
        scale_range: [0.5, 1.4],
      },
      transform: { position: [W * 0.5, H * 0.74], scale: [1, 1], rotation: 0, opacity: 1, z: 28 },
    };
  }
  return null;
}

const ZH_WORD_SEGMENTER = new Intl.Segmenter("zh-CN", { granularity: "word" });

/**
 * Uses V8 ICU `Intl.Segmenter("zh-CN", { granularity: "word" })` to find the most balanced
 * natural word/clause break point without EVER splitting a multi-character Chinese word!
 */
function findBalancedBreakPoint(clean, minMargin = 4) {
  const mid = Math.floor(clean.length / 2);
  const segs = [...ZH_WORD_SEGMENTER.segment(clean)];
  let bestPunct = -1;
  let bestPunctDist = 999;
  let bestWordBoundary = -1;
  let bestWordDist = 999;

  for (let si = 0; si < segs.length; si++) {
    const seg = segs[si];
    const afterIdx = seg.index + seg.segment.length;
    if (afterIdx < minMargin || afterIdx > clean.length - minMargin) continue;

    if (!seg.isWordLike && /[，。；！？、：…—]/.test(seg.segment)) {
      let endIdx = afterIdx;
      while (si + 1 < segs.length && !segs[si + 1].isWordLike && /[”’」』…!—\s]/.test(segs[si + 1].segment)) {
        si++;
        endIdx = segs[si].index + segs[si].segment.length;
      }
      if (endIdx <= clean.length - minMargin) {
        const d = Math.abs(endIdx - mid);
        if (d < bestPunctDist) {
          bestPunctDist = d;
          bestPunct = endIdx;
        }
      }
    } else {
      const d = Math.abs(afterIdx - mid);
      if (d < bestWordDist) {
        bestWordDist = d;
        bestWordBoundary = afterIdx;
      }
    }
  }

  if (bestPunct > 0 && bestPunctDist <= Math.max(10, Math.floor(clean.length * 0.28))) {
    return bestPunct;
  }
  return bestWordBoundary > 0 ? bestWordBoundary : mid;
}

function wrapSubtitleLines(text, maxCharsPerLine) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean || clean.length <= maxCharsPerLine) return clean;
  let splitAt = findBalancedBreakPoint(clean, 3);
  if (clean.length <= maxCharsPerLine * 2 && (splitAt > maxCharsPerLine || clean.length - splitAt > maxCharsPerLine)) {
    // Snap strictly to the closest ICU word boundary inside `[clean.length - maxCharsPerLine .. maxCharsPerLine]`
    const lo = Math.max(1, clean.length - maxCharsPerLine);
    const hi = Math.min(clean.length - 1, maxCharsPerLine);
    const mid = Math.floor(clean.length / 2);
    let best = Math.max(lo, Math.min(hi, mid));
    let bestD = 999;
    for (const seg of ZH_WORD_SEGMENTER.segment(clean)) {
      const b = seg.index + seg.segment.length;
      if (b >= lo && b <= hi && Math.abs(b - mid) < bestD) {
        bestD = Math.abs(b - mid);
        best = b;
      }
    }
    splitAt = best;
  }
  return `${clean.slice(0, splitAt).trim()}\n${clean.slice(splitAt).trim()}`;
}

function sliceShotSubtitleCues(rawSubtitle, shotDur, maxCharsPerCue = 38) {
  const clean = String(rawSubtitle || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxCharsPerCue || shotDur < 2.6) {
    return [{ from: 0, to: shotDur, text: clean }];
  }
  const splitAt = findBalancedBreakPoint(clean, 6);
  const partA = clean.slice(0, splitAt).trim();
  const partB = clean.slice(splitAt).trim();
  if (!partA || !partB) return [{ from: 0, to: shotDur, text: clean }];
  const tSplit = r2(Math.max(1.2, Math.min(shotDur - 1.2, shotDur * (partA.length / clean.length))));
  return [
    { from: 0, to: tSplit, text: partA },
    { from: tSplit, to: shotDur, text: partB },
  ];
}

function buildOverlayAndSubtitleLayers(shot, W, H, subtitleCues = [], letterboxSymId = null) {
  const out = [];
  const isPortrait = H > W;

  if (shot.has_letterbox) {
    if (letterboxSymId) {
      out.push({
        id: `${shot.id}_letterbox`,
        screen_space: true,
        symbol_instance: { symbol: letterboxSymId },
        transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 88 },
      });
    } else {
      const barH = 78;
      out.push(
        {
          id: `${shot.id}_matte_top`,
          screen_space: true,
          vector_shape: { d: `M 0,0 L ${W},0 L ${W},${barH} L 0,${barH} Z`, fill: { kind: "solid", color: [6, 8, 16, 255] } },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 88 },
        },
        {
          id: `${shot.id}_matte_bot`,
          screen_space: true,
          vector_shape: { d: `M 0,${H - barH} L ${W},${H - barH} L ${W},${H} L 0,${H} Z`, fill: { kind: "solid", color: [6, 8, 16, 255] } },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 88 },
        }
      );
    }
  }

  const maxLineChars = isPortrait ? 16 : 22;
  subtitleCues.forEach((cue, cIdx) => {
    const subText = wrapSubtitleLines(cue.text, maxLineChars);
    if (!subText) return;
    const idSuffix = subtitleCues.length > 1 ? `_sub_${cIdx + 1}` : "_sub";
    const vis = subtitleCues.length > 1 ? { visibility: { from: cue.from, to: cue.to } } : {};

    if (shot.has_letterbox) {
      const subY = subText.includes("\n") ? H - 56 : H - 42;
      out.push({
        id: `${shot.id}${idSuffix}`,
        screen_space: true,
        anchor: "center",
        ...vis,
        text: {
          content: subText,
          font_size: 18,
          max_width: W - 200,
          line_height: 1.22,
          color: [252, 248, 240, 255],
          stroke_color: [6, 8, 16, 230],
          stroke_width: 2.5,
          align: "center",
        },
        transform: { position: [W * 0.5, subY], scale: [1, 1], rotation: 0, opacity: 1, z: 95 },
      });
    } else {
      const boxW = isPortrait ? W - 76 : Math.min(880, W - 220);
      const boxH = subText.includes("\n") ? (isPortrait ? 96 : 74) : (isPortrait ? 68 : 54);
      const x0 = r2((W - boxW) * 0.5);
      const y0 = isPortrait ? H - 195 : H - boxH - 28;
      const x1 = r2(x0 + boxW);
      const y1 = r2(y0 + boxH);
      out.push(
        {
          id: `${shot.id}${idSuffix}_bg`,
          screen_space: true,
          ...vis,
          vector_shape: {
            d: `M ${x0},${y0} L ${x1},${y0} L ${x1},${y1} L ${x0},${y1} Z`,
            fill: { kind: "solid", color: [8, 12, 28, 198] },
            stroke: { color: [120, 220, 255, 72], width: 1.5, ink: false },
          },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 92 },
        },
        {
          id: `${shot.id}${idSuffix}`,
          screen_space: true,
          anchor: "center",
          ...vis,
          text: {
            content: subText,
            font_size: isPortrait ? 22 : 20,
            max_width: boxW - 36,
            line_height: 1.26,
            color: [255, 253, 248, 255],
            stroke_color: [6, 10, 22, 225],
            stroke_width: 2.5,
            align: "center",
          },
          transform: { position: [W * 0.5, r2((y0 + y1) * 0.5 - 6)], scale: [1, 1], rotation: 0, opacity: 1, z: 95 },
        }
      );
    }
  });

  return out;
}

function buildBookendCard(id, start, title, subtitle, style, W, H, isEnd = false) {
  const isKg = style === "kurzgesagt";
  const bgCol = isKg ? [11, 16, 38, 255] : [12, 10, 24, 255];
  const accent = isKg ? [0, 229, 255, 235] : [242, 204, 118, 235];
  const lineW = Math.min(W * 0.55, 360);
  const cx = W * 0.5;
  const cy = H * 0.5;
  return {
    id,
    start,
    duration: 2.6,
    background: bgCol,
    transition_in: { kind: "fade", duration: 0.6 },
    ...(isEnd ? { transition_out: { kind: "fade", duration: 0.7 } } : {}),
    camera: { position: [0, 0], zoom: 1.0 },
    layers: [
      {
        id: `${id}_rule`,
        screen_space: true,
        vector_shape: {
          d: `M ${cx - lineW * 0.5},${cy + 14} L ${cx + lineW * 0.5},${cy + 14}`,
          stroke: { color: accent, width: 2.2, ink: false },
        },
        transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 0.85, z: 5 },
      },
      {
        id: `${id}_title`,
        screen_space: true,
        anchor: "center",
        text: {
          content: title,
          font_size: H > W ? 34 : 38,
          max_width: W - 100,
          line_height: 1.2,
          color: [255, 250, 240, 255],
          align: "center",
        },
        transform: { position: [cx, cy - 26], scale: [1, 1], rotation: 0, opacity: 1, z: 10 },
      },
      {
        id: `${id}_sub`,
        screen_space: true,
        anchor: "center",
        text: {
          content: subtitle,
          font_size: 15,
          max_width: W - 120,
          line_height: 1.2,
          color: accent,
          align: "center",
        },
        transform: { position: [cx, cy + 40], scale: [1, 1], rotation: 0, opacity: 1, z: 10 },
      },
    ],
  };
}

function formatSrtTimestamp(sec) {
  const msTotal = Math.max(0, Math.round(sec * 1000));
  const h = String(Math.floor(msTotal / 3600000)).padStart(2, "0");
  const m = String(Math.floor((msTotal % 3600000) / 60000)).padStart(2, "0");
  const s = String(Math.floor((msTotal % 60000) / 1000)).padStart(2, "0");
  const ms = String(msTotal % 1000).padStart(3, "0");
  return `${h}:${m}:${s},${ms}`;
}

function getStageLayerPlaneKey(sl) {
  const z = Number(sl.transform?.z ?? 0);
  const px = sl.parallax !== undefined ? Number(sl.parallax) : null;
  const isFg = z >= 30 || (px ?? 1.0) >= 1.25;
  const depthPartition = z < 8.2 ? "bg" : z >= 30 ? "fg" : `mid_${Math.floor(z * 2)}`;
  return `${depthPartition}|px:${px !== null ? px : "none"}|fg:${isFg ? 1 : 0}`;
}

/**
 * Deduplicates repeated multiplane stage geometry into shared `VectorSymbol`s per `(stageId, aspect)`
 * while preserving exact Z painter's order, camera parallax, Depth-of-Field blur eligibility,
 * and parent-bound light-beam hierarchies.
 */
function getOrCompileMultiplaneStageSpecs(stageId, aspect, runtimeLayers, symbolMap, stagePlaneCache) {
  const cacheKey = `${stageId}::${aspect}`;
  if (stagePlaneCache.has(cacheKey)) return stagePlaneCache.get(cacheKey);

  const aspectTag = aspect === "16:9" ? "w" : "v";
  const indexed = (runtimeLayers || [])
    .map((sl, idx) => ({
      sl,
      idx,
      z: Number(sl.transform?.z ?? 0),
      key: getStageLayerPlaneKey(sl),
    }))
    .sort((a, b) => a.z - b.z || a.idx - b.idx);

  const initialRuns = [];
  for (const item of indexed) {
    const prev = initialRuns[initialRuns.length - 1];
    if (prev && prev.key === item.key) {
      prev.items.push(item);
    } else {
      initialRuns.push({ key: item.key, items: [item] });
    }
  }

  const idToRunIdx = new Map();
  initialRuns.forEach((run, rIdx) => {
    for (const it of run.items) idToRunIdx.set(it.sl.id, rIdx);
  });

  const crossRunIds = new Set();
  for (const it of indexed) {
    const pId = it.sl.parent;
    if (pId && idToRunIdx.has(pId) && idToRunIdx.get(pId) !== idToRunIdx.get(it.sl.id)) {
      crossRunIds.add(it.sl.id);
      crossRunIds.add(pId);
    }
  }

  const finalGroups = [];
  for (const run of initialRuns) {
    let bucket = [];
    for (const it of run.items) {
      if (crossRunIds.has(it.sl.id)) {
        if (bucket.length > 0) {
          finalGroups.push({ kind: "plane", items: bucket });
          bucket = [];
        }
        finalGroups.push({ kind: "inline", item: it });
      } else {
        bucket.push(it);
      }
    }
    if (bucket.length > 0) {
      finalGroups.push({ kind: "plane", items: bucket });
    }
  }

  const specs = [];
  let planeCounter = 0;
  for (const grp of finalGroups) {
    if (grp.kind === "inline") {
      specs.push({ kind: "inline", layer: grp.item.sl });
      continue;
    }
    planeCounter++;
    const symId = `sym_stg_${stageId}_${aspectTag}_p${planeCounter}`;
    const minZ = grp.items[0].z;
    const firstSl = grp.items[0].sl;
    const parallax = firstSl.parallax !== undefined ? Number(firstSl.parallax) : null;
    const planeLayers = grp.items.map(({ sl, z }) => {
      const cloned = JSON.parse(JSON.stringify(sl));
      delete cloned.parallax;
      cloned.transform = { ...cloned.transform, z: r3(z - minZ) };
      return cloned;
    });
    symbolMap.set(symId, {
      id: symId,
      duration: 120.0,
      default_slots: {},
      layers: planeLayers,
    });
    specs.push({
      kind: "plane",
      planeIdx: planeCounter,
      symbolId: symId,
      minZ,
      parallax,
    });
  }

  stagePlaneCache.set(cacheKey, specs);
  return specs;
}

/**
 * Dead-Slot Tree-Shaking for `vfDoc.symbols`:
 * Strips unreferenced `(slot, slot_variant)` layers (such as unused synthesized poses or visemes)
 * without mutating cached prefab symbols in `prefabRegistry`.
 */
function treeShakeUnusedSymbolSlots(symbolMap, compiledShots) {
  const usedBySym = new Map();
  const markUsed = (symId, slot, variant) => {
    if (!symId || !slot || !variant) return;
    let set = usedBySym.get(symId);
    if (!set) {
      set = new Set();
      usedBySym.set(symId, set);
    }
    set.add(`${slot}::${variant}`);
  };
  const recordInstance = (inst) => {
    if (!inst?.symbol) return;
    for (const [slotName, slotSpec] of Object.entries(inst.slots || {})) {
      if (typeof slotSpec === "string") {
        markUsed(inst.symbol, slotName, slotSpec);
      } else if (Array.isArray(slotSpec?.keyframes)) {
        for (const kf of slotSpec.keyframes) {
          if (Array.isArray(kf) && typeof kf[1] === "string") {
            markUsed(inst.symbol, slotName, kf[1]);
          }
        }
      }
    }
  };

  for (const sym of symbolMap.values()) {
    for (const [slotName, defVar] of Object.entries(sym.default_slots || {})) {
      markUsed(sym.id, slotName, defVar);
    }
    for (const child of sym.layers || []) {
      if (child.symbol_instance) recordInstance(child.symbol_instance);
    }
  }
  for (const sh of compiledShots) {
    for (const l of sh.layers || []) {
      if (l.symbol_instance) recordInstance(l.symbol_instance);
    }
  }

  const prunedSymbols = [];
  for (const sym of symbolMap.values()) {
    const usedSet = usedBySym.get(sym.id);
    if (!Array.isArray(sym.layers) || sym.layers.length === 0) {
      prunedSymbols.push(sym);
      continue;
    }
    const keptIds = new Set();
    for (const l of sym.layers) {
      if (!l.slot || !l.slot_variant || (usedSet && usedSet.has(`${l.slot}::${l.slot_variant}`))) {
        keptIds.add(l.id);
      }
    }
    // Defensive dependency closure for `parent` and `masked_by`
    let added = true;
    const byId = new Map(sym.layers.map((l) => [l.id, l]));
    while (added) {
      added = false;
      for (const l of sym.layers) {
        if (!keptIds.has(l.id)) continue;
        for (const depId of [l.parent, l.masked_by]) {
          if (depId && byId.has(depId) && !keptIds.has(depId)) {
            keptIds.add(depId);
            added = true;
          }
        }
      }
    }
    prunedSymbols.push({
      ...sym,
      layers: sym.layers.filter((l) => keptIds.has(l.id)),
    });
  }
  return prunedSymbols;
}

export function bakeVfMaster({
  story,
  solvedShots,
  prefabRegistry,
  illustratedRegistry = null,
  setDressingMap = null,
  bgmRelPath,
  sfxTracks = [],
  audioRelPrefix = "./audio",
  aspect = "16:9",
  outDir,
  skipCover = false,
  useRig3D = false,
  useDesigner2D = true,
  useDagCache = true,
  dagCacheDir = undefined,
}) {
  fs.mkdirSync(outDir, { recursive: true });
  const isPortrait = aspect === "9:16";
  const W = isPortrait ? 720 : 1280;
  const H = isPortrait ? 1280 : 720;
  const hasIllustrated = Boolean(illustratedRegistry);
  const enableRig3D = Boolean(!hasIllustrated && (useRig3D || story.rig_mode === "rig3d"));
  const enableDesigner2D = Boolean(!hasIllustrated && !enableRig3D && useDesigner2D && story.style !== "kurzgesagt");
  const castById = new Map((story.cast || []).map((c) => [c.id, c]));
  const rig3dRegistry = new Map(); // basePrefabId -> { symbolId, spec, symbolDef }
  const designerActorRegistry = new Map(); // actorKey -> { dna, upright, kneel, seated, supine }
  const designerSetpieceRegistry = new Map(); // prefabId -> { backSymbolId, frontSymbolId, backSymbolDef, frontSymbolDef }

  const getOrBuildDesignerSuite = (actorId, formTag, basePrefabId) => {
    const key = `${actorId}__${formTag || "default"}__${basePrefabId}`;
    let suite = designerActorRegistry.get(key);
    if (!suite) {
      const baseActorDef = prefabRegistry.actors.get(basePrefabId) || null;
      const castEntry = castById.get(actorId) || null;
      const symTag = formTag && formTag !== "default" ? `${actorId}_${formTag}` : actorId;
      suite = synthesizeDesigner2DActorSuite(symTag, baseActorDef, castEntry, formTag || "default");
      designerActorRegistry.set(key, suite);
    }
    return suite;
  };

  // Collect all referenced Actor (including disguise forms!), Setpiece, and Prop symbols
  const symbolMap = new Map();
  for (const sh of solvedShots) {
    for (const pa of sh.placed_actors || []) {
      const basePrefabId = String(pa.prefab_id || "").replace(/_supine$/, "");
      const illActor = lookupIllustratedActor(illustratedRegistry, pa.actor_id, pa.form || "default", basePrefabId);
      if (illActor) {
        registerIllustratedActorSymbols(symbolMap, illActor);
        continue;
      }
      if (enableDesigner2D) {
        const suite = getOrBuildDesignerSuite(pa.actor_id, pa.form || "default", basePrefabId);
        const active =
          pa.posture === "lying_supine"
            ? suite.supine
            : pa.posture === "kneeling" || pa.pose_requested === "kneel"
              ? suite.kneel
              : pa.posture === "seated" || pa.pose_requested === "seated"
                ? suite.seated
                : suite.upright;
        symbolMap.set(active.symbolDef.id, active.symbolDef);
        continue;
      }
      const baseActorDef = prefabRegistry.actors.get(basePrefabId) || prefabRegistry.actors.get(pa.prefab_id);
      const castEntry = castById.get(pa.actor_id) || null;
      if (enableRig3D && isEligibleForRig3D(baseActorDef, castEntry)) {
        const formTag = pa.form || "default";
        const rigKey = `${pa.actor_id}__${formTag}__${basePrefabId}`;
        let rigEntry = rig3dRegistry.get(rigKey);
        if (!rigEntry) {
          const castEntryForForm =
            formTag !== "default"
              ? { id: `${pa.actor_id}_${formTag}`, voice: castEntry?.disguise_voice || castEntry?.voice || "" }
              : castEntry;
          rigEntry = synthesizeRig3DSymbolForActor(`${pa.actor_id}_${formTag}_${basePrefabId}`, baseActorDef, castEntryForForm);
          rig3dRegistry.set(rigKey, rigEntry);
        }
        symbolMap.set(rigEntry.symbolId, rigEntry.symbolDef);
      } else {
        const actorDef = prefabRegistry.actors.get(pa.prefab_id);
        if (actorDef) symbolMap.set(actorDef.runtimeSymbol.id, actorDef.runtimeSymbol);
      }
    }
    for (const sp of sh.placed_setpieces || []) {
      if ((hasIllustrated || enableDesigner2D) && /^auto_seat_/.test(sp.id)) continue;
      const illSp = illustratedRegistry?.setpieces?.get(sp.prefab_id) || illustratedRegistry?.setpieces?.get(sp.id);
      if (illSp) {
        symbolMap.set(illSp.backSymbolDef.id, illSp.backSymbolDef);
        if (illSp.frontSymbolDef) symbolMap.set(illSp.frontSymbolDef.id, illSp.frontSymbolDef);
        continue;
      }
      if (enableDesigner2D) {
        let desSp = designerSetpieceRegistry.get(sp.prefab_id);
        if (!desSp) {
          const spDef = prefabRegistry.setpieces.get(sp.prefab_id);
          const mOffY = spDef?.mount?.offset?.[1] ?? -42;
          desSp = buildDesigner2DCrystalBierSymbols(sp.prefab_id, mOffY);
          designerSetpieceRegistry.set(sp.prefab_id, desSp);
        }
        symbolMap.set(desSp.backSymbolDef.id, desSp.backSymbolDef);
        if (desSp.frontSymbolDef) symbolMap.set(desSp.frontSymbolDef.id, desSp.frontSymbolDef);
        continue;
      }
      const spDef = prefabRegistry.setpieces.get(sp.prefab_id);
      if (spDef) {
        symbolMap.set(spDef.runtimeBackSymbol.id, spDef.runtimeBackSymbol);
        if (spDef.runtimeFrontSymbol) {
          symbolMap.set(spDef.runtimeFrontSymbol.id, spDef.runtimeFrontSymbol);
        }
      }
    }
    if (sh.placed_prop) {
      const illProp = illustratedRegistry?.props?.get(sh.placed_prop.prop_id);
      if (illProp) {
        symbolMap.set(illProp.symbolDef.id, illProp.symbolDef);
      } else if (!enableDesigner2D) {
        const propDef = prefabRegistry.props.get(sh.placed_prop.prop_id);
        if (propDef) symbolMap.set(propDef.runtimeSymbol.id, propDef.runtimeSymbol);
      }
    }
    if (sh.placed_pip_vision) {
      const pvBase = String(sh.placed_pip_vision.prefab_id || "").replace(/_supine$/, "");
      const illPv = lookupIllustratedActor(illustratedRegistry, sh.placed_pip_vision.actor_id, "default", pvBase);
      if (illPv) {
        registerIllustratedActorSymbols(symbolMap, illPv);
        continue;
      }
      if (enableDesigner2D) {
        const pvSuite = getOrBuildDesignerSuite(sh.placed_pip_vision.actor_id, "default", pvBase);
        symbolMap.set(pvSuite.upright.symbolDef.id, pvSuite.upright.symbolDef);
        continue;
      }
      const visDef = prefabRegistry.actors.get(pvBase) || prefabRegistry.actors.get(sh.placed_pip_vision.prefab_id);
      const pvCast = castById.get(sh.placed_pip_vision.actor_id) || null;
      if (enableRig3D && isEligibleForRig3D(visDef, pvCast)) {
        const rigKey = `${sh.placed_pip_vision.actor_id}__default__${pvBase}`;
        let rigEntry = rig3dRegistry.get(rigKey);
        if (!rigEntry) {
          rigEntry = synthesizeRig3DSymbolForActor(`${sh.placed_pip_vision.actor_id}_default_${pvBase}`, visDef, pvCast);
          rig3dRegistry.set(rigKey, rigEntry);
        }
        symbolMap.set(rigEntry.symbolId, rigEntry.symbolDef);
      } else if (visDef) {
        symbolMap.set(visDef.runtimeSymbol.id, visDef.runtimeSymbol);
      }
    }
  }

  const stagePlaneCache = new Map();
  let letterboxSymId = null;
  if (solvedShots.some((s) => s.has_letterbox)) {
    const barH = 78;
    letterboxSymId = `sym_ui_letterbox_${W}x${H}`;
    symbolMap.set(letterboxSymId, {
      id: letterboxSymId,
      duration: 10.0,
      default_slots: {},
      layers: [
        {
          id: `${letterboxSymId}_top`,
          vector_shape: { d: `M 0,0 L ${W},0 L ${W},${barH} L 0,${barH} Z`, fill: { kind: "solid", color: [6, 8, 16, 255] } },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 0 },
        },
        {
          id: `${letterboxSymId}_bot`,
          vector_shape: { d: `M 0,${H - barH} L ${W},${H - barH} L ${W},${H} L 0,${H} Z`, fill: { kind: "solid", color: [6, 8, 16, 255] } },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 0 },
        },
      ],
    });
  }

  const compiledShots = [];
  const audioTracks = [];
  const srtEntries = [];
  const qaManifestShots = [];

  const titleCard = buildBookendCard(
    "S00_TITLE",
    0,
    story.title,
    story.subtitle || (story.style === "kurzgesagt" ? "KURZGESAGT MG PURE-VECTOR EDITION" : "STORYBOOK THEATRE PURE-VECTOR FILM"),
    story.style,
    W,
    H,
    false
  );
  titleCard.transition_out = { kind: "fade", duration: 0.45 };
  compiledShots.push(titleCard);
  let tCursor = titleCard.duration;
  let activeWeatherSceneId = null;
  let activeSceneStartT = tCursor;
  const dagStore = useDagCache ? new ShotDagStore(story.series_id || story.id, aspect, dagCacheDir) : null;
  const activeDagHashes = new Set();
  const dirtyShotIds = [];
  let dagCacheHits = 0;

  for (let sIdx = 0; sIdx < solvedShots.length; sIdx++) {
    const sh = solvedShots[sIdx];
    const dur = r2(sh.duration);
    const shotStart = r2(tCursor);
    if (sh.scene_id !== activeWeatherSceneId) {
      activeWeatherSceneId = sh.scene_id;
      activeSceneStartT = shotStart;
    }
    const sceneElapsed = r2(Math.max(0, shotStart - activeSceneStartT));
    const shotDagHash = dagStore
      ? computeShotDagHash(sh, story, {
          aspect,
          enableRig3D: enableDesigner2D ? "des2d_v2_rig10" : enableRig3D,
          hasIllustrated,
          sceneElapsed,
          audioRelPrefix,
          setDressingSpec: setDressingMap?.get(sh.location_id) || null,
        })
      : null;
    if (shotDagHash) activeDagHashes.add(shotDagHash);

    const cachedBundle = shotDagHash ? dagStore.get(shotDagHash) : null;
    if (cachedBundle) {
      const rebased = rebaseCachedShotEntry(cachedBundle, shotStart);
      for (const stgSym of rebased.stageSymbols) {
        if (stgSym?.id && !symbolMap.has(stgSym.id)) {
          symbolMap.set(stgSym.id, stgSym);
        }
      }
      if (rebased.compiledShot.transition_in && compiledShots.length > 0) {
        const prevCompiled = compiledShots[compiledShots.length - 1];
        if (!prevCompiled.transition_out) {
          const prevRem = Math.max(0.12, prevCompiled.duration - (prevCompiled.transition_in?.duration || 0));
          const outDur = r2(
            Math.min(
              0.45,
              rebased.compiledShot.transition_in.duration || 0.45,
              prevRem * 0.46
            )
          );
          prevCompiled.transition_out = { kind: rebased.compiledShot.transition_in.kind, duration: outDur };
        }
      }
      compiledShots.push(rebased.compiledShot);
      audioTracks.push(...rebased.audioTracks);
      srtEntries.push(...rebased.srtEntries);
      qaManifestShots.push(rebased.qaManifestShot);
      dagCacheHits++;
      tCursor = r2(tCursor + dur);
      continue;
    }

    dirtyShotIds.push(sh.id);
    const audioStartIdx = audioTracks.length;
    const srtStartIdx = srtEntries.length;
    const layers = [];

    // 1. Multiplane Stage Layers (preserving `parallax` + parent-bound light beams!) or Pure-Vector Macro Prop Still-Life
    if (sh.placed_prop) {
      const illProp = illustratedRegistry?.props?.get(sh.placed_prop.prop_id);
      if (illProp) {
        symbolMap.set(illProp.symbolDef.id, illProp.symbolDef);
        layers.push({
          id: `${sh.id}_prop_${sh.placed_prop.prop_id}`,
          symbol_instance: { symbol: illProp.symbolId },
          transform: {
            position: illProp.fullBleed ? [W * 0.5, H * 0.5] : sh.placed_prop.position,
            scale: illProp.fullBleed ? [1, 1] : sh.placed_prop.scale,
            rotation: 0,
            opacity: 1,
            z: sh.placed_prop.z,
          },
        });
      } else if (enableDesigner2D) {
        layers.push(
          ...buildDesigner2DMacroPropLayers({
            shotId: sh.id,
            propId: sh.placed_prop.prop_id,
            subtitle: sh.subtitle || "",
            W,
            H,
          })
        );
      } else if (enableRig3D && story.style !== "kurzgesagt") {
        layers.push(
          ...buildMacroProp3DLayers({
            shotId: sh.id,
            propId: sh.placed_prop.prop_id,
            subtitle: sh.subtitle || "",
            colorScript: sh.color_script,
            W,
            H,
          })
        );
      } else {
        layers.push({
          id: `${sh.id}_prop_${sh.placed_prop.prop_id}`,
          symbol_instance: { symbol: sh.placed_prop.symbol },
          transform: {
            position: sh.placed_prop.position,
            scale: sh.placed_prop.scale,
            rotation: 0,
            opacity: 1,
            z: sh.placed_prop.z,
          },
        });
      }
    } else {
      const illStage =
        illustratedRegistry?.stages?.get(sh.stage_prefab.id) ||
        illustratedRegistry?.stages?.get(sh.location_id) ||
        null;
      if (illStage) {
        symbolMap.set(illStage.symbolDef.id, illStage.symbolDef);
      }
      const locSetSpec = setDressingMap?.get(sh.location_id) || null;
      const scObjForStage = (story.scenes || []).find((sc) => sc.id === sh.scene_id);
      const sceneNarrativeText = scObjForStage
        ? (scObjForStage.beats || []).map((b) => `${b.line || b.text || ""}`).join(" ")
        : "";
      const narCreatureTag = /猫头鹰|乌鸦|白鸽/.test(sceneNarrativeText)
        ? "_birds"
        : /野猪|\bboar\b/i.test(sceneNarrativeText)
          ? "_boar"
          : "";
      const useDes2DStage = !illStage && enableDesigner2D && sh.shot_type !== "infographic_chart";
      const useStage3D = !illStage && !useDes2DStage && enableRig3D && story.style !== "kurzgesagt" && sh.shot_type !== "infographic_chart";
      const stageAngleKey = sh.cinemachine?.angleKey || "wide_0";
      const csKey = sh.color_script?.id || "default";
      const effectiveStageId = illStage
        ? `${sh.stage_prefab.id}_ill25d_${csKey}`
        : useDes2DStage
          ? `${sh.location_id || sh.stage_prefab.id}${narCreatureTag}_des2d`
          : useStage3D
            ? `${sh.stage_prefab.id}_3d_${stageAngleKey}_${csKey}`
            : sh.stage_prefab.id;
      const effectiveStageLayers = illStage
        ? buildIllustrated25DStageLayers({
            stageId: effectiveStageId,
            bgSymbolId: illStage.symbolId,
            colorScript: sh.color_script,
            W,
            H,
          })
        : useDes2DStage
          ? buildDesigner2DStageLayers({
              stageId: effectiveStageId,
              stageHint: `${sh.location_traits?.hint || ""} ${sh.location_id || ""} ${sh.stage_prefab?.id || ""}`,
              setSpec: locSetSpec,
              stageLayout: sh.stage_layout,
              narrativeText: sceneNarrativeText,
              W,
              H,
              groundY: sh.stage_layout.ground_y,
            })
          : useStage3D
            ? buildProjectedStage3DLayers({
              stageId: effectiveStageId,
              biome: sh.location_traits?.biome || "",
              layout: sh.location_traits?.layout || "",
              stageHint: `${sh.location_traits?.hint || ""} ${sh.location_id || ""} ${sh.stage_prefab?.id || ""}`,
              colorScript: sh.color_script,
              cinemachine: sh.cinemachine,
              W,
              H,
              groundY: sh.stage_layout.ground_y,
            })
          : sh.stage_layout.runtimeLayers;
      const planeSpecs = getOrCompileMultiplaneStageSpecs(
        effectiveStageId,
        aspect,
        effectiveStageLayers,
        symbolMap,
        stagePlaneCache
      );
      for (const spec of planeSpecs) {
        if (spec.kind === "inline") {
          const sl = spec.layer;
          const cloned = JSON.parse(JSON.stringify(sl));
          cloned.id = `${sh.id}_${sl.id}`;
          if (sl.parent) cloned.parent = `${sh.id}_${sl.parent}`;
          applyDepthOfFieldToStageLayer(cloned, sh.shot_size);
          layers.push(cloned);
        } else {
          const instLayer = {
            id: `${sh.id}_stg_p${spec.planeIdx}`,
            ...(spec.parallax !== null ? { parallax: spec.parallax } : {}),
            symbol_instance: { symbol: spec.symbolId },
            transform: {
              position: [0, 0],
              scale: [1, 1],
              rotation: 0,
              opacity: 1,
              z: spec.minZ,
            },
          };
          applyDepthOfFieldToStageLayer(instLayer, sh.shot_size);
          layers.push(instLayer);
        }
      }
      const isExplicitSnowScene =
        locSetSpec?.weather === "snow" ||
        /winter|snow|frost|blizzard|寒冬|风雪|大雪/.test(
          `${sh.location_id || ""} ${sh.stage_prefab?.id || ""}`.toLowerCase()
        );
      const isWarmOrDawnMood = /dawn|warm|radiant|joy|sun/.test(String(sh.mood || "").toLowerCase());
      const rawStageWeather = locSetSpec?.weather || sh.stage_prefab.weather;
      const isIndoorLoc = locSetSpec?.shell
        ? ["palace_chamber", "gothic_colonnade", "royal_corridor", "timber_cottage", "attic_bedroom", "stone_dungeon", "crystal_cave", "cathedral_banquet"].includes(locSetSpec.shell)
        : sh.stage_prefab.environment === "indoor";
      const resolvedWeather =
        isIndoorLoc || (rawStageWeather === "snow" && isWarmOrDawnMood && !isExplicitSnowScene)
          ? "none"
          : rawStageWeather;
      const weatherLayer = buildWeatherLayer(sh.id, resolvedWeather, W, H, sceneElapsed);
      if (weatherLayer) layers.push(weatherLayer);
      if (sh.shot_type === "infographic_chart") {
        layers.push(...buildAnimatedInfographicLayers(sh.id, sh.chart_spec, dur, W, H));
      }
    }

    // 1B. Optional Clipped Picture-in-Picture Vision / Mirror Reflection (`pip_vision`) + Gilded Portal Mirror Frame!
    if (sh.placed_pip_vision) {
      const pv = sh.placed_pip_vision;
      const pvBase = String(pv.prefab_id || "").replace(/_supine$/, "");
      const pvIll = lookupIllustratedActor(illustratedRegistry, pv.actor_id, "default", pvBase);
      const pvDes2D = !pvIll && enableDesigner2D ? getOrBuildDesignerSuite(pv.actor_id, "default", pvBase) : null;
      const pvRig3D = !pvIll && !pvDes2D && enableRig3D ? rig3dRegistry.get(`${pv.actor_id}__default__${pvBase}`) : null;
      const frRx = 112, frRy = 142, frCy = -204;
      const fkx = r2(frRx * 0.5523), fky = r2(frRy * 0.5523);
      const outerFrameD = `M 0,${r2(frCy - frRy)} C ${fkx},${r2(frCy - frRy)} ${frRx},${r2(frCy - fky)} ${frRx},${frCy} C ${frRx},${r2(frCy + fky)} ${fkx},${r2(frCy + frRy)} 0,${r2(frCy + frRy)} C ${-fkx},${r2(frCy + frRy)} ${-frRx},${r2(frCy + fky)} ${-frRx},${frCy} C ${-frRx},${r2(frCy - fky)} ${-fkx},${r2(frCy - frRy)} 0,${r2(frCy - frRy)} Z`;
      const isFirstSpan = pv.span_first !== false;
      const isLastSpan = pv.span_last !== false;
      const buildPipSpanOpacity = (peak, tail = 0.18) => {
        const tIn = r2(Math.min(0.48, Math.max(0.06, dur * 0.24)));
        const tHold = r2(Math.max(isFirstSpan ? tIn + 0.04 : 0.04, dur - Math.min(0.36, dur * 0.24)));
        if (isFirstSpan && isLastSpan) {
          return {
            keyframes: [
              [0, 0.0],
              [tIn, peak, "ease_out"],
              ...(tHold < dur - 0.02 ? [[tHold, peak]] : []),
              [dur, tail, "ease_in_out"],
            ],
          };
        }
        if (isFirstSpan) {
          return {
            keyframes: [
              [0, 0.0],
              [tIn, peak, "ease_out"],
              [dur, peak],
            ],
          };
        }
        if (isLastSpan) {
          return {
            keyframes: [
              [0, peak],
              ...(tHold < dur - 0.02 ? [[tHold, peak]] : []),
              [dur, tail, "ease_in_out"],
            ],
          };
        }
        return peak;
      };

      layers.push(
        {
          id: `${sh.id}_pip_frame_${pv.actor_id}`,
          vector_shape: {
            d: outerFrameD,
            fill: { kind: "solid", color: [188, 146, 58, 255] },
            stroke: { color: [96, 68, 22, 255], width: 4.0, ink: false },
          },
          transform: {
            position: pv.position,
            scale: [pv.scale, pv.scale],
            rotation: 0,
            opacity: buildPipSpanOpacity(0.94, 0.18),
            z: r2(pv.z - 0.14),
          },
        },
        {
          id: `${sh.id}_pip_glass_${pv.actor_id}`,
          filters: [
            {
              kind: "glow",
              blur: 8.0,
              color: [145, 245, 238, 170],
              strength: 0.85,
            },
          ],
          vector_shape: {
            d: pv.clip_mask_d,
            fill: {
              kind: "radial_gradient",
              center: [0, -204],
              radius: 130,
              color_inner: [24, 58, 72, 210],
              color_outer: [10, 18, 32, 220],
            },
            stroke: { color: [242, 212, 128, 235], width: 2.5, ink: false },
          },
          transform: {
            position: pv.position,
            scale: [pv.scale, pv.scale],
            rotation: 0,
            opacity: buildPipSpanOpacity(0.76, 0.15),
            z: r2(pv.z - 0.08),
          },
        }
      );
      layers.push({
        id: `${sh.id}_pip_${pv.actor_id}`,
        blend_mode: "normal",
        clip_mask_d: pv.clip_mask_d,
        ...(!pvRig3D
          ? {
              filters: [
                {
                  kind: "glow",
                  blur: 8.0,
                  color: [145, 245, 238, 170],
                  strength: 0.85,
                },
              ],
            }
          : {}),
        symbol_instance: pvRig3D
          ? {
              symbol: pvRig3D.symbolId,
              rig3d_track: {
                camera: { fov: 960, orbit_yaw: 0, orbit_pitch: 0, target: [0, 90, 0] },
                light_dir: [0.0, 0.5, 0.86],
                rim_color: [165, 248, 242, 180],
                poses: [
                  {
                    t: 0,
                    easing: "ease_in_out",
                    pelvisRot: [0, -18, 0],
                    spineRot: [2, -4, 0],
                    headRot: [-2, 10, 0],
                    armL: { shoulder: [-12, 8, 15], elbow: 34 },
                    armR: { shoulder: [-14, -8, -15], elbow: 36 },
                    gaze: [4, 1.2],
                    eyeSquint: 0.24,
                    browLift: 0.16,
                    browMood: "gentle",
                  },
                  {
                    t: r2(dur * 0.48),
                    easing: "ease_in_out",
                    pelvisRot: [0, 4, 0],
                    spineRot: [4, 2, 0],
                    headRot: [3, -4, 2],
                    armL: { shoulder: [-18, 11, 13], elbow: 46 },
                    armR: { shoulder: [-20, -11, -13], elbow: 48 },
                    gaze: [-3, 1.5],
                    blink: 0.0,
                    eyeSquint: 0.28,
                    browLift: 0.22,
                    browMood: "joy",
                  },
                  {
                    t: dur,
                    easing: "ease_in_out",
                    pelvisRot: [0, 18, 0],
                    spineRot: [2, 4, 0],
                    headRot: [-1, -10, 0],
                    armL: { shoulder: [-13, 8, 15], elbow: 36 },
                    armR: { shoulder: [-15, -8, -15], elbow: 38 },
                    gaze: [-5, 1.0],
                    blink: 0.0,
                    eyeSquint: 0.26,
                    browLift: 0.18,
                    browMood: "gentle",
                  },
                ],
              },
            }
          : {
              symbol: pvIll ? pvIll.mainSymbolId : pvDes2D ? pvDes2D.upright.symbolDef.id : pv.symbol,
              slots: {
                pose: "idle",
                mouth: "X",
                eyes: "open",
                ...(pvIll ? {} : { expression: "gentle" }),
              },
            },
        transform: {
          position: pv.position,
          scale: [pv.scale, pv.scale],
          rotation: 0,
          opacity: buildPipSpanOpacity(0.88, 0.18),
          z: pv.z,
        },
      });
    }

    // 2. Sandwich Setpiece Back Layers (`z = occupant_z - 0.6`, e.g., velvet coffin base!)
    for (const sp of sh.placed_setpieces || []) {
      if ((hasIllustrated || enableDesigner2D) && /^auto_seat_/.test(sp.id)) continue;
      const illSp = illustratedRegistry?.setpieces?.get(sp.prefab_id) || illustratedRegistry?.setpieces?.get(sp.id);
      const desSp = !illSp && enableDesigner2D ? designerSetpieceRegistry.get(sp.prefab_id) : null;
      layers.push({
        id: `${sh.id}_sp_back_${sp.id}`,
        symbol_instance: { symbol: illSp ? illSp.backSymbolId : desSp ? desSp.backSymbolId : sp.back_symbol },
        transform: {
          position: sp.position,
          scale: [sp.scale, sp.scale],
          rotation: 0,
          opacity: 1,
          z: sp.back_z,
        },
      });
    }

    // 3. Actor Symbol Instances (Posture-Aware, Vitality-Aware, Audio-Sliced Visemes & Action-Reaction Coupling!)
    const actorQaMeta = [];
    const builtRigActorsForCassowary = [];
    const shotSetSpec = setDressingMap?.get(sh.location_id) || null;
    const shotPracticalLights = !sh.placed_prop
      ? resolveStagePracticalLights(shotSetSpec, sh.color_script, W, H, sh.stage_layout?.ground_y ?? 580)
      : [];
    let shotSpeakerAccentTime = null;
    if (sh.audio_ref && sh.speaker && sh.speaker !== "narrator") {
      const preSliced = sliceAudioVisemesForShot(sh.audio_ref, sh.audio_offset_in_shot ?? 0.22, dur, "X");
      shotSpeakerAccentTime = preSliced.peakSpeechLocalTime;
    }
    for (let aIdx = 0; aIdx < sh.placed_actors.length; aIdx++) {
      const pa = sh.placed_actors[aIdx];
      const actorDefForExpr = prefabRegistry.actors.get(pa.prefab_id);
      const basePrefabId = String(pa.prefab_id || "").replace(/_supine$/, "");
      const illActor = lookupIllustratedActor(illustratedRegistry, pa.actor_id, pa.form || "default", basePrefabId);
      const desSuite = !illActor && enableDesigner2D ? getOrBuildDesignerSuite(pa.actor_id, pa.form || "default", basePrefabId) : null;
      const rig3dEntry = !illActor && !desSuite && enableRig3D ? rig3dRegistry.get(`${pa.actor_id}__${pa.form || "default"}__${basePrefabId}`) : null;
      const actorLayerId = `${sh.id}_act_${pa.actor_id}`;

      const isActiveSpeaker = Boolean(sh.audio_ref && sh.speaker === pa.actor_id && !pa.mouth_locked);
      const restCode = restingMouthForMood(pa.mood, pa.vitality, pa.pose_requested, Boolean(desSuite));

      let mouthSlot = pa.mouth_locked || restCode;
      let peakSpeechLocalTime = null;
      if (isActiveSpeaker) {
        const sliced = sliceAudioVisemesForShot(sh.audio_ref, sh.audio_offset_in_shot ?? 0.22, dur, restCode);
        mouthSlot = sliced.mouthSlot;
        peakSpeechLocalTime = sliced.peakSpeechLocalTime;
      }

      const partner = sh.placed_actors.find((other) => other.actor_id !== pa.actor_id) || null;
      const visKfs = typeof mouthSlot === "object" && Array.isArray(mouthSlot.keyframes) ? mouthSlot.keyframes : null;
      const listenerAccentT = !isActiveSpeaker ? shotSpeakerAccentTime : null;
      const shotIntensityVal = Number(sh.intensity ?? 0.55);
      const perfTf = buildActorPerformanceTransform(pa, dur, {
        partner,
        visemeKeyframes: visKfs,
        speakerAccentTime: listenerAccentT,
        speakerIntensity: shotIntensityVal,
        seedIdx: sIdx + aIdx,
      });
      const { castShadowLayer, rimFilters } = buildActorLightingRig(sh.id, pa, perfTf.position, sh.color_script, {
        practicalLights: shotPracticalLights,
      });
      if (castShadowLayer) {
        layers.push(castShadowLayer);
      }

      // Holographic PiP vision sits beside the mirror dais (`-124px`), so immobile portal spirits keep 100% visibility & lip-sync!
      const actorOpacity = 1;

      let effectiveWorldBox = pa.world_box;
      if (illActor) {
        const illBuilt = buildShotIllustrated25DActorLayer({
          sh,
          pa,
          compiledActor: illActor,
          actorLayerId,
          dur,
          mouthSlot,
          eyesSlot: buildEyesSlot(pa, dur, sIdx + aIdx),
          rimFilters,
          seedIdx: sIdx + aIdx,
        });
        layers.push(illBuilt.layer);
        effectiveWorldBox = illBuilt.effectiveWorldBox;
        if (effectiveWorldBox) {
          builtRigActorsForCassowary.push({
            actor_id: pa.actor_id,
            sampleBoundsAt: () => ({
              x0: effectiveWorldBox.x0,
              y0: effectiveWorldBox.y0,
              x1: effectiveWorldBox.x1,
              y1: effectiveWorldBox.y1,
              headTopY: effectiveWorldBox.head_top_y,
            }),
          });
          const macroSize = sh.shot_size;
          const isMacroOrganShot =
            pa.actor_id === sh.primary_subject &&
            (macroSize === "ECU_EYES" ||
              macroSize === "ECU_MOUTH" ||
              macroSize === "ECU_HANDS" ||
              macroSize === "DETAIL_HANDS" ||
              macroSize === "ECU_FEET");
          if (isMacroOrganShot && sh.camera) {
            const safeCenterY = sh.safe_window
              ? (sh.safe_window.top + sh.safe_window.bottom) * 0.5
              : H * 0.48;
            const cx = W * 0.5;
            const cy = H * 0.5;
            const spanH = Math.max(40, effectiveWorldBox.y1 - effectiveWorldBox.y0);
            const targetPt =
              macroSize === "ECU_EYES"
                ? [effectiveWorldBox.mouth_center[0], r2(effectiveWorldBox.mouth_center[1] - spanH * 0.055)]
                : macroSize === "ECU_MOUTH"
                  ? effectiveWorldBox.mouth_center
                  : macroSize === "ECU_FEET"
                    ? [pa.end_pos[0], r2(effectiveWorldBox.y1 - spanH * 0.09)]
                    : [effectiveWorldBox.mouth_center[0], r2(effectiveWorldBox.y0 + spanH * 0.44)];
            const solveIllMacroCam = (zm) => {
              const maxPanX = (W * Math.max(0, zm - 1)) * 0.5 + 220;
              const maxPanY = (H * Math.max(0, zm - 1)) * 0.5 + 220;
              return [
                r2(Math.max(-maxPanX, Math.min(maxPanX, targetPt[0] - cx))),
                r2(Math.max(-maxPanY, Math.min(maxPanY, targetPt[1] - cy - (safeCenterY - cy) / Math.max(0.5, zm)))),
              ];
            };
            sh.camera = {
              ...sh.camera,
              start_pos: solveIllMacroCam(sh.camera.start_zoom || 2.6),
              end_pos: solveIllMacroCam(sh.camera.end_zoom || sh.camera.start_zoom || 2.6),
              ...(sh.camera.mid_time
                ? { mid_pos: solveIllMacroCam(sh.camera.mid_zoom || sh.camera.start_zoom || 2.6) }
                : {}),
            };
          }
        }
      } else if (desSuite) {
        const isSupine = pa.posture === "lying_supine";
        // Moving/entering actors MUST walk upright on two legs (`desSuite.upright`), never slide across the floor on bent knees!
        const isKneel = !isSupine && !pa.is_moving && (pa.posture === "kneeling" || pa.pose_requested === "kneel");
        const isSeated = !isSupine && !isKneel && !pa.is_moving && (pa.posture === "seated" || pa.pose_requested === "seated");
        const activeComp = isSupine ? desSuite.supine : isKneel ? desSuite.kneel : isSeated ? desSuite.seated : desSuite.upright;
        symbolMap.set(activeComp.symbolDef.id, activeComp.symbolDef);

        const subPlayback = activeComp.articulated
          ? buildArticulatedInstancePlayback(pa, dur, {
              isActiveSpeaker,
              speakerAccentTime: listenerAccentT,
              speakerIntensity: shotIntensityVal,
              seedIdx: sIdx + aIdx,
            })
          : {};
        const hasPoseSlot = !isSupine && !isKneel && !isSeated && desSuite.dna.archetype !== "magic_mirror";
        const desPa = {
          ...pa,
          poses_available: ["idle", "gesture", "hold_light", "walk_a", "walk_b"],
        };
        const cogBlinkAt = isActiveSpeaker
          ? (peakSpeechLocalTime ? Math.max(0.15, peakSpeechLocalTime - 0.14) : null)
          : listenerAccentT
            ? listenerAccentT + 0.10
            : null;
        const slotsObj = isSupine
          ? {}
          : {
              ...(hasPoseSlot ? { pose: buildPoseKeyframes(desPa, dur) } : {}),
              mouth: mouthSlot,
              eyes: buildEyesSlot(pa, dur, sIdx + aIdx, cogBlinkAt),
              expression: buildExpressionSlot(pa, dur, true, listenerAccentT),
            };

        // Omit muddy pale `drop_shadow` (`rimFilters`) on crisp Designer2D pure-vector characters to eliminate sticker halo edges,
        // while applying true optical Over-The-Shoulder (`OTS`) shallow-DOF rack-focus blur onto the foreground listener's shoulder!
        const otsShoulderDof =
          sh.shot_size === "OTS" && (pa.is_ots_foreground || (sh.ots_foreground_id && pa.actor_id === sh.ots_foreground_id))
            ? [{ kind: "blur", radius: 1.5 }]
            : null;
        layers.push({
          id: actorLayerId,
          ...(otsShoulderDof ? { filters: otsShoulderDof } : {}),
          symbol_instance: {
            symbol: activeComp.symbolDef.id,
            ...subPlayback,
            ...(Object.keys(slotsObj).length > 0 ? { slots: slotsObj } : {}),
          },
          transform: {
            position: perfTf.position,
            scale: perfTf.scale,
            rotation: perfTf.rotation,
            opacity: actorOpacity,
            z: pa.z,
          },
        });

        // Attach authentic multi-layer pure-vector `held_item` prop directly to hand grip socket!
        const heldLayers = buildDesignerHeldPropLayers(
          sh.id,
          pa,
          actorLayerId,
          activeComp.bounds.handGripLocal,
          symbolMap,
          activeComp.bounds.idleHandLocal
        );
        if (heldLayers.length > 0) {
          layers.push(...heldLayers);
        }

        // Exact Posture-Aware World Bounds, Cassowary Anti-Decapitation & Macro Organ Socket Aiming!
        const b = activeComp.bounds;
        const absScale = Math.abs(pa.scale || 1);
        const dirSgn = pa.facing === "left" ? -1 : 1;
        const halfW = r2(b.width * 0.5 * absScale);
        const headTopY = r2(pa.end_pos[1] + b.headTopLocalY * absScale);
        const eyeWorld = [
          r2(pa.end_pos[0] + b.eyeLocal[0] * absScale * dirSgn),
          r2(pa.end_pos[1] + b.eyeLocal[1] * absScale),
        ];
        const mouthWorld = [
          r2(pa.end_pos[0] + b.mouthLocal[0] * absScale * dirSgn),
          r2(pa.end_pos[1] + b.mouthLocal[1] * absScale),
        ];
        const handWorld = [
          r2(pa.end_pos[0] + b.handGripLocal[0] * absScale * dirSgn),
          r2(pa.end_pos[1] + b.handGripLocal[1] * absScale),
        ];
        const feetWorld = [r2(pa.end_pos[0]), r2(pa.end_pos[1] - 12 * absScale)];

        effectiveWorldBox = {
          ...(pa.world_box || {}),
          x0: r2(pa.end_pos[0] - halfW),
          x1: r2(pa.end_pos[0] + halfW),
          y0: headTopY,
          y1: r2(pa.end_pos[1]),
          focus_x: r2(pa.end_pos[0]),
          head_top_y: headTopY,
          chest_y: r2(pa.end_pos[1] - b.height * 0.62 * absScale),
          feet_y: r2(pa.end_pos[1]),
          mouth_center: mouthWorld,
        };
        builtRigActorsForCassowary.push({
          actor_id: pa.actor_id,
          sampleBoundsAt: (lt) => {
            const wp =
              pa.is_moving && pa.move_dur > 0.12
                ? (() => {
                    const u = Math.max(0, Math.min(1, lt / pa.move_dur));
                    const eu = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
                    return [
                      pa.start_pos[0] + (pa.end_pos[0] - pa.start_pos[0]) * eu,
                      pa.start_pos[1] + (pa.end_pos[1] - pa.start_pos[1]) * eu,
                    ];
                  })()
                : pa.end_pos;
            const hy = r2(wp[1] + b.headTopLocalY * absScale);
            return {
              x0: r2(wp[0] - halfW),
              y0: hy,
              x1: r2(wp[0] + halfW),
              y1: r2(wp[1]),
              headTopY: hy,
            };
          },
        });

        const macroSize = sh.shot_size;
        const isMacroOrganShot =
          pa.actor_id === sh.primary_subject &&
          (macroSize === "ECU_EYES" ||
            macroSize === "ECU_MOUTH" ||
            macroSize === "ECU_HANDS" ||
            macroSize === "DETAIL_HANDS" ||
            macroSize === "ECU_FEET");
        if (isMacroOrganShot && sh.camera) {
          const safeCenterY = sh.safe_window
            ? (sh.safe_window.top + sh.safe_window.bottom) * 0.5
            : H * 0.48;
          const cx = W * 0.5;
          const cy = H * 0.5;
          const targetPt =
            macroSize === "ECU_EYES"
              ? eyeWorld
              : macroSize === "ECU_MOUTH"
                ? mouthWorld
                : macroSize === "ECU_FEET"
                  ? feetWorld
                  : handWorld;
          const solveDesMacroCam = (zm) => {
            const maxPanX = (W * Math.max(0, zm - 1)) * 0.5 + 220;
            const maxPanY = (H * Math.max(0, zm - 1)) * 0.5 + 220;
            return [
              r2(Math.max(-maxPanX, Math.min(maxPanX, targetPt[0] - cx))),
              r2(Math.max(-maxPanY, Math.min(maxPanY, targetPt[1] - cy - (safeCenterY - cy) / Math.max(0.5, zm)))),
            ];
          };
          sh.camera = {
            ...sh.camera,
            start_pos: solveDesMacroCam(sh.camera.start_zoom || 3.2),
            end_pos: solveDesMacroCam(sh.camera.end_zoom || sh.camera.start_zoom || 3.2),
            ...(sh.camera.mid_time
              ? { mid_pos: solveDesMacroCam(sh.camera.mid_zoom || sh.camera.start_zoom || 3.2) }
              : {}),
          };
        }
      } else if (rig3dEntry) {
        const baseActorDef = prefabRegistry.actors.get(basePrefabId) || actorDefForExpr;
        const rawH = Math.abs(baseActorDef?.bounds?.head_top_y || baseActorDef?.bounds?.height || 245);
        const prefabHeight = rig3dEntry.spec.archetype === "dwarf" ? Math.min(rawH, 174) : rawH;
        const sp = rig3dEntry.spec;
        const rigNativeH = sp.hipY + sp.spineLen + sp.neckLen + sp.headRy * 1.75;
        const baseScale = Array.isArray(perfTf.scale) ? Math.abs(perfTf.scale[1]) : Math.abs(pa.scale || 1);
        const calScale = baseScale * (prefabHeight / Math.max(120, rigNativeH));
        if (pa.posture !== "lying_supine" && pa.world_box) {
          const isSeated = pa.posture === "seated" || pa.pose_requested === "seated";
          const isKneel = !isSeated && (pa.posture === "kneeling" || pa.pose_requested === "kneel" || pa.pose_requested === "weep");
          const postureDrop = isSeated ? sp.thighLen * 0.62 : isKneel ? sp.thighLen * 0.42 : 0;
          const mouthLocalY = -(sp.hipY - postureDrop + sp.spineLen + sp.neckLen + sp.headRy * 0.36) * calScale;
          const headTopLocalY = -(rigNativeH - postureDrop) * calScale;
          const faceSgn = pa.facing === "left" ? -1 : 1;
          const mouthLocalX = faceSgn * sp.headRz * 0.42 * calScale;
          effectiveWorldBox = {
            ...pa.world_box,
            head_top_y: r2(pa.end_pos[1] + headTopLocalY),
            y0: r2(pa.end_pos[1] + headTopLocalY),
            mouth_center: [r2(pa.end_pos[0] + mouthLocalX), r2(pa.end_pos[1] + mouthLocalY)],
          };
        }
        // Clean world locomotion only (no redundant 2D syllable-hop keyframes on top of 3D skeletal breathing!)
        const cleanWorldPos = pa.is_moving && pa.move_dur > 0.12
          ? {
              keyframes: [
                [0, pa.start_pos, "ease_in_out"],
                [r2(pa.move_dur), pa.end_pos, "ease_in_out"],
              ],
            }
          : pa.end_pos;
        const builtRigLayer = buildShotRig3DActorLayer({
          sh,
          pa: { ...pa, prefab_height: prefabHeight },
          actorLayerId,
          symbolId: rig3dEntry.symbolId,
          spec: rig3dEntry.spec,
          dur,
          perfPosition: cleanWorldPos,
          actorScale: Array.isArray(perfTf.scale) ? perfTf.scale[1] : (pa.scale || 1),
          actorOpacity,
          rimFilters,
          isActiveSpeaker,
          visemeKeyframes: visKfs,
          seedIdx: sIdx + aIdx,
        });
        layers.push(builtRigLayer);
        const rigHeldLayers = buildHeldPropHandLayers(sh.id, pa, actorLayerId, actorDefForExpr);
        if (rigHeldLayers.length > 0) {
          layers.push(...rigHeldLayers);
        }

        // Engine-Evaluated 3D Socket World Sync & Cinemachine Macro-Socket Aiming:
        // Recenter `ECU_EYES`, `ECU_MOUTH`, `ECU_HANDS`, `DETAIL_HANDS`, and `ECU_FEET` directly onto the
        // exact evaluated 3D organ coordinate so macro inserts NEVER miss standing/kneeling/supine actors!
        const rigTrack = builtRigLayer.symbol_instance?.rig3d_track;
        const rigSc = builtRigLayer.transform?.scale || [calScale, calScale];
        const sampleActorWorldPosAt = (lt) => {
          if (!(pa.is_moving && pa.move_dur > 0.12)) return pa.end_pos;
          const u = Math.max(0, Math.min(1, lt / pa.move_dur));
          const eu = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
          return [
            pa.start_pos[0] + (pa.end_pos[0] - pa.start_pos[0]) * eu,
            pa.start_pos[1] + (pa.end_pos[1] - pa.start_pos[1]) * eu,
          ];
        };
        if (rigTrack) {
          builtRigActorsForCassowary.push({
            actor_id: pa.actor_id,
            rig3dDef: rig3dEntry.symbolDef.rig3d,
            rigTrack,
            rigScale: rigSc,
            sampleWorldPos: sampleActorWorldPosAt,
          });
          const midEval = evaluateRig3DTrackAt(rig3dEntry.symbolDef.rig3d, rigTrack, dur * 0.5);
          const midWp = sampleActorWorldPosAt(dur * 0.5);
          const exactMidBounds = evaluateExactRig3DWorldBoundsAt(
            rig3dEntry.symbolDef.rig3d,
            rigTrack,
            midWp,
            rigSc,
            dur * 0.5
          );
          if (exactMidBounds && effectiveWorldBox) {
            effectiveWorldBox = {
              ...effectiveWorldBox,
              x0: exactMidBounds.x0,
              x1: exactMidBounds.x1,
              y0: exactMidBounds.y0,
              y1: exactMidBounds.y1,
              head_top_y: exactMidBounds.headTopY,
              feet_y: exactMidBounds.y1,
            };
          }
          if (midEval?.sockets?.mouth && effectiveWorldBox) {
            effectiveWorldBox = {
              ...effectiveWorldBox,
              mouth_center: [
                r2(midWp[0] + midEval.sockets.mouth.x * rigSc[0]),
                r2(midWp[1] + midEval.sockets.mouth.y * rigSc[1]),
              ],
            };
          }
          const macroSize = sh.shot_size;
          const isMacroOrganShot =
            pa.actor_id === sh.primary_subject &&
            (macroSize === "ECU_EYES" ||
              macroSize === "ECU_MOUTH" ||
              macroSize === "ECU_HANDS" ||
              macroSize === "DETAIL_HANDS" ||
              macroSize === "ECU_FEET");
          if (isMacroOrganShot && sh.camera) {
            const safeCenterY = sh.safe_window
              ? (sh.safe_window.top + sh.safe_window.bottom) * 0.5
              : H * 0.48;
            const cx = W * 0.5;
            const cy = H * 0.5;
            const pickSocketAt = (lt) => {
              const ev = evaluateRig3DTrackAt(rig3dEntry.symbolDef.rig3d, rigTrack, lt);
              const sks = ev?.sockets || {};
              let sk = sks.head;
              if (macroSize === "ECU_EYES") sk = sks.eyes || sks.head;
              else if (macroSize === "ECU_MOUTH") sk = sks.mouth || sks.head;
              else if (macroSize === "ECU_FEET") sk = sks.feet || sks.torso;
              else if (macroSize === "ECU_HANDS" || macroSize === "DETAIL_HANDS") {
                if (pa.held_item && sks.hand_r) sk = sks.hand_r;
                else if (sks.hand_l && sks.hand_r) {
                  // Frame whichever hand is raised higher in the expressive gesture!
                  sk = sks.hand_l.y <= sks.hand_r.y ? sks.hand_l : sks.hand_r;
                } else {
                  sk = sks.hand_r || sks.hand_l || sks.torso;
                }
              }
              const wp = sampleActorWorldPosAt(lt);
              return sk
                ? [wp[0] + sk.x * rigSc[0], wp[1] + sk.y * rigSc[1]]
                : [wp[0], wp[1] - 120 * rigSc[1]];
            };
            const solveMacroCam = (lt, zm) => {
              const [fx, fy] = pickSocketAt(lt);
              const maxPanX = (W * Math.max(0, zm - 1)) * 0.5 + 220;
              const maxPanY = (H * Math.max(0, zm - 1)) * 0.5 + 220;
              return [
                r2(Math.max(-maxPanX, Math.min(maxPanX, fx - cx))),
                r2(Math.max(-maxPanY, Math.min(maxPanY, fy - cy - (safeCenterY - cy) / Math.max(0.5, zm)))),
              ];
            };
            sh.camera = {
              ...sh.camera,
              start_pos: solveMacroCam(Math.min(0.08, dur * 0.2), sh.camera.start_zoom || 3.2),
              end_pos: solveMacroCam(Math.max(0, dur - 0.06), sh.camera.end_zoom || sh.camera.start_zoom || 3.2),
              ...(sh.camera.mid_time
                ? { mid_pos: solveMacroCam(sh.camera.mid_time, sh.camera.mid_zoom || sh.camera.start_zoom || 3.2) }
                : {}),
            };
          }
        }
      } else {
        const hasFuryExpr = Boolean(
          actorDefForExpr?.symbol?.layers?.some((l) => l.slot === "expression" && l.slot_variant === "fury")
        );
        const subPlayback = actorDefForExpr?.articulated
          ? buildArticulatedInstancePlayback(pa, dur, { isActiveSpeaker, seedIdx: sIdx + aIdx })
          : {};
        // Omit muddy pale `drop_shadow` (`rimFilters`) on crisp Designer2D pure-vector characters to eliminate sticker halo edges,
        // while applying true optical Over-The-Shoulder (`OTS`) shallow-DOF rack-focus blur onto the foreground listener's shoulder!
        const otsShoulderDof =
          sh.shot_size === "OTS" && (pa.is_ots_foreground || (sh.ots_foreground_id && pa.actor_id === sh.ots_foreground_id))
            ? [{ kind: "blur", radius: 1.5 }]
            : null;
        layers.push({
          id: actorLayerId,
          ...(otsShoulderDof ? { filters: otsShoulderDof } : {}),
          symbol_instance: {
            symbol: pa.symbol,
            ...subPlayback,
            slots: {
              pose: buildPoseKeyframes(pa, dur),
              mouth: mouthSlot,
              eyes: buildEyesSlot(pa, dur, sIdx + aIdx),
              expression: mapMoodToExpression(pa.mood, hasFuryExpr),
            },
          },
          transform: {
            position: perfTf.position,
            scale: perfTf.scale,
            rotation: perfTf.rotation,
            opacity: actorOpacity,
            z: pa.z,
          },
        });
        const heldLayers = buildHeldPropHandLayers(sh.id, pa, actorLayerId, actorDefForExpr);
        if (heldLayers.length > 0) {
          layers.push(...heldLayers);
        }
      }

      actorQaMeta.push({
        actor_id: pa.actor_id,
        form: pa.form,
        prefab_id: pa.prefab_id,
        vitality: pa.vitality,
        posture: pa.posture,
        pose_requested: pa.pose_requested || null,
        held_item: pa.held_item || null,
        mounted_on: pa.mounted_on,
        eyes_locked: pa.eyes_locked,
        locomotion: pa.locomotion,
        facing: pa.facing,
        explicit_facing: pa.explicit_facing || null,
        z: pa.z,
        scale: pa.scale,
        is_speaking: Boolean(peakSpeechLocalTime !== null),
        peak_speech_local_time: peakSpeechLocalTime,
        is_moving: pa.is_moving,
        move_dur: pa.move_dur,
        start_pos: pa.start_pos,
        end_pos: pa.end_pos,
        world_box: effectiveWorldBox,
      });
    }

    // 3D Post-Evaluation Exact-Path-AABB Cassowary Camera Constraint Solver (`kiwi.js`):
    // Guarantees zero crown/hat/head decapitation against the letterbox across primary subjects AND co-stars!
    refineShotCameraWithCassowary({
      sh,
      builtRigActors: builtRigActorsForCassowary,
      W,
      H,
    });

    // 4. Sandwich Setpiece Front Layers (`z = occupant_z + 0.6`, e.g., translucent Crystal Coffin glass lid OVER Snow White!)
    for (const sp of sh.placed_setpieces || []) {
      if ((hasIllustrated || enableDesigner2D) && /^auto_seat_/.test(sp.id)) continue;
      const illSp = illustratedRegistry?.setpieces?.get(sp.prefab_id) || illustratedRegistry?.setpieces?.get(sp.id);
      const desSp = !illSp && enableDesigner2D ? designerSetpieceRegistry.get(sp.prefab_id) : null;
      const frontSym = illSp ? illSp.frontSymbolId : desSp ? desSp.frontSymbolId : sp.front_symbol;
      if (frontSym) {
        layers.push({
          id: `${sh.id}_sp_front_${sp.id}`,
          symbol_instance: { symbol: frontSym },
          transform: {
            position: sp.position,
            scale: [sp.scale, sp.scale],
            rotation: 0,
            opacity: 1,
            z: sp.front_z,
          },
        });
      }
    }

    // 4B. Event-Driven Pure-Vector VFX, Contact Interactive Secondary VFX, Practical Volumetric Shafts & Color-Script Lighting!
    if (sh.vfx) {
      layers.push(...buildShotVfxLayers(sh, W, H, sIdx + 1));
    }
    if (!sh.placed_prop && sh.shot_type !== "infographic_chart") {
      layers.push(
        ...buildContactInteractiveVfxLayers(sh, W, H, {
          setSpec: shotSetSpec,
          seedNum: sIdx + 1,
        })
      );
      if (sh.color_script) {
        layers.push(
          ...buildPracticalVolumetricLightLayers(sh.id, shotSetSpec, sh.color_script, W, H, {
            shotDuration: dur,
            groundY: sh.stage_layout?.ground_y ?? 580,
            shotSize: sh.shot_size,
            seedIdx: sIdx + 1,
          })
        );
        layers.push(...buildEnvironmentalLightingLayers(sh.id, sh.color_script, W, H));
      }
    }

    // 5. Screen-Space Letterbox (subtitles are emitted onto the global OTIO `vfDoc.tracks` Subtitle Track so sub-second cuts never flicker!)
    const subtitleCues = sliceShotSubtitleCues(sh.subtitle, dur, isPortrait ? 28 : 38);
    layers.push(...buildOverlayAndSubtitleLayers(sh, W, H, [], letterboxSymId));

    // 6. Audio Track Registration (registered ONLY on the first shot of a multi-shot L-cut, honoring Walter Murch J-Cut lead-in!) + SRT Entry
    if (sh.audio_start_track && sh.audio_start_track.fileName) {
      audioTracks.push({
        id: `vo_${sh.id}_${sh.beat_id}`,
        kind: "voice",
        source: `${audioRelPrefix}/${sh.audio_start_track.fileName}`,
        start: r2(Math.max(0.15, shotStart + (sh.audio_preroll ?? 0.22))),
        ...(sh.audio_start_track.duration ? { duration: r2(sh.audio_start_track.duration) } : {}),
        ...(sh.speaker ? { speaker: sh.speaker } : {}),
        volume: 1.0,
      });
    }
    for (const cue of subtitleCues) {
      srtEntries.push({
        start: r2(shotStart + cue.from + 0.05),
        end: r2(shotStart + cue.to - 0.05),
        text: cue.text,
      });
    }

    const camEase = sh.camera.easing || "ease_out";
    const twoPointEase = camEase === "linear" ? "linear" : "ease_out";
    const isDampedSpring = camEase === "damped_spring";
    const isHandheldBreath = camEase === "handheld_breath";
    const hasRoll =
      isDampedSpring ||
      isHandheldBreath ||
      Math.abs(sh.camera.start_roll || 0) > 1e-3 ||
      Math.abs(sh.camera.end_roll || 0) > 1e-3;
    const isStaticPos =
      !isDampedSpring &&
      !isHandheldBreath &&
      !sh.camera.mid_time &&
      Math.abs(sh.camera.start_pos[0] - sh.camera.end_pos[0]) < 0.05 &&
      Math.abs(sh.camera.start_pos[1] - sh.camera.end_pos[1]) < 0.05;
    const isStaticZoom =
      !sh.camera.mid_time &&
      Math.abs(sh.camera.start_zoom - sh.camera.end_zoom) < 0.002;

    let camPosOut;
    if (isDampedSpring && dur >= 0.75) {
      // Damped Spring Physical Impulse Curve: sharp initial jolt + exponential decay back to steady target!
      const p0 = sh.camera.start_pos;
      const p1 = sh.camera.end_pos;
      const lerpP = (u, dxJolt, dyJolt) => [
        r2(p0[0] + (p1[0] - p0[0]) * u + dxJolt),
        r2(p0[1] + (p1[1] - p0[1]) * u + dyJolt),
      ];
      const t1 = r2(Math.min(0.09, dur * 0.12));
      const t2 = r2(Math.min(0.21, dur * 0.28));
      const t3 = r2(Math.min(0.36, dur * 0.48));
      const t4 = r2(Math.min(0.56, dur * 0.72));
      camPosOut = {
        keyframes: [
          [0, p0],
          [t1, lerpP(t1 / dur, -6.5, 9.5), "ease_out"],
          [t2, lerpP(t2 / dur, 4.2, -5.2), "ease_in_out"],
          [t3, lerpP(t3 / dur, -1.8, 2.2), "ease_in_out"],
          [t4, lerpP(t4 / dur, 0.5, -0.6), "ease_out"],
          [dur, p1, "linear"],
        ],
      };
    } else if (isHandheldBreath && dur >= 0.9) {
      // Organic Handheld Breathing Drift: gentle low-frequency sinusoidal sway (±3.2px)
      const p0 = sh.camera.start_pos;
      const p1 = sh.camera.end_pos;
      const lp = (u, ox, oy) => [r2(p0[0] + (p1[0] - p0[0]) * u + ox), r2(p0[1] + (p1[1] - p0[1]) * u + oy)];
      camPosOut = {
        keyframes: [
          [0, p0],
          [r2(dur * 0.28), lp(0.28, 3.0, -2.2), "ease_in_out"],
          [r2(dur * 0.62), lp(0.62, -2.6, 1.8), "ease_in_out"],
          [dur, p1, "ease_in_out"],
        ],
      };
    } else {
      camPosOut = isStaticPos
        ? sh.camera.start_pos
        : {
            keyframes: sh.camera.mid_time
              ? [
                  [0, sh.camera.start_pos],
                  [sh.camera.mid_time, sh.camera.mid_pos, "ease_out"],
                  [dur, sh.camera.end_pos, twoPointEase],
                ]
              : [
                  [0, sh.camera.start_pos],
                  [dur, sh.camera.end_pos, twoPointEase],
                ],
          };
    }

    const camZoomOut = isStaticZoom
      ? sh.camera.start_zoom
      : {
          keyframes: sh.camera.mid_time
            ? [
                [0, sh.camera.start_zoom],
                [sh.camera.mid_time, sh.camera.mid_zoom, "ease_out"],
                [dur, sh.camera.end_zoom, twoPointEase],
              ]
            : [
                [0, sh.camera.start_zoom],
                [dur, sh.camera.end_zoom, twoPointEase],
              ],
        };

    let camRollOut = null;
    if (isDampedSpring && dur >= 0.75) {
      const peakR = sh.camera_rig === "STUMBLE_JOLT" ? 3.4 : 2.3;
      camRollOut = {
        keyframes: [
          [0, 0],
          [r2(Math.min(0.09, dur * 0.12)), peakR, "ease_out"],
          [r2(Math.min(0.21, dur * 0.28)), r2(-peakR * 0.56), "ease_in_out"],
          [r2(Math.min(0.36, dur * 0.48)), r2(peakR * 0.24), "ease_in_out"],
          [r2(Math.min(0.56, dur * 0.72)), 0, "ease_out"],
          [dur, 0],
        ],
      };
    } else if (isHandheldBreath && dur >= 0.9) {
      camRollOut = {
        keyframes: [
          [0, -0.4],
          [r2(dur * 0.35), 0.45, "ease_in_out"],
          [r2(dur * 0.72), -0.3, "ease_in_out"],
          [dur, 0.2, "ease_in_out"],
        ],
      };
    } else if (hasRoll) {
      camRollOut = {
        keyframes: [
          [0, sh.camera.start_roll || 0],
          [dur, sh.camera.end_roll || 0, twoPointEase],
        ],
      };
    }
    const hasTransIn = Boolean(sh.transition && sh.transition.kind !== "cut");
    const safeTransIn = hasTransIn
      ? {
          ...sh.transition,
          duration: r2(Math.min(sh.transition.duration || 0.45, Math.max(0.10, dur * 0.44))),
        }
      : null;
    if (safeTransIn && compiledShots.length > 0) {
      const prevCompiled = compiledShots[compiledShots.length - 1];
      if (!prevCompiled.transition_out) {
        const prevRem = Math.max(0.12, prevCompiled.duration - (prevCompiled.transition_in?.duration || 0));
        const outDur = r2(Math.min(0.45, safeTransIn.duration, prevRem * 0.46));
        prevCompiled.transition_out = { kind: safeTransIn.kind, duration: outDur };
      }
    }
    compiledShots.push({
      id: sh.id,
      start: shotStart,
      duration: dur,
      background: sh.stage_prefab.background || [12, 16, 36, 255],
      ...(safeTransIn ? { transition_in: safeTransIn } : {}),
      ...(sh.post_process ? { post_process: sh.post_process } : {}),
      ...(sh.camera_shake ? { camera_shake: sh.camera_shake } : {}),
      camera: {
        position: camPosOut,
        zoom: camZoomOut,
        ...(camRollOut ? { roll: camRollOut } : {}),
      },
      layers,
    });

    qaManifestShots.push({
      shot_id: sh.id,
      scene_id: sh.scene_id,
      location_id: sh.location_id || null,
      editorial_cut: sh.editorial_cut || null,
      shot_type: sh.shot_type,
      shot_size: sh.shot_size,
      camera_angle: sh.camera_angle || null,
      camera_rig: sh.camera_rig,
      primary_subject: sh.primary_subject,
      global_start: shotStart,
      duration: dur,
      ground_y: sh.stage_layout.ground_y,
      safe_window: sh.safe_window,
      camera: sh.camera,
      setpieces: (sh.placed_setpieces || []).map((s) => ({
        id: s.id,
        prefab_id: s.prefab_id,
        required_posture: s.required_posture,
      })),
      actors: actorQaMeta,
    });

    if (dagStore && shotDagHash) {
      const stageSymbols = [];
      const seenStg = new Set();
      for (const l of layers) {
        const sid = l.symbol_instance?.symbol;
        if (sid && (sid.startsWith("sym_stg_") || sid.startsWith("sym_ill25d_bg_")) && !seenStg.has(sid) && symbolMap.has(sid)) {
          seenStg.add(sid);
          stageSymbols.push(symbolMap.get(sid));
          const stgSym = symbolMap.get(sid);
          for (const cl of stgSym?.layers || []) {
            const csid = cl.symbol_instance?.symbol;
            if (csid && !seenStg.has(csid) && symbolMap.has(csid)) {
              seenStg.add(csid);
              stageSymbols.push(symbolMap.get(csid));
            }
          }
        }
      }
      dagStore.set(shotDagHash, {
        shotStart,
        compiledShot: compiledShots[compiledShots.length - 1],
        audioTracks: audioTracks.slice(audioStartIdx),
        srtEntries: srtEntries.slice(srtStartIdx),
        qaManifestShot: qaManifestShots[qaManifestShots.length - 1],
        stageSymbols,
      });
    }

    tCursor = r2(tCursor + dur);
  }
  if (dagStore) {
    dagStore.save();
  }

  const endCard = buildBookendCard("S99_END", tCursor, "剧 终 · FIN", "POWERED BY VECTORFILM PURE-VECTOR ENGINE", story.style, W, H, true);
  if (compiledShots.length > 0 && !compiledShots[compiledShots.length - 1].transition_out) {
    const lastCompiled = compiledShots[compiledShots.length - 1];
    const lastRem = Math.max(0.12, lastCompiled.duration - (lastCompiled.transition_in?.duration || 0));
    lastCompiled.transition_out = { kind: "fade", duration: r2(Math.min(0.50, lastRem * 0.46)) };
  }
  compiledShots.push(endCard);
  // Add +0.02s float32 safety headroom so `start_f32 + duration_f32 <= project.duration_f32` always holds!
  const totalDuration = r2(tCursor + endCard.duration + 0.02);

  if (Array.isArray(sfxTracks) && sfxTracks.length > 0) {
    audioTracks.push(...sfxTracks);
  }
  if (bgmRelPath) {
    audioTracks.unshift({
      id: "bgm_score",
      kind: "bgm",
      source: bgmRelPath,
      start: 0,
      volume: 0.22,
    });
  }

  const assetEntries = [];
  const seenAssetSources = new Set();
  for (const tr of audioTracks) {
    if (tr.source && !seenAssetSources.has(tr.source)) {
      seenAssetSources.add(tr.source);
      assetEntries.push({ id: `asset_${tr.id}`, kind: "audio", source: tr.source });
    }
  }
  const projectSlug = isPortrait ? `${story.id}-9x16` : story.id;
  const prunedSymbols = treeShakeUnusedSymbolSlots(symbolMap, compiledShots);

  // Merge consecutive identical OR ultra-short sub-second micro-cut subtitle fragments (`< 1.25s`, `gap <= 0.28s`)
  // into readable Pixar OpenTimelineIO (`OTIO`) `TimelineClip` spans on `vfDoc.tracks` (`cps <= 8.5`)!
  const mergedSubSpans = [];
  for (const entry of srtEntries) {
    const cleanText = String(entry.text || "").trim();
    if (!cleanText || entry.end <= entry.start + 0.04) continue;
    const prev = mergedSubSpans[mergedSubSpans.length - 1];
    const gap = prev ? entry.start - prev.end : Infinity;
    const prevDur = prev ? prev.end - prev.start : 0;
    const curDur = entry.end - entry.start;
    if (prev && prev.text === cleanText && gap <= 0.28) {
      prev.end = r2(Math.max(prev.end, entry.end));
    } else if (
      prev &&
      gap <= 0.26 &&
      (prevDur < 1.25 || curDur < 1.25) &&
      prev.text.length + cleanText.length <= 36 &&
      // Never merge into an unreadable flash: combined text must stay <= 9.5 chars/sec
      (prev.text.length + cleanText.length) / Math.max(0.1, Math.max(prev.end, entry.end) - prev.start) <= 9.5
    ) {
      const sep = /[，。；！？、：…—]$/.test(prev.text) ? "" : "，";
      prev.text = `${prev.text}${sep}${cleanText}`;
      prev.end = r2(Math.max(prev.end, entry.end));
    } else {
      mergedSubSpans.push({ start: r2(entry.start), end: r2(entry.end), text: cleanText });
    }
  }

  const hasFilmLetterbox = !isPortrait && story.style === "storybook";
  const maxSubLineChars = isPortrait ? 16 : 22;
  const otioSubtitleClips = mergedSubSpans.map((sp, idx) => {
    const clipId = `otio_sub_clip_${String(idx + 1).padStart(3, "0")}`;
    const clipDur = r2(Math.max(0.12, sp.end - sp.start));
    const subText = wrapSubtitleLines(sp.text, maxSubLineChars);
    const fadeSec = r2(Math.min(0.10, clipDur * 0.22));
    const opAnim =
      clipDur > 0.28
        ? {
            keyframes: [
              [0, 0.0],
              [fadeSec, 1.0, "ease_out"],
              [r2(clipDur - fadeSec), 1.0],
              [clipDur, 0.0, "ease_in"],
            ],
          }
        : 1.0;

    let clipLayers;
    if (hasFilmLetterbox) {
      const subY = subText.includes("\n") ? H - 56 : H - 42;
      clipLayers = [
        {
          id: `${clipId}_text`,
          screen_space: true,
          anchor: "center",
          text: {
            content: subText,
            font_size: 18,
            max_width: W - 200,
            line_height: 1.22,
            color: [252, 248, 240, 255],
            stroke_color: [6, 8, 16, 230],
            stroke_width: 2.5,
            align: "center",
          },
          transform: { position: [W * 0.5, subY], scale: [1, 1], rotation: 0, opacity: opAnim, z: 95 },
        },
      ];
    } else {
      const boxW = isPortrait ? W - 76 : Math.min(880, W - 220);
      const boxH = subText.includes("\n") ? (isPortrait ? 96 : 74) : (isPortrait ? 68 : 54);
      const x0 = r2((W - boxW) * 0.5);
      const y0 = isPortrait ? H - 195 : H - boxH - 28;
      const x1 = r2(x0 + boxW);
      const y1 = r2(y0 + boxH);
      clipLayers = [
        {
          id: `${clipId}_bg`,
          screen_space: true,
          vector_shape: {
            d: `M ${x0},${y0} L ${x1},${y0} L ${x1},${y1} L ${x0},${y1} Z`,
            fill: { kind: "solid", color: [8, 12, 28, 198] },
            stroke: { color: [120, 220, 255, 72], width: 1.5, ink: false },
          },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: opAnim, z: 92 },
        },
        {
          id: `${clipId}_text`,
          screen_space: true,
          anchor: "center",
          text: {
            content: subText,
            font_size: isPortrait ? 22 : 20,
            max_width: boxW - 36,
            line_height: 1.26,
            color: [255, 253, 248, 255],
            stroke_color: [6, 10, 22, 225],
            stroke_width: 2.5,
            align: "center",
          },
          transform: { position: [W * 0.5, r2((y0 + y1) * 0.5 - 6)], scale: [1, 1], rotation: 0, opacity: opAnim, z: 95 },
        },
      ];
    }

    return {
      id: clipId,
      start: sp.start,
      duration: clipDur,
      layers: clipLayers,
    };
  });

  const vfDoc = {
    schema: "vectorfilm.scene/v0",
    project: projectSlug,
    duration: totalDuration,
    canvas: {
      width: W,
      height: H,
      background: [10, 14, 30, 255],
    },
    assets: assetEntries,
    audio: audioTracks,
    symbols: prunedSymbols,
    ...(otioSubtitleClips.length > 0
      ? {
          tracks: [
            {
              id: "otio_track_subtitle",
              kind: "subtitle",
              clips: otioSubtitleClips,
            },
          ],
        }
      : {}),
    shots: compiledShots,
  };

  const strictCheck = validateVfSceneSchemaStrict(vfDoc);
  if (!strictCheck.ok) {
    throw new Error(
      `VF02 Strict Schema Guard FAILED (${strictCheck.errors.length} issue(s)):\n  - ${strictCheck.errors.slice(0, 10).join("\n  - ")}`
    );
  }

  const outJsonPath = path.join(outDir, `${projectSlug}.json`);
  fs.writeFileSync(outJsonPath, JSON.stringify(vfDoc), "utf8");

  const srtText = mergedSubSpans
    .map((e, i) => `${i + 1}\n${formatSrtTimestamp(e.start)} --> ${formatSrtTimestamp(e.end)}\n${e.text}\n`)
    .join("\n");
  fs.writeFileSync(path.join(outDir, `${projectSlug}.srt`), srtText, "utf8");

  const engineValidation = validateVfScene(outJsonPath);

  // Render Theatrical Cover Poster (prefer clean awake 2-actor shot or static hero shot)
  const heroCandidate =
    qaManifestShots.find((s) => s.actors.length >= 2 && s.actors.every((a) => a.vitality === "awake") && ["ELS", "WS", "TWO_SHOT"].includes(s.shot_size)) ||
    qaManifestShots.find((s) => s.actors.length >= 1 && !s.actors[0].is_moving) ||
    qaManifestShots[0];
  const heroCompiled = compiledShots.find((cs) => cs.id === heroCandidate?.shot_id) || compiledShots[1] || compiledShots[0];
  const posterShot = JSON.parse(JSON.stringify(heroCompiled));
  posterShot.start = 0;
  posterShot.camera = {
    position: heroCandidate?.camera?.end_pos || [0, 0],
    zoom: heroCandidate?.camera?.end_zoom || 1.0,
  };
  delete posterShot.transition_in;
  delete posterShot.transition_out;
  delete posterShot.camera_shake;
  posterShot.layers = posterShot.layers.filter((l) => !/_sub(_bg)?$/.test(l.id));
  const posterAccent = story.style === "kurzgesagt" ? [0, 229, 255, 240] : [245, 208, 125, 240];
  const titleY = isPortrait ? 138 : 118;
  posterShot.layers.push(
    {
      id: "poster_title",
      screen_space: true,
      anchor: "center",
      text: {
        content: story.title,
        font_size: isPortrait ? 40 : 44,
        max_width: W - 80,
        line_height: 1.15,
        color: [255, 252, 244, 255],
        stroke_color: [6, 10, 24, 230],
        stroke_width: 4,
        align: "center",
      },
      transform: { position: [W * 0.5, titleY], scale: [1, 1], rotation: 0, opacity: 1, z: 96 },
    },
    {
      id: "poster_subtitle",
      screen_space: true,
      anchor: "center",
      text: {
        content: story.subtitle || "PURE-VECTOR CINEMA",
        font_size: isPortrait ? 14 : 15,
        max_width: W - 100,
        line_height: 1.2,
        color: posterAccent,
        stroke_color: [6, 10, 24, 220],
        stroke_width: 2.5,
        align: "center",
      },
      transform: { position: [W * 0.5, titleY + (isPortrait ? 42 : 44)], scale: [1, 1], rotation: 0, opacity: 1, z: 96 },
    }
  );
  const posterDoc = {
    schema: "vectorfilm.scene/v0",
    project: `${projectSlug}-poster`,
    duration: posterShot.duration,
    canvas: vfDoc.canvas,
    assets: [],
    audio: [],
    symbols: vfDoc.symbols,
    shots: [posterShot],
  };
  const coverPath = path.join(outDir, isPortrait ? "cover-9x16.png" : "cover-16x9.png");
  const canReuseCachedCover = dagCacheHits === solvedShots.length && fs.existsSync(coverPath);
  if (!skipCover && !canReuseCachedCover) {
    const tmpPosterJson = path.join(outDir, `_tmp_poster_${isPortrait ? "9x16" : "16x9"}.json`);
    fs.writeFileSync(tmpPosterJson, JSON.stringify(posterDoc), "utf8");
    renderGpuFrame(tmpPosterJson, { time: 0.05, width: W, height: H, outPath: coverPath });
    if (fs.existsSync(tmpPosterJson)) fs.unlinkSync(tmpPosterJson);
  }

  return {
    aspect,
    projectSlug,
    outJsonPath,
    coverPath,
    totalDuration,
    shotCount: compiledShots.length,
    sizeBytes: fs.statSync(outJsonPath).size,
    engineValidation,
    dagStats: {
      totalShots: solvedShots.length,
      cacheHits: dagCacheHits,
      rebakedShots: dirtyShotIds.length,
      dirtyShotIds,
    },
    qaManifest: {
      project: projectSlug,
      aspect,
      canvas: { width: W, height: H },
      total_duration: totalDuration,
      shots: qaManifestShots,
    },
  };
}
