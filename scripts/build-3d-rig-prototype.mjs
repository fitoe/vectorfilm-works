/**
 * Builds the 6-Shot 3D-Skeleton & Ellipsoid-Head -> 2D Pure-Vector Prototype Showcase Film
 * (`scripts/build-3d-rig-prototype.mjs` -> `outputs/rig3d-showcase/rig3d-showcase.json`)
 *
 * Demonstrates 6 spatial maneuvers impossible with flat 2D patch-puppets — baked 100% into
 * native VectorFilm cubic-Bézier `path_keyframes` + dynamic `transform.z` depth keyframes:
 *   S01: 360° Full-Body Turnaround & Head Ellipsoid Backface Culling (0° -> 90° -> 180° -> 270° -> 360°)
 *   S02: Bilateral 3D Depth-Crossing Arm Choreography (Queen & Dwarf crossing behind back <-> in front of chest)
 *   S03: Multi-Angle 3D Biomechanical Walk Stride (3/4 yaw=36° & Profile yaw=72° with 3D foreshortened limbs)
 *   S04: Single-Rig Continuous Standing -> Kneeling -> 90° Supine Collapse (ZERO `_supine` duplicate symbol!)
 *   S05: Virtual 3D Camera Orbit (-40° -> +40°) Around Crystal Bier & Co-Anchored 3D Hearth Brazier
 *   S06: Continuous Supine Sit-Up -> Standing -> Joyful Two-Handed Curtain Call
 */
import fs from "node:fs";
import path from "node:path";
import { WORKS_ROOT, renderGpuFrame, validateVfScene } from "../framework/core/engine-bridge.mjs";
import { synthesizeCleanBgmMp3, synthesizeStoryAudio } from "../framework/audio/audio-synthesizer.mjs";
import {
  bakeRig3DActorLayers,
  createCamera3D,
  orientedEllipseBezierD,
  project3DFrustumBezierD,
  rotMat3,
} from "../framework/rig3d/parametric-3d-rig.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));
const outDir = path.join(WORKS_ROOT, "outputs", "rig3d-showcase");
const audioDir = path.join(outDir, "audio");
fs.mkdirSync(audioDir, { recursive: true });

// 1. Synthesize clean Chinese voiceover narration + warm storybook score
const miniStory = {
  style: "storybook",
  narrator_voice: "narrator_warm",
  cast: [{ id: "princess", voice: "female_gentle" }],
  scenes: [
    {
      id: "sc_proto",
      beats: [
        { id: "b1", speaker: "narrator", mood: "wonder", text: "第一幕：球面头部与全身三百六十度旋转，远侧五官自动背面剔除，发髻与披风自然翻转。" },
        { id: "b2", speaker: "narrator", mood: "warm", text: "第二幕：双臂三维空间自由挥舞，按相机纵深实时前后遮挡，彻底告别单臂遮挡。" },
        { id: "b3", speaker: "narrator", mood: "gentle", text: "第三幕：多角度三维步态行走，微侧与正侧透视下双腿双臂反相咬合，手袖永不分离。" },
        { id: "b4", speaker: "narrator", mood: "sorrow", text: "第四幕：同一套三维骨骼从站立、屈膝到九十度仰卧躺倒，无需替身，侧脸五官自然朝上。" },
        { id: "b5", speaker: "narrator", mood: "vigil", text: "第五幕：三维相机环绕水晶棺与同坐标炉火运镜，多角色与火焰零视差漂移。" },
        { id: "b6", speaker: "princess", mood: "joy", text: "从仰卧平滑坐起、重新站立，纯二维贝塞尔矢量也能拥有自由的三维空间生命力！" },
      ],
    },
  ],
};

console.log("[Rig3D-Proto] Synthesizing narration & score...");
const audioMap = await synthesizeStoryAudio(miniStory, audioDir);
const bgmFile = "bgm_rig3d.mp3";
synthesizeCleanBgmMp3(path.join(audioDir, bgmFile), { durationSec: 46, style: "storybook" });

