/**
 * VF-Studio Master Character Rig v6 (`studio/assets/rig-v6/master-rig.mjs`)
 *
 * Theatrical Pure-Vector Character Architecture:
 *  - True 3-tone volume shading (base gradient + cel-shadow crescent + rim-light edge)
 *  - 6-state Expression Slot Rig (`neutral` | `proud` | `shocked` | `furious` | `gentle` | `sorrow`)
 *  - Natural poised dual-arm silhouette (arm_l z=11 above skirt/torso, arm_r z=14)
 *  - Full 12-bone skeletal hierarchy + secondary wave physics on cloak & hair
 *  - 100% smooth cubic Béziers (zero SVG 'A' arcs), auto_blink=0, live procedural_mouth lip-sync
 *  - Parametric character assembler supporting 6 archetypes (`queen`, `princess`, `mirror_spirit`,
 *    `huntsman`, `prince`, `traveler`) so any Story Bible cast compiles cleanly.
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

function shade(rgba, factor) {
  return [
    Math.max(0, Math.min(255, Math.round(rgba[0] * factor))),
    Math.max(0, Math.min(255, Math.round(rgba[1] * factor))),
    Math.max(0, Math.min(255, Math.round(rgba[2] * factor))),
    rgba[3] ?? 255,
  ];
}

function bezierEllipse(cx, cy, rx, ry) {
  const kx = Number((rx * 0.55228475).toFixed(2));
  const ky = Number((ry * 0.55228475).toFixed(2));
  const x0 = Number((cx - rx).toFixed(2));
  const x1 = Number((cx + rx).toFixed(2));
  const y0 = Number((cy - ry).toFixed(2));
  const y1 = Number((cy + ry).toFixed(2));
  return `M ${cx},${y0} C ${cx + kx},${y0} ${x1},${cy - ky} ${x1},${cy} C ${x1},${cy + ky} ${cx + kx},${y1} ${cx},${y1} C ${cx - kx},${y1} ${x0},${cy + ky} ${x0},${cy} C ${x0},${cy - ky} ${cx - kx},${y0} ${cx},${y0} Z`;
}

function buildSkeleton(headY = -270, shoulderY = -222, hipY = -126) {
  const worldPos = {
    root:      [0, 0],
    hip:       [0, hipY],
    leg_l:     [-14, hipY + 4],
    leg_r:     [14, hipY + 4],
    torso:     [0, hipY - 14],
    cloak:     [-6, shoulderY + 10],
    head:      [0, headY],
    hair_flow: [0, headY - 8],
    arm_l:     [-26, shoulderY],
    forearm_l: [-36, shoulderY + 44],
    arm_r:     [26, shoulderY],
    forearm_r: [36, shoulderY + 44],
  };
  const rel = (id, parent) => {
    const c = worldPos[id];
    const p = parent ? worldPos[parent] : [0, 0];
    return { x: Number((c[0] - p[0]).toFixed(1)), y: Number((c[1] - p[1]).toFixed(1)) };
  };
  const boneDef = (id, parent, len) => ({ id, parent, ...rel(id, parent), rot: 0, len });
  const skeleton = {
    standard: "vectorfilm.mg-rig/v3",
    auto_breath: true,
    bones: [
      boneDef("root",      null,    16),
      boneDef("hip",       "root",  24),
      boneDef("leg_l",     "hip",   112),
      boneDef("leg_r",     "hip",   112),
      boneDef("torso",     "hip",   92),
      boneDef("cloak",     "torso", 165),
      boneDef("head",      "torso", 54),
      boneDef("hair_flow", "head",  68),
      boneDef("arm_l",     "torso", 46),
      boneDef("forearm_l", "arm_l", 42),
      boneDef("arm_r",     "torso", 46),
      boneDef("forearm_r", "arm_r", 42),
    ],
  };
  return { skeleton, worldPos };
}

function makePart(worldPos, id, bone, d, fill, z, opts = {}) {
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
 * Build Sculpted 3/4 Illustrated Face with Cel-Shadow Crescent, Rim Highlight & 6 Expression Slots!
 */
