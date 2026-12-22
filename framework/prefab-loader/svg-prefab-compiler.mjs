/**
 * VF-Framework v1 — Layered SVG-to-Prefab Ingestion Compiler (`framework/prefab-loader/svg-prefab-compiler.mjs`)
 *
 * Completely decouples visual art assets from procedural compiler code:
 *  - Reads standard layered `.svg` artwork files + `prefab.json` manifests from `prefabs/<pack>/...`
 *  - Parses `<linearGradient>`, `<radialGradient>`, `<stop>`, `<g>`, `<path>`, `<circle>`, `<ellipse>`,
 *    `<rect>`, `<polygon>`, `<polyline>`, `<line>` directly into pure cubic-Bézier VectorFilm layers
 *    (converting circles/ellipses/rounded-rects to exact 4-segment `C` curves so `A/a` arcs never occur!)
 *  - Maps declarative `data-slot`, `data-variant`, `data-z`, `data-parent`, `data-parallax`, `data-role`,
 *    and `data-deform` attributes onto validated `vf-prefab/v1` Actor, Stage, and Prop prefabs.
 */
import fs from "node:fs";
import path from "node:path";
import { ACTOR_ANATOMY_Z, validateActorPrefab, validateSetpiecePrefab, validateStagePrefab } from "../contracts/schemas.mjs";
import { injectArticulatedSubRig } from "../animation/subpart-rig.mjs";
import {
  computeExactPathBBox,
  ellipseToCubicD,
  normalizeAndTransformSvgPath,
  parseCssColorToRgba,
  parseSvgAst,
  parseSvgTransformToMatrix,
  pointsStrToPathD,
  rectToCubicD,
  svgElementToPathD,
} from "../core/svg-geometry-core.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));

export function ellipseToBezierD(cx, cy, rx, ry) {
  return ellipseToCubicD(cx, cy, rx, ry);
}

export function rectToBezierD(x, y, w, h, rx = 0, ry = rx) {
  return rectToCubicD(x, y, w, h, rx, ry);
}

export function pointsToPathD(pointsStr, closed = true) {
  return pointsStrToPathD(pointsStr, closed);
}

export function parseColorRgba(raw, opacityMult = 1) {
  if (!raw || raw === "none" || raw === "transparent") return null;
  return parseCssColorToRgba(raw, opacityMult, {
    fallback: [255, 255, 255, Math.max(0, Math.min(255, Math.round(255 * opacityMult)))],
  });
}

/**
 * Parses a layered SVG string via `svgson` AST + `svgpath` arc/curve normalization + `culori` colors,
 * propagating `<g>` group attributes (`data-slot`, `data-variant`, `data-z`, `data-parent`, `transform`).
 */
