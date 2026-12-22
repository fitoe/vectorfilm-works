/**
 * VF-Framework v6 — Universal Pure-Vector Designer Multiplane Stage, Setpiece & Macro-Prop Composer
 * (`framework/designer2d/designer-stage-composer.mjs`)
 *
 * True Route A implementation:
 *  - Composes 100% pure cubic-Bézier (`M/L/C/Z`) multiplane theatrical environments (`bg` parallax 0.80,
 *    `mid` parallax 0.96, `ground` parallax 1.0, `fg` side-framing parallax 1.24) combined with authentic
 *    multi-layer human-designer vector illustrations from `@iconify-json/fluent-emoji-flat` & `@iconify-json/noto`.
 *  - Zero raster bitmaps, zero VTracer mosaic speckles, razor-sharp at 10x zoom, ~15 KB per stage!
 *  - Content-agnostic biome & trait resolver supporting indoor chambers, Gothic halls, deep woods,
 *    warm hearth cottages, garden clearings, subterranean alchemy dungeons, moonlit shrines, and royal terraces.
 *  - Includes pure-vector Sandwich Setpiece (`crystal_coffin` / `v8_glass_bier`) and Macro Prop Cutaways.
 */
import {
  darkenColor,
  extractSvgFragmentToShapes,
  getDesignerIconSvg,
} from "./designer-svg-extractor.mjs";
import { buildDeclarativeSetDressedStageLayers } from "./declarative-set-dresser.mjs";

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

function makeSolidLayer(id, d, color, { z = 1, parallax = undefined, strokeColor = undefined, strokeW = 1.8, opacity = 1, clipMaskD = undefined } = {}) {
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

function makeGradLayer(id, d, y0, y1, colorStart, colorEnd, { z = 1, parallax = undefined, strokeColor = undefined, strokeW = 1.8, opacity = 1, clipMaskD = undefined } = {}) {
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

/**
 * Stamps an authentic `@iconify-json/fluent-emoji-flat` / `noto` designer vector illustration
 * onto `targetLayers` anchored at bottom-center `(cx, botY)` with target pixel size `targetSize`.
 */
function stampDesignerIcon(
  targetLayers,
  idPrefix,
  iconId,
  cx,
  botY,
  targetSize,
  {
    z = 5,
    parallax = undefined,
    pack = "fluent",
    tintOverride = null,
    opacity = 1,
    rotDeg = 0,
    flipX = false,
    clipMaskD = undefined,
  } = {}
) {
  const iconData = getDesignerIconSvg(iconId, pack);
  if (!iconData) return;
  const sc = targetSize / Math.max(iconData.width, iconData.height);
  const rad = (rotDeg * Math.PI) / 180;
  const c = Math.cos(rad), s = Math.sin(rad);
  const sx = (flipX ? -1 : 1) * sc;
  const sy = sc;
  // Local origin at bottom-center `(width/2, height)` mapped to `(cx, botY)`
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
        ...(sh.fill ? { fill: sh.fill } : {}),
        ...(sh.stroke ? { stroke: sh.stroke } : {}),
      },
      transform: {
        position: [0, 0],
        scale: [1, 1],
        rotation: 0,
        opacity,
        z: r2(z + idx * 0.002),
      },
    });
  });
}

function resolveStageArchetype(stageHint) {
  const h = String(stageHint || "").toLowerCase();
  if (/window|ebony|atelier|乌木|冬阁/.test(h)) return "winter_ebony_chamber";
  if (/mirror|oracle|throne|hall|魔镜|大殿/.test(h)) return "gothic_mirror_hall";
  if (/alchemy|dungeon|cellar|poison|potion|地窖|暗室|药/.test(h)) return "alchemy_dungeon";
  if (/hearth|cottage_interior|interior|cabin_in|dwarf_cottage|木屋|壁炉/.test(h) && !/yard|clearing|doorstep|门前/.test(h)) {
    return "cottage_hearth";
  }
  if (/doorstep|yard|clearing|garden|门前|篱/.test(h) && !/glass|coffin|moon|水晶棺/.test(h)) {
    return "cottage_doorstep";
  }
  if (/coffin|glass_glade|vigil|shrine|moonlit|水晶棺|银月/.test(h)) return "moonlit_glade";
  if (/dawn|kingdom|cathedral|finale|palace_terrace|ridge|黎明|破晓/.test(h)) return "dawn_royal_terrace";
  if (/forest|woods|thorn|ravine|pine|森林|黑林|松林/.test(h)) return "deep_pine_ravine";
  return "storybook_stage";
}

/**
 * Composes pure-vector multiplane background/midground/foreground stage layers for any location.
 */
