/**
 * VF-Framework v6 — 2.5D Illustrated Puppet Character Rig & Facial Acting Compiler
 * (`framework/illustrated25d/puppet25d-actor-rig.mjs`)
 *
 * Wraps multi-pose pure-vector `VTracer` character cards into live 2.5D Puppet `VectorSymbol`s with:
 * - Zero anatomical tearing or detached oval limbs (every pose is a cohesive commercial illustration)
 * - Automatic head/eye/mouth socket calibration + harmonized 8-Viseme lip-sync (`X, A..H`) & natural blink
 * - Live 2.5D Puppet breathing (`scaleX/scaleY` volume preservation at ground pivot `[0, 0]`), subtle sway,
 *   and natural stride bobbing during locomotion
 * - Dedicated horizontal `_supine` symbol for bed/coffin sandwich containers (100% Gate 4 & Gate 5 compliant)
 */

const r2 = (n) => Number(Number(n).toFixed(2));
const r3 = (n) => Number(Number(n).toFixed(3));

function ellipseSvgD(cx, cy, rx, ry) {
  const kx = r2(rx * 0.5523);
  const ky = r2(ry * 0.5523);
  return (
    `M ${r2(cx)},${r2(cy - ry)} ` +
    `C ${r2(cx + kx)},${r2(cy - ry)} ${r2(cx + rx)},${r2(cy - ky)} ${r2(cx + rx)},${r2(cy)} ` +
    `C ${r2(cx + rx)},${r2(cy + ky)} ${r2(cx + kx)},${r2(cy + ry)} ${r2(cx)},${r2(cy + ry)} ` +
    `C ${r2(cx - kx)},${r2(cy + ry)} ${r2(cx - rx)},${r2(cy + ky)} ${r2(cx - rx)},${r2(cy)} ` +
    `C ${r2(cx - rx)},${r2(cy - ky)} ${r2(cx - kx)},${r2(cy - ry)} ${r2(cx)},${r2(cy - ry)} Z`
  );
}

/**
 * Builds harmonized storybook facial blink & Rhubarb 8-viseme (`X, A..H`) overlay layers
 * anchored directly on the character's detected face ROI.
 *
 * Resting states (`eyes="open"`, `mouth="X"` / `"A"`) keep the original painted storybook face
 * 100% pristine while active speech vowels (`B..H`) and periodic `blink` closures animate cleanly!
 */
