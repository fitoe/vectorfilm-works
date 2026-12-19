/**
 * VF-Framework v5 — Articulated Sub-Part Head, Shoulder-Arm & Eye-Saccade Micro-Animation Rig
 * (`framework/animation/subpart-rig.mjs`)
 *
 * Bridges discrete SVG slot-swapping into fluid 2D character animation with 100% Rust WebGPU + Web Player parity:
 *  - Injects 3 zero-Z-offset hierarchical joint bones (`__bone_head`, `__bone_pupils`, `__bone_arm_front`)
 *    into any standing/movable Actor `VectorSymbol` (`duration = 20.0s`).
 *  - Uses exact rigid-body joint-pivot compensation `[jx*(1 - cos θ) + jy*sin θ, jy*(1 - cos θ) - jx*sin θ]`
 *    so head nodding/bowing pivots cleanly around the neck joint and arm swings pivot around the shoulder joint
 *    without modifying any SVG `<path>` coordinates or violating `ACTOR_ANATOMY_Z` depth invariants!
 *  - Driven per-instance via `SymbolInstance.play_mode = "single_frame"` + `frame_time` keyframes synced to
 *    speech onset, stride cadence, weeping/kneeling bows, startled recoils, and staggered listener eye saccades!
 *
 * 100% Zero character-name or story-name hardcoding.
 */

const r2 = (n) => Number(Number(n).toFixed(2));
const r3 = (n) => Number(Number(n).toFixed(3));

const HEAD_ROLES = new Set([
  "back_hair",
  "head_base",
  "face_shading",
  "eyes",
  "brows",
  "mouth",
  "front_hair",
  "headgear",
]);

const RE_PUPIL_LAYER = /(?:^|_)(?:ir|iris|pup|pupil|ct|catch|ae_ir|ae_ct|qe_o|qe_c)(?:_|\d|$)/i;

function buildJointPivotTransform(jx, jy, angleKeyframes) {
  const posKfs = [];
  const rotKfs = [];
  for (const kf of angleKeyframes) {
    const [t, deg, ease] = kf;
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const px = r3(jx * (1 - cos) + jy * sin);
    const py = r3(jy * (1 - cos) - jx * sin);
    if (ease) {
      posKfs.push([t, [px, py], ease]);
      rotKfs.push([t, deg, ease]);
    } else {
      posKfs.push([t, [px, py]]);
      rotKfs.push([t, deg]);
    }
  }
  return {
    position: { keyframes: posKfs },
    scale: [1, 1],
    rotation: { keyframes: rotKfs },
    opacity: 1,
    z: 0,
  };
}

/**
 * Enriches parsed SVG actor layers with `__bone_head`, `__bone_pupils`, and `__bone_arm_front`
 * on a 20.0s multi-segment MovieClip action timeline.
 */