export function buildDesigner2DStageLayers({
  stageId,
  stageHint = "",
  setSpec = null,
  stageLayout = null,
  narrativeText = "",
  W = 1280,
  H = 720,
  groundY = 580,
}) {
  if (setSpec && typeof setSpec === "object" && setSpec.shell) {
    return buildDeclarativeSetDressedStageLayers({
      stageId,
      setSpec,
      stageLayout,
      narrativeText,
      W,
      H,
      groundY,
    });
  }
  const arch = resolveStageArchetype(`${stageId} ${stageHint}`);
  const layers = [];
  const pad = 220; // Generous overscan so camera pans/zooms/Dutch rolls NEVER expose blank canvas edges!
  const floorTop = r2(groundY - 26);

  // =========================================================================
  // 1. WINTER EBONY WINDOW CHAMBER (Indoor Palace Room + Carved Ebony Window)
  // =========================================================================
  if (arch === "winter_ebony_chamber") {
    // Indoor stone chamber wall + wainscot + solid timber palace floor (Good Queen's chair sits firmly indoors!)
    layers.push(
      makeGradLayer(`${stageId}_wall`, rectD(-pad, -pad, W + pad * 2, floorTop + pad), 0, floorTop, [44, 48, 68, 255], [30, 34, 50, 255], { z: 1.0, parallax: 0.92 }),
      makeSolidLayer(`${stageId}_wainscot`, rectD(-pad, floorTop - 86, W + pad * 2, 88), [36, 28, 34, 255], { z: 2.0, parallax: 0.95, strokeColor: [64, 52, 58, 255], strokeW: 2.0 }),
      // Carved Gothic tapestry / pilaster on left behind Queen
      makeSolidLayer(`${stageId}_pilaster_l`, rectD(110, -40, 56, floorTop + 40), [54, 58, 80, 255], { z: 2.2, parallax: 0.95 }),
      makeGradLayer(`${stageId}_tapestry`, gothicArchD(310, floorTop - 95, 88, 285), 140, floorTop - 95, [118, 28, 46, 255], [76, 18, 32, 255], { z: 2.4, parallax: 0.95, strokeColor: [198, 158, 76, 235], strokeW: 2.4 })
    );
    stampDesignerIcon(layers, `${stageId}_sconce`, "candle", 200, floorTop - 190, 58, { z: 2.8, parallax: 0.95 });

    // Grand Carved Black-Ebony Arched Window on right (`cx = 845`, `botY = floorTop - 72`) looking out onto snowy peaks!
    const winCx = W > H ? 845 : W * 0.62;
    const winBot = floorTop - 68;
    const winHalfW = W > H ? 175 : 132;
    const winH = W > H ? 372 : 340;
    const outerEbonyD = gothicArchD(winCx, winBot + 14, winHalfW + 22, winH + 26);
    const glassArchD = gothicArchD(winCx, winBot, winHalfW, winH);

    layers.push(
      makeSolidLayer(`${stageId}_ebony_outer`, outerEbonyD, [18, 16, 22, 255], { z: 3.0, parallax: 0.94, strokeColor: [56, 52, 66, 255], strokeW: 2.6 }),
      makeGradLayer(`${stageId}_win_sky`, glassArchD, winBot - winH, winBot, [24, 42, 78, 255], [146, 182, 222, 255], { z: 3.1, parallax: 0.88 })
    );
    stampDesignerIcon(layers, `${stageId}_mtn1`, "snow-capped-mountain", winCx - 65, winBot + 6, 210, { z: 3.2, parallax: 0.88, clipMaskD: glassArchD });
    stampDesignerIcon(layers, `${stageId}_mtn2`, "snow-capped-mountain", winCx + 75, winBot + 12, 185, { z: 3.3, parallax: 0.88, clipMaskD: glassArchD });
    stampDesignerIcon(layers, `${stageId}_pine_out`, "evergreen-tree", winCx - 110, winBot + 4, 110, { z: 3.4, parallax: 0.90, clipMaskD: glassArchD });

    // Black Ebony Mullion Crossbars + Frosty Snowdrift on Sill
    layers.push(
      makeSolidLayer(`${stageId}_mullion_v`, rectD(winCx - 6, winBot - winH + 8, 12, winH - 6), [18, 16, 22, 255], { z: 3.7, parallax: 0.94, clipMaskD: glassArchD }),
      makeSolidLayer(`${stageId}_mullion_h`, rectD(winCx - winHalfW, winBot - winH * 0.46, winHalfW * 2, 11), [18, 16, 22, 255], { z: 3.72, parallax: 0.94, clipMaskD: glassArchD }),
      makeSolidLayer(
        `${stageId}_snow_sill`,
        `M ${r2(winCx - winHalfW - 28)},${r2(winBot + 16)} C ${r2(winCx - 90)},${r2(winBot - 10)} ${r2(winCx + 80)},${r2(winBot - 8)} ${r2(winCx + winHalfW + 28)},${r2(winBot + 16)} L ${r2(winCx + winHalfW + 30)},${r2(winBot + 28)} L ${r2(winCx - winHalfW - 30)},${r2(winBot + 28)} Z`,
        [242, 248, 255, 255],
        { z: 3.85, parallax: 0.94, strokeColor: [188, 208, 232, 255], strokeW: 1.6 }
      ),
      makeSolidLayer(`${stageId}_ebony_sill`, rectD(winCx - winHalfW - 34, winBot + 14, (winHalfW + 34) * 2, 20, 4), [20, 16, 22, 255], { z: 3.8, parallax: 0.94 }),
      // Indoor Dark Timber Palace Floor + Royal Crimson Rug under Seated Queen (`slot_left` ~ x=435)
      makeGradLayer(`${stageId}_floor`, rectD(-pad, floorTop, W + pad * 2, H - floorTop + pad), floorTop, H + 80, [48, 34, 30, 255], [26, 18, 18, 255], { z: 7.2, parallax: 1.0, strokeColor: [76, 56, 48, 255], strokeW: 2.0 }),
      makeSolidLayer(`${stageId}_rug`, ellipseD(W > H ? 450 : W * 0.42, groundY + 8, W > H ? 235 : 165, 34), [128, 28, 44, 245], { z: 7.4, parallax: 1.0, strokeColor: [212, 172, 82, 235], strokeW: 2.4 })
    );
    return layers;
  }

  // =========================================================================
  // 2. ROYAL MIRROR HALL (Gothic Vaulted Colonnade + Dais at `pedestal_top`)
  // =========================================================================
  if (arch === "gothic_mirror_hall") {
    const pedPos = stageLayout?.anchors?.pedestal_top?.pos || [W > H ? 840 : W * 0.5, W > H ? 396 : 582];
    const px = pedPos[0];
    const py = pedPos[1];

    layers.push(
      makeGradLayer(`${stageId}_vault_bg`, rectD(-pad, -pad, W + pad * 2, floorTop + pad), 0, floorTop, [18, 14, 36, 255], [38, 28, 66, 255], { z: 1.0, parallax: 0.84 }),
      // Soaring Gothic Stone Arches in background
      makeSolidLayer(`${stageId}_arch_1`, gothicArchD(W * 0.24, floorTop, 130, 440), [26, 20, 48, 255], { z: 1.6, parallax: 0.88, strokeColor: [68, 54, 108, 255], strokeW: 2.2 }),
      makeSolidLayer(`${stageId}_arch_2`, gothicArchD(px, floorTop, 165, 485), [24, 18, 46, 255], { z: 1.7, parallax: 0.88, strokeColor: [146, 114, 58, 210], strokeW: 2.4 }),
      // Stone Columns
      makeSolidLayer(`${stageId}_col_l`, rectD(90, -60, 64, floorTop + 60), [42, 34, 72, 255], { z: 2.4, parallax: 0.94 }),
      makeSolidLayer(`${stageId}_col_m`, rectD(W * 0.46, -60, 54, floorTop + 60), [38, 30, 66, 255], { z: 2.4, parallax: 0.94 }),
      makeSolidLayer(`${stageId}_col_r`, rectD(W - 140, -60, 68, floorTop + 60), [42, 34, 72, 255], { z: 2.4, parallax: 0.94 }),
      // Polished Obsidian-Marble Palace Floor + Royal Runner
      makeGradLayer(`${stageId}_floor`, rectD(-pad, floorTop, W + pad * 2, H - floorTop + pad), floorTop, H + 80, [34, 28, 58, 255], [16, 12, 30, 255], { z: 7.0, parallax: 1.0, strokeColor: [84, 68, 126, 255], strokeW: 1.8 }),
      makeSolidLayer(`${stageId}_runner`, `M ${r2(px - 180)},${floorTop} L ${r2(px + 180)},${floorTop} L ${r2(px + 310)},${H + 120} L -120,${H + 120} Z`, [98, 22, 48, 225], { z: 7.15, parallax: 1.0, strokeColor: [196, 156, 72, 215], strokeW: 2.0 })
    );

    // 3-Tier Carved Obsidian & Gold Altar Dais rising from `floorTop` right up to `pedestal_top` (`[px, py]`)
    // so the Magic Mirror (`mirror@pedestal_top`, `z = 8`) stands directly on top with ZERO duplicate background mirror!
    const daisH = Math.max(48, floorTop + 16 - py);
    layers.push(
      makeGradLayer(`${stageId}_dais_pillar`, rectD(px - 82, py, 164, daisH, 4), py, py + daisH, [52, 42, 84, 255], [28, 22, 48, 255], { z: 7.35, parallax: 1.0, strokeColor: [176, 138, 64, 235], strokeW: 2.2 }),
      makeSolidLayer(`${stageId}_dais_step2`, rectD(px - 114, floorTop - 22, 228, 24, 3), [44, 36, 72, 255], { z: 7.4, parallax: 1.0, strokeColor: [156, 122, 58, 220], strokeW: 1.8 }),
      makeSolidLayer(`${stageId}_dais_step1`, rectD(px - 144, floorTop, 288, 22, 3), [36, 28, 62, 255], { z: 7.45, parallax: 1.0, strokeColor: [156, 122, 58, 220], strokeW: 1.8 }),
      makeSolidLayer(`${stageId}_dais_cap`, rectD(px - 96, py - 8, 192, 14, 4), [188, 146, 62, 255], { z: 7.5, parallax: 1.0 })
    );
    stampDesignerIcon(layers, `${stageId}_cand_l`, "candle", px - 108, py + 2, 44, { z: 7.55, parallax: 1.0 });
    stampDesignerIcon(layers, `${stageId}_cand_r`, "candle", px + 108, py + 2, 44, { z: 7.55, parallax: 1.0 });
    return layers;
  }

  // =========================================================================
  // 3. DEEP PINE RAVINE / THORN WOODS (Multiplane Designer Pines + Stone Bridge)
  // =========================================================================
  if (arch === "deep_pine_ravine") {
    layers.push(
      makeGradLayer(`${stageId}_sky`, rectD(-pad, -pad, W + pad * 2, floorTop + pad), 0, floorTop, [14, 22, 42, 255], [38, 62, 86, 255], { z: 1.0, parallax: 0.78 }),
      // Misty mountain ridge
      makeSolidLayer(
        `${stageId}_ridge`,
        `M ${-pad},${floorTop} L ${-pad},${r2(floorTop - 210)} L ${r2(W * 0.22)},${r2(floorTop - 310)} L ${r2(W * 0.52)},${r2(floorTop - 230)} L ${r2(W * 0.82)},${r2(floorTop - 340)} L ${W + pad},${r2(floorTop - 220)} L ${W + pad},${floorTop} Z`,
        [26, 40, 62, 240],
        { z: 1.8, parallax: 0.82 }
      )
    );
    stampDesignerIcon(layers, `${stageId}_moon`, "crescent-moon", W * 0.78, 155, 76, { z: 1.5, parallax: 0.78 });

    // Far & Mid Multiplane `evergreen-tree` Forest Tiers
    const farXs = [80, 250, 430, 610, 790, 970, 1160];
    farXs.forEach((tx, idx) => {
      stampDesignerIcon(layers, `${stageId}_fpine_${idx}`, "evergreen-tree", tx, floorTop - 16, 220 + (idx % 3) * 32, {
        z: 2.6,
        parallax: 0.86,
        tintOverride: [24, 44, 58, 235],
      });
    });
    const midXs = [30, 190, 520, 880, 1080, 1230];
    midXs.forEach((tx, idx) => {
      stampDesignerIcon(layers, `${stageId}_mpine_${idx}`, "evergreen-tree", tx, floorTop + 8, 275 + (idx % 2) * 38, {
        z: 4.4,
        parallax: 0.94,
      });
    });

    // Diagonal Moonlight Shafts + Carved Stone Ravine Bridge Floor
    layers.push(
      makeSolidLayer(`${stageId}_beam1`, `M ${r2(W * 0.58)},-60 L ${r2(W * 0.72)},-60 L ${r2(W * 0.48)},${floorTop + 20} L ${r2(W * 0.30)},${floorTop + 20} Z`, [186, 224, 255, 26], { z: 5.2, parallax: 0.96 }),
      makeSolidLayer(`${stageId}_parapet`, rectD(-pad, floorTop - 32, W + pad * 2, 34, 3), [58, 66, 78, 255], { z: 6.8, parallax: 1.0, strokeColor: [32, 38, 48, 255], strokeW: 2.2 }),
      makeGradLayer(`${stageId}_bridge_floor`, rectD(-pad, floorTop, W + pad * 2, H - floorTop + pad), floorTop, H + 80, [48, 56, 68, 255], [24, 28, 38, 255], { z: 7.2, parallax: 1.0, strokeColor: [78, 90, 106, 255], strokeW: 2.0 })
    );
    // Subtle foreground framing pines at far edges (`z = 30.5`, `parallax: 1.24`)
    stampDesignerIcon(layers, `${stageId}_fg_l`, "evergreen-tree", -45, H + 55, 310, { z: 30.5, parallax: 1.24, tintOverride: [14, 22, 32, 235] });
    stampDesignerIcon(layers, `${stageId}_fg_r`, "evergreen-tree", W + 45, H + 55, 310, { z: 30.5, parallax: 1.24, tintOverride: [14, 22, 32, 235] });
    return layers;
  }

  // =========================================================================
  // 4. DWARF COTTAGE INTERIOR (Stone Hearth + Grounded Fire + 7 Bowls on Table!)
  // =========================================================================
  if (arch === "cottage_hearth") {
    layers.push(
      makeGradLayer(`${stageId}_wall`, rectD(-pad, -pad, W + pad * 2, floorTop + pad), 0, floorTop, [98, 68, 44, 255], [72, 48, 32, 255], { z: 1.0, parallax: 0.92 }),
      // Timber Roof Beams & Posts
      makeSolidLayer(`${stageId}_beam_top`, rectD(-pad, 52, W + pad * 2, 28), [54, 34, 22, 255], { z: 2.0, parallax: 0.94 }),
      makeSolidLayer(`${stageId}_post_l`, rectD(115, 52, 34, floorTop - 50), [54, 34, 22, 255], { z: 2.1, parallax: 0.94 }),
      makeSolidLayer(`${stageId}_post_m`, rectD(560, 52, 32, floorTop - 50), [54, 34, 22, 255], { z: 2.1, parallax: 0.94 }),
      makeSolidLayer(`${stageId}_post_r`, rectD(1090, 52, 34, floorTop - 50), [54, 34, 22, 255], { z: 2.1, parallax: 0.94 })
    );

    // Cozy Cottage Window on right showing starry evening pines
    const wx = W > H ? 930 : W * 0.72;
    const wy = floorTop - 255;
    layers.push(
      makeSolidLayer(`${stageId}_cwin_frame`, rectD(wx - 74, wy - 8, 148, 136, 8), [52, 32, 20, 255], { z: 2.4, parallax: 0.94 }),
      makeGradLayer(`${stageId}_cwin_glass`, rectD(wx - 62, wy + 4, 124, 112, 4), wy, wy + 116, [22, 34, 68, 255], [46, 72, 112, 255], { z: 2.5, parallax: 0.92 }),
      makeSolidLayer(`${stageId}_cwin_cross_v`, rectD(wx - 4, wy + 4, 8, 112), [52, 32, 20, 255], { z: 2.6, parallax: 0.94 }),
      makeSolidLayer(`${stageId}_cwin_cross_h`, rectD(wx - 62, wy + 56, 124, 8), [52, 32, 20, 255], { z: 2.6, parallax: 0.94 })
    );

    // Stone Hearth Fireplace on left (`hx = 310`) with grounded `fluent:fire` + `wood` logs!
    const hx = W > H ? 305 : W * 0.30;
    layers.push(
      makeSolidLayer(`${stageId}_chimney`, rectD(hx - 118, 52, 236, floorTop - 50, 6), [94, 88, 86, 255], { z: 3.0, parallax: 0.96, strokeColor: [58, 52, 50, 255], strokeW: 2.2 }),
      makeSolidLayer(`${stageId}_mantel`, rectD(hx - 134, floorTop - 168, 268, 22, 4), [58, 36, 22, 255], { z: 3.2, parallax: 0.96 }),
      makeSolidLayer(`${stageId}_firebox`, gothicArchD(hx, floorTop + 2, 76, 134), [24, 16, 16, 255], { z: 3.3, parallax: 0.96 }),
      makeSolidLayer(`${stageId}_hearth_glow`, ellipseD(hx, floorTop - 32, 92, 54), [255, 148, 46, 54], { z: 3.35, parallax: 0.96 })
    );
    stampDesignerIcon(layers, `${stageId}_logs`, "wood", hx, floorTop + 2, 68, { z: 3.45, parallax: 0.96 });
    stampDesignerIcon(layers, `${stageId}_flame`, "fire", hx, floorTop - 6, 86, { z: 3.55, parallax: 0.96 });
    stampDesignerIcon(layers, `${stageId}_mcandle`, "candle", hx - 92, floorTop - 168, 44, { z: 3.6, parallax: 0.96 });
    stampDesignerIcon(layers, `${stageId}_mbook`, "closed-book", hx + 86, floorTop - 168, 40, { z: 3.6, parallax: 0.96 });

    // Long Oak Table set with EXACTLY 7 Little Wooden Bowls (`bowl-with-spoon`) for the Seven Dwarfs!
    const tblX = W > H ? 610 : W * 0.34;
    const tblW = W > H ? 370 : 250;
    const tblTop = floorTop - 68;
    layers.push(
      makeSolidLayer(`${stageId}_tbl_leg_l`, rectD(tblX + 26, tblTop + 14, 18, 56), [62, 38, 22, 255], { z: 5.2, parallax: 0.98 }),
      makeSolidLayer(`${stageId}_tbl_leg_r`, rectD(tblX + tblW - 44, tblTop + 14, 18, 56), [62, 38, 22, 255], { z: 5.2, parallax: 0.98 }),
      makeSolidLayer(`${stageId}_tbl_top`, rectD(tblX, tblTop, tblW, 18, 4), [114, 74, 42, 255], { z: 5.4, parallax: 0.98, strokeColor: [62, 38, 22, 255], strokeW: 2.0 })
    );
    for (let b = 0; b < 7; b++) {
      const bx = r2(tblX + 28 + (b * (tblW - 56)) / 6);
      stampDesignerIcon(layers, `${stageId}_bowl_${b + 1}`, "bowl-with-spoon", bx, tblTop + 3, 28, { z: 5.6, parallax: 0.98 });
    }

    // Warm Oak Plank Floor
    layers.push(
      makeGradLayer(`${stageId}_floor`, rectD(-pad, floorTop, W + pad * 2, H - floorTop + pad), floorTop, H + 80, [108, 70, 42, 255], [64, 40, 24, 255], { z: 7.2, parallax: 1.0, strokeColor: [138, 94, 58, 255], strokeW: 2.0 })
    );
    return layers;
  }

  // =========================================================================
  // 5. QUEEN'S ALCHEMY DUNGEON (Stone Vaults + Potion Shelves + Emerald Cauldron)
  // =========================================================================
  if (arch === "alchemy_dungeon") {
    layers.push(
      makeGradLayer(`${stageId}_wall`, rectD(-pad, -pad, W + pad * 2, floorTop + pad), 0, floorTop, [14, 22, 24, 255], [26, 40, 38, 255], { z: 1.0, parallax: 0.88 }),
      makeSolidLayer(`${stageId}_arch_l`, gothicArchD(W * 0.25, floorTop, 155, 420), [20, 30, 32, 255], { z: 1.8, parallax: 0.92, strokeColor: [48, 72, 68, 255], strokeW: 2.2 }),
      makeSolidLayer(`${stageId}_arch_r`, gothicArchD(W * 0.76, floorTop, 155, 420), [20, 30, 32, 255], { z: 1.8, parallax: 0.92, strokeColor: [48, 72, 68, 255], strokeW: 2.2 }),
      // Wooden Potion Shelves on left
      makeSolidLayer(`${stageId}_shelf_1`, rectD(130, floorTop - 250, 220, 12, 3), [54, 38, 28, 255], { z: 3.0, parallax: 0.95 }),
      makeSolidLayer(`${stageId}_shelf_2`, rectD(130, floorTop - 165, 220, 12, 3), [54, 38, 28, 255], { z: 3.0, parallax: 0.95 })
    );
    stampDesignerIcon(layers, `${stageId}_alem1`, "alembic", 175, floorTop - 250, 46, { z: 3.2, parallax: 0.95 });
    stampDesignerIcon(layers, `${stageId}_book1`, "closed-book", 240, floorTop - 250, 42, { z: 3.2, parallax: 0.95 });
    stampDesignerIcon(layers, `${stageId}_cand1`, "candle", 305, floorTop - 250, 46, { z: 3.2, parallax: 0.95 });
    stampDesignerIcon(layers, `${stageId}_herb1`, "herb", 185, floorTop - 165, 42, { z: 3.2, parallax: 0.95 });
    stampDesignerIcon(layers, `${stageId}_alem2`, "alembic", 275, floorTop - 165, 48, { z: 3.2, parallax: 0.95 });

    // Glowing Emerald Iron Cauldron on right (`cx = 855`)
    const cxCaul = W > H ? 855 : W * 0.72;
    layers.push(
      makeSolidLayer(`${stageId}_caul_glow`, ellipseD(cxCaul, floorTop - 78, 124, 78), [64, 245, 162, 56], { z: 5.0, parallax: 0.98 }),
      makeSolidLayer(`${stageId}_caul_body`, ellipseD(cxCaul, floorTop - 48, 76, 54), [32, 36, 42, 255], { z: 5.3, parallax: 0.98, strokeColor: [16, 18, 22, 255], strokeW: 2.6 }),
      makeSolidLayer(`${stageId}_caul_rim`, ellipseD(cxCaul, floorTop - 92, 68, 16), [46, 52, 60, 255], { z: 5.4, parallax: 0.98 }),
      makeSolidLayer(`${stageId}_caul_brew`, ellipseD(cxCaul, floorTop - 92, 58, 11), [72, 248, 158, 245], { z: 5.5, parallax: 0.98 }),
      makeGradLayer(`${stageId}_floor`, rectD(-pad, floorTop, W + pad * 2, H - floorTop + pad), floorTop, H + 80, [30, 42, 42, 255], [14, 20, 22, 255], { z: 7.2, parallax: 1.0, strokeColor: [56, 78, 74, 255], strokeW: 1.8 })
    );
    stampDesignerIcon(layers, `${stageId}_caul_fire`, "fire", cxCaul, floorTop + 4, 48, { z: 5.2, parallax: 0.98 });
    return layers;
  }

  // =========================================================================
  // 6. COTTAGE DOORSTEP CLEARING (Timber Cottage Facade + Forest + Wildflowers)
  // =========================================================================
  if (arch === "cottage_doorstep") {
    layers.push(
      makeGradLayer(`${stageId}_sky`, rectD(-pad, -pad, W + pad * 2, floorTop + pad), 0, floorTop, [118, 168, 214, 255], [216, 234, 214, 255], { z: 1.0, parallax: 0.78 }),
      makeSolidLayer(
        `${stageId}_hills`,
        `M ${-pad},${floorTop} L ${-pad},${r2(floorTop - 165)} C ${r2(W * 0.3)},${r2(floorTop - 235)} ${r2(W * 0.68)},${r2(floorTop - 140)} ${W + pad},${r2(floorTop - 210)} L ${W + pad},${floorTop} Z`,
        [86, 134, 98, 255],
        { z: 1.8, parallax: 0.84 }
      )
    );
    // Forest backdrop trees on right
    [620, 790, 960, 1130].forEach((tx, idx) => {
      stampDesignerIcon(layers, `${stageId}_tree_${idx}`, idx % 2 === 0 ? "evergreen-tree" : "deciduous-tree", tx, floorTop + 4, 235 + (idx % 2) * 28, {
        z: 2.8,
        parallax: 0.90,
      });
    });

    // Timber Cottage Doorway Facade on left (where Snow White stands at `slot_left`!)
    const cotR = W > H ? 455 : 295;
    layers.push(
      makeSolidLayer(`${stageId}_cot_wall`, rectD(-80, floorTop - 290, cotR + 80, 294), [228, 208, 178, 255], { z: 4.0, parallax: 0.97, strokeColor: [84, 54, 34, 255], strokeW: 2.6 }),
      makeSolidLayer(`${stageId}_cot_roof`, `M -110,${r2(floorTop - 275)} L ${r2(cotR * 0.45)},${r2(floorTop - 430)} L ${r2(cotR + 48)},${r2(floorTop - 275)} Z`, [136, 62, 44, 255], { z: 4.2, parallax: 0.97, strokeColor: [74, 34, 24, 255], strokeW: 2.6 }),
      makeSolidLayer(`${stageId}_cot_door`, gothicArchD(W > H ? 315 : 185, floorTop + 4, 58, 188), [104, 66, 38, 255], { z: 4.3, parallax: 0.97, strokeColor: [58, 36, 20, 255], strokeW: 2.4 }),
      // Picket Fence & Meadow Ground
      makeGradLayer(`${stageId}_meadow`, rectD(-pad, floorTop, W + pad * 2, H - floorTop + pad), floorTop, H + 80, [94, 146, 78, 255], [54, 92, 48, 255], { z: 7.1, parallax: 1.0 }),
      makeSolidLayer(`${stageId}_path`, `M ${r2(W > H ? 275 : 150)},${floorTop} L ${r2(W + 120)},${r2(floorTop + 28)} L ${r2(W + 120)},${r2(floorTop + 96)} L ${r2(W > H ? 235 : 120)},${r2(floorTop + 56)} Z`, [178, 148, 108, 245], { z: 7.25, parallax: 1.0 })
    );
    stampDesignerIcon(layers, `${stageId}_flw1`, "tulip", cotR + 55, floorTop + 10, 42, { z: 7.35, parallax: 1.0 });
    stampDesignerIcon(layers, `${stageId}_flw2`, "blossom", cotR + 105, floorTop + 12, 38, { z: 7.35, parallax: 1.0 });
    stampDesignerIcon(layers, `${stageId}_bsk`, "basket", (W > H ? 215 : 105), floorTop + 8, 48, { z: 7.35, parallax: 1.0 });
    return layers;
  }

  // =========================================================================
  // 7. MOONLIT GLASS GLADE (Silver Full Moon + Cathedral Pines + Floral Dais)
  // =========================================================================
  if (arch === "moonlit_glade") {
    const cx = W * 0.5;
    layers.push(
      makeGradLayer(`${stageId}_sky`, rectD(-pad, -pad, W + pad * 2, floorTop + pad), 0, floorTop, [12, 18, 44, 255], [34, 58, 96, 255], { z: 1.0, parallax: 0.78 }),
      makeSolidLayer(`${stageId}_moon_halo`, ellipseD(cx, 158, 128, 128), [210, 232, 255, 42], { z: 1.3, parallax: 0.80 }),
      makeSolidLayer(`${stageId}_moon_disc`, ellipseD(cx, 158, 56, 56), [244, 250, 255, 245], { z: 1.4, parallax: 0.80 }),
      makeSolidLayer(`${stageId}_moon_beam`, `M ${r2(cx - 75)},158 L ${r2(cx + 75)},158 L ${r2(cx + 240)},${floorTop + 20} L ${r2(cx - 240)},${floorTop + 20} Z`, [196, 226, 255, 28], { z: 3.4, parallax: 0.92 })
    );
    // Flanking Cathedral Pines leaving center moonlit glade open for Crystal Coffin & 7 Dwarfs!
    [70, 210, 350, W - 350, W - 210, W - 70].forEach((tx, idx) => {
      stampDesignerIcon(layers, `${stageId}_gpine_${idx}`, "evergreen-tree", tx, floorTop + 6, idx === 2 || idx === 3 ? 235 : 285, {
        z: 2.8,
        parallax: 0.90,
      });
    });
    layers.push(
      makeGradLayer(`${stageId}_glade_floor`, rectD(-pad, floorTop, W + pad * 2, H - floorTop + pad), floorTop, H + 80, [34, 58, 68, 255], [16, 28, 38, 255], { z: 7.1, parallax: 1.0 }),
      makeSolidLayer(`${stageId}_stone_altar_pad`, ellipseD(cx, groundY + 6, 240, 28), [78, 92, 112, 235], { z: 7.25, parallax: 1.0, strokeColor: [142, 166, 194, 210], strokeW: 1.8 })
    );
    stampDesignerIcon(layers, `${stageId}_rose_l`, "rose", cx - 195, groundY + 8, 36, { z: 7.35, parallax: 1.0 });
    stampDesignerIcon(layers, `${stageId}_rose_r`, "rose", cx + 195, groundY + 8, 36, { z: 7.35, parallax: 1.0, flipX: true });
    return layers;
  }

  // =========================================================================
  // 8. DAWN ROYAL TERRACE / FINALE (Golden Sunrise + Royal Castle + Marble Terrace)
  // =========================================================================
  if (arch === "dawn_royal_terrace") {
    const cx = W * 0.5;
    layers.push(
      makeGradLayer(`${stageId}_dawn_sky`, rectD(-pad, -pad, W + pad * 2, floorTop + pad), 0, floorTop, [72, 96, 168, 255], [255, 198, 118, 255], { z: 1.0, parallax: 0.78 }),
      makeSolidLayer(`${stageId}_sun_glow`, ellipseD(cx, floorTop - 60, 240, 180), [255, 236, 164, 92], { z: 1.3, parallax: 0.80 }),
      makeSolidLayer(`${stageId}_sun_disc`, ellipseD(cx, floorTop - 55, 84, 84), [255, 248, 212, 245], { z: 1.4, parallax: 0.80 }),
      makeSolidLayer(
        `${stageId}_valley`,
        `M ${-pad},${floorTop} L ${-pad},${r2(floorTop - 150)} C ${r2(W * 0.28)},${r2(floorTop - 210)} ${r2(W * 0.72)},${r2(floorTop - 210)} ${W + pad},${r2(floorTop - 150)} L ${W + pad},${floorTop} Z`,
        [118, 102, 138, 235],
        { z: 1.9, parallax: 0.84 }
      )
    );
    stampDesignerIcon(layers, `${stageId}_castle`, "castle", cx, floorTop - 105, 195, { z: 2.3, parallax: 0.86 });

    // Grand Marble Balustrade & Palace Terrace Floor
    layers.push(
      makeSolidLayer(`${stageId}_balustrade`, rectD(-pad, floorTop - 42, W + pad * 2, 16, 3), [242, 232, 216, 255], { z: 5.2, parallax: 0.98, strokeColor: [188, 164, 128, 255], strokeW: 1.8 }),
      makeSolidLayer(`${stageId}_pillar_l`, rectD(95, -50, 68, floorTop + 52), [236, 224, 206, 255], { z: 5.4, parallax: 0.98, strokeColor: [188, 164, 128, 255], strokeW: 2.0 }),
      makeSolidLayer(`${stageId}_pillar_r`, rectD(W - 163, -50, 68, floorTop + 52), [236, 224, 206, 255], { z: 5.4, parallax: 0.98, strokeColor: [188, 164, 128, 255], strokeW: 2.0 }),
      makeGradLayer(`${stageId}_marble_floor`, rectD(-pad, floorTop, W + pad * 2, H - floorTop + pad), floorTop, H + 80, [238, 226, 208, 255], [192, 172, 146, 255], { z: 7.1, parallax: 1.0, strokeColor: [212, 178, 112, 255], strokeW: 2.0 }),
      makeSolidLayer(`${stageId}_royal_carpet`, rectD(cx - 230, floorTop + 8, 460, H - floorTop + pad), [164, 34, 54, 235], { z: 7.25, parallax: 1.0, strokeColor: [228, 188, 86, 245], strokeW: 2.4 })
    );
    stampDesignerIcon(layers, `${stageId}_garland_l`, "rose", 145, floorTop + 6, 48, { z: 7.35, parallax: 1.0 });
    stampDesignerIcon(layers, `${stageId}_garland_r`, "rose", W - 145, floorTop + 6, 48, { z: 7.35, parallax: 1.0, flipX: true });
    return layers;
  }

  // Generic Storybook Fallback Stage
  layers.push(
    makeGradLayer(`${stageId}_sky`, rectD(-pad, -pad, W + pad * 2, floorTop + pad), 0, floorTop, [44, 62, 102, 255], [124, 152, 188, 255], { z: 1.0, parallax: 0.82 }),
    makeGradLayer(`${stageId}_floor`, rectD(-pad, floorTop, W + pad * 2, H - floorTop + pad), floorTop, H + 80, [74, 88, 72, 255], [38, 48, 40, 255], { z: 7.1, parallax: 1.0 })
  );
  return layers;
}

