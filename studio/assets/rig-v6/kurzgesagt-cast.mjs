/**
 * VF-Studio v4.0 Articulated Lineless Kurzgesagt Cinema Cast
 * (`studio/assets/rig-v6/kurzgesagt-cast.mjs`)
 *
 * Combines:
 *  - Clean, iconic LINELESS Kurzgesagt flat-geometric design (zero messy black stick outlines!)
 *  - Full 12-bone parent-local articulated skeleton (both rounded arms & legs animate expressively!)
 *  - 6-state Expression Slots (`neutral` | `proud` | `furious` | `shocked` | `gentle` | `sorrow`)
 *  - Live2D 2.5D `rig_bind` (`head_yaw` / `head_pitch`) + `wind_flow` + `squash_stretch`
 *  - Live Edge-TTS `procedural_mouth` lip-sync + 100% passes Framework Rig Integrity Gate (Gate 3B)
 */

const solid = (c) => ({ kind: "solid", color: c });
const linGrad = (x0, y0, x1, y1, c0, c1) => ({
  kind: "linear_gradient",
  start: [x0, y0],
  end: [x1, y1],
  color_start: c0,
  color_end: c1,
});
const radGrad = (cx, cy, r, c0, c1) => ({
  kind: "radial_gradient",
  center: [cx, cy],
  radius: r,
  color_inner: c0,
  color_outer: c1,
});

function ellipse(cx, cy, rx, ry) {
  const kx = Number((rx * 0.55228475).toFixed(2));
  const ky = Number((ry * 0.55228475).toFixed(2));
  const x0 = Number((cx - rx).toFixed(2));
  const x1 = Number((cx + rx).toFixed(2));
  const y0 = Number((cy - ry).toFixed(2));
  const y1 = Number((cy + ry).toFixed(2));
  return `M ${cx},${y0} C ${cx + kx},${y0} ${x1},${cy - ky} ${x1},${cy} C ${x1},${cy + ky} ${cx + kx},${y1} ${cx},${y1} C ${cx - kx},${y1} ${x0},${cy + ky} ${x0},${cy} C ${x0},${cy - ky} ${cx - kx},${y0} ${cx},${y0} Z`;
}

const rb = (tx, ty) => [
  { param: "head_yaw", tx },
  { param: "head_pitch", ty },
];

/**
 * Parent-local 12-bone skeleton (100% Rig Integrity Gate compliant!)
 */
function buildKzSkeleton(headY = -206, shoulderY = -158, hipY = -88) {
  const worldPos = {
    root:      [0, 0],
    hip:       [0, hipY],
    leg_l:     [-14, hipY + 4],
    leg_r:     [14, hipY + 4],
    torso:     [0, hipY - 12],
    cloak:     [0, shoulderY + 4],
    head:      [0, headY],
    hair_flow: [0, headY - 4],
    arm_l:     [-28, shoulderY],
    forearm_l: [-38, shoulderY + 34],
    arm_r:     [28, shoulderY],
    forearm_r: [38, shoulderY + 34],
  };
  const rel = (id, parent) => {
    const c = worldPos[id];
    const p = parent ? worldPos[parent] : [0, 0];
    return { x: Number((c[0] - p[0]).toFixed(1)), y: Number((c[1] - p[1]).toFixed(1)) };
  };
  const b = (id, parent, len) => ({ id, parent, ...rel(id, parent), rot: 0, len });
  const skeleton = {
    standard: "vectorfilm.mg-rig/v3",
    auto_breath: true,
    bones: [
      b("root", null, 14),
      b("hip", "root", 20),
      b("leg_l", "hip", 84),
      b("leg_r", "hip", 84),
      b("torso", "hip", 66),
      b("cloak", "torso", 140),
      b("head", "torso", 48),
      b("hair_flow", "head", 48),
      b("arm_l", "torso", 36),
      b("forearm_l", "arm_l", 32),
      b("arm_r", "torso", 36),
      b("forearm_r", "arm_r", 32),
    ],
  };
  return { skeleton, worldPos };
}