export function parseLayeredSvg(svgText, { idPrefix = "svg" } = {}) {
  const root = parseSvgAst(svgText, { runSvgo: false });
  if (!root) return [];
  const gradients = new Map();

  const collectGradients = (node) => {
    if (!node || node.type !== "element") return;
    const tag = String(node.name || "").toLowerCase();
    const gAttrs = node.attributes || {};
    if ((tag === "lineargradient" || tag === "radialgradient") && gAttrs.id) {
      const stops = [];
      for (const ch of node.children || []) {
        if (String(ch.name || "").toLowerCase() !== "stop") continue;
        const sa = ch.attributes || {};
        const op = sa["stop-opacity"] !== undefined ? Number(sa["stop-opacity"]) : 1;
        const col = parseColorRgba(sa["stop-color"] || "#ffffff", op);
        if (col) stops.push(col);
      }
      if (stops.length > 0) {
        const c0 = stops[0];
        const c1 = stops[stops.length - 1];
        if (tag === "lineargradient") {
          gradients.set(gAttrs.id, {
            kind: "linear_gradient",
            start: [Number(gAttrs.x1 ?? 0), Number(gAttrs.y1 ?? 0)],
            end: [Number(gAttrs.x2 ?? 0), Number(gAttrs.y2 ?? 100)],
            color_start: c0,
            color_end: c1,
          });
        } else {
          gradients.set(gAttrs.id, {
            kind: "radial_gradient",
            center: [Number(gAttrs.cx ?? 0), Number(gAttrs.cy ?? 0)],
            radius: Number(gAttrs.r ?? 80),
            color_inner: c0,
            color_outer: c1,
          });
        }
      }
      return;
    }
    for (const ch of node.children || []) collectGradients(ch);
  };
  collectGradients(root);

  const layers = [];
  let seq = 0;

  const extractTranslateOrBake = (trStr) => {
    if (!trStr) return { tx: 0, ty: 0, nonTranslation: false };
    const mat = parseSvgTransformToMatrix(trStr);
    const isPureTranslate =
      Math.abs(mat[0] - 1) < 1e-4 &&
      Math.abs(mat[1]) < 1e-4 &&
      Math.abs(mat[2]) < 1e-4 &&
      Math.abs(mat[3] - 1) < 1e-4;
    return isPureTranslate
      ? { tx: mat[4], ty: mat[5], nonTranslation: false }
      : { tx: 0, ty: 0, nonTranslation: true, rawTransform: trStr };
  };

  const walkNode = (node, parentCtx) => {
    if (!node || node.type !== "element") return;
    const tag = String(node.name || "").toLowerCase();
    if (tag === "defs" || tag === "metadata" || tag === "title" || tag === "desc") return;
    const attrs = node.attributes || {};

    if (tag === "svg") {
      for (const ch of node.children || []) walkNode(ch, parentCtx);
      return;
    }

    if (tag === "g") {
      const tf = extractTranslateOrBake(attrs.transform);
      const nextCtx = {
        slot: attrs["data-slot"] ?? parentCtx.slot,
        slot_variant: attrs["data-variant"] ?? parentCtx.slot_variant,
        z: attrs["data-z"] !== undefined ? Number(attrs["data-z"]) : parentCtx.z,
        parent: attrs["data-parent"] ?? parentCtx.parent,
        parallax: attrs["data-parallax"] !== undefined ? Number(attrs["data-parallax"]) : parentCtx.parallax,
        role: attrs["data-role"] ?? parentCtx.role,
        deform: attrs["data-deform"] ?? parentCtx.deform,
        is_light_beam: attrs["data-light-beam"] === "true" || parentCtx.is_light_beam,
        blend_mode: attrs["data-blend"] ?? parentCtx.blend_mode,
        blur: attrs["data-blur"] !== undefined ? Number(attrs["data-blur"]) : parentCtx.blur,
        tx: (parentCtx.tx || 0) + tf.tx,
        ty: (parentCtx.ty || 0) + tf.ty,
        bakedTransform: tf.nonTranslation
          ? `${parentCtx.bakedTransform || ""} ${tf.rawTransform}`.trim()
          : parentCtx.bakedTransform || "",
      };
      for (const ch of node.children || []) walkNode(ch, nextCtx);
      return;
    }

    const rawD = svgElementToPathD(tag, attrs);
    if (!rawD) return;

    const tf = extractTranslateOrBake(attrs.transform);
    const combinedTransform = `${parentCtx.bakedTransform || ""} ${tf.nonTranslation ? tf.rawTransform : ""}`.trim();
    const d = combinedTransform || /[AaSsQqTt]/.test(rawD)
      ? normalizeAndTransformSvgPath(rawD, { transformStr: combinedTransform || null, decimals: 2 }).d
      : rawD;
    if (!d) return;

    const op = attrs.opacity !== undefined ? Number(attrs.opacity) : 1;
    const fillOp = attrs["fill-opacity"] !== undefined ? Number(attrs["fill-opacity"]) : 1;
    const strokeOp = attrs["stroke-opacity"] !== undefined ? Number(attrs["stroke-opacity"]) : 1;

    let fill = null;
    const rawFill = attrs.fill !== undefined ? attrs.fill : "#ffffff";
    if (rawFill && rawFill !== "none") {
      const urlMatch = rawFill.match(/^url\(#([^)]+)\)$/);
      if (urlMatch && gradients.has(urlMatch[1])) {
        fill = JSON.parse(JSON.stringify(gradients.get(urlMatch[1])));
      } else {
        const rgba = parseColorRgba(rawFill, fillOp);
        if (rgba) fill = { kind: "solid", color: rgba };
      }
    }

    let stroke = null;
    if (attrs.stroke && attrs.stroke !== "none") {
      const sCol = parseColorRgba(attrs.stroke, strokeOp);
      if (sCol) {
        let taperStart = 0;
        let taperEnd = 0;
        if (attrs["data-taper"]) {
          const [ts, te] = String(attrs["data-taper"]).split(/[\s,]+/).map(Number);
          taperStart = Number.isFinite(ts) ? ts : 0;
          taperEnd = Number.isFinite(te) ? te : taperStart;
        } else if (tag === "path" && (!rawFill || rawFill === "none")) {
          taperStart = 0.28;
          taperEnd = 0.28;
        }
        stroke = {
          color: sCol,
          width: Number(attrs["stroke-width"] || 2),
          ...(taperStart > 0 ? { taper_start: r2(taperStart) } : {}),
          ...(taperEnd > 0 ? { taper_end: r2(taperEnd) } : {}),
        };
      }
    }

    const posX = (parentCtx.tx || 0) + tf.tx;
    const posY = (parentCtx.ty || 0) + tf.ty;
    const slot = attrs["data-slot"] ?? parentCtx.slot;
    const slotVariant = attrs["data-variant"] ?? parentCtx.slot_variant;
    const role = attrs["data-role"] ?? parentCtx.role;
    const roleZ = role && ACTOR_ANATOMY_Z[role.toUpperCase()] !== undefined ? ACTOR_ANATOMY_Z[role.toUpperCase()] : undefined;
    const zVal = attrs["data-z"] !== undefined
      ? Number(attrs["data-z"])
      : roleZ !== undefined
        ? roleZ + seq * 0.01
        : parentCtx.z !== undefined
          ? parentCtx.z + seq * 0.01
          : seq * 0.1;

    const deform = resolveDeformPreset(attrs["data-deform"] ?? parentCtx.deform, d, posX, posY);
    const layerId = attrs.id ? `${idPrefix}_${attrs.id}` : `${idPrefix}_p${++seq}`;
    const parentId = attrs["data-parent"] ?? parentCtx.parent;
    const parallax = attrs["data-parallax"] !== undefined ? Number(attrs["data-parallax"]) : parentCtx.parallax;
    const isLightBeam = attrs["data-light-beam"] === "true" || Boolean(parentCtx.is_light_beam);
    const blendMode = attrs["data-blend"] ?? parentCtx.blend_mode;
    const blurRadius = attrs["data-blur"] !== undefined ? Number(attrs["data-blur"]) : parentCtx.blur;

    layers.push({
      id: layerId,
      ...(parentId ? { parent: parentId.startsWith(idPrefix + "_") ? parentId : `${idPrefix}_${parentId}` } : {}),
      ...(slot ? { slot, slot_variant: slotVariant || "default" } : {}),
      ...(parallax !== undefined ? { parallax } : {}),
      ...(blendMode ? { blend_mode: blendMode } : {}),
      ...(Number.isFinite(blurRadius) && blurRadius > 0 ? { filters: [{ kind: "blur", radius: r2(blurRadius) }] } : {}),
      ...(role ? { anatomy_role: role } : {}),
      ...(isLightBeam ? { is_light_beam: true } : {}),
      vector_shape: {
        d,
        ...(fill ? { fill } : {}),
        ...(stroke ? { stroke } : {}),
        ...(deform ? { deforms: deform } : {}),
      },
      transform: {
        position: [r2(posX), r2(posY)],
        scale: [1, 1],
        rotation: 0,
        opacity: r2(op),
        z: r2(zVal),
      },
    });
  };

  walkNode(root, {});
  return layers;
}

function resolveDeformPreset(preset, d = "", posX = 0, posY = 0) {
  if (!preset) return undefined;
  const p = String(preset).trim();
  if (p === "wind_cloak") return [{ kind: "wind_flow", strength: 8, speed: 1.4, anchor_y: -140, span: 190 }];
  if (p === "wind_gentle") return [{ kind: "wind_flow", strength: 5, speed: 1.2, anchor_y: -80, span: 160 }];
  if (p === "flame_flicker") {
    const bb = computeExactPathBBox(d, posX, posY);
    const pivot = bb ? [r2((bb.minX + bb.maxX) * 0.5), r2(bb.maxY)] : [0, 0];
    return [
      { kind: "squash_stretch", amount: { keyframes: [[0, -0.05], [0.4, 0.11, "ease_in_out"], [0.8, -0.05]] }, pivot },
    ];
  }
  if (p === "wave_soft") return [{ kind: "wave", amplitude: 3.2, frequency: 1.5, speed: 1.1, vertical: false }];
  return undefined;
}

function extractPathBBox(d, tx = 0, ty = 0) {
  return computeExactPathBBox(d, tx, ty);
}

function resolveSolidColorFromFill(fill, fallbackRgba) {
  if (!fill) return fallbackRgba;
  if (fill.kind === "solid" && Array.isArray(fill.color)) return [...fill.color];
  if (Array.isArray(fill.color_start)) return [...fill.color_start];
  return fallbackRgba;
}

function darkenRgba(rgba, factor = 0.76) {
  return [
    Math.max(0, Math.round(rgba[0] * factor)),
    Math.max(0, Math.round(rgba[1] * factor)),
    Math.max(0, Math.round(rgba[2] * factor)),
    rgba[3] ?? 255,
  ];
}

function buildSynthesizedArmLayers(idPrefix, variant, sideTag, role, zBase, sx, sy, ex, ey, hx, hy, sleeveRgba, skinRgba) {
  const dx = hx - sx;
  const dy = hy - sy;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const wS = 6.4;
  const wW = 4.2;
  const dSleeve = [
    `M ${r2(sx + nx * wS)},${r2(sy + ny * wS)}`,
    `C ${r2(ex + nx * 5.5)},${r2(ey + ny * 5.5)} ${r2(ex + nx * 5.5)},${r2(ey + ny * 5.5)} ${r2(hx + nx * wW)},${r2(hy + ny * wW)}`,
    `L ${r2(hx - nx * wW)},${r2(hy - ny * wW)}`,
    `C ${r2(ex - nx * 5.0)},${r2(ey - ny * 5.0)} ${r2(ex - nx * 5.0)},${r2(ey - ny * 5.0)} ${r2(sx - nx * wS)},${r2(sy - ny * wS)} Z`,
  ].join(" ");
  const handX = r2(hx + (dx / len) * 3.8);
  const handY = r2(hy + (dy / len) * 3.8);
  const sleeveOutline = darkenRgba(sleeveRgba, 0.62);
  return [
    {
      id: `${idPrefix}_auto_${sideTag}_${variant}`,
      slot: "pose",
      slot_variant: variant,
      anatomy_role: role,
      vector_shape: {
        d: dSleeve,
        fill: { kind: "solid", color: sleeveRgba },
        stroke: { color: sleeveOutline, width: 1.25 },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: r2(zBase) },
    },
    {
      id: `${idPrefix}_auto_${sideTag}_hd_${variant}`,
      slot: "pose",
      slot_variant: variant,
      anatomy_role: role,
      vector_shape: {
        d: ellipseToBezierD(handX, handY, 5.0, 4.4),
        fill: { kind: "solid", color: skinRgba },
        stroke: { color: darkenRgba(skinRgba, 0.72), width: 1.0 },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: r2(zBase + 0.02) },
    },
  ];
}

/**
 * Compile-Time Actor Anatomy Slot Auto-Synthesizer:
 * Guarantees that EVERY humanoid/portal SVG actor prefab — even hand-authored SVGs with only 4 basic poses
 * (`idle, walk_a, walk_b, gesture`) and 4 expressions — automatically gains:
 *  1. Missing `fury` furrowed-brow expression slot (eliminating angry->sad expression fallback!),
 *  2. All 7 theatrical acting poses (`hold_light`, `kneel`, `seated`, `recoil`, `weep`, `lean_over`, `raise_high`)
 *     + posture bounding boxes (`kneeling`, `seated`), synthesized directly from the actor's own colors & anatomy!
 */
function synthesizeMissingActorAnatomySlots(rawLayers, meta) {
  if (!meta || meta.style === "kurzgesagt" || meta.traits?.mount_anchor === "bed") {
    return rawLayers;
  }
  const layers = [...rawLayers];
  const idPrefix = meta.id || "actor";

  // 1. Auto-synthesize `fury` expression brows if missing
  const exprLayers = layers.filter((l) => l.slot === "expression");
  const exprVariants = new Set(exprLayers.map((l) => l.slot_variant));
  if (exprLayers.length > 0 && !exprVariants.has("fury")) {
    const refVariant = exprVariants.has("neutral") ? "neutral" : exprLayers[0].slot_variant;
    const refBrows = exprLayers.filter((l) => l.slot_variant === refVariant);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let browStroke = { color: [28, 20, 38, 255], width: 2.5, taper_start: 0.25, taper_end: 0.25 };
    for (const bl of refBrows) {
      if (bl.vector_shape?.stroke) {
        browStroke = {
          ...bl.vector_shape.stroke,
          width: r2(Math.max(2.3, (bl.vector_shape.stroke.width || 2.1) * 1.16)),
        };
      }
      const bb = extractPathBBox(bl.vector_shape?.d, bl.transform?.position?.[0] || 0, bl.transform?.position?.[1] || 0);
      if (bb) {
        minX = Math.min(minX, bb.minX);
        minY = Math.min(minY, bb.minY);
        maxX = Math.max(maxX, bb.maxX);
        maxY = Math.max(maxY, bb.maxY);
      }
    }
    if (minX < maxX) {
      const midX = r2((minX + maxX) * 0.5);
      const yHigh = r2(minY - 3.2);
      const yLow = r2(maxY + 2.2);
      const gap = Math.max(2.0, (maxX - minX) * 0.08);
      layers.push(
        {
          id: `${idPrefix}_auto_fury_l`,
          slot: "expression",
          slot_variant: "fury",
          anatomy_role: "brows",
          vector_shape: { d: `M ${r2(minX - 0.8)},${yHigh} L ${r2(midX - gap)},${yLow}`, stroke: browStroke },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: r2(ACTOR_ANATOMY_Z.BROWS + 0.08) },
        },
        {
          id: `${idPrefix}_auto_fury_r`,
          slot: "expression",
          slot_variant: "fury",
          anatomy_role: "brows",
          vector_shape: { d: `M ${r2(midX + gap)},${yLow} L ${r2(maxX + 0.8)},${yHigh}`, stroke: browStroke },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: r2(ACTOR_ANATOMY_Z.BROWS + 0.09) },
        }
      );
    }
  }

  // 2. Auto-synthesize missing theatrical poses for movable upright humanoids
  const isMovableHumanoid =
    meta.traits?.locomotion === "walk" &&
    (meta.bounds?.height ?? 240) >= 165 &&
    (meta.bounds?.focus_x ?? 0) < 32;
  if (!isMovableHumanoid) return layers;

  const existingPoses = new Set(layers.filter((l) => l.slot === "pose").map((l) => l.slot_variant));
  for (const p of meta.poses || []) existingPoses.add(p);

  const torsoLayer = layers.find((l) => l.anatomy_role === "torso_garment");
  const idleArmLayers = layers.filter((l) => l.slot === "pose" && l.slot_variant === "idle" && (l.anatomy_role === "arm_front" || l.anatomy_role === "arm_back"));
  const idlePuffLayers = idleArmLayers.filter((l) => /puff/i.test(l.id));
  const idleSleeveLayers = idleArmLayers.filter((l) => !/puff|hand|hd_/i.test(l.id));
  const armFrontLayer = idleSleeveLayers[0] || layers.find((l) => l.anatomy_role === "arm_front");
  const armBackLayer = layers.find((l) => l.anatomy_role === "arm_back");
  const headLayer = layers.find((l) => l.anatomy_role === "head_base");
  const idleLegLayers = layers.filter((l) => l.slot === "pose" && l.slot_variant === "idle" && l.anatomy_role === "legs");

  const sleeveRgba = resolveSolidColorFromFill(armFrontLayer?.vector_shape?.fill || torsoLayer?.vector_shape?.fill, [84, 62, 108, 255]);
  const backSleeveRgba = resolveSolidColorFromFill(armBackLayer?.vector_shape?.fill, darkenRgba(sleeveRgba, 0.86));
  const skinRgba = resolveSolidColorFromFill(headLayer?.vector_shape?.fill, [250, 232, 220, 255]);
  const legRgba = resolveSolidColorFromFill(idleLegLayers[0]?.vector_shape?.fill, [44, 36, 54, 255]);
  const bootRgba = darkenRgba(legRgba, 0.68);

  // Measure actual anatomical shoulder coordinates directly from the actor's idle arm paths!
  const chestY = meta.bounds?.chest_y ?? -175;
  let measuredSx = null;
  let measuredSy = null;
  for (const sl of idleSleeveLayers) {
    const bb = extractPathBBox(sl.vector_shape?.d, sl.transform?.position?.[0] || 0, sl.transform?.position?.[1] || 0);
    if (bb && bb.maxX > 4) {
      measuredSx = r2(Math.max(14, Math.min(28, (bb.minX + bb.maxX) * 0.5)));
      measuredSy = r2(bb.minY + 3);
    }
  }
  const sx = meta.bounds?.shoulder_x ?? measuredSx ?? 19;
  const sy = meta.bounds?.shoulder_y ?? measuredSy ?? (chestY - 8);
  meta.bounds = { ...(meta.bounds || {}), shoulder_x: sx, shoulder_y: sy };
  const bsx = -sx;
  const faceY = meta.bounds?.mouth_box ? meta.bounds.mouth_box[1] - 4 : (meta.bounds?.head_top_y ?? -270) + 40;
  const hipY = Math.min(-38, chestY + 88);

  // 2A. Auto-complete missing wrist hands & subtle sleeve contour strokes on existing basic poses (`idle, walk_a, walk_b`)
  const isHandLikeId = (id) => /(?:hand|hd_|qh_|dwh_|hmh_|ph_|_h_l|_h_r|cane|basket|orb|match)/i.test(id);
  const isPuffOrPropId = (id) => /(?:puff|cane|basket|apple|match|glow|orb)/i.test(id);
  for (const existVar of existingPoses) {
    const varArmLayers = layers.filter(
      (l) => l.slot === "pose" && l.slot_variant === existVar && (l.anatomy_role === "arm_front" || l.anatomy_role === "arm_back")
    );
    if (varArmLayers.length === 0) continue;
    const varSleeves = varArmLayers.filter((l) => !isHandLikeId(l.id) && !isPuffOrPropId(l.id));
    for (const sl of varSleeves) {
      if (sl.vector_shape && !sl.vector_shape.stroke) {
        const slCol = resolveSolidColorFromFill(sl.vector_shape.fill, sleeveRgba);
        sl.vector_shape = {
          ...sl.vector_shape,
          stroke: { color: darkenRgba(slCol, 0.65), width: 1.15 },
        };
      }
    }
    const hasHands = varArmLayers.some((l) => isHandLikeId(l.id));
    if (!hasHands && (existVar === "walk_a" || existVar === "walk_b" || existVar === "idle")) {
      varSleeves.forEach((sl, sIdx) => {
        const nums = String(sl.vector_shape?.d || "").match(/-?\d+(?:\.\d+)?/g);
        if (!nums || nums.length < 4) return;
        const pts = [];
        for (let i = 0; i + 1 < nums.length; i += 2) {
          pts.push([Number(nums[i]), Number(nums[i + 1])]);
        }
        const maxY = Math.max(...pts.map((p) => p[1]));
        const wristPts = pts.filter((p) => p[1] >= maxY - 6);
        const wx = r2(wristPts.reduce((s, p) => s + p[0], 0) / Math.max(1, wristPts.length));
        const wy = r2(maxY + 1.5);
        layers.push({
          id: `${idPrefix}_auto_hd_${existVar}_${sIdx}`,
          slot: "pose",
          slot_variant: existVar,
          anatomy_role: sl.anatomy_role || "arm_front",
          vector_shape: {
            d: ellipseToBezierD(wx, wy, 5.0, 4.4),
            fill: { kind: "solid", color: skinRgba },
            stroke: { color: darkenRgba(skinRgba, 0.72), width: 1.0 },
          },
          transform: {
            position: [0, 0],
            scale: [1, 1],
            rotation: 0,
            opacity: 1,
            z: r2((sl.transform?.z ?? ACTOR_ANATOMY_Z.ARM_FRONT) + 0.02),
          },
        });
      });
    }
  }

  // `frontBoth: true` places BOTH forearms in front of the torso/collar/beard (`z = 33.4` & `34.0`)
  // so seated/weeping/kneeling/recoiling actors never look one-armed!
  const poseSpecs = {
    hold_light: { legs: "standing", frontBoth: true,  f: [sx + 10, sy + 18, 44, chestY + 22], b: [bsx - 4, sy + 20, -12, sy + 42] },
    kneel:      { legs: "kneel",    frontBoth: true,  f: [sx + 8,  sy + 20, 32, sy + 36],     b: [bsx - 4, sy + 20, -8,  sy + 38] },
    seated:     { legs: "seated",   frontBoth: true,  f: [sx + 6,  sy + 22, 16, sy + 44],     b: [bsx - 6, sy + 22, -12, sy + 44] },
    recoil:     { legs: "standing", frontBoth: true,  f: [sx + 12, sy - 10, 26, sy - 28],     b: [bsx - 12, sy - 10, -24, sy - 26] },
    weep:       { legs: "standing", frontBoth: true,  f: [sx + 6,  sy - 12, 11, faceY],       b: [bsx - 8,  sy - 12, -7,  faceY + 1] },
    lean_over:  { legs: "standing", frontBoth: false, f: [sx + 14, sy + 24, 46, sy + 44],     b: [bsx + 4,  sy + 20, 14,  sy + 38] },
    raise_high: { legs: "standing", frontBoth: false, f: [sx + 12, sy - 32, 34, sy - 64],     b: [bsx - 8,  sy - 28, -20, sy - 54] },
  };

  let addedAnyPose = false;
  for (const [variant, spec] of Object.entries(poseSpecs)) {
    if (existingPoses.has(variant)) continue;
    addedAnyPose = true;
    existingPoses.add(variant);

    if (spec.legs === "standing") {
      if (idleLegLayers.length > 0) {
        idleLegLayers.forEach((il, idx) => {
          layers.push({
            ...JSON.parse(JSON.stringify(il)),
            id: `${il.id}_auto_${variant}_${idx}`,
            slot_variant: variant,
          });
        });
      }
    } else if (spec.legs === "kneel") {
      layers.push(
        {
          id: `${idPrefix}_auto_lg_kn_b`,
          slot: "pose",
          slot_variant: "kneel",
          anatomy_role: "legs",
          vector_shape: {
            d: `M -16,${hipY} L -3,${hipY} L -9,-14 L -38,-14 L -38,-25 L -18,-25 Z`,
            fill: { kind: "solid", color: darkenRgba(legRgba, 0.85) },
          },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: r2(ACTOR_ANATOMY_Z.LEGS) },
        },
        {
          id: `${idPrefix}_auto_lg_kn_f`,
          slot: "pose",
          slot_variant: "kneel",
          anatomy_role: "legs",
          vector_shape: {
            d: `M 2,${hipY} L 15,${hipY} L 30,-42 L 30,-9 L 17,-9 L 17,-36 Z`,
            fill: { kind: "solid", color: legRgba },
          },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: r2(ACTOR_ANATOMY_Z.LEGS + 0.02) },
        },
        {
          id: `${idPrefix}_auto_bt_kn_f`,
          slot: "pose",
          slot_variant: "kneel",
          anatomy_role: "legs",
          vector_shape: { d: ellipseToBezierD(25, -8, 9.5, 4.2), fill: { kind: "solid", color: bootRgba } },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: r2(ACTOR_ANATOMY_Z.LEGS + 0.03) },
        }
      );
    } else if (spec.legs === "seated") {
      layers.push(
        {
          id: `${idPrefix}_auto_lg_st_l`,
          slot: "pose",
          slot_variant: "seated",
          anatomy_role: "legs",
          vector_shape: {
            d: `M -12,${hipY} L 18,${hipY} L 28,${r2(hipY + 18)} L 26,-12 L 14,-12 L 14,${r2(hipY + 18)} L -12,${r2(hipY + 14)} Z`,
            fill: { kind: "solid", color: darkenRgba(legRgba, 0.85) },
          },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: r2(ACTOR_ANATOMY_Z.LEGS) },
        },
        {
          id: `${idPrefix}_auto_lg_st_r`,
          slot: "pose",
          slot_variant: "seated",
          anatomy_role: "legs",
          vector_shape: {
            d: `M -4,${r2(hipY + 2)} L 28,${r2(hipY + 2)} L 37,${r2(hipY + 20)} L 35,-10 L 23,-10 L 23,${r2(hipY + 20)} L -4,${r2(hipY + 16)} Z`,
            fill: { kind: "solid", color: legRgba },
          },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: r2(ACTOR_ANATOMY_Z.LEGS + 0.02) },
        },
        {
          id: `${idPrefix}_auto_sh_st`,
          slot: "pose",
          slot_variant: "seated",
          anatomy_role: "legs",
          vector_shape: { d: ellipseToBezierD(30, -9, 9.5, 4.2), fill: { kind: "solid", color: bootRgba } },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: r2(ACTOR_ANATOMY_Z.LEGS + 0.03) },
        }
      );
    }

    idlePuffLayers.forEach((pl, pIdx) => {
      layers.push({
        ...JSON.parse(JSON.stringify(pl)),
        id: `${pl.id}_auto_${variant}_${pIdx}`,
        slot_variant: variant,
      });
    });

    const backZ = spec.frontBoth ? ACTOR_ANATOMY_Z.ARM_FRONT - 0.6 : ACTOR_ANATOMY_Z.ARM_BACK;
    const backRole = spec.frontBoth ? "arm_front" : "arm_back";
    layers.push(
      ...buildSynthesizedArmLayers(idPrefix, variant, "ab", backRole, backZ, bsx, sy, spec.b[0], spec.b[1], spec.b[2], spec.b[3], backSleeveRgba, skinRgba),
      ...buildSynthesizedArmLayers(idPrefix, variant, "af", "arm_front", ACTOR_ANATOMY_Z.ARM_FRONT, sx, sy, spec.f[0], spec.f[1], spec.f[2], spec.f[3], sleeveRgba, skinRgba)
    );
  }

  if (addedAnyPose) {
    meta.poses = [...existingPoses];
    const b = meta.bounds || {};
    meta.posture_bounds = {
      kneeling: {
        width: b.width || 110,
        height: Math.round((b.height || 280) * 0.88),
        head_top_y: Math.round((b.head_top_y || -280) * 0.89),
        bottom_y: -6,
        chest_y: Math.round((b.chest_y || -175) * 0.88),
        mouth_box: b.mouth_box || [-6, -230, 18, -208],
      },
      seated: {
        width: b.width || 110,
        height: Math.round((b.height || 280) * 0.86),
        head_top_y: Math.round((b.head_top_y || -280) * 0.88),
        bottom_y: -8,
        chest_y: Math.round((b.chest_y || -175) * 0.87),
        mouth_box: b.mouth_box || [-6, -230, 18, -208],
      },
      ...(meta.posture_bounds || {}),
    };
  }

  return layers;
}

