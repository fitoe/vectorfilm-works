#!/usr/bin/env node
/**
 * VF-QA: Compile-Time VRM -> Skia Boolean Union + Cubic Bézier Smooth -> Pure-2D `.vf` Baker Suite
 * (`framework/qa/test-vrm-to-2d-baker-suite.mjs`)
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validateVfScene, WORKS_ROOT } from "../core/engine-bridge.mjs";
import {
  bakeVrmPerformanceToPure2DSymbol,
  smoothLinearSubpathsToCubicBezier,
} from "../rig3d/vrm-to-2d-baker.mjs";

console.log("# VF-QA: Compile-Time VRM -> Skia Boolean Union + Cubic Bezier Pure-2D Baker Suite");

// ── 1. Catmull-Rom -> Cubic Bézier Contour Smoothing ──
const jaggedSquare = "M 0 0 L 40 0 L 40 40 L 0 40 Z";
const smoothed = smoothLinearSubpathsToCubicBezier(jaggedSquare, 0.25);
assert.ok(smoothed.includes("C "), "Polygon facets must convert into smooth C1 cubic Bezier curves");
assert.ok(!smoothed.includes(" L "), "Linear facet segments must be replaced by smooth curves");
console.log("  [PASS 1/3] Polygon-to-Cubic-Bezier contour smoothing verified.");

// ── 2. Real 10.7MB Official MIT VRM 1.0 -> Skia Union + 12fps Pose-Deduplicated Pure-2D Symbol ──
const realVrmPath = path.join(WORKS_ROOT, "assets", "vrm", "sample_vrm1.vrm");
assert.ok(fs.existsSync(realVrmPath), `Expected real VRM sample at ${realVrmPath}`);

const baked = await bakeVrmPerformanceToPure2DSymbol(realVrmPath, {
  symbolId: "sym_vrm2d_hero",
  duration: 0.5, // 6 frames @ 12fps, 2 distinct poses -> must deduplicate into 2 cel holds!
  fps: 12,
  maxTrianglesPerMesh: 600,
  frames: [
    {
      t: 0.0,
      pose: { leftUpperArm: [0, 0, 62], rightUpperArm: [0, 0, -62], head: [0, 0, 0] },
      viseme: null,
      mood: "neutral",
    },
    {
      t: 0.25,
      pose: { leftUpperArm: [-25, 10, 40], rightUpperArm: [20, 0, -45], head: [-5, 18, 0] },
      viseme: "A",
      mouthOpen: 0.85,
      mood: "joy",
    },
  ],
});

assert.equal(baked.stats.bakedUniqueFrames, 2, "6 frames @ 12fps with 2 distinct poses must deduplicate to 2 holds");
assert.ok(baked.stats.total2DLayers > 4, "Baked pure-2D symbol must contain merged cel-shaded Bezier layers");
const sampleD = baked.symbolDef.layers[0].vector_shape.d;
assert.ok(sampleD.includes("C "), "Baked VRM 2D layer must contain smooth cubic Bezier curves");
console.log(
  `  [PASS 2/3] Real 54-bone VRM 1.0 -> Skia Union + Bezier Smooth -> 12fps Pure-2D Symbol verified (uniqueFrames=${baked.stats.bakedUniqueFrames}, layers=${baked.stats.total2DLayers}).`
);

// ── 3. Validate Pure-2D Baked Scene in Rust `vectorfilm-studio validate` (ZERO WebGL!) ──
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vf-vrm2d-"));
try {
  const pure2dScene = {
    schema: "vectorfilm.scene/v0",
    project: "vrm_pure2d_test",
    duration: 0.5,
    fps: 24,
    canvas: { width: 1280, height: 720, background: [24, 28, 38, 255] },
    symbols: [baked.symbolDef],
    shots: [
      {
        id: "S01",
        start: 0,
        duration: 0.5,
        layers: [
          {
            id: "S01_hero_2d",
            symbol_instance: { symbol: "sym_vrm2d_hero" },
            transform: { position: [640, 620], scale: [1, 1], rotation: 0, opacity: 1, z: 10 },
          },
        ],
      },
    ],
  };
  const scPath = path.join(tmpDir, "pure2d.json");
  fs.writeFileSync(scPath, JSON.stringify(pure2dScene, null, 2), "utf8");
  validateVfScene(scPath);
  console.log("  [PASS 3/3] Rust vectorfilm-studio engine validated pure-2D VRM-baked scene (0 errors, 0 WebGL).");
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log("ALL 3 COMPILE-TIME VRM -> PURE-2D VECTOR BAKER SUITES PASSED.");