// Helper: 3D-projected Crystal Bier & 3D Hearth Brazier under `camOpts` so S05 camera orbit rotates stage props in true 3D!
function bake3DBierAndHearthLayers(shotId, stagePos, camKeyframes) {
  const bierBackKfs = [];
  const bierGlassKfs = [];
  const brazierBaseKfs = [];
  const brazierFlameKfs = [];

  for (const ck of camKeyframes) {
    const cam = createCamera3D(ck.cam);
    const R0 = rotMat3(0, 0, 0);
    // Velvet pedestal base `y: 0..38`, width `138`, depth `44`
    bierBackKfs.push({
      time: ck.time,
      easing: "ease_in_out",
      d: project3DFrustumBezierD(cam, [0, 0, 0], R0, 38, 132, 42, 0, 142, 46, 0),
    });
    // Translucent crystal canopy `y: 38..94`
    bierGlassKfs.push({
      time: ck.time,
      easing: "ease_in_out",
      d: project3DFrustumBezierD(cam, [0, 0, 0], R0, 94, 114, 34, 38, 132, 42, 0),
    });
    // Co-anchored 3D Brazier + Flame at `[-265, 0..86, -35]` in the SAME 3D world space!
    brazierBaseKfs.push({
      time: ck.time,
      easing: "ease_in_out",
      d: project3DFrustumBezierD(cam, [-265, 0, -35], R0, 52, 24, 24, 0, 18, 18, 0),
    });
    const flamePulse = 1 + 0.14 * Math.sin(ck.time * 7.5);
    const pFlame = cam.project([-265, 52 + 22 * flamePulse, -35]);
    brazierFlameKfs.push({
      time: ck.time,
      easing: "ease_in_out",
      d: orientedEllipseBezierD(pFlame.x, pFlame.y, 13 * pFlame.s, 0, 0, 24 * flamePulse * pFlame.s),
    });
  }

  return [
    {
      id: `${shotId}_bier_base`,
      vector_shape: {
        path_keyframes: bierBackKfs,
        fill: { kind: "solid", color: [52, 36, 76, 255] },
        stroke: { color: [216, 174, 88, 255], width: 2.2 },
      },
      transform: { position: stagePos, scale: [1, 1], rotation: 0, opacity: 1, z: 14 },
    },
    {
      id: `${shotId}_brazier_base`,
      vector_shape: {
        path_keyframes: brazierBaseKfs,
        fill: { kind: "solid", color: [72, 52, 44, 255] },
        stroke: { color: [196, 146, 72, 255], width: 1.6 },
      },
      transform: { position: stagePos, scale: [1, 1], rotation: 0, opacity: 1, z: 22 },
    },
    {
      id: `${shotId}_brazier_flame`,
      blend_mode: "screen",
      vector_shape: {
        path_keyframes: brazierFlameKfs,
        fill: { kind: "solid", color: [255, 178, 72, 240] },
        stroke: { color: [255, 240, 175, 255], width: 1.5 },
      },
      transform: { position: stagePos, scale: [1, 1], rotation: 0, opacity: 0.94, z: 22.5 },
    },
    {
      id: `${shotId}_bier_glass`,
      blend_mode: "screen",
      vector_shape: {
        path_keyframes: bierGlassKfs,
        fill: { kind: "solid", color: [148, 218, 245, 76] },
        stroke: { color: [242, 212, 124, 235], width: 2.2 },
      },
      transform: { position: stagePos, scale: [1, 1], rotation: 0, opacity: 0.85, z: 28 },
    },
  ];
}

function buildStageBackdropLayers(shotId, theme = "royal") {
  const palettes = {
    royal:   { top: [26, 20, 46, 255], bot: [52, 36, 78, 255], floor: [34, 24, 52, 255], trim: [212, 168, 84, 255] },
    forest:  { top: [18, 36, 48, 255], bot: [36, 68, 74, 255], floor: [28, 52, 44, 255], trim: [132, 192, 156, 255] },
    glade:   { top: [14, 24, 44, 255], bot: [30, 48, 78, 255], floor: [24, 42, 46, 255], trim: [158, 204, 228, 255] },
    sunrise: { top: [64, 38, 68, 255], bot: [176, 104, 86, 255], floor: [46, 64, 52, 255], trim: [244, 198, 108, 255] },
  };
  const p = palettes[theme] || palettes.royal;
  return [
    {
      id: `${shotId}_bg_sky`,
      vector_shape: {
        d: "M 0,0 L 1280,0 L 1280,586 L 0,586 Z",
        fill: { kind: "linear_gradient", start: [640, 60], end: [640, 586], color_start: p.top, color_end: p.bot },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 0 },
    },
    {
      id: `${shotId}_bg_glow`,
      blend_mode: "screen",
      vector_shape: {
        d: orientedEllipseBezierD(640, 320, 360, 0, 0, 210),
        fill: { kind: "radial_gradient", center: [640, 320], radius: 360, color_inner: [255, 228, 168, 52], color_outer: [255, 228, 168, 0] },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 1 },
    },
    {
      id: `${shotId}_bg_floor`,
      vector_shape: {
        d: "M 0,585 L 1280,585 L 1280,720 L 0,720 Z",
        fill: { kind: "solid", color: p.floor },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 2 },
    },
    {
      id: `${shotId}_bg_trim`,
      vector_shape: {
        d: "M 0,584 L 1280,584 L 1280,588 L 0,588 Z",
        fill: { kind: "solid", color: p.trim },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 0.72, z: 2.2 },
    },
  ];
}

