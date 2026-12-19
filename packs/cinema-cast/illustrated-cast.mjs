/**
 * VF-Cinema Full-Color Illustrated Cast Pack (Cinema Rig v5)
 * `packs/cinema-cast/illustrated-cast.mjs`
 *
 * Art Direction: Bright, clean, full-color modern storybook vector illustration
 * (Cartoon Saloon / Disney 2D feature proportions ~1:5.5, NO dark shadow-puppets,
 * NO chibi capsules, NO SVG 'A' arcs — 100% smooth cubic Béziers).
 *
 * Rig Architecture:
 *  - Full 12-bone articulated hierarchy (root -> hip -> leg_l/leg_r, torso -> cloak,
 *    head -> hair_flow, arm_l -> forearm_l, arm_r -> forearm_r)
 *  - Dual-arm visibility guaranteed: arm_l at z=11 (above skirt z=6 & torso z=9), arm_r at z=14
 *  - default_rig_params.auto_blink = 0 (always open expressive eyes)
 *  - Live procedural_mouth lip-sync support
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

// Smooth cubic Bézier ellipse (zero 'A' arc commands so CPU resvg & GPU Studio match 100%)
function bezierEllipse(cx, cy, rx, ry) {
  const kx = Number((rx * 0.55228475).toFixed(2));
  const ky = Number((ry * 0.55228475).toFixed(2));
  const x0 = Number((cx - rx).toFixed(2));
  const x1 = Number((cx + rx).toFixed(2));
  const y0 = Number((cy - ry).toFixed(2));
  const y1 = Number((cy + ry).toFixed(2));
  return `M ${cx},${y0} C ${cx + kx},${y0} ${x1},${cy - ky} ${x1},${cy} C ${x1},${cy + ky} ${cx + kx},${y1} ${cx},${y1} C ${cx - kx},${y1} ${x0},${cy + ky} ${x0},${cy} C ${x0},${cy - ky} ${cx - kx},${y0} ${cx},${y0} Z`;
}

function bonePart(id, bone, d, fill, z, opts = {}) {
  return {
    id,
    bone,
    ...(opts.deform ? { deform: opts.deform } : {}),
    vector_shape: {
      d,
      ...(fill ? { fill } : {}),
      ...(opts.stroke ? { stroke: opts.stroke } : {}),
    },
    cel_shade: opts.cel_shade ?? false,
    transform: {
      position: opts.pos || [0, 0],
      scale: opts.scale || [1, 1],
      rotation: opts.rot || 0,
      opacity: opts.opacity ?? 1,
      z,
    },
  };
}

function buildStandardSkeleton(headY = -268, shoulderY = -222, hipY = -126) {
  const worldPos = {
    root:      [0, 0],
    hip:       [0, hipY],
    leg_l:     [-14, hipY + 4],
    leg_r:     [14, hipY + 4],
    torso:     [0, hipY - 14],
    cloak:     [-6, shoulderY + 12],
    head:      [0, headY],
    hair_flow: [-8, headY - 12],
    arm_l:     [-24, shoulderY],
    forearm_l: [-24, shoulderY + 48],
    arm_r:     [24, shoulderY],
    forearm_r: [24, shoulderY + 48],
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
      boneDef("cloak",     "torso", 160),
      boneDef("head",      "torso", 52),
      boneDef("hair_flow", "head",  64),
      boneDef("arm_l",     "torso", 48),
      boneDef("forearm_l", "arm_l", 44),
      boneDef("arm_r",     "torso", 48),
      boneDef("forearm_r", "arm_r", 44),
    ],
  };
  return { skeleton, worldPos };
}

function finalizeCharacterLayers(layers, worldPos) {
  return layers.map((layer) => {
    const bId = layer.bone || layer.bone_bind;
    const wp = worldPos[bId] || [0, 0];
    const out = { ...layer };
    delete out.bone;
    if (bId) out.bone_bind = bId;

    // Move deform into vector_shape.deforms in engine schema format
    if (out.deform && out.vector_shape) {
      out.vector_shape = {
        ...out.vector_shape,
        deforms: [
          {
            kind: out.deform.kind || "wave",
            amplitude: out.deform.amp ?? 5,
            frequency: out.deform.freq ?? 1.6,
            speed: out.deform.speed ?? 2.2,
            vertical: false,
          },
        ],
      };
      delete out.deform;
    }

    if (out.procedural_mouth) {
      const pm = out.procedural_mouth;
      const basePos = out.transform?.position || [0, 0];
      out.procedural_mouth = {
        x: wp[0] + basePos[0],
        y: wp[1] + basePos[1],
        width: pm.width ?? 12,
        lip_color: pm.color || pm.lip_color || [214, 62, 82, 255],
        inner_color: pm.inner_color || [94, 28, 42, 255],
        tongue_color: [226, 114, 126, 255],
        stroke_width: 2.0,
      };
      out.transform = { ...out.transform, position: [0, 0] };
    } else {
      const basePos = out.transform?.position || [0, 0];
      out.transform = {
        ...out.transform,
        position: [Number((wp[0] + basePos[0]).toFixed(1)), Number((wp[1] + basePos[1]).toFixed(1))],
      };
    }
    return out;
  });
}

function buildIllustratedFace({
  prefix,
  skinTop = [255, 236, 220, 255],
  skinBot = [242, 200, 178, 255],
  blush = [244, 134, 146, 95],
  irisColor = [56, 118, 176, 255],
  lipColor = [214, 62, 82, 255],
  browColor = [44, 28, 38, 255],
  fierceBrows = false,
  inkColor = [52, 30, 46, 215],
  eyeShadow = null,
}) {
  const ink = { color: inkColor, width: 1.8, ink: false };
  const layers = [
    // Neck
    bonePart(`${prefix}_neck`, "head", "M -9,12 L 9,12 L 12,34 L -12,34 Z", linGrad(0, 12, 0, 34, skinBot, [224, 178, 156, 255]), 12, { stroke: ink }),
    // Sculpted 3/4 oval face
    bonePart(
      `${prefix}_face`,
      "head",
      "M -24,-18 C -25,-42 25,-42 26,-16 C 27,8 18,24 2,26 C -15,25 -24,8 -24,-18 Z",
      linGrad(-20, -34, 20, 24, skinTop, skinBot),
      12.2,
      { stroke: ink }
    ),
    // Soft ear on left
    bonePart(`${prefix}_ear`, "head", "M -24,-8 C -31,-10 -31,4 -23,4 Z", solid(skinBot), 12.1, { stroke: ink }),
    // Rosy cheek blush
    bonePart(`${prefix}_blush_l`, "head", bezierEllipse(-11, 6, 7.5, 4.2), solid(blush), 12.3),
    bonePart(`${prefix}_blush_r`, "head", bezierEllipse(15, 6, 7.0, 4.0), solid(blush), 12.3),
  ];

  if (eyeShadow) {
    layers.push(
      bonePart(`${prefix}_eyeshadow_l`, "head", bezierEllipse(-7, -7, 8.5, 5.2), solid(eyeShadow), 12.35),
      bonePart(`${prefix}_eyeshadow_r`, "head", bezierEllipse(13, -7, 8.0, 5.0), solid(eyeShadow), 12.35)
    );
  }

  // Expressive layered eyes (sclera + iris + pupil + twin catchlights + upper lash)
  const addEye = (tag, cx, cy, rx, ry) => {
    layers.push(
      bonePart(`${prefix}_sclera_${tag}`, "head", bezierEllipse(cx, cy, rx, ry), solid([255, 255, 255, 255]), 12.4),
      bonePart(`${prefix}_iris_${tag}`, "head", bezierEllipse(cx + 1.2, cy + 0.4, rx * 0.62, ry * 0.78), solid(irisColor), 12.45),
      bonePart(`${prefix}_pupil_${tag}`, "head", bezierEllipse(cx + 1.5, cy + 0.5, rx * 0.34, ry * 0.46), solid([22, 18, 28, 255]), 12.5),
      bonePart(`${prefix}_spark1_${tag}`, "head", bezierEllipse(cx - 0.8, cy - 1.6, 1.8, 1.8), solid([255, 255, 255, 245]), 12.55),
      bonePart(`${prefix}_spark2_${tag}`, "head", bezierEllipse(cx + 2.6, cy + 1.8, 1.0, 1.0), solid([255, 255, 255, 220]), 12.55),
      bonePart(
        `${prefix}_lash_${tag}`,
        "head",
        `M ${cx - rx - 1.5},${cy - 0.5} C ${cx - rx * 0.4},${cy - ry - 3.0} ${cx + rx * 0.6},${cy - ry - 2.5} ${cx + rx + 2.2},${cy - 1.2}`,
        null,
        12.6,
        { stroke: { color: [28, 16, 26, 255], width: 2.4, ink: false } }
      )
    );
  };
  addEye("l", -7, -5, 6.4, 5.2);
  addEye("r", 13, -5, 6.0, 5.0);

  // Eyebrows
  const browL = fierceBrows ? "M -15,-17 C -9,-18 -3,-14 0,-12" : "M -15,-14 C -10,-19 -4,-18 0,-15";
  const browR = fierceBrows ? "M 6,-12 C 11,-14 16,-18 21,-17" : "M 6,-15 C 11,-19 16,-18 21,-14";
  layers.push(
    bonePart(`${prefix}_brow_l`, "head", browL, null, 12.65, { stroke: { color: browColor, width: 2.2, ink: false } }),
    bonePart(`${prefix}_brow_r`, "head", browR, null, 12.65, { stroke: { color: browColor, width: 2.2, ink: false } }),
    // Delicate nose
    bonePart(`${prefix}_nose`, "head", "M 3,-1 C 5,3 6,5 2,6", null, 12.5, { stroke: { color: [192, 142, 126, 190], width: 1.5, ink: false } }),
    // Procedural mouth for live Edge-TTS lip-sync
    {
      id: `${prefix}_mouth`,
      bone: "head",
      procedural_mouth: {
        style: "clean_lips",
        color: lipColor,
        inner_color: [112, 26, 44, 255],
        width: 12,
      },
      transform: { position: [3, 14], scale: [1, 1], rotation: 0, opacity: 1, z: 12.7 },
    }
  );
  return layers;
}

/**
 * 1. EVIL QUEEN (Regal Full-Color Royal Violet, Gold Crown, Crimson-Lined Velvet Cloak)
 */
