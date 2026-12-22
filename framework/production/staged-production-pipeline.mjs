/**
 * VF-Production: 3-Stage Progressive Production Pipeline (Animatic -> Blocking -> Final)
 * (`framework/production/staged-production-pipeline.mjs`)
 *
 * Unifies all cinema-finishing modules into a single gated studio pipeline with 3 tiers:
 *   - `draft`    : Fast Animatic / story-pacing preview
 *   - `standard` : Full QA + 5-view turnaround + Disney 12 principles + EBU R128 + SQLite review
 *   - `cinema`   : Everything in standard + Room Acoustics + Oklab .cube 3D LUT + OTIO/FCPXML
 *
 * Supports early exit at `--stage animatic` or `--stage blocking` so story and layout
 * are locked before spending heavy compute on Final finishing.
 */
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { resolveEmotionalTtsConfig } from "../audio/emotional-tts-providers.mjs";
import { buildEbuR128LoudnormFilter, resolveRoomAcousticProfile } from "../audio/audio-mastering.mjs";
import {
  applyDisney12PrinciplesToTransform,
  synthesizeTurnaroundViewLayers,
} from "../animation/turnaround-and-principles.mjs";
import { exportPostProdTimelines } from "../postprod/otio-fcpxml-exporter.mjs";
import { writeCubeLutFile } from "../postprod/cube-lut-grader.mjs";
import { StudioReviewStore } from "../studio/review-pipeline.mjs";
import { ProductionTelemetryStore, formatTelemetryMarkdown, resolveModelForRole } from "./production-telemetry.mjs";
import { runSurgicalAutoHealLoop } from "./surgical-auto-heal.mjs";
import { AssetFlywheelStore } from "./asset-flywheel.mjs";
import {
  adjudicateEscalatedReviewShots,
  auditCrossSceneArtistry,
  createDirectorVisionBible,
} from "./executive-director.mjs";
import {
  auditScriptContinuity,
  buildProductionCallSheet,
  evaluateBudgetCircuitBreaker,
  generateExecutiveWrapReport,
} from "./first-assistant-director.mjs";
import { CANONICAL_IR_VERSION, normalizeToCanonicalIR } from "../contracts/canonical-scene-ir.mjs";
import { CFIR_VERSION, compileToCanonicalFilmIR } from "../contracts/canonical-film-ir.mjs";
import {
  adaptFilmIRToRendererCapabilities,
  exportUniversalFilmPackage,
} from "../contracts/renderer-adapter.mjs";
import { solveFilmShotsWithCassowary } from "../compiler/semantic-camera-solver.mjs";
import { resolvePipelineRoute } from "../contracts/pipeline-architecture.mjs";

export const PRODUCTION_TIERS = {
  draft: {
    ttsProvider: "edge-tts",
    roomReverb: false,
    ebuR128: false,
    turnaround: false,
    disney12: false,
    lutPreset: null,
    exportOtio: false,
    initReviewDb: false,
    concurrency: 2,
  },
  standard: {
    ttsProvider: "auto",
    roomReverb: false,
    ebuR128: true,
    turnaround: true,
    disney12: true,
    lutPreset: null,
    exportOtio: false,
    initReviewDb: true,
    concurrency: 3,
  },
  cinema: {
    ttsProvider: "auto",
    roomReverb: true,
    ebuR128: true,
    turnaround: true,
    disney12: true,
    lutPreset: "storybook_gouache",
    exportOtio: true,
    initReviewDb: true,
    concurrency: 4,
  },
};

const STAGE_ORDER = { animatic: 1, blocking: 2, final: 3 };

export function resolveProductionTier(tierName = "standard") {
  const key = String(tierName || "standard").toLowerCase();
  if (!PRODUCTION_TIERS[key]) {
    throw new Error(`Unknown production tier '${tierName}'. Expected: draft | standard | cinema`);
  }
  return { name: key, ...PRODUCTION_TIERS[key] };
}

/**
 * Runs the 3-stage progressive production pipeline on a VF scene/project document.
 *
 * @param {object} sceneDoc - VF scene document (`{ title, shots: [...], audio_tracks?: [...] }`)
 * @param {{
 *   projectId?: string,
 *   outDir: string,
 *   tier?: "draft"|"standard"|"cinema",
 *   stage?: "animatic"|"blocking"|"final",
 *   inspectFn?: (doc: object) => Array<{ shotId: string, code: string, message: string }>,
 *   flywheelDbPath?: string,
 *   telemetryDbPath?: string,
 *   reviewDbPath?: string,
 *   lutPreset?: string,
 *   fps?: number,
 * }} opts
 */
