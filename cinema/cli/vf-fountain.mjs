#!/usr/bin/env node
/**
 * CLI: Parse a standard .fountain screenplay into vf-cinema.beats/v1 JSON.
 * Usage: node cinema/cli/vf-fountain.mjs <input.fountain> [-o output.beats.json]
 */
import fs from "node:fs";
import path from "node:path";
import { parseFountain } from "../lib/fountain-parser.mjs";
import { validateAgainstSchema } from "../lib/schema-validator.mjs";

const args = process.argv.slice(2);
const inFile = args[0];
if (!inFile) {
  console.error("Usage: node cinema/cli/vf-fountain.mjs <input.fountain> [-o output.beats.json]");
  process.exit(1);
}
const outIdx = args.indexOf("-o");
const outFile = outIdx !== -1 ? args[outIdx + 1] : inFile.replace(/\.fountain$/i, ".beats.json");

const text = fs.readFileSync(path.resolve(inFile), "utf8");
const beatsDoc = parseFountain(text);
const val = validateAgainstSchema(beatsDoc, "vf-cinema.beats.schema.json");
if (!val.ok) {
  console.error("[vf-fountain] Schema validation errors:");
  for (const e of val.errors) console.error(`  - ${e.path}: ${e.message}`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
fs.writeFileSync(path.resolve(outFile), JSON.stringify(beatsDoc, null, 2), "utf8");
console.log(`[vf-fountain] Parsed ${beatsDoc.scenes.length} scenes, ${beatsDoc.beats.length} beats -> ${outFile}`);
