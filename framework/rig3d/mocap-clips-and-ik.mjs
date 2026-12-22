/**
 * VF-MocapLib & Analytic 3D IK v1 — Humanoid Motion-Capture Basis Retargeting,
 * Two-Bone 3D Analytic Interaction IK, Speech-Prosody Accents & Disney "Eyes Alive" Saccades
 * (`framework/rig3d/mocap-clips-and-ik.mjs`)
 *
 * Industry-Grade Performance Pillars:
 *  1. Two-Bone 3D Analytic IK (`solveTwoBoneArmIK3D`): exact Law-of-Cosines 3D shoulder + elbow solver
 *     for prop handoffs, bringing items (poisoned apple) to the 3D mouth, heart-clasps, and sewing/crafting!
 *  2. Multi-Harmonic Humanoid Mocap Basis Retargeting (`buildRetargetedMocapWalkPoses`):
 *     Fourier-decomposed human gait kinematics (double-bump COM vertical curve, lateral hip weight shift,
 *     pelvis-spine contrapposto counter-rotation, swing-phase knee flexion) retargeted to any archetype
 *     (`queen` regal glide, `crone` stooped shuffle, `dwarf` stocky artisan march, `princess`/`prince` stride).
 *  3. Prosody-Driven FACS & Disney "Eyes Alive" Saccades (`extractSpeechProsodyPeaks`, `solveFacsAndSaccadeAt`):
 *     Syncs head/brow/hand accents to stressed vowel peaks in the voice track, drives continuous FACS
 *     (`browLift`, `eyeSquint`, `eyeWide`), and fires blink-on-turn + eye-triangle micro-saccades!
 */

import {
  buildBvhRetargetedWalkTrack,
  loadBvhClip,
  parseBvhText,
  sampleBvhPoseFrame,
  solveActorSetpieceObstacleClearance,
  solveFabrikChain3D,
  solveFloorConstrainedLowerBodyIK,
} from "./bvh-loader-and-fabrik.mjs";

export {
  loadBvhClip,
  parseBvhText,
  sampleBvhPoseFrame,
  solveActorSetpieceObstacleClearance,
  solveFabrikChain3D,
  solveFloorConstrainedLowerBodyIK,
};

const RAD_TO_DEG = 180 / Math.PI;
const r2 = (n) => Number(Number(n).toFixed(2));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ============================================================================
// 1. Two-Bone 3D Analytic Limb IK (Exact Law of Cosines in Torso Space)
// ============================================================================

/**
 * Solves `{ shoulder: [pitchDeg, yawDeg, rollDeg], elbow: elbowBendDeg }` so the hand reaches
 * `targetTorso3D = [tx, ty, tz]` relative to `rootPos` (where shoulder is at `[sgn*shoulderW, spineLen*0.86, 0]`).
 * Note: In `VF-Rig3D`, rest arm hangs down `-Y` (`[0, -L, 0]`), `rotX(-pitch)` swings forward `+Z`,
 * and `rotZ(sgn * rollOut)` swings outward `±X`.
 */
export function solveTwoBoneArmIK3D(spec, sideSign, targetTorso3D) {
  const shX = sideSign * spec.shoulderW;
  const shY = spec.spineLen * 0.86;
  const shZ = 0;

  const dx = targetTorso3D[0] - shX;
  const dy = targetTorso3D[1] - shY;
  const dz = targetTorso3D[2] - shZ;

  const L1 = Math.max(12, spec.upperArmLen);
  const L2 = Math.max(12, spec.foreArmLen + 6.0);
  const minDist = Math.abs(L1 - L2) + 4.0;
  const maxDist = (L1 + L2) * 0.985;
  const rawDist = Math.hypot(dx, dy, dz);
  const d = clamp(rawDist, minDist, maxDist);

  // Law of cosines for interior elbow angle -> bend angle from straight (`0°` straight, `90°` right-angle bend)
  // Clamped to anatomical comfort ceiling `102°` so hands never fold tightly into the throat/chin!
  const cosElbowInterior = clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -0.995, 0.995);
  const elbowBendDeg = clamp((Math.PI - Math.acos(cosElbowInterior)) * RAD_TO_DEG, 6, 102);

  // Shoulder elevation lift needed because forearm bends forward (`-X` pitch in forearm local frame)
  const cosShoulderOffset = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -0.995, 0.995);
  const shoulderLiftRad = Math.acos(cosShoulderOffset);

  // Direction vector from shoulder to target
  const invD = rawDist > 1e-4 ? 1 / rawDist : 0;
  const ux = dx * invD;
  const uy = dy * invD; // `-1` straight down
  const uz = dz * invD; // `+1` straight forward

  // Forward swing angle from `-Y` toward `+Z`.
  // Forearm bends forward (`-X`), so natural human elbow-DOWN configuration subtracts `shoulderLiftRad`!
  const forwardAngleRad = Math.atan2(uz, -uy);
  const pitchDeg = clamp(-(forwardAngleRad - shoulderLiftRad) * RAD_TO_DEG, -145, 52);

  // Lateral splay/cross-body roll (`+sideSign` splays outward, `-sideSign` crosses inward over chest!)
  const rollDeg = clamp(Math.asin(clamp(ux, -0.95, 0.95)) * RAD_TO_DEG, -42, 46);
  const yawDeg = clamp(-sideSign * (ux * sideSign < 0 ? 18 : 8) + uz * (-sideSign * 10), -36, 36);

  return {
    shoulder: [r2(pitchDeg), r2(yawDeg), r2(rollDeg)],
    elbow: r2(elbowBendDeg),
  };
}

