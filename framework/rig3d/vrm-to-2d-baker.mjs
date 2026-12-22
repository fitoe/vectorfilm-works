/**
 * VF-Rig3D: Compile-Time VRM 3D -> Pure-2D Vector Cel Baker
 * (`framework/rig3d/vrm-to-2d-baker.mjs`)
 *
 * Implements the pure-2D target pipeline:
 *   Real `.vrm` 3D Character (54 humanoid + finger bones, 18 expressions, 57 SpringBone hair joints)
 *     -> CPU `SkinnedMesh.applyBoneTransform` true vertex skinning in Three.js
 *     -> 3D Perspective Camera + Backface Culling + True Painter's Depth Ordering
 *     -> Depth-Band Co-Color Grouping + Google Skia `pathkit-wasm` Boolean Union (eliminates triangle seams)
 *     -> Catmull-Rom -> Cubic Bézier Contour Smoothing (eliminates polygon faceting)
 *     -> 12fps ("on twos") Pose-Deduplicated Pure-2D `VectorSymbol` for `.vf` playback (ZERO WebGL!)
 */
import * as THREE from "three";
import { getSkiaPathKit } from "../assets/skia-boolean-csg.mjs";
import {
  applyPoseAndExpressionsToVrm,
  loadVrmCharacter,
} from "./vrm-character-engine.mjs";
import { resolveCharacterStylePreset } from "./character-style-presets.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));

/**
 * Converts piecewise-linear closed polygon subpaths (`M x y L x y ... Z`) from Skia PathOps
 * into smooth C1 Catmull-Rom -> Cubic Bézier (`M ... C ... Z`) contours so 3D mesh facets
 * render like organic hand-drawn 2D cel animation!
 */
export function smoothLinearSubpathsToCubicBezier(svgD, tension = 0.25) {
  const subpaths = String(svgD || "")
    .split(/(?=M\s*[-+\d.])/i)
    .map((s) => s.trim())
    .filter(Boolean);
  if (subpaths.length === 0) return "";

  const outParts = [];
  for (const sp of subpaths) {
    // If Skia already emitted curves and few lines, preserve or extract anchor points
    const tokens = sp.match(/[MLCQZ]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || [];
    const pts = [];
    let i = 0;
    let cmd = "";
    while (i < tokens.length) {
      const tok = tokens[i];
      if (/^[A-Za-z]$/.test(tok)) {
        cmd = tok.toUpperCase();
        i++;
        if (cmd === "Z") break;
        continue;
      }
      if (cmd === "M" || cmd === "L") {
        const x = Number(tokens[i++]);
        const y = Number(tokens[i++]);
        if (Number.isFinite(x) && Number.isFinite(y)) pts.push([x, y]);
      } else if (cmd === "C") {
        i += 4; // skip control pts, keep endpoint
        const x = Number(tokens[i++]);
        const y = Number(tokens[i++]);
        if (Number.isFinite(x) && Number.isFinite(y)) pts.push([x, y]);
      } else if (cmd === "Q") {
        i += 2;
        const x = Number(tokens[i++]);
        const y = Number(tokens[i++]);
        if (Number.isFinite(x) && Number.isFinite(y)) pts.push([x, y]);
      } else {
        i++;
      }
    }

    // Deduplicate near-coincident consecutive vertices
    const clean = [];
    for (const p of pts) {
      const prev = clean[clean.length - 1];
      if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.45) {
        clean.push(p);
      }
    }
    if (clean.length > 2) {
      const first = clean[0];
      const last = clean[clean.length - 1];
      if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 0.45) clean.pop();
    }

    if (clean.length < 3) {
      outParts.push(sp);
      continue;
    }

    const n = clean.length;
    const cmds = [`M ${r2(clean[0][0])} ${r2(clean[0][1])}`];
    for (let k = 0; k < n; k++) {
      const p0 = clean[(k - 1 + n) % n];
      const p1 = clean[k];
      const p2 = clean[(k + 1) % n];
      const p3 = clean[(k + 2) % n];

      const c1x = p1[0] + ((p2[0] - p0[0]) * tension) / 1.5;
      const c1y = p1[1] + ((p2[1] - p0[1]) * tension) / 1.5;
      const c2x = p2[0] - ((p3[0] - p1[0]) * tension) / 1.5;
      const c2y = p2[1] - ((p3[1] - p1[1]) * tension) / 1.5;

      cmds.push(`C ${r2(c1x)} ${r2(c1y)} ${r2(c2x)} ${r2(c2y)} ${r2(p2[0])} ${r2(p2[1])}`);
    }
    cmds.push("Z");
    outParts.push(cmds.join(" "));
  }

  return outParts.join(" ");
}

/**
 * Evaluates true CPU `SkinnedMesh` bone deformation on a posed Three.js/VRM scene,
 * projects visible triangles with feet anchored at `(0, 0)`, merges co-colored bands via
 * Google Skia `pathkit-wasm` Boolean Union, and smooths contours into pure-2D cubic Béziers!
 */
