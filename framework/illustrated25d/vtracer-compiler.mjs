/**
 * VF-Framework v6 — Native Pure-Vector `VTracer` Compiler & Content-Addressed Symbol Cache
 * (`framework/illustrated25d/vtracer-compiler.mjs`)
 *
 * Compiles raster storybook backgrounds, macro prop cutaways, sandwich setpieces, and
 * chroma-matted character pose plates into 100% pure-vector `VectorSymbol`s (`d: "M ... C ... Z"`)
 * via `vectorfilm-studio trace-image`, with SHA-256 disk caching in `.vf-cache/vtracer-v2/`.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { WORKS_ROOT, resolveEngineBinary } from "../core/engine-bridge.mjs";
import {
  IllustratedArtManifestSchema,
  hashFileAndSpec,
  prepareChromaSpritePng,
  prepareFullBleedPlatePng,
} from "./art-asset-pipeline.mjs";
import { buildPuppet25DActorSymbol } from "./puppet25d-actor-rig.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));

export function getDefaultVTracerCacheDir() {
  const dir = path.join(WORKS_ROOT, ".vf-cache", "vtracer-v2");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Invokes `vectorfilm-studio trace-image` with SHA-256 disk caching.
 */
export function tracePngToVectorSymbolCached({
  pngPath,
  symbolId,
  colors = 22,
  chromaKey = false,
  tolerance = 38,
  bottomPivot = true,
  maxDim = 380,
  simplify = 0.9,
  minArea = 10,
  targetHeight = null,
  canvasCover = null,
  cacheDir = getDefaultVTracerCacheDir(),
}) {
  const spec = {
    v: targetHeight ? 5 : 4,
    symbolId,
    colors,
    chromaKey,
    tolerance,
    bottomPivot,
    maxDim,
    simplify,
    minArea,
    targetHeight,
    canvasCover,
  };
  const digest = hashFileAndSpec(pngPath, spec);
  const cachedJsonPath = path.join(cacheDir, `${symbolId}__${digest}.json`);
  if (fs.existsSync(cachedJsonPath)) {
    const sym = JSON.parse(fs.readFileSync(cachedJsonPath, "utf8"));
    sym.id = symbolId;
    return sym;
  }

  const bin = resolveEngineBinary();
  const args = [
    "trace-image",
    pngPath,
    "--id",
    symbolId,
    "--colors",
    String(colors),
    "--tolerance",
    String(tolerance),
    "--max-dim",
    String(maxDim),
    "--simplify",
    String(simplify),
    "--min-area",
    String(minArea),
    "--out",
    cachedJsonPath,
  ];
  if (chromaKey) args.push("--chroma-key");
  if (bottomPivot) args.push("--bottom-pivot");
  if (typeof targetHeight === "number" && targetHeight > 0) {
    args.push("--target-height", String(targetHeight));
  }
  if (canvasCover) {
    args.push("--canvas-cover", canvasCover);
  }

  execFileSync(bin, args, { stdio: "pipe" });
  const sym = JSON.parse(fs.readFileSync(cachedJsonPath, "utf8"));
  sym.id = symbolId;
  return sym;
}

/**
 * Builds 2.5D multiplane stage layers from a pure-vector traced full-bleed background `VectorSymbol`:
 * - Plane 1 (`z=1.5, parallax=0.88`): Pure-vector traced storybook stage painting (+24% overscan)
 * - Plane 2 (`z=5.6, parallax=0.96`): Atmospheric depth haze & directional color-script light wash
 * - Plane 3 (`z=31.5, parallax=1.26`): Subtle foreground multiplane vignette frame for parallax depth
 */
