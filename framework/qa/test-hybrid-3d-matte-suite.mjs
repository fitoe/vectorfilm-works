#!/usr/bin/env node
/**
 * VF-QA: Hybrid 3D-Character (Multi-Style + Skinned GLB/VRM) & Matte-Painting Integration Suite
 * (`framework/qa/test-hybrid-3d-matte-suite.mjs`)
 */
import assert from "node:assert/strict";
import { Document, NodeIO } from "@gltf-transform/core";

import {
  CHARACTER_STYLE_PRESETS,
  applyStyleAndMatteIntegrationToRig,
  resolveCharacterStylePreset,
} from "../rig3d/character-style-presets.mjs";
import {
  buildMatteStageFromSvgString,
  extractMatteColorEnvironment,
} from "../stage3d/matte-painting-stage.mjs";
import {
  parseSkinnedGlbModel,
  projectSkinnedModelToToonVectors,
  skinMeshWithJointPoses,
} from "../rig3d/skinned-glb-to-vector.mjs";

console.log("# VF-QA: Hybrid 3D-Character + Matte-Painting Color Integration Suite");

// ── 1. Multi-Style 3D Character Geometry Presets ──
const chibi = resolveCharacterStylePreset("storybook_chibi");
const anime = resolveCharacterStylePreset("anime_cel");
const paper = resolveCharacterStylePreset("papercut_folk");
assert.ok(chibi.proportions.headScale > anime.proportions.headScale + 0.35, "Chibi headScale must be much larger than anime");
assert.equal(paper.rendering.strokeWidth, 0, "Papercut folk style must be lineless");
assert.equal(Object.keys(CHARACTER_STYLE_PRESETS).length, 4);
console.log("  [PASS 1/4] 4 Multi-Style 3D Character Proportion & Rendering Presets verified.");

// ── 2. Matte-Painting SVG -> 3 Parallax Planes + Oklab Color Environment ──
const mockMatteSvg = `
<svg viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg">
  <path id="sky_bg" d="M0 0 H1280 V360 H0 Z" fill="#1e3a5f" />
  <path id="far_mountains" d="M0 240 L640 120 L1280 260 V420 H0 Z" fill="#3a6073" />
  <path id="mid_castle" d="M400 180 H880 V620 H400 Z" fill="#c89f72" />
  <path id="mid_sunlight" d="M500 100 H780 V300 H500 Z" fill="#fceabb" />
  <path id="fg_branch" d="M0 580 H420 V720 H0 Z" fill="#16242e" />
</svg>`;
const matteStage = buildMatteStageFromSvgString(mockMatteSvg, { stageId: "nordic_castle" });
assert.equal(matteStage.totalPaths, 5);
assert.equal(matteStage.planes.length, 3);
assert.deepEqual(
  matteStage.planes.map((p) => p.parallax),
  [0.78, 0.94, 1.08]
);
assert.equal(matteStage.planes[2].shapes.length, 1, "fg_branch should route to foreground plane 1.08");
assert.ok(matteStage.matteEnvironment.sampleCount === 5);
assert.ok(matteStage.matteEnvironment.keyLightTint[0] > matteStage.matteEnvironment.contactShadowColor[0]);
console.log("  [PASS 2/4] Matte-Painting 2.5D Parallax Splitter & Oklab Color Environment verified.");

// ── 3. Matte-Painting Color Integration onto Rig3D Spec ──
const baseRig = {
  colors: {
    primary: [180, 60, 70, 255],
    primaryDark: [90, 30, 35, 255],
    skinShade: [210, 175, 155, 255],
  },
};
const integrated = applyStyleAndMatteIntegrationToRig(baseRig, {
  stylePreset: "anime_cel",
  matteEnvironment: matteStage.matteEnvironment,
});
assert.equal(integrated.style_preset, "anime_cel");
assert.equal(integrated.proportions.headScale, 0.9);
assert.notDeepEqual(integrated.colors.primaryDark, baseRig.colors.primaryDark, "Shadow must absorb matte ambient tint");
assert.ok(Array.isArray(integrated.colors.rimLight));
console.log("  [PASS 3/4] Oklab Matte-Painting Color Integration onto Rig3D Spec verified.");

// ── 4. Real Skinned .glb (2-Joint LBS) -> 2D Toon Cel Vectors + Silhouette Outlines ──
const doc = new Document();
const buf = doc.createBuffer();
// Front-facing 2-triangle quad (CCW facing +Z)
const posAcc = doc
  .createAccessor()
  .setType("VEC3")
  .setBuffer(buf)
  .setArray(new Float32Array([-0.5, 0.0, 0.0, 0.5, 0.0, 0.0, 0.5, 1.6, 0.0, -0.5, 1.6, 0.0]));
const idxAcc = doc
  .createAccessor()
  .setType("SCALAR")
  .setBuffer(buf)
  .setArray(new Uint16Array([0, 1, 2, 0, 2, 3]));
const jointsAcc = doc
  .createAccessor()
  .setType("VEC4")
  .setBuffer(buf)
  .setArray(new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]));
const weightsAcc = doc
  .createAccessor()
  .setType("VEC4")
  .setBuffer(buf)
  .setArray(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]));

const mat = doc.createMaterial("tunic").setBaseColorFactor([0.25, 0.45, 0.82, 1.0]);
const prim = doc
  .createPrimitive()
  .setAttribute("POSITION", posAcc)
  .setAttribute("JOINTS_0", jointsAcc)
  .setAttribute("WEIGHTS_0", weightsAcc)
  .setIndices(idxAcc)
  .setMaterial(mat);
const mesh = doc.createMesh("hero_mesh").addPrimitive(prim);
const rootJoint = doc.createNode("hips").setTranslation([0, 0, 0]);
const spineJoint = doc.createNode("spine").setTranslation([0, 0.8, 0]);
const skin = doc.createSkin("hero_skin").addJoint(rootJoint).addJoint(spineJoint);
const meshNode = doc.createNode("hero").setMesh(mesh).setSkin(skin);
doc.createScene("scene").addChild(rootJoint).addChild(spineJoint).addChild(meshNode);

const io = new NodeIO();
const glbBytes = await io.writeBinary(doc);

const parsed = parseSkinnedGlbModel(glbBytes);
assert.equal(parsed.joints.length, 2);
assert.equal(parsed.primitives.length, 1);

const restPose = skinMeshWithJointPoses(parsed, {});
const bentPose = skinMeshWithJointPoses(parsed, { spine: { rot: [0, 0, 35] } });
assert.notEqual(
  restPose[0].deformedPositions[6],
  bentPose[0].deformedPositions[6],
  "Linear Blend Skinning must deform spine vertices when rotated"
);

const toon = projectSkinnedModelToToonVectors(parsed, {
  stylePreset: "anime_cel",
  jointTransforms: { spine: { rot: [0, 0, 20] } },
  matteEnvironment: extractMatteColorEnvironment([[40, 80, 140, 255], [240, 210, 170, 255]]),
  yawDeg: 15,
});
assert.equal(toon.triangleCount, 2);
assert.equal(toon.shapes.length, 2);
assert.equal(toon.silhouettePaths.length, 4, "Quad perimeter should emit 4 silhouette outline edges");
console.log("  [PASS 4/4] Skinned GLB/VRM Linear Blend Skinning + Toon Cel Vector Projector verified.");

console.log("ALL 4 HYBRID 3D-CHARACTER & MATTE-PAINTING SUITES PASSED.");