function kzPart(worldPos, id, bone, d, fill, z, opts = {}) {
  const wp = worldPos[bone] || [0, 0];
  const off = opts.pos || [0, 0];
  return {
    id,
    bone_bind: bone,
    ...(opts.slot ? { slot: opts.slot, slot_variant: opts.slot_variant } : {}),
    ...(opts.rig_bind ? { rig_bind: opts.rig_bind } : {}),
    vector_shape: {
      d,
      ...(fill ? { fill } : {}),
      ...(opts.stroke ? { stroke: opts.stroke } : {}),
      ...(opts.deforms ? { deforms: opts.deforms } : {}),
    },
    cel_shade: false,
    transform: {
      position: [Number((wp[0] + off[0]).toFixed(1)), Number((wp[1] + off[1]).toFixed(1))],
      scale: opts.scale || [1, 1],
      rotation: opts.rot || 0,
      opacity: opts.opacity ?? 1,
      z,
    },
  };
}

/**
 * Lineless Kurzgesagt Expressive Face (6 Expression Slots + Live2D 2.5D head_yaw/pitch + Lip-Sync)
 */
function buildKzFace(worldPos, {
  prefix,
  skinTop = [255, 244, 234, 255],
  skinBot = [242, 204, 186, 255],
  blush = [255, 134, 156, 110],
  irisColor = [34, 30, 52, 255],
  lipColor = [232, 56, 86, 255],
  browColor = [34, 24, 48, 255],
}) {
  const P = (id, d, fill, z, opts = {}) => kzPart(worldPos, `${prefix}_${id}`, "head", d, fill, z, opts);
  const headWp = worldPos.head;
  const L = [
    P("neck", "M -10,16 L 10,16 L 12,48 L -12,48 Z", solid(skinBot), 11.8),
    P("face", ellipse(4, 0, 34, 33), linGrad(-26, -30, 34, 30, skinTop, skinBot), 12.2, { rig_bind: rb(3, 2) }),
    P("face_rim", "M 22,-26 C 36,-16 40,8 28,24 C 34,8 30,-12 22,-26 Z", solid([255, 252, 234, 140]), 12.25, { rig_bind: rb(4, 2) }),
    P("blush_l", ellipse(-12, 10, 8.5, 5), solid(blush), 12.3, { rig_bind: rb(6, 3) }),
    P("blush_r", ellipse(24, 10, 7.5, 4.8), solid(blush), 12.3, { rig_bind: rb(7, 3) }),
    // Iconic big clean Kurzgesagt eyes with 3/4 gaze toward +x!
    P("eye_l", ellipse(-3, -4, 9.5, 9.5), solid([255, 255, 255, 255]), 12.4, { rig_bind: rb(6.5, 3) }),
    P("eye_r", ellipse(20, -4, 9.0, 9.0), solid([255, 255, 255, 255]), 12.4, { rig_bind: rb(7.0, 3) }),
    P("iris_l", ellipse(0, -4, 5.5, 5.5), solid(irisColor), 12.5, { rig_bind: rb(8.5, 4) }),
    P("iris_r", ellipse(23, -4, 5.2, 5.2), solid(irisColor), 12.5, { rig_bind: rb(9.0, 4) }),
    P("sp_l", ellipse(-2, -7, 2.3, 2.3), solid([255, 255, 255, 255]), 12.55, { rig_bind: rb(8.5, 4) }),
    P("sp_r", ellipse(21, -7, 2.1, 2.1), solid([255, 255, 255, 255]), 12.55, { rig_bind: rb(9.0, 4) }),
  ];

  // 6-State Expression Slots (Crisp Lineless Brows & Lips)
  const exprs = {
    neutral: { bl: "M -13,-16 C -6,-20 2,-20 7,-16", br: "M 13,-16 C 18,-20 24,-20 29,-16", lip: "M 2,14 C 7,17 13,17 18,14", lipFill: null },
    proud:   { bl: "M -14,-18 C -6,-24 2,-19 7,-14", br: "M 13,-14 C 18,-19 24,-24 29,-18", lip: "M 2,15 C 8,12 14,14 20,11", lipFill: null },
    furious: { bl: "M -14,-21 L 8,-13", br: "M 12,-13 L 30,-21", lip: "M 1,17 C 7,10 15,10 20,17 C 14,15 7,15 1,17 Z", lipFill: solid([122, 16, 42, 255]) },
    shocked: { bl: "M -13,-22 C -6,-28 2,-28 7,-22", br: "M 13,-22 C 18,-28 24,-28 29,-22", lip: ellipse(10, 15, 5.5, 6.5), lipFill: solid([128, 26, 48, 255]) },
    gentle:  { bl: "M -13,-16 C -6,-21 2,-21 7,-17", br: "M 13,-17 C 18,-21 24,-21 29,-16", lip: "M 1,13 C 6,21 15,21 20,13", lipFill: null },
    sorrow:  { bl: "M -13,-14 C -6,-16 2,-21 7,-22", br: "M 13,-22 C 18,-21 24,-16 29,-14", lip: "M 2,18 C 7,12 14,12 19,18", lipFill: null },
  };
  for (const [name, e] of Object.entries(exprs)) {
    L.push(
      P(`bl_${name}`, e.bl, null, 12.65, { slot: "expression", slot_variant: name, rig_bind: rb(7, 3.2), stroke: { color: browColor, width: name === "furious" ? 3.8 : 2.8, ink: false } }),
      P(`br_${name}`, e.br, null, 12.65, { slot: "expression", slot_variant: name, rig_bind: rb(7.2, 3.2), stroke: { color: browColor, width: name === "furious" ? 3.8 : 2.8, ink: false } }),
      P(`lip_${name}`, e.lip, e.lipFill, 12.70, { slot: "expression", slot_variant: name, rig_bind: rb(7.5, 3.6), stroke: { color: lipColor, width: 3.2, ink: false } })
    );
  }

  L.push({
    id: `${prefix}_mouth`,
    bone_bind: "head",
    rig_bind: rb(7.5, 3.6),
    procedural_mouth: {
      x: headWp[0] + 10,
      y: headWp[1] + 15,
      width: 16,
      lip_color: lipColor,
      inner_color: [108, 22, 46, 255],
      tongue_color: [238, 114, 134, 255],
      stroke_width: 2.5,
    },
    cel_shade: false,
    transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 12.78 },
  });
  return L;
}

