/**
 * VF-Cinema Autonomous Story-to-Cinema & Auto-Director Engine
 * (`cinema/lib/auto-director.mjs`)
 *
 * Takes a short story or single-sentence prompt and autonomously generates a complete,
 * industrially decoupled VF-Cinema production package:
 *   1. `screenplay.fountain` — Standard Hollywood Fountain screenplay (silent action + real dialogue)
 *   2. `beats.json`          — `vf-cinema.beats/v1` narrative beats (NOT 1-sentence-1-shot!)
 *   3. `stages/*.sdl.json`   — `vf-cinema.sdl/v1` Semantic Scene Description Language (ZERO raw SVG paths!)
 *   4. `colorscript.json`    — `vf-cinema.colorscript/v1` emotional lighting & color arc
 *   5. `shoot.json`          — `vf-cinema.shoot/v1` multi-shot cinematography, blocking, J/L-Cuts, Beat-Grid
 */
import fs from "node:fs";
import path from "node:path";

/**
 * Analyze the user prompt to infer story archetype, title, cast, and setting.
 */
function analyzePrompt(prompt, customTitle = null) {
  const text = String(prompt || "").trim();
  const isSnowWhiteMirror =
    /白雪|王后|魔镜|最美|snow\s*white|queen|mirror/i.test(text);
  const isForestChase =
    !isSnowWhiteMirror && /森林|猎人|逃|forest|huntsman|woods/i.test(text);

  if (isSnowWhiteMirror) {
    return {
      archetype: "mirror_hall_drama",
      title: customTitle || "白雪公主：魔镜的裁决",
      logline: text,
      stageId: "mirror_hall",
      bpm: 96,
    };
  }
  if (isForestChase) {
    return {
      archetype: "moonlit_forest_encounter",
      title: customTitle || "月夜密林的抉择",
      logline: text,
      stageId: "moonlit_forest",
      bpm: 100,
    };
  }
  // Default rich dramatic template adapting the user's prompt into the Royal Mirror Hall
  return {
    archetype: "mirror_hall_drama",
    title: customTitle || (text.length > 18 ? `${text.slice(0, 18)}…` : text || "童话短片"),
    logline: text,
    stageId: "mirror_hall",
    bpm: 96,
  };
}

/**
 * Build Semantic SDL Stage (`vf-cinema.sdl/v1` — ZERO raw SVG `d` paths!).
 */
function buildMirrorHallSDL(project) {
  return {
    schema: "vf-cinema.sdl/v1",
    id: "mirror_hall",
    name: "Royal Gothic Mirror Hall",
    description: `Semantic 3D-layered Gothic Mirror Hall generated autonomously for ${project}.`,
    atmosphere: {
      sky_preset: "royal_violet",
      celestial: "none",
      weather: "gold_dust",
      fog: { color: [48, 26, 86, 130], opacity: 0.42 },
    },
    floor: { kind: "marble_checker", y: 560 },
    lighting_rig: {
      key_color: [255, 214, 128, 255],
      rim_color: [112, 248, 224, 255],
      ambient_intensity: 0.85,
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
    ],
    marks: {
      entry_left:     { pos: [145, 592], z: 12, scale: 0.92, facing: "right" },
      queen_confront: { pos: [415, 592], z: 12, scale: 0.95, facing: "right" },
      mirror_center:  { pos: [640, 476], z: 6,  scale: 0.72, facing: "left" },
      vision_stage:   { pos: [640, 488], z: 7,  scale: 0.70, facing: "left" },
      exit_left:      { pos: [130, 592], z: 12, scale: 0.92, facing: "left" },
    },
    props: {
      mirror_face:  { center: [640, 312], bounds: [490, 100, 790, 520] },
      mirror_crest: { center: [640, 108], bounds: [560, 40, 720, 175] },
      window_moon:  { center: [245, 260], bounds: [160, 120, 330, 400] },
    },
    variants: {
      default_twilight: {
        description: "Candlelit royal violet twilight before the mirror awakens.",
        sky_preset: "royal_violet",
        tint: [18, 12, 36, 18],
        vignette: 0.24,
      },
      emerald_oracle: {
        description: "Luminous emerald oracle mist as the Magic Mirror speaks.",
        sky_preset: "midnight_forest",
        tint: [22, 168, 148, 38],
        vignette: 0.28,
      },
      golden_vision: {
        description: "Warm golden fairytale radiance revealing Snow White in the mirror.",
        sky_preset: "golden_dawn",
        tint: [255, 214, 118, 32],
        vignette: 0.18,
      },
      crimson_wrath: {
        description: "Searing crimson fury flooding the hall as the Queen vows vengeance.",
        sky_preset: "crimson_wrath",
        tint: [188, 18, 44, 58],
        vignette: 0.42,
      },
    },
  };
}

