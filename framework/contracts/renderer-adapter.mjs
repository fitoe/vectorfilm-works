/**
 * FilmOS Contracts: External Visual Renderer Capability Handshake & UFP Handoff Protocol
 * (`framework/contracts/renderer-adapter.mjs`)
 *
 * Bridges the pure Film Industry Production Framework (`StudioCore / FilmOS`) with ANY
 * physically separate 2D or 3D visual rendering framework repository via:
 *   1. `RendererCapabilityManifest`: Declares what camera degrees-of-freedom & acting modes
 *      the downstream 2D or 3D framework supports so Cinematography never prescribes impossible shots.
 *   2. `exportUniversalFilmPackage`: Exports a self-contained Universal Film Package (`UFP`) directory
 *      (`ufp.manifest.json`, `film.cfir.json`, `cast.json`, `stages.json`, `.otio`, `.fcpxml`, `.cube`, `audio/`).
 *   3. `invokeExternalRendererCli`: Invokes an external standalone 2D/3D engine CLI over the UFP folder.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { z } from "zod";
import { CanonicalFilmIRSchema, compileToCanonicalFilmIR } from "./canonical-film-ir.mjs";
import { exportOpenUsdFilmPackage } from "./openusd-exporter.mjs";

export const RendererCapabilitySchema = z.object({
  engine_id: z.string().min(1).default("previs-leica-reel"),
  dimension_mode: z.enum(["previs_wireframe", "2d_planes", "2.5d_parallax", "3d_full"]).default("previs_wireframe"),
  camera_capabilities: z.object({
    free_3d_orbit: z.boolean().default(true),
    allowed_yaw_angles_deg: z.array(z.number()).nullable().default(null),
    allowed_pitch_range_deg: z.tuple([z.number(), z.number()]).default([-65, 65]),
    zoom_and_pan: z.boolean().default(true),
  }).default({}),
  acting_capabilities: z.object({
    continuous_locomotion: z.boolean().default(true),
    pose_hold_and_transition: z.boolean().default(true),
    lip_sync_visemes: z.array(z.string()).default(["neutral", "aa", "ih", "ou", "ee", "oh"]),
  }).default({}),
  output_formats: z.array(z.string()).default(["mp4_clips", "png_frames"]),
});

export const BUILTIN_CAPABILITY_PROFILES = Object.freeze({
  previs: RendererCapabilitySchema.parse({
    engine_id: "filmos-builtin-previs",
    dimension_mode: "previs_wireframe",
    camera_capabilities: { free_3d_orbit: true, allowed_yaw_angles_deg: null, allowed_pitch_range_deg: [-60, 60], zoom_and_pan: true },
  }),
  stage_2d: RendererCapabilitySchema.parse({
    engine_id: "external-2d-stage-engine",
    dimension_mode: "2.5d_parallax",
    camera_capabilities: {
      free_3d_orbit: false,
      allowed_yaw_angles_deg: [-45, -25, 0, 25, 45],
      allowed_pitch_range_deg: [-10, 10],
      zoom_and_pan: true,
    },
    acting_capabilities: {
      continuous_locomotion: false,
      pose_hold_and_transition: true,
      lip_sync_visemes: ["neutral", "aa", "ih", "ou", "ee", "oh"],
    },
    output_formats: ["webp_layers", "mp4_clips"],
  }),
  stage_3d: RendererCapabilitySchema.parse({
    engine_id: "external-3d-stage-engine",
    dimension_mode: "3d_full",
    camera_capabilities: {
      free_3d_orbit: true,
      allowed_yaw_angles_deg: null,
      allowed_pitch_range_deg: [-75, 75],
      zoom_and_pan: true,
    },
    acting_capabilities: {
      continuous_locomotion: true,
      pose_hold_and_transition: true,
      lip_sync_visemes: ["neutral", "aa", "ih", "ou", "ee", "oh"],
    },
    output_formats: ["mp4_clips", "exr_passes"],
  }),
});

function snapToNearestAngle(deg, allowedList) {
  if (!Array.isArray(allowedList) || allowedList.length === 0) return deg;
  let best = allowedList[0];
  let bestDist = Math.abs(deg - best);
  for (const cand of allowedList) {
    const d = Math.abs(deg - cand);
    if (d < bestDist) {
      best = cand;
      bestDist = d;
    }
  }
  return best;
}

/**
 * Capability-Aware Cinematography & Acting Adaptation:
 * Automatically constrains camera yaw/pitch/orbit and locomotion actions in a CFIR v2 document
 * to match the declared physical capabilities of the target 2D or 3D rendering framework.
 */
