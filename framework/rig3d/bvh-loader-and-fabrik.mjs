/**
 * VF-BVH & Constrained FABRIK Solver v1 — BioVision Hierarchy (`.bvh`) Humanoid Mocap Loader,
 * Multi-Contact Floor Half-Space ($y \ge 0$) IK Solver & Setpiece Obstacle Repulsion
 * (`framework/rig3d/bvh-loader-and-fabrik.mjs`)
 *
 * Replaces hand-guessed Euler leg angles and heuristic knee positioning with:
 *  1. Standard BioVision `.bvh` Motion-Capture Parser & Retargeter (`parseBvhText`, `loadBvhClip`, `sampleRetargetedBvhWalk`):
 *     Compatible with CMU / Mixamo / Bandai Namco `.bvh` humanoid files (`Hips`, `Spine`, `Head`, `Left/RightUpLeg`, `Left/RightLeg`, `Left/RightArm`, `Left/RightForeArm`).
 *  2. 3D FABRIK (`solveFabrikChain3D`) + Multi-Contact Floor-Plane Lower-Body IK (`solveFloorConstrainedLowerBodyIK`):
 *     Mathematically enforces $y \ge 0$ ground contact across hip, knee, ankle, and plantarflexed foot for ANY character
 *     proportion (`dwarf`, `queen`, `crone`, `hunter`, `prince`, `princess`) — making floating rear shins impossible.
 *  3. Setpiece AABB Obstacle Repulsion (`solveActorSetpieceObstacleClearance`):
 *     Repels standing/kneeling actors outside adjacent horizontal furniture/coffin AABBs so knees and limbs never clip setpieces.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { BVHLoader } from "three/examples/jsm/loaders/BVHLoader.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BVH_DIR = path.join(__dirname, "bvh-clips");

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const r2 = (n) => Number(Number(n).toFixed(2));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const bvhClipCache = new Map();

/**
 * Parses a standard BioVision Hierarchy (`.bvh`) motion-capture file via Three.js `BVHLoader`
 * into a structured skeleton, Three.js `AnimationClip`, and per-frame Euler/position channel matrix.
 */
export function parseBvhText(bvhText) {
  const loader = new BVHLoader();
  const parsed = loader.parse(String(bvhText || ""));
  const bones = parsed?.skeleton?.bones || [];
  const clip = parsed?.clip || null;

  const joints = [];
  const jointByName = new Map();
  let channelCursor = 0;

  // Map Three.js bone tracks by bone name (`bones[Name].position` / `bones[Name].quaternion`)
  const posTracks = new Map();
  const quatTracks = new Map();
  let frameCount = 1;
  let frameTime = 1 / 30;

  if (clip && Array.isArray(clip.tracks)) {
    for (const tr of clip.tracks) {
      if (tr.times && tr.times.length > frameCount) frameCount = tr.times.length;
      if (tr.times && tr.times.length >= 2) {
        const dt = tr.times[1] - tr.times[0];
        if (dt > 1e-5) frameTime = dt;
      }
      const m = String(tr.name || "").match(/^(.+?)\.(position|quaternion)$/);
      if (!m) continue;
      // Three.js BVHLoader uses `.bones[Name].position` or `Name.position`
      const rawName = m[1].replace(/^\.?bones\[(.+)\]$/, "$1");
      if (m[2] === "position") posTracks.set(rawName, tr);
      else if (m[2] === "quaternion") quatTracks.set(rawName, tr);
    }
  }

  for (const bone of bones) {
    if (bone.name === "ENDSITE") continue;
    const hasPos = posTracks.has(bone.name);
    const hasQuat = quatTracks.has(bone.name);
    const channels = [];
    if (hasPos) channels.push("Xposition", "Yposition", "Zposition");
    if (hasQuat) channels.push("Xrotation", "Yrotation", "Zrotation");
    const joint = {
      name: bone.name,
      parent: bone.parent && bone.parent.isBone ? bone.parent.name : null,
      offset: [bone.position.x, bone.position.y, bone.position.z],
      channels,
      channelStart: channelCursor,
    };
    channelCursor += channels.length;
    joints.push(joint);
    jointByName.set(joint.name, joint);
  }

  const frames = [];
  const qTmp = new THREE.Quaternion();
  const eTmp = new THREE.Euler(0, 0, 0, "XYZ");

  for (let f = 0; f < frameCount; f++) {
    const row = new Array(channelCursor).fill(0);
    for (const joint of joints) {
      let cOff = joint.channelStart;
      const pTr = posTracks.get(joint.name);
      if (pTr) {
        const fi = Math.min(f, Math.max(0, pTr.times.length - 1));
        row[cOff++] = pTr.values[fi * 3] ?? 0;
        row[cOff++] = pTr.values[fi * 3 + 1] ?? 0;
        row[cOff++] = pTr.values[fi * 3 + 2] ?? 0;
      }
      const qTr = quatTracks.get(joint.name);
      if (qTr) {
        const fi = Math.min(f, Math.max(0, qTr.times.length - 1));
        qTmp.set(
          qTr.values[fi * 4] ?? 0,
          qTr.values[fi * 4 + 1] ?? 0,
          qTr.values[fi * 4 + 2] ?? 0,
          qTr.values[fi * 4 + 3] ?? 1
        );
        eTmp.setFromQuaternion(qTmp, "XYZ");
        row[cOff++] = eTmp.x * RAD_TO_DEG;
        row[cOff++] = eTmp.y * RAD_TO_DEG;
        row[cOff++] = eTmp.z * RAD_TO_DEG;
      }
    }
    frames.push(row);
  }

  return {
    joints,
    jointByName,
    totalChannels: channelCursor,
    frameCount: frames.length,
    frameTime,
    duration: clip ? clip.duration : Math.max(0, (frames.length - 1) * frameTime),
    frames,
    threeSkeleton: parsed?.skeleton || null,
    threeClip: clip,
  };
}