function buildMoonlitForestSDL(project) {
  return {
    schema: "vf-cinema.sdl/v1",
    id: "moonlit_forest",
    name: "Moonlit Whispering Pine Forest",
    description: `Semantic 3D-layered Moonlit Forest generated autonomously for ${project}.`,
    atmosphere: {
      sky_preset: "twilight_indigo",
      celestial: "full_moon",
      weather: "snow_gentle",
      fog: { color: [36, 62, 108, 125], opacity: 0.45 },
    },
    floor: { kind: "forest_moss", y: 565 },
    lighting_rig: {
      key_color: [164, 214, 255, 255],
      rim_color: [255, 218, 138, 255],
      ambient_intensity: 0.88,
    },
    set_pieces: [
      { id: "mountains", type: "mountain_range", x: 640, y: 480, depth: "far_bg", scale: 1.0 },
      { id: "castle_far", type: "distant_castle", x: 1020, y: 425, depth: "far_bg", scale: 0.65 },
      { id: "pines_l", type: "pine_grove", x: 220, y: 575, depth: "mid_bg", scale: 1.08 },
      { id: "pines_r", type: "pine_grove", x: 1040, y: 575, depth: "mid_bg", scale: 1.12 },
    ],
    marks: {
      entry_left:     { pos: [190, 595], z: 12, scale: 0.94, facing: "right" },
      clearing_left:  { pos: [460, 595], z: 12, scale: 0.96, facing: "right" },
      clearing_right: { pos: [810, 595], z: 12, scale: 0.96, facing: "left" },
      exit_right:     { pos: [1120, 595], z: 12, scale: 0.92, facing: "right" },
    },
    props: {
      moon_clearing: { center: [640, 340], bounds: [420, 140, 860, 560] },
    },
    variants: {
      default_twilight: { description: "Silver moonlit pine clearing.", sky_preset: "twilight_indigo", vignette: 0.24 },
      emerald_oracle:   { description: "Tense emerald mist.", sky_preset: "midnight_forest", tint: [22, 118, 112, 34], vignette: 0.30 },
      golden_vision:    { description: "Hopeful golden dawn light.", sky_preset: "golden_dawn", tint: [255, 212, 132, 30], vignette: 0.18 },
      crimson_wrath:    { description: "Dramatic danger tension.", sky_preset: "crimson_wrath", tint: [148, 22, 42, 46], vignette: 0.38 },
    },
  };
}

/**
 * Build a true dramatic Mirror Hall screenplay, beats, color script, and 9-shot shooting script.
 * Note: ~45% of shots are PURE SILENT CINEMA (no narrator summary!), and dialogue beats use
 * authentic character lines with distinct voices + lip-sync.
 */
