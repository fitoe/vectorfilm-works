/**
 * VF-Framework v8 — Industrial SVG, Path, Exact Bézier BBox & CSS Color Core
 * (`framework/core/svg-geometry-core.mjs`)
 *
 * Replaces all hand-rolled regex XML/SVG tag parsers, `transform` matrix parsers,
 * elliptical-arc (`A/a`) converters, control-point BBox approximations, and `#hex/rgb()` parsers
 * with battle-tested open-source libraries:
 *  - `svgo`          : Industrial SVG AST cleanup & optimization
 *  - `svgson`        : Deterministic XML/SVG AST parser
 *  - `svgpath`       : W3C SVG path `.transform()`, `.matrix()`, `.abs()`, `.unshort()`, `.unarc()`
 *  - `svg-path-bbox` : Exact cubic-Bézier first-derivative extrema bounding box (`[minX, minY, maxX, maxY]`)
 *  - `culori`        : Full CSS Color 4 (`#hex`, `rgb()`, `hsl()`, `oklch()`, 148 named colors) parser
 */
import svgpath from "svgpath";
import * as bboxMod from "svg-path-bbox";
import { parseSync as parseSvgSonSync } from "svgson";
import { optimize as svgoOptimize } from "svgo";
import { converter, parse as culoriParse } from "culori";

const svgPathBbox = bboxMod.svgPathBbox || bboxMod.default;
const toRgb = converter("rgb");
const KAPPA = 0.5522847498;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rN = (n, dec = 2) => Number(Number(n).toFixed(dec));

export function ellipseToCubicD(cx, cy, rx, ry) {
  if (!(rx > 0 && ry > 0)) return "";
  const kx = rN(rx * KAPPA), ky = rN(ry * KAPPA);
  const x0 = rN(cx - rx), x1 = rN(cx + rx);
  const y0 = rN(cy - ry), y1 = rN(cy + ry);
  const x = rN(cx), y = rN(cy);
  return `M ${x},${y0} C ${rN(x + kx)},${y0} ${x1},${rN(y - ky)} ${x1},${y} C ${x1},${rN(y + ky)} ${rN(x + kx)},${y1} ${x},${y1} C ${rN(x - kx)},${y1} ${x0},${rN(y + ky)} ${x0},${y} C ${x0},${rN(y - ky)} ${rN(x - kx)},${y0} ${x},${y0} Z`;
}

export function rectToCubicD(x, y, w, h, rx = 0, ry = rx) {
  if (!(w > 0 && h > 0)) return "";
  const x0 = rN(x), y0 = rN(y), x1 = rN(x + w), y1 = rN(y + h);
  if (!(rx > 0 || ry > 0)) {
    return `M ${x0},${y0} L ${x1},${y0} L ${x1},${y1} L ${x0},${y1} Z`;
  }
  const crx = Math.min(rx, w / 2);
  const cry = Math.min(ry || rx, h / 2);
  const kx = rN(crx * KAPPA), ky = rN(cry * KAPPA);
  return [
    `M ${rN(x0 + crx)},${y0}`,
    `L ${rN(x1 - crx)},${y0}`,
    `C ${rN(x1 - crx + kx)},${y0} ${x1},${rN(y0 + cry - ky)} ${x1},${rN(y0 + cry)}`,
    `L ${x1},${rN(y1 - cry)}`,
    `C ${x1},${rN(y1 - cry + ky)} ${rN(x1 - crx + kx)},${y1} ${rN(x1 - crx)},${y1}`,
    `L ${rN(x0 + crx)},${y1}`,
    `C ${rN(x0 + crx - kx)},${y1} ${x0},${rN(y1 - cry + ky)} ${x0},${rN(y1 - cry)}`,
    `L ${x0},${rN(y0 + cry)}`,
    `C ${x0},${rN(y0 + cry - ky)} ${rN(x0 + crx - kx)},${y0} ${rN(x0 + crx)},${y0} Z`,
  ].join(" ");
}

export function pointsStrToPathD(pointsStr, closed = true) {
  const nums = String(pointsStr || "")
    .trim()
    .split(/[\s,]+/)
    .map(Number)
    .filter(Number.isFinite);
  if (nums.length < 4) return "";
  const pairs = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    pairs.push(`${rN(nums[i])},${rN(nums[i + 1])}`);
  }
  return `M ${pairs[0]} L ${pairs.slice(1).join(" L ")}${closed ? " Z" : ""}`;
}

