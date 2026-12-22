/**
 * VF-Framework v3 — Film-Wide Color Script, Environmental Light-Wrap & Rim-Light Engine
 * (`framework/lighting/color-script-lighting.mjs`)
 *
 * Bridges the gap between "stickers pasted on flat backgrounds" and commercial 2D cinema lighting
 * (inspired by Klaus / Song of the Sea / Gris):
 *  1. Computes a cohesive Scene-by-Scene Color Script (`palette_key`) across the entire film's
 *     emotional arc (cold winter -> royal indigo -> emerald poison -> deep forest -> warm hearth ->
 *     silver moon vigil -> golden rose dawn).
 *  2. Generates Unified Atmospheric Multiply & Screen Light-Wrap Wash Layers at `z = 24..25`
 *     (above actors at `z = 10..18`, below foreground bokeh at `z = 32`) using engine `BlendMode`
 *     (`multiply` for night/dungeon shadow immersion + `screen` for directional key-light wrap),
 *     so characters physically absorb the room/forest light!
 *  3. Generates Directional Ground Cast-Shadows angled away from the scene's primary key light
 *     and Rim-Light `DropShadow` edge highlights on characters!
 *  4. Applies automatic Depth-of-Field Bokeh (`LayerFilter::Blur`) onto foreground `parallax >= 1.25`
 *     occluder layers during closer camera framings (`MCU`, `CU`, `OTS`, `DETAIL`).
 */

import { converter, interpolate } from "culori";
import { createNoise2D } from "simplex-noise";

const r2 = (n) => Number(Number(n).toFixed(2));
const toRgb = converter("rgb");

// Deterministic seeded 2D Simplex Noise for natural hearth/candle light flicker & volumetric dust breath
function makeSeededPrng(seed = 1337) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const flickerNoise2D = createNoise2D(makeSeededPrng(2026));

/**
 * Perceptually uniform CIE OKLab RGBA interpolation powered by `culori` (prevents muddy sRGB mid-tones!).
 */
export function mixRgbaOklab(rgbaA, rgbaB, t) {
  const u = Math.max(0, Math.min(1, Number(t) || 0));
  if (u <= 0.001) return [...rgbaA];
  if (u >= 0.999) return [...rgbaB];
  const cA = { mode: "rgb", r: rgbaA[0] / 255, g: rgbaA[1] / 255, b: rgbaA[2] / 255 };
  const cB = { mode: "rgb", r: rgbaB[0] / 255, g: rgbaB[1] / 255, b: rgbaB[2] / 255 };
  const mixed = toRgb(interpolate([cA, cB], "oklab")(u));
  const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const alpha = Math.round((rgbaA[3] ?? 255) * (1 - u) + (rgbaB[3] ?? 255) * u);
  return [clamp255(mixed.r), clamp255(mixed.g), clamp255(mixed.b), alpha];
}