function buildLetterboxAndCaption(shotId, badgeText, subText) {
  return [
    {
      id: `${shotId}_letterbox`,
      screen_space: true,
      symbol_instance: { symbol: "sym_ui_letterbox_1280x720" },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 88 },
    },
    {
      id: `${shotId}_badge`,
      screen_space: true,
      text: {
        content: badgeText,
        font_size: 18,
        color: [244, 206, 118, 240],
        align: "left",
      },
      transform: { position: [44, 30], scale: [1, 1], rotation: 0, opacity: 1, z: 92 },
    },
    {
      id: `${shotId}_sub`,
      screen_space: true,
      text: {
        content: subText,
        font_size: 22,
        color: [248, 246, 242, 255],
        stroke_color: [10, 12, 22, 230],
        stroke_width: 3.5,
        align: "center",
      },
      anchor: "center",
      transform: { position: [640, 678], scale: [1, 1], rotation: 0, opacity: 1, z: 92 },
    },
  ];
}

// Assemble the 6-Shot Timeline synced to synthesized audio durations!
const beatDur = (bid, minD = 6.0) => r2(Math.max(minD, (audioMap.get(bid)?.duration || 5.2) + 0.75));
const shots = [];
const audioTracks = [];
const assets = [{ id: "asset_bgm", kind: "audio", source: `./audio/${bgmFile}` }];
let tCursor = 0;

const pushShotWithVoice = (id, beatId, minD, buildLayersFn, extraShotProps = {}) => {
  const dur = beatDur(beatId, minD);
  const au = audioMap.get(beatId);
  if (au) {
    const aid = `asset_${beatId}`;
    assets.push({ id: aid, kind: "audio", source: `./audio/${au.fileName}` });
    audioTracks.push({
      id: `tr_${beatId}`,
      source: `./audio/${au.fileName}`,
      start: r2(tCursor + 0.22),
      volume: 1.0,
      kind: "voice",
    });
  }
  shots.push({
    id,
    start: r2(tCursor),
    duration: dur,
    background: [14, 16, 30, 255],
    camera: { position: [0, 0], zoom: 1.0 },
    ...extraShotProps,
    layers: buildLayersFn(dur),
  });
  tCursor = r2(tCursor + dur);
};

// S01: 360° Full-Body Turnaround & Head Ellipsoid Backface Culling
pushShotWithVoice("S01", "b1", 6.6, (dur) => {
  const kfs = [
    { time: 0.0,                 pose: { pelvisRot: [0, 0, 0],   headRot: [-4, 12, 0],  armL: { shoulder: [10, 0, -16], elbow: 22 }, armR: { shoulder: [-14, 0, 18], elbow: 28 }, mouthOpen: 0.12 } },
    { time: r2(dur * 0.18),      pose: { pelvisRot: [0, 68, 0],  headRot: [0, 14, 0],   armL: { shoulder: [-18, 0, -22], elbow: 28 }, armR: { shoulder: [16, 0, 22], elbow: 24 }, mouthOpen: 0.48 } },
    { time: r2(dur * 0.36),      pose: { pelvisRot: [0, 135, 0], headRot: [2, 10, 0],   armL: { shoulder: [-10, 0, -26], elbow: 20 }, armR: { shoulder: [-10, 0, 26], elbow: 20 }, blink: 1.0 } },
    { time: r2(dur * 0.52),      pose: { pelvisRot: [0, 180, 0], headRot: [0, 0, 0],    armL: { shoulder: [8, 0, -20], elbow: 16 },   armR: { shoulder: [8, 0, 20], elbow: 16 } } },
    { time: r2(dur * 0.72),      pose: { pelvisRot: [0, 272, 0], headRot: [-3, -12, 0], armL: { shoulder: [16, 0, -22], elbow: 26 },  armR: { shoulder: [-22, 0, 22], elbow: 32 }, mouthOpen: 0.42 } },
    { time: r2(dur * 0.90),      pose: { pelvisRot: [0, 345, 0], headRot: [-5, 6, 3],   armL: { shoulder: [-24, 0, -24], elbow: 34 }, armR: { shoulder: [-24, 0, 24], elbow: 34 }, browMood: "joy", mouthOpen: 0.25 } },
    { time: dur,                 pose: { pelvisRot: [0, 360, 0], headRot: [0, 0, 0],    armL: { shoulder: [0, 0, -12], elbow: 16 },   armR: { shoulder: [0, 0, 12], elbow: 16 }, browMood: "joy", mouthOpen: 0.08 } },
  ];
  return [
    ...buildStageBackdropLayers("S01", "royal"),
    ...bakeRig3DActorLayers({ layerIdPrefix: "S01_princess", archetype: "princess", stagePos: [640, 585], scale: 1.24, baseZ: 20, keyframes: kfs }),
    ...buildLetterboxAndCaption("S01", "VF-Rig3D [1/6]  360° 球面头部与全身旋转 · 自动背面剔除", "第一幕：全身 360° 旋转，远侧五官自动背面剔除，后发与披风自然翻转到前景。"),
  ];
}, { transition_in: { kind: "fade", duration: 0.5 }, post_process: { warmth: 0.12, vignette: 0.26, bloom_intensity: 0.14, bloom_threshold: 0.88 } });