function buildEvilQueenSymbol() {
  const ink = { color: [36, 18, 48, 225], width: 2.0, ink: false };
  const goldGrad = linGrad(-20, -40, 20, 40, [255, 224, 114, 255], [186, 124, 34, 255]);
  const velvetGrad = linGrad(-36, -120, 36, 120, [104, 36, 148, 255], [44, 16, 74, 255]);
  const skinTop = [250, 234, 228, 255];
  const skinBot = [232, 202, 194, 255];

  const layers = [
    // Flowing royal crimson-lined cloak behind body (z=3..4)
    bonePart(
      "q_cloak_outer",
      "cloak",
      "M -22,-8 C -62,48 -84,158 -76,226 L 68,226 C 78,154 58,52 28,-8 Z",
      linGrad(-60, 0, 60, 220, [62, 20, 92, 255], [26, 10, 46, 255]),
      3.0,
      { stroke: ink, deform: { kind: "wave", amp: 8, freq: 1.8, speed: 2.2 } }
    ),
    bonePart(
      "q_cloak_lining",
      "cloak",
      "M -14,2 C -42,56 -56,154 -52,218 L 48,218 C 56,150 40,56 18,2 Z",
      linGrad(0, 0, 0, 218, [168, 26, 58, 255], [96, 12, 34, 255]),
      3.5,
      { deform: { kind: "wave", amp: 6, freq: 1.8, speed: 2.2 } }
    ),
    // Boots / Feet under hem (z=5)
    bonePart("q_leg_l", "leg_l", "M -8,0 L 8,0 L 9,116 L -10,116 Z", solid([38, 16, 56, 255]), 5.0),
    bonePart("q_leg_r", "leg_r", "M -8,0 L 8,0 L 10,116 L -9,116 Z", solid([46, 20, 68, 255]), 5.1),
    // Full-length regal gown skirt with pleated highlight & gold hem (z=6..6.5)
    bonePart(
      "q_skirt",
      "hip",
      "M -24,-8 L 24,-8 C 36,36 52,92 56,126 L -56,126 C -52,92 -36,36 -24,-8 Z",
      velvetGrad,
      6.0,
      { stroke: ink }
    ),
    bonePart(
      "q_skirt_fold",
      "hip",
      "M -6,-4 L 12,-4 C 18,42 26,90 28,124 L -12,124 C -12,88 -8,42 -6,-4 Z",
      linGrad(0, 0, 0, 124, [138, 54, 186, 160], [66, 24, 104, 120]),
      6.2
    ),
    bonePart("q_skirt_trim", "hip", "M -54,114 L 54,114 L 56,126 L -56,126 Z", goldGrad, 6.4),
    // Fitted royal bodice & high dramatic white/gold Medici collar (z=9..9.6)
    bonePart(
      "q_collar",
      "torso",
      "M -34,-84 L -48,-128 L -14,-114 L 0,-96 L 14,-114 L 48,-128 L 34,-84 Z",
      linGrad(0, -128, 0, -84, [246, 240, 252, 255], [186, 168, 208, 255]),
      8.5,
      { stroke: { color: [232, 184, 78, 255], width: 2.4, ink: false } }
    ),
    bonePart(
      "q_bodice",
      "torso",
      "M -26,-92 L 26,-92 L 21,-4 L -21,-4 Z",
      linGrad(-24, -92, 24, 0, [118, 42, 162, 255], [56, 18, 86, 255]),
      9.0,
      { stroke: ink }
    ),
    bonePart(
      "q_bodice_gold_v",
      "torso",
      "M -14,-90 L 0,-12 L 14,-90 L 8,-90 L 0,-34 L -8,-90 Z",
      goldGrad,
      9.3
    ),
    bonePart("q_brooch", "torso", bezierEllipse(0, -78, 7.5, 9.5), radGrad(0, -78, 10, [255, 84, 118, 255], [148, 14, 42, 255]), 9.5, {
      stroke: { color: [255, 224, 118, 255], width: 2.0, ink: false },
    }),
    bonePart("q_belt", "torso", "M -23,-14 L 23,-14 L 24,-2 L -24,-2 Z", goldGrad, 9.6),

    // LEFT ARM (z=11 — clearly visible above skirt & torso!)
    bonePart("q_arm_l", "arm_l", "M -9,-4 C -14,16 -12,36 -8,50 L 8,50 C 11,34 11,14 8,-4 Z", velvetGrad, 11.0, { stroke: ink }),
    bonePart("q_forearm_l", "forearm_l", "M -7,-2 L 7,-2 L 5,42 L -5,42 Z", linGrad(0, 0, 0, 42, [82, 28, 118, 255], [48, 16, 72, 255]), 11.2, { stroke: ink }),
    bonePart("q_cuff_l", "forearm_l", "M -7,34 L 7,34 L 7,42 L -7,42 Z", goldGrad, 11.3),
    bonePart("q_hand_l", "forearm_l", "M -5,42 C -9,50 -4,60 2,58 C 8,56 9,48 5,42 Z", solid(skinTop), 11.4, { stroke: ink }),

    // HEAD: Dark silk wimple/hair + Sculpted Face + Tall 5-Point Golden Crown (z=12..13.5)
    bonePart(
      "q_hood",
      "head",
      "M -30,-16 C -32,-48 32,-48 32,-14 C 32,8 22,22 14,24 L 22,-8 C 20,-30 -20,-30 -22,-8 L -14,24 C -24,20 -30,6 -30,-16 Z",
      linGrad(0, -48, 0, 24, [42, 20, 62, 255], [22, 10, 36, 255]),
      12.8,
      { stroke: ink }
    ),
    ...buildIllustratedFace({
      prefix: "q",
      skinTop,
      skinBot,
      blush: [212, 116, 144, 72],
      irisColor: [44, 152, 128, 255],
      lipColor: [188, 24, 58, 255],
      browColor: [32, 16, 42, 255],
      fierceBrows: true,
      eyeShadow: [122, 68, 162, 95],
    }),
    bonePart(
      "q_crown",
      "head",
      "M -26,-36 L -30,-70 L -14,-50 L 0,-78 L 14,-50 L 30,-70 L 26,-36 Z",
      goldGrad,
      13.3,
      { stroke: { color: [132, 78, 18, 230], width: 1.8, ink: false } }
    ),
    bonePart("q_crown_gem", "head", bezierEllipse(0, -48, 4.5, 6.2), solid([238, 42, 82, 255]), 13.4),

    // RIGHT ARM (z=14 — foreground acting arm)
    bonePart("q_arm_r", "arm_r", "M -9,-4 C -11,14 -11,34 -8,50 L 8,50 C 12,36 14,16 9,-4 Z", velvetGrad, 14.0, { stroke: ink }),
    bonePart("q_forearm_r", "forearm_r", "M -7,-2 L 7,-2 L 5,42 L -5,42 Z", linGrad(0, 0, 0, 42, [96, 34, 136, 255], [52, 18, 78, 255]), 14.2, { stroke: ink }),
    bonePart("q_cuff_r", "forearm_r", "M -7,34 L 7,34 L 7,42 L -7,42 Z", goldGrad, 14.3),
    bonePart("q_hand_r", "forearm_r", "M -5,42 C -8,48 -6,58 1,58 C 8,58 10,48 5,42 Z", solid(skinTop), 14.4, { stroke: ink }),
  ];

  const { skeleton, worldPos } = buildStandardSkeleton(-276, -228, -128);
  return {
    id: "queen_illustrated",
    duration: 4,
    auto_lip_sync: true,
    lip_sync_speaker: "queen",
    skeleton,
    default_rig_params: { auto_blink: 0, look_x: 0, look_y: 0 },
    layers: finalizeCharacterLayers(layers, worldPos),
  };
}