export function svgElementToPathD(tag, attrs = {}) {
  const t = String(tag || "").toLowerCase();
  if (t === "path") return attrs.d || "";
  if (t === "circle") {
    const r = Number(attrs.r || 0);
    return ellipseToCubicD(Number(attrs.cx || 0), Number(attrs.cy || 0), r, r);
  }
  if (t === "ellipse") {
    return ellipseToCubicD(Number(attrs.cx || 0), Number(attrs.cy || 0), Number(attrs.rx || 0), Number(attrs.ry || 0));
  }
  if (t === "rect") {
    return rectToCubicD(
      Number(attrs.x || 0),
      Number(attrs.y || 0),
      Number(attrs.width || 0),
      Number(attrs.height || 0),
      Number(attrs.rx || 0),
      Number(attrs.ry || attrs.rx || 0)
    );
  }
  if (t === "polygon") return pointsStrToPathD(attrs.points, true);
  if (t === "polyline") return pointsStrToPathD(attrs.points, false);
  if (t === "line") {
    return `M ${rN(attrs.x1 || 0)},${rN(attrs.y1 || 0)} L ${rN(attrs.x2 || 0)},${rN(attrs.y2 || 0)}`;
  }
  return "";
}

/**
 * Parses ANY CSS Color 4 string (`#hex`, `rgb()`, `rgba()`, `hsl()`, `oklch()`, named CSS colors) via `culori`.
 */
export function parseCssColorToRgba(raw, alphaMult = 1, { fallback = null, softBlack = false } = {}) {
  if (!raw) return fallback ? [...fallback] : null;
  const s = String(raw).trim();
  const low = s.toLowerCase();
  if (!s || low === "none" || low === "transparent") return null;
  if (low === "currentcolor" || low === "inherit") return fallback ? [...fallback] : null;
  if (softBlack && low === "black") {
    return [28, 22, 26, clamp(Math.round(255 * alphaMult), 0, 255)];
  }
  const parsed = culoriParse(s);
  if (!parsed) return fallback ? [...fallback] : null;
  const rgb = toRgb(parsed);
  if (!rgb) return fallback ? [...fallback] : null;
  const a = rgb.alpha !== undefined ? rgb.alpha : 1;
  return [
    clamp(Math.round((rgb.r ?? 0) * 255), 0, 255),
    clamp(Math.round((rgb.g ?? 0) * 255), 0, 255),
    clamp(Math.round((rgb.b ?? 0) * 255), 0, 255),
    clamp(Math.round(255 * a * alphaMult), 0, 255),
  ];
}

/**
 * Computes the mathematically exact derivative-extrema bounding box of an SVG path `d` via `svg-path-bbox`.
 * Never inflates bounds with off-curve cubic control handles!
 */
export function computeExactPathBBox(d, tx = 0, ty = 0) {
  if (!d || typeof d !== "string" || !/[Mm]/.test(d)) return null;
  try {
    const [x0, y0, x1, y1] = svgPathBbox(d);
    if (!Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(x1) || !Number.isFinite(y1)) {
      return null;
    }
    const minX = x0 + tx;
    const minY = y0 + ty;
    const maxX = x1 + tx;
    const maxY = y1 + ty;
    return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
  } catch {
    return null;
  }
}

/**
 * Multiplies two 2D SVG affine matrices `[a, b, c, d, tx, ty]`.
 */