/**
 * Clean Lineless Rounded Kurzgesagt Arms (Articulated upper + forearm + rounded hand, z=11 & z=14!)
 */
function buildKzArms(worldPos, { prefix, sleeveFill, forearmFill, handFill, puffFill = null, puffDot = null }) {
  const P = (id, bone, d, fill, z) => kzPart(worldPos, `${prefix}_${id}`, bone, d, fill, z);
  const L = [];
  if (puffFill) {
    L.push(P("puff_l", "arm_l", ellipse(-2, 6, 15, 16), puffFill, 11.05));
    if (puffDot) L.push(P("pdot_l", "arm_l", ellipse(-2, 6, 5, 11), puffDot, 11.12));
  }
  L.push(
    P("arm_l", "arm_l", "M -8,-4 C -14,12 -16,24 -12,38 L 0,38 C 6,24 8,10 6,-4 Z", sleeveFill, 11.0),
    P("fa_l", "forearm_l", "M -6,-4 L 6,-4 C 10,10 14,22 14,34 L 2,34 C -2,22 -6,10 -6,-4 Z", forearmFill, 11.2),
    P("hand_l", "forearm_l", ellipse(8, 36, 7.5, 7.5), solid(handFill), 11.3)
  );
  if (puffFill) {
    L.push(P("puff_r", "arm_r", ellipse(2, 6, 15, 16), puffFill, 14.05));
    if (puffDot) L.push(P("pdot_r", "arm_r", ellipse(2, 6, 5, 11), puffDot, 14.12));
  }
  L.push(
    P("arm_r", "arm_r", "M -6,-4 C -8,10 -6,24 0,38 L 12,38 C 16,24 14,12 8,-4 Z", sleeveFill, 14.0),
    P("fa_r", "forearm_r", "M -6,-4 L 6,-4 C 6,10 2,22 -2,34 L -14,34 C -14,22 -10,10 -6,-4 Z", forearmFill, 14.2),
    P("hand_r", "forearm_r", ellipse(-8, 36, 7.5, 7.5), solid(handFill), 14.3)
  );
  return L;
}