export function adaptFilmIRToRendererCapabilities(rawOrCfirDoc, rawCap = BUILTIN_CAPABILITY_PROFILES.previs) {
  const cfir = rawOrCfirDoc?.ir_version === "cfir/2.0"
    ? CanonicalFilmIRSchema.parse(structuredClone(rawOrCfirDoc))
    : compileToCanonicalFilmIR(rawOrCfirDoc);
  const cap = typeof rawCap === "string"
    ? (BUILTIN_CAPABILITY_PROFILES[rawCap] || BUILTIN_CAPABILITY_PROFILES.previs)
    : RendererCapabilitySchema.parse(rawCap);

  const adaptations = [];
  const [minPitch, maxPitch] = cap.camera_capabilities.allowed_pitch_range_deg;
  const allowedYaws = cap.camera_capabilities.allowed_yaw_angles_deg;

  for (const shot of cfir.shots) {
    // 1. Clamp camera pitch
    if (shot.camera.pitch_deg < minPitch || shot.camera.pitch_deg > maxPitch) {
      const prev = shot.camera.pitch_deg;
      shot.camera.pitch_deg = Math.max(minPitch, Math.min(maxPitch, prev));
      adaptations.push({ shotId: shot.id, rule: "clamp_pitch", from: prev, to: shot.camera.pitch_deg });
    }

    // 2. Snap camera yaw & actor facing yaw for planar 2D engines
    if (Array.isArray(allowedYaws) && allowedYaws.length > 0) {
      const snappedCamYaw = snapToNearestAngle(shot.camera.yaw_deg, allowedYaws);
      if (snappedCamYaw !== shot.camera.yaw_deg) {
        adaptations.push({ shotId: shot.id, rule: "snap_camera_yaw_2d", from: shot.camera.yaw_deg, to: snappedCamYaw });
        shot.camera.yaw_deg = snappedCamYaw;
      }
      for (const blk of shot.blocking) {
        const snappedActorYaw = snapToNearestAngle(blk.facing_yaw_deg, allowedYaws);
        blk.facing_yaw_deg = snappedActorYaw;
      }
    }

    // 3. Convert 3D orbit moves to 2D push-in / pan if engine lacks free 3D orbit
    if (!cap.camera_capabilities.free_3d_orbit && shot.camera.movement === "orbit_3d") {
      shot.camera.movement = "push_in";
      shot.camera.zoom_end = Number(Math.max(shot.camera.zoom_end, shot.camera.zoom_start * 1.08).toFixed(2));
      adaptations.push({ shotId: shot.id, rule: "downgrade_orbit_to_2d_push_in", from: "orbit_3d", to: "push_in" });
    }

    // 4. Convert continuous locomotion to staged pose-hold + camera pan if 2D engine prefers limited animation
    if (!cap.acting_capabilities.continuous_locomotion) {
      for (const act of shot.acting) {
        if (["walk", "run", "sprint"].includes(act.action)) {
          const prev = act.action;
          act.action = "stride_pose_hold";
          shot.camera.movement = "pan_horizontal";
          adaptations.push({ shotId: shot.id, rule: "adapt_locomotion_to_limited_2d", from: prev, to: "stride_pose_hold" });
        }
      }
    }
  }

  cfir.director_notes = {
    ...cfir.director_notes,
    target_renderer: cap.engine_id,
    dimension_mode: cap.dimension_mode,
    capability_adaptations_count: adaptations.length,
  };

  return { cfir, capabilities: cap, adaptations };
}

