/**
 * Starlight Clockmaker — Brand-New Pure-Vector Cinema Rig v4 Cast & Motion Library
 * (`packs/starlight-cast/starlight-characters.mjs`)
 *
 * 100% original European Steampunk / Cartoon-Saloon character art direction:
 *  - Slender animated-film proportions (1:5.5 head-to-body), sculpted jawline & layered hair
 *  - Full 12-bone articulated dual-arm two-segment rig (arm_l/forearm_l + arm_r/forearm_r clearly visible!)
 *  - Non-humanoid articulated mechanical hero (Luma the Clockwork Starbird with flapping brass wings)
 *  - Klaus-style 2D volumetric directional shadows & warm amber/starlight rim highlights
 */

const solid = (c) => ({ kind: "solid", color: c });
const linGrad = (x0, y0, x1, y1, c0, c1) => ({ kind: "linear_gradient", start: [x0, y0], end: [x1, y1], color_start: c0, color_end: c1 });
const radGrad = (cx, cy, r, c0, c1) => ({ kind: "radial_gradient", center: [cx, cy], radius: r, color_inner: c0, color_outer: c1 });

function makeLayer(id, d, fill, z, extra = {}) {
  return {
    id,
    ...(extra.bone ? { bone_bind: extra.bone } : {}),
    ...(extra.slot ? { slot: extra.slot, slot_variant: extra.slot_variant } : {}),
    ...(extra.blend_mode ? { blend_mode: extra.blend_mode } : {}),
    ...(extra.ambient ? { ambient: extra.ambient } : {}),
    vector_shape: {
      d,
      ...(fill ? { fill } : {}),
      ...(extra.stroke ? { stroke: extra.stroke } : {}),
      ...(extra.deforms ? { deforms: extra.deforms } : {}),
    },
    cel_shade: false,
    transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: extra.opacity ?? 1, z },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. ELARA — Apprentice Starlight Clockmaker (Slender 1:5.5 Proportions, 12 Bones)
// ═════════════════════════════════════════════════════════════════════════════
function buildElaraSymbol() {
  const skin = [252, 224, 206, 255];
  const skinShadow = [224, 182, 166, 255];
  const hairMain = [184, 78, 42, 255];
  const hairDark = [118, 42, 24, 255];
  const hairBright = [238, 134, 74, 255];
  const coatMain = [28, 86, 104, 255];
  const coatDark = [16, 48, 64, 255];
  const vestIvory = [242, 232, 210, 255];
  const brass = [236, 186, 78, 255];
  const brassDark = [156, 108, 34, 255];
  const leather = [98, 56, 36, 255];
  const ink = [26, 20, 34, 235];
  const white = [254, 252, 248, 255];
  const iris = [46, 178, 184, 255];

  const L = [];
  const add = (id, d, fill, z, extra) => L.push(makeLayer(id, d, fill, z, extra));

  // Ground contact shadow
  add("shadow", "M -52,-4 C -52,-12 52,-12 52,-4 C 52,5 -52,5 -52,-4 Z", radGrad(0, -4, 52, [10, 12, 24, 100], [10, 12, 24, 0]), 0);

  // Flowing back copper hair (independent hair_flow bone + Wave deform!)
  add("hair_back",
    "M -32,-282 C -54,-256 -64,-204 -56,-156 C -42,-162 -28,-154 -18,-146 C 0,-158 24,-154 44,-166 C 52,-212 46,-258 28,-282 Z",
    linGrad(0, -282, 0, -148, hairMain, hairDark), 1,
    { bone: "hair_flow", stroke: { color: ink, width: 1.6, ink: false }, deforms: [{ kind: "wave", amplitude: 4.0, frequency: 1.5, speed: 2.2, vertical: false }] });

  // Flowing steampunk coat tails (cloak bone + Wave deform)
  add("coat_tail_back",
    "M -22,-176 C -52,-128 -68,-74 -72,-32 C -32,-24 32,-24 68,-34 C 58,-80 42,-130 22,-176 Z",
    linGrad(0, -176, 0, -28, coatDark, [10, 30, 44, 255]), 2,
    { bone: "cloak", stroke: { color: ink, width: 1.5, ink: false }, deforms: [{ kind: "wave", amplitude: 3.6, frequency: 1.4, speed: 2.0, vertical: false }] });

  // Slender articulated legs + laced steampunk boots
  add("leg_l_shape", "M -18,-126 L -4,-126 L -6,-50 L -20,-50 Z", solid([34, 40, 58, 255]), 3, { bone: "leg_l" });
  add("boot_l", "M -22,-56 L -4,-56 L -2,-4 C -10,2 -24,2 -28,-6 Z", linGrad(-24, -56, -2, -4, leather, [56, 30, 18, 255]), 4, { bone: "leg_l", stroke: { color: ink, width: 1.5, ink: false } });
  add("boot_l_cuff", "M -23,-58 L -3,-58 L -3,-48 L -23,-48 Z", solid(brass), 4, { bone: "leg_l" });

  add("leg_r_shape", "M 4,-126 L 18,-126 L 20,-50 L 6,-50 Z", solid([42, 48, 68, 255]), 4, { bone: "leg_r" });
  add("boot_r", "M 4,-56 L 22,-56 L 28,-6 C 24,2 10,2 4,-4 Z", linGrad(4, -56, 26, -4, [118, 68, 44, 255], leather), 5, { bone: "leg_r", stroke: { color: ink, width: 1.5, ink: false } });
  add("boot_r_cuff", "M 3,-58 L 23,-58 L 23,-48 L 3,-48 Z", solid(brass), 5, { bone: "leg_r" });

  // Pleated astronomer's skirt + brass trim
  add("skirt_main",
    "M -22,-156 L 22,-156 L 48,-66 C 20,-56 -20,-56 -48,-66 Z",
    linGrad(-36, -156, 36, -60, coatMain, coatDark), 6,
    { bone: "hip", stroke: { color: ink, width: 1.6, ink: false } });
  add("skirt_trim", "M -46,-72 C -18,-62 18,-62 46,-72 L 48,-66 C 20,-56 -20,-56 -48,-66 Z", solid(brass), 7, { bone: "hip" });

  // Tailored torso: ivory waistcoat + teal open jacket + diagonal leather satchel strap + brass buttons
  add("torso_vest", "M -20,-228 L 20,-228 L 18,-154 L -18,-154 Z", linGrad(0, -228, 0, -154, vestIvory, [212, 198, 174, 255]), 8, { bone: "torso", stroke: { color: ink, width: 1.4, ink: false } });
  add("coat_lapel_l", "M -24,-228 L -6,-228 L -10,-154 L -22,-154 Z", solid(coatDark), 9, { bone: "torso" });
  add("coat_lapel_r", "M 8,-228 L 24,-228 L 22,-154 L 10,-154 Z", linGrad(8, -228, 24, -154, [42, 114, 134, 255], coatMain), 9, { bone: "torso" });
  add("satchel_strap", "M -20,-226 L -12,-226 L 22,-154 L 14,-154 Z", solid(leather), 10, { bone: "torso" });
  add("belt", "M -22,-160 L 22,-160 L 22,-149 L -22,-149 Z", solid(leather), 10, { bone: "torso" });
  add("belt_buckle", "M -6,-161 L 6,-161 L 6,-148 L -6,-148 Z", solid(brass), 10, { bone: "torso" });
  // Klaus-style torso rim highlight
  add("torso_rim", "M 18,-226 L 24,-226 L 22,-156 L 17,-156 Z", solid([255, 238, 196, 85]), 10, { bone: "torso" });

  // FULL ARTICULATED LEFT ARM (z=11, ABOVE skirt/hair so always crisp & visible!)
  add("upper_arm_l",
    "M -22,-222 C -34,-214 -40,-196 -34,-178 C -28,-172 -18,-176 -18,-186 C -18,-198 -16,-212 -22,-222 Z",
    linGrad(-40, -222, -18, -174, coatMain, coatDark), 11, { bone: "arm_l", stroke: { color: ink, width: 1.5, ink: false } });
  add("forearm_l_shape",
    "M -34,-180 C -42,-164 -42,-144 -34,-134 C -28,-130 -22,-136 -24,-146 C -28,-158 -26,-172 -34,-180 Z",
    solid(coatMain), 11, { bone: "forearm_l", stroke: { color: ink, width: 1.5, ink: false } });
  add("cuff_l", "M -39,-142 L -23,-142 L -24,-134 L -38,-134 Z", solid(brass), 11, { bone: "forearm_l" });
  add("hand_l", "M -38,-134 C -42,-122 -26,-120 -24,-132 C -23,-138 -36,-140 -38,-134 Z", solid(skin), 11, { bone: "forearm_l", stroke: { color: ink, width: 1.3, ink: false } });

  // FULL ARTICULATED RIGHT ARM (z=14)
  add("upper_arm_r",
    "M 22,-222 C 36,-214 40,-196 34,-178 C 28,-172 18,-176 18,-186 C 18,-198 16,-212 22,-222 Z",
    linGrad(18, -222, 40, -174, [44, 122, 142, 255], coatMain), 14, { bone: "arm_r", stroke: { color: ink, width: 1.5, ink: false } });
  add("forearm_r_shape",
    "M 34,-180 C 42,-164 42,-144 34,-134 C 28,-130 22,-136 24,-146 C 28,-158 26,-172 34,-180 Z",
    solid([38, 108, 128, 255]), 14, { bone: "forearm_r", stroke: { color: ink, width: 1.5, ink: false } });
  add("cuff_r", "M 23,-142 L 39,-142 L 38,-134 L 24,-134 Z", solid(brass), 14, { bone: "forearm_r" });
  add("hand_r", "M 24,-134 C 22,-122 38,-120 40,-132 C 41,-138 26,-140 24,-134 Z", solid(skin), 15, { bone: "forearm_r", stroke: { color: ink, width: 1.3, ink: false } });

  // Sculpted 3/4 Animated-Film Head (slender jawline + neck + Klaus shadow & amber rim!)
  const hy = -278;
  add("neck", "M -8,-244 L 8,-244 L 10,-224 C 4,-218 -4,-218 -10,-224 Z", solid(skinShadow), 12, { bone: "head" });
  add("ear_l", `M -30,${hy + 2} C -38,${hy} -38,${hy + 14} -29,${hy + 12} Z`, solid(skinShadow), 13, { bone: "head" });
  add("head_base",
    `M -30,${hy} C -30,${hy - 38} 30,${hy - 38} 30,${hy} C 30,${hy + 24} 18,${hy + 38} 4,${hy + 40} C -14,${hy + 38} -30,${hy + 24} -30,${hy} Z`,
    linGrad(-28, hy - 28, 28, hy + 38, skin, skinShadow), 15, { bone: "head", stroke: { color: ink, width: 1.5, ink: false } });
  // Klaus directional face shadow & warm key rim
  add("head_shadow",
    `M -30,${hy} C -30,${hy - 26} -12,${hy - 36} -2,${hy - 36} C -16,${hy - 18} -18,${hy + 14} -6,${hy + 38} C -20,${hy + 34} -30,${hy + 20} -30,${hy} Z`,
    solid([42, 24, 56, 46]), 16, { bone: "head" });
  add("head_rim",
    `M 20,${hy - 26} C 30,${hy - 14} 30,${hy + 14} 18,${hy + 30} C 25,${hy + 14} 25,${hy - 10} 20,${hy - 26} Z`,
    solid([255, 242, 200, 110]), 16, { bone: "head" });

  // Expressive Cartoon-Saloon Eyes (no broken A-arcs; pure smooth cubic Bézier almond eyes so CPU & GPU render identically!)
  const ey = hy + 3;
  const by = hy - 12;
  const my = hy + 22;
  add("cheek_l", `M -16,${ey + 10} C -16,${ey + 7} -6,${ey + 7} -6,${ey + 10} C -6,${ey + 13} -16,${ey + 13} -16,${ey + 10} Z`, solid([242, 128, 126, 86]), 17, { bone: "head" });
  add("cheek_r", `M 18,${ey + 10} C 18,${ey + 7} 28,${ey + 7} 28,${ey + 10} C 28,${ey + 13} 18,${ey + 13} 18,${ey + 10} Z`, solid([242, 128, 126, 86]), 17, { bone: "head" });
  add("nose", `M 7,${ey + 2} Q 11,${ey + 8} 6,${ey + 10}`, null, 17, { bone: "head", stroke: { color: [168, 108, 92, 175], width: 1.6, ink: false } });

  // Neutral / Wonder Eyes (smooth cubic almond sclera + teal iris + pupil + specular catchlight + winged lashes)
  const almond = (cx, cy, rx, ry) => `M ${cx - rx},${cy} C ${cx - rx * 0.6},${cy - ry} ${cx + rx * 0.6},${cy - ry} ${cx + rx},${cy} C ${cx + rx * 0.6},${cy + ry} ${cx - rx * 0.6},${cy + ry} ${cx - rx},${cy} Z`;
  const circle = (cx, cy, r) => `M ${cx - r},${cy} C ${cx - r},${cy - r * 1.1} ${cx + r},${cy - r * 1.1} ${cx + r},${cy} C ${cx + r},${cy + r * 1.1} ${cx - r},${cy + r * 1.1} ${cx - r},${cy} Z`;

  for (const variant of ["neutral", "happy", "fear"]) {
    const ry = variant === "fear" ? 8.2 : 6.8;
    add(`eye_w_${variant}`, `${almond(-7, ey, 7.2, ry)} ${almond(16, ey, 7.2, ry)}`, solid(white), 18, { bone: "head", slot: "expression", slot_variant: variant, stroke: { color: ink, width: 1.5, ink: false } });
    add(`eye_i_${variant}`, `${circle(-6, ey, 4.4)} ${circle(17, ey, 4.4)}`, solid(iris), 19, { bone: "head", slot: "expression", slot_variant: variant });
    add(`eye_p_${variant}`, `${circle(-5.6, ey, 2.3)} ${circle(17.4, ey, 2.3)}`, solid(ink), 20, { bone: "head", slot: "expression", slot_variant: variant });
    add(`eye_hl_${variant}`, `${circle(-4, ey - 2.2, 1.5)} ${circle(19, ey - 2.2, 1.5)}`, solid(white), 21, { bone: "head", slot: "expression", slot_variant: variant });
    add(`eye_lash_${variant}`, `M -15,${ey - 1} Q -7,${ey - ry - 2} 1,${ey - 1} M 8,${ey - 1} Q 16,${ey - ry - 2} 24,${ey - 1}`, null, 21, { bone: "head", slot: "expression", slot_variant: variant, stroke: { color: ink, width: 2.5, ink: false } });
    const bLift = variant === "happy" ? -2.5 : variant === "fear" ? -4 : 0;
    add(`brow_${variant}`, `M -14,${by + bLift} Q -7,${by - 4 + bLift} 1,${by + bLift} M 9,${by + bLift} Q 16,${by - 4 + bLift} 24,${by + bLift}`, null, 22, { bone: "head", slot: "expression", slot_variant: variant, stroke: { color: hairDark, width: 2.3, ink: false } });
  }

  // Procedural lip-sync mouth
  L.push({
    id: "mg_mouth",
    bone_bind: "head",
    procedural_mouth: { x: 6, y: my, width: 13, lip_color: [208, 86, 92, 255], inner_color: [96, 30, 44, 255], tongue_color: [228, 122, 130, 255], stroke_width: 2.0 },
    cel_shade: false,
    transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 22 },
  });

  // Layered Sweeping Copper Hair Fringe + Brass Star Hairpin
  add("hair_fringe",
    `M -34,${hy - 4} C -38,${hy - 46} -12,${hy - 56} 10,${hy - 52} C 32,${hy - 48} 38,${hy - 22} 32,${hy - 4} C 22,-302 10,-294 2,-282 C -4,-296 -14,-300 -24,-286 C -28,-282 -31,-276 -34,${hy - 4} Z`,
    linGrad(-34, hy - 54, 34, hy - 4, hairBright, hairMain), 24, { bone: "head", stroke: { color: ink, width: 1.5, ink: false } });
  add("hair_sheen", `M -18,${hy - 38} C -4,${hy - 46} 14,${hy - 44} 24,${hy - 34} C 12,${hy - 39} -4,${hy - 39} -18,${hy - 38} Z`, solid([255, 232, 186, 115]), 25, { bone: "head" });
  add("star_hairpin", `M -24,${hy - 28} L -21,${hy - 36} L -18,${hy - 28} L -10,${hy - 26} L -18,${hy - 23} L -21,${hy - 15} L -24,${hy - 23} L -32,${hy - 26} Z`, solid(brass), 26, { bone: "head", stroke: { color: brassDark, width: 1, ink: false } });

  // Props bound cleanly to forearm_r
  add("prop_key", "M 32,-130 L 68,-146 L 72,-140 L 64,-136 L 68,-130 L 62,-127 L 58,-133 L 35,-124 Z", solid(brass), 27, { bone: "forearm_r", slot: "prop", slot_variant: "star_key", stroke: { color: brassDark, width: 1.2, ink: false } });
  add("prop_orb", circle(44, -134, 14), radGrad(44, -134, 14, [186, 255, 252, 255], [46, 198, 224, 190]), 27, { bone: "forearm_r", slot: "prop", slot_variant: "star_orb" });

  return {
    id: "elara",
    duration: 4,
    auto_lip_sync: true,
    lip_sync_speaker: "elara",
    default_slots: { expression: "neutral", prop: "none" },
    skeleton: {
      standard: "vectorfilm.mg-rig/v4",
      auto_breath: true,
      bones: [
        { id: "root",      parent: null,    x: 0,   y: 0,    rot: 0, len: 16 },
        { id: "hip",       parent: "root",  x: 0,   y: -126, rot: 0, len: 24 },
        { id: "leg_l",     parent: "hip",   x: -11, y: 0,    rot: 0, len: 122 },
        { id: "leg_r",     parent: "hip",   x: 11,  y: 0,    rot: 0, len: 122 },
        { id: "torso",     parent: "hip",   x: 0,   y: -28,  rot: 0, len: 76 },
        { id: "cloak",     parent: "torso", x: 0,   y: -22,  rot: 0, len: 140 },
        { id: "head",      parent: "torso", x: 0,   y: -84,  rot: 0, len: 42 },
        { id: "hair_flow", parent: "head",  x: 0,   y: -14,  rot: 0, len: 120 },
        { id: "arm_l",     parent: "torso", x: -22, y: -66,  rot: 0, len: 42 },
        { id: "forearm_l", parent: "arm_l", x: -10, y: 40,   rot: 0, len: 42 },
        { id: "arm_r",     parent: "torso", x: 22,  y: -66,  rot: 0, len: 42 },
        { id: "forearm_r", parent: "arm_r", x: 10,  y: 40,   rot: 0, len: 42 },
      ],
    },
    default_rig_params: { head_yaw: 0, head_pitch: 0, mouth_open: 0, auto_blink: 0 },
    layers: L,
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// 2. MASTER ORION — Grand Starlight Horologist (Tall Aristocratic 12-Bone Rig)
// ═════════════════════════════════════════════════════════════════════════════
function buildOrionSymbol() {
  const skin = [238, 206, 186, 255];
  const skinShadow = [198, 162, 144, 255];
  const silver = [228, 234, 246, 255];
  const silverDark = [154, 166, 190, 255];
  const robe = [26, 32, 74, 255];
  const robeDark = [14, 18, 44, 255];
  const gold = [242, 196, 86, 255];
  const ink = [18, 16, 28, 235];
  const white = [254, 252, 248, 255];

  const L = [];
  const add = (id, d, fill, z, extra) => L.push(makeLayer(id, d, fill, z, extra));
  const circle = (cx, cy, r) => `M ${cx - r},${cy} C ${cx - r},${cy - r * 1.1} ${cx + r},${cy - r * 1.1} ${cx + r},${cy} C ${cx + r},${cy + r * 1.1} ${cx - r},${cy + r * 1.1} ${cx - r},${cy} Z`;

  add("shadow", "M -62,-4 C -62,-13 62,-13 62,-4 C 62,6 -62,6 -62,-4 Z", radGrad(0, -4, 62, [10, 12, 24, 105], [10, 12, 24, 0]), 0);
  add("cloak_back",
    "M -32,-252 C -74,-176 -92,-84 -98,-12 C -32,4 32,4 88,-14 C 74,-86 56,-176 30,-252 Z",
    linGrad(0, -252, 0, -10, robeDark, [8, 10, 26, 255]), 2,
    { bone: "cloak", stroke: { color: ink, width: 1.6, ink: false }, deforms: [{ kind: "wave", amplitude: 4.5, frequency: 1.3, speed: 1.9, vertical: false }] });

  add("robe_lower",
    "M -28,-170 L 28,-170 L 58,-12 C 20,-2 -20,-2 -58,-12 Z",
    linGrad(-40, -170, 40, -10, robe, robeDark), 5,
    { bone: "hip", stroke: { color: ink, width: 1.6, ink: false } });
  add("robe_gold_hem", "M -55,-22 C -18,-12 18,-12 55,-22 L 58,-12 C 20,-2 -20,-2 -58,-12 Z", solid(gold), 6, { bone: "hip" });

  add("torso_robe", "M -32,-256 L 32,-256 L 28,-168 L -28,-168 Z", linGrad(-30, -256, 30, -168, [40, 48, 104, 255], robe), 8, { bone: "torso", stroke: { color: ink, width: 1.6, ink: false } });
  add("gold_stole", "M -12,-256 L 12,-256 L 10,-168 L -10,-168 Z", linGrad(0, -256, 0, -168, gold, [176, 126, 38, 255]), 9, { bone: "torso" });
  add("high_collar", "M -32,-254 L -44,-286 L -14,-266 Z M 32,-254 L 44,-286 L 14,-266 Z", solid(robeDark), 10, { bone: "torso", stroke: { color: gold, width: 1.8, ink: false } });

  // Dual articulated arms (both visible above robe!)
  add("upper_arm_l", "M -30,-248 C -46,-238 -52,-214 -44,-194 C -36,-186 -24,-192 -24,-204 Z", solid(robeDark), 11, { bone: "arm_l", stroke: { color: ink, width: 1.5, ink: false } });
  add("forearm_l_shape", "M -44,-196 C -54,-176 -52,-154 -42,-142 C -34,-138 -26,-146 -28,-158 Z", solid(robe), 11, { bone: "forearm_l", stroke: { color: ink, width: 1.5, ink: false } });
  add("hand_l", "M -46,-144 C -48,-132 -32,-130 -30,-142 Z", solid(skin), 11, { bone: "forearm_l", stroke: { color: ink, width: 1.3, ink: false } });

  add("upper_arm_r", "M 30,-248 C 46,-238 52,-214 44,-194 C 36,-186 24,-192 24,-204 Z", solid([38, 46, 98, 255]), 14, { bone: "arm_r", stroke: { color: ink, width: 1.5, ink: false } });
  add("forearm_r_shape", "M 44,-196 C 54,-176 52,-154 42,-142 C 34,-138 26,-146 28,-158 Z", solid(robe), 14, { bone: "forearm_r", stroke: { color: ink, width: 1.5, ink: false } });
  add("hand_r", "M 30,-144 C 28,-132 46,-130 48,-142 Z", solid(skin), 15, { bone: "forearm_r", stroke: { color: ink, width: 1.3, ink: false } });

  // Aristocratic head + swept silver hair + pointed beard + glowing brass monocle!
  const hy = -308;
  add("neck", "M -10,-272 L 10,-272 L 12,-250 L -12,-250 Z", solid(skinShadow), 12, { bone: "head" });
  add("head_base", `M -28,${hy} C -28,${hy - 38} 28,${hy - 38} 28,${hy} C 28,${hy + 26} 16,${hy + 40} 2,${hy + 42} C -14,${hy + 40} -28,${hy + 26} -28,${hy} Z`, linGrad(-26, hy - 28, 26, hy + 40, skin, skinShadow), 15, { bone: "head", stroke: { color: ink, width: 1.5, ink: false } });
  add("head_shadow", `M -28,${hy} C -28,${hy - 26} -10,${hy - 36} -2,${hy - 36} C -16,${hy - 18} -16,${hy + 16} -6,${hy + 38} C -18,${hy + 34} -28,${hy + 20} -28,${hy} Z`, solid([24, 18, 46, 52]), 16, { bone: "head" });
  add("beard", `M -22,${hy + 14} C -20,${hy + 46} -4,${hy + 66} 4,${hy + 70} C 12,${hy + 66} 24,${hy + 44} 24,${hy + 14} C 12,${hy + 22} -10,${hy + 22} -22,${hy + 14} Z`, linGrad(0, hy + 14, 0, hy + 70, silver, silverDark), 20, { bone: "head", stroke: { color: ink, width: 1.4, ink: false } });
  add("hair_silver", `M -34,${hy - 4} C -40,${hy - 46} -10,${hy - 58} 14,${hy - 52} C 34,${hy - 46} 36,${hy - 20} 30,${hy - 6} C 18,-330 -6,-332 -26,-314 Z`, linGrad(-34, hy - 56, 34, hy - 6, white, silverDark), 23, { bone: "head", stroke: { color: ink, width: 1.5, ink: false } });

  const ey = hy + 2;
  add("eyes_orion", `${circle(-7, ey, 4.2)} ${circle(15, ey, 4.2)}`, solid(white), 18, { bone: "head", stroke: { color: ink, width: 1.4, ink: false } });
  add("pupils_orion", `${circle(-6, ey, 2.2)} ${circle(16, ey, 2.2)}`, solid(ink), 19, { bone: "head" });
  add("brows_orion", `M -15,${ey - 10} Q -7,${ey - 14} 1,${ey - 10} M 8,${ey - 10} Q 16,${ey - 14} 24,${ey - 10}`, null, 21, { bone: "head", stroke: { color: silver, width: 2.8, ink: false } });
  // Glowing golden brass monocle on right eye!
  add("monocle_glass", circle(15, ey, 9.5), solid([138, 248, 255, 76]), 22, { bone: "head", stroke: { color: gold, width: 2.2, ink: false } });

  L.push({
    id: "mg_mouth",
    bone_bind: "head",
    procedural_mouth: { x: 4, y: hy + 22, width: 12, lip_color: [176, 98, 92, 255], inner_color: [78, 26, 36, 255], tongue_color: [212, 118, 122, 255], stroke_width: 1.8 },
    cel_shade: false,
    transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 22 },
  });

  // Brass Astrolabe Staff prop on forearm_r
  add("astrolabe_staff", "M 42,-280 L 48,-280 L 48,-8 L 42,-8 Z", solid([134, 92, 42, 255]), 26, { bone: "forearm_r", slot: "prop", slot_variant: "astrolabe" });
  add("astrolabe_ring", circle(45, -296, 22), radGrad(45, -296, 22, [164, 255, 248, 165], [164, 255, 248, 0]), 27, { bone: "forearm_r", slot: "prop", slot_variant: "astrolabe", stroke: { color: gold, width: 3.0, ink: false } });

  return {
    id: "orion",
    duration: 4,
    auto_lip_sync: true,
    lip_sync_speaker: "orion",
    default_slots: { expression: "neutral", prop: "astrolabe" },
    skeleton: {
      standard: "vectorfilm.mg-rig/v4",
      auto_breath: true,
      bones: [
        { id: "root",      parent: null,    x: 0,   y: 0,    rot: 0, len: 16 },
        { id: "hip",       parent: "root",  x: 0,   y: -168, rot: 0, len: 26 },
        { id: "leg_l",     parent: "hip",   x: -14, y: 0,    rot: 0, len: 160 },
        { id: "leg_r",     parent: "hip",   x: 14,  y: 0,    rot: 0, len: 160 },
        { id: "torso",     parent: "hip",   x: 0,   y: -30,  rot: 0, len: 84 },
        { id: "cloak",     parent: "torso", x: 0,   y: -50,  rot: 0, len: 220 },
        { id: "head",      parent: "torso", x: 0,   y: -92,  rot: 0, len: 46 },
        { id: "hair_flow", parent: "head",  x: 0,   y: -14,  rot: 0, len: 60 },
        { id: "arm_l",     parent: "torso", x: -30, y: -66,  rot: 0, len: 52 },
        { id: "forearm_l", parent: "arm_l", x: -12, y: 48,   rot: 0, len: 52 },
        { id: "arm_r",     parent: "torso", x: 30,  y: -66,  rot: 0, len: 52 },
        { id: "forearm_r", parent: "arm_r", x: 12,  y: 48,   rot: 0, len: 52 },
      ],
    },
    default_rig_params: { head_yaw: 0, head_pitch: 0, mouth_open: 0, auto_blink: 0 },
    layers: L,
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// 3. LUMA — Clockwork Starbird (Articulated Flapping Filigree Brass Wings!)
// ═════════════════════════════════════════════════════════════════════════════
function buildLumaSymbol() {
  const brass = [246, 202, 94, 255];
  const brassDark = [166, 114, 36, 255];
  const ivory = [252, 246, 232, 255];
  const cyan = [122, 252, 255, 255];
  const ink = [24, 18, 34, 235];
  const L = [];
  const add = (id, d, fill, z, extra) => L.push(makeLayer(id, d, fill, z, extra));

  // Back articulated wing (wing_l)
  add("wing_l_shape",
    "M -6,-14 C -48,-62 -92,-76 -112,-46 C -84,-34 -68,-18 -46,-10 C -74,-16 -96,-8 -102,12 C -68,14 -34,6 -6,-4 Z",
    linGrad(-112, -70, -6, 10, brass, brassDark), 2,
    { bone: "wing_l", stroke: { color: ink, width: 1.6, ink: false } });
  // Articulated starlight tail feathers (tail)
  add("tail_feathers",
    "M -28,2 C -68,18 -96,42 -118,54 C -84,48 -62,36 -42,24 C -68,46 -86,66 -94,82 C -58,64 -34,36 -18,12 Z",
    linGrad(-118, 54, -18, 12, cyan, brass), 3,
    { bone: "tail", stroke: { color: ink, width: 1.4, ink: false } });
  // Filigree brass & ivory bird body
  add("body_shell",
    "M -36,4 C -26,-26 12,-34 40,-16 C 52,-8 58,-2 72,0 C 58,8 48,14 34,20 C 8,30 -24,24 -36,4 Z",
    linGrad(-36, -30, 56, 24, ivory, brass), 6,
    { bone: "hip", stroke: { color: ink, width: 1.7, ink: false } });
  // Glowing cyan crystal heart core
  add("star_core",
    "M -6,-6 L 6,-16 L 18,-6 L 6,8 Z",
    radGrad(6, -4, 14, [232, 255, 255, 255], cyan), 8,
    { bone: "hip", ambient: { kind: "pulse", amp: 8, freq: 2.6 } });
  // Sapphire eye
  add("bird_eye", "M 32,-12 C 32,-16 40,-16 40,-12 C 40,-8 32,-8 32,-12 Z", solid([22, 168, 224, 255]), 9, { bone: "hip", stroke: { color: ink, width: 1.2, ink: false } });
  // Front articulated wing (wing_r)
  add("wing_r_shape",
    "M 6,-10 C -26,-68 -74,-92 -106,-68 C -72,-50 -52,-30 -30,-16 C -64,-24 -88,-16 -98,4 C -60,10 -24,4 6,-2 Z",
    linGrad(-106, -86, 6, 4, [255, 228, 138, 255], brassDark), 12,
    { bone: "wing_r", stroke: { color: ink, width: 1.6, ink: false } });

  return {
    id: "luma",
    duration: 4,
    auto_lip_sync: false,
    default_slots: { expression: "neutral", prop: "none" },
    skeleton: {
      standard: "vectorfilm.mg-rig/v4-bird",
      auto_breath: false,
      bones: [
        { id: "root",   parent: null,  x: 0,   y: 0,   rot: 0, len: 12 },
        { id: "hip",    parent: "root", x: 0,  y: 0,   rot: 0, len: 30 },
        { id: "wing_l", parent: "hip", x: -6,  y: -14, rot: 0, len: 96 },
        { id: "wing_r", parent: "hip", x: 6,   y: -10, rot: 0, len: 100 },
        { id: "tail",   parent: "hip", x: -28, y: 4,   rot: 0, len: 80 },
      ],
    },
    default_rig_params: { auto_blink: 0 },
    layers: L,
  };
}

export const STARLIGHT_ANIMATIONS = {
  idle: {
    duration: 2.8, loop: true,
    bones: {
      hip:       { y:   [[0, 0], [1.4, -3], [2.8, 0]] },
      torso:     { rot: [[0, 0], [1.4, 2.5], [2.8, 0]] },
      head:      { rot: [[0, -2], [1.4, 3], [2.8, -2]] },
      hair_flow: { rot: [[0, 3], [1.6, -3], [2.8, 3]] },
      cloak:     { rot: [[0, 2], [1.6, -2], [2.8, 2]] },
      arm_l:     { rot: [[0, 18], [1.4, 36], [2.8, 18]] },
      forearm_l: { rot: [[0, -16], [1.4, -34], [2.8, -16]] },
      arm_r:     { rot: [[0, -16], [1.4, -34], [2.8, -16]] },
      forearm_r: { rot: [[0, -18], [1.4, -36], [2.8, -18]] },
    },
  },
  elara_work: {
    duration: 2.0, loop: true,
    bones: {
      torso:     { rot: [[0, 8], [1.0, 13], [2.0, 8]] },
      head:      { rot: [[0, 6], [1.0, 12], [2.0, 6]] },
      hair_flow: { rot: [[0, 8], [1.2, 16], [2.0, 8]] },
      arm_l:     { rot: [[0, 26], [0.5, 58, "ease_out"], [1.2, 34], [2.0, 26]] },
      forearm_l: { rot: [[0, -42], [0.5, -72, "back_out"], [1.2, -48], [2.0, -42]] },
      arm_r:     { rot: [[0, -34], [0.6, -68, "back_out"], [1.4, -44], [2.0, -34]] },
      forearm_r: { rot: [[0, -48], [0.6, -24, "ease_out"], [1.4, -56], [2.0, -48]] },
    },
  },
  elara_wonder: {
    duration: 2.4, loop: true,
    bones: {
      hip:       { y:   [[0, 0], [1.2, -6], [2.4, 0]] },
      torso:     { rot: [[0, -4], [1.2, 2], [2.4, -4]] },
      head:      { rot: [[0, -10], [1.2, -16], [2.4, -10]] },
      hair_flow: { rot: [[0, 6], [1.4, 14], [2.4, 6]] },
      arm_l:     { rot: [[0, 38], [1.2, 74, "ease_out"], [2.4, 38]] },
      forearm_l: { rot: [[0, -28], [1.2, -48], [2.4, -28]] },
      arm_r:     { rot: [[0, -42], [1.2, -82, "ease_out"], [2.4, -42]] },
      forearm_r: { rot: [[0, -24], [1.2, -42], [2.4, -24]] },
    },
  },
  elara_release: {
    duration: 2.2, loop: true,
    bones: {
      hip:       { y:   [[0, 2], [0.9, -10, "ease_out"], [2.2, 2]] },
      torso:     { rot: [[0, -2], [0.9, 8], [2.2, -2]] },
      head:      { rot: [[0, -8], [0.9, -18], [2.2, -8]] },
      hair_flow: { rot: [[0, 8], [1.1, 22], [2.2, 8]] },
      cloak:     { rot: [[0, 10], [1.1, 24], [2.2, 10]] },
      arm_l:     { rot: [[0, 48], [0.9, 118, "back_out"], [2.2, 48]] },
      forearm_l: { rot: [[0, -22], [0.9, -10], [2.2, -22]] },
      arm_r:     { rot: [[0, -52], [0.9, -124, "back_out"], [2.2, -52]] },
      forearm_r: { rot: [[0, -22], [0.9, -10], [2.2, -22]] },
    },
  },
  orion_mentor: {
    duration: 2.6, loop: true,
    bones: {
      torso:     { rot: [[0, -2], [1.2, 5], [2.6, -2]] },
      head:      { rot: [[0, -3], [1.0, 5], [2.6, -3]] },
      cloak:     { rot: [[0, 3], [1.4, 12], [2.6, 3]] },
      arm_l:     { rot: [[0, 28], [1.1, 66, "back_out"], [2.6, 28]] },
      forearm_l: { rot: [[0, -28], [1.1, -54], [2.6, -28]] },
      arm_r:     { rot: [[0, -28], [1.1, -56, "ease_out"], [2.6, -28]] },
      forearm_r: { rot: [[0, -22], [1.1, -14], [2.6, -22]] },
    },
  },
  luma_dormant: {
    duration: 2.4, loop: true,
    bones: {
      hip:    { y: [[0, 0], [1.2, -3], [2.4, 0]] },
      wing_l: { rot: [[0, 18], [1.2, 22], [2.4, 18]] },
      wing_r: { rot: [[0, 14], [1.2, 18], [2.4, 14]] },
      tail:   { rot: [[0, -4], [1.2, 4], [2.4, -4]] },
    },
  },
  luma_awaken: {
    duration: 1.6, loop: false,
    bones: {
      hip:    { y: [[0, 0], [0.8, -22, "back_out"], [1.6, -14]] },
      wing_l: { rot: [[0, 20], [0.8, -56, "back_out"], [1.6, -18]] },
      wing_r: { rot: [[0, 16], [0.8, -62, "back_out"], [1.6, -22]] },
      tail:   { rot: [[0, 0], [0.8, 18], [1.6, 8]] },
    },
  },
  luma_soar: {
    duration: 0.72, loop: true,
    bones: {
      hip:    { y: [[0, 0], [0.36, -26, "ease_out"], [0.72, 0, "ease_in"]], rot: [[0, -6], [0.36, 4], [0.72, -6]] },
      wing_l: { rot: [[0, -54], [0.36, 42, "ease_in_out"], [0.72, -54, "ease_in_out"]] },
      wing_r: { rot: [[0, -62], [0.36, 48, "ease_in_out"], [0.72, -62, "ease_in_out"]] },
      tail:   { rot: [[0, 14], [0.36, -16], [0.72, 14]] },
    },
  },
};

export function getAllCastSymbols() {
  return [buildElaraSymbol(), buildOrionSymbol(), buildLumaSymbol()];
}

export function getCastAnimations() {
  return STARLIGHT_ANIMATIONS;
}
