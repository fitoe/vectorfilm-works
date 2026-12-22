/**
 * VF-Rig3D: Industry-Standard VRM Character Engine (`@pixiv/three-vrm`)
 * (`framework/rig3d/vrm-character-engine.mjs`)
 *
 * Replaces hand-assembled 2.5D oval approximations with true industry-standard VRM 0.x / 1.0
 * 3D cartoon humanoid characters powered by `@pixiv/three-vrm` + `three`:
 *  - Continuous 3D head/ear/hair mesh with real depth (zero ear Z-flickering, zero detached hair ovals)
 *  - Official `VRMHumanBoneName` skeleton retargeting (seamless BVH / FABRIK / Rig3D pose bridge)
 *  - Official `VRMExpressionPresetName` lip-sync visemes (`aa/ih/ou/ee/oh`) & facial emotions
 *  - Official `VRMSpringBoneManager` hair/cloak secondary physics with head/body colliders
 *  - Dual output:
 *      1. Pure-vector 2D Toon Cel-Shaded projection (`projectVrmToToonVectors`)
 *      2. Compact `.vf` / WebGL runtime descriptor (`buildVrmRuntimeDescriptor`)
 */
import fs from "node:fs";
import * as THREE from "three";
if (typeof globalThis.self === "undefined") {
  globalThis.self = globalThis;
}
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  VRMExpressionPresetName,
  VRMHumanBoneName,
  VRMLoaderPlugin,
  VRMUtils,
} from "@pixiv/three-vrm";
import { resolveCharacterStylePreset } from "./character-style-presets.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));

/**
 * Standard mapping from VectorFilm / BVH joint keys to official `VRMHumanBoneName`.
 */
export const VRM_BONE_MAP = Object.freeze({
  hips: VRMHumanBoneName.Hips,
  pelvis: VRMHumanBoneName.Hips,
  spine: VRMHumanBoneName.Spine,
  chest: VRMHumanBoneName.Chest,
  neck: VRMHumanBoneName.Neck,
  head: VRMHumanBoneName.Head,
  leftUpperArm: VRMHumanBoneName.LeftUpperArm,
  leftLowerArm: VRMHumanBoneName.LeftLowerArm,
  leftHand: VRMHumanBoneName.LeftHand,
  rightUpperArm: VRMHumanBoneName.RightUpperArm,
  rightLowerArm: VRMHumanBoneName.RightLowerArm,
  rightHand: VRMHumanBoneName.RightHand,
  leftUpperLeg: VRMHumanBoneName.LeftUpperLeg,
  leftLowerLeg: VRMHumanBoneName.LeftLowerLeg,
  leftFoot: VRMHumanBoneName.LeftFoot,
  rightUpperLeg: VRMHumanBoneName.RightUpperLeg,
  rightLowerLeg: VRMHumanBoneName.RightLowerLeg,
  rightFoot: VRMHumanBoneName.RightFoot,
});

/**
 * Standard mapping from VectorFilm Pinyin/WordBoundary visemes to official `VRMExpressionPresetName`.
 */
export const VRM_VISEME_MAP = Object.freeze({
  A: VRMExpressionPresetName.Aa,
  aa: VRMExpressionPresetName.Aa,
  I: VRMExpressionPresetName.Ih,
  ih: VRMExpressionPresetName.Ih,
  U: VRMExpressionPresetName.Ou,
  ou: VRMExpressionPresetName.Ou,
  E: VRMExpressionPresetName.Ee,
  ee: VRMExpressionPresetName.Ee,
  O: VRMExpressionPresetName.Oh,
  oh: VRMExpressionPresetName.Oh,
});

/**
 * Standard mapping from VectorFilm story moods to official `VRMExpressionPresetName`.
 */
export const VRM_MOOD_EXPRESSION_MAP = Object.freeze({
  joy: VRMExpressionPresetName.Happy,
  warm: VRMExpressionPresetName.Relaxed,
  gentle: VRMExpressionPresetName.Relaxed,
  fury: VRMExpressionPresetName.Angry,
  ominous: VRMExpressionPresetName.Angry,
  sorrow: VRMExpressionPresetName.Sad,
  wonder: VRMExpressionPresetName.Surprised,
  neutral: VRMExpressionPresetName.Neutral,
});

