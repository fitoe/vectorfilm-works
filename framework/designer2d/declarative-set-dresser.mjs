/**
 * VF-Framework v7 — Universal Declarative Pure-Vector Multiplane Set-Dresser
 * (`framework/designer2d/declarative-set-dresser.mjs`)
 *
 * Allows Art-Director subagents (or `.vfs` / `set_dressing.json` configs) to compose unlimited
 * distinct, non-repetitive pure-vector stages (`25–40+` sub-locations per film!) declaratively from:
 *  1. `shell`: Architectural / environmental base (`palace_chamber`, `gothic_colonnade`, `royal_corridor`,
 *     `timber_cottage`, `attic_bedroom`, `stone_dungeon`, `crystal_cave`, `pine_forest`, `mountain_ridge`,
 *     `cottage_exterior`, `cathedral_banquet`, `castle_terrace`, `courtyard_garden`)
 *  2. `time_of_day`: Atmospheric sky/wall palette (`winter_day`, `dawn`, `day`, `dusk`, `night`, `moonlit`,
 *     `candlelit`, `emerald_alchemy`, `forge_fire`, `autumn`, `spring`)
 *  3. `focal_elements`: Modular pure-vector architectural landmarks (`ebony_window`, `royal_cradle`,
 *     `memorial_arch`, `pedestal_dais`, `throne_dais`, `stone_bridge`, `thorn_arch`, `seven_peaks`,
 *     `gem_veins`, `cottage_porch`, `cottage_window_ext`, `stone_hearth`, `seven_bowls_table`,
 *     `seven_beds_row`, `cauldron_hearth`, `banquet_table`)
 *  4. `props`: Arbitrary array of authentic `@iconify-json/fluent-emoji-flat` / `noto` designer vector
 *     set-dressing items (`{ icon, x, y_off, size, plane, flip_x, rot, count, spacing }`)
 *  5. `foreground`: Multiplane depth-framing side silhouettes (`pines`, `pillars`, `curtains`,
 *     `stalactites`, `thorn_boughs`, `rose_pillars`, `none`)
 *
 * 100% Content-Agnostic & 100% Pure Cubic-Bézier (`M/L/C/Z`).
 */
import {
  extractSvgFragmentToShapes,
  getDesignerIconSvg,
} from "./designer-svg-extractor.mjs";

const KAPPA = 0.55228475;
const r2 = (n) => Number(Number(n).toFixed(2));

function rectD(x, y, w, h, rx = 0) {
  if (!(rx > 0)) {
    return `M ${r2(x)},${r2(y)} L ${r2(x + w)},${r2(y)} L ${r2(x + w)},${r2(y + h)} L ${r2(x)},${r2(y + h)} Z`;
  }
  const r = Math.min(rx, w * 0.5, h * 0.5);
  const k = r2(r * KAPPA);
  return (
    `M ${r2(x + r)},${r2(y)} L ${r2(x + w - r)},${r2(y)} ` +
    `C ${r2(x + w - r + k)},${r2(y)} ${r2(x + w)},${r2(y + r - k)} ${r2(x + w)},${r2(y + r)} ` +
    `L ${r2(x + w)},${r2(y + h - r)} ` +
    `C ${r2(x + w)},${r2(y + h - r + k)} ${r2(x + w - r + k)},${r2(y + h)} ${r2(x + w - r)},${r2(y + h)} ` +
    `L ${r2(x + r)},${r2(y + h)} ` +
    `C ${r2(x + r - k)},${r2(y + h)} ${r2(x)},${r2(y + h - r + k)} ${r2(x)},${r2(y + h - r)} ` +
    `L ${r2(x)},${r2(y + r)} ` +
    `C ${r2(x)},${r2(y + r - k)} ${r2(x + r - k)},${r2(y)} ${r2(x + r)},${r2(y)} Z`
  );
}

function ellipseD(cx, cy, rx, ry) {
  const kx = r2(rx * KAPPA), ky = r2(ry * KAPPA);
  return (
    `M ${r2(cx)},${r2(cy - ry)} ` +
    `C ${r2(cx + kx)},${r2(cy - ry)} ${r2(cx + rx)},${r2(cy - ky)} ${r2(cx + rx)},${r2(cy)} ` +
    `C ${r2(cx + rx)},${r2(cy + ky)} ${r2(cx + kx)},${r2(cy + ry)} ${r2(cx)},${r2(cy + ry)} ` +
    `C ${r2(cx - kx)},${r2(cy + ry)} ${r2(cx - rx)},${r2(cy + ky)} ${r2(cx - rx)},${r2(cy)} ` +
    `C ${r2(cx - rx)},${r2(cy - ky)} ${r2(cx - kx)},${r2(cy - ry)} ${r2(cx)},${r2(cy - ry)} Z`
  );
}

function gothicArchD(cx, botY, halfW, totalH) {
  const topY = botY - totalH;
  const springY = botY - totalH * 0.54;
  return (
    `M ${r2(cx - halfW)},${r2(botY)} L ${r2(cx - halfW)},${r2(springY)} ` +
    `C ${r2(cx - halfW)},${r2(topY + totalH * 0.16)} ${r2(cx - halfW * 0.36)},${r2(topY)} ${r2(cx)},${r2(topY)} ` +
    `C ${r2(cx + halfW * 0.36)},${r2(topY)} ${r2(cx + halfW)},${r2(topY + totalH * 0.16)} ${r2(cx + halfW)},${r2(springY)} ` +
    `L ${r2(cx + halfW)},${r2(botY)} Z`
  );
}

function makeSolid(id, d, color, { z = 1, parallax = undefined, strokeColor = undefined, strokeW = 1.8, opacity = 1, clipMaskD = undefined } = {}) {
  return {
    id,
    ...(parallax !== undefined ? { parallax } : {}),
    ...(clipMaskD ? { clip_mask_d: clipMaskD } : {}),
    vector_shape: {
      d,
      ...(color ? { fill: { kind: "solid", color } } : {}),
      ...(strokeColor ? { stroke: { color: strokeColor, width: strokeW } } : {}),
    },
    transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity, z },
  };
}

function makeGrad(id, d, y0, y1, colorStart, colorEnd, { z = 1, parallax = undefined, strokeColor = undefined, strokeW = 1.8, opacity = 1, clipMaskD = undefined } = {}) {
  return {
    id,
    ...(parallax !== undefined ? { parallax } : {}),
    ...(clipMaskD ? { clip_mask_d: clipMaskD } : {}),
    vector_shape: {
      d,
      fill: {
        kind: "linear_gradient",
        start: [0, r2(y0)],
        end: [0, r2(y1)],
        color_start: colorStart,
        color_end: colorEnd,
      },
      ...(strokeColor ? { stroke: { color: strokeColor, width: strokeW } } : {}),
    },
    transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity, z },
  };
}

function harmonizeStageColorRgba(rgba, tod = "day") {
  if (!Array.isArray(rgba) || rgba.length < 3) return rgba;
  const [r, g, b, a = 255] = rgba;
  // Desaturate / harmonize garish neon greens (`#00C853` `[0, 200, 83]`) into rich storybook pine/alpine sage!
  if (g >= 180 && g > r * 1.45 && g > b * 1.35) {
    if (tod === "night" || tod === "moonlit" || tod === "winter_day") {
      return [Math.round(r * 0.35 + 38), Math.round(g * 0.42 + 24), Math.round(b * 0.45 + 52), a];
    }
    return [Math.round(r * 0.4 + 62), Math.round(g * 0.56 + 28), Math.round(b * 0.45 + 38), a];
  }
  return rgba;
}

function harmonizeShapeFill(fill, tod = "day") {
  if (!fill) return fill;
  if (fill.kind === "solid" && Array.isArray(fill.color)) {
    return { ...fill, color: harmonizeStageColorRgba(fill.color, tod) };
  }
  if (fill.kind === "linear_gradient") {
    return {
      ...fill,
      ...(fill.color_start ? { color_start: harmonizeStageColorRgba(fill.color_start, tod) } : {}),
      ...(fill.color_end ? { color_end: harmonizeStageColorRgba(fill.color_end, tod) } : {}),
    };
  }
  if (fill.kind === "radial_gradient") {
    return {
      ...fill,
      ...(fill.color_inner ? { color_inner: harmonizeStageColorRgba(fill.color_inner, tod) } : {}),
      ...(fill.color_outer ? { color_outer: harmonizeStageColorRgba(fill.color_outer, tod) } : {}),
    };
  }
  return fill;
}

