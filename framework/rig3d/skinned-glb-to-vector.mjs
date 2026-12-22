/**
 * VF-Rig3D: Skinned GLB / VRM 3D-to-2D Toon Vector Projector
 * (`framework/rig3d/skinned-glb-to-vector.mjs`)
 *
 * Bridges standard external 3D character models (CC0 `.glb` / `.vrm` humanoid meshes)
 * into VectorFilm's pure-vector 2D animation pipeline:
 *  1. Parses `.glb`/`.vrm` geometry, materials, skeleton joints, `JOINTS_0`, and `WEIGHTS_0`
 *     via `@gltf-transform/core`.
 *  2. Deforms vertices in real time via Linear Blend Skinning (LBS) using `Three.js`
 *     `Matrix4`/`Euler`/`Vector3`, driven directly by BVH mocap or FABRIK IK joint poses.
 *  3. Projects front-facing triangles through a 3D perspective camera with painter's sorting,
 *     2-step Toon Cel Shading harmonized with `matteEnvironment` (Oklab), and automatic
 *     silhouette outline extraction for crisp pure-vector rendering.
 */
import fs from "node:fs";
import * as THREE from "three";
import { NodeIO } from "@gltf-transform/core";
import { blendRgbaOklab, resolveCharacterStylePreset } from "./character-style-presets.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));

function readAccessorTypedArray(json, binBuf, accessorIdx) {
  if (accessorIdx === undefined || accessorIdx === null) return null;
  const acc = json.accessors?.[accessorIdx];
  if (!acc) return null;
  const bv = json.bufferViews?.[acc.bufferView];
  if (!bv) return null;
  const compCount =
    acc.type === "SCALAR" ? 1 : acc.type === "VEC2" ? 2 : acc.type === "VEC3" ? 3 : acc.type === "VEC4" ? 4 : 16;
  const compBytes = acc.componentType === 5121 ? 1 : acc.componentType === 5123 ? 2 : 4;
  const elemBytes = compCount * compBytes;
  const stride = bv.byteStride || elemBytes;
  const baseOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const dv = new DataView(binBuf.buffer, binBuf.byteOffset, binBuf.byteLength);

  const out =
    acc.componentType === 5126
      ? new Float32Array(acc.count * compCount)
      : acc.componentType === 5123
        ? new Uint16Array(acc.count * compCount)
        : acc.componentType === 5125
          ? new Uint32Array(acc.count * compCount)
          : new Uint8Array(acc.count * compCount);

  for (let i = 0; i < acc.count; i++) {
    const rowOff = baseOffset + i * stride;
    for (let c = 0; c < compCount; c++) {
      const o = rowOff + c * compBytes;
      if (acc.componentType === 5126) out[i * compCount + c] = dv.getFloat32(o, true);
      else if (acc.componentType === 5123) out[i * compCount + c] = dv.getUint16(o, true);
      else if (acc.componentType === 5125) out[i * compCount + c] = dv.getUint32(o, true);
      else out[i * compCount + c] = dv.getUint8(o);
    }
  }
  return out;
}

/**
 * Parses a `.glb` or `.vrm` buffer/file into a skinnable 3D character model.
 */
export function parseSkinnedGlbModel(glbInput) {
  const rawBytes = typeof glbInput === "string" ? fs.readFileSync(glbInput) : glbInput;
  const bytes = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);

  const io = new NodeIO();
  const jsonDoc = io._binaryToJSON(bytes);
  const json = jsonDoc.json;
  const binBuf = Object.values(jsonDoc.resources || {})[0] || new Uint8Array(0);

  const skin = json.skins?.[0] || null;
  const joints = (skin?.joints || []).map((nodeIdx, jIdx) => {
    const node = json.nodes?.[nodeIdx] || {};
    return {
      index: jIdx,
      nodeIndex: nodeIdx,
      name: node.name || `joint_${jIdx}`,
      translation: node.translation || [0, 0, 0],
    };
  });
  if (joints.length === 0) {
    joints.push({ index: 0, nodeIndex: 0, name: "root", translation: [0, 0, 0] });
  }

  const primitives = [];
  for (const mesh of json.meshes || []) {
    for (const prim of mesh.primitives || []) {
      const pos = readAccessorTypedArray(json, binBuf, prim.attributes?.POSITION);
      if (!pos || pos.length < 9) continue;
      const idxArr = readAccessorTypedArray(json, binBuf, prim.indices);
      const joints0 = readAccessorTypedArray(json, binBuf, prim.attributes?.JOINTS_0);
      const weights0 = readAccessorTypedArray(json, binBuf, prim.attributes?.WEIGHTS_0);

      const mat = prim.material !== undefined ? json.materials?.[prim.material] : null;
      const baseCol = mat?.pbrMetallicRoughness?.baseColorFactor || [0.78, 0.72, 0.66, 1.0];
      const baseRgba = [
        Math.round(baseCol[0] * 255),
        Math.round(baseCol[1] * 255),
        Math.round(baseCol[2] * 255),
        Math.round((baseCol[3] ?? 1) * 255),
      ];

      const vertCount = Math.floor(pos.length / 3);
      const indices = idxArr
        ? Array.from(idxArr)
        : Array.from({ length: vertCount }, (_, i) => i);

      primitives.push({
        name: mesh.name || "mesh",
        positions: pos,
        indices,
        joints0,
        weights0,
        baseRgba,
      });
    }
  }

  return { joints, primitives };
}