function buildFacialOverlayLayers(symId, { eyeX, eyeY, mouthX, mouthY, headScale, skinColor }) {
  const hs = Math.max(0.55, Math.min(1.45, headScale));
  const [sr, sg, sb] = skinColor || [236, 198, 174];
  const lidColor = [Math.max(0, sr - 10), Math.max(0, sg - 12), Math.max(0, sb - 10), 255];
  const lashColor = [44, 28, 26, 245];
  const eyeSep = r2(5.4 * hs);
  const lidRx = r2(4.6 * hs);
  const lidRy = r2(3.1 * hs);

  const layers = [
    // Closed eyelid blink overlay (`slot: "eyes", slot_variant: "blink"`)
    {
      id: `${symId}_eye_blink_l`,
      slot: "eyes",
      slot_variant: "blink",
      vector_shape: {
        d: ellipseSvgD(eyeX - eyeSep, eyeY, lidRx, lidRy),
        fill: { kind: "solid", color: lidColor },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 4.1 },
    },
    {
      id: `${symId}_eye_blink_r`,
      slot: "eyes",
      slot_variant: "blink",
      vector_shape: {
        d: ellipseSvgD(eyeX + eyeSep, eyeY, lidRx, lidRy),
        fill: { kind: "solid", color: lidColor },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 4.1 },
    },
    {
      id: `${symId}_eye_lash_l`,
      slot: "eyes",
      slot_variant: "blink",
      vector_shape: {
        d: `M ${r2(eyeX - eyeSep - lidRx)},${r2(eyeY + 0.4)} C ${r2(eyeX - eyeSep - 1.5)},${r2(eyeY + lidRy * 0.9)} ${r2(eyeX - eyeSep + 1.5)},${r2(eyeY + lidRy * 0.9)} ${r2(eyeX - eyeSep + lidRx)},${r2(eyeY + 0.4)}`,
        stroke: { color: lashColor, width: r2(1.5 * hs) },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 4.2 },
    },
    {
      id: `${symId}_eye_lash_r`,
      slot: "eyes",
      slot_variant: "blink",
      vector_shape: {
        d: `M ${r2(eyeX + eyeSep - lidRx)},${r2(eyeY + 0.4)} C ${r2(eyeX + eyeSep - 1.5)},${r2(eyeY + lidRy * 0.9)} ${r2(eyeX + eyeSep + 1.5)},${r2(eyeY + lidRy * 0.9)} ${r2(eyeX + eyeSep + lidRx)},${r2(eyeY + 0.4)}`,
        stroke: { color: lashColor, width: r2(1.5 * hs) },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 4.2 },
    },
  ];

  // Active speaking visemes (`B, C, D, E, F, G, H`) — `X` and `A` leave resting painted lips pristine!
  const VISEME_SHAPES = {
    B: { rx: 5.4, ry: 3.0, tongue: false },
    C: { rx: 6.4, ry: 4.6, tongue: true },
    D: { rx: 6.8, ry: 5.8, tongue: true },
    E: { rx: 5.4, ry: 4.8, tongue: true },
    F: { rx: 4.6, ry: 4.4, tongue: false },
    G: { rx: 5.8, ry: 3.4, tongue: false },
    H: { rx: 6.0, ry: 4.4, tongue: true },
  };

  for (const [code, vs] of Object.entries(VISEME_SHAPES)) {
    const rx = r2(vs.rx * hs);
    const ry = r2(vs.ry * hs);
    // Soft skin-colored backing halo cleanly masks the static painted closed lip line underneath during open vowels
    layers.push({
      id: `${symId}_mouth_${code}_mask`,
      slot: "mouth",
      slot_variant: code,
      vector_shape: {
        d: ellipseSvgD(mouthX, mouthY, r2(rx + 1.4 * hs), r2(ry + 1.1 * hs)),
        fill: { kind: "solid", color: [sr, sg, sb, 235] },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 4.3 },
    });
    // Oral cavity
    layers.push({
      id: `${symId}_mouth_${code}_cav`,
      slot: "mouth",
      slot_variant: code,
      vector_shape: {
        d: ellipseSvgD(mouthX, mouthY, rx, ry),
        fill: { kind: "solid", color: [108, 28, 38, 248] },
        stroke: { color: [58, 22, 26, 248], width: r2(1.25 * hs) },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 4.4 },
    });
    if (vs.tongue) {
      layers.push({
        id: `${symId}_mouth_${code}_tng`,
        slot: "mouth",
        slot_variant: code,
        vector_shape: {
          d: ellipseSvgD(mouthX, r2(mouthY + ry * 0.34), r2(rx * 0.62), r2(ry * 0.44)),
          fill: { kind: "solid", color: [208, 86, 94, 245] },
        },
        transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 4.5 },
      });
    }
  }

  return layers;
}

/**
 * Assembles the runtime 2.5D Puppet `VectorSymbol` + companion `_supine` symbol (if present)
 * and exact anatomical bounding-box metadata.
 */