export function multiplySvgMatrices(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

/**
 * Parses an SVG `transform="..."` attribute into a 6-element `[a, b, c, d, tx, ty]` affine matrix
 * by transforming the unit basis vectors `(0,0)`, `(1,0)`, `(0,1)` through `svgpath`!
 */
export function parseSvgTransformToMatrix(transformStr) {
  if (!transformStr || !String(transformStr).trim()) return [1, 0, 0, 1, 0, 0];
  try {
    const segs = [];
    svgpath("M 0,0 L 1,0 L 0,1")
      .transform(String(transformStr))
      .abs()
      .iterate((s) => segs.push(s));
    if (segs.length >= 3) {
      const tx = segs[0][1], ty = segs[0][2];
      const a = segs[1][1] - tx, b = segs[1][2] - ty;
      const c = segs[2][1] - tx, d = segs[2][2] - ty;
      return [a, b, c, d, tx, ty];
    }
  } catch {}
  return [1, 0, 0, 1, 0, 0];
}

/**
 * Normalizes ANY W3C SVG path `d` (relative `m,l,h,v,c,s,q,t,a` + elliptical arcs `A/a` + optional transforms/matrix)
 * into pure absolute `M / L / C / Z` commands + exact `svg-path-bbox` extrema bounds!
 */
export function normalizeAndTransformSvgPath(
  rawD,
  { transformStr = null, matrix = null, decimals = 2 } = {}
) {
  if (!rawD || !String(rawD).trim()) return { d: "", commands: [], bounds: null };
  try {
    let sp = svgpath(String(rawD));
    if (transformStr) sp = sp.transform(String(transformStr));
    if (Array.isArray(matrix)) sp = sp.matrix(matrix);
    sp = sp.abs().unshort().unarc();

    const commands = [];
    const parts = [];
    let curX = 0, curY = 0;
    let startX = 0, startY = 0;

    sp.iterate((seg) => {
      const op = seg[0];
      if (op === "M") {
        curX = seg[1]; curY = seg[2]; startX = curX; startY = curY;
        commands.push(["M", curX, curY]);
        parts.push(`M ${rN(curX, decimals)},${rN(curY, decimals)}`);
      } else if (op === "L") {
        curX = seg[1]; curY = seg[2];
        commands.push(["L", curX, curY]);
        parts.push(`L ${rN(curX, decimals)},${rN(curY, decimals)}`);
      } else if (op === "H") {
        curX = seg[1];
        commands.push(["L", curX, curY]);
        parts.push(`L ${rN(curX, decimals)},${rN(curY, decimals)}`);
      } else if (op === "V") {
        curY = seg[1];
        commands.push(["L", curX, curY]);
        parts.push(`L ${rN(curX, decimals)},${rN(curY, decimals)}`);
      } else if (op === "Q") {
        // Exact degree elevation from quadratic to cubic Bézier
        const qx = seg[1], qy = seg[2], x = seg[3], y = seg[4];
        const c1x = curX + (qx - curX) * (2 / 3);
        const c1y = curY + (qy - curY) * (2 / 3);
        const c2x = x + (qx - x) * (2 / 3);
        const c2y = y + (qy - y) * (2 / 3);
        curX = x; curY = y;
        commands.push(["C", c1x, c1y, c2x, c2y, x, y]);
        parts.push(
          `C ${rN(c1x, decimals)},${rN(c1y, decimals)} ${rN(c2x, decimals)},${rN(c2y, decimals)} ${rN(x, decimals)},${rN(y, decimals)}`
        );
      } else if (op === "C") {
        const [, x1, y1, x2, y2, x, y] = seg;
        curX = x; curY = y;
        commands.push(["C", x1, y1, x2, y2, x, y]);
        parts.push(
          `C ${rN(x1, decimals)},${rN(y1, decimals)} ${rN(x2, decimals)},${rN(y2, decimals)} ${rN(x, decimals)},${rN(y, decimals)}`
        );
      } else if (op === "Z" || op === "z") {
        curX = startX; curY = startY;
        commands.push(["Z"]);
        parts.push("Z");
      }
    });

    const d = parts.join(" ");
    const bb = d ? computeExactPathBBox(d) : null;
    const bounds = bb ? [rN(bb.minX, decimals), rN(bb.minY, decimals), rN(bb.maxX, decimals), rN(bb.maxY, decimals)] : null;
    return { d, commands, bounds };
  } catch {
    return { d: "", commands: [], bounds: null };
  }
}

/**
 * Parses an SVG string into a structured `svgson` AST tree (optionally pre-cleaned via `svgo`).
 */
export function parseSvgAst(svgMarkup, { runSvgo = false } = {}) {
  let src = String(svgMarkup || "").trim();
  if (!src) return null;
  if (!/^<svg[\s>]/i.test(src)) {
    src = `<svg xmlns="http://www.w3.org/2000/svg">${src}</svg>`;
  }
  if (runSvgo) {
    try {
      const opt = svgoOptimize(src, {
        multipass: false,
        plugins: ["removeComments", "removeMetadata", "removeDesc", "removeTitle", "convertStyleToAttrs"],
      });
      if (opt?.data) src = opt.data;
    } catch {}
  }
  try {
    return parseSvgSonSync(src);
  } catch {
    return null;
  }
}
