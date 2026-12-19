/**
 * VF-Studio Pipeline v3.0 — 6-Department Industrial Film Orchestrator
 * (`studio/pipeline.mjs`)
 *
 * Cleanly separates a film production into 6 contract-driven studio departments:
 *   01-story      : Prompt/Story -> Story Bible + Fountain Screenplay + Narrative Beats
 *   02-art        : Story Bible  -> Art Bible + Color Script + Semantic SDL v2 Stages
 *   03-layout     : Beats + SDL  -> DP Cinematography & Blocking Shooting Script
 *   04-animation  : Shoot + Rig6 -> Layered Performance, Expression Slots, X-Sheet & StateMachines
 *   05-sound      : Beats + Shoot-> Beat-Only Multi-Voice Edge-TTS + Visemes + BGM + Foley
 *   06-master     : All Contracts-> vectorfilm.scene/v0 + 4-Gate QA + Multi-Aspect + NLE + Dailies
 */
import fs from "node:fs";
import path from "node:path";
import { runStoryDepartment } from "./departments/01-story.mjs";
import { runArtDepartment } from "./departments/02-art.mjs";
import { runLayoutDepartment } from "./departments/03-layout.mjs";
import { runAnimationDepartment } from "./departments/04-animation.mjs";
import { runSoundDepartment } from "./departments/05-sound.mjs";
import { runMasterDepartment } from "./departments/06-master.mjs";

export const DEPARTMENTS = [
  { id: "01-story",     name: "Dept 1: Story & Screenplay",    fn: runStoryDepartment },
  { id: "02-art",       name: "Dept 2: Art Direction & SDL",   fn: runArtDepartment },
  { id: "03-layout",    name: "Dept 3: Layout & DP",           fn: runLayoutDepartment },
  { id: "04-animation", name: "Dept 4: Animation & Rig v6",    fn: runAnimationDepartment },
  { id: "05-sound",     name: "Dept 5: Sound & Music (3-Bus)", fn: runSoundDepartment },
  { id: "06-master",    name: "Dept 6: Mastering & 4-Gate QA", fn: runMasterDepartment },
];

export function createProductionContext({
  productionDir,
  project = null,
  prompt = "",
  title = null,
  aspect = "16:9",
  skipAudio = false,
  skipReview = false,
  exportMp4 = false,
  exportVertical = false,
}) {
  const absDir = path.resolve(productionDir);
  const projectId = project || path.basename(absDir);
  const dirs = {
    root: absDir,
    story: path.join(absDir, "01-story"),
    art: path.join(absDir, "02-art"),
    stages: path.join(absDir, "02-art", "stages"),
    layout: path.join(absDir, "03-layout"),
    audio: path.join(absDir, "04-audio"),
    master: path.join(absDir, "05-master"),
  };
  for (const d of Object.values(dirs)) fs.mkdirSync(d, { recursive: true });

  return {
    project: projectId,
    prompt,
    title,
    aspect,
    skipAudio,
    skipReview,
    exportMp4,
    exportVertical,
    dirs,
    paths: {
      manifest: path.join(absDir, "production-manifest.json"),
      storyBible: path.join(dirs.story, "story.bible.json"),
      fountain: path.join(dirs.story, "screenplay.fountain"),
      beats: path.join(dirs.story, "beats.json"),
      artBible: path.join(dirs.art, "art.bible.json"),
      colorscript: path.join(dirs.art, "colorscript.json"),
      shoot: path.join(dirs.layout, "shoot.json"),
      masterScene: path.join(dirs.master, `${projectId}.json`),
      contactSheet: path.join(dirs.master, "review", "contact-sheet.html"),
    },
    reports: {},
  };
}

export async function runStudioPipeline(options = {}) {
  const ctx = createProductionContext(options);
  const fromDept = options.fromDept || null;
  const onlyDept = options.onlyDept || null;

  let active = !fromDept;
  const manifest = {
    schema: "vf-studio.production-manifest/v1",
    pipeline_version: "3.0.0",
    project: ctx.project,
    prompt: ctx.prompt,
    started_at: new Date().toISOString(),
    departments: {},
  };

  console.log("══════════════════════════════════════════════════════════════════");
  console.log("  VF-STUDIO PIPELINE v3.0 — Industrial Pure-Vector Film Studio");
  console.log("══════════════════════════════════════════════════════════════════");
  console.log(`Project : ${ctx.project}`);
  console.log(`Dir     : ${ctx.dirs.root}`);
  if (ctx.prompt) console.log(`Prompt  : ${ctx.prompt}`);

  for (const dept of DEPARTMENTS) {
    if (onlyDept && dept.id !== onlyDept) continue;
    if (!onlyDept && fromDept) {
      if (dept.id === fromDept) active = true;
      if (!active) continue;
    }

    const t0 = Date.now();
    console.log(`\n━━ [${dept.id}] ${dept.name} ━━`);
    const report = await dept.fn(ctx);
    const elapsedMs = Date.now() - t0;
    ctx.reports[dept.id] = report;
    manifest.departments[dept.id] = {
      status: "ok",
      elapsed_ms: elapsedMs,
      summary: report?.summary || "completed",
      outputs: report?.outputs || [],
    };
    console.log(`✓ [${dept.id}] ${report?.summary || "Done"} (${elapsedMs}ms)`);
  }

  manifest.completed_at = new Date().toISOString();
  manifest.master_scene = ctx.paths.masterScene;
  manifest.contact_sheet = ctx.paths.contactSheet;
  fs.writeFileSync(ctx.paths.manifest, JSON.stringify(manifest, null, 2), "utf8");

  console.log("\n══════════════════════════════════════════════════════════════════");
  console.log("  ✅ VF-STUDIO PRODUCTION COMPLETE");
  console.log(`  Master Scene  : ${ctx.paths.masterScene}`);
  console.log(`  Contact Sheet : ${ctx.paths.contactSheet}`);
  console.log(`  Manifest      : ${ctx.paths.manifest}`);
  console.log("══════════════════════════════════════════════════════════════════");

  return { ctx, manifest };
}