export async function projectVrmFrameToPure2DBezierLayers(sceneObj, opts = {}) {
  const PathKit = await getSkiaPathKit();
  const style = resolveCharacterStylePreset(opts.stylePreset || "anime_cel");
  const displayHeight = Number(opts.displayHeight || 300);
  const halfW = displayHeight * 0.55;
  const yawRad = THREE.MathUtils.degToRad(Number(opts.yawDeg || 0));
  const dist = Number(opts.cameraDistance || 2.85);
  const maxTrisPerMesh = Number(opts.maxTrianglesPerMesh || 2400);

  const camera = new THREE.PerspectiveCamera(34, 1.0, 0.1, 50);
  camera.position.set(Math.sin(yawRad) * dist, Number(opts.cameraY ?? 0.92), Math.cos(yawRad) * dist);
  camera.lookAt(0, Number(opts.targetY ?? 0.85), 0);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  const lightDir = new THREE.Vector3(...(opts.lightDir || [-0.45, 0.72, 0.52])).normalize();

  sceneObj.updateMatrixWorld(true);
  // Ensure all SkinnedMesh skeletons have fresh bone matrices
  sceneObj.traverse((node) => {
    if (node.isSkinnedMesh && node.skeleton) {
      node.skeleton.update();
    }
  });

  const rawTris = [];
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const norm = new THREE.Vector3();
  const toCam = new THREE.Vector3();

  // Project NDC -> local symbol space with feet at (0, 0) and head near -displayHeight
  const projectLocal = (v) => {
    const ndc = v.clone().project(camera);
    const x = ndc.x * halfW;
    const y = -((ndc.y * 0.5 + 0.5) * displayHeight);
    return [x, y, ndc.z];
  };

  const readSkinnedWorldVertex = (node, posAttr, idx, outVec) => {
    outVec.fromBufferAttribute(posAttr, idx);
    if (node.isSkinnedMesh && typeof node.applyBoneTransform === "function") {
      node.applyBoneTransform(idx, outVec);
    }
    outVec.applyMatrix4(node.matrixWorld);
  };

  sceneObj.traverse((node) => {
    if (!node.isMesh || !node.geometry || node.visible === false) return;
    const geom = node.geometry;
    const posAttr = geom.getAttribute("position");
    if (!posAttr) return;
    const indexAttr = geom.getIndex();
    const mat = Array.isArray(node.material) ? node.material[0] : node.material;
    const col = mat?.color || mat?.uniforms?.litFactor?.value || new THREE.Color(0.84, 0.78, 0.74);
    const rBase = Math.round(Math.max(0, Math.min(1, col.r ?? 0.84)) * 255);
    const gBase = Math.round(Math.max(0, Math.min(1, col.g ?? 0.78)) * 255);
    const bBase = Math.round(Math.max(0, Math.min(1, col.b ?? 0.74)) * 255);

    const totalTris = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
    const step = Math.max(1, Math.ceil(totalTris / maxTrisPerMesh));

    for (let t = 0; t < totalTris; t += step) {
      const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
      const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

      readSkinnedWorldVertex(node, posAttr, i0, p0);
      readSkinnedWorldVertex(node, posAttr, i1, p1);
      readSkinnedWorldVertex(node, posAttr, i2, p2);

      e1.subVectors(p1, p0);
      e2.subVectors(p2, p0);
      norm.crossVectors(e1, e2);
      if (norm.lengthSq() < 1e-10) continue;
      norm.normalize();
      toCam.subVectors(camera.position, p0).normalize();
      if (norm.dot(toCam) <= 0.0) continue;

      const s0 = projectLocal(p0);
      const s1 = projectLocal(p1);
      const s2 = projectLocal(p2);
      const avgZ = (s0[2] + s1[2] + s2[2]) / 3;

      const isLit = norm.dot(lightDir) >= 0.12;
      const sf = style.rendering.celShadowFactor;
      const rgba = isLit
        ? [rBase, gBase, bBase, 255]
        : [Math.round(rBase * sf), Math.round(gBase * sf), Math.round(bBase * sf), 255];

      rawTris.push({
        avgZ,
        colorKey: rgba.join(","),
        rgba,
        d: `M ${r2(s0[0])} ${r2(s0[1])} L ${r2(s1[0])} ${r2(s1[1])} L ${r2(s2[0])} ${r2(s2[1])} Z`,
      });
    }
  });

  // Painter's sort back -> front
  rawTris.sort((a, b) => b.avgZ - a.avgZ);

  // Partition into contiguous depth-color runs (max 16 depth slices) & Boolean-Union via Skia PathOps!
  const depthSlices = Math.min(16, Math.max(1, Math.ceil(rawTris.length / 180)));
  const sliceSize = Math.max(1, Math.ceil(rawTris.length / depthSlices));
  const mergedShapes = [];

  for (let s = 0; s < rawTris.length; s += sliceSize) {
    const slice = rawTris.slice(s, s + sliceSize);
    const byColor = new Map();
    for (const tr of slice) {
      if (!byColor.has(tr.colorKey)) byColor.set(tr.colorKey, { rgba: tr.rgba, paths: [] });
      byColor.get(tr.colorKey).paths.push(tr.d);
    }

    for (const grp of byColor.values()) {
      let skPath = PathKit.NewPath();
      for (const dStr of grp.paths) {
        const sub = PathKit.FromSVGString(dStr);
        if (sub) {
          skPath.op(sub, PathKit.PathOp.UNION);
          sub.delete();
        }
      }
      skPath.simplify();
      const mergedRawD = skPath.toSVGString();
      skPath.delete();
      if (!mergedRawD) continue;

      const smoothD =
        opts.smoothBezier !== false
          ? smoothLinearSubpathsToCubicBezier(mergedRawD, Number(opts.smoothTension ?? 0.22))
          : mergedRawD;

      mergedShapes.push({
        d: smoothD,
        fill: { kind: "solid", color: grp.rgba },
        stroke:
          style.rendering.strokeWidth > 0
            ? { color: style.rendering.strokeColor, width: r2(style.rendering.strokeWidth * 0.75) }
            : undefined,
      });
    }
  }

  return {
    rawTriangleCount: rawTris.length,
    mergedShapeCount: mergedShapes.length,
    compressionRatio: rawTris.length > 0 ? Number((rawTris.length / Math.max(1, mergedShapes.length)).toFixed(2)) : 1,
    shapes: mergedShapes,
  };
}

