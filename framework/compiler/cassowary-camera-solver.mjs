/**
 * Cassowary (`kiwi.js`) Exact Post-Evaluation Path-AABB Camera Constraint Solver
 * (`framework/compiler/cassowary-camera-solver.mjs`)
 *
 * Replaces heuristic 2D metadata framing boxes (`245px` guess) with an industrial two-pass
 * exact-geometry camera solver powered by `kiwi.js` (the Cassowary linear constraint algorithm
 * behind Apple AutoLayout):
 *  1. Evaluates the actual rendered `Rig3D` cubic Bézier paths (including tall 3D crown spires,
 *     feathered berets, pointed dwarf caps, boots, and supine silhouettes) at key timestamps.
 *  2. Solves linear inequalities on `[panX, panY]` (with automatic zoom relaxation if vertical span
 *     exceeds the letterbox aperture) so neither primary subjects NOR visible co-stars ever suffer
 *     crown/head decapitation against the `78px` cinema letterbox!
 */
import * as kiwi from "kiwi.js";
import { normalizeSvgPathDToAbsoluteCubics } from "../assets/public-asset-harvester.mjs";
import { evaluateRig3DTrackAt } from "../rig3d/parametric-3d-rig.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const MACRO_ORGAN_SHOT_SIZES = new Set([
  "ECU",
  "ECU_EYES",
  "ECU_MOUTH",
  "ECU_HANDS",
  "DETAIL_HANDS",
  "ECU_FEET",
]);

/**
 * Computes the exact world-space AABB `{ x0, y0, x1, y1, headTopY }` of an evaluated `Rig3D` actor at `localTime`.
 */
export function evaluateExactRig3DWorldBoundsAt(rig3dDef, rigTrack, worldPos, scaleXY, localTime) {
  const ev = evaluateRig3DTrackAt(rig3dDef, rigTrack, localTime);
  if (!ev || !Array.isArray(ev.shapes) || ev.shapes.length === 0) return null;
  const sx = Array.isArray(scaleXY) ? scaleXY[0] : scaleXY;
  const sy = Array.isArray(scaleXY) ? scaleXY[1] : scaleXY;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let headMinY = Infinity;

  for (const part of ev.shapes) {
    if (!part?.d || (part.opacity ?? 1) < 0.05) continue;
    if (part.id === "ground_shadow" || part.id === "ground_core_ao") continue;
    const parsed = normalizeSvgPathDToAbsoluteCubics(part.d);
    if (!parsed.bounds) continue;
    const wx0 = worldPos[0] + parsed.bounds[0] * sx;
    const wy0 = worldPos[1] + parsed.bounds[1] * sy;
    const wx1 = worldPos[0] + parsed.bounds[2] * sx;
    const wy1 = worldPos[1] + parsed.bounds[3] * sy;
    const loX = Math.min(wx0, wx1), hiX = Math.max(wx0, wx1);
    const loY = Math.min(wy0, wy1), hiY = Math.max(wy0, wy1);
    minX = Math.min(minX, loX);
    maxX = Math.max(maxX, hiX);
    minY = Math.min(minY, loY);
    maxY = Math.max(maxY, hiY);
    if (/head|crown|hair|hat|cap|bow|brow|eye/.test(part.id)) {
      headMinY = Math.min(headMinY, loY);
    }
  }

  if (!Number.isFinite(minX)) return null;
  return {
    x0: r2(minX),
    y0: r2(minY),
    x1: r2(maxX),
    y1: r2(maxY),
    headTopY: r2(Number.isFinite(headMinY) ? headMinY : minY),
  };
}

/**
 * Uses `kiwi.Solver` (Cassowary linear programming) to solve optimal `[panX, panY]` and safe `zoom`
 * at a keyframe timestamp so all visible characters' exact rendered crowns/heads clear the top letterbox!
 */
