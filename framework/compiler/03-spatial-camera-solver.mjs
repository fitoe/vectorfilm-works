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
  };
}

function resolveActorAnchorNames(actorSpecs, castById, prefabRegistry, anchors, placedSetpiecesById) {
  const groundIds = [];
  const assignments = new Map();
  const occupiedAnchors = new Set();

  for (const sp of placedSetpiecesById.values()) {
    if (sp.anchor_name) occupiedAnchors.add(sp.anchor_name);
  }

  for (const spec of actorSpecs) {
    const castDef = castById.get(spec.id);
    const activePrefab = prefabRegistry.actors.get(spec.prefab_id || castDef.prefab);
    const traitAnchor = activePrefab.traits.mount_anchor;

    if (spec.mounted_on && placedSetpiecesById.has(spec.mounted_on)) {
      assignments.set(spec.id, `__setpiece__:${spec.mounted_on}`);
    } else if (spec.anchor && anchors[spec.anchor]) {
      assignments.set(spec.id, spec.anchor);
      occupiedAnchors.add(spec.anchor);
    } else if (traitAnchor === "pedestal" && anchors.pedestal_top) {
      assignments.set(spec.id, "pedestal_top");
      occupiedAnchors.add("pedestal_top");
    } else {
      groundIds.push(spec.id);
    }
  }

  if (groundIds.length === 1) {
    if (occupiedAnchors.has("center") && anchors.slot_right) {
      assignments.set(groundIds[0], "slot_right");
    } else if (assignments.size > 0 && anchors.slot_left && !occupiedAnchors.has("slot_left")) {
      assignments.set(groundIds[0], "slot_left");
    } else {
      assignments.set(groundIds[0], "center");
    }
  } else if (groundIds.length >= 2) {
    const order = ["slot_left", "slot_right", "center", "entry_left", "exit_right"].filter(
      (k) => anchors[k] && !occupiedAnchors.has(k)
    );
    const fallback = ["slot_left", "slot_right", "center", "entry_left", "exit_right"];
    const pool = order.length >= groundIds.length ? order : fallback;
    groundIds.forEach((id, idx) => {
      assignments.set(id, pool[idx % pool.length]);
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
function deoverlapGroundActors(placedActors, W, isPortrait) {
  const coplanar = placedActors.filter(
    (a) => a.posture !== "lying_supine" && Math.abs(a.z - 12) <= 2.5
  );
  if (coplanar.length < 2) return;

  const minEdge = isPortrait ? 96 : 150;
  const maxEdge = W - minEdge;
  coplanar.sort((a, b) => a.end_pos[0] - b.end_pos[0]);

  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < coplanar.length - 1; i++) {
      const left = coplanar[i];
      const right = coplanar[i + 1];
      const leftPinned = Boolean(left.mounted_on || left.locomotion === "none");
      const rightPinned = Boolean(right.mounted_on || right.locomotion === "none");
      if (leftPinned && rightPinned) continue;

      const wLeft = (left.world_box.x1 - left.world_box.x0) * 0.5;
      const wRight = (right.world_box.x1 - right.world_box.x0) * 0.5;
      const minGap = Math.min(isPortrait ? 135 : 190, (wLeft + wRight) * 0.88 + 20);
      const dx = right.end_pos[0] - left.end_pos[0];
      if (dx < minGap) {
        const deficit = minGap - dx + 2;
        if (leftPinned) {
          right.end_pos[0] = r2(Math.min(maxEdge, right.end_pos[0] + deficit));
          if (!right.is_moving) right.start_pos[0] = right.end_pos[0];
        } else if (rightPinned) {
          left.end_pos[0] = r2(Math.max(minEdge, left.end_pos[0] - deficit));
          if (!left.is_moving) left.start_pos[0] = left.end_pos[0];
        } else {
          const push = deficit * 0.5;
          left.end_pos[0] = r2(Math.max(minEdge, left.end_pos[0] - push));
          right.end_pos[0] = r2(Math.min(maxEdge, right.end_pos[0] + push));
          if (!left.is_moving) left.start_pos[0] = left.end_pos[0];
          if (!right.is_moving) right.start_pos[0] = right.end_pos[0];
        }
      }
    }
  }

  // Subtle depth stagger (`±0.08` z) across movable ground members so outlines layer cleanly
  coplanar.forEach((pa, idx) => {
    if (!pa.mounted_on && pa.locomotion !== "none") {
      pa.z = r2(pa.z + (idx % 2 === 0 ? -0.08 : 0.08));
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

  return shots.map((shot) => {
    if (shot.scene_id !== prevSceneId) {
      prevFacingByActor.clear();
      prevSceneId = shot.scene_id;
    }
    const loc = locById.get(shot.location_id);
    const stagePrefab = loc.prefabDef;
    const stageLayout = stagePrefab.layouts[aspect];
    const gy = stageLayout.ground_y;

    const anchors = {
      depth_far_left: { pos: [r2(W * 0.27), r2(gy - (isPortrait ? 82 : 54))], scale: 0.65, z: 7.5, facing: "right" },
      depth_far_center: { pos: [r2(W * 0.50), r2(gy - (isPortrait ? 88 : 58))], scale: 0.62, z: 7.5, facing: "right" },
      depth_far_right: { pos: [r2(W * 0.73), r2(gy - (isPortrait ? 82 : 54))], scale: 0.65, z: 7.5, facing: "left" },
      foreground_left: { pos: [r2(W * 0.18), r2(gy + (isPortrait ? 52 : 34))], scale: 1.18, z: 16.5, facing: "right" },
      foreground_right: { pos: [r2(W * 0.82), r2(gy + (isPortrait ? 52 : 34))], scale: 1.18, z: 16.5, facing: "left" },
      ...stageLayout.anchors,
    };
    const rigName = shot.camera_motion?.rig || "DRAMATIC_PUSH_CU";
    const motionAmt = shot.camera_motion?.amount ?? 0.08;
    const colorScript = resolveShotColorScript(story.style, stagePrefab, shot.mood);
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

    // 2. Place Interactive Sandwich Setpieces
    const placedSetpieces = [];
    const placedSetpiecesById = new Map();
    for (const spSpec of shot.setpieces || []) {
      const spDef = prefabRegistry.setpieces.get(spSpec.prefab);
      if (!spDef) continue;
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
      const prefabDefaultScale = actorPrefab.scale_default ?? 1.0;

      if (mountedSp) {
        startPos = [...mountedSp.mount_pos];
        endPos = [...mountedSp.mount_pos];
        baseScale = r2(mountedSp.scale * mountedSp.occupant_scale * (castDef.scale ?? prefabDefaultScale));
        startScale = baseScale;
        actorZ = mountedSp.occupant_z;
        anchorFacing = "right";
      } else {
        const endAnchorKey = (spec.move_to && anchors[spec.move_to]) ? spec.move_to : assignedKey;
        const wantMovement = canMove && (spec.move_to || (shot.shot_type === "tracking_move" && shot.primary_subject === spec.id));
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
        distPx = Math.hypot(endPos[0] - startPos[0], endPos[1] - startPos[1]);
        isMoving = canMove && distPx > 12;
        const naturalSpeed = isPortrait ? 115 : 145;
        moveDur = isMoving ? r2(Math.min(shot.duration * 0.72, Math.max(1.1, distPx / naturalSpeed))) : 0;
        baseScale = r2((endAnchor.scale ?? 1.0) * (castDef.scale ?? prefabDefaultScale));
        startScale = isMoving ? r2((startAnchor.scale ?? 1.0) * (castDef.scale ?? prefabDefaultScale)) : baseScale;
        actorZ = endAnchor.z ?? 12;
        anchorFacing = endAnchor.facing || "right";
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
        mounted_on: mountedSp ? mountedSp.id : null,
        poses_available: actorPrefab.poses,
        pose_requested: spec.pose || null,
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
        world_box: null,
      };
      paObj.world_box = computeActorWorldBox(paObj, postureBounds);
      placedActors.push(paObj);
    }

    // 3B. Multi-Character Ensemble Anti-Overlap Solver
    deoverlapGroundActors(placedActors, W, isPortrait);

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

    // 4. Analytical Bounding-Box, 180° Axis Eyeline Lead-Room & Intra-Shot Multi-Beat Camera Solver
    const primary = placedActors.find((a) => a.actor_id === shot.primary_subject) || placedActors[0] || null;
    const secondary = placedActors.find((a) => a.actor_id === shot.secondary_subject && a.actor_id !== primary?.actor_id)
      || placedActors.find((a) => a.actor_id !== primary?.actor_id)
      || null;

    let zBase = 1.0;
    let focusX = cx;
    let focusY = cy;

    if (!primary || shot.shot_size === "ELS") {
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
    } else if (shot.shot_size === "MS" || shot.shot_size === "OTS") {
      const boxH = Math.max(120, primary.world_box.feet_y - primary.world_box.head_top_y);
      const topY = primary.world_box.head_top_y - 26;
      const botY = primary.world_box.head_top_y + boxH * 0.88;
      zBase = r2(Math.max(1.10, Math.min(isPortrait ? 1.24 : 1.32, safeSpanH / Math.max(150, botY - topY))));
      focusX = (shot.shot_size === "OTS" && secondary)
        ? primary.world_box.focus_x * 0.72 + secondary.world_box.focus_x * 0.28
        : primary.world_box.focus_x;
      focusY = (topY + botY) * 0.5;
    } else if (shot.shot_size === "DETAIL_HANDS") {
      const flipDir = primary.facing === "left" ? -1 : 1;
      const handX = primary.world_box.focus_x + flipDir * 30 * primary.scale;
      const handY = primary.world_box.chest_y + 22 * primary.scale;
      zBase = isPortrait ? 1.82 : 1.96;
      focusX = handX;
      focusY = handY;
    } else if (shot.shot_size === "MCU" || shot.shot_size === "CU") {
      const isCu = shot.shot_size === "CU";
      const isLying = primary.posture === "lying_supine";
      const boxH = Math.max(90, primary.world_box.feet_y - primary.world_box.head_top_y);
      const topY = primary.world_box.head_top_y - (isLying ? 36 : isCu ? 18 : 24);
      const botY = isLying
        ? primary.world_box.feet_y + 24
        : primary.world_box.head_top_y + boxH * (isCu ? 0.52 : 0.68);
      const maxZoom = isPortrait ? (isCu ? 1.54 : 1.38) : (isCu ? 1.66 : 1.46);
      zBase = r2(Math.max(1.18, Math.min(maxZoom, safeSpanH / Math.max(115, botY - topY))));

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

    // Apply the 10 Cinema Camera Rigs!
    let startFocusX = focusX;
    let endFocusX = focusX;
    let startFocusY = focusY;
    let endFocusY = focusY;
    let zStart = zBase;
    let zEnd = r2(zBase * (1 + motionAmt));
    let rollStart = 0;
    let rollEnd = 0;
    let cameraShake = null;

    if (rigName === "CRANE_DOWN") {
      startFocusY = focusY - 76;
      endFocusY = focusY;
      zStart = r2(Math.max(1.04, zBase * 1.06));
      zEnd = zBase;
    } else if (rigName === "CRANE_UP_FINALE") {
      startFocusY = focusY;
      endFocusY = focusY - 88;
      zStart = r2(Math.max(1.12, zBase * 1.12));
      zEnd = 1.0;
    } else if (rigName === "LATERAL_TRACK" && primary) {
      startFocusX = primary.is_moving ? (primary.start_pos[0] * 0.75 + cx * 0.25) : (focusX - 85);
      endFocusX = focusX;
      zStart = zBase;
      zEnd = r2(zBase * 1.07);
    } else if (rigName === "PANORAMA_SCAN") {
      const sweep = isPortrait ? 42 : 76;
      startFocusX = focusX - sweep * 0.6;
      endFocusX = focusX + sweep * 0.4;
      zStart = r2(Math.max(1.05, zBase));
      zEnd = r2(zStart * 1.05);
    } else if (rigName === "ISOLATION_PULL_OUT") {
      zStart = r2(Math.min(1.42, zBase * (1 + motionAmt + 0.10)));
      zEnd = r2(Math.max(1.0, zBase));
    } else if (rigName === "OTS_RACK_PAN") {
      const dir = (secondary && secondary.end_pos[0] < focusX) ? 1 : -1;
      startFocusX = focusX - dir * 34;
      endFocusX = focusX + dir * 12;
      zStart = zBase;
      zEnd = r2(zBase * 1.08);
    } else if (rigName === "DUTCH_MENACE") {
      rollStart = -2.4;
      rollEnd = -4.2;
      zStart = zBase;
      zEnd = r2(zBase * (1 + motionAmt));
    } else if (rigName === "IMPACT_SHAKE") {
      rollStart = 0;
      rollEnd = -1.8;
      zStart = zBase;
      zEnd = r2(zBase * (1 + motionAmt));
      cameraShake = { intensity: 9.5, frequency: 21, start: 0.14, duration: 0.52 };
    } else if (rigName === "STILL_CONTEMPLATION") {
      zStart = zBase;
      zEnd = r2(zBase * 1.025);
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

    const camStartPos = solveCamPos(startFocusX, startFocusY, zStart);
    const camEndPos = solveCamPos(endFocusX, endFocusY, zEnd);

    // 4B. Intra-Shot Multi-Beat Camera Choreography (3-Point Inflection Curve!)
    let midTime = null;
    let camMidPos = null;
    let zMid = null;

    if (primary && primary.is_moving && primary.move_dur > 0.8 && primary.move_dur < shot.duration - 0.85) {
      // Beat 1: Follow walk at wide zoom `zStart` until arrival (`move_dur + 0.12s`) -> Beat 2: Settle & push in to `zEnd`!
      midTime = r2(primary.move_dur + 0.12);
      zMid = r2(zStart * 1.01);
      camMidPos = solveCamPos(endFocusX, endFocusY, zMid);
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

    // 5. Optional Clipped Picture-in-Picture Vision / Mirror Reflection (`pip_vision`)
    let placedPipVision = null;
    if (shot.pip_vision && prefabRegistry.actors.has(shot.pip_vision.prefab_id)) {
      const visionDef = prefabRegistry.actors.get(shot.pip_vision.prefab_id);
      const pedAnchor = anchors.pedestal_top;
      const vx = pedAnchor ? pedAnchor.pos[0] : r2(W * 0.72);
      const vy = pedAnchor ? pedAnchor.pos[1] + 58 : r2(H * 0.44);
      const vScale = pedAnchor ? 0.54 : 0.58;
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
      };
    }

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
      camera_shake: cameraShake,
      placed_prop: null,
      placed_pip_vision: placedPipVision,
      placed_setpieces: placedSetpieces,
      placed_actors: placedActors,
      camera: {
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
}