function buildRigV6Face(worldPos, {
  prefix,
  skinTop = [255, 236, 222, 255],
  skinBot = [240, 198, 176, 255],
  blush = [244, 132, 146, 98],
  irisColor = [56, 118, 176, 255],
  lipColor = [214, 58, 78, 255],
  browColor = [42, 24, 38, 255],
  eyeShadow = null,
  inkColor = [48, 26, 44, 215],
  rimColor = [255, 244, 212, 135],
}) {
  const ink = { color: inkColor, width: 1.8, ink: false };
  const rb = (tx, ty) => [
    { param: "head_yaw", tx },
    { param: "head_pitch", ty },
  ];
  const P = (id, d, fill, z, opts = {}) => makePart(worldPos, `${prefix}_${id}`, "head", d, fill, z, opts);
  const L = [
    // Deep neck extending solidly into torso collar (zero neck gap on any character!)
    P("neck", "M -10,12 L 10,12 L 14,46 L -14,46 Z", linGrad(0, 12, 0, 46, skinBot, shade(skinBot, 0.86)), 12.0, { stroke: ink }),
    P("neck_shadow", "M -10,12 C -4,22 6,22 10,12 L 11,22 C 4,28 -4,28 -11,22 Z", solid([142, 86, 84, 82]), 12.05),
    // Sculpted 3/4 oval face oriented toward +x facing direction with 2.5D head_yaw/pitch rig_bind!
    P("face", "M -25,-18 C -26,-43 24,-43 27,-16 C 28,8 19,25 4,27 C -14,26 -25,9 -25,-18 Z", linGrad(-20, -34, 20, 26, skinTop, skinBot), 12.2, { stroke: ink, rig_bind: rb(2.5, 1.5) }),
    // Soft cel-shadow on back cheek/jaw + warm rim highlight on front edge
    P("face_cel_shadow", "M -24,-18 C -25,6 -16,24 0,26 C -11,22 -16,6 -16,-16 C -16,-28 -12,-36 -4,-40 C -18,-38 -24,-30 -24,-18 Z", solid([122, 68, 92, 48]), 12.23, { rig_bind: rb(1.5, 1.0) }),
    P("face_rim_hi", "M 18,-34 C 26,-26 27,-4 22,12 C 20,18 14,22 8,24 C 16,18 22,6 22,-14 C 22,-24 20,-30 18,-34 Z", solid(rimColor), 12.25, { rig_bind: rb(3.5, 1.5) }),
    // Ear on back (-x) side (counter-parallax on head_yaw!) & rosy cheek blush
    P("ear", "M -24,-8 C -31,-10 -31,4 -23,4 Z", solid(skinBot), 12.1, { stroke: ink, rig_bind: rb(-4.5, -1.0) }),
    P("blush_l", bezierEllipse(-8, 6, 7.6, 4.2), solid(blush), 12.3, { rig_bind: rb(5.5, 2.5) }),
    P("blush_r", bezierEllipse(17, 6, 6.2, 3.8), solid(blush), 12.3, { rig_bind: rb(6.5, 2.5) }),
  ];

  if (eyeShadow) {
    L.push(
      P("eyeshadow_l", bezierEllipse(-4, -7, 8.8, 5.4), solid(eyeShadow), 12.35, { rig_bind: rb(6.5, 3.0) }),
      P("eyeshadow_r", bezierEllipse(15, -7, 7.6, 5.0), solid(eyeShadow), 12.35, { rig_bind: rb(7.0, 3.0) })
    );
  }

  // Layered luminous 3/4 eyes with Live2D 2.5D head_yaw/pitch parallax!
  const addEye = (tag, cx, cy, rx, ry) => {
    const eyeRb = rb(6.5, 3.2);
    const irisRb = rb(8.5, 4.2);
    L.push(
      P(`sclera_${tag}`, bezierEllipse(cx, cy, rx, ry), solid([255, 255, 255, 255]), 12.4, { rig_bind: eyeRb }),
      P(`iris_${tag}`, bezierEllipse(cx + 2.0, cy + 0.3, rx * 0.62, ry * 0.78), radGrad(cx + 2.0, cy + 1.5, rx * 0.75, shade(irisColor, 1.28), shade(irisColor, 0.72)), 12.45, { rig_bind: irisRb }),
      P(`pupil_${tag}`, bezierEllipse(cx + 2.3, cy + 0.4, rx * 0.34, ry * 0.46), solid([20, 16, 28, 255]), 12.5, { rig_bind: irisRb }),
      P(`spark1_${tag}`, bezierEllipse(cx + 0.2, cy - 1.7, 1.9, 1.9), solid([255, 255, 255, 250]), 12.55, { rig_bind: irisRb }),
      P(`spark2_${tag}`, bezierEllipse(cx + 3.2, cy + 1.8, 1.0, 1.0), solid([255, 255, 255, 225]), 12.55, { rig_bind: irisRb }),
      P(`lash_${tag}`, `M ${cx - rx - 1.4},${cy - 0.5} C ${cx - rx * 0.4},${cy - ry - 3.2} ${cx + rx * 0.6},${cy - ry - 2.6} ${cx + rx + 2.2},${cy - 1.2}`, null, 12.6, { rig_bind: eyeRb, stroke: { color: [26, 14, 24, 255], width: 2.5, ink: false } })
    );
  };
  addEye("l", -4, -5, 6.5, 5.3);
  addEye("r", 15, -5, 5.6, 5.0);

  // 6-State Expression Slots (Eyebrows + Upper Lid Mood + Crisp Resting Lips so nobody is mouthless!)
  const browDefs = {
    neutral: { l: "M -12,-14 C -7,-18 -1,-18 3,-15",  r: "M 9,-15 C 14,-18 18,-18 22,-14" },
    proud:   { l: "M -12,-16 C -6,-21 0,-17 3,-13",   r: "M 9,-13 C 14,-17 18,-21 22,-16" },
    furious: { l: "M -13,-18 C -6,-17 0,-12 4,-10",   r: "M 8,-10 C 14,-12 18,-17 23,-18" },
    shocked: { l: "M -12,-18 C -7,-24 -1,-23 3,-18",  r: "M 9,-18 C 14,-23 18,-24 22,-18" },
    gentle:  { l: "M -12,-13 C -7,-18 -1,-18 3,-16",  r: "M 9,-16 C 14,-18 18,-18 22,-13" },
    sorrow:  { l: "M -12,-12 C -7,-14 -1,-18 3,-19",  r: "M 9,-19 C 14,-18 18,-14 22,-12" },
  };
  const lipDefs = {
    neutral: { d: "M -1,15 C 4,18 10,18 14,15", fill: null, w: 2.6 },
    proud:   { d: "M -1,16 C 4,14 10,16 15,13", fill: null, w: 2.8 },
    furious: { d: "M -2,17 C 4,12 10,12 15,17 C 10,15 4,15 -2,17 Z", fill: solid([112, 20, 38, 255]), w: 2.2 },
    shocked: { d: bezierEllipse(6, 15, 4.6, 5.4), fill: solid([118, 28, 46, 255]), w: 2.2 },
    gentle:  { d: "M -1,14 C 3,20 10,20 14,14 C 10,16 3,16 -1,14 Z", fill: solid(lipColor), w: 2.0 },
    sorrow:  { d: "M 0,17 C 4,13 10,13 13,17", fill: null, w: 2.5 },
  };
  for (const [exprName, bd] of Object.entries(browDefs)) {
    const ld = lipDefs[exprName];
    L.push(
      P(`brow_l_${exprName}`, bd.l, null, 12.68, { rig_bind: rb(7.0, 3.2), slot: "expression", slot_variant: exprName, stroke: { color: browColor, width: exprName === "furious" ? 2.8 : 2.2, ink: false } }),
      P(`brow_r_${exprName}`, bd.r, null, 12.68, { rig_bind: rb(7.2, 3.2), slot: "expression", slot_variant: exprName, stroke: { color: browColor, width: exprName === "furious" ? 2.8 : 2.2, ink: false } }),
      P(`lips_${exprName}`, ld.d, ld.fill, 12.72, { rig_bind: rb(7.5, 3.6), slot: "expression", slot_variant: exprName, stroke: { color: lipColor, width: ld.w, ink: false } })
    );
  }
  // Dramatic upper shadow lid on furious/proud
  L.push(
    P("lid_furious", "M -11,-11 L 4,-8 L 4,-12 L -11,-13 Z M 9,-8 L 21,-11 L 21,-13 L 9,-12 Z", solid([72, 24, 48, 145]), 12.62, { rig_bind: rb(6.5, 3.2), slot: "expression", slot_variant: "furious" }),
    P("lid_proud", "M -11,-10 L 3,-10 L 3,-12 L -11,-12 Z M 10,-10 L 21,-10 L 21,-12 L 10,-12 Z", solid([92, 54, 118, 95]), 12.62, { rig_bind: rb(6.5, 3.2), slot: "expression", slot_variant: "proud" })
  );

  // Sculpted 3/4 nose (strongest 2.5D parallax!) + live procedural_mouth
  const headWp = worldPos.head;
  L.push(
    P("nose", "M 6,-2 C 9,3 10,6 5,7", null, 12.52, { rig_bind: rb(9.5, 4.0), stroke: { color: [188, 136, 120, 200], width: 1.6, ink: false } }),
    {
      id: `${prefix}_mouth`,
      bone_bind: "head",
      rig_bind: rb(7.5, 3.6),
      procedural_mouth: {
        x: headWp[0] + 6,
        y: headWp[1] + 15,
        width: 13,
        lip_color: lipColor,
        inner_color: [104, 22, 42, 255],
        tongue_color: [228, 114, 128, 255],
        stroke_width: 2.2,
      },
      cel_shade: false,
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 12.78 },
    }
  );
  return L;
}

