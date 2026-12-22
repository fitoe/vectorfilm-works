/**
 * VF-Rig3D v2 — Studio-Grade 2.5D Vector Character, Cel-Shading, Spring-Physics & Socket Engine
 * (`framework/rig3d/parametric-3d-rig.mjs`)
 *
 * Implements all 4 industry-standard 2.5D vector animation pillars while preserving 100% pure 2D
 * cubic-Bézier vector output (zero WebGL/3D mesh dependency, zero plastic CG look):
 *
 *  1. Surface-Bound Hand-Crafted 2D Bézier Art Contours & Pose-Space Sculpting (Live2D / Blender GP style):
 *     - Sculpted portrait head silhouette with 3/4 cheek/jaw pose-space contour morphing,
 *     - Multi-strand scalloped back hair, spring-driven cheek/temple side locks (`side_lock_L/R`),
 *       parted storybook bangs + translucent hair gloss ribbon (`hair_shine`),
 *     - Expressive eyes with iris gaze, directional light catchlights, winged calligraphic upper lashes,
 *     - Scalloped pleated gowns/coats with 3D surface-projected vertical fold strokes & front bodice panels,
 *     - Sculpted mitten+thumb hands & style-specific 3D collars (`royal_high`, `sweetheart`, `artisan_lapel`).
 *
 *  2. Seamless Continuous Envelope Skinning + Dynamic Joint Crease + 3D Normal-Driven Cel-Shading & Rim-Light:
 *     - Smooth C1 2-bone limb envelope with anatomical elbow volume + automatic interior elbow crease stroke,
 *     - Virtual 3D key-light vector `light_dir` drives pure-vector crescent cel-shadows & backlit rim-highlights!
 *
 *  3. Deterministic Spring-Pendulum Secondary Physics + 3D Attachment Sockets:
 *     - `solveRig3DSpringTrack` integrates 2nd-order damped spring dynamics from real 3D linear & angular velocity
 *       for hair, side locks, pointed caps, billowing cloaks, and skirt hems (lag, centrifugal flare, overshoot),
 *     - Exact 3D-projected `hand_l`, `hand_r`, `head`, `torso` sockets for depth-accurate held props & cross-actor handoffs.
 *
 *  4. Dual-Mode Output:
 *     - **Native `.vf` Runtime Protocol (`buildRig3DSymbolDef` + `buildRig3DInstanceLayer`)**: stores the art rig
 *       ONCE in `project.symbols[].rig3d` (~3 KB) and compact pose/spring tracks (~0.5 KB/shot) in `symbol_instance.rig3d_track`!
 *     - **Legacy Fallback (`bakeRig3DActorLayers`)**: optional compile-time `path_keyframes` baking.
 */

const DEG = Math.PI / 180;
const KAPPA = 0.5522847498;
const r2 = (n) => Number(Number(n).toFixed(2));
const r1 = (n) => Number(Number(n).toFixed(1));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ============================================================================
// 1. Minimal 3D Linear Algebra & Perspective/Ortho Camera Projector
// ============================================================================

