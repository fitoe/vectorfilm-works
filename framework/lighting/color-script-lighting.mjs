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

const r2 = (n) => Number(Number(n).toFixed(2));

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

export function resolveShotColorScript(storyStyle, stagePrefab, mood) {
  const key = inferPaletteKey(storyStyle, stagePrefab, mood);
  return COLOR_SCRIPT_PALETTES[key] || COLOR_SCRIPT_PALETTES.hearth_sanctuary;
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
export function buildActorLightingRig(shotId, actorPlacement, posTrack, palette) {
  if (!palette) return { castShadowLayer: null, rimFilters: [] };

  const lx = palette.light_dir?.[0] ?? -0.4;
  const ly = palette.light_dir?.[1] ?? 0.8;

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

  const rx = r2(56 * actorPlacement.scale);
  const ry = r2(10 * actorPlacement.scale);
  const shiftX = r2(lx * 26 * actorPlacement.scale);
  const k = 0.5523;
  const cx = shiftX;
  const cy = 2;
  const kx = r2(rx * k);
  const ky = r2(ry * k);
  const shadowD = `M ${cx},${r2(cy - ry)} C ${r2(cx + kx)},${r2(cy - ry)} ${r2(cx + rx)},${r2(cy - ky)} ${r2(cx + rx)},${cy} C ${r2(cx + rx)},${r2(cy + ky)} ${r2(cx + kx)},${r2(cy + ry)} ${cx},${r2(cy + ry)} C ${r2(cx - kx)},${r2(cy + ry)} ${r2(cx - rx)},${r2(cy + ky)} ${r2(cx - rx)},${cy} C ${r2(cx - rx)},${r2(cy - ky)} ${r2(cx - kx)},${r2(cy - ry)} ${cx},${r2(cy - ry)} Z`;

  const castShadowLayer = {
    id: `${shotId}_castsh_${actorPlacement.actor_id}`,
    blend_mode: "multiply",
    vector_shape: {
      d: shadowD,
      fill: { kind: "solid", color: palette.shadow_color || [10, 14, 28, 95] },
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
 * Applies automatic foreground Depth-of-Field Bokeh blur (`LayerFilter::Blur`) to foreground occluders
 * (`z >= 30` or `parallax >= 1.25`) depending on focal shot size!
 */
export function applyDepthOfFieldToStageLayer(clonedLayer, shotSize) {
  const z = Number(clonedLayer.transform?.z ?? 0);
  const px = Number(clonedLayer.parallax ?? 1.0);
  const isForegroundOccluder = z >= 30 || px >= 1.25;
  if (!isForegroundOccluder) return clonedLayer;

  const isCloseFocus = shotSize === "CU" || shotSize === "ECU" || shotSize === "MCU" || shotSize === "OTS";
  const blurRadius = isCloseFocus ? 4.8 : 2.2;
  const existing = Array.isArray(clonedLayer.filters) ? clonedLayer.filters : [];
  if (!existing.some((f) => f.kind === "blur")) {
    clonedLayer.filters = [...existing, { kind: "blur", radius: blurRadius }];
  }
  return clonedLayer;
}
