/**
 * FilmOS Standards: Pixar OpenUSD (`.usda`) Layered Scene Exporter
 * (`framework/contracts/openusd-exporter.mjs`)
 *
 * Exports any `CFIR v2` production document into 100% standard Pixar OpenUSD 1.0 ASCII (`.usda`)
 * files using non-destructive `subLayers` (LIVRPS) composition:
 *   - `film.usda`             (root assembly subLayering all shot layers + film metadata)
 *   - `shots/<SHOT_ID>.usda`  (standard `UsdGeom.Camera` with focalLength/fStop/focusDistance,
 *                              `UsdLux.DistantLight`, `UsdGeom.Xform` actor blocking & customData
 *                              carrying semantic acting/emotion/lip_sync_visemes)
 *
 * Directly importable by Blender 5.4 (`bpy.ops.wm.usd_import`), Unreal Engine 5, Maya, Houdini & USDView!
 */
import fs from "node:fs";
import path from "node:path";
import { CanonicalFilmIRSchema } from "./canonical-film-ir.mjs";

const SHOT_DIST_M = Object.freeze({
  ELS: 6.2,
  WS: 4.8,
  FS: 3.7,
  MLS: 2.8,
  MS: 2.1,
  OTS: 2.0,
  MCU: 1.55,
  CU: 1.05,
  ECU: 0.72,
});

const SHOT_Z_RATIO = Object.freeze({
  ELS: 0.50,
  WS: 0.50,
  FS: 0.52,
  MLS: 0.58,
  MS: 0.66,
  OTS: 0.68,
  MCU: 0.77,
  CU: 0.85,
  ECU: 0.87,
});

const SHOT_FSTOP = Object.freeze({
  ELS: 5.6,
  WS: 4.5,
  FS: 4.0,
  MLS: 3.2,
  MS: 2.8,
  OTS: 2.4,
  MCU: 2.2,
  CU: 1.8,
  ECU: 1.6,
});

function usdSafeName(name) {
  const s = String(name || "Node").replace(/[^a-zA-Z0-9_]/g, "_");
  return /^[0-9]/.test(s) ? `_${s}` : s;
}

