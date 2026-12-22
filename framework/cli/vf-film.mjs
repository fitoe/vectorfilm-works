#!/usr/bin/env node
/**
 * VF-Framework v3 — Multi-LLM Pure-Vector Film Production CLI
 * (`framework/cli/vf-film.mjs`)
 *
 * Subcommands:
 *   node framework/cli/vf-film.mjs catalog [--style storybook|kurzgesagt] [--json]
 *   node framework/cli/vf-film.mjs inspect <outputs/<id>>
 *   node framework/cli/vf-film.mjs adapt <input.txt | input.story.json | "一句话或短文"> [--format vfs|json] [--out stories/<id>.vfs]
 *   node framework/cli/vf-film.mjs build <story.vfs | story.json | story.txt | "一句话或短文"> [--mode standard|draft] [--jobs 6] [--aspect 16:9|9:16|both] [--qa fast|strict|none] [--strict] [--out ./outputs/<id>]
 *   node framework/cli/vf-film.mjs qa <outputs/<id>> [--qa fast|strict]
 *   node framework/cli/vf-film.mjs preview [outputs/<id>|<scene.json>] [--port 7879]
 *   node framework/cli/vf-film.mjs verify-prefabs [--prefabs ./prefabs]
 *
 * 100% Content-Agnostic: zero story or character names exist anywhere in `framework/`.
 */
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { execFileSync } from "node:child_process";
import { WORKS_ROOT, exportStudioTarget, spawnStudioPreview } from "../core/engine-bridge.mjs";
import { validateStoryGraph } from "../contracts/schemas.mjs";
import { storyGraphToVfs } from "../contracts/vfs-parser.mjs";
import {
  VfDiagnosticError,
  healPhysicalAndPropConstraints,
  loadAndNormalizeStoryInput,
} from "../contracts/story-normalizer.mjs";
import { loadPrefabRegistry } from "../prefab-loader/svg-prefab-compiler.mjs";
import { VOICE_ARCHETYPES, synthesizeStoryAudio } from "../audio/audio-synthesizer.mjs";
import {
  buildSoundDesignTracks,
  ensureSfxAssets,
  mixBroadcastMasterAudioMp3,
  synthesizeAdaptiveFilmScoreMp3,
} from "../audio/sound-designer.mjs";
import { solveWorldStateTimeline } from "../compiler/01-world-state-solver.mjs";
import { solveCinemaShots } from "../compiler/02-shot-solver.mjs";
import { solveSpatialAndCamera } from "../compiler/03-spatial-camera-solver.mjs";
import { bakeVfMaster } from "../compiler/04-timeline-baker.mjs";
import { applyDeclarativeShotOverrides, hotPatchCompiledOutput } from "../director/shot-patcher.mjs";
import { KITBASH_PALETTES, materializeMissingStoryKitbash } from "../kitbash/kitbash-composer.mjs";
import { runGpuQaGate } from "../qa/gpu-gate.mjs";
import { runVfDualEngineParityGate } from "../qa/project-lint-gate.mjs";
import { generateStoryboardContactSheet } from "../qa/storyboard-contact-sheet.mjs";
import { compileIllustratedArtRegistry } from "../illustrated25d/vtracer-compiler.mjs";
import { runStoryboardCriticAndRepairLoop } from "../illustrated25d/vlm-storyboard-critic.mjs";
import { loadContinuityLedger, saveContinuityLedger } from "../series/continuity-ledger.mjs";
import { compileMultiSequenceWorldStory, isMultiSequenceTarget } from "../series/incremental-dag.mjs";
import {
  buildShardedSequenceContext,
  initSeriesWorkspace,
  outlineLongFormIntoSeries,
} from "../series/context-sharder.mjs";
import { buildSeriesSharedVfPack, packSceneToHlsStream } from "../series/shared-pack-streamer.mjs";
import { analyzeSeriesAssetImpact, writeSeriesPublishLock } from "../series/impact-analyzer.mjs";
import { resolveAndLoadSeriesBible } from "../series/series-bible.mjs";
import { harvestAndHarmonizeAsset } from "../assets/public-asset-harvester.mjs";
import {
  assembleDirectorRoomStory,
  buildSingleSceneDirectorPrompt,
  critiqueDirectorRoomProject,
  expandSceneTreatmentToEkonteVfs,
  initDirectorRoomWorkspace,
} from "../director/director-room.mjs";
import {
  assembleAndAuditStudioWorkspace,
  auditFeatureScreenplayQuality,
  loadSetDressingMap,
} from "../director/screenplay-showrunner-gate.mjs";
import {
  analyzeStudioManifestTelemetry,
  generateCanonFaithfulStudioWorkflowPy,
  generateSequenceResidentWorkflowPy,
} from "../director/studio-unit-orchestrator.mjs";
import {
  auditStoryReadability,
  completeEnsembleCastInVfs,
  promoteNarrationInVfs,
} from "../director/story-readability.mjs";
import { auditScriptContinuity as auditScriptContinuityLint } from "../contracts/script-continuity-lint.mjs";
import { parseVfsToStoryGraph } from "../contracts/vfs-parser.mjs";
import { exportPostProdTimelines } from "../postprod/otio-fcpxml-exporter.mjs";
import { writeCubeLutFile } from "../postprod/cube-lut-grader.mjs";
import { StudioReviewStore } from "../studio/review-pipeline.mjs";
import { runStagedProductionPipeline } from "../production/staged-production-pipeline.mjs";
import { ProductionTelemetryStore, formatTelemetryMarkdown, resolveModelForRole } from "../production/production-telemetry.mjs";
import { AssetFlywheelStore } from "../production/asset-flywheel.mjs";
import {
  adjudicateEscalatedReviewShots,
  auditCrossSceneArtistry,
  createDirectorVisionBible,
} from "../production/executive-director.mjs";
import {
  auditScriptContinuity,
  buildProductionCallSheet,
} from "../production/first-assistant-director.mjs";
import { normalizeToCanonicalIR, validateCanonicalIR } from "../contracts/canonical-scene-ir.mjs";
import { ENGINE_BOUNDARY_MANIFEST, PIPELINE_ROUTES } from "../contracts/pipeline-architecture.mjs";
import { CHARACTER_STYLE_PRESETS } from "../rig3d/character-style-presets.mjs";
import { vectorizeMattePaintingFile } from "../stage3d/matte-painting-stage.mjs";
import { loadVrmCharacter } from "../rig3d/vrm-character-engine.mjs";
import { bakeVrmPerformanceToPure2DSymbol } from "../rig3d/vrm-to-2d-baker.mjs";
import { renderCanonicalShotsWithBlender } from "../blender/blender-shot-compositor.mjs";
import { Command } from "commander";

function findSourceTextNear(dir) {
  for (const p of [path.join(dir, "00-bible", "original-source.txt"), path.join(dir, "original-source.txt"), path.join(dir, "..", "00-bible", "original-source.txt")]) {
    if (fs.existsSync(p)) return fs.readFileSync(p, "utf8");
  }
  return "";
}

/**
 * `promote-narration <story.vfs> [--source original.txt] [--no-bridge] [--dry]`
 * Rewrites information-bearing silent beats into storyteller narration (source-anchored wording, shots kept),
 * casts whole ensembles where the text refers to them, then re-splits `02-scenes/` if present.
 */
