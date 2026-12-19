/**
 * Snow White — Paper-Cut Silhouette & Song-of-the-Sea Folk-Art Cinema Cast Pack
 * (`packs/papercut-cast/snow-white-papercut.mjs`)
 *
 * Inspired by Lotte Reiniger, Michel Ocelot (Princes & Princesses),
 * Tomm Moore (Song of the Sea / Wolfwalkers), and Harry Potter's "Tale of the Three Brothers":
 *  - Sculpted theatrical SIDE-PROFILE silhouettes (delicate nose, lips, chin, lashes — ZERO stiff cartoon ovals!)
 *  - Backlit rim-light gold/ivory/crimson filigree contours that pop against atmospheric diorama skies
 *  - Flowing Gothic drapery, capes, hair ribbons with Wave secondary physics
 *  - Full 12-bone articulated dual-arm & stride-leg skeletal rigs + dramatic theatrical acting motions
 */

const solid = (c) => ({ kind: "solid", color: c });
const linGrad = (x0, y0, x1, y1, c0, c1) => ({ kind: "linear_gradient", start: [x0, y0], end: [x1, y1], color_start: c0, color_end: c1 });
const radGrad = (cx, cy, r, c0, c1) => ({ kind: "radial_gradient", center: [cx, cy], radius: r, color_inner: c0, color_outer: c1 });