function solveSingleKeyframeWithCassowary({
  desiredPos,
  desiredZoom,
  shotSize,
  primaryId,
  actorBounds,
  W,
  H,
  hasLetterbox,
}) {
  if (!actorBounds || actorBounds.length === 0 || MACRO_ORGAN_SHOT_SIZES.has(shotSize)) {
    return { pos: desiredPos, zoom: desiredZoom };
  }

  const cx = W * 0.5;
  const cy = H * 0.5;
  const letterboxTop = hasLetterbox ? 88 : 28;
  const letterboxBot = hasLetterbox ? H - 86 : H - 32;

  // Determine which characters are horizontally visible near the desired framing
  const primaryBox = actorBounds.find((b) => b.actor_id === primaryId) || actorBounds[0];
  const visibleActors = actorBounds.filter((b) => {
    if (b.actor_id === primaryId) return true;
    const midX = (b.x0 + b.x1) * 0.5;
    const sx = cx + (midX - cx - desiredPos[0]) * desiredZoom;
    const halfScreenW = ((b.x1 - b.x0) * 0.5) * desiredZoom;
    // Include any co-star whose body silhouette enters `[36 .. W - 36]`!
    return sx + halfScreenW > 36 && sx - halfScreenW < W - 36;
  });

  // Highest exact world point (minimum Y, including crown spires!) across all visible in-frame characters
  let minWorldTopY = primaryBox.y0;
  for (const b of visibleActors) {
    minWorldTopY = Math.min(minWorldTopY, b.y0);
  }

  // Lowest required anchor of the primary subject (feet on WS/ELS, chest/waist on MS/MCU/CU, or full supine body)
  const primaryH = Math.max(40, primaryBox.y1 - primaryBox.y0);
  const reqPrimaryBotY =
    shotSize === "CU"
      ? Math.min(primaryBox.y1, primaryBox.y0 + Math.max(68, primaryH * 0.42))
      : shotSize === "MCU"
        ? Math.min(primaryBox.y1, primaryBox.y0 + Math.max(96, primaryH * 0.56))
        : shotSize === "MS" || shotSize === "OTS"
          ? Math.min(primaryBox.y1, primaryBox.y0 + Math.max(130, primaryH * 0.78))
          : primaryBox.y1;

  // Feasibility Check: if `reqPrimaryBotY - minWorldTopY` at `desiredZoom` cannot physically fit inside
  // `[letterboxTop .. letterboxBot]` (e.g., supine Snow White at y=555 + tall crowned Prince at y=282 on `CU`),
  // relax `zoom` just enough so BOTH fit cleanly without decapitating the co-star's crown!
  const availScreenH = Math.max(180, letterboxBot - letterboxTop - 8);
  const neededWorldSpan = Math.max(60, reqPrimaryBotY - minWorldTopY);
  let effZoom = desiredZoom;
  if (neededWorldSpan * effZoom > availScreenH) {
    effZoom = r2(Math.max(1.0, availScreenH / neededWorldSpan));
  }

  const maxPanX = (W * Math.max(0, effZoom - 1)) * 0.5 + 160;
  const maxPanY = (H * Math.max(0, effZoom - 1)) * 0.5 + 160;

  const solver = new kiwi.Solver();
  const panX = new kiwi.Variable("panX");
  const panY = new kiwi.Variable("panY");

  // 1. Canvas Pan Bounds (`REQUIRED`)
  solver.addConstraint(new kiwi.Constraint(panX, kiwi.Operator.Ge, -maxPanX, kiwi.Strength.required));
  solver.addConstraint(new kiwi.Constraint(panX, kiwi.Operator.Le, maxPanX, kiwi.Strength.required));
  solver.addConstraint(new kiwi.Constraint(panY, kiwi.Operator.Ge, -maxPanY, kiwi.Strength.required));
  solver.addConstraint(new kiwi.Constraint(panY, kiwi.Operator.Le, maxPanY, kiwi.Strength.required));

  // 2. Exact Crown / Head Anti-Decapitation Constraint (`STRONG` — top of every visible actor >= letterboxTop):
  //    `cy + (actorTopY - cy - panY) * effZoom >= letterboxTop`
  //    `<=> panY <= (actorTopY - cy) + (cy - letterboxTop) / effZoom`
  for (const b of visibleActors) {
    const maxAllowedPanYForHead = (b.y0 - cy) + (cy - letterboxTop) / effZoom;
    const strength = b.actor_id === primaryId ? kiwi.Strength.strong : kiwi.Strength.strong;
    solver.addConstraint(new kiwi.Constraint(panY, kiwi.Operator.Le, maxAllowedPanYForHead, strength));
  }

  // 3. Primary Subject Bottom Containment (`STRONG` — primary subject stays above bottom letterbox):
  //    `cy + (reqPrimaryBotY - cy - panY) * effZoom <= letterboxBot`
  //    `<=> panY >= (reqPrimaryBotY - cy) - (letterboxBot - cy) / effZoom`
  const minAllowedPanYForPrimaryBot = (reqPrimaryBotY - cy) - (letterboxBot - cy) / effZoom;
  solver.addConstraint(new kiwi.Constraint(panY, kiwi.Operator.Ge, minAllowedPanYForPrimaryBot, kiwi.Strength.medium));

  // 4. Primary Horizontal Containment (`STRONG` — primary subject never clipped off left/right screen edges)
  const marginX = 44;
  const maxPanXLeft = (primaryBox.x0 - cx) + (cx - marginX) / effZoom;
  const minPanXRight = (primaryBox.x1 - cx) - (W - marginX - cx) / effZoom;
  if (minPanXRight <= maxPanXLeft) {
    solver.addConstraint(new kiwi.Constraint(panX, kiwi.Operator.Le, maxPanXLeft, kiwi.Strength.strong));
    solver.addConstraint(new kiwi.Constraint(panX, kiwi.Operator.Ge, minPanXRight, kiwi.Strength.strong));
  }

  // 5. Cinematographic Rule-of-Thirds / Lead-Room Target (`WEAK` — stay as close as possible to Stage 3 framing)
  solver.addEditVariable(panX, kiwi.Strength.weak);
  solver.addEditVariable(panY, kiwi.Strength.weak);
  solver.suggestValue(panX, clamp(desiredPos[0], -maxPanX, maxPanX));
  solver.suggestValue(panY, clamp(desiredPos[1], -maxPanY, maxPanY));
  solver.updateVariables();

  return {
    pos: [r2(panX.value()), r2(panY.value())],
    zoom: effZoom,
  };
}