export const COLOR_SCRIPT_PALETTES = Object.freeze({
  winter_frost: {
    id: "winter_frost",
    light_dir: [0.45, 0.88], // Upper-left window light -> casts right
    ambient_multiply: [212, 226, 248, 52],
    light_wrap_start: [215, 236, 255, 42],
    light_wrap_end: [20, 35, 68, 0],
    rim_color: [220, 240, 255, 135],
    shadow_color: [10, 18, 38, 92],
    post_process: { warmth: -0.18, vignette: 0.30, bloom_intensity: 0.16, bloom_threshold: 0.90 },
  },
  royal_omen: {
    id: "royal_omen",
    light_dir: [-0.62, 0.78], // Right magic mirror / high window -> casts left
    ambient_multiply: [198, 186, 232, 62],
    light_wrap_start: [142, 245, 235, 36],
    light_wrap_end: [36, 20, 58, 0],
    rim_color: [150, 248, 238, 128],
    shadow_color: [12, 8, 26, 108],
    post_process: { warmth: -0.12, vignette: 0.36, bloom_intensity: 0.16, bloom_threshold: 0.90 },
  },
  poison_dungeon: {
    id: "poison_dungeon",
    light_dir: [0.0, -0.65], // Under-lit emerald cauldron glow!
    ambient_multiply: [156, 198, 188, 86],
    light_wrap_start: [56, 238, 168, 48],
    light_wrap_end: [10, 22, 28, 0],
    rim_color: [72, 245, 178, 160],
    shadow_color: [6, 14, 18, 128],
    post_process: { warmth: -0.36, vignette: 0.48, bloom_intensity: 0.18, bloom_threshold: 0.88 },
  },
  deep_woods: {
    id: "deep_woods",
    light_dir: [-0.55, 0.82],
    ambient_multiply: [168, 204, 222, 82],
    light_wrap_start: [165, 215, 235, 32],
    light_wrap_end: [12, 28, 36, 0],
    rim_color: [175, 225, 245, 120],
    shadow_color: [6, 16, 22, 115],
    post_process: { warmth: -0.30, vignette: 0.44, bloom_intensity: 0.14, bloom_threshold: 0.91 },
  },
  hearth_sanctuary: {
    id: "hearth_sanctuary",
    light_dir: [-0.72, 0.68], // Warm hearth fire on right -> casts warm glow leftward
    ambient_multiply: [248, 222, 192, 38],
    light_wrap_start: [255, 208, 122, 54],
    light_wrap_end: [68, 36, 18, 0],
    rim_color: [255, 216, 136, 155],
    shadow_color: [28, 15, 8, 96],
    post_process: { warmth: 0.36, vignette: 0.28, bloom_intensity: 0.18, bloom_threshold: 0.90 },
  },
  moonlit_vigil: {
    id: "moonlit_vigil",
    light_dir: [0.08, 0.95], // Overhead silver moonbeam shaft
    ambient_multiply: [184, 206, 242, 68],
    light_wrap_start: [224, 240, 255, 46],
    light_wrap_end: [14, 26, 54, 0],
    rim_color: [228, 242, 255, 150],
    shadow_color: [8, 14, 34, 108],
    post_process: { warmth: -0.24, vignette: 0.35, bloom_intensity: 0.16, bloom_threshold: 0.90 },
  },
  golden_dawn: {
    id: "golden_dawn",
    light_dir: [0.0, 0.85], // Horizon sunrise backlight
    ambient_multiply: [255, 236, 214, 24],
    light_wrap_start: [255, 232, 156, 62],
    light_wrap_end: [196, 108, 124, 0],
    rim_color: [255, 240, 178, 170],
    shadow_color: [42, 30, 48, 82],
    post_process: { warmth: 0.42, vignette: 0.22, bloom_intensity: 0.19, bloom_threshold: 0.91 },
  },
  kurzgesagt_vibrant: {
    id: "kurzgesagt_vibrant",
    light_dir: [-0.5, 0.85],
    ambient_multiply: [240, 248, 255, 12],
    light_wrap_start: [120, 235, 255, 28],
    light_wrap_end: [16, 28, 75, 0],
    rim_color: [140, 245, 255, 115],
    shadow_color: [8, 16, 46, 75],
    post_process: { warmth: 0.06, vignette: 0.16, bloom_intensity: 0.14, bloom_threshold: 0.92 },
  },
});

export function inferPaletteKey(storyStyle, stagePrefab, mood) {
  if (storyStyle === "kurzgesagt") return "kurzgesagt_vibrant";
  const m = `${stagePrefab?.id || ""} ${stagePrefab?.weather || ""} ${mood || ""}`.toLowerCase();
  if (m.includes("poison") || m.includes("alchemy") || m.includes("dungeon")) return "poison_dungeon";
  if (m.includes("dawn") || m.includes("sunrise") || m.includes("radiant")) return "golden_dawn";
  if (m.includes("hearth") || m.includes("cottage_interior") || m.includes("sanctuary") || m.includes("warm")) return "hearth_sanctuary";
  if (m.includes("vigil") || m.includes("coffin") || m.includes("glade")) return "moonlit_vigil";
  if (m.includes("thorn") || m.includes("woods") || m.includes("forest") && m.includes("ominous")) return "deep_woods";
  if (m.includes("mirror") || m.includes("hall") || m.includes("fury")) return "royal_omen";
  if (m.includes("snow") || m.includes("winter") || m.includes("cold")) return "winter_frost";
  return "hearth_sanctuary";
}

