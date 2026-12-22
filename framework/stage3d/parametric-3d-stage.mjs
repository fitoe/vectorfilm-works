/**
 * VF-Stage3D v1 — Parametric 3D Architectural Blockout, Aerial Perspective & Cinemachine Multiplane Projector
 * (`framework/stage3d/parametric-3d-stage.mjs`)
 *
 * Replaces flat 2D sticker backgrounds with true 3D multi-angle architectural & environmental worlds
 * projected through the same Cinemachine Virtual Camera (`yawDeg`, `pitchDeg`, `fov`, `focalMm`) as `VF-Rig3D` actors:
 *  - Full 3D perspective polygons with near-plane clipping, 3D surface-normal Lambertian + warm/cool key/bounce lighting,
 *    and distance-based Aerial Perspective haze (Cartoon Saloon / *Klaus* / Disney Deep Canvas aesthetic).
 *  - True 180° / OTS camera angle continuity: cutting from Wide (`0°`) -> OTS (`+24°`) -> Reverse-OTS (`-24°`)
 *    rotates the entire 3D room, cottage, forest, colonnade, or mountain valley in 3D perspective!
 *  - Emits multiplane `.vf` runtime layers (`z` in `[1..7.8]` background planes + `z = 33` foreground bokeh framing silhouettes)
 *    with `parallax` factors so intra-shot camera pans/tracks produce rich 3D multiplane parallax and shallow-DOF blur!
 *
 * 100% Content-Agnostic: driven purely by `biome`, `layout`, `colorScript`, and `cinemachine` parameters.
 */

import * as THREE from "three";
import { compressBackgroundValueAndSat, populateStageSetDressing3D } from "./set-dresser-3d.mjs";

const DEG = Math.PI / 180;
const r1 = (n) => Number(Number(n).toFixed(1));
const r2 = (n) => Number(Number(n).toFixed(2));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ============================================================================
// 1. Three.js 3D Vector Math, Lighting, Aerial Perspective & Polygon Projection
// ============================================================================

function add3(a, b) {
  const v = new THREE.Vector3(a[0], a[1], a[2]).add(new THREE.Vector3(b[0], b[1], b[2]));
  return [v.x, v.y, v.z];
}
function sub3(a, b) {
  const v = new THREE.Vector3(a[0], a[1], a[2]).sub(new THREE.Vector3(b[0], b[1], b[2]));
  return [v.x, v.y, v.z];
}
function cross3(a, b) {
  const v = new THREE.Vector3(a[0], a[1], a[2]).cross(new THREE.Vector3(b[0], b[1], b[2]));
  return [v.x, v.y, v.z];
}
function dot3(a, b) {
  return new THREE.Vector3(a[0], a[1], a[2]).dot(new THREE.Vector3(b[0], b[1], b[2]));
}
function norm3(v) {
  const tv = new THREE.Vector3(v[0], v[1], v[2]);
  if (tv.lengthSq() <= 1e-12) return [0, 1, 0];
  tv.normalize();
  return [tv.x, tv.y, tv.z];
}

function mixRgb(c0, c1, t) {
  const u = clamp(t, 0, 1);
  return [
    Math.round(c0[0] + (c1[0] - c0[0]) * u),
    Math.round(c0[1] + (c1[1] - c0[1]) * u),
    Math.round(c0[2] + (c1[2] - c0[2]) * u),
    Math.round((c0[3] ?? 255) + ((c1[3] ?? 255) - (c0[3] ?? 255)) * u),
  ];
}

function scaleRgb(c, mul, alphaOverride = null) {
  return [
    clamp(Math.round(c[0] * mul), 0, 255),
    clamp(Math.round(c[1] * mul), 0, 255),
    clamp(Math.round(c[2] * mul), 0, 255),
    alphaOverride !== null ? alphaOverride : (c[3] ?? 255),
  ];
}

/**
 * Resolves a shot's Cinemachine 3D Virtual Camera parameters (`angleKey`, `yawDeg`, `pitchDeg`, `fov`, `focalMm`).
 * Quantizes camera angles into clean editorial presets so shared angles deduplicate into cached multiplane symbols!
 */
export function solveCinemachineCameraForShot({
  shotSize = "WS",
  shotType = "coverage",
  cameraRig = "LOCKED",
  cameraAngle = null,
  primaryActor = null,
  secondaryActor = null,
  intensity = 0.55,
  W = 1280,
}) {
  const cx = W * 0.5;
  let yawDeg = 0;
  let pitchDeg = 2.5;
  let focalMm = 32;
  let fov = 920;
  let angleKey = "wide_0";

  if (shotSize === "ENV_PILLOW") {
    yawDeg = 12;
    pitchDeg = -2.0;
    focalMm = 28;
    fov = 890;
    angleKey = "pillow_pos12";
  } else if (shotSize === "POV") {
    const faceLeft = primaryActor ? primaryActor.facing === "left" : false;
    yawDeg = faceLeft ? -26 : 26;
    pitchDeg = 1.0;
    focalMm = 40;
    fov = 1040;
    angleKey = faceLeft ? "pov_neg26" : "pov_pos26";
  } else if (
    shotSize === "ECU_EYES" ||
    shotSize === "ECU_MOUTH" ||
    shotSize === "ECU_HANDS" ||
    shotSize === "ECU_FEET" ||
    shotSize === "DETAIL_HANDS"
  ) {
    const faceLeft = primaryActor ? primaryActor.facing === "left" : false;
    yawDeg = faceLeft ? -16 : 16;
    pitchDeg = shotSize === "ECU_FEET" ? 5.5 : 0.5;
    focalMm = 105;
    fov = 1480;
    angleKey = faceLeft ? `ecu_neg16_${shotSize.toLowerCase()}` : `ecu_pos16_${shotSize.toLowerCase()}`;
  } else if (shotSize === "OTS") {
    // True 3D Over-The-Shoulder: swing 3D camera behind foreground listener toward primary speaker!
    const listenerX = secondaryActor ? secondaryActor.end_pos[0] : (primaryActor && primaryActor.end_pos[0] > cx ? cx - 180 : cx + 180);
    const speakerX = primaryActor ? primaryActor.end_pos[0] : cx;
    const lookRight = speakerX >= listenerX;
    yawDeg = lookRight ? 22 : -22;
    pitchDeg = 2.0;
    focalMm = 50;
    fov = 1120;
    angleKey = lookRight ? "ots_pos22" : "ots_neg22";
  } else if (shotSize === "CU" || shotType === "reaction_cu") {
    const faceLeft = primaryActor ? primaryActor.facing === "left" : false;
    yawDeg = faceLeft ? -14 : 14;
    pitchDeg = intensity >= 0.82 ? -2.5 : 1.5; // Low heroic/menace angle on high drama!
    focalMm = 85;
    fov = 1380;
    angleKey = faceLeft ? (pitchDeg < 0 ? "cu_neg14_low" : "cu_neg14") : (pitchDeg < 0 ? "cu_pos14_low" : "cu_pos14");
  } else if (shotSize === "MCU" || shotSize === "MS") {
    const faceLeft = primaryActor ? primaryActor.facing === "left" : false;
    yawDeg = faceLeft ? -10 : 10;
    pitchDeg = 2.0;
    focalMm = 50;
    fov = 1140;
    angleKey = faceLeft ? "mcu_neg10" : "mcu_pos10";
  } else if (shotSize === "ELS" || cameraRig === "CRANE_UP_FINALE" || cameraRig === "CRANE_DOWN") {
    yawDeg = 0;
    pitchDeg = 4.0;
    focalMm = 24;
    fov = 840;
    angleKey = "els_0";
  } else {
    // WS / TWO_SHOT
    yawDeg = 0;
    pitchDeg = 2.5;
    focalMm = 35;
    fov = 940;
    angleKey = "wide_0";
  }

  // Apply explicit vertical camera angle override (`low_angle` heroic/menace vs `high_angle` vulnerable/isolated)
  const ang = String(cameraAngle || "").toLowerCase();
  if (ang === "low_angle" || ang === "low") {
    pitchDeg = -5.5;
    angleKey = `${angleKey}_low6`;
  } else if (ang === "high_angle" || ang === "high") {
    pitchDeg = 7.5;
    angleKey = `${angleKey}_high8`;
  }

  return {
    angleKey,
    yawDeg,
    pitchDeg,
    focalMm,
    fov,
  };
}

