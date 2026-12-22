/**
 * VF-Framework v8 — Authentic Human-Designer SVG Component Extractor
 * (`framework/designer2d/designer-svg-extractor.mjs`)
 *
 * Powered by `svgson` AST parsing, `svgo` style normalization, `svgpath` matrix/arc math,
 * `svg-path-bbox` exact cubic-Bézier derivative bounds, and `culori` CSS Color 4 parsing!
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import {
  multiplySvgMatrices,
  normalizeAndTransformSvgPath,
  parseCssColorToRgba,
  parseSvgAst,
  parseSvgTransformToMatrix,
  svgElementToPathD,
} from "../core/svg-geometry-core.mjs";

const require = createRequire(import.meta.url);
const r2 = (n) => Number(Number(n).toFixed(2));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

let iconCatalogCache = null;

export function getDesignerIconCatalogs() {
  if (iconCatalogCache) return iconCatalogCache;
  const loadPkg = (pkg) => {
    try {
      return JSON.parse(fs.readFileSync(require.resolve(`${pkg}/icons.json`), "utf8"));
    } catch {
      return null;
    }
  };
  iconCatalogCache = {
    fluent: loadPkg("@iconify-json/fluent-emoji-flat"),
    noto: loadPkg("@iconify-json/noto"),
    twemoji: loadPkg("@iconify-json/twemoji"),
  };
  return iconCatalogCache;
}

export function getDesignerIconSvg(iconId, preferredPack = "fluent") {
  const cats = getDesignerIconCatalogs();
  const order =
    preferredPack === "noto"
      ? [cats.noto, cats.fluent, cats.twemoji]
      : preferredPack === "twemoji"
        ? [cats.twemoji, cats.fluent, cats.noto]
        : [cats.fluent, cats.noto, cats.twemoji];

  const cleanId = String(iconId || "").includes(":") ? String(iconId).split(":")[1] : String(iconId || "");
  for (const pack of order) {
    if (pack?.icons?.[cleanId]) {
      const ic = pack.icons[cleanId];
      const w = ic.width || pack.width || 128;
      const h = ic.height || pack.height || 128;
      return { svg: `<svg viewBox="0 0 ${w} ${h}">${ic.body}</svg>`, width: w, height: h };
    }
  }
  return null;
}

export function parseCssColorRgba(raw, alphaMult = 1, fallback = null) {
  return parseCssColorToRgba(raw, alphaMult, { fallback, softBlack: true });
}

export function darkenColor(rgba, factor = 0.48) {
  if (!rgba) return [34, 24, 28, 245];
  return [
    clamp(Math.round(rgba[0] * factor), 0, 255),
    clamp(Math.round(rgba[1] * factor), 0, 255),
    clamp(Math.round(rgba[2] * factor), 0, 255),
    rgba[3] ?? 255,
  ];
}

export function commandsToTransformedSvgD(commands, mat) {
  const rawD = (commands || [])
    .map((c) => (c[0] === "Z" ? "Z" : `${c[0]} ${c.slice(1).join(" ")}`))
    .join(" ");
  const res = normalizeAndTransformSvgPath(rawD, { matrix: mat, decimals: 2 });
  return { d: res.d, bounds: res.bounds };
}

/**
 * Extracts clean VectorFilm shape records `{ d, fill, stroke, clip_mask_d, bounds, isCirclePupil }`
 * from any SVG snippet using `svgson` AST traversal + `svgpath` + `svg-path-bbox`!
 */
