/**
 * VF-Studio v5.0 — Storybook Feature-Film Modular Vector Cast (`studio/assets/rig-v7/storybook-cast.mjs`)
 *
 * Inspired by Cartoon Saloon (*Song of the Sea*, *Wolfwalkers*), *Gris*, and Eyvind Earle (*Sleeping Beauty*):
 *  - True 5.5–6 head feature-animation proportions (NO giant circle heads or clip-art bug eyes!)
 *  - Sculpted 3/4 oval jawlines, almond eyes with upper lash arches, gradient irises & catchlights,
 *    delicate nose-bridge highlights, and Cupid's-bow lips
 *  - Multi-tier layered hair locks with specular ribbons, cinched waists, pleated couture drapery,
 *    cel shadow planes, and luminous rim lighting
 *  - Full 12-bone parent-local articulated skeleton (100% Gate 3B Rig Integrity compliant!)
 *  - 6 Expression Slots + Live2D 2.5D `head_yaw`/`head_pitch` + Live Edge-TTS `procedural_mouth`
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
 * Parent-local 12-bone feature-proportion skeleton (100% Gate 3B compliant)
 */
function buildStorybookSkeleton({
  headY = -246,
  shoulderY = -194,
  hipY = -114,
  armSpanX = 24,
  forearmYOff = 44,
  legSpanX = 12,
} = {}) {
  const worldPos = {
    root:      [0, 0],
    hip:       [0, hipY],
    leg_l:     [-legSpanX, hipY + 4],
    leg_r:     [legSpanX, hipY + 4],
    torso:     [0, hipY - 12],
    cloak:     [0, shoulderY + 2],
    head:      [0, headY],
    hair_flow: [0, headY - 4],
    arm_l:     [-armSpanX, shoulderY],
    forearm_l: [-(armSpanX + 6), shoulderY + forearmYOff],
    arm_r:     [armSpanX, shoulderY],
    forearm_r: [armSpanX + 6, shoulderY + forearmYOff],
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
      b("hip", "root", 22),
      b("leg_l", "hip", Math.abs(hipY) - 6),
      b("leg_r", "hip", Math.abs(hipY) - 6),
      b("torso", "hip", Math.abs(shoulderY - hipY)),
      b("cloak", "torso", Math.abs(shoulderY) - 10),
      b("head", "torso", 50),
      b("hair_flow", "head", 64),
      b("arm_l", "torso", forearmYOff),
      b("forearm_l", "arm_l", 40),
      b("arm_r", "torso", forearmYOff),
      b("forearm_r", "arm_r", 40),
    ],
  };
  return { skeleton, worldPos };
}