/**
 * 2. SNOW WHITE (Bright Full-Color Royal Blue Bodice, Golden Buttercup Skirt, Ruby Hair Bow)
 */
function buildSnowWhiteSymbol() {
  const ink = { color: [52, 32, 48, 210], width: 1.9, ink: false };
  const blueGrad = linGrad(-24, -88, 24, 0, [48, 96, 198, 255], [26, 56, 134, 255]);
  const yellowGrad = linGrad(-46, 0, 46, 124, [255, 224, 96, 255], [234, 168, 42, 255]);
  const rubyGrad = linGrad(0, -18, 0, 18, [238, 52, 76, 255], [166, 20, 44, 255]);
  const skinTop = [255, 240, 228, 255];
  const skinBot = [244, 208, 188, 255];

  const layers = [
    // Flowing ebony hair back (z=2)
    bonePart(
      "sw_hair_back",
      "hair_flow",
      "M -28,-12 C -42,8 -42,40 -26,48 C -10,54 24,54 34,42 C 42,26 38,4 28,-12 Z",
      linGrad(0, -12, 0, 52, [34, 28, 48, 255], [18, 14, 28, 255]),
      2.0,
      { stroke: ink, deform: { kind: "wave", amp: 4, freq: 2.0, speed: 2.0 } }
    ),
    // Soft ruby travel capelet (z=4)
    bonePart(
      "sw_cape",
      "cloak",
      "M -20,-6 C -48,24 -54,84 -46,128 L 44,128 C 52,84 46,24 22,-6 Z",
      linGrad(0, 0, 0, 128, [218, 42, 68, 255], [142, 18, 38, 255]),
      4.0,
      { stroke: ink, deform: { kind: "wave", amp: 6, freq: 1.8, speed: 2.2 } }
    ),
    // Legs & dainty slippers (z=5)
    bonePart("sw_leg_l", "leg_l", "M -6,0 L 6,0 L 6,112 L -7,112 Z", solid([250, 240, 234, 255]), 5.0),
    bonePart("sw_leg_r", "leg_r", "M -6,0 L 6,0 L 7,112 L -6,112 Z", solid([246, 232, 224, 255]), 5.1),
    bonePart("sw_shoe_l", "leg_l", "M -9,108 L 10,108 C 14,114 10,120 -9,120 Z", solid([204, 38, 62, 255]), 5.2),
    bonePart("sw_shoe_r", "leg_r", "M -9,108 L 11,108 C 15,114 11,120 -9,120 Z", solid([204, 38, 62, 255]), 5.3),
    // Full-color golden buttercup skirt with warm highlight fold (z=6..6.4)
    bonePart(
      "sw_skirt",
      "hip",
      "M -22,-8 L 22,-8 C 44,28 60,86 64,118 L -64,118 C -60,86 -44,28 -22,-8 Z",
      yellowGrad,
      6.0,
      { stroke: ink }
    ),
    bonePart(
      "sw_skirt_hi",
      "hip",
      "M -8,-4 L 12,-4 C 24,38 30,82 32,116 L -14,116 C -14,82 -10,38 -8,-4 Z",
      linGrad(0, 0, 0, 116, [255, 246, 168, 175], [248, 206, 78, 95]),
      6.2
    ),
    // White scalloped collar & royal blue bodice (z=8.8..9.5)
    bonePart("sw_collar", "torso", "M -26,-84 L -36,-106 L -12,-96 L 0,-84 L 12,-96 L 36,-106 L 26,-84 Z", solid([255, 252, 246, 255]), 8.8, { stroke: ink }),
    bonePart("sw_bodice", "torso", "M -23,-88 L 23,-88 L 19,-4 L -19,-4 Z", blueGrad, 9.0, { stroke: ink }),
    bonePart("sw_bodice_lace", "torso", "M -9,-84 L 9,-84 L 6,-12 L -6,-12 Z", linGrad(0, -84, 0, -12, [78, 134, 232, 255], [38, 76, 168, 255]), 9.2),
    bonePart("sw_sash", "torso", "M -21,-12 L 21,-12 L 22,-2 L -22,-2 Z", rubyGrad, 9.4),

    // LEFT ARM (z=11 — puffed blue/red sleeve + warm forearm)
    bonePart("sw_puff_l", "arm_l", bezierEllipse(0, 8, 14, 15), blueGrad, 11.0, { stroke: ink }),
    bonePart("sw_puff_stripe_l", "arm_l", bezierEllipse(0, 8, 5, 11), rubyGrad, 11.1),
    bonePart("sw_arm_l", "arm_l", "M -6,16 L 6,16 L 5,48 L -5,48 Z", solid(skinBot), 11.05, { stroke: ink }),
    bonePart("sw_forearm_l", "forearm_l", "M -5,-2 L 5,-2 L 4,38 L -4,38 Z", solid(skinTop), 11.2, { stroke: ink }),
    bonePart("sw_hand_l", "forearm_l", bezierEllipse(0, 42, 6, 7), solid(skinTop), 11.3, { stroke: ink }),

    // HEAD: Face + Ebony Bob Fringe + Glossy Hair Ribbon + Ruby Bow (z=12..13.5)
    ...buildIllustratedFace({
      prefix: "sw",
      skinTop,
      skinBot,
      blush: [248, 138, 152, 110],
      irisColor: [78, 56, 44, 255],
      lipColor: [228, 54, 78, 255],
      browColor: [34, 24, 36, 255],
      fierceBrows: false,
    }),
    bonePart(
      "sw_hair_front",
      "head",
      "M -28,-16 C -30,-46 30,-46 30,-14 C 24,-26 12,-30 0,-26 C -10,-28 -22,-22 -28,-16 Z",
      linGrad(0, -46, 0, -12, [40, 34, 58, 255], [20, 16, 32, 255]),
      12.9,
      { stroke: ink }
    ),
    bonePart("sw_hair_gloss", "head", "M -14,-34 C -4,-39 10,-39 18,-32 C 10,-34 -4,-34 -14,-34 Z", solid([122, 116, 168, 150]), 13.0),
    // Iconic ruby ribbon & bow
    bonePart("sw_ribbon", "head", "M -24,-28 C -10,-42 12,-42 24,-28 L 22,-23 C 10,-35 -10,-35 -22,-23 Z", rubyGrad, 13.1),
    bonePart("sw_bow_l", "head", "M 2,-38 C -8,-52 -20,-44 -14,-34 C -8,-30 -2,-34 2,-38 Z", rubyGrad, 13.2, { stroke: ink }),
    bonePart("sw_bow_r", "head", "M 2,-38 C 12,-52 24,-44 18,-34 C 12,-30 6,-34 2,-38 Z", rubyGrad, 13.2, { stroke: ink }),
    bonePart("sw_bow_knot", "head", bezierEllipse(2, -37, 4.2, 4.2), solid([255, 86, 108, 255]), 13.3),

    // RIGHT ARM (z=14 — foreground puffed sleeve + forearm)
    bonePart("sw_puff_r", "arm_r", bezierEllipse(0, 8, 14, 15), blueGrad, 14.0, { stroke: ink }),
    bonePart("sw_puff_stripe_r", "arm_r", bezierEllipse(0, 8, 5, 11), rubyGrad, 14.1),
    bonePart("sw_arm_r", "arm_r", "M -6,16 L 6,16 L 5,48 L -5,48 Z", solid(skinTop), 14.05, { stroke: ink }),
    bonePart("sw_forearm_r", "forearm_r", "M -5,-2 L 5,-2 L 4,38 L -4,38 Z", solid(skinTop), 14.2, { stroke: ink }),
    bonePart("sw_hand_r", "forearm_r", bezierEllipse(0, 42, 6, 7), solid(skinTop), 14.3, { stroke: ink }),
  ];

  const { skeleton, worldPos } = buildStandardSkeleton(-258, -214, -120);
  return {
    id: "sw_illustrated",
    duration: 4,
    auto_lip_sync: true,
    lip_sync_speaker: "snow_white",
    skeleton,
    default_rig_params: { auto_blink: 0, look_x: 0, look_y: 0 },
    layers: finalizeCharacterLayers(layers, worldPos),
  };
}