/**
 * Bakes a VRM character performance across `[0..duration]` at `fps` (default 12fps "on twos")
 * into a 100% pure-2D `VectorSymbol` (`{ id, duration, layers }`) with pose deduplication!
 */
export async function bakeVrmPerformanceToPure2DSymbol(vrmInput, opts = {}) {
  const loaded = vrmInput?.scene ? vrmInput : await loadVrmCharacter(vrmInput);
  const symbolId = String(opts.symbolId || "sym_vrm2d_actor");
  const duration = Math.max(0.2, Number(opts.duration || 2.0));
  const fps = Math.max(4, Math.min(24, Number(opts.fps || 12)));
  const dt = 1 / fps;
  const frameSamples = opts.frames || [{ t: 0, pose: {}, viseme: null, mood: "neutral" }];

  const sampleAt = (t) => {
    let cur = frameSamples[0];
    for (const f of frameSamples) {
      if ((f.t ?? 0) <= t + 1e-4) cur = f;
      else break;
    }
    return cur;
  };

  const celFrames = [];
  let lastPoseHash = null;

  for (let k = 0; k * dt < duration - 1e-4; k++) {
    const t0 = r2(k * dt);
    const t1 = r2(Math.min(duration, (k + 1) * dt));
    const sample = sampleAt(t0);
    const poseHash = JSON.stringify({
      p: sample.pose || {},
      v: sample.viseme || "",
      m: sample.mouthOpen ?? 0,
      md: sample.mood || "neutral",
      b: sample.blink ?? 0,
      y: sample.yawDeg ?? opts.yawDeg ?? 0,
    });

    // Deduplicate identical consecutive cel holds ("on twos / holds")
    if (poseHash === lastPoseHash && celFrames.length > 0) {
      celFrames[celFrames.length - 1].tEnd = t1;
      continue;
    }
    lastPoseHash = poseHash;

    if (loaded.vrm) {
      applyPoseAndExpressionsToVrm(loaded.vrm, {
        pose: sample.pose || {},
        viseme: sample.viseme,
        mouthOpen: sample.mouthOpen,
        mood: sample.mood,
        blink: sample.blink,
        dt,
      });
    }

    const projected = await projectVrmFrameToPure2DBezierLayers(loaded.scene, {
      ...opts,
      yawDeg: sample.yawDeg ?? opts.yawDeg ?? 0,
    });

    celFrames.push({
      tStart: t0,
      tEnd: t1,
      shapes: projected.shapes,
      rawTriangleCount: projected.rawTriangleCount,
    });
  }

  // Emit 100% pure-2D VectorFilm layers with step-keyframed visibility/opacity windows!
  const layers = [];
  celFrames.forEach((cf, fIdx) => {
    const isSingleFull = celFrames.length === 1;
    const opacityProp = isSingleFull
      ? 1
      : {
          keyframes: [
            ...(cf.tStart > 0 ? [[0, 0, "step"]] : []),
            [cf.tStart, 1, "step"],
            ...(cf.tEnd < duration ? [[cf.tEnd, 0, "step"]] : []),
          ],
        };

    cf.shapes.forEach((sh, sIdx) => {
      layers.push({
        id: `${symbolId}_f${fIdx}_s${sIdx}`,
        vector_shape: {
          d: sh.d,
          fill: sh.fill,
          ...(sh.stroke ? { stroke: sh.stroke } : {}),
        },
        transform: {
          position: [0, 0],
          scale: [1, 1],
          rotation: 0,
          opacity: opacityProp,
          z: r2(sIdx * 0.01),
        },
      });
    });
  });

  return {
    symbolDef: {
      id: symbolId,
      duration,
      layers,
    },
    stats: {
      fps,
      duration,
      bakedUniqueFrames: celFrames.length,
      total2DLayers: layers.length,
    },
  };
}
