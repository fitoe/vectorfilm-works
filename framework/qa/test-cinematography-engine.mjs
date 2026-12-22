/**
 * VF-Framework v8 — Cinematography Engine & Pure-Vector Camera Grammar Regression Suite
 * (`framework/qa/test-cinematography-engine.mjs`)
 *
 * Verifies:
 *  1. Act Cinematography Profiles, 30-Degree Rule jump-cut resolver & Anti-Seasick Tripod Discipline (`cinematography-bible.mjs`)
 *  2. Cutting-on-Motion (`"linear"` velocity continuity), Footstep-Locked `LATERAL_TRACK`, Damped Spring Impulses (`IMPACT_SHAKE` / `STUMBLE_JOLT`),
 *     Handheld Breathing Drift (`HANDHELD_SUBTLE`), and Multiplane Lateral Arc (`ARC_PARALLAX`) (`03-spatial-camera-solver.mjs` + `04-timeline-baker.mjs`)
 *  3. 2.5D Multiplane Parallax Spread (`0.72 .. 1.30`) & 3-Plane Optical Rack-Focus DOF (`applyDepthOfFieldToStageLayer` + `OTS` foreground shoulder blur)
 *  4. Pure-Vector Cinematography Grammar QA Gates (`[VectorCamera/SeasickOverMotion]`, `[VectorCamera/DeadStaticFilm]`, `[VectorCamera/FootstepDesyncSlide]`)
 *  5. Full Rust Engine Schema Validation (`validateVfScene`) with 0 bitmap renders!
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { WORKS_ROOT } from "../core/engine-bridge.mjs";
import { loadPrefabRegistry } from "../prefab-loader/svg-prefab-compiler.mjs";
import { parseVfsToStoryGraph } from "../contracts/vfs-parser.mjs";
import { solveWorldStateTimeline } from "../compiler/01-world-state-solver.mjs";
import { solveCinemaShots } from "../compiler/02-shot-solver.mjs";
import { solveSpatialAndCamera } from "../compiler/03-spatial-camera-solver.mjs";
import { bakeVfMaster } from "../compiler/04-timeline-baker.mjs";
import {
  CINEMA_CAMERA_RIGS,
  enforce30DegreeShotSizeJump,
  resolveSceneCinematographyProfile,
  throttleUnmotivatedCameraMotion,
} from "../director/cinematography-bible.mjs";
import { applyDepthOfFieldToStageLayer } from "../lighting/color-script-lighting.mjs";
import { buildDeclarativeSetDressedStageLayers } from "../designer2d/declarative-set-dresser.mjs";
import { auditPureVectorSceneGraph } from "./vector-scene-inspector.mjs";

const reg = loadPrefabRegistry(path.join(WORKS_ROOT, "prefabs"));

// 1. Unit Tests: Cinematography Bible (Act Profiles, 30-Degree Rule & Tripod Discipline)
assert.ok(CINEMA_CAMERA_RIGS.has("ARC_PARALLAX"));
assert.ok(CINEMA_CAMERA_RIGS.has("HANDHELD_SUBTLE"));

const profSuspense = resolveSceneCinematographyProfile({ beats: [{ mood: "ominous", line: "少女在荆棘密林中惊恐逃跑" }] }, 1, 5);
assert.equal(profSuspense.profile, "suspense_pursuit");
const profVigil = resolveSceneCinematographyProfile({ beats: [{ mood: "sorrow", line: "众人在水晶棺旁静静守候哀悼" }] }, 3, 5);
assert.equal(profVigil.profile, "elegiac_vigil");
const profEpic = resolveSceneCinematographyProfile({ beats: [{ mood: "joy", line: "破晓时分盛大庆贺典礼" }] }, 4, 5);
assert.equal(profEpic.profile, "epic_celebration");

// 30-Degree Rule: 1-tier same-subject jump (`MS -> MCU` or `CU -> CU`) upgrades to >=2-tier contrast
assert.equal(
  enforce30DegreeShotSizeJump("MCU", "heroine", { scene_id: "sc01", primary_subject: "heroine", shot_size: "MS" }, "sc01"),
  "CU",
  "Same-subject MS -> MCU must upgrade to MS -> CU to obey 30-degree rule"
);
assert.equal(
  enforce30DegreeShotSizeJump("CU", "heroine", { scene_id: "sc01", primary_subject: "heroine", shot_size: "CU" }, "sc01"),
  "MS",
  "Identical consecutive CU -> CU on same subject must step out to MS"
);
assert.equal(
  enforce30DegreeShotSizeJump("MCU", "helper", { scene_id: "sc01", primary_subject: "heroine", shot_size: "MS" }, "sc01"),
  "MCU",
  "Different primary subject must keep requested MCU untouched"
);

// Anti-Seasick Tripod Discipline: consecutive unmotivated DRAMATIC_PUSH_CU is calmed
const calmedPoetic = throttleUnmotivatedCameraMotion(
  { rig: "DRAMATIC_PUSH_CU", amount: 0.1 },
  {
    prevShot: { scene_id: "sc01", camera_motion: { rig: "DRAMATIC_PUSH_CU" } },
    sceneId: "sc01",
    consecutiveMovingCount: 1,
    maxConsecutiveMoving: 2,
    dpProfile: { profile: "storybook_poetic" },
  }
);
assert.equal(calmedPoetic.rig, "LOCKED", "Back-to-back DRAMATIC_PUSH_CU in storybook_poetic must calm to LOCKED");

const calmedSuspense = throttleUnmotivatedCameraMotion(
  { rig: "DRAMATIC_PUSH_CU", amount: 0.1 },
  {
    prevShot: { scene_id: "sc02", camera_motion: { rig: "DRAMATIC_PUSH_CU" } },
    sceneId: "sc02",
    consecutiveMovingCount: 1,
    maxConsecutiveMoving: 2,
    dpProfile: profSuspense,
  }
);
assert.equal(calmedSuspense.rig, "HANDHELD_SUBTLE", "Back-to-back DRAMATIC_PUSH_CU in suspense_pursuit must calm to HANDHELD_SUBTLE");

const preservedTrack = throttleUnmotivatedCameraMotion(
  { rig: "LATERAL_TRACK", amount: 0.12 },
  {
    prevShot: { scene_id: "sc02", camera_motion: { rig: "PANORAMA_SCAN" } },
    sceneId: "sc02",
    consecutiveMovingCount: 3,
    maxConsecutiveMoving: 1,
    isMovingActor: true,
  }
);
assert.equal(preservedTrack.rig, "LATERAL_TRACK", "Physically motivated LATERAL_TRACK must never be throttled");

// 2. Unit Tests: 2.5D Multiplane Parallax Spread & 3-Plane Optical Rack-Focus DOF
const outdoorSetLayers = buildDeclarativeSetDressedStageLayers({
  stageId: "stg_forest_parallax",
  setSpec: {
    shell: "pine_forest",
    time_of_day: "moonlit",
    foreground: "pines",
    props: [],
  },
  W: 1280,
  H: 720,
  groundY: 580,
});
const parallaxes = outdoorSetLayers.map((l) => l.parallax).filter((p) => typeof p === "number");
assert.ok(Math.min(...parallaxes) <= 0.75, `Far sky/moon parallax (${Math.min(...parallaxes)}) should be <= 0.75`);
assert.ok(Math.max(...parallaxes) >= 1.28, `Foreground silhouette parallax (${Math.max(...parallaxes)}) should be >= 1.28`);

const farSkyWs = applyDepthOfFieldToStageLayer({ id: "sky", parallax: 0.72, transform: { z: 0.5 } }, "WS");
assert.equal(farSkyWs.filters, undefined, "WS deep focus must NOT blur far background");

const farSkyCu = applyDepthOfFieldToStageLayer({ id: "sky", parallax: 0.72, transform: { z: 0.5 } }, "CU");
assert.equal(farSkyCu.filters?.[0]?.kind, "blur");
assert.equal(farSkyCu.filters?.[0]?.radius, 2.0, "CU shallow focus must apply 2.0px rack-focus blur to far background");

const farSkyEcu = applyDepthOfFieldToStageLayer({ id: "sky", parallax: 0.72, transform: { z: 0.5 } }, "ECU_EYES");
assert.equal(farSkyEcu.filters?.[0]?.radius, 3.4, "ECU_EYES macro focus must apply 3.4px blur to far background");

const fgEcu = applyDepthOfFieldToStageLayer({ id: "fg", parallax: 1.30, transform: { z: 31 } }, "ECU_EYES");
assert.equal(fgEcu.filters?.[0]?.radius, 5.4, "ECU_EYES macro focus must apply 5.4px bokeh blur to foreground occluders");

// 3. End-to-End Pure-Vector Compile + Rust Schema Validation (`validateVfScene`)
const testVfs = `---
id: test-cinematography-engine
title: 电影摄影引擎回归测试
style: storybook
cast:
  heroine: 少女 | snow_white | female_gentle
  hunter: 猎人 | royal_huntsman | male_deep
  prince: 王子 | noble_prince | male_bright
locations:
  woods: dark_thorn_woods
  glade: moonlit_glass_glade
---

# sc01_woods_pursuit [woods] (ominous, fade)
> cast: heroine@slot_left(sorrow), hunter@slot_right(ominous)
silent (2.6s, ominous): 幽暗密林深处寒风呼啸，枯枝在月光下投出长影。
* 1.3s WS @heroine (rig=CRANE_DOWN): 森林全景摇下建立空间
* 1.3s MS @heroine (rig=ARC_PARALLAX): 多平面视差横移观察少女
> move: hunter@entry_right->slot_right(determined)
hunter (ominous): 快逃往深山去吧，我绝不伤害你。
* 1.8s MS @hunter (rig=LATERAL_TRACK): 脚步同步横移跟拍猎人走近停步
* 1.4s OTS @heroine->@hunter (rig=LOCKED): 越肩镜头前景猎人虚化聚焦少女
* 1.3s MCU @heroine (rig=DRAMATIC_PUSH_CU): 连续情绪推镜一
* 1.3s CU @heroine (rig=DRAMATIC_PUSH_CU): 连续推镜二自动转为手持微呼吸稳定
silent (1.5s, ominous): 少女被盘根错节的树根猛然绊倒，大地剧烈一震！
* 1.5s MS @heroine (rig=STUMBLE_JOLT): 阻尼弹簧物理冲击曲线

# sc02_moonlit_vigil [glade] (warm, fade)
> cast: heroine@center(gentle), prince@slot_right(warm)
prince (warm): 漫长黑夜终于过去，晨曦照亮了整片山谷。
* 1.6s TWO_SHOT @prince->@heroine (rig=LOCKED): 沉稳三脚架双人构图
* 1.4s CU @heroine (rig=HANDHELD_SUBTLE): 细腻呼吸感特写
* 1.8s WS @heroine (rig=CRANE_UP_FINALE): 终幕升镜收束
`;

const rawStory = parseVfsToStoryGraph(testVfs);
const worldStory = solveWorldStateTimeline(rawStory, reg);
const audioTimingByBeat = new Map();
for (const sc of worldStory.scenes) {
  for (const b of sc.beats) {
    if (b.kind === "dialogue") {
      audioTimingByBeat.set(b.id, { fileName: null, duration: 4.2, visemes: [[0, "X"], [0.2, "A"], [1.5, "D"], [3.8, "X"]] });
    }
  }
}

const cinemaShots = solveCinemaShots(worldStory, audioTimingByBeat);
const spatialShots = solveSpatialAndCamera(cinemaShots, worldStory, reg, "16:9");

// Verify Lateral Track Footstep Lock (`mid_time <= primary.move_dur + 0.08`)
const trackShot = spatialShots.find((s) => s.camera_rig === "LATERAL_TRACK");
assert.ok(trackShot, "LATERAL_TRACK shot must exist");
const trackPrim = trackShot.placed_actors.find((a) => a.actor_id === trackShot.primary_subject);
assert.ok(trackPrim?.is_moving, "LATERAL_TRACK primary actor must be moving");
assert.ok(
  typeof trackShot.camera.mid_time === "number" && trackShot.camera.mid_time <= trackPrim.move_dur + 0.08,
  `LATERAL_TRACK camera mid_time (${trackShot.camera.mid_time}) must lock to actor move_dur (${trackPrim.move_dur})`
);

// Verify ARC_PARALLAX cutting-on-motion linear velocity
const arcShot = spatialShots.find((s) => s.camera_rig === "ARC_PARALLAX");
assert.ok(arcShot, "ARC_PARALLAX shot must exist");
assert.equal(arcShot.camera.easing, "linear", "ARC_PARALLAX must use 'linear' cutting-on-motion camera easing");
assert.ok(
  Math.abs(arcShot.camera.end_pos[0] - arcShot.camera.start_pos[0]) >= 15,
  "ARC_PARALLAX must create horizontal multiplane camera translation"
);

// Verify STUMBLE_JOLT damped spring easing
const joltShot = spatialShots.find((s) => s.camera_rig === "STUMBLE_JOLT");
assert.ok(joltShot, "STUMBLE_JOLT shot must exist");
assert.equal(joltShot.camera.easing, "damped_spring", "STUMBLE_JOLT must use 'damped_spring' impulse curve");

// Bake full `.vf` master & run Rust `vectorfilm-studio validate` + Pure-Vector Scene Graph Inspector (`skipCover: true` -> 0 bitmaps!)
const tmpOutDir = fs.mkdtempSync(path.join(os.tmpdir(), "vf-cinema-test-"));
try {
  const baked = bakeVfMaster({
    story: worldStory,
    solvedShots: spatialShots,
    prefabRegistry: reg,
    aspect: "16:9",
    outDir: tmpOutDir,
    skipCover: true,
    useDesigner2D: true,
    useDagCache: false,
  });

  assert.ok(baked.engineValidation.ok !== false, "Rust vectorfilm-studio validate must pass on compiled cinematography master");

  const vfDoc = JSON.parse(fs.readFileSync(baked.outJsonPath, "utf8"));

  // Check baked Damped Spring 6-point keyframes on STUMBLE_JOLT shot
  const compiledJolt = vfDoc.shots.find((s) => s.id === joltShot.id);
  assert.equal(compiledJolt.camera.position.keyframes.length, 6, "Damped spring camera position must bake 6 exponential decay keyframes");
  assert.equal(compiledJolt.camera.roll.keyframes.length, 6, "Damped spring camera roll must bake 6 rotational decay keyframes");

  // Check baked Handheld Breathing 4-point keyframes
  const hhShot = spatialShots.find((s) => s.camera_rig === "HANDHELD_SUBTLE");
  assert.ok(hhShot, "HANDHELD_SUBTLE shot must exist");
  const compiledHh = vfDoc.shots.find((s) => s.id === hhShot.id);
  assert.equal(compiledHh.camera.position.keyframes.length, 4, "HANDHELD_SUBTLE must bake 4 sinusoidal breathing drift keyframes");

  // Check baked OTS foreground shoulder optical blur (`radius: 1.5`)
  const otsShot = spatialShots.find((s) => s.shot_size === "OTS");
  assert.ok(otsShot && otsShot.ots_foreground_id, "OTS shot with foreground shoulder actor must exist");
  const compiledOts = vfDoc.shots.find((s) => s.id === otsShot.id);
  const fgShoulderLayer = compiledOts.layers.find((l) => l.id === `${otsShot.id}_act_${otsShot.ots_foreground_id}`);
  assert.ok(
    fgShoulderLayer?.filters?.some((f) => f.kind === "blur" && f.radius === 1.5),
    "OTS foreground shoulder actor must carry 1.5px optical shallow-DOF blur filter"
  );

  // Check Pure-Vector Scene Graph Inspector passes with 0 errors on compiled master
  const vectorErrors = auditPureVectorSceneGraph(vfDoc, baked.qaManifest.shots, {
    aspect: "16:9",
    story: worldStory,
  });
  assert.deepEqual(vectorErrors, [], `Expected 0 pure-vector QA errors, got: ${vectorErrors.join(" | ")}`);
} finally {
  fs.rmSync(tmpOutDir, { recursive: true, force: true });
}

// 4. Negative Gate Tests: Verify Pure-Vector Camera Grammar Inspector Catches Violations!
const seasickShots = Array.from({ length: 14 }, (_, i) => ({
  shot_id: `S${i + 1}`,
  scene_id: "sc01",
  camera_rig: i === 0 ? "LOCKED" : "DRAMATIC_PUSH_CU",
  duration: 2.0,
  actors: [],
}));
const seasickErrs = auditPureVectorSceneGraph({ symbols: [], shots: [], tracks: [] }, seasickShots);
assert.ok(
  seasickErrs.some((e) => e.includes("[VectorCamera/SeasickOverMotion]")),
  "Inspector must catch <20% steady shots ([VectorCamera/SeasickOverMotion])"
);

const deadStaticShots = Array.from({ length: 12 }, (_, i) => ({
  shot_id: `S${i + 1}`,
  scene_id: "sc01",
  camera_rig: "LOCKED",
  duration: 2.0,
  actors: [],
}));
const staticErrs = auditPureVectorSceneGraph({ symbols: [], shots: [], tracks: [] }, deadStaticShots);
assert.ok(
  staticErrs.some((e) => e.includes("[VectorCamera/DeadStaticFilm]")),
  "Inspector must catch 100% LOCKED film ([VectorCamera/DeadStaticFilm])"
);

const desyncShots = [
  {
    shot_id: "S01",
    scene_id: "sc01",
    camera_rig: "LATERAL_TRACK",
    primary_subject: "hunter",
    duration: 2.4,
    camera: { mid_time: 1.9 },
    actors: [{ actor_id: "hunter", is_moving: true, move_dur: 1.0, start_pos: [100, 580], end_pos: [450, 580] }],
  },
];
const desyncErrs = auditPureVectorSceneGraph({ symbols: [], shots: [], tracks: [] }, desyncShots);
assert.ok(
  desyncErrs.some((e) => e.includes("[VectorCamera/FootstepDesyncSlide]")),
  "Inspector must catch LATERAL_TRACK camera sliding after actor footsteps stop ([VectorCamera/FootstepDesyncSlide])"
);

console.log(
  JSON.stringify({
    ok: true,
    verified: [
      "act_cinematography_profiles_and_30_degree_rule",
      "anti_seasick_tripod_discipline",
      "cutting_on_motion_linear_velocity_and_arc_parallax",
      "footstep_locked_lateral_track",
      "damped_spring_impulses_and_handheld_breathing",
      "multiplane_parallax_0.72_to_1.30_and_3_plane_optical_dof",
      "ots_foreground_shoulder_blur_and_rust_engine_validate",
      "pure_vector_camera_grammar_qa_gates",
    ],
    compiledShots: spatialShots.length,
    bitmapRenders: 0,
  })
);