export function injectArticulatedSubRig(svgLayers, meta) {
  // Horizontal supine bed prefabs stay pure static symbols
  if (meta?.traits?.mount_anchor === "bed") {
    return { layers: svgLayers, duration: meta.duration || 4.0, articulated: false };
  }

  const idPrefix = meta.id || "actor";
  const isKg = meta.style === "kurzgesagt";
  const bounds = meta.bounds || { chest_y: -180, head_top_y: -280 };
  const focusX = bounds.focus_x ?? 0;
  const chestY = bounds.chest_y ?? -180;

  // Joint pivots in local symbol coordinates (respect explicit bounds.neck_y / shoulder_x / shoulder_y if provided)
  const neckX = bounds.neck_x ?? focusX;
  const neckY = bounds.neck_y ?? (isKg ? chestY - 12 : chestY - 22);
  const shoulderX = bounds.shoulder_x ?? (focusX + (isKg ? 0 : 14));
  const shoulderY = bounds.shoulder_y ?? (chestY - 8);

  const headBoneId = `${idPrefix}___bone_head`;
  const pupilBoneId = `${idPrefix}___bone_pupils`;
  const armBoneId = `${idPrefix}___bone_arm_front`;

  // 20-second segmented internal bone timeline:
  //   [0.0..4.0]   Calm listening micro-tilt & human saccade-and-fixate eye gaze
  //   [5.0..9.0]   Continuous shoulder-arc arm raise + expressive speaking head nods & direct eye contact
  //   [10.0..14.0] Walk stride arm counter-swing + head stabilization
  //   [15.0..16.6] Bowed sorrow / weeping / kneeling head & downcast gaze
  //   [17.0..18.6] Startled recoil / heroic raise chin-lift & upward awe gaze
  //   [19.5..20.0] Rock-solid neutral rest (0°, [0,0])
  const headBoneLayer = {
    id: headBoneId,
    transform: buildJointPivotTransform(neckX, neckY, [
      [0.0, 0.0],
      [1.35, -1.3, "ease_in_out"],
      [2.85, 0.9, "ease_in_out"],
      [4.0, 0.0, "ease_in_out"],

      [5.0, 0.0],
      [5.20, -1.6, "ease_out"],
      [5.54, 2.7, "ease_out"],
      [6.45, -0.7, "ease_in_out"],
      [7.45, 2.1, "ease_in_out"],
      [8.40, -0.4, "ease_in_out"],
      [9.0, 0.0, "ease_in_out"],

      [10.0, 0.0],
      [10.46, 1.5, "ease_in_out"],
      [10.92, -1.2, "ease_in_out"],
      [11.38, 1.5, "ease_in_out"],
      [11.84, -1.2, "ease_in_out"],
      [12.30, 1.5, "ease_in_out"],
      [12.76, -1.2, "ease_in_out"],
      [13.40, 0.6, "ease_in_out"],
      [14.0, 0.0],

      [15.0, 0.0],
      [15.42, 6.4, "ease_out"],
      [16.6, 5.8, "ease_in_out"],

      [17.0, 0.0],
      [17.32, -5.4, "ease_out"],
      [18.6, -4.2, "ease_in_out"],

      [19.5, 0.0],
      [20.0, 0.0],
    ]),
  };

  const pupilBoneLayer = {
    id: pupilBoneId,
    parent: headBoneId,
    transform: {
      position: {
        keyframes: [
          // Saccade-and-fixate (fast 90ms dart -> steady hold!)
          [0.0, [0, 0]],
          [0.82, [0, 0]],
          [0.91, [1.8, -0.4], "ease_out"],
          [2.32, [1.8, -0.4]],
          [2.41, [0.3, 0.3], "ease_out"],
          [3.58, [0.3, 0.3]],
          [3.68, [0, 0], "ease_out"],
          [4.0, [0, 0]],

          // Direct engaged speaker gaze + brief upward thought glance
          [5.0, [1.4, -0.2]],
          [5.35, [2.1, -0.4], "ease_out"],
          [6.85, [2.1, -0.4]],
          [6.96, [1.1, -1.1], "ease_out"],
          [7.48, [1.1, -1.1]],
          [7.58, [2.0, -0.3], "ease_out"],
          [9.0, [1.8, -0.2]],

          // Forward walk look-ahead
          [10.0, [2.1, -0.3]],
          [14.0, [2.1, -0.3]],

          // Downcast sorrow / kneel gaze
          [15.0, [0.4, 0.4]],
          [15.38, [0.9, 1.6], "ease_out"],
          [16.6, [0.9, 1.6]],

          // Startled / heroic upward gaze
          [17.0, [0.8, -0.4]],
          [17.28, [1.7, -1.5], "ease_out"],
          [18.6, [1.7, -1.4]],

          // Neutral lock
          [19.5, [0, 0]],
          [20.0, [0, 0]],
        ],
      },
      scale: [1, 1],
      rotation: 0,
      opacity: 1,
      z: 0,
    },
  };

  const armBoneLayer = {
    id: armBoneId,
    transform: buildJointPivotTransform(shoulderX, shoulderY, [
      [0.0, 0.0],
      [1.75, 1.6, "ease_in_out"],
      [3.15, -0.7, "ease_in_out"],
      [4.0, 0.0, "ease_in_out"],

      // Smooth shoulder-joint swing bridging `idle -> gesture` slot transition + conversational beats!
      [5.0, 13.5],
      [5.32, -10.5, "ease_out"],
      [5.66, -2.2, "ease_in_out"],
      [6.65, -7.4, "ease_in_out"],
      [7.55, -1.4, "ease_in_out"],
      [8.35, -5.2, "ease_in_out"],
      [9.0, 0.0, "ease_in_out"],

      // Continuous pendulum arm swing during walk cycles
      [10.0, 11.0],
      [10.46, -11.0, "ease_in_out"],
      [10.92, 11.0, "ease_in_out"],
      [11.38, -11.0, "ease_in_out"],
      [11.84, 11.0, "ease_in_out"],
      [12.30, -11.0, "ease_in_out"],
      [12.76, 11.0, "ease_in_out"],
      [13.22, -9.0, "ease_in_out"],
      [13.75, 0.0, "ease_out"],
      [14.0, 0.0],

      // Weep / sorrow gentle shoulder tremor
      [15.0, 0.0],
      [15.45, 2.8, "ease_out"],
      [15.95, 0.8, "ease_in_out"],
      [16.45, 2.6, "ease_in_out"],
      [16.6, 1.8],

      // Recoil / raise-high dramatic arc
      [17.0, 9.5],
      [17.30, -13.5, "ease_out"],
      [18.6, -5.5, "ease_in_out"],

      [19.5, 0.0],
      [20.0, 0.0],
    ]),
  };

  const outLayers = [headBoneLayer, pupilBoneLayer, armBoneLayer];

  for (const layer of svgLayers) {
    const copy = { ...layer };
    if (!copy.parent) {
      const role = copy.anatomy_role || "";
      const isEyeOpenLayer = copy.slot === "eyes" && copy.slot_variant === "open";

      if (isEyeOpenLayer && (isKg || RE_PUPIL_LAYER.test(copy.id))) {
        copy.parent = pupilBoneId;
      } else if (
        !isKg &&
        (HEAD_ROLES.has(role) || copy.slot === "eyes" || copy.slot === "expression" || copy.slot === "mouth")
      ) {
        copy.parent = headBoneId;
      } else if (
        role === "arm_front" ||
        role === "prop_hand" ||
        (copy.slot === "pose" && role !== "legs" && role !== "arm_back" && !/_lg_|_leg|_ab_/i.test(copy.id))
      ) {
        // Bind only leading arm & held-prop layers (never legs or back arm!) to shoulder arm bone
        copy.parent = armBoneId;
      }
    }
    outLayers.push(copy);
  }

  return { layers: outLayers, duration: 20.0, articulated: true };
}

