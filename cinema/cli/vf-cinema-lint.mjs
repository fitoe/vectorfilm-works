#!/usr/bin/env node
/**
 * CLI: Run VF-Cinema Schema + Continuity/Cinematography Linter (DP & Editor Rules).
 * Usage: node cinema/cli/vf-cinema-lint.mjs <project.shoot.json>
 */
import { loadCinemaBundle } from "../lib/compiler.mjs";
import { lintCinemaProject } from "../lib/continuity-linter.mjs";

const shootPath = process.argv[2];
if (!shootPath) {
  console.error("Usage: node cinema/cli/vf-cinema-lint.mjs <project.shoot.json>");
  process.exit(1);
}

const bundle = loadCinemaBundle(shootPath);
const res = lintCinemaProject(bundle);
const status = res.ok ? "PASS" : "FAIL";
console.log(`[vf-cinema-lint] ${bundle.shoot.project}: ${status} (errors=${res.errors}, warnings=${res.warnings})`);
for (const it of res.issues) {
  console.log(`  [${it.severity.toUpperCase()}] ${it.code} @ ${it.target}: ${it.message}`);
  if (it.hint) console.log(`      hint: ${it.hint}`);
}
if (!res.ok) process.exit(1);