export function resolveShotColorScript(storyStyle, stagePrefab, mood, { intensity = 0.55, prevPalette = null } = {}) {
  const key = inferPaletteKey(storyStyle, stagePrefab, mood);
  const base = COLOR_SCRIPT_PALETTES[key] || COLOR_SCRIPT_PALETTES.hearth_sanctuary;
  // Continuous Pixar Emotional Colorscript: blend smoothly in CIE OKLab space across adjacent beats & tension peaks
  const blendPrev = prevPalette && prevPalette.id && prevPalette.id !== base.id ? 0.18 : 0;
  const ambient = blendPrev > 0 ? mixRgbaOklab(base.ambient_multiply, prevPalette.ambient_multiply, blendPrev) : [...base.ambient_multiply];
  const wrapStart = blendPrev > 0 ? mixRgbaOklab(base.light_wrap_start, prevPalette.light_wrap_start, blendPrev) : [...base.light_wrap_start];
  const rimCol = blendPrev > 0 ? mixRgbaOklab(base.rim_color, prevPalette.rim_color, blendPrev) : [...base.rim_color];
  // Deepen chiaroscuro contrast slightly on high dramatic tension (`intensity >= 0.78`)
  const tensionBoost = Math.max(0, Number(intensity || 0.55) - 0.65) * 0.45;
  return {
    ...base,
    ambient_multiply: [ambient[0], ambient[1], ambient[2], Math.min(125, Math.round(ambient[3] * (1 + tensionBoost * 0.35)))],
    light_wrap_start: [wrapStart[0], wrapStart[1], wrapStart[2], Math.min(110, Math.round(wrapStart[3] * (1 + tensionBoost * 0.25)))],
    rim_color: rimCol,
    post_process: {
      ...base.post_process,
      vignette: r2(Math.min(0.58, (base.post_process?.vignette ?? 0.3) + tensionBoost * 0.14)),
    },
  };
}

/**
 * Extracts real 2D practical light emitters (`hearth`, `cauldron`, `window`, `candle`, `mirror`, `moonbeam`)
 * directly from a stage's declarative `setSpec` (`set_dressing.json`) + `palette`!
 */
export function resolveStagePracticalLights(setSpec, palette, W = 1280, H = 720, groundY = 580) {
  const lights = [];
  const spec = setSpec || {};
  const focals = new Set((spec.focal_elements || []).map((f) => String(f).toLowerCase()));
  const floorTop = groundY - 26;

  if (focals.has("stone_hearth")) {
    lights.push({
      kind: "hearth",
      x: W > H ? 295 : W * 0.28,
      y: floorTop - 68,
      radius: 520,
      color: [255, 186, 88, 175],
      flicker: true,
    });
  }
  if (focals.has("cauldron_hearth")) {
    lights.push({
      kind: "cauldron",
      x: W > H ? 855 : W * 0.68,
      y: floorTop - 75,
      radius: 490,
      color: [64, 245, 168, 180],
      flicker: true,
    });
  }
  if (focals.has("ebony_window") || focals.has("cottage_window_ext")) {
    const wx = focals.has("ebony_window") ? (W > H ? 845 : W * 0.62) : 310;
    lights.push({
      kind: "window",
      x: wx,
      y: floorTop - 210,
      radius: 640,
      color: palette?.light_wrap_start ? [...palette.light_wrap_start.slice(0, 3), 135] : [215, 236, 255, 130],
      flicker: false,
      castShaft: true,
    });
  }
  if (focals.has("pedestal_dais")) {
    lights.push({
      kind: "mirror",
      x: W > H ? 840 : W * 0.5,
      y: floorTop - 165,
      radius: 460,
      color: [148, 245, 236, 155],
      flicker: true,
    });
  }
  for (const p of spec.props || []) {
    const ic = String(p?.icon || "").toLowerCase();
    if (ic === "candle" || ic === "diya-lamp" || ic === "fire") {
      lights.push({
        kind: "candle",
        x: r2(Number(p.x ?? 0.5) * W),
        y: floorTop - (p.mount === "wall_sconce" ? 190 : 88),
        radius: 340,
        color: [255, 206, 112, 150],
        flicker: true,
      });
    }
  }
  if (lights.length === 0 && (palette?.id === "moonlit_vigil" || palette?.id === "golden_dawn" || palette?.id === "deep_woods")) {
    lights.push({
      kind: "sky_shaft",
      x: W * (palette.light_dir?.[0] < -0.2 ? 0.72 : palette.light_dir?.[0] > 0.2 ? 0.28 : 0.52),
      y: 45,
      radius: 760,
      color: palette.rim_color || [224, 240, 255, 125],
      flicker: false,
      castShaft: true,
    });
  }
  return lights;
}

/**
 * Builds mid-depth 2.5D Volumetric Light Shafts / Window Gobos (`z = 13.6`, sandwiched across the stage space!)
 * plus organic `simplex-noise` hearth/cauldron glow pulses (`BlendMode::Screen`).
 */