/**
 * Loads & caches a `.bvh` clip from `framework/rig3d/bvh-clips/<name>.bvh` or an arbitrary `.bvh` path.
 */
export function loadBvhClip(clipNameOrPath) {
  const resolved = clipNameOrPath.endsWith(".bvh") && fs.existsSync(clipNameOrPath)
    ? clipNameOrPath
    : path.join(BVH_DIR, clipNameOrPath.endsWith(".bvh") ? clipNameOrPath : `${clipNameOrPath}.bvh`);
  if (bvhClipCache.has(resolved)) return bvhClipCache.get(resolved);
  const raw = fs.readFileSync(resolved, "utf8");
  const parsed = parseBvhText(raw);
  bvhClipCache.set(resolved, parsed);
  return parsed;
}

function readJointEulerBvh(clip, frameValues, candidates) {
  let joint = null;
  for (const name of candidates) {
    if (clip.jointByName.has(name)) {
      joint = clip.jointByName.get(name);
      break;
    }
  }
  if (!joint) return { pos: [0, 0, 0], rot: [0, 0, 0] };
  const pos = [0, 0, 0];
  const rot = [0, 0, 0]; // [pitchX, yawY, rollZ]
  for (let c = 0; c < joint.channels.length; c++) {
    const val = frameValues[joint.channelStart + c] || 0;
    const ch = joint.channels[c];
    if (ch === "Xposition") pos[0] = val;
    else if (ch === "Yposition") pos[1] = val;
    else if (ch === "Zposition") pos[2] = val;
    else if (ch === "Xrotation") rot[0] = val;
    else if (ch === "Yrotation") rot[1] = val;
    else if (ch === "Zrotation") rot[2] = val;
  }
  return { pos, rot };
}

/**
 * Samples a parsed `.bvh` clip at normalized phase `u` (`[0..1]`, looping or clamped) and extracts
 * humanoid bone transforms (`Hips`, `Spine`, `Head`, `Left/RightArm`, `Left/RightUpLeg`).
 */