export function extractSvgFragmentToShapes(
  svgSnippet,
  {
    worldMat = [1, 0, 0, 1, 0, 0],
    coloredLineart = true,
    defaultStrokeWidth = 1.6,
    tintOverride = null,
  } = {}
) {
  const root = parseSvgAst(svgSnippet, { runSvgo: false });
  if (!root) return [];

  const gradients = new Map();
  const masks = new Map();

  // Pass 1: Collect `<linearGradient>`, `<radialGradient>`, and `<mask>` definitions from AST
  const collectDefs = (node) => {
    if (!node || node.type !== "element") return;
    const tag = String(node.name || "").toLowerCase();
    const attrs = node.attributes || {};

    if ((tag === "lineargradient" || tag === "radialgradient") && attrs.id) {
      const stops = [];
      for (const ch of node.children || []) {
        if (String(ch.name || "").toLowerCase() !== "stop") continue;
        const sa = ch.attributes || {};
        const op = sa["stop-opacity"] !== undefined ? parseFloat(sa["stop-opacity"]) : 1;
        const col = parseCssColorRgba(sa["stop-color"] || "#ffffff", op);
        if (col) stops.push(col);
      }
      if (stops.length >= 1) {
        gradients.set(attrs.id, { gKind: tag, ga: attrs, c0: stops[0], c1: stops[stops.length - 1] });
      }
      return;
    }

    if (tag === "mask" && attrs.id && attrs.id !== "viewboxMask") {
      const maskDs = [];
      const walkMask = (mNode, mMat) => {
        if (!mNode || mNode.type !== "element") return;
        const mTag = String(mNode.name || "").toLowerCase();
        const mAttrs = mNode.attributes || {};
        const nextMat = mAttrs.transform
          ? multiplySvgMatrices(mMat, parseSvgTransformToMatrix(mAttrs.transform))
          : mMat;
        const rawD = svgElementToPathD(mTag, mAttrs);
        if (rawD) {
          const tr = normalizeAndTransformSvgPath(rawD, { matrix: nextMat, decimals: 2 });
          if (tr.d) maskDs.push(tr.d);
        }
        for (const c of mNode.children || []) walkMask(c, nextMat);
      };
      for (const c of node.children || []) walkMask(c, worldMat);
      if (maskDs.length) masks.set(attrs.id, maskDs.join(" "));
      return;
    }

    for (const ch of node.children || []) collectDefs(ch);
  };
  collectDefs(root);

  // Pass 2: Walk drawable AST elements in exact painter's order
  const shapes = [];
  const walkDrawables = (node, ctx) => {
    if (!node || node.type !== "element") return;
    const tag = String(node.name || "").toLowerCase();
    if (tag === "defs" || tag === "mask" || tag === "metadata" || tag === "title" || tag === "desc" || tag === "clippath") {
      return;
    }
    const attrs = node.attributes || {};
    const localMat = attrs.transform
      ? multiplySvgMatrices(ctx.mat, parseSvgTransformToMatrix(attrs.transform))
      : ctx.mat;
    const opMult = (attrs.opacity !== undefined ? parseFloat(attrs.opacity) : 1) * ctx.opacity;
    const maskMatch = (attrs.mask || "").match(/url\(#([^)]+)\)/);
    const clipMaskD = (maskMatch && masks.get(maskMatch[1])) || ctx.clipMaskD;
    const nextCtx = {
      mat: localMat,
      fill: attrs.fill !== undefined ? attrs.fill : ctx.fill,
      stroke: attrs.stroke !== undefined ? attrs.stroke : ctx.stroke,
      opacity: opMult,
      clipMaskD,
    };

    if (tag === "svg" || tag === "g") {
      for (const ch of node.children || []) walkDrawables(ch, nextCtx);
      return;
    }

    const rawD = svgElementToPathD(tag, attrs);
    if (!rawD) return;
    const tr = normalizeAndTransformSvgPath(rawD, { matrix: localMat, decimals: 2 });
    if (!tr.d || !tr.bounds) return;

    const rawFill = nextCtx.fill;
    const fillOp = (attrs["fill-opacity"] !== undefined ? parseFloat(attrs["fill-opacity"]) : 1) * opMult;
    const rawStroke = nextCtx.stroke;
    const strokeOp = (attrs["stroke-opacity"] !== undefined ? parseFloat(attrs["stroke-opacity"]) : 1) * opMult;

    let vfFill = null;
    const gradUrl = (rawFill || "").match(/url\(#([^)]+)\)/);
    if (gradUrl && gradients.has(gradUrl[1])) {
      const gd = gradients.get(gradUrl[1]);
      vfFill = {
        kind: "linear_gradient",
        start: [tr.bounds[0], tr.bounds[1]],
        end: [tr.bounds[0], tr.bounds[3]],
        color_start: tintOverride || gd.c0,
        color_end: tintOverride ? darkenColor(tintOverride, 0.78) : gd.c1,
      };
    } else {
      const col = tintOverride
        ? [tintOverride[0], tintOverride[1], tintOverride[2], clamp(Math.round((tintOverride[3] ?? 255) * fillOp), 0, 255)]
        : parseCssColorRgba(rawFill, fillOp, null);
      if (col) vfFill = { kind: "solid", color: col };
    }

    let vfStroke = null;
    const strokeCol = parseCssColorRgba(rawStroke, strokeOp, null);
    if (strokeCol) {
      const matScale = Math.hypot(localMat[0], localMat[1]);
      const rawSw = attrs["stroke-width"] ? parseFloat(attrs["stroke-width"]) * matScale : defaultStrokeWidth;
      const baseRgb = vfFill?.kind === "solid" ? vfFill.color : null;
      const finalStrokeCol =
        coloredLineart && baseRgb && String(rawStroke).toLowerCase() === "black"
          ? darkenColor(baseRgb, 0.42)
          : strokeCol;
      vfStroke = {
        color: finalStrokeCol,
        width: r2(clamp(rawSw, 1.0, 3.2)),
      };
    }

    if (!vfFill && !vfStroke) return;
    const isCirclePupil = tag === "circle" && parseFloat(attrs.r || "0") >= 18 && parseFloat(attrs.r || "0") <= 35;
    shapes.push({
      d: tr.d,
      fill: vfFill,
      stroke: vfStroke,
      clip_mask_d: clipMaskD || null,
      bounds: tr.bounds,
      isCirclePupil,
    });
  };

  walkDrawables(root, { mat: worldMat, fill: null, stroke: null, opacity: 1, clipMaskD: null });
  return shapes;
}