// S02: Bilateral 3D Depth-Crossing Arm Choreography (Queen & Dwarf)
pushShotWithVoice("S02", "b2", 6.2, (dur) => {
  const queenKfs = [
    { time: 0.0,            pose: { pelvisRot: [0, 18, 0],  headRot: [-4, 10, 0],  browMood: "fury", armL: { shoulder: [32, 0, -18], elbow: 18 },  armR: { shoulder: [28, 0, 18], elbow: 18 }, mouthOpen: 0.1 } },
    { time: r2(dur * 0.28), pose: { pelvisRot: [0, -12, 0], headRot: [-8, -8, 0],  browMood: "fury", armL: { shoulder: [-78, 28, -32], elbow: 42 }, armR: { shoulder: [42, -15, 22], elbow: 14 }, mouthOpen: 0.65 } },
    { time: r2(dur * 0.58), pose: { pelvisRot: [0, 22, 0],  headRot: [-6, 14, 0],  browMood: "fury", armL: { shoulder: [38, 12, -20], elbow: 16 },  armR: { shoulder: [-86, -28, 34], elbow: 44 }, mouthOpen: 0.55 } },
    { time: r2(dur * 0.84), pose: { pelvisRot: [0, 4, 0],   headRot: [-10, 0, 0],  browMood: "fury", armL: { shoulder: [-105, 10, -38], elbow: 26 }, armR: { shoulder: [-105, -10, 38], elbow: 26 }, mouthOpen: 0.72 } },
    { time: dur,            pose: { pelvisRot: [0, 8, 0],   headRot: [-2, 6, 0],   browMood: "fury", armL: { shoulder: [-22, 0, -16], elbow: 24 },  armR: { shoulder: [-22, 0, 16], elbow: 24 }, mouthOpen: 0.12 } },
  ];
  const dwarfKfs = [
    { time: 0.0,            pose: { pelvisRot: [0, -24, 0], headRot: [-4, -10, 0], browMood: "joy", armL: { shoulder: [26, 0, -20], elbow: 20 },   armR: { shoulder: [-64, -20, 24], elbow: 38 }, mouthOpen: 0.2 } },
    { time: r2(dur * 0.32), pose: { pelvisRot: [0, -10, 0], headRot: [-6, -6, 4],  browMood: "joy", armL: { shoulder: [-82, 24, -28], elbow: 40 },  armR: { shoulder: [34, 0, 20], elbow: 16 }, mouthOpen: 0.55 } },
    { time: r2(dur * 0.64), pose: { pelvisRot: [0, -28, 0], headRot: [-8, -12, -3],browMood: "joy", armL: { shoulder: [-96, 12, -32], elbow: 28 },  armR: { shoulder: [-96, -12, 32], elbow: 28 }, mouthOpen: 0.45 } },
    { time: dur,            pose: { pelvisRot: [0, -18, 0], headRot: [-3, -8, 0],  browMood: "joy", armL: { shoulder: [-20, 0, -18], elbow: 24 },   armR: { shoulder: [-28, 0, 18], elbow: 28 }, mouthOpen: 0.1 } },
  ];
  return [
    ...buildStageBackdropLayers("S02", "royal"),
    ...bakeRig3DActorLayers({ layerIdPrefix: "S02_queen", archetype: "queen", stagePos: [440, 585], scale: 1.18, baseZ: 20, keyframes: queenKfs }),
    ...bakeRig3DActorLayers({ layerIdPrefix: "S02_dwarf", archetype: "dwarf", stagePos: [845, 585], scale: 1.18, baseZ: 22, keyframes: dwarfKfs }),
    ...buildLetterboxAndCaption("S02", "VF-Rig3D [2/6]  双臂三维穿插挥舞 · 相机深度 Z_cam 实时遮挡", "第二幕：王后与矮人双臂从背后挥至胸前，实时按三维深度自动切换遮挡层级。"),
  ];
}, { transition_in: { kind: "wipe_left", duration: 0.45 }, post_process: { warmth: 0.08, vignette: 0.28 } });