export function projectStage3DWorldPoint(
  p3,
  { W = 1280, H = 720, groundY = 560, cinemachine = null } = {}
) {
  const cam = createStageCamera3D({
    W,
    H,
    groundY,
    yawDeg: cinemachine?.yawDeg ?? 0,
    pitchDeg: cinemachine?.pitchDeg ?? 2.5,
    fov: cinemachine?.fov ?? 940,
  });
  const pt = cam.projectPoint(p3);
  return { x: r2(pt[0]), y: r2(pt[1]), zCam: r2(pt[2]), scale: r2(pt[3]) };
}

function createStageCamera3D({ W, H, groundY, yawDeg = 0, pitchDeg = 2.5, fov = 940 }) {
  const cyYaw = Math.cos(-yawDeg * DEG);
  const syYaw = Math.sin(-yawDeg * DEG);
  const cxPitch = Math.cos(-pitchDeg * DEG);
  const sxPitch = Math.sin(-pitchDeg * DEG);
  const targetY = 125;
  const screenOriginX = W * 0.5;
  const screenGroundY = groundY;

  const toCam = (p) => {
    const x0 = p[0];
    const y0 = p[1] - targetY;
    const z0 = p[2];
    // Yaw around Y
    const x1 = x0 * cyYaw + z0 * syYaw;
    const z1 = -x0 * syYaw + z0 * cyYaw;
    // Pitch around X
    const y2 = y0 * cxPitch - z1 * sxPitch;
    const z2 = y0 * sxPitch + z1 * cxPitch;
    return [x1, y2 + targetY, z2];
  };

  // Clip 3D polygon against near camera plane `zCam <= maxZ` so behind-camera vertices never invert!
  const maxZ = fov - 140;
  const clipNear = (ptsCam) => {
    const out = [];
    const n = ptsCam.length;
    if (n < 3) return out;
    for (let i = 0; i < n; i++) {
      const cur = ptsCam[i];
      const nxt = ptsCam[(i + 1) % n];
      const curIn = cur[2] <= maxZ;
      const nxtIn = nxt[2] <= maxZ;
      if (curIn) out.push(cur);
      if (curIn !== nxtIn) {
        const t = (maxZ - cur[2]) / (nxt[2] - cur[2]);
        out.push([
          cur[0] + (nxt[0] - cur[0]) * t,
          cur[1] + (nxt[1] - cur[1]) * t,
          maxZ,
        ]);
      }
    }
    return out;
  };

  const projectCamPt = (cp) => {
    const s = fov / Math.max(120, fov - cp[2]);
    return [
      screenOriginX + cp[0] * s,
      screenGroundY - cp[1] * s,
      cp[2],
      s,
    ];
  };

  return {
    toCam,
    clipAndProjectPoly(pts3) {
      const camPts = pts3.map(toCam);
      const clipped = clipNear(camPts);
      if (clipped.length < 3) return null;
      const proj = clipped.map(projectCamPt);
      let avgZ = 0;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of proj) {
        avgZ += p[2];
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[1] > maxY) maxY = p[1];
      }
      // Cull polygons completely off-canvas (with generous pan margin)
      if (maxX < -340 || minX > W + 340 || maxY < -280 || minY > H + 280) return null;
      avgZ /= proj.length;
      return { pts2: proj, avgZ };
    },
    projectPoint(p3) {
      const cp = toCam(p3);
      if (cp[2] > maxZ) cp[2] = maxZ;
      return projectCamPt(cp);
    },
  };
}

function ptsToPathD(pts2, closed = true) {
  if (!pts2 || pts2.length === 0) return "";
  let d = `M ${r1(pts2[0][0])},${r1(pts2[0][1])}`;
  for (let i = 1; i < pts2.length; i++) {
    d += ` L ${r1(pts2[i][0])},${r1(pts2[i][1])}`;
  }
  if (closed) d += " Z";
  return d;
}

function smoothRibbonPathD(pts2) {
  if (!pts2 || pts2.length < 3) return ptsToPathD(pts2, true);
  let d = `M ${r1(pts2[0][0])},${r1(pts2[0][1])}`;
  for (let i = 1; i < pts2.length; i++) {
    const prev = pts2[i - 1];
    const cur = pts2[i];
    const mx = (prev[0] + cur[0]) * 0.5;
    const my = (prev[1] + cur[1]) * 0.5;
    d += ` Q ${r1(prev[0])},${r1(prev[1])} ${r1(mx)},${r1(my)}`;
  }
  const last = pts2[pts2.length - 1];
  d += ` L ${r1(last[0])},${r1(last[1])} Z`;
  return d;
}

// ============================================================================
// 2. 3D Architectural & Natural Mesh Builders (Boxes, Gables, Arches, Pines, Columns)
// ============================================================================

