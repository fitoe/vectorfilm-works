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

const KAPPA = 0.5522847498;
const r2 = (n) => Number(Number(n).toFixed(2));

export function ellipseToBezierD(cx, cy, rx, ry) {
  const kx = r2(rx * KAPPA);
  const ky = r2(ry * KAPPA);
  const x0 = r2(cx - rx), x1 = r2(cx + rx);
  const y0 = r2(cy - ry), y1 = r2(cy + ry);
  const x = r2(cx), y = r2(cy);
  return `M ${x},${y0} C ${r2(x + kx)},${y0} ${x1},${r2(y - ky)} ${x1},${y} C ${x1},${r2(y + ky)} ${r2(x + kx)},${y1} ${x},${y1} C ${r2(x - kx)},${y1} ${x0},${r2(y + ky)} ${x0},${y} C ${x0},${r2(y - ky)} ${r2(x - kx)},${y0} ${x},${y0} Z`;
}

export function rectToBezierD(x, y, w, h, rx = 0, ry = rx) {
  const x0 = r2(x), y0 = r2(y), x1 = r2(x + w), y1 = r2(y + h);
  if (!rx && !ry) {
    return `M ${x0},${y0} L ${x1},${y0} L ${x1},${y1} L ${x0},${y1} Z`;
  }
  const crx = Math.min(rx, w / 2);
  const cry = Math.min(ry || rx, h / 2);
  const kx = r2(crx * KAPPA), ky = r2(cry * KAPPA);
  return [
    `M ${r2(x0 + crx)},${y0}`,
    `L ${r2(x1 - crx)},${y0}`,
    `C ${r2(x1 - crx + kx)},${y0} ${x1},${r2(y0 + cry - ky)} ${x1},${r2(y0 + cry)}`,
    `L ${x1},${r2(y1 - cry)}`,
    `C ${x1},${r2(y1 - cry + ky)} ${r2(x1 - crx + kx)},${y1} ${r2(x1 - crx)},${y1}`,
    `L ${r2(x0 + crx)},${y1}`,
    `C ${r2(x0 + crx - kx)},${y1} ${x0},${r2(y1 - cry + ky)} ${x0},${r2(y1 - cry)}`,
    `L ${x0},${r2(y0 + cry)}`,
    `C ${x0},${r2(y0 + cry - ky)} ${r2(x0 + crx - kx)},${y0} ${r2(x0 + crx)},${y0} Z`,
  ].join(" ");
}

export function pointsToPathD(pointsStr, closed = true) {
  const nums = String(pointsStr || "")
    .trim()
    .split(/[\s,]+/)
    .map(Number)
    .filter(Number.isFinite);
  if (nums.length < 4) return "";
  const pairs = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    pairs.push(`${r2(nums[i])},${r2(nums[i + 1])}`);
  }
  return `M ${pairs[0]} L ${pairs.slice(1).join(" L ")}${closed ? " Z" : ""}`;
}

export function parseColorRgba(raw, opacityMult = 1) {
  if (!raw || raw === "none" || raw === "transparent") return null;
  const s = String(raw).trim();
  const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
  if (s.startsWith("#")) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
        clamp255(255 * opacityMult),
      ];
    }
    if (hex.length === 6 || hex.length === 8) {
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        clamp255(255 * a * opacityMult),
      ];
    }
  }
  const rgbaMatch = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (rgbaMatch) {
    const a = rgbaMatch[4] !== undefined ? Number(rgbaMatch[4]) : 1;
    return [
      clamp255(Number(rgbaMatch[1])),
      clamp255(Number(rgbaMatch[2])),
      clamp255(Number(rgbaMatch[3])),
      clamp255(255 * a * opacityMult),
    ];
  }
  return [255, 255, 255, clamp255(255 * opacityMult)];
}

function parseAttrs(attrText) {
  const attrs = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(attrText)) !== null) {
    attrs[m[1]] = m[2] ?? m[3] ?? "";
  }
  return attrs;
}

function resolveDeformPreset(preset) {
  if (!preset) return undefined;
  const p = String(preset).trim();
  if (p === "wind_cloak") return [{ kind: "wind_flow", strength: 8, speed: 1.4, anchor_y: -140, span: 190 }];
  if (p === "wind_gentle") return [{ kind: "wind_flow", strength: 5, speed: 1.2, anchor_y: -80, span: 160 }];
  if (p === "flame_flicker") {
    return [
      { kind: "squash_stretch", amount: { keyframes: [[0, -0.05], [0.4, 0.11, "ease_in_out"], [0.8, -0.05]] }, pivot: [0, 0] },
    ];
  }
  if (p === "wave_soft") return [{ kind: "wave", amplitude: 3.2, frequency: 1.5, speed: 1.1, vertical: false }];
  return undefined;
}

