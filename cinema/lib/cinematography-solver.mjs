/**
 * VF-Cinema Cinematography & Framing Solver (PSL / Cinemachine inspired)
 *
 * Converts declarative camera intent (shot_size, subject, secondary_subject,
 * composition, movement, dutch_roll, handheld_shake, dof) into exact
 * VectorFilm 2.5D camera keyframes (position, zoom, roll, focus_z, aperture).
 */

const SHOT_SIZE_ZOOM = {
  ELS: 1.0,
  WS: 1.05,
  FS: 1.16,
  TWO_SHOT: 1.12,
  MS: 1.32,
  OTS: 1.30,
  MCU: 1.48,
  CU: 1.72,
  ECU: 1.95,
  INSERT: 1.08,
};

const SHOT_SIZE_HEIGHT_FRAC = {
  ELS: 0.45,
  WS: 0.50,
  FS: 0.50,
  TWO_SHOT: 0.56,
  MS: 0.62,
  OTS: 0.66,
  MCU: 0.72,
  CU: 0.78,
  ECU: 0.82,
  INSERT: 0.5,
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function round2(n) {
  return Number(n.toFixed(2));
}

function resolveEntity(name, { stage, blockingMap, cast }) {
  if (!name) return null;

  // 1. Blocked actor in current shot
  if (blockingMap.has(name)) {
    const b = blockingMap.get(name);
    const mk = stage.marks[b.mark];
    const endMk = b.move_to_mark ? stage.marks[b.move_to_mark] : mk;
    const castMeta = cast?.[name] || {};
    const scale = (mk.scale ?? 1.0) * (b.scale_mult ?? 1.0);
    const height = (castMeta.height ?? mk.actor_height ?? 280) * scale;
    const facing = b.facing || mk.facing || "right";
    return {
      kind: "actor",
      id: name,
      startPos: [mk.pos[0], mk.pos[1]],
      endPos: [endMk.pos[0], endMk.pos[1]],
      z: mk.z,
      height,
      facing,
    };
  }

  // 2. Focal prop on stage
  if (stage.props?.[name]) {
    const p = stage.props[name];
    return {
      kind: "prop",
      id: name,
      startPos: [p.center[0], p.center[1]],
      endPos: [p.center[0], p.center[1]],
      z: p.z,
      size: p.size,
      facing: null,
    };
  }

  // 3. Stage mark
  if (stage.marks?.[name]) {
    const mk = stage.marks[name];
    return {
      kind: "mark",
      id: name,
      startPos: [mk.pos[0], mk.pos[1]],
      endPos: [mk.pos[0], mk.pos[1]],
      z: mk.z,
      height: (mk.actor_height ?? 280) * (mk.scale ?? 1.0),
      facing: mk.facing || "right",
    };
  }

  return null;
}

function focalPointOf(entity, shotSize, atEnd = false) {
  const p = atEnd ? entity.endPos : entity.startPos;
  if (entity.kind === "prop") return [p[0], p[1]];
  const frac = SHOT_SIZE_HEIGHT_FRAC[shotSize] ?? 0.6;
  return [p[0], p[1] - entity.height * frac];
}

export function solveCamera({ shot, stage, cast, canvas = { width: 1280, height: 720 } }) {
  const W = canvas.width || 1280;
  const H = canvas.height || 720;
  const cx = W / 2;
  const cy = H / 2;
  const camSpec = shot.camera || {};
  const dur = shot.duration;
  const size = camSpec.shot_size || "WS";

  const blockingMap = new Map((shot.blocking || []).map((b) => [b.actor, b]));
  const primary = resolveEntity(camSpec.subject, { stage, blockingMap, cast });
  const secondary = resolveEntity(camSpec.secondary_subject, { stage, blockingMap, cast });

  let basePos = [0, 0];
  let baseZoom = SHOT_SIZE_ZOOM[size] ?? 1.05;
  let focusZ = primary?.z ?? 12;

  // Use explicit camera preset as starting baseline if provided
  if (camSpec.preset && stage.camera_presets?.[camSpec.preset]) {
    const pre = stage.camera_presets[camSpec.preset];
    if (Array.isArray(pre.position)) basePos = [...pre.position];
    if (typeof pre.zoom === "number") baseZoom = pre.zoom;
    if (typeof pre.focus_z === "number") focusZ = pre.focus_z;
  } else if (size === "ELS") {
    basePos = [0, 0];
    baseZoom = 1.0;
  } else if (size === "TWO_SHOT" && primary && secondary) {
    const p1 = focalPointOf(primary, "TWO_SHOT");
    const p2 = focalPointOf(secondary, "TWO_SHOT");
    const midX = (p1[0] + p2[0]) / 2;
    const midY = (p1[1] + p2[1]) / 2;
    const spanX = Math.abs(p2[0] - p1[0]) + 340;
    baseZoom = clamp(W / Math.max(spanX, 720), 1.02, 1.24);
    basePos = [midX - cx, (midY - cy) * 0.65];
    focusZ = (primary.z + secondary.z) / 2;
  } else if (size === "OTS" && primary) {
    const targetPt = focalPointOf(primary, "OTS");
    let biasX = 0;
    if (secondary) {
      const secPt = focalPointOf(secondary, "OTS");
      // Shift frame slightly toward foreground shoulder so both shoulder & subject sit on thirds
      biasX = (secPt[0] - targetPt[0]) * 0.22;
    }
    baseZoom = SHOT_SIZE_ZOOM.OTS;
    basePos = [targetPt[0] + biasX - cx, (targetPt[1] - cy) * 0.72];
    focusZ = primary.z;
  } else if (primary) {
    const pt = focalPointOf(primary, size);
    baseZoom = SHOT_SIZE_ZOOM[size] ?? 1.15;
    if (size === "INSERT" && primary.kind === "prop" && primary.size) {
      const fitX = (W * 0.72) / Math.max(primary.size[0], 180);
      const fitY = (H * 0.72) / Math.max(primary.size[1], 140);
      baseZoom = clamp(Math.min(fitX, fitY), 1.02, 1.85);
    }

    // Rule-of-Thirds & Lead Room offset
    let compOffsetX = 0;
    const comp = camSpec.composition || "lead_room_auto";
    const thirdShift = (W * 0.095) / baseZoom;
    if (comp === "rule_of_thirds_left") {
      compOffsetX = thirdShift; // Subject placed on left third -> camera looks right
    } else if (comp === "rule_of_thirds_right") {
      compOffsetX = -thirdShift; // Subject placed on right third -> camera looks left
    } else if (comp === "lead_room_auto" && primary.facing && ["MS", "MCU", "CU"].includes(size)) {
      compOffsetX = primary.facing === "right" ? thirdShift : -thirdShift;
    }

    basePos = [pt[0] + compOffsetX - cx, (pt[1] - cy) * 0.78];
    focusZ = primary.z;
  }

  // Safe overscan clamp so camera doesn't expose void outside stage bleed
  const maxPanX = Math.max(70, (W * (baseZoom - 1)) / (2 * baseZoom) + 120);
  const maxPanY = Math.max(45, (H * (baseZoom - 1)) / (2 * baseZoom) + 60);
  const clampPos = ([x, y]) => [round2(clamp(x, -maxPanX, maxPanX)), round2(clamp(y, -maxPanY, maxPanY))];

  let startPos = clampPos(basePos);
  let endPos = [...startPos];
  let startZoom = round2(baseZoom);
  let endZoom = round2(baseZoom);

  // Camera movement synthesis
  const mov = camSpec.movement || { kind: "static", strength: 0.35, easing: "ease_in_out" };
  const s = clamp(mov.strength ?? 0.35, 0, 1);
  const easing = mov.easing || "ease_in_out";

  switch (mov.kind) {
    case "push_in":
      endZoom = round2(baseZoom * (1 + 0.14 * s + 0.04));
      endPos = clampPos([startPos[0] * 1.06, startPos[1] - 10 * s]);
      break;
    case "pull_out":
      startZoom = round2(baseZoom * (1 + 0.14 * s + 0.04));
      endZoom = round2(baseZoom);
      break;
    case "pan_right":
      startPos = clampPos([basePos[0] - 85 * s, basePos[1] + 6 * s]);
      endPos = clampPos([basePos[0] + 85 * s, basePos[1] - 8 * s]);
      endZoom = round2(baseZoom * (1 + 0.05 * s));
      break;
    case "pan_left":
      startPos = clampPos([basePos[0] + 85 * s, basePos[1] + 6 * s]);
      endPos = clampPos([basePos[0] - 85 * s, basePos[1] - 8 * s]);
      endZoom = round2(baseZoom * (1 + 0.05 * s));
      break;
    case "tilt_up":
      startPos = clampPos([basePos[0], basePos[1] + 42 * s]);
      endPos = clampPos([basePos[0], basePos[1] - 42 * s]);
      break;
    case "tilt_down":
      startPos = clampPos([basePos[0], basePos[1] - 42 * s]);
      endPos = clampPos([basePos[0], basePos[1] + 42 * s]);
      break;
    case "dolly_arc":
      startPos = clampPos([basePos[0] - 64 * s, basePos[1] + 10 * s]);
      endPos = clampPos([basePos[0] + 64 * s, basePos[1] - 14 * s]);
      endZoom = round2(baseZoom * (1 + 0.10 * s));
      break;
    case "track":
      if (primary) {
        const pStart = focalPointOf(primary, size, false);
        const pEnd = focalPointOf(primary, size, true);
        startPos = clampPos([(pStart[0] - cx) * 0.72, (pStart[1] - cy) * 0.55]);
        endPos = clampPos([(pEnd[0] - cx) * 0.72, (pEnd[1] - cy) * 0.55]);
        endZoom = round2(baseZoom * (1 + 0.08 * s));
      }
      break;
    default:
      break;
  }

  const camera = {
    position:
      startPos[0] === endPos[0] && startPos[1] === endPos[1]
        ? startPos
        : { keyframes: [[0, startPos], [round2(dur), endPos, easing]] },
    zoom:
      startZoom === endZoom
        ? startZoom
        : { keyframes: [[0, startZoom], [round2(dur), endZoom, easing]] },
  };

  if (typeof camSpec.dutch_roll === "number" && camSpec.dutch_roll !== 0) {
    camera.roll = {
      keyframes: [
        [0, round2(camSpec.dutch_roll * 0.4)],
        [round2(dur), round2(camSpec.dutch_roll), easing],
      ],
    };
  }

  if (camSpec.handheld_shake && camSpec.handheld_shake.intensity > 0) {
    camera.shake = {
      intensity: camSpec.handheld_shake.intensity,
      freq: camSpec.handheld_shake.freq || 12,
    };
  }

  if (camSpec.dof?.enabled) {
    const dofTarget = camSpec.dof.focus_target
      ? resolveEntity(camSpec.dof.focus_target, { stage, blockingMap, cast })
      : primary;
    camera.focus_z = dofTarget?.z ?? focusZ;
    camera.aperture = camSpec.dof.aperture ?? 0.14;
  }

  return camera;
}
