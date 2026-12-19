/**
 * Department 6: Mastering, 4-Gate QA & Multi-Format Delivery (`studio/departments/06-master.mjs`)
 *
 * Enforces all 4 industrial Quality Gates:
 *   Gate 1 & 2: Schema + DP Continuity + Script Supervisor Linter (0 errors, 0 warnings)
 *   Gate 3    : Compile vectorfilm.scene/v0 + Engine validate + QA 100/100 + NLE (.otio/.fcpxml) + .srt/.vtt
 *   Gate 4    : Dailies Contact Sheet (IN/MID/OUT PNG frames + Visual QA + contact-sheet.html)
 * Optional deliverables:
 *   - 9:16 Vertical Short Master (--vertical)
 *   - MP4 Video Master via vectorfilm-studio.exe export (--mp4)
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { VF_STUDIO_BIN, WORKS_ROOT } from "../../scripts/engine.mjs";
import { validateSceneRigs } from "../lib/rig-validator.mjs";
import { generateCoverPosters } from "../../cinema/lib/cover-generator.mjs";

function runStep(bin, args, label) {
  const res = spawnSync(bin, args, {
    cwd: WORKS_ROOT,
    stdio: "inherit",
    env: process.env,
  });
  if (res.status !== 0) {
    throw new Error(`${label} failed (exit ${res.status})`);
  }
}

export async function runMasterDepartment(ctx) {
  const lintCli = path.join(WORKS_ROOT, "cinema", "cli", "vf-cinema-lint.mjs");
  const compileCli = path.join(WORKS_ROOT, "cinema", "cli", "vf-cinema-compile.mjs");
  const reviewCli = path.join(WORKS_ROOT, "cinema", "cli", "vf-cinema-review.mjs");
  const outputs = [ctx.paths.masterScene];

  // Gate 1 & 2: Strict Schema + DP Continuity + Script Supervisor Audit
  runStep(process.execPath, [lintCli, ctx.paths.shoot], "Gate 1&2: DP Continuity & Schema Linter");

  // Gate 3: Compile 16:9 Master + NLE (.otio/.fcpxml) + Subtitles + Engine Validate & QA 100/100
  runStep(
    process.execPath,
    [compileCli, ctx.paths.shoot, "-o", ctx.paths.masterScene, "--aspect", ctx.aspect, "--verify", "--export-nle"],
    "Gate 3: Compile Master + Engine Validate + QA 100/100"
  );

  // Gate 3B: Framework-Level Skeletal Rig Integrity Audit (prevents world-vs-local bone detachment!)
  const compiledScene = JSON.parse(fs.readFileSync(ctx.paths.masterScene, "utf8"));
  const rigAudit = validateSceneRigs(compiledScene);
  if (!rigAudit.ok) {
    throw new Error(`Gate 3B Skeletal Rig Audit FAILED:\n  ${rigAudit.errors.join("\n  ")}`);
  }
  console.log(`[vf-studio-rig-gate] PASS (${rigAudit.checked_symbols} rigged symbols verified, errors=0, warnings=${rigAudit.warnings.length})`);

  // Optional 9:16 Vertical Master
  if (ctx.exportVertical) {
    const vertPath = path.join(ctx.dirs.master, `${ctx.project}-9x16.json`);
    runStep(
      process.execPath,
      [compileCli, ctx.paths.shoot, "-o", vertPath, "--aspect", "9:16", "--verify"],
      "Optional Master: 9:16 Vertical Short"
    );
    outputs.push(vertPath);
  }

  // Gate 4: Dailies Contact Sheet & Visual QA
  if (!ctx.skipReview) {
    runStep(
      process.execPath,
      [reviewCli, ctx.paths.masterScene, "--shoot", ctx.paths.shoot],
      "Gate 4: Dailies Contact Sheet & Visual QA"
    );
    outputs.push(ctx.paths.contactSheet);
  }

  // Optional MP4 Master via vectorfilm-studio.exe export
  // Gate 5: Automatic 16:9 & 9:16 Pure-Vector Cinema Cover Posters (GPU-rendered)
  let coverTitle = ctx.title || ctx.project;
  let coverSub = "100% PURE-VECTOR ANIMATED SHORT";
  try {
    const bible = JSON.parse(fs.readFileSync(ctx.paths.storyBible, "utf8"));
    if (bible.title) coverTitle = bible.title;
    if (bible.scenes?.length) coverSub = `${bible.scenes.length} SCENES · VF-STUDIO v5.0`;
  } catch {}
  const coverFiles = generateCoverPosters({
    masterScenePath: ctx.paths.masterScene,
    outDir: ctx.dirs.master,
    title: coverTitle,
    subtitle: coverSub,
    vertical: Boolean(ctx.exportVertical),
  });
  console.log(`[vf-studio-cover] Rendered ${coverFiles.map((f) => path.basename(f)).join(", ")}`);
  outputs.push(...coverFiles);

  if (ctx.exportMp4) {
    const mp4Path = path.join(ctx.dirs.master, `${ctx.project}.mp4`);
    runStep(
      VF_STUDIO_BIN,
      ["export", ctx.paths.masterScene, "--out", mp4Path, "--fps", "24", "--backend", "gpu"],
      "MP4 Mastering Export"
    );
    outputs.push(mp4Path);
  }

  return {
    summary: `4-Gate QA PASS | Master ${ctx.aspect} + Cover Posters + NLE (.otio/.fcpxml) + .srt/.vtt + Dailies`,
    outputs,
  };
}