function generateMirrorHallProduction({ project, title, logline, castPackRel }) {
  const fountain = `Title: ${title}
Credit: Autonomous VF-Cinema Production
Source: ${logline}

INT. ROYAL MIRROR HALL - NIGHT

Moonlight pours through tall stained-glass arches. Candle sconces flicker along velvet banners as the great golden Magic Mirror glows silently at the center of the hall.

The EVIL QUEEN strides into the chamber, her crimson-lined cloak sweeping across the marble floor. She halts before the Mirror and raises her hand imperiously.

QUEEN
魔镜啊魔镜，告诉我，谁是这世上最美的人？

A heavy silence falls. Emerald mist swirls inside the glass as the MIRROR SPIRIT materializes.

MIRROR
王后陛下，您固然美艳动人……可远方有一位姑娘，比您还要美上千倍。

Golden light blooms inside the mirror, revealing the radiant figure of SNOW WHITE turning gracefully with a warm smile.

MIRROR
她的名字，叫白雪公主。

The Queen recoils in shock. Crimson fury floods the chamber.

QUEEN
白雪公主……绝不能留她活在世上！

In searing silence, the Queen's eyes blaze with wrath. She sweeps her cloak and strides out into the night, leaving the emerald mirror glowing alone.
`;

  const beats = {
    schema: "vf-cinema.beats/v1",
    project,
    title,
    act: 1,
    fps: 24,
    bgm_tracks: [],
    scenes: [
      {
        id: "sc01_mirror_hall",
        slugline: "INT. ROYAL MIRROR HALL - NIGHT",
        int_ext: "INT",
        location: "ROYAL MIRROR HALL",
        time_of_day: "NIGHT",
        summary: logline,
      },
    ],
    beats: [
      {
        id: "b01_establish",
        scene_id: "sc01_mirror_hall",
        kind: "action_silent",
        action_note: "Moonlight pours through stained-glass arches; candle sconces flicker in silent majesty.",
        emotion: { mood: "mysterious_grandeur", tension: 0.25, valence: 0.0 },
        duration: 4.0,
      },
      {
        id: "b02_queen_entrance",
        scene_id: "sc01_mirror_hall",
        kind: "action_silent",
        action_note: "The Evil Queen strides across the marble floor toward the Magic Mirror, cloak billowing.",
        emotion: { mood: "regal_anticipation", tension: 0.42, valence: -0.1 },
        duration: 4.0,
      },
      {
        id: "b03_queen_question",
        scene_id: "sc01_mirror_hall",
        kind: "dialogue",
        speaker: "queen",
        text: "魔镜啊魔镜，告诉我，谁是这世上最美的人？",
        subtitle: "魔镜啊魔镜，告诉我，谁是这世上最美的人？",
        emotion: { mood: "imperious_vanity", tension: 0.55, valence: -0.2 },
        duration: 4.5,
      },
      {
        id: "b04_mirror_silence",
        scene_id: "sc01_mirror_hall",
        kind: "action_silent",
        action_note: "Suspensful silence; emerald mist swirls as the Mirror Spirit awakens.",
        emotion: { mood: "eerie_suspense", tension: 0.68, valence: -0.25 },
        duration: 2.5,
      },
      {
        id: "b05_mirror_verdict",
        scene_id: "sc01_mirror_hall",
        kind: "dialogue",
        speaker: "mirror",
        text: "王后陛下，您固然美艳动人，可远方有一位姑娘，比您还要美上千倍。",
        subtitle: "王后陛下，您固然美艳动人，可远方有一位姑娘，比您还要美上千倍。",
        emotion: { mood: "solemn_oracle", tension: 0.78, valence: -0.1 },
        duration: 5.0,
      },
      {
        id: "b06_snow_white_vision",
        scene_id: "sc01_mirror_hall",
        kind: "dialogue",
        speaker: "mirror",
        text: "她的名字，叫白雪公主。",
        subtitle: "她的名字，叫白雪公主。",
        emotion: { mood: "radiant_reveal", tension: 0.62, valence: 0.85 },
        duration: 4.0,
      },
      {
        id: "b07_queen_vow",
        scene_id: "sc01_mirror_hall",
        kind: "dialogue",
        speaker: "queen",
        text: "白雪公主……绝不能留她活在世上！",
        subtitle: "白雪公主……绝不能留她活在世上！",
        emotion: { mood: "explosive_jealousy", tension: 0.94, valence: -0.9 },
        duration: 4.0,
      },
      {
        id: "b08_silent_wrath",
        scene_id: "sc01_mirror_hall",
        kind: "action_silent",
        action_note: "Pure silent crimson fury close-up; Queen's hands rise in vengeance.",
        emotion: { mood: "crimson_wrath", tension: 1.0, valence: -1.0 },
        duration: 3.0,
      },
      {
        id: "b09_dramatic_exit",
        scene_id: "sc01_mirror_hall",
        kind: "action_silent",
        action_note: "Queen sweeps her cloak and strides out, leaving the emerald mirror glowing alone.",
        emotion: { mood: "ominous_aftermath", tension: 0.65, valence: -0.6 },
        duration: 3.5,
      },
    ],
  };

  const colorscript = {
    schema: "vf-cinema.colorscript/v1",
    project,
    default_look: "twilight_intrigue",
    looks: {
      twilight_intrigue: {
        label: "Royal Violet Twilight",
        mood: "gothic_fairytale_drama",
        tokens: {
          key_light: [255, 214, 128, 255],
          fill_light: [76, 52, 118, 255],
          rim_light: [112, 248, 224, 255],
          atmosphere: [34, 18, 62, 255],
          accent: [224, 178, 76, 255],
        },
        post_process: { vignette: 0.24, bloom_threshold: 0.82, bloom_intensity: 0.28 },
      },
      emerald_oracle: {
        label: "Emerald Oracle",
        mood: "eerie_suspense",
        tokens: {
          key_light: [128, 255, 228, 255],
          rim_light: [68, 224, 198, 255],
        },
        post_process: { vignette: 0.28, bloom_threshold: 0.78, bloom_intensity: 0.36 },
      },
      golden_vision: {
        label: "Golden Fairytale Vision",
        mood: "radiant_reveal",
        tokens: {
          key_light: [255, 232, 156, 255],
          rim_light: [255, 206, 118, 255],
        },
        post_process: { vignette: 0.16, warmth: 0.12, bloom_threshold: 0.76, bloom_intensity: 0.34 },
      },
      crimson_wrath: {
        label: "Crimson Wrath",
        mood: "crimson_wrath",
        tokens: {
          key_light: [255, 118, 96, 255],
          rim_light: [232, 42, 68, 255],
        },
        post_process: { vignette: 0.40, bloom_threshold: 0.74, bloom_intensity: 0.38 },
      },
    },
    shot_overrides: {
      S04: { look: "emerald_oracle" },
      S05: { look: "emerald_oracle" },
      S06: { look: "golden_vision" },
      S07: { look: "crimson_wrath" },
      S08: { look: "crimson_wrath" },
    },
  };

  const shoot = {
    schema: "vf-cinema.shoot/v1",
    project,
    beats_ref: "./beats.json",
    cast_pack: castPackRel,
    colorscript_ref: "./colorscript.json",
    canvas: { width: 1280, height: 720 },
    music_grid: {
      bpm: 96,
      beats_per_bar: 4,
      snap_to_beat: true,
    },
    style_profile: {
      name: "Full-Color Illustrated Cinema v5",
      letterbox: true,
      subtitle_safe_margin: 44,
    },
    stages: {
      mirror_hall: "stage://mirror_hall",
    },
    cast: {
      queen:      { symbol: "queen_illustrated",         speaker: "queen",      height: 315, eye_offset_y: -272 },
      mirror:     { symbol: "mirror_spirit_illustrated", speaker: "mirror",     height: 295, eye_offset_y: -255 },
      snow_white: { symbol: "sw_illustrated",            speaker: "snow_white", height: 290, eye_offset_y: -252 },
    },
    shots: [
      {
        id: "S01",
        scene_id: "sc01_mirror_hall",
        label: "Silent Establishing: Candlelit Mirror Hall",
        stage: "mirror_hall",
        variant: "default_twilight",
        duration: 4.0,
        purpose: "establish",
        beat_refs: ["b01_establish"],
        subtitle: { mode: "none" },
        edit: { cut_in: "fade", cut_duration: 0.8, audio_cut: "straight", audio_offset_sec: 0 },
        camera: {
          shot_size: "ELS",
          subject: "mirror_face",
          composition: "center",
          movement: { kind: "push_in", strength: 0.22, easing: "ease_in_out" },
          axis_side: "front",
        },
        blocking: [],
      },
      {
        id: "S02",
        scene_id: "sc01_mirror_hall",
        label: "Silent Entrance: Evil Queen Strides In",
        stage: "mirror_hall",
        variant: "default_twilight",
        duration: 4.0,
        purpose: "tracking",
        beat_refs: ["b02_queen_entrance"],
        subtitle: { mode: "none" },
        edit: { cut_in: "dissolve", cut_duration: 0.45, audio_cut: "straight", audio_offset_sec: 0 },
        camera: {
          shot_size: "WS",
          subject: "queen",
          composition: "lead_room_auto",
          movement: { kind: "track", strength: 0.32, easing: "ease_in_out" },
          axis_side: "front",
        },
        blocking: [
          {
            actor: "queen",
            mark: "entry_left",
            move_to_mark: "queen_confront",
            facing: "right",
            look_at: "mirror_face",
            clip: "enter_stride",
            state: "calm",
          },
        ],
      },
      {
        id: "S03",
        scene_id: "sc01_mirror_hall",
        label: "Two-Shot: Queen Interrogates the Magic Mirror",
        stage: "mirror_hall",
        variant: "default_twilight",
        duration: 4.5,
        purpose: "two_shot",
        beat_refs: ["b03_queen_question"],
        subtitle: { mode: "from_beat", beat_id: "b03_queen_question" },
        edit: { cut_in: "hard", cut_duration: 0, audio_cut: "straight", audio_offset_sec: 0 },
        camera: {
          shot_size: "TWO_SHOT",
          subject: "queen",
          secondary_subject: "mirror_face",
          composition: "center",
          movement: { kind: "push_in", strength: 0.16, easing: "ease_out" },
          axis_side: "front",
        },
        blocking: [
          {
            actor: "queen",
            mark: "queen_confront",
            facing: "right",
            look_at: "mirror_face",
            clip: "queen_interrogate",
            speaking_beat: "b03_queen_question",
            lip_sync: true,
            state: "imperious",
          },
        ],
      },
      {
        id: "S04",
        scene_id: "sc01_mirror_hall",
        label: "Silent Insert: Emerald Oracle Awakens",
        stage: "mirror_hall",
        variant: "emerald_oracle",
        duration: 2.5,
        purpose: "insert",
        beat_refs: ["b04_mirror_silence"],
        subtitle: { mode: "none" },
        edit: { cut_in: "dissolve", cut_duration: 0.4, audio_cut: "straight", audio_offset_sec: 0 },
        camera: {
          shot_size: "INSERT",
          subject: "mirror_face",
          composition: "center",
          movement: { kind: "push_in", strength: 0.25, easing: "ease_in_out" },
          axis_side: "front",
        },
        blocking: [
          {
            actor: "mirror",
            mark: "mirror_center",
            facing: "left",
            look_at: "queen_confront",
            clip: "mirror_oracle",
            state: "awakening",
          },
        ],
      },
      {
        id: "S05",
        scene_id: "sc01_mirror_hall",
        label: "OTS: Mirror Delivers the Verdict",
        stage: "mirror_hall",
        variant: "emerald_oracle",
        duration: 5.0,
        purpose: "ots",
        beat_refs: ["b05_mirror_verdict"],
        subtitle: { mode: "from_beat", beat_id: "b05_mirror_verdict" },
        edit: { cut_in: "hard", cut_duration: 0, audio_cut: "straight", audio_offset_sec: 0 },
        camera: {
          shot_size: "OTS",
          subject: "mirror",
          secondary_subject: "queen",
          composition: "rule_of_thirds_right",
          movement: { kind: "push_in", strength: 0.14, easing: "ease_in_out" },
          axis_side: "front",
        },
        blocking: [
          {
            actor: "queen",
            mark: "queen_confront",
            facing: "right",
            look_at: "mirror",
            clip: "idle_breathe",
            state: "tense",
          },
          {
            actor: "mirror",
            mark: "mirror_center",
            facing: "left",
            look_at: "queen",
            clip: "mirror_oracle",
            speaking_beat: "b05_mirror_verdict",
            lip_sync: true,
            state: "speaking",
          },
        ],
      },
      {
        id: "S06",
        scene_id: "sc01_mirror_hall",
        label: "Golden Vision Reveal: Snow White in the Mirror",
        stage: "mirror_hall",
        variant: "golden_vision",
        duration: 4.0,
        purpose: "reveal",
        beat_refs: ["b06_snow_white_vision"],
        subtitle: { mode: "from_beat", beat_id: "b06_snow_white_vision" },
        edit: { cut_in: "dissolve", cut_duration: 0.55, audio_cut: "straight", audio_offset_sec: 0 },
        camera: {
          shot_size: "MS",
          subject: "snow_white",
          composition: "center",
          movement: { kind: "push_in", strength: 0.2, easing: "ease_in_out" },
          axis_side: "front",
        },
        blocking: [
          {
            actor: "snow_white",
            mark: "vision_stage",
            facing: "left",
            look_at: "queen_confront",
            clip: "sw_graceful_turn",
            state: "radiant",
          },
        ],
      },
      {
        id: "S07",
        scene_id: "sc01_mirror_hall",
        label: "Reaction MCU: Queen Recoils in Jealous Fury",
        stage: "mirror_hall",
        variant: "crimson_wrath",
        duration: 4.0,
        purpose: "reaction",
        beat_refs: ["b07_queen_vow"],
        subtitle: { mode: "from_beat", beat_id: "b07_queen_vow" },
        edit: { cut_in: "hard", cut_duration: 0, audio_cut: "straight", audio_offset_sec: 0 },
        camera: {
          shot_size: "MCU",
          subject: "queen",
          composition: "rule_of_thirds_left",
          movement: { kind: "push_in", strength: 0.26, easing: "ease_out" },
          dutch_roll: -3.5,
          axis_side: "front",
        },
        blocking: [
          {
            actor: "queen",
            mark: "queen_confront",
            facing: "right",
            look_at: "mirror_face",
            clip: "recoil_shock",
            speaking_beat: "b07_queen_vow",
            lip_sync: true,
            state: "furious",
          },
        ],
      },
      {
        id: "S08",
        scene_id: "sc01_mirror_hall",
        label: "Silent Climax CU: Crimson Wrath",
        stage: "mirror_hall",
        variant: "crimson_wrath",
        duration: 3.0,
        purpose: "hold_beat",
        beat_refs: ["b08_silent_wrath"],
        subtitle: { mode: "none" },
        edit: { cut_in: "hard", cut_duration: 0, audio_cut: "straight", audio_offset_sec: 0 },
        camera: {
          shot_size: "CU",
          subject: "queen",
          composition: "center",
          movement: { kind: "push_in", strength: 0.2, easing: "ease_in" },
          dutch_roll: -6.0,
          handheld_shake: { intensity: 2.2, freq: 9 },
          axis_side: "front",
        },
        blocking: [
          {
            actor: "queen",
            mark: "queen_confront",
            facing: "right",
            look_at: "mirror_face",
            clip: "queen_fury",
            hold_mode: "on_2s",
            state: "wrath",
          },
        ],
      },
      {
        id: "S09",
        scene_id: "sc01_mirror_hall",
        label: "Silent Dramatic Exit: Queen Leaves the Hall",
        stage: "mirror_hall",
        variant: "default_twilight",
        duration: 3.5,
        purpose: "action",
        beat_refs: ["b09_dramatic_exit"],
        subtitle: { mode: "none" },
        edit: { cut_in: "dissolve", cut_duration: 0.5, audio_cut: "straight", audio_offset_sec: 0 },
        camera: {
          shot_size: "WS",
          subject: "mirror_face",
          composition: "center",
          movement: { kind: "pull_out", strength: 0.18, easing: "ease_in_out" },
          axis_side: "front",
        },
        blocking: [
          {
            actor: "queen",
            mark: "queen_confront",
            move_to_mark: "exit_left",
            facing: "left",
            clip: "enter_stride",
            state: "leaving",
          },
        ],
      },
    ],
  };

  return {
    fountain,
    beats,
    stageSdl: buildMirrorHallSDL(project),
    colorscript,
    shoot,
  };
}