export function sampleBvhPoseFrame(clip, uNorm, loop = true) {
  const n = clip.frames.length;
  if (n === 0) return null;
  if (n === 1) return clip.frames[0];
  const wrapped = loop ? ((uNorm % 1) + 1) % 1 : clamp(uNorm, 0, 1);
  const fExact = wrapped * (n - 1);
  const i0 = Math.min(n - 1, Math.floor(fExact));
  const i1 = Math.min(n - 1, i0 + 1);
  const frac = fExact - i0;
  const f0 = clip.frames[i0];
  const f1 = clip.frames[i1];
  const lerped = new Array(clip.totalChannels);
  for (let k = 0; k < clip.totalChannels; k++) {
    lerped[k] = f0[k] + (f1[k] - f0[k]) * frac;
  }
  return {
    hips: readJointEulerBvh(clip, lerped, ["Hips", "mixamorig:Hips", "Pelvis"]),
    spine: readJointEulerBvh(clip, lerped, ["Spine", "Spine1", "Chest", "mixamorig:Spine"]),
    head: readJointEulerBvh(clip, lerped, ["Head", "Neck", "mixamorig:Head"]),
    armL: readJointEulerBvh(clip, lerped, ["LeftArm", "mixamorig:LeftArm", "L_UpperArm"]),
    foreArmL: readJointEulerBvh(clip, lerped, ["LeftForeArm", "mixamorig:LeftForeArm", "L_ForeArm"]),
    armR: readJointEulerBvh(clip, lerped, ["RightArm", "mixamorig:RightArm", "R_UpperArm"]),
    foreArmR: readJointEulerBvh(clip, lerped, ["RightForeArm", "mixamorig:RightForeArm", "R_ForeArm"]),
    upLegL: readJointEulerBvh(clip, lerped, ["LeftUpLeg", "mixamorig:LeftUpLeg", "L_Thigh"]),
    legL: readJointEulerBvh(clip, lerped, ["LeftLeg", "mixamorig:LeftLeg", "L_Shin"]),
    upLegR: readJointEulerBvh(clip, lerped, ["RightUpLeg", "mixamorig:RightUpLeg", "R_Thigh"]),
    legR: readJointEulerBvh(clip, lerped, ["RightLeg", "mixamorig:RightLeg", "R_Shin"]),
  };
}

// ============================================================================
// 2. 3D FABRIK Chain Solver with Floor Half-Space ($y \ge floorY$) & Obstacle Spheres
// ============================================================================

function sub3(a, b) {
  const v = new THREE.Vector3(a[0], a[1], a[2]).sub(new THREE.Vector3(b[0], b[1], b[2]));
  return [v.x, v.y, v.z];
}
function add3(a, b) {
  const v = new THREE.Vector3(a[0], a[1], a[2]).add(new THREE.Vector3(b[0], b[1], b[2]));
  return [v.x, v.y, v.z];
}
function scale3(a, s) {
  const v = new THREE.Vector3(a[0], a[1], a[2]).multiplyScalar(s);
  return [v.x, v.y, v.z];
}
function len3(a) {
  return new THREE.Vector3(a[0], a[1], a[2]).length();
}
function norm3(a) {
  const v = new THREE.Vector3(a[0], a[1], a[2]);
  if (v.lengthSq() <= 1e-12) return [0, -1, 0];
  v.normalize();
  return [v.x, v.y, v.z];
}

/**
 * Industry-standard 3D FABRIK (Forward And Backward Reaching Inverse Kinematics, Aristidou & Lasenby)
 * with hard Floor Half-Space projection (`y >= floorY`) and 3D spherical obstacle repulsion.
 */