function createMeshCollector() {
  const faces = [];
  return {
    faces,
    addPoly(pts3, baseColor, opts = {}) {
      if (!pts3 || pts3.length < 3) return;
      const n = opts.normal || norm3(cross3(sub3(pts3[1], pts3[0]), sub3(pts3[2], pts3[0])));
      faces.push({
        pts3,
        normal: n,
        baseColor,
        strokeColor: opts.strokeColor || null,
        strokeWidth: opts.strokeWidth ?? 1.4,
        unlit: Boolean(opts.unlit),
        emissive: Boolean(opts.emissive),
        blendMode: opts.blendMode || null,
        smooth: Boolean(opts.smooth),
        layerGroup: opts.layerGroup || "auto", // "far" | "mid" | "floor" | "fg" | "auto"
        zBias: opts.zBias || 0,
      });
    },
    addBox(cx, y0, cz, wx, hy, dz, color, opts = {}) {
      const hx = wx * 0.5;
      const hz = dz * 0.5;
      const y1 = y0 + hy;
      const p000 = [cx - hx, y0, cz - hz];
      const p100 = [cx + hx, y0, cz - hz];
      const p101 = [cx + hx, y0, cz + hz];
      const p001 = [cx - hx, y0, cz + hz];
      const p010 = [cx - hx, y1, cz - hz];
      const p110 = [cx + hx, y1, cz - hz];
      const p111 = [cx + hx, y1, cz + hz];
      const p011 = [cx - hx, y1, cz + hz];

      if (!opts.skipFront) this.addPoly([p001, p101, p111, p011], color, { ...opts, normal: [0, 0, 1] });
      if (!opts.skipBack) this.addPoly([p100, p000, p010, p110], color, { ...opts, normal: [0, 0, -1] });
      if (!opts.skipLeft) this.addPoly([p000, p001, p011, p010], color, { ...opts, normal: [-1, 0, 0] });
      if (!opts.skipRight) this.addPoly([p101, p100, p110, p111], color, { ...opts, normal: [1, 0, 0] });
      if (!opts.skipTop) this.addPoly([p011, p111, p110, p010], opts.topColor || color, { ...opts, normal: [0, 1, 0] });
    },
    addGableRoof(cx, yBase, cz, wx, riseH, dz, roofColor, gableWallColor, opts = {}) {
      const hx = wx * 0.5;
      const hz = dz * 0.5;
      const yPeak = yBase + riseH;
      // Front & Back triangular gables
      this.addPoly(
        [[cx - hx, yBase, cz + hz], [cx + hx, yBase, cz + hz], [cx, yPeak, cz + hz]],
        gableWallColor,
        { ...opts, normal: [0, 0, 1] }
      );
      this.addPoly(
        [[cx + hx, yBase, cz - hz], [cx - hx, yBase, cz - hz], [cx, yPeak, cz - hz]],
        gableWallColor,
        { ...opts, normal: [0, 0, -1] }
      );
      // Overhanging Left & Right pitched roof planes
      const ovX = hx + 22;
      const ovZ = hz + 20;
      const ovY = yBase - 10;
      this.addPoly(
        [[cx - ovX, ovY, cz + ovZ], [cx, yPeak + 6, cz + ovZ], [cx, yPeak + 6, cz - ovZ], [cx - ovX, ovY, cz - ovZ]],
        roofColor,
        { ...opts, normal: norm3([-riseH, hx, 0]), strokeWidth: 2.0 }
      );
      this.addPoly(
        [[cx, yPeak + 6, cz + ovZ], [cx + ovX, ovY, cz + ovZ], [cx + ovX, ovY, cz - ovZ], [cx, yPeak + 6, cz - ovZ]],
        roofColor,
        { ...opts, normal: norm3([riseH, hx, 0]), strokeWidth: 2.0 }
      );
    },
    addPineTree3D(x, y0, z, scale, foliageColor, trunkColor, opts = {}) {
      const tw = 15 * scale;
      const th = 84 * scale;
      // Flared organic root base + vertical trunk shaft
      this.addBox(x, y0, z, tw * 1.48, 16 * scale, tw * 1.48, scaleRgb(trunkColor, 0.88), {
        ...opts,
        skipTop: true,
        strokeWidth: 1.1,
      });
      this.addBox(x, y0 + 14 * scale, z, tw, th - 14 * scale, tw, trunkColor, {
        ...opts,
        skipTop: true,
        strokeWidth: 1.1,
      });
      const tiers = [
        { y: y0 + 48 * scale, r: 74 * scale, h: 86 * scale, tint: 0.90 },
        { y: y0 + 98 * scale, r: 60 * scale, h: 80 * scale, tint: 0.97 },
        { y: y0 + 144 * scale, r: 46 * scale, h: 72 * scale, tint: 1.04 },
        { y: y0 + 186 * scale, r: 31 * scale, h: 62 * scale, tint: 1.12 },
      ];
      const segs = 7;
      for (let ti = 0; ti < tiers.length; ti++) {
        const tier = tiers[ti];
        const apex = [x + ((ti % 2) * 2 - 1) * 2.5 * scale, tier.y + tier.h, z];
        const r = tier.r;
        const tierCol = scaleRgb(foliageColor, tier.tint);
        const pts = [];
        for (let i = 0; i < segs; i++) {
          const ang = (i / segs) * Math.PI * 2 + ti * 0.34;
          const droop = (i % 2 === 0 ? -5.5 : 2.5) * scale;
          const radScale = i % 2 === 0 ? 1.04 : 0.90;
          pts.push([
            x + Math.cos(ang) * r * radScale,
            tier.y + droop,
            z + Math.sin(ang) * r * 0.86 * radScale,
          ]);
        }
        // Only emit camera-facing front hemisphere facets + silhouette wings (`z >= z - r * 0.45`) to keep path budget tight & crisp
        for (let i = 0; i < segs; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % segs];
          if (a[2] < z - r * 0.35 && b[2] < z - r * 0.35) continue;
          this.addPoly([a, b, apex], tierCol, { ...opts, strokeWidth: 1.15 });
        }
      }
    },
    addGothicColumn3D(x, y0, z, radius, height, stoneColor, opts = {}) {
      // Base plinth + octagonal shaft + capital
      this.addBox(x, y0, z, radius * 2.7, 22, radius * 2.7, scaleRgb(stoneColor, 0.88), opts);
      this.addBox(x, y0 + 22, z, radius * 1.85, height - 46, radius * 1.85, stoneColor, opts);
      this.addBox(x, y0 + height - 24, z, radius * 2.8, 24, radius * 2.8, scaleRgb(stoneColor, 1.08), opts);
    },
    addArchDoorOrWindow3D(cx, y0, z, w, h, fillCol, frameCol, normal = [0, 0, 1], alongX = true, opts = {}) {
      const hw = w * 0.5;
      const archStart = y0 + h * 0.68;
      const mkPt = (u, y, zOff = 0) =>
        alongX ? [cx + u, y, z + zOff] : [cx + zOff, y, z + u];
      const sgn = alongX ? (normal[2] >= 0 ? 1 : -1) : (normal[0] >= 0 ? 1 : -1);

      const framePts = [
        mkPt(-hw - 8, y0, sgn * 1.5),
        mkPt(hw + 8, y0, sgn * 1.5),
        mkPt(hw + 8, archStart, sgn * 1.5),
        mkPt((hw + 8) * 0.62, y0 + h + 5, sgn * 1.5),
        mkPt(0, y0 + h + 12, sgn * 1.5),
        mkPt(-(hw + 8) * 0.62, y0 + h + 5, sgn * 1.5),
        mkPt(-hw - 8, archStart, sgn * 1.5),
      ];
      const innerPts = [
        mkPt(-hw, y0, sgn * 3.0),
        mkPt(hw, y0, sgn * 3.0),
        mkPt(hw, archStart, sgn * 3.0),
        mkPt(hw * 0.58, y0 + h - 4, sgn * 3.0),
        mkPt(0, y0 + h + 2, sgn * 3.0),
        mkPt(-hw * 0.58, y0 + h - 4, sgn * 3.0),
        mkPt(-hw, archStart, sgn * 3.0),
      ];
      this.addPoly(framePts, frameCol, { ...opts, normal, zBias: 1.5 });
      this.addPoly(innerPts, fillCol, { ...opts, normal, zBias: 3.0 });
    },
  };
}

// ============================================================================
// 3. Content-Agnostic 3D Biome & Architectural World Synthesizers
// ============================================================================