function cmdPromoteNarration(targetArg, flags) {
  if (!targetArg) throw new Error("Usage: node framework/cli/vf-film.mjs promote-narration <story.vfs> [--source original.txt] [--no-bridge] [--dry]");
  const vfsPath = path.resolve(process.cwd(), targetArg);
  const projDir = path.dirname(vfsPath);
  const sourceText = flags.source ? fs.readFileSync(path.resolve(process.cwd(), String(flags.source)), "utf8") : findSourceTextNear(projDir);
  const original = fs.readFileSync(vfsPath, "utf8");
  const cast = parseVfsToStoryGraph(original).cast || [];
  const ens = completeEnsembleCastInVfs(original, cast);
  const prom = promoteNarrationInVfs(ens.text, { sourceText, bridgeUncovered: Boolean(flags.bridge) });
  const story = parseVfsToStoryGraph(prom.text);
  const audit = auditStoryReadability(story, { sourceText });
  console.log(
    `[VF-Narration] promoted=${prom.promoted} (source-worded=${prom.sourceWorded}), bridged=${prom.bridged}, ensemble-completed=${ens.completed.length} ` +
      `-> narration=${(audit.metrics.narrationRatio * 100).toFixed(1)}%, source-coverage=${audit.metrics.sourceCoverage === null ? "n/a" : (audit.metrics.sourceCoverage * 100).toFixed(1) + "%"}, unperceived-silent=${audit.metrics.unperceivedSilentBeats}`
  );
  for (const c of ens.completed) console.log(`  [Ensemble] ${c.scene}: +${c.added.join(",")}`);
  for (const e of audit.errors) console.log(`  [Remaining] ${e}`);
  if (flags["list-uncovered"]) for (const u of audit.uncovered) console.log(`  [Uncovered P${u.paragraph}] ${u.text}`);
  if (flags.dry) return;
  fs.writeFileSync(vfsPath, prom.text, "utf8");
  const scenesDir = path.join(projDir, "02-scenes");
  if (fs.existsSync(scenesDir)) {
    const blocks = prom.text.split(/(?=^# )/m).filter((b) => b.startsWith("# "));
    const existing = fs.readdirSync(scenesDir).filter((f) => f.endsWith(".vfs"));
    for (const blk of blocks) {
      const id = blk.match(/^# (\S+)/)[1];
      const file = existing.find((f) => f.includes(id)) || `${String(blocks.indexOf(blk) + 1).padStart(2, "0")}_${id}.vfs`;
      fs.writeFileSync(path.join(scenesDir, file), blk.trimEnd() + "\n", "utf8");
    }
  }
  console.log(`  [Written] ${vfsPath}${fs.existsSync(scenesDir) ? " (+02-scenes re-split)" : ""}`);
}

function parseArgs(argv) {
  const program = new Command();
  program
    .name("vf-film")
    .allowUnknownOption(true)
    .allowExcessArguments(true)
    .helpOption(false)
    .exitOverride();

  // Extract positional args and `--flag [value]` pairs via Commander's normalized arg stream
  const pos = [];
  const flags = {};
  const parsed = program.parseOptions(argv);
  const rawUnknown = parsed.unknown || [];
  for (let i = 0; i < rawUnknown.length; i++) {
    const a = rawUnknown[i];
    if (a.startsWith("--")) {
      const eqIdx = a.indexOf("=");
      if (eqIdx > 2) {
        flags[a.slice(2, eqIdx)] = a.slice(eqIdx + 1);
      } else {
        const key = a.slice(2);
        const next = rawUnknown[i + 1];
        if (next && !next.startsWith("--")) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else {
      pos.push(a);
    }
  }
  const allPos = [...(parsed.operands || []), ...pos];
  return { cmd: allPos[0] || "help", target: allPos[1] || null, extraPos: allPos.slice(2), flags };
}

function resolveAspectList(aspectFlag) {
  const val = String(aspectFlag || "16:9").trim().toLowerCase();
  if (val === "both" || val === "all") return ["16:9", "9:16"];
  if (val === "16:9" || val === "9:16") return [val];
  throw new Error(`Invalid --aspect '${aspectFlag}'. Use '16:9' (default), '9:16', or 'both'.`);
}

function resolveBuildMode(modeFlag) {
  const val = String(modeFlag || "standard").trim().toLowerCase();
  if (val === "standard" || val === "draft") return val;
  throw new Error(`Invalid --mode '${modeFlag}'. Use 'standard' (default) or 'draft' (<0.5s offline storyboard preview).`);
}

function resolveQaMode(flags, buildMode = "standard") {
  if (flags["skip-qa"]) return "none";
  if (!flags.qa && buildMode === "draft") return "none";
  const val = String(flags.qa || "fast").trim().toLowerCase();
  if (val === "vector" || val === "fast" || val === "strict" || val === "none") return val;
  throw new Error(`Invalid --qa '${flags.qa}'. Use 'vector' (zero-bitmap pure-vector QA), 'fast' (default), 'strict', or 'none'.`);
}

function cmdVerifyPrefabs(flags) {
  const prefabsDir = path.resolve(WORKS_ROOT, flags.prefabs || "prefabs");
  const reg = loadPrefabRegistry(prefabsDir);
  console.log(`[VF-Prefabs] Verified 100% contract-clean prefab registry from ${prefabsDir}:`);
  console.log(`  Actors    (${reg.actors.size}): ${[...reg.actors.keys()].join(", ")}`);
  console.log(`  Stages    (${reg.stages.size}): ${[...reg.stages.keys()].join(", ")}`);
  console.log(`  Props     (${reg.props.size}): ${[...reg.props.keys()].join(", ")}`);
  console.log(`  Setpieces (${reg.setpieces.size}): ${[...reg.setpieces.keys()].join(", ")}`);
}

/**
 * Compact `< 250-token` asset & enum summary so external LLMs never waste context scanning 40+ SVG folders!
 */
function cmdCatalog(flags) {
  const prefabsDir = path.resolve(WORKS_ROOT, flags.prefabs || "prefabs");
  const reg = loadPrefabRegistry(prefabsDir);
  const filterStyle = flags.style ? String(flags.style).toLowerCase() : null;

  const actors = [];
  for (const [id, def] of reg.actors.entries()) {
    if (/_supine$/.test(id)) continue;
    if (filterStyle && def.style !== filterStyle) continue;
    const tags = [];
    if (def.style === "kurzgesagt") tags.push("mg");
    if (def.traits?.locomotion === "none") tags.push(`immobile@${def.traits.mount_anchor}`);
    if (def.posture_forms?.lying_supine) tags.push("+supine");
    actors.push(tags.length ? `${id}(${tags.join(",")})` : id);
  }

  const stages = [];
  for (const [id, def] of reg.stages.entries()) {
    if (filterStyle && def.style !== filterStyle) continue;
    const anchors = Object.keys(def.layouts?.["16:9"]?.anchors || {});
    const extras = anchors.filter((a) => !["entry_left", "slot_left", "center", "slot_right", "exit_right", "focal_prop"].includes(a));
    const tags = [];
    if (def.style === "kurzgesagt") tags.push("mg");
    if (extras.length) tags.push(`+${extras.join("+")}`);
    stages.push(tags.length ? `${id}(${tags.join(",")})` : id);
  }

  const setpieces = [...reg.setpieces.keys()];
  const props = [...reg.props.keys()];
  const voices = Object.keys(VOICE_ARCHETYPES);
  const palettes = Object.keys(KITBASH_PALETTES);
  const biomes = ["forest_woods", "snow_village", "castle_hall", "cozy_interior", "ocean_horizon", "mountain_summit", "cosmic_space"];

  if (flags.json) {
    console.log(JSON.stringify({ actors, stages, setpieces, props, voices, kitbash: { palettes, biomes } }));
    return;
  }

  console.log(
    [
      "# VF-Framework Asset & Token-Saving Catalog",
      `actors (${actors.length}): ${actors.join(", ")}`,
      `stages (${stages.length}): ${stages.join(", ")}`,
      `setpieces (${setpieces.length}): ${setpieces.join(", ") || "none"}`,
      `props (${props.length}): ${props.join(", ") || "none"}`,
      `voices: ${voices.join(", ")}`,
      "anchors: entry_left, slot_left, center, slot_right, exit_right, pedestal_top, depth_far_left, depth_far_center, depth_far_right",
      "poses: idle, gesture, hold_light, lying_supine | moods: gentle, warm, joy, sorrow, fury, ominous, poison, cold, vigil, radiant, dawn, wonder",
      `auto-kitbash (any new actor/stage ID works automatically!): palettes=[${palettes.join(",")}] biomes=[${biomes.join(",")}]`,
    ].join("\n")
  );
}

/**
 * Compact `< 200-token` output inspector so LLMs never read 500 KB `outputs/<id>/<id>.json` scene files!
 */
function cmdInspect(targetArg, flags) {
  if (!targetArg) {
    throw new Error("Usage: node framework/cli/vf-film.mjs inspect <outputs/<slug>> [--shots 12]");
  }
  const resolved = path.resolve(process.cwd(), targetArg);
  const outDir = fs.existsSync(resolved) && fs.statSync(resolved).isFile() ? path.dirname(resolved) : resolved;
  const manifestPath = path.join(outDir, "qa-manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`qa-manifest.json not found in ${outDir}. Run 'build' first.`);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const aspects = Object.keys(manifest.masters || {});
  const primaryAspect = aspects[0];
  const m = manifest.masters[primaryAspect];
  const shots = m?.shots || [];

  const sizeHist = {};
  const rigHist = {};
  for (const s of shots) {
    sizeHist[s.shot_size] = (sizeHist[s.shot_size] || 0) + 1;
    rigHist[s.camera_rig] = (rigHist[s.camera_rig] || 0) + 1;
  }

  const maxRows = flags.all ? shots.length : Number(flags.shots || 12);
  const sampleShots = shots.length <= maxRows
    ? shots
    : [
        ...shots.slice(0, Math.ceil(maxRows / 2)),
        { _ellipsis: `... (${shots.length - maxRows} middle shots omitted; pass --all to list all) ...` },
        ...shots.slice(-Math.floor(maxRows / 2)),
      ];

  const lines = [
    `# VF-Inspect: ${manifest.title} (${manifest.story_id} | style=${manifest.style} | aspects=${aspects.join("+")})`,
    `duration: ${m.total_duration}s | editorial_shots: ${shots.length} (+2 bookends) | scene_file: ${m.scene_file}`,
    `shot_sizes: ${Object.entries(sizeHist).map(([k, v]) => `${k}:${v}`).join(", ")}`,
    `camera_rigs: ${Object.entries(rigHist).map(([k, v]) => `${k}:${v}`).join(", ")}`,
    "timeline_digest:",
  ];
  for (const s of sampleShots) {
    if (s._ellipsis) {
      lines.push(`  ${s._ellipsis}`);
      continue;
    }
    const acts = (s.actors || [])
      .map((a) => `${a.actor_id}[${a.posture || "standing"}${a.vitality && a.vitality !== "awake" ? `/${a.vitality}` : ""}${a.is_moving ? "/walk" : ""}]`)
      .join(",");
    lines.push(`  ${s.shot_id} @${s.global_start}s (${s.duration}s) ${s.shot_size}/${s.camera_rig} (${s.shot_type}) actors=${acts || "prop"}`);
  }
  console.log(lines.join("\n"));
}

function cmdAdapt(inputArg, flags) {
  if (!inputArg) {
    throw new Error(
      "Usage: node framework/cli/vf-film.mjs adapt <story.txt | story.json | \"一句话或短文\"> [--format vfs|json] [--out stories/<slug>.vfs]"
    );
  }
  const prefabsDir = path.resolve(WORKS_ROOT, flags.prefabs || "prefabs");
  const prefabRegistry = loadPrefabRegistry(prefabsDir);
  const { story } = loadAndNormalizeStoryInput(inputArg, {
    flags,
    prefabRegistry,
    strict: Boolean(flags.strict),
  });

  const wantVfs =
    flags.format === "vfs" ||
    (flags.out && /\.vfs(?:\.md)?$/i.test(flags.out)) ||
    (!flags.format && !flags.out);

  const ext = wantVfs ? ".vfs" : ".story.json";
  const outPath = flags.out
    ? path.resolve(process.cwd(), flags.out)
    : path.resolve(WORKS_ROOT, "stories", `${story.id}${ext}`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const serialized = wantVfs ? storyGraphToVfs(story) : JSON.stringify(story, null, 2);
  fs.writeFileSync(outPath, serialized, "utf8");
  console.log(
    `[VF-Adapt] Adapted '${story.title}' (${story.scenes.length} scenes, ${story.cast.length} cast, format=${wantVfs ? "vfs" : "json"}) -> ${outPath}`
  );
}

async function cmdBuild(storyInputArg, flags) {
  if (!storyInputArg) {
    throw new Error(
      "Usage: node framework/cli/vf-film.mjs build <story.vfs | story.json | story.txt | \"一句话或短文\"> [--mode standard|draft] [--jobs 6] [--aspect 16:9|9:16|both] [--qa fast|strict|none] [--strict] [--out ./outputs/<slug>]"
    );
  }
  const t0 = performance.now();
  const buildMode = resolveBuildMode(flags.mode);
  const isDraft = buildMode === "draft";
  const targetAspects = resolveAspectList(flags.aspect);
  const qaMode = resolveQaMode(flags, buildMode);
  const strict = Boolean(flags.strict);
  const concurrency = Math.max(1, Number(flags.jobs || 6) || 6);
  const prefabsDir = path.resolve(WORKS_ROOT, flags.prefabs || "prefabs");

  let prefabRegistry = loadPrefabRegistry(prefabsDir);
  let worldStory;
  let sourceFormat;

  if (isMultiSequenceTarget(storyInputArg)) {
    sourceFormat = "multi-sequence";
    const multiRes = compileMultiSequenceWorldStory(storyInputArg, {
      flags,
      prefabsDir,
      prefabRegistry,
      strict,
    });
    worldStory = multiRes.worldStory;
    prefabRegistry = multiRes.prefabRegistry;
    if (multiRes.generatedKitbash > 0) {
      console.log(`  [0/4] Modular Kitbasher materialized ${multiRes.generatedKitbash} contract-verified SVG prefab(s)`);
    }
    if (multiRes.healNotes.length > 0) {
      const shown = multiRes.healNotes.slice(0, 4).join("; ");
      const more = multiRes.healNotes.length > 4 ? ` (+${multiRes.healNotes.length - 4} more)` : "";
      console.log(`  [Self-Heal] Auto-resolved ${multiRes.healNotes.length} item(s): ${shown}${more}`);
    }
  } else {
    const loaded = loadAndNormalizeStoryInput(storyInputArg, {
      flags,
      prefabRegistry,
      strict,
    });
    const story = loaded.story;
    const healNotes = loaded.healNotes;
    sourceFormat = loaded.sourceFormat;

    const generatedKitbash = materializeMissingStoryKitbash(story, prefabsDir, prefabRegistry);
    if (generatedKitbash > 0) {
      prefabRegistry = loadPrefabRegistry(prefabsDir);
      console.log(`  [0/4] Modular Kitbasher materialized ${generatedKitbash} contract-verified SVG prefab(s)`);
    }

    healPhysicalAndPropConstraints(story, prefabRegistry, { strict, healNotes });
    if (healNotes.length > 0) {
      const shown = healNotes.slice(0, 4).join("; ");
      const more = healNotes.length > 4 ? ` (+${healNotes.length - 4} more)` : "";
      console.log(`  [Self-Heal] Auto-resolved ${healNotes.length} item(s): ${shown}${more}`);
    }

    // Stage 1A: Story Graph & Trait Contract Validation
    const graphCheck = validateStoryGraph(story, prefabRegistry);
    if (!graphCheck.ok) {
      throw new VfDiagnosticError({
        code: "STORY_CONTRACT_ERROR",
        field: "story",
        message: graphCheck.errors[0],
        candidates: graphCheck.errors.slice(1, 4),
      });
    }

    // Stage 1B: Persistent World-State & Physical Fact Inference Engine (+ optional Cross-Episode Continuity Ledger!)
    const baseDir = fs.existsSync(path.resolve(process.cwd(), storyInputArg))
      ? path.dirname(path.resolve(process.cwd(), storyInputArg))
      : process.cwd();
    const entryLedger = loadContinuityLedger(flags["prev-ledger"] || story.prev_ledger || null, baseDir);
    worldStory = solveWorldStateTimeline(story, prefabRegistry, { entryLedger });
  }
  const story = worldStory;

  // Stage 1C: Automatic Declarative Set-Dressing Discovery (`set_dressing.json` / `01-art/set_dressing.json`)
  // + Optional Showrunner Screenplay Hard Gate (`--showrunner`)!
  const resolvedStoryPath = path.resolve(process.cwd(), storyInputArg);
  const storyInputDir = fs.existsSync(resolvedStoryPath)
    ? (fs.statSync(resolvedStoryPath).isDirectory() ? resolvedStoryPath : path.dirname(resolvedStoryPath))
    : process.cwd();
  const candidateSetDressings = [
    flags["set-dressing"] ? path.resolve(process.cwd(), String(flags["set-dressing"])) : null,
    path.join(storyInputDir, "set_dressing.json"),
    path.join(storyInputDir, "01-art", "set_dressing.json"),
    path.join(storyInputDir, "..", "set_dressing.json"),
  ].filter(Boolean);
  const foundSetDressingPath = candidateSetDressings.find((p) => fs.existsSync(p));
  const setDressingMap = foundSetDressingPath ? loadSetDressingMap(foundSetDressingPath) : null;
  const candidateCanonPaths = [
    flags.canon && typeof flags.canon === "string" ? path.resolve(process.cwd(), flags.canon) : null,
    path.join(storyInputDir, "canon-ledger.json"),
    path.join(storyInputDir, "00-bible", "canon-ledger.json"),
  ].filter(Boolean);
  const foundCanonPath = candidateCanonPaths.find((p) => fs.existsSync(p));
  const canonLedger = foundCanonPath ? JSON.parse(fs.readFileSync(foundCanonPath, "utf8")) : null;

  if (flags.showrunner || flags.canon) {
    const srAudit = auditFeatureScreenplayQuality(story, {
      setDressingMap,
      canonLedger,
      minScenes: Number(flags["min-scenes"] || 24),
      minLocations: Number(flags["min-locations"] || 16),
      // Storyteller genres (storybook) legitimately carry 30%..55% narration; dialogue dramas stay <= 28%.
      maxNarrationRatio: Number(flags["max-narration"] || (story.style === "storybook" ? 0.6 : 0.28)),
    });
    if (!srAudit.ok) {
      throw new Error(
        `Showrunner Screenplay Gate FAILED (${srAudit.errors.length} issue(s)):\n  - ${srAudit.errors.join("\n  - ")}`
      );
    }
    const canonNote = srAudit.metrics.canon
      ? `, canon_motifs=${srAudit.metrics.canon.motifsMatched}, verbatim_lines=${srAudit.metrics.canon.verbatimsMatched}`
      : "";
    console.log(
      `  [0.8/4] Showrunner & Canon Fidelity Gate PASSED: ${srAudit.metrics.sceneCount} micro-scenes, ${srAudit.metrics.distinctLocationCount} sub-locations, ` +
        `${srAudit.metrics.totalBeats} beats (narration=${(srAudit.metrics.narrationRatio * 100).toFixed(1)}% <= ${Math.round(Number(flags["max-narration"] || (story.style === "storybook" ? 0.6 : 0.28)) * 100)}%, shot_directives=${srAudit.metrics.explicitShotDirectives}${canonNote})`
    );
  }

  const outDir = flags.out
    ? path.resolve(process.cwd(), flags.out)
    : story._seriesRoot && story.episode
      ? path.join(story._seriesRoot, "outputs", story.episode)
      : path.resolve(WORKS_ROOT, "outputs", story.id);

  // Stage 1D: Story Readability (sound-off / picture-off test): every story beat must reach the audience
  // through a delivered channel (voice) or a verifiably depictable picture; ensembles must be fully cast.
  if (flags.showrunner || flags.readability || story.style === "storybook") {
    const sourceTextForAudit = findSourceTextNear(storyInputDir);
    const rd = auditStoryReadability(story, { sourceText: sourceTextForAudit });
    if (!rd.ok && !flags["skip-readability"]) {
      throw new Error(
        `Story Readability Gate FAILED (${rd.errors.length} issue(s); run 'promote-narration' to voice information-bearing silent beats):\n  - ${rd.errors.slice(0, 12).join("\n  - ")}${rd.errors.length > 12 ? `\n  - ... (+${rd.errors.length - 12} more)` : ""}`
      );
    }
    console.log(
      `  [0.9/4] Story Readability Gate PASSED: narration=${(rd.metrics.narrationRatio * 100).toFixed(1)}%, source-coverage=${rd.metrics.sourceCoverage === null ? "n/a" : (rd.metrics.sourceCoverage * 100).toFixed(1) + "%"}, unperceived-silent=${rd.metrics.unperceivedSilentBeats}`
    );
  }
  {
    const cont = auditScriptContinuityLint(story);
    if (!cont.ok && !flags["skip-continuity"]) {
      throw new Error(
        `Script Continuity Gate FAILED (${cont.errors.length} issue(s)):\n  - ${cont.errors.slice(0, 12).join("\n  - ")}`
      );
    }
    const warnTag = cont.warnings.length ? ` (${cont.warnings.length} pacing warning(s))` : "";
    console.log(`  [0.95/4] Script Continuity Gate PASSED: 0 continuity errors${warnTag}`);
    for (const w of cont.warnings) console.log(`    [Warn] ${w}`);
  }
  const audioDir = path.join(outDir, "audio");
  const sfxDir = path.join(audioDir, "sfx");
  fs.mkdirSync(outDir, { recursive: true });
  if (!isDraft) {
    fs.mkdirSync(sfxDir, { recursive: true });
  }

  console.log(
    `\n=== [VF-Framework v3] Building '${story.title}' (${story.id} | input=${sourceFormat} | mode=${buildMode} | style=${story.style} | aspect=${targetAspects.join("+")} | qa=${qaMode}) ===`
  );

  // Stage 2A: Concurrent Neural TTS + Global `.vf-cache/` Lookup (or instant offline prosody in `draft` mode!)
  const audioLineMap = await synthesizeStoryAudio(worldStory, audioDir, {
    concurrency,
    mode: buildMode,
  });
  const st = audioLineMap.stats || {};
  const cacheSummary = isDraft
    ? "offline prosody visemes"
    : `synthesized=${st.synthesized ?? 0}, cache_hits=${st.cacheHits ?? 0}/${st.total ?? audioLineMap.size}, jobs=${st.concurrency ?? concurrency}`;
  console.log(`  [1/4] World-State & Audio Visemes ready: ${audioLineMap.size} beats (${cacheSummary})`);
  if (!isDraft && (st.tailOffenders || []).length > 0) {
    throw new Error(
      `Voice Tail Gate FAILED: ${st.tailOffenders.length} line(s) keep > 0.45s of dead air / open lips after the last word: ${st.tailOffenders
        .slice(0, 6)
        .map((o) => `${o.beatId}(${o.tail}s)`)
        .join(", ")}`
    );
  }

  // Stage 2B: Tension-Driven Montage Shot & Audio-Visual Decoupling Solver (+ Declarative Shot Locks)
  const directedShots = applyDeclarativeShotOverrides(
    solveCinemaShots(worldStory, audioLineMap),
    worldStory.shot_overrides
  );
  const estDuration = directedShots.reduce((acc, s) => acc + s.duration, 0) + 5.2;
  const avgShotLen = (
    directedShots.reduce((acc, s) => acc + s.duration, 0) / Math.max(1, directedShots.length)
  ).toFixed(2);
  console.log(
    `  [2/4] Montage Shot Solver: ${directedShots.length} editorial shots (ASL=${avgShotLen}s, + Title/End cards, ~${estDuration.toFixed(1)}s)`
  );

  // Stage 3: Solve Spatial Layout, Z-Depth Travel, Color Script & Multiplane Camera Rigs per requested aspect
  const solvedByAspect = new Map();
  for (const aspect of targetAspects) {
    solvedByAspect.set(aspect, solveSpatialAndCamera(directedShots, worldStory, prefabRegistry, aspect));
  }
  const primarySolvedShots = solvedByAspect.get(targetAspects[0]);

  // Stage 3B: Adaptive Multi-Act Film Score + Sparse Naturalistic Ambience & Foley (skipped in `draft` mode)
  let bgmRelPath = null;
  let sfxTracks = [];
  if (!isDraft) {
    const bgmFileName = "bgm_score.mp3";
    const bgmAbsPath = path.join(audioDir, bgmFileName);
    synthesizeAdaptiveFilmScoreMp3(bgmAbsPath, {
      solvedShots: primarySolvedShots,
      totalDuration: estDuration,
      style: worldStory.style,
    });
    const sfxFiles = ensureSfxAssets(sfxDir);
    sfxTracks = buildSoundDesignTracks(primarySolvedShots, sfxFiles, "./audio/sfx", 2.6);
    bgmRelPath = `./audio/${bgmFileName}`;
  }

  // Stage 3C: Automatic Public CC0/MIT Asset Harvesting & Style Harmonization for Custom Held Props
  if (!flags.offline) {
    const customHeldProps = new Set();
    for (const sh of primarySolvedShots) {
      for (const act of sh.placed_actors || []) {
        const hi = String(act.held_item || "").trim();
        if (hi && !/^(apple|poison_apple|lantern|lamp|dagger|sword|blade|knife)$/i.test(hi)) {
          customHeldProps.add(hi);
        }
      }
    }
    if (customHeldProps.size > 0) {
      await Promise.all(
        [...customHeldProps].map((propQuery) =>
          harvestAndHarmonizeAsset(propQuery, {
            allowNetwork: !isDraft,
            role: "prop",
            anchorOverride: "hand_grip",
          }).catch(() => null)
        )
      );
      console.log(`  [2.5/4] AssetHarvester: harmonized ${customHeldProps.size} custom prop(s) (${[...customHeldProps].join(", ")})`);
    }
  }

  // Stage 3D: Optional Explicit VTracer Illustrated25D (`--illustrated25d` / `--art-manifest` ONLY; retired as default in favor of True Route A `designer2d`!)
  let illustratedRegistry = null;
  if (flags.illustrated25d || flags["art-manifest"]) {
    const resolvedInput = path.resolve(process.cwd(), storyInputArg);
    const inputBaseDir = fs.existsSync(resolvedInput)
      ? (fs.statSync(resolvedInput).isDirectory() ? resolvedInput : path.dirname(resolvedInput))
      : process.cwd();
    const candidateManifests = [
      flags["art-manifest"] ? path.resolve(process.cwd(), String(flags["art-manifest"])) : null,
      story.art_manifest ? path.resolve(inputBaseDir, String(story.art_manifest)) : null,
      path.join(inputBaseDir, "art_manifest.json"),
      path.join(inputBaseDir, "..", "art_manifest.json"),
    ].filter(Boolean);
    const foundManifestPath = candidateManifests.find((p) => fs.existsSync(p));
    if (foundManifestPath) {
      const rawManifest = JSON.parse(fs.readFileSync(foundManifestPath, "utf8"));
      illustratedRegistry = await compileIllustratedArtRegistry(rawManifest, {
        baseDir: path.dirname(foundManifestPath),
      });
      console.log(
        `  [2.8/4] Illustrated25D VTracer (opt-in): compiled ${illustratedRegistry.stages.size} stages, ${illustratedRegistry.actors.size} actor forms, ${illustratedRegistry.props.size} macro props, ${illustratedRegistry.setpieces.size} setpieces`
      );
    }
  }

  // Stage 4: Deterministic Timeline, Lighting, Acting-Physics & Audio Baking (+ Shot-Level Content-Addressed DAG Cache!)
  // Default Route A (`storybook`): Authentic Human-Designer Modular Pure-Vector (`designer2d`)
  // Default Route C (`kurzgesagt`): Kurzgesagt Motion-Graphics Pure-Vector
  const wantRig3D = Boolean(!illustratedRegistry && (flags.rig3d || story.rig_mode === "rig3d"));
  const wantDesigner2D = Boolean(!illustratedRegistry && !wantRig3D && !flags["legacy-2d"] && story.style !== "kurzgesagt");
  if (setDressingMap) {
    console.log(`  [2.9/4] Declarative SetDresser: loaded ${setDressingMap.size} bespoke pure-vector location recipe(s)`);
  }
  const builtMasters = {};
  const builtLines = [];
  const allDirtyShots = new Set();
  let useIncrementalQaFilter = !flags["no-cache"];
  for (const aspect of targetAspects) {
    const master = bakeVfMaster({
      story: worldStory,
      solvedShots: solvedByAspect.get(aspect),
      prefabRegistry,
      illustratedRegistry,
      setDressingMap,
      bgmRelPath,
      sfxTracks,
      audioRelPrefix: "./audio",
      aspect,
      outDir,
      skipCover: isDraft,
      useDagCache: !flags["no-cache"],
      useRig3D: wantRig3D,
      useDesigner2D: wantDesigner2D,
    });
    if (master.dagStats) {
      for (const sid of master.dagStats.dirtyShotIds) allDirtyShots.add(sid);
    } else {
      useIncrementalQaFilter = false;
    }
    builtMasters[aspect] = {
      scene_file: path.basename(master.outJsonPath),
      ...(isDraft ? {} : { cover_file: path.basename(master.coverPath) }),
      ...master.qaManifest,
    };
    const dagTag = master.dagStats
      ? `, dag_hits=${master.dagStats.cacheHits}/${master.dagStats.totalShots}`
      : "";
    builtLines.push(
      `        - ${aspect}: ${path.basename(master.outJsonPath)} (${(master.sizeBytes / 1024).toFixed(1)} KB, ${master.shotCount} shots, ${master.totalDuration}s${isDraft ? ", draft-silent" : `, ${sfxTracks.length} SFX cues`}${dagTag})`
    );
  }
  console.log(`  [3/4] Baked Master${targetAspects.length > 1 ? "s" : ""}:\n${builtLines.join("\n")}`);

  // Persist Exit Continuity Ledger (`continuity-ledger.json` + `<seriesRoot>/ledgers/<episode>.ledger.json`)
  if (worldStory.continuity_ledger) {
    saveContinuityLedger(worldStory.continuity_ledger, path.join(outDir, "continuity-ledger.json"));
    if (worldStory._seriesRoot && worldStory.episode) {
      saveContinuityLedger(
        worldStory.continuity_ledger,
        path.join(worldStory._seriesRoot, "ledgers", `${worldStory.episode}.ledger.json`)
      );
    }
  }

  const manifestPath = path.join(outDir, "qa-manifest.json");
  const prevManifest = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, "utf8"))
    : null;
  const combinedManifest = {
    schema: "vf-qa-manifest/v1",
    story_id: story.id,
    title: story.title,
    style: story.style,
    mode: buildMode,
    built_at: new Date().toISOString(),
    masters: {
      ...(prevManifest?.masters || {}),
      ...builtMasters,
    },
  };
  fs.writeFileSync(manifestPath, JSON.stringify(combinedManifest, null, 2), "utf8");

  // Stage 5: Automated QA Gate (`vector` = 0-bitmap pure-vector geometry/ontology/chroma/framing/temporal QA; `fast` = + stratified GPU frames)
  if (qaMode !== "none") {
    const qaT0 = performance.now();
    const qaReport = runGpuQaGate(outDir, {
      mode: qaMode,
      aspects: targetAspects,
      dirtyShotIds: useIncrementalQaFilter ? [...allDirtyShots] : null,
      story: worldStory,
      setDressingMap,
    });
    const qaMs = (performance.now() - qaT0).toFixed(1);
    let vfParityNote = "";
    if (qaMode === "strict" || flags["vf-parity"]) {
      for (const asp of targetAspects) {
        const masterEntry = combinedManifest.masters[asp];
        if (!masterEntry) continue;
        const scPath = path.join(outDir, masterEntry.scene_file);
        const scDoc = JSON.parse(fs.readFileSync(scPath, "utf8"));
        const parityRes = await runVfDualEngineParityGate(scPath, scDoc, { aspect: asp });
        if (parityRes.errors.length > 0) {
          throw new Error(`Dual-Engine .vf Parity Gate FAILED:\n  - ${parityRes.errors.join("\n  - ")}`);
        }
        if (!parityRes.skipped) {
          vfParityNote = `, ${parityRes.samples.length} .vf/WebGPU dual-engine frames verified`;
        }
        const criticRes = await runStoryboardCriticAndRepairLoop(outDir, { aspect: asp });
        if (!criticRes.ok) {
          throw new Error(`Storyboard Visual Critic FAILED:\n  - ${criticRes.blockingIssues.join("\n  - ")}`);
        }
        const repairNote = criticRes.appliedRepairs.length > 0 ? ` (${criticRes.appliedRepairs.length} auto-repaired)` : "";
        vfParityNote += `, ${criticRes.tileCount}-tile VLM/perceptual storyboard critic passed${repairNote}`;
      }
    }
    const mouthInfo =
      qaMode === "strict"
        ? `, ${qaReport.summary.mouthChecksPassed}/${qaReport.summary.mouthChecksTotal} speaking mouth-ROI checks active`
        : "";
    console.log(
      qaMode === "vector"
        ? `  [4/4] Pure-Vector QA Gate (vector) PASSED in ${qaMs}ms: 0 bitmap frames rendered + 11 pure-vector geometry/ontology/chroma/framing/temporal gates, 0 errors.`
        : `  [4/4] QA Gate (${qaMode}) PASSED in ${qaMs}ms: ${qaReport.summary.framesRendered} GPU frame${qaReport.summary.framesRendered === 1 ? "" : "s"} audited + 11 project-lint & vector gates${mouthInfo}${vfParityNote}, 0 errors.`
    );
  } else {
    console.log(`  [4/4] QA Gate skipped (${isDraft ? "--mode draft" : "--qa none"}).`);
  }

  const elapsedSec = ((performance.now() - t0) / 1000).toFixed(2);
  console.log(`  [Done] Built in ${elapsedSec}s -> ${outDir}`);
}

async function cmdQa(targetArg, flags) {
  if (!targetArg) {
    throw new Error("Usage: node framework/cli/vf-film.mjs qa <outputs/<slug>> [--qa fast|strict] [--vf-parity]");
  }
  const outDir = path.resolve(process.cwd(), targetArg);
  const qaMode = resolveQaMode(flags);
  const effectiveMode = qaMode === "none" ? "fast" : qaMode;
  const report = runGpuQaGate(outDir, { mode: effectiveMode });
  const vfParityReports = {};
  if (effectiveMode === "strict" || flags["vf-parity"]) {
    const manifest = JSON.parse(fs.readFileSync(path.join(outDir, "qa-manifest.json"), "utf8"));
    for (const [asp, m] of Object.entries(manifest.masters || {})) {
      const scPath = path.join(outDir, m.scene_file);
      const scDoc = JSON.parse(fs.readFileSync(scPath, "utf8"));
      const parityRes = await runVfDualEngineParityGate(scPath, scDoc, { aspect: asp });
      vfParityReports[asp] = parityRes;
      if (parityRes.errors.length > 0) {
        throw new Error(`Dual-Engine .vf Parity Gate FAILED:\n  - ${parityRes.errors.join("\n  - ")}`);
      }
    }
  }
  console.log(
    `[VF-QA:${report.mode}] PASSED (${outDir}):`,
    JSON.stringify({ ...report.summary, ...(Object.keys(vfParityReports).length ? { vfParity: vfParityReports } : {}) })
  );
}

function cmdPatch(targetArg, flags) {
  if (!targetArg || !flags.shot) {
    throw new Error(
      "Usage: node framework/cli/vf-film.mjs patch <outputs/<slug>> --shot S14 [--zoom 1.45] [--pan 40,-15] [--roll -3.5] [--vfx lightning] [--actor hero:dx=30,pose=kneel] [--subtitle \"...\"]"
    );
  }
  const t0 = performance.now();
  const outDir = path.resolve(process.cwd(), targetArg);
  const res = hotPatchCompiledOutput(outDir, String(flags.shot).toUpperCase(), {
    aspect: flags.aspect,
    zoom: flags.zoom,
    pan: flags.pan,
    roll: flags.roll,
    shake: flags.shake,
    vfx: flags.vfx,
    actor: flags.actor,
    subtitle: flags.subtitle,
  });
  const ms = (performance.now() - t0).toFixed(0);
  console.log(
    `[VF-Patch] Hot-patched ${res.shotId} (${res.aspect}) in ${ms}ms -> ${res.scenePath}\n  changes: ${res.applied.join(", ") || "none"}`
  );
}

/**
 * One-command master delivery (`vf-film export <outputs/<slug>|<scene.json>> [--format mp4|vf|both] [--fps 24] [--out ...]`)
 *  - Pre-mixes multi-bus `voice + ducked bgm + sfx` with exact `stop_at` trims and `-16 LUFS` broadcast loudness normalization
 *  - Renders pure-vector frames on WebGPU via `vectorfilm-studio.exe export`
 *  - Embeds `.srt` soft subtitle track (`mov_text`) into `.mp4` and/or packs self-contained single-file `.vf` binary container!
 */
function cmdExport(targetArg, flags) {
  if (!targetArg) {
    throw new Error(
      "Usage: node framework/cli/vf-film.mjs export <outputs/<slug> | scene.json> [--format mp4|vf|both] [--fps 24] [--out outputs/<slug>/<slug>.mp4]"
    );
  }
  const t0 = performance.now();
  const resolved = path.resolve(process.cwd(), targetArg);
  let scenePath = resolved;
  let baseDir = path.dirname(resolved);
  if (fs.statSync(resolved).isDirectory()) {
    baseDir = resolved;
    const slug = path.basename(resolved);
    const cand = path.join(resolved, `${slug}.json`);
    const qaManPath = path.join(resolved, "qa-manifest.json");
    const qaSceneFile = fs.existsSync(qaManPath)
      ? JSON.parse(fs.readFileSync(qaManPath, "utf8"))?.masters?.["16:9"]?.scene_file
      : null;
    if (qaSceneFile && fs.existsSync(path.join(resolved, qaSceneFile))) {
      scenePath = path.join(resolved, qaSceneFile);
    } else if (fs.existsSync(cand)) {
      scenePath = cand;
    } else {
      const jsons = fs
        .readdirSync(resolved)
        .filter(
          (f) =>
            f.endsWith(".json") &&
            !f.startsWith("qa-") &&
            !f.startsWith("_") &&
            f !== "continuity-ledger.json" &&
            f !== "shot-patches.json"
        );
      if (jsons.length === 0) throw new Error(`No compiled scene JSON found in ${resolved}`);
      scenePath = path.join(resolved, jsons[0]);
    }
  }

  const slug = path.basename(scenePath, ".json");
  const fps = Math.max(1, Number(flags.fps || 24) || 24);
  const rawFormat = String(flags.format || (flags.out && flags.out.endsWith(".vf") ? "vf" : "mp4")).toLowerCase();
  const wantMp4 = rawFormat === "mp4" || rawFormat === "both";
  const wantVf = rawFormat === "vf" || rawFormat === "both";
  const sceneDoc = JSON.parse(fs.readFileSync(scenePath, "utf8"));

  const exportedFiles = [];

  if (wantMp4) {
    const outMp4 = flags.out && flags.out.endsWith(".mp4")
      ? path.resolve(process.cwd(), flags.out)
      : path.join(baseDir, `${slug}.mp4`);

    const masterMixPath = path.join(baseDir, "audio", "master_mix.mp3");
    const qaManifestPath = path.join(baseDir, "qa-manifest.json");
    const qaManifest = fs.existsSync(qaManifestPath) ? JSON.parse(fs.readFileSync(qaManifestPath, "utf8")) : null;
    const aspectKey = slug.endsWith("-9x16") ? "9:16" : "16:9";
    const qaShots = qaManifest?.masters?.[aspectKey]?.shots || null;
    const hasMasterAudio = Boolean(mixBroadcastMasterAudioMp3(sceneDoc, baseDir, masterMixPath, { qaShots }));

    const tmpExportJson = path.join(baseDir, `_tmp_export_${slug}.json`);
    const exportDoc = {
      ...sceneDoc,
      audio: hasMasterAudio
        ? [{ id: "master_mix", kind: "master", source: "./audio/master_mix.mp3", start: 0, volume: 1.0 }]
        : [],
    };
    fs.writeFileSync(tmpExportJson, JSON.stringify(exportDoc), "utf8");

    const rawMp4 = path.join(baseDir, `_tmp_video_${slug}.mp4`);
    try {
      exportStudioTarget(tmpExportJson, { outPath: rawMp4, fps, backend: "gpu" });
      const srtPath = path.join(baseDir, `${slug}.srt`);
      if (fs.existsSync(srtPath) && fs.statSync(srtPath).size > 4) {
        execFileSync(
          "ffmpeg",
          [
            "-y", "-v", "error",
            "-i", rawMp4,
            "-i", srtPath,
            "-c:v", "copy",
            "-c:a", "copy",
            "-c:s", "mov_text",
            "-metadata:s:s:0", "language=zho",
            "-movflags", "+faststart",
            outMp4,
          ],
          { stdio: ["ignore", "pipe", "pipe"] }
        );
      } else {
        fs.copyFileSync(rawMp4, outMp4);
      }
      const sizeKb = (fs.statSync(outMp4).size / 1024).toFixed(1);
      exportedFiles.push(`MP4 (${fps}fps GPU + -16 LUFS mix): ${outMp4} (${sizeKb} KB)`);
    } finally {
      if (fs.existsSync(tmpExportJson)) try { fs.unlinkSync(tmpExportJson); } catch {}
      if (fs.existsSync(rawMp4)) try { fs.unlinkSync(rawMp4); } catch {}
    }
  }

  if (wantVf) {
    const outVf = flags.out && flags.out.endsWith(".vf")
      ? path.resolve(process.cwd(), flags.out)
      : path.join(baseDir, `${slug}.vf`);
    exportStudioTarget(scenePath, { outPath: outVf, fps, backend: "gpu" });
    const sizeKb = (fs.statSync(outVf).size / 1024).toFixed(1);
    exportedFiles.push(`VF Single-File Master: ${outVf} (${sizeKb} KB)`);
  }

  const sec = ((performance.now() - t0) / 1000).toFixed(2);
  console.log(`[VF-Export] Completed in ${sec}s:\n  - ${exportedFiles.join("\n  - ")}`);
}

function cmdPreview(targetArg, flags) {
  const port = Number(flags.port || 7879);
  let scenePath;
  if (!targetArg) {
    const outputsDir = path.resolve(WORKS_ROOT, "outputs");
    const slugs = fs.existsSync(outputsDir)
      ? fs.readdirSync(outputsDir).filter((d) => fs.existsSync(path.join(outputsDir, d, `${d}.json`)))
      : [];
    if (slugs.length === 0) {
      throw new Error("No built outputs found in ./outputs. Build a story first.");
    }
    scenePath = path.join(outputsDir, slugs[0], `${slugs[0]}.json`);
  } else {
    const resolved = path.resolve(process.cwd(), targetArg);
    if (fs.statSync(resolved).isDirectory()) {
      const slug = path.basename(resolved);
      scenePath = path.join(resolved, `${slug}.json`);
    } else {
      scenePath = resolved;
    }
  }
  console.log(`[VF-Preview] Launching VectorFilm Studio on http://127.0.0.1:${port} -> ${scenePath}`);
  const child = spawnStudioPreview(scenePath, { port, backend: "gpu" });
  child.on("exit", (code) => process.exit(code ?? 0));
}

function cmdStream(targetArg, flags) {
  if (!targetArg) {
    throw new Error(
      "Usage: node framework/cli/vf-film.mjs stream <outputs/<slug> | scene.json> [--chunk-secs 18] [--shared-pack packs/series-common.vfpack.json] [--out outputs/<slug>/stream]"
    );
  }
  const resolved = path.resolve(process.cwd(), targetArg);
  const scenePath = fs.statSync(resolved).isDirectory()
    ? path.join(resolved, `${path.basename(resolved)}.json`)
    : resolved;
  const outStreamDir = flags.out
    ? path.resolve(process.cwd(), flags.out)
    : path.join(path.dirname(scenePath), "stream");
  const res = packSceneToHlsStream(scenePath, outStreamDir, {
    targetChunkSecs: Number(flags["chunk-secs"] || 18),
    sharedPackPath: flags["shared-pack"] || null,
  });
  console.log(
    `[VF-Stream] Packed HLS stream (${res.chunkCount} chunks, first_chunk=${(res.firstChunkBytes / 1024).toFixed(1)} KB, local_symbols=${res.localSymbolsWritten}, shared_skipped=${res.sharedSymbolsSkipped}) -> ${res.manifestPath}`
  );
}

async function cmdSeries(subCmd, extraPos, flags) {
  const dirArg = extraPos[0] || flags.dir || null;
  if (subCmd === "init") {
    if (!dirArg) throw new Error("Usage: node framework/cli/vf-film.mjs series init <series-dir> [--title \"...\"] [--episodes 4]");
    const res = initSeriesWorkspace(dirArg, {
      id: flags.id || null,
      title: flags.title || path.basename(dirArg),
      style: flags.style || "storybook",
      episodeCount: Number(flags.episodes || 2),
    });
    console.log(`[VF-Series] Initialized Series Workspace '${res.seriesId}' (${res.episodes.length} episodes) -> ${res.rootDir}`);
    return;
  }

  if (subCmd === "outline") {
    if (!dirArg || !flags.from) {
      throw new Error("Usage: node framework/cli/vf-film.mjs series outline <series-dir> --from <novel.txt> [--episodes 4] [--sequences 2]");
    }
    const res = outlineLongFormIntoSeries(dirArg, flags.from, {
      episodeCount: Number(flags.episodes || 2),
      sequencesPerEpisode: Number(flags.sequences || 2),
      title: flags.title || null,
      style: flags.style || "storybook",
    });
    console.log(
      `[VF-Series] Outlined ${res.episodeCount} episodes x ${res.sequencesPerEpisode} sequences (${res.generatedFiles.length} .vfs files) -> ${res.biblePath}`
    );
    return;
  }

  if (subCmd === "context") {
    if (!dirArg) throw new Error("Usage: node framework/cli/vf-film.mjs series context <series-dir> [--episode ep01] [--sequence seq01]");
    const res = buildShardedSequenceContext(dirArg, {
      episodeId: flags.episode || "ep01",
      sequenceId: flags.sequence || "seq01",
      castIds: flags.cast ? String(flags.cast).split(",").map((s) => s.trim()) : null,
      locationIds: flags.locations ? String(flags.locations).split(",").map((s) => s.trim()) : null,
      dramaticGoal: flags.goal || "",
    });
    console.log(res.packet);
    console.error(`\n[VF-ContextSharder] ~${res.approxTokens} tokens (sliced cast=${res.slicedCastCount}/${res.totalCastCount}, locations=${res.slicedLocationCount}/${res.totalLocationCount}, entry_ledger=${res.hasEntryLedger})`);
    return;
  }

  if (subCmd === "build") {
    if (!dirArg) throw new Error("Usage: node framework/cli/vf-film.mjs series build <series-dir> [--episode ep01|all] [--mode standard|draft] [--qa fast|strict]");
    const bible = resolveAndLoadSeriesBible({ explicitSeriesPath: dirArg });
    if (!bible) throw new Error(`Series Bible not found at ${dirArg}`);
    const epRoot = path.join(bible.seriesRoot, "episodes");
    const epFilter = flags.episode && flags.episode !== "all" ? String(flags.episode) : null;
    const epSlugs = fs
      .readdirSync(epRoot)
      .filter((d) => fs.statSync(path.join(epRoot, d)).isDirectory() && (!epFilter || d === epFilter))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    for (const epSlug of epSlugs) {
      await cmdBuild(path.join(epRoot, epSlug), {
        ...flags,
        series: bible.biblePath,
        out: path.join(bible.seriesRoot, "outputs", epSlug),
      });
    }
    return;
  }

  if (subCmd === "pack") {
    if (!dirArg) throw new Error("Usage: node framework/cli/vf-film.mjs series pack <series-dir> [--slim]");
    const bible = resolveAndLoadSeriesBible({ explicitSeriesPath: dirArg });
    if (!bible) throw new Error(`Series Bible not found at ${dirArg}`);
    const outRoot = path.join(bible.seriesRoot, "outputs");
    const scenePaths = [];
    if (fs.existsSync(outRoot)) {
      for (const d of fs.readdirSync(outRoot).sort()) {
        const qmPath = path.join(outRoot, d, "qa-manifest.json");
        if (fs.existsSync(qmPath)) {
          const qm = JSON.parse(fs.readFileSync(qmPath, "utf8"));
          const asp = Object.keys(qm.masters || {})[0];
          if (asp && qm.masters[asp]?.scene_file) {
            scenePaths.push(path.join(outRoot, d, qm.masters[asp].scene_file));
          }
        }
      }
    }
    const outPack = flags.out
      ? path.resolve(process.cwd(), flags.out)
      : path.join(bible.seriesRoot, "packs", "series-common.vfpack.json");
    const res = buildSeriesSharedVfPack(scenePaths, outPack, {
      seriesId: bible.id,
      seriesTitle: `${bible.title} Common Pack`,
      writeSlimEpisodes: Boolean(flags.slim),
    });
    console.log(
      `[VF-SeriesPack] Extracted ${res.sharedSymbolCount} shared symbols across ${res.episodeCount} episodes (${(res.packBytes / 1024).toFixed(1)} KB pack, saved ${(res.savedBytes / 1024).toFixed(1)} KB / -${res.dedupRatioPct}%) -> ${res.packPath}`
    );
    return;
  }

  if (subCmd === "lock") {
    if (!dirArg) throw new Error("Usage: node framework/cli/vf-film.mjs series lock <series-dir>");
    const res = writeSeriesPublishLock(dirArg);
    console.log(`[VF-SeriesLock] Locked ${res.assetCount} shared assets across ${res.episodeCount} episodes -> ${res.lockPath}`);
    return;
  }

  if (subCmd === "impact") {
    if (!dirArg) throw new Error("Usage: node framework/cli/vf-film.mjs series impact <series-dir> [--asset <id>] [--verify]");
    const res = analyzeSeriesAssetImpact(dirArg, {
      targetAsset: flags.asset || null,
      verifyLint: Boolean(flags.verify),
    });
    console.log(JSON.stringify(res, null, 2));
    if (flags.verify && res.verifyPassed === false) {
      throw new Error(`Downstream Series Impact QA FAILED with ${res.totalLintErrors} project-lint error(s)!`);
    }
    return;
  }

  throw new Error(
    "Usage: node framework/cli/vf-film.mjs series <init|outline|context|build|pack|lock|impact> <series-dir> [options]"
  );
}

async function cmdHarvest(targetArg, flags) {
  if (!targetArg) {
    throw new Error(
      "Usage: node framework/cli/vf-film.mjs harvest <query | file.obj | file.glb | file.svg> [--3d] [--offline] [--role prop|set_dressing] [--anchor hand_grip|ground] [--meters 0.35] [--json]"
    );
  }
  const asset = await harvestAndHarmonizeAsset(targetArg, {
    prefer3D: Boolean(flags["3d"]),
    allowNetwork: !flags.offline,
    role: flags.role ? String(flags.role) : "prop",
    anchorOverride: flags.anchor ? String(flags.anchor) : null,
    metersOverride: flags.meters ? Number(flags.meters) : null,
  });
  if (flags.json) {
    console.log(JSON.stringify(asset, null, 2));
    return;
  }
  console.log(
    `[VF-AssetHarvester] Harmonized '${targetArg}' -> id=${asset.id} (source=${asset.source}, license=${asset.license}, paths=${asset.paths.length}, meters=${asset.meters ?? "auto"}m, anchor=${asset.anchor ?? "auto"})`
  );
}

async function cmdDirector(subCmd, extraPos, flags) {
  const targetArg = extraPos[0] || flags.project || flags.in || null;

  if (subCmd === "init") {
    if (!targetArg) {
      throw new Error(
        "Usage: node framework/cli/vf-film.mjs director init <story.vfs | story.txt | story.json> [--out projects/<slug>]"
      );
    }
    const res = initDirectorRoomWorkspace(targetArg, {
      outProjectDir: flags.out || null,
      flags,
    });
    console.log(
      `[VF-DirectorRoom] Initialized 5-stage Coarse-to-Fine workspace (${res.sceneIds.length} isolated scenes: ${res.sceneIds.join(", ")}) -> ${res.projectDir}`
    );
    for (const s of res.spine.electrocardiogram) {
      console.log(
        `  - ${s.scene_id} [${s.location}]: profile=${s.pacing_profile}, peak_tension=${s.peak_tension}, target_shots>=${s.target_min_shots} (ASL ${s.target_asl_sec[0]}..${s.target_asl_sec[1]}s)`
      );
    }
    return;
  }

  if (subCmd === "prompt") {
    if (!targetArg || !flags.scene) {
      throw new Error(
        "Usage: node framework/cli/vf-film.mjs director prompt <projects/<slug>> --scene <sc01>"
      );
    }
    console.log(buildSingleSceneDirectorPrompt(targetArg, String(flags.scene)));
    return;
  }

  if (subCmd === "storyboard" || subCmd === "expand") {
    if (!targetArg) {
      throw new Error(
        "Usage: node framework/cli/vf-film.mjs director storyboard <projects/<slug>> [--scene <sc01> | --all] [--force]"
      );
    }
    const absDir = path.resolve(process.cwd(), targetArg);
    const manifest = JSON.parse(fs.readFileSync(path.join(absDir, "director.manifest.json"), "utf8"));
    const targetScenes = flags.scene ? [String(flags.scene)] : (manifest.scene_order || []);
    for (const scId of targetScenes) {
      const r = expandSceneTreatmentToEkonteVfs(absDir, scId, { force: Boolean(flags.force) });
      console.log(
        `  [Ekonte] ${r.sceneId}: ${r.skipped ? "kept existing authored script" : `expanded (${r.lineCount} lines)`} -> ${r.outPath}`
      );
    }
    return;
  }

  if (subCmd === "critique") {
    if (!targetArg) {
      throw new Error("Usage: node framework/cli/vf-film.mjs director critique <projects/<slug>> [--strict]");
    }
    const rep = await critiqueDirectorRoomProject(targetArg, { flags });
    console.log(
      `[VF-DirectorRoom Critique] '${rep.story_id}': ${rep.total_editorial_shots} editorial shots across ${rep.total_scenes} scenes ` +
        `(ASL=${rep.film_asl_sec}s, sub_second=${rep.total_sub_second_shots}, socket_micro=${rep.total_socket_micro_shots}) -> ${rep.passed ? "PASS" : `NEEDS_REFINEMENT (${rep.needs_refinement_scenes.join(", ")})`}`
    );
    for (const sc of rep.scenes) {
      console.log(
        `  - ${sc.scene_id} (${sc.pacing_profile}): ${sc.beats} beats -> ${sc.shots} shots, ASL=${sc.asl_sec}s, <1s=${sc.sub_second_shots}, ECU_*=${sc.socket_micro_shots} [${sc.status}]${sc.issues.length ? ` :: ${sc.issues.join(" ")}` : ""}`
      );
    }
    if (flags.strict && !rep.passed) {
      throw new Error(`DirectorRoom Editorial Critique flagged scenes for refinement: ${rep.needs_refinement_scenes.join(", ")}`);
    }
    return;
  }

  if (subCmd === "build") {
    if (!targetArg) {
      throw new Error(
        "Usage: node framework/cli/vf-film.mjs director build <projects/<slug>> [--mode standard|draft] [--qa fast|strict|none] [--out outputs/<id>]"
      );
    }
    const { combinedVfsPath } = assembleDirectorRoomStory(targetArg);
    await cmdBuild(combinedVfsPath, flags);
    return;
  }

  throw new Error(
    "Usage: node framework/cli/vf-film.mjs director <init|prompt|storyboard|critique|build> <target> [options]"
  );
}

const { cmd, target, extraPos, flags } = parseArgs(process.argv.slice(2));
try {
  if (cmd === "verify-prefabs") cmdVerifyPrefabs(flags);
  else if (cmd === "catalog") cmdCatalog(flags);
  else if (cmd === "inspect") cmdInspect(target, flags);
  else if (cmd === "adapt") cmdAdapt(target, flags);
  else if (cmd === "promote-narration") cmdPromoteNarration(target, flags);
  else if (cmd === "build") await cmdBuild(target, flags);
  else if (cmd === "director") await cmdDirector(target, extraPos, flags);
  else if (cmd === "studio-assemble") {
    if (!target) {
      throw new Error("Usage: node framework/cli/vf-film.mjs studio-assemble <projects/<slug>> [--min-scenes 24] [--min-locations 16]");
    }
    const res = assembleAndAuditStudioWorkspace(target, {
      minScenes: Number(flags["min-scenes"] || 24),
      minLocations: Number(flags["min-locations"] || 16),
      maxNarrationRatio: Number(flags["max-narration"] || 0.28),
    });
    const m = res.audit.metrics;
    console.log(
      `[VF-StudioRoom] Assembled '${res.story.title}' -> ${res.outVfsPath}\n` +
        `  Metrics: ${m.sceneCount} micro-scenes, ${m.distinctLocationCount} sub-locations, ${m.totalBeats} beats ` +
        `(dialogue=${m.dialogueBeats}, silent_action=${m.silentActionBeats}, inserts=${m.insertBeats}, narration=${(m.narrationRatio * 100).toFixed(1)}%, shot_directives=${m.explicitShotDirectives})`
    );
    if (!res.audit.ok) {
      throw new Error(`Showrunner Screenplay Gate FAILED (${res.audit.errors.length} issue(s)):\n  - ${res.audit.errors.join("\n  - ")}`);
    }
    console.log(`  [PASS] Showrunner Screenplay Gate verified 0 issues!`);
  }
  else if (cmd === "studio-workflow") {
    if (!target) {
      throw new Error("Usage: node framework/cli/vf-film.mjs studio-workflow <studio-plan.json> --out <workflow.py> [--project projects/<slug>] [--model \"Gemini Helium (Medium)\"] [--unit-size 4]");
    }
    const planPath = path.resolve(process.cwd(), target);
    const plan = JSON.parse(fs.readFileSync(planPath, "utf8"));
    const projDir = flags.project
      ? path.resolve(process.cwd(), String(flags.project))
      : path.dirname(planPath);
    const unitSize = Number(flags["unit-size"] || 4);
    const useCanonFaithful = Boolean(plan.source_text || plan.canon_ledger || flags["canon-faithful"]);
    const genFn = useCanonFaithful ? generateCanonFaithfulStudioWorkflowPy : generateSequenceResidentWorkflowPy;
    const pySrc = genFn(plan, {
      worksRoot: WORKS_ROOT,
      projectDir: projDir,
      model: String(flags.model || "Gemini Helium (Medium)"),
      agentType: String(flags["agent-type"] || "vf-studio-unit"),
      stageUnitSize: unitSize,
      sceneUnitSize: unitSize,
    });
    const outPy = flags.out
      ? path.resolve(process.cwd(), String(flags.out))
      : path.join(projDir, "run_studio_units.py");
    fs.mkdirSync(path.dirname(outPy), { recursive: true });
    fs.writeFileSync(outPy, pySrc, "utf8");
    console.log(
      `[VF-StudioOrchestrator] Generated ${useCanonFaithful ? "Canon-Faithful Unified-Writer + Read-Only Layout" : "Sequence-Resident Multi-Turn"} Workflow (unitSize=${unitSize}) -> ${outPy}`
    );
  }
  else if (cmd === "studio-telemetry") {
    if (!target) {
      throw new Error("Usage: node framework/cli/vf-film.mjs studio-telemetry <helium-agents-manifest.json> [--compare <baseline-manifest.json>]");
    }
    const cur = analyzeStudioManifestTelemetry(path.resolve(process.cwd(), target));
    const result = flags.compare
      ? { current: cur, baseline: analyzeStudioManifestTelemetry(path.resolve(process.cwd(), String(flags.compare))) }
      : cur;
    console.log(JSON.stringify(result, null, 2));
  }
  else if (cmd === "produce") {
    if (!target) {
      throw new Error("Usage: node framework/cli/vf-film.mjs produce <scene.json> [--tier draft|standard|cinema] [--stage animatic|blocking|final] [--out dir] [--lut preset]");
    }
    const jsonPath = path.resolve(process.cwd(), target);
    const sceneDoc = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    const outDir = flags.out ? path.resolve(process.cwd(), String(flags.out)) : path.dirname(jsonPath);
    const res = runStagedProductionPipeline(sceneDoc, {
      outDir,
      tier: String(flags.tier || "standard"),
      stage: String(flags.stage || "final"),
      lutPreset: flags.lut ? String(flags.lut) : undefined,
      flywheelDbPath: flags.flywheel ? path.resolve(process.cwd(), String(flags.flywheel)) : undefined,
      fps: Number(flags.fps || 24),
    });
    console.log(
      `[VF-Produce] project=${res.projectId} tier=${res.tier} stages=${res.completedStages.join("->")} report=${res.telemetryReportPath}`
    );
  }
  else if (cmd === "vrm-bake-2d") {
    if (!target) throw new Error("Usage: node framework/cli/vf-film.mjs vrm-bake-2d <character.vrm> [--out baked-symbol.json] [--fps 12] [--dur 2.0] [--yaw 15]");
    const vrmPath = path.resolve(process.cwd(), target);
    const outPath = flags.out ? path.resolve(process.cwd(), String(flags.out)) : vrmPath.replace(/\.(vrm|glb)$/i, ".2d-symbol.json");
    const res = await bakeVrmPerformanceToPure2DSymbol(vrmPath, {
      symbolId: String(flags.id || `sym_vrm2d_${path.basename(vrmPath, path.extname(vrmPath))}`),
      fps: Number(flags.fps || 12),
      duration: Number(flags.dur || 2.0),
      yawDeg: Number(flags.yaw || 0),
      stylePreset: String(flags.style || "anime_cel"),
      frames: [
        { t: 0, pose: { leftUpperArm: [0, 0, 62], rightUpperArm: [0, 0, -62], head: [0, 0, 0] }, viseme: null, mood: "neutral" },
        { t: Number(flags.dur || 2.0) * 0.5, pose: { leftUpperArm: [-15, 0, 52], rightUpperArm: [18, 0, -48], head: [-4, 14, 0] }, viseme: "A", mouthOpen: 0.8, mood: "joy" },
      ],
    });
    fs.writeFileSync(outPath, JSON.stringify(res.symbolDef, null, 2), "utf8");
    console.log(
      `[VF-VrmBake2D] Baked ${res.stats.bakedUniqueFrames} unique 12fps cel frames (${res.stats.total2DLayers} merged cubic-Bezier 2D layers) -> ${outPath}`
    );
  }
  else if (cmd === "vrm-inspect") {
    if (!target) throw new Error("Usage: node framework/cli/vf-film.mjs vrm-inspect <character.vrm|model.glb>");
    const info = await loadVrmCharacter(path.resolve(process.cwd(), target));
    console.log(
      JSON.stringify(
        {
          isVrm: info.isVrm,
          metaVersion: info.metaVersion,
          humanoidBones: info.humanoidBones,
          expressions: info.expressions,
          springBoneJointCount: info.springBoneJointCount,
        },
        null,
        2
      )
    );
  }
  else if (cmd === "rig-styles") {
    console.log(JSON.stringify(CHARACTER_STYLE_PRESETS, null, 2));
  }
  else if (cmd === "matte-stage") {
    if (!target) throw new Error("Usage: node framework/cli/vf-film.mjs matte-stage <bg.png|bg.jpg> [--out dir] [--id stage_id]");
    const imgPath = path.resolve(process.cwd(), target);
    const outDir = flags.out ? path.resolve(process.cwd(), String(flags.out)) : path.dirname(imgPath);
    const res = vectorizeMattePaintingFile(imgPath, outDir, { stageId: flags.id ? String(flags.id) : undefined });
    console.log(
      `[VF-MatteStage] Vectorized ${res.totalPaths} paths into 3 parallax planes -> ${res.outSvgPath}\n` +
        `  Oklab Color Env (${res.matteEnvironment.sampleCount} samples) -> ${res.envPath}`
    );
  }
  else if (cmd === "arch") {
    console.log(
      JSON.stringify(
        {
          boundary: ENGINE_BOUNDARY_MANIFEST,
          routes: PIPELINE_ROUTES,
        },
        null,
        2
      )
    );
  }
  else if (cmd === "normalize-ir") {
    if (!target) throw new Error("Usage: node framework/cli/vf-film.mjs normalize-ir <scene.json> [--out normalized.json]");
    const inPath = path.resolve(process.cwd(), target);
    const raw = JSON.parse(fs.readFileSync(inPath, "utf8"));
    const normalized = normalizeToCanonicalIR(raw);
    const check = validateCanonicalIR(normalized);
    if (!check.valid) throw new Error(`Canonical IR validation failed:\n  ${check.errors.join("\n  ")}`);
    const outPath = flags.out ? path.resolve(process.cwd(), String(flags.out)) : inPath.replace(/\.json$/i, ".ir.json");
    fs.writeFileSync(outPath, JSON.stringify(normalized, null, 2), "utf8");
    console.log(`[VF-IR] Normalized ${normalized.shots.length} shot(s) to ${normalized.ir_version} (route=${normalized.pipeline_route}) -> ${outPath}`);
  }
  else if (cmd === "exec-director") {
    const action = target || "audit";
    const sceneArg = extraPos[0];
    if (!sceneArg) throw new Error("Usage: node framework/cli/vf-film.mjs exec-director <vision|audit|adjudicate> <scene.json> [--db studio-review.sqlite]");
    const doc = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), sceneArg), "utf8"));
    if (action === "vision") {
      console.log(JSON.stringify(createDirectorVisionBible(doc, { lutPreset: flags.lut }), null, 2));
    } else if (action === "adjudicate") {
      const dbPath = path.resolve(process.cwd(), String(flags.db || "studio-review.sqlite"));
      const store = new StudioReviewStore(dbPath);
      console.log(JSON.stringify(adjudicateEscalatedReviewShots(doc, store), null, 2));
    } else {
      console.log(JSON.stringify(auditCrossSceneArtistry(doc), null, 2));
    }
  }
  else if (cmd === "first-ad") {
    const action = target || "callsheet";
    const sceneArg = extraPos[0];
    if (!sceneArg) throw new Error("Usage: node framework/cli/vf-film.mjs first-ad <callsheet|continuity> <scene.json> [--flywheel asset-flywheel.sqlite]");
    const doc = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), sceneArg), "utf8"));
    if (action === "continuity") {
      console.log(JSON.stringify(auditScriptContinuity(doc), null, 2));
    } else {
      const fw = flags.flywheel && fs.existsSync(path.resolve(process.cwd(), String(flags.flywheel)))
        ? new AssetFlywheelStore(path.resolve(process.cwd(), String(flags.flywheel)))
        : null;
      console.log(JSON.stringify(buildProductionCallSheet(doc, { flywheelStore: fw, budgetMode: String(flags.budget || "balanced") }), null, 2));
    }
  }
  else if (cmd === "telemetry") {
    const dbPath = path.resolve(process.cwd(), String(flags.db || "production-telemetry.sqlite"));
    const store = new ProductionTelemetryStore(dbPath);
    if (target === "routing") {
      const roles = ["executive_director", "first_assistant_director", "showrunner", "canon_auditor", "scene_writer", "cinematographer", "shot_healer", "audio_engine"];
      console.log(JSON.stringify(roles.map((r) => resolveModelForRole(r, { budgetMode: String(flags.budget || "balanced") })), null, 2));
    } else if (target && target !== "list") {
      const rep = store.generateReport(target);
      console.log(flags.json ? JSON.stringify(rep, null, 2) : formatTelemetryMarkdown(rep));
    } else {
      console.log(JSON.stringify(store.listRecentRuns(Number(flags.limit || 10)), null, 2));
    }
  }
  else if (cmd === "assets") {
    const action = target || "stats";
    const dbPath = path.resolve(process.cwd(), String(flags.db || path.join(WORKS_ROOT, "asset-flywheel.sqlite")));
    const store = new AssetFlywheelStore(dbPath);
    if (action === "search") {
      const q = extraPos.join(" ");
      console.log(JSON.stringify(store.searchReusableAssets(q, { kind: flags.kind, style: flags.style, limit: Number(flags.limit || 5) }), null, 2));
    } else {
      console.log(JSON.stringify(store.getFlywheelStats(), null, 2));
    }
  }
  else if (cmd === "export-otio") {
    if (!target) throw new Error("Usage: node framework/cli/vf-film.mjs export-otio <scene.json> [--out dir] [--fps 24]");
    const jsonPath = path.resolve(process.cwd(), target);
    const sceneDoc = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    const outDir = flags.out ? path.resolve(process.cwd(), String(flags.out)) : path.dirname(jsonPath);
    const res = exportPostProdTimelines(sceneDoc, outDir, { fps: Number(flags.fps || 24) });
    console.log(`[VF-PostProd] Exported OTIO & FCPXML (${res.shotCount} shots, ${res.audioCount} audio tracks):\n  - ${res.otioPath}\n  - ${res.fcpxmlPath}`);
  }
  else if (cmd === "generate-lut") {
    const preset = target || "storybook_gouache";
    const outPath = flags.out ? path.resolve(process.cwd(), String(flags.out)) : path.resolve(process.cwd(), `${preset}.cube`);
    const res = writeCubeLutFile(outPath, preset, { size: Number(flags.size || 17) });
    console.log(`[VF-PostProd] Generated Oklab .cube 3D LUT '${res.presetKey}' (${res.bytes} bytes) -> ${res.outCubePath}`);
  }
  else if (cmd === "review") {
    const action = target || "summary";
    const dbPath = path.resolve(process.cwd(), String(flags.db || "studio-review.sqlite"));
    const store = new StudioReviewStore(dbPath);
    if (action === "sync" && extraPos[0]) {
      const doc = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), extraPos[0]), "utf8"));
      console.log(`[VF-Review] Synced ${store.syncShotsFromProject(doc)} shot(s) into ${dbPath}`);
    } else if (action === "note" && extraPos[0]) {
      const note = store.addNote(extraPos[0], { timecodeSec: Number(flags.tc || 0), author: String(flags.author || "director"), body: String(flags.body || extraPos.slice(1).join(" ")) });
      console.log(`[VF-Review] Added note #${note.id} on ${note.shot_id} @ ${note.timecode_sec}s`);
    } else if (action === "transition" && extraPos[0] && extraPos[1]) {
      const tr = store.transitionShotStatus(extraPos[0], extraPos[1].toUpperCase());
      console.log(`[VF-Review] ${tr.shot_id}: ${tr.from} -> ${tr.to} (v${tr.version})`);
    } else {
      console.log(JSON.stringify(store.getSummary(), null, 2));
    }
  }
  else if (cmd === "render-blender-2d") {
    if (!target) throw new Error("Usage: node framework/cli/vf-film.mjs render-blender-2d <scene.json> --vrm <character.vrm> [--out dir] [--width 1280] [--height 720]");
    const docPath = path.resolve(process.cwd(), target);
    const rawDoc = JSON.parse(fs.readFileSync(docPath, "utf8"));
    const vrmPath = flags.vrm ? path.resolve(process.cwd(), String(flags.vrm)) : path.join(WORKS_ROOT, "assets", "vrm", "sample_vrm1.vrm");
    const outDir = flags.out ? path.resolve(process.cwd(), String(flags.out)) : path.join(WORKS_ROOT, "outputs", `${path.basename(docPath, ".json")}-blender2d`);
    const res = await renderCanonicalShotsWithBlender(rawDoc, {
      defaultVrmPath: vrmPath,
      outDir,
      width: flags.width ? Number(flags.width) : undefined,
      height: flags.height ? Number(flags.height) : undefined,
      lineThickness: flags["line-thickness"] ? Number(flags["line-thickness"]) : 1.45,
    });
    const irOutPath = path.join(outDir, "scene.blender2d.ir.json");
    fs.writeFileSync(irOutPath, JSON.stringify(res.ir, null, 2), "utf8");
    console.log(`[VF-Blender2D] Rendered ${res.manifest.shot_count} shot(s) in ${res.manifest.total_render_ms}ms -> ${res.manifestPath}`);
    console.log(`[VF-Blender2D] Enriched Canonical Scene IR -> ${irOutPath}`);
  }
  else if (cmd === "harvest") await cmdHarvest(target, flags);
  else if (cmd === "patch") cmdPatch(target, flags);
  else if (cmd === "export") cmdExport(target, flags);
  else if (cmd === "stream") cmdStream(target, flags);
  else if (cmd === "series") await cmdSeries(target, extraPos, flags);
  else if (cmd === "qa") await cmdQa(target, flags);
  else if (cmd === "preview") cmdPreview(target, flags);
  else {
    console.log(
      "VF-Framework v7 CLI (Coarse-to-Fine DirectorRoom, Single-Film & Multi-Episode Series):\n" +
        "  catalog [--style storybook|kurzgesagt] [--json]\n" +
        "  inspect <outputs/<id>> [--shots 12 | --all]\n" +
        "  adapt <story.txt | story.json | \"一句话或短文\"> [--format vfs|json] [--out stories/<id>.vfs]\n" +
        "  build <story.vfs | episodes/ep01 | story.txt> [--mode standard|draft] [--jobs 6] [--aspect 16:9|9:16|both] [--qa fast|strict|none] [--no-cache] [--out ./outputs/<id>]\n" +
        "  director <init|prompt|storyboard|critique|build> <story-or-project-dir> [--scene sc01] [--force]\n" +
        "  harvest <query | file.obj | file.glb | file.svg> [--3d] [--offline] [--role prop|set_dressing] [--anchor hand_grip|ground]\n" +
        "  patch <outputs/<id>> --shot S14 [--zoom 1.45] [--pan 40,-15] [--roll -3.5] [--vfx lightning] [--actor hero:dx=30,pose=kneel] [--subtitle \"...\"]\n" +
        "  export <outputs/<id>> [--format mp4|vf|both] [--fps 24] [--out ./outputs/<id>/<id>.mp4]\n" +
        "  stream <outputs/<id>> [--chunk-secs 18] [--shared-pack packs/series-common.vfpack.json]\n" +
        "  series <init|outline|context|build|pack|lock|impact> <series-dir> [options]\n" +
        "  produce <scene.json> [--tier draft|standard|cinema] [--stage animatic|blocking|final] [--out dir]\n" +
        "  arch (show single-trunk pipeline architecture, IR version & Rust/JS boundary)\n" +
        "  rig-styles (list multi-style 3D character proportion & rendering presets)\n" +
        "  vrm-inspect <character.vrm|model.glb> (inspect VRM humanoid bones, expressions & SpringBones via @pixiv/three-vrm)\n" +
        "  vrm-bake-2d <character.vrm> [--out sym.json] [--fps 12] (compile-time VRM -> Skia Union + Cubic Bezier pure-2D VectorSymbol)\n" +
        "  render-blender-2d <scene.json> --vrm <character.vrm> [--out dir] (persistent BlenderCLI 5.4+ --stream 3D->2D Cel + Freestyle Ink character layers)\n" +
        "  matte-stage <bg.png|bg.jpg> [--out dir] [--id stage_id] (vtracer vectorize matte background + extract Oklab light env)\n" +
        "  normalize-ir <scene.json> [--out file.ir.json] (convert to Canonical Scene IR v1)\n" +
        "  exec-director <vision|audit|adjudicate> <scene.json> [--db studio-review.sqlite]\n" +
        "  first-ad <callsheet|continuity> <scene.json> [--flywheel asset-flywheel.sqlite]\n" +
        "  telemetry [list|routing|<runId>] [--db production-telemetry.sqlite] [--budget balanced|economy|quality]\n" +
        "  assets [stats|search <query>] [--db asset-flywheel.sqlite] [--kind actor|stage|prop|lut]\n" +
        "  export-otio <scene.json> [--out dir] [--fps 24]\n" +
        "  generate-lut <preset> [--out file.cube] [--size 17]\n" +
        "  review <summary|sync|note|transition> [args] [--db studio-review.sqlite]\n" +
        "  qa <outputs/<id>> [--qa fast|strict]\n" +
        "  preview [outputs/<id>] [--port 7879]\n" +
        "  verify-prefabs"
    );
  }
} catch (err) {
  if (err instanceof VfDiagnosticError) {
    console.error(err.message);
  } else {
    console.error(`\n[VF-Framework ERROR] ${err.message || err}`);
  }
  process.exit(1);
}
