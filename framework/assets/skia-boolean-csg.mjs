/**
 * Google Skia PathOps (`pathkit-wasm`) 2D Vector Boolean CSG Engine
 * (`framework/assets/skia-boolean-csg.mjs`)
 *
 * Provides industrial-grade exact cubic/quadratic Bézier Boolean Union, Difference, and Intersection
 * powered by Google Skia's compiled WebAssembly `PathOps` (`pathkit-wasm`), eliminating overlapping
 * multi-part internal stroke seams in compiled vector assets & silhouettes.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { normalizeSvgPathDToAbsoluteCubics } from "./public-asset-harvester.mjs";

const require = createRequire(import.meta.url);
let pathKitPromise = null;

export async function getSkiaPathKit() {
  if (!pathKitPromise) {
    pathKitPromise = (async () => {
      const PathKitInit = require("pathkit-wasm/bin/pathkit.js");
      const wasmDir = path.dirname(require.resolve("pathkit-wasm/bin/pathkit.js"));
      const wasmBytes = fs.readFileSync(path.join(wasmDir, "pathkit.wasm"));
      const pk = await PathKitInit({
        wasmBinary: wasmBytes,
        instantiateWasm(imports, successCallback) {
          WebAssembly.instantiate(wasmBytes, imports).then((res) => {
            successCallback(res.instance, res.module);
          });
          return {};
        },
      });
      if (!pk || typeof pk.FromSVGString !== "function") {
        throw new Error("Failed to initialize Google Skia pathkit-wasm");
      }
      return pk;
    })();
  }
  return pathKitPromise;
}

function commandsToSvgD(commands) {
  return commands
    .map((c) => {
      if (c[0] === "Z") return "Z";
      return `${c[0]} ${c.slice(1).map((n) => Number(Number(n).toFixed(2))).join(" ")}`;
    })
    .join(" ");
}

/**
 * Performs exact Google Skia `PathOp.UNION` across 2+ SVG `d` strings and returns a single
 * VectorFilm-compatible pure-cubic SVG `d` string with zero internal overlap edges.
 */
export async function unionSvgPathsSkia(svgPathStrings) {
  const valid = (svgPathStrings || []).map((s) => String(s || "").trim()).filter(Boolean);
  if (valid.length === 0) return "";
  if (valid.length === 1) {
    const norm = normalizeSvgPathDToAbsoluteCubics(valid[0]);
    return norm.commands.length > 0 ? commandsToSvgD(norm.commands) : valid[0];
  }

  const PathKit = await getSkiaPathKit();
  let acc = PathKit.FromSVGString(valid[0]);
  for (let i = 1; i < valid.length; i++) {
    const next = PathKit.FromSVGString(valid[i]);
    acc.op(next, PathKit.PathOp.UNION);
    next.delete();
  }
  acc.simplify();
  const rawMerged = acc.toSVGString();
  acc.delete();

  const normalized = normalizeSvgPathDToAbsoluteCubics(rawMerged);
  return normalized.commands.length > 0 ? commandsToSvgD(normalized.commands) : rawMerged;
}