export function buildPuppet25DActorSymbol({
  actorId,
  form = "default",
  targetHeight = 245,
  faceAnchorNorm = null,
  poseEntries = [],
  supineEntry = null,
}) {
  const primaryEntry = poseEntries.find((p) => p.pose === "idle") || poseEntries[0] || supineEntry;
  if (!primaryEntry) {
    throw new Error(`[Puppet25D] Actor '${actorId}' (${form}) has no pose entries!`);
  }

  const subSymbols = [];
  for (const pe of poseEntries) {
    subSymbols.push(pe.poseSymDef);
  }
  if (supineEntry) {
    subSymbols.push(supineEntry.poseSymDef);
  }

  const charH = primaryEntry.targetHeight;
  const charW = primaryEntry.targetWidth;
  const sm = primaryEntry.spriteMeta;
  const fnX = faceAnchorNorm ? faceAnchorNorm[0] : sm.faceNorm[0];
  const fnY = faceAnchorNorm ? faceAnchorNorm[1] : sm.faceNorm[1];
  const eyeNormX = faceAnchorNorm ? faceAnchorNorm[0] : sm.eyeNorm[0];
  const eyeNormY = faceAnchorNorm ? Math.max(0.05, faceAnchorNorm[1] - 0.022) : sm.eyeNorm[1];
  const mouthNormX = faceAnchorNorm ? faceAnchorNorm[0] : sm.mouthNorm[0];
  const mouthNormY = faceAnchorNorm ? Math.min(0.35, faceAnchorNorm[1] + 0.032) : sm.mouthNorm[1];

  const eyeLocalX = r2((eyeNormX - 0.5) * charW);
  const eyeLocalY = r2(-charH + eyeNormY * charH);
  const mouthLocalX = r2((mouthNormX - 0.5) * charW);
  const mouthLocalY = r2(-charH + mouthNormY * charH);
  const canonicalFacing = fnX >= 0.495 ? "right" : "left";

  const mainSymbolId = `sym_ill25d_act_${actorId}_${form}`;
  const availablePoses = poseEntries.map((p) => p.pose);
  const layers = [];

  if (poseEntries.length <= 1) {
    layers.push({
      id: `${mainSymbolId}_body`,
      symbol_instance: { symbol: primaryEntry.poseSymId },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 1.0 },
    });
  } else {
    for (const pe of poseEntries) {
      layers.push({
        id: `${mainSymbolId}_pose_${pe.pose}`,
        slot: "pose",
        slot_variant: pe.pose,
        symbol_instance: { symbol: pe.poseSymId },
        transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 1.0 },
      });
    }
  }

  // Add facial blink + 8-viseme lip-sync layers
  layers.push(
    ...buildFacialOverlayLayers(mainSymbolId, {
      eyeX: eyeLocalX,
      eyeY: eyeLocalY,
      mouthX: mouthLocalX,
      mouthY: mouthLocalY,
      headScale: charH / 245,
      skinColor: sm.skinColor,
    })
  );

  const mainSymbolDef = {
    id: mainSymbolId,
    duration: 12.0,
    default_slots: {
      ...(poseEntries.length > 1 ? { pose: availablePoses.includes("idle") ? "idle" : availablePoses[0] } : {}),
      eyes: "open",
      mouth: "X",
    },
    layers,
  };

  let supineSymbolId = null;
  let supineSymbolDef = null;
  let supineBounds = null;
  if (supineEntry) {
    supineSymbolId = `sym_ill25d_act_${actorId}_${form}_supine`;
    supineSymbolDef = {
      id: supineSymbolId,
      duration: 12.0,
      default_slots: {},
      layers: [
        {
          id: `${supineSymbolId}_body`,
          symbol_instance: { symbol: supineEntry.poseSymId },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 1.0 },
        },
      ],
    };
    const supW = supineEntry.targetWidth;
    const supH = supineEntry.targetHeight;
    supineBounds = {
      width: supW,
      height: supH,
      headTopLocalY: r2(-supH),
      mouthLocal: [
        r2((supineEntry.spriteMeta.mouthNorm[0] - 0.5) * supW),
        r2(-supH + supineEntry.spriteMeta.mouthNorm[1] * supH),
      ],
    };
  }

  return {
    actorId,
    form,
    mainSymbolId,
    mainSymbolDef,
    supineSymbolId,
    supineSymbolDef,
    subSymbols,
    availablePoses: availablePoses.length ? availablePoses : ["idle"],
    canonicalFacing,
    bounds: {
      width: charW,
      height: charH,
      headTopLocalY: r2(-charH),
      eyeLocal: [eyeLocalX, eyeLocalY],
      mouthLocal: [mouthLocalX, mouthLocalY],
      supine: supineBounds,
    },
  };
}

