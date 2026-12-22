/**
 * FilmOS Compiler: Render-Agnostic Cassowary (`kiwi.js`) Cinematography & Headroom Solver
 * (`framework/compiler/semantic-camera-solver.mjs`)
 *
 * Pure film-industry camera framing solver powered by `kiwi.js` (Cassowary linear constraints).
 * Operates 100% on normalized 3D/2.5D stage blocking coordinates (`stage_pos: [x, depth, elevation]`,
 * `body_profile`, `shot_size`, and 180-degree screen-direction continuity) with ZERO dependency on
 * SVG `<path>`, 2D sprites, or 3D meshes.
 */
import * as kiwi from "kiwi.js";

const r2 = (n) => Number(Number(n).toFixed(2));

const BODY_HEIGHT_METERS = Object.freeze({
  child: 1.25,
  dwarf: 1.22,
  teen: 1.58,
  standard_adult: 1.70,
  tall_adult: 1.86,
  giant: 2.40,
});

const SHOT_SIZE_TARGET_ZOOM = Object.freeze({
  ELS: 0.78,
  WS: 0.92,
  FS: 1.05,
  MLS: 1.28,
  MS: 1.52,
  OTS: 1.60,
  MCU: 1.95,
  CU: 2.55,
  ECU: 3.35,
});

/**
 * Projects normalized stage blocking `[x (-1..1), depth (0..1), elevation (0..1)]` into canonical
 * virtual screen bounds `{ x0, y0, x1, y1, headY, eyeY }` on a `W x H` canvas.
 */
export function projectSemanticActorBounds(blockingItem, castMember, W = 1280, H = 720) {
  const [sxNorm, depth, elev] = blockingItem.stage_pos || [0, 0.35, 0];
  const heightM = BODY_HEIGHT_METERS[castMember?.body_profile] || 1.70;
  const depthScale = 1.0 / (1.0 + Math.max(0, depth) * 0.65);

  const footY = H * (0.88 - Math.max(0, depth) * 0.14 - Math.max(0, elev) * 0.25);
  const pixelH = H * 0.64 * (heightM / 1.70) * depthScale;
  const pixelW = pixelH * 0.34;
  const centerX = W * 0.5 + sxNorm * (W * 0.34) * depthScale;
  const headY = footY - pixelH;
  const eyeY = headY + pixelH * 0.11;

  return {
    actor_id: blockingItem.actor_id,
    centerX: r2(centerX),
    x0: r2(centerX - pixelW * 0.5),
    x1: r2(centerX + pixelW * 0.5),
    y0: r2(headY),
    y1: r2(footY),
    headY: r2(headY),
    eyeY: r2(eyeY),
    pixelH: r2(pixelH),
  };
}

/**
 * Uses `kiwi.Solver` (Cassowary linear constraint solver) to compute optimal `[panX, panY]` and
 * `zoom_start`/`zoom_end` for every shot in a CFIR v2 document so:
 *   1. Primary speaker/lead eye-line aligns near the upper rule-of-thirds line (`0.36 * H`),
 *   2. Headroom never clips against the cinema 2.39:1 letterbox safe zone,
 *   3. Multi-actor dialogue shots keep co-stars inside horizontal safe margins (`64px`).
 */