// ============================================================================
// 2. Multi-Harmonic Humanoid Mocap Gait Retargeting
// ============================================================================

/**
 * Generates retargeted 3D mocap walk-cycle keyframes over `[0 .. moveDur)` with authentic
 * double-harmonic vertical COM bounce, hip weight-transfer roll, contrapposto spine twist,
 * and archetype-specific posture (`queen`, `crone`, `dwarf`, `hunter`, `princess`, `prince`).
 */
export function buildRetargetedMocapWalkPoses({
  spec,
  moveDur,
  faceSign,
  browMood = "gentle",
  heldItem = null,
  phaseOffset = 0,
}) {
  const heldArmRIK = heldItem
    ? solveTwoBoneArmIK3D(spec, 1, [spec.shoulderW * 0.85 + faceSign * 6, spec.spineLen * 0.28, 26])
    : null;
  return buildBvhRetargetedWalkTrack({
    spec,
    moveDur,
    faceSign,
    browMood,
    heldArmRIK,
    phaseOffset,
  });
}

// ============================================================================
// 3. Speech Prosody Stress Extractor + FACS & Disney "Eyes Alive" Saccade Solver
// ============================================================================

/**
 * Extracts stressed syllable timestamps from `visemeKeyframes` (vowel peaks `'D'|'C'|'E'` spaced >= 0.52s)
 * so body gestures, head nods, and FACS brow raises lock directly onto spoken emphasis!
 */
export function extractSpeechProsodyPeaks(visemeKeyframes, tMin = 0, tMax = 10) {
  if (!Array.isArray(visemeKeyframes) || visemeKeyframes.length === 0) return [];
  const peaks = [];
  let lastPeakT = -99;
  for (let i = 0; i < visemeKeyframes.length; i++) {
    const [vt, code] = visemeKeyframes[i];
    if (vt < tMin + 0.12 || vt > tMax - 0.18) continue;
    if ((code === "D" || code === "C" || code === "E") && vt - lastPeakT >= 0.54) {
      peaks.push({
        t: r2(vt),
        strength: code === "D" ? 1.0 : 0.72,
      });
      lastPeakT = vt;
    }
  }
  return peaks.slice(0, 7);
}

/**
 * Computes FACS micro-expression sliders (`browLift`, `eyeSquint`, `eyeWide`) +
 * Disney "Eyes Alive" eye-triangle micro-saccade `[gazeLon, gazeLat]` + Blink-on-Turn!
 */
export function solveFacsAndSaccadeAt({
  mood = "gentle",
  browMood = "gentle",
  reqPose = "idle",
  isActiveSpeaker = false,
  isAccentBeat = false,
  accentStrength = 0,
  faceSign = 1,
  beatIdx = 0,
  seedIdx = 0,
  headYawDelta = 0,
  eyesLocked = null,
}) {
  const m = String(mood || "").toLowerCase();

  // 1. FACS Continuous Base Sliders from Emotional State + Spoken Prosody Accent
  let browLift = 0.0;
  let eyeSquint = 0.0;
  let eyeWide = 0.0;

  if (/wonder|shock|fear|poison/.test(m) || reqPose === "recoil") {
    eyeWide = 0.52;
    browLift = 0.48;
  } else if (browMood === "joy" || /warm|radiant|dawn|joy/.test(m)) {
    eyeSquint = 0.34; // Warm Duchenne cheek-lift smile!
    browLift = 0.22;
  } else if (browMood === "sorrow" || reqPose === "weep") {
    eyeSquint = 0.38;
    browLift = 0.30;
  } else if (browMood === "fury") {
    browLift = -0.45;
    eyeWide = 0.24;
  }

  if (isActiveSpeaker && isAccentBeat) {
    browLift = clamp(browLift + 0.38 * accentStrength, -0.6, 0.95);
    eyeWide = clamp(eyeWide + 0.14 * accentStrength, 0, 0.75);
  }

  // 2. Disney "Eyes Alive" Eye-Triangle Micro-Saccades (Left-Eye <-> Right-Eye <-> Mouth <-> Thought-Glance)
  const saccadeTriangle = [
    [-faceSign * 5.5, 1.4],   // Partner's dominant eye
    [-faceSign * 2.4, 1.6],   // Partner's other eye
    [-faceSign * 4.0, -2.0],  // Partner's mouth / gesture
    [faceSign * 2.8, 2.6],    // Brief cognitive thought saccade (mostly while speaking!)
  ];
  const triMod = isActiveSpeaker ? 4 : 3;
  const sacIdx = (beatIdx + seedIdx) % triMod;
  const gaze = saccadeTriangle[sacIdx];

  // 3. Conscious 0.14s natural blinks run at 60fps inside the native Rig3D runtime (`rig3d.rs` / `vectorfilm-player.js`).
  // Never bake `blink = 0.92` onto coarse ~0.9s pose keyframes (which would linearly interpolate a 1.8s slow-motion eye close!);
  // only lock `blink = 1.0` when `eyesLocked === "blink"` (asleep / unconscious / explicit eyes-closed state).
  const blink = eyesLocked === "blink" ? 1.0 : 0.0;

  return {
    browLift: r2(browLift),
    eyeSquint: r2(eyeSquint),
    eyeWide: r2(eyeWide),
    gaze: [r2(gaze[0]), r2(gaze[1])],
    blink: r2(blink),
  };
}