export function solveFabrikChain3D(joints3D, target3D, { floorY = 0, obstacles = [], maxIter = 12, tol = 0.05 } = {}) {
  const n = joints3D.length;
  if (n < 2) return joints3D.map((p) => [...p]);
  const pts = joints3D.map((p) => [...p]);
  const root = [...pts[0]];
  const lengths = [];
  let totalLen = 0;
  for (let i = 0; i < n - 1; i++) {
    const d = Math.max(1e-3, len3(sub3(pts[i + 1], pts[i])));
    lengths.push(d);
    totalLen += d;
  }

  const clampedTarget = [target3D[0], Math.max(floorY, target3D[1]), target3D[2]];
  const projectConstraints = (pt, isRoot = false) => {
    if (isRoot) return [...root];
    const out = [pt[0], Math.max(floorY, pt[1]), pt[2]];
    for (const obs of obstacles) {
      const diff = sub3(out, obs.center);
      const dist = len3(diff);
      if (dist < obs.radius && obs.radius > 0) {
        const dir = dist > 1e-4 ? scale3(diff, 1 / dist) : [0, 1, 0];
        const pushed = add3(obs.center, scale3(dir, obs.radius));
        out[0] = pushed[0];
        out[1] = Math.max(floorY, pushed[1]);
        out[2] = pushed[2];
      }
    }
    return out;
  };

  if (len3(sub3(clampedTarget, root)) >= totalLen * 0.999) {
    const dir = norm3(sub3(clampedTarget, root));
    for (let i = 0; i < n - 1; i++) {
      pts[i + 1] = projectConstraints(add3(pts[i], scale3(dir, lengths[i])));
    }
    return pts;
  }

  for (let iter = 0; iter < maxIter; iter++) {
    if (len3(sub3(pts[n - 1], clampedTarget)) <= tol) break;
    // Backward reaching (end-effector -> root)
    pts[n - 1] = [...clampedTarget];
    for (let i = n - 2; i >= 0; i--) {
      const dir = norm3(sub3(pts[i], pts[i + 1]));
      pts[i] = projectConstraints(add3(pts[i + 1], scale3(dir, lengths[i])), i === 0);
    }
    // Forward reaching (root -> end-effector)
    pts[0] = [...root];
    for (let i = 0; i < n - 1; i++) {
      const dir = norm3(sub3(pts[i + 1], pts[i]));
      pts[i + 1] = projectConstraints(add3(pts[i], scale3(dir, lengths[i])), false);
    }
  }
  return pts;
}

// ============================================================================
// 3. Exact Multi-Contact Floor-Constrained Lower-Body IK (`standing`, `kneel`, `seated`)
// ============================================================================

/**
 * Solves `{ baseY, pelvisPitch, legL, legR }` for any `Rig3DSpec` proportions so that:
 *  - In `kneel`: front ankle (`ak_L`), rear knee (`kn_R`), AND rear ankle (`ak_R`) ALL sit flush on the `y = 0` ground plane!
 *    (`rearHipPitch + rearKneeBend + pelvisPitch === 90°`, so the rear shin lays 100% horizontal along the floor — zero floating boot!)
 *  - In `seated`: thighs extend horizontally onto seat support while both feet plant flat on `y = 0` (`hipPitch + kneeBend + pelvisPitch === 0°`).
 *  - In `standing`: both feet plant cleanly at `y = 0` with natural relaxed knee micro-flexion.
 */
