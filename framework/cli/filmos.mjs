#!/usr/bin/env node
/**
 * FilmOS StudioCore CLI — Pure Render-Agnostic Film Industry Production Framework
 * (`framework/cli/filmos.mjs`)
 *
 * Zero imports from any 2D vector, 2D cut-out, or 3D mesh/Blender rendering module.
 * Produces standardized Universal Film Packages (`UFP / CFIR v2`) + optional built-in
 * Previs Leica Reel (`leica-reel.mp4` + `storyboard-sheet.png`), and hands off to any
 * separate external 2D or 3D visual rendering framework via CLI.
 *
 * Commands:
 *   node framework/cli/filmos.mjs arch
 *   node framework/cli/filmos.mjs capabilities [previs|stage_2d|stage_3d]
 *   node framework/cli/filmos.mjs produce <script.json> --out <ufp-dir> [--tier cinema] [--target previs|stage_2d|stage_3d|cap.json] [--previs] [--fps 12]
 *   node framework/cli/filmos.mjs previs <ufp-dir | film.cfir.json> [--fps 12]
 *   node framework/cli/filmos.mjs handoff <ufp-dir> --renderer <external-cli-exe>
 */
import fs from "node:fs";
import path from "node:path";
import { Command } from "commander";
import { FILMOS_DECOUPLED_MANIFEST, FILMOS_STUDIO_ROUTE } from "../contracts/pipeline-architecture.mjs";
import {
  BUILTIN_CAPABILITY_PROFILES,
  invokeExternalRendererCli,
} from "../contracts/renderer-adapter.mjs";
import { runStagedProductionPipeline } from "../production/staged-production-pipeline.mjs";
import { renderPrevisLeicaReel } from "../previs/leica-reel-generator.mjs";

const program = new Command();

program
  .name("filmos")
  .description("Render-Agnostic Film Industry Production & Directing Framework (CFIR v2 / UFP)")
  .version("2.0.0");

program
  .command("arch")
  .description("Display the decoupled Film Industry Framework architecture and renderer boundary")
  .action(() => {
    console.log(JSON.stringify(FILMOS_DECOUPLED_MANIFEST, null, 2));
  });

program
  .command("capabilities [profile]")
  .description("Print built-in RendererCapabilityManifest profiles (previs | stage_2d | stage_3d)")
  .action((profile) => {
    if (profile && BUILTIN_CAPABILITY_PROFILES[profile]) {
      console.log(JSON.stringify(BUILTIN_CAPABILITY_PROFILES[profile], null, 2));
    } else {
      console.log(JSON.stringify(BUILTIN_CAPABILITY_PROFILES, null, 2));
    }
  });

program
  .command("produce <inputJson>")
  .description("Run full studio production (Director, 1st AD, Cassowary Camera, Visemes, Audio/LUT/OTIO) -> Universal Film Package")
  .requiredOption("-o, --out <dir>", "Output Universal Film Package (UFP) directory")
  .option("--tier <tier>", "Production tier: draft | standard | cinema", "cinema")
  .option("--stage <stage>", "Target gate: animatic | blocking | final", "final")
  .option("--target <rendererTarget>", "Capability profile (previs | stage_2d | stage_3d) or path to capability JSON", "previs")
  .option("--previs", "Also generate zero-dependency Previs Leica Reel MP4 & Storyboard Sheet")
  .option("--fps <fps>", "Previs frame rate", "12")
  .action(async (inputJson, opts) => {
    const inPath = path.resolve(process.cwd(), inputJson);
    const rawDoc = JSON.parse(fs.readFileSync(inPath, "utf8"));
    const outDir = path.resolve(process.cwd(), opts.out);

    let capSpec = opts.target;
    if (capSpec && !BUILTIN_CAPABILITY_PROFILES[capSpec] && fs.existsSync(path.resolve(process.cwd(), capSpec))) {
      capSpec = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), capSpec), "utf8"));
    }

    const res = runStagedProductionPipeline(rawDoc, {
      outDir,
      route: FILMOS_STUDIO_ROUTE,
      tier: opts.tier,
      stage: opts.stage,
      rendererCapabilities: capSpec,
    });

    console.log(`[FilmOS] Completed stages: ${res.completedStages.join(" -> ")} (Artistry=${res.artistryAudit?.artistryScore ?? "n/a"}/100)`);
    if (res.final?.ufpManifestPath) {
      console.log(`[FilmOS] Universal Film Package -> ${res.final.ufpManifestPath}`);
    }

    if (opts.previs && res.final?.cfirPath) {
      const cfir = JSON.parse(fs.readFileSync(res.final.cfirPath, "utf8"));
      const reel = await renderPrevisLeicaReel(cfir, { outDir, fps: Number(opts.fps || 12) });
      console.log(`[FilmOS] Previs Storyboard Sheet -> ${reel.contactSheetPath}`);
      if (reel.mp4Path) console.log(`[FilmOS] Previs Leica Reel MP4  -> ${reel.mp4Path}`);
    }
  });

program
  .command("previs <ufpOrCfir>")
  .description("Render zero-dependency Previs Leica Reel MP4 & Storyboard Sheet from a UFP folder or film.cfir.json")
  .option("--fps <fps>", "Previs frame rate", "12")
  .option("-o, --out <dir>", "Optional override output directory")
  .action(async (ufpOrCfir, opts) => {
    const targetPath = path.resolve(process.cwd(), ufpOrCfir);
    const cfirPath = fs.statSync(targetPath).isDirectory()
      ? path.join(targetPath, "film.cfir.json")
      : targetPath;
    const outDir = opts.out ? path.resolve(process.cwd(), opts.out) : path.dirname(cfirPath);
    const cfir = JSON.parse(fs.readFileSync(cfirPath, "utf8"));
    const reel = await renderPrevisLeicaReel(cfir, { outDir, fps: Number(opts.fps || 12) });
    console.log(JSON.stringify(reel, null, 2));
  });

program
  .command("handoff <ufpDir>")
  .description("Hand off a Universal Film Package directory to a standalone external 2D or 3D visual framework CLI")
  .requiredOption("--renderer <cmd>", "External renderer executable")
  .option("--args <extraArgs>", "Comma-separated initial CLI arguments before --ufp/--out", "")
  .option("-o, --out <rendersDir>", "Override renders output directory")
  .action((ufpDir, opts) => {
    const extraArgs = opts.args ? String(opts.args).split(",").filter(Boolean) : [];
    const receipt = invokeExternalRendererCli({
      command: opts.renderer,
      args: extraArgs,
      ufpDir: path.resolve(process.cwd(), ufpDir),
      outDir: opts.out ? path.resolve(process.cwd(), opts.out) : undefined,
    });
    console.log(JSON.stringify(receipt, null, 2));
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(`[FilmOS ERROR] ${err.message || err}`);
  process.exit(1);
});