/**
 * Loads a VRM 0.x / 1.0 `.vrm` or `.glb` file/buffer in Node.js (zero browser DOM required)
 * using `THREE.GLTFLoader` + `@pixiv/three-vrm` `VRMLoaderPlugin`.
 */
export async function loadVrmCharacter(vrmPathOrBytes) {
  const raw = typeof vrmPathOrBytes === "string" ? fs.readFileSync(vrmPathOrBytes) : vrmPathOrBytes;
  const u8 = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
  const arrayBuffer = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);

  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));

  const gltf = await new Promise((resolve, reject) => {
    loader.parse(arrayBuffer, "", resolve, reject);
  });

  const vrm = gltf.userData?.vrm || null;
  if (vrm) {
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.combineSkeletons(gltf.scene);
  }

  return {
    vrm,
    scene: vrm ? vrm.scene : gltf.scene,
    isVrm: Boolean(vrm),
    metaVersion: vrm?.meta?.metaVersion || null,
    humanoidBones: vrm?.humanoid
      ? Object.values(VRMHumanBoneName).filter((b) => Boolean(vrm.humanoid.getNormalizedBoneNode(b)))
      : [],
    expressions: vrm?.expressionManager ? vrm.expressionManager.expressions.map((e) => e.expressionName) : [],
    springBoneJointCount: vrm?.springBoneManager ? vrm.springBoneManager.joints.size : 0,
  };
}

/**
 * Retargets VectorFilm / BVH pose angles, lip-sync viseme, facial mood, and blink onto a loaded VRM,
 * and steps real `VRMSpringBoneManager` hair/cloak physics (`vrm.update(dt)`).
 */
export function applyPoseAndExpressionsToVrm(vrm, opts = {}) {
  if (!vrm) return { appliedBones: 0, appliedExpressions: [] };
  const pose = opts.pose || {};
  let appliedBones = 0;

  if (vrm.humanoid) {
    for (const [vfBone, rotDeg] of Object.entries(pose)) {
      const vrmBoneName = VRM_BONE_MAP[vfBone] || vfBone;
      const node = vrm.humanoid.getNormalizedBoneNode(vrmBoneName);
      if (!node || !Array.isArray(rotDeg)) continue;
      node.rotation.set(
        THREE.MathUtils.degToRad(Number(rotDeg[0] || 0)),
        THREE.MathUtils.degToRad(Number(rotDeg[1] || 0)),
        THREE.MathUtils.degToRad(Number(rotDeg[2] || 0))
      );
      appliedBones += 1;
    }
  }

  const appliedExpressions = [];
  if (vrm.expressionManager) {
    // Reset visemes first
    for (const vName of Object.values(VRM_VISEME_MAP)) {
      vrm.expressionManager.setValue(vName, 0);
    }
    if (opts.viseme && VRM_VISEME_MAP[opts.viseme]) {
      const targetVis = VRM_VISEME_MAP[opts.viseme];
      const openAmt = Math.max(0, Math.min(1, Number(opts.mouthOpen ?? 0.85)));
      vrm.expressionManager.setValue(targetVis, openAmt);
      appliedExpressions.push(`${targetVis}=${openAmt}`);
    }
    if (opts.mood && VRM_MOOD_EXPRESSION_MAP[opts.mood]) {
      const expName = VRM_MOOD_EXPRESSION_MAP[opts.mood];
      const inten = Math.max(0, Math.min(1, Number(opts.intensity ?? 0.75)));
      vrm.expressionManager.setValue(expName, inten);
      appliedExpressions.push(`${expName}=${inten}`);
    }
    if (typeof opts.blink === "number") {
      const b = Math.max(0, Math.min(1, opts.blink));
      vrm.expressionManager.setValue(VRMExpressionPresetName.Blink, b);
      appliedExpressions.push(`blink=${b}`);
    }
  }

  // Step real VRM humanoid + SpringBone hair/cloak physics + expression manager
  const dt = Number(opts.dt ?? 1 / 24);
  vrm.update(dt);
  vrm.scene.updateMatrixWorld(true);

  return { appliedBones, appliedExpressions };
}

/**
 * Projects a posed Three.js / VRM scene into 2D pure-vector Toon Cel-Shaded shapes + silhouette outlines.
 */