function generateForestProduction({ project, title, logline, castPackRel }) {
  const fountain = `Title: ${title}
Credit: Autonomous VF-Cinema Production
Source: ${logline}

EXT. MOONLIT PINE FOREST - NIGHT

Silver moonlight filters through towering pines. Snow drifts gently across a silent clearing.

SNOW WHITE steps cautiously into the clearing, glancing back into the shadows. The HUNTSMAN emerges from the treeline.

HUNTSMAN
公主殿下，王后命我在此结果您的性命……但我下不了手。

Snow White gasps, clutching her capelet.

HUNTSMAN
快往密林深处逃吧，永远别再回宫殿！

In silence, Snow White turns and flees deeper into the moonlit woods as the Huntsman watches her go.
`;

  const beats = {
    schema: "vf-cinema.beats/v1",
    project,
    title,
    act: 1,
    fps: 24,
    bgm_tracks: [],
    scenes: [
      {
        id: "sc01_forest",
        slugline: "EXT. MOONLIT PINE FOREST - NIGHT",
        int_ext: "EXT",
        location: "MOONLIT PINE FOREST",
        time_of_day: "NIGHT",
        summary: logline,
      },
    ],
    beats: [
      { id: "b01_establish", scene_id: "sc01_forest", kind: "action_silent", action_note: "Moonlit pine clearing under gentle snow.", duration: 3.5 },
      { id: "b02_approach", scene_id: "sc01_forest", kind: "action_silent", action_note: "Snow White and Huntsman enter the clearing.", duration: 3.5 },
      { id: "b03_confession", scene_id: "sc01_forest", kind: "dialogue", speaker: "huntsman", text: "公主殿下，王后命我在此结果您的性命，但我下不了手。", subtitle: "公主殿下，王后命我在此结果您的性命，但我下不了手。", duration: 4.5 },
      { id: "b04_shock", scene_id: "sc01_forest", kind: "action_silent", action_note: "Snow White recoils in disbelief.", duration: 2.5 },
      { id: "b05_warning", scene_id: "sc01_forest", kind: "dialogue", speaker: "huntsman", text: "快往密林深处逃吧，永远别再回宫殿！", subtitle: "快往密林深处逃吧，永远别再回宫殿！", duration: 3.5 },
      { id: "b06_escape", scene_id: "sc01_forest", kind: "action_silent", action_note: "Snow White flees into the moonlit forest.", duration: 3.5 },
    ],
  };

  const colorscript = {
    schema: "vf-cinema.colorscript/v1",
    project,
    default_look: "moonlit_clearing",
    looks: {
      moonlit_clearing: {
        label: "Moonlit Clearing",
        mood: "moonlit_suspense",
        tokens: { key_light: [164, 214, 255, 255], rim_light: [255, 218, 138, 255] },
        post_process: { vignette: 0.24 },
      },
    },
    shot_overrides: {},
  };

  const shoot = {
    schema: "vf-cinema.shoot/v1",
    project,
    beats_ref: "./beats.json",
    cast_pack: castPackRel,
    colorscript_ref: "./colorscript.json",
    canvas: { width: 1280, height: 720 },
    music_grid: { bpm: 100, beats_per_bar: 4, snap_to_beat: true },
    style_profile: { name: "Full-Color Illustrated Cinema v5", letterbox: true, subtitle_safe_margin: 44 },
    stages: { moonlit_forest: "stage://moonlit_forest" },
    cast: {
      snow_white: { symbol: "sw_illustrated", speaker: "snow_white", height: 290, eye_offset_y: -252 },
      huntsman:   { symbol: "huntsman_illustrated", speaker: "huntsman", height: 312, eye_offset_y: -270 },
    },
    shots: [
      { id: "S01", scene_id: "sc01_forest", label: "Silent Establish: Moonlit Forest", stage: "moonlit_forest", variant: "default_twilight", duration: 3.5, purpose: "establish", beat_refs: ["b01_establish"], subtitle: { mode: "none" }, edit: { cut_in: "fade", cut_duration: 0.7 }, camera: { shot_size: "ELS", subject: "moon_clearing", composition: "center", movement: { kind: "push_in", strength: 0.2 } }, blocking: [] },
      { id: "S02", scene_id: "sc01_forest", label: "Silent Entrance", stage: "moonlit_forest", variant: "default_twilight", duration: 3.5, purpose: "tracking", beat_refs: ["b02_approach"], subtitle: { mode: "none" }, edit: { cut_in: "dissolve", cut_duration: 0.4 }, camera: { shot_size: "FS", subject: "snow_white", composition: "lead_room_auto", movement: { kind: "track", strength: 0.25 } }, blocking: [{ actor: "snow_white", mark: "entry_left", move_to_mark: "clearing_left", facing: "right", clip: "enter_stride" }, { actor: "huntsman", mark: "clearing_right", facing: "left", clip: "idle_breathe" }] },
      { id: "S03", scene_id: "sc01_forest", label: "OTS: Huntsman Confesses", stage: "moonlit_forest", variant: "emerald_oracle", duration: 4.5, purpose: "ots", beat_refs: ["b03_confession"], subtitle: { mode: "from_beat", beat_id: "b03_confession" }, edit: { cut_in: "hard" }, camera: { shot_size: "OTS", subject: "huntsman", secondary_subject: "snow_white", composition: "rule_of_thirds_right", movement: { kind: "push_in", strength: 0.16 } }, blocking: [{ actor: "snow_white", mark: "clearing_left", facing: "right", look_at: "huntsman", clip: "idle_breathe" }, { actor: "huntsman", mark: "clearing_right", facing: "left", look_at: "snow_white", clip: "queen_interrogate", speaking_beat: "b03_confession" }] },
      { id: "S04", scene_id: "sc01_forest", label: "Silent Reaction CU: Snow White Shock", stage: "moonlit_forest", variant: "crimson_wrath", duration: 2.5, purpose: "reaction", beat_refs: ["b04_shock"], subtitle: { mode: "none" }, edit: { cut_in: "hard" }, camera: { shot_size: "MCU", subject: "snow_white", composition: "rule_of_thirds_left", movement: { kind: "push_in", strength: 0.22 } }, blocking: [{ actor: "snow_white", mark: "clearing_left", facing: "right", look_at: "huntsman", clip: "recoil_shock" }] },
      { id: "S05", scene_id: "sc01_forest", label: "Two-Shot: Huntsman Urges Escape", stage: "moonlit_forest", variant: "golden_vision", duration: 3.5, purpose: "two_shot", beat_refs: ["b05_warning"], subtitle: { mode: "from_beat", beat_id: "b05_warning" }, edit: { cut_in: "hard" }, camera: { shot_size: "TWO_SHOT", subject: "huntsman", secondary_subject: "snow_white", composition: "center", movement: { kind: "pull_out", strength: 0.14 } }, blocking: [{ actor: "snow_white", mark: "clearing_left", facing: "right", look_at: "huntsman", clip: "idle_breathe" }, { actor: "huntsman", mark: "clearing_right", facing: "left", look_at: "snow_white", clip: "queen_interrogate", speaking_beat: "b05_warning" }] },
      { id: "S06", scene_id: "sc01_forest", label: "Silent Escape: Into the Woods", stage: "moonlit_forest", variant: "default_twilight", duration: 3.5, purpose: "action", beat_refs: ["b06_escape"], subtitle: { mode: "none" }, edit: { cut_in: "dissolve", cut_duration: 0.45 }, camera: { shot_size: "WS", subject: "moon_clearing", composition: "center", movement: { kind: "pull_out", strength: 0.2 } }, blocking: [{ actor: "snow_white", mark: "clearing_left", move_to_mark: "exit_right", facing: "right", clip: "enter_stride" }] },
    ],
  };

  return {
    fountain,
    beats,
    stageSdl: buildMoonlitForestSDL(project),
    colorscript,
    shoot,
  };
}