function resolveBiomePalette(biome, layout, colorScript, stageHint = "") {
  const csId = String(colorScript?.id || "").toLowerCase();
  // Architectural venue geometry (`indoor` vs `outdoor`) MUST derive strictly from physical stage traits (`biome/layout/stageHint`),
  // NEVER from emotional lighting `csId` (which only modulates lighting mood inside the chosen biome)!
  const key = `${biome || ""} ${layout || ""} ${stageHint || ""}`.toLowerCase();

  if (/poison_vault|alchemy|dungeon|cellar|vault/.test(key)) {
    return {
      kind: "alchemy_vault",
      skyTop: [12, 18, 24, 255],
      skyBot: [24, 46, 38, 255],
      fogColor: [34, 68, 52, 255],
      floorMain: [36, 38, 46, 255],
      floorAlt: [28, 30, 38, 255],
      wallMain: [48, 50, 62, 255],
      trimDark: [26, 26, 34, 255],
      accentGlow: [92, 238, 134, 215],
      lightDir: norm3([0.15, -0.45, 0.86]), // Upward cauldron under-lighting!
      keyTint: [152, 255, 178, 255],
      bounceTint: [76, 198, 120, 255],
      indoor: true,
    };
  }
  if (/winter_chamber|winter_castle_window|window_room|ebony_window|winter_window/.test(key)) {
    return {
      kind: "winter_chamber",
      skyTop: [24, 38, 68, 255],
      skyBot: [158, 186, 218, 255],
      fogColor: [142, 168, 204, 255],
      floorMain: [74, 68, 86, 255],
      floorAlt: [58, 52, 70, 255],
      wallMain: [96, 92, 114, 255],
      trimDark: [28, 24, 34, 255], // Ebony wood trim!
      accentGlow: [216, 234, 255, 225],
      lightDir: norm3([-0.62, 0.58, 0.52]),
      keyTint: [224, 238, 255, 255],
      bounceTint: [168, 146, 158, 255],
      indoor: true,
    };
  }
  if (/castle_hall|grand_hall|oracle|mirror_chamber|mirror_hall/.test(key)) {
    return {
      kind: "castle_hall",
      skyTop: [18, 16, 38, 255],
      skyBot: [48, 34, 76, 255],
      fogColor: [56, 42, 88, 255],
      floorMain: [56, 48, 76, 255],
      floorAlt: [38, 32, 54, 255],
      wallMain: [74, 62, 98, 255],
      trimDark: [36, 28, 52, 255],
      accentGlow: [126, 234, 228, 210],
      lightDir: norm3([0.52, 0.68, 0.51]),
      keyTint: [214, 196, 255, 255],
      bounceTint: [110, 84, 148, 255],
      indoor: true,
    };
  }
  if (/cottage_clearing|cabin_yard|cottage_door|doorstep|porch|clearing/.test(key) && !/glade|vigil|coffin/.test(key)) {
    const isOminous = /ominous|poison|dark/.test(csId);
    return {
      kind: "cottage_clearing",
      skyTop: isOminous ? [26, 44, 54, 255] : [56, 98, 136, 255],
      skyBot: isOminous ? [74, 104, 102, 255] : [168, 206, 196, 255],
      fogColor: isOminous ? [82, 112, 108, 255] : [156, 194, 184, 255],
      floorMain: isOminous ? [54, 82, 58, 255] : [76, 118, 68, 255],
      floorAlt: isOminous ? [108, 98, 84, 255] : [148, 132, 108, 255], // Stone path!
      wallMain: [216, 196, 166, 255], // Storybook plaster cottage wall!
      trimDark: [88, 56, 36, 255], // Half-timber oak beams!
      roofCol: [146, 54, 44, 255],
      foliage: isOminous ? [34, 62, 52, 255] : [46, 92, 62, 255],
      accentGlow: [255, 204, 106, 240],
      lightDir: norm3([-0.54, 0.68, 0.49]),
      keyTint: isOminous ? [196, 222, 218, 255] : [255, 242, 212, 255],
      bounceTint: [94, 128, 88, 255],
      indoor: false,
    };
  }
  const isNordic = process.env.VF_ART_THEME === "nordic_tapestry";
  if (/cozy_interior|cottage_interior|dwarf_cottage|cabin_interior|study_workshop|dwarf_hearth|cottage_room|hearth_sanctuary/.test(key)) {
    if (isNordic) {
      return {
        kind: "cozy_interior",
        skyTop: [34, 48, 68, 255],
        skyBot: [78, 108, 134, 255],
        fogColor: [118, 138, 152, 255],
        floorMain: [138, 108, 86, 255],   // Pale Nordic oak
        floorAlt: [108, 84, 72, 255],
        wallMain: [224, 214, 196, 255],   // Birch plaster wall
        trimDark: [56, 78, 98, 255],      // Slate-blue timber beams
        accentGlow: [255, 162, 108, 240], // Terracotta hearth firelight
        lightDir: norm3([0.62, 0.42, 0.66]),
        keyTint: [255, 226, 192, 255],
        bounceTint: [108, 142, 162, 255],
        indoor: true,
      };
    }
    return {
      kind: "cozy_interior",
      skyTop: [46, 28, 22, 255],
      skyBot: [98, 58, 38, 255],
      fogColor: [116, 72, 46, 255],
      floorMain: [118, 74, 46, 255],
      floorAlt: [96, 58, 36, 255],
      wallMain: [156, 108, 72, 255],
      trimDark: [72, 44, 26, 255],
      accentGlow: [255, 186, 76, 240],
      lightDir: norm3([0.62, 0.42, 0.66]),
      keyTint: [255, 216, 152, 255],
      bounceTint: [196, 118, 64, 255],
      indoor: true,
    };
  }
  if (/glade_sanctuary|moonlit_glade|coffin_glade|vigil/.test(key)) {
    const isRadiant = /radiant|dawn|golden|joy|wonder/.test(csId);
    if (isNordic) {
      return {
        kind: "glade_sanctuary",
        skyTop: isRadiant ? [34, 72, 112, 255] : [18, 42, 68, 255],
        skyBot: isRadiant ? [168, 226, 206, 255] : [68, 158, 148, 255], // Aurora mint-cyan glow
        fogColor: [156, 212, 206, 255],
        floorMain: [56, 104, 98, 255],
        floorAlt: [188, 206, 218, 255],
        wallMain: [224, 232, 238, 255], // Frost silver birch
        trimDark: [48, 76, 98, 255],
        foliage: [38, 86, 84, 255],
        accentGlow: [152, 248, 214, 225],
        lightDir: norm3([0.18, 0.82, 0.54]),
        keyTint: [216, 246, 242, 255],
        bounceTint: [84, 142, 148, 255],
        indoor: false,
      };
    }
    return {
      kind: "glade_sanctuary",
      skyTop: isRadiant ? [54, 86, 138, 255] : [18, 28, 58, 255],
      skyBot: isRadiant ? [232, 198, 152, 255] : [74, 104, 148, 255],
      fogColor: isRadiant ? [214, 194, 168, 255] : [88, 118, 164, 255],
      floorMain: isRadiant ? [74, 118, 78, 255] : [44, 72, 74, 255],
      floorAlt: isRadiant ? [178, 168, 152, 255] : [118, 134, 154, 255],
      wallMain: [196, 204, 218, 255], // Silver birch trunks!
      trimDark: [56, 68, 88, 255],
      foliage: isRadiant ? [58, 112, 76, 255] : [34, 62, 76, 255],
      accentGlow: isRadiant ? [255, 234, 168, 220] : [196, 226, 255, 210],
      lightDir: norm3([0.18, 0.82, 0.54]),
      keyTint: isRadiant ? [255, 240, 198, 255] : [206, 228, 255, 255],
      bounceTint: isRadiant ? [146, 168, 118, 255] : [78, 108, 138, 255],
      indoor: false,
    };
  }
  if (/mountain_summit|summit|dawn_ridge|hilltop/.test(key)) {
    return {
      kind: "mountain_summit",
      skyTop: [68, 76, 128, 255],
      skyBot: [252, 192, 122, 255],
      fogColor: [238, 186, 146, 255],
      floorMain: [86, 122, 78, 255],
      floorAlt: [212, 196, 178, 255],
      wallMain: [236, 218, 198, 255],
      trimDark: [132, 92, 98, 255],
      roofCol: [188, 78, 92, 255],
      foliage: [64, 108, 74, 255],
      accentGlow: [255, 238, 172, 245],
      lightDir: norm3([0.0, 0.56, -0.82]), // Glorious golden backlight sunrise!
      keyTint: [255, 226, 168, 255],
      bounceTint: [198, 152, 136, 255],
      indoor: false,
    };
  }
  // Default: Deep Ravine / Forest Woods (`bridge_ravine` / `forest_woods`)
  return {
    kind: "bridge_ravine",
    skyTop: [20, 34, 52, 255],
    skyBot: [72, 106, 118, 255],
    fogColor: [84, 118, 128, 255],
    floorMain: [54, 74, 62, 255],
    floorAlt: [94, 98, 108, 255],
    wallMain: [88, 92, 104, 255],
    trimDark: [44, 34, 28, 255],
    foliage: [32, 64, 58, 255],
    accentGlow: [186, 224, 242, 195],
    lightDir: norm3([-0.46, 0.74, 0.48]),
    keyTint: [198, 226, 242, 255],
    bounceTint: [72, 98, 92, 255],
    indoor: false,
  };
}