/**
 * 3. MAGIC MIRROR SPIRIT (Luminous Emerald-Turquoise Ethereal Oracle inside the Mirror)
 */
function buildMirrorSpiritSymbol() {
  const glowGrad = radGrad(0, -18, 42, [196, 255, 244, 245], [34, 168, 162, 220]);
  const wispGrad = linGrad(0, -100, 0, 110, [118, 255, 232, 210], [22, 92, 112, 0]);
  const ink = { color: [18, 84, 92, 190], width: 1.6, ink: false };

  const layers = [
    // Luminous mystic aura behind spirit
    bonePart("ms_aura", "torso", bezierEllipse(0, -56, 72, 96), radGrad(0, -56, 96, [122, 255, 232, 115], [32, 186, 174, 0]), 2.0),
    // Ethereal swirling mist robe (no solid legs — floating spirit)
    bonePart(
      "ms_mist_robe",
      "torso",
      "M -36,-88 C -56,-20 -46,54 -14,116 C 14,76 48,22 38,-88 Z",
      wispGrad,
      6.0,
      { deform: { kind: "wave", amp: 9, freq: 2.2, speed: 2.8 } }
    ),
    // Spectral arms (both visible, gliding upward)
    bonePart("ms_arm_l", "arm_l", "M -8,-4 C -14,18 -10,42 -4,52 L 6,48 C 10,28 10,8 6,-4 Z", linGrad(0, 0, 0, 52, [148, 255, 238, 210], [52, 196, 184, 140]), 11.0),
    bonePart("ms_forearm_l", "forearm_l", "M -5,-2 L 5,-2 L 3,42 L -3,42 Z", solid([178, 255, 244, 190]), 11.2),
    bonePart("ms_arm_r", "arm_r", "M -6,-4 C -10,8 -10,28 -6,48 L 4,52 C 10,42 14,18 8,-4 Z", linGrad(0, 0, 0, 52, [148, 255, 238, 210], [52, 196, 184, 140]), 14.0),
    bonePart("ms_forearm_r", "forearm_r", "M -5,-2 L 5,-2 L 3,42 L -3,42 Z", solid([178, 255, 244, 190]), 14.2),
    // Sculpted luminous mask-like oracle face
    bonePart(
      "ms_face",
      "head",
      "M -26,-24 C -28,-50 28,-50 28,-22 C 28,8 16,28 0,32 C -16,28 -26,8 -26,-24 Z",
      glowGrad,
      12.2,
      { stroke: ink }
    ),
    // Luminous glowing eyes
    bonePart("ms_eye_l", "head", bezierEllipse(-10, -8, 7.2, 4.4), solid([255, 255, 255, 250]), 12.5),
    bonePart("ms_eye_r", "head", bezierEllipse(10, -8, 7.2, 4.4), solid([255, 255, 255, 250]), 12.5),
    bonePart("ms_iris_l", "head", bezierEllipse(-10, -8, 3.2, 3.2), solid([28, 178, 166, 255]), 12.55),
    bonePart("ms_iris_r", "head", bezierEllipse(10, -8, 3.2, 3.2), solid([28, 178, 166, 255]), 12.55),
    // Mystic golden crescent brow-sigil
    bonePart("ms_sigil", "head", "M 0,-36 L 6,-26 L 0,-18 L -6,-26 Z", solid([255, 232, 134, 240]), 12.6),
    // Procedural mouth for live Mirror voice lip-sync
    {
      id: "ms_mouth",
      bone: "head",
      procedural_mouth: {
        style: "clean_lips",
        color: [32, 142, 138, 235],
        inner_color: [12, 58, 66, 255],
        width: 14,
      },
      transform: { position: [0, 14], scale: [1, 1], rotation: 0, opacity: 1, z: 12.7 },
    },
  ];

  const { skeleton, worldPos } = buildStandardSkeleton(-260, -216, -120);
  return {
    id: "mirror_spirit_illustrated",
    duration: 4,
    auto_lip_sync: true,
    lip_sync_speaker: "mirror",
    skeleton,
    default_rig_params: { auto_blink: 0, look_x: 0, look_y: 0 },
    layers: finalizeCharacterLayers(layers, worldPos),
  };
}

