#!/usr/bin/env node
/**
 * CLI: Incremental Shot-Level Render Graph with Content-Addressed Cache & Parallel Workers.
 * Usage: node cinema/cli/vf-cinema-render.mjs <scene.json> [--fps 12] [--width 640] [--height 360] [--dry-run]
 */
import { executeIncrementalRenderGraph } from "../lib/render-graph.mjs";

const args = process.argv.slice(2);
const scenePath = args[0];
if (!scenePath) {
  console.error("Usage: node cinema/cli/vf-cinema-render.mjs <scene.json> [--fps 12] [--width 640] [--height 360] [--dry-run]");
  process.exit(1);
}

const getNum = (flag, def) => {
  const idx = args.indexOf(flag);
  return idx !== -1 ? Number(args[idx + 1]) : def;
};

const fps = getNum("--fps", 8);
const width = getNum("--width", 480);
const height = getNum("--height", 270);
const dryRun = args.includes("--dry-run");

const t0 = Date.now();
const res = await executeIncrementalRenderGraph({ scenePath, fps, width, height, dryRun });
const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
console.log(
  `[vf-cinema-render] ${res.project}: ${res.totalShots} shots | HIT=${res.hits}, DIRTY=${res.dirty} (${dryRun ? "dry-run" : `done in ${elapsed}s`})`
);
for (const p of res.plan) {
  console.log(`  [${p.status.padEnd(5)}] ${p.id} (hash=${p.hash})`);
}
