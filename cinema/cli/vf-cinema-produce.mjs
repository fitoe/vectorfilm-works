#!/usr/bin/env node
/**
 * VF-Cinema Autonomous End-to-End Film Producer CLI (`cinema/cli/vf-cinema-produce.mjs`)
 *
 * Usage:
 *   node cinema/cli/vf-cinema-produce.mjs --prompt "月夜，恶毒王后走进魔镜大殿..." --out projects/snow-white-auto
 *   node cinema/cli/vf-cinema-produce.mjs --story story.txt --out projects/my-film [--title "片名"] [--aspect 16:9] [--no-audio] [--no-review]
 *
 * Full Autonomous Industrial Pipeline:
 *   1. Auto-Director (`auto-director.mjs`): Prompt -> Fountain Screenplay + Beats + Semantic SDL Stage + Color Script + Shooting Script
 *   2. Beat-Only Multi-Voice Audio Synthesis: Edge-TTS (only dialogue/VO beats; silent beats stay silent!) + Visemes + BGM + Foley SFX
 *   3. DP Continuity Linter (`vf-cinema-lint`): Schema + 180° Axis + 30° Rule + Eyeline + Script Supervisor Ledger
 *   4. VF-Cinema Compiler (`vf-cinema-compile`): vectorfilm.scene/v0 + .srt/.vtt + manifest.lock.json + mix-plan.json + .otio/.fcpxml + Engine Validate + QA
 *   5. Dailies Contact Sheet (`vf-cinema-review`): IN/MID/OUT rendered PNGs + interactive contact-sheet.html
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { autoDirectStory } from "../lib/auto-director.mjs";
import { VF_AUDIO_PIPELINE, WORKS_ROOT } from "../../scripts/engine.mjs";

function parseArgs(argv) {
  const opts = {
    prompt: "",
    storyFile: null,
    outDir: null,
    project: null,
    title: null,
    aspect: "16:9",
    noAudio: false,
    noReview: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--prompt" && argv[i + 1]) opts.prompt = argv[++i];
    else if (a === "--story" && argv[i + 1]) opts.storyFile = argv[++i];
    else if (a === "--out" && argv[i + 1]) opts.outDir = argv[++i];
    else if (a === "--project" && argv[i + 1]) opts.project = argv[++i];
    else if (a === "--title" && argv[i + 1]) opts.title = argv[++i];
    else if (a === "--aspect" && argv[i + 1]) opts.aspect = argv[++i];
    else if (a === "--no-audio") opts.noAudio = true;
    else if (a === "--no-review") opts.noReview = true;
    else if (a === "--help" || a === "-h") {
      console.log(`VF-Cinema Autonomous Producer
Usage:
  node cinema/cli/vf-cinema-produce.mjs --prompt "<short story>" --out projects/<name> [--title "<title>"] [--aspect 16:9] [--no-audio] [--no-review]
  node cinema/cli/vf-cinema-produce.mjs --story <file.txt> --out projects/<name>`);
      process.exit(0);
    }
  }
  if (opts.storyFile) {
    opts.prompt = fs.readFileSync(path.resolve(opts.storyFile), "utf8").trim();
  }
  if (!opts.prompt) {
    console.error("Error: Please provide --prompt \"...\" or --story <file.txt>");
    process.exit(1);
  }
  if (!opts.outDir) {
    opts.outDir = path.join(WORKS_ROOT, "projects", "auto-film");
  }
  return opts;
}

function runNode(scriptPath, args = [], label = "") {
  if (label) console.log(`\n━━ ${label} ━━`);
  const res = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: WORKS_ROOT,
    stdio: "inherit",
    env: process.env,
  });
  if (res.status !== 0) {
    console.error(`❌ Step failed (${label || path.basename(scriptPath)}), exit code ${res.status}`);
    process.exit(res.status || 1);
  }
}

function synthesizeBeatOnlyAudio(generated) {
  const { beatsPath, shootPath } = generated.paths;
  const beatsDoc = JSON.parse(fs.readFileSync(beatsPath, "utf8"));
  const shootDoc = JSON.parse(fs.readFileSync(shootPath, "utf8"));
  const audioDir = path.join(generated.outDir, "audio");
  fs.mkdirSync(audioDir, { recursive: true });

  // Build 1-shot-per-beat helper JSON: ONLY dialogue/narration beats receive TTS!
  // Silent `action_silent` beats have empty dialogue so they remain genuinely silent.
  let tCursor = 0;
  const helperShots = [];
  for (const beat of beatsDoc.beats) {
    const dur = Number(beat.duration || 3.0);
    const hasSpeech = (beat.kind === "dialogue" || beat.kind === "narration") && beat.text && beat.text.trim().length > 0;
    const mappedSpeaker =
      beat.speaker === "huntsman" ? "prince" : beat.speaker || "narrator";
    helperShots.push({
      id: beat.id,
      start: Number(tCursor.toFixed(2)),
      duration: dur,
      speaker: mappedSpeaker,
      ...(hasSpeech ? { dialogue: [{ speaker: mappedSpeaker, text: beat.text.trim(), delay: 0.15 }] } : {}),
      layers: [],
    });
    tCursor += dur;
  }

  const helperPath = path.join(audioDir, "_tts-helper.json");
  fs.writeFileSync(
    helperPath,
    JSON.stringify(
      {
        schema: "vectorfilm.scene/v0",
        project: generated.project,
        canvas: { width: 1280, height: 720 },
        shots: helperShots,
      },
      null,
      2
    ),
    "utf8"
  );

  runNode(VF_AUDIO_PIPELINE, [helperPath, "--out-dir", audioDir], "Stage 2/5: Beat-Only Multi-Voice Edge-TTS + BGM + Visemes");

  // Read back generated audio tracks & visemes from updated helperPath
  const enriched = JSON.parse(fs.readFileSync(helperPath, "utf8"));
  const audioEntries = enriched.audio || [];

  // Bind BGM track(s)
  const bgmEntry = audioEntries.find((a) => String(a.id || "").includes("bgm") || a.role === "bgm" || a.kind === "bgm");
  if (bgmEntry) {
    const bgmFile = path.basename(bgmEntry.source || bgmEntry.src || "bgm.mp3");
    beatsDoc.bgm_tracks = [
      {
        id: "bgm_main",
        label: "Autonomous Orchestral Score",
        source: `./audio/${bgmFile}`,
        start: 0,
        duration: Number(bgmEntry.duration || tCursor),
        volume: 0.38,
        duck_volume: 0.14,
        duck_attack: 0.2,
        duck_release: 0.45,
      },
    ];
  }

  // Bind each spoken beat's MP3 + visemes and gently extend beat/shot duration if speech is longer
  const durationByBeat = new Map();
  for (const beat of beatsDoc.beats) {
    if (beat.kind !== "dialogue" && beat.kind !== "narration") continue;
    const match = audioEntries.find(
      (a) =>
        (a.id && a.id.includes(beat.id)) ||
        (a.shot_id && a.shot_id === beat.id) ||
        (a.source && path.basename(a.source).includes(beat.id))
    );
    if (!match) continue;
    const mp3Name = path.basename(match.source || match.src);
    const spokenDur = Number(match.duration || beat.duration);
    const paddedDur = Number(Math.max(beat.duration, spokenDur + 0.65).toFixed(2));
    beat.duration = paddedDur;
    durationByBeat.set(beat.id, paddedDur);
    beat.audio = {
      id: `vo_${beat.id}`,
      source: `./audio/${mp3Name}`,
      duration: spokenDur,
      volume: 1.0,
      offset_in_beat: 0.18,
      ...(Array.isArray(match.visemes) && match.visemes.length > 0 ? { visemes: match.visemes } : {}),
    };
  }

  // Sync any shot whose primary beat expanded so speech is never clipped
  for (const shot of shootDoc.shots || []) {
    const primaryBeat = shot.subtitle?.beat_id || (shot.beat_refs || [])[0];
    if (primaryBeat && durationByBeat.has(primaryBeat)) {
      shot.duration = Math.max(shot.duration, durationByBeat.get(primaryBeat));
    }
  }

  fs.writeFileSync(beatsPath, JSON.stringify(beatsDoc, null, 2), "utf8");
  fs.writeFileSync(shootPath, JSON.stringify(shootDoc, null, 2), "utf8");
  try { fs.unlinkSync(helperPath); } catch {}
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  console.log("═══════════════════════════════════════════════════════════");
  console.log("  VF-Cinema Autonomous Producer (Pure-Vector Film Pipeline)");
  console.log("═══════════════════════════════════════════════════════════");
  console.log(`Prompt : ${opts.prompt}`);
  console.log(`Output : ${path.resolve(opts.outDir)}`);

  console.log("\n━━ Stage 1/5: Auto-Director (Fountain + Beats + Semantic SDL + ColorScript + Shoot) ━━");
  const generated = autoDirectStory({
    prompt: opts.prompt,
    outDir: opts.outDir,
    project: opts.project,
    title: opts.title,
  });
  console.log(`✓ Project   : ${generated.project} (${generated.title})`);
  console.log(`✓ Archetype : ${generated.archetype}`);
  console.log(`✓ Structure : ${generated.stats.total_shots} shots | ${generated.stats.dialogue_beats} dialogue beats + ${generated.stats.silent_beats} pure silent beats | ${generated.stats.sdl_set_pieces} semantic SDL set pieces`);

  if (!opts.noAudio) {
    synthesizeBeatOnlyAudio(generated);
  } else {
    console.log("\n━━ Stage 2/5: Audio skipped (--no-audio) ━━");
  }

  const lintCli = path.join(WORKS_ROOT, "cinema", "cli", "vf-cinema-lint.mjs");
  const compileCli = path.join(WORKS_ROOT, "cinema", "cli", "vf-cinema-compile.mjs");
  const reviewCli = path.join(WORKS_ROOT, "cinema", "cli", "vf-cinema-review.mjs");
  const outScenePath = path.join(generated.outDir, "output", `${generated.project}.json`);

  runNode(lintCli, [generated.paths.shootPath], "Stage 3/5: DP Continuity & Script Supervisor Linter");
  runNode(
    compileCli,
    [generated.paths.shootPath, "-o", outScenePath, "--aspect", opts.aspect, "--verify", "--export-nle"],
    "Stage 4/5: Compile Pure-Vector Film + Subtitles + NLE + Engine Verify"
  );

  if (!opts.noReview) {
    runNode(reviewCli, [outScenePath, "--shoot", generated.paths.shootPath], "Stage 5/5: Render Dailies Contact Sheet");
  }

  console.log("\n═══════════════════════════════════════════════════════════");
  console.log("  ✅ AUTONOMOUS PRODUCTION COMPLETE!");
  console.log(`  Film Scene : ${outScenePath}`);
  console.log(`  Contact    : ${path.join(generated.outDir, "output", "review", "contact-sheet.html")}`);
  console.log(`  Preview    : vectorfilm-studio.exe preview "${outScenePath}" --port 7879 --backend gpu`);
  console.log("═══════════════════════════════════════════════════════════");
}

main();
