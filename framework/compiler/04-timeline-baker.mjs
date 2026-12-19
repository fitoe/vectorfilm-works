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
} from "../lighting/color-script-lighting.mjs";
import { buildActorPerformanceTransform } from "../animation/acting-physics.mjs";
import { buildArticulatedInstancePlayback } from "../animation/subpart-rig.mjs";
import { buildAnimatedInfographicLayers } from "../infographics/infographic-builder.mjs";
import { buildShotVfxLayers } from "../vfx/vfx-library.mjs";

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

function buildEyesSlot(actorPlacement, duration, seedIdx = 0) {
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
  const kfs = [[0, "open"]];
  let t = 1.65 + (seedIdx % 3) * 0.55;
  while (t + 0.16 < duration) {
    kfs.push([r2(t), "blink"]);
    kfs.push([r2(t + 0.13), "open"]);
    t += 2.85 + ((seedIdx * 7) % 3) * 0.4;
  }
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

function restingMouthForMood(mood, vitality = "awake") {
  if (vitality && vitality !== "awake") return "A";
  const m = String(mood || "").toLowerCase();
  if (/sorrow|sad|fury|angry|rage|ominous|poison|cold|vigil|fear/.test(m)) return "A";
  return "X";
}

function buildHeldPropHandLayers(shotId, pa, actorLayerId, actorDef) {
  if (!pa.held_item || pa.vitality !== "awake" || pa.posture === "lying_supine") return [];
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
    if (localT > 0.015 && localT < shotDur - 0.04) {
      if (shifted[shifted.length - 1][1] !== code) {
        shifted.push([localT, code]);
      }
      if (peakSpeechLocalTime === null && (code === "D" || code === "C" || code === "E")) {
        peakSpeechLocalTime = r3(Math.min(shotDur - 0.06, localT + 0.025));
      }
    }
  }

  const audioEndLocal = r3(audioOffsetInShot + audioDur + 0.02);
  if (audioEndLocal > 0.02 && audioEndLocal < shotDur - 0.03) {
    if (shifted[shifted.length - 1][1] !== restCode) {
      shifted.push([audioEndLocal, restCode]);
    }
  } else if (shifted[shifted.length - 1][1] !== restCode && shotDur > 0.25) {
    shifted.push([r3(shotDur - 0.04), restCode]);
  }

  if (shifted.length === 1 && shifted[0][1] === restCode) {
    return { mouthSlot: restCode, peakSpeechLocalTime: null };
  }
  return { mouthSlot: { keyframes: shifted }, peakSpeechLocalTime };
}

function buildWeatherLayer(shotId, weatherKind, W, H) {
  if (!weatherKind || weatherKind === "none") return null;
  if (weatherKind === "snow") {
    return {
      id: `${shotId}_weather_snow`,
      particles: {
        seed: 707,
        rate: 26,
        lifetime: 5.5,
        spread: [W + 120, 100],
        velocity: [-18, 52],
        velocity_jitter: [16, 14],
        gravity: [0, 5],
        color: [240, 248, 255, 180],
        size: 2.4,
        scale_range: [0.5, 1.25],
      },
      transform: { position: [W * 0.5, 10], scale: [1, 1], rotation: 0, opacity: 1, z: 28 },
    };
  }
  if (weatherKind === "gold_dust") {
    return {
      id: `${shotId}_weather_dust`,
      particles: {
        seed: 414,
        rate: 22,
        lifetime: 4.5,
        spread: [W * 0.95, H * 0.68],
        velocity: [5, -14],
        velocity_jitter: [14, 10],
        gravity: [0, 0],
        color: [255, 232, 158, 195],
        size: 2.8,
        scale_range: [0.5, 1.4],
      },
      transform: { position: [W * 0.5, H * 0.45], scale: [1, 1], rotation: 0, opacity: 1, z: 28 },
    };
  }
  if (weatherKind === "poison_mist") {
    return {
      id: `${shotId}_weather_mist`,
      particles: {
        seed: 909,
        rate: 24,
        lifetime: 4.2,
        spread: [W * 0.85, H * 0.5],
        velocity: [6, -22],
        velocity_jitter: [18, 12],
        gravity: [0, -2],
        color: [72, 245, 172, 155],
        size: 3.6,
        scale_range: [0.6, 1.7],
      },
      transform: { position: [W * 0.5, H * 0.68], scale: [1, 1], rotation: 0, opacity: 1, z: 28 },
    };
  }
  return null;
}