// S03: Multi-Angle 3D Biomechanical Walk Stride (3/4 yaw=38° & Profile yaw=74°)
pushShotWithVoice("S03", "b3", 6.2, (dur) => {
  const steps = 8;
  const buildWalkKfs = (yawDeg, strideAmp = 28) => {
    const arr = [];
    for (let i = 0; i <= steps; i++) {
      const t = r2((dur * i) / steps);
      const s = i % 2 === 0 ? 1 : -1;
      const bobY = i % 2 === 0 ? 0 : 4.5;
      arr.push({
        time: t,
        pose: {
          pos: [0, bobY, 0],
          pelvisRot: [3, yawDeg + s * 4, 0],
          spineRot: [2, -s * 6, 0],
          headRot: [-2, -yawDeg * 0.22, 0],
          legL: { hip: [-s * strideAmp, 0, -2], knee: s > 0 ? 8 : 34 },
          legR: { hip: [s * strideAmp, 0, 2],   knee: s < 0 ? 8 : 34 },
          armL: { shoulder: [s * (strideAmp * 0.95), 0, -10], elbow: s < 0 ? 30 : 12 },
          armR: { shoulder: [-s * (strideAmp * 0.95), 0, 10], elbow: s > 0 ? 30 : 12 },
          blink: i === 4 ? 1.0 : 0.0,
          mouthOpen: i % 3 === 1 ? 0.28 : 0.06,
        },
      });
    }
    return arr;
  };

  return [
    ...buildStageBackdropLayers("S03", "forest"),
    ...bakeRig3DActorLayers({
      layerIdPrefix: "S03_princess_walk",
      archetype: "princess",
      stagePos: [[0, [260, 585]], [dur, [630, 585], "linear"]],
      scale: 1.15,
      baseZ: 20,
      keyframes: buildWalkKfs(38, 26),
    }),
    ...bakeRig3DActorLayers({
      layerIdPrefix: "S03_dwarf_walk",
      archetype: "dwarf",
      stagePos: [[0, [670, 585]], [dur, [1030, 585], "linear"]],
      scale: 1.18,
      baseZ: 22,
      keyframes: buildWalkKfs(74, 30),
    }),
    ...buildLetterboxAndCaption("S03", "VF-Rig3D [3/6]  多角度三维步态（38° 微侧 & 74° 正侧）", "第三幕：三维髋膝肘肩反相联动，正侧与微侧透视自然缩短，手袖零错位。"),
  ];
}, { transition_in: { kind: "wipe_left", duration: 0.45 }, post_process: { warmth: -0.06, vignette: 0.26 } });

