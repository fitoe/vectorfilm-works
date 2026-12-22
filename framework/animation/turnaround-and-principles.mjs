/**
 * VF-Framework v9 — 5-View Character Turnaround System & Disney 12-Principles Motion Enhancer
 * (`framework/animation/turnaround-and-principles.mjs`)
 *
 * Elevates 2D/2.5D character animation from flat mirrored planes to true feature-animation performance:
 *  1. 5-View Turnaround Angle Resolver (`resolveCharacterTurnaroundView`):
 *     Computes camera-relative orientation (`front`, `three_quarter_r`, `three_quarter_l`, `profile_r`, `profile_l`, `back`)
 *     from shot framing (`OTS` foreground listener -> `back`, dialogue cross-shot -> `three_quarter`, walking lateral -> `profile`).
 *  2. Pure-Vector Multi-Angle Symbol Variant Synthesizer (`buildTurnaroundViewVariantLayers`):
 *     Adapts a Designer2D character's facial/hair/cloak layer Z-order & horizontal plane parallax for `back` and `profile`
 *     views without raster bitmaps (suppressing facial features in `back` view and bringing hair/cloak to front!).
 *  3. Disney 12-Principles Automatic Motion Enhancer (`applyDisney12PrinciplesToTransform`):
 *     - Anticipation: brief counter-direction squash/dip before `walk`, `recoil`, `raise_high`, or `offer_hand`.
 *     - Arcs & Weight: subtle parabolic step bounce synced to walk cadence.
 *     - Follow-Through & Overlapping Action: settling overshoot bounce after locomotion stop.
 */

const r2 = (n) => Number(Number(n).toFixed(2));
const r3 = (n) => Number(Number(n).toFixed(3));

export const TURNAROUND_VIEWS = Object.freeze([
  "front",
  "three_quarter_r",
  "three_quarter_l",
  "profile_r",
  "profile_l",
  "back",
]);

/**
 * Resolves the optimal camera-relative turnaround view for an actor placement `pa` in `shot`.
 */
export function resolveCharacterTurnaroundView(pa, shot = {}) {
  if (!pa) return "front";
  const facingRight = (pa.facing ?? 1) >= 0;
  // Over-The-Shoulder foreground listener turns their back / 3/4-back toward camera!
  if (
    shot.shot_size === "OTS" &&
    (pa.is_ots_foreground || (shot.ots_foreground_id && pa.actor_id === shot.ots_foreground_id))
  ) {
    return "back";
  }
  if (pa.turnaround_view && TURNAROUND_VIEWS.includes(pa.turnaround_view)) {
    return pa.turnaround_view;
  }
  // Lateral locomotion uses true side profile
  if (pa.is_moving && Math.abs((pa.end_pos?.[0] ?? 0) - (pa.start_pos?.[0] ?? 0)) >= 90) {
    return facingRight ? "profile_r" : "profile_l";
  }
  // Dialogue 2-shots use 3/4 view toward partner
  if ((shot.placed_actors || []).length >= 2 && shot.shot_size !== "ECU_EYES" && shot.shot_size !== "ECU_MOUTH") {
    return facingRight ? "three_quarter_r" : "three_quarter_l";
  }
  return "front";
}

/**
 * Produces pure-vector layer overrides for a requested turnaround view (`front`, `three_quarter_*`, `profile_*`, `back`).
 * - `back`: hides eyes/mouth/nose/brows (`opacity: 0`) and promotes rear hair/cloak layers above head/torso (`z += 3.5`)!
 * - `profile_*`: shifts facial features toward the leading edge (`dx = ±7px`) and narrows torso perspective (`scaleX = 0.86`).
 * - `three_quarter_*`: subtle facial plane offset (`dx = ±3.5px`) for natural 2.5D head turn.
 */
export function synthesizeTurnaroundViewLayers(baseLayers, view = "front") {
  if (!Array.isArray(baseLayers) || view === "front") {
    return (baseLayers || []).map((l) => ({ ...l }));
  }
  const isBack = view === "back";
  const isProfile = view === "profile_r" || view === "profile_l";
  const dir = view.endsWith("_l") ? -1 : 1;
  const faceShiftX = isProfile ? dir * 7.0 : dir * 3.2;

  return baseLayers.map((layer) => {
    const id = String(layer.id || "").toLowerCase();
    const slot = String(layer.slot || "").toLowerCase();
    const role = String(layer.anatomy_role || "").toLowerCase();
    const isFaceFeature =
      slot === "eyes" ||
      slot === "mouth" ||
      slot === "expression" ||
      /(eye|brow|mouth|lip|nose|blush|cheek|tear|pupil)/.test(id) ||
      /(eye|mouth|face_detail)/.test(role);
    const isBackHairOrCloak =
      /(hair_back|back_hair|cape|cloak|mantle|hood|ponytail|braid)/.test(id) ||
      /(hair_back|cloak)/.test(role);

    const cloned = JSON.parse(JSON.stringify(layer));
    const tf = cloned.transform || { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 0 };

    if (isBack) {
      if (isFaceFeature) {
        tf.opacity = 0;
      } else if (isBackHairOrCloak) {
        tf.z = r2((Number(tf.z) || 0) + 3.5);
      }
    } else if (isFaceFeature && Array.isArray(tf.position)) {
      tf.position = [r2(tf.position[0] + faceShiftX), tf.position[1]];
    } else if (isProfile && /(torso|dress|gown|skirt|coat|chest)/.test(id) && Array.isArray(tf.scale)) {
      tf.scale = [r2(tf.scale[0] * 0.88), tf.scale[1]];
    }

    cloned.transform = tf;
    return cloned;
  });
}

