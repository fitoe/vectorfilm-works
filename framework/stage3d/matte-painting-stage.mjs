/**
 * VF-Stage: Hand-Painted / AI Matte-Painting Vectorization & Color Environment Extractor
 * (`framework/stage3d/matte-painting-stage.mjs`)
 *
 * Bridges hand-painted / AI-generated background art with 3D-projected foreground characters:
 *  1. Vectorizes raster matte paintings into pure-vector SVG/VF layers via Rust `vtracer`
 *     (`vectorfilm-cli trace-image`) or accepts pre-parsed SVG layers directly.
 *  2. Splits paths into 2.5D multiplane parallax planes (`far_sky` @ 0.78, `mid_stage` @ 0.94,
 *     `fore_atmosphere` @ 1.08) so 3D characters move in true depth parallax against painted art.
 *  3. Extracts calibrated Oklab `matteEnvironment` (`ambientTint`, `keyLightTint`, `rimLightTint`,
 *     `fogColor`, `contactShadowColor`) to feed into `applyStyleAndMatteIntegrationToRig(...)`
 *     so 3D characters never look like flat stickers pasted onto painted backgrounds!
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { parseSync as parseSvgSync } from "svgson";
import { converter, parse as parseColor } from "culori";
import { resolveEngineBinary } from "../core/engine-bridge.mjs";

const toOklab = converter("oklab");
const toRgb = converter("rgb");

function colorStrToRgba(str) {
  const c = parseColor(String(str || "").trim());
  if (!c) return null;
  const rgb = toRgb(c);
  if (!rgb) return null;
  return [
    Math.round(Math.max(0, Math.min(1, rgb.r)) * 255),
    Math.round(Math.max(0, Math.min(1, rgb.g)) * 255),
    Math.round(Math.max(0, Math.min(1, rgb.b)) * 255),
    Math.round((rgb.alpha ?? 1) * 255),
  ];
}

/**
 * Extracts key/ambient/rim/fog color environment in Oklab space from an array of RGBA colors
 * sampled from a matte-painting background SVG.
 */
export function extractMatteColorEnvironment(rgbaList = []) {
  const valid = (rgbaList || []).filter((c) => Array.isArray(c) && c.length >= 3 && (c[3] ?? 255) > 30);
  if (valid.length === 0) {
    return {
      sampleCount: 0,
      ambientTint: [78, 92, 118, 255],
      keyLightTint: [248, 232, 206, 255],
      rimLightTint: [255, 224, 168, 180],
      fogColor: [164, 178, 196, 120],
      contactShadowColor: [28, 32, 46, 165],
    };
  }

  const withLab = valid.map((rgba) => {
    const lab = toOklab({ mode: "rgb", r: rgba[0] / 255, g: rgba[1] / 255, b: rgba[2] / 255 });
    return { rgba, lab };
  });

  // Sort by Oklab perceptual lightness L
  withLab.sort((a, b) => a.lab.l - b.lab.l);

  const avgGroup = (slice, alphaOverride = null) => {
    const arr = slice.length > 0 ? slice : withLab;
    let l = 0, a = 0, b = 0;
    for (const item of arr) {
      l += item.lab.l;
      a += item.lab.a;
      b += item.lab.b;
    }
    const rgb = toRgb({ mode: "oklab", l: l / arr.length, a: a / arr.length, b: b / arr.length });
    return [
      Math.round(Math.max(0, Math.min(1, rgb.r)) * 255),
      Math.round(Math.max(0, Math.min(1, rgb.g)) * 255),
      Math.round(Math.max(0, Math.min(1, rgb.b)) * 255),
      alphaOverride !== null ? alphaOverride : 255,
    ];
  };

  const n = withLab.length;
  const darkBand = withLab.slice(0, Math.max(1, Math.floor(n * 0.3)));
  const midBand = withLab.slice(Math.floor(n * 0.25), Math.max(1, Math.ceil(n * 0.75)));
  const brightBand = withLab.slice(Math.floor(n * 0.7));

  const contactShadowColor = avgGroup(darkBand, 165);
  const ambientTint = avgGroup(midBand, 255);
  const keyLightTint = avgGroup(brightBand, 255);
  const rimLightTint = [
    Math.min(255, keyLightTint[0] + 24),
    Math.min(255, keyLightTint[1] + 20),
    Math.min(255, keyLightTint[2] + 14),
    190,
  ];
  const fogColor = [
    Math.round((ambientTint[0] + keyLightTint[0]) / 2),
    Math.round((ambientTint[1] + keyLightTint[1]) / 2),
    Math.round((ambientTint[2] + keyLightTint[2]) / 2),
    115,
  ];

  return {
    sampleCount: valid.length,
    ambientTint,
    keyLightTint,
    rimLightTint,
    fogColor,
    contactShadowColor,
  };
}

/**
 * Parses a vectorized matte-painting SVG into 2.5D multiplane parallax layers + extracted
 * Oklab color environment for foreground 3D character lighting integration.
 */