// S04: Single-Rig Continuous Standing -> Kneeling -> 90° Supine Collapse onto Bier!
pushShotWithVoice("S04", "b4", 6.8, (dur) => {
  const collapseKfs = [
    // 0.0s: Standing upright beside crystal bier
    {
      time: 0.0,
      pose: {
        pos: [24, 0, 0],
        pelvisRot: [0, 16, 0],
        headRot: [-4, 10, 0],
        browMood: "sorrow",
        armL: { shoulder: [-36, 16, -12], elbow: 48 },
        armR: { shoulder: [-48, -18, 12], elbow: 56 },
        mouthOpen: 0.22,
      },
    },
    // 1.3s: Startled gasp, hands clasp heart
    {
      time: r2(dur * 0.22),
      pose: {
        pos: [18, -4, 0],
        pelvisRot: [-6, 32, 10],
        spineRot: [10, 0, 6],
        headRot: [-12, 8, 6],
        browMood: "sorrow",
        armL: { shoulder: [-58, 28, -8], elbow: 78 },
        armR: { shoulder: [-62, -28, 8], elbow: 82 },
        blink: 0.5,
        mouthOpen: 0.62,
      },
    },
    // 2.6s: Drops to knees in 3D (`pos.y = -38`, tilting toward bier `roll = +42°`)
    {
      time: r2(dur * 0.44),
      pose: {
        pos: [14, -36, 0],
        pelvisRot: [4, 58, 42],
        spineRot: [8, 0, 12],
        headRot: [-6, 8, 4],
        browMood: "sorrow",
        legL: { hip: [-45, 0, -4], knee: 82 },
        legR: { hip: [-38, 0, 4],  knee: 76 },
        armL: { shoulder: [-44, 22, -10], elbow: 68 },
        armR: { shoulder: [-48, -22, 10], elbow: 72 },
        blink: 0.85,
        mouthOpen: 0.18,
      },
    },
    // 4.2s -> end: Settles smoothly into full horizontal supine (`roll = +89°`, `yaw = +76°` -> head left, feet right, upward profile!)
    {
      time: r2(dur * 0.66),
      pose: {
        pos: [16, -54, 0],
        pelvisRot: [0, 76, 89],
        spineRot: [0, 0, 0],
        headRot: [-4, 0, 0],
        browMood: "gentle",
        legL: { hip: [-4, 0, -2], knee: 8 },
        legR: { hip: [2, 0, 2],   knee: 6 },
        armL: { shoulder: [-42, 24, -8], elbow: 74 },
        armR: { shoulder: [-46, -24, 8], elbow: 76 },
        blink: 1.0,
        mouthOpen: 0.05,
      },
    },
    {
      time: dur,
      pose: {
        pos: [16, -54, 0],
        pelvisRot: [0, 76, 89],
        spineRot: [0, 0, 0],
        headRot: [-4, 0, 0],
        browMood: "gentle",
        legL: { hip: [-4, 0, -2], knee: 8 },
        legR: { hip: [2, 0, 2],   knee: 6 },
        armL: { shoulder: [-42, 24, -8], elbow: 74 },
        armR: { shoulder: [-46, -24, 8], elbow: 76 },
        blink: 1.0,
        mouthOpen: 0.05,
      },
    },
  ];

  const staticCam = [{ time: 0, cam: { yaw: 0, pitch: 6 } }, { time: dur, cam: { yaw: 0, pitch: 6 } }];
  const bierLayers = bake3DBierAndHearthLayers("S04", [640, 585], staticCam);

  return [
    ...buildStageBackdropLayers("S04", "glade"),
    bierLayers[0], // bier base behind princess (`z = 14`)
    bierLayers[1],
    bierLayers[2],
    ...bakeRig3DActorLayers({ layerIdPrefix: "S04_princess_fall", archetype: "princess", stagePos: [640, 585], scale: 1.12, baseZ: 20, keyframes: collapseKfs }),
    bierLayers[3], // translucent crystal canopy in front (`z = 28`)
    ...buildLetterboxAndCaption("S04", "VF-Rig3D [4/6]  单套骨骼连续「站立 → 屈膝 → 90° 仰卧」零替身", "第四幕：无需 _supine 替身，同一角色平滑躺入水晶棺，侧脸鼻尖与唇线自动朝上。"),
  ];
}, { transition_in: { kind: "wipe_left", duration: 0.45 }, post_process: { warmth: -0.18, vignette: 0.32 } });

// S05: True 3D Virtual Camera Orbit (-38° -> +38°) Around Sleeping Princess, Dwarfs & Co-Anchored 3D Hearth Brazier!
pushShotWithVoice("S05", "b5", 6.4, (dur) => {
  const camKfs = [
    { time: 0.0,            cam: { yaw: -38, pitch: 14, target: [0, 75, 0] } },
    { time: r2(dur * 0.5),  cam: { yaw: 0,   pitch: 8,  target: [0, 75, 0] } },
    { time: dur,            cam: { yaw: 38,  pitch: 14, target: [0, 75, 0] } },
  ];
  const supinePose = {
    pos: [16, -54, 0],
    pelvisRot: [0, 76, 89],
    headRot: [-4, 0, 0],
    browMood: "gentle",
    legL: { hip: [-4, 0, -2], knee: 8 },
    legR: { hip: [2, 0, 2],   knee: 6 },
    armL: { shoulder: [-42, 24, -8], elbow: 74 },
    armR: { shoulder: [-46, -24, 8], elbow: 76 },
    blink: 1.0,
    mouthOpen: 0.05,
  };
  const princessOrbitKfs = camKfs.map((ck) => ({ time: ck.time, cam: ck.cam, pose: supinePose }));
  const dwarfLeftOrbitKfs = camKfs.map((ck, idx) => ({
    time: ck.time,
    cam: ck.cam,
    pose: {
      pos: [-168, 0, -18],
      pelvisRot: [4, 34, 0],
      headRot: [10 + idx * 2, 12, 0],
      browMood: "sorrow",
      armL: { shoulder: [-52, 18, -12], elbow: 68 },
      armR: { shoulder: [-56, -18, 12], elbow: 72 },
      mouthOpen: 0.08,
    },
  }));
  const dwarfRightOrbitKfs = camKfs.map((ck, idx) => ({
    time: ck.time,
    cam: ck.cam,
    pose: {
      pos: [178, 0, -18],
      pelvisRot: [4, -34, 0],
      headRot: [10 + idx * 2, -12, 0],
      browMood: "sorrow",
      armL: { shoulder: [-48, 16, -14], elbow: 64 },
      armR: { shoulder: [-52, -16, 14], elbow: 68 },
      mouthOpen: 0.08,
    },
  }));

  const bierLayers = bake3DBierAndHearthLayers("S05", [640, 585], camKfs);
  return [
    ...buildStageBackdropLayers("S05", "glade"),
    ...bakeRig3DActorLayers({ layerIdPrefix: "S05_dwarf_l", archetype: "dwarf", stagePos: [640, 585], scale: 1.08, baseZ: 12, keyframes: dwarfLeftOrbitKfs }),
    ...bakeRig3DActorLayers({ layerIdPrefix: "S05_dwarf_r", archetype: "dwarf", stagePos: [640, 585], scale: 1.08, baseZ: 12.5, keyframes: dwarfRightOrbitKfs }),
    bierLayers[0],
    bierLayers[1],
    bierLayers[2],
    ...bakeRig3DActorLayers({ layerIdPrefix: "S05_princess_orbit", archetype: "princess", stagePos: [640, 585], scale: 1.12, baseZ: 20, keyframes: princessOrbitKfs }),
    bierLayers[3],
    ...buildLetterboxAndCaption("S05", "VF-Rig3D [5/6]  虚拟 3D 摄像机环绕运镜（-38° → +38°）· 零视差漂移", "第五幕：相机环绕水晶棺、守夜矮人与三维炉灯旋转，透视精准统一零漂移。"),
  ];
}, { post_process: { warmth: -0.22, vignette: 0.34, bloom_intensity: 0.16, bloom_threshold: 0.86 } });

