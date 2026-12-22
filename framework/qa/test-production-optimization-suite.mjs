#!/usr/bin/env node
/**
 * VF-QA: Production Workflow Optimization Suite
 * (`framework/qa/test-production-optimization-suite.mjs`)
 *
 * Verifies all 6 production-process optimizations:
 *   1. Production Telemetry SQLite Ledger + Model Tiering Router (cost savings calculation)
 *   2. Semantic Asset Reuse Flywheel (QA gate enforcement + zh-CN/EN search + reuse tracking)
 *   3. Surgical Auto-Heal Loop (targeted single-shot patch + StudioReviewStore escalation)
 *   4. Overlapped Streaming Scene Pipeline (BatchRenderQueue concurrency speedup + concat list)
 *   5. 3-Stage Progressive Production Pipeline (Animatic -> Blocking -> Final + Cinema tier)
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  ProductionTelemetryStore,
  formatTelemetryMarkdown,
  resolveModelForRole,
} from "../production/production-telemetry.mjs";
import { AssetFlywheelStore } from "../production/asset-flywheel.mjs";
import { runSurgicalAutoHealLoop } from "../production/surgical-auto-heal.mjs";
import { runStreamingScenePipeline } from "../production/streaming-scene-pipeline.mjs";
import { runStagedProductionPipeline } from "../production/staged-production-pipeline.mjs";
import { StudioReviewStore } from "../studio/review-pipeline.mjs";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vf-prod-opt-"));
console.log("# VF-QA: Production Workflow Optimization Suite");

try {
  // ── 1. Production Telemetry & Model Tiering ──
  const showrunnerRoute = resolveModelForRole("showrunner", { budgetMode: "balanced" });
  const writerRoute = resolveModelForRole("scene_writer", { budgetMode: "balanced" });
  const camRoute = resolveModelForRole("cinematographer", { budgetMode: "economy" });
  assert.equal(showrunnerRoute.tier, "pro");
  assert.equal(writerRoute.tier, "medium");
  assert.equal(camRoute.tier, "flash");

  const telDb = path.join(tmpDir, "telemetry.sqlite");
  const telStore = new ProductionTelemetryStore(telDb);
  const runId = telStore.startRun("demo_fairy_tale", { tier: "cinema", stage: "final" });
  telStore.recordEvent(runId, { department: "showrunner", stage: "animatic", modelTier: "pro", promptTokens: 2000, completionTokens: 800, wallMs: 1200 });
  telStore.recordEvent(runId, { department: "scene_writer", stage: "animatic", modelTier: "medium", promptTokens: 6000, completionTokens: 3000, wallMs: 1800, cacheHits: 4, cacheMisses: 2 });
  telStore.recordEvent(runId, { department: "cinematographer", stage: "blocking", modelTier: "flash", promptTokens: 8000, completionTokens: 4000, wallMs: 900 });
  telStore.recordEvent(runId, { department: "qa_gate", stage: "blocking", modelTier: "local", wallMs: 120, qaPassed: true, autoHeals: 1 });
  telStore.finishRun(runId, "completed");

  const telReport = telStore.generateReport(runId);
  assert.equal(telReport.totals.totalTokens, 23800);
  assert.ok(telReport.totals.estimatedCostSavingsPct > 55, `Expected >55% savings, got ${telReport.totals.estimatedCostSavingsPct}%`);
  assert.ok(telReport.totals.cacheHitRate > 0.65);
  const md = formatTelemetryMarkdown(telReport);
  assert.ok(md.includes("Production Telemetry Report"));
  console.log(`  [PASS 1/5] Production Telemetry & Model Tiering verified (savings=${telReport.totals.estimatedCostSavingsPct}%).`);

  // ── 2. Semantic Asset Reuse Flywheel ──
  const fwDb = path.join(tmpDir, "flywheel.sqlite");
  const fw = new AssetFlywheelStore(fwDb);
  assert.throws(
    () => fw.publishApprovedAsset({ assetId: "bad_asset", kind: "actor", name: "Broken", filePath: "x.svg", qaPassed: false }),
    /qaPassed must be true/
  );
  fw.publishApprovedAsset({
    assetId: "stage_forest_cottage",
    kind: "stage",
    name: "童话森林木屋",
    style: "storybook",
    biome: "forest_cottage",
    tags: ["森林", "木屋", "壁炉", "fairy_tale"],
    filePath: "prefabs/stages/forest_cottage.svg",
    variantSlots: ["season", "lighting", "palette"],
    qaPassed: true,
    sourceProject: "snow_white",
  });
  fw.publishApprovedAsset({
    assetId: "actor_royal_princess",
    kind: "actor",
    name: "古典童话公主骨骼",
    style: "storybook",
    biome: "castle",
    tags: ["公主", "裙装", "hero_rig"],
    filePath: "prefabs/actors/royal_princess.svg",
    variantSlots: ["wardrobe", "hair_color"],
    qaPassed: true,
    sourceProject: "snow_white",
  });

  const hits = fw.searchReusableAssets("森林木屋", { kind: "stage" });
  assert.equal(hits.length, 1);
  assert.equal(hits[0].assetId, "stage_forest_cottage");
  const reuse = fw.recordReuse("stage_forest_cottage", "hansel_and_gretel", "autumn_palette");
  assert.equal(reuse.reuseCount, 1);
  assert.equal(fw.getFlywheelStats().totalAssets, 2);
  console.log("  [PASS 2/5] Semantic Asset Reuse Flywheel verified (QA gate + zh-CN search + reuse tracking).");

  // ── 3. Surgical Auto-Heal Loop + StudioReviewStore Escalation ──
  const reviewDb = path.join(tmpDir, "heal-review.sqlite");
  const reviewStore = new StudioReviewStore(reviewDb);
  const healDoc = {
    title: "Heal Test",
    shots: [
      { id: "S01", duration: 3.0, camera: { zoom: 1.0 }, layers: [] }, // clean shot, must remain untouched
      {
        id: "S02",
        duration: 4.0,
        camera: { zoom: 1.3 },
        layers: [
          { id: "arm_left", z_index: 1 },
          { id: "flame", deform: { pivot: [0, 0] }, bounds: { minX: 100, maxX: 140, minY: 200, maxY: 260 } },
        ],
      },
      { id: "S03", duration: 2.5, camera: { zoom: 1.0 }, layers: [] }, // unfixable structural issue -> escalate
    ],
  };

  const inspectDoc = (doc) => {
    const errs = [];
    const s2 = doc.shots.find((s) => s.id === "S02");
    if (Number(s2.camera.zoom) > 1.2) errs.push({ shotId: "S02", code: "CrownClipped", message: "Top of head clipped" });
    const arm = s2.layers.find((l) => l.id === "arm_left");
    if (arm.z_index < 3) errs.push({ shotId: "S02", code: "OneArmOccluded", message: "Back arm buried" });
    const flame = s2.layers.find((l) => l.id === "flame");
    if (flame.deform.pivot[0] === 0) errs.push({ shotId: "S02", code: "DeformPivotDrift", message: "Origin pivot drift" });
    errs.push({ shotId: "S03", code: "UnknownDirectorConflict", message: "Needs manual director rewrite" });
    return errs;
  };

  const healRes = runSurgicalAutoHealLoop(healDoc, inspectDoc, { maxRounds: 2, reviewStore });
  assert.equal(healRes.healed, false);
  assert.equal(healRes.totalPatchesApplied, 3);
  assert.equal(healRes.remainingErrors.length, 1);
  assert.equal(healRes.remainingErrors[0].shotId, "S03");
  assert.deepEqual(healRes.escalatedShots, ["S03"]);
  assert.equal(healDoc.shots[0]._healed_framing, undefined, "Clean shot S01 must not be mutated");
  assert.equal(reviewStore.getShot("S03").status, "changes_requested");
  console.log("  [PASS 3/5] Surgical Auto-Heal Loop + StudioReviewStore escalation verified.");

  // ── 4. Overlapped Streaming Scene Pipeline ──
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const streamOutDir = path.join(tmpDir, "stream-out");
  const streamRes = await runStreamingScenePipeline(
    [
      { sceneId: "sc01" },
      { sceneId: "sc02" },
      { sceneId: "sc03" },
      { sceneId: "sc04" },
    ],
    {
      queueDbPath: path.join(tmpDir, "stream-queue.sqlite"),
      outDir: streamOutDir,
      concurrency: 3,
      handlers: {
        audio: async () => { await sleep(20); return { ok: true }; },
        compile: async () => { await sleep(20); return { ok: true }; },
        qaHeal: async () => { await sleep(10); return { healed: true }; },
        render: async (sc) => {
          await sleep(20);
          const p = path.join(streamOutDir, `${sc.sceneId}.mp4`);
          fs.mkdirSync(streamOutDir, { recursive: true });
          fs.writeFileSync(p, "mock-mp4");
          return { chunkPath: p };
        },
      },
    }
  );
  assert.equal(streamRes.ok, true);
  assert.equal(streamRes.scenesCompleted, 4);
  assert.ok(streamRes.overlapSpeedup > 1.3, `Expected parallel speedup >1.3x, got ${streamRes.overlapSpeedup}x`);
  assert.ok(fs.existsSync(streamRes.concatManifest.listPath));
  assert.ok(streamRes.concatManifest.ffmpegConcatArgs.includes("-af"));
  console.log(`  [PASS 4/5] Overlapped Streaming Scene Pipeline verified (speedup=${streamRes.overlapSpeedup}x).`);

  // ── 5. 3-Stage Progressive Production Pipeline (Animatic -> Blocking -> Final Cinema) ──
  const sampleScene = {
    id: "cinderella_test",
    title: "森林木屋奇遇",
    shots: [
      {
        id: "S01",
        duration: 3.5,
        location: "cottage",
        subtitle: "很久以前，森林木屋里住着一位善良的姑娘。",
        relative_yaw_deg: 180,
        layers: [
          { id: "head_eyes", slot: "eyes", transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 5 } },
          { id: "hair_back", transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 1 } },
        ],
        actor_transform: {
          position: { keyframes: [[0, [100, 300]], [1.5, [350, 300]]] },
          scale: [1, 1],
          rotation: 0,
        },
      },
      {
        id: "S02",
        duration: 2.5,
        location: "cathedral",
        subtitle: "大厅的钟声敲响了。",
        relative_yaw_deg: 0,
        layers: [{ id: "head_face", role: "face", z_index: 5, visible: true }],
      },
    ],
    audio_tracks: [{ id: "narr", path: "narr.mp3", start: 0, duration: 6.0 }],
  };

  // Stage 1 only (Animatic)
  const animRes = runStagedProductionPipeline(structuredClone(sampleScene), {
    outDir: path.join(tmpDir, "stage-animatic"),
    tier: "draft",
    stage: "animatic",
    flywheelDbPath: fwDb,
  });
  assert.deepEqual(animRes.completedStages, ["animatic"]);
  assert.equal(animRes.blocking, null);
  assert.equal(animRes.final, null);
  assert.ok(animRes.animatic.flywheelMatches.length >= 1, "Animatic stage should surface flywheel matches");

  // Full Stage 3 (Final Cinema Tier)
  const cinemaOutDir = path.join(tmpDir, "stage-cinema");
  const finalRes = runStagedProductionPipeline(structuredClone(sampleScene), {
    outDir: cinemaOutDir,
    tier: "cinema",
    stage: "final",
    flywheelDbPath: fwDb,
  });
  assert.deepEqual(finalRes.completedStages, ["animatic", "blocking", "final"]);
  assert.equal(finalRes.final.turnaroundShotsApplied, 2);
  assert.equal(finalRes.final.disney12ShotsApplied, 1);
  assert.ok(finalRes.final.ebuR128Filter.includes("loudnorm=I=-16"));
  assert.ok(fs.existsSync(finalRes.final.lut.outCubePath));
  assert.ok(fs.existsSync(finalRes.final.postProd.otioPath));
  assert.ok(fs.existsSync(finalRes.final.postProd.fcpxmlPath));
  assert.ok(fs.existsSync(finalRes.blocking.reviewDbPath));
  assert.ok(fs.existsSync(finalRes.telemetryReportPath));
  console.log("  [PASS 5/5] 3-Stage Progressive Pipeline (Animatic/Blocking/Final Cinema) verified.");

  console.log("ALL 5 PRODUCTION WORKFLOW OPTIMIZATION SUITES PASSED.");
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