function part(worldPos, id, bone, d, fill, z, opts = {}) {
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
 * Refined 3/4 Storybook Feature-Film Face:
 *  - Sculpted tapered jawline + neck with chin cast shadow
 *  - Almond eyes with dark tapered upper lash arches, gradient jewel irises & twin catchlights
 *  - Subtle nose bridge, warm cheek tint, rim light, 6 sculpted Expression Slots & live Lip-Sync
 */
function buildStorybookFace(worldPos, {
  prefix,
  skinTop = [255, 240, 228, 255],
  skinBot = [234, 194, 174, 255],
  shadowCol = [184, 134, 126, 95],
  blush = [242, 126, 144, 88],
  irisOuter = [32, 26, 52, 255],
  irisInner = [76, 58, 118, 255],
  lashColor = [26, 18, 36, 255],
  lipColor = [214, 54, 82, 255],
  browColor = [34, 24, 44, 255],
  jawStyle = "graceful", // "graceful" | "regal" | "strong" | "jolly"
}) {
  const P = (id, d, fill, z, opts = {}) => part(worldPos, `${prefix}_${id}`, "head", d, fill, z, opts);
  const headWp = worldPos.head;

  const jawPath =
    jawStyle === "regal"
      ? "M -18,-22 C -21,-6 -19,10 -10,20 C -2,27 8,28 15,21 C 22,12 24,-4 21,-20 C 16,-31 -12,-31 -18,-22 Z"
      : jawStyle === "strong"
      ? "M -20,-22 C -22,-4 -20,14 -12,23 C -2,28 11,28 19,21 C 24,13 24,-5 22,-21 C 16,-31 -14,-31 -20,-22 Z"
      : jawStyle === "jolly"
      ? "M -22,-18 C -25,-2 -23,14 -13,24 C -2,30 12,30 21,23 C 26,14 26,-4 23,-18 C 17,-30 -15,-30 -22,-18 Z"
      : "M -19,-21 C -21,-4 -19,12 -10,21 C -2,27 9,27 16,20 C 22,12 24,-4 21,-19 C 16,-30 -13,-30 -19,-21 Z";

  const L = [
    // Slender sculpted neck + collarbone transition + chin cast shadow
    P("neck", "M -8,18 L 9,18 L 12,56 L -11,56 Z", linGrad(-8, 18, 10, 56, skinBot, skinTop), 11.75),
    P("neck_sh", "M -9,18 C -4,29 6,30 10,21 L 10,33 C 3,38 -5,36 -9,29 Z", solid(shadowCol), 11.82),
    // Subtle left ear behind hair
    P("ear", ellipse(-19, 2, 4.5, 7.5), solid(skinBot), 11.95, { rig_bind: rb(1, 1) }),
    // Sculpted 3/4 face plane + shadow cheek + warm rim light
    P("face", jawPath, linGrad(-18, -26, 20, 26, skinTop, skinBot), 12.15, { rig_bind: rb(3, 2) }),
    P("face_sh", "M -18,-18 C -21,-2 -18,13 -9,21 C -4,25 2,26 7,25 C -5,21 -12,10 -12,-6 C -12,-14 -14,-18 -18,-18 Z", solid(shadowCol), 12.19, { rig_bind: rb(2.5, 2) }),
    P("face_rim", "M 16,-22 C 23,-12 24,6 17,19 C 20,6 20,-10 16,-22 Z", solid([255, 250, 234, 155]), 12.22, { rig_bind: rb(3.5, 2) }),
    // Soft editorial blush
    P("blush_l", ellipse(-8, 8, 6.5, 3.6), solid(blush), 12.26, { rig_bind: rb(5.5, 3) }),
    P("blush_r", ellipse(16, 8, 5.8, 3.4), solid(blush), 12.26, { rig_bind: rb(6.5, 3) }),
    // Almond-shaped sclera (3/4 perspective: right eye slightly narrower)
    P("eye_l", "M -11,-3 C -8,-9 0,-9 3,-3 C 0,2 -8,2 -11,-3 Z", solid([252, 250, 255, 255]), 12.35, { rig_bind: rb(6, 3) }),
    P("eye_r", "M 9,-3 C 11,-9 18,-9 20,-3 C 18,2 11,2 9,-3 Z", solid([252, 250, 255, 255]), 12.35, { rig_bind: rb(6.6, 3) }),
    // Layered jewel irises + pupils + twin catchlights
    P("iris_l", ellipse(-3.2, -3.2, 4.1, 4.6), linGrad(-3.2, -8, -3.2, 2, irisOuter, irisInner), 12.42, { rig_bind: rb(7.5, 3.5) }),
    P("iris_r", ellipse(15.2, -3.2, 3.7, 4.5), linGrad(15.2, -8, 15.2, 2, irisOuter, irisInner), 12.42, { rig_bind: rb(8.0, 3.5) }),
    P("pupil_l", ellipse(-2.8, -3.2, 2.0, 2.2), solid([16, 12, 26, 255]), 12.46, { rig_bind: rb(7.8, 3.6) }),
    P("pupil_r", ellipse(15.6, -3.2, 1.8, 2.1), solid([16, 12, 26, 255]), 12.46, { rig_bind: rb(8.3, 3.6) }),
    P("sp_l", ellipse(-4.6, -5.0, 1.5, 1.5), solid([255, 255, 255, 245]), 12.50, { rig_bind: rb(7.8, 3.6) }),
    P("sp_r", ellipse(13.9, -5.0, 1.4, 1.4), solid([255, 255, 255, 245]), 12.50, { rig_bind: rb(8.3, 3.6) }),
    // Tapered upper lash arches (gives instant feature-film polish!)
    P("lash_l", "M -13,-4 C -9,-10 0,-10 4,-4 C 0,-7 -8,-7 -13,-4 Z", solid(lashColor), 12.54, { rig_bind: rb(6.2, 3.1) }),
    P("lash_r", "M 8,-4 C 11,-10 18,-10 22,-4 C 18,-7 11,-7 8,-4 Z", solid(lashColor), 12.54, { rig_bind: rb(6.8, 3.1) }),
    // Delicate nose bridge shadow & tip highlight
    P("nose", "M 5,-2 L 8,5 L 4,7", null, 12.56, { rig_bind: rb(7.8, 3.2), stroke: { color: [168, 122, 114, 140], width: 1.6, ink: false } }),
  ];

  // 6 Sculpted Expression Slots (elegant storybook brows & lips — no crude giant O-mouth!)
  const exprs = {
    neutral: { bl: "M -11,-12 C -6,-15 0,-15 4,-12", br: "M 9,-12 C 13,-15 18,-15 21,-12", lip: "M 0,14 C 4,16 9,16 12,14", lipFill: null },
    proud:   { bl: "M -12,-14 C -6,-18 0,-14 4,-10", br: "M 9,-10 C 13,-14 18,-18 22,-14", lip: "M -1,14 C 3,12 8,13 13,11 C 9,16 3,16 -1,14 Z", lipFill: solid(lipColor) },
    furious: { bl: "M -12,-16 L 5,-9", br: "M 8,-9 L 22,-16", lip: "M -1,16 C 4,11 9,11 13,16 C 9,14 4,14 -1,16 Z", lipFill: solid([134, 18, 44, 255]) },
    shocked: { bl: "M -11,-17 C -6,-21 0,-21 4,-16", br: "M 9,-16 C 13,-21 18,-21 21,-17", lip: ellipse(6, 15, 3.6, 4.4), lipFill: solid([132, 34, 56, 255]) },
    gentle:  { bl: "M -11,-12 C -6,-16 0,-16 4,-13", br: "M 9,-13 C 13,-16 18,-16 21,-12", lip: "M -1,13 C 3,18 9,18 13,13 C 9,15 3,15 -1,13 Z", lipFill: solid(lipColor) },
    sorrow:  { bl: "M -11,-10 C -6,-12 0,-16 4,-17", br: "M 9,-17 C 13,-16 18,-12 21,-10", lip: "M 0,16 C 4,13 9,13 12,16", lipFill: null },
  };
  for (const [name, e] of Object.entries(exprs)) {
    L.push(
      P(`bl_${name}`, e.bl, null, 12.64, { slot: "expression", slot_variant: name, rig_bind: rb(6.4, 3.2), stroke: { color: browColor, width: name === "furious" ? 2.8 : 2.1, ink: false } }),
      P(`br_${name}`, e.br, null, 12.64, { slot: "expression", slot_variant: name, rig_bind: rb(6.8, 3.2), stroke: { color: browColor, width: name === "furious" ? 2.8 : 2.1, ink: false } }),
      P(`lip_${name}`, e.lip, e.lipFill, 12.68, { slot: "expression", slot_variant: name, rig_bind: rb(7.0, 3.5), stroke: { color: lipColor, width: 2.0, ink: false } })
    );
  }

  L.push({
    id: `${prefix}_mouth`,
    bone_bind: "head",
    rig_bind: rb(7.0, 3.5),
    procedural_mouth: {
      x: headWp[0] + 6,
      y: headWp[1] + 15,
      width: 12,
      lip_color: lipColor,
      inner_color: [108, 22, 46, 255],
      tongue_color: [232, 110, 132, 255],
      stroke_width: 1.9,
    },
    cel_shade: false,
    transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 12.76 },
  });
  return L;
}

/**
 * Slender Tapered Storybook Arms (sculpted sleeves + forearms + graceful tapered hands)
 */
function buildStorybookArms(worldPos, {
  prefix,
  sleeveFill,
  forearmFill,
  cuffFill = null,
  handFill,
  puffFill = null,
  puffStripe = null,
}) {
  const P = (id, bone, d, fill, z) => part(worldPos, `${prefix}_${id}`, bone, d, fill, z);
  const L = [];
  if (puffFill) {
    L.push(P("puff_l", "arm_l", "M -14,-6 C -18,8 -14,22 -4,24 C 6,24 10,12 6,-6 C 2,-12 -10,-12 -14,-6 Z", puffFill, 11.08));
    if (puffStripe) L.push(P("pstr_l", "arm_l", "M -7,-4 C -9,6 -8,14 -4,19 C 0,14 1,6 -1,-4 Z", puffStripe, 11.14));
  }
  L.push(
    P("arm_l", "arm_l", "M -7,-4 C -11,14 -12,30 -9,46 L 1,46 C 5,30 6,14 5,-4 Z", sleeveFill, 11.0),
    P("fa_l", "forearm_l", "M -5,-4 L 5,-4 C 7,12 9,26 8,40 L 0,40 C -3,26 -6,12 -5,-4 Z", forearmFill, 11.2),
    P("hand_l", "forearm_l", "M 0,38 L 8,38 C 11,45 9,52 4,53 C 0,52 -2,45 0,38 Z", solid(handFill), 11.32)
  );
  if (cuffFill) L.push(P("cuff_l", "forearm_l", "M -3,34 L 9,34 L 9,40 L -2,40 Z", cuffFill, 11.26));

  if (puffFill) {
    L.push(P("puff_r", "arm_r", "M -6,-6 C -10,12 -6,24 4,24 C 14,22 18,8 14,-6 C 10,-12 -2,-12 -6,-6 Z", puffFill, 14.08));
    if (puffStripe) L.push(P("pstr_r", "arm_r", "M 1,-4 C -1,6 0,14 4,19 C 8,14 9,6 7,-4 Z", puffStripe, 14.14));
  }
  L.push(
    P("arm_r", "arm_r", "M -5,-4 C -6,14 -5,30 -1,46 L 9,46 C 12,30 11,14 7,-4 Z", sleeveFill, 14.0),
    P("fa_r", "forearm_r", "M -5,-4 L 5,-4 C 6,12 3,26 0,40 L -8,40 C -9,26 -7,12 -5,-4 Z", forearmFill, 14.2),
    P("hand_r", "forearm_r", "M -8,38 L 0,38 C 2,45 0,52 -4,53 C -9,52 -11,45 -8,38 Z", solid(handFill), 14.32)
  );
  if (cuffFill) L.push(P("cuff_r", "forearm_r", "M -9,34 L 3,34 L 2,40 L -9,40 Z", cuffFill, 14.26));
  return L;
}