/**
 * Resolves the active pose slot keyframe or static pose string for an `Illustrated25D` actor placement.
 */
function resolveIllustratedPoseSlot(pa, availablePoses, dur) {
  const poses = new Set(availablePoses || ["idle"]);
  if (poses.size <= 1) return availablePoses?.[0] || "idle";

  if (pa.posture === "kneeling" && poses.has("kneel")) return "kneel";
  if (pa.posture === "seated" && poses.has("seated")) return "seated";

  const req = pa.pose_requested;
  if (req && poses.has(req)) {
    if (req === "gesture" && dur >= 1.2) {
      const sw = r2(Math.min(dur - 0.2, Math.max(0.16, (pa.act_delay || 0) + dur * 0.2)));
      return {
        keyframes: [
          [0, poses.has("idle") ? "idle" : req],
          [sw, req],
        ],
      };
    }
    return req;
  }
  if ((req === "recoil" || req === "raise_high" || req === "lean_over") && poses.has("gesture")) {
    return {
      keyframes: [
        [0, poses.has("idle") ? "idle" : "gesture"],
        [r2(Math.min(dur - 0.2, 0.22)), "gesture"],
      ],
    };
  }
  if (pa.is_speaking && poses.has("gesture") && poses.has("idle") && dur >= 1.6) {
    return {
      keyframes: [
        [0, "idle"],
        [r2(Math.min(dur * 0.28, 0.45)), "gesture"],
        [r2(Math.max(dur * 0.78, dur - 0.35)), "idle"],
      ],
    };
  }
  return poses.has("idle") ? "idle" : [...poses][0];
}

/**
 * Synthesizes a 2.5D Puppet actor shot layer with volume-preserving breathing, subtle micro-sway,
 * locomotion stride bobbing, exact facing flip, and calibrated `effectiveWorldBox` for QA & Cassowary camera framing!
 */