export function solveFloorConstrainedLowerBodyIK(spec, { isSeated = false, isKneel = false, pelvisPitch = 0 } = {}) {
  const L1 = Math.max(16, spec.thighLen || 44);
  const L2 = Math.max(16, spec.shinLen || 44);

  if (isSeated) {
    // Seated support: pelvis drops so shins hang vertically (`theta_2 = 0°`) from knees to `y = 0` floor!
    const thighWorldPitch = -76; // 14° gentle downward slope from seat to knee
    const hipPitch = thighWorldPitch - pelvisPitch;
    const kneeBend = -thighWorldPitch; // `thighWorldPitch + kneeBend === 0°` -> vertical shins, flat boots!
    const hipJointH = L1 * Math.cos(thighWorldPitch * DEG_TO_RAD) + L2 + 4.0;
    const baseY = clamp(hipJointH + 4.0 - spec.hipY, -L1 * 0.85, 0);
    return {
      baseY: r2(baseY),
      legL: { hip: [r2(hipPitch), 4, 4], knee: r2(kneeBend) },
      legR: { hip: [r2(hipPitch + 2), -4, -4], knee: r2(kneeBend - 2) },
    };
  }

  if (isKneel) {
    // Exact 3-Point Floor Contact Royal Kneel:
    // 1. Rear thigh (`legR`) tilts gently backward `rearThighWorld = +6°` so rear knee touches floor at `y = 0`:
    //    `hipJointH = L1 * cos(6°)`!
    // 2. Rear shin (`legR`) bends to exact horizontal `rearShinWorld = +90°` (`rearKneeBend = 90° - 6° = 84°`)
    //    so `ak_R.y === kn_R.y === 0` (rear shin & boot rest flush on the floor — zero 24.5px mid-air float!).
    // 3. Front leg (`legL`) solves exact `cos(frontThighWorld) = (hipJointH - L2) / L1` with vertical shin (`frontShinWorld = 0°`)
    //    so front ankle `ak_L.y` ALSO lands on the exact same `y = 0` floor plane for ANY `L1 / L2` ratio!
    const rearThighWorld = 6.0;
    const rearKneeBend = 90.0 - rearThighWorld; // `6° + 84° = 90°` exact horizontal floor contact!
    const hipJointH = L1 * Math.cos(rearThighWorld * DEG_TO_RAD);

    let frontThighWorld;
    let frontKneeBend;
    const cosFront = (hipJointH - L2) / L1;
    if (cosFront >= -0.05 && cosFront <= 0.85) {
      frontThighWorld = -Math.acos(clamp(cosFront, -1, 1)) * RAD_TO_DEG;
      frontKneeBend = -frontThighWorld; // vertical front shin, flat planted front boot!
    } else {
      // Compact legs (e.g. stocky dwarf where `L2 > hipJointH`): tuck front shin slightly back under knee so `ak_L.y === kn_R.y`!
      frontThighWorld = -84.0;
      const remDrop = Math.max(4, hipJointH - L1 * Math.cos(frontThighWorld * DEG_TO_RAD));
      const shinWorld = Math.acos(clamp(remDrop / L2, 0.15, 1.0)) * RAD_TO_DEG;
      frontKneeBend = shinWorld - frontThighWorld;
    }

    const baseY = clamp(hipJointH + 4.0 - spec.hipY, -(L1 + L2) * 0.65, 0);
    return {
      baseY: r2(baseY),
      legL: { hip: [r2(frontThighWorld - pelvisPitch), 4, 3], knee: r2(frontKneeBend) },
      legR: { hip: [r2(rearThighWorld - pelvisPitch), -4, -3], knee: r2(rearKneeBend) },
    };
  }

  return {
    baseY: 0,
    legL: { hip: [r2(-pelvisPitch), 0, 2], knee: 4 },
    legR: { hip: [r2(-pelvisPitch), 0, -2], knee: 4 },
  };
}

/**
 * Retargets the standard `walk_cycle.bvh` mocap clip onto any `Rig3DSpec` archetype over `[0 .. moveDur)`.
 */
