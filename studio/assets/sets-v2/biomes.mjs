/**
 * VF-Studio Parametric Set Library v2 — 5 Cinema Biomes (`studio/assets/sets-v2/biomes.mjs`)
 *
 * Generates zero-SVG-path `vf-cinema.sdl/v1` semantic stages with 4-plane cinema depth
 * (`far_bg`, `mid_bg`, `play_plane`, `fg_occluder`), volumetric god-rays, atmospheric weather,
 * and emotional lighting variants.
 */

export function buildBiomeSDL({ id, name, biome = "gothic_hall", weather = null, project = "vf-studio" }) {
  if (biome === "moonlit_forest") {
    return {
      schema: "vf-cinema.sdl/v1",
      id,
      name: name || "Moonlit Whispering Pine Forest",
      description: `4-plane moonlit forest biome for ${project}.`,
      atmosphere: {
        sky_preset: "twilight_indigo",
        celestial: "full_moon",
        celestial_pos: [940, 138],
        god_rays: true,
        weather: weather || "snow_gentle",
        fog: { color: [36, 64, 112, 130], opacity: 0.44 },
      },
      floor: { kind: "forest_moss", y: 556 },
      lighting_rig: {
        key_color: [164, 214, 255, 255],
        rim_color: [255, 224, 146, 255],
        ambient_intensity: 0.88,
      },
      set_pieces: [
        { id: "mountains", type: "mountain_range", x: 640, y: 492, depth: "far_bg", scale: 1.0 },
        { id: "castle_far", type: "distant_castle", x: 1020, y: 432, depth: "far_bg", scale: 0.62 },
        { id: "pines_far_l", type: "pine_grove", x: 190, y: 562, depth: "mid_bg", scale: 1.05 },
        { id: "pines_far_r", type: "pine_grove", x: 1080, y: 562, depth: "mid_bg", scale: 1.1 },
        { id: "path_center", type: "moonlit_path", x: 640, y: 556, depth: "play_plane", scale: 1.0 },
        { id: "fg_boughs", type: "fg_pine_boughs", x: 640, y: 360, depth: "fg_occluder", scale: 1.0 },
      ],
      marks: {
        entry_left:     { pos: [215, 594], z: 12, scale: 0.92, facing: "right" },
        clearing_left:  { pos: [455, 594], z: 12, scale: 0.96, facing: "right" },
        clearing_right: { pos: [815, 594], z: 12, scale: 0.96, facing: "left" },
        exit_right:     { pos: [1105, 594], z: 12, scale: 0.92, facing: "right" },
        center_stage:   { pos: [640, 594], z: 12, scale: 0.96, facing: "right" },
      },
      props: {
        focal_center: { center: [640, 355], size: [360, 340], z: 0 },
      },
      variants: {
        default_twilight: { description: "Silver moonlit pine clearing.", sky_preset: "twilight_indigo", vignette: 0.24 },
        emerald_oracle:   { description: "Tense emerald mist.", sky_preset: "midnight_forest", tint: [22, 134, 124, 28], vignette: 0.30 },
        golden_vision:    { description: "Hopeful golden dawn light.", sky_preset: "golden_dawn", tint: [255, 212, 132, 26], vignette: 0.18 },
        icy_tension:      { description: "Stark cold moonlit suspense.", sky_preset: "icy_tension", tint: [36, 78, 148, 28], vignette: 0.36 },
        crimson_wrath:    { description: "Stark cold moonlit suspense.", sky_preset: "icy_tension", tint: [36, 78, 148, 28], vignette: 0.36 },
      },
    };
  }

  if (biome === "warm_cottage") {
    return {
      schema: "vf-cinema.sdl/v1",
      id,
      name: name || "Warm Hearth Fairytale Cottage",
      description: `4-plane warm cottage interior biome for ${project}.`,
      atmosphere: { sky_preset: "warm_hearth", celestial: "none", weather: weather || "gold_dust" },
      floor: { kind: "warm_wood", y: 556 },
      lighting_rig: { key_color: [255, 208, 122, 255], rim_color: [255, 168, 86, 255], ambient_intensity: 0.92 },
      set_pieces: [
        { id: "window_l", type: "stained_glass_arch", x: 215, y: 318, depth: "far_bg", scale: 0.85, glow_color: [168, 208, 255, 215] },
        { id: "bookshelf_r", type: "cottage_bookshelf", x: 1095, y: 365, depth: "far_bg", scale: 0.92 },
        { id: "hearth", type: "hearth_fireplace", x: 640, y: 400, depth: "mid_bg", scale: 1.0 },
        { id: "table_r", type: "cottage_table", x: 1015, y: 492, depth: "mid_bg", scale: 0.90 },
        { id: "sconce_l", type: "candle_sconce", x: 375, y: 345, depth: "play_plane", scale: 0.85 },
        { id: "sconce_r", type: "candle_sconce", x: 895, y: 345, depth: "play_plane", scale: 0.85 },
        { id: "beams", type: "cottage_beams", x: 640, y: 360, depth: "fg_occluder", scale: 1.0 },
      ],
      marks: {
        entry_left:     { pos: [210, 594], z: 12, scale: 0.92, facing: "right" },
        clearing_left:  { pos: [430, 594], z: 12, scale: 0.96, facing: "right" },
        clearing_right: { pos: [835, 594], z: 12, scale: 0.96, facing: "left" },
        ensemble_l:     { pos: [295, 586], z: 10, scale: 0.86, facing: "right" },
        ensemble_r:     { pos: [965, 586], z: 10, scale: 0.86, facing: "left" },
        center_stage:   { pos: [485, 594], z: 12, scale: 0.96, facing: "right" },
        exit_right:     { pos: [1080, 594], z: 12, scale: 0.92, facing: "right" },
      },
      props: { focal_center: { center: [640, 380], size: [320, 320], z: 0 } },
      variants: {
        default_twilight: { description: "Warm hearth evening glow.", sky_preset: "warm_hearth", vignette: 0.22 },
        golden_vision:    { description: "Cozy golden candlelight.", sky_preset: "golden_dawn", tint: [255, 206, 118, 28], vignette: 0.16 },
        crimson_wrath:    { description: "Ominous red shadow.", sky_preset: "crimson_wrath", tint: [158, 22, 42, 40], vignette: 0.36 },
      },
    };
  }

  if (biome === "crystal_summit" || biome === "crystal_summit_open") {
    const isOpen = biome === "crystal_summit_open";
    return {
      schema: "vf-cinema.sdl/v1",
      id,
      name: name || (isOpen ? "Golden Awakening Summit" : "Moonlit Crystal Coffin Summit"),
      description: `4-plane crystal coffin mountain summit biome for ${project}.`,
      atmosphere: {
        sky_preset: isOpen ? "golden_dawn" : "twilight_indigo",
        celestial: isOpen ? "sunrise" : "full_moon",
        celestial_pos: [640, 128],
        god_rays: true,
        weather: weather || (isOpen ? "gold_dust" : "snow_gentle"),
        fog: { color: [48, 76, 132, 120], opacity: 0.38 },
      },
      floor: { kind: "snow_hill", y: 556 },
      lighting_rig: { key_color: [198, 232, 255, 255], rim_color: [255, 232, 162, 255], ambient_intensity: 0.92 },
      set_pieces: [
        { id: "mountains", type: "mountain_range", x: 640, y: 492, depth: "far_bg", scale: 1.0 },
        { id: "pines_l", type: "pine_grove", x: 155, y: 558, depth: "mid_bg", scale: 0.96 },
        { id: "pines_r", type: "pine_grove", x: 1125, y: 558, depth: "mid_bg", scale: 0.98 },
        { id: "coffin", type: isOpen ? "glass_coffin_open" : "glass_coffin", x: 640, y: 496, depth: "play_plane", scale: 1.0 },
      ],
      marks: {
        entry_left:     { pos: [215, 594], z: 12, scale: 0.92, facing: "right" },
        clearing_left:  { pos: [435, 594], z: 12, scale: 0.96, facing: "right" },
        clearing_right: { pos: [845, 594], z: 12, scale: 0.96, facing: "left" },
        ensemble_l:     { pos: [285, 586], z: 10, scale: 0.84, facing: "right" },
        ensemble_r:     { pos: [975, 586], z: 10, scale: 0.84, facing: "left" },
        center_stage:   { pos: [515, 594], z: 12, scale: 0.96, facing: "right" },
        exit_right:     { pos: [1085, 594], z: 12, scale: 0.92, facing: "right" },
      },
      props: { focal_center: { center: [640, 440], size: [420, 260], z: 0 } },
      variants: {
        default_twilight: { description: "Solemn silver moonlit vigil.", sky_preset: "twilight_indigo", vignette: 0.24 },
        golden_vision:    { description: "Miraculous golden awakening.", sky_preset: "golden_dawn", tint: [255, 224, 138, 26], vignette: 0.14 },
        icy_tension:      { description: "Still winter grief.", sky_preset: "icy_tension", tint: [36, 78, 148, 22], vignette: 0.30 },
      },
    };
  }

  if (biome === "winter_kingdom" || biome === "sunlit_cathedral") {
    const isSunlit = biome === "sunlit_cathedral";
    return {
      schema: "vf-cinema.sdl/v1",
      id,
      name: name || (isSunlit ? "Sunlit Royal Cathedral" : "Winter Kingdom Terrace"),
      description: `4-plane ${biome} biome for ${project}.`,
      atmosphere: {
        sky_preset: isSunlit ? "sunlit_cathedral" : "twilight_indigo",
        celestial: isSunlit ? "sunrise" : "full_moon",
        celestial_pos: [640, 145],
        god_rays: true,
        weather: weather || (isSunlit ? "gold_dust" : "snow_gentle"),
      },
      floor: { kind: isSunlit ? "marble_carpet" : "snow_hill", y: 556 },
      lighting_rig: { key_color: [255, 236, 182, 255], rim_color: [164, 212, 255, 255], ambient_intensity: 0.95 },
      set_pieces: [
        { id: "mountains", type: "mountain_range", x: 640, y: 495, depth: "far_bg", scale: 1.0 },
        { id: "castle", type: "distant_castle", x: 640, y: 430, depth: "mid_bg", scale: 0.85 },
        { id: "pillar_l", type: "stone_pillar", x: 135, y: 360, depth: "mid_bg", scale: 1.0 },
        { id: "pillar_r", type: "stone_pillar", x: 1145, y: 360, depth: "mid_bg", scale: 1.0 },
        { id: "fg_frame", type: "fg_arch_frame", x: 640, y: 360, depth: "fg_occluder", scale: 1.0 },
      ],
      marks: {
        entry_left:     { pos: [215, 594], z: 12, scale: 0.92, facing: "right" },
        clearing_left:  { pos: [455, 594], z: 12, scale: 0.96, facing: "right" },
        clearing_right: { pos: [815, 594], z: 12, scale: 0.96, facing: "left" },
        ensemble_l:     { pos: [285, 586], z: 10, scale: 0.86, facing: "right" },
        ensemble_r:     { pos: [985, 586], z: 10, scale: 0.86, facing: "left" },
        center_stage:   { pos: [640, 594], z: 12, scale: 0.96, facing: "right" },
        exit_right:     { pos: [1085, 594], z: 12, scale: 0.92, facing: "right" },
      },
      props: { focal_center: { center: [640, 340], size: [360, 360], z: 0 } },
      variants: {
        default_twilight: { description: "Radiant royal vista.", sky_preset: isSunlit ? "sunlit_cathedral" : "twilight_indigo", vignette: 0.18 },
        golden_vision:    { description: "Golden sunrise triumph.", sky_preset: "golden_dawn", tint: [255, 224, 138, 28], vignette: 0.14 },
      },
    };
  }

  // Default: Gothic Royal Mirror Hall (4-plane depth + foreground framing arch + volumetric dust)
  return {
    schema: "vf-cinema.sdl/v1",
    id,
    name: name || "Royal Gothic Mirror Hall",
    description: `4-plane Gothic Mirror Hall biome for ${project}.`,
    atmosphere: {
      sky_preset: "royal_violet",
      celestial: "none",
      weather: weather || "gold_dust",
      fog: { color: [48, 26, 86, 130], opacity: 0.42 },
    },
    floor: { kind: "marble_carpet", y: 558 },
    lighting_rig: {
      key_color: [255, 214, 128, 255],
      rim_color: [112, 248, 224, 255],
      ambient_intensity: 0.88,
    },
    set_pieces: [
      { id: "arch_left", type: "stained_glass_arch", x: 245, y: 318, depth: "far_bg", scale: 0.92, glow_color: [148, 192, 255, 225] },
      { id: "arch_right", type: "stained_glass_arch", x: 1035, y: 318, depth: "far_bg", scale: 0.92, glow_color: [148, 192, 255, 225] },
      { id: "pillar_far_l", type: "stone_pillar", x: 118, y: 360, depth: "mid_bg", scale: 1.0 },
      { id: "pillar_far_r", type: "stone_pillar", x: 1162, y: 360, depth: "mid_bg", scale: 1.0 },
      { id: "banner_l", type: "royal_banner", x: 405, y: 265, depth: "mid_bg", scale: 0.85 },
      { id: "banner_r", type: "royal_banner", x: 875, y: 265, depth: "mid_bg", scale: 0.85 },
      { id: "sconce_l", type: "candle_sconce", x: 355, y: 360, depth: "play_plane", scale: 0.88, glow_color: [255, 210, 108, 255] },
      { id: "sconce_r", type: "candle_sconce", x: 925, y: 360, depth: "play_plane", scale: 0.88, glow_color: [255, 210, 108, 255] },
      { id: "magic_mirror", type: "magic_mirror", x: 640, y: 312, depth: "play_plane", scale: 1.0, glow_color: [108, 255, 226, 240] },
      { id: "fg_arch", type: "fg_arch_frame", x: 640, y: 360, depth: "fg_occluder", scale: 1.0 },
    ],
    marks: {
      entry_left:     { pos: [175, 592], z: 12, scale: 0.92, facing: "right" },
      queen_confront: { pos: [415, 592], z: 12, scale: 0.95, facing: "right" },
      clearing_right: { pos: [885, 592], z: 12, scale: 0.94, facing: "left" },
      mirror_center:  { pos: [640, 488], z: 6,  scale: 0.86, facing: "left" },
      vision_stage:   { pos: [640, 488], z: 7,  scale: 0.70, facing: "left" },
      exit_left:      { pos: [165, 592], z: 12, scale: 0.92, facing: "left" },
    },
    props: {
      focal_center: { center: [640, 312], size: [300, 420], z: 0 },
      mirror_face:  { center: [640, 312], size: [300, 420], z: 0 },
      mirror_crest: { center: [640, 108], size: [160, 135], z: 0 },
    },
    variants: {
      default_twilight: { description: "Candlelit royal violet twilight.", sky_preset: "royal_violet", tint: [18, 12, 36, 18], vignette: 0.24 },
      emerald_oracle:   { description: "Luminous emerald oracle mist.", sky_preset: "midnight_forest", tint: [22, 168, 148, 36], vignette: 0.28 },
      golden_vision:    { description: "Warm golden fairytale radiance.", sky_preset: "golden_dawn", tint: [255, 214, 118, 30], vignette: 0.18 },
      crimson_wrath:    { description: "Searing crimson fury flooding the hall.", sky_preset: "crimson_wrath", tint: [188, 18, 44, 54], vignette: 0.40 },
    },
  };
}