/**
 * Exports a standardized, self-contained Universal Film Package (UFP) directory ready to be
 * handed off to any standalone external 2D or 3D visual rendering framework.
 */
export function exportUniversalFilmPackage(cfirDoc, outDir, extras = {}) {
  const pkgDir = path.resolve(outDir);
  fs.mkdirSync(pkgDir, { recursive: true });
  fs.mkdirSync(path.join(pkgDir, "audio"), { recursive: true });
  fs.mkdirSync(path.join(pkgDir, "renders"), { recursive: true });

  const cfir = CanonicalFilmIRSchema.parse(cfirDoc);
  const cfirPath = path.join(pkgDir, "film.cfir.json");
  const castPath = path.join(pkgDir, "cast.json");
  const stagesPath = path.join(pkgDir, "stages.json");
  const usdExport = exportOpenUsdFilmPackage(cfir, pkgDir);

  fs.writeFileSync(cfirPath, JSON.stringify(cfir, null, 2), "utf8");
  fs.writeFileSync(castPath, JSON.stringify(cfir.cast, null, 2), "utf8");
  fs.writeFileSync(stagesPath, JSON.stringify(cfir.stages, null, 2), "utf8");

  const manifest = {
    ufp_version: "1.1",
    standards: ["OpenUSD/1.0 (.usda)", "OpenTimelineIO (.otio)", "CFIR/2.0"],
    ir_version: cfir.ir_version,
    film_id: cfir.id,
    title: cfir.title,
    fps: cfir.fps,
    canvas: cfir.canvas,
    shot_count: cfir.shots.length,
    total_duration_sec: Number(cfir.shots.reduce((a, s) => a + s.duration, 0).toFixed(2)),
    target_renderer: cfir.director_notes?.target_renderer || "any",
    files: {
      openusd_root: "film.usda",
      openusd_shots: usdExport.shotFiles.map((s) => s.relPath),
      film_ir: "film.cfir.json",
      cast: "cast.json",
      stages: "stages.json",
      otio: extras.otioFile ? path.basename(extras.otioFile) : cfir.editorial.otio_file,
      fcpxml: extras.fcpxmlFile ? path.basename(extras.fcpxmlFile) : cfir.editorial.fcpxml_file,
      lut: extras.lutFile ? path.basename(extras.lutFile) : cfir.editorial.lut_file,
      master_audio: extras.masterAudioFile ? path.relative(pkgDir, extras.masterAudioFile).replace(/\\/g, "/") : cfir.editorial.master_audio_file,
      renders_dir: "renders",
    },
  };

  const manifestPath = path.join(pkgDir, "ufp.manifest.json");
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
  return { pkgDir, manifestPath, cfirPath, castPath, stagesPath, openUsdRootPath: usdExport.rootUsdaPath, openUsdShots: usdExport.shotFiles, manifest };
}

/**
 * Invokes an external standalone 2D or 3D visual framework CLI to render shots from a UFP directory.
 * Contract: calls `<exe> [...baseArgs, "--ufp", ufpDir, "--out", rendersDir]`.
 */
export function invokeExternalRendererCli({ command, args = [], ufpDir, outDir }) {
  const absUfp = path.resolve(ufpDir);
  const absOut = path.resolve(outDir || path.join(absUfp, "renders"));
  fs.mkdirSync(absOut, { recursive: true });

  const fullArgs = [...args, "--ufp", absUfp, "--out", absOut];
  const res = spawnSync(command, fullArgs, {
    encoding: "utf8",
    shell: false,
    windowsHide: true,
  });

  if (res.status !== 0) {
    throw new Error(
      `External renderer '${command}' failed (exit ${res.status}):\n${res.stderr || res.stdout || "No output"}`
    );
  }

  const receiptPath = path.join(absOut, "render-receipt.json");
  const receipt = fs.existsSync(receiptPath)
    ? JSON.parse(fs.readFileSync(receiptPath, "utf8"))
    : { ok: true, stdout: res.stdout.trim() };

  return { ok: true, ufpDir: absUfp, rendersDir: absOut, receipt };
}
