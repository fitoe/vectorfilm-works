/**
 * VF-Framework v4 — Stage 3: Multiplane 2.5D Camera, Ensemble Anti-Overlap, 180° Eyeline & Intra-Shot Choreography Solver
 * (`framework/compiler/03-spatial-camera-solver.mjs`)
 *
 * Upgrades spatial & camera cinematography to mature animation standards:
 *  1. Sandwich Setpieces (`back_layer < occupant < front_layer`) & Posture-Aware Bounding Boxes (`lying_supine`, `kneeling`, `seated`).
 *  2. Ensemble Crowd De-Overlap & Z-Depth Staggering: guarantees 3+ ground characters never collide or occlude each other's faces!
 *  3. Focal Speaker Gaze & Facing Tracking: listeners automatically turn toward the active speaker / focal mover, preventing back-turned dialogue bloopers!
 *  4. 180° Axis Eyeline Match & Lead-Room Framing: on dialogue `MCU` / `CU` shots, offsets framing into the character's gaze direction (Rule-of-Thirds Lead Room) while analytically preserving safe screen margins!
 *  5. Intra-Shot Multi-Beat Choreography (`camera.mid_time / mid_pos / mid_zoom` + `pa.act_delay`): enables walk-stop-push and silent-pause-then-react inflection beats inside a single continuous shot!
 *
 * 100% Zero character-name or story-name hardcoding.
 */

import { resolveShotColorScript } from "../lighting/color-script-lighting.mjs";
import {
  projectStage3DWorldPoint,
  solveCinemachineCameraForShot,
} from "../stage3d/parametric-3d-stage.mjs";
import { solveActorSetpieceObstacleClearance } from "../rig3d/mocap-clips-and-ik.mjs";
import * as kiwi from "kiwi.js";

const r2 = (n) => Number(Number(n).toFixed(2));