/**
 * Natural poised dual-arm paths (slight outward bend in rest pose — never stiff sticks!)
 */
function buildPoisedArms(worldPos, { prefix, upperFill, forearmFill, cuffFill, skinFill, ink, puffFill = null, puffStripe = null }) {
  const P = (id, bone, d, fill, z, opts = {}) => makePart(worldPos, `${prefix}_${id}`, bone, d, fill, z, opts);
  const L = [];
  // LEFT ARM (z=11 — clearly visible above skirt & torso, angled gracefully outward)
  if (puffFill) {
    L.push(P("puff_l", "arm_l", bezierEllipse(-2, 8, 14, 15), puffFill, 11.05, { stroke: ink }));
    if (puffStripe) L.push(P("puff_str_l", "arm_l", bezierEllipse(-2, 8, 5, 11), puffStripe, 11.12));
  }
  L.push(
    P("arm_l", "arm_l", "M -7,-2 C -14,14 -16,32 -14,46 L -2,46 C 3,32 6,14 7,-2 Z", upperFill, 11.0, { stroke: ink }),
    P("forearm_l", "forearm_l", "M -6,-2 L 6,-2 C 10,14 14,28 16,40 L 5,42 C 1,28 -4,14 -6,-2 Z", forearmFill, 11.2, { stroke: ink }),
    ...(cuffFill ? [P("cuff_l", "forearm_l", "M 3,34 L 16,32 L 17,40 L 4,42 Z", cuffFill, 11.3)] : []),
    P("hand_l", "forearm_l", bezierEllipse(11, 45, 6.2, 7.2), solid(skinFill), 11.4, { stroke: ink })
  );

  // RIGHT ARM (z=14 — foreground acting arm, gracefully poised outward)
  if (puffFill) {
    L.push(P("puff_r", "arm_r", bezierEllipse(2, 8, 14, 15), puffFill, 14.05, { stroke: ink }));
    if (puffStripe) L.push(P("puff_str_r", "arm_r", bezierEllipse(2, 8, 5, 11), puffStripe, 14.12));
  }
  L.push(
    P("arm_r", "arm_r", "M -7,-2 C -6,14 -3,32 2,46 L 14,46 C 16,32 14,14 7,-2 Z", upperFill, 14.0, { stroke: ink }),
    P("forearm_r", "forearm_r", "M -6,-2 L 6,-2 C 4,14 -1,28 -5,42 L -16,40 C -14,28 -10,14 -6,-2 Z", forearmFill, 14.2, { stroke: ink }),
    ...(cuffFill ? [P("cuff_r", "forearm_r", "M -16,32 L -3,34 L -4,42 L -17,40 Z", cuffFill, 14.3)] : []),
    P("hand_r", "forearm_r", bezierEllipse(-11, 45, 6.2, 7.2), solid(skinFill), 14.4, { stroke: ink })
  );
  return L;
}

/**
 * Parametric Rig v6 Character Builder supporting 6 archetypes
 */