function escUsdStr(s) {
  return String(s || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ");
}

/**
 * Generates a valid Pixar OpenUSD 1.0 `.usda` text document for a single shot.
 * Uses Z-up meters (`upAxis = "Z"`, `metersPerUnit = 1.0`) matching Blender 5.4 native OpenUSD import!
 */
export function buildShotUsdaContent(cfir, shot) {
  const fps = cfir.fps || 24;
  const endFrame = Math.max(1, Math.round(shot.duration * fps));
  const shotSize = String(shot.shot_size || "MS").toUpperCase();
  const focalLength = Number(shot.lens_mm || 50);
  const fStop = SHOT_FSTOP[shotSize] || 2.8;

  // Determine primary speaker world position (Z-up meters)
  const primaryBlk =
    (shot.blocking || []).find((b) => b.actor_id === shot.speaker_id) ||
    (shot.blocking || [])[0] || { stage_pos: [0, 0.35, 0], facing_yaw_deg: 0 };

  const px = Number(primaryBlk.stage_pos[0] || 0) * 1.35;
  const py = (Number(primaryBlk.stage_pos[1] ?? 0.35) - 0.35) * 2.2;
  const pz = Number(primaryBlk.stage_pos[2] || 0) * 0.6;
  const charH = 1.60;
  const targetZ = pz + charH * (SHOT_Z_RATIO[shotSize] || 0.66);

  const dist = SHOT_DIST_M[shotSize] || 2.4;
  const yawRad = ((shot.camera?.yaw_deg || 0) * Math.PI) / 180;
  const pitchRad = ((shot.camera?.pitch_deg || 3) * Math.PI) / 180;

  const camX = px + Math.sin(yawRad) * Math.cos(pitchRad) * dist;
  const camY = py - Math.cos(yawRad) * Math.cos(pitchRad) * dist;
  const camZ = Math.max(0.22, targetZ + Math.sin(pitchRad) * dist);
  const focusDist = Math.max(0.2, Math.hypot(px - camX, py - camY, targetZ - camZ) - 0.09);

  // Camera Euler XYZ in Z-up where default USD camera looks along -Z (so +90 X looks along +Y)
  const rxDeg = Number((90 - (shot.camera?.pitch_deg || 3)).toFixed(2));
  const rzDeg = Number((-(shot.camera?.yaw_deg || 0)).toFixed(2));

  const actorPrims = (shot.blocking || []).map((blk) => {
    const act = (shot.acting || []).find((a) => a.actor_id === blk.actor_id) || {};
    const ax = Number(blk.stage_pos[0] || 0) * 1.35;
    const ay = (Number(blk.stage_pos[1] ?? 0.35) - 0.35) * 2.2;
    const az = Number(blk.stage_pos[2] || 0) * 0.6;
    const yaw = Number(blk.facing_yaw_deg || 0);
    const visemesJson = escUsdStr(JSON.stringify(act.lip_sync_visemes || []));

    return `        def Xform "${usdSafeName(blk.actor_id)}" (
            customData = {
                string actor_id = "${escUsdStr(blk.actor_id)}"
                string wardrobe = "${escUsdStr(blk.wardrobe || "default")}"
                string action = "${escUsdStr(act.action || "idle")}"
                string emotion = "${escUsdStr(act.emotion || shot.mood || "neutral")}"
                double intensity = ${Number(act.intensity ?? shot.intensity ?? 0.8).toFixed(2)}
                string lip_sync_visemes_json = "${visemesJson}"
            }
        )
        {
            double3 xformOp:translate = (${ax.toFixed(3)}, ${ay.toFixed(3)}, ${az.toFixed(3)})
            float3 xformOp:rotateXYZ = (0, 0, ${yaw.toFixed(2)})
            uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateXYZ"]
        }`;
  });

  const stageMeta = (cfir.stages || []).find((s) => s.id === shot.stage_id) || {};
  const lutPreset = stageMeta.lighting?.lut_preset || cfir.director_notes?.recommended_lut || "storybook_gouache";

  return `#usda 1.0
(
    defaultPrim = "World"
    doc = "FilmOS OpenUSD Shot Layer: ${escUsdStr(cfir.title)} / ${escUsdStr(shot.id)}"
    metersPerUnit = 1.0
    upAxis = "Z"
    startTimeCode = 1
    endTimeCode = ${endFrame}
    framesPerSecond = ${fps}
    timeCodesPerSecond = ${fps}
)

def Xform "World" (
    customData = {
        string shot_id = "${escUsdStr(shot.id)}"
        string scene_id = "${escUsdStr(shot.scene_id)}"
        string stage_id = "${escUsdStr(shot.stage_id)}"
        string mood = "${escUsdStr(shot.mood)}"
        string shot_size = "${escUsdStr(shotSize)}"
        string camera_movement = "${escUsdStr(shot.camera?.movement || "push_in")}"
        string speaker_id = "${escUsdStr(shot.speaker_id || "")}"
        string dialogue = "${escUsdStr(shot.dialogue || "")}"
        string subtitle = "${escUsdStr(shot.subtitle || "")}"
        string lut_preset = "${escUsdStr(lutPreset)}"
        double duration_sec = ${Number(shot.duration).toFixed(3)}
        bool is_hero_moment = ${shot.is_hero_moment ? "true" : "false"}
    }
)
{
    def Scope "Stage" (
        customData = {
            string stage_id = "${escUsdStr(shot.stage_id)}"
            string time_of_day = "${escUsdStr(shot.time_of_day || "day")}"
        }
    )
    {
    }

    def Scope "Cast"
    {
${actorPrims.join("\n\n")}
    }

    def Scope "Cameras"
    {
        def Camera "MainCam"
        {
            float focalLength = ${focalLength.toFixed(2)}
            float horizontalAperture = 36.0
            float verticalAperture = 20.25
            float fStop = ${fStop.toFixed(2)}
            float focusDistance = ${focusDist.toFixed(3)}
            float2 clippingRange = (0.1, 200.0)
            double3 xformOp:translate = (${camX.toFixed(3)}, ${camY.toFixed(3)}, ${camZ.toFixed(3)})
            float3 xformOp:rotateXYZ = (${rxDeg}, 0, ${rzDeg})
            uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateXYZ"]
        }
    }

    def Scope "Lights"
    {
        def DistantLight "KeySun"
        {
            float inputs:intensity = 3.5
            float inputs:angle = 6.0
            color3f inputs:color = (1.0, 0.94, 0.86)
            float3 xformOp:rotateXYZ = (52.0, 12.0, -34.0)
            uniform token[] xformOpOrder = ["xformOp:rotateXYZ"]
        }
    }
}
`;
}

/**
 * Exports a complete layered OpenUSD directory (`film.usda` + `shots/<S01>.usda`...) for a CFIR v2 film.
 */
export function exportOpenUsdFilmPackage(cfirDoc, outDir) {
  const cfir = CanonicalFilmIRSchema.parse(cfirDoc);
  const absOut = path.resolve(outDir);
  const shotsDir = path.join(absOut, "shots");
  fs.mkdirSync(shotsDir, { recursive: true });

  const shotFiles = [];
  for (const shot of cfir.shots) {
    const relPath = `shots/${shot.id}.usda`;
    const absPath = path.join(absOut, relPath);
    fs.writeFileSync(absPath, buildShotUsdaContent(cfir, shot), "utf8");
    shotFiles.push({ shotId: shot.id, relPath, absPath });
  }

  const subLayerRefs = shotFiles.map((s) => `        @./${s.relPath}@`).join(",\n");
  const rootUsda = `#usda 1.0
(
    defaultPrim = "World"
    doc = "FilmOS OpenUSD Master Film Assembly: ${escUsdStr(cfir.title)}"
    metersPerUnit = 1.0
    upAxis = "Z"
    framesPerSecond = ${cfir.fps || 24}
    subLayers = [
${subLayerRefs}
    ]
)
`;
  const rootUsdaPath = path.join(absOut, "film.usda");
  fs.writeFileSync(rootUsdaPath, rootUsda, "utf8");

  return {
    rootUsdaPath,
    shotsDir,
    shotFiles,
  };
}