/**
 * 4. HUNTSMAN (Forest Green Tunic, Leather Belt, Pelvis Bridge, Warm Travel Cloak)
 */
function buildHuntsmanSymbol() {
  const ink = { color: [38, 28, 24, 215], width: 1.9, ink: false };
  const tunicGrad = linGrad(-24, -88, 24, 18, [56, 114, 72, 255], [32, 68, 44, 255]);
  const leatherGrad = linGrad(0, -14, 0, 14, [138, 86, 48, 255], [84, 48, 24, 255]);
  const skinTop = [242, 206, 182, 255];
  const skinBot = [218, 174, 148, 255];

  const layers = [
    bonePart("h_cloak", "cloak", "M -22,-8 C -52,36 -56,126 -48,186 L 44,186 C 52,124 46,36 22,-8 Z", linGrad(0, 0, 0, 186, [92, 62, 42, 255], [52, 34, 22, 255]), 3.5, { stroke: ink }),
    bonePart("h_leg_l", "leg_l", "M -10,0 L 10,0 L 9,118 L -10,118 Z", solid([64, 52, 46, 255]), 5.0, { stroke: ink }),
    bonePart("h_leg_r", "leg_r", "M -10,0 L 10,0 L 10,118 L -9,118 Z", solid([74, 60, 52, 255]), 5.1, { stroke: ink }),
    bonePart("h_boot_l", "leg_l", "M -11,78 L 12,78 L 15,120 L -11,120 Z", leatherGrad, 5.2, { stroke: ink }),
    bonePart("h_boot_r", "leg_r", "M -11,78 L 12,78 L 15,120 L -11,120 Z", leatherGrad, 5.3, { stroke: ink }),
    // Pelvis tunic skirt bridging torso to legs cleanly (zero gap!)
    bonePart("h_pelvis_tunic", "hip", "M -26,-26 L 26,-26 L 34,34 L -34,34 Z", tunicGrad, 6.0, { stroke: ink }),
    bonePart("h_torso", "torso", "M -28,-92 L 28,-92 L 24,-2 L -24,-2 Z", tunicGrad, 9.0, { stroke: ink }),
    bonePart("h_belt", "torso", "M -26,-16 L 26,-16 L 26,-2 L -26,-2 Z", leatherGrad, 9.3),
    bonePart("h_buckle", "torso", "M -7,-15 L 7,-15 L 7,-3 L -7,-3 Z", solid([232, 188, 86, 255]), 9.4),
    bonePart("h_arm_l", "arm_l", "M -9,-4 L 9,-4 L 8,48 L -8,48 Z", tunicGrad, 11.0, { stroke: ink }),
    bonePart("h_forearm_l", "forearm_l", "M -7,-2 L 7,-2 L 6,42 L -6,42 Z", leatherGrad, 11.2, { stroke: ink }),
    bonePart("h_hand_l", "forearm_l", bezierEllipse(0, 46, 6.5, 7), solid(skinBot), 11.3, { stroke: ink }),
    ...buildIllustratedFace({
      prefix: "h",
      skinTop,
      skinBot,
      blush: [212, 134, 122, 65],
      irisColor: [74, 96, 62, 255],
      lipColor: [168, 92, 84, 255],
      browColor: [64, 42, 28, 255],
      fierceBrows: false,
    }),
    bonePart("h_hair", "head", "M -26,-16 C -28,-46 28,-46 28,-16 C 18,-28 -16,-28 -26,-16 Z", solid([76, 48, 32, 255]), 12.9, { stroke: ink }),
    bonePart("h_arm_r", "arm_r", "M -9,-4 L 9,-4 L 8,48 L -8,48 Z", tunicGrad, 14.0, { stroke: ink }),
    bonePart("h_forearm_r", "forearm_r", "M -7,-2 L 7,-2 L 6,42 L -6,42 Z", leatherGrad, 14.2, { stroke: ink }),
    bonePart("h_hand_r", "forearm_r", bezierEllipse(0, 46, 6.5, 7), solid(skinTop), 14.3, { stroke: ink }),
  ];

  const { skeleton, worldPos } = buildStandardSkeleton(-274, -226, -128);
  return {
    id: "huntsman_illustrated",
    duration: 4,
    auto_lip_sync: true,
    lip_sync_speaker: "huntsman",
    skeleton,
    default_rig_params: { auto_blink: 0, look_x: 0, look_y: 0 },
    layers: finalizeCharacterLayers(layers, worldPos),
  };
}