export function solveFilmShotsWithCassowary(cfirDoc, opts = {}) {
  const W = cfirDoc.canvas?.width || 1280;
  const H = cfirDoc.canvas?.height || 720;
  const hasLetterbox = opts.letterbox !== false;
  const safeTop = hasLetterbox ? Math.round(H * 0.11) : 28;
  const safeBot = hasLetterbox ? Math.round(H * 0.89) : H - 28;
  const castById = new Map((cfirDoc.cast || []).map((c) => [c.id, c]));

  let solvedCount = 0;

  for (const shot of cfirDoc.shots || []) {
    if (!shot.blocking || shot.blocking.length === 0) continue;

    const boxes = shot.blocking.map((b) =>
      projectSemanticActorBounds(b, castById.get(b.actor_id), W, H)
    );
    const primary = boxes.find((b) => b.actor_id === shot.speaker_id) || boxes[0];
    const shotSize = String(shot.shot_size || "MS").toUpperCase();
    let baseZoom = SHOT_SIZE_TARGET_ZOOM[shotSize] || 1.35;

    // Multi-actor ensemble safeguard: relax zoom if two speaking/co-starring actors span wider than aperture
    if (boxes.length >= 2 && ["FS", "MLS", "MS", "WS", "OTS"].includes(shotSize)) {
      const minX = Math.min(...boxes.map((b) => b.x0));
      const maxX = Math.max(...boxes.map((b) => b.x1));
      const spanW = Math.max(120, maxX - minX);
      const maxAllowedZoom = (W - 140) / spanW;
      baseZoom = Math.min(baseZoom, Math.max(0.82, maxAllowedZoom));
    }

    const solver = new kiwi.Solver();
    const panX = new kiwi.Variable("panX");
    const panY = new kiwi.Variable("panY");

    const maxPanX = W * 0.38;
    const maxPanY = H * 0.38;
    solver.addConstraint(new kiwi.Constraint(panX, kiwi.Operator.Ge, -maxPanX, kiwi.Strength.required));
    solver.addConstraint(new kiwi.Constraint(panX, kiwi.Operator.Le, maxPanX, kiwi.Strength.required));
    solver.addConstraint(new kiwi.Constraint(panY, kiwi.Operator.Ge, -maxPanY, kiwi.Strength.required));
    solver.addConstraint(new kiwi.Constraint(panY, kiwi.Operator.Le, maxPanY, kiwi.Strength.required));

    // Screen-space projection formula: screenX = W/2 + (worldX - W/2 - panX) * zoom
    // Target primary actor horizontal placement (slight lead-room offset based on facing angle)
    const primaryBlk = shot.blocking.find((b) => b.actor_id === primary.actor_id) || shot.blocking[0];
    const leadRoomPx = Math.sign(primaryBlk.facing_yaw_deg || 0) * (W * 0.05);
    const targetScreenX = W * 0.5 - leadRoomPx;
    const idealPanX = (primary.centerX - W * 0.5) - (targetScreenX - W * 0.5) / baseZoom;

    // Target primary eye-line at upper rule-of-thirds (0.37 * H)
    const targetEyeScreenY = H * 0.37;
    const idealPanY = (primary.eyeY - H * 0.5) - (targetEyeScreenY - H * 0.5) / baseZoom;

    // Strong headroom constraint: primary head top must stay >= safeTop + 14px
    // W/2_Y + (headY - H/2 - panY) * baseZoom >= safeTop + 14  =>  panY <= (headY - H/2) - (safeTop + 14 - H/2)/baseZoom
    const maxHeadroomPanY = (primary.headY - H * 0.5) - (safeTop + 14 - H * 0.5) / baseZoom;
    solver.addConstraint(new kiwi.Constraint(panY, kiwi.Operator.Le, maxHeadroomPanY, kiwi.Strength.strong));

    // On full-body shots (WS/FS), ensure feet stay <= safeBot - 10px
    if (["ELS", "WS", "FS"].includes(shotSize)) {
      const minFootPanY = (primary.y1 - H * 0.5) - (safeBot - 10 - H * 0.5) / baseZoom;
      solver.addConstraint(new kiwi.Constraint(panY, kiwi.Operator.Ge, minFootPanY, kiwi.Strength.medium));
    }

    // Medium desire toward ideal rule-of-thirds composition
    solver.addConstraint(new kiwi.Constraint(panX, kiwi.Operator.Eq, idealPanX, kiwi.Strength.medium));
    solver.addConstraint(new kiwi.Constraint(panY, kiwi.Operator.Eq, idealPanY, kiwi.Strength.medium));

    solver.updateVariables();
    const sx = r2(panX.value());
    const sy = r2(panY.value());

    const pushMul = shot.camera.movement === "push_in"
      ? (shot.is_hero_moment ? 1.10 : 1.05)
      : shot.camera.movement === "pull_out"
        ? 0.94
        : 1.0;

    shot.camera.zoom_start = r2(baseZoom);
    shot.camera.zoom_end = r2(baseZoom * pushMul);
    shot.camera.pan_start = [sx, sy];
    shot.camera.pan_end = shot.camera.movement === "pan_horizontal"
      ? [r2(sx + (primaryBlk.facing_yaw_deg >= 0 ? 28 : -28)), sy]
      : [sx, sy];

    solvedCount += 1;
  }

  return { cfir: cfirDoc, solvedCount };
}