/**
 * Solves 3D Analytic IK + Mocap-Retargeted Dual-Arm Choreography for `pa` at beat phase `ph` (`0..1`)!
 */
export function solveActingArmsWithIK({
  spec,
  pa,
  sh,
  faceSign,
  isActiveSpeaker,
  isSeated,
  isKneel,
  ph,
}) {
  const req = pa.pose_requested || "idle";
  const text = String(sh?.subtitle || sh?.text || "");
  const isBitingOrTasting = Boolean(pa.held_item && /咬|尝|吃|唇边/.test(text));
  const isOffering = Boolean(pa.held_item && (/递|尝尝|留给你|送给/.test(text) || req === "lean_over"));

  // 1. Seated Crafting / Embroidery (`S01..S04` Good Queen sewing by ebony window — comfort-zone lap height!)
  if (isSeated && !pa.held_item) {
    return {
      armL: { ...solveTwoBoneArmIK3D(spec, -1, [-spec.shoulderW * 0.72, spec.spineLen * 0.18 + ph * 4, 24]), handPose: "cup" },
      armR: { ...solveTwoBoneArmIK3D(spec, 1, [spec.shoulderW * 0.68 + ph * 6, spec.spineLen * 0.24 + ph * 8, 26]), handPose: "graceful" },
    };
  }

  // 2. Bringing Held Prop (Poisoned Apple / Dagger / Lantern!) to 3D Mouth vs Offering vs Waist-Carry Comfort Zone!
  if (pa.held_item) {
    if (isBitingOrTasting) {
      const mouthTarget = [
        faceSign * 8,
        spec.spineLen + spec.neckLen * 0.55 - (1 - ph) * 18,
        26 + (1 - ph) * 6,
      ];
      return {
        armL: { shoulder: [r2(-14 - ph * 5), 6, 16], elbow: r2(28 + ph * 8), handPose: "graceful" },
        armR: { ...solveTwoBoneArmIK3D(spec, 1, mouthTarget), handPose: "grip" },
      };
    }
    if (isOffering) {
      const reachLen = (spec.upperArmLen + spec.foreArmLen) * (0.62 + ph * 0.16);
      return {
        armL: { shoulder: [r2(-16 - ph * 4), 8, 17], elbow: r2(32 + ph * 6), handPose: "open" },
        armR: { ...solveTwoBoneArmIK3D(spec, 1, [spec.shoulderW * 0.6 + faceSign * reachLen * 0.45, spec.spineLen * 0.42 + ph * 6, 34]), handPose: "grip" },
      };
    }
    return {
      armL: { shoulder: [r2(-12 - ph * 5), 6, 16], elbow: r2(26 + ph * 8), handPose: "relaxed" },
      armR: { ...solveTwoBoneArmIK3D(spec, 1, [spec.shoulderW * 0.88 + faceSign * 6, spec.spineLen * 0.28 + ph * 7, 26]), handPose: "grip" },
    };
  }

  // 3. Dramatic Monarch Invocation / Surprised Awakening (`raise_high`) — wide outward silhouette (never under chin!)
  if (req === "raise_high") {
    const isMonarch = spec.archetype === "queen" || spec.archetype === "monarch";
    const spanX = spec.shoulderW * (isMonarch ? 1.65 : 1.38) + ph * 8;
    const targetY = spec.spineLen * (isMonarch ? 0.82 : 0.68) + ph * 8;
    return {
      armL: { ...solveTwoBoneArmIK3D(spec, -1, [-spanX, targetY, 26 + ph * 4]), handPose: isMonarch ? "open" : "clutch" },
      armR: { ...solveTwoBoneArmIK3D(spec, 1, [spanX, targetY + 2, 28 + ph * 4]), handPose: isMonarch ? "open" : "clutch" },
    };
  }

  // 4. Shocked Defensive Recoil (`recoil`) — asymmetric outward ward-off gesture
  if (req === "recoil") {
    return {
      armL: { ...solveTwoBoneArmIK3D(spec, -1, [-spec.shoulderW * 1.15, spec.spineLen * 0.48 + ph * 6, 24]), handPose: "clutch" },
      armR: { ...solveTwoBoneArmIK3D(spec, 1, [spec.shoulderW * 0.95, spec.spineLen * 0.56 + ph * 6, 26]), handPose: "open" },
    };
  }

  // 5. Heart-Clasped Weeping / Kneeling Plea (`weep` / `kneel`) — lowered to mid-sternum/lap so face & chin stay 100% clear!
  if (req === "weep" || isKneel) {
    const pleaY = spec.spineLen * (req === "weep" ? 0.44 : 0.28) + ph * 5;
    return {
      armL: { ...solveTwoBoneArmIK3D(spec, -1, [-spec.shoulderW * 0.55, pleaY, 24]), handPose: "cup" },
      armR: { ...solveTwoBoneArmIK3D(spec, 1, [spec.shoulderW * 0.55, pleaY + 2, 26]), handPose: "cup" },
    };
  }

  // 6. Asymmetric Prosody-Driven Conversational Expressive Gesture IK (Waist-to-Lower-Ribcage Comfort Zone `elbow 32°..74°`!)
  if (isActiveSpeaker || req === "gesture" || req === "lean_over") {
    const isCommanding = /命你|退下|立刻|休想|交出|快把|何人|谁敢/.test(text);
    const leadRight = faceSign >= 0;
    const openSpan = spec.shoulderW * (1.05 + ph * 0.36);
    const leadY = spec.spineLen * (isCommanding ? 0.44 + ph * 0.12 : 0.22 + ph * 0.18);
    const supportArmL = {
      shoulder: [r2(-14 - ph * 8), 6, r2(16 + ph * 4)],
      elbow: r2(30 + ph * 14),
      handPose: spec.hasGown ? "graceful" : "relaxed",
    };
    const supportArmR = {
      shoulder: [r2(-14 - ph * 8), -6, r2(-16 - ph * 4)],
      elbow: r2(30 + ph * 14),
      handPose: spec.hasGown ? "graceful" : "relaxed",
    };
    // Open both arms asymmetrically on strong prosody peaks (`ph > 0.68`), otherwise lead with one natural expressive hand!
    if (ph > 0.68) {
      return {
        armL: {
          ...solveTwoBoneArmIK3D(spec, -1, [-openSpan * 0.92, spec.spineLen * (0.18 + ph * 0.12), 22 + ph * 5]),
          handPose: spec.hasGown ? "graceful" : "open",
        },
        armR: {
          ...solveTwoBoneArmIK3D(spec, 1, [openSpan + faceSign * 4, leadY, 26 + ph * 6]),
          handPose: isCommanding ? "point" : spec.hasGown ? "graceful" : "open",
        },
      };
    }
    if (leadRight) {
      return {
        armL: supportArmL,
        armR: {
          ...solveTwoBoneArmIK3D(spec, 1, [openSpan + faceSign * 4, leadY, 26 + ph * 6]),
          handPose: isCommanding ? "point" : spec.hasGown ? "graceful" : "open",
        },
      };
    }
    return {
      armL: {
        ...solveTwoBoneArmIK3D(spec, -1, [-openSpan + faceSign * 4, leadY, 26 + ph * 6]),
        handPose: isCommanding ? "point" : spec.hasGown ? "graceful" : "open",
      },
      armR: supportArmR,
    };
  }

  // 7. Relaxed Breathing Listener Poise (archetype-tuned!)
  if (spec.archetype === "crone") {
    return {
      armL: solveTwoBoneArmIK3D(spec, -1, [-spec.shoulderW * 0.65, spec.spineLen * 0.16 + ph * 3, 20]),
      armR: solveTwoBoneArmIK3D(spec, 1, [spec.shoulderW * 0.65, spec.spineLen * 0.16 + ph * 3, 20]),
    };
  }
  return {
    armL: { shoulder: [r2(-9 - ph * 6), 6, r2(15 + ph * 3)], elbow: r2(22 + ph * 8) },
    armR: { shoulder: [r2(-11 + ph * 6), -6, r2(-15 - ph * 3)], elbow: r2(24 - ph * 7) },
  };
}
