/**
 * VF-Framework v8 — Act-Level Cinematography Bible & Motivated Camera Grammar Engine
 * (`framework/director/cinematography-bible.mjs`)
 *
 * Implements feature-animation & live-action DP (Director of Photography) camera discipline
 * with ZERO extra execution subagents:
 *  1. Act / Sequence Cinematography Profiles (`storybook_poetic`, `suspense_pursuit`, `elegiac_vigil`, `epic_celebration`):
 *     Automatically maps scene mood, pacing, and narrative act position (1st Act setup, 2nd Act pursuit/temptation,
 *     Low-Point vigil, 3rd Act climax/resolution) or explicit frontmatter `cinematography` cues to motivated camera rules.
 *  2. 30-Degree Rule Jump-Cut Resolver (`enforce30DegreeShotSizeJump`):
 *     Prevents jarring 1-step same-subject jump cuts (`WS -> MS` or `MS -> MCU` or `CU -> CU` on the same character).
 *  3. Anti-Seasick Tripod Discipline (`throttleUnmotivatedCameraMotion`):
 *     Prevents LLM layout units from putting `DRAMATIC_PUSH_CU` on every single dialogue line ("seasick PPT effect"),
 *     maintaining an intentional ~50%–68% rock-steady tripod foundation so every camera move feels earned!
 *
 * 100% Content-Agnostic.
 */

export const CINEMA_CAMERA_RIGS = new Set([
  "LOCKED",
  "DRAMATIC_PUSH_CU",
  "ISOLATION_PULL_OUT",
  "LATERAL_TRACK",
  "PANORAMA_SCAN",
  "CRANE_DOWN",
  "CRANE_UP_FINALE",
  "OTS_RACK_PAN",
  "ARC_PARALLAX",
  "HANDHELD_SUBTLE",
  "DUTCH_MENACE",
  "IMPACT_SHAKE",
  "STUMBLE_JOLT",
  "STILL_CONTEMPLATION",
]);

const SHOT_SIZE_TIER = Object.freeze({
  ELS: 0,
  WS: 1,
  TWO_SHOT: 2,
  MS: 3,
  OTS: 3,
  MCU: 4,
  CU: 5,
  ECU: 7,
  ECU_EYES: 7,
  ECU_MOUTH: 7,
  ECU_HANDS: 7,
  DETAIL_HANDS: 7,
  ECU_FEET: 7,
  ENV_PILLOW: 1,
});

/**
 * Resolves the active DP Cinematography Profile for a scene based on act ratio `[0..1]`, scene mood, and optional bible override.
 */
export function resolveSceneCinematographyProfile(scene, sceneIndex, totalScenes, customBible = null) {
  if (customBible?.acts && Array.isArray(customBible.acts)) {
    const idx1 = sceneIndex + 1;
    const hit = customBible.acts.find((a) => idx1 >= (a.from_scene || 1) && idx1 <= (a.to_scene || totalScenes));
    if (hit) return hit;
  }

  const actProgress = totalScenes > 1 ? sceneIndex / (totalScenes - 1) : 0;
  const joinTxt = (scene?.beats || []).map((b) => `${b.mood || ""} ${b.line || b.text || ""}`).join(" ").toLowerCase();

  if (/逃|追|荆棘|恐惧|毒|巫术|铁鞋|fury|ominous|poison/.test(joinTxt)) {
    return {
      profile: "suspense_pursuit",
      maxConsecutiveMovingShots: 2,
      subtleTensionRig: "HANDHELD_SUBTLE",
      climaxRig: "DUTCH_MENACE",
      defaultAngle: "low_angle",
    };
  }
  if (/守|棺|哀悼|墓|逝|悲|vigil|sorrow|cold/.test(joinTxt)) {
    return {
      profile: "elegiac_vigil",
      maxConsecutiveMovingShots: 1,
      subtleTensionRig: "ISOLATION_PULL_OUT",
      climaxRig: "STILL_CONTEMPLATION",
      defaultAngle: "eye_level",
    };
  }
  if (actProgress >= 0.88 || /婚礼|庆贺|破晓|盛大|欢呼|dawn|radiant|joy/.test(joinTxt)) {
    return {
      profile: "epic_celebration",
      maxConsecutiveMovingShots: 2,
      subtleTensionRig: "ARC_PARALLAX",
      climaxRig: "CRANE_UP_FINALE",
      defaultAngle: "eye_level",
    };
  }
  return {
    profile: "storybook_poetic",
    maxConsecutiveMovingShots: 1,
    subtleTensionRig: "ARC_PARALLAX",
    climaxRig: "DRAMATIC_PUSH_CU",
    defaultAngle: "eye_level",
  };
}