export function add3(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
export function sub3(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
export function scale3(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}
export function lerp3(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
export function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
export function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
export function norm3(a) {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-6 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1];
}

/**
 * Intrinsic Euler rotation matrix `Rz(roll) * Ry(yaw) * Rx(pitch)` (degrees).
 *  - `+X` = screen right, `+Y` = world UP, `+Z` = toward camera.
 */
export function rotMat3(pitchDeg = 0, yawDeg = 0, rollDeg = 0) {
  const px = pitchDeg * DEG;
  const py = yawDeg * DEG;
  const pz = rollDeg * DEG;
  const cx = Math.cos(px), sx = Math.sin(px);
  const cy = Math.cos(py), sy = Math.sin(py);
  const cz = Math.cos(pz), sz = Math.sin(pz);

  const rx = [
    [1, 0, 0],
    [0, cx, -sx],
    [0, sx, cx],
  ];
  const ry = [
    [cy, 0, sy],
    [0, 1, 0],
    [-sy, 0, cy],
  ];
  const rz = [
    [cz, -sz, 0],
    [sz, cz, 0],
    [0, 0, 1],
  ];
  return mulMat3(rz, mulMat3(ry, rx));
}

export function mulMat3(A, B) {
  const out = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      out[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
    }
  }
  return out;
}

export function xfVec3(M, v) {
  return [
    M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
  ];
}

export function createCamera3D({
  origin2D = [0, 0],
  scale = 1.0,
  fov = 950,
  orbitYawDeg = 0,
  orbitPitchDeg = 0,
  target3D = [0, 90, 0],
} = {}) {
  const Rcam = mulMat3(rotMat3(-orbitPitchDeg, 0, 0), rotMat3(0, -orbitYawDeg, 0));
  return {
    origin2D,
    scale,
    fov,
    Rcam,
    target3D,
    transformPoint(p3) {
      const rel = sub3(p3, target3D);
      return add3(xfVec3(Rcam, rel), target3D);
    },
    transformDir(d3) {
      return norm3(xfVec3(Rcam, d3));
    },
    project(p3) {
      const cp = this.transformPoint(p3);
      const persp = fov > 50 ? fov / Math.max(120, fov - cp[2]) : 1.0;
      const s = scale * persp;
      return {
        x: origin2D[0] + cp[0] * s,
        y: origin2D[1] - cp[1] * s,
        z: cp[2],
        s,
      };
    },
  };
}

// ============================================================================
// 2. Storybook Bézier Art Primitives & Surface-Bound Contour Builders
// ============================================================================

export function orientedEllipseBezierD(cx, cy, ux, uy, vx, vy) {
  const p0 = [cx + ux, cy + uy];
  const p1 = [cx + vx, cy + vy];
  const p2 = [cx - ux, cy - uy];
  const p3 = [cx - vx, cy - vy];
  const c01a = [p0[0] + vx * KAPPA, p0[1] + vy * KAPPA];
  const c01b = [p1[0] + ux * KAPPA, p1[1] + uy * KAPPA];
  const c12a = [p1[0] - ux * KAPPA, p1[1] - uy * KAPPA];
  const c12b = [p2[0] + vx * KAPPA, p2[1] + vy * KAPPA];
  const c23a = [p2[0] - vx * KAPPA, p2[1] - vy * KAPPA];
  const c23b = [p3[0] - ux * KAPPA, p3[1] - uy * KAPPA];
  const c30a = [p3[0] + ux * KAPPA, p3[1] + uy * KAPPA];
  const c30b = [p0[0] - vx * KAPPA, p0[1] - vy * KAPPA];
  return (
    `M ${r1(p0[0])},${r1(p0[1])} ` +
    `C ${r1(c01a[0])},${r1(c01a[1])} ${r1(c01b[0])},${r1(c01b[1])} ${r1(p1[0])},${r1(p1[1])} ` +
    `C ${r1(c12a[0])},${r1(c12a[1])} ${r1(c12b[0])},${r1(c12b[1])} ${r1(p2[0])},${r1(p2[1])} ` +
    `C ${r1(c23a[0])},${r1(c23a[1])} ${r1(c23b[0])},${r1(c23b[1])} ${r1(p3[0])},${r1(p3[1])} ` +
    `C ${r1(c30a[0])},${r1(c30a[1])} ${r1(c30b[0])},${r1(c30b[1])} ${r1(p0[0])},${r1(p0[1])} Z`
  );
}

/**
 * Pose-Space Sculpted Portrait Head Contour (6-C closed cubic Bézier):
 * Soft storybook cheek swell + tapered chin + 3/4 yaw cheek protrusion!
 */
export function sculptedPortraitHeadD(cx, cy, ux, uy, vx, vy, yawSin = 0, chinTaper = 0.62) {
  // Appealing storybook tapered portrait contour: full cranium (`top -> temple`), delicate tapered cheek & chin!
  const cheekL = 0.84 + Math.max(0, -yawSin) * 0.08;
  const cheekR = 0.84 + Math.max(0, yawSin) * 0.08;
  const jawShift = yawSin * 0.08;
  const ct = 0.42 * chinTaper;

  const top = [cx + vx * 1.02, cy + vy * 1.02];
  const templeR = [cx + ux * 0.98 + vx * 0.28, cy + uy * 0.98 + vy * 0.28];
  const cheekPtR = [cx + ux * cheekR - vx * 0.34, cy + uy * cheekR - vy * 0.34];
  const chin = [cx + ux * jawShift - vx * 0.98, cy + uy * jawShift - vy * 0.98];
  const cheekPtL = [cx - ux * cheekL - vx * 0.34, cy - uy * cheekL - vy * 0.34];
  const templeL = [cx - ux * 0.98 + vx * 0.28, cy - uy * 0.98 + vy * 0.28];

  return (
    `M ${r1(top[0])},${r1(top[1])} ` +
    `C ${r1(top[0] + ux * 0.58)},${r1(top[1] + uy * 0.58)} ${r1(templeR[0] + vx * 0.38)},${r1(templeR[1] + vy * 0.38)} ${r1(templeR[0])},${r1(templeR[1])} ` +
    `C ${r1(templeR[0] - vx * 0.24)},${r1(templeR[1] - vy * 0.24)} ${r1(cheekPtR[0] + vx * 0.22)},${r1(cheekPtR[1] + vy * 0.22)} ${r1(cheekPtR[0])},${r1(cheekPtR[1])} ` +
    `C ${r1(cheekPtR[0] - vx * 0.34)},${r1(cheekPtR[1] - vy * 0.34)} ${r1(chin[0] + ux * ct)},${r1(chin[1] + uy * ct)} ${r1(chin[0])},${r1(chin[1])} ` +
    `C ${r1(chin[0] - ux * ct)},${r1(chin[1] - uy * ct)} ${r1(cheekPtL[0] - vx * 0.34)},${r1(cheekPtL[1] - vy * 0.34)} ${r1(cheekPtL[0])},${r1(cheekPtL[1])} ` +
    `C ${r1(cheekPtL[0] + vx * 0.22)},${r1(cheekPtL[1] + vy * 0.22)} ${r1(templeL[0] - vx * 0.24)},${r1(templeL[1] - vy * 0.24)} ${r1(templeL[0])},${r1(templeL[1])} ` +
    `C ${r1(templeL[0] + vx * 0.38)},${r1(templeL[1] + vy * 0.38)} ${r1(top[0] - ux * 0.58)},${r1(top[1] - uy * 0.58)} ${r1(top[0])},${r1(top[1])} Z`
  );
}

/**
 * Crescent Cel-Shadow or Rim-Light Path on an Oriented 2D Ellipse (`4-C` closed crescent!).
 * `lightAngleRad` is the 2D direction of the light in the `(u, v)` basis;
 * `isRim = false` -> shadow crescent on `-L` side; `isRim = true` -> thin rim highlight on `+L` side.
 */
export function crescentShadingBezierD(cx, cy, ux, uy, vx, vy, lightU, lightV, isRim = false) {
  const len = Math.hypot(lightU, lightV);
  const lu = len > 1e-4 ? (lightU / len) * (isRim ? 1 : -1) : isRim ? -0.7 : 0.7;
  const lv = len > 1e-4 ? (lightV / len) * (isRim ? 1 : -1) : isRim ? 0.7 : -0.7;
  const pu = -lv;
  const pv = lu;

  // Outer arc along `L` hemisphere from `-perp` -> `+L` -> `+perp`
  const axisX = ux * lu + vx * lv;
  const axisY = uy * lu + vy * lv;
  const perpX = ux * pu + vx * pv;
  const perpY = uy * pu + vy * pv;

  const pTop = [cx + perpX, cy + perpY];
  const pMid = [cx + axisX, cy + axisY];
  const pBot = [cx - perpX, cy - perpY];
  const inset = isRim ? 0.84 : 0.42;
  const pInner = [cx + axisX * inset, cy + axisY * inset];

  return (
    `M ${r1(pTop[0])},${r1(pTop[1])} ` +
    `C ${r1(pTop[0] + axisX * KAPPA)},${r1(pTop[1] + axisY * KAPPA)} ${r1(pMid[0] + perpX * KAPPA)},${r1(pMid[1] + perpY * KAPPA)} ${r1(pMid[0])},${r1(pMid[1])} ` +
    `C ${r1(pMid[0] - perpX * KAPPA)},${r1(pMid[1] - perpY * KAPPA)} ${r1(pBot[0] + axisX * KAPPA)},${r1(pBot[1] + axisY * KAPPA)} ${r1(pBot[0])},${r1(pBot[1])} ` +
    `C ${r1(pBot[0] + axisX * (KAPPA * inset))},${r1(pBot[1] + axisY * (KAPPA * inset))} ${r1(pInner[0] - perpX * (KAPPA * 0.88))},${r1(pInner[1] - perpY * (KAPPA * 0.88))} ${r1(pInner[0])},${r1(pInner[1])} ` +
    `C ${r1(pInner[0] + perpX * (KAPPA * 0.88))},${r1(pInner[1] + perpY * (KAPPA * 0.88))} ${r1(pTop[0] + axisX * (KAPPA * inset))},${r1(pTop[1] + axisY * (KAPPA * inset))} ${r1(pTop[0])},${r1(pTop[1])} Z`
  );
}

/**
 * Seamless C1 Continuous 2-Bone Limb Skinning with Anatomical Elbow Volume (`6-C` closed envelope)
 * PLUS optional interior elbow crease stroke (`1-C` open curve)!
 */
export function project2BoneLimbBezierD(cam, p0_3d, p1_3d, p2_3d, w0, w1, w2) {
  const a = cam.project(p0_3d);
  const b = cam.project(p1_3d);
  const c = cam.project(p2_3d);

  const perp = (p, q, fallback = [1, 0]) => {
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const l = Math.hypot(dx, dy);
    return l > 0.5 ? [-dy / l, dx / l] : fallback;
  };
  const dir = (p, q, fallback = [0, 1]) => {
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const l = Math.hypot(dx, dy);
    return l > 0.5 ? [dx / l, dy / l] : fallback;
  };

  const n1 = perp(a, b, [1, 0]);
  const n2 = perp(b, c, n1);
  const d1 = dir(a, b, [0, 1]);
  const d2 = dir(b, c, d1);
  // Miter-clamped bisector prevents elbow pinching on sharp 90°-130° bends!
  const rawMx = (n1[0] + n2[0]) * 0.5;
  const rawMy = (n1[1] + n2[1]) * 0.5;
  const ml = Math.max(0.58, Math.hypot(rawMx, rawMy));
  const nm = [rawMx / ml, rawMy / ml];

  const r0 = w0 * a.s;
  const r1w = w1 * b.s;
  const r2w = w2 * c.s;
  const seg1 = Math.hypot(b.x - a.x, b.y - a.y) * 0.36;
  const seg2 = Math.hypot(c.x - b.x, c.y - b.y) * 0.36;

  const L0 = [a.x + n1[0] * r0, a.y + n1[1] * r0];
  const R0 = [a.x - n1[0] * r0, a.y - n1[1] * r0];
  const L1 = [b.x + nm[0] * r1w, b.y + nm[1] * r1w];
  const R1 = [b.x - nm[0] * r1w, b.y - nm[1] * r1w];
  const L2 = [c.x + n2[0] * r2w, c.y + n2[1] * r2w];
  const R2 = [c.x - n2[0] * r2w, c.y - n2[1] * r2w];

  const t1x = d1[0] * seg1, t1y = d1[1] * seg1;
  const t2x = d2[0] * seg2, t2y = d2[1] * seg2;
  const tm = norm2([d1[0] + d2[0], d1[1] + d2[1]], d1);
  const cap0 = r0 * 0.85;
  const cap2 = r2w * 0.92;

  return (
    `M ${r1(L0[0])},${r1(L0[1])} ` +
    `C ${r1(L0[0] + t1x)},${r1(L0[1] + t1y)} ${r1(L1[0] - tm[0] * seg1)},${r1(L1[1] - tm[1] * seg1)} ${r1(L1[0])},${r1(L1[1])} ` +
    `C ${r1(L1[0] + tm[0] * seg2)},${r1(L1[1] + tm[1] * seg2)} ${r1(L2[0] - t2x)},${r1(L2[1] - t2y)} ${r1(L2[0])},${r1(L2[1])} ` +
    `C ${r1(L2[0] + d2[0] * cap2)},${r1(L2[1] + d2[1] * cap2)} ${r1(R2[0] + d2[0] * cap2)},${r1(R2[1] + d2[1] * cap2)} ${r1(R2[0])},${r1(R2[1])} ` +
    `C ${r1(R2[0] - t2x)},${r1(R2[1] - t2y)} ${r1(R1[0] + tm[0] * seg2)},${r1(R1[1] + tm[1] * seg2)} ${r1(R1[0])},${r1(R1[1])} ` +
    `C ${r1(R1[0] - tm[0] * seg1)},${r1(R1[1] - tm[1] * seg1)} ${r1(R0[0] + t1x)},${r1(R0[1] + t1y)} ${r1(R0[0])},${r1(R0[1])} ` +
    `C ${r1(R0[0] - d1[0] * cap0)},${r1(R0[1] - d1[1] * cap0)} ${r1(L0[0] - d1[0] * cap0)},${r1(L0[1] - d1[1] * cap0)} ${r1(L0[0])},${r1(L0[1])} Z`
  );
}

function norm2(v, fb = [1, 0]) {
  const l = Math.hypot(v[0], v[1]);
  return l > 1e-4 ? [v[0] / l, v[1] / l] : fb;
}

/**
 * Interior Joint Crease Stroke (`1-C` open curve at inner elbow bend).
 */
export function projectJointCreaseD(cam, p0_3d, p1_3d, p2_3d, w1) {
  const a = cam.project(p0_3d);
  const b = cam.project(p1_3d);
  const c = cam.project(p2_3d);
  const v1 = norm2([a.x - b.x, a.y - b.y], [0, -1]);
  const v2 = norm2([c.x - b.x, c.y - b.y], [1, 0]);
  const bis = norm2([v1[0] + v2[0], v1[1] + v2[1]], [1, 0]);
  const len = w1 * b.s * 0.82;
  const pStart = [b.x + bis[0] * (len * 0.18), b.y + bis[1] * (len * 0.18)];
  const pEnd = [b.x + bis[0] * len, b.y + bis[1] * len];
  const perp = [-bis[1] * len * 0.18, bis[0] * len * 0.18];
  return (
    `M ${r1(pStart[0])},${r1(pStart[1])} ` +
    `C ${r1(pStart[0] + bis[0] * len * 0.4 + perp[0])},${r1(pStart[1] + bis[1] * len * 0.4 + perp[1])} ` +
    `${r1(pEnd[0] - bis[0] * len * 0.25 + perp[0])},${r1(pEnd[1] - bis[1] * len * 0.25 + perp[1])} ` +
    `${r1(pEnd[0])},${r1(pEnd[1])}`
  );
}

/**
 * Variable-Width Tapered Calligraphic Ink Ribbon (`p0 -> p1 -> p2` with half-widths `w0, w1, w2`).
 * Eliminates mechanical uniform-width vector strokes on pleats, brows, and hair accents!
 */
export function taperedRibbonBezierD(p0, p1, p2, w0, w1, w2) {
  const n0 = norm2([-(p1[1] - p0[1]), p1[0] - p0[0]], [0, 1]);
  const n2 = norm2([-(p2[1] - p1[1]), p2[0] - p1[0]], n0);
  const nm = norm2([n0[0] + n2[0], n0[1] + n2[1]], n0);
  const aL = [p0[0] + n0[0] * w0, p0[1] + n0[1] * w0];
  const aR = [p0[0] - n0[0] * w0, p0[1] - n0[1] * w0];
  const mL = [p1[0] + nm[0] * w1, p1[1] + nm[1] * w1];
  const mR = [p1[0] - nm[0] * w1, p1[1] - nm[1] * w1];
  const bL = [p2[0] + n2[0] * w2, p2[1] + n2[1] * w2];
  const bR = [p2[0] - n2[0] * w2, p2[1] - n2[1] * w2];
  return (
    `M ${r1(aL[0])},${r1(aL[1])} ` +
    `Q ${r1(mL[0])},${r1(mL[1])} ${r1(bL[0])},${r1(bL[1])} ` +
    `L ${r1(bR[0])},${r1(bR[1])} ` +
    `Q ${r1(mR[0])},${r1(mR[1])} ${r1(aR[0])},${r1(aR[1])} Z`
  );
}

/**
 * 3D Scalloped / Pleated Garment Frustum (`6-C` closed bell gown or artisan coat with 3D scalloped hemline
 * & spring-driven hem offset!).
 */
export const project3DFrustumBezierD = (cam, origin3, R, topY, topRx, topRz, botY, botRx, botRz, zBias = 0) =>
  project3DGarmentFrustumD(cam, origin3, R, topY, topRx, topRz, botY, botRx, botRz, zBias, [0, 0, 0], 0);

export function project3DGarmentFrustumD(
  cam,
  origin3,
  R,
  topY,
  topRx,
  topRz,
  botY,
  botRx,
  botRz,
  zBias = 0,
  hemOffset3 = [0, 0, 0],
  scallopAmp = 4.5
) {
  const cTop3 = add3(origin3, xfVec3(R, [0, topY, zBias]));
  const cBot3 = add3(add3(origin3, xfVec3(R, [0, botY, zBias])), hemOffset3);
  const pTop = cam.project(cTop3);
  const pBot = cam.project(cBot3);

  const axX = cam.transformDir(xfVec3(R, [1, 0, 0]));
  const axZ = cam.transformDir(xfVec3(R, [0, 0, 1]));
  const axY = cam.transformDir(xfVec3(R, [0, 1, 0]));

  const silDir = (rx, rz) => {
    const vx = axX[0] * rx;
    const vz = axZ[0] * rz;
    const vy_x = -axX[1] * rx;
    const vy_z = -axZ[1] * rz;
    const lenX = Math.hypot(vx, vz);
    if (lenX < 1e-3) return [rx, 0];
    const ca = vx / lenX;
    const sa = vz / lenX;
    return [lenX, vy_x * ca + vy_z * sa];
  };

  const tSil = silDir(topRx, topRz);
  const bSil = silDir(botRx, botRz);

  const TL = [pTop.x - tSil[0] * pTop.s, pTop.y - tSil[1] * pTop.s];
  const TR = [pTop.x + tSil[0] * pTop.s, pTop.y + tSil[1] * pTop.s];
  const BL = [pBot.x - bSil[0] * pBot.s, pBot.y - bSil[1] * pBot.s];
  const BR = [pBot.x + bSil[0] * pBot.s, pBot.y + bSil[1] * pBot.s];

  const downX = -axY[0] * pBot.s;
  const downY = axY[1] * pBot.s;
  const bowBot = Math.abs(axY[2]) * botRz * 0.52 + 4.5;
  const bowTop = Math.abs(axY[2]) * topRz * 0.35 + 2.0;

  // 3-Scallop storybook hemline (`BL -> BM1 -> BM2 -> BR`)
  const BM1 = [
    BL[0] * 0.66 + BR[0] * 0.34 + downX * (bowBot + scallopAmp),
    BL[1] * 0.66 + BR[1] * 0.34 + downY * (bowBot + scallopAmp),
  ];
  const BM2 = [
    BL[0] * 0.34 + BR[0] * 0.66 + downX * (bowBot + scallopAmp),
    BL[1] * 0.34 + BR[1] * 0.66 + downY * (bowBot + scallopAmp),
  ];
  const midCenter = [
    (BL[0] + BR[0]) * 0.5 + downX * (bowBot - scallopAmp * 0.35),
    (BL[1] + BR[1]) * 0.5 + downY * (bowBot - scallopAmp * 0.35),
  ];

  const flareX = (BR[0] - BL[0]) * 0.04;
  const flareY = (BR[1] - BL[1]) * 0.04;

  return (
    `M ${r1(TL[0])},${r1(TL[1])} ` +
    `C ${r1(TL[0] * 0.62 + BL[0] * 0.38 - flareX)},${r1(TL[1] * 0.62 + BL[1] * 0.38 - flareY)} ${r1(TL[0] * 0.25 + BL[0] * 0.75 - flareX)},${r1(TL[1] * 0.25 + BL[1] * 0.75 - flareY)} ${r1(BL[0])},${r1(BL[1])} ` +
    `C ${r1(BL[0] * 0.72 + BM1[0] * 0.28 + downX * scallopAmp)},${r1(BL[1] * 0.72 + BM1[1] * 0.28 + downY * scallopAmp)} ${r1(BM1[0] * 0.85 + midCenter[0] * 0.15)},${r1(BM1[1] * 0.85 + midCenter[1] * 0.15)} ${r1(midCenter[0])},${r1(midCenter[1])} ` +
    `C ${r1(midCenter[0] * 0.15 + BM2[0] * 0.85)},${r1(midCenter[1] * 0.15 + BM2[1] * 0.85)} ${r1(BM2[0] * 0.28 + BR[0] * 0.72 + downX * scallopAmp)},${r1(BM2[1] * 0.28 + BR[1] * 0.72 + downY * scallopAmp)} ${r1(BR[0])},${r1(BR[1])} ` +
    `C ${r1(TR[0] * 0.25 + BR[0] * 0.75 + flareX)},${r1(TR[1] * 0.25 + BR[1] * 0.75 + flareY)} ${r1(TR[0] * 0.62 + BR[0] * 0.38 + flareX)},${r1(TR[1] * 0.62 + BR[1] * 0.38 + flareY)} ${r1(TR[0])},${r1(TR[1])} ` +
    `C ${r1(TR[0] * 0.66 + TL[0] * 0.34 + downX * bowTop)},${r1(TR[1] * 0.66 + TL[1] * 0.34 + downY * bowTop)} ${r1(TR[0] * 0.34 + TL[0] * 0.66 + downX * bowTop)},${r1(TR[1] * 0.34 + TL[1] * 0.66 + downY * bowTop)} ${r1(TL[0])},${r1(TL[1])} Z`
  );
}

// ============================================================================
// 3. Deterministic 2nd-Order Spring-Pendulum Secondary Physics Solver
// ============================================================================

/**
 * Integrates secondary follow-through & overlapping action (Disney Principle #5)
 * for hair, side locks, cloak, and skirt hem from the character's 3D linear & angular velocity!
 *
 * Returns compact sampled keyframes `[[t, hairP, hairR, capeP, capeR, skirtP, skirtR], ...]`
 * (~180-280 bytes per shot) for exact O(1) random-access seek in both Rust and H5!
 */
export function solveRig3DSpringTrack(spec, poses = [], duration = 4.0, sampleHz = 10, worldMove = null) {
  const dur = Math.max(0.2, duration);
  const dt = 1 / 60;
  const steps = Math.max(2, Math.ceil(dur / dt));

  // State: [angleDeg, velDegPerSec] for 6 channels: hairP, hairR, capeP, capeR, skirtP, skirtR
  let hairP = 0, vHairP = 0;
  let hairR = 0, vHairR = 0;
  let capeP = 0, vCapeP = 0;
  let capeR = 0, vCapeR = 0;
  let skirtP = 0, vSkirtP = 0;
  let skirtR = 0, vSkirtR = 0;

  const wmDur = worldMove && worldMove.moveDur > 0.12 ? worldMove.moveDur : 0;
  const wmScale = Math.max(0.35, Math.abs(worldMove?.scale || 1));
  const wmDx = wmDur > 0 ? ((worldMove.endPos?.[0] || 0) - (worldMove.startPos?.[0] || 0)) / wmScale : 0;
  const wmDy = wmDur > 0 ? -((worldMove.endPos?.[1] || 0) - (worldMove.startPos?.[1] || 0)) / wmScale : 0;
  const worldPosAt = (t) => {
    if (wmDur <= 0) return [0, 0, 0];
    const u = clamp(t / wmDur, 0, 1);
    const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
    return [wmDx * e, wmDy * e, 0];
  };

  let prevPose = samplePoseTrack(poses, 0);
  let prevTotalPos = add3(prevPose.pos, worldPosAt(0));
  let prevVel = [0, 0, 0];
  const samples = [];
  const nextSampleStep = Math.max(1, Math.round(60 / sampleHz));

  for (let i = 0; i <= steps; i++) {
    const t = Math.min(dur, i * dt);
    const cur = samplePoseTrack(poses, t);
    const curTotalPos = add3(cur.pos, worldPosAt(t));
    const vel = i === 0 ? [0, 0, 0] : scale3(sub3(curTotalPos, prevTotalPos), 1 / dt);
    const acc = i === 0 ? [0, 0, 0] : scale3(sub3(vel, prevVel), 1 / dt);
    const yawVel = i === 0 ? 0 : (cur.pelvisRot[1] - prevPose.pelvisRot[1] + (cur.headRot[1] - prevPose.headRot[1]) * 0.6) / dt;
    const rollAngle = cur.pelvisRot[2] || 0;

    // Aerodynamic velocity drag (`-vel[0]`) + inertial acceleration lag (`-acc[0]`) + centrifugal spin flare!
    const speedHoriz = Math.hypot(vel[0], vel[2]);
    const spinFlare = Math.min(26, Math.abs(yawVel) * 0.09 + speedHoriz * 0.038);
    const lagRoll = clamp(-vel[0] * 0.052 - acc[0] * 0.014 - yawVel * 0.055, -28, 28);
    const lagPitch = clamp(speedHoriz * 0.042 + acc[2] * 0.016 + acc[1] * 0.015 + spinFlare, -18, 30);
    const breeze = Math.sin(t * 2.4) * 2.2;
    const supineFactor = Math.sin(rollAngle * DEG);

    const stepOsc = (x, v, target, k, damp) => {
      const a = -k * (x - target) - damp * v;
      const nv = v + a * dt;
      const nx = clamp(x + nv * dt, -38, 38);
      return [nx, nv];
    };

    [hairP, vHairP] = stepOsc(hairP, vHairP, lagPitch * 0.85 + Math.abs(supineFactor) * 6 + breeze * 0.6, 58, 7.2);
    [hairR, vHairR] = stepOsc(hairR, vHairR, lagRoll * 0.9 + breeze, 54, 6.8);
    [capeP, vCapeP] = stepOsc(capeP, vCapeP, lagPitch * 1.15 + spinFlare * 0.5 + Math.abs(supineFactor) * 4 + breeze * 0.8, 42, 5.6);
    [capeR, vCapeR] = stepOsc(capeR, vCapeR, lagRoll * 1.2 + breeze * 1.1, 38, 5.4);
    [skirtP, vSkirtP] = stepOsc(skirtP, vSkirtP, lagPitch * 0.55 + spinFlare * 0.35, 68, 8.5);
    [skirtR, vSkirtR] = stepOsc(skirtR, vSkirtR, lagRoll * 0.65 + breeze * 0.5, 64, 8.2);

    if (i % nextSampleStep === 0 || i === steps) {
      samples.push([
        r2(t),
        r2(hairP),
        r2(hairR),
        r2(capeP),
        r2(capeR),
        r2(skirtP),
        r2(skirtR),
      ]);
    }
    prevPose = cur;
    prevTotalPos = curTotalPos;
    prevVel = vel;
  }
  return samples;
}

function easeScalar(easing, u) {
  const t = clamp(u, 0, 1);
  if (easing === "ease_in") return t * t;
  if (easing === "ease_out") return 1 - (1 - t) * (1 - t);
  if (easing === "ease_in_out") return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  return t;
}

function normalizePose(p = {}) {
  return {
    t: p.t ?? 0,
    easing: p.easing || "ease_in_out",
    pos: p.pos || [0, 0, 0],
    pelvisRot: p.pelvisRot || [0, 0, 0],
    spineRot: p.spineRot || [0, 0, 0],
    headRot: p.headRot || [0, 0, 0],
    armL_sh: p.armL?.shoulder || p.armL_sh || [8, 0, 16],
    armL_el: p.armL?.elbow ?? p.armL_el ?? 18,
    armR_sh: p.armR?.shoulder || p.armR_sh || [8, 0, -16],
    armR_el: p.armR?.elbow ?? p.armR_el ?? 18,
    legL_hp: p.legL?.hip || p.legL_hp || [0, 0, 2],
    legL_kn: p.legL?.knee ?? p.legL_kn ?? 4,
    legR_hp: p.legR?.hip || p.legR_hp || [0, 0, -2],
    legR_kn: p.legR?.knee ?? p.legR_kn ?? 4,
    gaze: p.gaze || [0, 0],
    blink: p.blink ?? 0,
    browLift: p.browLift ?? 0,
    eyeSquint: p.eyeSquint ?? 0,
    eyeWide: p.eyeWide ?? 0,
    mouthOpen: p.mouthOpen ?? 0,
    mouthSpread: p.mouthSpread ?? 0.1,
    browMood: p.browMood || "gentle",
    handLPose: p.handLPose || p.armL?.handPose || "relaxed",
    handRPose: p.handRPose || p.armR?.handPose || "relaxed",
  };
}

export function samplePoseTrack(poses = [], t = 0) {
  if (!Array.isArray(poses) || poses.length === 0) return normalizePose({});
  if (poses.length === 1 || t <= (poses[0].t ?? 0)) return normalizePose(poses[0]);
  const last = poses[poses.length - 1];
  if (t >= (last.t ?? 0)) return normalizePose(last);

  for (let i = 0; i < poses.length - 1; i++) {
    const a = normalizePose(poses[i]);
    const b = normalizePose(poses[i + 1]);
    if (t >= a.t && t <= b.t) {
      const u = easeScalar(b.easing || a.easing, (t - a.t) / Math.max(1e-5, b.t - a.t));
      const lv = (va, vb) => va.map((x, idx) => x + (vb[idx] - x) * u);
      const ls = (sa, sb) => sa + (sb - sa) * u;
      return {
        t,
        easing: b.easing,
        pos: lv(a.pos, b.pos),
        pelvisRot: lv(a.pelvisRot, b.pelvisRot),
        spineRot: lv(a.spineRot, b.spineRot),
        headRot: lv(a.headRot, b.headRot),
        armL_sh: lv(a.armL_sh, b.armL_sh),
        armL_el: ls(a.armL_el, b.armL_el),
        armR_sh: lv(a.armR_sh, b.armR_sh),
        armR_el: ls(a.armR_el, b.armR_el),
        legL_hp: lv(a.legL_hp, b.legL_hp),
        legL_kn: ls(a.legL_kn, b.legL_kn),
        legR_hp: lv(a.legR_hp, b.legR_hp),
        legR_kn: ls(a.legR_kn, b.legR_kn),
        gaze: lv(a.gaze, b.gaze),
        blink: ls(a.blink, b.blink),
        browLift: ls(a.browLift, b.browLift),
        eyeSquint: ls(a.eyeSquint, b.eyeSquint),
        eyeWide: ls(a.eyeWide, b.eyeWide),
        mouthOpen: ls(a.mouthOpen, b.mouthOpen),
        mouthSpread: ls(a.mouthSpread, b.mouthSpread),
        browMood: u < 0.5 ? a.browMood : b.browMood,
        handLPose: u < 0.5 ? a.handLPose : b.handLPose,
        handRPose: u < 0.5 ? a.handRPose : b.handRPose,
      };
    }
  }
  return normalizePose(last);
}

export function sampleSpringTrack(springs = [], t = 0) {
  if (!Array.isArray(springs) || springs.length === 0) return [0, 0, 0, 0, 0, 0];
  if (t <= springs[0][0]) return springs[0].slice(1, 7);
  const last = springs[springs.length - 1];
  if (t >= last[0]) return last.slice(1, 7);
  for (let i = 0; i < springs.length - 1; i++) {
    const a = springs[i];
    const b = springs[i + 1];
    if (t >= a[0] && t <= b[0]) {
      const u = (t - a[0]) / Math.max(1e-5, b[0] - a[0]);
      return [
        a[1] + (b[1] - a[1]) * u,
        a[2] + (b[2] - a[2]) * u,
        a[3] + (b[3] - a[3]) * u,
        a[4] + (b[4] - a[4]) * u,
        a[5] + (b[5] - a[5]) * u,
        a[6] + (b[6] - a[6]) * u,
      ];
    }
  }
  return last.slice(1, 7);
}

// ============================================================================
// 4. Universal Character Archetype Library (100% Content-Agnostic Parametric Presets)
// ============================================================================

export const RIG3D_ARCHETYPES = Object.freeze({
  princess: {
    hipY: 112,
    spineLen: 68,
    neckLen: 16,
    headRx: 25,
    headRy: 28,
    headRz: 25,
    shoulderW: 21,
    upperArmLen: 34,
    foreArmLen: 31,
    hipW: 13,
    thighLen: 52,
    shinLen: 52,
    waistR: [15, 12],
    chestR: [17, 13],
    skirtHemY: -108,
    skirtR: [54, 44],
    hasGown: true,
    hasCloak: true,
    collarStyle: "sweetheart",
    headgear: "ribbon_bow",
    hairStyle: "bob_locks",
    beard: "none",
    pleatCount: 2,
    colors: {
      skin: [255, 245, 238, 255],
      skinShade: [232, 206, 196, 255],
      blush: [242, 132, 146, 115],
      hair: [30, 32, 46, 255],
      hairHi: [86, 96, 142, 135],
      eye: [58, 42, 62, 255],
      lip: [204, 48, 72, 255],
      primary: [158, 42, 64, 255],
      primaryDark: [98, 22, 38, 255],
      secondary: [238, 198, 98, 255],
      secDark: [182, 138, 48, 255],
      cape: [128, 28, 46, 255],
      capeDark: [78, 14, 28, 255],
      boot: [68, 36, 42, 255],
    },
  },
  queen: {
    hipY: 122,
    spineLen: 74,
    neckLen: 18,
    headRx: 23.5,
    headRy: 27.5,
    headRz: 23.5,
    shoulderW: 23,
    upperArmLen: 37,
    foreArmLen: 34,
    hipW: 14,
    thighLen: 56,
    shinLen: 56,
    waistR: [15, 12],
    chestR: [18, 14],
    skirtHemY: -118,
    skirtR: [58, 46],
    hasGown: true,
    hasCloak: true,
    collarStyle: "royal_high",
    headgear: "crown",
    hairStyle: "updo_locks",
    beard: "none",
    pleatCount: 2,
    colors: {
      skin: [248, 238, 236, 255],
      skinShade: [216, 196, 204, 255],
      blush: [214, 112, 142, 95],
      hair: [26, 22, 36, 255],
      hairHi: [96, 74, 138, 130],
      eye: [52, 132, 96, 255],
      lip: [172, 28, 64, 255],
      primary: [86, 36, 108, 255],
      primaryDark: [44, 15, 62, 255],
      secondary: [218, 170, 78, 255],
      secDark: [148, 106, 30, 255],
      cape: [30, 20, 44, 255],
      capeDark: [16, 10, 26, 255],
      boot: [34, 22, 42, 255],
    },
  },
  prince: {
    hipY: 116,
    spineLen: 72,
    neckLen: 16,
    headRx: 24,
    headRy: 27,
    headRz: 24,
    shoulderW: 25,
    upperArmLen: 36,
    foreArmLen: 33,
    hipW: 14,
    thighLen: 55,
    shinLen: 55,
    waistR: [17, 13],
    chestR: [21, 15],
    skirtHemY: -44,
    skirtR: [25, 20],
    hasGown: false,
    hasCloak: true,
    collarStyle: "artisan_lapel",
    headgear: "crown",
    hairStyle: "short_tousled",
    beard: "none",
    pleatCount: 2,
    colors: {
      skin: [250, 230, 214, 255],
      skinShade: [218, 184, 162, 255],
      blush: [232, 128, 122, 75],
      hair: [92, 56, 34, 255],
      hairHi: [164, 112, 74, 130],
      eye: [48, 86, 128, 255],
      lip: [176, 82, 78, 255],
      primary: [38, 78, 124, 255],
      primaryDark: [22, 46, 78, 255],
      secondary: [226, 182, 86, 255],
      secDark: [158, 116, 38, 255],
      cape: [138, 36, 48, 255],
      capeDark: [82, 18, 28, 255],
      boot: [52, 36, 28, 255],
    },
  },
  hunter: {
    hipY: 116,
    spineLen: 72,
    neckLen: 16,
    headRx: 24,
    headRy: 27,
    headRz: 24,
    shoulderW: 26,
    upperArmLen: 36,
    foreArmLen: 33,
    hipW: 15,
    thighLen: 55,
    shinLen: 55,
    waistR: [18, 14],
    chestR: [22, 16],
    skirtHemY: -46,
    skirtR: [26, 21],
    hasGown: false,
    hasCloak: true,
    collarStyle: "artisan_lapel",
    headgear: "feather_beret",
    hairStyle: "short_tousled",
    beard: "goatee",
    pleatCount: 2,
    colors: {
      skin: [242, 216, 196, 255],
      skinShade: [204, 168, 144, 255],
      blush: [216, 122, 112, 65],
      hair: [68, 46, 32, 255],
      hairHi: [122, 88, 62, 120],
      eye: [58, 76, 52, 255],
      lip: [162, 84, 74, 255],
      primary: [54, 88, 58, 255],
      primaryDark: [30, 52, 34, 255],
      secondary: [168, 122, 68, 255],
      secDark: [112, 76, 38, 255],
      cape: [74, 54, 38, 255],
      capeDark: [44, 30, 20, 255],
      boot: [48, 34, 24, 255],
    },
  },
  crone: {
    hipY: 102,
    spineLen: 62,
    neckLen: 14,
    headRx: 24,
    headRy: 26.5,
    headRz: 24.5,
    shoulderW: 21,
    upperArmLen: 33,
    foreArmLen: 31,
    hipW: 14,
    thighLen: 46,
    shinLen: 46,
    waistR: [18, 15],
    chestR: [19, 16],
    skirtHemY: -96,
    skirtR: [44, 38],
    hasGown: true,
    hasCloak: true,
    collarStyle: "hood",
    headgear: "hood",
    hairStyle: "bob_locks",
    beard: "none",
    pleatCount: 2,
    colors: {
      skin: [222, 212, 196, 255],
      skinShade: [182, 168, 152, 255],
      blush: [176, 124, 124, 60],
      hair: [148, 148, 158, 255],
      hairHi: [204, 204, 214, 120],
      eye: [86, 142, 72, 255],
      lip: [138, 68, 78, 255],
      primary: [58, 48, 66, 255],
      primaryDark: [32, 24, 38, 255],
      secondary: [128, 98, 68, 255],
      secDark: [82, 58, 38, 255],
      cape: [38, 32, 46, 255],
      capeDark: [20, 16, 26, 255],
      boot: [36, 28, 26, 255],
    },
  },
  dwarf: {
    hipY: 74,
    spineLen: 52,
    neckLen: 11,
    headRx: 22.5,
    headRy: 24.0,
    headRz: 22.0,
    shoulderW: 23,
    upperArmLen: 24,
    foreArmLen: 22,
    hipW: 13,
    thighLen: 34,
    shinLen: 34,
    waistR: [22, 19],
    chestR: [23, 19],
    skirtHemY: -44,
    skirtR: [29, 25],
    hasGown: false,
    hasCloak: true,
    collarStyle: "artisan_lapel",
    headgear: "pointed_cap",
    hairStyle: "short_tousled",
    beard: "full",
    pleatCount: 2,
    colors: {
      skin: [250, 228, 210, 255],
      skinShade: [218, 182, 156, 255],
      blush: [232, 126, 116, 85],
      hair: [138, 68, 34, 255],
      hairHi: [196, 116, 68, 125],
      eye: [46, 84, 66, 255],
      lip: [168, 68, 62, 255],
      primary: [46, 112, 88, 255],
      primaryDark: [24, 64, 48, 255],
      secondary: [228, 156, 84, 255],
      secDark: [158, 96, 36, 255],
      cape: [32, 74, 58, 255],
      capeDark: [18, 44, 34, 255],
      boot: [58, 38, 24, 255],
    },
  },
});

/**
 * Creates a customized `Rig3DSpecV2` from a base archetype + optional palette/style overrides
 * (e.g. 7 distinct dwarfs with unique cap/tunic/beard palettes!).
 */
export function createRig3DSpec(archetypeName = "princess", overrides = {}) {
  const base = RIG3D_ARCHETYPES[archetypeName] || RIG3D_ARCHETYPES.princess;
  return {
    ...base,
    ...overrides,
    archetype: archetypeName,
    colors: {
      ...base.colors,
      ...(overrides.colors || {}),
    },
  };
}

// ============================================================================
// 5. Core 3D-to-2D Art Mesh, Cel-Shading, Spring & Socket Evaluator
// ============================================================================

const VISEME_SHAPES = Object.freeze({
  X: { open: 0.0, spread: 0.12 },
  A: { open: 0.04, spread: 0.05 },
  B: { open: 0.34, spread: 0.18 },
  C: { open: 0.62, spread: 0.24 },
  D: { open: 0.92, spread: 0.08 },
  E: { open: 0.70, spread: -0.18 },
  F: { open: 0.36, spread: -0.24 },
  G: { open: 0.44, spread: 0.14 },
  H: { open: 0.52, spread: 0.06 },
});

/**
 * Builds 3D socket-attached pure-vector prop shapes at the socket's projected 2D position, angle & 3D depth!
 */
export function buildSocketPropShapes(propKind, sock, propIdx = 0, socketSpec = null) {
  const kind = String(propKind || "").toLowerCase();
  const cx = sock.x;
  const cy = sock.y;
  const s = (sock.s || 1.0) * (socketSpec?.scale || 1.0);
  const ang = (sock.rot || 0) * DEG;
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const ux = ca * s, uy = sa * s;
  const vx = -sa * s, vy = ca * s;
  const zBase = sock.z + 0.9;
  const out = [];

  if (Array.isArray(socketSpec?.paths) && socketSpec.paths.length > 0) {
    socketSpec.paths.forEach((sp, k) => {
      if (!sp?.d) return;
      const xfd = String(sp.d).replace(
        /(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/g,
        (_, xs, ys) => {
          const lx = Number(xs), ly = Number(ys);
          return `${r1(cx + lx * ux + ly * vx)},${r1(cy + lx * uy + ly * vy)}`;
        }
      );
      out.push({
        id: `prop_${propIdx}_custom_${k}`,
        d: xfd,
        ...(sp.fill ? { fill: { kind: "solid", color: sp.fill } } : {}),
        ...(sp.stroke
          ? {
              stroke: {
                color: sp.stroke.color || sp.stroke,
                width: r2((sp.stroke.width || sp.strokeWidth || 1.6) * s),
              },
            }
          : {}),
        blend_mode: sp.blend_mode || "normal",
        z: r2(zBase + k * 0.04),
        opacity: 1,
      });
    });
    if (out.length > 0) return out;
  }

  if (/apple|苹果|果/.test(kind)) {
    // Two-toned poisoned storybook apple (crimson + jade half + leaf)
    out.push({
      id: `prop_${propIdx}_apple_green`,
      d: orientedEllipseBezierD(cx - ux * 3, cy - uy * 3 - 5 * s, ux * 8.5, uy * 8.5, vx * 9.5, vy * 9.5),
      fill: { kind: "solid", color: [132, 204, 22, 255] },
      stroke: { color: [48, 74, 18, 220], width: 1.6 },
      z: r2(zBase),
      opacity: 1,
    });
    out.push({
      id: `prop_${propIdx}_apple_red`,
      d: orientedEllipseBezierD(cx + ux * 2.5, cy + uy * 2.5 - 5 * s, ux * 8.8, uy * 8.8, vx * 9.8, vy * 9.8),
      fill: { kind: "solid", color: [220, 38, 48, 255] },
      stroke: { color: [96, 16, 24, 220], width: 1.6 },
      z: r2(zBase + 0.1),
      opacity: 1,
    });
    out.push({
      id: `prop_${propIdx}_apple_shine`,
      d: orientedEllipseBezierD(cx + ux * 5, cy + uy * 5 - 8 * s, ux * 2.4, uy * 2.4, vx * 3.8, vy * 3.8),
      fill: { kind: "solid", color: [255, 238, 238, 210] },
      z: r2(zBase + 0.2),
      opacity: 1,
    });
    return out;
  }

  if (/lantern|lamp|灯|火|烛/.test(kind)) {
    out.push({
      id: `prop_${propIdx}_lantern_glow`,
      d: orientedEllipseBezierD(cx, cy + 12 * s, 18 * s, 0, 0, 20 * s),
      fill: { kind: "solid", color: [255, 198, 78, 90] },
      blend_mode: "screen",
      z: r2(zBase - 0.1),
      opacity: 1,
    });
    out.push({
      id: `prop_${propIdx}_lantern_body`,
      d: orientedEllipseBezierD(cx, cy + 12 * s, 8.5 * s, 0, 0, 12.5 * s),
      fill: { kind: "solid", color: [255, 214, 102, 245] },
      stroke: { color: [78, 52, 28, 255], width: 2.2 },
      z: r2(zBase + 0.1),
      opacity: 1,
    });
    return out;
  }

  if (/dagger|sword|blade|knife|匕首|剑|刀/.test(kind)) {
    const dx = (ux * 0.55 - vx * 0.84) / Math.max(0.2, s);
    const dy = (uy * 0.55 - vy * 0.84) / Math.max(0.2, s);
    const px = -dy, py = dx;
    const hB = [cx - dx * 6.5 * s, cy - dy * 6.5 * s];
    const gC = [cx + dx * 3.5 * s, cy + dy * 3.5 * s];
    const bM = [cx + dx * 16.5 * s, cy + dy * 16.5 * s];
    const bT = [cx + dx * 31.0 * s, cy + dy * 31.0 * s];
    out.push({
      id: `prop_${propIdx}_grip`,
      d: taperedRibbonBezierD(hB, [cx, cy], gC, 2.1 * s, 2.4 * s, 2.2 * s),
      fill: { kind: "solid", color: [96, 56, 34, 255] },
      stroke: { color: [48, 26, 16, 245], width: 1.2 },
      z: r2(zBase + 0.12),
      opacity: 1,
    });
    out.push({
      id: `prop_${propIdx}_pommel`,
      d: orientedEllipseBezierD(hB[0], hB[1], 2.7 * s, 0, 0, 2.7 * s),
      fill: { kind: "solid", color: [224, 178, 72, 255] },
      stroke: { color: [120, 82, 22, 240], width: 1.0 },
      z: r2(zBase + 0.16),
      opacity: 1,
    });
    out.push({
      id: `prop_${propIdx}_blade`,
      d: taperedRibbonBezierD(gC, bM, bT, 4.2 * s, 3.1 * s, 0.25 * s),
      fill: { kind: "solid", color: [226, 236, 248, 255] },
      stroke: { color: [76, 92, 114, 255], width: 1.45 },
      z: r2(zBase + 0.20),
      opacity: 1,
    });
    out.push({
      id: `prop_${propIdx}_fuller`,
      d: taperedRibbonBezierD([gC[0] + dx * 2 * s, gC[1] + dy * 2 * s], bM, [bT[0] - dx * 3.5 * s, bT[1] - dy * 3.5 * s], 1.1 * s, 0.8 * s, 0.15 * s),
      fill: { kind: "solid", color: [255, 255, 255, 210] },
      z: r2(zBase + 0.24),
      opacity: 1,
    });
    out.push({
      id: `prop_${propIdx}_guard`,
      d: taperedRibbonBezierD([gC[0] - px * 7.2 * s, gC[1] - py * 7.2 * s], gC, [gC[0] + px * 7.2 * s, gC[1] + py * 7.2 * s], 1.3 * s, 2.4 * s, 1.3 * s),
      fill: { kind: "solid", color: [228, 182, 74, 255] },
      stroke: { color: [124, 84, 22, 245], width: 1.2 },
      z: r2(zBase + 0.28),
      opacity: 1,
    });
    return out;
  }

  // Generic golden goblet / enchanted token
  out.push({
    id: `prop_${propIdx}_token`,
    d: orientedEllipseBezierD(cx, cy - 5 * s, 8.5 * s, 0, 0, 9.5 * s),
    fill: { kind: "solid", color: [246, 198, 72, 250] },
    stroke: { color: [138, 94, 24, 240], width: 1.8 },
    z: r2(zBase + 0.1),
    opacity: 1,
  });
  return out;
}

/**
 * Evaluates a `Rig3DSpecV2` at pose + spring state + 3D camera + 3D light direction,
 * returning BOTH:
 *  - `shapes`: depth-sorted array of `{ id, d, fill, stroke, blend_mode, z, opacity }` ready to draw or emit!
 *  - `parts`: `{ [id]: { d, z, opacity } }` map (backward-compatible with `bakeRig3DActorLayers`),
 *  - `sockets`: `{ hand_l, hand_r, arm_l, arm_r, head, torso }` projected 2D `{ x, y, z, rot, s, flipX }` sockets!
 */
export function evaluateRig3DPose(spec, pose = {}, camOpts = {}, extra = {}) {
  const cam = camOpts.project ? camOpts : createCamera3D(camOpts);
  const c = spec.colors;
  const spring = extra.spring || [0, 0, 0, 0, 0, 0]; // [hairP, hairR, capeP, capeR, skirtP, skirtR]
  const lightWorld = norm3(extra.lightDir || [-0.52, 0.64, 0.56]);
  const lightCam = cam.transformDir(lightWorld);
  const rimColor = extra.rimColor || [255, 232, 182, 138];
  const outlineCol = c.primaryDark || [34, 24, 38, 210];

  const topoSlotZ = (slotBase, localZ) => r2(slotBase + clamp(localZ, -35, 35) * 0.45);
  let rootPos = add3([0, spec.hipY, 0], pose.pos || [0, 0, 0]);
  const pRot = pose.pelvisRot || [0, 0, 0];
  const sRot = pose.spineRot || [0, 0, 0];
  const hRot = pose.headRot || [0, 0, 0];

  const R_pelvis = rotMat3(pRot[0], pRot[1], pRot[2]);
  const R_spine = mulMat3(R_pelvis, rotMat3(sRot[0], sRot[1], sRot[2]));
  const R_head = mulMat3(R_spine, rotMat3(hRot[0], hRot[1], hRot[2]));

  // Secondary spring-rotated frames for hair, cloak, and skirt hem!
  const R_hair = mulMat3(R_head, rotMat3(spring[0], 0, spring[1]));
  const R_cape = mulMat3(R_spine, rotMat3(spring[2], 0, spring[3]));

  const solveLegAt = (rp, sideSign, legSpec = {}) => {
    const hp = legSpec.hip || (sideSign < 0 ? pose.legL_hp : pose.legR_hp) || [0, 0, sideSign * 2];
    const knBend = legSpec.knee ?? (sideSign < 0 ? pose.legL_kn : pose.legR_kn) ?? 4;
    const hpPos = add3(rp, xfVec3(R_pelvis, [sideSign * spec.hipW, -4, 0]));
    const R_th = mulMat3(R_pelvis, rotMat3(hp[0], hp[1], hp[2]));
    const knPos = add3(hpPos, xfVec3(R_th, [0, -spec.thighLen, 0]));
    const R_sh = mulMat3(R_th, rotMat3(Math.abs(knBend), 0, 0));
    const akPos = add3(knPos, xfVec3(R_sh, [0, -spec.shinLen, 0]));
    const localShinBack = Math.sin((hp[0] + Math.abs(knBend)) * DEG);
    const plantar = clamp((localShinBack - 0.76) / 0.24, 0, 1) * 74.0;
    const R_foot = plantar > 0.01 ? mulMat3(R_sh, rotMat3(-plantar, 0, 0)) : R_sh;
    const toePos = add3(akPos, xfVec3(R_foot, [0, -4, 12]));
    return { hpPos, knPos, akPos, toePos, knBend: Math.abs(knBend) };
  };

  // Engine-Native Ground-Contact & Posture Pinning Constraint (`y = 0` Ground Plane)
  const supineRatio = clamp(Math.abs(Math.sin((pRot[2] || 0) * DEG)), 0, 1);
  if (supineRatio < 0.45) {
    const preL = solveLegAt(rootPos, -1, pose.legL);
    const preR = solveLegAt(rootPos, +1, pose.legR);
    const minY = Math.min(preL.knPos[1], preL.akPos[1], preL.toePos[1], preR.knPos[1], preR.akPos[1], preR.toePos[1]);
    const isBentPosture = preL.knBend > 45 || preR.knBend > 45;
    if (minY < -2.0 || (isBentPosture && minY > 2.5)) {
      rootPos = [rootPos[0], rootPos[1] - minY, rootPos[2]];
    }
  }

  const chestPos = add3(rootPos, xfVec3(R_spine, [0, spec.spineLen * 0.86, 0]));
  const neckBase = add3(rootPos, xfVec3(R_spine, [0, spec.spineLen, 0]));
  const headCenter = add3(neckBase, xfVec3(R_head, [0, spec.neckLen + spec.headRy * 0.72, 0]));

  const solveArm = (sideSign, armSpec = {}) => {
    const sh = armSpec.shoulder || (sideSign < 0 ? pose.armL_sh : pose.armR_sh) || [8, 0, sideSign * 16];
    const elBend = Math.min(104, Math.abs(armSpec.elbow ?? (sideSign < 0 ? pose.armL_el : pose.armR_el) ?? 18));
    const shPos = add3(chestPos, xfVec3(R_spine, [sideSign * spec.shoulderW, 0, 0]));
    const R_ua = mulMat3(R_spine, rotMat3(sh[0], sh[1], sh[2]));
    const elPos = add3(shPos, xfVec3(R_ua, [0, -spec.upperArmLen, 0]));
    const R_fa = mulMat3(R_ua, rotMat3(-elBend, 0, -sideSign * 5));
    const wrPos = add3(elPos, xfVec3(R_fa, [0, -spec.foreArmLen, 0]));
    const hdPos = add3(wrPos, xfVec3(R_fa, [0, -6.5, 2.0]));
    return { shPos, elPos, wrPos, hdPos, faRot: R_fa, elBend };
  };

  const armL = solveArm(-1, pose.armL);
  const armR = solveArm(+1, pose.armR);

  const legL = solveLegAt(rootPos, -1, pose.legL);
  const legR = solveLegAt(rootPos, +1, pose.legR);

  const shapes = [];
  const parts = {};
  const emit = (id, d, fill, z, opacity = 1, stroke = null, blend_mode = "normal") => {
    parts[id] = { d, z, opacity };
    if (opacity > 0.015) {
      shapes.push({ id, d, fill, stroke, blend_mode, z, opacity });
    }
  };

  // Dual-Ring Ground Contact Shadow + Tight Foot Contact AO!
  const gShadow = cam.project([rootPos[0], 0, rootPos[2]]);
  const shadowRx = (spec.hasGown ? 48 : 30) * (1 + supineRatio * 0.9) * gShadow.s;
  emit(
    "ground_shadow",
    orientedEllipseBezierD(gShadow.x, gShadow.y, shadowRx, 0, 0, 9.5 * gShadow.s),
    { kind: "solid", color: [10, 12, 22, 85] },
    -882,
    0.45
  );
  emit(
    "ground_core_ao",
    orientedEllipseBezierD(gShadow.x, gShadow.y, shadowRx * 0.56, 0, 0, 4.8 * gShadow.s),
    { kind: "solid", color: [6, 8, 16, 138] },
    -880,
    0.62
  );

  // ==========================================================================
  // Garments, Billowing Spring Cloak, Legs & Seamless Dual Arms
  // ==========================================================================
  const pPelvis = cam.project(rootPos);
  const pChest = cam.project(lerp3(rootPos, chestPos, 0.55));
  const effSkirtHemY = supineRatio < 0.45
    ? Math.max(spec.skirtHemY, -Math.max(16, rootPos[1] - 2))
    : spec.skirtHemY;

  if (spec.hasCloak) {
    const capeOrigin = add3(neckBase, xfVec3(R_spine, [0, -2, -6]));
    const capeMid = add3(capeOrigin, xfVec3(R_cape, [0, -(spec.spineLen * 0.72), -14]));
    const zCape = cam.project(capeMid).z;
    const capeHemSwing = [spring[3] * 0.55, 0, -spring[2] * 0.45];
    const effCapeBot = supineRatio < 0.45
      ? Math.max(-(spec.spineLen - effSkirtHemY * 0.88), -Math.max(24, neckBase[1] - 3))
      : -(spec.spineLen - spec.skirtHemY * 0.88);
    emit(
      "cloak",
      project3DGarmentFrustumD(
        cam,
        capeOrigin,
        R_cape,
        0,
        spec.shoulderW * 0.94,
        7,
        effCapeBot,
        spec.skirtR[0] * 1.08,
        22,
        -12,
        capeHemSwing,
        5.5
      ),
      { kind: "solid", color: c.cape },
      topoSlotZ(-560, zCape),
      1,
      { color: c.capeDark || outlineCol, width: 2.3 }
    );
  }

  // Legs & Boots
  for (const [tag, lg] of [["L", legL], ["R", legR]]) {
    const zLeg = cam.project(lerp3(lg.knPos, lg.akPos, 0.5)).z;
    if (!spec.hasGown) {
      const upperAttach = lerp3(lg.hpPos, lg.knPos, 0.35);
      emit(
        `leg_${tag}`,
        project2BoneLimbBezierD(cam, upperAttach, lg.knPos, lg.akPos, 7.6, 6.6, 5.2),
        { kind: "solid", color: c.primaryDark },
        topoSlotZ(-240, zLeg),
        1
      );
    }
    const pAnk = cam.project(lg.akPos);
    const pToe = cam.project(lg.toePos);
    const fdx = pToe.x - pAnk.x;
    const fdy = pToe.y - pAnk.y;
    const ux = Math.abs(fdx) < 2 && Math.abs(fdy) < 2 ? 7.6 * pAnk.s : fdx * 0.88;
    const uy = Math.abs(fdx) < 2 && Math.abs(fdy) < 2 ? 0 : fdy * 0.88;
    emit(
      `boot_${tag}`,
      orientedEllipseBezierD((pAnk.x + pToe.x) * 0.5, (pAnk.y + pToe.y) * 0.5, ux, uy, -uy * 0.44, ux * 0.44 || 5.6 * pAnk.s),
      { kind: "solid", color: c.boot },
      topoSlotZ(spec.hasGown ? -260 : -225, zLeg),
      1
    );
  }

  // Scalloped Pleated Bell Gown / Artisan Coat (`lower_garment`) + Cel-Shadow + Rim-Light + 3D Pleat Lines!
  const skirtHemSwing = [spring[5] * 0.48, 0, -spring[4] * 0.42];
  emit(
    "lower_garment",
    project3DGarmentFrustumD(
      cam,
      rootPos,
      R_pelvis,
      6,
      spec.waistR[0],
      spec.waistR[1],
      effSkirtHemY,
      spec.skirtR[0],
      spec.skirtR[1],
      2,
      skirtHemSwing,
      spec.hasGown ? 5.2 : 2.8
    ),
    { kind: "solid", color: spec.hasGown ? c.secondary : c.primary },
    topoSlotZ(-140, pPelvis.z),
    1,
    { color: spec.hasGown ? c.secDark : c.primaryDark, width: 2.3 }
  );

  // Klaus Volumetric Garment Cel-Shadow + Backlit Rim-Light + Waist Contact AO + Tapered Calligraphic Pleats!
  const pSkirtMid = cam.project(add3(rootPos, xfVec3(R_pelvis, [0, effSkirtHemY * 0.52, 4])));
  const skRight = cam.transformDir(xfVec3(R_pelvis, [(spec.waistR[0] + spec.skirtR[0]) * 0.46, 0, 0]));
  const skUp = cam.transformDir(xfVec3(R_pelvis, [0, Math.abs(effSkirtHemY) * 0.46, 0]));
  const skLightU = lightCam[0] * (skRight[0] >= 0 ? 1 : -1);
  const skLightV = lightCam[1];
  emit(
    "garment_cel_shadow",
    crescentShadingBezierD(
      pSkirtMid.x,
      pSkirtMid.y,
      skRight[0] * pSkirtMid.s,
      -skRight[1] * pSkirtMid.s,
      skUp[0] * pSkirtMid.s,
      -skUp[1] * pSkirtMid.s,
      skLightU,
      skLightV,
      false
    ),
    { kind: "solid", color: [20, 14, 40, 52] },
    topoSlotZ(-136, pPelvis.z),
    1
  );
  emit(
    "garment_rim_light",
    crescentShadingBezierD(
      pSkirtMid.x,
      pSkirtMid.y,
      skRight[0] * pSkirtMid.s * 0.98,
      -skRight[1] * pSkirtMid.s * 0.98,
      skUp[0] * pSkirtMid.s * 0.98,
      -skUp[1] * pSkirtMid.s * 0.98,
      skLightU,
      skLightV,
      true
    ),
    { kind: "solid", color: rimColor },
    topoSlotZ(-134, pPelvis.z),
    0.38
  );
  const pWaistAo = cam.project(add3(rootPos, xfVec3(R_pelvis, [0, 1.5, 4])));
  emit(
    "waist_ao",
    orientedEllipseBezierD(pWaistAo.x, pWaistAo.y, spec.waistR[0] * 0.96 * pWaistAo.s, 0, 0, 4.2 * pWaistAo.s),
    { kind: "solid", color: [16, 12, 30, 68] },
    topoSlotZ(-128, pPelvis.z),
    1
  );

  for (const [pTag, lonDeg] of [["L", -26], ["R", 26]]) {
    const lon = lonDeg * DEG;
    const nLocal = [Math.sin(lon), 0.12, Math.cos(lon)];
    const nCam = cam.transformDir(xfVec3(R_pelvis, nLocal));
    if (nCam[2] > 0.12) {
      const top3 = add3(rootPos, xfVec3(R_pelvis, [spec.waistR[0] * 0.72 * Math.sin(lon), 0, spec.waistR[1] * 0.9 * Math.cos(lon) + 2]));
      const mid3 = add3(rootPos, xfVec3(R_pelvis, [spec.skirtR[0] * 0.55 * Math.sin(lon), effSkirtHemY * 0.5, spec.skirtR[1] * 0.72 * Math.cos(lon) + 2]));
      const bot3 = add3(add3(rootPos, xfVec3(R_pelvis, [spec.skirtR[0] * 0.76 * Math.sin(lon), effSkirtHemY * 0.92, spec.skirtR[1] * 0.88 * Math.cos(lon) + 2])), skirtHemSwing);
      const pt0 = cam.project(top3);
      const pt1 = cam.project(mid3);
      const pt2 = cam.project(bot3);
      emit(
        `garment_pleat_${pTag}`,
        taperedRibbonBezierD([pt0.x, pt0.y], [pt1.x, pt1.y], [pt2.x, pt2.y], 0.35 * pt0.s, 1.35 * pt1.s, 0.25 * pt2.s),
        { kind: "solid", color: spec.hasGown ? c.secDark : c.primaryDark },
        topoSlotZ(-132, pPelvis.z),
        r2(clamp((nCam[2] - 0.12) * 2.2, 0, 0.58))
      );
    }
  }

  // Torso Bodice / Doublet + Klaus Volumetric Shadow + Front Corset/Vest Accent Panel
  emit(
    "torso",
    project3DGarmentFrustumD(
      cam,
      rootPos,
      R_spine,
      spec.spineLen - 2,
      spec.chestR[0],
      spec.chestR[1],
      2,
      spec.waistR[0],
      spec.waistR[1],
      0,
      [0, 0, 0],
      1.8
    ),
    { kind: "solid", color: c.primary },
    topoSlotZ(0, pChest.z),
    1,
    { color: c.primaryDark, width: 2.3 }
  );
  const trRight = cam.transformDir(xfVec3(R_spine, [spec.chestR[0] * 0.9, 0, 0]));
  const trUp = cam.transformDir(xfVec3(R_spine, [0, spec.spineLen * 0.44, 0]));
  emit(
    "torso_cel_shadow",
    crescentShadingBezierD(
      pChest.x,
      pChest.y,
      trRight[0] * pChest.s,
      -trRight[1] * pChest.s,
      trUp[0] * pChest.s,
      -trUp[1] * pChest.s,
      lightCam[0] * (trRight[0] >= 0 ? 1 : -1),
      lightCam[1],
      false
    ),
    { kind: "solid", color: [18, 12, 34, 42] },
    topoSlotZ(4, pChest.z),
    1
  );

  const chestFrontN = cam.transformDir(xfVec3(R_spine, [0, 0, 1]));
  if (chestFrontN[2] > 0.08) {
    const pPanel = cam.project(add3(rootPos, xfVec3(R_spine, [0, spec.spineLen * 0.52, spec.chestR[1] * 0.82])));
    const panRight = cam.transformDir(xfVec3(R_spine, [spec.chestR[0] * 0.46, 0, 0]));
    const panUp = cam.transformDir(xfVec3(R_spine, [0, spec.spineLen * 0.36, 0]));
    emit(
      "bodice_panel",
      orientedEllipseBezierD(pPanel.x, pPanel.y, panRight[0] * pPanel.s, -panRight[1] * pPanel.s, panUp[0] * pPanel.s, -panUp[1] * pPanel.s),
      { kind: "solid", color: spec.hasGown ? c.primaryDark : c.secondary },
      topoSlotZ(8, pPanel.z),
      r2(clamp((chestFrontN[2] - 0.08) * 1.8, 0, 0.82))
    );
  }

  // Style-Specific 3D Collar (`royal_high` Queen collar, `sweetheart`, `artisan_lapel`)
  if (spec.collarStyle === "royal_high") {
    const highCol3 = add3(neckBase, xfVec3(R_spine, [0, 10, -7]));
    const pHC = cam.project(highCol3);
    const hcR = cam.transformDir(xfVec3(R_spine, [spec.chestR[0] * 1.48, 0, 0]));
    const hcU = cam.transformDir(xfVec3(R_spine, [0, 15, -4]));
    emit(
      "royal_collar",
      orientedEllipseBezierD(pHC.x, pHC.y, hcR[0] * pHC.s, -hcR[1] * pHC.s, hcU[0] * pHC.s, -hcU[1] * pHC.s),
      { kind: "solid", color: [244, 238, 248, 255] },
      topoSlotZ(-36, pHC.z),
      1,
      { color: c.secondary, width: 1.8 }
    );
  }

  const collarCenter3 = add3(rootPos, xfVec3(R_spine, [0, spec.spineLen - 4, 2.5]));
  const pCollar = cam.project(collarCenter3);
  const colRight = cam.transformDir(xfVec3(R_spine, [spec.chestR[0] * 0.94, 0, 0]));
  const colUp = cam.transformDir(xfVec3(R_spine, [0, -5.8, 4.5]));
  emit(
    "collar",
    orientedEllipseBezierD(pCollar.x, pCollar.y, colRight[0] * pCollar.s, -colRight[1] * pCollar.s, colUp[0] * pCollar.s, -colUp[1] * pCollar.s),
    { kind: "solid", color: c.secondary },
    topoSlotZ(14, pCollar.z),
    1,
    { color: c.secDark, width: 1.2 }
  );

  // Deep-rooted neck column (`-4.5px` inside collar up to `68%` into headCenter)
  const neckRoot = add3(neckBase, xfVec3(R_spine, [0, -4.5, 0]));
  const neckTop = lerp3(neckBase, headCenter, 0.68);
  const pNeck = cam.project(lerp3(neckRoot, neckTop, 0.5));
  const zNeckSlot = topoSlotZ(26, pNeck.z);
  emit(
    "neck",
    project2BoneLimbBezierD(cam, neckRoot, lerp3(neckRoot, neckTop, 0.5), neckTop, 7.6, 7.0, 6.8),
    { kind: "solid", color: c.skinShade },
    zNeckSlot,
    1
  );
  const pChinAo = cam.project(lerp3(neckRoot, neckTop, 0.80));
  emit(
    "chin_neck_ao",
    orientedEllipseBezierD(pChinAo.x, pChinAo.y, 7.4 * pChinAo.s, 0, 0, 3.6 * pChinAo.s),
    { kind: "solid", color: [72, 42, 48, 86] },
    r2(zNeckSlot + 1.0),
    1
  );

  // Seamless Continuous Bilateral 3D Arms + Sleeve Cap + Dynamic Elbow Crease + Sculpted Hands
  const sockets = {};
  {
    const fl = cam.project(legL.akPos), fr = cam.project(legR.akPos);
    sockets.feet = {
      x: r2((fl.x + fr.x) * 0.5),
      y: r2((fl.y + fr.y) * 0.5),
      z: topoSlotZ(-225, (fl.z + fr.z) * 0.5),
      rot: 0,
      s: r2((fl.s + fr.s) * 0.5),
      flipX: 1,
    };
  }
  for (const [tag, arm, tSign, reqHP] of [["L", armL, -1, pose.handLPose], ["R", armR, 1, pose.handRPose]]) {
    const zSh = cam.project(arm.shPos).z;
    const zArm = cam.project(lerp3(arm.elPos, arm.wrPos, 0.55)).z;
    const zHand = cam.project(arm.hdPos).z;
    const isFarArm = zSh < pChest.z - 5.5 && zHand < pChest.z + 4.0;
    const armSlotBase = isFarArm ? -320 : 520;

    const slEnd = lerp3(arm.shPos, arm.elPos, spec.hasGown ? 0.44 : 0.36);
    const slD = project2BoneLimbBezierD(cam, arm.shPos, lerp3(arm.shPos, slEnd, 0.5), slEnd, spec.hasGown ? 9.2 : 8.6, spec.hasGown ? 8.8 : 8.0, 7.5);
    const armD = project2BoneLimbBezierD(cam, lerp3(arm.shPos, arm.elPos, 0.16), arm.elPos, arm.wrPos, 7.4, 6.2, 4.9);
    if (spec.hasGown) {
      emit(`sleeve_cap_${tag}`, slD, { kind: "solid", color: c.secondary }, topoSlotZ(armSlotBase - 4, zSh), 1, { color: c.secDark, width: 1.6 });
      emit(`arm_${tag}`, armD, { kind: "solid", color: c.primary }, topoSlotZ(armSlotBase, zArm), 1, { color: c.primaryDark, width: 1.85 });
    } else {
      emit(`sleeve_cap_ink_${tag}`, slD, { kind: "solid", color: c.primary }, topoSlotZ(armSlotBase - 5, zSh), 1, { color: c.primaryDark, width: 3.2 });
      emit(`arm_ink_${tag}`, armD, { kind: "solid", color: c.primary }, topoSlotZ(armSlotBase - 4.5, zArm), 1, { color: c.primaryDark, width: 3.5 });
      emit(`sleeve_cap_${tag}`, slD, { kind: "solid", color: c.primary }, topoSlotZ(armSlotBase - 1, zSh), 1);
      emit(`arm_${tag}`, armD, { kind: "solid", color: c.primary }, topoSlotZ(armSlotBase, zArm), 1);
    }

    if (arm.elBend > 36) {
      const creaseAlpha = clamp((arm.elBend - 36) / 55, 0, 0.58);
      emit(
        `arm_crease_${tag}`,
        projectJointCreaseD(cam, arm.shPos, arm.elPos, arm.wrPos, 6.1),
        null,
        topoSlotZ(armSlotBase + 8, zArm),
        r2(creaseAlpha),
        { color: c.primaryDark, width: 1.35 }
      );
    }

    const pWr = cam.project(arm.wrPos);
    emit(
      `cuff_${tag}`,
      orientedEllipseBezierD(pWr.x, pWr.y, 5.4 * pWr.s, 0, 0, 4.4 * pWr.s),
      { kind: "solid", color: c.secondary },
      topoSlotZ(armSlotBase + 18, zHand),
      1,
      { color: c.secDark, width: 1.1 }
    );

    const pHd = cam.project(arm.hdPos);
    const faDir = cam.transformDir(xfVec3(arm.faRot, [0, -6.4, 0]));
    const hux = Math.hypot(faDir[0], faDir[1]) > 1.2 ? faDir[0] * pHd.s : 6.0 * pHd.s;
    const huy = Math.hypot(faDir[0], faDir[1]) > 1.2 ? -faDir[1] * pHd.s : 0;
    const hlen = Math.max(3.5, Math.hypot(hux, huy));
    const hvx = (-huy / hlen) * 5.2 * pHd.s;
    const hvy = (hux / hlen) * 5.2 * pHd.s;
    const effHP = reqHP && reqHP !== "auto" ? reqHP : arm.elBend > 82 ? "clutch" : arm.elBend > 38 ? (spec.hasGown ? "graceful" : "open") : "relaxed";
    const hLine = [Math.round(c.skinShade[0] * 0.74), Math.round(c.skinShade[1] * 0.68), Math.round(c.skinShade[2] * 0.70), 235];
    const [fExt, fSpr, thMul] = effHP === "open" ? [1.30, 1.15, 0.95] : effHP === "graceful" ? [1.26, 0.94, 0.85] : effHP === "point" ? [0.80, 0.74, 0.55] : (effHP === "fist" || effHP === "grip") ? [0.76, 0.86, 0.50] : (effHP === "cup" || effHP === "clutch") ? [0.98, 0.90, 0.70] : [1.08, 0.88, 0.74];
    const px = pHd.x + hux * (fExt - 1) * 0.32;
    const py = pHd.y + huy * (fExt - 1) * 0.32;
    const handZBase = topoSlotZ(armSlotBase + 28, zHand);
    const palmD = sculptedPortraitHeadD(px, py, hvx * fSpr, hvy * fSpr, hux * fExt, huy * fExt, 0.18 * tSign, (effHP === "fist" || effHP === "grip") ? 1.15 : 0.72);
    const idxD = effHP === "point"
      ? taperedRibbonBezierD(
          [pHd.x + hux * 0.35 + hvx * 0.35 * tSign, pHd.y + huy * 0.35 + hvy * 0.35 * tSign],
          [pHd.x + hux * 1.05 + hvx * 0.38 * tSign, pHd.y + huy * 1.05 + hvy * 0.38 * tSign],
          [pHd.x + hux * 1.65 + hvx * 0.34 * tSign, pHd.y + huy * 1.65 + hvy * 0.34 * tSign],
          1.55 * pHd.s, 1.25 * pHd.s, 0.75 * pHd.s
        )
      : null;
    const thumbD = taperedRibbonBezierD(
      [pHd.x - hux * 0.35 + hvx * 0.45 * tSign, pHd.y - huy * 0.35 + hvy * 0.45 * tSign],
      [pHd.x + hux * 0.12 + hvx * (0.88 * thMul) * tSign, pHd.y + huy * 0.12 + hvy * (0.88 * thMul) * tSign],
      [pHd.x + hux * 0.56 + hvx * (1.05 * thMul) * tSign, pHd.y + huy * 0.56 + hvy * (1.05 * thMul) * tSign],
      1.75 * pHd.s, 1.45 * pHd.s, 0.85 * pHd.s
    );
    emit(`hand_ink_${tag}`, palmD, { kind: "solid", color: c.skin }, handZBase, 1, { color: hLine, width: 2.4 });
    if (idxD) emit(`finger_idx_ink_${tag}`, idxD, { kind: "solid", color: c.skin }, r2(handZBase + 0.1), 1, { color: hLine, width: 2.1 });
    emit(`thumb_ink_${tag}`, thumbD, { kind: "solid", color: c.skin }, r2(handZBase + 0.2), 1, { color: hLine, width: 2.1 });
    emit(`hand_${tag}`, palmD, { kind: "solid", color: c.skin }, r2(handZBase + 1.0), 1);
    if (idxD) {
      emit(`finger_idx_${tag}`, idxD, { kind: "solid", color: c.skin }, r2(handZBase + 1.2), 1);
    } else if (effHP !== "fist" && effHP !== "grip") {
      for (const fOff of [-0.28, 0.24]) {
        const fs0 = [px + hux * 0.34 + hvx * fOff, py + huy * 0.34 + hvy * fOff];
        const fs1 = [px + hux * (0.84 * fExt) + hvx * (fOff * 0.88), py + huy * (0.84 * fExt) + hvy * (fOff * 0.88)];
        emit(`hand_fsep_${tag}_${fOff < 0 ? "a" : "b"}`, `M ${r1(fs0[0])},${r1(fs0[1])} L ${r1(fs1[0])},${r1(fs1[1])}`, null, r2(handZBase + 2.0), 0.52, { color: hLine, width: 0.9 });
      }
    }
    emit(`thumb_${tag}`, thumbD, { kind: "solid", color: c.skin }, r2(handZBase + 1.4), 1);

    const handRotDeg = (Math.atan2(huy, hux) * 180) / Math.PI;
    const sockObj = { x: r2(pHd.x), y: r2(pHd.y), z: r2(handZBase + 8), rot: r2(handRotDeg), s: r2(pHd.s), flipX: 1 };
    sockets[`hand_${tag.toLowerCase()}`] = sockObj;
    sockets[`arm_${tag.toLowerCase()}`] = sockObj;
  }

  // ==========================================================================
  // Sculpted 3D Ellipsoid Portrait Head, Cel-Shading, Flowing Hair Locks & Spherical Face
  // ==========================================================================
  const pHead = cam.project(headCenter);
  const hRightCam = cam.transformDir(xfVec3(R_head, [1, 0, 0]));
  const hUpCam = cam.transformDir(xfVec3(R_head, [0, 1, 0]));
  const hFwdCam = cam.transformDir(xfVec3(R_head, [0, 0, 1]));
  const faceHemi = clamp((hFwdCam[2] + 0.02) / 0.28, 0, 1);

  const up2x = hUpCam[0];
  const up2y = -hUpCam[1];
  const up2Len = Math.hypot(up2x, up2y);
  let headVx, headVy, headUx, headUy;
  if (up2Len > 0.15) {
    const nyx = up2x / up2Len;
    const nyy = up2y / up2Len;
    const nxx = -nyy;
    const nxy = nyx;
    const ry2D = (spec.headRy * up2Len + spec.headRz * (1 - up2Len)) * pHead.s;
    const rx2D = (spec.headRx * Math.abs(hRightCam[0] * nxx - hRightCam[1] * nxy) +
                  spec.headRz * Math.abs(hFwdCam[0] * nxx - hFwdCam[1] * nxy)) * pHead.s;
    headVx = nyx * ry2D;
    headVy = nyy * ry2D;
    headUx = nxx * Math.max(spec.headRx * 0.88 * pHead.s, rx2D);
    headUy = nxy * Math.max(spec.headRx * 0.88 * pHead.s, rx2D);
  } else {
    headUx = spec.headRx * pHead.s;
    headUy = 0;
    headVx = 0;
    headVy = -spec.headRz * pHead.s;
  }

  const zHeadSlot = topoSlotZ(200, pHead.z);
  sockets.head = { x: r2(pHead.x), y: r2(pHead.y), z: zHeadSlot, rot: 0, s: r2(pHead.s), flipX: 1 };
  sockets.torso = { x: r2(pChest.x), y: r2(pChest.y), z: topoSlotZ(0, pChest.z), rot: 0, s: r2(pChest.s), flipX: 1 };

  // Pose-space yaw factor (`-1` looking screen-left, `+1` looking screen-right)
  const yawSin = clamp(hFwdCam[0], -1, 1);

  // Flowing Spring-Driven Back Hair (`back_hair`, strictly pinned to `-480` behind neck & torso!)
  const isShortCrop = spec.hairStyle === "short_tousled";
  const isHooded = spec.headgear === "hood";
  const backHair3 = add3(headCenter, xfVec3(R_hair, [0, isShortCrop ? 4.5 : -7, -6.5]));
  const pBackHair = cam.project(backHair3);
  const [bhSx, bhSy] = spec.hairStyle === "bob_locks" || spec.hairStyle === "long_waves"
    ? [1.36, 1.42]
    : isShortCrop
      ? [1.06, 0.84]
      : [1.15, 1.12];
  if (!isHooded) {
    emit(
      "back_hair",
      sculptedPortraitHeadD(
        pBackHair.x,
        pBackHair.y,
        headUx * bhSx,
        headUy * bhSx,
        headVx * bhSy,
        headVy * bhSy,
        -yawSin * 0.45,
        isShortCrop ? 0.88 : 1.14
      ),
      { kind: "solid", color: c.hair },
      topoSlotZ(-480, pBackHair.z),
      1,
      { color: [16, 16, 26, 235], width: 2.0 }
    );
  }

  // Sculpted Portrait Head Base + Klaus 4-Component Volumetric Shading (Cel-Shadow + Subsurface Band + Bounce + Rim-Light)!
  const darkenSkinOutline = (col) => [Math.round(col[0] * 0.76), Math.round(col[1] * 0.70), Math.round(col[2] * 0.72), 245];
  emit(
    "head_base",
    sculptedPortraitHeadD(pHead.x, pHead.y, headUx, headUy, headVx, headVy, yawSin, 0.82),
    { kind: "solid", color: c.skin },
    zHeadSlot,
    1,
    { color: darkenSkinOutline(c.skinShade), width: 2.0 }
  );

  const uNorm = norm2([headUx, headUy], [1, 0]);
  const vNorm = norm2([headVx, headVy], [0, -1]);
  const l2x = lightCam[0], l2y = -lightCam[1];
  const hLightU = l2x * uNorm[0] + l2y * uNorm[1];
  const hLightV = l2x * vNorm[0] + l2y * vNorm[1];
  emit(
    "head_sss_band",
    crescentShadingBezierD(pHead.x, pHead.y, headUx * 0.90, headUy * 0.90, headVx * 0.90, headVy * 0.90, hLightU, hLightV, false),
    { kind: "solid", color: [238, 108, 96, 26] },
    r2(zHeadSlot + 2.0),
    1
  );
  emit(
    "head_cel_shadow",
    crescentShadingBezierD(pHead.x, pHead.y, headUx * 0.96, headUy * 0.96, headVx * 0.96, headVy * 0.96, hLightU, hLightV, false),
    { kind: "solid", color: [182, 132, 138, 38] },
    r2(zHeadSlot + 3.0),
    1
  );
  emit(
    "head_bounce_light",
    crescentShadingBezierD(pHead.x, pHead.y, headUx * 0.96, headUy * 0.96, headVx * 0.96, headVy * 0.96, 0, 1, true),
    { kind: "solid", color: rimColor },
    r2(zHeadSlot + 4.0),
    0.24
  );
  emit(
    "head_rim_light",
    crescentShadingBezierD(pHead.x, pHead.y, headUx * 0.985, headUy * 0.985, headVx * 0.985, headVy * 0.985, hLightU, hLightV, true),
    { kind: "solid", color: rimColor },
    r2(zHeadSlot + 5.0),
    0.58
  );

  // Spherical Ellipsoid Surface Feature Helper
  const evalHeadSurface = (lonDeg, latDeg, protrude = 1.02) => {
    const lon = lonDeg * DEG;
    const lat = latDeg * DEG;
    const clat = Math.cos(lat);
    const slat = Math.sin(lat);
    const clon = Math.cos(lon);
    const slon = Math.sin(lon);

    const localP = [
      spec.headRx * clat * slon * protrude,
      spec.headRy * slat * protrude,
      spec.headRz * clat * clon * protrude,
    ];
    const worldP = add3(headCenter, xfVec3(R_head, localP));
    const proj = cam.project(worldP);

    const nLocal = norm3([
      (clat * slon) / spec.headRx,
      slat / spec.headRy,
      (clat * clon) / spec.headRz,
    ]);
    const nCam = cam.transformDir(xfVec3(R_head, nLocal));
    const facing = nCam[2];

    const tLonCam = cam.transformDir(xfVec3(R_head, [clon, 0, -slon]));
    const tLatCam = cam.transformDir(xfVec3(R_head, [-slat * slon, clat, -slat * clon]));

    return {
      x: proj.x,
      y: proj.y,
      z: proj.z,
      s: proj.s,
      facing,
      vis: clamp((facing - 0.08) / 0.24, 0, 1) * faceHemi,
      tLon: [tLonCam[0], -tLonCam[1]],
      tLat: [tLatCam[0], -tLatCam[1]],
    };
  };

  // Temple / Outer-Silhouette Flowing Side Hair Locks (`side_lock_L` & `side_lock_R`, tucked back when supine!)
  if (!isShortCrop && supineRatio < 0.45 && spec.headgear !== "hood") {
    for (const [tag, sgn] of [["L", -1], ["R", 1]]) {
      const lockAnchor = evalHeadSurface(sgn * 76, 26, 1.05);
      const lockTip3 = add3(
        headCenter,
        xfVec3(R_hair, [sgn * spec.headRx * 1.14, -spec.headRy * 0.78, -2.5])
      );
      const pTip = cam.project(lockTip3);
      if (lockAnchor.vis > 0.05) {
        const dx = pTip.x - lockAnchor.x;
        const dy = pTip.y - lockAnchor.y;
        const nx = -dy * 0.30 * sgn;
        const ny = dx * 0.30 * sgn;
        emit(
          `side_lock_${tag}`,
          `M ${r1(lockAnchor.x - nx * 0.7)},${r1(lockAnchor.y - ny * 0.7)} ` +
            `C ${r1(lockAnchor.x + dx * 0.45 - nx * 0.95)},${r1(lockAnchor.y + dy * 0.45 - ny * 0.95)} ${r1(pTip.x - dx * 0.2 - nx * 0.4)},${r1(pTip.y - dy * 0.2 - ny * 0.4)} ${r1(pTip.x)},${r1(pTip.y)} ` +
            `C ${r1(pTip.x - dx * 0.15 + nx * 0.55)},${r1(pTip.y - dy * 0.15 + ny * 0.55)} ${r1(lockAnchor.x + dx * 0.35 + nx * 0.85)},${r1(lockAnchor.y + dy * 0.35 + ny * 0.85)} ${r1(lockAnchor.x + nx * 0.5)},${r1(lockAnchor.y + ny * 0.5)} Z`,
          { kind: "solid", color: c.hair },
          topoSlotZ(332, lockAnchor.z),
          r2(lockAnchor.vis * clamp(1 - supineRatio * 2, 0, 1))
        );
      }
    }
  }

  // Parted Storybook Front Bangs (`front_hair`) + Specular Hair Gloss
  const fhSurf = evalHeadSurface(0, 54, 1.03);
  const fhX = pHead.x + headVx * 0.80 + headUx * (yawSin * 0.05);
  const fhY = pHead.y + headVy * 0.80 + headUy * (yawSin * 0.05);
  if (!isHooded) {
    emit(
      "front_hair",
      orientedEllipseBezierD(
        fhX,
        fhY,
        headUx * 1.04,
        headUy * 1.04,
        headVx * 0.27,
        headVy * 0.27
      ),
      { kind: "solid", color: c.hair },
      topoSlotZ(340, fhSurf.z),
      r2(clamp((fhSurf.facing + 0.35) / 0.38, 0, 1))
    );
    if (c.hairHi && fhSurf.vis > 0.18) {
      emit(
        "hair_shine",
        crescentShadingBezierD(fhX - headVx * 0.04, fhY - headVy * 0.04, headUx * 0.66, headUy * 0.66, headVx * 0.14, headVy * 0.14, 0, -1, true),
        { kind: "solid", color: c.hairHi },
        topoSlotZ(345, fhSurf.z),
        r2(fhSurf.vis * 0.55)
      );
    }
  }

  // Headgear (`ribbon_bow`, `crown`, `pointed_cap`, `feather_beret`, `brimmed_hat`, `hood`)
  const crownTop = evalHeadSurface(0, 78, 1.12);
  const hgSlot = topoSlotZ(360, crownTop.z);
  if (spec.headgear === "ribbon_bow") {
    const bLM = [crownTop.x - headUx * 0.24 + headVx * 0.08, crownTop.y - headUy * 0.24 + headVy * 0.08];
    const bLT = [crownTop.x - headUx * 0.52 + headVx * 0.16, crownTop.y - headUy * 0.52 + headVy * 0.16];
    const bRM = [crownTop.x + headUx * 0.24 + headVx * 0.08, crownTop.y + headUy * 0.24 + headVy * 0.08];
    const bRT = [crownTop.x + headUx * 0.52 + headVx * 0.16, crownTop.y + headUy * 0.52 + headVy * 0.16];
    const kc = [crownTop.x, crownTop.y];
    emit(
      "headgear_bow_l",
      taperedRibbonBezierD(kc, bLM, bLT, 2.2 * crownTop.s, 6.2 * crownTop.s, 4.4 * crownTop.s),
      { kind: "solid", color: [218, 38, 62, 255] },
      hgSlot,
      1,
      { color: [128, 18, 32, 235], width: 1.3 }
    );
    emit(
      "headgear_bow_r",
      taperedRibbonBezierD(kc, bRM, bRT, 2.2 * crownTop.s, 6.2 * crownTop.s, 4.4 * crownTop.s),
      { kind: "solid", color: [218, 38, 62, 255] },
      hgSlot,
      1,
      { color: [128, 18, 32, 235], width: 1.3 }
    );
    emit(
      "headgear",
      orientedEllipseBezierD(crownTop.x, crownTop.y, headUx * 0.14, headUy * 0.14, headVx * 0.15, headVy * 0.15),
      { kind: "solid", color: [242, 62, 84, 255] },
      r2(hgSlot + 2.0),
      1,
      { color: [128, 18, 32, 240], width: 1.3 }
    );
  } else if (spec.headgear === "crown") {
    emit(
      "headgear",
      project3DGarmentFrustumD(cam, headCenter, R_head, spec.headRy * 1.24, 15.5, 14.5, spec.headRy * 0.82, 14.5, 13.5, 0, [0, 0, 0], -2.6),
      { kind: "solid", color: c.secondary },
      hgSlot,
      1,
      { color: c.secDark, width: 1.5 }
    );
  } else if (spec.headgear === "pointed_cap" || spec.headgear === "feather_beret") {
    const capSwing = [spring[1] * 0.42, 0, -spring[0] * 0.35];
    const isCap = spec.headgear === "pointed_cap";
    emit(
      "headgear",
      project3DGarmentFrustumD(
        cam,
        headCenter,
        R_hair,
        spec.headRy * (isCap ? 1.98 : 1.42),
        isCap ? 5 : 19,
        isCap ? 5 : 17,
        spec.headRy * 0.62,
        spec.headRx * 1.06,
        spec.headRz * 1.06,
        -2,
        capSwing,
        2.0
      ),
      { kind: "solid", color: isCap ? c.primary : c.cape },
      hgSlot,
      1,
      { color: c.primaryDark, width: 1.6 }
    );
    if (!isCap) {
      const fp0 = [crownTop.x + headUx * 0.52, crownTop.y + headUy * 0.52];
      const fp1 = [fp0[0] + headUx * 0.42 + headVx * 0.45, fp0[1] + headUy * 0.42 + headVy * 0.45];
      const fp2 = [fp0[0] + headUx * 0.78 + headVx * 0.88, fp0[1] + headUy * 0.78 + headVy * 0.88];
      emit(
        "headgear_feather",
        taperedRibbonBezierD(fp0, fp1, fp2, 1.6 * crownTop.s, 3.4 * crownTop.s, 0.4 * crownTop.s),
        { kind: "solid", color: [238, 86, 68, 255] },
        r2(hgSlot + 3.0),
        1
      );
    }
  } else if (spec.headgear === "brimmed_hat") {
    const brimC = evalHeadSurface(0, 58, 1.04);
    emit(
      "headgear_brim",
      orientedEllipseBezierD(
        pHead.x + headVx * 0.68,
        pHead.y + headVy * 0.68,
        headUx * 1.48,
        headUy * 1.48,
        headVx * 0.22,
        headVy * 0.22
      ),
      { kind: "solid", color: c.primaryDark },
      topoSlotZ(358, brimC.z),
      1,
      { color: c.secDark, width: 1.5 }
    );
    emit(
      "headgear",
      project3DGarmentFrustumD(cam, headCenter, R_hair, spec.headRy * 1.62, 11, 10, spec.headRy * 0.64, spec.headRx * 0.96, spec.headRz * 0.96, -1, [0, 0, 0], 1.5),
      { kind: "solid", color: c.primary },
      r2(hgSlot + 2.0),
      1,
      { color: c.primaryDark, width: 1.5 }
    );
  } else if (spec.headgear === "hood") {
    const hoodCol = c.cape;
    const hoodRim = c.capeDark || [24, 18, 32, 255];
    emit(
      "headgear",
      sculptedPortraitHeadD(pHead.x, pHead.y - headVy * 0.10, headUx * 1.30, headUy * 1.30, headVx * 1.32, headVy * 1.32, -yawSin * 0.3, 1.16),
      { kind: "solid", color: hoodCol },
      topoSlotZ(-475, pHead.z),
      1,
      { color: hoodRim, width: 1.8 }
    );
    emit(
      "headgear_cowl",
      crescentShadingBezierD(pHead.x, pHead.y + headVy * 0.14, headUx * 1.24, headUy * 1.24, headVx * 1.14, headVy * 1.14, 0, -1, false),
      { kind: "solid", color: hoodCol },
      r2(hgSlot + 4.0),
      1,
      { color: hoodRim, width: 1.5 }
    );
  }

  // Lower-jaw Beard (`full`, `braided`, `goatee`) slotted at `265` (BELOW `mouth` at `285`!)
  if (spec.beard && spec.beard !== "none") {
    const bd = evalHeadSurface(0, -37, 1.08);
    const bScale = spec.beard === "goatee" ? 0.36 : 0.74;
    const bvScale = spec.beard === "goatee" ? 0.34 : 0.56;
    emit(
      "beard",
      sculptedPortraitHeadD(
        bd.x - headVx * 0.22,
        bd.y - headVy * 0.22,
        headUx * bScale,
        headUy * bScale,
        headVx * bvScale,
        headVy * bvScale,
        yawSin * 0.35,
        0.74
      ),
      { kind: "solid", color: c.hair },
      topoSlotZ(265, bd.z),
      r2(clamp((bd.facing + 0.15) / 0.35, 0, 1) * faceHemi),
      { color: [48, 24, 14, 200], width: 1.3 }
    );
  }

  // Bilateral Spherical Eyes, FACS Micro-Expressions (`eyeSquint`, `eyeWide`, `browLift`), Saccade Gaze & Calligraphic Brows!
  const blink = clamp(pose.blink ?? 0, 0, 1);
  const browLift = clamp(pose.browLift ?? 0, -1, 1);
  const eyeSquint = clamp(pose.eyeSquint ?? 0, 0, 1);
  const eyeWide = clamp(pose.eyeWide ?? 0, 0, 1);
  const gazeLon = clamp((pose.gaze?.[0] ?? 0), -18, 18);
  const gazeLat = clamp((pose.gaze?.[1] ?? 0), -10, 10);
  const mood = pose.browMood || "gentle";

  let eyeAccX = 0, eyeAccY = 0, eyeAccS = 0;
  for (const [tag, sgn] of [["L", -1], ["R", 1]]) {
    const eye = evalHeadSurface(sgn * 21, -1, 1.03);
    eyeAccX += eye.x;
    eyeAccY += eye.y;
    eyeAccS += eye.s;
    const iris = evalHeadSurface(sgn * 21 + gazeLon * 0.35, -1 + gazeLat * 0.35, 1.055);
    const brow = evalHeadSurface(sgn * 22, 16.5 + browLift * 5.5, 1.05);
    const cheek = evalHeadSurface(sgn * 31, -13 + eyeSquint * 2.5, 1.03);

    const openMul = clamp(1 + eyeWide * 0.28 - eyeSquint * 0.36, 0.45, 1.35);
    const ew = 5.1 * eye.s;
    const eh = Math.max(0.85 * eye.s, 4.4 * openMul * (1 - blink * 0.88) * eye.s);
    const ux = eye.tLon[0] * ew, uy = eye.tLon[1] * ew;
    const vx = eye.tLat[0] * eh, vy = eye.tLat[1] * eh;
    const eyeZ = topoSlotZ(232, eye.z);

    emit(
      `eye_white_${tag}`,
      orientedEllipseBezierD(eye.x, eye.y, ux, uy, vx, vy),
      { kind: "solid", color: [255, 255, 255, 255] },
      eyeZ,
      r2(eye.vis * (1 - blink * 0.85))
    );

    const irisScale = 1 - eyeWide * 0.08;
    const iw = 3.05 * irisScale * iris.s;
    const ih = Math.max(0.6 * iris.s, 3.25 * irisScale * openMul * (1 - blink * 0.9) * iris.s);
    emit(
      `iris_${tag}`,
      orientedEllipseBezierD(
        iris.x,
        iris.y,
        iris.tLon[0] * iw,
        iris.tLon[1] * iw,
        iris.tLat[0] * ih,
        iris.tLat[1] * ih
      ),
      { kind: "solid", color: c.eye },
      r2(eyeZ + 2.0),
      r2(eye.vis * (1 - blink * 0.92))
    );

    const clX = iris.x + (iris.tLon[0] * 1.15 + iris.tLat[0] * 1.15) * iris.s;
    const clY = iris.y + (iris.tLon[1] * 1.15 + iris.tLat[1] * 1.15) * iris.s;
    emit(
      `eye_catchlight_${tag}`,
      orientedEllipseBezierD(clX, clY, 1.2 * iris.s, 0, 0, 1.2 * iris.s),
      { kind: "solid", color: [255, 255, 255, 248] },
      r2(eyeZ + 5.0),
      r2(eye.vis * (1 - blink * 0.95))
    );
    const cl2X = iris.x - (iris.tLon[0] * 0.95 + iris.tLat[0] * 0.95) * iris.s;
    const cl2Y = iris.y - (iris.tLon[1] * 0.95 + iris.tLat[1] * 0.95) * iris.s;
    emit(
      `eye_sparkle2_${tag}`,
      orientedEllipseBezierD(cl2X, cl2Y, 0.62 * iris.s, 0, 0, 0.62 * iris.s),
      { kind: "solid", color: [255, 255, 255, 210] },
      r2(eyeZ + 6.0),
      r2(eye.vis * (1 - blink * 0.95))
    );

    if (eyeSquint > 0.10 && blink < 0.65) {
      const sqY = -eh * (0.72 - eyeSquint * 0.28);
      emit(
        `eye_squint_${tag}`,
        orientedEllipseBezierD(
          eye.x + eye.tLat[0] * sqY,
          eye.y + eye.tLat[1] * sqY,
          ux * 1.05,
          uy * 1.05,
          eye.tLat[0] * (eh * 0.55),
          eye.tLat[1] * (eh * 0.55)
        ),
        { kind: "solid", color: c.skin },
        r2(eyeZ + 7.0),
        r2(eye.vis * clamp(eyeSquint * 1.25, 0, 0.95))
      );
    }

    const lashYShift = (1 - blink * 1.35) * (2.95 * openMul) * eye.s;
    const lx = eye.x + eye.tLat[0] * lashYShift + eye.tLon[0] * (sgn * 0.45 * eye.s);
    const ly = eye.y + eye.tLat[1] * lashYShift + eye.tLon[1] * (sgn * 0.45 * eye.s);
    emit(
      `eye_lash_${tag}`,
      orientedEllipseBezierD(
        lx,
        ly,
        eye.tLon[0] * (5.9 * eye.s),
        eye.tLon[1] * (5.9 * eye.s),
        eye.tLat[0] * (1.35 * eye.s),
        eye.tLat[1] * (1.35 * eye.s)
      ),
      { kind: "solid", color: [24, 18, 32, 255] },
      r2(eyeZ + 9.0),
      r2(eye.vis)
    );

    const tilt = mood === "fury" ? -sgn * 0.36 : mood === "sorrow" ? sgn * 0.32 : mood === "joy" ? sgn * 0.14 : 0;
    const btx = brow.tLon[0] + brow.tLat[0] * tilt;
    const bty = brow.tLon[1] + brow.tLat[1] * tilt;
    const bSpan = 5.8 * brow.s;
    const bArch = (1.1 + Math.max(0, browLift) * 0.9) * brow.s;
    const bpIn = [brow.x - btx * bSpan * sgn, brow.y - bty * bSpan * sgn];
    const bpMid = [brow.x + brow.tLat[0] * bArch, brow.y + brow.tLat[1] * bArch];
    const bpOut = [brow.x + btx * bSpan * sgn, brow.y + bty * bSpan * sgn];
    emit(
      `brow_${tag}`,
      taperedRibbonBezierD(bpIn, bpMid, bpOut, 1.45 * brow.s, 1.30 * brow.s, 0.32 * brow.s),
      { kind: "solid", color: c.hair },
      topoSlotZ(252, brow.z),
      r2(brow.vis)
    );

    emit(
      `cheek_${tag}`,
      orientedEllipseBezierD(
        cheek.x,
        cheek.y,
        cheek.tLon[0] * (4.9 * cheek.s),
        cheek.tLon[1] * (4.9 * cheek.s),
        cheek.tLat[0] * (2.9 * cheek.s),
        cheek.tLat[1] * (2.9 * cheek.s)
      ),
      { kind: "solid", color: c.blush },
      r2(zHeadSlot + 6.0),
      r2(cheek.vis * (0.76 + eyeSquint * 0.18))
    );
  }
  sockets.eyes = {
    x: r2(eyeAccX * 0.5),
    y: r2(eyeAccY * 0.5),
    z: topoSlotZ(235, pHead.z),
    rot: 0,
    s: r2(eyeAccS * 0.5),
    flipX: 1,
  };

  // 3D Round Artisan / Scholar Spectacles (`spec.hasGlasses`)
  if (spec.hasGlasses) {
    const glL = evalHeadSurface(-21, -1, 1.11);
    const glR = evalHeadSurface(21, -1, 1.11);
    const glB = evalHeadSurface(0, 0.5, 1.13);
    const glZ = topoSlotZ(310, glB.z);
    for (const [tag, gl] of [["L", glL], ["R", glR]]) {
      if (gl.vis > 0.08) {
        const gr = 6.2 * gl.s;
        emit(
          `glasses_${tag}`,
          orientedEllipseBezierD(gl.x, gl.y, gl.tLon[0] * gr, gl.tLon[1] * gr, gl.tLat[0] * (gr * 0.92), gl.tLat[1] * (gr * 0.92)),
          { kind: "solid", color: [215, 242, 255, 42] },
          glZ,
          r2(gl.vis),
          { color: [212, 168, 64, 245], width: 1.7 }
        );
      }
    }
    if (glL.vis > 0.25 && glR.vis > 0.25) {
      emit(
        "glasses_bridge",
        `M ${r1(glL.x + glL.tLon[0] * 5.2 * glL.s)},${r1(glL.y + glL.tLon[1] * 5.2 * glL.s)} C ${r1(glB.x)},${r1(glB.y - 1.8 * glB.s)} ${r1(glB.x)},${r1(glB.y - 1.8 * glB.s)} ${r1(glR.x - glR.tLon[0] * 5.2 * glR.s)},${r1(glR.y - glR.tLon[1] * 5.2 * glR.s)}`,
        null,
        r2(glZ + 2.0),
        r2(Math.min(glL.vis, glR.vis)),
        { color: [212, 168, 64, 245], width: 1.6 }
      );
    }
  }

  // 3D-Protruding Storybook Nose
  const noseBase = evalHeadSurface(0, -10.5, 1.02);
  const noseTip = evalHeadSurface(0, -11.5, 1.17);
  const ndx = noseTip.x - noseBase.x;
  const ndy = noseTip.y - noseBase.y;
  const nux = Math.hypot(ndx, ndy) > 1.2 ? ndx : noseBase.tLon[0] * (2.3 * noseBase.s);
  const nuy = Math.hypot(ndx, ndy) > 1.2 ? ndy : noseBase.tLon[1] * (2.3 * noseBase.s);
  emit(
    "nose",
    orientedEllipseBezierD(
      (noseBase.x + noseTip.x) * 0.5,
      (noseBase.y + noseTip.y) * 0.5,
      nux,
      nuy,
      noseBase.tLat[0] * (2.3 * noseBase.s),
      noseBase.tLat[1] * (2.3 * noseBase.s)
    ),
    { kind: "solid", color: c.skinShade },
    topoSlotZ(256, noseTip.z),
    r2(clamp((noseBase.facing + 0.15) / 0.35, 0, 1) * faceHemi)
  );

  // Tangent-Aligned Spherical Viseme Mouth (`mouth_outer` + `mouth_inner`, slot `285..288` > `beard` `265`!)
  const mSurf = evalHeadSurface(0, -23.5, 1.05);
  const mouthZ = topoSlotZ(285, mSurf.z);
  sockets.mouth = { x: r2(mSurf.x), y: r2(mSurf.y), z: mouthZ, rot: 0, s: r2(mSurf.s), flipX: 1 };
  let mOpen = clamp(pose.mouthOpen ?? 0, 0, 1);
  let mSpread = clamp(pose.mouthSpread ?? 0.1, -0.4, 0.4);
  if (extra.viseme && VISEME_SHAPES[extra.viseme]) {
    const vs = VISEME_SHAPES[extra.viseme];
    if (vs.open > mOpen) {
      mOpen = vs.open;
      mSpread = vs.spread;
    }
  }
  const mw = (4.6 + mSpread * 2.8) * mSurf.s;
  const mh = (1.4 + mOpen * 4.6) * mSurf.s;
  emit(
    "mouth_outer",
    orientedEllipseBezierD(
      mSurf.x,
      mSurf.y,
      mSurf.tLon[0] * mw,
      mSurf.tLon[1] * mw,
      mSurf.tLat[0] * mh,
      mSurf.tLat[1] * mh
    ),
    { kind: "solid", color: c.lip },
    mouthZ,
    r2(mSurf.vis)
  );

  const ih = Math.max(0.4 * mSurf.s, mOpen * 3.5 * mSurf.s);
  emit(
    "mouth_inner",
    orientedEllipseBezierD(
      mSurf.x,
      mSurf.y,
      mSurf.tLon[0] * (mw * 0.74),
      mSurf.tLon[1] * (mw * 0.74),
      mSurf.tLat[0] * ih,
      mSurf.tLat[1] * ih
    ),
    { kind: "solid", color: [68, 16, 28, 255] },
    r2(mouthZ + 3.0),
    r2(mSurf.vis * clamp(mOpen * 1.9, 0, 1))
  );

  // Built-in 3D Socket-Attached Props (occluded accurately in 3D space!)
  if (Array.isArray(extra.activeProps)) {
    extra.activeProps.forEach((ap, idx) => {
      const skKey = String(ap.socket || "hand_r").toLowerCase();
      const sock = sockets[skKey] || sockets.hand_r;
      if (sock) {
        const propShapes = buildSocketPropShapes(ap.prop, sock, idx, ap);
        for (const ps of propShapes) {
          parts[ps.id] = { d: ps.d, z: ps.z, opacity: ps.opacity };
          shapes.push(ps);
        }
      }
    });
  }

  shapes.sort((a, b) => a.z - b.z);
  return { shapes, parts, sockets };
}

// ============================================================================
// 6. Native `.vf` (`VF02`) `VectorSymbol.rig3d` + `SymbolInstance.rig3d_track` Builders
// ============================================================================

/**
 * Builds a reusable `VectorSymbol` storing the `Rig3DSpecV2` ONCE (`~2.5 KB` JSON, `< 1 KB` in `.vf`!).
 */
export function buildRig3DSymbolDef(symbolId, specOrArchetype, overrides = {}) {
  const spec = typeof specOrArchetype === "string"
    ? createRig3DSpec(specOrArchetype, overrides)
    : specOrArchetype;
  return {
    id: symbolId,
    duration: 4.0,
    rig3d: {
      version: 2,
      spec,
    },
  };
}

/**
 * Builds a compact `Layer` instantiating a `rig3d` `VectorSymbol` with pre-solved deterministic
 * spring physics, 3D camera orbit, 3D cel-shading key light, Rhubarb auto-lip-sync, and 3D prop sockets!
 */
export function buildRig3DInstanceLayer({
  layerId,
  symbolId,
  spec,
  duration,
  position = [640, 560],
  scale = [1, 1],
  z = 12,
  speaker = null,
  poses = [],
  mouthKfs = [],
  worldMove = null,
  camera = {},
  lightDir = [-0.52, 0.64, 0.56],
  rimColor = [255, 232, 182, 138],
  sockets = [],
  filters = [],
}) {
  const springs = solveRig3DSpringTrack(spec, poses, duration, 10, worldMove);
  return {
    id: layerId,
    symbol_instance: {
      symbol: symbolId,
      ...(speaker ? { auto_lip_sync: true, lip_sync_speaker: speaker } : {}),
      rig3d_track: {
        camera: {
          fov: camera.fov ?? 950,
          orbit_yaw: camera.orbit_yaw ?? 0,
          orbit_pitch: camera.orbit_pitch ?? 0,
          target: camera.target || [0, 90, 0],
        },
        light_dir: lightDir.map(r2),
        rim_color: rimColor,
        poses,
        ...(mouthKfs.length > 0 ? { mouth_kfs: mouthKfs } : {}),
        springs,
        ...(sockets.length > 0 ? { sockets } : {}),
      },
    },
    ...(filters.length > 0 ? { filters } : {}),
    transform: {
      position,
      scale,
      rotation: 0,
      opacity: 1,
      z,
    },
    visibility: { from: 0, to: r2(duration) },
  };
}

/**
 * Evaluates a `rig3d` symbol + `rig3d_track` at `localTime` (used identically by H5 runtime & tests!).
 */
export function evaluateRig3DTrackAt(rig3dDef, track = {}, localTime = 0, runtimeExtra = {}) {
  const spec = rig3dDef?.spec || RIG3D_ARCHETYPES.princess;
  const pose = samplePoseTrack(track.poses || [], localTime);
  if (Array.isArray(track.mouth_kfs) && track.mouth_kfs.length > 0) {
    const mkfs = track.mouth_kfs;
    if (localTime <= mkfs[0][0]) {
      pose.mouthOpen = mkfs[0][1] ?? 0;
      pose.mouthSpread = mkfs[0][2] ?? 0.1;
    } else if (localTime >= mkfs[mkfs.length - 1][0]) {
      const lastMk = mkfs[mkfs.length - 1];
      pose.mouthOpen = lastMk[1] ?? 0;
      pose.mouthSpread = lastMk[2] ?? 0.1;
    } else {
      for (let i = 0; i < mkfs.length - 1; i++) {
        const ma = mkfs[i], mb = mkfs[i + 1];
        if (localTime >= ma[0] && localTime <= mb[0]) {
          const span = Math.max(1e-4, mb[0] - ma[0]);
          const bw = Math.min(span, 0.11);
          const u = clamp((localTime - ma[0]) / bw, 0, 1);
          const su = u * u * (3 - 2 * u);
          const oa = ma[1] ?? 0, ob = mb[1] ?? 0;
          const sa = ma[2] ?? 0.1, sb = mb[2] ?? 0.1;
          pose.mouthOpen = oa + (ob - oa) * su;
          pose.mouthSpread = sa + (sb - sa) * su;
          break;
        }
      }
    }
  }
  const spring = sampleSpringTrack(track.springs || [], localTime);

  // Sample animated or static 3D camera orbit yaw/pitch
  const sampleNum = (val, fb) => {
    if (typeof val === "number") return val;
    const kfs = val?.keyframes;
    if (!Array.isArray(kfs) || !kfs.length) return fb;
    if (localTime <= kfs[0][0]) return kfs[0][1];
    const last = kfs[kfs.length - 1];
    if (localTime >= last[0]) return last[1];
    for (let i = 0; i < kfs.length - 1; i++) {
      const a = kfs[i], b = kfs[i + 1];
      if (localTime >= a[0] && localTime <= b[0]) {
        const u = easeScalar(b[2] || a[2] || "ease_in_out", (localTime - a[0]) / Math.max(1e-5, b[0] - a[0]));
        return a[1] + (b[1] - a[1]) * u;
      }
    }
    return last[1];
  };

  const camSpec = track.camera || {};
  const orbitYawDeg = sampleNum(camSpec.orbit_yaw, 0);
  const orbitPitchDeg = sampleNum(camSpec.orbit_pitch, 0);

  // Subtle deterministic procedural breathing & micro-blink when conscious (suppressed during spoken vowels!)
  if (Math.abs(pose.pelvisRot[2] || 0) < 45) {
    const breath = Math.sin(localTime * 2.15) * 1.2;
    pose.spineRot = [pose.spineRot[0] + breath * 0.6, pose.spineRot[1], pose.spineRot[2]];
    if (pose.blink < 0.15 && (pose.mouthOpen ?? 0) < 0.18) {
      const phase = (((localTime + (spec.hipY % 7) * 0.41) % 4.1) + 4.1) % 4.1;
      if (phase < 0.13) {
        pose.blink = Math.max(pose.blink, Math.sin((phase / 0.13) * Math.PI));
      }
    }
  }
  if (runtimeExtra.pointerGaze) {
    pose.headRot = [
      pose.headRot[0] + runtimeExtra.pointerGaze[1] * 10,
      pose.headRot[1] + runtimeExtra.pointerGaze[0] * 18,
      pose.headRot[2],
    ];
    pose.gaze = [
      pose.gaze[0] + runtimeExtra.pointerGaze[0] * 10,
      pose.gaze[1] + runtimeExtra.pointerGaze[1] * 6,
    ];
  }

  const activeProps = (track.sockets || []).filter(
    (s) => localTime >= (s.from ?? 0) && localTime <= (s.to ?? 1e9)
  );

  return evaluateRig3DPose(
    spec,
    pose,
    {
      origin2D: [0, 0],
      scale: 1.0,
      fov: camSpec.fov ?? 950,
      orbitYawDeg,
      orbitPitchDeg,
      target3D: camSpec.target || [0, 90, 0],
    },
    {
      spring,
      lightDir: track.light_dir || [-0.52, 0.64, 0.56],
      rimColor: track.rim_color || [255, 232, 182, 138],
      viseme: runtimeExtra.viseme || null,
      activeProps,
    }
  );
}

// ============================================================================
// 7. Compile-Time `path_keyframes` Baker (Backward-Compatible Helper)
// ============================================================================

export function bakeRig3DActorLayers({
  actorId,
  spec,
  duration,
  fps = 12,
  origin2D = [640, 560],
  scale = 1.0,
  zBias = 0,
  poseAt,
  cameraAt = null,
  lightDir = [-0.52, 0.64, 0.56],
  rimColor = [255, 232, 182, 138],
}) {
  const stepCount = Math.max(2, Math.round(duration * fps));
  const sampledPoses = [];
  for (let i = 0; i <= stepCount; i++) {
    const t = r2(Math.min(duration, (i / stepCount) * duration));
    sampledPoses.push({ ...poseAt(t), t, easing: "linear" });
  }
  const springs = solveRig3DSpringTrack(spec, sampledPoses, duration, fps);

  const trackMap = new Map();
  for (let i = 0; i <= stepCount; i++) {
    const t = r2(Math.min(duration, (i / stepCount) * duration));
    const pose = sampledPoses[i];
    const spring = sampleSpringTrack(springs, t);
    const camCfg = cameraAt
      ? { origin2D, scale, ...cameraAt(t) }
      : { origin2D, scale, fov: 950, orbitYawDeg: 0, orbitPitchDeg: 0 };
    const { shapes } = evaluateRig3DPose(spec, pose, camCfg, { spring, lightDir, rimColor });

    for (const sh of shapes) {
      let entry = trackMap.get(sh.id);
      if (!entry) {
        entry = {
          fill: sh.fill || null,
          stroke: sh.stroke || null,
          blend_mode: sh.blend_mode || "normal",
          pathKfs: [],
          zKfs: [],
          opKfs: [],
        };
        trackMap.set(sh.id, entry);
      }
      entry.pathKfs.push({ time: t, d: sh.d, easing: "linear" });
      entry.zKfs.push([t, r2(zBias + sh.z * 0.01), "linear"]);
      entry.opKfs.push([t, r2(sh.opacity), "linear"]);
    }
  }

  const layers = [];
  for (const [partId, entry] of trackMap.entries()) {
    const constZ = entry.zKfs.every((k) => Math.abs(k[1] - entry.zKfs[0][1]) < 1e-3);
    const constOp = entry.opKfs.every((k) => Math.abs(k[1] - entry.opKfs[0][1]) < 1e-3);
    layers.push({
      id: `${actorId}_${partId}`,
      blend_mode: entry.blend_mode,
      vector_shape: {
        d: entry.pathKfs[0].d,
        path_keyframes: entry.pathKfs,
        ...(entry.fill ? { fill: entry.fill } : {}),
        ...(entry.stroke ? { stroke: entry.stroke } : {}),
      },
      transform: {
        position: [0, 0],
        scale: [1, 1],
        rotation: 0,
        z: constZ ? entry.zKfs[0][1] : { keyframes: entry.zKfs },
        opacity: constOp ? entry.opKfs[0][1] : { keyframes: entry.opKfs },
      },
      visibility: { from: 0, to: r2(duration) },
    });
  }
  return layers;
}