/**
 * Builds pure-vector Sandwich Setpiece symbols (`backSymbolDef` behind occupant, `frontSymbolDef` translucent glass in front)
 * calibrated to exact `spDef.mount.offset` (`[0, -42]` for `v8_glass_bier`, `[0, -52]` for `crystal_coffin`).
 */
export function buildDesigner2DCrystalBierSymbols(prefabId = "v8_glass_bier", mountOffsetY = -42) {
  const backSymId = `sym_des2d_sp_back_${prefabId}`;
  const frontSymId = `sym_des2d_sp_front_${prefabId}`;
  const mY = mountOffsetY; // e.g. -42 (occupant supine bottom rests right at `y = mY`!)
  const glassTop = mY - 78; // -120 (plenty of headroom over ~56px supine Princess!)
  const halfW = 142;

  const backLayers = [
    // Carved stone & antique-gold altar plinth (`y = mY .. 0`)
    makeGradLayer(`${backSymId}_plinth`, rectD(-halfW - 14, mY + 6, (halfW + 14) * 2, Math.abs(mY) - 4, 5), mY + 6, 0, [76, 86, 108, 255], [44, 50, 68, 255], {
      z: 0.2,
      strokeColor: [216, 176, 84, 245],
      strokeW: 2.6,
    }),
    makeSolidLayer(`${backSymId}_gold_trim`, rectD(-halfW - 18, -8, (halfW + 18) * 2, 10, 3), [216, 176, 84, 255], { z: 0.3 }),
    // Rear subtle crystal back-pane
    makeSolidLayer(
      `${backSymId}_rear_glass`,
      `M ${-halfW},${mY + 2} L ${r2(-halfW + 12)},${glassTop} L ${r2(halfW - 12)},${glassTop} L ${halfW},${mY + 2} Z`,
      [148, 212, 246, 44],
      { z: 0.4, strokeColor: [216, 176, 84, 190], strokeW: 1.8 }
    ),
    // Plush Crimson Velvet Mattress & Left Pillow right under sleeping head!
    makeSolidLayer(`${backSymId}_mattress`, rectD(-halfW + 6, mY - 4, (halfW - 6) * 2, 12, 5), [148, 26, 48, 255], {
      z: 0.6,
      strokeColor: [224, 184, 88, 235],
      strokeW: 1.8,
    }),
    makeSolidLayer(`${backSymId}_pillow`, ellipseD(-halfW + 38, mY - 11, 28, 11), [178, 36, 62, 255], {
      z: 0.7,
      strokeColor: [238, 202, 112, 235],
      strokeW: 1.6,
    }),
  ];

  const frontGlassD = `M ${-halfW},${mY + 4} L ${r2(-halfW + 10)},${glassTop} L ${r2(halfW - 10)},${glassTop} L ${halfW},${mY + 4} Z`;
  const frontLayers = [
    // Translucent Crystal Canopy (`alpha = 52/255` so Snow White's face & gown stay crystal-clear inside!)
    makeSolidLayer(`${frontSymId}_canopy_glass`, frontGlassD, [196, 238, 255, 52], {
      z: 0.2,
      strokeColor: [232, 194, 96, 245],
      strokeW: 2.6,
    }),
    // Crisp Diagonal Crystal Specular Reflections
    makeSolidLayer(
      `${frontSymId}_gleam_1`,
      `M -82,${glassTop + 4} L -56,${glassTop + 4} L -94,${mY} L -116,${mY} Z`,
      [255, 255, 255, 88],
      { z: 0.3, clipMaskD: frontGlassD }
    ),
    makeSolidLayer(
      `${frontSymId}_gleam_2`,
      `M 42,${glassTop + 4} L 58,${glassTop + 4} L 22,${mY} L 8,${mY} Z`,
      [255, 255, 255, 72],
      { z: 0.32, clipMaskD: frontGlassD }
    ),
    // Antique-Gold Filigree Ridge, Corner Posts & Royal Golden Inscription Plaque on Coffin Plinth!
    makeSolidLayer(`${frontSymId}_top_bar`, rectD(-halfW + 8, glassTop - 4, (halfW - 8) * 2, 7, 3), [232, 194, 96, 255], { z: 0.45 }),
    makeSolidLayer(`${frontSymId}_base_bar`, rectD(-halfW - 4, mY + 2, (halfW + 4) * 2, 7, 3), [232, 194, 96, 255], { z: 0.46 }),
    makeSolidLayer(`${frontSymId}_gold_plaque`, rectD(-68, r2(mY * 0.66), 136, 18, 4), [38, 30, 48, 245], {
      z: 0.50,
      strokeColor: [244, 206, 104, 255],
      strokeW: 2.0,
    }),
    makeSolidLayer(
      `${frontSymId}_gold_inscription`,
      `M -48,${r2(mY * 0.66 + 6)} L -12,${r2(mY * 0.66 + 6)} M 6,${r2(mY * 0.66 + 6)} L 48,${r2(mY * 0.66 + 6)} ` +
        `M -36,${r2(mY * 0.66 + 12)} L 36,${r2(mY * 0.66 + 12)}`,
      null,
      { z: 0.52, strokeColor: [252, 218, 118, 255], strokeW: 2.2 }
    ),
  ];
  stampDesignerIcon(frontLayers, `${frontSymId}_gold_crest`, "crown", 0, r2(mY * 0.66 + 3), 15, { z: 0.53 });
  stampDesignerIcon(frontLayers, `${frontSymId}_rose_l`, "rose", -halfW + 8, mY + 6, 26, { z: 0.55 });
  stampDesignerIcon(frontLayers, `${frontSymId}_rose_r`, "rose", halfW - 8, mY + 6, 26, { z: 0.55, flipX: true });

  return {
    backSymbolId: backSymId,
    frontSymbolId: frontSymId,
    backSymbolDef: { id: backSymId, duration: 4.0, default_slots: {}, layers: backLayers },
    frontSymbolDef: { id: frontSymId, duration: 4.0, default_slots: {}, layers: frontLayers },
  };
}