export function buildIllustrated25DStageLayers({
  stageId,
  bgSymbolId,
  colorScript = null,
  W = 1280,
  H = 720,
}) {
  const keyCol = colorScript?.keyLight || [255, 224, 172];
  const ambCol = colorScript?.ambientTint || [28, 36, 68];
  const layers = [
    {
      id: `${stageId}_ill_bg`,
      parallax: 0.88,
      symbol_instance: { symbol: bgSymbolId },
      transform: {
        position: [W * 0.5, H * 0.5],
        scale: [1, 1],
        rotation: 0,
        opacity: 1,
        z: 1.5,
      },
    },
    {
      id: `${stageId}_ill_atmo`,
      parallax: 0.96,
      blend_mode: "screen",
      vector_shape: {
        d: `M -160,-100 L ${W + 160},-100 L ${W + 160},${H + 100} L -160,${H + 100} Z`,
        fill: {
          kind: "radial_gradient",
          center: [W * 0.5, H * 0.24],
          radius: W * 0.68,
          color_inner: [keyCol[0], keyCol[1], keyCol[2], 34],
          color_outer: [ambCol[0], ambCol[1], ambCol[2], 0],
        },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 5.6 },
    },
    {
      id: `${stageId}_ill_fg_frame`,
      parallax: 1.26,
      vector_shape: {
        d: `M -220,-140 L ${W + 220},-140 L ${W + 220},${H + 140} L -220,${H + 140} Z M 56,36 L 56,${H - 36} L ${W - 56},${H - 36} L ${W - 56},36 Z`,
        fill: {
          kind: "solid",
          color: [8, 10, 20, 46],
        },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 31.5 },
    },
  ];
  return layers;
}

/**
 * Compiles an entire `IllustratedArtManifest` (stages, macro props, sandwich setpieces, and multi-pose actors)
 * into a ready-to-use runtime `Illustrated25DRegistry` for `04-timeline-baker.mjs`.
 */