function layer(id, d, fill, z, extra = {}) {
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

/**
 * Builds a sculpted theatrical side-profile storybook figure (facing RIGHT by default).
 * Every figure has an unmistakable fairy-tale silhouette, luminous rim-light edge,
 * flowing hair/cloak secondary motion, and articulated dual arms + legs.
 */
function buildPaperCutCharacter({
  id,
  speaker,
  scaleH = 1.0,
  silhouette = [18, 16, 30, 255],
  silhouetteLight = [42, 36, 62, 255],
  rimColor = [248, 214, 134, 225],
  accent = [224, 46, 68, 255],
  skinProfile = [252, 236, 224, 255],
  gown = false,
  crown = "none", // "gentle" | "jagged" | "prince" | "none"
  hood = false,
  hairRibbon = false,
  dwarfHat = false,
  beard = false,
  cloak = false,
  eyeGlow = null,
}) {
  const f = (n) => Number((n * scaleH).toFixed(1));
  const L = [];
  const add = (lid, d, fill, z, extra) => L.push(layer(lid, d, fill, z, extra));
  const rimStroke = { color: rimColor, width: 2.2, ink: false };

  // Soft ground contact shadow
  add("shadow", "M -64,-3 C -64,-11 64,-11 64,-3 C 64,5 -64,5 -64,-3 Z",
    radGrad(0, -3, 64, [6, 6, 14, 135], [6, 6, 14, 0]), 0);

  // Flowing Gothic Cloak / Cape (with Wave deform + gold filigree hem)
  if (cloak) {
    add("cloak_main",
      `M -10,${f(-238)} C -58,${f(-190)} -98,${f(-102)} -118,${f(-14)} C -64,${f(-4)} -16,${f(-8)} 18,${f(-18)} C 8,${f(-92)} 10,${f(-172)} 12,${f(-234)} Z`,
      linGrad(-110, f(-230), 16, f(-10), silhouetteLight, silhouette), 1,
      { bone: "cloak", stroke: rimStroke, deforms: [{ kind: "wave", amplitude: 5.5, frequency: 1.3, speed: 2.0, vertical: false }] });
    add("cloak_filigree",
      `M -114,${f(-22)} C -64,${f(-12)} -18,${f(-16)} 16,${f(-24)}`,
      null, 2, { bone: "cloak", stroke: { color: rimColor, width: 3.0, ink: false } });
  }

  // Flowing side-profile hair waves (independent hair_flow bone + Wave deform!)
  if (!dwarfHat && !hood) {
    add("hair_stream",
      `M -14,${f(-304)} C -56,${f(-288)} -82,${f(-232)} -76,${f(-164)} C -52,${f(-174)} -34,${f(-160)} -20,${f(-148)} C -12,${f(-196)} -8,${f(-250)} -4,${f(-298)} Z`,
      linGrad(-76, f(-304), -8, f(-148), silhouetteLight, silhouette), 2,
      { bone: "hair_flow", stroke: { color: rimColor, width: 1.6, ink: false }, deforms: [{ kind: "wave", amplitude: 4.5, frequency: 1.6, speed: 2.3, vertical: false }] });
  }

  // Articulated Back Arm (arm_l -> forearm_l, visible forward/outward in side profile!)
  add("arm_l_upper",
    `M 4,${f(-230)} C 18,${f(-212)} 28,${f(-192)} 22,${f(-178)} C 14,${f(-174)} 4,${f(-184)} -4,${f(-208)} Z`,
    solid(silhouetteLight), 3, { bone: "arm_l", stroke: { color: rimColor, width: 1.5, ink: false } });
  add("arm_l_fore",
    `M 20,${f(-182)} C 40,${f(-170)} 56,${f(-158)} 66,${f(-152)} C 62,${f(-144)} 42,${f(-154)} 14,${f(-170)} Z`,
    solid(silhouetteLight), 3, { bone: "forearm_l", stroke: { color: rimColor, width: 1.5, ink: false } });
  add("hand_l_grace",
    `M 64,${f(-154)} C 74,${f(-158)} 82,${f(-154)} 84,${f(-148)} C 76,${f(-146)} 68,${f(-146)} 62,${f(-150)} Z`,
    solid(skinProfile), 4, { bone: "forearm_l" });

  // Lower Body: Sweeping Paper-Cut Gown OR Articulated Stride Legs
  if (gown) {
    add("foot_l", `M -16,${f(-16)} L 2,${f(-16)} L 12,${f(-2)} L -18,${f(-2)} Z`, solid(silhouette), 4, { bone: "leg_l" });
    add("foot_r", `M 6,${f(-16)} L 24,${f(-16)} L 36,${f(-2)} L 4,${f(-2)} Z`, solid(silhouetteLight), 4, { bone: "leg_r" });
    add("gown_skirt",
      `M -20,${f(-166)} C -44,${f(-112)} -76,${f(-48)} -88,${f(-8)} C -30,${f(2)} 34,${f(2)} 76,${f(-10)} C 54,${f(-56)} 32,${f(-114)} 20,${f(-166)} Z`,
      linGrad(-60, f(-166), 60, f(-8), silhouette, silhouetteLight), 6,
      { bone: "hip", stroke: rimStroke });
    // Folk-art geometric golden embroidery band at skirt hem
    add("gown_embroidery",
      `M -78,${f(-24)} C -26,${f(-14)} 26,${f(-14)} 68,${f(-24)} M -64,${f(-42)} C -20,${f(-34)} 20,${f(-34)} 54,${f(-42)}`,
      null, 7, { bone: "hip", stroke: { color: rimColor, width: 2.0, ink: false } });
    // Luminous accent sash ribbon flowing from waist
    add("waist_sash",
      `M -22,${f(-168)} L 22,${f(-168)} L 20,${f(-154)} L -22,${f(-154)} Z M -18,${f(-156)} C -36,${f(-118)} -54,${f(-86)} -64,${f(-52)} L -52,${f(-50)} C -40,${f(-84)} -24,${f(-114)} -10,${f(-154)} Z`,
      solid(accent), 8, { bone: "hip" });
  } else {
    add("leg_l_shape", `M -14,${f(-136)} L 2,${f(-136)} L -6,${f(-12)} L -24,${f(-12)} Z`, solid(silhouette), 4, { bone: "leg_l", stroke: { color: rimColor, width: 1.3, ink: false } });
    add("boot_l", `M -24,${f(-22)} L -4,${f(-22)} L 12,${f(-2)} L -26,${f(-2)} Z`, solid(silhouetteLight), 5, { bone: "leg_l" });
    add("leg_r_shape", `M 2,${f(-136)} L 18,${f(-136)} L 26,${f(-12)} L 8,${f(-12)} Z`, solid(silhouetteLight), 6, { bone: "leg_r", stroke: { color: rimColor, width: 1.5, ink: false } });
    add("boot_r", `M 6,${f(-22)} L 26,${f(-22)} L 42,${f(-2)} L 4,${f(-2)} Z`, solid(silhouetteLight), 7, { bone: "leg_r", stroke: { color: rimColor, width: 1.4, ink: false } });
    // Tailored tunic hip/pelvis skirt & belt sealing waist (-168) to thighs (-116)
    add("tunic_pelvis", `M -22,${f(-168)} L 22,${f(-168)} L 28,${f(-116)} C 10,${f(-110)} -10,${f(-110)} -28,${f(-116)} Z`, linGrad(-24, f(-168), 24, f(-116), silhouette, silhouetteLight), 8, { bone: "hip", stroke: rimStroke });
    add("tunic_belt", `M -23,${f(-168)} L 23,${f(-168)} L 23,${f(-156)} L -23,${f(-156)} Z`, solid(accent), 9, { bone: "hip" });
  }

  // Sculpted Side-Profile Torso (slender waist, curved chest/back, high royal collar)
  add("torso_silhouette",
    `M -22,${f(-238)} C -6,${f(-246)} 14,${f(-242)} 24,${f(-228)} C 28,${f(-204)} 22,${f(-182)} 18,${f(-164)} L -20,${f(-164)} C -26,${f(-186)} -28,${f(-214)} -22,${f(-238)} Z`,
    linGrad(-24, f(-242), 26, f(-164), silhouette, silhouetteLight), 9,
    { bone: "torso", stroke: rimStroke });
  // High upturned royal collar (signature Lotte Reiniger / Gothic fairytale silhouette!)
  if (gown || crown === "jagged" || crown === "gentle") {
    add("royal_collar",
      `M -24,${f(-236)} C -44,${f(-260)} -48,${f(-288)} -30,${f(-298)} C -24,${f(-274)} -16,${f(-254)} -10,${f(-238)} Z`,
      solid(accent), 10, { bone: "torso", stroke: rimStroke });
  }

  // Sculpted Side-Profile Head (TRUE graceful fairy-tale profile facing RIGHT: forehead -> delicate nose -> lips -> chin -> slender neck!)
  const hy = -286;
  add("neck_profile", `M -10,${f(-258)} L 10,${f(-258)} L 12,${f(-232)} L -12,${f(-232)} Z`, solid(skinProfile), 11, { bone: "head" });
  add("head_profile",
    `M -26,${f(hy)} C -26,${f(hy - 32)} 18,${f(hy - 34)} 24,${f(hy - 10)} L 33,${f(hy + 4)} L 25,${f(hy + 8)} L 28,${f(hy + 14)} L 23,${f(hy + 18)} C 22,${f(hy + 28)} 12,${f(hy + 34)} -2,${f(hy + 32)} C -18,${f(hy + 30)} -26,${f(hy + 18)} -26,${f(hy)} Z`,
    linGrad(-26, f(hy - 20), 32, f(hy + 26), silhouetteLight, skinProfile), 13,
    { bone: "head", stroke: { color: rimColor, width: 1.8, ink: false } });
  // Sculpted side-profile hair cap
  add("hair_cap",
    `M -30,${f(hy + 4)} C -34,${f(hy - 38)} -4,${f(hy - 46)} 18,${f(hy - 34)} C 28,${f(hy - 28)} 30,${f(hy - 16)} 22,${f(hy - 12)} C 8,${f(hy - 22)} -8,${f(hy - 14)} -14,${f(hy + 8)} C -22,${f(hy + 12)} -28,${f(hy + 10)} -30,${f(hy + 4)} Z`,
    solid(silhouette), 15, { bone: "head", stroke: { color: rimColor, width: 1.5, ink: false } });

  // Delicate side-profile eyelash & optional glowing eye (for Evil Queen / dramatic close-ups)
  if (eyeGlow) {
    add("eye_glow", `M 12,${f(hy - 4)} C 16,${f(hy - 8)} 22,${f(hy - 7)} 24,${f(hy - 3)} C 20,${f(hy)} 14,${f(hy)} 12,${f(hy - 4)} Z`, solid(eyeGlow), 16, { bone: "head" });
  } else {
    add("eye_lash_profile", `M 12,${f(hy - 4)} Q 19,${f(hy - 9)} 24,${f(hy - 4)}`, null, 16, { bone: "head", stroke: { color: silhouette, width: 2.2, ink: false } });
  }

  // Headpieces & Signature Silhouettes
  if (crown === "gentle") {
    add("crown_gentle", `M -16,${f(hy - 36)} L -12,${f(hy - 62)} L 0,${f(hy - 46)} L 8,${f(hy - 68)} L 16,${f(hy - 46)} L 24,${f(hy - 58)} L 20,${f(hy - 34)} Z`,
      linGrad(0, f(hy - 68), 0, f(hy - 34), [255, 232, 138, 255], [198, 142, 42, 255]), 18, { bone: "head", stroke: rimStroke });
  } else if (crown === "jagged") {
    add("crown_jagged", `M -22,${f(hy - 34)} L -28,${f(hy - 82)} L -6,${f(hy - 50)} L 6,${f(hy - 96)} L 16,${f(hy - 50)} L 32,${f(hy - 78)} L 22,${f(hy - 32)} Z`,
      linGrad(0, f(hy - 96), 0, f(hy - 32), [255, 214, 96, 255], [166, 98, 26, 255]), 18, { bone: "head", stroke: rimStroke });
  } else if (crown === "prince") {
    add("crown_prince", `M -16,${f(hy - 36)} L -8,${f(hy - 56)} L 4,${f(hy - 44)} L 14,${f(hy - 60)} L 22,${f(hy - 34)} Z`,
      solid([248, 212, 98, 255]), 18, { bone: "head" });
  }
  if (hairRibbon) {
    add("crimson_ribbon",
      `M -16,${f(hy - 34)} C -36,${f(hy - 56)} -12,${f(hy - 66)} 0,${f(hy - 44)} C 10,${f(hy - 62)} 32,${f(hy - 54)} 14,${f(hy - 34)} Z M -14,${f(hy - 34)} C -44,${f(hy - 22)} -66,${f(hy + 2)} -82,${f(hy + 18)} L -70,${f(hy + 26)} C -52,${f(hy + 8)} -32,${f(hy - 12)} -10,${f(hy - 26)} Z`,
      solid(accent), 18, { bone: "hair_flow", stroke: rimStroke });
  }
  if (hood) {
    add("peddler_hood",
      `M -46,${f(hy + 44)} C -54,${f(hy - 38)} -16,${f(hy - 64)} 26,${f(hy - 44)} C 42,${f(hy - 34)} 44,${f(hy - 16)} 32,${f(hy - 12)} C 10,${f(hy - 28)} -12,${f(hy - 14)} -16,${f(hy + 38)} Z`,
      solid(silhouette), 19, { bone: "head", stroke: rimStroke });
  }
  if (dwarfHat) {
    add("dwarf_hat",
      `M -34,${f(hy - 14)} C -46,${f(hy - 78)} 2,${f(hy - 106)} 44,${f(hy - 72)} C 16,${f(hy - 56)} 28,${f(hy - 28)} 26,${f(hy - 14)} Z`,
      solid(accent), 19, { bone: "head", stroke: rimStroke });
  }
  if (beard) {
    add("dwarf_beard",
      `M -10,${f(hy + 12)} C -12,${f(hy + 58)} 12,${f(hy + 74)} 26,${f(hy + 64)} C 34,${f(hy + 46)} 30,${f(hy + 20)} 22,${f(hy + 10)} Z`,
      solid([236, 232, 224, 255]), 17, { bone: "head", stroke: { color: rimColor, width: 1.4, ink: false } });
  }

  // Articulated Front Arm (arm_r -> forearm_r -> graceful hand + props)
  add("arm_r_upper",
    `M -4,${f(-228)} C -14,${f(-208)} -10,${f(-186)} 2,${f(-174)} C 10,${f(-172)} 16,${f(-182)} 10,${f(-206)} Z`,
    solid(silhouette), 12, { bone: "arm_r", stroke: rimStroke });
  add("arm_r_fore",
    `M 2,${f(-176)} C 18,${f(-162)} 38,${f(-152)} 54,${f(-146)} C 52,${f(-136)} 30,${f(-146)} -2,${f(-164)} Z`,
    solid(silhouette), 12, { bone: "forearm_r", stroke: rimStroke });
  add("hand_r_grace",
    `M 52,${f(-148)} C 62,${f(-154)} 72,${f(-150)} 74,${f(-142)} C 66,${f(-138)} 56,${f(-138)} 50,${f(-144)} Z`,
    solid(skinProfile), 13, { bone: "forearm_r" });

  // Hand Props locked to forearm_r
  const addProp = (pid, v, d, fill, z) => add(pid, d, fill, z, { bone: "forearm_r", slot: "prop", slot_variant: v });
  addProp("p_needle", "needle", `M 64,${f(-146)} L 106,${f(-164)} L 108,${f(-160)} L 66,${f(-142)} Z`, solid([255, 234, 152, 255]), 22);
  addProp("p_sword", "sword", `M 66,${f(-146)} L 154,${f(-178)} L 164,${f(-168)} L 70,${f(-138)} Z`, linGrad(66, f(-178), 164, f(-138), [242, 248, 255, 255], [142, 162, 188, 255]), 22);
  addProp("p_lantern_glow", "lantern", `M 42,${f(-116)} C 42,${f(-144)} 94,${f(-144)} 94,${f(-116)} C 94,${f(-88)} 42,${f(-88)} 42,${f(-116)} Z`, radGrad(68, f(-116), 28, [255, 242, 166, 210], [255, 168, 52, 0]), 21);
  addProp("p_lantern", "lantern", `M 58,${f(-134)} L 78,${f(-134)} L 74,${f(-100)} L 62,${f(-100)} Z`, solid([255, 232, 122, 255]), 22);
  addProp("p_apple_glow", "apple", `M 44,${f(-148)} C 44,${f(-176)} 98,${f(-176)} 98,${f(-148)} C 98,${f(-120)} 44,${f(-120)} 44,${f(-148)} Z`, radGrad(71, f(-148), 28, [122, 255, 148, 170], [122, 255, 148, 0]), 21);
  addProp("p_apple_r", "apple", `M 71,${f(-162)} C 58,${f(-164)} 52,${f(-150)} 56,${f(-138)} C 60,${f(-130)} 68,${f(-128)} 71,${f(-132)} Z`, solid([238, 36, 56, 255]), 22);
  addProp("p_apple_w", "apple", `M 71,${f(-162)} C 84,${f(-164)} 90,${f(-150)} 86,${f(-138)} C 82,${f(-130)} 74,${f(-128)} 71,${f(-132)} Z`, solid([254, 250, 238, 255]), 22);
  addProp("p_bouquet", "bouquet", `M 56,${f(-152)} C 52,${f(-174)} 88,${f(-174)} 82,${f(-150)} C 74,${f(-140)} 62,${f(-140)} 56,${f(-152)} Z`, solid([242, 76, 108, 255]), 22);

  return {
    id,
    duration: 4,
    auto_lip_sync: false,
    ...(speaker ? { lip_sync_speaker: speaker } : {}),
    default_slots: { expression: "neutral", prop: "none" },
    skeleton: {
      standard: "vectorfilm.papercut-rig/v1",
      auto_breath: true,
      bones: [
        { id: "root",      parent: null,    x: 0,   y: 0,       rot: 0, len: 16 },
        { id: "hip",       parent: "root",  x: 0,   y: f(-132), rot: 0, len: 24 },
        { id: "leg_l",     parent: "hip",   x: -8,  y: 0,       rot: 0, len: f(126) },
        { id: "leg_r",     parent: "hip",   x: 10,  y: 0,       rot: 0, len: f(126) },
        { id: "torso",     parent: "hip",   x: 0,   y: f(-32),  rot: 0, len: 74 },
        { id: "cloak",     parent: "torso", x: -10, y: f(-68),  rot: 0, len: f(190) },
        { id: "head",      parent: "torso", x: 0,   y: f(-96),  rot: 0, len: 42 },
        { id: "hair_flow", parent: "head",  x: -14, y: f(-16),  rot: 0, len: f(130) },
        { id: "arm_l",     parent: "torso", x: 4,   y: f(-66),  rot: 0, len: f(48) },
        { id: "forearm_l", parent: "arm_l", x: 16,  y: f(44),   rot: 0, len: f(46) },
        { id: "arm_r",     parent: "torso", x: -4,  y: f(-64),  rot: 0, len: f(48) },
        { id: "forearm_r", parent: "arm_r", x: 6,   y: f(48),   rot: 0, len: f(48) },
      ],
    },
    default_rig_params: { auto_blink: 0 },
    layers: L,
  };
}

export const PAPERCUT_ANIMATIONS = {
  sew_prick: {
    duration: 3.0, loop: false,
    bones: {
      torso:     { rot: [[0, 10], [1.4, 14], [1.8, -6, "back_out"], [3.0, 2]] },
      head:      { rot: [[0, 12], [1.4, 15], [1.8, -10, "back_out"], [3.0, -4]] },
      hair_flow: { rot: [[0, 8], [1.8, -16], [3.0, 4]] },
      arm_r:     { rot: [[0, -18], [1.4, -26], [1.8, -72, "back_out"], [3.0, -48]] },
      forearm_r: { rot: [[0, -24], [1.4, -32], [1.8, -68], [3.0, -42]] },
      arm_l:     { rot: [[0, -14], [1.4, -20], [1.8, -46], [3.0, -24]] },
      forearm_l: { rot: [[0, -20], [1.8, -52], [3.0, -28]] },
    },
  },
  queen_command: {
    duration: 2.2, loop: true,
    bones: {
      torso:     { rot: [[0, -6], [0.6, 10, "back_out"], [1.6, 6], [2.2, -6]] },
      head:      { rot: [[0, -4], [0.6, -12], [2.2, -4]] },
      cloak:     { rot: [[0, -8], [0.8, 18, "ease_out"], [2.2, -8]] },
      arm_r:     { rot: [[0, -22], [0.55, -84, "back_out"], [1.6, -74], [2.2, -22]] },
      forearm_r: { rot: [[0, -28], [0.55, -10], [1.6, -14], [2.2, -28]] },
      arm_l:     { rot: [[0, -10], [0.55, -48, "ease_out"], [1.6, -36], [2.2, -10]] },
      forearm_l: { rot: [[0, -18], [0.55, -42], [2.2, -18]] },
    },
  },
  huntsman_mercy: {
    duration: 2.6, loop: false,
    bones: {
      torso:     { rot: [[0, 8], [1.1, 12], [2.2, -4, "ease_out"], [2.6, -2]] },
      head:      { rot: [[0, 2], [1.4, 14], [2.6, 10]] },
      cloak:     { rot: [[0, 12], [1.6, 4], [2.6, 2]] },
      arm_r:     { rot: [[0, -68], [0.9, -74], [2.2, 18, "ease_in_out"], [2.6, 22]] },
      forearm_r: { rot: [[0, -18], [0.9, -12], [2.2, 14], [2.6, 16]] },
      arm_l:     { rot: [[0, -24], [1.8, -52], [2.6, -42]] },
    },
  },
  flee_run: {
    duration: 0.56, loop: true,
    bones: {
      hip:       { y:   [[0, 0], [0.14, -14], [0.28, 2], [0.42, -14], [0.56, 0]] },
      torso:     { rot: [[0, 18], [0.28, 24], [0.56, 18]] },
      head:      { rot: [[0, -12], [0.28, -18], [0.56, -12]] },
      hair_flow: { rot: [[0, 28], [0.28, 42], [0.56, 28]] },
      cloak:     { rot: [[0, 26], [0.28, 38], [0.56, 26]] },
      arm_l:     { rot: [[0, 44], [0.28, -56], [0.56, 44]] },
      forearm_l: { rot: [[0, -48], [0.28, -72], [0.56, -48]] },
      arm_r:     { rot: [[0, -56], [0.28, 44], [0.56, -56]] },
      forearm_r: { rot: [[0, -68], [0.28, -42], [0.56, -68]] },
      leg_l:     { rot: [[0, 38], [0.28, -38], [0.56, 38]] },
      leg_r:     { rot: [[0, -38], [0.28, 38], [0.56, -38]] },
    },
  },
  lantern_march: {
    duration: 0.76, loop: true,
    bones: {
      hip:       { y:   [[0, 0], [0.19, -8], [0.38, 1], [0.57, -8], [0.76, 0]] },
      torso:     { rot: [[0, 6], [0.38, 11], [0.76, 6]] },
      arm_r:     { rot: [[0, -48], [0.38, -36], [0.76, -48]] },
      forearm_r: { rot: [[0, -24], [0.38, -16], [0.76, -24]] },
      arm_l:     { rot: [[0, 28], [0.38, -24], [0.76, 28]] },
      leg_l:     { rot: [[0, 26], [0.38, -26], [0.76, 26]] },
      leg_r:     { rot: [[0, -26], [0.38, 26], [0.76, -26]] },
    },
  },
  peddler_offer: {
    duration: 2.2, loop: true,
    bones: {
      torso:     { rot: [[0, 18], [1.1, 26], [2.2, 18]] },
      head:      { rot: [[0, -8], [1.1, -14], [2.2, -8]] },
      cloak:     { rot: [[0, 14], [1.1, 22], [2.2, 14]] },
      arm_r:     { rot: [[0, -42], [1.0, -76, "back_out"], [2.2, -42]] },
      forearm_r: { rot: [[0, -18], [1.0, -6], [2.2, -18]] },
      arm_l:     { rot: [[0, -16], [1.0, -38], [2.2, -16]] },
    },
  },
  poison_collapse: {
    duration: 2.6, loop: false,
    bones: {
      hip:       { y: [[0, 0], [1.2, 26], [2.4, 72, "ease_in"]], rot: [[0, 0], [1.2, -24], [2.4, -84, "ease_in"]] },
      torso:     { rot: [[0, 4], [0.8, -12], [2.4, 10]] },
      head:      { rot: [[0, -6], [1.0, -18], [2.4, 14]] },
      hair_flow: { rot: [[0, 6], [1.6, 26], [2.4, 18]] },
      arm_r:     { rot: [[0, -42], [0.8, -68], [2.4, 18]] },
      arm_l:     { rot: [[0, -24], [0.8, -54], [2.4, 22]] },
    },
  },
  coffin_sleep: {
    duration: 3.0, loop: true,
    bones: {
      hip:   { y: [[0, 68], [1.5, 66], [3.0, 68]], rot: [[0, -88], [3.0, -88]] },
      head:  { rot: [[0, 6], [3.0, 6]] },
      arm_r: { rot: [[0, -26], [3.0, -26]] },
      arm_l: { rot: [[0, -22], [3.0, -22]] },
    },
  },
  dawn_rise: {
    duration: 2.8, loop: false,
    bones: {
      hip:       { y: [[0, 68], [1.4, 22], [2.6, 0, "back_out"]], rot: [[0, -88], [1.4, -26], [2.6, 0, "back_out"]] },
      head:      { rot: [[0, 12], [1.6, -12], [2.6, -4]] },
      hair_flow: { rot: [[0, 22], [1.8, -10], [2.6, 6]] },
      arm_r:     { rot: [[0, -24], [1.5, -78, "ease_out"], [2.6, -34]] },
      arm_l:     { rot: [[0, -20], [1.5, -68, "ease_out"], [2.6, -28]] },
    },
  },
  prince_kneel: {
    duration: 2.8, loop: true,
    bones: {
      hip:       { y: [[0, 24], [1.4, 20], [2.8, 24]] },
      torso:     { rot: [[0, 14], [1.4, 18], [2.8, 14]] },
      cloak:     { rot: [[0, 16], [1.4, 24], [2.8, 16]] },
      arm_r:     { rot: [[0, -48], [1.4, -68, "ease_out"], [2.8, -48]] },
      forearm_r: { rot: [[0, -20], [1.4, -10], [2.8, -20]] },
      arm_l:     { rot: [[0, -22], [1.4, -38], [2.8, -22]] },
    },
  },
  flame_spin: {
    duration: 0.64, loop: true,
    bones: {
      hip:       { y: [[0, 4], [0.16, -22], [0.32, 4], [0.48, -22], [0.64, 4]], rot: [[0, -14], [0.32, 14], [0.64, -14]] },
      cloak:     { rot: [[0, -28], [0.32, 34], [0.64, -28]] },
      arm_r:     { rot: [[0, -124], [0.32, -32], [0.64, -124]] },
      forearm_r: { rot: [[0, -48], [0.32, -72], [0.64, -48]] },
      arm_l:     { rot: [[0, -32], [0.32, -124], [0.64, -32]] },
      leg_l:     { rot: [[0, 40], [0.32, -40], [0.64, 40]] },
      leg_r:     { rot: [[0, -40], [0.32, 40], [0.64, -40]] },
    },
  },
  royal_unite: {
    duration: 2.2, loop: true,
    bones: {
      hip:       { y: [[0, 0], [1.1, -6], [2.2, 0]] },
      torso:     { rot: [[0, -2], [1.1, 4], [2.2, -2]] },
      cloak:     { rot: [[0, 6], [1.1, 16], [2.2, 6]] },
      hair_flow: { rot: [[0, 6], [1.1, 14], [2.2, 6]] },
      arm_r:     { rot: [[0, -48], [1.1, -78, "ease_out"], [2.2, -48]] },
      forearm_r: { rot: [[0, -20], [1.1, -12], [2.2, -20]] },
      arm_l:     { rot: [[0, -28], [1.1, -54], [2.2, -28]] },
    },
  },
  idle: {
    duration: 2.8, loop: true,
    bones: {
      torso:     { rot: [[0, 0], [1.4, 3], [2.8, 0]] },
      head:      { rot: [[0, -2], [1.4, 3], [2.8, -2]] },
      hair_flow: { rot: [[0, 3], [1.6, -3], [2.8, 3]] },
      cloak:     { rot: [[0, 2], [1.6, -3], [2.8, 2]] },
      arm_r:     { rot: [[0, -18], [1.4, -32], [2.8, -18]] },
      arm_l:     { rot: [[0, -12], [1.4, -24], [2.8, -12]] },
    },
  },
};

export function getAllCastSymbols() {
  return [
    buildPaperCutCharacter({
      id: "mother_queen", speaker: "mother", gown: true, crown: "gentle", cloak: true,
      silhouette: [26, 22, 46, 255], silhouetteLight: [64, 48, 92, 255],
      rimColor: [252, 224, 152, 235], accent: [196, 48, 72, 255], skinProfile: [252, 236, 224, 255],
    }),
    buildPaperCutCharacter({
      id: "evil_queen", speaker: "queen", scaleH: 1.06, gown: true, crown: "jagged", cloak: true,
      silhouette: [16, 10, 28, 255], silhouetteLight: [48, 20, 74, 255],
      rimColor: [248, 198, 86, 240], accent: [152, 22, 54, 255], skinProfile: [242, 226, 228, 255],
      eyeGlow: [122, 255, 222, 255],
    }),
    buildPaperCutCharacter({
      id: "snow_white", speaker: "snow_white", scaleH: 0.94, gown: true, hairRibbon: true,
      silhouette: [24, 36, 76, 255], silhouetteLight: [56, 84, 148, 255],
      rimColor: [255, 232, 148, 240], accent: [228, 38, 62, 255], skinProfile: [255, 244, 236, 255],
    }),
    buildPaperCutCharacter({
      id: "huntsman", speaker: "huntsman", scaleH: 1.04, cloak: true,
      silhouette: [18, 34, 32, 255], silhouetteLight: [44, 76, 62, 255],
      rimColor: [198, 234, 255, 225], accent: [176, 108, 48, 255], skinProfile: [232, 198, 174, 255],
    }),
    buildPaperCutCharacter({
      id: "dwarf", speaker: "dwarf", scaleH: 0.72, dwarfHat: true, beard: true,
      silhouette: [28, 24, 38, 255], silhouetteLight: [64, 52, 74, 255],
      rimColor: [255, 212, 118, 235], accent: [204, 72, 48, 255], skinProfile: [242, 206, 182, 255],
    }),
    buildPaperCutCharacter({
      id: "peddler", speaker: "queen", scaleH: 0.96, gown: true, hood: true, cloak: true,
      silhouette: [14, 12, 22, 255], silhouetteLight: [38, 30, 48, 255],
      rimColor: [132, 255, 152, 220], accent: [128, 36, 52, 255], skinProfile: [214, 194, 180, 255],
      eyeGlow: [128, 255, 148, 255],
    }),
    buildPaperCutCharacter({
      id: "prince", speaker: "prince", scaleH: 1.04, crown: "prince", cloak: true,
      silhouette: [22, 34, 68, 255], silhouetteLight: [54, 78, 134, 255],
      rimColor: [255, 232, 156, 240], accent: [214, 46, 68, 255], skinProfile: [248, 220, 200, 255],
    }),
  ];
}

export function getCastAnimations() {
  return PAPERCUT_ANIMATIONS;
}