export function getAllCastSymbols() {
  return [
    buildEvilQueenSymbol(),
    buildSnowWhiteSymbol(),
    buildMirrorSpiritSymbol(),
    buildHuntsmanSymbol(),
  ];
}

/**
 * Rich 12-bone theatrical acting animations (BOTH arms always animated, degrees format for VectorFilm v0.4.0!)
 */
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
      duration: 1.1,
      loop: true,
      bones: {
        hip:       { y:   [[0, 0], [0.28, -9], [0.55, 1], [0.83, -9], [1.1, 0]] },
        torso:     { rot: [[0, 4], [0.55, 7], [1.1, 4]] },
        head:      { rot: [[0, -2], [0.55, -5], [1.1, -2]] },
        cloak:     { rot: [[0, 12], [0.55, 22], [1.1, 12]] },
        hair_flow: { rot: [[0, 10], [0.55, 18], [1.1, 10]] },
        leg_l:     { rot: [[0, -24], [0.55, 24], [1.1, -24]] },
        leg_r:     { rot: [[0, 24], [0.55, -24], [1.1, 24]] },
        arm_l:     { rot: [[0, 32], [0.55, -26], [1.1, 32]] },
        forearm_l: { rot: [[0, -28], [0.55, -46], [1.1, -28]] },
        arm_r:     { rot: [[0, -30], [0.55, 28], [1.1, -30]] },
        forearm_r: { rot: [[0, -44], [0.55, -24], [1.1, -44]] },
      },
    },

    queen_interrogate: {
      duration: 2.4,
      loop: true,
      bones: {
        hip:       { y:   [[0, 0], [1.0, -3], [2.4, 0]] },
        torso:     { rot: [[0, 2], [1.0, 9, "ease_out"], [2.4, 2]] },
        head:      { rot: [[0, -4], [1.0, 4], [2.4, -4]] },
        cloak:     { rot: [[0, 4], [1.0, 12], [2.4, 4]] },
        // Left arm lifts dramatically to collar/chest
        arm_l:     { rot: [[0, 26], [1.0, 56, "back_out"], [1.8, 46], [2.4, 26]] },
        forearm_l: { rot: [[0, -42], [1.0, -76, "ease_out"], [1.8, -64], [2.4, -42]] },
        // Right arm extends imperiously toward the Magic Mirror
        arm_r:     { rot: [[0, -42], [1.0, -86, "back_out"], [1.8, -78], [2.4, -42]] },
        forearm_r: { rot: [[0, -22], [1.0, -10, "ease_out"], [1.8, -14], [2.4, -22]] },
      },
    },

    queen_fury: {
      duration: 1.6,
      loop: true,
      bones: {
        hip:       { y:   [[0, 0], [0.4, -6], [1.1, 1], [1.6, 0]] },
        torso:     { rot: [[0, -5], [0.4, 14, "back_out"], [1.1, 9], [1.6, -5]] },
        head:      { rot: [[0, -6], [0.4, 8, "ease_out"], [1.6, -6]] },
        cloak:     { rot: [[0, 10], [0.4, 28, "ease_out"], [1.6, 10]] },
        // BOTH arms thrust upward & outward in dramatic wrath!
        arm_l:     { rot: [[0, 38], [0.4, 88, "back_out"], [1.1, 72], [1.6, 38]] },
        forearm_l: { rot: [[0, -32], [0.4, -56, "ease_out"], [1.6, -32]] },
        arm_r:     { rot: [[0, -46], [0.4, -108, "back_out"], [1.1, -92], [1.6, -46]] },
        forearm_r: { rot: [[0, -30], [0.4, -14, "ease_out"], [1.6, -30]] },
      },
    },

    mirror_oracle: {
      duration: 2.8,
      loop: true,
      bones: {
        hip:       { y:   [[0, 0], [1.4, -14], [2.8, 0]] },
        torso:     { rot: [[0, -2], [1.4, 2], [2.8, -2]] },
        head:      { rot: [[0, -3], [1.4, 3], [2.8, -3]] },
        arm_l:     { rot: [[0, 38], [1.4, 66], [2.8, 38]] },
        forearm_l: { rot: [[0, -28], [1.4, -14], [2.8, -28]] },
        arm_r:     { rot: [[0, -38], [1.4, -66], [2.8, -38]] },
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
        arm_l:     { rot: [[0, 28], [1.5, 56], [3.0, 28]] },
        forearm_l: { rot: [[0, -38], [1.5, -58], [3.0, -38]] },
        arm_r:     { rot: [[0, -30], [1.5, -62], [3.0, -30]] },
        forearm_r: { rot: [[0, -26], [1.5, -48], [3.0, -26]] },
      },
    },

    recoil_shock: {
      duration: 2.0,
      loop: false,
      bones: {
        hip:       { y:   [[0, 0], [0.35, -7], [2.0, -2]] },
        torso:     { rot: [[0, 4], [0.35, -12, "back_out"], [2.0, -5]] },
        head:      { rot: [[0, 0], [0.35, -12, "ease_out"], [2.0, -6]] },
        cloak:     { rot: [[0, 4], [0.35, -14], [2.0, -6]] },
        arm_l:     { rot: [[0, 16], [0.35, 62, "back_out"], [2.0, 44]] },
        forearm_l: { rot: [[0, -22], [0.35, -72, "ease_out"], [2.0, -54]] },
        arm_r:     { rot: [[0, -18], [0.35, -68, "back_out"], [2.0, -48]] },
        forearm_r: { rot: [[0, -24], [0.35, -68, "ease_out"], [2.0, -48]] },
      },
    },
  };
}
