#!/usr/bin/env node
/**
 * VF-QA: Executive Director & First Assistant Director (1st AD) Suite
 * (`framework/qa/test-director-and-first-ad-suite.mjs`)
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  adjudicateEscalatedReviewShots,
  auditCrossSceneArtistry,
  createDirectorVisionBible,
} from "../production/executive-director.mjs";
import {
  auditScriptContinuity,
  buildProductionCallSheet,
  evaluateBudgetCircuitBreaker,
} from "../production/first-assistant-director.mjs";
import { runStagedProductionPipeline } from "../production/staged-production-pipeline.mjs";
import { StudioReviewStore } from "../studio/review-pipeline.mjs";
import { AssetFlywheelStore } from "../production/asset-flywheel.mjs";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vf-exec-dir-"));
console.log("# VF-QA: Executive Director & First Assistant Director (1st AD) Suite");

try {
  // ── 1. Executive Director Vision Bible & Cross-Scene Artistry Audit ──
  const flawedFilm = {
    id: "test_epic",
    title: "Test Epic",
    shots: [
      { id: "S01", duration: 2.0, mood: "neutral", location: "cottage" },
      { id: "S02", duration: 2.0, mood: "neutral", location: "cottage" },
      { id: "S03", duration: 2.0, mood: "neutral", location: "cottage" },
      { id: "S04", duration: 2.0, mood: "neutral", location: "cottage" },
      { id: "S05", duration: 2.0, mood: "neutral", location: "cottage" }, // 5-shot tonal monotony
      { id: "S06", duration: 4.5, mood: "fury", location: "throne_hall", shot_size: "WS" }, // slow climax & unemphasized hero moment
      { id: "S07", duration: 4.2, mood: "ominous", location: "throne_hall", shot_size: "WS" },
    ],
  };

  const vision = createDirectorVisionBible(flawedFilm);
  assert.ok(vision.heroMomentIds.includes("S06"), "Climax fury shot S06 should be picked as Hero Moment");
  const artistry = auditCrossSceneArtistry(flawedFilm, vision);
  const codes = new Set(artistry.notes.map((n) => n.code));
  assert.ok(codes.has("InvertedPacingCurve"), "Should catch inverted pacing curve");
  assert.ok(codes.has("TonalMonotony"), "Should catch 5-shot tonal monotony");
  assert.ok(codes.has("UnderemphasizedHeroMoment"), "Should catch underemphasized Hero Moment");
  assert.ok(artistry.artistryScore < 70);
  console.log(`  [PASS 1/4] Executive Director Vision Bible & Cross-Scene Artistry Audit verified (score=${artistry.artistryScore}/100).`);

  // ── 2. Executive Director Escalation Adjudication ──
  const reviewDb = path.join(tmpDir, "review.sqlite");
  const reviewStore = new StudioReviewStore(reviewDb);
  reviewStore.syncShotsFromProject(flawedFilm);
  reviewStore.transitionShotStatus("S06", "SUBMIT");
  reviewStore.transitionShotStatus("S06", "REQUEST_CHANGES");

  const adj = adjudicateEscalatedReviewShots(flawedFilm, reviewStore);
  assert.equal(adj.adjudicatedCount, 1);
  assert.equal(adj.decisions[0].shotId, "S06");
  assert.equal(adj.decisions[0].newStatus, "approved");
  assert.equal(flawedFilm.shots.find((s) => s.id === "S06").shot_size, "OTS");
  console.log("  [PASS 2/4] Executive Director escalation adjudication -> Wide OTS & APPROVED verified.");

  // ── 3. First Assistant Director (1st AD): Call Sheet, Script Continuity & Budget Circuit Breaker ──
  const fwDb = path.join(tmpDir, "fw.sqlite");
  const fw = new AssetFlywheelStore(fwDb);
  fw.publishApprovedAsset({
    assetId: "stage_throne_hall",
    kind: "stage",
    name: "Throne Hall",
    biome: "throne_hall",
    tags: ["throne_hall", "castle"],
    filePath: "prefabs/throne.svg",
    qaPassed: true,
  });

  const continuityFilm = {
    id: "cont_test",
    shots: [
      {
        id: "S01",
        scene_id: "sc01",
        location: "throne_hall",
        actors: ["a", "b", "c", "d"],
        mood: "fury",
        exit_direction: "right",
        time_of_day: "day",
        wardrobe_map: { hero: "blue_gown" },
      },
      {
        id: "S02",
        scene_id: "sc01",
        location: "throne_hall",
        actors: ["a"],
        entry_direction: "right", // violation: should enter from left
        time_of_day: "night",     // violation: abrupt day->night inside sc01
        wardrobe_map: { hero: "red_cloak" }, // violation: wardrobe swap inside sc01
      },
    ],
  };

  const callSheet = buildProductionCallSheet(continuityFilm, { flywheelStore: fw });
  assert.equal(callSheet.highRiskBlocks, 1);
  assert.equal(callSheet.scheduleBlocks[0].riskLevel, "high");
  assert.ok(callSheet.scheduleBlocks[0].flywheelHits.includes("stage_throne_hall"));

  const contAudit = auditScriptContinuity(continuityFilm);
  const contCodes = new Set(contAudit.violations.map((v) => v.code));
  assert.equal(contAudit.passed, false);
  assert.ok(contCodes.has("ScreenDirectionBreak"));
  assert.ok(contCodes.has("TimeOfDayJump"));
  assert.ok(contCodes.has("WardrobeContinuityBreak"));

  const greenGuard = evaluateBudgetCircuitBreaker({ totals: { totalTokens: 20000, totalAutoHeals: 1, wallMs: 5000 } });
  const amberGuard = evaluateBudgetCircuitBreaker({ totals: { totalTokens: 210000, totalAutoHeals: 2, wallMs: 5000 } });
  const trippedGuard = evaluateBudgetCircuitBreaker({ totals: { totalTokens: 260000, totalAutoHeals: 2, wallMs: 5000 } });
  assert.equal(greenGuard.status, "green");
  assert.equal(amberGuard.status, "amber");
  assert.equal(trippedGuard.status, "tripped");
  console.log("  [PASS 3/4] 1st AD Call Sheet, Script Supervisor Continuity & Budget Circuit Breaker verified.");

  // ── 4. End-to-End Integration inside Staged Production Pipeline ──
  const outDir = path.join(tmpDir, "pipeline-out");
  const pipeRes = runStagedProductionPipeline(structuredClone(continuityFilm), {
    outDir,
    tier: "standard",
    stage: "final",
    flywheelDbPath: fwDb,
    inspectFn: () => [{ shotId: "S02", code: "UnfixableConflict", message: "Escalate to Executive Director" }],
  });
  assert.equal(pipeRes.adjudication.adjudicatedCount, 1);
  assert.ok(fs.existsSync(path.join(outDir, "director-vision-bible.json")));
  assert.ok(fs.existsSync(path.join(outDir, "call-sheet.json")));
  assert.ok(fs.existsSync(pipeRes.executiveWrapReportPath));
  const wrapMd = fs.readFileSync(pipeRes.executiveWrapReportPath, "utf8");
  assert.ok(wrapMd.includes("Executive Wrap Report"));
  assert.ok(wrapMd.includes("Producer Decisions Needed"));
  console.log("  [PASS 4/4] End-to-End Executive Director & 1st AD integration in Staged Pipeline verified.");

  console.log("ALL 4 EXECUTIVE DIRECTOR & 1ST AD SUITES PASSED.");
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