export async function compileIllustratedArtRegistry(manifestInput, { baseDir = process.cwd(), W = 1280, H = 720 } = {}) {
  const manifest = IllustratedArtManifestSchema.parse(manifestInput);
  const cacheDir = getDefaultVTracerCacheDir();
  const mattedDir = path.join(cacheDir, "plates");
  fs.mkdirSync(mattedDir, { recursive: true });

  const resolveSrc = (relOrAbs) =>
    path.isAbsolute(relOrAbs) ? relOrAbs : path.resolve(baseDir, relOrAbs);

  const stages = new Map(); // stageId -> { symbolId, symbolDef }
  const props = new Map(); // propId -> { symbolId, symbolDef, fullBleed }
  const setpieces = new Map(); // setpieceId -> { backSymbolId, backSymbolDef, frontSymbolId, frontSymbolDef, width, height }
  const actors = new Map(); // `${actorId}__${form}` -> CompiledPuppet25DActor

  // 1. Compile 16:9 Storybook Background Stages
  for (const stg of manifest.stages) {
    const srcPath = resolveSrc(stg.source);
    if (!fs.existsSync(srcPath)) {
      throw new Error(`[Illustrated25D] Missing stage art plate for '${stg.stageId}': ${srcPath}`);
    }
    const digest = hashFileAndSpec(srcPath, { w: W, h: H });
    const normPng = path.join(mattedDir, `stg_${stg.stageId}_${digest}.png`);
    if (!fs.existsSync(normPng)) {
      await prepareFullBleedPlatePng({ sourcePath: srcPath, outPngPath: normPng, width: W, height: H });
    }
    const symbolId = `sym_ill25d_bg_${stg.stageId}`;
    const symbolDef = tracePngToVectorSymbolCached({
      pngPath: normPng,
      symbolId,
      colors: stg.colors,
      chromaKey: false,
      bottomPivot: false,
      maxDim: stg.maxDim,
      simplify: 0.78,
      minArea: 12,
      canvasCover: `${W}x${H}`,
      cacheDir,
    });
    const stgEntry = { symbolId, symbolDef };
    stages.set(stg.stageId, stgEntry);
    for (const al of stg.aliases || []) stages.set(al, stgEntry);
  }

  // 2. Compile Macro Prop Insert Illustrations
  for (const pr of manifest.props) {
    const srcPath = resolveSrc(pr.source);
    if (!fs.existsSync(srcPath)) {
      throw new Error(`[Illustrated25D] Missing prop art plate for '${pr.propId}': ${srcPath}`);
    }
    const digest = hashFileAndSpec(srcPath, { w: W, h: H, fullBleed: pr.fullBleed });
    const normPng = path.join(mattedDir, `prop_${pr.propId}_${digest}.png`);
    if (!fs.existsSync(normPng)) {
      await prepareFullBleedPlatePng({ sourcePath: srcPath, outPngPath: normPng, width: W, height: H });
    }
    const symbolId = `sym_ill25d_prop_${pr.propId}`;
    const symbolDef = tracePngToVectorSymbolCached({
      pngPath: normPng,
      symbolId,
      colors: pr.colors,
      chromaKey: false,
      bottomPivot: false,
      maxDim: pr.maxDim,
      simplify: 0.76,
      minArea: 11,
      canvasCover: pr.fullBleed ? `${W}x${H}` : null,
      cacheDir,
    });
    const propEntry = { symbolId, symbolDef, fullBleed: pr.fullBleed };
    props.set(pr.propId, propEntry);
    for (const al of pr.aliases || []) props.set(al, propEntry);
  }

  // 3. Compile Sandwich Setpieces (e.g. Crystal Coffin back + translucent glass canopy front)
  for (const sp of manifest.setpieces) {
    const srcPath = resolveSrc(sp.source);
    if (!fs.existsSync(srcPath)) {
      throw new Error(`[Illustrated25D] Missing setpiece art plate for '${sp.setpieceId}': ${srcPath}`);
    }
    const digest = hashFileAndSpec(srcPath, { crop: sp.cropNorm || null });
    const mattedPng = path.join(mattedDir, `sp_${sp.setpieceId}_${digest}.png`);
    const metaPath = `${mattedPng}.meta.json`;
    let spriteMeta;
    if (fs.existsSync(mattedPng) && fs.existsSync(metaPath)) {
      spriteMeta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
    } else {
      spriteMeta = await prepareChromaSpritePng({
        sourcePath: srcPath,
        outPngPath: mattedPng,
        cropNorm: sp.cropNorm || null,
      });
      fs.writeFileSync(metaPath, JSON.stringify(spriteMeta, null, 2), "utf8");
    }

    const backSymbolId = `sym_ill25d_sp_back_${sp.setpieceId}`;
    const backSymbolDef = tracePngToVectorSymbolCached({
      pngPath: mattedPng,
      symbolId: backSymbolId,
      colors: 20,
      chromaKey: false,
      bottomPivot: true,
      maxDim: 330,
      simplify: 1.05,
      minArea: 14,
      targetHeight: sp.targetHeight,
      cacheDir,
    });

    const spH = sp.targetHeight;
    const spW = r2(spH * (spriteMeta.aspectRatio || 1.9));
    let frontSymbolId = null;
    let frontSymbolDef = null;
    if (sp.translucentFrontGlass) {
      frontSymbolId = `sym_ill25d_sp_front_${sp.setpieceId}`;
      const hw = r2(spW * 0.46);
      const topY = r2(-spH * 0.88);
      const midY = r2(-spH * 0.68);
      const botY = r2(-spH * 0.22);
      frontSymbolDef = {
        id: frontSymbolId,
        duration: 0,
        default_slots: {},
        parts: [
          {
            id: `${frontSymbolId}_glass_sheen`,
            offset: [0, 0],
            shape: {
              d: `M ${-hw},${midY} L ${r2(-hw * 0.88)},${topY} L ${r2(hw * 0.88)},${topY} L ${hw},${midY} L ${hw},${botY} L ${-hw},${botY} Z`,
              fill: {
                kind: "linear_gradient",
                start: [0, topY],
                end: [0, botY],
                color_start: [215, 244, 255, 68],
                color_end: [155, 212, 238, 26],
              },
              stroke: {
                color: [214, 174, 82, 165],
                width: 2.2,
              },
            },
          },
          {
            id: `${frontSymbolId}_specular_streak_a`,
            offset: [0, 0],
            shape: {
              d: `M ${r2(-hw * 0.56)},${r2(topY + 8)} L ${r2(-hw * 0.42)},${r2(topY + 8)} L ${r2(-hw * 0.62)},${r2(botY - 6)} L ${r2(-hw * 0.74)},${r2(botY - 6)} Z`,
              fill: { kind: "solid", color: [255, 255, 255, 64] },
            },
          },
          {
            id: `${frontSymbolId}_specular_streak_b`,
            offset: [0, 0],
            shape: {
              d: `M ${r2(hw * 0.22)},${r2(topY + 8)} L ${r2(hw * 0.33)},${r2(topY + 8)} L ${r2(hw * 0.14)},${r2(botY - 6)} L ${r2(hw * 0.04)},${r2(botY - 6)} Z`,
              fill: { kind: "solid", color: [255, 255, 255, 52] },
            },
          },
        ],
      };
    }

    const spEntry = {
      backSymbolId,
      backSymbolDef,
      frontSymbolId,
      frontSymbolDef,
      width: spW,
      height: spH,
    };
    setpieces.set(sp.setpieceId, spEntry);
    for (const al of sp.aliases || []) setpieces.set(al, spEntry);
  }

  // 4. Compile Multi-Pose 2.5D Puppet Illustrated Characters
  for (const act of manifest.actors) {
    const poseEntries = [];
    let supineEntry = null;

    for (const ps of act.poses) {
      const srcPath = resolveSrc(ps.source);
      if (!fs.existsSync(srcPath)) {
        throw new Error(`[Illustrated25D] Missing character art plate for '${act.actorId}' (${ps.pose}): ${srcPath}`);
      }
      const isSupine = ps.pose === "lying_supine";
      const digest = hashFileAndSpec(srcPath, {
        crop: ps.cropNorm || null,
        flip: Boolean(ps.flipHorizontal),
        rot: ps.rotateDeg || 0,
        closeEyes: Boolean(ps.autoCloseEyesBeforeRotate),
        mod: act.modulate || null,
        supine: isSupine,
      });
      const mattedPng = path.join(mattedDir, `act_${act.actorId}_${act.form}_${ps.pose}_${digest}.png`);
      const metaPath = `${mattedPng}.meta.json`;
      let spriteMeta;
      if (fs.existsSync(mattedPng) && fs.existsSync(metaPath)) {
        spriteMeta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
      } else {
        spriteMeta = await prepareChromaSpritePng({
          sourcePath: srcPath,
          outPngPath: mattedPng,
          cropNorm: ps.cropNorm || null,
          flipHorizontal: Boolean(ps.flipHorizontal),
          rotateDeg: ps.rotateDeg || 0,
          autoCloseEyesBeforeRotate: Boolean(ps.autoCloseEyesBeforeRotate),
          modulate: act.modulate || null,
          isSupine,
        });
        fs.writeFileSync(metaPath, JSON.stringify(spriteMeta, null, 2), "utf8");
      }

      // Supine horizontal figure uses proportional horizontal height (~0.38x upright height) so width matches upright stature!
      const poseTargetHeight = isSupine
        ? r2(Math.max(68, act.targetHeight * Math.min(0.46, 1 / Math.max(1.4, spriteMeta.aspectRatio))))
        : act.targetHeight;
      const poseSymId = `sym_ill25d_card_${act.actorId}_${act.form}_${ps.pose}`;
      const poseSymDef = tracePngToVectorSymbolCached({
        pngPath: mattedPng,
        symbolId: poseSymId,
        colors: 28,
        chromaKey: false,
        bottomPivot: true,
        maxDim: 480,
        simplify: 0.62,
        minArea: 3,
        targetHeight: poseTargetHeight,
        cacheDir,
      });

      const entry = {
        pose: ps.pose,
        poseSymId,
        poseSymDef,
        targetHeight: poseTargetHeight,
        targetWidth: r2(poseTargetHeight * (spriteMeta.aspectRatio || 0.5)),
        spriteMeta,
      };
      if (isSupine) {
        supineEntry = entry;
      } else {
        poseEntries.push(entry);
      }
    }

    const compiledActor = buildPuppet25DActorSymbol({
      actorId: act.actorId,
      form: act.form,
      targetHeight: act.targetHeight,
      faceAnchorNorm: act.faceAnchorNorm || null,
      poseEntries,
      supineEntry,
    });
    actors.set(`${act.actorId}__${act.form}`, compiledActor);
  }

  return {
    manifest,
    stages,
    props,
    setpieces,
    actors,
  };
}