/**
 * Parses a well-formed layered SVG string into gradient definitions + flat VectorFilm Layer objects,
 * propagating `<g>` group attributes (`data-slot`, `data-variant`, `data-z`, `data-parent`, `transform="translate(x,y)"`).
 */
export function parseLayeredSvg(svgText, { idPrefix = "svg" } = {}) {
  const clean = String(svgText || "").replace(/<!--[\s\S]*?-->/g, "");
  const gradients = new Map();

  // 1. Parse <linearGradient> and <radialGradient> definitions
  const gradRe = /<(linearGradient|radialGradient)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  let gm;
  while ((gm = gradRe.exec(clean)) !== null) {
    const kind = gm[1].toLowerCase();
    const gAttrs = parseAttrs(gm[2]);
    const stops = [];
    const stopRe = /<stop\b([^>]*)\/?>/gi;
    let sm;
    while ((sm = stopRe.exec(gm[3])) !== null) {
      const sa = parseAttrs(sm[1]);
      const op = sa["stop-opacity"] !== undefined ? Number(sa["stop-opacity"]) : 1;
      const col = parseColorRgba(sa["stop-color"] || "#ffffff", op);
      stops.push(col);
    }
    if (!gAttrs.id || stops.length === 0) continue;
    const c0 = stops[0];
    const c1 = stops[stops.length - 1];
    if (kind === "lineargradient") {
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

  // Strip <defs>...</defs> before scanning drawable tags
  const body = clean.replace(/<defs\b[^>]*>[\s\S]*?<\/defs>/gi, "");

  // 2. Tokenize tags in document order with `<g>` context stack
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*?)(\/?)>/g;
  const stack = [{}];
  const layers = [];
  let seq = 0;
  let tm;

  const parseTranslate = (trStr) => {
    if (!trStr) return [0, 0];
    const m = String(trStr).match(/translate\(\s*([-\d.]+)(?:[\s,]+([-\d.]+))?\s*\)/);
    if (!m) return [0, 0];
    return [Number(m[1] || 0), Number(m[2] || 0)];
  };

  while ((tm = tagRe.exec(body)) !== null) {
    const full = tm[0];
    const tag = tm[1].toLowerCase();
    const attrStr = tm[2] || "";
    const selfClosing = tm[3] === "/" || /\/>$/.test(full);
    const isClosing = full.startsWith("</");

    if (tag === "svg") continue;
    if (isClosing) {
      if (tag === "g" && stack.length > 1) stack.pop();
      continue;
    }

    const attrs = parseAttrs(attrStr);
    const parentCtx = stack[stack.length - 1];

    if (tag === "g") {
      const [gx, gy] = parseTranslate(attrs.transform);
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
        tx: (parentCtx.tx || 0) + gx,
        ty: (parentCtx.ty || 0) + gy,
      };
      if (!selfClosing) stack.push(nextCtx);
      continue;
    }

    let d = "";
    if (tag === "path") {
      d = attrs.d || "";
    } else if (tag === "circle") {
      const r = Number(attrs.r || 0);
      d = ellipseToBezierD(Number(attrs.cx || 0), Number(attrs.cy || 0), r, r);
    } else if (tag === "ellipse") {
      d = ellipseToBezierD(Number(attrs.cx || 0), Number(attrs.cy || 0), Number(attrs.rx || 0), Number(attrs.ry || 0));
    } else if (tag === "rect") {
      d = rectToBezierD(
        Number(attrs.x || 0),
        Number(attrs.y || 0),
        Number(attrs.width || 0),
        Number(attrs.height || 0),
        Number(attrs.rx || 0),
        Number(attrs.ry || attrs.rx || 0)
      );
    } else if (tag === "polygon") {
      d = pointsToPathD(attrs.points, true);
    } else if (tag === "polyline") {
      d = pointsToPathD(attrs.points, false);
    } else if (tag === "line") {
      d = `M ${r2(attrs.x1 || 0)},${r2(attrs.y1 || 0)} L ${r2(attrs.x2 || 0)},${r2(attrs.y2 || 0)}`;
    } else {
      continue;
    }
    if (!d) continue;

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
          // Open hand-drawn vector paths (brows, lashes, mouth curves, hair strands, branches)
          // automatically gain subtle organic brush tapering!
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

    const [lx, ly] = parseTranslate(attrs.transform);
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

    const deform = resolveDeformPreset(attrs["data-deform"] ?? parentCtx.deform);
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
        position: [r2((parentCtx.tx || 0) + lx), r2((parentCtx.ty || 0) + ly)],
        scale: [1, 1],
        rotation: 0,
        opacity: r2(op),
        z: r2(zVal),
      },
    });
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
      const rawSvgLayers = parseLayeredSvg(fs.readFileSync(svgPath, "utf8"), { idPrefix: meta.id });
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