/**
 * Builds full-bleed (`1280x720` or `720x1280`) pure-vector Designer Macro Prop Cutaway layers
 * using authentic `@iconify-json/fluent-emoji-flat` vector illustrations + storybook framing!
 */
export function buildDesigner2DMacroPropLayers({
  shotId,
  propId,
  subtitle = "",
  W = 1280,
  H = 720,
}) {
  const hint = `${propId} ${subtitle}`.toLowerCase();
  const cx = W * 0.5;
  const cy = H * 0.48;
  const pad = 160;
  const layers = [];

  // 1. Ebony Window Sill + Embroidery + Needle + 3 Drops of Blood on Snow (`v8_needle_blood_snow`)
  if (/needle|blood|刺破|三滴|血珠/.test(hint)) {
    layers.push(
      makeGradLayer(`${shotId}_mp_sky`, rectD(-pad, -pad, W + pad * 2, H + pad * 2), 0, H, [22, 36, 68, 255], [76, 108, 152, 255], { z: 10.0 }),
      makeSolidLayer(`${shotId}_mp_ebony`, rectD(-pad, cy + 52, W + pad * 2, H - cy + pad), [18, 15, 20, 255], { z: 11.0, strokeColor: [58, 52, 66, 255], strokeW: 3.0 }),
      makeSolidLayer(
        `${shotId}_mp_snowdrift`,
        `M ${-pad},${r2(cy + 68)} C ${r2(cx - 260)},${r2(cy - 18)} ${r2(cx + 240)},${r2(cy - 8)} ${W + pad},${r2(cy + 64)} L ${W + pad},${r2(cy + 150)} L ${-pad},${r2(cy + 150)} Z`,
        [245, 250, 255, 255],
        { z: 12.0, strokeColor: [192, 214, 238, 255], strokeW: 2.2 }
      ),
      // Wooden Embroidery Hoop & White Linen on Left
      makeSolidLayer(`${shotId}_mp_hoop`, ellipseD(cx - 175, cy + 36, 106, 52), [248, 244, 236, 255], { z: 12.4, strokeColor: [158, 104, 54, 255], strokeW: 9.0 })
    );
    stampDesignerIcon(layers, `${shotId}_mp_thread`, "thread", cx - 235, cy + 48, 86, { z: 12.8, rotDeg: -14 });
    stampDesignerIcon(layers, `${shotId}_mp_needle`, "sewing-needle", cx - 95, cy + 28, 128, { z: 13.2, rotDeg: 22 });
    // Exactly THREE ruby drops of blood gleaming on the white snow!
    stampDesignerIcon(layers, `${shotId}_mp_blood1`, "drop-of-blood", cx + 35, cy + 54, 62, { z: 13.5 });
    stampDesignerIcon(layers, `${shotId}_mp_blood2`, "drop-of-blood", cx + 115, cy + 72, 74, { z: 13.6 });
    stampDesignerIcon(layers, `${shotId}_mp_blood3`, "drop-of-blood", cx + 195, cy + 58, 54, { z: 13.7 });
    return layers;
  }

  // 2. Poisoned Silk Ribbon + Emerald Alembic + Venom Comb (`v8_ribbon_venom_comb`)
  if (/ribbon|comb|彩带|发梳|毒液/.test(hint)) {
    layers.push(
      makeGradLayer(`${shotId}_mp_bg`, rectD(-pad, -pad, W + pad * 2, H + pad * 2), 0, H, [16, 26, 28, 255], [28, 46, 42, 255], { z: 10.0 }),
      makeSolidLayer(`${shotId}_mp_table`, rectD(-pad, cy + 48, W + pad * 2, H - cy + pad), [44, 32, 28, 255], { z: 11.0, strokeColor: [88, 66, 54, 255], strokeW: 2.6 }),
      makeSolidLayer(`${shotId}_mp_glow`, ellipseD(cx, cy + 12, 260, 130), [68, 246, 162, 48], { z: 11.4 })
    );
    stampDesignerIcon(layers, `${shotId}_mp_alembic`, "alembic", cx, cy + 74, 178, { z: 12.2 });
    stampDesignerIcon(layers, `${shotId}_mp_ribbon`, "ribbon", cx - 185, cy + 78, 152, { z: 12.6, rotDeg: -12 });
    stampDesignerIcon(layers, `${shotId}_mp_comb`, "hair-pick", cx + 175, cy + 76, 156, { z: 12.8, rotDeg: 24 });
    // Glowing Emerald Venom Drops beneath Comb teeth
    layers.push(
      makeSolidLayer(`${shotId}_mp_vdrop1`, ellipseD(cx + 158, cy + 84, 7, 11), [84, 252, 164, 245], { z: 13.4 }),
      makeSolidLayer(`${shotId}_mp_vdrop2`, ellipseD(cx + 194, cy + 92, 9, 13), [84, 252, 164, 245], { z: 13.4 })
    );
    return layers;
  }

  // 3. Half-Red / Half-White Poisoned Apple (`v8_half_red_apple` / `apple`)
  if (/apple|苹果|毒果/.test(hint)) {
    layers.push(
      makeGradLayer(`${shotId}_mp_bg`, rectD(-pad, -pad, W + pad * 2, H + pad * 2), 0, H, [28, 38, 34, 255], [58, 72, 54, 255], { z: 10.0 }),
      makeSolidLayer(`${shotId}_mp_sill`, rectD(-pad, cy + 68, W + pad * 2, H - cy + pad), [96, 62, 38, 255], { z: 11.0, strokeColor: [56, 34, 20, 255], strokeW: 2.8 }),
      makeSolidLayer(`${shotId}_mp_shadow`, ellipseD(cx, cy + 84, 115, 22), [16, 12, 10, 115], { z: 11.5 })
    );
    stampDesignerIcon(layers, `${shotId}_mp_basket`, "basket", cx - 205, cy + 78, 165, { z: 11.8 });
    stampDesignerIcon(layers, `${shotId}_mp_apple`, "red-apple", cx + 15, cy + 84, 215, { z: 12.4 });
    // Sculpted Ivory-White Half on Left Side (`x < cx + 15`), gleaming Ruby-Red Half on Right Side!
    const ax = cx + 15;
    const ay = cy - 6;
    const r = 82;
    layers.push(
      makeSolidLayer(
        `${shotId}_mp_white_half`,
        `M ${ax},${r2(ay - r * 0.80)} C ${r2(ax - r * 1.04)},${r2(ay - r * 0.92)} ${r2(ax - r * 1.10)},${r2(ay + r * 0.78)} ${ax},${r2(ay + r * 0.98)} Z`,
        [248, 244, 226, 238],
        { z: 12.9, strokeColor: darkenColor([248, 244, 226, 255], 0.65), strokeW: 1.8 }
      ),
      makeSolidLayer(`${shotId}_mp_sheen`, ellipseD(ax + 36, ay - 26, 14, 26), [255, 255, 255, 110], { z: 13.1 })
    );
    return layers;
  }

  // 4. Red-Hot Glowing Iron Shoes on Forge Embers (`v8_red_iron_shoes`)
  if (/shoe|iron|铁鞋|烧红/.test(hint)) {
    layers.push(
      makeGradLayer(`${shotId}_mp_bg`, rectD(-pad, -pad, W + pad * 2, H + pad * 2), 0, H, [24, 12, 14, 255], [68, 24, 18, 255], { z: 10.0 }),
      makeSolidLayer(`${shotId}_mp_hearth`, rectD(-pad, cy + 56, W + pad * 2, H - cy + pad), [38, 28, 28, 255], { z: 11.0, strokeColor: [84, 52, 42, 255], strokeW: 2.6 }),
      makeSolidLayer(`${shotId}_mp_embers`, ellipseD(cx, cy + 72, 255, 48), [245, 88, 28, 165], { z: 11.4 }),
      makeSolidLayer(`${shotId}_mp_core_glow`, ellipseD(cx, cy + 28, 210, 110), [255, 146, 42, 72], { z: 11.6 })
    );
    stampDesignerIcon(layers, `${shotId}_mp_fire_l`, "fire", cx - 155, cy + 76, 125, { z: 12.0 });
    stampDesignerIcon(layers, `${shotId}_mp_fire_r`, "fire", cx + 155, cy + 76, 125, { z: 12.0 });
    stampDesignerIcon(layers, `${shotId}_mp_shoe_l`, "high-heeled-shoe", cx - 64, cy + 82, 152, {
      z: 12.8,
      tintOverride: [255, 94, 28, 255],
    });
    stampDesignerIcon(layers, `${shotId}_mp_shoe_r`, "high-heeled-shoe", cx + 74, cy + 82, 152, {
      z: 12.9,
      flipX: true,
      tintOverride: [255, 116, 36, 255],
    });
    return layers;
  }

  // Generic Pure-Vector Symbolic Prop Cutaway
  layers.push(
    makeGradLayer(`${shotId}_mp_bg`, rectD(-pad, -pad, W + pad * 2, H + pad * 2), 0, H, [24, 30, 52, 255], [46, 58, 88, 255], { z: 10.0 }),
    makeSolidLayer(`${shotId}_mp_plinth`, rectD(cx - 220, cy + 68, 440, 120, 8), [64, 52, 48, 255], { z: 11.0 })
  );
  stampDesignerIcon(layers, `${shotId}_mp_gem`, "gem-stone", cx, cy + 72, 175, { z: 12.5 });
  return layers;
}