export function buildRigV6Character({
  id,
  archetype = "princess",
  speaker = null,
  defaultExpr = "neutral",
  palette = {},
}) {
  const ink = { color: [38, 20, 46, 220], width: 1.9, ink: false };
  const goldGrad = linGrad(-20, -40, 20, 40, [255, 228, 122, 255], [182, 122, 34, 255]);

  if (archetype === "queen") {
    const { skeleton, worldPos } = buildSkeleton(-276, -228, -128);
    const P = (pid, bone, d, fill, z, opts = {}) => makePart(worldPos, `q_${pid}`, bone, d, fill, z, opts);
    const primary = palette.primary || [106, 36, 152, 255];
    const velvet = linGrad(-36, -120, 36, 120, primary, shade(primary, 0.45));
    const skinTop = [252, 236, 230, 255];
    const skinBot = [232, 202, 194, 255];

    const layers = [
      P("shadow", "root", bezierEllipse(0, -4, 62, 11), radGrad(0, -4, 62, [10, 6, 22, 105], [10, 6, 22, 0]), 0.5),
      P("cloak_outer", "cloak", "M -24,-8 C -68,50 -92,162 -82,232 L 74,232 C 84,158 62,54 30,-8 Z", linGrad(-65, 0, 65, 230, shade(primary, 0.62), shade(primary, 0.25)), 3.0, {
        stroke: ink, deforms: [
          { kind: "wind_flow", strength: 16, speed: 2.0, anchor_y: -8, span: 240 },
          { kind: "wave", amplitude: 6.0, frequency: 1.5, speed: 2.2, vertical: false },
        ],
      }),
      P("cloak_lining", "cloak", "M -14,2 C -46,58 -60,156 -56,222 L 52,222 C 60,152 44,58 18,2 Z", linGrad(0, 0, 0, 222, [178, 26, 62, 255], [96, 10, 34, 255]), 3.5, {
        deforms: [
          { kind: "wind_flow", strength: 13, speed: 2.0, anchor_y: 2, span: 220 },
          { kind: "wave", amplitude: 4.5, frequency: 1.5, speed: 2.2, vertical: false },
        ],
      }),
      P("leg_l", "leg_l", "M -8,0 L 8,0 L 9,116 L -10,116 Z", solid([38, 16, 56, 255]), 5.0),
      P("leg_r", "leg_r", "M -8,0 L 8,0 L 10,116 L -9,116 Z", solid([46, 20, 68, 255]), 5.1),
      P("skirt", "hip", "M -24,-8 L 24,-8 C 38,36 56,94 60,126 L -60,126 C -56,94 -38,36 -24,-8 Z", velvet, 6.0, {
        stroke: ink,
        deforms: [
          { kind: "wind_flow", strength: 9, speed: 1.8, anchor_y: -8, span: 135 },
          { kind: "squash_stretch", amount: { keyframes: [[0, 0], [1.5, 0.04, "ease_in_out"], [3.0, 0, "ease_in_out"]] }, pivot: [0, -8] },
        ],
      }),
      P("skirt_shadow", "hip", "M -24,-8 L -4,-8 C -10,36 -18,92 -20,126 L -60,126 C -56,94 -38,36 -24,-8 Z", solid([22, 8, 42, 92]), 6.15),
      P("skirt_rim", "hip", "M 18,-6 L 24,-8 C 38,36 56,94 60,126 L 46,126 C 42,92 28,36 18,-6 Z", solid([226, 174, 255, 72]), 6.25),
      P("skirt_trim", "hip", "M -58,114 L 58,114 L 60,126 L -60,126 Z", goldGrad, 6.4),
      P("collar", "torso", "M -34,-84 L -50,-130 L -14,-114 L 0,-96 L 14,-114 L 50,-130 L 34,-84 Z", linGrad(0, -130, 0, -84, [252, 246, 255, 255], [186, 168, 212, 255]), 8.5, { stroke: { color: [236, 188, 82, 255], width: 2.4, ink: false } }),
      P("bodice", "torso", "M -27,-92 L 27,-92 L 22,-4 L -22,-4 Z", linGrad(-24, -92, 24, 0, shade(primary, 1.15), shade(primary, 0.55)), 9.0, { stroke: ink }),
      P("bodice_gold", "torso", "M -14,-90 L 0,-12 L 14,-90 L 8,-90 L 0,-34 L -8,-90 Z", goldGrad, 9.3),
      P("brooch", "torso", bezierEllipse(0, -78, 7.8, 9.8), radGrad(0, -78, 10, [255, 92, 124, 255], [148, 14, 42, 255]), 9.5, { stroke: { color: [255, 228, 122, 255], width: 2.0, ink: false } }),
      P("belt", "torso", "M -24,-14 L 24,-14 L 25,-2 L -25,-2 Z", goldGrad, 9.6),
      ...buildPoisedArms(worldPos, { prefix: "q", upperFill: velvet, forearmFill: linGrad(0, 0, 0, 42, shade(primary, 0.85), shade(primary, 0.5)), cuffFill: goldGrad, skinFill: skinTop, ink }),
      P("hood", "head", "M -31,-16 C -33,-49 33,-49 33,-14 C 33,8 22,22 14,24 L 22,-8 C 20,-30 -20,-30 -22,-8 L -14,24 C -24,20 -31,6 -31,-16 Z", linGrad(0, -49, 0, 24, [44, 20, 66, 255], [20, 8, 36, 255]), 12.85, { stroke: ink }),
      ...buildRigV6Face(worldPos, { prefix: "q", skinTop, skinBot, blush: [216, 114, 144, 72], irisColor: [42, 162, 134, 255], lipColor: [192, 24, 58, 255], browColor: [30, 14, 40, 255], eyeShadow: [128, 70, 168, 98] }),
      P("crown", "head", "M -27,-36 L -32,-72 L -14,-50 L 0,-80 L 14,-50 L 32,-72 L 27,-36 Z", goldGrad, 13.3, { stroke: { color: [132, 78, 18, 230], width: 1.8, ink: false } }),
      P("crown_gem", "head", bezierEllipse(0, -48, 4.6, 6.4), solid([242, 42, 82, 255]), 13.4),
    ];

    return {
      id,
      duration: 4,
      auto_lip_sync: true,
      ...(speaker ? { lip_sync_speaker: speaker } : {}),
      default_slots: { expression: defaultExpr },
      skeleton,
      default_rig_params: { auto_blink: 0, head_yaw: 0, head_pitch: 0, look_x: 0, look_y: 0 },
      layers,
    };
  }

  if (archetype === "mirror_spirit") {
    const { skeleton, worldPos } = buildSkeleton(-260, -216, -120);
    const P = (pid, bone, d, fill, z, opts = {}) => makePart(worldPos, `ms_${pid}`, bone, d, fill, z, opts);
    const glowGrad = radGrad(0, -16, 46, [206, 255, 246, 250], [32, 174, 168, 225]);
    const msInk = { color: [18, 86, 94, 195], width: 1.6, ink: false };
    const headWp = worldPos.head;

    const layers = [
      P("aura", "torso", bezierEllipse(0, -56, 78, 104), radGrad(0, -56, 104, [132, 255, 236, 128], [32, 186, 174, 0]), 2.0),
      P("mist_robe", "torso", "M -38,-88 C -58,-18 -48,56 -14,122 C 16,80 50,24 40,-88 Z", linGrad(0, -96, 0, 118, [126, 255, 234, 215], [22, 92, 112, 0]), 6.0, {
        deforms: [
          { kind: "wave", amplitude: 9, frequency: 2.0, speed: 2.6, vertical: false },
          { kind: "puppet_pins", pins: [
            { rest: [-38, 10], offset: { keyframes: [[0, [-8, -6]], [1.4, [10, 8], "ease_in_out"], [2.8, [-8, -6], "ease_in_out"]] }, radius: 90 },
            { rest: [38, 10],  offset: { keyframes: [[0, [8, 6]], [1.4, [-10, -8], "ease_in_out"], [2.8, [8, 6], "ease_in_out"]] }, radius: 90 },
          ]},
        ],
      }),
      ...buildPoisedArms(worldPos, {
        prefix: "ms",
        upperFill: linGrad(0, 0, 0, 48, [156, 255, 240, 215], [52, 196, 184, 145]),
        forearmFill: solid([186, 255, 246, 195]),
        cuffFill: null,
        skinFill: [212, 255, 248, 230],
        ink: msInk,
      }),
      P("face", "head", "M -27,-24 C -29,-52 29,-52 29,-22 C 29,9 16,29 0,33 C -16,29 -27,9 -27,-24 Z", glowGrad, 12.2, { stroke: msInk }),
      P("eye_l", "head", bezierEllipse(-10, -8, 7.4, 4.6), solid([255, 255, 255, 252]), 12.5),
      P("eye_r", "head", bezierEllipse(10, -8, 7.4, 4.6), solid([255, 255, 255, 252]), 12.5),
      P("iris_l", "head", bezierEllipse(-10, -8, 3.4, 3.4), solid([26, 184, 170, 255]), 12.55),
      P("iris_r", "head", bezierEllipse(10, -8, 3.4, 3.4), solid([26, 184, 170, 255]), 12.55),
      P("sigil", "head", "M 0,-38 L 7,-26 L 0,-16 L -7,-26 Z", solid([255, 236, 138, 245]), 12.6),
      {
        id: "ms_mouth",
        bone_bind: "head",
        procedural_mouth: {
          x: headWp[0],
          y: headWp[1] + 14,
          width: 15,
          lip_color: [32, 148, 144, 240],
          inner_color: [12, 58, 66, 255],
          tongue_color: [78, 212, 204, 255],
          stroke_width: 2.0,
        },
        cel_shade: false,
        transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 12.75 },
      },
    ];

    return {
      id,
      duration: 4,
      auto_lip_sync: true,
      ...(speaker ? { lip_sync_speaker: speaker } : {}),
      default_slots: { expression: defaultExpr },
      skeleton,
      default_rig_params: { auto_blink: 0, head_yaw: 0, head_pitch: 0, look_x: 0, look_y: 0 },
      layers,
    };
  }

  if (archetype === "huntsman" || archetype === "prince" || archetype === "traveler") {
    const { skeleton, worldPos } = buildSkeleton(-274, -226, -128);
    const P = (pid, bone, d, fill, z, opts = {}) => makePart(worldPos, `${id}_${pid}`, bone, d, fill, z, opts);
    const isPrince = archetype === "prince";
    const primary = palette.primary || (isPrince ? [46, 86, 168, 255] : [54, 114, 72, 255]);
    const cloakCol = palette.cloak || (isPrince ? [178, 34, 58, 255] : [92, 62, 42, 255]);
    const tunicGrad = linGrad(-26, -90, 26, 20, primary, shade(primary, 0.58));
    const leatherGrad = linGrad(0, -14, 0, 14, [138, 86, 48, 255], [82, 46, 22, 255]);
    const skinTop = [244, 208, 184, 255];
    const skinBot = [218, 174, 148, 255];

    const layers = [
      P("shadow", "root", bezierEllipse(0, -4, 54, 10), radGrad(0, -4, 54, [10, 8, 18, 98], [10, 8, 18, 0]), 0.5),
      P("cloak", "cloak", "M -24,-8 C -56,36 -60,128 -52,190 L 48,190 C 56,126 50,36 24,-8 Z", linGrad(0, 0, 0, 190, cloakCol, shade(cloakCol, 0.52)), 3.5, {
        stroke: ink, deforms: [{ kind: "wave", amplitude: 5.5, frequency: 1.6, speed: 2.1, vertical: false }],
      }),
      P("leg_l", "leg_l", "M -10,0 L 10,0 L 9,118 L -10,118 Z", solid([62, 50, 44, 255]), 5.0, { stroke: ink }),
      P("leg_r", "leg_r", "M -10,0 L 10,0 L 10,118 L -9,118 Z", solid([74, 58, 50, 255]), 5.1, { stroke: ink }),
      P("boot_l", "leg_l", "M -11,78 L 12,78 L 15,120 L -11,120 Z", leatherGrad, 5.2, { stroke: ink }),
      P("boot_r", "leg_r", "M -11,78 L 12,78 L 15,120 L -11,120 Z", leatherGrad, 5.3, { stroke: ink }),
      // Pelvis tunic skirt bridging torso to legs cleanly
      P("pelvis", "hip", "M -26,-26 L 26,-26 L 36,36 L -36,36 Z", tunicGrad, 6.0, { stroke: ink }),
      P("torso", "torso", "M -28,-92 L 28,-92 L 24,-2 L -24,-2 Z", tunicGrad, 9.0, { stroke: ink }),
      P("collar_fur", "torso", "M -30,-96 C -16,-106 16,-106 30,-96 L 26,-78 C 12,-70 -12,-70 -26,-78 Z", leatherGrad, 9.2, { stroke: ink }),
      P("torso_shadow", "torso", "M -28,-92 L -8,-92 L -10,-2 L -24,-2 Z", solid([18, 22, 18, 62]), 9.15),
      P("belt", "torso", "M -26,-16 L 26,-16 L 26,-2 L -26,-2 Z", leatherGrad, 9.3),
      P("buckle", "torso", "M -7,-15 L 7,-15 L 7,-3 L -7,-3 Z", goldGrad, 9.4),
      ...buildPoisedArms(worldPos, { prefix: id, upperFill: tunicGrad, forearmFill: isPrince ? tunicGrad : leatherGrad, cuffFill: isPrince ? goldGrad : null, skinFill: skinTop, ink }),
      ...buildRigV6Face(worldPos, { prefix: id, skinTop, skinBot, blush: [212, 134, 122, 65], irisColor: isPrince ? [56, 112, 178, 255] : [72, 98, 62, 255], lipColor: [168, 92, 84, 255], browColor: [60, 38, 24, 255] }),
      P("hair_back", "head", "M -30,-18 C -34,4 -28,24 -16,26 L -12,-6 Z", solid(isPrince ? [36, 26, 44, 255] : [64, 38, 22, 255]), 12.15),
      P("hair", "head", "M -30,-16 C -34,-54 28,-56 30,-20 C 20,-34 4,-34 -12,-28 C -20,-24 -24,-12 -26,2 C -30,-4 -30,-10 -30,-16 Z", linGrad(0, -54, 0, -4, isPrince ? [56, 42, 66, 255] : [96, 62, 38, 255], isPrince ? [28, 20, 36, 255] : [58, 34, 20, 255]), 12.92, { stroke: ink }),
    ];

    return {
      id,
      duration: 4,
      auto_lip_sync: true,
      ...(speaker ? { lip_sync_speaker: speaker } : {}),
      default_slots: { expression: defaultExpr },
      skeleton,
      default_rig_params: { auto_blink: 0, head_yaw: 0, head_pitch: 0, look_x: 0, look_y: 0 },
      layers,
    };
  }

  // Default: Princess (Snow White full-color storybook hero)
  const { skeleton, worldPos } = buildSkeleton(-258, -214, -120);
  const P = (pid, bone, d, fill, z, opts = {}) => makePart(worldPos, `sw_${pid}`, bone, d, fill, z, opts);
  const blueGrad = linGrad(-24, -88, 24, 0, [52, 102, 206, 255], [26, 56, 134, 255]);
  const yellowGrad = linGrad(-48, 0, 48, 122, [255, 226, 98, 255], [234, 166, 40, 255]);
  const rubyGrad = linGrad(0, -18, 0, 18, [240, 52, 76, 255], [164, 18, 42, 255]);
  const skinTop = [255, 240, 228, 255];
  const skinBot = [244, 208, 188, 255];

  const layers = [
    P("shadow", "root", bezierEllipse(0, -4, 58, 10), radGrad(0, -4, 58, [12, 10, 24, 92], [12, 10, 24, 0]), 0.5),
    P("hair_back", "hair_flow", "M -30,-10 C -44,8 -42,38 -24,44 C -8,48 16,48 28,42 C 42,34 42,8 30,-10 Z", linGrad(0, -12, 0, 50, [36, 30, 52, 255], [18, 14, 30, 255]), 2.0, {
      stroke: ink, deforms: [{ kind: "wave", amplitude: 3.5, frequency: 1.8, speed: 2.0, vertical: false }],
    }),
    P("cape", "cloak", "M -22,-6 C -52,26 -58,88 -48,134 L 46,134 C 54,88 48,26 22,-6 Z", linGrad(0, 0, 0, 134, [224, 42, 68, 255], [142, 18, 38, 255]), 4.0, {
      stroke: ink, deforms: [{ kind: "wave", amplitude: 5.5, frequency: 1.7, speed: 2.2, vertical: false }],
    }),
    P("leg_l", "leg_l", "M -6,0 L 6,0 L 6,112 L -7,112 Z", solid([250, 240, 234, 255]), 5.0),
    P("leg_r", "leg_r", "M -6,0 L 6,0 L 7,112 L -6,112 Z", solid([246, 232, 224, 255]), 5.1),
    P("shoe_l", "leg_l", "M -9,108 L 10,108 C 14,114 10,120 -9,120 Z", solid([208, 38, 62, 255]), 5.2),
    P("shoe_r", "leg_r", "M -9,108 L 11,108 C 15,114 11,120 -9,120 Z", solid([208, 38, 62, 255]), 5.3),
    P("skirt", "hip", "M -22,-8 L 22,-8 C 46,28 62,86 66,118 L -66,118 C -62,86 -46,28 -22,-8 Z", yellowGrad, 6.0, {
      stroke: ink,
      deforms: [
        { kind: "wind_flow", strength: 10, speed: 2.0, anchor_y: -8, span: 130 },
        { kind: "squash_stretch", amount: { keyframes: [[0, 0], [1.5, 0.045, "ease_in_out"], [3.0, 0, "ease_in_out"]] }, pivot: [0, -8] },
      ],
    }),
    P("skirt_shadow", "hip", "M -22,-8 L -6,-8 C -16,32 -24,84 -26,118 L -66,118 C -62,86 -46,28 -22,-8 Z", solid([184, 118, 24, 72]), 6.15),
    P("skirt_hi", "hip", "M -6,-4 L 14,-4 C 26,38 32,82 34,116 L -12,116 C -12,82 -8,38 -6,-4 Z", linGrad(0, 0, 0, 116, [255, 248, 178, 180], [250, 212, 86, 85]), 6.25),
    P("collar", "torso", "M -26,-84 L -38,-108 L -12,-96 L 0,-84 L 12,-96 L 38,-108 L 26,-84 Z", solid([255, 252, 246, 255]), 8.8, { stroke: ink }),
    P("bodice", "torso", "M -23,-88 L 23,-88 L 19,-4 L -19,-4 Z", blueGrad, 9.0, { stroke: ink }),
    P("bodice_lace", "torso", "M -9,-84 L 9,-84 L 6,-12 L -6,-12 Z", linGrad(0, -84, 0, -12, [82, 138, 236, 255], [38, 76, 168, 255]), 9.2),
    P("sash", "torso", "M -21,-12 L 21,-12 L 22,-2 L -22,-2 Z", rubyGrad, 9.4),
    ...buildPoisedArms(worldPos, { prefix: "sw", upperFill: solid(skinBot), forearmFill: solid(skinTop), cuffFill: null, skinFill: skinTop, ink, puffFill: blueGrad, puffStripe: rubyGrad }),
    ...buildRigV6Face(worldPos, { prefix: "sw", skinTop, skinBot, blush: [248, 136, 152, 112], irisColor: [78, 56, 44, 255], lipColor: [232, 54, 78, 255], browColor: [34, 24, 36, 255] }),
    P("hair_front", "head", "M -28,-16 C -30,-47 30,-47 30,-14 C 24,-26 12,-30 0,-26 C -10,-28 -22,-22 -28,-16 Z", linGrad(0, -47, 0, -12, [42, 36, 60, 255], [20, 16, 32, 255]), 12.9, { stroke: ink }),
    P("hair_gloss", "head", "M -14,-35 C -4,-40 10,-40 18,-33 C 10,-35 -4,-35 -14,-35 Z", solid([128, 122, 178, 155]), 13.0),
    P("ribbon", "head", "M -24,-28 C -10,-42 12,-42 24,-28 L 22,-23 C 10,-35 -10,-35 -22,-23 Z", rubyGrad, 13.1),
    P("bow_l", "head", "M 2,-38 C -8,-52 -20,-44 -14,-34 C -8,-30 -2,-34 2,-38 Z", rubyGrad, 13.2, { stroke: ink }),
    P("bow_r", "head", "M 2,-38 C 12,-52 24,-44 18,-34 C 12,-30 6,-34 2,-38 Z", rubyGrad, 13.2, { stroke: ink }),
    P("bow_knot", "head", bezierEllipse(2, -37, 4.4, 4.4), solid([255, 92, 114, 255]), 13.3),
  ];

  return {
    id,
    duration: 4,
    auto_lip_sync: true,
    ...(speaker ? { lip_sync_speaker: speaker } : {}),
    default_slots: { expression: defaultExpr },
    skeleton,
    default_rig_params: { auto_blink: 0, head_yaw: 0, head_pitch: 0, look_x: 0, look_y: 0 },
    layers,
  };
}

