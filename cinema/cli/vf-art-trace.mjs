#!/usr/bin/env node
/**
 * CLI: Batch-trace AI concept art PNGs into 100% pure-vector VectorSymbol JSONs.
 * Usage: node cinema/cli/vf-art-trace.mjs <inputDirOrPng> --out-dir <outDir> [--colors 18]
 */
import fs from "node:fs";
import path from "node:path";
import { traceArtToPureVectorSymbol } from "../lib/art-pipeline.mjs";

const args = process.argv.slice(2);
const target = args[0];
if (!target) {
  console.error("Usage: node cinema/cli/vf-art-trace.mjs <inputDirOrPng> --out-dir <outDir> [--colors 18]");
  process.exit(1);
}
const getOpt = (f, d) => {
  const i = args.indexOf(f);
  return i !== -1 ? args[i + 1] : d;
};
const outDir = path.resolve(getOpt("--out-dir", path.dirname(path.resolve(target))));
const colors = Number(getOpt("--colors", 18));
const absTarget = path.resolve(target);

const files = fs.statSync(absTarget).isDirectory()
  ? fs.readdirSync(absTarget).filter((f) => /\.png$/i.test(f)).sort().map((f) => path.join(absTarget, f))
  : [absTarget];

for (const file of files) {
  const base = path.basename(file, path.extname(file));
  const outJson = path.join(outDir, `${base}.symbol.json`);
  const info = traceArtToPureVectorSymbol({ inputPng: file, outJson, symbolId: base, colors });
  console.log(`[vf-art-trace] ${base}.png -> ${base}.symbol.json (layers=${info.layerCount}, parts=${info.partCount})`);
}