function pushStorybookAlpinePeak(targetLayers, idPrefix, cx, botY, width, height, { z = 2.4, parallax = 0.86, tod = "day", clipMaskD = undefined } = {}) {
  const halfW = r2(width * 0.5);
  const topY = r2(botY - height);
  const ridgeX = r2(cx + width * 0.04);
  const isDark = tod === "night" || tod === "moonlit";
  const isWinter = tod === "winter_day";
  const leftRock = isDark ? [34, 46, 74, 255] : isWinter ? [84, 108, 146, 255] : [78, 96, 126, 255];
  const rightRock = isDark ? [52, 68, 104, 255] : isWinter ? [118, 146, 188, 255] : [108, 128, 162, 255];
  const snowLeft = isDark ? [184, 206, 236, 255] : [232, 242, 252, 255];
  const snowRight = isDark ? [214, 230, 250, 255] : [248, 252, 255, 255];

  const snowY = r2(topY + height * 0.36);
  const leftFlankD = `M ${r2(cx - halfW)},${r2(botY)} L ${r2(cx)},${topY} L ${ridgeX},${r2(botY)} Z`;
  const rightFlankD = `M ${r2(cx)},${topY} L ${r2(cx + halfW)},${r2(botY)} L ${ridgeX},${r2(botY)} Z`;
  const snowLeftD =
    `M ${r2(cx)},${topY} L ${r2(cx - halfW * 0.38)},${snowY} ` +
    `L ${r2(cx - halfW * 0.22)},${r2(snowY - height * 0.06)} ` +
    `L ${r2(cx - halfW * 0.08)},${r2(snowY + height * 0.04)} ` +
    `L ${r2(cx + width * 0.015)},${r2(snowY - height * 0.03)} Z`;
  const snowRightD =
    `M ${r2(cx)},${topY} L ${r2(cx + width * 0.015)},${r2(snowY - height * 0.03)} ` +
    `L ${r2(cx + halfW * 0.16)},${r2(snowY + height * 0.05)} ` +
    `L ${r2(cx + halfW * 0.28)},${r2(snowY - height * 0.05)} ` +
    `L ${r2(cx + halfW * 0.40)},${snowY} Z`;

  targetLayers.push(
    makeSolid(`${idPrefix}_rl`, leftFlankD, leftRock, { z, parallax, clipMaskD }),
    makeSolid(`${idPrefix}_rr`, rightFlankD, rightRock, { z: r2(z + 0.002), parallax, clipMaskD }),
    makeSolid(`${idPrefix}_sl`, snowLeftD, snowLeft, { z: r2(z + 0.004), parallax, clipMaskD }),
    makeSolid(`${idPrefix}_sr`, snowRightD, snowRight, { z: r2(z + 0.006), parallax, clipMaskD })
  );
}

function stampIcon(targetLayers, idPrefix, iconId, cx, botY, size, { z = 5, parallax = undefined, tintOverride = null, opacity = 1, rotDeg = 0, flipX = false, clipMaskD = undefined, tod = "day" } = {}) {
  const iconData = getDesignerIconSvg(iconId, "fluent") || getDesignerIconSvg("sparkles", "fluent");
  if (!iconData) return;
  const sc = size / Math.max(iconData.width, iconData.height);
  const rad = (rotDeg * Math.PI) / 180;
  const c = Math.cos(rad), s = Math.sin(rad);
  const sx = (flipX ? -1 : 1) * sc;
  const sy = sc;
  const ox = -iconData.width * 0.5;
  const oy = -iconData.height;
  const mat = [
    sx * c,
    sx * s,
    -sy * s,
    sy * c,
    cx + ox * sx * c - oy * sy * s,
    botY + ox * sx * s + oy * sy * c,
  ];
  const shapes = extractSvgFragmentToShapes(iconData.svg, {
    worldMat: mat,
    coloredLineart: false,
    defaultStrokeWidth: 1.2,
    tintOverride,
  });
  shapes.forEach((sh, idx) => {
    targetLayers.push({
      id: `${idPrefix}_${idx}`,
      ...(parallax !== undefined ? { parallax } : {}),
      ...(clipMaskD || sh.clip_mask_d ? { clip_mask_d: clipMaskD || sh.clip_mask_d } : {}),
      vector_shape: {
        d: sh.d,
        ...(sh.fill ? { fill: harmonizeShapeFill(sh.fill, tod) } : {}),
        ...(sh.stroke ? { stroke: sh.stroke } : {}),
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity, z: r2(z + idx * 0.002) },
    });
  });
}

const TIME_PALETTES = {
  winter_day: {
    skyTop: [36, 56, 94, 255], skyBot: [152, 186, 224, 255],
    wallTop: [46, 52, 74, 255], wallBot: [30, 34, 52, 255],
    floorTop: [52, 38, 34, 255], floorBot: [28, 20, 20, 255],
    groundTop: [224, 236, 248, 255], groundBot: [162, 184, 212, 255],
    celestial: "snowflake",
  },
  dawn: {
    skyTop: [72, 92, 166, 255], skyBot: [255, 196, 118, 255],
    wallTop: [128, 96, 88, 255], wallBot: [86, 62, 58, 255],
    floorTop: [236, 222, 204, 255], floorBot: [188, 166, 138, 255],
    groundTop: [118, 152, 94, 255], groundBot: [68, 98, 56, 255],
    celestial: "sun",
  },
  day: {
    skyTop: [98, 158, 216, 255], skyBot: [212, 236, 218, 255],
    wallTop: [118, 86, 58, 255], wallBot: [84, 58, 38, 255],
    floorTop: [122, 82, 48, 255], floorBot: [76, 48, 28, 255],
    groundTop: [96, 152, 78, 255], groundBot: [56, 98, 48, 255],
    celestial: "sun",
  },
  spring: {
    skyTop: [112, 178, 228, 255], skyBot: [232, 246, 224, 255],
    wallTop: [124, 96, 68, 255], wallBot: [92, 68, 48, 255],
    floorTop: [128, 88, 54, 255], floorBot: [82, 54, 34, 255],
    groundTop: [106, 168, 88, 255], groundBot: [62, 112, 54, 255],
    celestial: "sun",
  },
  autumn: {
    skyTop: [88, 96, 142, 255], skyBot: [236, 164, 96, 255],
    wallTop: [108, 74, 48, 255], wallBot: [76, 50, 32, 255],
    floorTop: [112, 72, 42, 255], floorBot: [68, 42, 24, 255],
    groundTop: [148, 112, 58, 255], groundBot: [88, 62, 34, 255],
    celestial: "fallen-leaf",
  },
  dusk: {
    skyTop: [38, 34, 82, 255], skyBot: [214, 118, 92, 255],
    wallTop: [64, 48, 68, 255], wallBot: [40, 30, 46, 255],
    floorTop: [68, 46, 44, 255], floorBot: [36, 24, 26, 255],
    groundTop: [64, 78, 66, 255], groundBot: [32, 42, 38, 255],
    celestial: "crescent-moon",
  },
  night: {
    skyTop: [12, 18, 38, 255], skyBot: [32, 52, 78, 255],
    wallTop: [24, 20, 46, 255], wallBot: [38, 30, 66, 255],
    floorTop: [36, 30, 58, 255], floorBot: [18, 14, 32, 255],
    groundTop: [36, 48, 60, 255], groundBot: [18, 24, 34, 255],
    celestial: "crescent-moon",
  },
  moonlit: {
    skyTop: [12, 20, 46, 255], skyBot: [38, 66, 106, 255],
    wallTop: [28, 34, 62, 255], wallBot: [18, 24, 44, 255],
    floorTop: [42, 48, 72, 255], floorBot: [22, 26, 42, 255],
    groundTop: [36, 62, 74, 255], groundBot: [18, 30, 40, 255],
    celestial: "full-moon",
  },
  candlelit: {
    skyTop: [24, 32, 58, 255], skyBot: [48, 66, 98, 255],
    wallTop: [104, 72, 46, 255], wallBot: [74, 48, 32, 255],
    floorTop: [112, 74, 44, 255], floorBot: [66, 42, 26, 255],
    groundTop: [88, 62, 40, 255], groundBot: [52, 34, 22, 255],
    celestial: null,
  },
  emerald_alchemy: {
    skyTop: [12, 22, 22, 255], skyBot: [24, 44, 38, 255],
    wallTop: [16, 26, 28, 255], wallBot: [28, 44, 40, 255],
    floorTop: [32, 46, 44, 255], floorBot: [14, 22, 22, 255],
    groundTop: [28, 44, 40, 255], groundBot: [14, 22, 20, 255],
    celestial: null,
  },
  forge_fire: {
    skyTop: [32, 14, 16, 255], skyBot: [92, 34, 22, 255],
    wallTop: [58, 26, 24, 255], wallBot: [36, 18, 18, 255],
    floorTop: [62, 36, 32, 255], floorBot: [32, 18, 18, 255],
    groundTop: [58, 34, 30, 255], groundBot: [28, 16, 16, 255],
    celestial: null,
  },
};