// S06: Awakening Sit-Up from Supine -> Standing -> Joyful Two-Handed Finale!
pushShotWithVoice("S06", "b6", 6.4, (dur) => {
  const wakeKfs = [
    // 0.0s: Supine eyes closed
    {
      time: 0.0,
      pose: {
        pos: [16, -54, 0],
        pelvisRot: [0, 76, 89],
        headRot: [-4, 0, 0],
        browMood: "gentle",
        armL: { shoulder: [-42, 24, -8], elbow: 74 },
        armR: { shoulder: [-46, -24, 8], elbow: 76 },
        blink: 1.0,
        mouthOpen: 0.05,
      },
    },
    // 1.1s: Eyes open while lying supine!
    {
      time: r2(dur * 0.18),
      pose: {
        pos: [16, -54, 0],
        pelvisRot: [0, 70, 82],
        headRot: [-8, -10, -4],
        browMood: "joy",
        armL: { shoulder: [-38, 20, -10], elbow: 64 },
        armR: { shoulder: [-44, -20, 10], elbow: 66 },
        blink: 0.0,
        mouthOpen: 0.28,
      },
    },
    // 2.6s: Sits up in 3D (`roll = +82° -> +22°`, `yaw = 36°`)
    {
      time: r2(dur * 0.44),
      pose: {
        pos: [6, -26, 12],
        pelvisRot: [6, 36, 22],
        spineRot: [-8, -12, -10],
        headRot: [-6, -10, -4],
        browMood: "joy",
        legL: { hip: [-48, 0, -4], knee: 68 },
        legR: { hip: [-42, 0, 4],  knee: 62 },
        armL: { shoulder: [-32, 12, -18], elbow: 36 },
        armR: { shoulder: [-54, -16, 22], elbow: 42 },
        mouthOpen: 0.56,
      },
    },
    // 4.4s: Stands tall facing camera (`yaw = 0°, roll = 0°`), both arms raised in joyful greeting!
    {
      time: r2(dur * 0.72),
      pose: {
        pos: [0, 0, 18],
        pelvisRot: [0, 0, 0],
        spineRot: [-4, 0, 0],
        headRot: [-6, 0, 0],
        browMood: "joy",
        legL: { hip: [0, 0, -3], knee: 2 },
        legR: { hip: [0, 0, 3],  knee: 2 },
        armL: { shoulder: [-96, 16, -34], elbow: 28 },
        armR: { shoulder: [-96, -16, 34], elbow: 28 },
        mouthOpen: 0.64,
      },
    },
    {
      time: dur,
      pose: {
        pos: [0, 0, 18],
        pelvisRot: [0, 4, 0],
        headRot: [-3, 0, 2],
        browMood: "joy",
        armL: { shoulder: [-54, 10, -26], elbow: 32 },
        armR: { shoulder: [-54, -10, 26], elbow: 32 },
        mouthOpen: 0.16,
        mouthSpread: 0.25,
      },
    },
  ];

  const cheerDwarfKfs = (sideSign) => [
    { time: 0.0,           pose: { pelvisRot: [0, -sideSign * 28, 0], headRot: [4, -sideSign * 10, 0], browMood: "gentle", armL: { shoulder: [-16, 0, -16], elbow: 22 }, armR: { shoulder: [-16, 0, 16], elbow: 22 } } },
    { time: r2(dur * 0.5), pose: { pos: [0, 8, 0], pelvisRot: [0, -sideSign * 16, 0], headRot: [-8, -sideSign * 6, 0], browMood: "joy", armL: { shoulder: [-115, 10, -32], elbow: 20 }, armR: { shoulder: [-115, -10, 32], elbow: 20 }, mouthOpen: 0.55 } },
    { time: dur,           pose: { pelvisRot: [0, -sideSign * 12, 0], headRot: [-4, -sideSign * 4, 0], browMood: "joy", armL: { shoulder: [-75, 10, -26], elbow: 26 }, armR: { shoulder: [-75, -10, 26], elbow: 26 }, mouthOpen: 0.18 } },
  ];

  return [
    ...buildStageBackdropLayers("S06", "sunrise"),
    ...bakeRig3DActorLayers({ layerIdPrefix: "S06_dwarf_l", archetype: "dwarf", stagePos: [310, 585], scale: 1.12, baseZ: 18, keyframes: cheerDwarfKfs(-1) }),
    ...bakeRig3DActorLayers({ layerIdPrefix: "S06_dwarf_r", archetype: "dwarf", stagePos: [970, 585], scale: 1.12, baseZ: 18.5, keyframes: cheerDwarfKfs(+1) }),
    ...bakeRig3DActorLayers({ layerIdPrefix: "S06_princess_wake", archetype: "princess", stagePos: [640, 585], scale: 1.18, baseZ: 22, keyframes: wakeKfs }),
    ...buildLetterboxAndCaption("S06", "VF-Rig3D [6/6]  从仰卧连续坐起站立 · 纯 2D 贝塞尔矢量输出", "从仰卧平滑坐起、重新站立，纯二维贝塞尔矢量也能拥有自由的三维空间生命力！"),
  ];
}, { transition_in: { kind: "fade", duration: 0.5 }, transition_out: { kind: "fade", duration: 0.7 }, post_process: { warmth: 0.30, vignette: 0.24, bloom_intensity: 0.16, bloom_threshold: 0.88 } });

