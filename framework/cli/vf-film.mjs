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

function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      pos.push(a);
    }
  }
  return { cmd: pos[0] || "help", target: pos[1] || null, flags };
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
  if (val === "fast" || val === "strict" || val === "none") return val;
  throw new Error(`Invalid --qa '${flags.qa}'. Use 'fast' (default), 'strict', or 'none'.`);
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
  const { story, healNotes, sourceFormat } = loadAndNormalizeStoryInput(storyInputArg, {
    flags,
    prefabRegistry,
    strict,
  });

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

  // Stage 1B: Persistent World-State & Physical Fact Inference Engine
  const worldStory = solveWorldStateTimeline(story, prefabRegistry);

  const outDir = flags.out
    ? path.resolve(process.cwd(), flags.out)
    : path.resolve(WORKS_ROOT, "outputs", story.id);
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

  // Stage 4: Deterministic Timeline, Lighting, Acting-Physics & Audio Baking
  const builtMasters = {};
  const builtLines = [];
  for (const aspect of targetAspects) {
    const master = bakeVfMaster({
      story: worldStory,
      solvedShots: solvedByAspect.get(aspect),
      prefabRegistry,
      bgmRelPath,
      sfxTracks,
      audioRelPrefix: "./audio",
      aspect,
      outDir,
      skipCover: isDraft,
    });
    builtMasters[aspect] = {
      scene_file: path.basename(master.outJsonPath),
      ...(isDraft ? {} : { cover_file: path.basename(master.coverPath) }),
      ...master.qaManifest,
    };
    builtLines.push(
      `        - ${aspect}: ${path.basename(master.outJsonPath)} (${(master.sizeBytes / 1024).toFixed(1)} KB, ${master.shotCount} shots, ${master.totalDuration}s${isDraft ? ", draft-silent" : `, ${sfxTracks.length} SFX cues`})`
    );
  }
  console.log(`  [3/4] Baked Master${targetAspects.length > 1 ? "s" : ""}:\n${builtLines.join("\n")}`);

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

  // Stage 5: Automated QA Gate (`fast` default = schema + fact/framing math + 1 GPU frame check)
  if (qaMode !== "none") {
    const qaReport = runGpuQaGate(outDir, { mode: qaMode, aspects: targetAspects });
    const mouthInfo =
      qaMode === "strict"
        ? `, ${qaReport.summary.mouthChecksPassed}/${qaReport.summary.mouthChecksTotal} speaking mouth-ROI checks active`
        : "";
    console.log(
      `  [4/4] QA Gate (${qaMode}) PASSED: ${qaReport.summary.framesRendered} GPU frame${qaReport.summary.framesRendered === 1 ? "" : "s"} audited${mouthInfo}, 0 framing/anatomy errors.`
    );
  } else {
    console.log(`  [4/4] QA Gate skipped (${isDraft ? "--mode draft" : "--qa none"}).`);
  }

  const elapsedSec = ((performance.now() - t0) / 1000).toFixed(2);
  console.log(`  [Done] Built in ${elapsedSec}s -> ${outDir}`);
}

function cmdQa(targetArg, flags) {
  if (!targetArg) {
    throw new Error("Usage: node framework/cli/vf-film.mjs qa <outputs/<slug>> [--qa fast|strict]");
  }
  const outDir = path.resolve(process.cwd(), targetArg);
  const qaMode = resolveQaMode(flags);
  const report = runGpuQaGate(outDir, { mode: qaMode === "none" ? "fast" : qaMode });
  console.log(`[VF-QA:${report.mode}] PASSED (${outDir}):`, JSON.stringify(report.summary));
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
    if (fs.existsSync(cand)) {
      scenePath = cand;
    } else {
      const jsons = fs.readdirSync(resolved).filter((f) => f.endsWith(".json") && !f.startsWith("qa-") && !f.startsWith("_"));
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
    const hasMasterAudio = Boolean(mixBroadcastMasterAudioMp3(sceneDoc, baseDir, masterMixPath));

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

const { cmd, target, flags } = parseArgs(process.argv.slice(2));
try {
  if (cmd === "verify-prefabs") cmdVerifyPrefabs(flags);
  else if (cmd === "catalog") cmdCatalog(flags);
  else if (cmd === "inspect") cmdInspect(target, flags);
  else if (cmd === "adapt") cmdAdapt(target, flags);
  else if (cmd === "build") await cmdBuild(target, flags);
  else if (cmd === "patch") cmdPatch(target, flags);
  else if (cmd === "export") cmdExport(target, flags);
  else if (cmd === "qa") cmdQa(target, flags);
  else if (cmd === "preview") cmdPreview(target, flags);
  else {
    console.log(
      "VF-Framework v5 CLI:\n" +
        "  catalog [--style storybook|kurzgesagt] [--json]\n" +
        "  inspect <outputs/<id>> [--shots 12 | --all]\n" +
        "  adapt <story.txt | story.json | \"一句话或短文\"> [--format vfs|json] [--out stories/<id>.vfs]\n" +
        "  build <story.vfs | story.json | story.txt | \"一句话或短文\"> [--mode standard|draft] [--jobs 6] [--aspect 16:9|9:16|both] [--qa fast|strict|none] [--strict] [--out ./outputs/<id>]\n" +
        "  patch <outputs/<id>> --shot S14 [--zoom 1.45] [--pan 40,-15] [--roll -3.5] [--vfx lightning] [--actor hero:dx=30,pose=kneel] [--subtitle \"...\"]\n" +
        "  export <outputs/<id>> [--format mp4|vf|both] [--fps 24] [--out ./outputs/<id>/<id>.mp4]\n" +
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
