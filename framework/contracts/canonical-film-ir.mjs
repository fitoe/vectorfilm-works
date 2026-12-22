/**
 * FilmOS Contracts: Render-Agnostic Canonical Film Intermediate Representation (CFIR v2)
 * (`framework/contracts/canonical-film-ir.mjs`)
 *
 * OpenUSD + OpenTimelineIO inspired universal film production contract.
 * Strictly prohibits 2D/3D rendering primitives (no SVG `<path>`, no `vtracer`, no `.vrm` bone names,
 * no WebGL shaders). Expresses ONLY pure cinema semantics:
 *   1. Cast & Wardrobe Semantic Specs
 *   2. Stage, Atmosphere & Color-Script Lighting Specs
 *   3. Cinematography (Shot Size, Focal Length, Camera Angles & Move Curves)
 *   4. Spatial Blocking & Acting Performance + Millisecond Lip-Sync Viseme Tracks
 *   5. Editorial & Broadcast Master Audio Manifest
 */
import { z } from "zod";

export const CFIR_VERSION = "cfir/2.0";

export const SHOT_SIZE_FOCAL_MM = Object.freeze({
  ELS: 24,
  WS: 28,
  FS: 35,
  MLS: 45,
  MS: 50,
  OTS: 55,
  MCU: 65,
  CU: 85,
  ECU: 105,
});

const VISEME_POOL = ["aa", "oh", "ee", "ih", "ou"];

/**
 * Generates a deterministic millisecond-accurate lip-sync viseme track from spoken dialogue/narration
 * so any external 2D or 3D visual engine receives ready-to-animate mouth keyframes.
 */
export function synthesizeVisemeTrackFromText(text, durationSec = 2.5, startOffsetSec = 0.12) {
  const clean = String(text || "").replace(/[\s\p{P}]+/gu, "");
  if (!clean) return [];

  const usableDur = Math.max(0.35, Number(durationSec) - startOffsetSec - 0.18);
  const syllableCount = Math.min(Math.max(2, clean.length), Math.max(3, Math.floor(usableDur * 6.5)));
  const step = usableDur / syllableCount;
  const track = [];

  for (let i = 0; i < syllableCount; i++) {
    const code = clean.charCodeAt(i % clean.length);
    const viseme = VISEME_POOL[code % VISEME_POOL.length];
    const tOpen = Number((startOffsetSec + i * step).toFixed(3));
    const weight = Number((0.58 + ((code % 5) * 0.08)).toFixed(2));
    track.push({ t: tOpen, viseme, weight });
    // Brief micro-closure between syllables for crisp anime/3D articulation
    if (step >= 0.18) {
      track.push({ t: Number((tOpen + step * 0.72).toFixed(3)), viseme: "neutral", weight: 0.1 });
    }
  }
  track.push({ t: Number(Math.min(durationSec - 0.04, startOffsetSec + usableDur).toFixed(3)), viseme: "neutral", weight: 0 });
  return track;
}

export const CfirCastMemberSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  archetype: z.string().default("protagonist"),
  body_profile: z.string().default("standard_adult"),
  default_wardrobe: z.string().default("default"),
  voice_preset: z.string().default("narrator_warm"),
});

export const CfirStageSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  time_of_day: z.string().default("day"),
  weather: z.string().default("clear"),
  acoustic_space: z.string().default("exterior"),
  lighting: z.object({
    key_azimuth_deg: z.number().default(35),
    key_elevation_deg: z.number().default(45),
    color_temp_k: z.number().default(5600),
    contrast_ratio: z.number().default(2.5),
    lut_preset: z.string().default("storybook_gouache"),
  }).default({}),
});

export const CfirCameraSchema = z.object({
  yaw_deg: z.number().default(0),
  pitch_deg: z.number().default(2),
  roll_deg: z.number().default(0),
  zoom_start: z.number().positive().default(1.0),
  zoom_end: z.number().positive().default(1.04),
  pan_start: z.tuple([z.number(), z.number()]).default([0, 0]),
  pan_end: z.tuple([z.number(), z.number()]).default([0, 0]),
  movement: z.enum(["static", "push_in", "pull_out", "pan_horizontal", "tilt_vertical", "orbit_3d", "handheld_subtle"]).default("push_in"),
});

