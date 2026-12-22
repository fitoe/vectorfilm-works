/**
 * VF-Contracts: Canonical Scene Intermediate Representation (Canonical Scene IR v1)
 * (`framework/contracts/canonical-scene-ir.mjs`)
 *
 * Single Source of Truth (OpenUSD-inspired) shared across Executive Director, 1st AD,
 * Staged Production Pipeline, Surgical Auto-Heal, Turnaround/Disney-12, OTIO/FCPXML,
 * and the Rust VectorFilm Engine.
 *
 * Eliminates legacy field fragmentation (`z_index` vs `transform.z`, `visible` vs
 * `transform.opacity`, `placed_actors` vs `actors`, `biome` vs `location`).
 */
import { z } from "zod";

export const CANONICAL_IR_VERSION = "vf-ir/1.0";

export const CanonicalTransformSchema = z.object({
  position: z.tuple([z.number(), z.number()]).default([0, 0]),
  scale: z.tuple([z.number(), z.number()]).default([1, 1]),
  rotation: z.number().default(0),
  opacity: z.number().min(0).max(1).default(1),
  z: z.number().default(0),
});

export const CanonicalLayerSchema = z
  .object({
    id: z.string().min(1),
    slot: z.string().optional(),
    anatomy_role: z.string().optional(),
    pose: z.string().optional(),
    transform: CanonicalTransformSchema.default({
      position: [0, 0],
      scale: [1, 1],
      rotation: 0,
      opacity: 1,
      z: 0,
    }),
    bounds: z
      .object({
        minX: z.number(),
        maxX: z.number(),
        minY: z.number(),
        maxY: z.number(),
      })
      .optional(),
    deform: z.record(z.string(), z.any()).optional(),
  })
  .passthrough();

export const CanonicalShotSchema = z
  .object({
    id: z.string().min(1),
    scene_id: z.string().default("sc01"),
    duration: z.number().positive().default(2.5),
    location: z.string().default("default_stage"),
    time_of_day: z.string().optional(),
    mood: z.string().default("neutral"),
    intensity: z.number().min(0).max(1).optional(),
    shot_size: z.string().default("MS"),
    is_hero_moment: z.boolean().optional(),
    camera: z.record(z.string(), z.any()).default({ zoom: 1.0 }),
    actors: z.array(z.any()).default([]),
    layers: z.array(CanonicalLayerSchema).default([]),
    narration: z.string().optional(),
    subtitle: z.string().optional(),
    dialogue: z.string().optional(),
    exit_direction: z.enum(["left", "right", "up", "down"]).optional(),
    entry_direction: z.enum(["left", "right", "up", "down"]).optional(),
    wardrobe_map: z.record(z.string(), z.string()).optional(),
    turnaround_view: z.string().optional(),
    relative_yaw_deg: z.number().optional(),
    vfx: z.string().optional(),
  })
  .passthrough();

export const CanonicalSceneIRSchema = z
  .object({
    ir_version: z.literal(CANONICAL_IR_VERSION).default(CANONICAL_IR_VERSION),
    id: z.string().min(1).default("untitled_film"),
    title: z.string().default("Untitled Film"),
    pipeline_route: z.string().default("rig3d_to_vector"),
    fps: z.number().positive().default(24),
    canvas: z
      .object({
        width: z.number().positive().default(1280),
        height: z.number().positive().default(720),
      })
      .default({ width: 1280, height: 720 }),
    shots: z.array(CanonicalShotSchema).default([]),
    audio_tracks: z.array(z.record(z.string(), z.any())).default([]),
  })
  .passthrough();

/**
 * Losslessly normalizes legacy / heterogeneous scene documents into Canonical Scene IR v1.
 * Synchronizes legacy aliases (`z_index` -> `transform.z`, `visible: false` -> `transform.opacity: 0`,
 * `placed_actors` -> `actors`, `biome` -> `location`, `role` -> `anatomy_role`).
 */
export function normalizeToCanonicalIR(rawDoc = {}) {
  const doc = structuredClone(rawDoc || {});
  const id = String(doc.id || doc.slug || doc.title || "untitled_film")
    .trim()
    .replace(/\s+/g, "_");

  const normalizedShots = (doc.shots || []).map((rawShot, idx) => {
    const sh = { ...rawShot };
    sh.id = String(sh.id || sh.shot_id || `S${String(idx + 1).padStart(2, "0")}`);
    sh.scene_id = String(sh.scene_id || sh.sceneId || "sc01");
    sh.duration = Number(sh.duration || 2.5);
    sh.location = String(sh.location || sh.biome || sh.stage || "default_stage");
    sh.mood = String(sh.mood || "neutral");
    sh.shot_size = String(sh.shot_size || sh.size || "MS");
    sh.camera = sh.camera && typeof sh.camera === "object" ? { ...sh.camera } : { zoom: 1.0 };

    // Unify actors / placed_actors
    if (!Array.isArray(sh.actors)) {
      sh.actors = Array.isArray(sh.placed_actors) ? sh.placed_actors : [];
    }

    // Unify layer transform fields (`z_index` -> `transform.z`, `visible` -> `transform.opacity`)
    sh.layers = (sh.layers || []).map((rawLayer, lIdx) => {
      const layer = { ...rawLayer };
      layer.id = String(layer.id || `layer_${lIdx}`);
      if (!layer.anatomy_role && layer.role) {
        layer.anatomy_role = String(layer.role);
      }
      const rawTf = layer.transform && typeof layer.transform === "object" ? layer.transform : {};
      const z =
        typeof rawTf.z === "number"
          ? rawTf.z
          : typeof layer.z_index === "number"
            ? layer.z_index
            : 0;
      const opacity =
        typeof rawTf.opacity === "number"
          ? rawTf.opacity
          : layer.visible === false
            ? 0
            : 1;
      layer.transform = {
        position: Array.isArray(rawTf.position) && rawTf.position.length === 2 ? rawTf.position : [0, 0],
        scale: Array.isArray(rawTf.scale) && rawTf.scale.length === 2 ? rawTf.scale : [1, 1],
        rotation: typeof rawTf.rotation === "number" ? rawTf.rotation : 0,
        opacity,
        z,
      };
      // Keep z_index mirrored for backward-compat readers without diverging from transform.z
      layer.z_index = z;
      return layer;
    });

    return sh;
  });

  const candidate = {
    ...doc,
    ir_version: CANONICAL_IR_VERSION,
    id,
    title: String(doc.title || id),
    pipeline_route: String(doc.pipeline_route || "rig3d_to_vector"),
    fps: Number(doc.fps || 24),
    canvas: {
      width: Number(doc.canvas?.width || 1280),
      height: Number(doc.canvas?.height || 720),
    },
    shots: normalizedShots,
    audio_tracks: Array.isArray(doc.audio_tracks) ? doc.audio_tracks : [],
  };

  return CanonicalSceneIRSchema.parse(candidate);
}

/**
 * Validates whether a document strictly conforms to Canonical Scene IR v1.
 */
export function validateCanonicalIR(doc) {
  const res = CanonicalSceneIRSchema.safeParse(doc);
  if (res.success) {
    return { valid: true, errors: [], data: res.data };
  }
  return {
    valid: false,
    errors: res.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`),
    data: null,
  };
}