/**
 * Applies Linear Blend Skinning (LBS) to a parsed model given per-joint Euler rotations/translations.
 * `jointTransforms`: `{ [jointNameOrIdx]: { rot?: [rxDeg, ryDeg, rzDeg], pos?: [dx, dy, dz] } }`
 */
export function skinMeshWithJointPoses(model, jointTransforms = {}) {
  const jointMats = model.joints.map((j) => {
    const tr = jointTransforms[j.name] || jointTransforms[j.index] || null;
    const mat = new THREE.Matrix4();
    if (tr) {
      const [rx, ry, rz] = tr.rot || [0, 0, 0];
      const [dx, dy, dz] = tr.pos || [0, 0, 0];
      const [px, py, pz] = j.translation || [0, 0, 0];
      const toOrigin = new THREE.Matrix4().makeTranslation(-px, -py, -pz);
      const rotMat = new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(THREE.MathUtils.degToRad(rx), THREE.MathUtils.degToRad(ry), THREE.MathUtils.degToRad(rz), "XYZ")
      );
      const back = new THREE.Matrix4().makeTranslation(px + dx, py + dy, pz + dz);
      mat.multiplyMatrices(back, rotMat).multiply(toOrigin);
    }
    return mat;
  });

  const vIn = new THREE.Vector3();
  const vTmp = new THREE.Vector3();
  const vOut = new THREE.Vector3();

  return model.primitives.map((prim) => {
    const vertCount = Math.floor(prim.positions.length / 3);
    const deformed = new Float32Array(prim.positions.length);

    for (let i = 0; i < vertCount; i++) {
      vIn.set(prim.positions[i * 3], prim.positions[i * 3 + 1], prim.positions[i * 3 + 2]);
      if (!prim.joints0 || !prim.weights0) {
        vOut.copy(vIn).applyMatrix4(jointMats[0]);
      } else {
        vOut.set(0, 0, 0);
        let wSum = 0;
        for (let k = 0; k < 4; k++) {
          const w = prim.weights0[i * 4 + k];
          if (w <= 1e-5) continue;
          const jIdx = Math.min(jointMats.length - 1, prim.joints0[i * 4 + k]);
          vTmp.copy(vIn).applyMatrix4(jointMats[jIdx]).multiplyScalar(w);
          vOut.add(vTmp);
          wSum += w;
        }
        if (wSum <= 1e-5) vOut.copy(vIn);
      }
      deformed[i * 3] = vOut.x;
      deformed[i * 3 + 1] = vOut.y;
      deformed[i * 3 + 2] = vOut.z;
    }

    return { ...prim, deformedPositions: deformed };
  });
}

/**
 * Projects a skinned 3D character mesh to 2D pure-vector Toon Cel-Shaded shapes + silhouette outlines.
 */