// Add fade-out on S05 to pair cleanly with S06 fade-in!
shots[4].transition_out = { kind: "fade", duration: 0.45 };

audioTracks.unshift({
  id: "tr_bgm",
  source: `./audio/${bgmFile}`,
  start: 0,
  volume: 0.24,
  kind: "bgm",
});

const sceneDoc = {
  schema: "vectorfilm.scene/v0",
  project: "rig3d-showcase",
  title: "VectorFilm 2.5D：三维骨骼与球面头矢量投影原型",
  canvas: {
    width: 1280,
    height: 720,
    background: [12, 14, 26, 255],
  },
  duration: r2(tCursor),
  assets,
  audio: audioTracks,
  symbols: [
    {
      id: "sym_ui_letterbox_1280x720",
      duration: 10,
      default_slots: {},
      layers: [
        {
          id: "sym_ui_letterbox_1280x720_top",
          vector_shape: { d: "M 0,0 L 1280,0 L 1280,74 L 0,74 Z", fill: { kind: "solid", color: [6, 8, 16, 255] } },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 0 },
        },
        {
          id: "sym_ui_letterbox_1280x720_bot",
          vector_shape: { d: "M 0,646 L 1280,646 L 1280,720 L 0,720 Z", fill: { kind: "solid", color: [6, 8, 16, 255] } },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 0 },
        },
      ],
    },
  ],
  shots,
};

const scenePath = path.join(outDir, "rig3d-showcase.json");
fs.writeFileSync(scenePath, JSON.stringify(sceneDoc, null, 2), "utf8");
validateVfScene(scenePath);

// Render theatrical cover poster from S05 / S06
const coverPath = path.join(outDir, "cover-16x9.png");
renderGpuFrame(scenePath, {
  time: r2(shots[5].start + shots[5].duration * 0.74),
  width: 1280,
  height: 720,
  outPath: coverPath,
});

console.log(
  `[Rig3D-Proto] Built & validated ${scenePath} (${(fs.statSync(scenePath).size / 1024).toFixed(1)} KB, ${shots.length} shots, ${tCursor}s)`
);
