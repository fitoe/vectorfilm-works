#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { WORKS_ROOT, VF_BATCH_STITCH, VF_STUDIO_BIN, assertEngineInstalled } from "./engine.mjs";

assertEngineInstalled();
const projDir = path.join(WORKS_ROOT, "projects", "snow-white");
const batchDir = path.join(projDir, "batches");
const outDir = path.join(projDir, "output");
const outJson = path.join(outDir, "snow-white-commercial-final.json");

execFileSync("node", [path.join(WORKS_ROOT, "scripts", "vf-build-batch1-benchmark.mjs")], { cwd: WORKS_ROOT, stdio: "inherit" });
execFileSync("node", [path.join(WORKS_ROOT, "scripts", "vf-build-batch2.mjs")], { cwd: WORKS_ROOT, stdio: "inherit" });
execFileSync("node", [path.join(WORKS_ROOT, "scripts", "vf-build-batch3.mjs")], { cwd: WORKS_ROOT, stdio: "inherit" });

execFileSync("node", [
  VF_BATCH_STITCH,
  path.join(batchDir, "snow-white-batch1.json"),
  path.join(batchDir, "snow-white-batch2.json"),
  path.join(batchDir, "snow-white-batch3.json"),
  "--out", outJson,
], { cwd: WORKS_ROOT, stdio: "inherit" });

// Sync per-batch voiceover audio folders next to output JSON so relative paths resolve cleanly
for (const sub of ["snow-white-batch1-benchmark", "snow-white-batch2", "snow-white-batch3"]) {
  const src = path.join(batchDir, "audio", sub);
  const dst = path.join(outDir, "audio", sub);
  if (fs.existsSync(src)) fs.cpSync(src, dst, { recursive: true, force: true });
}

execFileSync(VF_STUDIO_BIN, ["validate", outJson], { cwd: WORKS_ROOT, stdio: "inherit" });
console.log(`[vectorfilm-works] Complete stitched film ready -> ${outJson}`);
