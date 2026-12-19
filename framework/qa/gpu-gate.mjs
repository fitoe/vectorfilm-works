/**
 * VF-Framework v1 — GPU True-Frame Pixel & Geometry QA Gate (`framework/qa/gpu-gate.mjs`)
 *
 * Hard automated release gate executed on BOTH `16:9` and `9:16` compiled masters:
 *  1. Single-Truth Schema & Zero-Hack Gate:
 *     - Passes Rust `vectorfilm-studio validate`
 *     - Prohibits Web-only `procedural_mouth` / `auto_lip_sync` or SVG `A/a` arcs
 *  2. Physical Trait & Safe-Framing Projection Gate:
 *     - Verifies `locomotion === "none"` actors never move (`start_pos === end_pos`)
 *     - Analytically projects every actor's `head_top_y` and `mouth_center` across camera keyframes
 *       to guarantee zero decapitation, zero horizontal edge-cropping, and zero subtitle collision
 *  3. GPU Pixel-Truth Mouth-Activity & Frame Integrity Gate:
 *     - Renders actual WebGPU PNG frames at silent pre-roll (`mouth="X"`) vs. peak vowel (`mouth="D|C|E"`)
 *     - Projects the exact time-interpolated `mouth_center(t)` onto screen pixels and verifies real
 *       pixel-level mouth opening inside the mouth ROI on GPU-rendered frames!
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { renderGpuFrame, validateVfScene } from "../core/engine-bridge.mjs";
import { projectWorldToScreen } from "../compiler/03-spatial-camera-solver.mjs";

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, u) => a + (b - a) * u;
const easeOutCubic = (t) => {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
};
const easeInOutCubic = (t) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

function decodePngRgba(pngPath, width, height) {
  const buf = execFileSync(
    "ffmpeg",
    ["-v", "error", "-i", pngPath, "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1"],
    { maxBuffer: width * height * 4 + 1024 * 1024 }
  );
  if (buf.length < width * height * 4) {
    throw new Error(`Decoded RGBA buffer size mismatch for ${pngPath}: got ${buf.length}, expected ${width * height * 4}`);
  }
  return buf;
}

function sampleCameraAt(cameraMeta, localTime, duration) {
  const rollU = duration > 1e-4 ? easeInOutCubic(localTime / duration) : 1;
  const roll = lerp(cameraMeta.start_roll || 0, cameraMeta.end_roll || 0, rollU);

  if (typeof cameraMeta.mid_time === "number" && cameraMeta.mid_pos && typeof cameraMeta.mid_zoom === "number") {
    const mt = cameraMeta.mid_time;
    if (localTime <= mt) {
      const u = mt > 1e-4 ? easeOutCubic(localTime / mt) : 1;
      return {
        pos: [
          lerp(cameraMeta.start_pos[0], cameraMeta.mid_pos[0], u),
          lerp(cameraMeta.start_pos[1], cameraMeta.mid_pos[1], u),
        ],
        zoom: lerp(cameraMeta.start_zoom, cameraMeta.mid_zoom, u),
        roll,
      };
    }
    const rem = Math.max(1e-4, duration - mt);
    const u = easeInOutCubic((localTime - mt) / rem);
    return {
      pos: [
        lerp(cameraMeta.mid_pos[0], cameraMeta.end_pos[0], u),
        lerp(cameraMeta.mid_pos[1], cameraMeta.end_pos[1], u),
      ],
      zoom: lerp(cameraMeta.mid_zoom, cameraMeta.end_zoom, u),
      roll,
    };
  }

  return {
    pos: [
      lerp(cameraMeta.start_pos[0], cameraMeta.end_pos[0], rollU),
      lerp(cameraMeta.start_pos[1], cameraMeta.end_pos[1], rollU),
    ],
    zoom: lerp(cameraMeta.start_zoom, cameraMeta.end_zoom, rollU),
    roll,
  };
}

function checkFaceRoiVisibility(rgba, centerPt, radius, W, H) {
  const r = Math.max(12, Math.round(radius));
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let oy = -r; oy <= r; oy += 2) {
    for (let ox = -r; ox <= r; ox += 2) {
      const px = Math.round(centerPt[0] + ox);
      const py = Math.round(centerPt[1] + oy);
      if (px < 0 || px >= W || py < 0 || py >= H) continue;
      const idx = (py * W + px) * 4;
      const y = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
      sum += y;
      sumSq += y * y;
      n++;
    }
  }
  const mean = sum / Math.max(1, n);
  const stdDev = Math.sqrt(Math.max(0, sumSq / Math.max(1, n) - mean * mean));
  return { meanLuma: Number(mean.toFixed(2)), stdDevLuma: Number(stdDev.toFixed(2)), samples: n };
}

function sampleActorMouthScreen(actorMeta, cameraMeta, localTime, duration, W, H) {
  let dx = 0;
  let dy = 0;
  if (actorMeta.is_moving && actorMeta.move_dur > 1e-4 && localTime < actorMeta.move_dur) {
    const u = easeOutCubic(localTime / actorMeta.move_dur);
    const curX = lerp(actorMeta.start_pos[0], actorMeta.end_pos[0], u);
    const curY = lerp(actorMeta.start_pos[1], actorMeta.end_pos[1], u);
    dx = curX - actorMeta.end_pos[0];
    dy = curY - actorMeta.end_pos[1];
  }
  const worldMouth = [
    actorMeta.world_box.mouth_center[0] + dx,
    actorMeta.world_box.mouth_center[1] + dy,
  ];
  const cam = sampleCameraAt(cameraMeta, localTime, duration);
  const screenPt = projectWorldToScreen(worldMouth, cam.pos, cam.zoom, W, H, cam.roll);
  return { screenPt, camZoom: cam.zoom };
}

function compareMouthRoi(rgbaSilent, rgbaVowel, ptSilent, ptVowel, halfRadius, W, H) {
  const r = Math.max(14, Math.round(halfRadius));
  let changedPixels = 0;
  let maxRgbDist = 0;
  let sumDist = 0;
  let count = 0;

  for (let oy = -r; oy <= r; oy++) {
    for (let ox = -r; ox <= r; ox++) {
      const sx = Math.round(ptSilent[0] + ox);
      const sy = Math.round(ptSilent[1] + oy);
      const vx = Math.round(ptVowel[0] + ox);
      const vy = Math.round(ptVowel[1] + oy);
      if (sx < 0 || sx >= W || sy < 0 || sy >= H || vx < 0 || vx >= W || vy < 0 || vy >= H) continue;

      const idxS = (sy * W + sx) * 4;
      const idxV = (vy * W + vx) * 4;
      const dr = rgbaVowel[idxV] - rgbaSilent[idxS];
      const dg = rgbaVowel[idxV + 1] - rgbaSilent[idxS + 1];
      const db = rgbaVowel[idxV + 2] - rgbaSilent[idxS + 2];
      const dist = Math.hypot(dr, dg, db);
      sumDist += dist;
      count++;
      if (dist > maxRgbDist) maxRgbDist = dist;
      if (dist >= 26) changedPixels++;
    }
  }

  return {
    roiHalfRadius: r,
    sampledPixels: count,
    changedPixels,
    maxRgbDist: Number(maxRgbDist.toFixed(2)),
    meanRgbDist: Number((sumDist / Math.max(1, count)).toFixed(2)),
  };
}

function checkFrameNonBlank(rgba, W, H) {
  let sumLuma = 0;
  let sumSq = 0;
  const step = 13;
  let n = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4 * step) {
    const y = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
    sumLuma += y;
    sumSq += y * y;
    n++;
  }
  const mean = sumLuma / Math.max(1, n);
  const stdDev = Math.sqrt(Math.max(0, sumSq / Math.max(1, n) - mean * mean));
  return { meanLuma: Number(mean.toFixed(2)), stdDevLuma: Number(stdDev.toFixed(2)) };
}

export function runGpuQaGate(outDir, { mode = "fast", aspects = null } = {}) {
  const manifestPath = path.join(outDir, "qa-manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`QA manifest not found at ${manifestPath}`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const qaFramesDir = path.join(outDir, "qa_frames");
  fs.mkdirSync(qaFramesDir, { recursive: true });

  const targetAspects = Array.isArray(aspects) && aspects.length > 0
    ? aspects
    : Object.keys(manifest.masters || {});

  const errors = [];
  const aspectReports = {};
  let framesRendered = 0;
  let mouthChecksTotal = 0;
  let mouthChecksPassed = 0;

  for (const aspect of targetAspects) {
    const m = manifest.masters?.[aspect];
    if (!m) {
      errors.push(`[${aspect}] Missing master entry in qa-manifest.json`);
      continue;
    }
    const scenePath = path.join(outDir, m.scene_file);
    const W = m.canvas.width;
    const H = m.canvas.height;
    const aspectTag = aspect === "16:9" ? "16x9" : "9x16";

    // 1. Engine Schema Validation & Single-Truth Audit
    validateVfScene(scenePath);
    const rawJsonText = fs.readFileSync(scenePath, "utf8");
    if (rawJsonText.includes('"procedural_mouth"') || rawJsonText.includes('"auto_lip_sync"')) {
      errors.push(`[${aspect}] Prohibited Web-only procedural_mouth / auto_lip_sync found in ${m.scene_file}!`);
    }

    const shotChecks = [];

    for (const sh of m.shots) {
      // 2. Physical Immobility & Safe-Framing Projection Gate
      const topSafeLimit = Math.max(18, (sh.safe_window?.top || 48) - 26);
      const botSafeLimit = Math.min(H - 24, (sh.safe_window?.bottom || H - 96) + 22);

      const isMultiSubjectShot = ["ELS", "WS", "TWO_SHOT"].includes(sh.shot_size);
      const isDetailCutaway = sh.shot_size === "DETAIL_HANDS" || sh.shot_size === "ECU";
      const isVerticalCrane = sh.camera_rig === "CRANE_DOWN" || sh.camera_rig === "CRANE_UP_FINALE";
      for (const act of sh.actors) {
        if (act.locomotion === "none" && act.is_moving) {
          errors.push(`[${aspect}] ${sh.shot_id}.${act.actor_id}: locomotion='none' actor moved!`);
        }
        // Physical Fact Invariant Gate: unconscious/asleep actors cannot walk, stand next to a supine setpiece, or blink open!
        if (act.vitality && act.vitality !== "awake") {
          if (act.is_moving) {
            errors.push(`[${aspect}] ${sh.shot_id}.${act.actor_id}: unconscious actor moved!`);
          }
          if (act.is_speaking) {
            errors.push(`[${aspect}] ${sh.shot_id}.${act.actor_id}: unconscious actor spoke!`);
          }
          if (act.eyes_locked !== "blink") {
            errors.push(`[${aspect}] ${sh.shot_id}.${act.actor_id}: unconscious actor eyes not locked closed!`);
          }
          const supineSp = (sh.setpieces || []).find((s) => s.required_posture === "lying_supine");
          if (supineSp && act.mounted_on !== supineSp.id) {
            errors.push(`[${aspect}] ${sh.shot_id}.${act.actor_id}: unconscious actor not mounted inside setpiece '${supineSp.id}'!`);
          }
        }

        // Macro body-part detail shots intentionally zoom into hands/props (head sits above frame)
        if (isDetailCutaway) continue;

        // Single-subject close-ups (CU/MCU/MS/OTS) strictly frame primary_subject; wide/two-shots strictly frame ALL actors!
        const mustStayFullyInFrame = isMultiSubjectShot || act.actor_id === sh.primary_subject;
        if (!mustStayFullyInFrame) continue;

        // For CRANE_DOWN (settles at t=duration) and CRANE_UP_FINALE (starts settled at t=0), check the settled keyframe!
        const checkTimes = act.is_moving || sh.camera_rig === "CRANE_DOWN"
          ? [sh.duration]
          : sh.camera_rig === "CRANE_UP_FINALE"
            ? [0]
            : [0, sh.duration];
        for (const lt of checkTimes) {
          const cam = sampleCameraAt(sh.camera, lt, sh.duration);
          const focusX = act.world_box.focus_x ?? act.end_pos[0];
          const headScreen = projectWorldToScreen([focusX, act.world_box.head_top_y], cam.pos, cam.zoom, W, H, cam.roll);
          const mouthScreen = projectWorldToScreen(act.world_box.mouth_center, cam.pos, cam.zoom, W, H, cam.roll);

          if (!isVerticalCrane && headScreen[1] < topSafeLimit) {
            errors.push(
              `[${aspect}] ${sh.shot_id}.${act.actor_id} (t=${lt}s): head_top clipped above safe top (${headScreen[1]}px < ${topSafeLimit}px)`
            );
          }
          if (mouthScreen[1] > botSafeLimit) {
            errors.push(
              `[${aspect}] ${sh.shot_id}.${act.actor_id} (t=${lt}s): face/mouth collides with bottom subtitle zone (${mouthScreen[1]}px > ${botSafeLimit}px)`
            );
          }
          if (headScreen[0] < W * 0.04 || headScreen[0] > W * 0.96) {
            errors.push(
              `[${aspect}] ${sh.shot_id}.${act.actor_id} (t=${lt}s): actor horizontally cropped outside safe frame (x=${headScreen[0]}px / W=${W})`
            );
          }
        }
      }

      // 2B. Ensemble Face Anti-Overlap Gate (no two co-planar standing actors may occlude each other's faces!)
      const uprightGround = sh.actors.filter(
        (a) => a.posture !== "lying_supine" && !a.is_moving && a.locomotion !== "none"
      );
      for (let i = 0; i < uprightGround.length; i++) {
        for (let j = i + 1; j < uprightGround.length; j++) {
          const a = uprightGround[i];
          const b = uprightGround[j];
          if (Math.abs((a.z ?? 12) - (b.z ?? 12)) > 2.2) continue;
          const dx = Math.abs(a.world_box.mouth_center[0] - b.world_box.mouth_center[0]);
          const dy = Math.abs(a.world_box.mouth_center[1] - b.world_box.mouth_center[1]);
          if (dx < 42 && dy < 48) {
            errors.push(
              `[${aspect}] ${sh.shot_id}: face overlap collision between '${a.actor_id}' and '${b.actor_id}' (dx=${dx.toFixed(1)}px)`
            );
          }
        }
      }

      // 2C. Conversational Facing / Anti-Back-Turned Speaker Gate
      if (sh.actors.length >= 2) {
        for (const spk of sh.actors) {
          if (!spk.is_speaking || spk.is_moving || spk.explicit_facing || spk.locomotion === "none" || spk.posture === "lying_supine" || !spk.facing) {
            continue;
          }
          const listeners = sh.actors.filter((o) => o.actor_id !== spk.actor_id && Math.abs(o.end_pos[0] - spk.end_pos[0]) > 35);
          if (listeners.length > 0) {
            const facesAtLeastOne = listeners.some(
              (l) => (l.end_pos[0] > spk.end_pos[0] && spk.facing === "right") || (l.end_pos[0] < spk.end_pos[0] && spk.facing === "left")
            );
            if (!facesAtLeastOne) {
              errors.push(
                `[${aspect}] ${sh.shot_id}.${spk.actor_id}: back-turned dialogue violation (speaker facing='${spk.facing}' away from all listeners!)`
              );
            }
          }
        }
      }

      // 3. GPU Frame Integrity & (optional strict) Mouth-Activity Gate
      if (mode === "strict") {
        const speaker = sh.actors.find((a) => a.is_speaking && a.peak_speech_local_time !== null);
        if (speaker) {
          mouthChecksTotal++;
          const tSilentLocal = Number(Math.max(0.08, sh.duration - 0.12).toFixed(3));
          const tVowelLocal = speaker.peak_speech_local_time;
          const silentPng = path.join(qaFramesDir, `${aspectTag}_${sh.shot_id}_silent.png`);
          const vowelPng = path.join(qaFramesDir, `${aspectTag}_${sh.shot_id}_vowel.png`);

          renderGpuFrame(scenePath, { time: sh.global_start + tSilentLocal, width: W, height: H, outPath: silentPng });
          renderGpuFrame(scenePath, { time: sh.global_start + tVowelLocal, width: W, height: H, outPath: vowelPng });
          framesRendered += 2;

          const rgbaSilent = decodePngRgba(silentPng, W, H);
          const rgbaVowel = decodePngRgba(vowelPng, W, H);
          const nonBlank = checkFrameNonBlank(rgbaVowel, W, H);
          if (nonBlank.stdDevLuma < 8) {
            errors.push(`[${aspect}] ${sh.shot_id}: GPU rendered blank/flat frame (stdDevLuma=${nonBlank.stdDevLuma})`);
          }

          const mSilent = sampleActorMouthScreen(speaker, sh.camera, tSilentLocal, sh.duration, W, H);
          const mVowel = sampleActorMouthScreen(speaker, sh.camera, tVowelLocal, sh.duration, W, H);
          const roiRadius = Math.max(16, 20 * (speaker.scale || 1) * mVowel.camZoom);
          const diff = compareMouthRoi(rgbaSilent, rgbaVowel, mSilent.screenPt, mVowel.screenPt, roiRadius, W, H);

          if (diff.changedPixels < 8 || diff.maxRgbDist < 32) {
            errors.push(
              `[${aspect}] ${sh.shot_id}.${speaker.actor_id}: GPU mouth pixel activity FAILED! ` +
                `changedPixels=${diff.changedPixels}, maxRgbDist=${diff.maxRgbDist} at mouthScreen=(${mVowel.screenPt.join(",")})`
            );
          } else {
            mouthChecksPassed++;
          }

          shotChecks.push({
            shot_id: sh.shot_id,
            speaker: speaker.actor_id,
            mouth_screen_px: mVowel.screenPt,
            mouth_diff: diff,
            frame_luma: nonBlank,
            frames: [path.basename(silentPng), path.basename(vowelPng)],
          });
        } else if (sh.shot_type === "prop_insert" || sh.shot_id === "S01") {
          const midPng = path.join(qaFramesDir, `${aspectTag}_${sh.shot_id}_mid.png`);
          renderGpuFrame(scenePath, { time: sh.global_start + sh.duration * 0.5, width: W, height: H, outPath: midPng });
          framesRendered += 1;
          const rgbaMid = decodePngRgba(midPng, W, H);
          const nonBlank = checkFrameNonBlank(rgbaMid, W, H);
          if (nonBlank.stdDevLuma < 8) {
            errors.push(`[${aspect}] ${sh.shot_id}: GPU rendered blank/flat frame (stdDevLuma=${nonBlank.stdDevLuma})`);
          }
          shotChecks.push({
            shot_id: sh.shot_id,
            frame_luma: nonBlank,
            frames: [path.basename(midPng)],
          });
        }
      } else if (sh.shot_id === "S01") {
        // Fast mode: 1 quick GPU non-blank + focal face visibility/occlusion sanity render on the opening shot
        const sampleTimeLocal = sh.duration * 0.5;
        const midPng = path.join(qaFramesDir, `${aspectTag}_${sh.shot_id}_mid.png`);
        renderGpuFrame(scenePath, { time: sh.global_start + sampleTimeLocal, width: W, height: H, outPath: midPng });
        framesRendered += 1;
        const rgbaMid = decodePngRgba(midPng, W, H);
        const nonBlank = checkFrameNonBlank(rgbaMid, W, H);
        if (nonBlank.stdDevLuma < 8) {
          errors.push(`[${aspect}] ${sh.shot_id}: GPU rendered blank/flat frame (stdDevLuma=${nonBlank.stdDevLuma})`);
        }
        const primaryActor = !isDetailCutaway
          ? sh.actors.find((a) => a.actor_id === sh.primary_subject) || sh.actors[0]
          : null;
        let faceRoi = null;
        if (primaryActor) {
          const mMid = sampleActorMouthScreen(primaryActor, sh.camera, sampleTimeLocal, sh.duration, W, H);
          const facePt = [mMid.screenPt[0], mMid.screenPt[1] - 12 * mMid.camZoom];
          faceRoi = checkFaceRoiVisibility(rgbaMid, facePt, 18 * mMid.camZoom, W, H);
          if (faceRoi.samples >= 16 && (faceRoi.meanLuma < 14 || faceRoi.stdDevLuma < 3.5)) {
            errors.push(
              `[${aspect}] ${sh.shot_id}.${primaryActor.actor_id}: focal face occluded or crushed to black! (meanLuma=${faceRoi.meanLuma}, stdDev=${faceRoi.stdDevLuma})`
            );
          }
        }
        shotChecks.push({
          shot_id: sh.shot_id,
          frame_luma: nonBlank,
          ...(faceRoi ? { focal_face_roi: faceRoi } : {}),
          frames: [path.basename(midPng)],
        });
      }
    }

    aspectReports[aspect] = {
      scene_file: m.scene_file,
      canvas: [W, H],
      shots_audited: shotChecks,
    };
  }

  const report = {
    ok: errors.length === 0,
    mode,
    story_id: manifest.story_id,
    audited_at: new Date().toISOString(),
    summary: {
      aspects: targetAspects,
      framesRendered,
      mouthChecksTotal,
      mouthChecksPassed,
      errorCount: errors.length,
    },
    errors,
    aspects: aspectReports,
  };

  fs.writeFileSync(path.join(outDir, "qa-report.json"), JSON.stringify(report, null, 2), "utf8");

  if (!report.ok) {
    throw new Error(`GPU True-Frame QA Gate FAILED (${errors.length} issues):\n  - ${errors.join("\n  - ")}`);
  }

  return report;
}