function build3DWorldGeometry(pal) {
  const m = createMeshCollector();

  if (pal.kind === "cottage_clearing") {
    // 1. Layered 3D Rolling Distant Hills (with smooth Bezier ridge contours!)
    m.addPoly(
      [[-1500, -10, -860], [-720, 230, -860], [-80, 145, -860], [640, 265, -860], [1500, 120, -860], [1500, -10, -860]],
      mixRgb(pal.foliage, pal.fogColor, 0.55),
      { layerGroup: "far", smooth: true, strokeWidth: 0 }
    );
    m.addPoly(
      [[-1400, -10, -560], [-820, 155, -560], [-180, 95, -560], [460, 175, -560], [1400, 85, -560], [1400, -10, -560]],
      mixRgb(pal.foliage, pal.fogColor, 0.28),
      { layerGroup: "far", smooth: true, strokeWidth: 0 }
    );

    // 2. 3D Meadow Ground Plane + Perspective Winding Flagstone Path to Cottage Door
    m.addPoly(
      [[-1450, 0, -580], [1450, 0, -580], [1450, 0, 420], [-1450, 0, 420]],
      pal.floorMain,
      { layerGroup: "floor", normal: [0, 1, 0], strokeWidth: 0 }
    );
    const pathSegs = [
      [[-310, 1.5, -155], [-210, 1.5, -155], [-135, 1.5, -40], [-265, 1.5, -40]],
      [[-265, 1.5, -40], [-135, 1.5, -40], [15, 1.5, 105], [-145, 1.5, 105]],
      [[-145, 1.5, 105], [15, 1.5, 105], [220, 1.5, 285], [20, 1.5, 285]],
    ];
    for (const seg of pathSegs) {
      m.addPoly(seg, pal.floorAlt, { layerGroup: "floor", normal: [0, 1, 0], strokeColor: scaleRgb(pal.floorAlt, 0.72), strokeWidth: 1.4 });
    }

    // 3. True 3D Half-Timbered Storybook Cottage (`X = -305, Z = -285`, `W = 350, H = 220, D = 250`)!
    const cx = -305, cz = -285, cw = 350, ch = 215, cd = 250;
    // Stone foundation plinth
    m.addBox(cx, 0, cz, cw + 14, 24, cd + 14, [112, 106, 104, 255], { skipTop: true });
    // Main plaster cottage body
    m.addBox(cx, 24, cz, cw, ch - 24, cd, pal.wallMain, { skipTop: true, strokeColor: pal.trimDark, strokeWidth: 2.0 });
    // Pitched 3D Gable Roof + Stone Chimney!
    m.addGableRoof(cx, ch, cz, cw, 132, cd, pal.roofCol, pal.wallMain, { strokeColor: pal.trimDark });
    m.addBox(cx - 105, ch + 45, cz - 35, 42, 108, 42, [126, 94, 84, 255], { strokeColor: pal.trimDark });

    // Half-timber vertical & cross oak beams on front (`z = cz + cd/2 + 1.5`) & right side (`x = cx + cw/2 + 1.5`)
    const fz = cz + cd * 0.5;
    for (const bx of [cx - cw * 0.48, cx - 25, cx + cw * 0.48]) {
      m.addPoly(
        [[bx - 7, 24, fz + 1.5], [bx + 7, 24, fz + 1.5], [bx + 7, ch, fz + 1.5], [bx - 7, ch, fz + 1.5]],
        pal.trimDark,
        { normal: [0, 0, 1], zBias: 1.5, strokeWidth: 0 }
      );
    }
    m.addPoly(
      [[cx - cw * 0.5, ch - 8, fz + 1.8], [cx + cw * 0.5, ch - 8, fz + 1.8], [cx + cw * 0.5, ch + 6, fz + 1.8], [cx - cw * 0.5, ch + 6, fz + 1.8]],
      pal.trimDark,
      { normal: [0, 0, 1], zBias: 1.8, strokeWidth: 0 }
    );

    // 3D Stone Doorstep + Arched Oak Plank Door + Glowing Paned Casement Window (front & side!)
    m.addBox(cx - 82, 0, fz + 16, 102, 16, 32, [132, 126, 122, 255]);
    m.addArchDoorOrWindow3D(cx - 82, 16, fz, 76, 138, [96, 56, 34, 255], pal.trimDark, [0, 0, 1], true);
    m.addArchDoorOrWindow3D(cx + 68, 76, fz, 84, 82, pal.accentGlow, pal.trimDark, [0, 0, 1], true, { emissive: true });
    // Window cross mullions + wooden flower box
    m.addPoly([[cx + 65, 76, fz + 4], [cx + 71, 76, fz + 4], [cx + 71, 160, fz + 4], [cx + 65, 160, fz + 4]], pal.trimDark, { normal: [0, 0, 1], zBias: 4, strokeWidth: 0 });
    m.addPoly([[cx + 26, 114, fz + 4], [cx + 110, 114, fz + 4], [cx + 110, 120, fz + 4], [cx + 26, 120, fz + 4]], pal.trimDark, { normal: [0, 0, 1], zBias: 4, strokeWidth: 0 });
    m.addBox(cx + 68, 62, fz + 10, 96, 14, 18, pal.trimDark);
    // Side wall glowing window (visible when camera orbits to OTS!)
    m.addArchDoorOrWindow3D(cx + cw * 0.5, 82, cz - 10, 74, 78, pal.accentGlow, pal.trimDark, [1, 0, 0], false, { emissive: true });

    // 4. 3D Wooden Split-Rail Fence + Surrounding 3D Pine Trees at Multiple Z Depths + Foreground Framing Tree!
    for (const fx of [40, 145, 250, 355]) {
      m.addBox(fx, 0, -205, 11, 56, 11, pal.trimDark);
    }
    m.addBox(198, 36, -205, 330, 8, 6, scaleRgb(pal.trimDark, 1.15));
    m.addBox(198, 18, -205, 330, 8, 6, scaleRgb(pal.trimDark, 1.15));

    m.addPineTree3D(-565, 0, -340, 1.35, pal.foliage, pal.trimDark);
    m.addPineTree3D(135, 0, -380, 1.25, pal.foliage, pal.trimDark);
    m.addPineTree3D(330, 0, -275, 1.42, pal.foliage, pal.trimDark);
    m.addPineTree3D(510, 0, -195, 1.55, pal.foliage, pal.trimDark);
    // Out-of-focus foreground framing bough (triggers natural shallow-DOF bokeh on OTS/CU!)
    m.addPineTree3D(585, -30, 185, 1.45, scaleRgb(pal.foliage, 0.65), scaleRgb(pal.trimDark, 0.65), { layerGroup: "fg" });
  } else if (pal.kind === "cozy_interior") {
    // 1. 3D Timber Cottage Room Envelope (Perspective plank floor, left/back/right timber walls, ceiling rafters!)
    const rx = 560, rzBack = -290, rzFront = 290, rh = 380;
    m.addPoly([[-rx, 0, rzBack], [rx, 0, rzBack], [rx, 0, rzFront], [-rx, 0, rzFront]], pal.floorMain, { layerGroup: "floor", normal: [0, 1, 0], strokeWidth: 0 });
    // Perspective wooden floorboard planks!
    for (let px = -480; px <= 480; px += 96) {
      m.addPoly(
        [[px - 2, 1, rzBack], [px + 2, 1, rzBack], [px + 2, 1, rzFront], [px - 2, 1, rzFront]],
        pal.trimDark,
        { layerGroup: "floor", normal: [0, 1, 0], strokeWidth: 0 }
      );
    }
    // Back, Left & Right 3D Walls
    m.addPoly([[-rx, 0, rzBack], [rx, 0, rzBack], [rx, rh, rzBack], [-rx, rh, rzBack]], pal.wallMain, { normal: [0, 0, 1], strokeColor: pal.trimDark, strokeWidth: 2.0 });
    m.addPoly([[-rx, 0, rzFront], [-rx, 0, rzBack], [-rx, rh, rzBack], [-rx, rh, rzFront]], scaleRgb(pal.wallMain, 0.92), { normal: [1, 0, 0], strokeColor: pal.trimDark, strokeWidth: 2.0 });
    m.addPoly([[rx, 0, rzBack], [rx, 0, rzFront], [rx, rh, rzFront], [rx, rh, rzBack]], scaleRgb(pal.wallMain, 0.90), { normal: [-1, 0, 0], strokeColor: pal.trimDark, strokeWidth: 2.0 });
    // Timber Wainscoting & Exposed 3D Ceiling Rafters
    m.addPoly([[-rx, 0, rzBack + 2], [rx, 0, rzBack + 2], [rx, 82, rzBack + 2], [-rx, 82, rzBack + 2]], pal.floorAlt, { normal: [0, 0, 1], strokeColor: pal.trimDark });
    for (let bz = -240; bz <= 120; bz += 120) {
      m.addBox(0, rh - 24, bz, rx * 2, 22, 20, pal.trimDark, { skipTop: true });
    }
    // 2. 3D Stone Hearth Fireplace mounted on Right Side Wall (`X = rx - 46 = 514, Z = -105`, facing `-X` into room, 100% clear of all 8 actors!)
    m.addBox(rx - 44, 0, -105, 86, 175, 186, [118, 108, 104, 255], { strokeColor: pal.trimDark });
    m.addBox(rx - 38, 175, -105, 72, 195, 124, [104, 96, 92, 255], { strokeColor: pal.trimDark });
    m.addBox(rx - 48, 168, -105, 98, 16, 208, pal.trimDark); // Oak mantel shelf!
    m.addArchDoorOrWindow3D(rx - 88, 12, -105, 108, 112, [42, 20, 14, 255], [76, 68, 66, 255], [-1, 0, 0], false);
    m.addArchDoorOrWindow3D(rx - 86, 14, -105, 76, 68, pal.accentGlow, [238, 102, 34, 255], [-1, 0, 0], false, { emissive: true });
    // 3. Starry Night Casement Window on Back-Left + Arched Cottage Door on Left Wall + High Wall Dish Shelf (zero floor leg collisions!)
    m.addArchDoorOrWindow3D(-220, 126, rzBack, 126, 122, [34, 54, 88, 255], pal.trimDark, [0, 0, 1], true, { emissive: true });
    m.addArchDoorOrWindow3D(-rx, 0, -60, 108, 212, [88, 52, 32, 255], pal.trimDark, [1, 0, 0], false);
    m.addBox(125, 178, rzBack + 18, 250, 12, 32, pal.trimDark);
    m.addBox(125, 224, rzBack + 18, 250, 12, 32, pal.trimDark);
  } else if (pal.kind === "winter_chamber") {
    const rx = 560, rzBack = -280, rzFront = 260, rh = 420;
    // Checkered palace stone floor
    m.addPoly([[-rx, 0, rzBack], [rx, 0, rzBack], [rx, 0, rzFront], [-rx, 0, rzFront]], pal.floorMain, { layerGroup: "floor", normal: [0, 1, 0], strokeWidth: 0 });
    for (let ix = -4; ix < 4; ix++) {
      for (let iz = -2; iz < 2; iz++) {
        if ((ix + iz) % 2 === 0) {
          m.addPoly(
            [[ix * 130, 1, iz * 120 - 20], [(ix + 1) * 130, 1, iz * 120 - 20], [(ix + 1) * 130, 1, (iz + 1) * 120 - 20], [ix * 130, 1, (iz + 1) * 120 - 20]],
            pal.floorAlt,
            { layerGroup: "floor", normal: [0, 1, 0], strokeWidth: 0 }
          );
        }
      }
    }
    // Stone Palace Walls + Deep-Set Ebony Gothic Window overlooking Snowy Pines!
    m.addPoly([[-rx, 0, rzBack], [rx, 0, rzBack], [rx, rh, rzBack], [-rx, rh, rzBack]], pal.wallMain, { normal: [0, 0, 1], strokeColor: pal.trimDark, strokeWidth: 2.0 });
    m.addPoly([[-rx, 0, rzFront], [-rx, 0, rzBack], [-rx, rh, rzBack], [-rx, rh, rzFront]], scaleRgb(pal.wallMain, 0.90), { normal: [1, 0, 0], strokeColor: pal.trimDark, strokeWidth: 2.0 });
    m.addPoly([[rx, 0, rzBack], [rx, 0, rzFront], [rx, rh, rzFront], [rx, rh, rzBack]], scaleRgb(pal.wallMain, 0.86), { normal: [-1, 0, 0], strokeColor: pal.trimDark, strokeWidth: 2.0 });
    // Grand Ebony Casement Window (`X = -195, Y = 72..325`) with snowy exterior vista & ebony mullions!
    m.addBox(-195, 56, rzBack + 22, 236, 18, 46, pal.trimDark); // Deep ebony snow-sill!
    m.addBox(-195, 74, rzBack + 20, 210, 10, 34, [242, 248, 255, 255]); // Snow drift on windowsill!
    m.addArchDoorOrWindow3D(-195, 74, rzBack, 198, 236, [154, 188, 226, 255], pal.trimDark, [0, 0, 1], true, { emissive: true });
    // Ebony cross mullions
    m.addPoly([[-199, 74, rzBack + 5], [-191, 74, rzBack + 5], [-191, 308, rzBack + 5], [-199, 308, rzBack + 5]], pal.trimDark, { normal: [0, 0, 1], zBias: 5, strokeWidth: 0 });
    m.addPoly([[-294, 186, rzBack + 5], [-96, 186, rzBack + 5], [-96, 194, rzBack + 5], [-294, 194, rzBack + 5]], pal.trimDark, { normal: [0, 0, 1], zBias: 5, strokeWidth: 0 });
    // Royal Cobalt Velvet Curtains flanking the Ebony Window + Gothic Columns
    m.addBox(-325, 0, rzBack + 18, 44, 345, 26, [44, 62, 112, 255], { strokeColor: pal.trimDark });
    m.addBox(-65, 0, rzBack + 18, 44, 345, 26, [44, 62, 112, 255], { strokeColor: pal.trimDark });
    m.addGothicColumn3D(180, 0, rzBack + 26, 22, rh, scaleRgb(pal.wallMain, 1.06));
    m.addGothicColumn3D(420, 0, rzBack + 26, 22, rh, scaleRgb(pal.wallMain, 1.06));
  } else if (pal.kind === "castle_hall") {
    const rx = 640, rzBack = -540, rzFront = 300, rh = 460;
    // Polished Dark Obsidian-Violet Marble Floor + Crimson Royal Runner Carpet
    m.addPoly([[-rx, 0, rzBack], [rx, 0, rzBack], [rx, 0, rzFront], [-rx, 0, rzFront]], pal.floorMain, { layerGroup: "floor", normal: [0, 1, 0], strokeWidth: 0 });
    m.addPoly([[-145, 1.5, rzBack], [145, 1.5, rzBack], [185, 1.5, rzFront], [-185, 1.5, rzFront]], [96, 28, 56, 255], { layerGroup: "floor", normal: [0, 1, 0], strokeColor: [188, 148, 76, 220], strokeWidth: 1.8 });
    // Back Cathedral Wall + Raised Oracle Pedestal Dais on Right (`X = 245`)
    m.addPoly([[-rx, 0, rzBack], [rx, 0, rzBack], [rx, rh, rzBack], [-rx, rh, rzBack]], pal.wallMain, { normal: [0, 0, 1], strokeColor: pal.trimDark });
    m.addBox(245, 0, -110, 210, 18, 165, scaleRgb(pal.wallMain, 1.12), { strokeColor: pal.trimDark });
    m.addBox(245, 18, -110, 160, 16, 125, scaleRgb(pal.wallMain, 1.22), { strokeColor: pal.trimDark });
    // Receding Perspective Colonnade of 3D Gothic Pillars & Stained Lancet Windows!
    for (const pz of [-440, -240, -40]) {
      m.addGothicColumn3D(-420, 0, pz, 26, rh - 20, scaleRgb(pal.wallMain, 1.12), { strokeColor: pal.trimDark });
      m.addGothicColumn3D(445, 0, pz, 26, rh - 20, scaleRgb(pal.wallMain, 1.12), { strokeColor: pal.trimDark });
    }
    for (const wx of [-240, 0, 240]) {
      m.addArchDoorOrWindow3D(wx, 125, rzBack, 92, 235, pal.accentGlow, pal.trimDark, [0, 0, 1], true, { emissive: true });
    }
    // Foreground out-of-focus column edge for cinematic OTS parallax!
    m.addGothicColumn3D(-560, 0, 195, 30, rh, scaleRgb(pal.wallMain, 0.58), { layerGroup: "fg" });
  } else if (pal.kind === "alchemy_vault") {
    const rx = 560, rzBack = -340, rzFront = 260, rh = 390;
    m.addPoly([[-rx, 0, rzBack], [rx, 0, rzBack], [rx, 0, rzFront], [-rx, 0, rzFront]], pal.floorMain, { layerGroup: "floor", normal: [0, 1, 0], strokeWidth: 0 });
    m.addPoly([[-rx, 0, rzBack], [rx, 0, rzBack], [rx, rh, rzBack], [-rx, rh, rzBack]], pal.wallMain, { normal: [0, 0, 1], strokeColor: pal.trimDark });
    m.addPoly([[-rx, 0, rzFront], [-rx, 0, rzBack], [-rx, rh, rzBack], [-rx, rh, rzFront]], scaleRgb(pal.wallMain, 0.88), { normal: [1, 0, 0], strokeColor: pal.trimDark });
    m.addPoly([[rx, 0, rzBack], [rx, 0, rzFront], [rx, rh, rzFront], [rx, rh, rzBack]], scaleRgb(pal.wallMain, 0.88), { normal: [-1, 0, 0], strokeColor: pal.trimDark });
    // Descending 3D Stone Dungeon Steps on Left + Alchemy Shelves on Right + Glowing Emerald Cauldron Pit
    for (let st = 0; st < 5; st++) {
      m.addBox(-360 + st * 34, 0, -240, 44, (5 - st) * 26, 110, scaleRgb(pal.wallMain, 1.08), { strokeColor: pal.trimDark });
    }
    m.addBox(310, 0, -235, 190, 220, 56, [64, 46, 36, 255], { strokeColor: pal.trimDark });
    // Glowing cauldron hearth behind/beside actor (`X = 155, Z = -135`)
    m.addBox(155, 0, -135, 108, 58, 108, [34, 38, 44, 255], { strokeColor: pal.trimDark });
    m.addPoly([[108, 59, -182], [202, 59, -182], [202, 59, -88], [108, 59, -88]], pal.accentGlow, { normal: [0, 1, 0], emissive: true });
    m.addGothicColumn3D(-220, 0, -160, 26, rh, pal.wallMain);
    m.addGothicColumn3D(520, 0, 175, 28, rh, scaleRgb(pal.wallMain, 0.55), { layerGroup: "fg" });
  } else if (pal.kind === "mountain_summit") {
    // 1. Sea of Layered Distant Mountain Peaks & Golden Cloud Deck!
    m.addPoly(
      [[-1700, -40, -1050], [-1050, 310, -1050], [-420, 175, -1050], [220, 360, -1050], [880, 210, -1050], [1700, 330, -1050], [1700, -40, -1050]],
      mixRgb([118, 96, 146, 255], pal.fogColor, 0.52),
      { layerGroup: "far", smooth: true, strokeWidth: 0 }
    );
    m.addPoly(
      [[-1550, -40, -680], [-820, 195, -680], [-160, 120, -680], [490, 245, -680], [1200, 145, -680], [1550, -40, -680]],
      mixRgb([146, 106, 134, 255], pal.fogColor, 0.28),
      { layerGroup: "far", smooth: true, strokeWidth: 0 }
    );
    // 2. 3D Multi-Spire Fairytale Dawn Castle nestled firmly on Distant Ridge (`X = 365, Z = -580`)!
    const kx = 365, kz = -580;
    m.addBox(kx, 42, kz, 210, 165, 140, pal.wallMain, { layerGroup: "far", strokeColor: pal.trimDark });
    m.addGableRoof(kx, 207, kz, 120, 95, 110, pal.roofCol, pal.wallMain, { layerGroup: "far" });
    m.addBox(kx - 82, 42, kz + 20, 52, 215, 52, pal.wallMain, { layerGroup: "far", strokeColor: pal.trimDark });
    m.addGableRoof(kx - 82, 257, kz + 20, 58, 78, 58, pal.roofCol, pal.wallMain, { layerGroup: "far" });
    m.addBox(kx + 84, 42, kz + 15, 48, 195, 48, pal.wallMain, { layerGroup: "far", strokeColor: pal.trimDark });
    m.addGableRoof(kx + 84, 237, kz + 15, 54, 72, 54, pal.roofCol, pal.wallMain, { layerGroup: "far" });

    // 3. Foreground 3D Alpine Summit Terrace + Carved Stone Balustrade Pillars!
    m.addPoly([[-1450, 0, -340], [1450, 0, -340], [1450, 0, 420], [-1450, 0, 420]], pal.floorMain, { layerGroup: "floor", normal: [0, 1, 0], strokeWidth: 0 });
    m.addPoly([[-460, 1.5, -240], [460, 1.5, -240], [560, 1.5, 310], [-560, 1.5, 310]], pal.floorAlt, { layerGroup: "floor", normal: [0, 1, 0], strokeColor: scaleRgb(pal.floorAlt, 0.78) });
    for (const bx of [-420, -240, -60, 120, 300, 480]) {
      m.addBox(bx, 0, -245, 24, 54, 24, pal.wallMain, { strokeColor: pal.trimDark });
    }
    m.addBox(30, 50, -245, 940, 10, 28, pal.wallMain, { strokeColor: pal.trimDark });
  } else if (pal.kind === "glade_sanctuary") {
    // Moonlit / Radiant Forest Cathedral Glade
    m.addPoly(
      [[-1500, -10, -840], [-760, 210, -840], [0, 135, -840], [780, 225, -840], [1500, 95, -840], [1500, -10, -840]],
      mixRgb(pal.foliage, pal.fogColor, 0.55),
      { layerGroup: "far", smooth: true, strokeWidth: 0 }
    );
    m.addPoly([[-1450, 0, -560], [1450, 0, -560], [1450, 0, 420], [-1450, 0, 420]], pal.floorMain, { layerGroup: "floor", normal: [0, 1, 0], strokeWidth: 0 });
    // Circular 3D Stone Sanctuary Dais under the Crystal Bier (`center`)
    m.addBox(0, 0, -30, 420, 12, 220, pal.floorAlt, { layerGroup: "floor", strokeColor: pal.trimDark });
    // Cathedral Ring of Silver Birch & Ancient Pines in 3D Semicircle!
    for (const [tx, tz, sc] of [[-490, -230, 1.48], [-310, -360, 1.35], [-110, -430, 1.25], [140, -420, 1.28], [340, -345, 1.38], [510, -215, 1.50]]) {
      m.addPineTree3D(tx, 0, tz, sc, pal.foliage, pal.wallMain);
    }
    m.addPineTree3D(-595, -30, 185, 1.40, scaleRgb(pal.foliage, 0.62), scaleRgb(pal.wallMain, 0.65), { layerGroup: "fg" });
    m.addPineTree3D(595, -30, 185, 1.40, scaleRgb(pal.foliage, 0.62), scaleRgb(pal.wallMain, 0.65), { layerGroup: "fg" });
  } else {
    // `bridge_ravine` / Deep Dark Forest Ravine
    m.addPoly(
      [[-1500, -20, -860], [-880, 260, -860], [-210, 130, -860], [520, 290, -860], [1500, 160, -860], [1500, -20, -860]],
      mixRgb(pal.foliage, pal.fogColor, 0.58),
      { layerGroup: "far", smooth: true, strokeWidth: 0 }
    );
    m.addPoly([[-1450, 0, -480], [1450, 0, -480], [1450, 0, 420], [-1450, 0, 420]], pal.floorMain, { layerGroup: "floor", normal: [0, 1, 0], strokeWidth: 0 });
    // 3D Stone Arch Ravine Bridge & Parapet Wall behind actors (`Z = -195`)
    m.addBox(0, 0, -195, 920, 44, 34, pal.wallMain, { strokeColor: pal.trimDark });
    for (const px of [-360, -180, 0, 180, 360]) {
      m.addBox(px, 44, -195, 28, 18, 40, scaleRgb(pal.wallMain, 1.12), { strokeColor: pal.trimDark });
    }
    for (const [tx, tz, sc] of [[-520, -250, 1.55], [-265, -370, 1.40], [235, -350, 1.38], [495, -240, 1.52]]) {
      m.addPineTree3D(tx, 0, tz, sc, pal.foliage, pal.trimDark);
    }
    m.addPineTree3D(-585, -25, 190, 1.48, scaleRgb(pal.foliage, 0.58), scaleRgb(pal.trimDark, 0.58), { layerGroup: "fg" });
  }

  // VF-SetDresser: Architectural surface materiality (planks/stone courses/beams/window tracery) +
  // studio set-dressing prop clusters (rugs, shelves, tapestries, barrels, boulders, ferns) outside actor corridor!
  populateStageSetDressing3D(m, pal);

  return m.faces;
}