export const CfirBlockingItemSchema = z.object({
  actor_id: z.string().min(1),
  // Normalized stage coordinates: x in [-1..1] (left..right), depth in [0..1] (foreground..background), elevation in [0..1]
  stage_pos: z.tuple([z.number(), z.number(), z.number()]).default([0, 0.35, 0]),
  facing_yaw_deg: z.number().default(0),
  wardrobe: z.string().default("default"),
  prop_in_hand: z.string().nullable().default(null),
});

export const CfirVisemeKeyframeSchema = z.object({
  t: z.number().min(0),
  viseme: z.enum(["neutral", "aa", "ih", "ou", "ee", "oh"]),
  weight: z.number().min(0).max(1),
});

export const CfirActingItemSchema = z.object({
  actor_id: z.string().min(1),
  action: z.string().default("idle"),
  emotion: z.string().default("neutral"),
  intensity: z.number().min(0).max(1).default(0.65),
  look_target: z.string().default("camera"),
  lip_sync_visemes: z.array(CfirVisemeKeyframeSchema).default([]),
});

export const CfirShotSchema = z.object({
  id: z.string().min(1),
  scene_id: z.string().default("sc01"),
  stage_id: z.string().default("default_stage"),
  duration: z.number().positive().default(2.5),
  time_of_day: z.string().default("day"),
  mood: z.string().default("neutral"),
  intensity: z.number().min(0).max(1).default(0.6),
  shot_size: z.string().default("MS"),
  lens_mm: z.number().positive().default(50),
  is_hero_moment: z.boolean().default(false),
  camera: CfirCameraSchema.default({}),
  blocking: z.array(CfirBlockingItemSchema).default([]),
  acting: z.array(CfirActingItemSchema).default([]),
  speaker_id: z.string().nullable().default(null),
  dialogue: z.string().default(""),
  narration: z.string().default(""),
  subtitle: z.string().default(""),
  vfx_cue: z.string().nullable().default(null),
  sfx_cues: z.array(z.string()).default([]),
  entry_direction: z.enum(["left", "right", "up", "down"]).optional(),
  exit_direction: z.enum(["left", "right", "up", "down"]).optional(),
});

export const CanonicalFilmIRSchema = z.object({
  ir_version: z.literal(CFIR_VERSION).default(CFIR_VERSION),
  id: z.string().min(1),
  title: z.string().min(1),
  fps: z.number().positive().default(24),
  aspect_ratio: z.string().default("16:9"),
  canvas: z.object({
    width: z.number().positive().default(1280),
    height: z.number().positive().default(720),
  }).default({ width: 1280, height: 720 }),
  cast: z.array(CfirCastMemberSchema).default([]),
  stages: z.array(CfirStageSchema).default([]),
  shots: z.array(CfirShotSchema).default([]),
  director_notes: z.record(z.string(), z.any()).default({}),
  editorial: z.object({
    otio_file: z.string().nullable().default(null),
    fcpxml_file: z.string().nullable().default(null),
    lut_file: z.string().nullable().default(null),
    master_audio_file: z.string().nullable().default(null),
  }).default({}),
});

/**
 * Compiles any raw screenplay / story / legacy scene JSON into a 100% render-agnostic Canonical Film IR v2 document,
 * stripping out any legacy 2D SVG paths or 3D mesh fields while enriching cinematography & lip-sync tracks.
 */