/**
 * Refines `sh.camera` (`start_pos`, `mid_pos`, `end_pos`, `start_zoom`, `end_zoom`) in Stage 4
 * directly against the evaluated `Rig3D` actor layers of the shot!
 */
export function refineShotCameraWithCassowary({
  sh,
  builtRigActors,
  W,
  H,
}) {
  if (!sh?.camera || !Array.isArray(builtRigActors) || builtRigActors.length === 0) return;
  if (sh.placed_prop || sh.shot_type === "infographic_chart" || MACRO_ORGAN_SHOT_SIZES.has(sh.shot_size)) return;

  const dur = sh.duration || 2.0;
  const evalBoundsAt = (lt) => {
    const out = [];
    for (const item of builtRigActors) {
      if (typeof item.sampleBoundsAt === "function") {
        const b = item.sampleBoundsAt(lt);
        if (b) out.push({ actor_id: item.actor_id, ...b });
        continue;
      }
      const wp = item.sampleWorldPos(lt);
      const b = evaluateExactRig3DWorldBoundsAt(item.rig3dDef, item.rigTrack, wp, item.rigScale, lt);
      if (b) {
        out.push({ actor_id: item.actor_id, ...b });
      }
    }
    return out;
  };

  const startSolved = solveSingleKeyframeWithCassowary({
    desiredPos: sh.camera.start_pos,
    desiredZoom: sh.camera.start_zoom,
    shotSize: sh.shot_size,
    primaryId: sh.primary_subject,
    actorBounds: evalBoundsAt(Math.min(0.08, dur * 0.15)),
    W,
    H,
    hasLetterbox: Boolean(sh.has_letterbox),
  });

  const endSolved = solveSingleKeyframeWithCassowary({
    desiredPos: sh.camera.end_pos,
    desiredZoom: sh.camera.end_zoom,
    shotSize: sh.shot_size,
    primaryId: sh.primary_subject,
    actorBounds: evalBoundsAt(Math.max(0, dur - 0.08)),
    W,
    H,
    hasLetterbox: Boolean(sh.has_letterbox),
  });

  sh.camera.start_pos = startSolved.pos;
  sh.camera.start_zoom = startSolved.zoom;
  sh.camera.end_pos = endSolved.pos;
  sh.camera.end_zoom = endSolved.zoom;

  if (sh.camera.mid_time && sh.camera.mid_pos) {
    const midSolved = solveSingleKeyframeWithCassowary({
      desiredPos: sh.camera.mid_pos,
      desiredZoom: sh.camera.mid_zoom || sh.camera.start_zoom,
      shotSize: sh.shot_size,
      primaryId: sh.primary_subject,
      actorBounds: evalBoundsAt(sh.camera.mid_time),
      W,
      H,
      hasLetterbox: Boolean(sh.has_letterbox),
    });
    sh.camera.mid_pos = midSolved.pos;
    sh.camera.mid_zoom = midSolved.zoom;
  }
}
