#!/usr/bin/env node
/**
 * VF-Studio Industrial CLI (`studio/cli/vf-studio.mjs`)
 *
 * Commands:
 *   node studio/cli/vf-studio.mjs produce --prompt "..." --out productions/my-film [--title "..."] [--vertical] [--mp4] [--no-audio] [--no-review]
 *   node studio/cli/vf-studio.mjs produce --story story.txt --out productions/my-film
 *   node studio/cli/vf-studio.mjs rerun --out productions/my-film --from 03-layout
 *   node studio/cli/vf-studio.mjs preview productions/my-film [--port 7879]
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { runStudioPipeline } from "../pipeline.mjs";
import { VF_STUDIO_BIN, WORKS_ROOT } from "../../scripts/engine.mjs";

function printHelp() {
  console.log(`VF-Studio Pipeline v3.0 CLI
Usage:
  vf-studio produce --prompt "<story>" --out productions/<name> [options]
  vf-studio produce --story <file.txt> --out productions/<name> [options]
  vf-studio rerun   --out productions/<name> --from <dept-id>
  vf-studio preview productions/<name> [--port 7879]

Options:
  --title "<text>"   Custom film title
  --project <id>     Custom project slug
  --aspect 16:9      Target master aspect (16:9 | 9:16 | 1:1 | 2.39:1)
  --vertical         Also deliver 9:16 vertical short master
  --mp4              Also render MP4 video master via FFmpeg
  --no-audio         Skip TTS/BGM synthesis
  --no-review        Skip contact sheet rendering
  --from <dept>      Start from department (01-story..06-master)
  --only <dept>      Run a single department`);
}

async function main() {
  const argv = process.argv.slice(2);
  if (!argv.length || argv.includes("--help") || argv.includes("-h")) {
    printHelp();
    process.exit(0);
  }

  const cmd = argv[0];
  if (cmd === "preview") {
    const target = argv[1];
    if (!target) {
      console.error("Usage: vf-studio preview <production-dir-or-json> [--port 7879]");
      process.exit(1);
    }
    const portIdx = argv.indexOf("--port");
    const port = portIdx >= 0 && argv[portIdx + 1] ? argv[portIdx + 1] : "7879";
    const absTarget = path.resolve(target);
    const sceneFile = fs.statSync(absTarget).isDirectory()
      ? path.join(absTarget, "05-master", `${path.basename(absTarget)}.json`)
      : absTarget;
    spawnSync(VF_STUDIO_BIN, ["preview", sceneFile, "--port", port, "--backend", "gpu"], {
      cwd: WORKS_ROOT,
      stdio: "inherit",
    });
    return;
  }

  const opts = {
    prompt: "",
    storyFile: null,
    productionDir: null,
    project: null,
    title: null,
    aspect: "16:9",
    skipAudio: false,
    skipReview: false,
    exportMp4: false,
    exportVertical: false,
    fromDept: null,
    onlyDept: null,
  };

  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--prompt" && argv[i + 1]) opts.prompt = argv[++i];
    else if (a === "--story" && argv[i + 1]) opts.storyFile = argv[++i];
    else if ((a === "--out" || a === "-o") && argv[i + 1]) opts.productionDir = argv[++i];
    else if (a === "--project" && argv[i + 1]) opts.project = argv[++i];
    else if (a === "--title" && argv[i + 1]) opts.title = argv[++i];
    else if (a === "--aspect" && argv[i + 1]) opts.aspect = argv[++i];
    else if (a === "--from" && argv[i + 1]) opts.fromDept = argv[++i];
    else if (a === "--only" && argv[i + 1]) opts.onlyDept = argv[++i];
    else if (a === "--no-audio") opts.skipAudio = true;
    else if (a === "--no-review") opts.skipReview = true;
    else if (a === "--mp4") opts.exportMp4 = true;
    else if (a === "--vertical") opts.exportVertical = true;
  }

  if (opts.storyFile) {
    opts.prompt = fs.readFileSync(path.resolve(opts.storyFile), "utf8").trim();
  }
  if (!opts.productionDir) {
    opts.productionDir = path.join(WORKS_ROOT, "productions", "untitled-film");
  }
  if (cmd === "produce" && !opts.prompt) {
    console.error("Error: produce requires --prompt \"...\" or --story <file.txt>");
    process.exit(1);
  }

  await runStudioPipeline(opts);
}

main().catch((err) => {
  console.error(`\n❌ VF-Studio Pipeline Error: ${err.message}`);
  process.exit(1);
});