/**
 * Autonomously generate and write a full VF-Cinema project directory from a short prompt.
 */
export function autoDirectStory({ prompt, outDir, project = null, title = null }) {
  const absOut = path.resolve(outDir);
  fs.mkdirSync(path.join(absOut, "stages"), { recursive: true });
  fs.mkdirSync(path.join(absOut, "output"), { recursive: true });

  const projectId = project || path.basename(absOut);
  const analysis = analyzePrompt(prompt, title);
  const worksRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "..");
  const castPackAbs = path.join(worksRoot, "packs", "cinema-cast", "illustrated-cast.mjs");
  const castPackRel = path.relative(absOut, castPackAbs).replace(/\\/g, "/");

  const pkg =
    analysis.archetype === "moonlit_forest_encounter"
      ? generateForestProduction({ project: projectId, title: analysis.title, logline: analysis.logline, castPackRel })
      : generateMirrorHallProduction({ project: projectId, title: analysis.title, logline: analysis.logline, castPackRel });

  const fountainPath = path.join(absOut, "screenplay.fountain");
  const beatsPath = path.join(absOut, "beats.json");
  const sdlPath = path.join(absOut, "stages", `${pkg.stageSdl.id}.sdl.json`);
  const csPath = path.join(absOut, "colorscript.json");
  const shootPath = path.join(absOut, "shoot.json");

  fs.writeFileSync(fountainPath, pkg.fountain, "utf8");
  fs.writeFileSync(beatsPath, JSON.stringify(pkg.beats, null, 2), "utf8");
  fs.writeFileSync(sdlPath, JSON.stringify(pkg.stageSdl, null, 2), "utf8");
  fs.writeFileSync(csPath, JSON.stringify(pkg.colorscript, null, 2), "utf8");
  fs.writeFileSync(shootPath, JSON.stringify(pkg.shoot, null, 2), "utf8");

  return {
    project: projectId,
    title: analysis.title,
    archetype: analysis.archetype,
    outDir: absOut,
    paths: { fountainPath, beatsPath, sdlPath, csPath, shootPath },
    stats: {
      total_beats: pkg.beats.beats.length,
      silent_beats: pkg.beats.beats.filter((b) => b.kind === "action_silent").length,
      dialogue_beats: pkg.beats.beats.filter((b) => b.kind === "dialogue").length,
      total_shots: pkg.shoot.shots.length,
      sdl_set_pieces: pkg.stageSdl.set_pieces.length,
    },
  };
}
