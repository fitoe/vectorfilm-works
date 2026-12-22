#!/usr/bin/env node
/**
 * VF-QA: Canonical Scene IR v1 & Single-Trunk Architecture Suite
 * (`framework/qa/test-canonical-ir-and-arch-suite.mjs`)
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  CANONICAL_IR_VERSION,
  normalizeToCanonicalIR,
  validateCanonicalIR,
} from "../contracts/canonical-scene-ir.mjs";
import {
  CANONICAL_PIPELINE_ROUTE,
  ENGINE_BOUNDARY_MANIFEST,
  resolvePipelineRoute,
} from "../contracts/pipeline-architecture.mjs";
import { runStagedProductionPipeline } from "../production/staged-production-pipeline.mjs";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vf-ir-arch-"));
console.log("# VF-QA: Canonical Scene IR v1 & Single-Trunk Architecture Suite");

try {
  // ── 1. Lossless Legacy Normalization -> Canonical Scene IR v1 ──
  const legacyDoc = {
    slug: "legacy_snow_test",
    shots: [
      {
        shot_id: "S01",
        biome: "forest_cottage",
        placed_actors: [{ actor_id: "hero" }],
        layers: [
          { id: "arm_left", z_index: 4, role: "limb" },
          { id: "hidden_mask", visible: false, z_index: 9 },
        ],
      },
    ],
  };

  const ir = normalizeToCanonicalIR(legacyDoc);
  assert.equal(ir.ir_version, CANONICAL_IR_VERSION);
  assert.equal(ir.pipeline_route, CANONICAL_PIPELINE_ROUTE);
  assert.equal(ir.shots[0].id, "S01");
  assert.equal(ir.shots[0].location, "forest_cottage");
  assert.equal(ir.shots[0].actors.length, 1);
  assert.equal(ir.shots[0].layers[0].transform.z, 4);
  assert.equal(ir.shots[0].layers[0].anatomy_role, "limb");
  assert.equal(ir.shots[0].layers[1].transform.opacity, 0);
  const check = validateCanonicalIR(ir);
  assert.equal(check.valid, true);
  console.log("  [PASS 1/3] Canonical Scene IR v1 normalization & Zod validation verified.");

  // ── 2. Single-Trunk Route Registry & Legacy Deprecation Warnings ──
  const trunk = resolvePipelineRoute();
  assert.equal(trunk.id, "rig3d_to_vector");
  assert.equal(trunk.isCanonical, true);
  assert.equal(trunk.warning, null);

  const legacy = resolvePipelineRoute("designer2d");
  assert.equal(legacy.isCanonical, false);
  assert.equal(legacy.status, "archived_compat");
  assert.ok(legacy.warning.includes("archived_compat"));
  assert.equal(ENGINE_BOUNDARY_MANIFEST.canonicalTrunk, "rig3d_to_vector");
  assert.ok(ENGINE_BOUNDARY_MANIFEST.rustCoreEngine.responsibilities.length >= 3);
  assert.ok(ENGINE_BOUNDARY_MANIFEST.thinJsOrchestrationLayer.responsibilities.length >= 3);
  console.log("  [PASS 2/3] Single-Trunk Route Registry & Rust/JS Engine Boundary verified.");

  // ── 3. End-to-End Staged Pipeline Auto-Normalizes Legacy Input into Canonical IR ──
  const outDir = path.join(tmpDir, "out");
  const res = runStagedProductionPipeline(legacyDoc, { outDir, tier: "standard", stage: "final" });
  assert.equal(res.irVersion, CANONICAL_IR_VERSION);
  assert.equal(res.pipelineRoute.id, "rig3d_to_vector");
  const written = JSON.parse(fs.readFileSync(res.final.finalScenePath, "utf8"));
  assert.equal(written.ir_version, CANONICAL_IR_VERSION);
  assert.equal(validateCanonicalIR(written).valid, true);
  console.log("  [PASS 3/3] End-to-End Staged Pipeline Canonical IR auto-normalization verified.");

  console.log("ALL 3 CANONICAL IR & ARCHITECTURE SUITES PASSED.");
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
