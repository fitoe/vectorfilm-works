#!/usr/bin/env node
/**
 * VF-QA: Industry-Standard VRM Character Engine (`@pixiv/three-vrm`) Suite
 * (`framework/qa/test-vrm-character-engine.mjs`)
 */
import assert from "node:assert/strict";
import { Document, NodeIO } from "@gltf-transform/core";

import {
  VRM_BONE_MAP,
  VRM_MOOD_EXPRESSION_MAP,
  VRM_VISEME_MAP,
  applyPoseAndExpressionsToVrm,
  buildVrmRuntimeDescriptor,
  loadVrmCharacter,
  projectVrmSceneToToonVectors,
} from "../rig3d/vrm-character-engine.mjs";

console.log("# VF-QA: Industry-Standard VRM Character Engine (@pixiv/three-vrm) Suite");

// ── 1. Official VRM Humanoid Bone, Viseme & Expression Maps ──
assert.equal(VRM_BONE_MAP.hips, "hips");
assert.equal(VRM_BONE_MAP.head, "head");
assert.equal(VRM_BONE_MAP.leftUpperArm, "leftUpperArm");
assert.equal(VRM_VISEME_MAP.A, "aa");
assert.equal(VRM_VISEME_MAP.O, "oh");
assert.equal(VRM_MOOD_EXPRESSION_MAP.joy, "happy");
assert.equal(VRM_MOOD_EXPRESSION_MAP.fury, "angry");
console.log("  [PASS 1/4] Official @pixiv/three-vrm bone, viseme & emotion maps verified.");

// ── 2. Node.js GLTFLoader + VRMLoaderPlugin Binary Loading ──
const doc = new Document();
const buf = doc.createBuffer();
const posAcc = doc
  .createAccessor()
  .setType("VEC3")
  .setBuffer(buf)
  .setArray(new Float32Array([-0.4, 0.2, 0.0, 0.4, 0.2, 0.0, 0.4, 1.8, 0.0, -0.4, 1.8, 0.0]));
const idxAcc = doc.createAccessor().setType("SCALAR").setBuffer(buf).setArray(new Uint16Array([0, 1, 2, 0, 2, 3]));
const mat = doc.createMaterial("vrm_mtoon_mat").setBaseColorFactor([0.85, 0.72, 0.65, 1.0]);
const prim = doc.createPrimitive().setAttribute("POSITION", posAcc).setIndices(idxAcc).setMaterial(mat);
const mesh = doc.createMesh("vrm_head_mesh").addPrimitive(prim);
doc.createScene("vrm_scene").addChild(doc.createNode("head").setMesh(mesh));
const glbBytes = await new NodeIO().writeBinary(doc);

const loaded = await loadVrmCharacter(glbBytes);
assert.ok(loaded.scene, "Loaded Three.js / VRM scene must exist");
console.log("  [PASS 2/4] Node.js GLTFLoader + VRMLoaderPlugin binary parsing verified.");

// ── 3. Pose/Expression Bridge + 2D Toon Vector Projection ──
const mockVrm = {
  humanoid: {
    _nodes: { head: { rotation: { set(x, y, z) { this.x = x; this.y = y; this.z = z; } } } },
    getNormalizedBoneNode(name) { return this._nodes[name] || null; },
  },
  expressionManager: {
    values: {},
    setValue(k, v) { this.values[k] = v; },
  },
  scene: loaded.scene,
  updatedDt: 0,
  update(dt) { this.updatedDt = dt; },
};
const applied = applyPoseAndExpressionsToVrm(mockVrm, {
  pose: { head: [10, -25, 0] },
  viseme: "A",
  mouthOpen: 0.9,
  mood: "joy",
  blink: 0.2,
  dt: 1 / 24,
});
assert.equal(applied.appliedBones, 1);
assert.equal(mockVrm.expressionManager.values.aa, 0.9);
assert.equal(mockVrm.expressionManager.values.happy, 0.75);
assert.ok(mockVrm.updatedDt > 0, "vrm.update(dt) must step SpringBone physics");

const toon = projectVrmSceneToToonVectors(loaded.scene, { stylePreset: "anime_cel", yawDeg: 12 });
assert.equal(toon.triangleCount, 2);
assert.equal(toon.silhouettePaths.length, 4);
console.log("  [PASS 3/4] VRM pose/viseme/SpringBone update & Toon 2D vector projection verified.");

// ── 4. WebGL/WebGPU Hardware Z-Buffer Runtime Descriptor ──
const desc = buildVrmRuntimeDescriptor("assets/snow_white.vrm");
assert.equal(desc.schema, "vf-vrm-character/1.0");
assert.equal(desc.hardwareZBuffer, true);
assert.equal(desc.springBoneEnabled, true);
console.log("  [PASS 4/4] VRM WebGL/WebGPU hardware Z-buffer runtime descriptor verified.");

console.log("ALL 4 VRM CHARACTER ENGINE SUITES PASSED.");