export function projectSkinnedModelToToonVectors(model, opts = {}) {
  const style = resolveCharacterStylePreset(opts.stylePreset || "anime_cel");
  const matteEnv = opts.matteEnvironment || null;
  const width = Number(opts.width || 512);
  const height = Number(opts.height || 512);
  const yawRad = THREE.MathUtils.degToRad(Number(opts.yawDeg || 0));
  const dist = Number(opts.cameraDistance || 3.2);

  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
  camera.position.set(Math.sin(yawRad) * dist, Number(opts.cameraY ?? 0.9), Math.cos(yawRad) * dist);
  camera.lookAt(0, Number(opts.targetY ?? 0.8), 0);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  const lightDir = new THREE.Vector3(...(opts.lightDir || [-0.45, 0.72, 0.52])).normalize();
  const skinnedPrims = skinMeshWithJointPoses(model, opts.jointTransforms || {});

  const projectedTris = [];
  const edgeCounts = new Map();
  let culledCount = 0;

  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const norm = new THREE.Vector3();
  const toCam = new THREE.Vector3();

  const projectPt = (v) => {
    const ndc = v.clone().project(camera);
    return [(ndc.x * 0.5 + 0.5) * width, (1 - (ndc.y * 0.5 + 0.5)) * height, ndc.z];
  };

  for (const prim of skinnedPrims) {
    const pos = prim.deformedPositions;
    const idx = prim.indices;
    for (let t = 0; t + 2 < idx.length; t += 3) {
      const i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2];
      p0.set(pos[i0 * 3], pos[i0 * 3 + 1], pos[i0 * 3 + 2]);
      p1.set(pos[i1 * 3], pos[i1 * 3 + 1], pos[i1 * 3 + 2]);
      p2.set(pos[i2 * 3], pos[i2 * 3 + 1], pos[i2 * 3 + 2]);

      e1.subVectors(p1, p0);
      e2.subVectors(p2, p0);
      norm.crossVectors(e1, e2).normalize();
      toCam.subVectors(camera.position, p0).normalize();

      // Backface culling
      if (norm.dot(toCam) <= 0.01) {
        culledCount += 1;
        continue;
      }

      const s0 = projectPt(p0);
      const s1 = projectPt(p1);
      const s2 = projectPt(p2);
      const avgZ = (s0[2] + s1[2] + s2[2]) / 3;

      // 2-Step Toon Cel Shading + Matte-Painting Oklab Color Integration
      const ndl = norm.dot(lightDir);
      const isLit = ndl >= 0.15;
      let fill = isLit
        ? [...prim.baseRgba]
        : [
            Math.round(prim.baseRgba[0] * style.rendering.celShadowFactor),
            Math.round(prim.baseRgba[1] * style.rendering.celShadowFactor),
            Math.round(prim.baseRgba[2] * style.rendering.celShadowFactor),
            prim.baseRgba[3],
          ];

      if (matteEnv) {
        fill = isLit
          ? blendRgbaOklab(fill, matteEnv.keyLightTint, 0.14)
          : blendRgbaOklab(fill, matteEnv.ambientTint, 0.28);
      }

      projectedTris.push({
        avgZ,
        d: `M${r2(s0[0])} ${r2(s0[1])} L${r2(s1[0])} ${r2(s1[1])} L${r2(s2[0])} ${r2(s2[1])} Z`,
        fill,
      });

      // Track directed edges to extract silhouette boundary outlines
      const triEdges = [
        [i0, i1, s0, s1],
        [i1, i2, s1, s2],
        [i2, i0, s2, s0],
      ];
      for (const [a, b, sa, sb] of triEdges) {
        const key = a < b ? `${a}_${b}` : `${b}_${a}`;
        const cur = edgeCounts.get(key);
        if (!cur) edgeCounts.set(key, { count: 1, sa, sb });
        else cur.count += 1;
      }
    }
  }

  // Painter's algorithm: far -> near (larger NDC Z first)
  projectedTris.sort((a, b) => b.avgZ - a.avgZ);

  const silhouettePaths = [];
  if (style.rendering.strokeWidth > 0) {
    for (const edge of edgeCounts.values()) {
      if (edge.count === 1) {
        silhouettePaths.push(`M${r2(edge.sa[0])} ${r2(edge.sa[1])} L${r2(edge.sb[0])} ${r2(edge.sb[1])}`);
      }
    }
  }

  return {
    stylePreset: style.id,
    strokeWidth: style.rendering.strokeWidth,
    strokeColor: style.rendering.strokeColor,
    triangleCount: projectedTris.length,
    culledCount,
    shapes: projectedTris.map((tr, idx) => ({ id: `toon_tri_${idx}`, d: tr.d, fill: tr.fill })),
    silhouettePaths,
  };
}