export function projectVrmSceneToToonVectors(sceneObj, opts = {}) {
  const style = resolveCharacterStylePreset(opts.stylePreset || "anime_cel");
  const width = Number(opts.width || 512);
  const height = Number(opts.height || 512);
  const yawRad = THREE.MathUtils.degToRad(Number(opts.yawDeg || 0));
  const dist = Number(opts.cameraDistance || 2.8);

  const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
  camera.position.set(Math.sin(yawRad) * dist, Number(opts.cameraY ?? 1.1), Math.cos(yawRad) * dist);
  camera.lookAt(0, Number(opts.targetY ?? 1.0), 0);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  const lightDir = new THREE.Vector3(...(opts.lightDir || [-0.45, 0.72, 0.52])).normalize();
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

  sceneObj.updateMatrixWorld(true);
  sceneObj.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    const geom = node.geometry;
    const posAttr = geom.getAttribute("position");
    if (!posAttr) return;
    const indexAttr = geom.getIndex();
    const mat = Array.isArray(node.material) ? node.material[0] : node.material;
    const col = mat?.color || new THREE.Color(0.82, 0.76, 0.72);
    const baseRgba = [Math.round(col.r * 255), Math.round(col.g * 255), Math.round(col.b * 255), 255];

    const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
    for (let t = 0; t < triCount; t++) {
      const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
      const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

      p0.fromBufferAttribute(posAttr, i0).applyMatrix4(node.matrixWorld);
      p1.fromBufferAttribute(posAttr, i1).applyMatrix4(node.matrixWorld);
      p2.fromBufferAttribute(posAttr, i2).applyMatrix4(node.matrixWorld);

      e1.subVectors(p1, p0);
      e2.subVectors(p2, p0);
      norm.crossVectors(e1, e2).normalize();
      toCam.subVectors(camera.position, p0).normalize();
      if (norm.dot(toCam) <= 0.01) {
        culledCount += 1;
        continue;
      }

      const s0 = projectPt(p0);
      const s1 = projectPt(p1);
      const s2 = projectPt(p2);
      const avgZ = (s0[2] + s1[2] + s2[2]) / 3;
      const isLit = norm.dot(lightDir) >= 0.15;
      const fill = isLit
        ? baseRgba
        : [
            Math.round(baseRgba[0] * style.rendering.celShadowFactor),
            Math.round(baseRgba[1] * style.rendering.celShadowFactor),
            Math.round(baseRgba[2] * style.rendering.celShadowFactor),
            255,
          ];

      projectedTris.push({
        avgZ,
        d: `M${r2(s0[0])} ${r2(s0[1])} L${r2(s1[0])} ${r2(s1[1])} L${r2(s2[0])} ${r2(s2[1])} Z`,
        fill,
      });

      const keyPrefix = node.uuid;
      for (const [a, b, sa, sb] of [[i0, i1, s0, s1], [i1, i2, s1, s2], [i2, i0, s2, s0]]) {
        const k = `${keyPrefix}:${a < b ? `${a}_${b}` : `${b}_${a}`}`;
        const cur = edgeCounts.get(k);
        if (!cur) edgeCounts.set(k, { count: 1, sa, sb });
        else cur.count += 1;
      }
    }
  });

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
    triangleCount: projectedTris.length,
    culledCount,
    shapes: projectedTris.map((tr, i) => ({ id: `vrm_tri_${i}`, d: tr.d, fill: tr.fill })),
    silhouettePaths,
  };
}

/**
 * Builds a compact runtime descriptor for WebGL/WebGPU `.vf` players supporting native `@pixiv/three-vrm`.
 */
export function buildVrmRuntimeDescriptor(vrmSource, opts = {}) {
  return {
    schema: "vf-vrm-character/1.0",
    source: String(vrmSource),
    renderer: "three-vrm-mtoon",
    displayHeight: Number(opts.displayHeight || 310),
    springBoneEnabled: opts.springBoneEnabled !== false,
    hardwareZBuffer: true,
    boneMap: VRM_BONE_MAP,
    visemeMap: VRM_VISEME_MAP,
    moodMap: VRM_MOOD_EXPRESSION_MAP,
  };
}