export function runStagedProductionPipeline(rawSceneDoc, opts) {
  const outDir = path.resolve(opts.outDir);
  fs.mkdirSync(outDir, { recursive: true });

  // Single Source of Truth: normalize input into Canonical Scene IR v1 at pipeline entry
  const routeInfo = resolvePipelineRoute(opts.route || rawSceneDoc?.pipeline_route);
  const sceneDoc = normalizeToCanonicalIR({
    ...(rawSceneDoc || {}),
    pipeline_route: routeInfo.id,
  });

  const tierCfg = resolveProductionTier(opts.tier || "standard");
  const targetStage = String(opts.stage || "final").toLowerCase();
  if (!STAGE_ORDER[targetStage]) {
    throw new Error(`Unknown stage '${targetStage}'. Expected: animatic | blocking | final`);
  }
  const targetLevel = STAGE_ORDER[targetStage];
  const projectId = opts.projectId || sceneDoc.id || sceneDoc.title || "untitled_film";

  const telemetryDbPath = opts.telemetryDbPath || path.join(outDir, "production-telemetry.sqlite");
  const telemetry = new ProductionTelemetryStore(telemetryDbPath);
  const runId = telemetry.startRun(projectId, { tier: tierCfg.name, stage: targetStage });

  const result = {
    projectId,
    runId,
    irVersion: CANONICAL_IR_VERSION,
    pipelineRoute: routeInfo,
    tier: tierCfg.name,
    targetStage,
    completedStages: [],
    routingPolicy: {
      executive_director: resolveModelForRole("executive_director"),
      first_assistant_director: resolveModelForRole("first_assistant_director"),
      showrunner: resolveModelForRole("showrunner"),
      scene_writer: resolveModelForRole("scene_writer"),
      cinematographer: resolveModelForRole("cinematographer"),
      shot_healer: resolveModelForRole("shot_healer"),
    },
    visionBible: null,
    callSheet: null,
    animatic: null,
    blocking: null,
    final: null,
    artistryAudit: null,
    continuityAudit: null,
    adjudication: null,
    budgetGuard: null,
    executiveWrapReportPath: null,
    telemetryReportPath: null,
  };

  try {
    // ── PRE-STAGE 1: Executive Director Vision Bible & 1st AD Call Sheet ──
    const flywheel = opts.flywheelDbPath && fs.existsSync(opts.flywheelDbPath)
      ? new AssetFlywheelStore(opts.flywheelDbPath)
      : null;
    result.visionBible = createDirectorVisionBible(sceneDoc, { lutPreset: opts.lutPreset });
    result.callSheet = buildProductionCallSheet(sceneDoc, { flywheelStore: flywheel });
    fs.writeFileSync(path.join(outDir, "director-vision-bible.json"), JSON.stringify(result.visionBible, null, 2), "utf8");
    fs.writeFileSync(path.join(outDir, "call-sheet.json"), JSON.stringify(result.callSheet, null, 2), "utf8");

    // ── STAGE 1: ANIMATIC (Story pacing, narration ratio, TTS/Reverb plan, Asset Flywheel lookup) ──
    const t1 = performance.now();
    const shots = sceneDoc.shots || [];
    const totalDurationSec = Number(shots.reduce((acc, s) => acc + Number(s.duration || 0), 0).toFixed(2));
    const spokenShots = shots.filter((s) => Boolean(s.subtitle || s.narration || s.dialogue)).length;
    const narrationCoverage = shots.length > 0 ? Number((spokenShots / shots.length).toFixed(3)) : 0;
    const activeTts = resolveEmotionalTtsConfig(
      tierCfg.ttsProvider === "auto" ? process.env : { ...process.env, VF_TTS_PROVIDER: tierCfg.ttsProvider }
    );
    const roomAcoustics = shots.map((s) => ({
      shotId: s.id,
      profile: resolveRoomAcousticProfile(s.location || s.biome || "exterior"),
    }));

    let flywheelMatches = [];
    if (flywheel) {
      const queryText = [sceneDoc.title, ...shots.slice(0, 5).map((s) => s.location || s.biome || "")].filter(Boolean).join(" ");
      flywheelMatches = flywheel.searchReusableAssets(queryText, { limit: 5 });
    }

    result.animatic = {
      shotCount: shots.length,
      totalDurationSec,
      narrationCoverage,
      activeTtsProvider: activeTts.provider,
      roomAcousticProfiles: roomAcoustics,
      flywheelMatches,
    };
    fs.writeFileSync(path.join(outDir, "animatic-report.json"), JSON.stringify(result.animatic, null, 2), "utf8");
    result.completedStages.push("animatic");

    telemetry.recordEvent(runId, {
      department: "audio_engine",
      stage: "animatic",
      modelTier: "local",
      wallMs: performance.now() - t1,
      notes: `shots=${shots.length}, dur=${totalDurationSec}s, tts=${activeTts.provider}`,
    });

    if (targetLevel < STAGE_ORDER.blocking) {
      telemetry.finishRun(runId, "completed_animatic");
      const rep = telemetry.generateReport(runId);
      const repPath = path.join(outDir, "production-report.md");
      fs.writeFileSync(repPath, formatTelemetryMarkdown(rep), "utf8");
      result.telemetryReportPath = repPath;
      result.telemetry = rep;
      return result;
    }

    // ── STAGE 2: BLOCKING (Pure-Vector QA Gate + Surgical Auto-Heal + Review Store Escalation) ──
    const t2 = performance.now();
    const reviewDbPath = opts.reviewDbPath || path.join(outDir, "studio-review.sqlite");
    const reviewStore = tierCfg.initReviewDb ? new StudioReviewStore(reviewDbPath) : null;
    if (reviewStore) {
      reviewStore.syncShotsFromProject(sceneDoc);
    }

    const inspectFn = typeof opts.inspectFn === "function" ? opts.inspectFn : () => [];
    const healRes = runSurgicalAutoHealLoop(sceneDoc, inspectFn, {
      maxRounds: 2,
      reviewStore,
      telemetry: { store: telemetry, runId },
    });

    // 1st AD Script Supervisor continuity check & Executive Director adjudication for escalated shots
    result.continuityAudit = auditScriptContinuity(sceneDoc);
    result.adjudication =
      opts.enableDirectorAdjudication !== false && reviewStore && healRes.escalatedShots.length > 0
        ? adjudicateEscalatedReviewShots(sceneDoc, reviewStore)
        : { adjudicatedCount: 0, decisions: [] };

    result.blocking = {
      healed: healRes.healed,
      rounds: healRes.rounds,
      totalPatchesApplied: healRes.totalPatchesApplied,
      remainingErrorCount: healRes.remainingErrors.length,
      escalatedShots: healRes.escalatedShots,
      adjudicatedCount: result.adjudication.adjudicatedCount,
      continuityErrors: result.continuityAudit.errorCount,
      reviewDbPath: reviewStore ? reviewDbPath : null,
    };
    result.completedStages.push("blocking");

    telemetry.recordEvent(runId, {
      department: "qa_gate",
      stage: "blocking",
      modelTier: "local",
      wallMs: performance.now() - t2,
      qaPassed: healRes.healed,
      autoHeals: healRes.totalPatchesApplied,
      notes: `healed=${healRes.healed}, patches=${healRes.totalPatchesApplied}`,
    });

    if (targetLevel < STAGE_ORDER.final) {
      telemetry.finishRun(runId, healRes.healed ? "completed_blocking" : "blocking_needs_review");
      const rep = telemetry.generateReport(runId);
      const repPath = path.join(outDir, "production-report.md");
      fs.writeFileSync(repPath, formatTelemetryMarkdown(rep), "utf8");
      result.telemetryReportPath = repPath;
      result.telemetry = rep;
      return result;
    }

    // ── STAGE 3: FINAL (Turnaround + Disney 12 + EBU R128 + Oklab .cube LUT + OTIO/FCPXML) ──
    const t3 = performance.now();
    let turnaroundShotsApplied = 0;
    let disney12ShotsApplied = 0;

    for (const sh of shots) {
      if (tierCfg.turnaround && Array.isArray(sh.layers) && (sh.turnaround_view || typeof sh.relative_yaw_deg === "number")) {
        const ang = Math.abs(Number(sh.relative_yaw_deg ?? 0));
        const view = sh.turnaround_view || (ang >= 135 ? "back" : ang >= 65 ? "profile_r" : ang >= 25 ? "three_quarter_r" : "front");
        sh.layers = synthesizeTurnaroundViewLayers(sh.layers, view);
        turnaroundShotsApplied += 1;
      }
      if (tierCfg.disney12 && sh.actor_transform) {
        sh.actor_transform = applyDisney12PrinciplesToTransform(
          sh.actor_transform,
          sh.actor_placement || { is_moving: true, gesture: sh.action || "walk" },
          Number(sh.duration || 2.0)
        );
        disney12ShotsApplied += 1;
      }
    }

    const lutPreset = opts.lutPreset || tierCfg.lutPreset;
    let lutResult = null;
    if (lutPreset) {
      const lutOutPath = path.join(outDir, `${lutPreset}.cube`);
      lutResult = writeCubeLutFile(lutOutPath, lutPreset, { size: 17 });
    }

    let postProdResult = null;
    if (tierCfg.exportOtio) {
      postProdResult = exportPostProdTimelines(sceneDoc, outDir, { fps: Number(opts.fps || 24) });
    }

    const finalScenePath = path.join(outDir, `${projectId}.final.json`);
    fs.writeFileSync(finalScenePath, JSON.stringify(sceneDoc, null, 2), "utf8");

    // Compile decoupled Render-Agnostic Canonical Film IR v2 (CFIR) & Universal Film Package (UFP)
    const rawCfir = compileToCanonicalFilmIR({
      ...sceneDoc,
      lut_preset: lutPreset || result.visionBible?.recommendedLut || "storybook_gouache",
      director_notes: {
        hero_moment_ids: result.visionBible?.heroMomentIds || [],
        recommended_lut: lutPreset || result.visionBible?.recommendedLut || "storybook_gouache",
      },
      editorial: {
        otio_file: postProdResult?.otioPath ? path.basename(postProdResult.otioPath) : null,
        fcpxml_file: postProdResult?.fcpxmlPath ? path.basename(postProdResult.fcpxmlPath) : null,
        lut_file: lutResult?.outCubePath ? path.basename(lutResult.outCubePath) : null,
        master_audio_file: opts.masterAudioPath || null,
      },
    });
    for (const sh of rawCfir.shots) {
      if ((result.visionBible?.heroMomentIds || []).includes(sh.id)) {
        sh.is_hero_moment = true;
      }
    }
    const adapted = adaptFilmIRToRendererCapabilities(rawCfir, opts.rendererCapabilities || "previs");
    solveFilmShotsWithCassowary(adapted.cfir);
    const ufp = exportUniversalFilmPackage(adapted.cfir, outDir, {
      otioFile: postProdResult?.otioPath,
      fcpxmlFile: postProdResult?.fcpxmlPath,
      lutFile: lutResult?.outCubePath,
      masterAudioFile: opts.masterAudioPath,
    });

    result.final = {
      finalScenePath,
      cfirVersion: CFIR_VERSION,
      ufpManifestPath: ufp.manifestPath,
      cfirPath: ufp.cfirPath,
      capabilityAdaptations: adapted.adaptations,
      turnaroundShotsApplied,
      disney12ShotsApplied,
      ebuR128Filter: tierCfg.ebuR128 ? buildEbuR128LoudnormFilter() : null,
      lut: lutResult,
      postProd: postProdResult,
    };
    result.completedStages.push("final");

    telemetry.recordEvent(runId, {
      department: "compiler_engine",
      stage: "final",
      modelTier: "local",
      wallMs: performance.now() - t3,
      notes: `turnaround=${turnaroundShotsApplied}, disney12=${disney12ShotsApplied}, lut=${lutPreset || "none"}, otio=${Boolean(postProdResult)}`,
    });

    telemetry.finishRun(runId, healRes.healed || result.adjudication.adjudicatedCount > 0 ? "completed" : "completed_with_review_notes");
    const rep = telemetry.generateReport(runId);
    result.artistryAudit = auditCrossSceneArtistry(sceneDoc, result.visionBible);
    result.budgetGuard = evaluateBudgetCircuitBreaker(rep, opts.budgetLimits);

    const repPath = path.join(outDir, "production-report.md");
    fs.writeFileSync(repPath, formatTelemetryMarkdown(rep), "utf8");
    const wrapPath = path.join(outDir, "executive-wrap-report.md");
    fs.writeFileSync(
      wrapPath,
      generateExecutiveWrapReport({
        projectId,
        visionBible: result.visionBible,
        artistryAudit: result.artistryAudit,
        callSheet: result.callSheet,
        continuityAudit: result.continuityAudit,
        budgetGuard: result.budgetGuard,
        adjudication: result.adjudication,
        telemetryReport: rep,
      }),
      "utf8"
    );
    result.executiveWrapReportPath = wrapPath;
    result.telemetryReportPath = repPath;
    result.telemetry = rep;
    return result;
  } catch (err) {
    telemetry.finishRun(runId, "failed");
    throw err;
  }
}