export function buildMatteStageFromSvgString(svgContent, opts = {}) {
  const stageId = String(opts.stageId || "matte_stage");
  const ast = parseSvgSync(String(svgContent || "<svg></svg>"));
  const paths = [];
  const sampledColors = [];

  const walk = (node) => {
    if (!node) return;
    if (node.name === "path" && node.attributes?.d) {
      const fillStr = node.attributes.fill || "#888888";
      const rgba = colorStrToRgba(fillStr);
      if (rgba) sampledColors.push(rgba);
      paths.push({
        d: node.attributes.d,
        fill: rgba || [128, 128, 128, 255],
        opacity: Number(node.attributes.opacity ?? 1),
        layerHint: String(node.attributes["data-plane"] || node.attributes.id || "").toLowerCase(),
      });
    }
    for (const child of node.children || []) walk(child);
  };
  walk(ast);

  // Partition paths into far (sky/horizon, 0.78), mid (architecture/trees, 0.94), fore (framing, 1.08)
  const farLayers = [];
  const midLayers = [];
  const foreLayers = [];

  paths.forEach((p, idx) => {
    const entry = {
      id: `${stageId}_mp_${idx}`,
      d: p.d,
      fill: p.fill,
      opacity: p.opacity,
    };
    if (p.layerHint.includes("fore") || p.layerHint.includes("fg")) {
      foreLayers.push(entry);
    } else if (p.layerHint.includes("far") || p.layerHint.includes("sky") || idx < Math.max(1, Math.floor(paths.length * 0.25))) {
      farLayers.push(entry);
    } else {
      midLayers.push(entry);
    }
  });

  const matteEnvironment = extractMatteColorEnvironment(sampledColors);

  return {
    stageId,
    totalPaths: paths.length,
    planes: [
      { id: `${stageId}_far`, parallax: 0.78, z: -20, shapes: farLayers },
      { id: `${stageId}_mid`, parallax: 0.94, z: -10, shapes: midLayers },
      { id: `${stageId}_fore`, parallax: 1.08, z: 25, shapes: foreLayers },
    ],
    matteEnvironment,
  };
}

/**
 * Vectorizes a raster matte-painting PNG/JPG via Rust `vectorfilm-cli trace-image` (vtracer)
 * and builds the 2.5D multiplane stage + Oklab color environment.
 */
export function vectorizeMattePaintingFile(imagePath, outDir, opts = {}) {
  const absImg = path.resolve(imagePath);
  if (!fs.existsSync(absImg)) {
    throw new Error(`Matte painting image not found: ${absImg}`);
  }
  fs.mkdirSync(outDir, { recursive: true });
  const stageId = opts.stageId || path.basename(absImg, path.extname(absImg));
  const outTracedPath = path.join(outDir, `${stageId}.matte.json`);
  // Ensure PNG input (scaled to 1280x720) for Rust vtracer `trace-image`
  let pngInput = absImg;
  const tmpPng = path.join(outDir, `${stageId}._vtracer_in.png`);
  if (!absImg.toLowerCase().endsWith(".png")) {
    const conv = spawnSync("ffmpeg", ["-y", "-v", "error", "-i", absImg, "-vf", "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720", tmpPng], { encoding: "utf8" });
    if (conv.status !== 0 || !fs.existsSync(tmpPng)) {
      throw new Error(`ffmpeg PNG conversion failed for ${absImg}: ${conv.stderr || conv.stdout}`);
    }
    pngInput = tmpPng;
  }
  const bin = resolveEngineBinary();
  const res = spawnSync(
    bin,
    ["trace-image", pngInput, "--out", outTracedPath, "--colors", String(opts.colors ?? 24)],
    { encoding: "utf8" }
  );
  if (pngInput === tmpPng && fs.existsSync(tmpPng)) {
    try { fs.unlinkSync(tmpPng); } catch {}
  }
  if (res.status !== 0 || !fs.existsSync(outTracedPath)) {
    throw new Error(`Rust vtracer trace-image failed (exit ${res.status}): ${res.stderr || res.stdout}`);
  }
  const rawStr = fs.readFileSync(outTracedPath, "utf8").trim();
  let stage;
  if (rawStr.startsWith("{")) {
    const traced = JSON.parse(rawStr);
    const parts = traced.parts || [];
    const sampledColors = [];
    const shapes = [];
    for (let i = 0; i < parts.length; i++) {
      const pt = parts[i];
      const fillCol = pt.shape?.fill?.color || [128, 128, 128, 255];
      sampledColors.push(fillCol);
      shapes.push({ id: `${stageId}_mp_${i}`, d: pt.shape?.d || "", fill: fillCol, opacity: 1 });
    }
    const split1 = Math.max(1, Math.floor(shapes.length * 0.25));
    const matteEnvironment = extractMatteColorEnvironment(sampledColors);
    stage = {
      stageId,
      totalPaths: shapes.length,
      planes: [
        { id: `${stageId}_far`, parallax: 0.78, z: -20, shapes: shapes.slice(0, split1) },
        { id: `${stageId}_mid`, parallax: 0.94, z: -10, shapes: shapes.slice(split1) },
        { id: `${stageId}_fore`, parallax: 1.08, z: 25, shapes: [] },
      ],
      matteEnvironment,
    };
  } else {
    stage = buildMatteStageFromSvgString(rawStr, { stageId });
  }
  const envPath = path.join(outDir, `${stageId}.matte-env.json`);
  fs.writeFileSync(envPath, JSON.stringify(stage.matteEnvironment, null, 2), "utf8");
  return { ...stage, outSvgPath: outTracedPath, envPath };
}