function buildKzQueen() {
  const { skeleton, worldPos } = buildKzSkeleton(-214, -162, -92);
  const P = (id, bone, d, fill, z, opts = {}) => kzPart(worldPos, `kq_${id}`, bone, d, fill, z, opts);
  const velvet = linGrad(-36, -80, 36, 95, [118, 42, 174, 255], [44, 16, 82, 255]);
  const gold = linGrad(-20, -40, 20, 40, [255, 232, 122, 255], [186, 122, 28, 255]);
  const wind = [{ kind: "wind_flow", strength: 14, speed: 1.9, anchor_y: -8, span: 170 }];

  const layers = [
    P("shadow", "root", ellipse(0, 0, 58, 10), radGrad(0, 0, 58, [10, 6, 26, 100], [10, 6, 26, 0]), 0.5),
    P("cape", "cloak", "M -36,-8 C -76,54 -84,122 -72,162 L 72,162 C 84,122 76,54 36,-8 Z", linGrad(0, -8, 0, 162, [58, 18, 92, 255], [18, 6, 36, 255]), 2.0, { deforms: wind }),
    P("lining", "cloak", "M -24,0 C -52,58 -58,122 -52,158 L 52,158 C 58,122 52,58 24,0 Z", linGrad(0, 0, 0, 158, [198, 26, 68, 255], [96, 10, 36, 255]), 2.5, { deforms: wind }),
    P("leg_l", "leg_l", "M -7,0 L 7,0 L 8,84 L -8,84 Z", solid([38, 16, 62, 255]), 4.5),
    P("leg_r", "leg_r", "M -7,0 L 7,0 L 8,84 L -8,84 Z", solid([46, 20, 74, 255]), 4.6),
    P("skirt", "hip", "M -26,-8 L 26,-8 C 44,32 54,72 52,92 L -52,92 C -54,72 -44,32 -26,-8 Z", velvet, 6.0, {
      deforms: [{ kind: "wind_flow", strength: 8, speed: 1.8, anchor_y: -8, span: 98 }],
    }),
    P("skirt_trim", "hip", "M -51,82 L 51,82 L 52,92 L -52,92 Z", gold, 6.3),
    P("collar", "torso", "M -32,-62 L -58,-108 L -16,-82 L 0,-66 L 16,-82 L 58,-108 L 32,-62 Z", linGrad(0, -108, 0, -62, [252, 248, 255, 255], [176, 156, 212, 255]), 8.4),
    P("bodice", "torso", "M -28,-66 L 28,-66 L 24,4 L -24,4 Z", velvet, 9.0),
    P("gold_v", "torso", "M -16,-64 L 0,-6 L 16,-64 L 9,-64 L 0,-26 L -9,-64 Z", gold, 9.3),
    P("brooch", "torso", ellipse(0, -52, 8, 10), solid([246, 46, 86, 255]), 9.5),
    ...buildKzArms(worldPos, { prefix: "kq", sleeveFill: velvet, forearmFill: solid([72, 24, 118, 255]), handFill: [254, 240, 236, 255] }),
    P("hood", "head", ellipse(0, -2, 42, 44), solid([24, 10, 42, 255]), 12.1, { rig_bind: rb(2, 1) }),
    ...buildKzFace(worldPos, { prefix: "kq", skinTop: [254, 240, 236, 255], skinBot: [228, 194, 192, 255], irisColor: [42, 214, 178, 255], lipColor: [212, 28, 66, 255] }),
    P("crown", "head", "M -30,-34 L -36,-76 L -12,-50 L 0,-86 L 12,-50 L 36,-76 L 30,-34 Z", gold, 13.2, { rig_bind: rb(5, 2) }),
    P("gem", "head", ellipse(0, -48, 6, 8), solid([246, 46, 86, 255]), 13.4, { rig_bind: rb(6, 2) }),
  ];

  return {
    id: "queen_v6",
    duration: 4,
    auto_lip_sync: true,
    lip_sync_speaker: "queen",
    default_slots: { expression: "proud" },
    skeleton,
    default_rig_params: { auto_blink: 0, head_yaw: 0, head_pitch: 0 },
    layers,
  };
}