export function getAllCastSymbols() {
  return [
    buildRigV6Character({ id: "queen_v6", archetype: "queen", speaker: "queen", defaultExpr: "proud" }),
    buildRigV6Character({ id: "princess_v6", archetype: "princess", speaker: "snow_white", defaultExpr: "gentle" }),
    buildRigV6Character({ id: "mirror_spirit_v6", archetype: "mirror_spirit", speaker: "mirror", defaultExpr: "neutral" }),
    buildRigV6Character({ id: "huntsman_v6", archetype: "huntsman", speaker: "huntsman", defaultExpr: "sorrow" }),
    buildRigV6Character({ id: "prince_v6", archetype: "prince", speaker: "prince", defaultExpr: "gentle" }),
  ];
}

export function getCastAnimations() {
  const idle = {
    duration: 3.0,
    loop: true,
    bones: {
      hip:       { y:   [[0, 0], [1.5, -3], [3.0, 0]] },
      torso:     { rot: [[0, -1], [1.5, 2], [3.0, -1]] },
      head:      { rot: [[0, -2], [1.5, 3], [3.0, -2]] },
      hair_flow: { rot: [[0, 2], [1.5, 6], [3.0, 2]] },
      cloak:     { rot: [[0, 2], [1.5, 6], [3.0, 2]] },
      arm_l:     { rot: [[0, 12], [1.5, 22], [3.0, 12]] },
      forearm_l: { rot: [[0, -18], [1.5, -28], [3.0, -18]] },
      arm_r:     { rot: [[0, -12], [1.5, -22], [3.0, -12]] },
      forearm_r: { rot: [[0, -20], [1.5, -30], [3.0, -20]] },
    },
  };

  return {
    idle,
    idle_breathe: idle,

    enter_stride: {
      duration: 1.05,
      loop: true,
      bones: {
        hip:       { y:   [[0, 0], [0.26, -10], [0.52, 1], [0.78, -10], [1.05, 0]] },
        torso:     { rot: [[0, 5], [0.52, 8], [1.05, 5]] },
        head:      { rot: [[0, -2], [0.52, -5], [1.05, -2]] },
        cloak:     { rot: [[0, 14], [0.52, 24], [1.05, 14]] },
        hair_flow: { rot: [[0, 10], [0.52, 20], [1.05, 10]] },
        leg_l:     { rot: [[0, -26], [0.52, 26], [1.05, -26]] },
        leg_r:     { rot: [[0, 26], [0.52, -26], [1.05, 26]] },
        arm_l:     { rot: [[0, 34], [0.52, -28], [1.05, 34]] },
        forearm_l: { rot: [[0, -28], [0.52, -48], [1.05, -28]] },
        arm_r:     { rot: [[0, -32], [0.52, 30], [1.05, -32]] },
        forearm_r: { rot: [[0, -46], [0.52, -26], [1.05, -46]] },
      },
    },

    run_flee: {
      duration: 0.62,
      loop: true,
      bones: {
        hip:       { y:   [[0, 0], [0.15, -13], [0.31, 2], [0.46, -13], [0.62, 0]] },
        torso:     { rot: [[0, 14], [0.31, 18], [0.62, 14]] },
        head:      { rot: [[0, -8], [0.31, -12], [0.62, -8]] },
        cloak:     { rot: [[0, 26], [0.31, 38], [0.62, 26]] },
        hair_flow: { rot: [[0, 24], [0.31, 36], [0.62, 24]] },
        leg_l:     { rot: [[0, -36], [0.31, 36], [0.62, -36]] },
        leg_r:     { rot: [[0, 36], [0.31, -36], [0.62, 36]] },
        arm_l:     { rot: [[0, 48], [0.31, -44], [0.62, 48]] },
        forearm_l: { rot: [[0, -54], [0.31, -72], [0.62, -54]] },
        arm_r:     { rot: [[0, -48], [0.31, 44], [0.62, -48]] },
        forearm_r: { rot: [[0, -68], [0.31, -48], [0.62, -68]] },
      },
    },

    queen_interrogate: {
      duration: 2.4,
      loop: true,
      bones: {
        hip:       { y:   [[0, 0], [1.0, -3], [2.4, 0]] },
        torso:     { rot: [[0, 2], [1.0, 9, "ease_out"], [2.4, 2]] },
        head:      { rot: [[0, -4], [1.0, 4], [2.4, -4]] },
        cloak:     { rot: [[0, 4], [1.0, 14], [2.4, 4]] },
        arm_l:     { rot: [[0, 28], [1.0, 58, "back_out"], [1.8, 48], [2.4, 28]] },
        forearm_l: { rot: [[0, -42], [1.0, -76, "ease_out"], [1.8, -64], [2.4, -42]] },
        arm_r:     { rot: [[0, -44], [1.0, -88, "back_out"], [1.8, -80], [2.4, -44]] },
        forearm_r: { rot: [[0, -22], [1.0, -10, "ease_out"], [1.8, -14], [2.4, -22]] },
      },
    },

    queen_fury: {
      duration: 1.5,
      loop: true,
      bones: {
        hip:       { y:   [[0, 0], [0.38, -7], [1.05, 1], [1.5, 0]] },
        torso:     { rot: [[0, -5], [0.38, 15, "back_out"], [1.05, 9], [1.5, -5]] },
        head:      { rot: [[0, -6], [0.38, 8, "ease_out"], [1.5, -6]] },
        cloak:     { rot: [[0, 12], [0.38, 30, "ease_out"], [1.5, 12]] },
        arm_l:     { rot: [[0, 40], [0.38, 92, "back_out"], [1.05, 76], [1.5, 40]] },
        forearm_l: { rot: [[0, -32], [0.38, -58, "ease_out"], [1.5, -32]] },
        arm_r:     { rot: [[0, -48], [0.38, -112, "back_out"], [1.05, -94], [1.5, -48]] },
        forearm_r: { rot: [[0, -30], [0.38, -14, "ease_out"], [1.5, -30]] },
      },
    },

    mirror_oracle: {
      duration: 2.8,
      loop: true,
      bones: {
        hip:       { y:   [[0, 0], [1.4, -15], [2.8, 0]] },
        torso:     { rot: [[0, -2], [1.4, 2], [2.8, -2]] },
        head:      { rot: [[0, -3], [1.4, 3], [2.8, -3]] },
        arm_l:     { rot: [[0, 40], [1.4, 70], [2.8, 40]] },
        forearm_l: { rot: [[0, -28], [1.4, -14], [2.8, -28]] },
        arm_r:     { rot: [[0, -40], [1.4, -70], [2.8, -40]] },
        forearm_r: { rot: [[0, 28], [1.4, 14], [2.8, 28]] },
      },
    },

    sw_graceful_turn: {
      duration: 3.0,
      loop: true,
      bones: {
        hip:       { y:   [[0, 0], [1.5, -5], [3.0, 0]] },
        torso:     { rot: [[0, -4], [1.5, 5], [3.0, -4]] },
        head:      { rot: [[0, 4], [1.5, -5], [3.0, 4]] },
        hair_flow: { rot: [[0, -6], [1.5, 8], [3.0, -6]] },
        cloak:     { rot: [[0, -4], [1.5, 8], [3.0, -4]] },
        arm_l:     { rot: [[0, 28], [1.5, 58], [3.0, 28]] },
        forearm_l: { rot: [[0, -38], [1.5, -58], [3.0, -38]] },
        arm_r:     { rot: [[0, -30], [1.5, -64], [3.0, -30]] },
        forearm_r: { rot: [[0, -26], [1.5, -48], [3.0, -26]] },
      },
    },

    recoil_shock: {
      duration: 2.0,
      loop: false,
      bones: {
        hip:       { y:   [[0, 0], [0.35, -7], [2.0, -2]] },
        torso:     { rot: [[0, 4], [0.35, -13, "back_out"], [2.0, -5]] },
        head:      { rot: [[0, 0], [0.35, -12, "ease_out"], [2.0, -6]] },
        cloak:     { rot: [[0, 4], [0.35, -16], [2.0, -6]] },
        arm_l:     { rot: [[0, 16], [0.35, 66, "back_out"], [2.0, 44]] },
        forearm_l: { rot: [[0, -22], [0.35, -74, "ease_out"], [2.0, -54]] },
        arm_r:     { rot: [[0, -18], [0.35, -70, "back_out"], [2.0, -48]] },
        forearm_r: { rot: [[0, -24], [0.35, -68, "ease_out"], [2.0, -48]] },
      },
    },

    plead_confess: {
      duration: 2.4,
      loop: true,
      bones: {
        hip:       { y:   [[0, 0], [1.2, -5], [2.4, 0]] },
        torso:     { rot: [[0, 6], [1.2, 13], [2.4, 6]] },
        head:      { rot: [[0, 8], [1.2, 2], [2.4, 8]] },
        arm_l:     { rot: [[0, 36], [1.2, 64], [2.4, 36]] },
        forearm_l: { rot: [[0, -56], [1.2, -78], [2.4, -56]] },
        arm_r:     { rot: [[0, -44], [1.2, -92, "ease_out"], [2.4, -44]] },
        forearm_r: { rot: [[0, -24], [1.2, -12], [2.4, -24]] },
      },
    },

    huntsman_mercy: {
      duration: 2.6,
      loop: true,
      bones: {
        hip:       { y:   [[0, 0], [1.3, -4], [2.6, 0]] },
        torso:     { rot: [[0, 8], [1.3, 12], [2.6, 8]] },
        head:      { rot: [[0, 6], [1.3, 14], [2.6, 6]] },
        cloak:     { rot: [[0, 4], [1.3, 10], [2.6, 4]] },
        arm_l:     { rot: [[0, 42], [1.3, 74, "ease_out"], [2.6, 42]] },
        forearm_l: { rot: [[0, -30], [1.3, -22], [2.6, -30]] },
        arm_r:     { rot: [[0, -64], [1.1, -18, "ease_in_out"], [2.6, -24]] },
        forearm_r: { rot: [[0, -34], [1.1, -6, "ease_in_out"], [2.6, -10]] },
      },
    },

    dwarf_welcome: {
      duration: 2.0,
      loop: true,
      bones: {
        hip:       { y:   [[0, 0], [0.45, -14, "ease_out"], [0.95, 2], [1.45, -10, "ease_out"], [2.0, 0]] },
        torso:     { rot: [[0, -4], [0.45, 7], [1.45, -5], [2.0, -4]] },
        head:      { rot: [[0, 4], [0.45, -8], [1.45, 6], [2.0, 4]] },
        arm_l:     { rot: [[0, 34], [0.45, 86, "back_out"], [1.45, 68], [2.0, 34]] },
        forearm_l: { rot: [[0, -24], [0.45, -18], [2.0, -24]] },
        arm_r:     { rot: [[0, -46], [0.45, -96, "back_out"], [1.45, -78], [2.0, -46]] },
        forearm_r: { rot: [[0, -18], [0.45, -12], [2.0, -18]] },
      },
    },

    collapse_fall: {
      duration: 2.4,
      loop: false,
      bones: {
        hip:       { y:   [[0, 0], [0.55, 22, "ease_in"], [1.25, 92, "ease_out"], [2.4, 92]] },
        torso:     { rot: [[0, 0], [0.55, -18], [1.25, -78, "ease_out"], [2.4, -78]] },
        head:      { rot: [[0, 0], [0.55, -12], [1.25, -24, "ease_out"], [2.4, -24]] },
        arm_l:     { rot: [[0, 20], [0.55, 54], [1.25, 18], [2.4, 18]] },
        arm_r:     { rot: [[0, -20], [0.55, -62], [1.25, -26], [2.4, -26]] },
      },
    },
  };
}
