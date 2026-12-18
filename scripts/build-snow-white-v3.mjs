#!/usr/bin/env node
/**
 * Snow White v3 — Complete 12-Shot Pure-Vector Cinema Motion-Graphics Edition
 * Built cleanly inside `vectorfilm-works` using the external `vectorfilm` engine.
 *
 * 3 Batches (12 shots, ~78s total) with 100% unified Cinema-v2 character symbols,
 * all 6 commercial MG primitives, complete classic fairytale plot (including Huntsman
 * & Ribbon/Comb traps), continuous crossfaded orchestral BGM, and 8-viseme lip-sync!
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { WORKS_ROOT, VF_AUDIO_PIPELINE, VF_BATCH_STITCH, VF_STUDIO_BIN, loadAuditQa, assertEngineInstalled } from "./engine.mjs";
import { getAllUnifiedSymbols, STORYBOOK_MG_ANIMATIONS, unifiedActorLayer } from "../packs/motion-graphics-kit/storybook-mg.mjs";

assertEngineInstalled();
const auditVectorFilmAsset = await loadAuditQa();

const solid = (c) => ({ kind: "solid", color: c });
const linGrad = (x0, y0, x1, y1, c0, c1) => ({ kind: "linear_gradient", start: [x0, y0], end: [x1, y1], color_start: c0, color_end: c1 });
const radGrad = (cx, cy, r, c0, c1) => ({ kind: "radial_gradient", center: [cx, cy], radius: r, color_inner: c0, color_outer: c1 });

function layer(id, d, fill, z, opts = {}) {
  return {
    id,
    ...(opts.screen_space ? { screen_space: true } : {}),
    ...(opts.parallax !== undefined ? { parallax: opts.parallax } : {}),
    ...(opts.entrance ? { entrance: opts.entrance } : {}),
    ...(opts.ambient ? { ambient: opts.ambient } : {}),
    ...(opts.blend_mode ? { blend_mode: opts.blend_mode } : {}),
    vector_shape: { d, ...(fill ? { fill } : {}), ...(opts.stroke ? { stroke: opts.stroke } : {}) },
    cel_shade: false,
    transform: { position: opts.pos || [0, 0], pivot: opts.pivot || [0, 0], scale: opts.scale || [1, 1], rotation: opts.rot || 0, opacity: opts.opacity ?? 1, z },
  };
}

function subLayers(shotId, text) {
  return [
    {
      id: `${shotId}_sub_bg`, screen_space: true,
      vector_shape: { d: "M 124,634 Q 124,624 138,624 L 1142,624 Q 1156,624 1156,634 L 1156,694 Q 1156,704 1142,704 L 138,704 Q 124,704 124,694 Z", fill: solid([8, 10, 18, 186]) },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 90 },
    },
    {
      id: `${shotId}_sub`, screen_space: true, anchor: "center",
      text: { content: text, font_size: 21, max_width: 990, line_height: 1.32, color: [255, 252, 245, 255], stroke_color: [8, 10, 18, 225], stroke_width: 3, align: "center" },
      transform: { position: [640, 664], scale: [1, 1], rotation: 0, opacity: 1, z: 95 },
    },
  ];
}

function pinePath(x, yBase, h, w) {
  const yTop = yBase - h;
  return `M ${x},${yTop} L ${x + w * 0.28},${yTop + h * 0.28} L ${x + w * 0.14},${yTop + h * 0.28} L ${x + w * 0.42},${yTop + h * 0.58} L ${x + w * 0.22},${yTop + h * 0.58} L ${x + w * 0.52},${yBase} L ${x - w * 0.52},${yBase} L ${x - w * 0.22},${yTop + h * 0.58} L ${x - w * 0.42},${yTop + h * 0.58} L ${x - w * 0.14},${yTop + h * 0.28} L ${x - w * 0.28},${yTop + h * 0.28} Z`;
}

function snowflakePath(r = 32) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x2 = Math.cos(a) * r, y2 = Math.sin(a) * r;
    const xm = Math.cos(a) * r * 0.62, ym = Math.sin(a) * r * 0.62;
    pts.push(`M 0,0 L ${x2.toFixed(1)},${y2.toFixed(1)}`);
    pts.push(`M ${xm.toFixed(1)},${ym.toFixed(1)} L ${(xm + Math.cos(a + 0.55) * r * 0.28).toFixed(1)},${(ym + Math.sin(a + 0.55) * r * 0.28).toFixed(1)}`);
    pts.push(`M ${xm.toFixed(1)},${ym.toFixed(1)} L ${(xm + Math.cos(a - 0.55) * r * 0.28).toFixed(1)},${(ym + Math.sin(a - 0.55) * r * 0.28).toFixed(1)}`);
  }
  return pts.join(" ");
}

const SYMBOLS = getAllUnifiedSymbols();
const projDir = path.join(WORKS_ROOT, "projects", "snow-white-v3");
const batchDir = path.join(projDir, "batches");
const outDir = path.join(projDir, "output");
fs.mkdirSync(batchDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });

function writeAndAudioBatch(name, shots) {
  let t = 0;
  for (const s of shots) { s.start = Number(t.toFixed(2)); t += s.duration; }
  const scene = {
    schema: "vectorfilm.scene/v0",
    project: name,
    duration: Number(t.toFixed(2)),
    canvas: { width: 1280, height: 720, background: [14, 20, 40, 255] },
    assets: [],
    audio: [],
    style_profile: { stroke_scale: 1, force_ink: false, default_cel_shade: false, grain: 0.04, bloom: 0.16 },
    animations: STORYBOOK_MG_ANIMATIONS,
    symbols: SYMBOLS,
    shots,
  };
  const bPath = path.join(batchDir, `${name}.json`);
  fs.writeFileSync(bPath, JSON.stringify(scene, null, 2), "utf8");
  execFileSync("node", [VF_AUDIO_PIPELINE, bPath], { stdio: "inherit" });
  const doc = JSON.parse(fs.readFileSync(bPath, "utf8"));
  const qa = auditVectorFilmAsset(doc, { strictCore: true });
  console.log(`[v3:${name}] QA: ${qa.ok ? "PASS" : "FAIL"} (${qa.score}/100)`);
  if (!qa.ok) process.exit(1);
  return bPath;
}

// ── ACT I: Winter Kingdom, 3 Blood Drops, Magic Mirror Jealousy, Huntsman Mercy ──
const b1Path = writeAndAudioBatch("sw-v3-act1", [
  {
    id: "s01_winter_window", duration: 5.4, ground_y: 585, background: [14, 24, 54, 255],
    transition_in: { kind: "fade", duration: 0.55 },
    camera: { position: { keyframes: [[0, [-55, 10]], [5.4, [62, -16], "ease_in_out"]] }, zoom: { keyframes: [[0, 1.0], [5.4, 1.13, "ease_in_out"]] } },
    layers: [
      layer("s1_sky", "M -200,-100 L 1480,-100 L 1480,820 L -200,820 Z", linGrad(640, 0, 640, 720, [14, 24, 54, 255], [70, 96, 152, 255]), -40, { parallax: 0.06 }),
      layer("s1_aurora", "M -120,150 Q 260,54 640,136 T 1420,104 L 1420,260 Q 1000,184 640,244 T -120,234 Z", linGrad(0, 80, 1280, 250, [92, 224, 212, 62], [164, 126, 242, 48]), -36, { parallax: 0.14, ambient: { kind: "drift", amp: 14 }, blend_mode: "screen" }),
      layer("s1_moon_halo", "M 780,150 A 170,170 0 1 0 1120,150 A 170,170 0 1 0 780,150 Z", radGrad(950, 150, 170, [255, 248, 220, 165], [255, 248, 220, 0]), -34, { parallax: 0.18, ambient: { kind: "pulse", amp: 5, freq: 1.3 } }),
      layer("s1_moon", "M 902,150 A 48,48 0 1 0 998,150 A 48,48 0 1 0 902,150 Z", solid([255, 252, 236, 255]), -33, { parallax: 0.18 }),
      layer("s1_peaks", "M -140,460 L 140,248 L 380,380 L 660,206 L 940,350 L 1220,226 L 1440,420 L 1440,720 L -140,720 Z", linGrad(0, 206, 0, 560, [62, 88, 142, 255], [30, 44, 80, 255]), -28, { parallax: 0.28 }),
      layer("s1_castle", "M 470,450 L 470,328 L 496,264 L 522,328 L 522,360 L 566,360 L 566,292 L 598,220 L 630,292 L 630,352 L 674,352 L 674,312 L 700,256 L 726,312 L 726,450 Z", linGrad(598, 220, 598, 450, [36, 48, 86, 255], [20, 28, 56, 255]), -22, { parallax: 0.44 }),
      layer("s1_hill", "M -160,510 Q 240,422 640,478 T 1440,460 L 1440,720 L -160,720 Z", linGrad(0, 430, 0, 720, [226, 236, 252, 255], [166, 186, 218, 255]), -16, { parallax: 0.68 }),
      layer("s1_pines", `${pinePath(260, 522, 175, 92)} ${pinePath(970, 525, 185, 98)}`, solid([24, 42, 68, 240]), -14, { parallax: 0.72 }),
      { id: "s1_rays", god_rays: { origin: [950, 130], ray_count: 6, length: 920, angle_deg: 132, spread_deg: 36, color: [224, 240, 255, 68] }, transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: -6 } },
      layer("s1_win_wall", "M -240,-120 L 1520,-120 L 1520,840 L -240,840 Z M 230,540 L 230,240 C 230,68 1050,68 1050,240 L 1050,540 Z", linGrad(0, 0, 0, 720, [26, 20, 34, 255], [14, 10, 20, 255]), 12, { parallax: 1.24 }),
      layer("s1_win_trim", "M 230,540 L 230,240 C 230,68 1050,68 1050,240 L 1050,540 Z", null, 14, { parallax: 1.24, stroke: { color: [198, 156, 72, 195], width: 5, ink: false } }),
      unifiedActorLayer("s1_mother", "mother_queen", { pos: [390, 585], scale: 1.04, z: 18, expr: "neutral", clip: "talk", dur: 5.4, parallax: 1.15, entrance: { kind: "slide_right", delay: 0.12, duration: 0.6, dist: 90 } }),
      { id: "s1_snow", weather: { kind: "snow", intensity: 0.72, wind: -52, color: [248, 252, 255, 215] }, transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 22 } },
      ...subLayers("s1", "从前，凛冬乌木窗前，善良的王后缝衣扎破手指，三滴鲜血落在白雪上。"),
    ],
  },
  {
    id: "s02_three_drops_blood", duration: 5.0, ground_y: 585, background: [236, 244, 254, 255],
    transition_in: { kind: "iris_circle", duration: 0.5 },
    camera: { position: { keyframes: [[0, [0, -10]], [5.0, [0, 12], "ease_in_out"]] }, zoom: { keyframes: [[0, 1.0], [5.0, 1.13, "ease_in_out"]] } },
    layers: [
      layer("s2_bg", "M -120,-80 L 1400,-80 L 1400,800 L -120,800 Z", radGrad(640, 340, 740, [252, 254, 255, 255], [186, 206, 234, 255]), -30),
      layer("s2_bar", "M -120,-80 L 1400,-80 L 1400,88 L -120,88 Z", solid([22, 18, 30, 255]), -10),
      ...[[220, 220, 44, 0.05], [1040, 200, 52, 0.18], [320, 480, 36, 0.3], [960, 460, 46, 0.42]].map(([x, y, r, del], i) =>
        layer(`s2_f_${i}`, snowflakePath(r), null, -15 + i, { pos: [x, y], stroke: { color: [164, 194, 232, 155], width: 2.2, ink: false }, entrance: { kind: "scale_in", delay: del, duration: 0.55 }, ambient: { kind: "sway", amp: 14, freq: 0.8, phase: i } })),
      layer("s2_needle", "M 640,126 L 980,44 L 986,58 L 644,132 Z", linGrad(640, 126, 980, 44, [255, 238, 164, 255], [184, 132, 38, 255]), 12, { entrance: { kind: "slide_left", delay: 0.1, duration: 0.6, dist: 180 } }),
      ...[[430, 350, 0.4], [640, 410, 1.3], [845, 340, 2.2]].flatMap(([x, y, st], idx) => {
        const ed = Number((st + 0.5).toFixed(2));
        return [
          { id: `s2_rip_${idx}`, fx: { kind: "ripple", x, y, rings: 3, max_radius: 135, delay: ed, period: 1.9, width: 3.6, aspect: 0.56, color: [216, 36, 56, 220] }, transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 4 + idx } },
          {
            id: `s2_drp_${idx}`,
            vector_shape: { d: "M 0,-28 C 16,-8 22,12 0,24 C -22,12 -16,-8 0,-28 Z", fill: radGrad(-5, -4, 26, [252, 68, 86, 255], [148, 14, 30, 255]) },
            transform: { position: { keyframes: [[0, [x, 120]], [st, [x, 120]], [ed, [x, y], "ease_in"], [5.0, [x, y]]] }, scale: { keyframes: [[0, [0.3, 0.3]], [st, [0.75, 1.35]], [ed, [1.65, 0.95], "ease_out"], [5.0, [1.85, 1.05]]] }, rotation: 0, opacity: { keyframes: [[0, 0], [st, 1], [5.0, 1]] }, z: 8 + idx },
          },
        ];
      }),
      ...subLayers("s2", "她许愿生下肤如白雪、唇如鲜血、发如乌木的女儿——白雪公主。"),
    ],
  },
  {
    id: "s03_mirror_jealousy", duration: 6.2, ground_y: 585, background: [20, 10, 36, 255],
    transition_in: { kind: "wipe_left", duration: 0.45 },
    camera: { position: { keyframes: [[0, [-36, 8]], [6.2, [48, -16], "ease_in_out"]] }, zoom: { keyframes: [[0, 1.02], [6.2, 1.16, "ease_in_out"]] } },
    layers: [
      layer("s3_bg", "M -180,-80 L 1460,-80 L 1460,800 L -180,800 Z", radGrad(760, 300, 680, [56, 24, 92, 255], [14, 6, 26, 255]), -36, { parallax: 0.2 }),
      layer("s3_pillars", "M 60,-40 L 142,-40 L 142,640 L 60,640 Z M 1138,-40 L 1220,-40 L 1220,640 L 1138,640 Z", linGrad(0, 0, 0, 640, [74, 36, 112, 255], [24, 10, 40, 255]), -24, { parallax: 0.65 }),
      layer("s3_carpet", "M -120,546 L 1400,546 L 1400,740 L -120,740 Z", linGrad(640, 546, 640, 740, [118, 22, 48, 255], [42, 8, 20, 255]), -16, { parallax: 0.9 }),
      layer("s3_aura", "M 490,295 A 280,290 0 1 0 1050,295 A 280,290 0 1 0 490,295 Z", radGrad(770, 295, 285, [82, 248, 208, 135], [82, 248, 208, 0]), -12, { parallax: 0.95, ambient: { kind: "pulse", amp: 7, freq: 1.8 }, blend_mode: "screen" }),
      { id: "s3_rings", fx: { kind: "magic_rings", x: 770, y: 295, radius: 195, color: [128, 255, 224, 210] }, transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: -10 } },
      layer("s3_frame", "M 622,84 C 622,12 918,12 918,84 L 918,488 C 918,554 622,554 622,488 Z", linGrad(622, 30, 918, 530, [252, 214, 102, 255], [142, 92, 24, 255]), -6, { parallax: 0.96 }),
      layer("s3_glass", "M 650,104 C 650,52 890,52 890,104 L 890,466 C 890,518 650,518 650,466 Z", radGrad(770, 274, 215, [138, 255, 228, 245], [16, 54, 68, 255]), -4, { parallax: 0.96 }),
      // Unified Snow White appearing in the Magic Mirror's reflection as the fairest of all!
      unifiedActorLayer("s3_sw_ref", "snow_white", { pos: [770, 488], scale: 0.88, flip: true, z: 0, expr: "happy", clip: "idle", dur: 6.2, parallax: 0.96, entrance: { kind: "scale_in", delay: 0.9, duration: 0.65 } }),
      unifiedActorLayer("s3_queen", "evil_queen", { pos: [350, 585], scale: 1.14, z: 18, expr: "angry", clip: "command", dur: 6.2, speaker: "queen", parallax: 1.12, entrance: { kind: "slide_right", delay: 0.15, duration: 0.6, dist: 110 } }),
      { id: "s3_sparks", particles: { seed: 333, rate: 20, lifetime: 3.4, spread: [240, 360], velocity: [0, -34], velocity_jitter: [22, 16], gravity: [0, 0], color: [152, 255, 230, 235], size: 3.4, scale_range: [0.5, 1.4] }, transform: { position: [770, 300], scale: [1, 1], rotation: 0, opacity: 1, z: 4 } },
      ...subLayers("s3", "狠毒的新王后问魔镜谁最美，魔镜诚实回答：白雪公主比您美一千倍！"),
    ],
  },
  {
    id: "s04_huntsman_forest", duration: 6.0, ground_y: 585, background: [10, 20, 42, 255],
    transition_in: { kind: "fade", duration: 0.45 },
    camera: { position: { keyframes: [[0, [-70, 0]], [6.0, [95, -10], "ease_in_out"]] }, zoom: { keyframes: [[0, 1.04], [6.0, 1.14, "ease_in_out"]] }, focus_z: 12, aperture: 0.12, shake: { intensity: 2.0, freq: 14 } },
    layers: [
      layer("s4_sky", "M -240,-100 L 1560,-100 L 1560,820 L -240,820 Z", linGrad(640, 0, 640, 720, [10, 20, 42, 255], [26, 52, 74, 255]), -40, { parallax: 0.08 }),
      layer("s4_moon", "M 886,120 A 44,44 0 1 0 974,120 A 44,44 0 1 0 886,120 Z", solid([238, 248, 255, 255]), -35, { parallax: 0.16 }),
      layer("s4_t_far", [120, 340, 560, 780, 1000, 1240, 1460].map((x, i) => pinePath(x, 540, 260 + (i % 3) * 45, 120)).join(" "), solid([18, 38, 56, 240]), -24, { parallax: 0.42, ambient: { kind: "drift", amp: -26 } }),
      layer("s4_t_mid", [80, 400, 720, 1060, 1380].map((x, i) => pinePath(x, 595, 340 + (i % 2) * 55, 148)).join(" "), solid([12, 26, 38, 250]), -12, { parallax: 0.85, ambient: { kind: "drift", amp: -70 } }),
      layer("s4_floor", "M -240,548 L 1560,548 L 1560,760 L -240,760 Z", linGrad(0, 548, 0, 760, [20, 42, 44, 255], [8, 14, 22, 255]), -8, { parallax: 1.0 }),
      { id: "s4_speed", screen_space: true, fx: { kind: "speed_lines", count: 24, color: [196, 232, 255, 185] }, transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 4 } },
      // Unified Huntsman with sword sparing Snow White as she runs into the deep woods!
      unifiedActorLayer("s4_huntsman", "huntsman", { pos: [330, 585], scale: 1.08, z: 11, expr: "neutral", prop: "sword", clip: "offer", dur: 6.0, entrance: { kind: "slide_right", delay: 0.1, duration: 0.5, dist: 80 } }),
      unifiedActorLayer("s4_sw", "snow_white", { pos: { keyframes: [[0, [580, 585]], [6.0, [1120, 585], "ease_in_out"]] }, scale: 1.04, z: 12, expr: "fear", clip: "run", dur: 6.0 }),
      layer("s4_fg", "M 200,-80 L 266,-80 L 290,780 L 174,780 Z M 1020,-80 L 1096,-80 L 1124,780 L 992,780 Z", solid([6, 10, 18, 250]), 36, { parallax: 1.65, ambient: { kind: "drift", amp: -210 } }),
      ...subLayers("s4", "王后命猎人杀害公主，但善良的猎人不忍下手，放白雪公主逃进黑暗密林！"),
    ],
  },
]);

// ── ACT II: Warm Cottage, 7 Dwarfs Lantern March, Ribbon/Comb Traps, Poison Apple ──
const b2Path = writeAndAudioBatch("sw-v3-act2", [
  {
    id: "s05_cottage_beacon", duration: 5.4, ground_y: 585, background: [14, 24, 48, 255],
    transition_in: { kind: "iris_circle", duration: 0.5 },
    camera: { position: { keyframes: [[0, [-45, 8]], [5.4, [48, -14], "ease_in_out"]] }, zoom: { keyframes: [[0, 1.0], [5.4, 1.14, "ease_in_out"]] } },
    layers: [
      layer("s5_sky", "M -200,-100 L 1480,-100 L 1480,820 L -200,820 Z", linGrad(640, 0, 640, 720, [14, 24, 48, 255], [32, 54, 78, 255]), -40, { parallax: 0.08 }),
      layer("s5_trees", [90, 260, 440, 860, 1040, 1210].map((x, i) => pinePath(x, 540, 260 + (i % 2) * 50, 128)).join(" "), solid([16, 32, 48, 245]), -26, { parallax: 0.45 }),
      layer("s5_aura", "M 350,390 A 290,260 0 1 0 930,390 A 290,260 0 1 0 350,390 Z", radGrad(640, 390, 290, [255, 198, 92, 165], [255, 152, 48, 0]), -18, { parallax: 0.95, ambient: { kind: "pulse", amp: 6, freq: 1.8 }, blend_mode: "screen" }),
      { id: "s5_smoke", particles: { seed: 511, rate: 10, lifetime: 3.6, spread: [28, 16], velocity: [18, -56], velocity_jitter: [14, 10], gravity: [0, 0], color: [216, 224, 240, 125], size: 11, scale_range: [0.6, 2.2] }, transform: { position: [748, 206], scale: [1, 1], rotation: 0, opacity: 1, z: -14 } },
      layer("s5_body", "M 472,342 L 808,342 L 808,546 L 472,546 Z", linGrad(640, 342, 640, 546, [152, 98, 58, 255], [96, 58, 34, 255]), -10, { parallax: 0.96 }),
      layer("s5_roof", "M 412,354 L 640,192 L 868,354 Z", linGrad(640, 192, 640, 354, [188, 66, 54, 255], [116, 36, 30, 255]), -8, { parallax: 0.96 }),
      layer("s5_wins", "M 518,386 L 592,386 L 592,454 L 518,454 Z M 688,386 L 762,386 L 762,454 L 688,454 Z", radGrad(640, 420, 140, [255, 246, 178, 255], [255, 196, 86, 255]), -7, { parallax: 0.96, ambient: { kind: "flicker", freq: 1.7 } }),
      layer("s5_door", "M 612,444 C 612,412 668,412 668,444 L 668,546 L 612,546 Z", solid([96, 54, 28, 255]), -7, { parallax: 0.96 }),
      layer("s5_hill", "M -200,524 Q 320,486 640,522 T 1480,504 L 1480,760 L -200,760 Z", linGrad(0, 490, 0, 760, [26, 54, 48, 255], [12, 24, 26, 255]), -5, { parallax: 1.0 }),
      unifiedActorLayer("s5_sw", "snow_white", { pos: { keyframes: [[0, [220, 580]], [3.2, [470, 578], "ease_out"], [5.4, [470, 578]]] }, scale: 0.96, z: 10, expr: "happy", clip: "march", dur: 5.4 }),
      { id: "s5_fireflies", particles: { seed: 522, rate: 18, lifetime: 4.0, spread: [920, 380], velocity: [0, -16], velocity_jitter: [22, 16], gravity: [0, 0], color: [255, 226, 132, 230], size: 3.4, scale_range: [0.5, 1.5] }, transform: { position: [640, 360], scale: [1, 1], rotation: 0, opacity: 1, z: 16 } },
      ...subLayers("s5", "天黑时，白雪公主发现森林深处亮着暖光的小木屋，吃过晚餐便沉沉睡去。"),
    ],
  },
  {
    id: "s06_seven_dwarfs_march", duration: 5.6, ground_y: 585, background: [24, 28, 62, 255],
    transition_in: { kind: "wipe_left", duration: 0.45 },
    camera: { position: { keyframes: [[0, [-60, 0]], [5.6, [70, -10], "ease_in_out"]] }, zoom: { keyframes: [[0, 1.02], [5.6, 1.1, "ease_in_out"]] } },
    layers: [
      layer("s6_sky", "M -200,-100 L 1480,-100 L 1480,820 L -200,820 Z", linGrad(640, 0, 640, 720, [24, 28, 62, 255], [96, 72, 108, 255]), -40, { parallax: 0.1 }),
      layer("s6_moon", "M 740,210 A 135,135 0 1 0 1010,210 A 135,135 0 1 0 740,210 Z", radGrad(875, 210, 135, [255, 224, 156, 195], [255, 164, 92, 0]), -36, { parallax: 0.2 }),
      layer("s6_ridge", "M -200,520 Q 340,460 680,500 T 1480,480 L 1480,740 L -200,740 Z", solid([22, 26, 44, 255]), -12, { parallax: 0.9 }),
      ...[180, 310, 440, 570, 700, 830, 960].flatMap((dx, idx) => {
        const posKfs = { keyframes: [[0, [dx - 85, 558 + (idx % 2) * 8]], [5.6, [dx + 125, 558 + (idx % 2) * 8], "linear"]] };
        return [
          layer(`s6_g_${idx}`, "M 22,-112 A 48,48 0 1 0 118,-112 A 48,48 0 1 0 22,-112 Z", radGrad(70, -112, 48, [255, 218, 108, 160], [255, 162, 48, 0]), 8, { pos: posKfs, blend_mode: "screen" }),
          unifiedActorLayer(`s6_d_${idx}`, "dwarf", { pos: posKfs, scale: 0.72, z: 10 + (idx % 2), expr: "happy", prop: "lantern", clip: "march", dur: 5.6, phase: idx * 0.14 }),
        ];
      }),
      layer("s6_fg", "M -200,566 Q 320,538 640,568 T 1480,554 L 1480,760 L -200,760 Z", solid([10, 12, 22, 255]), 22, { parallax: 1.38 }),
      ...subLayers("s6", "七个挖矿归来的小矮人收留了她，叮嘱道：「小心继母，千万别给陌生人开门！」"),
    ],
  },
  {
    id: "s07_disguise_traps", duration: 6.2, ground_y: 585, background: [58, 38, 26, 255],
    transition_in: { kind: "fade", duration: 0.45 },
    camera: { position: { keyframes: [[0, [0, -14]], [6.2, [28, -26], "ease_in_out"]] }, zoom: { keyframes: [[0, 1.06], [6.2, 1.18, "ease_in_out"]] } },
    layers: [
      layer("s7_wall", "M -160,-80 L 1440,-80 L 1440,800 L -160,800 Z", linGrad(640, 0, 640, 720, [96, 62, 38, 255], [52, 32, 20, 255]), -30, { parallax: 0.5 }),
      layer("s7_win", "M 480,96 L 800,96 L 800,320 L 480,320 Z", linGrad(640, 96, 640, 320, [255, 226, 152, 255], [244, 174, 88, 255]), -24, { parallax: 0.55 }),
      layer("s7_floor", "M -160,532 L 1440,532 L 1440,760 L -160,760 Z", linGrad(0, 532, 0, 760, [126, 82, 48, 255], [70, 44, 24, 255]), -12, { parallax: 1.0 }),
      unifiedActorLayer("s7_sw", "snow_white", { pos: [450, 582], scale: 1.08, z: 12, expr: "fear", clip: "idle", dur: 6.2 }),
      unifiedActorLayer("s7_ped", "peddler", { pos: [790, 582], scale: 1.1, flip: true, z: 12, expr: "angry", prop: "ribbon", clip: "offer", dur: 6.2, entrance: { kind: "slide_left", delay: 0.15, duration: 0.6, dist: 120 } }),
      ...subLayers("s7", "王后得知公主未死，先后扮作老妇用毒丝带与毒梳子行凶，幸好都被小矮人救醒。"),
    ],
  },
  {
    id: "s08_poison_apple_macro", duration: 6.0, ground_y: 585, background: [18, 8, 22, 255],
    transition_in: { kind: "iris_circle", duration: 0.5 },
    camera: { position: { keyframes: [[0, [0, 8]], [6.0, [0, -12], "ease_in_out"]] }, zoom: { keyframes: [[0, 1.0], [6.0, 1.16, "ease_in_out"]] } },
    layers: [
      layer("s8_bg", "M -120,-80 L 1400,-80 L 1400,800 L -120,800 Z", radGrad(640, 310, 620, [54, 18, 42, 255], [10, 6, 16, 255]), -36),
      layer("s8_aura", "M 360,310 A 280,280 0 1 0 920,310 A 280,280 0 1 0 360,310 Z", radGrad(640, 310, 280, [86, 242, 122, 145], [86, 242, 122, 0]), -20, { ambient: { kind: "pulse", amp: 8, freq: 2.0 }, blend_mode: "screen" }),
      { id: "s8_rings", fx: { kind: "magic_rings", x: 640, y: 310, radius: 195, color: [108, 255, 142, 200] }, transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: -12 } },
      { id: "s8_rip", fx: { kind: "ripple", x: 640, y: 310, rings: 3, max_radius: 250, delay: 0.4, period: 2.2, width: 3.4, aspect: 1.0, color: [112, 248, 138, 190] }, transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: -10 } },
      layer("s8_red", "M 0,-118 C -98,-132 -150,-42 -130,54 C -110,136 -38,148 0,122 Z", linGrad(-130, -110, 0, 130, [246, 42, 62, 255], [138, 14, 28, 255]), 6, { pos: [640, 326], entrance: { kind: "scale_in", delay: 0.1, duration: 0.6 }, ambient: { kind: "float", amp: 10, freq: 1.8 } }),
      layer("s8_wht", "M 0,-118 C 98,-132 150,-42 130,54 C 110,136 38,148 0,122 Z", linGrad(0, -110, 130, 130, [255, 252, 242, 255], [216, 206, 184, 255]), 6, { pos: [640, 326], entrance: { kind: "scale_in", delay: 0.1, duration: 0.6 }, ambient: { kind: "float", amp: 10, freq: 1.8 } }),
      layer("s8_shn", "M -84,-64 C -96,-28 -90,14 -72,34 C -64,12 -64,-28 -72,-64 Z", solid([255, 255, 255, 110]), 8, { pos: [640, 326], ambient: { kind: "float", amp: 10, freq: 1.8 } }),
      layer("s8_stm", "M -6,-116 C -4,-158 14,-176 26,-166 C 14,-152 8,-132 8,-116 Z", solid([92, 58, 34, 255]), 9, { pos: [640, 326], ambient: { kind: "float", amp: 10, freq: 1.8 } }),
      layer("s8_lef", "M 10,-142 C 42,-176 92,-162 84,-132 C 58,-120 26,-126 10,-142 Z", linGrad(10, -166, 84, -126, [98, 212, 92, 255], [42, 118, 52, 255]), 9, { pos: [640, 326], ambient: { kind: "float", amp: 10, freq: 1.8 } }),
      { id: "s8_spks", particles: { seed: 744, rate: 22, lifetime: 3.4, spread: [380, 340], velocity: [0, -36], velocity_jitter: [24, 18], gravity: [0, 0], color: [128, 255, 148, 225], size: 3.6, scale_range: [0.5, 1.5] }, transform: { position: [640, 310], scale: [1, 1], rotation: 0, opacity: 1, z: 14 } },
      ...subLayers("s8", "第三次，王后献上半红半白的毒苹果；公主咬下剧毒红半边，立刻倒地沉睡不醒。"),
    ],
  },
]);

// ── ACT III: Starlit Glass Coffin, Dawn Awakening, Iron Shoes, Royal Wedding Finale ──
const b3Path = writeAndAudioBatch("sw-v3-act3", [
  {
    id: "s09_glass_coffin", duration: 5.4, ground_y: 585, background: [12, 20, 48, 255],
    transition_in: { kind: "fade", duration: 0.55 },
    camera: { position: { keyframes: [[0, [0, 12]], [5.4, [0, -18], "ease_in_out"]] }, zoom: { keyframes: [[0, 1.02], [5.4, 1.15, "ease_in_out"]] } },
    layers: [
      layer("s9_sky", "M -200,-100 L 1480,-100 L 1480,820 L -200,820 Z", linGrad(640, 0, 640, 720, [12, 20, 48, 255], [64, 84, 138, 255]), -40, { parallax: 0.08 }),
      layer("s9_aur", "M -140,140 Q 280,50 640,126 T 1440,94 L 1440,224 Q 980,170 640,220 T -140,204 Z", linGrad(0, 60, 1280, 220, [132, 186, 255, 58], [212, 152, 248, 52]), -36, { parallax: 0.16, ambient: { kind: "drift", amp: 12 }, blend_mode: "screen" }),
      { id: "s9_rays", god_rays: { origin: [640, -60], ray_count: 6, length: 780, angle_deg: 90, spread_deg: 44, color: [216, 238, 255, 62] }, transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: -20 } },
      layer("s9_summit", "M -200,530 Q 320,448 640,478 T 1480,530 L 1480,740 L -200,740 Z", linGrad(0, 450, 0, 740, [64, 96, 86, 255], [24, 42, 42, 255]), -12, { parallax: 0.92 }),
      layer("s9_ped", "M 426,488 L 854,488 L 878,554 L 402,554 Z", linGrad(640, 488, 640, 554, [226, 232, 242, 255], [142, 152, 174, 255]), -4, { parallax: 1.0 }),
      unifiedActorLayer("s9_sw", "snow_white", { pos: [640, 504], scale: 0.88, z: 2, expr: "sleep", clip: "sleep", dur: 5.4, parallax: 1.0 }),
      unifiedActorLayer("s9_dl", "dwarf", { pos: [310, 560], scale: 0.82, z: 4, expr: "fear", clip: "idle", dur: 5.4, parallax: 1.0 }),
      unifiedActorLayer("s9_dr", "dwarf", { pos: [970, 560], scale: 0.82, flip: true, z: 4, expr: "fear", clip: "idle", dur: 5.4, parallax: 1.0 }),
      layer("s9_cof", "M 454,398 L 826,398 L 852,488 L 428,488 Z", linGrad(454, 398, 826, 488, [222, 246, 255, 130], [156, 214, 250, 78]), 8, { parallax: 1.0, stroke: { color: [240, 252, 255, 235], width: 2.6, ink: false } }),
      { id: "s9_stars", particles: { seed: 855, rate: 20, lifetime: 4.4, spread: [1160, 440], velocity: [0, -14], velocity_jitter: [14, 12], gravity: [0, 0], color: [255, 248, 212, 230], size: 3.2, scale_range: [0.5, 1.5] }, transform: { position: [640, 260], scale: [1, 1], rotation: 0, opacity: 1, z: 16 } },
      ...subLayers("s9", "小矮人们打造了一口透明玻璃棺，抬到星光笼罩的山巅日夜守护。"),
    ],
  },
  {
    id: "s10_dawn_awakening", duration: 6.0, ground_y: 585, background: [92, 68, 128, 255],
    transition_in: { kind: "fade", duration: 0.55 },
    camera: { position: { keyframes: [[0, [0, 14]], [6.0, [0, -16], "ease_in_out"]] }, zoom: { keyframes: [[0, 1.02], [6.0, 1.14, "ease_in_out"]] } },
    layers: [
      layer("s10_sky", "M -200,-100 L 1480,-100 L 1480,820 L -200,820 Z", linGrad(640, 0, 640, 720, [92, 68, 128, 255], [252, 178, 126, 255]), -40, { parallax: 0.1 }),
      layer("s10_sun", "M 564,290 A 76,76 0 1 0 716,290 A 76,76 0 1 0 564,290 Z", solid([255, 252, 228, 255]), -32, { parallax: 0.2 }),
      { id: "s10_rays", god_rays: { origin: [640, 290], ray_count: 7, length: 900, angle_deg: 90, spread_deg: 110, color: [255, 236, 176, 85] }, transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: -26 } },
      layer("s10_summit", "M -200,536 Q 320,468 640,492 T 1480,536 L 1480,760 L -200,760 Z", linGrad(0, 470, 0, 760, [68, 98, 82, 255], [28, 46, 44, 255]), -10, { parallax: 0.92 }),
      { id: "s10_rip", fx: { kind: "ripple", x: 640, y: 370, rings: 3, max_radius: 260, delay: 0.6, period: 2.0, width: 4.0, aspect: 1.0, color: [255, 240, 172, 215] }, transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: -2 } },
      unifiedActorLayer("s10_prince", "prince", { pos: [470, 578], scale: 1.08, z: 8, expr: "happy", clip: "offer", dur: 6.0, speaker: "prince", parallax: 1.0, entrance: { kind: "slide_right", delay: 0.12, duration: 0.65, dist: 110 } }),
      unifiedActorLayer("s10_sw", "snow_white", { pos: [750, 578], scale: 1.06, flip: true, z: 8, expr: "happy", clip: "wake", loop: false, dur: 6.0, parallax: 1.0 }),
      { id: "s10_spks", particles: { seed: 911, rate: 24, lifetime: 3.6, spread: [760, 420], velocity: [0, -34], velocity_jitter: [24, 18], gravity: [0, 0], color: [255, 242, 178, 235], size: 3.6, scale_range: [0.5, 1.5] }, transform: { position: [640, 360], scale: [1, 1], rotation: 0, opacity: 1, z: 16 } },
      ...subLayers("s10", "王子路过山巅爱上公主，抬棺一震抖落毒苹果，白雪公主睁眼活了过来！"),
    ],
  },
  {
    id: "s11_iron_shoes", duration: 5.8, ground_y: 585, background: [34, 8, 18, 255],
    transition_in: { kind: "wipe_left", duration: 0.45 },
    camera: { position: { keyframes: [[0, [-20, 8]], [5.8, [24, -12], "ease_in_out"]] }, zoom: { keyframes: [[0, 1.04], [5.8, 1.18, "ease_in_out"]] }, shake: { intensity: 3.0, freq: 15 } },
    layers: [
      layer("s11_bg", "M -200,-100 L 1480,-100 L 1480,820 L -200,820 Z", radGrad(640, 460, 680, [118, 22, 34, 255], [16, 6, 18, 255]), -36),
      { id: "s11_spd", screen_space: true, fx: { kind: "speed_lines", count: 24, color: [255, 148, 86, 170] }, transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: -12 } },
      { id: "s11_rip", fx: { kind: "ripple", x: 640, y: 546, rings: 4, max_radius: 260, delay: 0.1, period: 1.4, width: 4.2, aspect: 0.34, color: [255, 136, 48, 230] }, transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: -6 } },
      layer("s11_floor", "M -200,540 L 1480,540 L 1480,760 L -200,760 Z", linGrad(0, 540, 0, 760, [52, 14, 20, 255], [16, 6, 10, 255]), -10),
      unifiedActorLayer("s11_queen", "evil_queen", { pos: { keyframes: [[0, [560, 576]], [1.4, [720, 576], "ease_in_out"], [2.8, [540, 576], "ease_in_out"], [4.2, [700, 576], "ease_in_out"], [5.8, [640, 576], "ease_out"]] }, scale: 1.12, z: 10, expr: "fear", clip: "dance_panic", dur: 5.8 }),
      { id: "s11_emb", particles: { seed: 1022, rate: 28, lifetime: 2.8, spread: [680, 140], velocity: [0, -110], velocity_jitter: [48, 36], gravity: [0, 0], color: [255, 168, 56, 235], size: 4.0, scale_range: [0.5, 1.5] }, transform: { position: [640, 530], scale: [1, 1], rotation: 0, opacity: 1, z: 18 } },
      ...subLayers("s11", "狠毒的王后在婚礼上被迫穿上烧红铁鞋，在烈焰中一直跳舞直到倒下。"),
    ],
  },
  {
    id: "s12_wedding_finale", duration: 6.2, ground_y: 585, background: [255, 242, 206, 255],
    transition_in: { kind: "iris_circle", duration: 0.55 },
    camera: { position: { keyframes: [[0, [0, -24]], [6.2, [0, 0], "ease_out"]] }, zoom: { keyframes: [[0, 1.2], [6.2, 1.0, "ease_out"]] } },
    layers: [
      layer("s12_sky", "M -200,-100 L 1480,-100 L 1480,820 L -200,820 Z", linGrad(640, 0, 640, 720, [255, 242, 206, 255], [244, 194, 138, 255]), -40, { parallax: 0.1 }),
      { id: "s12_rays", god_rays: { origin: [640, 140], ray_count: 8, length: 920, angle_deg: 90, spread_deg: 96, color: [255, 246, 206, 78] }, transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: -28 } },
      layer("s12_arch", "M 140,560 L 140,220 C 140,40 1140,40 1140,220 L 1140,560 L 1068,560 L 1068,236 C 1068,112 212,112 212,236 L 212,560 Z", linGrad(640, 40, 640, 560, [252, 242, 222, 255], [220, 192, 148, 255]), -18, { parallax: 0.58 }),
      layer("s12_floor", "M -200,536 L 1480,536 L 1480,760 L -200,760 Z", linGrad(640, 536, 640, 760, [250, 244, 234, 255], [216, 200, 178, 255]), -12, { parallax: 1.0 }),
      layer("s12_rug", "M 476,536 L 804,536 L 940,740 L 340,740 Z", linGrad(640, 536, 640, 740, [212, 46, 68, 255], [142, 22, 42, 255]), -10, { parallax: 1.0 }),
      unifiedActorLayer("s12_prince", "prince", { pos: [510, 576], scale: 1.08, z: 8, expr: "happy", clip: "celebrate", dur: 6.2, parallax: 1.0, entrance: { kind: "pop_up", delay: 0.12, duration: 0.55, dist: 38 } }),
      unifiedActorLayer("s12_sw", "snow_white", { pos: [760, 576], scale: 1.06, flip: true, z: 8, expr: "happy", prop: "bouquet", clip: "celebrate", dur: 6.2, parallax: 1.0, entrance: { kind: "pop_up", delay: 0.22, duration: 0.55, dist: 38 } }),
      layer("s12_heart", "M 640,248 C 640,228 612,224 612,246 C 612,266 640,282 640,288 C 640,282 668,266 668,246 C 668,224 640,228 640,248 Z", solid([236, 72, 98, 235]), 12, { parallax: 1.0, entrance: { kind: "scale_in", delay: 0.5, duration: 0.55 }, ambient: { kind: "pulse", amp: 10, freq: 2.6 } }),
      ...[[250, false, 0.28], [360, false, 0.36], [920, true, 0.44], [1030, true, 0.52]].map(([dx, flip, del], i) =>
        unifiedActorLayer(`s12_d_${i}`, "dwarf", { pos: [dx, 576], scale: 0.84, flip, z: 6, expr: "happy", clip: "celebrate", dur: 6.2, phase: i * 0.25, parallax: 1.0, entrance: { kind: "pop_up", delay: del, duration: 0.5, dist: 34 } })),
      { id: "s12_petals", weather: { kind: "snow", intensity: 0.78, wind: 42, color: [255, 168, 192, 225] }, transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 24 } },
      ...subLayers("s12", "最后，白雪公主和王子在众人的祝福中幸福地生活在一起。"),
    ],
  },
]);

// Stitch all 3 acts with seamless crossfaded continuous BGM + validate!
const finalJson = path.join(outDir, "snow-white-v3.json");
execFileSync("node", [VF_BATCH_STITCH, b1Path, b2Path, b3Path, "--out", finalJson], { cwd: WORKS_ROOT, stdio: "inherit" });
for (const sub of ["sw-v3-act1", "sw-v3-act2", "sw-v3-act3"]) {
  const src = path.join(batchDir, "audio", sub);
  const dst = path.join(outDir, "audio", sub);
  if (fs.existsSync(src)) fs.cpSync(src, dst, { recursive: true, force: true });
}
execFileSync(VF_STUDIO_BIN, ["validate", finalJson], { cwd: WORKS_ROOT, stdio: "inherit" });
console.log(`[snow-white-v3] Complete 12-shot Cinema v2 film ready -> ${finalJson}`);
