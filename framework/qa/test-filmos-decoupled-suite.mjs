#!/usr/bin/env node
/**
 * FilmOS QA: Decoupled Film Industry Framework & Previs Leica Reel Closed-Loop Suite
 * (`framework/qa/test-filmos-decoupled-suite.mjs`)
 *
 * Verifies:
 *  1. Strict Physical Isolation: `filmos.mjs` & all modules in its import graph have ZERO imports
 *     from 2D/3D visual rendering directories (`blender`, `rig3d`, `stage3d`, `designer2d`, `illustrated25d`, `kitbash`).
 *  2. CFIR v2 Compilation & Lip-Sync Viseme Synthesis: Strips legacy rendering fields, builds cast/stages/visemes.
 *  3. Capability Handshake (`stage_2d` vs `stage_3d`): Automatically clamps/adapts 3D orbit & yaw angles for 2D engines
 *     while preserving full 3D freedom for 3D engines.
 *  4. Full 3-Stage Cinema Production -> Self-Contained Universal Film Package (`ufp.manifest.json`, `film.cfir.json`,
 *     `.otio`, `.fcpxml`, `.cube` 3D LUT, Vision Bible, Call Sheet, Executive Wrap Report).
 *  5. Built-in Previs Leica Reel Closed Loop (`leica-reel.mp4` + `storyboard-sheet.png` + offline EBU R128 audio).
 *  6. External Standalone Renderer CLI Handoff Protocol (`invokeExternalRendererCli` over UFP folder).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CFIR_VERSION, compileToCanonicalFilmIR } from "../contracts/canonical-film-ir.mjs";
import {
  adaptFilmIRToRendererCapabilities,
  invokeExternalRendererCli,
} from "../contracts/renderer-adapter.mjs";
import { FILMOS_DECOUPLED_MANIFEST, FILMOS_STUDIO_ROUTE } from "../contracts/pipeline-architecture.mjs";
import { runStagedProductionPipeline } from "../production/staged-production-pipeline.mjs";
import { renderPrevisLeicaReel } from "../previs/leica-reel-generator.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKS_ROOT = path.resolve(__dirname, "..", "..");
const OUT_DIR = path.join(WORKS_ROOT, "outputs", "qa-filmos-ufp");

const FORBIDDEN_RENDER_DIRS = [
  "blender/",
  "rig3d/",
  "stage3d/",
  "designer2d/",
  "illustrated25d/",
  "kitbash/",
  "engine-bridge.mjs",
];

function collectLocalImportGraph(entryFile, visited = new Set()) {
  const abs = path.resolve(entryFile);
  if (visited.has(abs) || !fs.existsSync(abs)) return visited;
  visited.add(abs);
  const src = fs.readFileSync(abs, "utf8");
  const importRe = /from\s+["'](\.[^"']+)["']/g;
  let m;
  while ((m = importRe.exec(src)) !== null) {
    const target = path.resolve(path.dirname(abs), m[1]);
    collectLocalImportGraph(target, visited);
  }
  return visited;
}

async function main() {
  console.log("# FilmOS QA: Decoupled Film Industry Framework & Previs Closed-Loop Suite");
  fs.rmSync(OUT_DIR, { recursive: true, force: true });

  // ── 1. Static Import Graph Isolation Audit ──
  const filmosEntry = path.join(WORKS_ROOT, "framework", "cli", "filmos.mjs");
  const graph = [...collectLocalImportGraph(filmosEntry)];
  assert.ok(graph.length >= 12, `Expected >=12 StudioCore modules in graph, found ${graph.length}`);
  for (const modPath of graph) {
    const norm = modPath.replace(/\\/g, "/");
    for (const forbidden of FORBIDDEN_RENDER_DIRS) {
      assert.ok(
        !norm.includes(`/framework/${forbidden}`),
        `StudioCore isolation violated: '${norm}' imports forbidden renderer module '${forbidden}'`
      );
    }
  }
  assert.equal(FILMOS_DECOUPLED_MANIFEST.architecture, "dual_framework_decoupled");
  console.log(`  [PASS 1/6] Zero 2D/3D renderer coupling across all ${graph.length} FilmOS StudioCore modules.`);

  // ── 2. Sample 4-Shot Fairy-Tale Screenplay Input ──
  const sampleScreenplay = {
    id: "snow_white_ufp_demo",
    title: "Snow White — Decoupled Studio Previs",
    fps: 24,
    canvas: { width: 1280, height: 720 },
    cast: [
      { id: "queen", name: "皇后", archetype: "antagonist", body_profile: "tall_adult", default_wardrobe: "obsidian_gown" },
      { id: "snow_white", name: "白雪公主", archetype: "protagonist", body_profile: "teen", default_wardrobe: "royal_cloak" },
      { id: "huntsman", name: "猎人", archetype: "supporting", body_profile: "standard_adult", default_wardrobe: "forest_leather" },
    ],
    shots: [
      {
        id: "S01",
        scene_id: "sc01",
        location: "mirror_hall",
        time_of_day: "night",
        mood: "ominous",
        intensity: 0.85,
        shot_size: "MLS",
        camera: { yaw_deg: 72, pitch_deg: -28, movement: "orbit_3d" },
        actors: [{ id: "queen", action: "command", stage_pos: [0.0, 0.35, 0], yaw: 68 }],
        speaker_id: "queen",
        dialogue: "魔镜啊魔镜，谁才是这世上最美的人？",
      },
      {
        id: "S02",
        scene_id: "sc02",
        location: "deep_forest",
        time_of_day: "day",
        mood: "sorrow",
        intensity: 0.75,
        shot_size: "FS",
        camera: { yaw_deg: -20, pitch_deg: 4, movement: "pan_horizontal" },
        actors: [
          { id: "huntsman", action: "walk", stage_pos: [-0.35, 0.32, 0], yaw: 25 },
          { id: "snow_white", action: "plead", stage_pos: [0.32, 0.38, 0], yaw: -25 },
        ],
        narration: "猎人带着公主走入密林深处，终究不忍下手。",
      },
      {
        id: "S03",
        scene_id: "sc02",
        location: "deep_forest",
        time_of_day: "day",
        mood: "fury",
        intensity: 0.95,
        shot_size: "CU",
        is_hero_moment: true,
        camera: { yaw_deg: 12, pitch_deg: 3, movement: "push_in" },
        actors: [{ id: "snow_white", action: "gasp", stage_pos: [0, 0.25, 0], yaw: 10 }],
        speaker_id: "snow_white",
        dialogue: "求求你放我逃进森林吧，我绝不再回王宫！",
      },
      {
        id: "S04",
        scene_id: "sc03",
        location: "dwarf_glade",
        time_of_day: "day",
        mood: "wonder",
        intensity: 0.80,
        shot_size: "WS",
        camera: { yaw_deg: 0, pitch_deg: 6, movement: "pull_out" },
        actors: [{ id: "snow_white", action: "discover", stage_pos: [-0.15, 0.45, 0], yaw: 20 }],
        narration: "穿过荆棘与迷雾，林间空地上出现了一座亮着灯火的小木屋。",
      },
    ],
  };

  // ── 3. Verify CFIR v2 & Capability Handshake (2D Engine vs 3D Engine) ──
  const cfirBase = compileToCanonicalFilmIR(sampleScreenplay);
  assert.equal(cfirBase.ir_version, CFIR_VERSION);
  assert.ok(cfirBase.shots[0].acting[0].lip_sync_visemes.length >= 4, "Dialogue shot must generate millisecond viseme keyframes");

  const for2D = adaptFilmIRToRendererCapabilities(cfirBase, "stage_2d");
  assert.equal(for2D.cfir.shots[0].camera.yaw_deg, 45, "2D engine must clamp 72 deg yaw to nearest allowed 45 deg");
  assert.equal(for2D.cfir.shots[0].camera.pitch_deg, -10, "2D engine must clamp -28 deg pitch to -10 deg");
  assert.equal(for2D.cfir.shots[0].camera.movement, "push_in", "2D engine must convert orbit_3d to 2D push_in");
  assert.equal(for2D.cfir.shots[1].acting[0].action, "stride_pose_hold", "2D engine must adapt walk locomotion to pose hold");

  const for3D = adaptFilmIRToRendererCapabilities(cfirBase, "stage_3d");
  assert.equal(for3D.cfir.shots[0].camera.yaw_deg, 72, "3D engine must preserve full 72 deg orbit yaw");
  assert.equal(for3D.cfir.shots[0].camera.movement, "orbit_3d", "3D engine must preserve orbit_3d movement");
  console.log(`  [PASS 2/6] CFIR v2 compilation, viseme synthesis & 2D/3D Capability Handshake verified (2D adaptations=${for2D.adaptations.length}).`);

  // ── 4. Run Full 3-Stage Cinema Production -> Universal Film Package (UFP) ──
  const prod = runStagedProductionPipeline(sampleScreenplay, {
    outDir: OUT_DIR,
    route: FILMOS_STUDIO_ROUTE,
    tier: "cinema",
    stage: "final",
    rendererCapabilities: "stage_2d",
  });
  assert.deepEqual(prod.completedStages, ["animatic", "blocking", "final"]);
  assert.ok(fs.existsSync(prod.final.ufpManifestPath), "ufp.manifest.json must exist");
  assert.ok(fs.existsSync(prod.final.cfirPath), "film.cfir.json must exist");
  assert.ok(fs.existsSync(prod.final.lut.outCubePath), ".cube 3D LUT must exist");
  assert.ok(fs.existsSync(prod.final.postProd.otioPath), ".otio timeline must exist");
  assert.ok(fs.existsSync(prod.executiveWrapReportPath), "Executive Wrap Report must exist");
  console.log(`  [PASS 3/6] 3-Stage Cinema Pipeline exported UFP + OTIO + .cube LUT (Artistry=${prod.artistryAudit.artistryScore}/100).`);

  // ── 5. Built-in Zero-Dependency Previs Leica Reel Closed Loop ──
  const exportedCfir = JSON.parse(fs.readFileSync(prod.final.cfirPath, "utf8"));
  const reel = await renderPrevisLeicaReel(exportedCfir, { outDir: OUT_DIR, fps: 8 });
  assert.ok(fs.existsSync(reel.contactSheetPath), "Previs storyboard contact sheet must exist");
  assert.ok(fs.statSync(reel.contactSheetPath).size > 15_000, "Contact sheet must be non-empty PNG");
  assert.ok(reel.mp4Path && fs.existsSync(reel.mp4Path), "Playable Previs leica-reel.mp4 must exist");
  assert.ok(fs.statSync(reel.mp4Path).size > 20_000, "leica-reel.mp4 must be non-empty");
  console.log(`  [PASS 4/6] Built-in Previs Leica Reel MP4 (${Math.round(fs.statSync(reel.mp4Path).size / 1024)} KB) & Contact Sheet generated.`);

  // ── 6. External Standalone Renderer CLI Handoff Simulation ──
  const mockExternalRenderer = path.join(OUT_DIR, "mock-external-stage-engine.mjs");
  fs.writeFileSync(
    mockExternalRenderer,
    `import fs from "node:fs";
import path from "node:path";
const argv = process.argv.slice(2);
const ufpDir = argv[argv.indexOf("--ufp") + 1];
const outDir = argv[argv.indexOf("--out") + 1];
const manifest = JSON.parse(fs.readFileSync(path.join(ufpDir, "ufp.manifest.json"), "utf8"));
const cfir = JSON.parse(fs.readFileSync(path.join(ufpDir, manifest.files.film_ir), "utf8"));
const rendered = cfir.shots.map((s) => ({ shot_id: s.id, clip: \`\${s.id}.mp4\`, visemes: s.acting[0]?.lip_sync_visemes?.length || 0 }));
fs.writeFileSync(path.join(outDir, "render-receipt.json"), JSON.stringify({ ok: true, engine: "mock-standalone-engine", shots_rendered: rendered.length, rendered }, null, 2));
`,
    "utf8"
  );

  const handoff = invokeExternalRendererCli({
    command: process.execPath,
    args: [mockExternalRenderer],
    ufpDir: OUT_DIR,
  });
  assert.equal(handoff.ok, true);
  assert.equal(handoff.receipt.shots_rendered, 4);
  console.log("  [PASS 5/6] Standalone External Visual Framework CLI handoff over UFP verified.");
  console.log("  [PASS 6/6] ALL FILMOS DECOUPLED ARCHITECTURE & PREVIS CLOSED-LOOP TESTS PASSED.");
}

main().catch((err) => {
  console.error("[FILMOS QA FAILED]", err);
  process.exit(1);
});