/**
 * Builds the `SymbolInstance` playback controller (`play_mode: "single_frame"` + `frame_time` keyframes)
 * that scrubs the actor's internal 20s articulated sub-rig in sync with the shot's physical action!
 */
export function buildArticulatedInstancePlayback(pa, shotDuration, { isActiveSpeaker = false, seedIdx = 0 } = {}) {
  const dur = r2(shotDuration);

  // Unconscious / Supine / Immobile Pedestal Spirits -> Lock at neutral t = 19.8s!
  if (pa.vitality !== "awake" || pa.posture === "lying_supine" || pa.locomotion === "none") {
    return { play_mode: "single_frame", time_offset: 19.8 };
  }

  const pose = pa.pose_requested || "idle";
  const kfs = [];

  // 1. Walking -> Scrub [10.0 .. 14.0] stride counter-swing, then transition into post-arrival segment!
  if (pa.is_moving && pa.move_dur > 0.25) {
    const md = r2(pa.move_dur);
    let t = 0;
    while (t + 0.1 < md) {
      const span = Math.min(3.8, md - t);
      kfs.push([r2(t), 10.0]);
      kfs.push([r2(t + span), r2(10.0 + span)]);
      t += span;
    }
    if (md < dur - 0.15) {
      const rem = dur - md;
      const postBase = isActiveSpeaker || pose === "gesture" ? 5.0 : 0.0;
      kfs.push([r2(md + 0.02), postBase]);
      kfs.push([dur, r2(postBase + Math.min(3.9, rem))]);
    }
    return { play_mode: "single_frame", frame_time: { keyframes: kfs } };
  }

  // 2. Sorrowful Weep / Kneel Bow -> Scrub [15.0 .. 16.6]
  if (pose === "weep" || (pose === "kneel" && /sorrow|cold|vigil/.test(pa.mood || ""))) {
    const delay = pa.act_delay > 0.05 ? r2(pa.act_delay) : 0;
    if (delay > 0) kfs.push([0, 0.0], [delay, r2(Math.min(0.8, delay))]);
    kfs.push([delay, 15.0], [dur, r2(15.0 + Math.min(1.6, dur - delay))]);
    return { play_mode: "single_frame", frame_time: { keyframes: kfs } };
  }

  // 3. Startled Recoil / Heroic Raise-High -> Scrub [17.0 .. 18.6]
  if (pose === "recoil" || pose === "raise_high") {
    const delay = pa.act_delay > 0.05 ? r2(pa.act_delay) : 0;
    if (delay > 0) kfs.push([0, 0.0], [delay, r2(Math.min(0.8, delay))]);
    kfs.push([delay, 17.0], [dur, r2(17.0 + Math.min(1.6, dur - delay))]);
    return { play_mode: "single_frame", frame_time: { keyframes: kfs } };
  }

  // 4. Active Speaker / Expressive Gesture -> Pre-roll calm gaze, then [5.0 .. 9.0] continuous shoulder swing + head nods!
  if (isActiveSpeaker || pose === "gesture") {
    const onset = r2(Math.max(0.04, (pa.act_delay || 0) + Math.min(0.18, dur * 0.12)));
    kfs.push([0, 0.2]);
    if (onset > 0.06) {
      kfs.push([r2(onset - 0.02), 0.5]);
    }
    let cur = onset;
    let firstCycle = true;
    while (cur + 0.15 < dur) {
      const segStart = firstCycle ? 5.0 : 5.65;
      const maxSpan = 8.95 - segStart;
      const span = Math.min(maxSpan, dur - cur);
      kfs.push([r2(cur), segStart]);
      kfs.push([r2(cur + span), r2(segStart + span)]);
      cur += span + 0.02;
      firstCycle = false;
    }
    return { play_mode: "single_frame", frame_time: { keyframes: kfs } };
  }

  // 5. Calm Listener -> Staggered [0.0 .. 4.0] eye saccades & subtle head micro-tilts (desynchronized across ensemble!)
  const phase = r2(((seedIdx * 1.17) % 2.4));
  let cur = 0;
  let startVal = phase;
  while (cur + 0.15 < dur) {
    const span = Math.min(3.95 - startVal, dur - cur);
    kfs.push([r2(cur), startVal]);
    kfs.push([r2(cur + span), r2(startVal + span)]);
    cur += span + 0.02;
    startVal = 0.0;
  }
  return { play_mode: "single_frame", frame_time: { keyframes: kfs } };
}