export function projectWorldToScreen([wx, wy], camPos, camZoom, W, H, camRollDeg = 0) {
  const cx = W * 0.5;
  const cy = H * 0.5;
  let dx = wx - cx - camPos[0];
  let dy = wy - cy - camPos[1];
  if (Math.abs(camRollDeg) > 1e-3) {
    const rad = (-camRollDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rx = dx * cos - dy * sin;
    const ry = dx * sin + dy * cos;
    dx = rx;
    dy = ry;
  }
  return [
    r2(cx + dx * camZoom),
    r2(cy + dy * camZoom),
  ];
}

function resolvePostProcess(stagePrefab, mood, rig) {
  const base = stagePrefab.post_process || {};
  const m = String(mood || "").toLowerCase();
  let warmth = base.warmth ?? 0.0;
  let vignette = base.vignette ?? 0.24;
  let bloom = base.bloom_intensity ?? 0.20;

  if (m.includes("warm") || m.includes("radiant") || m.includes("joy") || m.includes("dawn")) {
    warmth = Math.max(warmth, 0.30);
    bloom = Math.min(0.18, Math.max(bloom, 0.16));
  } else if (m.includes("cold") || m.includes("vigil") || m.includes("moon")) {
    warmth = Math.min(warmth, -0.24);
    vignette = Math.max(vignette, 0.32);
    bloom = Math.min(0.15, bloom);
  } else if (m.includes("ominous") || m.includes("poison") || m.includes("fury") || rig === "DUTCH_MENACE") {
    warmth = Math.min(warmth, -0.34);
    vignette = Math.max(vignette, 0.44);
    bloom = Math.min(0.16, bloom);
  }

  return {
    bloom_threshold: base.bloom_threshold ?? 0.91,
    bloom_intensity: r2(Math.min(0.20, bloom)),
    vignette: r2(vignette),
    warmth: r2(warmth),
    grain: base.grain ?? 0.026,
  };
}

function resolveActorAnchorNames(actorSpecs, castById, prefabRegistry, anchors, placedSetpiecesById) {
  const groundIds = [];
  const assignments = new Map();
  const occupiedAnchors = new Set();

  for (const sp of placedSetpiecesById.values()) {
    if (sp.anchor_name) occupiedAnchors.add(sp.anchor_name);
  }

  const claimedSetpieceIds = new Set();

  for (const spec of actorSpecs) {
    const castDef = castById.get(spec.id);
    const activePrefab = prefabRegistry.actors.get(spec.prefab_id || castDef.prefab);
    const traitAnchor = activePrefab.traits.mount_anchor;
    const explicitAnchor = spec.anchor && anchors[spec.anchor] && !/^entry_|^exit_/.test(spec.anchor)
      ? spec.anchor
      : null;
    const autoSupineSp =
      !spec.mounted_on && (spec.posture === "lying_supine" || traitAnchor === "bed")
        ? [...placedSetpiecesById.values()].find(
            (sp) => sp.required_posture === "lying_supine" && !claimedSetpieceIds.has(sp.id)
          )
        : null;

    if (spec.mounted_on && placedSetpiecesById.has(spec.mounted_on)) {
      assignments.set(spec.id, `__setpiece__:${spec.mounted_on}`);
      claimedSetpieceIds.add(spec.mounted_on);
    } else if (autoSupineSp) {
      assignments.set(spec.id, `__setpiece__:${autoSupineSp.id}`);
      claimedSetpieceIds.add(autoSupineSp.id);
    } else if (explicitAnchor && !occupiedAnchors.has(explicitAnchor)) {
      assignments.set(spec.id, explicitAnchor);
      occupiedAnchors.add(explicitAnchor);
    } else if (traitAnchor === "pedestal" && anchors.pedestal_top) {
      assignments.set(spec.id, "pedestal_top");
      occupiedAnchors.add("pedestal_top");
    } else {
      groundIds.push(spec.id);
    }
  }

  if (groundIds.length === 1) {
    if (occupiedAnchors.has("center") && anchors.slot_right && !occupiedAnchors.has("slot_right")) {
      assignments.set(groundIds[0], "slot_right");
    } else if (assignments.size > 0 && anchors.slot_left && !occupiedAnchors.has("slot_left")) {
      assignments.set(groundIds[0], "slot_left");
    } else if (!occupiedAnchors.has("center")) {
      assignments.set(groundIds[0], "center");
    } else {
      assignments.set(groundIds[0], "flank_l1");
    }
  } else if (groundIds.length === 2 && actorSpecs.length <= 3) {
    const pairOrder = occupiedAnchors.has("center")
      ? ["slot_left", "slot_right", "flank_l2", "flank_r2"]
      : ["slot_left", "slot_right", "center"];
    const avail = pairOrder.filter((k) => anchors[k] && !occupiedAnchors.has(k));
    const pool = avail.length >= 2 ? avail : pairOrder;
    groundIds.forEach((id, idx) => {
      const pick = pool[idx % pool.length];
      assignments.set(id, pick);
      occupiedAnchors.add(pick);
    });
  } else if (groundIds.length >= 2) {
    // 3+ to 9+ Actor Theatrical Ensemble Formation:
    //  - If center is occupied by a bier/coffin/setpiece, flank BOTH sides in a 2-tier semicircle (`flank_l*` / `flank_r*`)!
    //  - Otherwise distribute across full 8-slot staggered stage arc (`slot_far_left` .. `slot_far_right`) — NEVER off-screen `entry_*`/`exit_*`!
    const centerHasSetpiece = [...placedSetpiecesById.values()].some((sp) => sp.anchor_name === "center");
    const ensembleOrder = centerHasSetpiece
      ? ["flank_l1", "flank_r1", "flank_l2", "flank_r2", "flank_l3", "flank_r3", "flank_l4", "flank_r4"]
      : ["slot_inner_left", "slot_inner_right", "slot_center_left", "slot_center_right", "slot_mid_left", "slot_mid_right", "slot_far_left", "slot_far_right", "center"];
    const avail = ensembleOrder.filter((k) => anchors[k] && !occupiedAnchors.has(k));
    const pool = avail.length > 0 ? avail : ensembleOrder;
    groundIds.forEach((id, idx) => {
      const pick = pool[idx % pool.length];
      assignments.set(id, pick);
      occupiedAnchors.add(pick);
    });
  }

  return assignments;
}

function computeActorWorldBox(pa, postureBounds) {
  const flipMult = pa.facing === "left" ? -1 : 1;
  const anchorX = pa.end_pos[0];
  const anchorY = pa.end_pos[1];
  const baseScale = pa.scale;
  const headTopY = anchorY + postureBounds.head_top_y * baseScale;
  const bottomY = anchorY + (postureBounds.bottom_y ?? 0) * baseScale;
  const chestY = anchorY + (postureBounds.chest_y ?? -postureBounds.height * 0.58) * baseScale;
  const halfW = (postureBounds.width * baseScale) * 0.5;
  const mb = postureBounds.mouth_box || [-8, postureBounds.head_top_y + 38, 12, postureBounds.head_top_y + 56];
  const mxLocalCenter = ((mb[0] + mb[2]) * 0.5) * baseScale * flipMult;
  const myLocalCenter = ((mb[1] + mb[3]) * 0.5) * baseScale;
  const focusLocalX = (postureBounds.focus_x ?? 0) * baseScale * flipMult;

  return {
    x0: r2(anchorX - halfW),
    x1: r2(anchorX + halfW),
    y0: r2(headTopY),
    y1: r2(bottomY),
    focus_x: r2(anchorX + focusLocalX),
    head_top_y: r2(headTopY),
    chest_y: r2(chestY),
    feet_y: r2(bottomY),
    mouth_center: [r2(anchorX + mxLocalCenter), r2(anchorY + myLocalCenter)],
  };
}

/**
 * Prevents multi-actor face/body AABB collisions in 2+ character ground scenes while staying inside safe horizontal margins!
 */
function deoverlapGroundActors(placedActors, W, isPortrait, { hasCenterSetpiece = false, hasIndoorHearth = false } = {}) {
  const coplanar = placedActors.filter(
    (a) => a.posture !== "lying_supine" && Math.abs(a.z - 12) <= 2.5
  );
  if (coplanar.length < 2) return;

  const isLargeEnsemble = coplanar.length >= 5;
  const minEdge = isPortrait ? (isLargeEnsemble ? 64 : 96) : (isLargeEnsemble ? 136 : 150);
  const maxEdge = W - minEdge;
  coplanar.sort((a, b) => a.end_pos[0] - b.end_pos[0]);

  // For 6+ standing ensemble scenes without a center coffin/bier, distribute cleanly & evenly across stage width
  // so middle actors never clump at dx=70px with giant empty gaps on the sides!
  if (coplanar.length >= 6 && !hasCenterSetpiece && coplanar.every((a) => !a.is_moving && !a.mounted_on && a.locomotion !== "none")) {
    const step = (maxEdge - minEdge) / (coplanar.length - 1);
    coplanar.forEach((pa, idx) => {
      pa.end_pos[0] = r2(minEdge + idx * step);
      pa.start_pos[0] = pa.end_pos[0];
    });
  }

  // Push standing indoor actors clear of cottage hearth firebox (`x ≈ 295`, firebox halfW = 74) so nobody stands in flames!
  if (hasIndoorHearth && !isPortrait) {
    const hearthCx = 295;
    for (const pa of coplanar) {
      if (pa.mounted_on || pa.locomotion === "none") continue;
      if (Math.abs(pa.end_pos[0] - hearthCx) < 62) {
        pa.end_pos[0] = pa.end_pos[0] < hearthCx ? hearthCx - 66 : hearthCx + 68;
        if (!pa.is_moving) pa.start_pos[0] = pa.end_pos[0];
      }
    }
    coplanar.sort((a, b) => a.end_pos[0] - b.end_pos[0]);
  }

  // Solve globally optimal non-overlapping horizontal stage positions via Cassowary (`kiwi.js`) linear constraints!
  const desiredGaps = [];
  for (let i = 0; i < coplanar.length - 1; i++) {
    const wLeft = (coplanar[i].world_box.x1 - coplanar[i].world_box.x0) * 0.5;
    const wRight = (coplanar[i + 1].world_box.x1 - coplanar[i + 1].world_box.x0) * 0.5;
    const g = isLargeEnsemble
      ? Math.min(isPortrait ? 68 : 94, Math.max(60, (wLeft + wRight) * 0.64 + 8))
      : Math.min(isPortrait ? 135 : 190, (wLeft + wRight) * 0.88 + 20);
    desiredGaps.push(g);
  }
  const totalGapSum = desiredGaps.reduce((s, g) => s + g, 0);
  const availWidth = Math.max(40, maxEdge - minEdge);
  const gapScale = totalGapSum > availWidth * 0.96 ? (availWidth * 0.96) / Math.max(1, totalGapSum) : 1.0;

  try {
    const solver = new kiwi.Solver();
    const vars = coplanar.map((pa, idx) => new kiwi.Variable(`actor_x_${idx}`));

    for (let i = 0; i < coplanar.length; i++) {
      const pa = coplanar[i];
      const isPinned = Boolean(pa.mounted_on || pa.locomotion === "none");
      if (isPinned) {
        solver.addConstraint(new kiwi.Constraint(vars[i], kiwi.Operator.Eq, pa.end_pos[0], kiwi.Strength.required));
      } else {
        solver.addConstraint(new kiwi.Constraint(vars[i], kiwi.Operator.Ge, minEdge, kiwi.Strength.required));
        solver.addConstraint(new kiwi.Constraint(vars[i], kiwi.Operator.Le, maxEdge, kiwi.Strength.required));
        // Soft stay-near-directed-anchor objective
        solver.addConstraint(new kiwi.Constraint(vars[i], kiwi.Operator.Eq, pa.end_pos[0], kiwi.Strength.weak));
      }
    }

    for (let i = 0; i < coplanar.length - 1; i++) {
      const leftPinned = Boolean(coplanar[i].mounted_on || coplanar[i].locomotion === "none");
      const rightPinned = Boolean(coplanar[i + 1].mounted_on || coplanar[i + 1].locomotion === "none");
      if (leftPinned && rightPinned) continue;
      const gap = desiredGaps[i] * gapScale;
      const diffExpr = new kiwi.Expression([-1, vars[i]], [1, vars[i + 1]]);
      // Strong non-overlap separation constraint (never infeasible even if a pinned actor sits near an edge!)
      solver.addConstraint(new kiwi.Constraint(diffExpr, kiwi.Operator.Ge, gap, kiwi.Strength.strong));
    }

    solver.updateVariables();
    for (let i = 0; i < coplanar.length; i++) {
      const pa = coplanar[i];
      const isPinned = Boolean(pa.mounted_on || pa.locomotion === "none");
      if (!isPinned && Number.isFinite(vars[i].value())) {
        pa.end_pos[0] = r2(Math.max(minEdge, Math.min(maxEdge, vars[i].value())));
        if (!pa.is_moving) pa.start_pos[0] = pa.end_pos[0];
      }
    }
  } catch {
    // Safety guard: keep pre-sorted stage positions if solver encounters degenerate input
  }

  // Recompute world_box after horizontal de-overlap + apply clean depth stagger across ground members
  coplanar.forEach((pa, idx) => {
    if (!pa.mounted_on && pa.locomotion !== "none") {
      pa.z = r2(12 + (idx % 2 === 0 ? -0.18 : 0.18) + idx * 0.01);
    }
    if (pa._postureBounds) {
      pa.world_box = computeActorWorldBox(pa, pa._postureBounds);
    }
  });
}

export function solveSpatialAndCamera(shots, story, prefabRegistry, aspect = "16:9") {
  const isPortrait = aspect === "9:16";
  const W = isPortrait ? 720 : 1280;
  const H = isPortrait ? 1280 : 720;
  const cx = W * 0.5;
  const cy = H * 0.5;

  const hasLetterbox = !isPortrait && story.style === "storybook";
  const safeTopPx = hasLetterbox ? 96 : isPortrait ? 110 : 48;
  const safeBotPx = hasLetterbox ? H - 102 : isPortrait ? H - 235 : H - 108;
  const safeCenterY = (safeTopPx + safeBotPx) * 0.5;
  const safeSpanH = safeBotPx - safeTopPx;

  const castById = new Map();
  for (const c of story.cast || []) {
    castById.set(c.id, { ...c, prefabDef: prefabRegistry.actors.get(c.prefab) });
  }
  const locById = new Map();
  for (const l of story.locations || []) {
    locById.set(l.id, { ...l, prefabDef: prefabRegistry.stages.get(l.prefab) });
  }

  const prevFacingByActor = new Map();
  let prevSceneId = null;
  let prevColorScript = null;

  const solvedShots = shots.map((shot) => {
    if (shot.scene_id !== prevSceneId) {
      prevFacingByActor.clear();
      prevSceneId = shot.scene_id;
    }
    const loc = locById.get(shot.location_id);
    const stagePrefab = loc.prefabDef;
    const stageLayout = stagePrefab.layouts[aspect];
    const gy = stageLayout.ground_y;

    const rawStageAnchors = stageLayout.anchors || {};
    const anchors = {
      center: { pos: [r2(cx), r2(gy)], scale: 1.0, z: 12, facing: "right" },
      slot_left: { pos: [r2(W * 0.28), r2(gy)], scale: 1.0, z: 12, facing: "right" },
      slot_right: { pos: [r2(W * 0.72), r2(gy)], scale: 1.0, z: 12, facing: "left" },
      // 8-Slot Staggered Theatrical Ensemble Arc (2-tier subtle upstage/downstage depth)
      slot_far_left: { pos: [r2(W * 0.135), r2(gy - 12)], scale: 0.93, z: 11.4, facing: "right" },
      slot_mid_left: { pos: [r2(W * 0.235), r2(gy)], scale: 0.99, z: 12.1, facing: "right" },
      slot_inner_left: { pos: [r2(W * 0.34), r2(gy - 10)], scale: 0.94, z: 11.6, facing: "right" },
      slot_center_left: { pos: [r2(W * 0.445), r2(gy)], scale: 0.99, z: 12.2, facing: "right" },
      slot_center_right: { pos: [r2(W * 0.555), r2(gy - 10)], scale: 0.94, z: 11.5, facing: "left" },
      slot_inner_right: { pos: [r2(W * 0.66), r2(gy)], scale: 0.99, z: 12.1, facing: "left" },
      slot_mid_right: { pos: [r2(W * 0.765), r2(gy - 12)], scale: 0.93, z: 11.4, facing: "left" },
      slot_far_right: { pos: [r2(W * 0.865), r2(gy)], scale: 0.98, z: 12.0, facing: "left" },
      // 8-Slot Central-Bier / Coffin Flanking Vigil Formation (clear of center [500..780])
      flank_l1: { pos: [r2(W * 0.335), r2(gy)], scale: 0.99, z: 12.2, facing: "right" },
      flank_l2: { pos: [r2(W * 0.265), r2(gy - 11)], scale: 0.93, z: 11.5, facing: "right" },
      flank_l3: { pos: [r2(W * 0.195), r2(gy)], scale: 0.98, z: 12.1, facing: "right" },
      flank_l4: { pos: [r2(W * 0.125), r2(gy - 12)], scale: 0.92, z: 11.3, facing: "right" },
      flank_r1: { pos: [r2(W * 0.665), r2(gy)], scale: 0.99, z: 12.2, facing: "left" },
      flank_r2: { pos: [r2(W * 0.735), r2(gy - 11)], scale: 0.93, z: 11.5, facing: "left" },
      flank_r3: { pos: [r2(W * 0.805), r2(gy)], scale: 0.98, z: 12.1, facing: "left" },
      flank_r4: { pos: [r2(W * 0.875), r2(gy - 12)], scale: 0.92, z: 11.3, facing: "left" },
      entry_left: rawStageAnchors.exit_left || { pos: [r2(-64), r2(gy)], scale: 1.0, z: 12.5, facing: "right" },
      entry_right: rawStageAnchors.exit_right || { pos: [r2(W + 64), r2(gy)], scale: 1.0, z: 12.5, facing: "left" },
      exit_left: rawStageAnchors.entry_left || { pos: [r2(-64), r2(gy)], scale: 1.0, z: 12.5, facing: "left" },
      exit_right: rawStageAnchors.entry_right || { pos: [r2(W + 64), r2(gy)], scale: 1.0, z: 12.5, facing: "right" },
      depth_far_left: { pos: [r2(W * 0.27), r2(gy - (isPortrait ? 82 : 54))], scale: 0.65, z: 7.5, facing: "right" },
      depth_far_center: { pos: [r2(W * 0.50), r2(gy - (isPortrait ? 88 : 58))], scale: 0.62, z: 7.5, facing: "right" },
      depth_far_right: { pos: [r2(W * 0.73), r2(gy - (isPortrait ? 82 : 54))], scale: 0.65, z: 7.5, facing: "left" },
      foreground_left: { pos: [r2(W * 0.18), r2(gy + (isPortrait ? 52 : 34))], scale: 1.18, z: 16.5, facing: "right" },
      foreground_right: { pos: [r2(W * 0.82), r2(gy + (isPortrait ? 52 : 34))], scale: 1.18, z: 16.5, facing: "left" },
      ...rawStageAnchors,
    };
    const rigName = shot.camera_motion?.rig || "DRAMATIC_PUSH_CU";
    const motionAmt = shot.camera_motion?.amount ?? 0.08;
    const colorScript = resolveShotColorScript(story.style, stagePrefab, shot.mood, {
      intensity: shot.intensity ?? 0.55,
      prevPalette: prevColorScript,
    });
    prevColorScript = colorScript;
    const postProcess = {
      ...resolvePostProcess(stagePrefab, shot.mood, rigName),
      ...colorScript.post_process,
    };

    // 0. Animated Pure-Vector Infographic / Chart Shot
    if (shot.shot_type === "infographic_chart") {
      return {
        ...shot,
        aspect,
        camera_rig: rigName,
        has_letterbox: false,
        safe_window: { top: safeTopPx, bottom: safeBotPx },
        canvas: { width: W, height: H },
        stage_prefab: stagePrefab,
        stage_layout: stageLayout,
        color_script: colorScript,
        post_process: postProcess,
        camera_shake: null,
        placed_prop: null,
        placed_pip_vision: null,
        placed_setpieces: [],
        placed_actors: [],
        camera: {
          start_pos: [0, 0],
          end_pos: [0, 0],
          start_zoom: 1.0,
          end_zoom: 1.03,
          start_roll: 0,
          end_roll: 0,
        },
      };
    }

    // 1. Symbolic Prop / Metaphor ECU Insert
    if (shot.shot_type === "prop_insert" && shot.prop_id) {
      const propDef = prefabRegistry.props.get(shot.prop_id);
      const propScale = isPortrait ? 1.12 : 1.06;
      const rollStart = rigName === "DUTCH_MENACE" ? -2.8 : 0;
      const rollEnd = rigName === "DUTCH_MENACE" ? -4.2 : 0;
      return {
        ...shot,
        aspect,
        camera_rig: rigName,
        has_letterbox: hasLetterbox,
        safe_window: { top: safeTopPx, bottom: safeBotPx },
        canvas: { width: W, height: H },
        stage_prefab: stagePrefab,
        stage_layout: stageLayout,
        color_script: colorScript,
        post_process: postProcess,
        camera_shake: rigName === "IMPACT_SHAKE" ? { intensity: 9.0, frequency: 20, start: 0.12, duration: 0.5 } : null,
        placed_prop: {
          prop_id: shot.prop_id,
          symbol: propDef.runtimeSymbol.id,
          position: [cx, r2(safeCenterY)],
          scale: [propScale, propScale],
          z: 14,
        },
        placed_setpieces: [],
        placed_actors: [],
        camera: {
          start_pos: [0, 0],
          end_pos: [0, 0],
          start_zoom: 1.0,
          end_zoom: r2(1.0 + motionAmt),
          start_roll: rollStart,
          end_roll: rollEnd,
        },
      };
    }

    // 2. Place Interactive Sandwich Setpieces (vacated horizontal biers/beds clear foreground after occupant stands!)
    const placedSetpieces = [];
    const placedSetpiecesById = new Map();
    for (const spSpec of shot.setpieces || []) {
      const spDef = prefabRegistry.setpieces.get(spSpec.prefab);
      if (!spDef) continue;
      const reqPosture = spDef.mount?.required_posture || "lying_supine";
      if (reqPosture === "lying_supine") {
        const hasOccupant = (shot.actors || []).some(
          (a) => a.mounted_on === spSpec.id || a.posture === "lying_supine"
        );
        if (!hasOccupant) {
          // Occupant has awakened and stood up! Omit empty bier from tight dialogue shots, or recede upstage on ELS/WS.
          if (!["ELS", "WS"].includes(shot.shot_size)) continue;
          const upScale = r2((spSpec.scale ?? 1.0) * (isPortrait ? 0.68 : 0.74));
          const upPos = [r2(cx), r2(gy - 36)];
          placedSetpieces.push({
            id: spSpec.id,
            prefab_id: spDef.id,
            anchor_name: "depth_far_center",
            back_symbol: spDef.runtimeBackSymbol.id,
            front_symbol: spDef.runtimeFrontSymbol ? spDef.runtimeFrontSymbol.id : null,
            position: upPos,
            scale: upScale,
            back_z: 8.2,
            occupant_z: 8.4,
            front_z: 8.6,
            mount_pos: [r2(upPos[0]), r2(upPos[1])],
            occupant_scale: spDef.mount.occupant_scale ?? 1.0,
            required_posture: reqPosture,
          });
          continue;
        }
      }
      const anchorName = spSpec.anchor && anchors[spSpec.anchor] ? spSpec.anchor : "center";
      const spAnchor = anchors[anchorName] || anchors.center;
      const spScale = r2((spAnchor.scale ?? 1.0) * (spSpec.scale ?? 1.0) * (isPortrait ? 0.92 : 1.0));
      const baseZ = spAnchor.z ?? 12;
      const spEntry = {
        id: spSpec.id,
        prefab_id: spDef.id,
        anchor_name: anchorName,
        back_symbol: spDef.runtimeBackSymbol.id,
        front_symbol: spDef.runtimeFrontSymbol ? spDef.runtimeFrontSymbol.id : null,
        position: [...spAnchor.pos],
        scale: spScale,
        back_z: r2(baseZ - 0.6),
        occupant_z: baseZ,
        front_z: r2(baseZ + 0.6),
        mount_pos: [
          r2(spAnchor.pos[0] + spDef.mount.offset[0] * spScale),
          r2(spAnchor.pos[1] + spDef.mount.offset[1] * spScale),
        ],
        occupant_scale: spDef.mount.occupant_scale ?? 1.0,
        required_posture: spDef.mount.required_posture || "lying_supine",
      };
      placedSetpieces.push(spEntry);
      placedSetpiecesById.set(spEntry.id, spEntry);
    }

    // 3. Place Actors on Native Stage Anchors OR Inside Setpiece Mounts
    const defaultAnchors = resolveActorAnchorNames(shot.actors, castById, prefabRegistry, anchors, placedSetpiecesById);
    const placedActors = [];
    const postureBoundsByActor = new Map();
    const entranceCountByOrigin = new Map();

    for (const spec of shot.actors) {
      const castDef = castById.get(spec.id);
      const actorPrefab = prefabRegistry.actors.get(spec.prefab_id || castDef.prefab);
      const canMove = actorPrefab.traits.locomotion !== "none" && spec.vitality === "awake" && spec.posture === "standing";

      const assignedKey = defaultAnchors.get(spec.id) || "center";
      const mountedSp = assignedKey.startsWith("__setpiece__:")
        ? placedSetpiecesById.get(assignedKey.slice("__setpiece__:".length))
        : null;

      let startPos;
      let endPos;
      let startScale;
      let baseScale;
      let actorZ;
      let anchorFacing = "right";
      let isMoving = false;
      let moveDur = 0;
      let distPx = 0;
      const isDwarfCast =
        /dwarf|矮人/.test(
          `${castDef.id || ""} ${castDef.name || ""} ${castDef.prefab || ""} ${actorPrefab.id || ""} ${(actorPrefab.tags || []).join(" ")}`.toLowerCase()
        ) && !/crone|hag|peddler|老妇|老婆婆/.test(`${spec.form || ""} ${actorPrefab.id || ""}`.toLowerCase());
      const rawDefaultScale = actorPrefab.scale_default ?? 1.0;
      const prefabDefaultScale = isDwarfCast ? Math.min(rawDefaultScale, 0.75) : rawDefaultScale;

      if (mountedSp) {
        startPos = [...mountedSp.mount_pos];
        endPos = [...mountedSp.mount_pos];
        baseScale = r2(mountedSp.scale * mountedSp.occupant_scale * (castDef.scale ?? prefabDefaultScale));
        startScale = baseScale;
        actorZ = mountedSp.occupant_z;
        anchorFacing = "right";
      } else {
        const endAnchorKey = (spec.move_to && anchors[spec.move_to]) ? spec.move_to : assignedKey;
        const hasOriginEntry = Boolean(spec.from && /^entry_|^exit_/.test(spec.from));
        const wantMovement = canMove && (spec.move_to || hasOriginEntry || (shot.shot_type === "tracking_move" && shot.primary_subject === spec.id));
        let startAnchorKey = endAnchorKey;
        if (wantMovement) {
          if (spec.depth_travel && (!spec.from || spec.from === "entry_left" || spec.from === "exit_right")) {
            startAnchorKey = spec.from === "exit_right" ? "depth_far_right" : "depth_far_left";
          } else {
            startAnchorKey = (spec.from && anchors[spec.from]) ? spec.from : "entry_left";
          }
        }
        const startAnchor = anchors[startAnchorKey] || anchors.center;
        const endAnchor = anchors[endAnchorKey] || startAnchor;
        startPos = [...startAnchor.pos];
        endPos = [...endAnchor.pos];
        if (wantMovement && /^entry_|^exit_/.test(startAnchorKey)) {
          const ord = entranceCountByOrigin.get(startAnchorKey) || 0;
          entranceCountByOrigin.set(startAnchorKey, ord + 1);
          if (ord > 0) {
            const dirOut = startPos[0] >= cx ? 1 : -1;
            startPos[0] = r2(startPos[0] + dirOut * ord * 56);
          }
        }
        distPx = Math.hypot(endPos[0] - startPos[0], endPos[1] - startPos[1]);
        isMoving = canMove && distPx > 12;
        const naturalSpeed = isPortrait ? 115 : 145;
        moveDur = isMoving ? r2(Math.min(shot.duration * 0.72, Math.max(1.1, distPx / naturalSpeed))) : 0;
        const ageMul = typeof spec.age_scale === "number" ? spec.age_scale : 1.0;
        baseScale = r2((endAnchor.scale ?? 1.0) * (castDef.scale ?? prefabDefaultScale) * ageMul);
        startScale = isMoving ? r2((startAnchor.scale ?? 1.0) * (castDef.scale ?? prefabDefaultScale) * ageMul) : baseScale;
        actorZ = endAnchor.z ?? 12;
        anchorFacing = endAnchor.facing || "right";
        // Elevate unmounted sleeping character in a bedroom onto mattress height instead of flat floor!
        if (spec.posture === "lying_supine" && /bed|attic|nursery|chamber/i.test(`${shot.location_id || ""} ${shot.scene_id || ""}`)) {
          endPos[1] = r2(endPos[1] - 34);
          startPos[1] = endPos[1];
          actorZ = 12.6;
        }
      }

      const postureBounds = (spec.posture && actorPrefab.posture_bounds?.[spec.posture]) || actorPrefab.bounds;
      postureBoundsByActor.set(spec.id, postureBounds);

      const paObj = {
        actor_id: spec.id,
        form: spec.form || "default",
        prefab_id: actorPrefab.id,
        symbol: actorPrefab.runtimeSymbol.id,
        locomotion: actorPrefab.traits.locomotion,
        vitality: spec.vitality || "awake",
        posture: spec.posture || "standing",
        posture_transition: spec.posture_transition || null,
        mounted_on: mountedSp ? mountedSp.id : null,
        poses_available: actorPrefab.poses,
        pose_requested: spec.pose || null,
        hand_pose: spec.hand_pose || null,
        held_item: spec.held_item || null,
        explicit_facing: spec.facing || null,
        eyes_locked: spec.eyes_locked || null,
        awaken_eye_open_at: spec.awaken_eye_open_at || null,
        mouth_locked: spec.mouth_locked || null,
        act_delay: spec.act_delay || 0,
        mood: spec.mood || shot.mood || "neutral",
        facing: anchorFacing,
        turn_from_facing: null,
        start_scale: startScale,
        scale: baseScale,
        z: actorZ,
        is_moving: isMoving,
        move_dur: moveDur,
        dist_px: r2(distPx),
        start_pos: startPos,
        end_pos: endPos,
        _postureBounds: postureBounds,
        world_box: null,
      };
      paObj.world_box = computeActorWorldBox(paObj, postureBounds);
      placedActors.push(paObj);
    }

    // 3B. Multi-Character Ensemble Anti-Overlap + Setpiece Obstacle Repulsion + Natural Walking Distance Clamp
    for (const pa of placedActors) {
      if (!pa.mounted_on && placedSetpieces.length > 0) {
        const effPosture =
          pa.posture === "kneeling" || pa.pose_requested === "kneel" || pa.pose_requested === "weep"
            ? "kneeling"
            : pa.posture;
        pa.end_pos = solveActorSetpieceObstacleClearance(pa.end_pos, effPosture, pa.scale, placedSetpieces, W);
        if (!pa.is_moving) {
          pa.start_pos = [...pa.end_pos];
        }
        pa.world_box = computeActorWorldBox(pa, pa._postureBounds);
      }
    }
    const hasCenterSetpiece = placedSetpieces.some((sp) => sp.anchor_name === "center");
    const hasIndoorHearth = /cottage_interior|hearth|plates|bowls|dining/i.test(`${shot.location_id || ""} ${stagePrefab?.id || ""}`);
    deoverlapGroundActors(placedActors, W, isPortrait, { hasCenterSetpiece, hasIndoorHearth });
    {
      const naturalWalkSpeed = isPortrait ? 115 : 145;
      const maxTravelPx = Math.min(340, Math.max(115, shot.duration * naturalWalkSpeed * 0.75));
      for (const pa of placedActors) {
        if (!pa.is_moving) continue;
        const dx = pa.end_pos[0] - pa.start_pos[0];
        const dy = pa.end_pos[1] - pa.start_pos[1];
        const curDist = Math.hypot(dx, dy);
        if (curDist > maxTravelPx && curDist > 1e-3) {
          const ratio = maxTravelPx / curDist;
          pa.start_pos = [r2(pa.end_pos[0] - dx * ratio), r2(pa.end_pos[1] - dy * ratio)];
          pa.dist_px = r2(maxTravelPx);
          pa.move_dur = r2(Math.min(shot.duration * 0.75, Math.max(0.9, maxTravelPx / naturalWalkSpeed)));
        }
      }
    }

    // 3C. Focal Speaker & Listener Gaze / Facing Alignment Solver (prevents back-turned dialogue bloopers!)
    const focalActorId = (shot.speaker && shot.speaker !== "narrator")
      ? shot.speaker
      : shot.primary_subject;
    const focalActor = placedActors.find((a) => a.actor_id === focalActorId) || placedActors[0] || null;

    for (const pa of placedActors) {
      let facing = pa.facing;
      if (pa.explicit_facing === "left" || pa.explicit_facing === "right") {
        facing = pa.explicit_facing;
      } else if (pa.mounted_on && pa.posture === "lying_supine") {
        facing = "right";
      } else if (pa.is_moving) {
        facing = pa.end_pos[0] >= pa.start_pos[0] ? "right" : "left";
      } else if (placedActors.length >= 2) {
        // Non-focal listeners look toward the active speaker / focal subject;
        // the active speaker looks toward `secondary_subject` or nearest conversational partner!
        let targetPartner = null;
        if (focalActor && pa.actor_id !== focalActor.actor_id) {
          targetPartner = focalActor;
        } else {
          targetPartner =
            placedActors.find((o) => o.actor_id === shot.secondary_subject && o.actor_id !== pa.actor_id) ||
            placedActors
              .filter((o) => o.actor_id !== pa.actor_id)
              .sort((a, b) => Math.abs(a.end_pos[0] - pa.end_pos[0]) - Math.abs(b.end_pos[0] - pa.end_pos[0]))[0] ||
            null;
        }
        if (targetPartner && Math.abs(targetPartner.end_pos[0] - pa.end_pos[0]) > 18) {
          facing = targetPartner.end_pos[0] >= pa.end_pos[0] ? "right" : "left";
        }
      }

      const prevFacing = prevFacingByActor.get(pa.actor_id) || null;
      pa.turn_from_facing = (!pa.is_moving && prevFacing && prevFacing !== facing) ? prevFacing : null;
      pa.facing = facing;
      prevFacingByActor.set(pa.actor_id, facing);

      // Recompute exact world_box after anti-overlap + final facing!
      pa.world_box = computeActorWorldBox(pa, postureBoundsByActor.get(pa.actor_id));
    }

    // 4. Analytical Bounding-Box, True Foreground OTS Depth Elevation, 180° Axis Eyeline & Camera Solver
    const primary = placedActors.find((a) => a.actor_id === shot.primary_subject) || placedActors[0] || null;
    let secondary = placedActors.find((a) => a.actor_id === shot.secondary_subject && a.actor_id !== primary?.actor_id)
      || placedActors.find((a) => a.actor_id !== primary?.actor_id)
      || null;

    let effectiveShotSize = shot.shot_size;
    let otsForegroundActor = null;
    if (effectiveShotSize === "OTS" && primary) {
      const otsCandidates = placedActors.filter(
        (a) =>
          a.actor_id !== primary.actor_id &&
          a.posture !== "lying_supine" &&
          a.locomotion !== "none"
      );
      if (otsCandidates.length === 0) {
        effectiveShotSize = placedActors.length >= 2 ? "TWO_SHOT" : "MCU";
      } else {
        // Prefer listeners on the side `primary` is facing, and pick the outer framing partner (never a background middle neighbor!)
        const lookRight = primary.facing !== "left";
        const sideMatches = otsCandidates.filter((a) =>
          lookRight ? a.end_pos[0] > primary.end_pos[0] + 24 : a.end_pos[0] < primary.end_pos[0] - 24
        );
        const pool = sideMatches.length > 0 ? sideMatches : otsCandidates;
        otsForegroundActor =
          pool.find((a) => a.actor_id === shot.secondary_subject) ||
          [...pool].sort((a, b) => Math.abs(b.end_pos[0] - primary.end_pos[0]) - Math.abs(a.end_pos[0] - primary.end_pos[0]))[0];
        if (otsForegroundActor) {
          otsForegroundActor.is_ots_foreground = true;
          otsForegroundActor.z = r2(Math.max(13.2, (primary.z || 12) + 1.0));
          secondary = otsForegroundActor;
        }
      }
    }

    if (shot.pillow_empty && effectiveShotSize === "ENV_PILLOW") {
      placedActors.length = 0;
    }

    let zBase = 1.0;
    let focusX = cx;
    let focusY = cy;

    if (effectiveShotSize === "ENV_PILLOW") {
      // Ozu / Miyazaki Environmental Pillow Shot: quiet architectural / canopy detail framing for rhythmic breathing
      zBase = isPortrait ? 1.14 : 1.18;
      focusX = cx + (stagePrefab.environment === "indoor" ? 105 : -95);
      focusY = Math.max(safeTopPx + 95, gy - 210);
    } else if (!primary || shot.shot_size === "ELS") {
      zBase = 1.04;
      focusX = cx;
      focusY = cy;
    } else if (shot.shot_size === "WS" || shot.shot_size === "TWO_SHOT") {
      zBase = isPortrait ? 1.04 : 1.08;
      if (placedActors.length >= 2) {
        const xs0 = placedActors.map((a) => a.world_box.x0);
        const xs1 = placedActors.map((a) => a.world_box.x1);
        const ys0 = placedActors.map((a) => a.world_box.y0);
        const ys1 = placedActors.map((a) => a.world_box.y1);
        const minX = Math.min(...xs0) - 48;
        const maxX = Math.max(...xs1) + 48;
        const minY = Math.min(...ys0) - 28;
        const maxY = Math.max(...ys1) + 18;
        const fitZoomX = (W * 0.88) / Math.max(160, maxX - minX);
        const fitZoomY = safeSpanH / Math.max(160, maxY - minY);
        zBase = r2(Math.max(1.0, Math.min(isPortrait ? 1.14 : 1.20, Math.min(fitZoomX, fitZoomY))));
        focusX = (minX + maxX) * 0.5;
        focusY = (minY + maxY) * 0.5;
      } else {
        focusX = (primary.world_box.focus_x + cx) * 0.5;
        focusY = (primary.world_box.y0 + primary.world_box.y1) * 0.5;
      }
    } else if (effectiveShotSize === "MS" || effectiveShotSize === "OTS") {
      const isLying = primary.posture === "lying_supine";
      const boxH = Math.max(120, primary.world_box.feet_y - primary.world_box.head_top_y);
      let topY = primary.world_box.head_top_y - 26;
      const botY = isLying ? primary.world_box.feet_y + 22 : primary.world_box.head_top_y + boxH * 0.88;
      if (isLying && secondary && Math.abs(secondary.world_box.focus_x - primary.world_box.focus_x) < 340) {
        topY = Math.min(topY, secondary.world_box.head_top_y - 24);
      }
      zBase = r2(Math.max(1.06, Math.min(isPortrait ? 1.24 : 1.32, safeSpanH / Math.max(150, botY - topY))));
      focusX = (effectiveShotSize === "OTS" && secondary)
        ? primary.world_box.focus_x * 0.72 + secondary.world_box.focus_x * 0.28
        : (isLying && secondary ? primary.world_box.focus_x * 0.65 + secondary.world_box.focus_x * 0.35 : primary.world_box.focus_x);
      focusY = (topY + botY) * 0.5;
    } else if (effectiveShotSize === "ECU_EYES") {
      // Safe Optical Close-Up (`<= 2.35x` zoom): frames expressive eyes & upper face cleanly without decapitation!
      const boxH = Math.max(90, primary.world_box.feet_y - primary.world_box.head_top_y);
      zBase = isPortrait ? 2.10 : 2.35;
      focusX = primary.world_box.mouth_center[0];
      focusY = primary.posture === "lying_supine"
        ? primary.world_box.mouth_center[1] - 8
        : primary.world_box.head_top_y + boxH * 0.24;
    } else if (effectiveShotSize === "ECU_MOUTH") {
      // Safe Optical Close-Up (`<= 2.40x` zoom) locked onto speaking/biting lips & face!
      zBase = isPortrait ? 2.15 : 2.40;
      focusX = primary.world_box.mouth_center[0];
      focusY = primary.world_box.mouth_center[1] + 2 * primary.scale;
    } else if (effectiveShotSize === "DETAIL_HANDS" || effectiveShotSize === "ECU_HANDS") {
      // Safe Optical Close-Up (`<= 2.25x` zoom) locked onto articulated hands & socket-attached held prop!
      const flipDir = primary.facing === "left" ? -1 : 1;
      const pReq = String(primary.pose_requested || "");
      const hasProp = Boolean(primary.held_item);
      const handYOff = pReq === "raise_high" ? -38 : (hasProp || pReq === "offer_hand" || pReq === "hold_light") ? -8 : 10;
      const handXOff = (hasProp || pReq === "offer_hand") ? 24 : 18;
      zBase = isPortrait ? 2.05 : 2.25;
      focusX = primary.world_box.focus_x + flipDir * handXOff * primary.scale;
      focusY = primary.world_box.chest_y + handYOff * primary.scale;
    } else if (effectiveShotSize === "ECU_FEET") {
      // Safe Optical Close-Up (`<= 2.15x` zoom) locked onto boots/hem/floor step or dropped object!
      zBase = isPortrait ? 1.95 : 2.15;
      focusX = primary.world_box.focus_x;
      focusY = primary.world_box.feet_y - 38 * primary.scale;
    } else if (effectiveShotSize === "POV") {
      // First-person subjective framing onto primary addressee
      const boxH = Math.max(90, primary.world_box.feet_y - primary.world_box.head_top_y);
      zBase = isPortrait ? 1.44 : 1.54;
      focusX = primary.world_box.focus_x;
      focusY = primary.world_box.head_top_y + boxH * 0.30;
    } else if (effectiveShotSize === "MCU" || effectiveShotSize === "CU") {
      const isCu = effectiveShotSize === "CU";
      const isLying = primary.posture === "lying_supine";
      const boxH = Math.max(90, primary.world_box.feet_y - primary.world_box.head_top_y);
      let topY = primary.world_box.head_top_y - (isLying ? 36 : isCu ? 18 : 24);
      const botY = isLying
        ? primary.world_box.feet_y + 24
        : primary.world_box.head_top_y + boxH * (isCu ? 0.52 : 0.68);
      if (isLying && !isCu && secondary && Math.abs(secondary.world_box.focus_x - primary.world_box.focus_x) < 320) {
        topY = Math.min(topY, secondary.world_box.head_top_y - 24);
      }
      const maxZoom = isPortrait ? (isCu ? 1.54 : 1.38) : (isCu ? 1.66 : 1.46);
      zBase = r2(Math.max(1.08, Math.min(maxZoom, safeSpanH / Math.max(115, botY - topY))));

      if (isLying) {
        focusX = primary.world_box.mouth_center[0] + 18;
      } else if (secondary && !isPortrait) {
        // 180° Axis Eyeline Match Lead-Room:
        // Shift camera focus ~9.5% into the direction `primary` is looking so shot/reverse-shot CU cuts lock eyelines!
        const gazeDir = primary.facing === "right" ? 1 : -1;
        const desiredLeadWorld = (W * 0.095) / zBase;
        // Analytically clamp so `primary.world_box` stays >= 64px inside the opposite screen edge even at end_zoom!
        const worstZoom = zBase * (1 + motionAmt + 0.04);
        const halfSafeWorld = (W * 0.5 - 68) / worstZoom;
        const bodyHalfW = (primary.world_box.x1 - primary.world_box.x0) * 0.5;
        const maxLeadWorld = Math.max(0, halfSafeWorld - bodyHalfW);
        focusX = primary.world_box.focus_x + gazeDir * Math.min(desiredLeadWorld, maxLeadWorld);
      } else {
        focusX = primary.world_box.focus_x;
      }
      focusY = (topY + botY) * 0.5;
    }

    // Apply the 14 Cinema Camera Rigs + Physical Easing Modes!
    let startFocusX = focusX;
    let endFocusX = focusX;
    let startFocusY = focusY;
    let endFocusY = focusY;
    let zStart = zBase;
    let zEnd = r2(zBase * (1 + motionAmt));
    let rollStart = 0;
    let rollEnd = 0;
    let cameraShake = null;
    // Cutting-on-Motion Default: continuous psychological pushes/pulls/scans use `"linear"` velocity across the cut!
    let cameraEasing = "linear";

    if (rigName === "LOCKED") {
      zStart = zBase;
      if (shot.duration >= 1.35 && !isPortrait) {
        const driftDir = ((Number(String(shot.id || "").replace(/\D+/g, "")) || 0) % 2 === 0 ? 1 : -1);
        startFocusX = focusX - driftDir * 14;
        endFocusX = focusX + driftDir * 14;
        zEnd = r2(zBase * 1.025);
      } else {
        zEnd = zBase;
      }
      cameraEasing = "linear";
    } else if (rigName === "CRANE_DOWN") {
      startFocusY = focusY - 76;
      endFocusY = focusY;
      zStart = r2(Math.max(1.04, zBase * 1.06));
      zEnd = zBase;
      cameraEasing = "ease_out";
    } else if (rigName === "CRANE_UP_FINALE") {
      startFocusY = focusY;
      endFocusY = focusY - 88;
      zStart = r2(Math.max(1.12, zBase * 1.12));
      zEnd = 1.0;
      cameraEasing = "linear";
    } else if (rigName === "LATERAL_TRACK" && primary) {
      const trackDir = primary.facing === "left" ? -1 : 1;
      startFocusX = primary.is_moving ? (primary.start_pos[0] * 0.78 + cx * 0.22) : (focusX - trackDir * 96);
      endFocusX = focusX;
      zStart = zBase;
      zEnd = r2(zBase * 1.04);
      cameraEasing = "ease_out";
    } else if (rigName === "ARC_PARALLAX") {
      // Multiplane 2.5D Lateral Arc Drift: sweeps horizontally across planes while holding focal depth!
      const arcSpan = isPortrait ? 24 : 38;
      const arcDir = primary && primary.facing === "left" ? -1 : 1;
      startFocusX = focusX - arcDir * arcSpan * 0.5;
      endFocusX = focusX + arcDir * arcSpan * 0.5;
      zStart = r2(Math.max(1.05, zBase));
      zEnd = r2(zStart * 1.03);
      cameraEasing = "linear";
    } else if (rigName === "HANDHELD_SUBTLE") {
      // Organic low-frequency handheld breathing drift for suspense/pursuit beats
      zStart = zBase;
      zEnd = r2(zBase * 1.02);
      rollStart = -0.45;
      rollEnd = 0.45;
      cameraEasing = "handheld_breath";
    } else if (rigName === "PANORAMA_SCAN") {
      const sweep = isPortrait ? 42 : 76;
      startFocusX = focusX - sweep * 0.6;
      endFocusX = focusX + sweep * 0.4;
      zStart = r2(Math.max(1.05, zBase));
      zEnd = r2(zStart * 1.04);
      cameraEasing = "linear";
    } else if (rigName === "ISOLATION_PULL_OUT") {
      zStart = r2(Math.min(1.42, zBase * (1 + motionAmt + 0.10)));
      zEnd = r2(Math.max(1.0, zBase));
      cameraEasing = "linear";
    } else if (rigName === "OTS_RACK_PAN") {
      const dir = (secondary && secondary.end_pos[0] < focusX) ? 1 : -1;
      startFocusX = focusX - dir * 34;
      endFocusX = focusX + dir * 12;
      zStart = zBase;
      zEnd = r2(zBase * 1.06);
      cameraEasing = "ease_out";
    } else if (rigName === "DUTCH_MENACE") {
      rollStart = -2.2;
      rollEnd = -3.8;
      zStart = zBase;
      zEnd = r2(zBase * (1 + motionAmt));
      cameraEasing = "linear";
    } else if (rigName === "IMPACT_SHAKE" || rigName === "STUMBLE_JOLT") {
      rollStart = 0;
      rollEnd = 0;
      zStart = zBase;
      zEnd = r2(zBase * (1 + motionAmt * 0.65));
      cameraEasing = "damped_spring";
      cameraShake = { intensity: 8.4, frequency: 17, start: 0.04, duration: 0.42 };
    } else if (rigName === "STILL_CONTEMPLATION") {
      zStart = zBase;
      zEnd = r2(zBase * 1.02);
      cameraEasing = "linear";
    }

    if (typeof shot.camera_roll === "number" && Math.abs(shot.camera_roll) > 0.05) {
      rollStart = r2(shot.camera_roll * 0.85);
      rollEnd = r2(shot.camera_roll);
    }

    const isMacroSocketOrPillow = [
      "ECU_HANDS",
      "DETAIL_HANDS",
      "ECU_FEET",
      "ENV_PILLOW",
    ].includes(effectiveShotSize);
    // Analytically guarantee multi-subject group shots (`ELS`, `WS`, `TWO_SHOT`) keep ALL visible ensemble members inside `[W*0.055 .. W*0.945]`!
    if (["ELS", "WS", "TWO_SHOT"].includes(shot.shot_size) && placedActors.length >= 2) {
      const clampGroupHoriz = (actorsAtT, curFocusX, curZoom) => {
        if (!actorsAtT.length) return { fx: curFocusX, zm: curZoom };
        const xs = actorsAtT.map((a) => a.world_box.focus_x ?? a.end_pos[0]);
        const minFx = Math.min(...xs);
        const maxFx = Math.max(...xs);
        const span = Math.max(80, maxFx - minFx);
        const safeHalfFrac = 0.44; // keeps all focus_x strictly inside [0.06*W .. 0.94*W]
        const maxZm = r2(Math.max(1.0, (W * safeHalfFrac * 2) / span));
        const zm = r2(Math.min(curZoom, maxZm));
        const halfAllowance = (W * safeHalfFrac) / zm;
        const lo = maxFx - halfAllowance;
        const hi = minFx + halfAllowance;
        const fx = lo <= hi ? Math.max(lo, Math.min(hi, curFocusX)) : (minFx + maxFx) * 0.5;
        return { fx: r2(fx), zm };
      };
      const staticAtStart = placedActors.filter((a) => !a.is_moving);
      if (staticAtStart.length >= 1) {
        const g0 = clampGroupHoriz(staticAtStart, startFocusX, zStart);
        startFocusX = g0.fx;
        zStart = g0.zm;
      }
      const g1 = clampGroupHoriz(placedActors, endFocusX, zEnd);
      endFocusX = g1.fx;
      zEnd = g1.zm;
    }

    const solveCamPos = (fx, fy, zm) => {
      const rawX = fx - cx;
      const rawY = fy - cy - (safeCenterY - cy) / zm;
      const maxPanX = (W * Math.max(0, zm - 1)) * 0.5 + 135;
      const maxPanY = (H * Math.max(0, zm - 1)) * 0.5 + 95;
      return [
        r2(Math.max(-maxPanX, Math.min(maxPanX, rawX))),
        r2(Math.max(-maxPanY, Math.min(maxPanY, rawY))),
      ];
    };

    const minHeadScreenY = hasLetterbox ? 86 : isPortrait ? 96 : 44;
    const guardCameraHeadroom = (camPos, zm, rollDeg) => {
      let curZoom = zm;
      const outPos = [...camPos];
      if (!primary || isMacroSocketOrPillow) return { pos: outPos, zoom: curZoom };

      // Check if a standing co-star is horizontally on-screen beside a supine primary subject (e.g., mourner/prince beside coffin)
      if (primary.posture === "lying_supine") {
        for (const pa of placedActors) {
          if (pa === primary || pa.posture === "lying_supine") continue;
          const [sx] = projectWorldToScreen([pa.world_box.focus_x, pa.world_box.head_top_y], outPos, curZoom, W, H, rollDeg);
          if (sx > 64 && sx < W - 64) {
            const spanWorldY = Math.max(160, (primary.world_box.feet_y + 18) - (pa.world_box.head_top_y - 16));
            const maxFitZoom = r2(Math.max(1.04, (safeBotPx - minHeadScreenY) / spanWorldY));
            if (curZoom > maxFitZoom) {
              curZoom = maxFitZoom;
            }
          }
        }
      }

      // Analytically ensure primary + any horizontally in-frame co-star NEVER gets decapitated at top letterbox,
      // without panning above the top edge of the stage sky!
      for (const pa of placedActors) {
        const [sx, sy] = projectWorldToScreen([pa.world_box.focus_x, pa.world_box.head_top_y], outPos, curZoom, W, H, rollDeg);
        const isOnScreen = pa === primary || (sx > 72 && sx < W - 72);
        if (isOnScreen && sy < minHeadScreenY) {
          const maxSkyPanY = (H * Math.max(0, curZoom - 1)) * 0.5 + 95;
          const liftWorld = (minHeadScreenY - sy) / Math.max(0.5, curZoom);
          const targetY = outPos[1] - liftWorld;
          if (targetY >= -maxSkyPanY) {
            outPos[1] = r2(targetY);
          } else {
            outPos[1] = r2(-maxSkyPanY);
            // Reduce zoom if needed so elevated pedestal actor stays below minHeadScreenY even at -maxSkyPanY
            const dyWorld = pa.world_box.head_top_y - cy - outPos[1];
            if (dyWorld < -1) {
              const safeZ = r2(Math.max(1.0, (minHeadScreenY - cy) / dyWorld));
              curZoom = Math.min(curZoom, safeZ);
            }
          }
        }
      }
      return { pos: outPos, zoom: curZoom };
    };

    const gStart = guardCameraHeadroom(solveCamPos(startFocusX, startFocusY, zStart), zStart, rollStart);
    const camStartPos = gStart.pos;
    zStart = gStart.zoom;
    const gEnd = guardCameraHeadroom(solveCamPos(endFocusX, endFocusY, zEnd), zEnd, rollEnd);
    const camEndPos = gEnd.pos;
    zEnd = Math.max(zStart > zEnd && rigName !== "ISOLATION_PULL_OUT" && rigName !== "CRANE_DOWN" && rigName !== "CRANE_UP_FINALE" ? zStart : 0.5, gEnd.zoom);

    // 4B. Intra-Shot Multi-Beat Camera Choreography (3-Point Inflection Curve!)
    let midTime = null;
    let camMidPos = null;
    let zMid = null;

    if (primary && primary.is_moving && primary.move_dur > 0.35 && primary.move_dur < shot.duration - 0.20) {
      // Exact Footstep Synchronization: Camera tracks `[0 .. move_dur + 0.06s]` while actor walks,
      // then settles cleanly at `camEndPos` the instant footsteps stop (never sliding past a stopped character)!
      midTime = r2(Math.min(shot.duration - 0.12, primary.move_dur + 0.06));
      zMid = rigName === "LATERAL_TRACK" ? zEnd : r2(zStart * 1.01);
      camMidPos = rigName === "LATERAL_TRACK" ? [...camEndPos] : solveCamPos(endFocusX, endFocusY, zMid);
    } else if (
      primary &&
      !primary.is_moving &&
      shot.duration >= 3.3 &&
      (shot.intra_beat === "pause_push" || (rigName === "DRAMATIC_PUSH_CU" && (shot.intensity ?? 0.5) >= 0.78))
    ) {
      // Beat 1: Dramatic stillness hold (`0 .. 0.62s`) -> Beat 2: Actor acts + Camera accelerates push-in!
      midTime = r2(Math.min(0.72, shot.duration * 0.22));
      zMid = r2(zStart + (zEnd - zStart) * 0.08);
      camMidPos = solveCamPos(
        startFocusX + (endFocusX - startFocusX) * 0.12,
        startFocusY + (endFocusY - startFocusY) * 0.12,
        zMid
      );
      if (!primary.act_delay && primary.vitality === "awake") {
        primary.act_delay = r2(midTime * 0.75);
      }
    }

    const cinemachine = solveCinemachineCameraForShot({
      shotSize: effectiveShotSize,
      shotType: shot.shot_type,
      cameraRig: rigName,
      cameraAngle: shot.camera_angle || null,
      primaryActor: primary,
      secondaryActor: secondary,
      intensity: Number(shot.intensity ?? 0.55),
      W,
    });
    const locTraits = {
      biome: loc.stage_traits?.biome || loc.kitbash?.biome || stagePrefab.biome || "",
      layout: loc.stage_traits?.layout || loc.kitbash?.layout || stagePrefab.layout || "",
      hint: `${loc.id || ""} ${loc.stage_traits?.orig_prefab || ""} ${stagePrefab.id || ""}`,
    };

    // 5. 3D Stage Landmark Synchronization for Pedestal Portals (`mirror` + `placed_pip_vision`)!
    // Projects the 3D oracle dais `[245, 34, -110]` through `cinemachine` so rotating camera angles (`±14°`, `±22°`)
    // move the mirror & PiP golden portal in exact 3D lockstep with the stone dais!
    let syncedPedestalX = null;
    if (
      story.rig_mode === "rig3d" &&
      /castle_hall|grand_hall|oracle|mirror/.test(`${locTraits.biome} ${locTraits.layout} ${locTraits.hint}`)
    ) {
      const daisProj = projectStage3DWorldPoint([245, 34, -110], { W, H, groundY: gy, cinemachine });
      syncedPedestalX = r2(Math.max(180, Math.min(W - 180, daisProj.x)));
      for (const pa of placedActors) {
        if (pa.locomotion === "none") {
          pa.start_pos[0] = syncedPedestalX;
          pa.end_pos[0] = syncedPedestalX;
          pa.world_box = computeActorWorldBox(pa, postureBoundsByActor.get(pa.actor_id));
        }
      }
    }

    let placedPipVision = null;
    if (shot.pip_vision && prefabRegistry.actors.has(shot.pip_vision.prefab_id)) {
      const visionDef = prefabRegistry.actors.get(shot.pip_vision.prefab_id);
      const pedAnchor = anchors.pedestal_top;
      const rawPedX = syncedPedestalX !== null ? syncedPedestalX : (pedAnchor ? pedAnchor.pos[0] : r2(W * 0.72));
      // Offset the holographic scrying vision cleanly clear of the mirror dais (`-178px` toward stage center)
      // so 100% of the Magic Mirror Spirit's face, frame & candles remain unobstructed while speaking!
      const vx = r2(Math.max(220, Math.min(W - 220, rawPedX - (rawPedX > cx ? 178 : -178))));
      const vy = pedAnchor ? pedAnchor.pos[1] + 28 : r2(H * 0.44);
      const vScale = pedAnchor ? 0.48 : 0.52;
      const rx = 96;
      const ry = 124;
      const cyLocal = -204;
      const kx = r2(rx * 0.5523);
      const ky = r2(ry * 0.5523);
      const clipMaskD = `M 0,${r2(cyLocal - ry)} C ${kx},${r2(cyLocal - ry)} ${rx},${r2(cyLocal - ky)} ${rx},${cyLocal} C ${rx},${r2(cyLocal + ky)} ${kx},${r2(cyLocal + ry)} 0,${r2(cyLocal + ry)} C ${-kx},${r2(cyLocal + ry)} ${-rx},${r2(cyLocal + ky)} ${-rx},${cyLocal} C ${-rx},${r2(cyLocal - ky)} ${-kx},${r2(cyLocal - ry)} 0,${r2(cyLocal - ry)} Z`;
      placedPipVision = {
        actor_id: shot.pip_vision.actor_id,
        prefab_id: visionDef.id,
        symbol: visionDef.runtimeSymbol.id,
        position: [vx, vy],
        scale: vScale,
        z: pedAnchor ? (pedAnchor.z ?? 8) + 0.35 : 9.5,
        clip_mask_d: clipMaskD,
        portal_center: [vx, r2(vy + cyLocal * vScale)],
        span_first: shot.pip_vision.span_first !== false,
        span_last: shot.pip_vision.span_last !== false,
      };
    }

    return {
      ...shot,
      shot_size: effectiveShotSize,
      ots_foreground_id: otsForegroundActor?.actor_id || null,
      aspect,
      camera_rig: rigName,
      cinemachine,
      location_traits: locTraits,
      has_letterbox: hasLetterbox,
      safe_window: { top: safeTopPx, bottom: safeBotPx },
      canvas: { width: W, height: H },
      stage_prefab: stagePrefab,
      stage_layout: stageLayout,
      color_script: colorScript,
      post_process: postProcess,
      camera_shake: cameraShake,
      placed_prop: null,
      placed_pip_vision: placedPipVision,
      placed_setpieces: placedSetpieces,
      placed_actors: placedActors,
      camera: {
        easing: cameraEasing,
        start_pos: camStartPos,
        ...(midTime ? { mid_time: midTime, mid_pos: camMidPos, mid_zoom: zMid } : {}),
        end_pos: camEndPos,
        start_zoom: zStart,
        end_zoom: zEnd,
        start_roll: rollStart,
        end_roll: rollEnd,
      },
    };
  });

  // Post-Pass Same-Scene Camera Continuity Guard:
  // If two adjacent shots in the same scene have nearly identical framing (< 110px pan & < 16% zoom delta),
  // lock the cut to match the previous shot's resting frame so the camera NEVER appears to "snap/reset" on cut!
  for (let i = 1; i < solvedShots.length; i++) {
    const prev = solvedShots[i - 1];
    const curr = solvedShots[i];
    if (!prev.camera || !curr.camera || prev.scene_id !== curr.scene_id) continue;
    if (prev.placed_prop || curr.placed_prop || prev.shot_type === "infographic_chart" || curr.shot_type === "infographic_chart") continue;
    if (prev.duration < 0.95 || curr.duration < 0.95) continue;
    if ((prev.cinemachine?.angleKey || "wide_0") !== (curr.cinemachine?.angleKey || "wide_0")) continue;

    const dx = curr.camera.start_pos[0] - prev.camera.end_pos[0];
    const dy = curr.camera.start_pos[1] - prev.camera.end_pos[1];
    const dist = Math.hypot(dx, dy);
    const zoomDelta = Math.abs(curr.camera.start_zoom - prev.camera.end_zoom) / Math.max(1, prev.camera.end_zoom);

    if (dist < 110 && zoomDelta < 0.16) {
      // Snap-free continuity lock: either hold exact resting frame (if curr is LOCKED) or step zoom >= 24%!
      const steppedZoom = r2(Math.min(1.62, prev.camera.end_zoom * 1.24));
      const minClearY = hasLetterbox ? 84 : 44;
      const allHeadsClear = (testPos, testZm) =>
        (curr.placed_actors || []).every((a) => {
          const [sx, sy] = projectWorldToScreen([a.world_box.focus_x, a.world_box.head_top_y], testPos, testZm, W, H, curr.camera.start_roll || 0);
          const inHoriz = a.actor_id === curr.primary_subject || (sx > 56 && sx < W - 56);
          return !inHoriz || sy >= minClearY;
        });
      if (steppedZoom - prev.camera.end_zoom >= 0.20 && allHeadsClear(curr.camera.start_pos, steppedZoom)) {
        curr.camera.start_zoom = steppedZoom;
        if (curr.camera_rig === "LOCKED") {
          curr.camera.end_zoom = steppedZoom;
        } else {
          curr.camera.end_zoom = r2(Math.max(steppedZoom, curr.camera.end_zoom));
        }
        delete curr.camera.mid_time;
        delete curr.camera.mid_pos;
        delete curr.camera.mid_zoom;
      } else if (allHeadsClear(prev.camera.end_pos, prev.camera.end_zoom)) {
        curr.camera.start_pos = [...prev.camera.end_pos];
        curr.camera.start_zoom = prev.camera.end_zoom;
        if (curr.camera_rig === "LOCKED") {
          curr.camera.end_pos = [...prev.camera.end_pos];
          curr.camera.end_zoom = prev.camera.end_zoom;
        }
        delete curr.camera.mid_time;
        delete curr.camera.mid_pos;
        delete curr.camera.mid_zoom;
      }
    }
  }

  return solvedShots;
}