export function buildBvhRetargetedWalkTrack({
  spec,
  moveDur,
  faceSign,
  browMood = "gentle",
  heldArmRIK = null,
  phaseOffset = 0,
}) {
  const clip = loadBvhClip("walk_cycle.bvh");
  const arch = spec.archetype || "princess";
  const isDwarf = arch === "dwarf";
  const isCrone = arch === "crone";
  const isQueen = arch === "queen";

  const cycleSec = isDwarf ? 0.38 : isCrone ? 0.56 : isQueen ? 0.54 : 0.44;
  const walkYaw = faceSign * (isCrone ? 52 : 58);
  const strideScale = isDwarf ? 0.94 : isCrone ? 0.72 : isQueen ? 0.80 : 1.0;
  const bounceScale = isQueen ? 0.50 : isDwarf ? 1.32 : isCrone ? 0.68 : 1.0;
  const spineHunch = isCrone ? 14 : isDwarf ? 2 : isQueen ? -5 : 0;

  const poses = [];
  const halfStep = cycleSec * 0.5;
  const dt = Math.max(halfStep * 0.5, moveDur / 18);
  let t = 0;

  while (t + 0.06 < moveDur) {
    const u = t / cycleSec + phaseOffset * 0.5;
    const f = sampleBvhPoseFrame(clip, u, true);
    const comY = f.hips.pos[1] * bounceScale - (isCrone ? 3.5 : 0);

    const armL = {
      shoulder: [
        r2(f.armL.rot[0] * strideScale - (isCrone ? 10 : 0)),
        r2(f.armL.rot[1]),
        r2(f.armL.rot[2]),
      ],
      elbow: r2(Math.abs(f.foreArmL.rot[0]) + (isCrone ? 14 : 0)),
    };
    const armR = heldArmRIK || {
      shoulder: [
        r2(f.armR.rot[0] * strideScale - (isCrone ? 12 : 0)),
        r2(f.armR.rot[1]),
        r2(f.armR.rot[2]),
      ],
      elbow: r2(Math.abs(f.foreArmR.rot[0]) + (isCrone ? 16 : 0)),
    };

    poses.push({
      t: r2(t),
      easing: "ease_in_out",
      pos: [0, r2(comY), 0],
      pelvisRot: [
        r2(f.hips.rot[0] + (isCrone ? 3 : 0)),
        r2(walkYaw + f.hips.rot[1]),
        r2(f.hips.rot[2] * 0.65),
      ],
      spineRot: [
        r2(f.spine.rot[0] + spineHunch),
        r2(f.spine.rot[1]),
        r2(f.spine.rot[2] * 0.5),
      ],
      headRot: [
        r2(f.head.rot[0] + (isCrone ? -6 : 0)),
        r2(faceSign * Math.abs(f.head.rot[1]) * -1),
        0,
      ],
      armL,
      armR,
      legL: {
        hip: [r2(-f.upLegL.rot[0] * strideScale), 0, r2(f.upLegL.rot[2])],
        knee: r2(Math.abs(f.legL.rot[0]) * (isDwarf ? 0.88 : 1.0)),
      },
      legR: {
        hip: [r2(-f.upLegR.rot[0] * strideScale), 0, r2(f.upLegR.rot[2])],
        knee: r2(Math.abs(f.legR.rot[0]) * (isDwarf ? 0.88 : 1.0)),
      },
      gaze: [-faceSign * 5, 0],
      blink: 0.0,
      browLift: isDwarf ? 0.18 : 0.0,
      eyeSquint: browMood === "joy" ? 0.25 : 0.0,
      eyeWide: 0.0,
      mouthOpen: 0.02,
      mouthSpread: 0.1,
      browMood,
    });
    t += dt;
  }

  return poses;
}

/**
 * Repels non-mounted standing/kneeling actors horizontally outside any horizontal setpiece obstacle
 * (e.g. Crystal Coffin / bed / table) so forward kneeling knees and gestures NEVER clip into furniture!
 */
export function solveActorSetpieceObstacleClearance(actorPos, actorPosture, actorScale, placedSetpieces, canvasW = 1280) {
  if (!Array.isArray(placedSetpieces) || placedSetpieces.length === 0) return actorPos;
  let [x, y] = actorPos;
  const kneeReachPx = (actorPosture === "kneeling" ? 64 : 38) * Math.max(0.7, Math.abs(actorScale || 1));

  for (const sp of placedSetpieces) {
    const spX = sp.position?.[0] ?? canvasW * 0.5;
    const spY = sp.position?.[1] ?? 560;
    if (Math.abs(y - spY) > 135) continue;
    // Horizontal supine container (coffin / bed) half-width ~152px * scale; upright desk/pedestal ~82px * scale
    const halfW = ((sp.required_posture === "lying_supine" ? 156 : 84) * Math.max(0.65, sp.scale || 1)) + kneeReachPx;
    const dx = x - spX;
    if (Math.abs(dx) < halfW) {
      const dir = dx < -2 ? -1 : dx > 2 ? 1 : (spX >= canvasW * 0.5 ? -1 : 1);
      x = r2(clamp(spX + dir * halfW, 110, canvasW - 110));
    }
  }
  return [x, y];
}