function buildKzPrincess() {
  const { skeleton, worldPos } = buildKzSkeleton(-198, -150, -86);
  const P = (id, bone, d, fill, z, opts = {}) => kzPart(worldPos, `ksw_${id}`, bone, d, fill, z, opts);
  const blue = linGrad(-24, -64, 24, 4, [58, 118, 228, 255], [28, 64, 156, 255]);
  const gold = linGrad(-52, -8, 52, 86, [255, 226, 94, 255], [238, 162, 36, 255]);
  const ruby = solid([246, 56, 88, 255]);
  const wind = [{ kind: "wind_flow", strength: 8, speed: 1.8, anchor_y: -8, span: 110 }];

  const layers = [
    P("shadow", "root", ellipse(0, 0, 54, 9), radGrad(0, 0, 54, [12, 24, 48, 92], [12, 24, 48, 0]), 0.5),
    P("cape", "cloak", "M -32,-6 C -62,36 -66,94 -54,142 L 54,142 C 66,94 62,36 32,-6 Z", linGrad(0, -6, 0, 142, [242, 62, 92, 255], [156, 22, 52, 255]), 2.0, { deforms: wind }),
    P("leg_l", "leg_l", "M -6,0 L 6,0 L 6,80 L -6,80 Z", solid([250, 240, 234, 255]), 4.5),
    P("leg_r", "leg_r", "M -6,0 L 6,0 L 6,80 L -6,80 Z", solid([246, 232, 224, 255]), 4.6),
    P("gown", "hip", "M -26,-8 L 26,-8 C 52,28 64,66 60,86 L -60,86 C -64,66 -52,28 -26,-8 Z", gold, 6.0, { deforms: wind }),
    P("gown_hi", "hip", "M -8,-6 L 14,-6 C 26,32 30,66 28,86 L -12,86 C -14,66 -12,30 -8,-6 Z", solid([255, 248, 178, 130]), 6.2, { deforms: wind }),
    P("collar", "torso", "M -28,-58 L -42,-80 L -14,-66 L 0,-56 L 14,-66 L 42,-80 L 28,-58 Z", solid([252, 254, 255, 255]), 8.5),
    P("bodice", "torso", "M -26,-62 L 26,-62 L 24,4 L -24,4 Z", blue, 9.0),
    P("sash", "torso", "M -25,-6 L 25,-6 L 25,4 L -25,4 Z", ruby, 9.3),
    ...buildKzArms(worldPos, { prefix: "ksw", sleeveFill: solid([255, 240, 228, 255]), forearmFill: solid([255, 244, 234, 255]), handFill: [255, 244, 234, 255], puffFill: blue, puffDot: ruby }),
    P("hair_b", "hair_flow", ellipse(0, 2, 44, 42), linGrad(0, -40, 0, 44, [44, 40, 74, 255], [18, 16, 36, 255]), 11.9, { rig_bind: rb(-3, -1) }),
    ...buildKzFace(worldPos, { prefix: "ksw", irisColor: [42, 30, 54, 255], lipColor: [236, 56, 86, 255] }),
    P("fringe", "head", "M -36,-10 C -34,-46 40,-46 42,-8 C 28,-24 10,-26 -6,-20 C -18,-22 -28,-18 -36,-10 Z", solid([28, 24, 48, 255]), 12.9, { rig_bind: rb(4, 2) }),
    P("bow_l", "head", "M 4,-36 C -14,-56 -30,-44 -20,-30 C -12,-24 -4,-28 4,-36 Z", ruby, 13.1, { rig_bind: rb(5, 2) }),
    P("bow_r", "head", "M 4,-36 C 22,-56 38,-44 28,-30 C 20,-24 12,-28 4,-36 Z", ruby, 13.1, { rig_bind: rb(5, 2) }),
    P("bow_k", "head", ellipse(4, -35, 6.5, 6.5), solid([255, 114, 138, 255]), 13.2, { rig_bind: rb(5, 2) }),
  ];

  return {
    id: "princess_v6",
    duration: 4,
    auto_lip_sync: true,
    lip_sync_speaker: "snow_white",
    default_slots: { expression: "gentle" },
    skeleton,
    default_rig_params: { auto_blink: 0, head_yaw: 0, head_pitch: 0 },
    layers,
  };
}