export function buildShotIllustrated25DActorLayer({
  sh,
  pa,
  compiledActor,
  actorLayerId,
  dur,
  mouthSlot,
  eyesSlot,
  rimFilters = [],
  seedIdx = 0,
}) {
  const isSupine = pa.posture === "lying_supine" && Boolean(compiledActor.supineSymbolId);
  const baseScale = Math.abs(Number(pa.scale || 1));
  const desiredFacing = pa.facing || compiledActor.canonicalFacing || "right";
  const flipSign = !isSupine && desiredFacing !== compiledActor.canonicalFacing ? -1 : 1;
  const signedSx = r3(flipSign * baseScale);
  const sy = r3(baseScale);

  // 1. World position with natural stride bobbing when walking
  let positionOut = pa.end_pos;
  if (!isSupine && pa.is_moving && pa.move_dur > 0.16) {
    const md = Math.min(dur, pa.move_dur);
    const steps = Math.max(2, Math.round(md / 0.28));
    const posKfs = [];
    for (let i = 0; i <= steps; i++) {
      const t = r2((md * i) / steps);
      const u = i / steps;
      const eu = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      const x = r2(pa.start_pos[0] + (pa.end_pos[0] - pa.start_pos[0]) * eu);
      const bob = i > 0 && i < steps && i % 2 === 1 ? -5.5 * baseScale : 0;
      const y = r2(pa.start_pos[1] + (pa.end_pos[1] - pa.start_pos[1]) * eu + bob);
      posKfs.push([t, [x, y], "ease_in_out"]);
    }
    if (md < dur - 0.05) {
      posKfs.push([dur, pa.end_pos, "ease_out"]);
    }
    positionOut = { keyframes: posKfs };
  }

  // 2. 2.5D Puppet organic breathing (`scale` volume preservation around ground `[0,0]`) & gentle sway (`rotation`)
  const breathAmp = isSupine ? 0.004 : pa.vitality && pa.vitality !== "awake" ? 0.003 : 0.013;
  const swayDeg = isSupine || (pa.vitality && pa.vitality !== "awake") ? 0 : 0.58 * (seedIdx % 2 === 0 ? 1 : -1);
  const scaleKfs = [[0, [signedSx, sy], "ease_in_out"]];
  const rotKfs = [[0, 0, "ease_in_out"]];
  const cycle = 2.1 + (seedIdx % 3) * 0.25;
  let bt = cycle * 0.5;
  let phase = 0;
  while (bt < dur - 0.18) {
    if (phase % 2 === 0) {
      scaleKfs.push([
        r2(bt),
        [r3(signedSx * (1 - breathAmp * 0.55)), r3(sy * (1 + breathAmp))],
        "ease_in_out",
      ]);
      if (swayDeg !== 0) rotKfs.push([r2(bt), r2(swayDeg), "ease_in_out"]);
    } else {
      scaleKfs.push([r2(bt), [signedSx, sy], "ease_in_out"]);
      if (swayDeg !== 0) rotKfs.push([r2(bt), r2(-swayDeg * 0.6), "ease_in_out"]);
    }
    bt += cycle * 0.5;
    phase++;
  }
  scaleKfs.push([dur, [signedSx, sy], "ease_in_out"]);
  if (swayDeg !== 0) rotKfs.push([dur, 0, "ease_in_out"]);

  // 3. Compute exact world bounding box & mouth socket for Cassowary camera framing & GPU lip-sync QA!
  let effectiveWorldBox = pa.world_box;
  if (isSupine && compiledActor.bounds.supine) {
    const sb = compiledActor.bounds.supine;
    const halfW = sb.width * 0.5 * baseScale;
    const supH = sb.height * baseScale;
    effectiveWorldBox = {
      ...(pa.world_box || {}),
      x0: r2(pa.end_pos[0] - halfW),
      x1: r2(pa.end_pos[0] + halfW),
      y0: r2(pa.end_pos[1] - supH),
      y1: r2(pa.end_pos[1]),
      head_top_y: r2(pa.end_pos[1] - supH),
      feet_y: r2(pa.end_pos[1]),
      focus_x: r2(pa.end_pos[0] + sb.mouthLocal[0] * baseScale),
      mouth_center: [
        r2(pa.end_pos[0] + sb.mouthLocal[0] * baseScale),
        r2(pa.end_pos[1] + sb.mouthLocal[1] * baseScale),
      ],
    };
  } else {
    const b = compiledActor.bounds;
    const effH = b.height * baseScale;
    const halfW = b.width * 0.5 * baseScale;
    const worldMouthX = r2(pa.end_pos[0] + b.mouthLocal[0] * signedSx);
    const worldMouthY = r2(pa.end_pos[1] + b.mouthLocal[1] * baseScale);
    effectiveWorldBox = {
      ...(pa.world_box || {}),
      x0: r2(pa.end_pos[0] - halfW),
      x1: r2(pa.end_pos[0] + halfW),
      y0: r2(pa.end_pos[1] - effH),
      y1: r2(pa.end_pos[1]),
      head_top_y: r2(pa.end_pos[1] - effH),
      feet_y: r2(pa.end_pos[1]),
      focus_x: r2(pa.end_pos[0]),
      mouth_center: [worldMouthX, worldMouthY],
    };
  }

  const layer = {
    id: actorLayerId,
    ...(rimFilters.length > 0 ? { filters: rimFilters } : {}),
    symbol_instance: isSupine
      ? {
          symbol: compiledActor.supineSymbolId,
        }
      : {
          symbol: compiledActor.mainSymbolId,
          slots: {
            ...(compiledActor.availablePoses.length > 1
              ? { pose: resolveIllustratedPoseSlot({ ...pa, is_speaking: typeof mouthSlot === "object" }, compiledActor.availablePoses, dur) }
              : {}),
            mouth: mouthSlot,
            eyes: eyesSlot,
          },
        },
    transform: {
      position: positionOut,
      scale: scaleKfs.length > 2 ? { keyframes: scaleKfs } : [signedSx, sy],
      rotation: swayDeg !== 0 && rotKfs.length > 2 ? { keyframes: rotKfs } : 0,
      opacity: 1,
      z: pa.z,
    },
  };

  void sh;
  return { layer, effectiveWorldBox };
}
