/**
 * VF-Framework v5 — Shot-Level Local Override & <0.15s In-Place Hot-Patch Engine
 * (`framework/director/shot-patcher.mjs`)
 *
 * Solves the "changing 1 shot re-rolls the whole 40-shot film" problem in two complementary ways:
 *  1. Compile-Time Declarative Shot Locks (`applyDeclarativeShotOverrides`):
 *     Applies `story.shot_overrides["S14"]` (`> override S14: size=CU, rig=DUTCH_MENACE, vfx=lightning`)
 *     directly onto solved editorial shots before spatial camera solving, keeping all other shots untouched.
 *  2. Post-Build `<0.15s` Surgical Hot-Patch (`hotPatchCompiledOutput`):
 *     Modifies ONLY the target shot (`--shot S14`) inside an already-compiled `outputs/<id>/<id>.json`
 *     (camera zoom/pan/roll, pure-vector VFX injection, actor offset/pose, post-process mood, subtitle)
 *     without re-running TTS, BGM, or re-cutting any of the other shots, and validates via `vectorfilm-studio validate`!
 */
import fs from "node:fs";
import path from "node:path";
import { validateVfScene } from "../core/engine-bridge.mjs";
import { buildShotVfxLayers, normalizeOrInferVfx } from "../vfx/vfx-library.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));

/**
 * Applies compile-time `story.shot_overrides` (`{ S04: { shot_size: "CU", rig: "DUTCH_MENACE", vfx: "lightning" } }`)
 * onto directed shots without shifting shot indices or durations!
 */
export function applyDeclarativeShotOverrides(directedShots, shotOverrides) {
  if (!shotOverrides || typeof shotOverrides !== "object") return directedShots;

  for (const sh of directedShots) {
    const ov = shotOverrides[sh.id];
    if (!ov || typeof ov !== "object") continue;

    if (ov.shot_size || ov.size) {
      sh.shot_size = String(ov.shot_size || ov.size).toUpperCase();
    }
    if (ov.camera_rig || ov.rig) {
      sh.camera_motion = {
        rig: String(ov.camera_rig || ov.rig).toUpperCase(),
        amount: Number(ov.amount ?? sh.camera_motion?.amount ?? 0.12),
      };
    }
    if (ov.vfx) {
      sh.vfx = normalizeOrInferVfx(ov.vfx) || ov.vfx;
    }
    if (ov.mood) {
      sh.mood = ov.mood;
    }
    if (ov.primary_subject || ov.focus) {
      sh.primary_subject = ov.primary_subject || ov.focus;
    }
    if (ov.subtitle) {
      sh.subtitle = ov.subtitle;
    }
  }
  return directedShots;
}

/**
 * Surgically hot-patches a single shot (`shotId`, e.g. `"S14"`) inside a compiled `outputs/<slug>` directory
 * in `< 0.15s`, preserving 100% of all other shots, audio timings, and symbols!
 */