/**
 * Composites Rust-vtracer vectorized matte-painting backgrounds into a compiled VF scene document,
 * replacing procedural 3D box stage symbols (`sym_stg_*`) with lush hand-painted pure-vector
 * 2.5D parallax layers AND harmonizing foreground Rig3D characters' rim/ambient lighting via Oklab!
 *
 * @param {object} sceneDoc - Compiled VF scene JSON (`symbols`, `shots`)
 * @param {Record<string, { matteJsonPath: string, envJsonPath: string }>} locationToMatte
 */
export function compositeMatteStagesIntoSceneDoc(sceneDoc, locationToMatte) {
  const loadedMattes = new Map();
  const injectedSymbols = [];

  for (const [matteKey, cfg] of Object.entries(locationToMatte)) {
    const uniqueKey = path.resolve(cfg.matteJsonPath);
    if (!loadedMattes.has(uniqueKey)) {
      const traced = JSON.parse(fs.readFileSync(cfg.matteJsonPath, "utf8"));
      const env = fs.existsSync(cfg.envJsonPath)
        ? JSON.parse(fs.readFileSync(cfg.envJsonPath, "utf8"))
        : null;
      const parts = traced.parts || [];
      const symId = `sym_matte_${path.basename(cfg.matteJsonPath, ".matte.json")}`;
      const layers = parts.map((pt, idx) => ({
        id: `${symId}_p${idx}`,
        vector_shape: {
          d: pt.shape?.d || "",
          fill: pt.shape?.fill || { kind: "solid", color: [128, 128, 128, 255] },
        },
        transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: idx * 0.001 },
      }));
      injectedSymbols.push({ id: symId, duration: 120, layers });
      loadedMattes.set(uniqueKey, { symId, env, pathCount: layers.length });
    }
  }

  // Remove old procedural `sym_stg_*` symbols so the .vf binary stays super compact!
  const replacedOldSyms = new Set();
  let shotsComposited = 0;

  for (const shot of sceneDoc.shots || []) {
    const stgLayers = (shot.layers || []).filter(
      (l) => l.symbol_instance?.symbol && l.symbol_instance.symbol.startsWith("sym_stg_")
    );
    if (stgLayers.length === 0) continue;

    // Infer location key from the first stage symbol ID (`sym_stg_<location>_3d_...`)
    const firstSymId = stgLayers[0].symbol_instance.symbol;
    let matchedCfg = null;
    for (const [locPattern, cfg] of Object.entries(locationToMatte)) {
      if (firstSymId.includes(locPattern)) {
        matchedCfg = cfg;
        break;
      }
    }
    if (!matchedCfg) {
      matchedCfg = Object.values(locationToMatte)[0];
    }
    const matte = loadedMattes.get(path.resolve(matchedCfg.matteJsonPath));
    for (const l of stgLayers) replacedOldSyms.add(l.symbol_instance.symbol);

    // Replace all procedural stage layers in this shot with a single full-bleed overscanned matte-painting layer
    let insertedMatte = false;
    shot.layers = (shot.layers || []).filter((l) => {
      if (l.symbol_instance?.symbol && l.symbol_instance.symbol.startsWith("sym_stg_")) {
        if (!insertedMatte) {
          insertedMatte = true;
          l.id = `${shot.id}_matte_bg`;
          l.parallax = 0.88;
          l.symbol_instance = { symbol: matte.symId };
          l.transform = { position: [640, 360], scale: [1.16, 1.16], rotation: 0, opacity: 1, z: 1 };
          return true;
        }
        return false;
      }
      // Harmonize foreground Rig3D actor rim_color with the matte painting's extracted Oklab rimLightTint!
      if (l.symbol_instance?.rig3d_track && matte.env?.rimLightTint) {
        l.symbol_instance.rig3d_track.rim_color = [...matte.env.rimLightTint];
      }
      return true;
    });
    shotsComposited += 1;
  }

  sceneDoc.symbols = [
    ...(sceneDoc.symbols || []).filter((s) => !replacedOldSyms.has(s.id)),
    ...injectedSymbols,
  ];

  return {
    shotsComposited,
    injectedMatteSymbols: injectedSymbols.length,
    removedProceduralStageSymbols: replacedOldSyms.size,
  };
}
