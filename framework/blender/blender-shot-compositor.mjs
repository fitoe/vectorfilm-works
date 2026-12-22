/**
 * VF-Blender: Canonical Scene IR -> BlenderCLI 5.4+ 3D-to-2D Cel Shot Compositor
 * (`framework/blender/blender-shot-compositor.mjs`)
 *
 * Translates Canonical Scene IR v1 shots (shot_size, mood, actors, dialogue, relative_yaw_deg)
 * into persistent BlenderCLI `--stream` 2D cel + Freestyle ink PNG character layers with
 * transparent RGBA alpha, ready for pure-2D background compositing and final export.
 */
import fs from "node:fs";
import path from "node:path";
import { normalizeToCanonicalIR } from "../contracts/canonical-scene-ir.mjs";
import { BlenderStreamWorker } from "./blender-stream-client.mjs";

const MOOD_TO_EXPRESSION = {
  happy: "happy",
  joy: "happy",
  joyful: "happy",
  warm: "happy",
  hopeful: "happy",
  triumphant: "happy",
  angry: "angry",
  furious: "angry",
  tense: "angry",
  dark: "angry",
  menacing: "angry",
  sad: "sad",
  melancholy: "sad",
  grief: "sad",
  tragic: "sad",
  lonely: "sad",
  surprised: "surprised",
  shock: "surprised",
  wonder: "surprised",
  awe: "surprised",
  fear: "surprised",
  calm: "relaxed",
  peaceful: "relaxed",
  gentle: "relaxed",
  serene: "relaxed",
};

const VISEME_CYCLE = ["aa", "oh", "ee", "ih", "ou"];

export function mapMoodToVrmExpression(mood = "neutral") {
  const key = String(mood || "neutral").trim().toLowerCase();
  for (const [k, expr] of Object.entries(MOOD_TO_EXPRESSION)) {
    if (key.includes(k)) return expr;
  }
  return "neutral";
}

export function mapShotToBlenderSpec(shot, opts = {}) {
  const actor = (shot.actors && shot.actors[0]) || {};
  const actorId = typeof actor === "string" ? actor : actor.id || actor.name || "lead";
  const modelMap = opts.vrmByActor || {};
  const modelPath =
    (typeof actor === "object" && actor.vrm_path) ||
    modelMap[actorId] ||
    opts.defaultVrmPath;

  if (!modelPath) {
    throw new Error(`No VRM/GLB model path configured for actor '${actorId}' in shot '${shot.id}'.`);
  }

  const moodExpr = mapMoodToVrmExpression(shot.mood);
  const hasDialogue = Boolean(shot.dialogue && String(shot.dialogue).trim());
  const shotIndex = Number(opts.shotIndex || 0);
  const viseme = hasDialogue ? VISEME_CYCLE[shotIndex % VISEME_CYCLE.length] : "none";

  const pose =
    (typeof actor === "object" && actor.pose) ||
    (hasDialogue ? "talk" : shot.is_hero_moment ? "hero" : "gesture");

  const yaw =
    shot.relative_yaw_deg ??
    (typeof actor === "object" ? actor.yaw : undefined) ??
    (shotIndex % 2 === 0 ? 14 : -14);

  return {
    shot_id: shot.id,
    actor_id: actorId,
    model_path: path.resolve(modelPath),
    out_png: path.resolve(opts.outDir, `${shot.id}_${actorId}_cel2d.png`),
    pose,
    phase: Number(opts.phase ?? (shotIndex * 0.17) % 1),
    expression: (typeof actor === "object" && actor.expression) || moodExpr,
    expression_weight: Number(shot.intensity ?? 0.85),
    viseme,
    viseme_weight: hasDialogue ? 0.65 : 0.0,
    blink: 0.0,
    yaw: Number(yaw),
    pitch: Number(shot.camera?.pitch ?? 3),
    shot_size: String(shot.shot_size || "MS").toUpperCase(),
    width: Number(opts.width ?? 1280),
    height: Number(opts.height ?? 720),
    line_thickness: Number(opts.lineThickness ?? 1.45),
    transparent: true,
  };
}

/**
 * Renders every shot in a Canonical Scene IR document through a single persistent
 * BlenderCLI 5.4+ `--stream` worker, returning an enriched Canonical IR + manifest.
 */
export async function renderCanonicalShotsWithBlender(rawDoc, opts = {}) {
  const ir = normalizeToCanonicalIR(rawDoc);
  const outDir = path.resolve(opts.outDir || path.join(process.cwd(), "outputs", `${ir.id}-blender2d`));
  fs.mkdirSync(outDir, { recursive: true });

  const worker = opts.worker || new BlenderStreamWorker({ blenderBin: opts.blenderBin });
  const ownsWorker = !opts.worker;
  const renderedShots = [];

  try {
    await worker.start();
    for (let i = 0; i < ir.shots.length; i++) {
      const shot = ir.shots[i];
      const spec = mapShotToBlenderSpec(shot, {
        ...opts,
        outDir,
        shotIndex: i,
        width: opts.width ?? ir.canvas.width,
        height: opts.height ?? ir.canvas.height,
      });
      const result = await worker.renderShot(spec);
      renderedShots.push({
        shot_id: shot.id,
        actor_id: spec.actor_id,
        shot_size: spec.shot_size,
        pose: spec.pose,
        expression: spec.expression,
        viseme: spec.viseme,
        out_png: result.out_png,
        render_ms: result.render_ms,
        model_cached: result.model_cached,
        constraints_solved: result.constraints_solved,
        expressions_applied: result.expressions_applied,
        blender_version: result.blender_version,
      });

      // Attach pure-2D transparent character cel layer to Canonical Scene IR shot
      shot.layers = shot.layers || [];
      shot.layers.push({
        id: `cel2d_${spec.actor_id}`,
        slot: "character_cel_2d",
        kind: "image",
        src: result.out_png,
        render_backend: "blender_cli_cel_2d",
        pose: spec.pose,
        expression: spec.expression,
        transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 20 },
      });
    }
  } finally {
    if (ownsWorker) {
      await worker.close();
    }
  }

  const manifest = {
    ir_id: ir.id,
    render_backend: "blender_cli_cel_2d",
    out_dir: outDir,
    shot_count: renderedShots.length,
    total_render_ms: Math.round(renderedShots.reduce((s, r) => s + (r.render_ms || 0), 0)),
    shots: renderedShots,
  };
  const manifestPath = path.join(outDir, "blender-2d-layers.manifest.json");
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");

  return { ir, manifest, manifestPath };
}