export function hotPatchCompiledOutput(outDir, shotId, patchOpts = {}) {
  const manifestPath = path.join(outDir, "qa-manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`qa-manifest.json not found in ${outDir}. Build the project first.`);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const aspect = patchOpts.aspect || Object.keys(manifest.masters || {})[0] || "16:9";
  const masterMeta = manifest.masters?.[aspect];
  if (!masterMeta) {
    throw new Error(`Aspect '${aspect}' not found in ${manifestPath}.`);
  }

  const scenePath = path.join(outDir, masterMeta.scene_file);
  const sceneDoc = JSON.parse(fs.readFileSync(scenePath, "utf8"));
  const W = sceneDoc.canvas?.width || 1280;
  const H = sceneDoc.canvas?.height || 720;

  const targetShot = (sceneDoc.shots || []).find((s) => s.id === shotId);
  if (!targetShot) {
    const validIds = (sceneDoc.shots || []).map((s) => s.id).join(", ");
    throw new Error(`Shot '${shotId}' not found in ${masterMeta.scene_file}. Available shots: ${validIds}`);
  }
  const qaShot = (masterMeta.shots || []).find((s) => s.shot_id === shotId) || null;
  const dur = r2(targetShot.duration);
  const applied = [];

  // 1. Camera Zoom / Pan / Roll Override
  if (patchOpts.zoom !== undefined) {
    const zEnd = r2(Number(patchOpts.zoom));
    const zStart = r2(Math.max(0.85, zEnd * 0.94));
    targetShot.camera = targetShot.camera || {};
    targetShot.camera.zoom = {
      keyframes: [
        [0, zStart],
        [dur, zEnd, "ease_in_out"],
      ],
    };
    if (qaShot?.camera) {
      qaShot.camera.start_zoom = zStart;
      qaShot.camera.end_zoom = zEnd;
      delete qaShot.camera.mid_time;
    }
    applied.push(`zoom=${zStart}->${zEnd}`);
  }

  if (patchOpts.pan) {
    const [dx, dy] = String(patchOpts.pan).split(",").map((v) => Number(v.trim()) || 0);
    const curStart = qaShot?.camera?.start_pos || [0, 0];
    const curEnd = qaShot?.camera?.end_pos || curStart;
    const nextStart = [r2(curStart[0] + dx), r2(curStart[1] + dy)];
    const nextEnd = [r2(curEnd[0] + dx), r2(curEnd[1] + dy)];
    targetShot.camera = targetShot.camera || {};
    targetShot.camera.position = {
      keyframes: [
        [0, nextStart],
        [dur, nextEnd, "ease_in_out"],
      ],
    };
    if (qaShot?.camera) {
      qaShot.camera.start_pos = nextStart;
      qaShot.camera.end_pos = nextEnd;
      delete qaShot.camera.mid_time;
    }
    applied.push(`pan+=[${dx},${dy}]`);
  }

  if (patchOpts.roll !== undefined) {
    const deg = r2(Number(patchOpts.roll) || 0);
    targetShot.camera = targetShot.camera || {};
    if (Math.abs(deg) < 1e-3) {
      delete targetShot.camera.roll;
    } else {
      targetShot.camera.roll = {
        keyframes: [
          [0, r2(deg * 0.65)],
          [dur, deg, "ease_in_out"],
        ],
      };
    }
    if (qaShot?.camera) {
      qaShot.camera.start_roll = r2(deg * 0.65);
      qaShot.camera.end_roll = deg;
    }
    applied.push(`roll=${deg}deg`);
  }

  // 2. Camera Shake Override
  if (patchOpts.shake !== undefined) {
    const inten = Number(patchOpts.shake) || 0;
    if (inten <= 0) {
      delete targetShot.camera_shake;
    } else {
      targetShot.camera_shake = { intensity: inten, frequency: 20, start: 0.12, duration: Math.min(dur - 0.1, 0.55) };
    }
    applied.push(`shake=${inten}`);
  }

  // 3. Pure-Vector VFX Hot-Injection (`--vfx lightning|magic_burst|petal_wind|...`)
  if (patchOpts.vfx) {
    // Remove any previous `_vfx_` layers on this shot first
    targetShot.layers = (targetShot.layers || []).filter((l) => !l.id.includes("_vfx_"));
    if (patchOpts.vfx !== "none") {
      const normVfx = normalizeOrInferVfx(patchOpts.vfx) || patchOpts.vfx;
      const mockShot = {
        id: shotId,
        vfx: normVfx,
        duration: dur,
        primary_subject: qaShot?.primary_subject || null,
        stage_layout: { ground_y: qaShot?.ground_y || H - 144 },
        placed_actors: qaShot?.actors || [],
      };
      const vfxLayers = buildShotVfxLayers(mockShot, W, H, 42);
      targetShot.layers.push(...vfxLayers);
      applied.push(`vfx=${normVfx} (+${vfxLayers.length} vector layers)`);
    } else {
      applied.push("vfx=none");
    }
  }

  // 4. Actor Local Nudge / Pose Override (`--actor snow:dx=40,pose=kneel`)
  if (patchOpts.actor) {
    const [actorId, rest] = String(patchOpts.actor).split(":");
    const actLayer = (targetShot.layers || []).find((l) => l.id === `${shotId}_act_${actorId.trim()}`);
    if (!actLayer) {
      throw new Error(`Actor '${actorId}' not present in shot '${shotId}'.`);
    }
    const kvs = Object.fromEntries(
      String(rest || "")
        .split(",")
        .map((s) => s.split("=").map((x) => x.trim()))
        .filter((p) => p.length === 2)
    );
    if (kvs.pose && actLayer.symbol_instance?.slots) {
      actLayer.symbol_instance.slots.pose = kvs.pose;
      applied.push(`actor.${actorId}.pose=${kvs.pose}`);
    }
    if (kvs.expression && actLayer.symbol_instance?.slots) {
      actLayer.symbol_instance.slots.expression = kvs.expression;
      applied.push(`actor.${actorId}.expression=${kvs.expression}`);
    }
    if (kvs.dx !== undefined || kvs.dy !== undefined) {
      const dx = Number(kvs.dx || 0);
      const dy = Number(kvs.dy || 0);
      const pos = actLayer.transform.position;
      if (Array.isArray(pos)) {
        actLayer.transform.position = [r2(pos[0] + dx), r2(pos[1] + dy)];
      } else if (pos?.keyframes) {
        pos.keyframes = pos.keyframes.map(([t, [x, y], ease]) =>
          ease ? [t, [r2(x + dx), r2(y + dy)], ease] : [t, [r2(x + dx), r2(y + dy)]]
        );
      }
      const qaAct = (qaShot?.actors || []).find((a) => a.actor_id === actorId.trim());
      if (qaAct) {
        qaAct.start_pos = [r2(qaAct.start_pos[0] + dx), r2(qaAct.start_pos[1] + dy)];
        qaAct.end_pos = [r2(qaAct.end_pos[0] + dx), r2(qaAct.end_pos[1] + dy)];
        qaAct.world_box.x0 = r2(qaAct.world_box.x0 + dx);
        qaAct.world_box.x1 = r2(qaAct.world_box.x1 + dx);
        qaAct.world_box.focus_x = r2(qaAct.world_box.focus_x + dx);
        qaAct.world_box.head_top_y = r2(qaAct.world_box.head_top_y + dy);
        qaAct.world_box.mouth_center = [
          r2(qaAct.world_box.mouth_center[0] + dx),
          r2(qaAct.world_box.mouth_center[1] + dy),
        ];
      }
      applied.push(`actor.${actorId}.nudge=[${dx},${dy}]`);
    }
  }

  // 5. Subtitle Text Hot-Update (supports both per-shot layers and OTIO global `tracks` subtitle clips!)
  if (patchOpts.subtitle !== undefined) {
    const subLayer = (targetShot.layers || []).find((l) => l.id === `${shotId}_sub` && l.text);
    if (subLayer) {
      subLayer.text.content = String(patchOpts.subtitle);
      applied.push(`subtitle="${patchOpts.subtitle}"`);
    } else if (Array.isArray(sceneDoc.tracks)) {
      const midT = (targetShot.start || 0) + dur * 0.5;
      for (const tr of sceneDoc.tracks) {
        if (tr.kind !== "subtitle") continue;
        for (const clip of tr.clips || []) {
          if (midT >= clip.start && midT <= clip.start + clip.duration) {
            const tl = (clip.layers || []).find((l) => l.text);
            if (tl) {
              tl.text.content = String(patchOpts.subtitle);
              applied.push(`subtitle="${patchOpts.subtitle}"`);
              break;
            }
          }
        }
      }
    }
  }

  fs.writeFileSync(scenePath, JSON.stringify(sceneDoc, null, 2), "utf8");
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");

  // Record persistent audit ledger `shot-patches.json`
  const ledgerPath = path.join(outDir, "shot-patches.json");
  const prevLedger = fs.existsSync(ledgerPath) ? JSON.parse(fs.readFileSync(ledgerPath, "utf8")) : [];
  prevLedger.push({
    patched_at: new Date().toISOString(),
    aspect,
    shot_id: shotId,
    changes: applied,
  });
  fs.writeFileSync(ledgerPath, JSON.stringify(prevLedger, null, 2), "utf8");

  // Instant engine contract verification (~35ms)
  validateVfScene(scenePath);

  return { scenePath, shotId, aspect, applied };
}
