/**
 * VF-QA: BlenderCLI 5.4+ Persistent `--stream` 3D -> 2D Production Pipeline E2E Test
 * (`framework/qa/test-blender-stream-pipeline.mjs`)
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveBlenderBinary, renderCanonicalShotsWithBlender } from "../blender/blender-toon-bridge.mjs";
import { PIPELINE_ROUTES } from "../contracts/pipeline-architecture.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKS_ROOT = path.resolve(__dirname, "..", "..");
const SAMPLE_VRM = path.join(WORKS_ROOT, "assets", "vrm", "sample_vrm1.vrm");
const OUT_DIR = path.join(WORKS_ROOT, "outputs", "qa-blender-stream");

async function main() {
  // 1. Verify BlenderCLI 5.4+ resolution & canonical trunk registration
  const bin = resolveBlenderBinary();
  assert.ok(fs.existsSync(bin), `Blender binary must exist: ${bin}`);
  assert.ok(PIPELINE_ROUTES.rig3d_to_vector.modules.includes("framework/blender/"), "framework/blender/ must be registered in canonical trunk");
  console.log(`[PASS] 1. Blender binary resolved: ${bin}`);

  // 2. Build a 3-shot Canonical Scene IR sample (FS gesture + MCU happy dialogue + CU surprised)
  const sampleDoc = {
    id: "qa_blender_stream_demo",
    title: "QA BlenderCLI Stream Demo",
    canvas: { width: 960, height: 540 },
    shots: [
      {
        id: "S01",
        scene_id: "sc01",
        shot_size: "FS",
        mood: "calm",
        intensity: 0.8,
        relative_yaw_deg: 16,
        actors: [{ id: "heroine", pose: "gesture" }],
      },
      {
        id: "S02",
        scene_id: "sc01",
        shot_size: "MCU",
        mood: "joyful",
        intensity: 0.95,
        relative_yaw_deg: -14,
        dialogue: "Hello from BlenderCLI 5.4!",
        actors: [{ id: "heroine", pose: "talk" }],
      },
      {
        id: "S03",
        scene_id: "sc01",
        shot_size: "CU",
        mood: "surprised",
        intensity: 0.9,
        relative_yaw_deg: 8,
        actors: [{ id: "heroine", pose: "relaxed" }],
      },
    ],
  };

  const { ir, manifest, manifestPath } = await renderCanonicalShotsWithBlender(sampleDoc, {
    defaultVrmPath: SAMPLE_VRM,
    outDir: OUT_DIR,
    width: 960,
    height: 540,
    lineThickness: 1.4,
  });

  assert.equal(manifest.shot_count, 3, "Must render all 3 shots");
  assert.ok(fs.existsSync(manifestPath), "Manifest file must exist");

  // 3. Verify model memory caching on shots 2 & 3, VRMC_node_constraint solving, and BlendShape expressions
  assert.equal(manifest.shots[0].model_cached, false, "Shot 1 loads model into memory");
  assert.equal(manifest.shots[1].model_cached, true, "Shot 2 must reuse cached model in --stream worker");
  assert.equal(manifest.shots[2].model_cached, true, "Shot 3 must reuse cached model in --stream worker");
  assert.ok(manifest.shots[0].constraints_solved >= 10, `Expected >=10 VRM1 constraints solved, got ${manifest.shots[0].constraints_solved}`);
  assert.ok(manifest.shots[1].expressions_applied.some((e) => e.startsWith("happy:")), "Shot 2 must apply happy BlendShape");
  assert.ok(manifest.shots[1].expressions_applied.some((e) => e.startsWith("oh:") || e.startsWith("aa:") || e.startsWith("ee:") || e.startsWith("ih:") || e.startsWith("ou:")), "Shot 2 with dialogue must apply lip-sync viseme");
  assert.ok(manifest.shots[2].expressions_applied.some((e) => e.startsWith("surprised:")), "Shot 3 must apply surprised BlendShape");

  for (const s of manifest.shots) {
    assert.ok(fs.existsSync(s.out_png), `PNG must exist: ${s.out_png}`);
    assert.ok(fs.statSync(s.out_png).size > 10_000, `PNG must be non-empty: ${s.out_png}`);
  }

  // 4. Verify Canonical Scene IR enrichment
  for (const shot of ir.shots) {
    const celLayer = shot.layers.find((l) => l.render_backend === "blender_cli_cel_2d");
    assert.ok(celLayer, `Shot ${shot.id} must have blender_cli_cel_2d layer`);
  }

  console.log(`[PASS] 2. 3-shot persistent --stream render succeeded (${manifest.shots.map((s) => `${s.shot_id}:${s.render_ms}ms[cached=${s.model_cached}]`).join(", ")})`);
  console.log(`[PASS] 3. VRMC_node_constraint solved=${manifest.shots[0].constraints_solved}, expressions=${JSON.stringify(manifest.shots.map((s) => s.expressions_applied))}`);
  console.log(`[PASS] 4. Blender version=${manifest.shots[0].blender_version} | ALL CHECKS PASSED`);
}

main().catch((err) => {
  console.error("[FAIL]", err);
  process.exit(1);
});