export function buildPracticalVolumetricLightLayers(
  shotId,
  setSpec,
  palette,
  W,
  H,
  { shotDuration = 2.4, groundY = 580, shotSize = "MS", seedIdx = 0 } = {}
) {
  if (!palette) return [];
  const lights = resolveStagePracticalLights(setSpec, palette, W, H, groundY);
  if (lights.length === 0) return [];
  const out = [];
  const dur = r2(Math.max(0.4, shotDuration));
  const isMacro = String(shotSize || "").startsWith("ECU");
  if (isMacro) return out;

  // 1. Volumetric Gobo Light Shafts (`z = 13.6` — angled diagonal beam from window or forest canopy)
  const shaftSrc = lights.find((l) => l.castShaft);
  if (shaftSrc) {
    const dirX = shaftSrc.x > W * 0.5 ? -185 : 185;
    const topX = r2(shaftSrc.x);
    const topY = r2(Math.max(-20, shaftSrc.y - 75));
    const botY = r2(groundY + 32);
    const wTop = 64;
    const wBot = 205;
    const beamD = `M ${r2(topX - wTop)},${topY} L ${r2(topX + wTop)},${topY} L ${r2(topX + dirX + wBot)},${botY} L ${r2(topX + dirX - wBot)},${botY} Z`;
    const c = shaftSrc.color;
    out.push({
      id: `${shotId}_vol_shaft`,
      blend_mode: "screen",
      parallax: 1.03,
      vector_shape: {
        d: beamD,
        fill: {
          kind: "linear_gradient",
          start: [topX, topY],
          end: [r2(topX + dirX), botY],
          color_start: [c[0], c[1], c[2], 34],
          color_end: [c[0], c[1], c[2], 0],
        },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 13.6 },
    });
  }

  // 2. Practical Hearth / Cauldron / Candle Flicker Halo driven by `simplex-noise` (`z = 8.4`)
  const flickerSrc = lights.find((l) => l.flicker);
  if (flickerSrc) {
    const rx = r2(flickerSrc.radius * 0.52);
    const ry = r2(flickerSrc.radius * 0.36);
    const cx = r2(flickerSrc.x);
    const cy = r2(flickerSrc.y);
    const kx = r2(rx * 0.5523);
    const ky = r2(ry * 0.5523);
    const haloD = `M ${cx},${r2(cy - ry)} C ${r2(cx + kx)},${r2(cy - ry)} ${r2(cx + rx)},${r2(cy - ky)} ${r2(cx + rx)},${cy} C ${r2(cx + rx)},${r2(cy + ky)} ${r2(cx + kx)},${r2(cy + ry)} ${cx},${r2(cy + ry)} C ${r2(cx - kx)},${r2(cy + ry)} ${r2(cx - rx)},${r2(cy + ky)} ${r2(cx - rx)},${cy} C ${r2(cx - rx)},${r2(cy - ky)} ${r2(cx - kx)},${r2(cy - ry)} ${cx},${r2(cy - ry)} Z`;
    const opKfs = [];
    const steps = Math.max(3, Math.min(8, Math.round(dur / 0.38)));
    for (let s = 0; s <= steps; s++) {
      const t = s === steps ? dur : r2((dur * s) / steps);
      const nVal = flickerNoise2D(t * 2.4 + seedIdx * 3.1, seedIdx * 0.7);
      const op = r2(0.76 + nVal * 0.18);
      opKfs.push(s === 0 ? [0, op] : [t, op, "ease_in_out"]);
    }
    const c = flickerSrc.color;
    out.push({
      id: `${shotId}_prac_halo`,
      blend_mode: "screen",
      vector_shape: {
        d: haloD,
        fill: {
          kind: "radial_gradient",
          center: [cx, cy],
          radius: rx,
          color_inner: [c[0], c[1], c[2], 44],
          color_outer: [c[0], c[1], c[2], 0],
        },
      },
      transform: {
        position: [0, 0],
        scale: [1, 1],
        rotation: 0,
        opacity: opKfs.length > 1 ? { keyframes: opKfs } : 0.8,
        z: 8.4,
      },
    });
  }

  return out;
}

/**
 * Builds environmental light-integration layers (`multiply` ambient shadow tint + `screen` directional key-light wrap)
 * so actors and background share one unified optical atmosphere!
 */