function buildKzMirrorSpirit() {
  const { skeleton, worldPos } = buildKzSkeleton(-216, -158, -88);
  const P = (id, bone, d, fill, z, opts = {}) => kzPart(worldPos, `kms_${id}`, bone, d, fill, z, opts);
  const headWp = worldPos.head;
  const mistWave = [{ kind: "wave", amplitude: 11, frequency: 2.2, speed: 2.8, vertical: false }];
  const layers = [
    // Expansive emerald mist cloud filling the magic mirror interior
    P("aura_outer", "torso", ellipse(0, -48, 128, 168), radGrad(0, -48, 168, [88, 255, 224, 125], [16, 128, 138, 0]), 1.5),
    P("aura_core", "torso", ellipse(0, -56, 86, 114), radGrad(0, -56, 114, [168, 255, 244, 155], [24, 178, 168, 0]), 2.0),
    P("arcane_ring", "torso", ellipse(0, -68, 76, 76), null, 2.4, {
      stroke: { color: [255, 226, 126, 135], width: 2.5, ink: false },
    }),
    P("mist_swirl_l", "torso", "M -96,24 C -114,-44 -76,-124 -26,-142 C -54,-82 -62,-18 -46,48 Z", linGrad(-96, -142, -26, 48, [122, 255, 236, 125], [24, 148, 154, 0]), 3.0, { deforms: mistWave }),
    P("mist_swirl_r", "torso", "M 96,24 C 114,-44 76,-124 26,-142 C 54,-82 62,-18 46,48 Z", linGrad(96, -142, 26, 48, [122, 255, 236, 125], [24, 148, 154, 0]), 3.0, { deforms: mistWave }),
    P("robe", "torso", "M -52,-76 C -76,4 -60,82 -10,148 C 28,96 68,36 52,-76 Z", linGrad(0, -76, 0, 148, [146, 255, 238, 225], [18, 112, 132, 0]), 6.0, {
      deforms: [
        { kind: "wave", amplitude: 10, frequency: 2.1, speed: 2.6, vertical: false },
        { kind: "puppet_pins", pins: [
          { rest: [-46, 18], offset: { keyframes: [[0, [-10, -8]], [1.4, [12, 10], "ease_in_out"], [2.8, [-10, -8]]] }, radius: 95 },
          { rest: [46, 18], offset: { keyframes: [[0, [10, 8]], [1.4, [-12, -10], "ease_in_out"], [2.8, [10, 8]]] }, radius: 95 },
        ]},
      ],
    }),
    ...buildKzArms(worldPos, { prefix: "kms", sleeveFill: solid([138, 255, 238, 200]), forearmFill: solid([184, 255, 246, 190]), handFill: [224, 255, 250, 235] }),
    P("crown_halo", "head", "M -42,-28 L -18,-56 L 0,-74 L 18,-56 L 42,-28 L 22,-36 L 0,-52 L -22,-36 Z", solid([255, 232, 132, 205]), 11.8, { rig_bind: rb(4, 2) }),
    P("mask", "head", ellipse(0, 0, 40, 46), radGrad(0, -10, 50, [226, 255, 250, 248], [26, 174, 168, 230]), 12.2, { rig_bind: rb(4, 2) }),
    P("eye_l", "head", ellipse(-14, -6, 10, 6), solid([255, 255, 255, 255]), 12.5, { rig_bind: rb(7, 3) }),
    P("eye_r", "head", ellipse(14, -6, 10, 6), solid([255, 255, 255, 255]), 12.5, { rig_bind: rb(7, 3) }),
    P("sigil", "head", "M 0,-36 L 8,-24 L 0,-13 L -8,-24 Z", solid([255, 236, 138, 255]), 12.6, { rig_bind: rb(8, 3) }),
    {
      id: "kms_mouth",
      bone_bind: "head",
      rig_bind: rb(7, 3),
      procedural_mouth: { x: headWp[0], y: headWp[1] + 18, width: 22, lip_color: [28, 152, 148, 235], inner_color: [10, 56, 66, 255], tongue_color: [76, 224, 214, 255], stroke_width: 2.5 },
      cel_shade: false,
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 12.75 },
    },
  ];
  return {
    id: "mirror_spirit_v6",
    duration: 4,
    auto_lip_sync: true,
    lip_sync_speaker: "mirror",
    default_slots: { expression: "neutral" },
    skeleton,
    default_rig_params: { auto_blink: 0, head_yaw: 0, head_pitch: 0 },
    layers,
  };
}