// ============================================================================
// 4. Compile 3D World + Atmospheric God-Rays + Storybook Paper Wash -> `.vf` Multiplane Layers
// ============================================================================

export function buildProjectedStage3DLayers({
  stageId,
  biome,
  layout,
  stageHint = "",
  colorScript,
  cinemachine,
  W = 1280,
  H = 720,
  groundY = 560,
}) {
  const pal = resolveBiomePalette(biome, layout, colorScript, `${stageId} ${stageHint}`);
  const cam = createStageCamera3D({
    W,
    H,
    groundY,
    yawDeg: cinemachine?.yawDeg ?? 0,
    pitchDeg: cinemachine?.pitchDeg ?? 2.5,
    fov: cinemachine?.fov ?? 940,
  });

  const faces = build3DWorldGeometry(pal);
  const layers = [];
  let seq = 0;

  // 1. Wide Sky / Vault Backdrop Gradient (unified `parallax: 0.50` with far mountains so they merge into 1 symbol!)
  const padX = 340, padY = 240;
  layers.push({
    id: `${stageId}_sky3d`,
    parallax: 0.50,
    vector_shape: {
      d: `M ${-padX},${-padY} L ${W + padX},${-padY} L ${W + padX},${H + padY} L ${-padX},${H + padY} Z`,
      fill: {
        kind: "linear_gradient",
        start: [W * 0.5, -60],
        end: [W * 0.5, groundY + 40],
        color_start: pal.skyTop,
        color_end: pal.skyBot,
      },
    },
    transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 1.0 },
  });

  // Optional Celestial Disc (Moon in `glade_sanctuary`/`bridge_ravine`, Rising Golden Sun in `mountain_summit`)
  if (!pal.indoor && (pal.kind === "mountain_summit" || pal.kind === "glade_sanctuary")) {
    const sun3 = pal.kind === "mountain_summit" ? [45, 360, -920] : [-220, 620, -880];
    const ps = cam.projectPoint(sun3);
    const r = pal.kind === "mountain_summit" ? 118 : 54;
    const k = r1(r * 0.5523);
    const cx = r1(ps[0]), cy = r1(ps[1]);
    layers.push({
      id: `${stageId}_celestial3d`,
      parallax: 0.50,
      blend_mode: "screen",
      vector_shape: {
        d: `M ${cx},${r1(ps[1] - r)} C ${r1(ps[0] + Number(k))},${r1(ps[1] - r)} ${r1(ps[0] + r)},${r1(ps[1] - Number(k))} ${r1(ps[0] + r)},${cy} C ${r1(ps[0] + r)},${r1(ps[1] + Number(k))} ${r1(ps[0] + Number(k))},${r1(ps[1] + r)} ${cx},${r1(ps[1] + r)} C ${r1(ps[0] - Number(k))},${r1(ps[1] + r)} ${r1(ps[0] - r)},${r1(ps[1] + Number(k))} ${r1(ps[0] - r)},${cy} C ${r1(ps[0] - r)},${r1(ps[1] - Number(k))} ${r1(ps[0] - Number(k))},${r1(ps[1] - r)} ${cx},${r1(ps[1] - r)} Z`,
        fill: {
          kind: "radial_gradient",
          center: [ps[0], ps[1]],
          radius: r * 1.35,
          color_inner: pal.accentGlow,
          color_outer: [pal.accentGlow[0], pal.accentGlow[1], pal.accentGlow[2], 0],
        },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 0.92, z: 1.4 },
    });
  }

  // 2. Project, Lit-Shade (Klaus Key + Bounce + Aerial Fog!) & Depth-Sort All 3D Polygons!
  const projected = [];
  for (const f of faces) {
    const res = cam.clipAndProjectPoly(f.pts3);
    if (!res) continue;

    let finalColor = f.baseColor;
    if (!f.unlit && !f.emissive) {
      const ndotl = dot3(f.normal, pal.lightDir);
      const keyAmt = clamp((ndotl + 0.35) / 1.35, 0, 1);
      const bounceAmt = clamp(-f.normal[1] * 0.3 + 0.25, 0, 0.45);
      // Mix shaded base -> lit key-tinted surface + bounce tint
      const shaded = scaleRgb(f.baseColor, 0.64 + keyAmt * 0.44);
      const keyTinted = mixRgb(shaded, pal.keyTint, keyAmt * 0.16);
      const bounced = mixRgb(keyTinted, pal.bounceTint, (1 - keyAmt) * bounceAmt * 0.22);
      // Distance-based Aerial Perspective haze (`zCam < -260` fades gently into atmosphere!)
      const distDepth = Math.max(0, -res.avgZ - 240);
      const fogAmt = pal.indoor
        ? clamp(distDepth / 1150, 0, 0.34)
        : clamp(distDepth / 980, 0, 0.62);
      const atmospheric = mixRgb(bounced, pal.fogColor, fogAmt);
      // Production-Design 70-20-10 Value & Saturation Hierarchy: keep backgrounds slightly desaturated
      // so high-chroma HeroRig v2 characters & story props pop cleanly off the set!
      finalColor = compressBackgroundValueAndSat(atmospheric, {
        indoor: pal.indoor,
        layerGroup: f.layerGroup,
        emissive: f.emissive,
      });
    }

    projected.push({
      ...f,
      pts2: res.pts2,
      sortZ: res.avgZ + (f.zBias || 0),
      finalColor,
      seq: seq++,
    });
  }

  projected.sort((a, b) => a.sortZ - b.sortZ || a.seq - b.seq);

  // Map 3D camera depth into strictly 3 `.vf` multiplane bands (`far: 0.50`, `mid+floor: 0.86`, `fg: 1.28`)
  for (let i = 0; i < projected.length; i++) {
    const pf = projected[i];
    let vfZ = 4.5;
    let parallax = 0.86;
    if (pf.layerGroup === "fg") {
      vfZ = r2(32.5 + i * 0.01);
      parallax = 1.28;
    } else if (pf.layerGroup === "far") {
      vfZ = r2(2.0 + i * 0.004);
      parallax = 0.50;
    } else if (pf.layerGroup === "floor") {
      vfZ = r2(3.2 + i * 0.004);
      parallax = 0.86;
    } else {
      vfZ = r2(4.4 + i * 0.005);
      parallax = 0.86;
    }

    const d = pf.smooth ? smoothRibbonPathD(pf.pts2) : ptsToPathD(pf.pts2, true);
    const strokeSpec =
      pf.strokeWidth > 0 && !pf.emissive
        ? {
            color: pf.strokeColor || scaleRgb(pf.finalColor, 0.56, 215),
            width: pf.layerGroup === "fg" ? 2.4 : pf.strokeWidth,
            ink: false,
          }
        : undefined;

    layers.push({
      id: `${stageId}_f3d_${i}`,
      parallax,
      ...(pf.blendMode ? { blend_mode: pf.blendMode } : {}),
      vector_shape: {
        d,
        fill: { kind: "solid", color: pf.finalColor },
        ...(strokeSpec ? { stroke: strokeSpec } : {}),
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: pf.layerGroup === "fg" ? 0.88 : 1, z: vfZ },
    });
  }

  // 3. Atmospheric Ground Mist / Depth Horizon Wash + Volumetric Light Shafts (unified `parallax: 0.86` -> merges into mid symbol!)
  const horizonPt = cam.projectPoint([0, 35, -360]);
  layers.push({
    id: `${stageId}_aerial_haze`,
    parallax: 0.86,
    blend_mode: "screen",
    vector_shape: {
      d: `M ${-padX},${r1(horizonPt[1] - 130)} L ${W + padX},${r1(horizonPt[1] - 130)} L ${W + padX},${r1(groundY + 50)} L ${-padX},${r1(groundY + 50)} Z`,
      fill: {
        kind: "linear_gradient",
        start: [W * 0.5, horizonPt[1] - 120],
        end: [W * 0.5, groundY + 40],
        color_start: [pal.fogColor[0], pal.fogColor[1], pal.fogColor[2], 0],
        color_end: [pal.fogColor[0], pal.fogColor[1], pal.fogColor[2], pal.indoor ? 38 : 64],
      },
    },
    transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 7.4 },
  });

  // 3D-Projected Volumetric God-Ray / Window Shaft!
  const beamSrc3 = pal.kind === "winter_chamber"
    ? [-195, 290, -260]
    : pal.kind === "cozy_interior"
      ? [470, 95, -105]
      : pal.kind === "alchemy_vault"
        ? [155, 65, -135]
        : [pal.lightDir[0] * -320, 820, -220];
  const beamDst3 = pal.kind === "alchemy_vault"
    ? [155, 340, -60]
    : pal.kind === "cozy_interior"
      ? [180, 0, -40]
      : [beamSrc3[0] - pal.lightDir[0] * 260, 0, 40];
  const bTopL = cam.projectPoint(add3(beamSrc3, [-55, 0, 0]));
  const bTopR = cam.projectPoint(add3(beamSrc3, [55, 0, 0]));
  const bBotR = cam.projectPoint(add3(beamDst3, [165, 0, 0]));
  const bBotL = cam.projectPoint(add3(beamDst3, [-165, 0, 0]));
  layers.push({
    id: `${stageId}_godray3d`,
    parallax: 0.86,
    blend_mode: "screen",
    vector_shape: {
      d: ptsToPathD([bTopL, bTopR, bBotR, bBotL], true),
      fill: {
        kind: "linear_gradient",
        start: [(bTopL[0] + bTopR[0]) * 0.5, (bTopL[1] + bTopR[1]) * 0.5],
        end: [(bBotL[0] + bBotR[0]) * 0.5, (bBotL[1] + bBotR[1]) * 0.5],
        color_start: [pal.accentGlow[0], pal.accentGlow[1], pal.accentGlow[2], pal.indoor ? 68 : 48],
        color_end: [pal.accentGlow[0], pal.accentGlow[1], pal.accentGlow[2], 0],
      },
    },
    transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 7.7 },
  });

  // 4. Subtle Storybook Warm/Cool Paper Vignette Wash on Floor Foreground (`z = 7.85`, `parallax: 0.86`)
  layers.push({
    id: `${stageId}_floor_vignette`,
    parallax: 0.86,
    vector_shape: {
      d: `M ${-padX},${r1(groundY + 18)} L ${W + padX},${r1(groundY + 18)} L ${W + padX},${H + padY} L ${-padX},${H + padY} Z`,
      fill: {
        kind: "linear_gradient",
        start: [W * 0.5, groundY + 18],
        end: [W * 0.5, H + 40],
        color_start: [0, 0, 0, 0],
        color_end: [8, 10, 20, 105],
      },
    },
    transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 7.85 },
  });

  return layers;
}