export function compileToCanonicalFilmIR(rawInput = {}) {
  const id = String(rawInput.id || rawInput.slug || rawInput.title || "untitled_film")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\u4e00-\u9fa5-]+/gi, "_");

  const castMap = new Map();
  for (const c of rawInput.cast || rawInput.characters || []) {
    const cid = String(c.id || c.name || "actor").trim();
    castMap.set(cid, {
      id: cid,
      name: String(c.name || cid),
      archetype: String(c.archetype || c.role || "character"),
      body_profile: String(c.body_profile || "standard_adult"),
      default_wardrobe: String(c.default_wardrobe || c.wardrobe || "default"),
      voice_preset: String(c.voice_preset || c.voice || "narrator_warm"),
    });
  }

  const stageMap = new Map();
  for (const st of rawInput.stages || rawInput.locations || []) {
    const sid = String(st.id || st.name || "default_stage").trim();
    stageMap.set(sid, {
      id: sid,
      name: String(st.name || sid),
      time_of_day: String(st.time_of_day || "day"),
      weather: String(st.weather || "clear"),
      acoustic_space: String(st.acoustic_space || st.id || "exterior"),
      lighting: {
        key_azimuth_deg: Number(st.lighting?.key_azimuth_deg ?? 35),
        key_elevation_deg: Number(st.lighting?.key_elevation_deg ?? 45),
        color_temp_k: Number(st.lighting?.color_temp_k ?? 5600),
        contrast_ratio: Number(st.lighting?.contrast_ratio ?? 2.5),
        lut_preset: String(st.lighting?.lut_preset || rawInput.lut_preset || "storybook_gouache"),
      },
    });
  }

  const shots = (rawInput.shots || []).map((sh, idx) => {
    const shotId = String(sh.id || sh.shot_id || `S${String(idx + 1).padStart(2, "0")}`);
    const stageId = String(sh.stage_id || sh.location || sh.biome || "default_stage");
    const timeOfDay = String(sh.time_of_day || stageMap.get(stageId)?.time_of_day || "day");
    if (!stageMap.has(stageId)) {
      stageMap.set(stageId, {
        id: stageId,
        name: stageId.replace(/_/g, " "),
        time_of_day: timeOfDay,
        weather: "clear",
        acoustic_space: stageId,
        lighting: {
          key_azimuth_deg: 35,
          key_elevation_deg: 45,
          color_temp_k: timeOfDay === "night" ? 4100 : 5600,
          contrast_ratio: timeOfDay === "night" ? 3.4 : 2.4,
          lut_preset: timeOfDay === "night" ? "teal_orange_noir" : "storybook_gouache",
        },
      });
    }

    const shotSize = String(sh.shot_size || sh.size || "MS").toUpperCase();
    const lensMm = Number(sh.lens_mm || SHOT_SIZE_FOCAL_MM[shotSize] || 50);
    const duration = Math.max(0.5, Number(sh.duration || 2.5));
    const mood = String(sh.mood || "neutral");
    const intensity = Math.max(0, Math.min(1, Number(sh.intensity ?? 0.65)));

    const rawActors = Array.isArray(sh.blocking)
      ? sh.blocking
      : Array.isArray(sh.actors)
        ? sh.actors
        : Array.isArray(sh.placed_actors)
          ? sh.placed_actors
          : [];

    const blocking = [];
    const acting = [];
    const dialogue = String(sh.dialogue || "").trim();
    const narration = String(sh.narration || "").trim();
    const subtitle = String(sh.subtitle || dialogue || narration || "").trim();
    const speakerId = sh.speaker_id || (dialogue && rawActors[0] ? (typeof rawActors[0] === "string" ? rawActors[0] : rawActors[0].actor_id || rawActors[0].id) : null);

    rawActors.forEach((rawAct, aIdx) => {
      const actorObj = typeof rawAct === "string" ? { id: rawAct } : (rawAct || {});
      const actorId = String(actorObj.actor_id || actorObj.id || actorObj.name || `actor_${aIdx + 1}`);
      if (!castMap.has(actorId)) {
        castMap.set(actorId, {
          id: actorId,
          name: actorId.replace(/_/g, " "),
          archetype: aIdx === 0 ? "lead" : "supporting",
          body_profile: "standard_adult",
          default_wardrobe: String(sh.wardrobe_map?.[actorId] || actorObj.wardrobe || "default"),
          voice_preset: "narrator_warm",
        });
      }
      const defaultX = rawActors.length === 1 ? 0 : Number((-0.42 + (aIdx / Math.max(1, rawActors.length - 1)) * 0.84).toFixed(2));
      const pos = Array.isArray(actorObj.stage_pos) && actorObj.stage_pos.length >= 2
        ? [Number(actorObj.stage_pos[0]), Number(actorObj.stage_pos[1]), Number(actorObj.stage_pos[2] ?? 0)]
        : [defaultX, Number((0.3 + aIdx * 0.12).toFixed(2)), 0];

      blocking.push({
        actor_id: actorId,
        stage_pos: pos,
        facing_yaw_deg: Number(actorObj.facing_yaw_deg ?? actorObj.yaw ?? sh.relative_yaw_deg ?? (aIdx % 2 === 0 ? 15 : -15)),
        wardrobe: String(sh.wardrobe_map?.[actorId] || actorObj.wardrobe || castMap.get(actorId).default_wardrobe),
        prop_in_hand: actorObj.prop_in_hand || actorObj.prop || null,
      });

      const isSpeaking = speakerId === actorId && Boolean(dialogue);
      acting.push({
        actor_id: actorId,
        action: String(actorObj.action || actorObj.pose || (isSpeaking ? "talk" : "idle")),
        emotion: String(actorObj.emotion || actorObj.expression || mood),
        intensity,
        look_target: String(actorObj.look_target || (rawActors.length > 1 && aIdx === 0 ? "co_star" : "camera")),
        lip_sync_visemes: isSpeaking ? synthesizeVisemeTrackFromText(dialogue, duration) : [],
      });
    });

    // Merge any explicit acting entries provided on the raw shot
    if (Array.isArray(sh.acting) && sh.acting.length > 0 && rawActors.length === 0) {
      for (const act of sh.acting) {
        acting.push({
          actor_id: String(act.actor_id || "lead"),
          action: String(act.action || "idle"),
          emotion: String(act.emotion || mood),
          intensity: Number(act.intensity ?? intensity),
          look_target: String(act.look_target || "camera"),
          lip_sync_visemes: Array.isArray(act.lip_sync_visemes) && act.lip_sync_visemes.length > 0
            ? act.lip_sync_visemes
            : (dialogue ? synthesizeVisemeTrackFromText(dialogue, duration) : []),
        });
      }
    }

    const rawCam = sh.camera || {};
    const zoomStart = typeof rawCam.zoom === "number" ? rawCam.zoom : Number(rawCam.zoom_start ?? 1.0);
    const zoomEnd = Number(rawCam.zoom_end ?? (sh.is_hero_moment ? Number((zoomStart * 1.1).toFixed(2)) : Number((zoomStart * 1.04).toFixed(2))));
    const movement = rawCam.movement || (zoomEnd > zoomStart + 0.02 ? "push_in" : zoomEnd < zoomStart - 0.02 ? "pull_out" : "static");

    const compiledShot = {
      id: shotId,
      scene_id: String(sh.scene_id || "sc01"),
      stage_id: stageId,
      duration,
      time_of_day: timeOfDay,
      mood,
      intensity,
      shot_size: shotSize,
      lens_mm: lensMm,
      is_hero_moment: Boolean(sh.is_hero_moment),
      camera: {
        yaw_deg: Number(rawCam.yaw_deg ?? sh.relative_yaw_deg ?? 0),
        pitch_deg: Number(rawCam.pitch_deg ?? rawCam.pitch ?? 2),
        roll_deg: Number(rawCam.roll_deg ?? rawCam.roll ?? 0),
        zoom_start: zoomStart,
        zoom_end: zoomEnd,
        pan_start: Array.isArray(rawCam.pan_start) ? rawCam.pan_start : [0, 0],
        pan_end: Array.isArray(rawCam.pan_end) ? rawCam.pan_end : [0, 0],
        movement,
      },
      blocking,
      acting,
      speaker_id: speakerId,
      dialogue,
      narration,
      subtitle,
      vfx_cue: sh.vfx_cue || sh.vfx || null,
      sfx_cues: Array.isArray(sh.sfx_cues) ? sh.sfx_cues : [],
    };
    if (sh.entry_direction) compiledShot.entry_direction = sh.entry_direction;
    if (sh.exit_direction) compiledShot.exit_direction = sh.exit_direction;
    return compiledShot;
  });

  return CanonicalFilmIRSchema.parse({
    ir_version: CFIR_VERSION,
    id,
    title: String(rawInput.title || rawInput.id || "Untitled Film"),
    fps: Number(rawInput.fps || 24),
    aspect_ratio: String(rawInput.aspect_ratio || "16:9"),
    canvas: {
      width: Number(rawInput.canvas?.width || 1280),
      height: Number(rawInput.canvas?.height || 720),
    },
    cast: [...castMap.values()],
    stages: [...stageMap.values()],
    shots,
    director_notes: rawInput.director_notes || {},
    editorial: rawInput.editorial || {},
  });
}