/**
 * Enhances an actor's base transform (`position`, `scale`, `rotation`) with Disney's 12 Principles of Animation:
 *  - Anticipation: brief counter-dip (`0.14s`) before sudden gestures (`raise_high`, `recoil`, `offer_hand`) or walk start.
 *  - Arcs & Weight: gentle vertical step-arc cadence (`-3.5px`) during locomotion.
 *  - Follow-Through & Overshoot: soft damped settle (`[0.985, 1.018] -> [1, 1]`) when coming to a halt.
 */
export function applyDisney12PrinciplesToTransform(
  baseTf,
  pa,
  shotDur,
  { enableAnticipation = true, enableWalkArc = true, enableFollowThrough = true } = {}
) {
  const dur = Math.max(0.4, Number(shotDur) || 2.0);
  const out = {
    position: baseTf.position,
    scale: baseTf.scale,
    rotation: baseTf.rotation ?? 0,
    principles_applied: [],
  };

  const baseScale = Array.isArray(baseTf.scale) ? baseTf.scale : [1, 1];
  const sx = Number(baseScale[0]) || 1;
  const sy = Number(baseScale[1]) || 1;
  const pose = String(pa?.pose_requested || "").toLowerCase();

  // 1. Anticipation + Follow-Through squash-and-stretch curve on expressive gestures or walk starts
  const needsGestureAnticipation =
    enableAnticipation &&
    pa?.vitality === "awake" &&
    pa?.posture !== "lying_supine" &&
    (pose === "raise_high" || pose === "recoil" || pose === "offer_hand" || Boolean(pa?.is_moving));

  if (needsGestureAnticipation && Array.isArray(baseTf.scale) && dur >= 0.75) {
    const tAnt = r3(Math.min(0.16, dur * 0.12));
    const tApex = r3(Math.min(dur - 0.18, tAnt + 0.22));
    const tSettle = r3(Math.min(dur - 0.04, tApex + 0.18));
    out.scale = {
      keyframes: [
        [0, [r3(sx), r3(sy)]],
        // Anticipation squash dip before launching motion
        [tAnt, [r3(sx * 1.035), r3(sy * 0.965)], "ease_in_out"],
        // Stretch apex on action launch
        [tApex, [r3(sx * 0.978), r3(sy * 1.024)], "ease_out"],
        // Follow-through settle back to natural volume
        [tSettle, [r3(sx), r3(sy)], "ease_in_out"],
        [r3(dur), [r3(sx), r3(sy)]],
      ],
    };
    out.principles_applied.push("anticipation", "squash_and_stretch", "follow_through");
  }

  // 2. Parabolic Walk Arcs & Weight Bounce during locomotion
  if (
    enableWalkArc &&
    pa?.is_moving &&
    pa?.move_dur > 0.35 &&
    Array.isArray(pa.start_pos) &&
    Array.isArray(pa.end_pos)
  ) {
    const moveDur = Math.min(dur - 0.08, pa.move_dur);
    const stepPeriod = 0.36;
    const steps = Math.max(2, Math.min(12, Math.round(moveDur / stepPeriod)));
    const kfs = [[0, [r2(pa.start_pos[0]), r2(pa.start_pos[1])]]];
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      const t = r3(u * moveDur);
      const x = pa.start_pos[0] + (pa.end_pos[0] - pa.start_pos[0]) * u;
      const yBase = pa.start_pos[1] + (pa.end_pos[1] - pa.start_pos[1]) * u;
      const arcLift = i < steps ? (i % 2 === 1 ? -3.8 : 0.4) : 0;
      kfs.push([t, [r2(x), r2(yBase + arcLift)], "ease_in_out"]);
    }
    if (enableFollowThrough && moveDur + 0.16 <= dur) {
      const dir = Math.sign(pa.end_pos[0] - pa.start_pos[0]);
      // Subtle 3px momentum follow-through settle
      kfs.push([r3(moveDur + 0.14), [r2(pa.end_pos[0] + dir * 2.5), r2(pa.end_pos[1])], "ease_out"]);
      kfs.push([r3(Math.min(dur, moveDur + 0.30)), [r2(pa.end_pos[0]), r2(pa.end_pos[1])], "ease_in_out"]);
      out.principles_applied.push("follow_through_momentum");
    }
    out.position = { keyframes: kfs };
    out.principles_applied.push("arcs_and_weight");
  }

  return out;
}