/**
 * 1. THE EVIL QUEEN — Regal 6-head silhouette, sweeping velvet & crimson-lined cloak,
 *    sculpted high Medici collar, pleated royal gown, golden filigree crown & jeweled brooch
 */
function buildStorybookQueen() {
  const { skeleton, worldPos } = buildStorybookSkeleton({ headY: -252, shoulderY: -198, hipY: -116, armSpanX: 24, forearmYOff: 44 });
  const P = (id, bone, d, fill, z, opts = {}) => part(worldPos, `sq_${id}`, bone, d, fill, z, opts);
  const velvet = linGrad(-42, -90, 42, 118, [106, 36, 158, 255], [32, 10, 62, 255]);
  const velvetDark = linGrad(-24, -80, 24, 118, [56, 18, 92, 255], [18, 6, 38, 255]);
  const crimson = linGrad(0, 0, 0, 192, [196, 28, 64, 255], [88, 10, 32, 255]);
  const gold = linGrad(-24, -50, 24, 50, [255, 232, 134, 255], [176, 114, 28, 255]);
  const wind = [{ kind: "wind_flow", strength: 13, speed: 1.8, anchor_y: -8, span: 196 }];

  const layers = [
    P("shadow", "root", ellipse(0, 0, 62, 10), radGrad(0, 0, 62, [10, 6, 26, 115], [10, 6, 26, 0]), 0.5),
    // Sweeping dramatic royal cloak with crimson satin inner lining & wind flow
    P("cape", "cloak", "M -28,-6 C -78,56 -92,134 -82,194 L 82,194 C 92,134 78,56 28,-6 Z", velvetDark, 1.8, { deforms: wind }),
    P("lining", "cloak", "M -20,2 C -54,62 -64,132 -56,190 L 56,190 C 64,132 54,62 20,2 Z", crimson, 2.3, { deforms: wind }),
    P("cape_rim", "cloak", "M 28,-6 C 72,56 84,134 76,194 L 82,194 C 92,134 78,56 28,-6 Z", solid([186, 134, 255, 95]), 2.6, { deforms: wind }),
    P("leg_l", "leg_l", "M -6,0 L 6,0 L 7,108 L -7,108 Z", solid([28, 12, 48, 255]), 4.4),
    P("leg_r", "leg_r", "M -6,0 L 6,0 L 7,108 L -7,108 Z", solid([36, 16, 60, 255]), 4.5),
    // Tall sweeping pleated couture skirt (A-line silhouette + vertical drapery folds + gold embroidery)
    P("skirt", "hip", "M -20,-6 L 20,-6 C 42,40 56,88 54,116 L -54,116 C -56,88 -42,40 -20,-6 Z", velvet, 6.0, {
      deforms: [{ kind: "wind_flow", strength: 7, speed: 1.7, anchor_y: -6, span: 120 }],
    }),
    P("fold_l", "hip", "M -14,-4 C -26,38 -36,84 -38,116 L -22,116 C -18,82 -14,38 -8,-4 Z", solid([24, 8, 48, 125]), 6.15),
    P("fold_r", "hip", "M 10,-4 C 20,38 28,84 26,116 L 40,116 C 42,84 32,38 16,-4 Z", solid([148, 72, 206, 85]), 6.2),
    P("skirt_hem", "hip", "M -54,104 L 54,104 L 55,116 L -55,116 Z", gold, 6.35),
    P("sash_drop", "hip", "M -5,-6 L 5,-6 L 9,104 L -9,104 Z", linGrad(0, -6, 0, 104, [242, 198, 92, 225], [156, 98, 24, 210]), 6.4),
    // Sculpted high Medici collar (sharp dramatic silhouette framing her face)
    P("collar_b", "torso", "M -24,-74 L -56,-126 L -14,-94 L 0,-76 L 14,-94 L 56,-126 L 24,-74 Z", linGrad(0, -126, 0, -74, [252, 246, 255, 255], [164, 144, 198, 255]), 8.4),
    P("collar_in", "torso", "M -20,-74 L -44,-114 L -12,-88 L 0,-74 L 12,-88 L 44,-114 L 20,-74 Z", solid([92, 26, 126, 130]), 8.5),
    // Cinched hourglass bodice + gold V-filigree + crimson ruby pendant
    P("bodice", "torso", "M -25,-80 L 25,-80 L 18,4 L -18,4 Z", velvet, 9.0),
    P("bodice_sh", "torso", "M -25,-80 L -6,-80 L -8,4 L -18,4 Z", solid([26, 8, 52, 110]), 9.1),
    P("gold_v", "torso", "M -15,-78 L 0,-12 L 15,-78 L 10,-78 L 0,-28 L -10,-78 Z", gold, 9.3),
    P("waist_belt", "torso", "M -20,-6 L 20,-6 L 19,5 L -19,5 Z", gold, 9.4),
    P("brooch", "torso", "M 0,-70 L 8,-58 L 0,-46 L -8,-58 Z", solid([238, 36, 76, 255]), 9.55),
    ...buildStorybookArms(worldPos, {
      prefix: "sq",
      sleeveFill: velvet,
      forearmFill: velvetDark,
      cuffFill: gold,
      handFill: [252, 236, 230, 255],
    }),
    // Optional prop slot: Half-red, half-white Grimm Poisoned Apple bound to forearm_r
    P("apple_glow", "forearm_r", ellipse(-5, 50, 24, 24), radGrad(-5, 50, 24, [242, 46, 78, 125], [242, 46, 78, 0]), 14.34, { slot: "prop", slot_variant: "poison_apple" }),
    P("apple_white", "forearm_r", "M -5,36 C -15,36 -18,44 -16,53 C -14,61 -9,64 -5,62 Z", linGrad(-16, 36, -5, 64, [255, 250, 236, 255], [234, 224, 198, 255]), 14.37, { slot: "prop", slot_variant: "poison_apple" }),
    P("apple_red", "forearm_r", "M -5,36 C 5,36 8,44 6,53 C 4,61 -1,64 -5,62 Z", linGrad(-5, 36, 8, 64, [246, 38, 68, 255], [148, 14, 38, 255]), 14.38, { slot: "prop", slot_variant: "poison_apple" }),
    P("apple_stem", "forearm_r", "M -5,37 C -4,31 0,28 3,28", null, 14.39, { slot: "prop", slot_variant: "poison_apple", stroke: { color: [88, 52, 26, 255], width: 2.2, ink: false } }),
    P("apple_leaf", "forearm_r", "M -2,32 C 4,26 10,27 11,32 C 6,35 1,35 -2,32 Z", solid([64, 168, 92, 255]), 14.39, { slot: "prop", slot_variant: "poison_apple" }),
    // Sculpted royal black wimple/hood framing her regal face
    P("hood", "head", "M -25,-24 C -30,-4 -26,18 -14,28 L 16,28 C 28,16 30,-6 25,-24 C 18,-36 -18,-36 -25,-24 Z", solid([20, 8, 36, 255]), 12.05, { rig_bind: rb(1.5, 1) }),
    ...buildStorybookFace(worldPos, {
      prefix: "sq",
      jawStyle: "regal",
      skinTop: [254, 240, 236, 255],
      skinBot: [226, 190, 190, 255],
      irisOuter: [18, 128, 114, 255],
      irisInner: [76, 238, 198, 255],
      lipColor: [196, 22, 58, 255],
    }),
    // Gothic 5-spire golden crown with ruby centerpiece
    P("crown", "head", "M -22,-26 L -28,-62 L -11,-40 L 0,-74 L 11,-40 L 28,-62 L 22,-26 Z", gold, 13.2, { rig_bind: rb(4.5, 2) }),
    P("crown_sh", "head", "M -22,-26 L -28,-62 L -11,-40 L 0,-74 L -2,-26 Z", solid([148, 92, 18, 90]), 13.25, { rig_bind: rb(4.5, 2) }),
    P("gem", "head", "M 0,-48 L 5,-38 L 0,-29 L -5,-38 Z", solid([242, 38, 78, 255]), 13.4, { rig_bind: rb(5, 2) }),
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

/**
 * 2. SNOW WHITE — Graceful 5.5-head fairytale heroine, layered ebony bob with specular ribbon,
 *    sculpted lace collar, puffed royal-blue sleeves with crimson slashes, golden pleated gown & ruby cape
 */
function buildStorybookPrincess() {
  const { skeleton, worldPos } = buildStorybookSkeleton({ headY: -236, shoulderY: -186, hipY: -108, armSpanX: 22, forearmYOff: 40 });
  const P = (id, bone, d, fill, z, opts = {}) => part(worldPos, `ssw_${id}`, bone, d, fill, z, opts);
  const blue = linGrad(-22, -74, 22, 4, [52, 108, 212, 255], [22, 52, 138, 255]);
  const goldGown = linGrad(-58, -6, 58, 108, [255, 224, 106, 255], [224, 148, 38, 255]);
  const ruby = linGrad(0, -10, 0, 172, [224, 48, 76, 255], [134, 18, 42, 255]);
  const hairDark = linGrad(0, -34, 0, 42, [38, 34, 66, 255], [14, 12, 30, 255]);
  const wind = [{ kind: "wind_flow", strength: 9, speed: 1.8, anchor_y: -6, span: 120 }];

  const layers = [
    P("shadow", "root", ellipse(0, 0, 56, 9), radGrad(0, 0, 56, [12, 20, 44, 100], [12, 20, 44, 0]), 0.5),
    P("cape", "cloak", "M -24,-4 C -64,46 -72,114 -60,174 L 60,174 C 72,114 64,46 24,-4 Z", ruby, 2.0, { deforms: wind }),
    P("leg_l", "leg_l", "M -5,0 L 5,0 L 5,100 L -5,100 Z", solid([246, 234, 226, 255]), 4.4),
    P("leg_r", "leg_r", "M -5,0 L 5,0 L 5,100 L -5,100 Z", solid([238, 224, 214, 255]), 4.5),
    // Layered golden fairytale gown with sculpted shadow & warm highlight folds
    P("gown", "hip", "M -20,-6 L 20,-6 C 50,32 66,76 62,108 L -62,108 C -66,76 -50,32 -20,-6 Z", goldGown, 6.0, { deforms: wind }),
    P("gown_sh_l", "hip", "M -18,-4 C -42,32 -54,74 -52,108 L -28,108 C -28,74 -22,34 -10,-4 Z", solid([186, 112, 26, 95]), 6.15, { deforms: wind }),
    P("gown_hi_c", "hip", "M -6,-4 L 12,-4 C 24,36 28,74 26,108 L -10,108 C -12,74 -10,34 -6,-4 Z", solid([255, 246, 178, 135]), 6.22, { deforms: wind }),
    P("gown_trim", "hip", "M -62,99 C -20,104 20,104 62,99 L 62,108 L -62,108 Z", solid([255, 244, 198, 165]), 6.3),
    // Delicate white upright lace collar
    P("collar", "torso", "M -22,-70 L -38,-96 L -12,-78 L 0,-68 L 12,-78 L 38,-96 L 22,-70 Z", linGrad(0, -96, 0, -68, [255, 254, 255, 255], [214, 222, 242, 255]), 8.5),
    // Cinched cobalt velvet bodice + gold lacing + ruby waist sash
    P("bodice", "torso", "M -22,-74 L 22,-74 L 17,4 L -17,4 Z", blue, 9.0),
    P("bodice_sh", "torso", "M -22,-74 L -5,-74 L -6,4 L -17,4 Z", solid([14, 34, 96, 105]), 9.1),
    P("bodice_lace", "torso", "M -6,-62 L 6,-62 L 4,-8 L -4,-8 Z", solid([246, 208, 114, 110]), 9.2),
    P("sash", "torso", "M -18,-6 L 18,-6 L 18,5 L -18,5 Z", ruby, 9.35),
    ...buildStorybookArms(worldPos, {
      prefix: "ssw",
      sleeveFill: solid([254, 238, 226, 255]),
      forearmFill: solid([254, 240, 228, 255]),
      handFill: [254, 240, 228, 255],
      puffFill: blue,
      puffStripe: solid([232, 48, 78, 255]),
    }),
    // Multi-layered glossy ebony bob hair (back curl + flowing side locks + sheen ribbon)
    P("hair_back", "hair_flow", "M -28,-22 C -38,2 -38,26 -24,36 C -10,40 12,40 26,34 C 38,24 38,0 28,-22 C 18,-36 -18,-36 -28,-22 Z", hairDark, 11.88, { rig_bind: rb(-2.5, -1) }),
    ...buildStorybookFace(worldPos, {
      prefix: "ssw",
      jawStyle: "graceful",
      irisOuter: [38, 26, 56, 255],
      irisInner: [96, 68, 126, 255],
      lipColor: [224, 52, 82, 255],
    }),
    P("fringe", "head", "M -24,-12 C -24,-34 22,-36 26,-12 C 16,-22 6,-23 -4,-18 C -12,-21 -18,-17 -24,-12 Z", hairDark, 12.88, { rig_bind: rb(3.5, 2) }),
    P("hair_lock_l", "hair_flow", "M -22,-14 C -30,2 -28,20 -18,28 C -20,16 -18,0 -15,-12 Z", hairDark, 12.92, { rig_bind: rb(1, 1) }),
    P("hair_sheen", "head", "M -14,-24 C -4,-29 8,-29 16,-23 C 8,-25 -4,-25 -14,-24 Z", solid([134, 152, 218, 125]), 12.96, { rig_bind: rb(3.5, 2) }),
    // Refined silk ribbon headband + twin bow loops
    P("headband", "head", "M -22,-18 C -12,-32 12,-32 22,-18 C 12,-27 -12,-27 -22,-18 Z", ruby, 13.05, { rig_bind: rb(4, 2) }),
    P("bow_l", "head", "M 2,-28 C -12,-44 -24,-36 -16,-24 C -10,-20 -4,-22 2,-28 Z", ruby, 13.15, { rig_bind: rb(4.5, 2) }),
    P("bow_r", "head", "M 2,-28 C 16,-44 28,-36 20,-24 C 14,-20 8,-22 2,-28 Z", ruby, 13.15, { rig_bind: rb(4.5, 2) }),
    P("bow_k", "head", ellipse(2, -28, 4.5, 4.5), solid([255, 108, 132, 255]), 13.22, { rig_bind: rb(4.5, 2) }),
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

/**
 * 3. THE MAGIC MIRROR ORACLE — Majestic ethereal emerald & gold spirit filling the mirror
 */
function buildStorybookMirrorSpirit() {
  const { skeleton, worldPos } = buildStorybookSkeleton({ headY: -222, shoulderY: -164, hipY: -94, armSpanX: 28, forearmYOff: 40 });
  const P = (id, bone, d, fill, z, opts = {}) => part(worldPos, `sms_${id}`, bone, d, fill, z, opts);
  const headWp = worldPos.head;
  const mistWave = [{ kind: "wave", amplitude: 11, frequency: 2.1, speed: 2.6, vertical: false }];
  const layers = [
    P("aura_outer", "torso", ellipse(0, -52, 132, 174), radGrad(0, -52, 174, [82, 255, 220, 128], [14, 122, 132, 0]), 1.4),
    P("aura_core", "torso", ellipse(0, -60, 88, 118), radGrad(0, -60, 118, [172, 255, 244, 155], [22, 178, 168, 0]), 2.0),
    P("arcane_ring_o", "torso", ellipse(0, -72, 82, 82), null, 2.3, { stroke: { color: [255, 224, 122, 125], width: 2.0, ink: false } }),
    P("arcane_ring_i", "torso", ellipse(0, -72, 64, 64), null, 2.4, { stroke: { color: [168, 255, 240, 115], width: 1.5, ink: false } }),
    P("mist_l", "torso", "M -98,28 C -118,-46 -78,-128 -26,-146 C -56,-84 -64,-18 -48,50 Z", linGrad(-98, -146, -26, 50, [118, 255, 234, 130], [22, 146, 152, 0]), 3.0, { deforms: mistWave }),
    P("mist_r", "torso", "M 98,28 C 118,-46 78,-128 26,-146 C 56,-84 64,-18 48,50 Z", linGrad(98, -146, 26, 50, [118, 255, 234, 130], [22, 146, 152, 0]), 3.0, { deforms: mistWave }),
    P("robe", "torso", "M -48,-76 C -74,8 -58,86 -8,154 C 28,100 66,38 48,-76 Z", linGrad(0, -76, 0, 154, [152, 255, 238, 220], [16, 108, 128, 0]), 6.0, {
      deforms: [
        { kind: "wave", amplitude: 10, frequency: 2.0, speed: 2.5, vertical: false },
        { kind: "puppet_pins", pins: [
          { rest: [-44, 18], offset: { keyframes: [[0, [-10, -8]], [1.4, [12, 10], "ease_in_out"], [2.8, [-10, -8]]] }, radius: 95 },
          { rest: [44, 18], offset: { keyframes: [[0, [10, 8]], [1.4, [-12, -10], "ease_in_out"], [2.8, [10, 8]]] }, radius: 95 },
        ]},
      ],
    }),
    ...buildStorybookArms(worldPos, { prefix: "sms", sleeveFill: solid([134, 255, 238, 185]), forearmFill: solid([178, 255, 246, 175]), handFill: [224, 255, 250, 225] }),
    P("crown_halo", "head", "M -38,-22 L -16,-54 L 0,-72 L 16,-54 L 38,-22 L 18,-34 L 0,-48 L -18,-34 Z", solid([255, 232, 134, 215]), 11.8, { rig_bind: rb(4, 2) }),
    // Sculpted porcelain-emerald oracle mask
    P("mask", "head", "M -24,-22 C -26,2 -18,24 0,34 C 18,24 26,2 24,-22 C 14,-34 -14,-34 -24,-22 Z", radGrad(0, -8, 42, [232, 255, 250, 248], [26, 172, 168, 228]), 12.2, { rig_bind: rb(4, 2) }),
    P("eye_l", "head", "M -16,-4 C -12,-10 -5,-10 -2,-4 C -5,0 -12,0 -16,-4 Z", solid([255, 255, 255, 255]), 12.5, { rig_bind: rb(7, 3) }),
    P("eye_r", "head", "M 2,-4 C 5,-10 12,-10 16,-4 C 12,0 5,0 2,-4 Z", solid([255, 255, 255, 255]), 12.5, { rig_bind: rb(7, 3) }),
    P("sigil", "head", "M 0,-28 L 6,-18 L 0,-9 L -6,-18 Z", solid([255, 236, 138, 255]), 12.6, { rig_bind: rb(8, 3) }),
    {
      id: "sms_mouth",
      bone_bind: "head",
      rig_bind: rb(7, 3),
      procedural_mouth: { x: headWp[0], y: headWp[1] + 16, width: 18, lip_color: [24, 148, 144, 235], inner_color: [10, 56, 66, 255], tongue_color: [76, 224, 214, 255], stroke_width: 2.2 },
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

/**
 * 4. THE HUNTSMAN — Tall 6-head woodland ranger, weathered leather baldric, forest-green tunic,
 *    sweeping travel cloak, tall leather boots, and gleaming silver hunting dagger
 */
function buildStorybookHuntsman() {
  const { skeleton, worldPos } = buildStorybookSkeleton({ headY: -250, shoulderY: -196, hipY: -116, armSpanX: 28, forearmYOff: 44, legSpanX: 14 });
  const P = (id, bone, d, fill, z, opts = {}) => part(worldPos, `sh_${id}`, bone, d, fill, z, opts);
  const tunic = linGrad(-30, -80, 30, 26, [54, 136, 98, 255], [22, 72, 56, 255]);
  const leather = linGrad(0, -18, 0, 18, [148, 92, 52, 255], [84, 48, 24, 255]);
  const cloak = linGrad(0, -8, 0, 184, [96, 64, 42, 255], [46, 28, 18, 255]);
  const wind = [{ kind: "wind_flow", strength: 10, speed: 1.7, anchor_y: -6, span: 180 }];

  const layers = [
    P("shadow", "root", ellipse(0, 0, 54, 9), radGrad(0, 0, 54, [10, 18, 32, 105], [10, 18, 32, 0]), 0.5),
    P("cloak", "cloak", "M -32,-6 C -64,52 -70,122 -58,184 L 58,184 C 70,122 64,52 32,-6 Z", cloak, 2.2, { deforms: wind }),
    // Tall boots & trousers
    P("leg_l", "leg_l", "M -9,0 L 9,0 L 8,108 L -8,108 Z", solid([56, 46, 42, 255]), 4.4),
    P("boot_l", "leg_l", "M -9,54 L 9,54 L 10,110 L -10,110 Z", leather, 4.7),
    P("leg_r", "leg_r", "M -9,0 L 9,0 L 8,108 L -8,108 Z", solid([66, 54, 48, 255]), 4.5),
    P("boot_r", "leg_r", "M -9,54 L 9,54 L 10,110 L -10,110 Z", leather, 4.8),
    // Layered tunic skirt + split hem
    P("tunic_skirt", "hip", "M -24,-12 L 24,-12 L 32,36 L -32,36 Z", tunic, 6.0),
    P("tunic_sh", "hip", "M -24,-12 L -6,-12 L -10,36 L -32,36 Z", solid([14, 44, 34, 105]), 6.15),
    // Broad shouldered torso + leather shoulder mantle + diagonal baldric strap + brass buckle
    P("torso", "torso", "M -28,-78 L 28,-78 L 22,6 L -22,6 Z", tunic, 9.0),
    P("torso_sh", "torso", "M -28,-78 L -8,-78 L -8,6 L -22,6 Z", solid([14, 44, 34, 105]), 9.1),
    P("mantle", "torso", "M -34,-80 C -14,-88 14,-88 34,-80 L 28,-56 C 12,-48 -12,-48 -28,-56 Z", leather, 9.25),
    P("baldric", "torso", "M -24,-74 L -12,-74 L 22,4 L 10,4 Z", leather, 9.32),
    P("belt", "torso", "M -24,-8 L 24,-8 L 24,5 L -24,5 Z", leather, 9.4),
    P("buckle", "torso", "M -7,-7 L 7,-7 L 7,4 L -7,4 Z", solid([246, 204, 86, 255]), 9.5),
    ...buildStorybookArms(worldPos, {
      prefix: "sh",
      sleeveFill: tunic,
      forearmFill: leather,
      handFill: [242, 204, 178, 255],
    }),
    // Gleaming silver hunting dagger bound to forearm_r
    P("dagger_hilt", "forearm_r", "M -11,36 L -3,36 L -3,50 L -11,50 Z", solid([84, 48, 26, 255]), 14.36),
    P("dagger_guard", "forearm_r", "M -19,48 L 5,48 L 5,53 L -19,53 Z", solid([242, 198, 78, 255]), 14.39),
    P("dagger_blade", "forearm_r", "M -12,53 L -2,53 L -7,98 Z", linGrad(-12, 53, -2, 98, [246, 250, 255, 255], [142, 164, 192, 255]), 14.37),
    ...buildStorybookFace(worldPos, {
      prefix: "sh",
      jawStyle: "strong",
      skinTop: [242, 204, 178, 255],
      skinBot: [212, 168, 142, 255],
      irisOuter: [32, 64, 48, 255],
      irisInner: [76, 134, 98, 255],
      lipColor: [168, 92, 84, 255],
      browColor: [58, 38, 24, 255],
    }),
    // Tousled woodland brown hair
    P("hair", "head", "M -24,-14 C -28,-38 28,-40 28,-14 C 18,-26 4,-26 -6,-20 C -14,-23 -18,-18 -24,-14 Z", linGrad(0, -40, 0, -10, [94, 58, 36, 255], [52, 30, 18, 255]), 12.9, { rig_bind: rb(3.5, 2) }),
    P("hair_side", "head", "M -24,-16 C -28,-2 -26,10 -18,14 L -16,-10 Z", solid([62, 36, 22, 255]), 12.88, { rig_bind: rb(2, 1) }),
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

/**
 * 5. THE COTTAGE DWARF — Charming storybook proportions, lush sculpted silver-white beard,
 *    embroidered emerald woodland jerkin, crimson pointed cap, and warm glowing brass lantern
 */
function buildStorybookDwarf({
  id = "dwarf_v6",
  prefix = "sd",
  hatTop = [238, 72, 92, 255],
  hatBot = [164, 28, 52, 255],
  hatBrim = [198, 42, 66, 255],
  tunicTop = [58, 168, 118, 255],
  tunicBot = [22, 98, 76, 255],
  withLantern = true,
} = {}) {
  const { skeleton, worldPos } = buildStorybookSkeleton({ headY: -172, shoulderY: -124, hipY: -68, armSpanX: 26, forearmYOff: 32, legSpanX: 12 });
  const P = (pid, bone, d, fill, z, opts = {}) => part(worldPos, `${prefix}_${pid}`, bone, d, fill, z, opts);
  const tunic = linGrad(-28, -56, 28, 22, tunicTop, tunicBot);
  const leather = solid([96, 58, 34, 255]);

  const layers = [
    P("shadow", "root", ellipse(0, 0, 46, 8), radGrad(0, 0, 46, [14, 18, 32, 95], [14, 18, 32, 0]), 0.5),
    P("leg_l", "leg_l", "M -9,0 L 9,0 L 10,64 L -10,64 Z", solid([76, 48, 32, 255]), 4.5),
    P("leg_r", "leg_r", "M -9,0 L 9,0 L 10,64 L -10,64 Z", solid([88, 56, 38, 255]), 4.6),
    P("body", "torso", "M -28,-54 C -36,-22 -36,10 -24,26 L 24,26 C 36,10 36,-22 28,-54 Z", tunic, 9.0),
    P("body_sh", "torso", "M -28,-54 C -36,-22 -36,10 -24,26 L -4,26 C -12,6 -12,-24 -8,-54 Z", solid([14, 42, 38, 95]), 9.1),
    P("belt", "torso", "M -32,-6 L 32,-6 L 32,6 L -32,6 Z", leather, 9.3),
    P("buckle", "torso", "M -8,-6 L 8,-6 L 8,6 L -8,6 Z", solid([252, 210, 86, 255]), 9.5),
    ...buildStorybookArms(worldPos, {
      prefix,
      sleeveFill: tunic,
      forearmFill: tunic,
      cuffFill: leather,
      handFill: [252, 222, 198, 255],
    }),
    ...(withLantern
      ? [
          P("lantern_glow", "forearm_r", ellipse(-6, 68, 38, 38), radGrad(-6, 68, 38, [255, 222, 118, 128], [255, 168, 56, 0]), 14.30),
          P("lantern_handle", "forearm_r", "M -12,44 C -12,36 0,36 0,44", null, 14.36, { stroke: { color: [198, 146, 54, 255], width: 2.5, ink: false } }),
          P("lantern_cap", "forearm_r", "M -16,52 L 4,52 L -1,44 L -11,44 Z", solid([178, 126, 44, 255]), 14.38),
          P("lantern_glass", "forearm_r", "M -14,52 L 2,52 L 0,78 L -12,78 Z", linGrad(-6, 52, -6, 78, [255, 248, 188, 255], [255, 178, 64, 255]), 14.37),
          P("lantern_base", "forearm_r", "M -16,78 L 4,78 L 2,83 L -14,83 Z", solid([148, 102, 34, 255]), 14.38),
        ]
      : []),
    ...buildStorybookFace(worldPos, {
      prefix,
      jawStyle: "jolly",
      skinTop: [255, 226, 204, 255],
      skinBot: [236, 192, 170, 255],
      irisOuter: [46, 72, 98, 255],
      irisInner: [96, 146, 186, 255],
    }),
    P("beard_base", "head", "M -24,10 C -28,32 -14,50 2,54 C 18,50 30,32 24,10 C 12,18 -10,18 -24,10 Z", linGrad(0, 10, 0, 54, [246, 248, 255, 255], [202, 212, 228, 255]), 12.82, { rig_bind: rb(4.5, 2) }),
    P("mustache", "head", "M -16,12 C -6,6 2,8 6,12 C 10,8 18,6 24,12 C 18,19 10,19 6,16 C 2,19 -8,19 -16,12 Z", solid([254, 254, 255, 255]), 12.86, { rig_bind: rb(5.5, 2.5) }),
    P("hat", "head", "M -26,-16 C -22,-58 18,-66 36,-40 C 24,-24 24,-16 28,-16 Z", linGrad(0, -66, 0, -16, hatTop, hatBot), 13.18, { rig_bind: rb(4.5, 2) }),
    P("hat_brim", "head", "M -28,-18 C -10,-24 12,-24 28,-18 L 26,-11 C 10,-16 -10,-16 -26,-11 Z", solid(hatBrim), 13.24, { rig_bind: rb(4.5, 2) }),
  ];

  return {
    id,
    duration: 4,
    auto_lip_sync: true,
    lip_sync_speaker: "dwarf",
    default_slots: { expression: "gentle" },
    skeleton,
    default_rig_params: { auto_blink: 0, head_yaw: 0, head_pitch: 0 },
    layers,
  };
}

/**
 * 6. THE PRINCE — Noble 6-head fairytale prince, royal navy & gold doublet,
 *    sweeping crimson shoulder cloak, golden circlet crown, and ceremonial sword
 */
function buildStorybookPrince() {
  const { skeleton, worldPos } = buildStorybookSkeleton({ headY: -252, shoulderY: -198, hipY: -116, armSpanX: 26, forearmYOff: 44, legSpanX: 13 });
  const P = (id, bone, d, fill, z, opts = {}) => part(worldPos, `sp_${id}`, bone, d, fill, z, opts);
  const navy = linGrad(-28, -80, 28, 28, [52, 92, 178, 255], [22, 42, 96, 255]);
  const crimson = linGrad(0, -8, 0, 188, [212, 44, 68, 255], [116, 18, 38, 255]);
  const gold = linGrad(-20, -40, 20, 40, [255, 232, 134, 255], [178, 118, 32, 255]);
  const wind = [{ kind: "wind_flow", strength: 11, speed: 1.7, anchor_y: -6, span: 185 }];

  const layers = [
    P("shadow", "root", ellipse(0, 0, 56, 9), radGrad(0, 0, 56, [12, 18, 36, 100], [12, 18, 36, 0]), 0.5),
    P("cape", "cloak", "M -30,-6 C -66,52 -74,124 -62,186 L 62,186 C 74,124 66,52 30,-6 Z", crimson, 2.2, { deforms: wind }),
    P("leg_l", "leg_l", "M -8,0 L 8,0 L 8,108 L -8,108 Z", solid([238, 234, 226, 255]), 4.4),
    P("boot_l", "leg_l", "M -9,52 L 9,52 L 10,110 L -10,110 Z", solid([58, 38, 30, 255]), 4.7),
    P("leg_r", "leg_r", "M -8,0 L 8,0 L 8,108 L -8,108 Z", solid([232, 226, 218, 255]), 4.5),
    P("boot_r", "leg_r", "M -9,52 L 9,52 L 10,110 L -10,110 Z", solid([68, 44, 34, 255]), 4.8),
    P("tunic_skirt", "hip", "M -23,-12 L 23,-12 L 30,38 L -30,38 Z", navy, 6.0),
    P("tunic_trim", "hip", "M -30,31 L 30,31 L 30,38 L -30,38 Z", gold, 6.2),
    P("torso", "torso", "M -27,-78 L 27,-78 L 21,6 L -21,6 Z", navy, 9.0),
    P("torso_sh", "torso", "M -27,-78 L -8,-78 L -8,6 L -21,6 Z", solid([14, 26, 68, 105]), 9.1),
    P("epaulet_l", "torso", "M -32,-80 L -14,-80 L -16,-68 L -34,-68 Z", gold, 9.25),
    P("epaulet_r", "torso", "M 14,-80 L 32,-80 L 34,-68 L 16,-68 Z", gold, 9.25),
    P("sash", "torso", "M -22,-74 L -10,-74 L 22,4 L 10,4 Z", gold, 9.32),
    P("belt", "torso", "M -22,-8 L 22,-8 L 22,5 L -22,5 Z", gold, 9.4),
    ...buildStorybookArms(worldPos, {
      prefix: "sp",
      sleeveFill: navy,
      forearmFill: navy,
      cuffFill: gold,
      handFill: [252, 226, 206, 255],
    }),
    ...buildStorybookFace(worldPos, {
      prefix: "sp",
      jawStyle: "strong",
      skinTop: [254, 232, 214, 255],
      skinBot: [228, 188, 166, 255],
      irisOuter: [32, 74, 138, 255],
      irisInner: [92, 168, 242, 255],
      lipColor: [188, 96, 94, 255],
      browColor: [64, 42, 28, 255],
    }),
    P("hair", "head", "M -24,-14 C -28,-40 28,-42 28,-14 C 18,-26 4,-26 -6,-20 C -14,-24 -18,-18 -24,-14 Z", linGrad(0, -42, 0, -10, [118, 76, 44, 255], [64, 38, 20, 255]), 12.9, { rig_bind: rb(3.5, 2) }),
    P("circlet", "head", "M -22,-24 L -10,-36 L 0,-44 L 10,-36 L 22,-24 L 20,-18 L -20,-18 Z", gold, 13.2, { rig_bind: rb(4.5, 2) }),
  ];

  return {
    id: "prince_v6",
    duration: 4,
    auto_lip_sync: true,
    lip_sync_speaker: "prince",
    default_slots: { expression: "gentle" },
    skeleton,
    default_rig_params: { auto_blink: 0, head_yaw: 0, head_pitch: 0 },
    layers,
  };
}

/**
 * 7. THE DISGUISED PEDDLER (Evil Queen in hooded cloak) — Tattered dark hooded shawl
 *    concealing her crown, hunched silhouette, holding the half-red/half-white poisoned apple
 */
function buildStorybookPeddler() {
  const { skeleton, worldPos } = buildStorybookSkeleton({ headY: -222, shoulderY: -176, hipY: -104, armSpanX: 24, forearmYOff: 38 });
  const P = (id, bone, d, fill, z, opts = {}) => part(worldPos, `spd_${id}`, bone, d, fill, z, opts);
  const cloakDark = linGrad(-44, -84, 44, 114, [66, 54, 72, 255], [24, 18, 30, 255]);
  const shawl = linGrad(0, -84, 0, 20, [94, 76, 86, 255], [46, 34, 44, 255]);
  const wind = [{ kind: "wind_flow", strength: 9, speed: 1.5, anchor_y: -8, span: 165 }];

  const layers = [
    P("shadow", "root", ellipse(0, 0, 56, 9), radGrad(0, 0, 56, [12, 8, 22, 110], [12, 8, 22, 0]), 0.5),
    P("cape", "cloak", "M -34,-6 C -74,48 -80,118 -68,176 L 68,176 C 80,118 74,48 34,-6 Z", cloakDark, 2.0, { deforms: wind }),
    P("leg_l", "leg_l", "M -6,0 L 6,0 L 6,96 L -6,96 Z", solid([28, 22, 32, 255]), 4.4),
    P("leg_r", "leg_r", "M -6,0 L 6,0 L 6,96 L -6,96 Z", solid([34, 26, 38, 255]), 4.5),
    P("skirt", "hip", "M -24,-8 L 24,-8 C 46,34 56,78 52,104 L -52,104 C -56,78 -46,34 -24,-8 Z", cloakDark, 6.0),
    P("bodice", "torso", "M -28,-74 L 28,-74 L 24,6 L -24,6 Z", shawl, 9.0),
    P("shawl_drape", "torso", "M -34,-76 C -10,-62 10,-62 34,-76 L 30,-28 C 10,-16 -10,-16 -30,-28 Z", linGrad(0, -76, 0, -16, [118, 94, 96, 255], [58, 44, 52, 255]), 9.3),
    ...buildStorybookArms(worldPos, {
      prefix: "spd",
      sleeveFill: cloakDark,
      forearmFill: shawl,
      handFill: [232, 206, 194, 255],
    }),
    // Gleaming half-red, half-white Grimm Poisoned Apple always held in forearm_r!
    P("apple_glow", "forearm_r", ellipse(-5, 48, 26, 26), radGrad(-5, 48, 26, [242, 46, 78, 130], [242, 46, 78, 0]), 14.34),
    P("apple_white", "forearm_r", "M -5,34 C -15,34 -18,42 -16,51 C -14,59 -9,62 -5,60 Z", linGrad(-16, 34, -5, 62, [255, 250, 236, 255], [234, 224, 198, 255]), 14.37),
    P("apple_red", "forearm_r", "M -5,34 C 5,34 8,42 6,51 C 4,59 -1,62 -5,60 Z", linGrad(-5, 34, 8, 62, [246, 38, 68, 255], [148, 14, 38, 255]), 14.38),
    P("apple_stem", "forearm_r", "M -5,35 C -4,29 0,26 3,26", null, 14.39, { stroke: { color: [88, 52, 26, 255], width: 2.2, ink: false } }),
    P("apple_leaf", "forearm_r", "M -2,30 C 4,24 10,25 11,30 C 6,33 1,33 -2,30 Z", solid([64, 168, 92, 255]), 14.39),
    // Deep tattered hood completely disguising the Queen's crown & identity
    P("hood_back", "head", "M -32,-26 C -40,2 -36,28 -18,36 L 22,36 C 36,22 36,-8 28,-28 C 16,-44 -18,-44 -32,-26 Z", cloakDark, 12.02, { rig_bind: rb(1.5, 1) }),
    ...buildStorybookFace(worldPos, {
      prefix: "spd",
      jawStyle: "regal",
      skinTop: [236, 214, 202, 255],
      skinBot: [198, 172, 162, 255],
      irisOuter: [48, 86, 78, 255],
      irisInner: [96, 164, 142, 255],
      lipColor: [158, 72, 82, 255],
      browColor: [168, 162, 174, 255],
    }),
    P("hood_rim", "head", "M -30,-22 C -14,-38 14,-38 28,-20 C 12,-28 -12,-28 -30,-22 Z", solid([42, 32, 48, 255]), 13.15, { rig_bind: rb(3.5, 2) }),
  ];

  return {
    id: "peddler_v6",
    duration: 4,
    auto_lip_sync: true,
    lip_sync_speaker: "queen",
    default_slots: { expression: "gentle" },
    skeleton,
    default_rig_params: { auto_blink: 0, head_yaw: 0, head_pitch: 0 },
    layers,
  };
}

export function getAllCastSymbols() {
  return [
    buildStorybookQueen(),
    buildStorybookPrincess(),
    buildStorybookMirrorSpirit(),
    buildStorybookHuntsman(),
    buildStorybookDwarf(),
    buildStorybookDwarf({
      id: "dwarf_blue_v6",
      prefix: "sdb",
      hatTop: [74, 138, 232, 255],
      hatBot: [34, 72, 152, 255],
      hatBrim: [54, 108, 198, 255],
      tunicTop: [218, 146, 56, 255],
      tunicBot: [144, 86, 28, 255],
      withLantern: false,
    }),
    buildStorybookDwarf({
      id: "dwarf_gold_v6",
      prefix: "sdg",
      hatTop: [246, 198, 74, 255],
      hatBot: [178, 122, 28, 255],
      hatBrim: [218, 162, 46, 255],
      tunicTop: [148, 78, 174, 255],
      tunicBot: [86, 38, 112, 255],
      withLantern: false,
    }),
    buildStorybookPrince(),
    buildStorybookPeddler(),
  ];
}

export { getCastAnimations } from "../rig-v6/master-rig.mjs";