/**
 * Loads all Actor, Stage, and Prop prefabs from `prefabs/` and validates every single one against `vf-prefab/v1`.
 */
export function loadPrefabRegistry(prefabsRootDir) {
  const registry = {
    actors: new Map(),
    stages: new Map(),
    props: new Map(),
    setpieces: new Map(),
  };

  if (!fs.existsSync(prefabsRootDir)) return registry;

  const walkJsonManifests = (dir) => {
    const found = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) found.push(...walkJsonManifests(full));
      else if (ent.name === "prefab.json") found.push(full);
    }
    return found;
  };

  for (const manifestPath of walkJsonManifests(prefabsRootDir)) {
    const baseDir = path.dirname(manifestPath);
    const meta = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    meta.is_generated = Boolean(meta.is_generated || /[\\/]generated[\\/]/.test(manifestPath));

    if (meta.schema === "vf-prefab.actor/v1") {
      const svgPath = path.join(baseDir, meta.svg || "actor.svg");
      const parsedSvgLayers = parseLayeredSvg(fs.readFileSync(svgPath, "utf8"), { idPrefix: meta.id });
      const rawSvgLayers = synthesizeMissingActorAnatomySlots(parsedSvgLayers, meta);
      const { layers: svgLayers, duration: rigDuration, articulated } = injectArticulatedSubRig(rawSvgLayers, meta);
      const symbol = {
        id: `sym_${meta.id}`,
        duration: rigDuration,
        default_slots: meta.default_slots || { pose: "idle", mouth: "X", eyes: "open", expression: "neutral" },
        layers: svgLayers.map(({ anatomy_role, is_light_beam, ...cleanLayer }) => cleanLayer),
      };
      const actorPrefab = { ...meta, articulated, symbol: { ...symbol, layers: svgLayers }, runtimeSymbol: symbol };
      const check = validateActorPrefab(actorPrefab);
      if (!check.ok) {
        throw new Error(`Invalid Actor Prefab (${manifestPath}):\n  - ${check.errors.join("\n  - ")}`);
      }
      registry.actors.set(meta.id, actorPrefab);
    } else if (meta.schema === "vf-prefab.stage/v1") {
      const layouts = {};
      for (const aspect of ["16:9", "9:16"]) {
        const lSpec = meta.layouts?.[aspect];
        if (!lSpec) continue;
        const svgPath = path.join(baseDir, lSpec.svg);
        const parsedLayers = parseLayeredSvg(fs.readFileSync(svgPath, "utf8"), { idPrefix: `${meta.id}_${aspect === "16:9" ? "w" : "v"}` });
        // Enforce parent-child parallax parity so parent-bound light beams NEVER drift during camera pans!
        const byId = new Map(parsedLayers.map((l) => [l.id, l]));
        for (const l of parsedLayers) {
          if (l.parent && byId.has(l.parent)) {
            const pLayer = byId.get(l.parent);
            if (pLayer.parallax !== undefined) {
              l.parallax = pLayer.parallax;
            } else {
              delete l.parallax;
            }
          }
        }
        layouts[aspect] = {
          ...lSpec,
          layers: parsedLayers,
          runtimeLayers: parsedLayers.map(({ anatomy_role, is_light_beam, ...cleanLayer }) => cleanLayer),
        };
      }
      const stagePrefab = { ...meta, layouts };
      const check = validateStagePrefab(stagePrefab);
      if (!check.ok) {
        throw new Error(`Invalid Stage Prefab (${manifestPath}):\n  - ${check.errors.join("\n  - ")}`);
      }
      registry.stages.set(meta.id, stagePrefab);
    } else if (meta.schema === "vf-prefab.prop/v1") {
      const svgPath = path.join(baseDir, meta.svg || "prop.svg");
      const svgLayers = parseLayeredSvg(fs.readFileSync(svgPath, "utf8"), { idPrefix: meta.id });
      const symbol = {
        id: `sym_prop_${meta.id}`,
        duration: meta.duration || 4.0,
        default_slots: meta.default_slots || {},
        layers: svgLayers.map(({ anatomy_role, is_light_beam, ...cleanLayer }) => cleanLayer),
      };
      registry.props.set(meta.id, { ...meta, runtimeSymbol: symbol });
    } else if (meta.schema === "vf-prefab.setpiece/v1") {
      const backSvgPath = path.join(baseDir, meta.back_svg || "back.svg");
      const backLayers = parseLayeredSvg(fs.readFileSync(backSvgPath, "utf8"), { idPrefix: `${meta.id}_back` });
      const runtimeBackSymbol = {
        id: `sym_sp_back_${meta.id}`,
        duration: meta.duration || 4.0,
        default_slots: {},
        layers: backLayers.map(({ anatomy_role, is_light_beam, ...cleanLayer }) => cleanLayer),
      };
      let runtimeFrontSymbol = null;
      let frontLayers = [];
      if (meta.front_svg && fs.existsSync(path.join(baseDir, meta.front_svg))) {
        frontLayers = parseLayeredSvg(fs.readFileSync(path.join(baseDir, meta.front_svg), "utf8"), { idPrefix: `${meta.id}_front` });
        runtimeFrontSymbol = {
          id: `sym_sp_front_${meta.id}`,
          duration: meta.duration || 4.0,
          default_slots: {},
          layers: frontLayers.map(({ anatomy_role, is_light_beam, ...cleanLayer }) => cleanLayer),
        };
      }
      const spPrefab = {
        ...meta,
        backSymbol: { ...runtimeBackSymbol, layers: backLayers },
        frontSymbol: runtimeFrontSymbol ? { ...runtimeFrontSymbol, layers: frontLayers } : null,
        runtimeBackSymbol,
        runtimeFrontSymbol,
      };
      const check = validateSetpiecePrefab(spPrefab);
      if (!check.ok) {
        throw new Error(`Invalid Setpiece Prefab (${manifestPath}):\n  - ${check.errors.join("\n  - ")}`);
      }
      registry.setpieces.set(meta.id, spPrefab);
    }
  }

  return registry;
}