function buildKzHuntsman() {
  const { skeleton, worldPos } = buildKzSkeleton(-210, -160, -90);
  const P = (id, bone, d, fill, z, opts = {}) => kzPart(worldPos, `kh_${id}`, bone, d, fill, z, opts);
  const green = linGrad(-28, -68, 28, 18, [56, 152, 108, 255], [24, 88, 68, 255]);
  const leather = linGrad(0, -14, 0, 14, [158, 98, 54, 255], [96, 56, 28, 255]);
  const layers = [
    P("shadow", "root", ellipse(0, 0, 52, 9), radGrad(0, 0, 52, [10, 20, 34, 95], [10, 20, 34, 0]), 0.5),
    P("cloak", "cloak", "M -30,-6 C -58,42 -62,102 -52,148 L 52,148 C 62,102 58,42 30,-6 Z", linGrad(0, 0, 0, 148, [106, 72, 48, 255], [56, 36, 24, 255]), 2.5),
    P("leg_l", "leg_l", "M -10,0 L 10,0 L 10,84 L -10,84 Z", solid([64, 52, 46, 255]), 4.5),
    P("leg_r", "leg_r", "M -10,0 L 10,0 L 10,84 L -10,84 Z", solid([76, 62, 54, 255]), 4.6),
    P("pelvis", "hip", "M -28,-16 L 28,-16 L 34,26 L -34,26 Z", green, 6.0),
    P("torso", "torso", "M -28,-66 L 28,-66 L 26,4 L -26,4 Z", green, 9.0),
    P("collar", "torso", "M -30,-70 C -14,-78 14,-78 30,-70 L 26,-54 C 12,-48 -12,-48 -26,-54 Z", leather, 9.2),
    P("belt", "torso", "M -27,-8 L 27,-8 L 27,4 L -27,4 Z", leather, 9.4),
    P("buckle", "torso", "M -7,-7 L 7,-7 L 7,3 L -7,3 Z", solid([255, 212, 86, 255]), 9.5),
    ...buildKzArms(worldPos, { prefix: "kh", sleeveFill: green, forearmFill: leather, handFill: [244, 208, 184, 255] }),
    // Handheld silver hunting dagger bound to forearm_r
    P("dagger_hilt", "forearm_r", "M -12,30 L -4,30 L -4,44 L -12,44 Z", solid([92, 54, 30, 255]), 14.35),
    P("dagger_guard", "forearm_r", "M -20,42 L 4,42 L 4,47 L -20,47 Z", solid([242, 198, 78, 255]), 14.38),
    P("dagger_blade", "forearm_r", "M -13,47 L -3,47 L -8,86 Z", linGrad(-13, 47, -3, 86, [242, 248, 255, 255], [148, 168, 192, 255]), 14.36),
    ...buildKzFace(worldPos, { prefix: "kh", skinTop: [244, 208, 184, 255], skinBot: [218, 174, 148, 255], irisColor: [42, 76, 56, 255], lipColor: [176, 94, 86, 255], browColor: [64, 42, 26, 255] }),
    P("hair", "head", "M -34,-12 C -36,-48 38,-48 38,-14 C 24,-28 -18,-28 -34,-12 Z", solid([78, 48, 30, 255]), 12.9, { rig_bind: rb(4, 2) }),
  ];
  return {
    id: "huntsman_v6",
    duration: 4,
    auto_lip_sync: true,
    lip_sync_speaker: "huntsman",
    default_slots: { expression: "sorrow" },
    skeleton,
    default_rig_params: { auto_blink: 0, head_yaw: 0, head_pitch: 0 },
    layers,
  };
}