export function buildEnvironmentalLightingLayers(shotId, palette, W, H) {
  if (!palette) return [];
  const layers = [];

  // 1. Subtle Ambient Color-Key Multiply Wash (z = 24.2 — tints actors into night/dungeon/hearth atmosphere)
  if (palette.ambient_multiply && palette.ambient_multiply[3] > 8) {
    const tonedMult = [
      palette.ambient_multiply[0],
      palette.ambient_multiply[1],
      palette.ambient_multiply[2],
      Math.round(palette.ambient_multiply[3] * 0.62),
    ];
    layers.push({
      id: `${shotId}_env_ambient`,
      screen_space: true,
      blend_mode: "multiply",
      vector_shape: {
        d: `M 0,0 L ${W},0 L ${W},${H} L 0,${H} Z`,
        fill: { kind: "solid", color: tonedMult },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 24.2 },
    });
  }

  // 2. Directional Key-Light Wrap Screen Gradient (z = 24.6 — wraps warm firelight / moonlight across lit edges!)
  if (palette.light_wrap_start && palette.light_wrap_start[3] > 8) {
    const tonedWrap = [
      palette.light_wrap_start[0],
      palette.light_wrap_start[1],
      palette.light_wrap_start[2],
      Math.round(palette.light_wrap_start[3] * 0.58),
    ];
    const lx = palette.light_dir?.[0] ?? 0;
    const ly = palette.light_dir?.[1] ?? 0.8;
    const startX = lx < -0.2 ? W * 0.88 : lx > 0.2 ? W * 0.12 : W * 0.5;
    const startY = ly < 0 ? H * 0.82 : H * 0.10;
    const endX = W - startX;
    const endY = ly < 0 ? H * 0.18 : H * 0.88;

    layers.push({
      id: `${shotId}_env_lightwrap`,
      screen_space: true,
      blend_mode: "screen",
      vector_shape: {
        d: `M 0,0 L ${W},0 L ${W},${H} L 0,${H} Z`,
        fill: {
          kind: "linear_gradient",
          start: [r2(startX), r2(startY)],
          end: [r2(endX), r2(endY)],
          color_start: tonedWrap,
          color_end: palette.light_wrap_end,
        },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 24.6 },
    });
  }

  return layers;
}

/**
 * Builds an angled directional ground cast-shadow layer beneath a standing/walking actor,
 * plus returns the Rim-Light `LayerFilter` array for the actor's `SymbolInstance`!
 */