/**
 * Enforces the Hollywood 30-Degree / 2-Tier Scale Jump Rule on consecutive shots of the SAME primary subject
 * in the same scene so cuts never feel like accidental 1-step jump-cut stutters (`MS -> MCU` or `CU -> CU`).
 */
export function enforce30DegreeShotSizeJump(requestedSize, primarySubject, prevShot, sceneId) {
  if (!prevShot || prevShot.scene_id !== sceneId || !primarySubject) return requestedSize;
  if (prevShot.primary_subject !== primarySubject) return requestedSize;
  if (requestedSize === "OTS" || prevShot.shot_size === "OTS" || requestedSize === "ENV_PILLOW") return requestedSize;
  if (requestedSize.startsWith("ECU") || prevShot.shot_size.startsWith("ECU")) {
    // Only prevent identical consecutive ECU_EYES -> ECU_EYES on same actor
    if (requestedSize === prevShot.shot_size) return "MCU";
    return requestedSize;
  }

  const prevTier = SHOT_SIZE_TIER[prevShot.shot_size];
  const curTier = SHOT_SIZE_TIER[requestedSize];
  if (prevTier === undefined || curTier === undefined) return requestedSize;

  const diff = Math.abs(curTier - prevTier);
  if (diff >= 2) return requestedSize;

  // Upgrade 0-tier or 1-tier same-subject jump to a clean >=2-tier cinematic contrast!
  if (prevShot.shot_size === "WS" && requestedSize === "TWO_SHOT") return "MCU";
  if (prevShot.shot_size === "WS" && requestedSize === "WS") return "MCU";
  if (prevShot.shot_size === "TWO_SHOT" && (requestedSize === "TWO_SHOT" || requestedSize === "MS")) return "CU";
  if (prevShot.shot_size === "MS" && (requestedSize === "MS" || requestedSize === "MCU")) return "CU";
  if (prevShot.shot_size === "MCU" && (requestedSize === "MCU" || requestedSize === "MS")) return "CU";
  if (prevShot.shot_size === "MCU" && requestedSize === "CU") return "ECU_EYES";
  if (prevShot.shot_size === "CU" && (requestedSize === "CU" || requestedSize === "MCU")) return "MS";
  return requestedSize;
}

/**
 * Calms unmotivated consecutive camera moves ("seasick PPT effect") while preserving all genuinely motivated moves:
 *  - Scene opening (`CRANE_DOWN` / `PANORAMA_SCAN`), scene closing (`CRANE_UP_FINALE` / `ISOLATION_PULL_OUT`),
 *  - Physical actor locomotion (`LATERAL_TRACK`),
 *  - Physical impacts (`IMPACT_SHAKE`, `STUMBLE_JOLT`),
 *  - Macro prop inserts (`prop_insert`).
 */
export function throttleUnmotivatedCameraMotion(rigSpec, {
  prevShot,
  sceneId,
  consecutiveMovingCount,
  maxConsecutiveMoving = 2,
  isMovingActor = false,
  hasJoltCue = false,
  isFirstShotInScene = false,
  isLastShotInScene = false,
  shotType = "dialogue",
  dpProfile = null,
}) {
  const rig = rigSpec?.rig || "LOCKED";
  if (rig === "LOCKED") return rigSpec;

  // Always preserve physically or structurally motivated camera movements!
  if (
    isMovingActor ||
    hasJoltCue ||
    isFirstShotInScene ||
    isLastShotInScene ||
    shotType === "prop_insert" ||
    rig === "LATERAL_TRACK" ||
    rig === "IMPACT_SHAKE" ||
    rig === "STUMBLE_JOLT" ||
    rig === "CRANE_UP_FINALE"
  ) {
    return rigSpec;
  }

  // Never repeat `DRAMATIC_PUSH_CU` back-to-back on consecutive dialogue shots in the same scene!
  if (prevShot && prevShot.scene_id === sceneId && prevShot.camera_motion?.rig === rig && rig === "DRAMATIC_PUSH_CU") {
    return dpProfile?.profile === "suspense_pursuit"
      ? { rig: "HANDHELD_SUBTLE", amount: 0.03 }
      : { rig: "LOCKED", amount: 0 };
  }

  if (consecutiveMovingCount >= maxConsecutiveMoving) {
    return { rig: "LOCKED", amount: 0 };
  }

  return rigSpec;
}