/**
 * Renders a declarative `setSpec` into multiplane pure-vector `Layer[]`.
 */
export function buildDeclarativeSetDressedStageLayers({
  stageId,
  setSpec,
  stageLayout = null,
  narrativeText = "",
  W = 1280,
  H = 720,
  groundY = 580,
}) {
  const spec = setSpec || {};
  const shell = String(spec.shell || "pine_forest").toLowerCase();
  const tod = String(spec.time_of_day || "day").toLowerCase();
  const pal = TIME_PALETTES[tod] || TIME_PALETTES.day;
  const focals = Array.isArray(spec.focal_elements)
    ? spec.focal_elements
    : spec.focal_architecture
      ? [spec.focal_architecture]
      : [];
  const focalSet = new Set(focals.map((f) => String(f).toLowerCase()));
  const layers = [];
  const pad = 220;
  const floorTop = r2(groundY - 26);
  const cx = W * 0.5;

  const isIndoor = [
    "palace_chamber",
    "gothic_colonnade",
    "royal_corridor",
    "timber_cottage",
    "attic_bedroom",
    "stone_dungeon",
    "crystal_cave",
    "cathedral_banquet",
  ].includes(shell);

  // =========================================================================
  // PLANE 1: SKY OR CHAMBER WALLS (`z = 1.0 .. 2.6`, `parallax = 0.80 .. 0.94`)
  // =========================================================================
  if (isIndoor) {
    layers.push(
      makeGrad(`${stageId}_wall`, rectD(-pad, -pad, W + pad * 2, floorTop + pad), 0, floorTop, pal.wallTop, pal.wallBot, {
        z: 1.0,
        parallax: 0.86,
      })
    );

    if (shell === "palace_chamber" || shell === "royal_corridor") {
      layers.push(
        makeSolid(`${stageId}_wainscot`, rectD(-pad, floorTop - 86, W + pad * 2, 88), [36, 28, 36, 255], {
          z: 1.6,
          parallax: 0.94,
          strokeColor: [74, 58, 68, 255],
          strokeW: 2.0,
        }),
        makeSolid(`${stageId}_pilaster_l`, rectD(95, -50, 56, floorTop + 52), [58, 62, 86, 255], { z: 1.8, parallax: 0.94 }),
        makeSolid(`${stageId}_pilaster_r`, rectD(W - 151, -50, 56, floorTop + 52), [58, 62, 86, 255], { z: 1.8, parallax: 0.94 })
      );
      if (shell === "royal_corridor") {
        for (let i = 0; i < 3; i++) {
          const ax = r2(W * (0.24 + i * 0.26));
          layers.push(
            makeGrad(`${stageId}_carch_${i}`, gothicArchD(ax, floorTop - 84, 92, 310), 110, floorTop - 84, pal.skyTop, pal.skyBot, {
              z: 1.9,
              parallax: 0.92,
              strokeColor: [188, 152, 74, 225],
              strokeW: 2.4,
            })
          );
        }
      } else {
        layers.push(
          makeGrad(`${stageId}_tapestry`, gothicArchD(290, floorTop - 92, 86, 280), 130, floorTop - 92, [124, 28, 48, 255], [76, 18, 32, 255], {
            z: 1.9,
            parallax: 0.94,
            strokeColor: [204, 162, 78, 235],
            strokeW: 2.4,
          })
        );
      }
    } else if (shell === "gothic_colonnade" || shell === "cathedral_banquet") {
      const isBanquet = shell === "cathedral_banquet";
      const archStroke = isBanquet ? [218, 178, 86, 235] : [92, 74, 142, 220];
      const archFill = isBanquet ? [146, 54, 68, 160] : [26, 20, 50, 255];
      [0.22, 0.5, 0.78].forEach((fx, idx) => {
        layers.push(
          makeSolid(`${stageId}_garch_${idx}`, gothicArchD(W * fx, floorTop, 138, 455), archFill, {
            z: 1.6,
            parallax: 0.88,
            strokeColor: archStroke,
            strokeW: 2.4,
          })
        );
      });
      [85, W * 0.36, W * 0.64, W - 145].forEach((px, idx) => {
        layers.push(
          makeSolid(`${stageId}_gcol_${idx}`, rectD(px, -60, 58, floorTop + 62), isBanquet ? [226, 212, 192, 255] : [42, 34, 74, 255], {
            z: 2.1,
            parallax: 0.94,
          })
        );
      });
    } else if (shell === "timber_cottage" || shell === "attic_bedroom") {
      layers.push(
        makeSolid(`${stageId}_beam_top`, rectD(-pad, 48, W + pad * 2, 28), [54, 34, 22, 255], { z: 1.8, parallax: 0.94 })
      );
      if (shell === "attic_bedroom") {
        // Sloped gable rafters for cozy upstairs attic bedroom!
        layers.push(
          makeSolid(`${stageId}_rafter_l`, `M -80,210 L ${r2(cx)},36 L ${r2(cx)},68 L -80,242 Z`, [52, 32, 20, 255], { z: 1.9, parallax: 0.94 }),
          makeSolid(`${stageId}_rafter_r`, `M ${W + 80},210 L ${r2(cx)},36 L ${r2(cx)},68 L ${W + 80},242 Z`, [52, 32, 20, 255], { z: 1.9, parallax: 0.94 })
        );
      } else {
        [110, 560, 1085].forEach((px, i) => {
          layers.push(makeSolid(`${stageId}_tpost_${i}`, rectD(px, 48, 32, floorTop - 46), [54, 34, 22, 255], { z: 1.9, parallax: 0.94 }));
        });
      }
      // Cozy paned cottage window
      const wx = W > H ? 965 : W * 0.74;
      const wy = floorTop - 255;
      layers.push(
        makeSolid(`${stageId}_cwin_fr`, rectD(wx - 70, wy - 8, 140, 130, 8), [52, 32, 20, 255], { z: 2.1, parallax: 0.94 }),
        makeGrad(`${stageId}_cwin_gl`, rectD(wx - 58, wy + 4, 116, 106, 4), wy, wy + 110, pal.skyTop, pal.skyBot, { z: 2.2, parallax: 0.92 }),
        makeSolid(`${stageId}_cwin_cv`, rectD(wx - 4, wy + 4, 8, 106), [52, 32, 20, 255], { z: 2.3, parallax: 0.94 }),
        makeSolid(`${stageId}_cwin_ch`, rectD(wx - 58, wy + 54, 116, 8), [52, 32, 20, 255], { z: 2.3, parallax: 0.94 })
      );
    } else if (shell === "stone_dungeon") {
      [0.25, 0.75].forEach((fx, i) => {
        layers.push(
          makeSolid(`${stageId}_darch_${i}`, gothicArchD(W * fx, floorTop, 156, 420), [20, 32, 34, 255], {
            z: 1.7,
            parallax: 0.92,
            strokeColor: [52, 78, 74, 255],
            strokeW: 2.2,
          })
        );
      });
    } else if (shell === "crystal_cave") {
      // Subterranean rocky cavern walls + glowing crystal seams!
      layers.push(
        makeSolid(
          `${stageId}_cave_arch`,
          `M ${-pad},60 C ${r2(W * 0.2)},145 ${r2(W * 0.45)},85 ${r2(W * 0.65)},130 C ${r2(W * 0.85)},90 ${W + pad},140 ${W + pad},-120 L ${-pad},-120 Z`,
          [22, 26, 40, 255],
          { z: 1.8, parallax: 0.90 }
        ),
        makeSolid(
          `${stageId}_cave_rib`,
          `M ${-pad},${floorTop} L ${-pad},120 L 185,220 L 140,${floorTop} Z M ${W + pad},${floorTop} L ${W + pad},120 L ${W - 185},210 L ${W - 135},${floorTop} Z`,
          [30, 34, 52, 255],
          { z: 2.0, parallax: 0.94 }
        )
      );
    }

    // Indoor Grounded Floor (`z = 7.1`, `parallax = 1.0`)
    layers.push(
      makeGrad(`${stageId}_floor`, rectD(-pad, floorTop, W + pad * 2, H - floorTop + pad), floorTop, H + 80, pal.floorTop, pal.floorBot, {
        z: 7.1,
        parallax: 1.0,
        strokeColor: [96, 76, 62, 200],
        strokeW: 1.8,
      })
    );
  } else {
    // OUTDOOR SKY + CELESTIAL + DISTANT RIDGES (`z = 1.0 .. 2.8`, widened Disney Multiplane parallax `0.72 .. 0.89`)
    layers.push(
      makeGrad(`${stageId}_sky`, rectD(-pad, -pad, W + pad * 2, floorTop + pad), 0, floorTop, pal.skyTop, pal.skyBot, {
        z: 1.0,
        parallax: 0.72,
      })
    );
    if (tod === "moonlit" || tod === "night") {
      const mCx = shell === "pine_forest" && focalSet.has("crystal_glade") ? cx : W * 0.78;
      layers.push(
        makeSolid(`${stageId}_moon_halo`, ellipseD(mCx, 152, 118, 118), [208, 232, 255, 42], { z: 1.25, parallax: 0.74 }),
        makeSolid(`${stageId}_moon_disc`, ellipseD(mCx, 152, 50, 50), [245, 250, 255, 245], { z: 1.35, parallax: 0.74 })
      );
    } else if (tod === "dawn" || tod === "dusk") {
      layers.push(
        makeSolid(`${stageId}_sun_halo`, ellipseD(cx, floorTop - 68, 230, 165), [255, 224, 152, 86], { z: 1.25, parallax: 0.74 }),
        makeSolid(`${stageId}_sun_disc`, ellipseD(cx, floorTop - 60, 76, 76), [255, 246, 208, 242], { z: 1.35, parallax: 0.74 })
      );
    }

    // Distant Rolling Hills or Mountain Ridges
    layers.push(
      makeSolid(
        `${stageId}_far_ridge`,
        `M ${-pad},${floorTop} L ${-pad},${r2(floorTop - 180)} C ${r2(W * 0.25)},${r2(floorTop - 275)} ${r2(W * 0.55)},${r2(floorTop - 175)} ${r2(W * 0.82)},${r2(floorTop - 285)} L ${W + pad},${r2(floorTop - 195)} L ${W + pad},${floorTop} Z`,
        tod === "night" || tod === "moonlit" ? [24, 38, 62, 235] : tod === "winter_day" ? [126, 156, 196, 240] : [82, 122, 102, 230],
        { z: 1.7, parallax: 0.79 }
      )
    );

    if (shell === "pine_forest") {
      const treeIcon = tod === "autumn" || tod === "spring" ? "deciduous-tree" : "evergreen-tree";
      [75, 235, 395, 580, 760, 945, 1135].forEach((tx, idx) => {
        if (focalSet.has("crystal_glade") && tx > 410 && tx < 870) return;
        stampIcon(layers, `${stageId}_ftree_${idx}`, treeIcon, tx, floorTop + 4, 235 + (idx % 3) * 28, {
          z: 2.6,
          parallax: 0.88,
          ...(tod === "night" || tod === "moonlit" ? { tintOverride: [24, 46, 58, 240] } : {}),
        });
      });
    } else if (shell === "mountain_ridge") {
      [130, 335, 540, 745, 955, 1145].forEach((mx, idx) => {
        const pw = 290 + (idx % 3) * 44;
        const ph = 225 + ((idx + 1) % 3) * 38;
        pushStorybookAlpinePeak(layers, `${stageId}_peak_${idx}`, mx, floorTop + 2, pw, ph, {
          z: 2.35 + (idx % 2) * 0.1,
          parallax: 0.86,
          tod,
        });
      });
      // Soft atmospheric alpine valley mist ribbon
      layers.push(
        makeSolid(`${stageId}_alpine_mist`, rectD(-pad, floorTop - 44, W + pad * 2, 46), [224, 236, 248, 36], {
          z: 2.55,
          parallax: 0.89,
        })
      );
    } else if (shell === "cottage_exterior") {
      [640, 815, 990, 1155].forEach((tx, idx) => {
        stampIcon(layers, `${stageId}_ctree_${idx}`, idx % 2 === 0 ? "evergreen-tree" : "deciduous-tree", tx, floorTop + 4, 235 + (idx % 2) * 28, {
          z: 2.6,
          parallax: 0.90,
        });
      });
    } else if (shell === "castle_terrace") {
      stampIcon(layers, `${stageId}_far_castle`, "castle", cx, floorTop - 98, 195, { z: 2.3, parallax: 0.86 });
      layers.push(
        makeSolid(`${stageId}_balustrade`, rectD(-pad, floorTop - 42, W + pad * 2, 16, 3), [242, 232, 216, 255], {
          z: 5.2,
          parallax: 0.98,
          strokeColor: [188, 164, 128, 255],
          strokeW: 1.8,
        }),
        makeSolid(`${stageId}_tpillar_l`, rectD(90, -50, 66, floorTop + 52), [236, 224, 206, 255], { z: 5.3, parallax: 0.98 }),
        makeSolid(`${stageId}_tpillar_r`, rectD(W - 156, -50, 66, floorTop + 52), [236, 224, 206, 255], { z: 5.3, parallax: 0.98 })
      );
    } else if (shell === "courtyard_garden") {
      stampIcon(layers, `${stageId}_cy_castle`, "castle", W * 0.78, floorTop - 20, 250, { z: 2.4, parallax: 0.88 });
      [140, 320, 1080].forEach((tx, idx) => {
        stampIcon(layers, `${stageId}_cytree_${idx}`, tod === "winter_day" ? "evergreen-tree" : "deciduous-tree", tx, floorTop + 4, 230, {
          z: 2.7,
          parallax: 0.90,
        });
      });
    }

    // Outdoor Ground Plane (`z = 7.1`, `parallax = 1.0`)
    const gTop = shell === "castle_terrace" ? pal.floorTop : pal.groundTop;
    const gBot = shell === "castle_terrace" ? pal.floorBot : pal.groundBot;
    layers.push(
      makeGrad(`${stageId}_ground`, rectD(-pad, floorTop, W + pad * 2, H - floorTop + pad), floorTop, H + 80, gTop, gBot, {
        z: 7.1,
        parallax: 1.0,
      })
    );
  }

  // =========================================================================
  // PLANE 2: MODULAR FOCAL ARCHITECTURAL LANDMARKS (`z = 3.0 .. 7.5`)
  // =========================================================================
  if (focalSet.has("ebony_window")) {
    const winCx = W > H ? 845 : W * 0.62;
    const winBot = floorTop - 68;
    const winHalfW = W > H ? 175 : 132;
    const winH = 368;
    const glassD = gothicArchD(winCx, winBot, winHalfW, winH);
    layers.push(
      makeSolid(`${stageId}_eb_out`, gothicArchD(winCx, winBot + 14, winHalfW + 22, winH + 26), [18, 16, 22, 255], {
        z: 3.0,
        parallax: 0.94,
        strokeColor: [58, 54, 68, 255],
        strokeW: 2.6,
      }),
      makeGrad(`${stageId}_eb_sky`, glassD, winBot - winH, winBot, [24, 42, 78, 255], [148, 184, 224, 255], { z: 3.1, parallax: 0.88 })
    );
    pushStorybookAlpinePeak(layers, `${stageId}_eb_m1`, winCx - 58, winBot + 8, 225, 195, { z: 3.2, parallax: 0.88, tod: "winter_day", clipMaskD: glassD });
    pushStorybookAlpinePeak(layers, `${stageId}_eb_m2`, winCx + 72, winBot + 10, 198, 168, { z: 3.3, parallax: 0.88, tod: "winter_day", clipMaskD: glassD });
    layers.push(
      makeSolid(`${stageId}_eb_mv`, rectD(winCx - 6, winBot - winH + 8, 12, winH - 6), [18, 16, 22, 255], { z: 3.6, parallax: 0.94, clipMaskD: glassD }),
      makeSolid(`${stageId}_eb_mh`, rectD(winCx - winHalfW, winBot - winH * 0.46, winHalfW * 2, 11), [18, 16, 22, 255], { z: 3.62, parallax: 0.94, clipMaskD: glassD }),
      makeSolid(`${stageId}_eb_sill`, rectD(winCx - winHalfW - 32, winBot + 12, (winHalfW + 32) * 2, 20, 4), [20, 16, 22, 255], { z: 3.7, parallax: 0.94 }),
      makeSolid(`${stageId}_eb_rug`, ellipseD(445, groundY + 8, 230, 32), [128, 28, 44, 245], { z: 7.3, parallax: 1.0, strokeColor: [212, 172, 82, 235], strokeW: 2.2 })
    );
  }

  if (focalSet.has("royal_cradle")) {
    const crX = W > H ? 650 : cx;
    layers.push(
      makeSolid(`${stageId}_cradle_drape`, `M ${r2(crX)},125 L ${r2(crX - 115)},${floorTop - 35} L ${r2(crX + 115)},${floorTop - 35} Z`, [246, 238, 226, 78], { z: 4.5, parallax: 0.98 }),
      makeSolid(`${stageId}_cradle_rocker`, ellipseD(crX, floorTop + 4, 68, 14), [168, 124, 52, 255], { z: 6.2, parallax: 0.99 }),
      // Cozy swaddled infant princess sleeping inside the carved golden cradle
      makeSolid(`${stageId}_cradle_swaddle`, ellipseD(crX + 6, floorTop - 58, 34, 15), [248, 244, 238, 255], { z: 6.24, parallax: 0.99, strokeColor: [216, 178, 92, 255], strokeW: 1.6 }),
      makeSolid(`${stageId}_cradle_bhead`, ellipseD(crX - 20, floorTop - 64, 14, 13), [251, 224, 206, 255], { z: 6.26, parallax: 0.99, strokeColor: [142, 102, 86, 255], strokeW: 1.5 }),
      makeSolid(`${stageId}_cradle_bhair`, `M ${r2(crX - 33)},${r2(floorTop - 66)} C ${r2(crX - 32)},${r2(floorTop - 80)} ${r2(crX - 8)},${r2(floorTop - 80)} ${r2(crX - 7)},${r2(floorTop - 66)} C ${r2(crX - 15)},${r2(floorTop - 72)} ${r2(crX - 25)},${r2(floorTop - 72)} ${r2(crX - 33)},${r2(floorTop - 66)} Z`, [34, 26, 30, 255], { z: 6.28, parallax: 0.99 }),
      makeSolid(`${stageId}_cradle_tub`, rectD(crX - 58, floorTop - 56, 116, 56, 18), [122, 76, 42, 255], {
        z: 6.3,
        parallax: 0.99,
        strokeColor: [224, 182, 84, 255],
        strokeW: 2.6,
      }),
      makeSolid(`${stageId}_cradle_quilt`, rectD(crX - 50, floorTop - 60, 100, 16, 8), [184, 38, 62, 255], { z: 6.4, parallax: 0.99 })
    );
  }

  if (focalSet.has("memorial_arch")) {
    layers.push(
      makeSolid(`${stageId}_mem_plinth`, rectD(cx - 135, floorTop - 56, 270, 62, 6), [96, 106, 124, 255], {
        z: 5.2,
        parallax: 0.98,
        strokeColor: [168, 182, 204, 240],
        strokeW: 2.2,
      }),
      makeSolid(`${stageId}_mem_stele`, gothicArchD(cx, floorTop - 54, 72, 165), [122, 134, 154, 255], {
        z: 5.3,
        parallax: 0.98,
        strokeColor: [212, 224, 240, 240],
        strokeW: 2.2,
      })
    );
    stampIcon(layers, `${stageId}_mem_rose1`, "rose", cx - 45, floorTop - 52, 40, { z: 5.5, parallax: 0.98 });
    stampIcon(layers, `${stageId}_mem_rose2`, "rose", cx + 45, floorTop - 52, 40, { z: 5.5, parallax: 0.98, flipX: true });
  }

  if (focalSet.has("pedestal_dais")) {
    const pedPos = stageLayout?.anchors?.pedestal_top?.pos || [W > H ? 840 : cx, W > H ? 396 : 582];
    const px = pedPos[0];
    const py = pedPos[1];
    const daisH = Math.max(48, floorTop + 16 - py);
    layers.push(
      makeSolid(`${stageId}_runner`, `M ${r2(px - 180)},${floorTop} L ${r2(px + 180)},${floorTop} L ${r2(px + 310)},${H + 120} L -120,${H + 120} Z`, [98, 22, 48, 225], {
        z: 7.2,
        parallax: 1.0,
        strokeColor: [196, 156, 72, 215],
        strokeW: 2.0,
      }),
      makeGrad(`${stageId}_dais_pil`, rectD(px - 82, py, 164, daisH, 4), py, py + daisH, [52, 42, 84, 255], [28, 22, 48, 255], {
        z: 7.35,
        parallax: 1.0,
        strokeColor: [176, 138, 64, 235],
        strokeW: 2.2,
      }),
      makeSolid(`${stageId}_dais_s2`, rectD(px - 114, floorTop - 22, 228, 24, 3), [44, 36, 72, 255], { z: 7.4, parallax: 1.0 }),
      makeSolid(`${stageId}_dais_s1`, rectD(px - 144, floorTop, 288, 22, 3), [36, 28, 62, 255], { z: 7.45, parallax: 1.0 }),
      makeSolid(`${stageId}_dais_cap`, rectD(px - 96, py - 8, 192, 14, 4), [188, 146, 62, 255], { z: 7.5, parallax: 1.0 })
    );
    stampIcon(layers, `${stageId}_dcand_l`, "candle", px - 108, py + 2, 44, { z: 7.55, parallax: 1.0 });
    stampIcon(layers, `${stageId}_dcand_r`, "candle", px + 108, py + 2, 44, { z: 7.55, parallax: 1.0 });
  }

  if (focalSet.has("throne_dais")) {
    const tx = W > H ? 640 : cx;
    layers.push(
      makeSolid(`${stageId}_thr_carpet`, rectD(tx - 220, floorTop + 4, 440, H - floorTop + pad), [142, 26, 48, 235], {
        z: 7.2,
        parallax: 1.0,
        strokeColor: [218, 178, 84, 240],
        strokeW: 2.4,
      }),
      makeSolid(`${stageId}_thr_step`, rectD(tx - 150, floorTop - 24, 300, 28, 4), [68, 56, 88, 255], { z: 5.2, parallax: 0.98 }),
      makeSolid(`${stageId}_thr_back`, gothicArchD(tx, floorTop - 24, 62, 195), [118, 24, 46, 255], {
        z: 5.3,
        parallax: 0.98,
        strokeColor: [224, 184, 86, 255],
        strokeW: 3.0,
      })
    );
  }

  if (focalSet.has("stone_bridge")) {
    layers.push(
      makeSolid(`${stageId}_parapet`, rectD(-pad, floorTop - 34, W + pad * 2, 36, 3), [62, 70, 84, 255], {
        z: 6.8,
        parallax: 1.0,
        strokeColor: [34, 40, 52, 255],
        strokeW: 2.2,
      })
    );
  }

  if (focalSet.has("cottage_porch") || focalSet.has("cottage_window_ext")) {
    const cotR = W > H ? 465 : 300;
    layers.push(
      makeSolid(`${stageId}_cot_wall`, rectD(-80, floorTop - 295, cotR + 80, 300), [228, 208, 178, 255], {
        z: 4.0,
        parallax: 0.97,
        strokeColor: [84, 54, 34, 255],
        strokeW: 2.6,
      }),
      makeSolid(`${stageId}_cot_roof`, `M -110,${r2(floorTop - 280)} L ${r2(cotR * 0.45)},${r2(floorTop - 435)} L ${r2(cotR + 52)},${r2(floorTop - 280)} Z`, [136, 62, 44, 255], {
        z: 4.2,
        parallax: 0.97,
        strokeColor: [74, 34, 24, 255],
        strokeW: 2.6,
      }),
      makeSolid(`${stageId}_cot_path`, `M ${r2(W > H ? 275 : 150)},${floorTop} L ${r2(W + 120)},${r2(floorTop + 28)} L ${r2(W + 120)},${r2(floorTop + 96)} L ${r2(W > H ? 235 : 120)},${r2(floorTop + 56)} Z`, [178, 148, 108, 245], {
        z: 7.25,
        parallax: 1.0,
      })
    );
    if (focalSet.has("cottage_window_ext")) {
      const wx = W > H ? 305 : 180;
      const wy = floorTop - 195;
      layers.push(
        makeSolid(`${stageId}_ext_win`, rectD(wx - 68, wy, 136, 118, 6), [255, 214, 128, 235], {
          z: 4.35,
          parallax: 0.97,
          strokeColor: [74, 44, 26, 255],
          strokeW: 5.0,
        })
      );
    } else {
      layers.push(
        makeSolid(`${stageId}_cot_door`, gothicArchD(W > H ? 315 : 185, floorTop + 4, 58, 188), [104, 66, 38, 255], {
          z: 4.35,
          parallax: 0.97,
          strokeColor: [58, 36, 20, 255],
          strokeW: 2.4,
        })
      );
    }
  }

  if (focalSet.has("stone_hearth")) {
    const hx = W > H ? 295 : W * 0.28;
    layers.push(
      makeSolid(`${stageId}_chimney`, rectD(hx - 114, 48, 228, floorTop - 46, 6), [94, 88, 86, 255], {
        z: 3.0,
        parallax: 0.96,
        strokeColor: [58, 52, 50, 255],
        strokeW: 2.2,
      }),
      makeSolid(`${stageId}_mantel`, rectD(hx - 130, floorTop - 166, 260, 22, 4), [58, 36, 22, 255], { z: 3.2, parallax: 0.96 }),
      makeSolid(`${stageId}_firebox`, gothicArchD(hx, floorTop + 2, 74, 130), [24, 16, 16, 255], { z: 3.3, parallax: 0.96 }),
      makeSolid(`${stageId}_hglow`, ellipseD(hx, floorTop - 32, 92, 52), [255, 148, 46, 56], { z: 3.35, parallax: 0.96 })
    );
    stampIcon(layers, `${stageId}_hlogs`, "wood", hx, floorTop + 2, 66, { z: 3.45, parallax: 0.96 });
    stampIcon(layers, `${stageId}_hfire`, "fire", hx, floorTop - 6, 84, { z: 3.55, parallax: 0.96 });
  }

  if (focalSet.has("seven_bowls_table")) {
    const tblX = W > H ? 585 : W * 0.30;
    const tblW = W > H ? 390 : 265;
    const tblTop = floorTop - 68;
    layers.push(
      makeSolid(`${stageId}_tleg_l`, rectD(tblX + 26, tblTop + 14, 18, 56), [62, 38, 22, 255], { z: 5.2, parallax: 0.98 }),
      makeSolid(`${stageId}_tleg_r`, rectD(tblX + tblW - 44, tblTop + 14, 18, 56), [62, 38, 22, 255], { z: 5.2, parallax: 0.98 }),
      makeSolid(`${stageId}_ttop`, rectD(tblX, tblTop, tblW, 18, 4), [114, 74, 42, 255], {
        z: 5.4,
        parallax: 0.98,
        strokeColor: [62, 38, 22, 255],
        strokeW: 2.0,
      })
    );
    for (let b = 0; b < 7; b++) {
      const bx = r2(tblX + 26 + (b * (tblW - 52)) / 6);
      stampIcon(layers, `${stageId}_sbowl_${b + 1}`, "bowl-with-spoon", bx, tblTop + 3, 28, { z: 5.6, parallax: 0.98 });
    }
  }

  if (focalSet.has("seven_beds_row")) {
    // 7 distinct cozy little wooden beds lined up across the cottage attic bedroom!
    const startX = W > H ? 210 : 90;
    const spanW = W > H ? 860 : W - 180;
    for (let b = 0; b < 7; b++) {
      const bx = r2(startX + (b * spanW) / 6);
      stampIcon(layers, `${stageId}_sbed_${b + 1}`, "bed", bx, floorTop + 4, W > H ? 96 : 64, { z: 5.2 + b * 0.02, parallax: 0.98 });
    }
  }

  if (focalSet.has("gem_veins")) {
    // Sparkling colorful crystal clusters embedded in the mine cavern walls!
    const spots = [
      [195, floorTop - 160, 56, -18],
      [340, floorTop - 230, 48, 12],
      [510, floorTop - 185, 62, 6],
      [760, floorTop - 220, 54, -14],
      [940, floorTop - 150, 64, 18],
      [1110, floorTop - 205, 50, -8],
    ];
    spots.forEach(([gx, gy, sz, rot], idx) => {
      layers.push(makeSolid(`${stageId}_gglow_${idx}`, ellipseD(gx, gy - sz * 0.4, sz * 0.9, sz * 0.7), [96, 224, 255, 44], { z: 3.1, parallax: 0.94 }));
      stampIcon(layers, `${stageId}_gem_${idx}`, "gem-stone", gx, gy, sz, { z: 3.3, parallax: 0.94, rotDeg: rot });
    });
  }

  if (focalSet.has("cauldron_hearth")) {
    const cxCaul = W > H ? 855 : W * 0.72;
    layers.push(
      makeSolid(`${stageId}_shelf_1`, rectD(125, floorTop - 248, 224, 12, 3), [54, 38, 28, 255], { z: 3.0, parallax: 0.95 }),
      makeSolid(`${stageId}_shelf_2`, rectD(125, floorTop - 162, 224, 12, 3), [54, 38, 28, 255], { z: 3.0, parallax: 0.95 }),
      makeSolid(`${stageId}_cglow`, ellipseD(cxCaul, floorTop - 78, 124, 78), [64, 245, 162, 56], { z: 5.0, parallax: 0.98 }),
      makeSolid(`${stageId}_cbody`, ellipseD(cxCaul, floorTop - 48, 76, 54), [32, 36, 42, 255], { z: 5.3, parallax: 0.98, strokeColor: [16, 18, 22, 255], strokeW: 2.6 }),
      makeSolid(`${stageId}_crim`, ellipseD(cxCaul, floorTop - 92, 68, 16), [46, 52, 60, 255], { z: 5.4, parallax: 0.98 }),
      makeSolid(`${stageId}_cbrew`, ellipseD(cxCaul, floorTop - 92, 58, 11), [72, 248, 158, 245], { z: 5.5, parallax: 0.98 })
    );
    stampIcon(layers, `${stageId}_calem1`, "alembic", 175, floorTop - 248, 46, { z: 3.2, parallax: 0.95 });
    stampIcon(layers, `${stageId}_cbook1`, "closed-book", 240, floorTop - 248, 42, { z: 3.2, parallax: 0.95 });
    stampIcon(layers, `${stageId}_ccand1`, "candle", 305, floorTop - 248, 46, { z: 3.2, parallax: 0.95 });
    stampIcon(layers, `${stageId}_cfire`, "fire", cxCaul, floorTop + 4, 48, { z: 5.2, parallax: 0.98 });
  }

  if (focalSet.has("banquet_table")) {
    const tblW = W > H ? 580 : 420;
    const tblX = cx - tblW * 0.5;
    const tblTop = floorTop - 64;
    layers.push(
      makeSolid(`${stageId}_bq_cloth`, rectD(tblX, tblTop, tblW, 64, 6), [168, 32, 52, 255], {
        z: 5.3,
        parallax: 0.98,
        strokeColor: [228, 188, 86, 255],
        strokeW: 2.4,
      }),
      makeSolid(`${stageId}_bq_top`, rectD(tblX - 10, tblTop - 8, tblW + 20, 14, 4), [248, 242, 230, 255], { z: 5.4, parallax: 0.98 })
    );
    stampIcon(layers, `${stageId}_bq_cup1`, "clinking-glasses", cx - 140, tblTop - 6, 42, { z: 5.6, parallax: 0.98 });
    stampIcon(layers, `${stageId}_bq_cand`, "candle", cx, tblTop - 6, 48, { z: 5.6, parallax: 0.98 });
    stampIcon(layers, `${stageId}_bq_rose`, "bouquet", cx + 140, tblTop - 6, 44, { z: 5.6, parallax: 0.98 });
  }

  if (focalSet.has("crystal_glade")) {
    layers.push(
      makeSolid(`${stageId}_moon_beam`, `M ${r2(cx - 75)},152 L ${r2(cx + 75)},152 L ${r2(cx + 245)},${floorTop + 20} L ${r2(cx - 245)},${floorTop + 20} Z`, [196, 226, 255, 28], {
        z: 3.4,
        parallax: 0.92,
      }),
      makeSolid(`${stageId}_altar_pad`, ellipseD(cx, groundY + 6, 240, 28), [78, 92, 112, 235], {
        z: 7.25,
        parallax: 1.0,
        strokeColor: [142, 166, 194, 210],
        strokeW: 1.8,
      })
    );
  }

  // =========================================================================
  // PLANE 3: SLOT-ANCHORED DECLARATIVE SET-DRESSING PROPS (`spec.props[]`)
  // =========================================================================
  const stageSemantics = computeStageSemanticAnchors(spec, W, H, groundY, stageLayout);
  const surfaces = stageSemantics.surfaces;
  const wallOpenings = stageSemantics.wallOpenings || [];
  const TABLEWARE_RE = /^(bowl-with-spoon|bread|wine-glass|clinking-glasses|trophy|amphora|alembic|open-book|closed-book|scroll)$/i;

  const props = Array.isArray(spec.props) ? spec.props : [];
  props.forEach((p, idx) => {
    if (!p?.icon) return;
    let iconName = String(p.icon).trim().toLowerCase();
    // Replace anachronistic modern sports trophy with classical antique amphora/chalice!
    if (iconName === "trophy") iconName = "amphora";
    // Prevent stray glowing cyan diamonds on outdoor forest/glade floors (only allowed in crystal_cave)!
    if (iconName === "gem-stone" && shell !== "crystal_cave") iconName = "rock";

    const count = Math.max(1, Math.min(9, Number(p.count || 1)));
    const rawSpacing = Number(p.spacing || 0.08);
    const spacing = Math.abs(rawSpacing) > 1.0 ? rawSpacing / W : rawSpacing;
    const plane = String(p.plane || "mid").toLowerCase();
    const zBase = plane === "bg" ? 2.8 : plane === "ground" ? 7.35 : 5.7;
    const pxVal = plane === "bg" ? 0.88 : plane === "ground" ? 1.0 : 0.97;
    const baseFracX = typeof p.x === "number" ? (p.x <= 1.5 && p.x >= -0.5 ? p.x : p.x / W) : 0.5;
    const rawMount = String(p.mount || "").trim().toLowerCase();
    const mount =
      rawMount ||
      (TABLEWARE_RE.test(iconName) && surfaces.table
        ? "table"
        : TABLEWARE_RE.test(iconName) && surfaces.shelf
          ? "shelf"
          : TABLEWARE_RE.test(iconName) && surfaces.mantel
            ? "mantel"
            : "ground");

    // Enforce realistic physical furniture & tableware proportions!
    let size = Math.max(18, Math.min(320, Number(p.size || 52)));
    if (/^(wine-glass|clinking-glasses|bowl-with-spoon|bread)$/.test(iconName)) {
      size = Math.min(34, Math.max(22, size));
    } else if (iconName === "chair") {
      size = Math.max(96, Math.min(126, size));
    }

    for (let cIdx = 0; cIdx < count; cIdx++) {
      let fx = baseFracX + (cIdx - (count - 1) * 0.5) * spacing;
      let targetX = r2(fx * W);
      let targetBotY = r2(floorTop + 6 + Number(p.y_off || 0));
      let useZ = r2(zBase + idx * 0.03);

      if (mount === "table" && surfaces.table) {
        targetX = r2(Math.max(surfaces.table.xMin + 18, Math.min(surfaces.table.xMax - 18, targetX)));
        targetBotY = r2(surfaces.table.y + 3);
        useZ = r2(5.65 + idx * 0.02);
      } else if (mount === "mantel" && surfaces.mantel) {
        targetX = r2(Math.max(surfaces.mantel.xMin + 16, Math.min(surfaces.mantel.xMax - 16, targetX)));
        targetBotY = r2(surfaces.mantel.y + 2);
        useZ = r2(3.4 + idx * 0.02);
      } else if (mount === "shelf" && surfaces.shelf) {
        targetX = r2(Math.max(surfaces.shelf.xMin + 16, Math.min(surfaces.shelf.xMax - 16, targetX)));
        targetBotY = r2(surfaces.shelf.y + 2);
        useZ = r2(3.25 + idx * 0.02);
      } else if (mount === "sill" && surfaces.sill) {
        targetX = r2(Math.max(surfaces.sill.xMin + 16, Math.min(surfaces.sill.xMax - 16, targetX)));
        targetBotY = r2(surfaces.sill.y + 2);
        useZ = r2(3.75 + idx * 0.02);
      } else if (mount === "wall_sconce" && isIndoor) {
        // Snap wall sconces cleanly outside window panes, Gothic arches, and fireplace chimneys!
        for (const [ox0, ox1] of wallOpenings) {
          if (targetX >= ox0 - 20 && targetX <= ox1 + 20) {
            const mid = (ox0 + ox1) * 0.5;
            targetX = targetX < mid ? ox0 - 34 : ox1 + 34;
            if (targetX > W - 110) targetX = ox0 - 34 - cIdx * 64;
            if (targetX < 110) targetX = ox1 + 34 + cIdx * 64;
          }
        }
        targetX = r2(Math.max(110, Math.min(W - 110, targetX)));
        const sconceY = r2(floorTop - 178);
        targetBotY = sconceY;
        useZ = r2(3.15 + idx * 0.02);
        layers.push(
          makeSolid(`${stageId}_sconce_pl_${idx}_${cIdx}`, rectD(targetX - 8, sconceY - 4, 16, 22, 3), [52, 42, 38, 255], {
            z: r2(useZ - 0.03),
            parallax: 0.94,
            strokeColor: [188, 152, 74, 220],
            strokeW: 1.5,
          }),
          makeSolid(`${stageId}_sconce_dish_${idx}_${cIdx}`, rectD(targetX - 18, sconceY - 4, 36, 6, 2), [188, 152, 74, 245], {
            z: r2(useZ - 0.02),
            parallax: 0.94,
          })
        );
      }

      stampIcon(layers, `${stageId}_prp_${idx}_${cIdx}`, iconName, targetX, targetBotY, size, {
        z: useZ,
        parallax: pxVal,
        rotDeg: Number(p.rot || 0),
        flipX: Boolean(p.flip_x),
        tod,
      });
    }
  });

  // Automatic Narrative Visual-Noun Materializer (eliminates "有词无画" for canonical creatures!)
  const hasExplicitIcon = (ic) => props.some((p) => String(p?.icon || "").toLowerCase() === ic);
  if (!isIndoor && /野猪|\bboar\b/i.test(narrativeText) && !hasExplicitIcon("boar")) {
    stampIcon(layers, `${stageId}_nar_boar`, "boar", r2(W * 0.74), r2(floorTop + 8), 108, {
      z: 6.4,
      parallax: 0.99,
      flipX: true,
      tod,
    });
  }
  if ((focalSet.has("mourning_birds") || /猫头鹰|乌鸦|白鸽/.test(narrativeText)) && !hasExplicitIcon("owl")) {
    stampIcon(layers, `${stageId}_nar_owl`, "owl", r2(W * 0.17), r2(floorTop - 132), 48, { z: 5.8, parallax: 0.96, tod });
    stampIcon(layers, `${stageId}_nar_raven`, "black-bird", r2(W * 0.81), r2(floorTop - 124), 46, { z: 5.82, parallax: 0.96, flipX: true, tod });
    stampIcon(layers, `${stageId}_nar_dove`, "dove", r2(W * 0.62), r2(floorTop - 148), 46, { z: 5.84, parallax: 0.96, flipX: true, tod });
  }

  // =========================================================================
  // PLANE 4: FOREGROUND DEPTH-FRAMING SIDE SILHOUETTES (`z = 30.5, parallax = 1.30`)
  // =========================================================================
  const fg = String(spec.foreground || "none").toLowerCase();
  if (fg === "pines" || fg === "thorn_boughs" || fg === "foliage" || fg === "trees") {
    stampIcon(layers, `${stageId}_fg_l`, "evergreen-tree", -48, H + 58, 305, { z: 30.5, parallax: 1.30, tintOverride: [14, 22, 32, 230] });
    stampIcon(layers, `${stageId}_fg_r`, "evergreen-tree", W + 48, H + 58, 305, { z: 30.5, parallax: 1.30, tintOverride: [14, 22, 32, 230] });
  } else if (fg === "pillars") {
    layers.push(
      makeSolid(`${stageId}_fg_pil_l`, rectD(-60, -80, 96, H + 160), [18, 16, 28, 225], { z: 30.5, parallax: 1.30 }),
      makeSolid(`${stageId}_fg_pil_r`, rectD(W - 36, -80, 96, H + 160), [18, 16, 28, 225], { z: 30.5, parallax: 1.30 })
    );
  } else if (fg === "curtains") {
    layers.push(
      makeSolid(`${stageId}_fg_cur_l`, `M -70,-60 L 65,-60 C 42,${r2(H * 0.45)} 28,${r2(H * 0.75)} 54,${H + 80} L -70,${H + 80} Z`, [96, 18, 34, 225], { z: 30.5, parallax: 1.30 }),
      makeSolid(`${stageId}_fg_cur_r`, `M ${W + 70},-60 L ${W - 65},-60 C ${W - 42},${r2(H * 0.45)} ${W - 28},${r2(H * 0.75)} ${W - 54},${H + 80} L ${W + 70},${H + 80} Z`, [96, 18, 34, 225], { z: 30.5, parallax: 1.30 })
    );
  } else if (fg === "stalactites") {
    layers.push(
      makeSolid(`${stageId}_fg_stal`, `M -60,-60 L ${W + 60},-60 L ${W + 60},135 L ${W - 55},32 L ${W - 140},98 L ${W - 210},24 L 210,24 L 135,104 L 55,28 L -60,140 Z`, [14, 16, 26, 230], { z: 30.5, parallax: 1.30 })
    );
  }

  return layers;
}