function wrapSubtitleLines(text, maxCharsPerLine) {
  const clean = String(text || "").trim();
  if (!clean || clean.length <= maxCharsPerLine) return clean;
  const mid = Math.floor(clean.length / 2);
  let best = -1;
  let bestDist = 999;
  for (let i = 3; i < clean.length - 3; i++) {
    if (/[，。；！？、：…]/.test(clean[i])) {
      const d = Math.abs(i - mid);
      if (d < bestDist) {
        bestDist = d;
        best = i + 1;
      }
    }
  }
  const splitAt = best > 0 && bestDist <= 10 ? best : mid;
  return `${clean.slice(0, splitAt).trim()}\n${clean.slice(splitAt).trim()}`;
}

function buildOverlayAndSubtitleLayers(shot, W, H) {
  const out = [];
  const isPortrait = H > W;

  if (shot.has_letterbox) {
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

  const subText = wrapSubtitleLines(shot.subtitle, isPortrait ? 17 : 26);
  if (!subText) return out;

  if (shot.has_letterbox) {
    const subY = subText.includes("\n") ? H - 56 : H - 42;
    out.push({
      id: `${shot.id}_sub`,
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
        id: `${shot.id}_sub_bg`,
        screen_space: true,
        vector_shape: {
          d: `M ${x0},${y0} L ${x1},${y0} L ${x1},${y1} L ${x0},${y1} Z`,
          fill: { kind: "solid", color: [8, 12, 28, 198] },
          stroke: { color: [120, 220, 255, 72], width: 1.5, ink: false },
        },
        transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 92 },
      },
      {
        id: `${shot.id}_sub`,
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
        transform: { position: [W * 0.5, r2((y0 + y1) * 0.5 - 6)], scale: [1, 1], rotation: 0, opacity: 1, z: 95 },
      }
    );
  }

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

export function bakeVfMaster({
  story,
  solvedShots,
  prefabRegistry,
  bgmRelPath,
  sfxTracks = [],
  audioRelPrefix = "./audio",
  aspect = "16:9",
  outDir,
  skipCover = false,
}) {
  fs.mkdirSync(outDir, { recursive: true });
  const isPortrait = aspect === "9:16";
  const W = isPortrait ? 720 : 1280;
  const H = isPortrait ? 1280 : 720;

  // Collect all referenced Actor (including disguise forms!), Setpiece, and Prop symbols
  const symbolMap = new Map();
  for (const sh of solvedShots) {
    for (const pa of sh.placed_actors || []) {
      const actorDef = prefabRegistry.actors.get(pa.prefab_id);
      if (actorDef) symbolMap.set(actorDef.runtimeSymbol.id, actorDef.runtimeSymbol);
    }
    for (const sp of sh.placed_setpieces || []) {
      const spDef = prefabRegistry.setpieces.get(sp.prefab_id);
      if (spDef) {
        symbolMap.set(spDef.runtimeBackSymbol.id, spDef.runtimeBackSymbol);
        if (spDef.runtimeFrontSymbol) {
          symbolMap.set(spDef.runtimeFrontSymbol.id, spDef.runtimeFrontSymbol);
        }
      }
    }
    if (sh.placed_prop) {
      const propDef = prefabRegistry.props.get(sh.placed_prop.prop_id);
      if (propDef) symbolMap.set(propDef.runtimeSymbol.id, propDef.runtimeSymbol);
    }
    if (sh.placed_pip_vision) {
      const visDef = prefabRegistry.actors.get(sh.placed_pip_vision.prefab_id);
      if (visDef) symbolMap.set(visDef.runtimeSymbol.id, visDef.runtimeSymbol);
    }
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
  compiledShots.push(titleCard);
  let tCursor = titleCard.duration;

  for (let sIdx = 0; sIdx < solvedShots.length; sIdx++) {
    const sh = solvedShots[sIdx];
    const dur = r2(sh.duration);
    const shotStart = r2(tCursor);
    const layers = [];

    // 1. Multiplane Stage Layers (preserving `parallax` + parent-bound light beams!) or Macro Prop
    if (sh.placed_prop) {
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
    } else {
      for (const sl of sh.stage_layout.runtimeLayers) {
        const cloned = JSON.parse(JSON.stringify(sl));
        cloned.id = `${sh.id}_${sl.id}`;
        if (sl.parent) cloned.parent = `${sh.id}_${sl.parent}`;
        applyDepthOfFieldToStageLayer(cloned, sh.shot_size);
        layers.push(cloned);
      }
      const weatherLayer = buildWeatherLayer(sh.id, sh.stage_prefab.weather, W, H);
      if (weatherLayer) layers.push(weatherLayer);
      if (sh.shot_type === "infographic_chart") {
        layers.push(...buildAnimatedInfographicLayers(sh.id, sh.chart_spec, dur, W, H));
      }
    }

    // 1B. Optional Clipped Picture-in-Picture Vision / Mirror Reflection (`pip_vision`)
    if (sh.placed_pip_vision) {
      const pv = sh.placed_pip_vision;
      layers.push({
        id: `${sh.id}_pip_${pv.actor_id}`,
        blend_mode: "screen",
        clip_mask_d: pv.clip_mask_d,
        filters: [
          {
            kind: "glow",
            blur: 8.0,
            color: [145, 245, 238, 170],
            strength: 0.85,
          },
        ],
        symbol_instance: {
          symbol: pv.symbol,
          slots: {
            pose: "idle",
            mouth: "X",
            eyes: "open",
            expression: "gentle",
          },
        },
        transform: {
          position: pv.position,
          scale: [pv.scale, pv.scale],
          rotation: 0,
          opacity: {
            keyframes: [
              [0, 0.0],
              [r2(Math.min(0.65, dur * 0.25)), 0.56, "ease_out"],
              [r2(Math.max(0.7, dur - 0.35)), 0.56],
              [dur, 0.18, "ease_in_out"],
            ],
          },
          z: pv.z,
        },
      });
    }

    // 2. Sandwich Setpiece Back Layers (`z = occupant_z - 0.6`, e.g., velvet coffin base!)
    for (const sp of sh.placed_setpieces || []) {
      layers.push({
        id: `${sh.id}_sp_back_${sp.id}`,
        symbol_instance: { symbol: sp.back_symbol },
        transform: {
          position: sp.position,
          scale: [sp.scale, sp.scale],
          rotation: 0,
          opacity: 1,
          z: sp.back_z,
        },
      });
    }

    // 3. Actor Symbol Instances (Posture-Aware, Vitality-Aware, Audio-Sliced Visemes!)
    const actorQaMeta = [];
    for (let aIdx = 0; aIdx < sh.placed_actors.length; aIdx++) {
      const pa = sh.placed_actors[aIdx];
      const isActiveSpeaker = Boolean(sh.audio_ref && sh.speaker === pa.actor_id && !pa.mouth_locked);
      const restCode = restingMouthForMood(pa.mood, pa.vitality);

      let mouthSlot = pa.mouth_locked || restCode;
      let peakSpeechLocalTime = null;
      if (isActiveSpeaker) {
        const sliced = sliceAudioVisemesForShot(sh.audio_ref, sh.audio_offset_in_shot ?? 0.22, dur, restCode);
        mouthSlot = sliced.mouthSlot;
        peakSpeechLocalTime = sliced.peakSpeechLocalTime;
      }

      const partner = sh.placed_actors.find((other) => other.actor_id !== pa.actor_id) || null;
      const visKfs = typeof mouthSlot === "object" && Array.isArray(mouthSlot.keyframes) ? mouthSlot.keyframes : null;
      const perfTf = buildActorPerformanceTransform(pa, dur, {
        partner,
        visemeKeyframes: visKfs,
        seedIdx: sIdx + aIdx,
      });
      const { castShadowLayer, rimFilters } = buildActorLightingRig(sh.id, pa, perfTf.position, sh.color_script);
      if (castShadowLayer) {
        layers.push(castShadowLayer);
      }

      // When a PiP vision materializes inside a pedestal portal (e.g. mirror surface),
      // gently dim the immobile portal spirit so its eyes don't overlap the vision portrait!
      const isDimmedByPip = Boolean(sh.placed_pip_vision && pa.locomotion === "none");
      const actorOpacity = isDimmedByPip
        ? {
            keyframes: [
              [0, 1.0],
              [r2(Math.min(0.55, dur * 0.22)), 0.14, "ease_out"],
              [r2(Math.max(0.6, dur - 0.35)), 0.14],
              [dur, 0.85, "ease_in_out"],
            ],
          }
        : 1;

      const actorDefForExpr = prefabRegistry.actors.get(pa.prefab_id);
      const hasFuryExpr = Boolean(
        actorDefForExpr?.symbol?.layers?.some((l) => l.slot === "expression" && l.slot_variant === "fury")
      );
      const subPlayback = actorDefForExpr?.articulated
        ? buildArticulatedInstancePlayback(pa, dur, { isActiveSpeaker, seedIdx: sIdx + aIdx })
        : {};
      const actorLayerId = `${sh.id}_act_${pa.actor_id}`;
      layers.push({
        id: actorLayerId,
        ...(rimFilters.length > 0 ? { filters: rimFilters } : {}),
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

      actorQaMeta.push({
        actor_id: pa.actor_id,
        form: pa.form,
        prefab_id: pa.prefab_id,
        vitality: pa.vitality,
        posture: pa.posture,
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
        world_box: pa.world_box,
      });
    }

    // 4. Sandwich Setpiece Front Layers (`z = occupant_z + 0.6`, e.g., translucent Crystal Coffin glass lid OVER Snow White!)
    for (const sp of sh.placed_setpieces || []) {
      if (sp.front_symbol) {
        layers.push({
          id: `${sh.id}_sp_front_${sp.id}`,
          symbol_instance: { symbol: sp.front_symbol },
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

    // 4B. Event-Driven Pure-Vector VFX Cues + Unified Environmental Color-Script Lighting!
    if (sh.vfx) {
      layers.push(...buildShotVfxLayers(sh, W, H, sIdx + 1));
    }
    if (!sh.placed_prop && sh.shot_type !== "infographic_chart" && sh.color_script) {
      layers.push(...buildEnvironmentalLightingLayers(sh.id, sh.color_script, W, H));
    }

    // 5. Screen-Space Letterbox & Subtitles
    layers.push(...buildOverlayAndSubtitleLayers(sh, W, H));

    // 6. Audio Track Registration (registered ONLY on the first shot of a multi-shot L-cut!) + SRT Entry
    if (sh.audio_start_track && sh.audio_start_track.fileName) {
      audioTracks.push({
        id: `vo_${sh.id}_${sh.beat_id}`,
        kind: "voice",
        source: `${audioRelPrefix}/${sh.audio_start_track.fileName}`,
        start: r2(shotStart + (sh.audio_preroll || 0.22)),
        volume: 1.0,
      });
    }
    if (sh.subtitle) {
      srtEntries.push({
        start: shotStart + 0.06,
        end: shotStart + dur - 0.06,
        text: sh.subtitle,
      });
    }

    const hasRoll = Math.abs(sh.camera.start_roll || 0) > 1e-3 || Math.abs(sh.camera.end_roll || 0) > 1e-3;
    const camPosKfs = sh.camera.mid_time
      ? [
          [0, sh.camera.start_pos],
          [sh.camera.mid_time, sh.camera.mid_pos, "ease_out"],
          [dur, sh.camera.end_pos, "ease_in_out"],
        ]
      : [
          [0, sh.camera.start_pos],
          [dur, sh.camera.end_pos, "ease_in_out"],
        ];
    const camZoomKfs = sh.camera.mid_time
      ? [
          [0, sh.camera.start_zoom],
          [sh.camera.mid_time, sh.camera.mid_zoom, "ease_out"],
          [dur, sh.camera.end_zoom, "ease_in_out"],
        ]
      : [
          [0, sh.camera.start_zoom],
          [dur, sh.camera.end_zoom, "ease_in_out"],
        ];
    compiledShots.push({
      id: sh.id,
      start: shotStart,
      duration: dur,
      background: sh.stage_prefab.background || [12, 16, 36, 255],
      ...(sh.transition && sh.transition.kind !== "cut" ? { transition_in: sh.transition } : {}),
      ...(sh.post_process ? { post_process: sh.post_process } : {}),
      ...(sh.camera_shake ? { camera_shake: sh.camera_shake } : {}),
      camera: {
        position: { keyframes: camPosKfs },
        zoom: { keyframes: camZoomKfs },
        ...(hasRoll
          ? {
              roll: {
                keyframes: [
                  [0, sh.camera.start_roll || 0],
                  [dur, sh.camera.end_roll || 0, "ease_in_out"],
                ],
              },
            }
          : {}),
      },
      layers,
    });

    qaManifestShots.push({
      shot_id: sh.id,
      shot_type: sh.shot_type,
      shot_size: sh.shot_size,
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

    tCursor = r2(tCursor + dur);
  }

  const endCard = buildBookendCard("S99_END", tCursor, "剧 终 · FIN", "POWERED BY VECTORFILM PURE-VECTOR ENGINE", story.style, W, H, true);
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

  const projectSlug = isPortrait ? `${story.id}-9x16` : story.id;
  const vfDoc = {
    schema: "vectorfilm.scene/v0",
    project: projectSlug,
    duration: totalDuration,
    canvas: {
      width: W,
      height: H,
      background: [10, 14, 30, 255],
    },
    assets: [],
    audio: audioTracks,
    symbols: [...symbolMap.values()],
    shots: compiledShots,
  };

  const outJsonPath = path.join(outDir, `${projectSlug}.json`);
  fs.writeFileSync(outJsonPath, JSON.stringify(vfDoc), "utf8");

  const srtText = srtEntries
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
  if (!skipCover) {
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
    qaManifest: {
      project: projectSlug,
      aspect,
      canvas: { width: W, height: H },
      total_duration: totalDuration,
      shots: qaManifestShots,
    },
  };
}
