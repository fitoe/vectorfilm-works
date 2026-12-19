#!/usr/bin/env node
/**
 * CLI: Generate Dailies Contact Sheet (IN / MID / OUT frames + Rule-of-Thirds overlays) & Visual QA report.
 * Usage: node cinema/cli/vf-cinema-review.mjs <scene.json> [--shoot <project.shoot.json>] [--fast] [--out <reviewDir>]
 */
import fs from "node:fs";
import path from "node:path";
import { generateContactSheet } from "../lib/contact-sheet.mjs";

const args = process.argv.slice(2);
const scenePath = args[0];
if (!scenePath) {
  console.error("Usage: node cinema/cli/vf-cinema-review.mjs <scene.json> [--shoot <project.shoot.json>] [--fast] [--out <reviewDir>]");
  process.exit(1);
}

const shootIdx = args.indexOf("--shoot");
const shoot = shootIdx !== -1 ? JSON.parse(fs.readFileSync(path.resolve(args[shootIdx + 1]), "utf8")) : null;
const outIdx = args.indexOf("--out");
const outDir = outIdx !== -1 ? args[outIdx + 1] : null;
const mode = args.includes("--fast") ? "mid_only" : "in_mid_out";

const res = generateContactSheet({ scenePath, shoot, outDir, mode });
console.log(
  `[vf-cinema-review] Rendered ${res.frameCount} dailies frames | Visual QA: ${res.visualQa.ok ? "PASS" : "FAIL"} (warnings=${res.visualQa.warnings})`
);
console.log(`[vf-cinema-review] Contact Sheet -> ${res.htmlPath}`);
for (const it of res.visualQa.issues) {
  console.log(`  [${it.severity.toUpperCase()}] ${it.code} @ ${it.shot}: ${it.message}`);
}