export function buildActorLightingRig(shotId, actorPlacement, posTrack, palette, { practicalLights = null } = {}) {
  if (!palette) return { castShadowLayer: null, rimFilters: [] };

  let lx = palette.light_dir?.[0] ?? -0.4;
  let ly = palette.light_dir?.[1] ?? 0.8;
  let shadowAlphaMul = 1.0;

  // Klaus-Style Practical Light Linking: orient ground cast-shadow AWAY from nearest practical stage emitter
  // and attenuate shadow density by inverse-distance proximity!
  const ax = Number(actorPlacement.end_pos?.[0] ?? 640);
  const ay = Number(actorPlacement.end_pos?.[1] ?? 580);
  if (Array.isArray(practicalLights) && practicalLights.length > 0) {
    let bestLight = null;
    let bestScore = -1;
    for (const pl of practicalLights) {
      const dist = Math.hypot(ax - pl.x, (ay - 90) - pl.y);
      const score = (pl.radius || 450) / Math.max(90, dist);
      if (score > bestScore) {
        bestScore = score;
        bestLight = pl;
      }
    }
    if (bestLight) {
      const dx = ax - bestLight.x;
      const distX = Math.abs(dx);
      // Vector pointing AWAY from emitter -> shadow stretches away from hearth/window/candle!
      lx = Math.max(-1.15, Math.min(1.15, dx / Math.max(180, bestLight.radius * 0.55)));
      shadowAlphaMul = Math.max(0.65, Math.min(1.28, 1.22 - (distX / Math.max(320, bestLight.radius)) * 0.45));
    }
  }

  // Rim-Light edge highlight (`DropShadow` offset toward the light source!)
  const rimOffset = [r2(-lx * 3.8), r2(-Math.abs(ly) * 2.6)];
  const rimFilters = palette.rim_color
    ? [
        {
          kind: "drop_shadow",
          offset: rimOffset,
          blur: 2.4,
          color: palette.rim_color,
        },
      ]
    : [];

  // Directional skewed ground cast-shadow (skip if actor is mounted inside an elevated coffin/pedestal)
  if (actorPlacement.mounted_on || actorPlacement.locomotion === "none" || actorPlacement.posture === "lying_supine") {
    return { castShadowLayer: null, rimFilters };
  }

  const rx = r2((54 + Math.abs(lx) * 14) * actorPlacement.scale);
  const ry = r2(10 * actorPlacement.scale);
  const shiftX = r2(lx * 32 * actorPlacement.scale);
  const k = 0.5523;
  const cx = shiftX;
  const cy = 2;
  const kx = r2(rx * k);
  const ky = r2(ry * k);
  const shadowD = `M ${cx},${r2(cy - ry)} C ${r2(cx + kx)},${r2(cy - ry)} ${r2(cx + rx)},${r2(cy - ky)} ${r2(cx + rx)},${cy} C ${r2(cx + rx)},${r2(cy + ky)} ${r2(cx + kx)},${r2(cy + ry)} ${cx},${r2(cy + ry)} C ${r2(cx - kx)},${r2(cy + ry)} ${r2(cx - rx)},${r2(cy + ky)} ${r2(cx - rx)},${cy} C ${r2(cx - rx)},${r2(cy - ky)} ${r2(cx - kx)},${r2(cy - ry)} ${cx},${r2(cy - ry)} Z`;

  const baseShCol = palette.shadow_color || [10, 14, 28, 95];
  const shCol = [
    baseShCol[0],
    baseShCol[1],
    baseShCol[2],
    Math.max(35, Math.min(165, Math.round((baseShCol[3] ?? 95) * shadowAlphaMul))),
  ];

  const castShadowLayer = {
    id: `${shotId}_castsh_${actorPlacement.actor_id}`,
    blend_mode: "multiply",
    vector_shape: {
      d: shadowD,
      fill: { kind: "solid", color: shCol },
    },
    transform: {
      position: posTrack,
      scale: [1, 1],
      rotation: 0,
      opacity: 0.85,
      z: r2(actorPlacement.z - 0.15),
    },
  };

  return { castShadowLayer, rimFilters };
}

/**
 * Applies automatic 3-Plane Optical Rack-Focus Depth-of-Field (`LayerFilter::Blur`) across
 * foreground occluders (`z >= 30`), midground architecture/trees, and far horizon/sky (`px <= 0.89`)
 * based on lens focal magnification (`ECU_*` -> `CU / OTS` -> `MCU` -> `WS / ELS` deep focus)!
 */
export function applyDepthOfFieldToStageLayer(clonedLayer, shotSize) {
  const z = Number(clonedLayer.transform?.z ?? 0);
  const px = Number(clonedLayer.parallax ?? 1.0);
  const sz = String(shotSize || "MS").toUpperCase();

  const isForegroundOccluder = z >= 30 || px >= 1.22;
  const isFarBackground = !isForegroundOccluder && (px <= 0.89 || z <= 2.7);
  const isMidBackground = !isForegroundOccluder && !isFarBackground && z < 6.6 && px < 0.99;

  const isExtremeMacro =
    sz === "ECU" ||
    sz === "ECU_EYES" ||
    sz === "ECU_MOUTH" ||
    sz === "ECU_HANDS" ||
    sz === "ECU_FEET" ||
    sz === "DETAIL_HANDS";
  const isCloseOrOts = sz === "CU" || sz === "OTS";
  const isMcu = sz === "MCU";

  let blurRadius = 0;
  if (isForegroundOccluder) {
    blurRadius = isExtremeMacro ? 5.4 : isCloseOrOts ? 4.6 : isMcu ? 3.4 : 2.0;
  } else if (isExtremeMacro) {
    blurRadius = isFarBackground ? 3.4 : isMidBackground ? 1.8 : 0;
  } else if (isCloseOrOts) {
    blurRadius = isFarBackground ? 2.0 : (isMidBackground && z < 4.9 ? 0.9 : 0);
  } else if (isMcu) {
    blurRadius = isFarBackground && (px <= 0.84 || z <= 2.0) ? 1.1 : 0;
  }

  if (blurRadius <= 0) return clonedLayer;

  const existing = Array.isArray(clonedLayer.filters) ? clonedLayer.filters : [];
  if (!existing.some((f) => f.kind === "blur")) {
    clonedLayer.filters = [...existing, { kind: "blur", radius: blurRadius }];
  }
  return clonedLayer;
}