/**
 * Computes exact physical support surfaces and semantic actor/camera anchor coordinates for a stage
 * so per-micro-scene Layout Agents know the exact spatial map of their dedicated 1:1 pure-vector Stage!
 */
export function computeStageSemanticAnchors(setSpec, W = 1280, H = 720, groundY = 580, stageLayout = null) {
  const spec = setSpec || {};
  const shell = String(spec.shell || "pine_forest").toLowerCase();
  const focals = Array.isArray(spec.focal_elements) ? spec.focal_elements.map((f) => String(f).toLowerCase()) : [];
  const focalSet = new Set(focals);
  const floorTop = r2(groundY - 26);
  const cx = W * 0.5;

  const isIndoor = [
    "palace_chamber",
    "gothic_colonnade",
    "royal_corridor",
    "timber_cottage",
    "attic_bedroom",
    "stone_dungeon",
    "crystal_cave",
    "cathedral_banquet",
  ].includes(shell);

  const surfaces = {
    ground: { xMin: 80, xMax: W - 80, y: floorTop + 4 },
  };
  const landmarks = [];
  const wallOpenings = [];

  if (shell === "timber_cottage" || shell === "attic_bedroom") {
    const wx = W > H ? 965 : W * 0.74;
    wallOpenings.push([wx - 78, wx + 78]);
  }
  if (shell === "royal_corridor") {
    for (let i = 0; i < 3; i++) {
      const ax = r2(W * (0.24 + i * 0.26));
      wallOpenings.push([ax - 98, ax + 98]);
    }
  }

  if (focalSet.has("ebony_window")) {
    const winCx = W > H ? 845 : W * 0.62;
    const winHalfW = W > H ? 175 : 132;
    surfaces.sill = { xMin: winCx - winHalfW, xMax: winCx + winHalfW, y: floorTop - 56 };
    wallOpenings.push([winCx - winHalfW - 32, winCx + winHalfW + 32]);
    landmarks.push(`ebony_window@slot_right(x=${r2(winCx)})`);
  }
  if (focalSet.has("royal_cradle")) {
    const crX = W > H ? 650 : cx;
    landmarks.push(`royal_cradle@center(x=${r2(crX)})`);
  }
  if (focalSet.has("pedestal_dais")) {
    const pedPos = stageLayout?.anchors?.pedestal_top?.pos || [W > H ? 840 : cx, W > H ? 396 : 582];
    landmarks.push(`magic_mirror_dais@pedestal_top(x=${r2(pedPos[0])},y=${r2(pedPos[1])})`);
  }
  if (focalSet.has("throne_dais")) {
    landmarks.push(`royal_throne@center(x=${r2(cx)})`);
  }
  if (focalSet.has("stone_hearth")) {
    const hx = W > H ? 295 : W * 0.28;
    surfaces.mantel = { xMin: hx - 120, xMax: hx + 120, y: floorTop - 166 };
    wallOpenings.push([hx - 128, hx + 128]);
    landmarks.push(`stone_hearth@slot_left(x=${r2(hx)})`);
  }
  if (focalSet.has("seven_bowls_table")) {
    const tblX = W > H ? 585 : W * 0.30;
    const tblW = W > H ? 390 : 265;
    surfaces.table = { xMin: tblX, xMax: tblX + tblW, y: floorTop - 68 };
    landmarks.push(`seven_bowls_table@center_right(x=${r2(tblX)}..${r2(tblX + tblW)})`);
  }
  if (focalSet.has("banquet_table")) {
    const tblW = W > H ? 580 : 420;
    const tblX = cx - tblW * 0.5;
    surfaces.table = { xMin: tblX, xMax: tblX + tblW, y: floorTop - 72 };
    landmarks.push(`banquet_table@center(x=${r2(tblX)}..${r2(tblX + tblW)})`);
  }
  if (focalSet.has("seven_beds_row")) {
    landmarks.push("seven_beds_row@across_room(7_beds)");
  }
  if (focalSet.has("cauldron_hearth")) {
    surfaces.shelf = { xMin: 130, xMax: 345, y: floorTop - 248 };
    landmarks.push(`alchemy_shelves@slot_left(x=130..345)`, `boiling_cauldron@slot_right(x=855)`);
  }
  if (focalSet.has("cottage_porch") || focalSet.has("cottage_window_ext")) {
    landmarks.push(`${focalSet.has("cottage_window_ext") ? "cottage_window" : "cottage_door"}@slot_left(x=310)`);
  }
  if (focalSet.has("crystal_glade")) {
    landmarks.push(`moonlit_coffin_altar@center(x=${r2(cx)})`);
  }
  if (focalSet.has("memorial_arch")) {
    landmarks.push(`memorial_stele@center(x=${r2(cx)})`);
  }
  if (focalSet.has("gem_veins")) {
    landmarks.push("glowing_gem_veins@cavern_walls");
  }

  return {
    isIndoor,
    shell,
    surfaces,
    wallOpenings,
    landmarks,
    blockingGuide: `entry_left(x=140) | slot_left(x=360) | center(x=640) | slot_right(x=920) | exit_right(x=1140)${landmarks.length ? ` | landmarks: ${landmarks.join(", ")}` : ""}`,
  };
}
