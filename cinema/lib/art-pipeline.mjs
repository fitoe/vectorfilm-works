/**
 * VF-Cinema AI Key Art -> Pure-Vector Trace Pipeline
 *
 * Traces raster concept art PNGs into 100% pure-vector deformable VectorSymbol JSONs
 * via `vectorfilm-studio.exe trace-image` (K-means color quantization + EvenOdd + smooth cubics),
 * and loads traced stage symbols into the VF-Cinema compiler automatically.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { VF_STUDIO_BIN, assertEngineInstalled } from "../../scripts/engine.mjs";

export function traceArtToPureVectorSymbol({ inputPng, outJson, symbolId, colors = 18, chromaKey = false, bottomPivot = false }) {
  assertEngineInstalled();
  const absIn = path.resolve(inputPng);
  const absOut = path.resolve(outJson);
  if (!fs.existsSync(absIn)) {
    throw new Error(`Input PNG not found: ${absIn}`);
  }
  fs.mkdirSync(path.dirname(absOut), { recursive: true });

  const args = [
    "trace-image",
    absIn,
    "--id",
    symbolId,
    "--colors",
    String(colors),
    "--out",
    absOut,
  ];
  if (chromaKey) args.push("--chroma-key");
  if (bottomPivot) args.push("--bottom-pivot");

  const res = spawnSync(VF_STUDIO_BIN, args, { encoding: "utf8" });
  if (res.status !== 0) {
    throw new Error(`trace-image failed for '${symbolId}': ${res.stderr || res.stdout}`);
  }

  const sym = JSON.parse(fs.readFileSync(absOut, "utf8"));
  return {
    symbolId: sym.id || symbolId,
    outJson: absOut,
    layerCount: (sym.layers || []).length,
    partCount: (sym.parts || []).length,
  };
}

/**
 * Loads all pure-vector traced symbols referenced by stages (`stage.traced_symbols`).
 */
export function loadStageTracedSymbols(stages, baseDir) {
  const map = new Map();
  for (const stage of Object.values(stages || {})) {
    for (const [symId, relPath] of Object.entries(stage.traced_symbols || {})) {
      if (map.has(symId)) continue;
      const abs = path.resolve(baseDir, relPath);
      if (!fs.existsSync(abs)) continue;
      const sym = JSON.parse(fs.readFileSync(abs, "utf8"));
      sym.id = symId;
      map.set(symId, sym);
    }
  }
  return [...map.values()];
}