function buildKzDwarf() {
  const { skeleton, worldPos } = buildKzSkeleton(-152, -110, -60);
  const P = (id, bone, d, fill, z, opts = {}) => kzPart(worldPos, `kd_${id}`, bone, d, fill, z, opts);
  const tunic = linGrad(-26, -50, 26, 20, [66, 186, 134, 255], [26, 118, 92, 255]);
  const layers = [
    P("shadow", "root", ellipse(0, 0, 42, 8), radGrad(0, 0, 42, [12, 24, 42, 85], [12, 24, 42, 0]), 0.5),
    P("leg_l", "leg_l", "M -9,0 L 9,0 L 10,56 L -10,56 Z", solid([86, 54, 38, 255]), 4.5),
    P("leg_r", "leg_r", "M -9,0 L 9,0 L 10,56 L -10,56 Z", solid([86, 54, 38, 255]), 4.6),
    P("body", "torso", ellipse(0, -18, 38, 44), tunic, 9.0),
    P("belt", "torso", "M -36,-10 L 36,-10 L 36,2 L -36,2 Z", solid([96, 62, 40, 255]), 9.3),
    P("buckle", "torso", "M -8,-10 L 8,-10 L 8,2 L -8,2 Z", solid([255, 212, 84, 255]), 9.5),
    ...buildKzArms(worldPos, { prefix: "kd", sleeveFill: tunic, forearmFill: tunic, handFill: [255, 224, 202, 255] }),
    // Handheld warm brass cottage lantern bound to forearm_r
    P("lantern_glow", "forearm_r", ellipse(-8, 62, 34, 34), radGrad(-8, 62, 34, [255, 222, 118, 120], [255, 168, 56, 0]), 14.32),
    P("lantern_handle", "forearm_r", "M -14,38 C -14,30 -2,30 -2,38", null, 14.36, { stroke: { color: [198, 146, 54, 255], width: 2.5, ink: false } }),
    P("lantern_cap", "forearm_r", "M -18,46 L 2,46 L -3,38 L -13,38 Z", solid([178, 126, 44, 255]), 14.38),
    P("lantern_glass", "forearm_r", "M -16,46 L 0,46 L -2,72 L -14,72 Z", linGrad(-8, 46, -8, 72, [255, 248, 186, 255], [255, 178, 64, 255]), 14.37),
    P("lantern_base", "forearm_r", "M -18,72 L 2,72 L 0,77 L -16,77 Z", solid([148, 102, 34, 255]), 14.38),
    ...buildKzFace(worldPos, { prefix: "kd", skinTop: [255, 228, 206, 255], skinBot: [238, 196, 174, 255] }),
    P("beard1", "head", ellipse(-14, 24, 18, 18), solid([246, 250, 255, 255]), 12.82, { rig_bind: rb(4, 2) }),
    P("beard2", "head", ellipse(16, 24, 18, 18), solid([246, 250, 255, 255]), 12.82, { rig_bind: rb(4, 2) }),
    P("beard3", "head", ellipse(2, 34, 20, 18), solid([246, 250, 255, 255]), 12.85, { rig_bind: rb(5, 2) }),
    P("hat", "head", "M -34,-18 C -26,-66 22,-74 40,-44 C 26,-26 28,-18 34,-18 Z", linGrad(0, -74, 0, -18, [255, 96, 118, 255], [192, 36, 64, 255]), 13.2, { rig_bind: rb(5, 2) }),
  ];
  return {
    id: "dwarf_v6",
    duration: 4,
    auto_lip_sync: true,
    lip_sync_speaker: "dwarf",
    default_slots: { expression: "gentle" },
    skeleton,
    default_rig_params: { auto_blink: 0, head_yaw: 0, head_pitch: 0 },
    layers,
  };
}

export function getAllCastSymbols() {
  return [
    buildKzQueen(),
    buildKzPrincess(),
    buildKzMirrorSpirit(),
    buildKzHuntsman(),
    buildKzDwarf(),
  ];
}

export { getCastAnimations } from "./master-rig.mjs";
