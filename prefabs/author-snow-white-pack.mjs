/**
 * VF-Framework v2 — Snow White Complete Multiplane & World-State Storybook Prefab Pack
 * (`prefabs/author-snow-white-pack.mjs`)
 *
 * Generates standalone W3C `.svg` + `prefab.json` files under `prefabs/storybook/`:
 *  - 7 Actor Prefabs (including `snow_white_supine` horizontal gravity-draped sleeping/awakening form,
 *    `peddler_hag` disguised crone form, `royal_huntsman`, `snow_white`, `royal_queen`, `mirror_spirit`,
 *    `forest_dwarf`, `noble_prince` -> 8 actor prefabs total!)
 *  - 1 Sandwich Setpiece (`crystal_coffin`: carved marble-velvet base `back.svg` + translucent faceted
 *    glass canopy `front.svg` wrapping around the supine sleeping princess!)
 *  - 2 Symbolic Macro ECU Props (`poisoned_apple_macro`, `fallen_apple_macro`)
 *  - 8 Multiplane 5-Layer Parallax Stages (`data-parallax="0.15..1.38"` with overscan & foreground occluders,
 *    indoor/outdoor separation, and parent-locked light beams!)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function writePrefab(relDir, manifest, svgMap) {
  const dir = path.join(__dirname, relDir);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "prefab.json"), JSON.stringify(manifest, null, 2), "utf8");
  for (const [name, content] of Object.entries(svgMap)) {
    fs.writeFileSync(path.join(dir, name), content.trim() + "\n", "utf8");
  }
}

function buildMouthVisemeSvg(mx, my, lipHex = "#c93b5b", scale = 1.0) {
  const w = (v) => Number((v * scale).toFixed(2));
  return `
  <g transform="translate(${mx},${my})">
    <path id="mouth_X" data-slot="mouth" data-variant="X" data-role="mouth"
          d="M ${w(-7)},0 C ${w(-2)},${w(2.6)} ${w(3)},${w(2.6)} ${w(8)},0"
          fill="none" stroke="${lipHex}" stroke-width="${w(2.4)}" />
    <path id="mouth_A" data-slot="mouth" data-variant="A" data-role="mouth"
          d="M ${w(-6.5)},${w(0.4)} L ${w(7.5)},${w(0.4)}"
          fill="none" stroke="${lipHex}" stroke-width="${w(2.8)}" />
    <g data-slot="mouth" data-variant="B" data-role="mouth">
      <path id="mouth_B_in" d="M ${w(-7)},${w(-1.5)} C ${w(-2)},${w(-3.4)} ${w(3)},${w(-3.4)} ${w(8)},${w(-1.5)} C ${w(7)},${w(5.0)} ${w(-6)},${w(5.0)} ${w(-7)},${w(-1.5)} Z"
            fill="#561024" stroke="${lipHex}" stroke-width="${w(2.1)}" />
      <rect id="mouth_B_teeth" x="${w(-5)}" y="${w(-1.4)}" width="${w(11)}" height="${w(2.4)}" fill="#fffaf5" />
    </g>
    <g data-slot="mouth" data-variant="C" data-role="mouth">
      <path id="mouth_C_in" d="M ${w(-8)},${w(-2.4)} C ${w(-2)},${w(-4.8)} ${w(4)},${w(-4.8)} ${w(9)},${w(-2.4)} C ${w(8)},${w(8.4)} ${w(-7)},${w(8.4)} ${w(-8)},${w(-2.4)} Z"
            fill="#4a0d20" stroke="${lipHex}" stroke-width="${w(2.2)}" />
      <rect id="mouth_C_teeth" x="${w(-5.5)}" y="${w(-2.2)}" width="${w(12)}" height="${w(3.0)}" fill="#fffdf9" />
    </g>
    <g data-slot="mouth" data-variant="D" data-role="mouth">
      <path id="mouth_D_in" d="M ${w(-9)},${w(-3.2)} C ${w(-2)},${w(-6.4)} ${w(4)},${w(-6.4)} ${w(10)},${w(-3.2)} C ${w(9.5)},${w(12.6)} ${w(-8.5)},${w(12.6)} ${w(-9)},${w(-3.2)} Z"
            fill="#3d0919" stroke="${lipHex}" stroke-width="${w(2.4)}" />
      <rect id="mouth_D_teeth" x="${w(-6)}" y="${w(-3.0)}" width="${w(13)}" height="${w(3.4)}" fill="#ffffff" />
      <ellipse id="mouth_D_tongue" cx="${w(0.5)}" cy="${w(7.8)}" rx="${w(5.4)}" ry="${w(3.0)}" fill="#e86f88" />
    </g>
    <g data-slot="mouth" data-variant="E" data-role="mouth">
      <ellipse id="mouth_E_in" cx="${w(0.5)}" cy="${w(2.8)}" rx="${w(5.8)}" ry="${w(6.4)}"
               fill="#420b1c" stroke="${lipHex}" stroke-width="${w(2.3)}" />
      <ellipse id="mouth_E_tongue" cx="${w(0.5)}" cy="${w(6.2)}" rx="${w(3.6)}" ry="${w(2.2)}" fill="#e86f88" />
    </g>
    <g data-slot="mouth" data-variant="F" data-role="mouth">
      <path id="mouth_F_in" d="M ${w(-7.5)},${w(-1.2)} L ${w(8.5)},${w(-1.2)} C ${w(7)},${w(4.2)} ${w(-6)},${w(4.2)} ${w(-7.5)},${w(-1.2)} Z"
            fill="#4d0e22" stroke="${lipHex}" stroke-width="${w(2.0)}" />
      <rect id="mouth_F_teeth" x="${w(-5.5)}" y="${w(-1.0)}" width="${w(12)}" height="${w(2.8)}" fill="#ffffff" />
    </g>
  </g>`;
}

function standardStageAnchors16x9(groundY = 580, extra = {}) {
  return {
    entry_left: { pos: [175, groundY], scale: 0.94, z: 10, facing: "right" },
    slot_left: { pos: [435, groundY], scale: 0.98, z: 12, facing: "right" },
    center: { pos: [640, groundY], scale: 0.98, z: 12, facing: "right" },
    slot_right: { pos: [835, groundY], scale: 0.98, z: 12, facing: "left" },
    exit_right: { pos: [1100, groundY], scale: 0.94, z: 10, facing: "right" },
    focal_prop: { pos: [640, 360], size: [300, 260] },
    ...extra,
  };
}

function standardStageAnchors9x16(groundY = 966, extra = {}) {
  return {
    entry_left: { pos: [115, groundY], scale: 0.90, z: 10, facing: "right" },
    slot_left: { pos: [235, groundY], scale: 0.95, z: 12, facing: "right" },
    center: { pos: [360, groundY], scale: 0.96, z: 12, facing: "right" },
    slot_right: { pos: [495, groundY], scale: 0.95, z: 12, facing: "left" },
    exit_right: { pos: [605, groundY], scale: 0.90, z: 10, facing: "right" },
    focal_prop: { pos: [360, 620], size: [260, 260] },
    ...extra,
  };
}

// ============================================================================
// 1A. ACTOR: snow_white (Standing Princess, linked via posture_forms -> snow_white_supine)
// ============================================================================
function buildSnowWhiteActor() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-120 -310 240 330">
  <defs>
    <linearGradient id="swSkirt" x1="0" y1="-130" x2="0" y2="-10">
      <stop offset="0%" stop-color="#f7d56a" />
      <stop offset="100%" stop-color="#d49e2a" />
    </linearGradient>
    <linearGradient id="swBodice" x1="-22" y1="-202" x2="22" y2="-122">
      <stop offset="0%" stop-color="#284c8f" />
      <stop offset="100%" stop-color="#182f5c" />
    </linearGradient>
    <linearGradient id="swCape" x1="0" y1="-196" x2="0" y2="-28">
      <stop offset="0%" stop-color="#9e1e36" />
      <stop offset="100%" stop-color="#5e0f20" />
    </linearGradient>
    <linearGradient id="swSkin" x1="-18" y1="-272" x2="20" y2="-208">
      <stop offset="0%" stop-color="#fff6f0" />
      <stop offset="100%" stop-color="#f0cfc2" />
    </linearGradient>
    <linearGradient id="swHair" x1="-24" y1="-282" x2="24" y2="-212">
      <stop offset="0%" stop-color="#2d2638" />
      <stop offset="100%" stop-color="#120e19" />
    </linearGradient>
    <radialGradient id="appleAura" cx="44" cy="-148" r="28">
      <stop offset="0%" stop-color="#ff6b6b" stop-opacity="0.55" />
      <stop offset="100%" stop-color="#ff6b6b" stop-opacity="0" />
    </radialGradient>
  </defs>

  <ellipse id="shadow" data-role="shadow" cx="0" cy="0" rx="48" ry="9" fill="rgba(10,12,24,0.45)" />
  <path id="back_cloak" data-role="back_cloak" data-deform="wind_gentle"
        d="M -22,-196 C -48,-154 -56,-88 -50,-22 L 48,-22 C 54,-88 46,-154 22,-196 Z" fill="url(#swCape)" />
  <path id="back_hair" data-role="back_hair"
        d="M -28,-254 C -36,-230 -34,-204 -20,-196 C -6,-192 10,-192 22,-198 C 32,-208 34,-232 24,-256 Z" fill="url(#swHair)" />

  <g data-slot="pose" data-variant="idle" data-role="legs">
    <path id="leg_i_l" d="M -12,-28 L -4,-28 L -5,-3 L -15,-3 Z" fill="#f0d5c8" />
    <path id="leg_i_r" d="M 4,-28 L 12,-28 L 14,-3 L 4,-3 Z" fill="#e5c4b5" />
    <ellipse id="shoe_i_l" cx="-10" cy="-2" rx="7" ry="3.5" fill="#7c4a26" />
    <ellipse id="shoe_i_r" cx="9" cy="-2" rx="7" ry="3.5" fill="#6b3e1e" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="legs">
    <path id="leg_wa_l" d="M -13,-28 L -4,-28 L -22,-4 L -31,-7 Z" fill="#f0d5c8" />
    <path id="leg_wa_r" d="M 4,-28 L 13,-28 L 26,-4 L 17,-1 Z" fill="#e5c4b5" />
    <ellipse id="shoe_wa_l" cx="-27" cy="-5" rx="7" ry="3.5" fill="#7c4a26" />
    <ellipse id="shoe_wa_r" cx="22" cy="-2" rx="7" ry="3.5" fill="#6b3e1e" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="legs">
    <path id="leg_wb_l" d="M -11,-28 L -3,-28 L 12,-3 L 2,-3 Z" fill="#f0d5c8" />
    <path id="leg_wb_r" d="M 3,-28 L 11,-28 L -9,-4 L -18,-6 Z" fill="#e5c4b5" />
    <ellipse id="shoe_wb_l" cx="8" cy="-2" rx="7" ry="3.5" fill="#7c4a26" />
    <ellipse id="shoe_wb_r" cx="-14" cy="-5" rx="7" ry="3.5" fill="#6b3e1e" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="legs">
    <path id="leg_g_l" d="M -12,-28 L -4,-28 L -5,-3 L -15,-3 Z" fill="#f0d5c8" />
    <path id="leg_g_r" d="M 4,-28 L 12,-28 L 14,-3 L 4,-3 Z" fill="#e5c4b5" />
    <ellipse id="shoe_g_l" cx="-10" cy="-2" rx="7" ry="3.5" fill="#7c4a26" />
    <ellipse id="shoe_g_r" cx="9" cy="-2" rx="7" ry="3.5" fill="#6b3e1e" />
  </g>
  <g data-slot="pose" data-variant="hold_light" data-role="legs">
    <path id="leg_h_l" d="M -12,-28 L -4,-28 L -5,-3 L -15,-3 Z" fill="#f0d5c8" />
    <path id="leg_h_r" d="M 4,-28 L 12,-28 L 14,-3 L 4,-3 Z" fill="#e5c4b5" />
    <ellipse id="shoe_h_l" cx="-10" cy="-2" rx="7" ry="3.5" fill="#7c4a26" />
    <ellipse id="shoe_h_r" cx="9" cy="-2" rx="7" ry="3.5" fill="#6b3e1e" />
  </g>

  <path id="skirt" data-role="lower_garment" data-deform="wind_gentle"
        d="M -20,-128 L 20,-128 C 44,-88 52,-48 48,-16 L -48,-16 C -52,-48 -44,-88 -20,-128 Z" fill="url(#swSkirt)" />
  <path id="skirt_shade_l" data-role="lower_garment"
        d="M -16,-126 L -4,-126 L -12,-16 L -32,-16 C -34,-50 -28,-88 -16,-126 Z" fill="rgba(164,110,20,0.24)" />
  <path id="skirt_hi_c" data-role="lower_garment"
        d="M -2,-126 L 10,-126 C 20,-88 22,-50 18,-16 L -4,-16 Z" fill="rgba(255,244,194,0.34)" />
  <path id="skirt_hem" data-role="lower_garment"
        d="M -46,-22 C -16,-12 16,-12 46,-22 L 48,-15 C 16,-5 -16,-5 -48,-15 Z" fill="#b87e1b" />

  <path id="neck" data-role="neck" d="M -7,-220 L 8,-220 L 9,-192 L -8,-192 Z" fill="url(#swSkin)" />
  <path id="neck_shadow" data-role="neck" d="M -7,-218 C -2,-210 4,-210 8,-218 L 8,-208 C 2,-204 -3,-204 -7,-208 Z" fill="rgba(176,120,110,0.38)" />

  <path id="collar_back" data-role="collar_back" d="M -26,-202 C -16,-218 16,-218 26,-202 L 16,-186 L -16,-186 Z" fill="#fffaf2" />
  <path id="bodice" data-role="torso_garment" d="M -23,-198 L 23,-198 L 19,-126 L -19,-126 Z" fill="url(#swBodice)" />
  <path id="bodice_trim" data-role="collar_front"
        d="M -16,-196 C -6,-182 6,-182 16,-196 L 19,-192 C 8,-174 -8,-174 -19,-192 Z" fill="#f5d26a" />
  <path id="waist_sash" data-role="collar_front"
        d="M -20,-134 C -6,-128 6,-128 20,-134 L 21,-126 C 6,-120 -6,-120 -21,-126 Z" fill="#c92a42" />

  <ellipse id="ear_l" data-role="head_base" cx="-20" cy="-240" rx="4.5" ry="7" fill="#ebd0c4" />
  <path id="head_base" data-role="head_base"
        d="M -21,-264 C -24,-242 -20,-222 -9,-214 C -1,-208 11,-208 18,-215 C 24,-225 25,-244 21,-263 C 14,-276 -15,-276 -21,-264 Z" fill="url(#swSkin)" />
  <ellipse id="blush_l" data-role="face_shading" cx="-7" cy="-232" rx="6.2" ry="3.4" fill="rgba(240,118,136,0.40)" />
  <ellipse id="blush_r" data-role="face_shading" cx="15" cy="-232" rx="5.2" ry="3.1" fill="rgba(240,118,136,0.40)" />

  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <path id="eye_l_bg" d="M -12,-244 C -8,-251 0,-251 4,-244 C 0,-239 -8,-239 -12,-244 Z" fill="#ffffff" />
    <path id="eye_r_bg" d="M 8,-244 C 12,-251 19,-251 21,-244 C 19,-239 12,-239 8,-244 Z" fill="#ffffff" />
    <ellipse id="iris_l" cx="-3.5" cy="-244" rx="4.2" ry="4.5" fill="#4f3524" />
    <ellipse id="iris_r" cx="15.0" cy="-244" rx="3.8" ry="4.4" fill="#4f3524" />
    <circle id="pup_l" cx="-3.0" cy="-244" r="2.1" fill="#12101a" />
    <circle id="pup_r" cx="15.5" cy="-244" r="1.9" fill="#12101a" />
    <circle id="catch_l" cx="-4.8" cy="-245.8" r="1.5" fill="#ffffff" />
    <circle id="catch_r" cx="13.8" cy="-245.8" r="1.4" fill="#ffffff" />
    <path id="lash_l" d="M -13,-245 C -8,-252 1,-252 5,-245" fill="none" stroke="#18121f" stroke-width="2.4" />
    <path id="lash_r" d="M 7,-245 C 12,-252 19,-252 22,-245" fill="none" stroke="#18121f" stroke-width="2.4" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="blink_l" d="M -12,-243 C -8,-239 0,-239 4,-243" fill="none" stroke="#18121f" stroke-width="2.4" />
    <path id="blink_r" d="M 8,-243 C 12,-239 19,-239 21,-243" fill="none" stroke="#18121f" stroke-width="2.4" />
  </g>

  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="bn_l" d="M -12,-258 C -7,-261 -1,-261 3,-258" fill="none" stroke="#1e1726" stroke-width="1.8" />
    <path id="bn_r" d="M 9,-258 C 13,-261 18,-261 21,-258" fill="none" stroke="#1e1726" stroke-width="1.8" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="bg_l" d="M -12,-258 C -7,-262 -1,-262 3,-259" fill="none" stroke="#1e1726" stroke-width="1.8" />
    <path id="bg_r" d="M 9,-259 C 13,-262 18,-262 21,-258" fill="none" stroke="#1e1726" stroke-width="1.8" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="bs_l" d="M -12,-256 C -7,-258 -1,-261 3,-262" fill="none" stroke="#1e1726" stroke-width="1.9" />
    <path id="bs_r" d="M 9,-262 C 13,-261 18,-258 21,-256" fill="none" stroke="#1e1726" stroke-width="1.9" />
  </g>
  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="bj_l" d="M -12,-259 C -7,-264 -1,-263 3,-259" fill="none" stroke="#1e1726" stroke-width="1.8" />
    <path id="bj_r" d="M 9,-259 C 13,-263 18,-264 21,-259" fill="none" stroke="#1e1726" stroke-width="1.8" />
  </g>

  ${buildMouthVisemeSvg(5, -224, "#cf2342", 0.94)}

  <path id="front_hair" data-role="front_hair"
        d="M -25,-250 C -26,-282 26,-282 26,-250 C 18,-264 6,-266 -6,-260 C -14,-264 -20,-260 -25,-250 Z" fill="url(#swHair)" />
  <path id="side_lock_l" data-role="front_hair"
        d="M -24,-256 C -31,-236 -30,-212 -20,-200 C -20,-214 -18,-234 -15,-256 Z" fill="url(#swHair)" />
  <path id="ribbon_band" data-role="headgear"
        d="M -23,-264 C -6,-276 8,-276 22,-264 L 20,-258 C 7,-269 -6,-269 -21,-258 Z" fill="#d92140" />
  <path id="bow_l" data-role="headgear" d="M 2,-272 L -10,-284 C -16,-278 -14,-268 -4,-268 Z" fill="#e62e4d" />
  <path id="bow_r" data-role="headgear" d="M 4,-272 L 16,-284 C 22,-278 20,-268 10,-268 Z" fill="#c91c3a" />
  <circle id="bow_knot" data-role="headgear" cx="3" cy="-271" r="4.2" fill="#f24965" />

  <g data-slot="pose" data-variant="idle" data-role="arm_front">
    <ellipse id="puff_i_l" cx="-25" cy="-188" rx="10" ry="11" fill="#325da8" stroke="#c92a42" stroke-width="1.6" />
    <ellipse id="puff_i_r" cx="25" cy="-188" rx="10" ry="11" fill="#325da8" stroke="#c92a42" stroke-width="1.6" />
    <path id="arm_i_l" d="M -24,-180 C -24,-158 -16,-142 -6,-136 L 0,-142 C -8,-148 -14,-162 -15,-180 Z" fill="#f5d9cc" />
    <path id="arm_i_r" d="M 24,-180 C 24,-158 16,-142 6,-136 L 0,-142 C 8,-148 14,-162 15,-180 Z" fill="#f0cfc2" />
    <circle id="hands_i" cx="0" cy="-138" r="5.5" fill="#f5d9cc" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="arm_front">
    <ellipse id="puff_wa_l" cx="-24" cy="-188" rx="10" ry="11" fill="#325da8" stroke="#c92a42" stroke-width="1.6" />
    <ellipse id="puff_wa_r" cx="24" cy="-188" rx="10" ry="11" fill="#325da8" stroke="#c92a42" stroke-width="1.6" />
    <path id="arm_wa_l" d="M -22,-180 L -38,-142 L -30,-139 L -14,-178 Z" fill="#f5d9cc" />
    <circle id="hand_wa_l" cx="-34" cy="-140" r="4.6" fill="#f5d9cc" />
    <path id="arm_wa_r" d="M 22,-180 L 38,-146 L 30,-142 L 14,-178 Z" fill="#f0cfc2" />
    <circle id="hand_wa_r" cx="34" cy="-144" r="4.6" fill="#f0cfc2" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="arm_front">
    <ellipse id="puff_wb_l" cx="-24" cy="-188" rx="10" ry="11" fill="#325da8" stroke="#c92a42" stroke-width="1.6" />
    <ellipse id="puff_wb_r" cx="24" cy="-188" rx="10" ry="11" fill="#325da8" stroke="#c92a42" stroke-width="1.6" />
    <path id="arm_wb_l" d="M -20,-180 L -8,-142 L -16,-139 L -26,-178 Z" fill="#f5d9cc" />
    <circle id="hand_wb_l" cx="-12" cy="-140" r="4.6" fill="#f5d9cc" />
    <path id="arm_wb_r" d="M 20,-180 L 8,-144 L 16,-140 L 26,-178 Z" fill="#f0cfc2" />
    <circle id="hand_wb_r" cx="12" cy="-142" r="4.6" fill="#f0cfc2" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="arm_front">
    <ellipse id="puff_g_l" cx="-24" cy="-188" rx="10" ry="11" fill="#325da8" stroke="#c92a42" stroke-width="1.6" />
    <ellipse id="puff_g_r" cx="24" cy="-188" rx="10" ry="11" fill="#325da8" stroke="#c92a42" stroke-width="1.6" />
    <path id="arm_g_l" d="M -22,-180 C -22,-160 -16,-148 -10,-142 L -4,-146 C -10,-152 -14,-164 -14,-180 Z" fill="#f5d9cc" />
    <circle id="hand_g_l" cx="-7" cy="-144" r="4.8" fill="#f5d9cc" />
    <path id="arm_g_r" d="M 20,-180 L 46,-162 L 41,-155 L 14,-174 Z" fill="#f0cfc2" />
    <circle id="hand_g_r" cx="46" cy="-159" r="5.5" fill="#f5d9cc" />
  </g>
  <g data-slot="pose" data-variant="hold_light" data-role="arm_front">
    <ellipse id="puff_h_l" cx="-24" cy="-188" rx="10" ry="11" fill="#325da8" stroke="#c92a42" stroke-width="1.6" />
    <ellipse id="puff_h_r" cx="24" cy="-188" rx="10" ry="11" fill="#325da8" stroke="#c92a42" stroke-width="1.6" />
    <path id="arm_h_r" d="M 18,-180 L 44,-154 L 38,-147 L 12,-172 Z" fill="#f5d9cc" />
    <circle id="apple_glow" cx="44" cy="-148" r="26" fill="url(#appleAura)" />
    <circle id="hand_apple" cx="44" cy="-148" r="8.5" fill="#e01e37" stroke="#7a0918" stroke-width="1.2" />
    <circle id="hand_apple_hi" cx="41.5" cy="-151" r="2.2" fill="rgba(255,255,255,0.75)" />
    <path id="hand_apple_leaf" d="M 44,-156 C 47,-163 53,-162 52,-156 Z" fill="#46a858" />
  </g>
</svg>`;

  writePrefab("storybook/actors/snow_white", {
    schema: "vf-prefab.actor/v1",
    id: "snow_white",
    style: "storybook",
    svg: "actor.svg",
    traits: { locomotion: "walk", mount_anchor: "ground" },
    posture_forms: {
      lying_supine: "snow_white_supine",
    },
    bounds: { width: 108, height: 282, head_top_y: -282, chest_y: -176, mouth_box: [-6, -234, 18, -212] },
    poses: ["idle", "walk_a", "walk_b", "gesture", "hold_light"],
    default_slots: { pose: "idle", mouth: "X", eyes: "open", expression: "gentle" },
  }, { "actor.svg": svg });
}

// ============================================================================
// 1B. ACTOR: snow_white_supine (Gravity-Accurate Horizontal Sleeping / Awakening Form!)
//     Head rests softly on pillow at left (-106..-62), hands clasped over chest,
//     golden pleated gown draped horizontally to (+134), full eyes(blink->open) support!
// ============================================================================
function buildSnowWhiteSupineActor() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-160 -100 320 120">
  <defs>
    <linearGradient id="swsSkirt" x1="-10" y1="-50" x2="132" y2="4">
      <stop offset="0%" stop-color="#f7d56a" />
      <stop offset="100%" stop-color="#c99322" />
    </linearGradient>
    <linearGradient id="swsBodice" x1="-68" y1="-48" x2="4" y2="-4">
      <stop offset="0%" stop-color="#2b5299" />
      <stop offset="100%" stop-color="#172c56" />
    </linearGradient>
    <linearGradient id="swsSkin" x1="-112" y1="-68" x2="-66" y2="-18">
      <stop offset="0%" stop-color="#fff7f2" />
      <stop offset="100%" stop-color="#edd0c4" />
    </linearGradient>
  </defs>

  <!-- Soft Contact Shadow along Mattress / Ground -->
  <ellipse id="sup_shadow" data-role="shadow" cx="4" cy="4" rx="138" ry="11" fill="rgba(8,10,22,0.40)" />

  <!-- Crimson Velvet Cape Draped Horizontally Beneath Gown -->
  <path id="sup_cape" data-role="back_cloak"
        d="M -76,-12 L 118,-8 C 126,-2 118,6 98,6 L -84,4 Z" fill="#80162b" />

  <!-- Ebony Hair Fanned Softly Across Pillow -->
  <path id="sup_back_hair" data-role="back_hair"
        d="M -132,-26 C -136,-54 -112,-70 -84,-64 C -68,-58 -62,-32 -70,-12 C -92,-6 -124,-10 -132,-26 Z" fill="#181321" />

  <!-- Dainty Shoes Peeking at Right Hem -->
  <g data-slot="pose" data-variant="lying_supine" data-role="legs">
    <ellipse id="sup_shoe_1" cx="132" cy="-12" rx="9" ry="5.5" fill="#7c4a26" />
    <ellipse id="sup_shoe_2" cx="136" cy="-7" rx="8.5" ry="5" fill="#63391b" />
  </g>
  <g data-slot="pose" data-variant="idle" data-role="legs">
    <ellipse id="sup_shoe_i" cx="132" cy="-12" rx="9" ry="5.5" fill="#7c4a26" />
  </g>

  <!-- Gravity-Draped Horizontal Golden Ballgown Skirt -->
  <path id="sup_skirt" data-role="lower_garment"
        d="M -6,-44 C 44,-50 96,-42 128,-22 L 128,-2 L -10,-4 Z" fill="url(#swsSkirt)" />
  <path id="sup_skirt_fold1" data-role="lower_garment"
        d="M -2,-30 C 44,-34 90,-28 126,-15 L 126,-8 L -6,-10 Z" fill="rgba(166,110,18,0.25)" />
  <path id="sup_skirt_hi" data-role="lower_garment"
        d="M 0,-40 C 42,-44 84,-38 118,-22 L 112,-16 C 78,-30 38,-34 -2,-32 Z" fill="rgba(255,246,200,0.36)" />

  <!-- Neck & White Royal Stand Collar -->
  <path id="sup_collar_back" data-role="collar_back"
        d="M -76,-48 C -72,-62 -56,-58 -54,-44 L -56,-14 L -74,-16 Z" fill="#fffaf2" />
  <path id="sup_neck" data-role="neck" d="M -74,-38 L -56,-36 L -56,-20 L -74,-22 Z" fill="url(#swsSkin)" />

  <!-- Horizontal Royal Blue Bodice & Crimson Sash -->
  <path id="sup_bodice" data-role="torso_garment"
        d="M -62,-44 C -42,-50 -18,-48 -4,-44 L -6,-4 L -62,-6 Z" fill="url(#swsBodice)" />
  <ellipse id="sup_puff" data-role="collar_front" cx="-50" cy="-36" rx="11" ry="10" fill="#325da8" stroke="#c92a42" stroke-width="1.6" />
  <path id="sup_sash" data-role="collar_front" d="M -12,-44 L -4,-44 L -6,-4 L -14,-4 Z" fill="#c92a42" />

  <!-- Supine Sculpted Head Resting on Pillow (Facing Upward) -->
  <path id="sup_head" data-role="head_base"
        d="M -116,-44 C -116,-64 -96,-72 -78,-62 C -66,-56 -64,-34 -74,-22 C -88,-14 -114,-22 -116,-44 Z" fill="url(#swsSkin)" />
  <ellipse id="sup_blush" data-role="face_shading" cx="-86" cy="-34" rx="5.5" ry="3.6" fill="rgba(238,118,136,0.38)" />

  <!-- Eye Slots: 'blink' = Long Peaceful Sleeping Lashes; 'open' = Awakening Flutter! -->
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="sup_sleep_lash1" d="M -98,-52 C -93,-46 -86,-46 -82,-51" fill="none" stroke="#18121f" stroke-width="2.4" />
    <path id="sup_sleep_lash2" d="M -96,-41 C -91,-36 -85,-36 -81,-40" fill="none" stroke="#18121f" stroke-width="2.2" />
  </g>
  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <ellipse id="sup_eye_bg1" cx="-91" cy="-51" rx="4.6" ry="3.6" fill="#ffffff" />
    <ellipse id="sup_eye_bg2" cx="-89" cy="-40" rx="4.2" ry="3.4" fill="#ffffff" />
    <circle id="sup_iris1" cx="-90" cy="-51" r="2.8" fill="#4f3524" />
    <circle id="sup_iris2" cx="-88" cy="-40" r="2.6" fill="#4f3524" />
    <circle id="sup_catch1" cx="-91.2" cy="-52" r="1.1" fill="#ffffff" />
    <circle id="sup_catch2" cx="-89.2" cy="-41" r="1.0" fill="#ffffff" />
  </g>

  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="sup_bg1" d="M -101,-56 C -96,-59 -91,-59 -87,-56" fill="none" stroke="#1e1726" stroke-width="1.7" />
  </g>
  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="sup_bn1" d="M -101,-56 L -87,-56" fill="none" stroke="#1e1726" stroke-width="1.7" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="sup_bs1" d="M -101,-54 L -87,-58" fill="none" stroke="#1e1726" stroke-width="1.7" />
  </g>
  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="sup_bj1" d="M -102,-57 C -96,-61 -91,-61 -86,-57" fill="none" stroke="#1e1726" stroke-width="1.7" />
  </g>

  ${buildMouthVisemeSvg(-74, -44, "#cf2342", 0.68)}

  <!-- Ebony Fringe & Crimson Hair Bow Resting on Pillow -->
  <path id="sup_front_hair" data-role="front_hair"
        d="M -118,-44 C -118,-68 -96,-72 -84,-64 C -96,-60 -104,-52 -106,-36 C -112,-36 -116,-40 -118,-44 Z" fill="#181321" />
  <path id="sup_ribbon" data-role="headgear" d="M -110,-62 C -102,-68 -92,-68 -86,-62 L -90,-58 C -95,-62 -102,-62 -107,-58 Z" fill="#d92140" />
  <circle id="sup_bow" data-role="headgear" cx="-102" cy="-67" r="5" fill="#e62e4d" />

  <!-- Peacefully Folded Hands Resting Over Her Heart -->
  <path id="sup_arm" data-role="arm_front"
        d="M -48,-32 C -42,-20 -30,-20 -24,-34 L -30,-39 C -34,-28 -40,-28 -44,-36 Z" fill="#f5d9cc" />
  <ellipse id="sup_hands" data-role="arm_front" cx="-26" cy="-36" rx="6.5" ry="5" fill="#fff0e8" />
  <!-- White Wildflower Resting Beside Clasped Hands -->
  <circle id="sup_flower" data-role="prop_hand" cx="-22" cy="-38" r="3.6" fill="#fff9e6" />
</svg>`;

  writePrefab("storybook/actors/snow_white_supine", {
    schema: "vf-prefab.actor/v1",
    id: "snow_white_supine",
    style: "storybook",
    svg: "actor.svg",
    traits: { locomotion: "none", mount_anchor: "bed" },
    bounds: {
      width: 272,
      height: 82,
      head_top_y: -74,
      bottom_y: 8,
      chest_y: -36,
      focus_x: -36,
      mouth_box: [-84, -52, -64, -36],
    },
    posture_bounds: {
      lying_supine: {
        width: 272,
        height: 82,
        head_top_y: -74,
        bottom_y: 8,
        chest_y: -36,
        focus_x: -44,
        mouth_box: [-84, -52, -64, -36],
      },
    },
    poses: ["lying_supine", "idle"],
    default_slots: { pose: "lying_supine", mouth: "X", eyes: "blink", expression: "gentle" },
  }, { "actor.svg": svg });
}

// ============================================================================
// 2A. ACTOR: royal_queen (Palace Form with Golden Crown)
// ============================================================================
function buildRoyalQueenActor() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-120 -330 240 350">
  <defs>
    <linearGradient id="qGown" x1="0" y1="-215" x2="0" y2="-10">
      <stop offset="0%" stop-color="#4e1f5e" />
      <stop offset="100%" stop-color="#1e0c2b" />
    </linearGradient>
    <linearGradient id="qCape" x1="0" y1="-220" x2="0" y2="-12">
      <stop offset="0%" stop-color="#1c1626" />
      <stop offset="100%" stop-color="#0d0914" />
    </linearGradient>
    <linearGradient id="qSkin" x1="-18" y1="-282" x2="18" y2="-222">
      <stop offset="0%" stop-color="#f7edf2" />
      <stop offset="100%" stop-color="#d8c3d0" />
    </linearGradient>
    <linearGradient id="qGold" x1="-22" y1="-316" x2="22" y2="-270">
      <stop offset="0%" stop-color="#ffe082" />
      <stop offset="100%" stop-color="#b87e1b" />
    </linearGradient>
  </defs>

  <ellipse id="shadow" data-role="shadow" cx="0" cy="0" rx="50" ry="9" fill="rgba(8,6,18,0.52)" />
  <path id="back_cloak" data-role="back_cloak" data-deform="wind_gentle"
        d="M -28,-222 C -58,-168 -64,-84 -58,-12 L 58,-12 C 64,-84 58,-168 28,-222 Z" fill="url(#qCape)" />
  <path id="back_hair" data-role="back_hair"
        d="M -26,-282 C -34,-256 -32,-224 -20,-212 L 22,-212 C 32,-224 34,-256 26,-282 Z" fill="#171222" />

  <g data-slot="pose" data-variant="idle" data-role="legs">
    <path id="leg_i" d="M -12,-24 L 12,-24 L 14,-2 L -14,-2 Z" fill="#1e0c2b" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="legs">
    <path id="leg_wa" d="M -18,-24 L 22,-24 L 28,-2 L -22,-2 Z" fill="#1e0c2b" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="legs">
    <path id="leg_wb" d="M -14,-24 L 14,-24 L 18,-2 L -18,-2 Z" fill="#1e0c2b" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="legs">
    <path id="leg_g" d="M -12,-24 L 12,-24 L 14,-2 L -14,-2 Z" fill="#1e0c2b" />
  </g>

  <path id="skirt" data-role="lower_garment"
        d="M -22,-142 L 22,-142 C 42,-92 48,-46 44,-8 L -44,-8 C -48,-46 -42,-92 -22,-142 Z" fill="url(#qGown)" />
  <path id="skirt_trim" data-role="lower_garment"
        d="M -6,-142 L 6,-142 L 10,-8 L -10,-8 Z" fill="rgba(218,170,74,0.34)" />

  <path id="neck" data-role="neck" d="M -7,-232 L 7,-232 L 8,-204 L -8,-204 Z" fill="url(#qSkin)" />
  <path id="collar_back" data-role="collar_back"
        d="M -22,-214 L -38,-258 L -14,-240 L 14,-240 L 38,-258 L 22,-214 Z" fill="#f7f2f8" stroke="#c99e3e" stroke-width="2" />
  <path id="bodice" data-role="torso_garment"
        d="M -25,-214 L 25,-214 L 20,-138 L -20,-138 Z" fill="url(#qGown)" />
  <path id="collar_front" data-role="collar_front"
        d="M -16,-212 L 0,-188 L 16,-212 Z" fill="#b81d46" stroke="#f0c869" stroke-width="1.6" />

  <path id="head_base" data-role="head_base"
        d="M -20,-276 C -22,-254 -18,-234 -8,-225 C 0,-219 10,-219 17,-226 C 23,-236 24,-256 20,-275 C 14,-288 -14,-288 -20,-276 Z" fill="url(#qSkin)" />
  <ellipse id="blush_l" data-role="face_shading" cx="-7" cy="-244" rx="5.2" ry="2.6" fill="rgba(196,92,130,0.28)" />
  <ellipse id="blush_r" data-role="face_shading" cx="14" cy="-244" rx="4.6" ry="2.4" fill="rgba(196,92,130,0.28)" />

  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <path id="eye_l" d="M -12,-255 C -8,-261 0,-261 4,-255 C 0,-250 -8,-250 -12,-255 Z" fill="#ffffff" />
    <path id="eye_r" d="M 8,-255 C 12,-261 18,-261 20,-255 C 18,-250 12,-250 8,-255 Z" fill="#ffffff" />
    <ellipse id="iris_l" cx="-3.5" cy="-255" rx="3.4" ry="3.6" fill="#2da66f" />
    <ellipse id="iris_r" cx="14.5" cy="-255" rx="3.2" ry="3.5" fill="#2da66f" />
    <circle id="pup_l" cx="-3.0" cy="-255" r="1.7" fill="#120c1a" />
    <circle id="pup_r" cx="15.0" cy="-255" r="1.5" fill="#120c1a" />
    <circle id="qc_l" cx="-4.6" cy="-256.4" r="1.2" fill="#ffffff" />
    <circle id="qc_r" cx="13.5" cy="-256.4" r="1.1" fill="#ffffff" />
    <path id="lash_l" d="M -14,-256 C -8,-263 0,-263 5,-257" fill="none" stroke="#180d22" stroke-width="2.2" />
    <path id="lash_r" d="M 7,-257 C 12,-263 18,-263 22,-256" fill="none" stroke="#180d22" stroke-width="2.2" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="blink_l" d="M -12,-255 L 4,-255" fill="none" stroke="#180d22" stroke-width="2.4" />
    <path id="blink_r" d="M 8,-255 L 20,-255" fill="none" stroke="#180d22" stroke-width="2.4" />
  </g>

  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="bn_l" d="M -12,-266 L 4,-263" fill="none" stroke="#1e1529" stroke-width="2.3" />
    <path id="bn_r" d="M 8,-263 L 20,-266" fill="none" stroke="#1e1529" stroke-width="2.3" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="bs_l" d="M -13,-268 L 4,-262" fill="none" stroke="#1e1529" stroke-width="2.5" />
    <path id="bs_r" d="M 8,-262 L 21,-268" fill="none" stroke="#1e1529" stroke-width="2.5" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="bg_l" d="M -12,-265 C -6,-269 0,-269 4,-265" fill="none" stroke="#1e1529" stroke-width="2.2" />
    <path id="bg_r" d="M 8,-265 C 12,-269 18,-269 20,-265" fill="none" stroke="#1e1529" stroke-width="2.2" />
  </g>
  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="bj_l" d="M -12,-267 C -6,-272 0,-271 4,-266" fill="none" stroke="#1e1529" stroke-width="2.2" />
    <path id="bj_r" d="M 8,-266 C 12,-271 18,-272 20,-267" fill="none" stroke="#1e1529" stroke-width="2.2" />
  </g>

  ${buildMouthVisemeSvg(5, -236, "#9e143e", 0.96)}

  <path id="front_hair" data-role="front_hair"
        d="M -23,-262 C -24,-290 24,-290 24,-262 C 14,-274 2,-276 -8,-272 C -14,-274 -19,-270 -23,-262 Z" fill="#171222" />
  <path id="crown" data-role="headgear"
        d="M -22,-278 L -18,-308 L -8,-290 L 0,-322 L 8,-290 L 18,-308 L 22,-278 Z" fill="url(#qGold)" stroke="#7a5111" stroke-width="1.4" />
  <circle id="crown_gem" data-role="headgear" cx="0" cy="-296" r="3.6" fill="#2ee59d" />

  <g data-slot="pose" data-variant="idle" data-role="arm_front">
    <path id="arm_i_l" d="M -24,-202 L -28,-154 L -19,-152 L -15,-200 Z" fill="#3a164a" />
    <circle id="qh_i_l" cx="-24" cy="-152" r="4.8" fill="#ecdbe6" />
    <path id="arm_i_r" d="M 24,-202 L 28,-154 L 19,-152 L 15,-200 Z" fill="#3a164a" />
    <circle id="qh_i_r" cx="24" cy="-152" r="4.8" fill="#ecdbe6" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="arm_front">
    <path id="arm_wa_l" d="M -24,-202 L -36,-156 L -28,-154 L -16,-200 Z" fill="#3a164a" />
    <path id="arm_wa_r" d="M 24,-202 L 36,-156 L 28,-154 L 16,-200 Z" fill="#3a164a" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="arm_front">
    <path id="arm_wb_l" d="M -22,-202 L -14,-154 L -22,-152 L -30,-200 Z" fill="#3a164a" />
    <path id="arm_wb_r" d="M 22,-202 L 14,-154 L 22,-152 L 30,-200 Z" fill="#3a164a" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="arm_front">
    <path id="arm_g_l" d="M -24,-202 L -22,-156 L -14,-154 L -16,-200 Z" fill="#3a164a" />
    <circle id="hand_g_l" cx="-18" cy="-154" r="4.8" fill="#ecdbe6" />
    <path id="arm_g_r" d="M 22,-200 L 54,-184 L 49,-176 L 16,-192 Z" fill="#3a164a" />
    <circle id="hand_g_r" cx="54" cy="-180" r="5.5" fill="#ecdbe6" />
  </g>
</svg>`;

  writePrefab("storybook/actors/royal_queen", {
    schema: "vf-prefab.actor/v1",
    id: "royal_queen",
    style: "storybook",
    svg: "actor.svg",
    traits: { locomotion: "walk", mount_anchor: "ground" },
    bounds: { width: 112, height: 322, head_top_y: -322, chest_y: -194, mouth_box: [-6, -246, 18, -224] },
    poses: ["idle", "walk_a", "walk_b", "gesture"],
    default_slots: { pose: "idle", mouth: "X", eyes: "open", expression: "neutral" },
  }, { "actor.svg": svg });
}

// ============================================================================
// 2B. ACTOR: peddler_hag (Queen's Disguised Old Peddler Crone Form — NO Crown!
//     Black tattered hood, hunched cloak, wicker apple basket & proffered poisoned apple!)
// ============================================================================
function buildPeddlerHagActor() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-120 -265 240 285">
  <defs>
    <linearGradient id="hagCloak" x1="0" y1="-235" x2="0" y2="-8">
      <stop offset="0%" stop-color="#2c2738" />
      <stop offset="100%" stop-color="#13101a" />
    </linearGradient>
    <linearGradient id="hagSkin" x1="-16" y1="-220" x2="20" y2="-162">
      <stop offset="0%" stop-color="#dfd9ce" />
      <stop offset="100%" stop-color="#b8ae9e" />
    </linearGradient>
  </defs>

  <ellipse id="shadow" data-role="shadow" cx="0" cy="0" rx="52" ry="9" fill="rgba(8,6,16,0.50)" />

  <!-- Hunched Tattered Black Cloak Back -->
  <path id="back_cloak" data-role="back_cloak" data-deform="wind_gentle"
        d="M -38,-204 C -62,-158 -64,-82 -56,-10 L 48,-10 C 54,-82 48,-154 24,-196 Z" fill="url(#hagCloak)" />
  <path id="back_hair" data-role="back_hair"
        d="M -28,-222 L 24,-222 L 28,-168 L -30,-168 Z" fill="#8e8a96" />

  <g data-slot="pose" data-variant="idle" data-role="legs">
    <ellipse id="hag_shoe_l" cx="-14" cy="-3" rx="10" ry="4.5" fill="#211814" />
    <ellipse id="hag_shoe_r" cx="12" cy="-3" rx="10" ry="4.5" fill="#1a120e" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="legs">
    <ellipse id="hag_wa_l" cx="-26" cy="-4" rx="10" ry="4.5" fill="#211814" />
    <ellipse id="hag_wa_r" cx="20" cy="-3" rx="10" ry="4.5" fill="#1a120e" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="legs">
    <ellipse id="hag_wb_l" cx="6" cy="-3" rx="10" ry="4.5" fill="#211814" />
    <ellipse id="hag_wb_r" cx="-12" cy="-4" rx="10" ry="4.5" fill="#1a120e" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="legs">
    <ellipse id="hag_g_l" cx="-14" cy="-3" rx="10" ry="4.5" fill="#211814" />
    <ellipse id="hag_g_r" cx="12" cy="-3" rx="10" ry="4.5" fill="#1a120e" />
  </g>

  <path id="skirt" data-role="lower_garment"
        d="M -36,-122 L 28,-122 L 42,-8 L -48,-8 Z" fill="#1c1826" />
  <path id="neck" data-role="neck" d="M -6,-176 L 10,-176 L 10,-152 L -8,-152 Z" fill="url(#hagSkin)" />
  <path id="torso" data-role="torso_garment"
        d="M -38,-182 C -20,-196 18,-192 28,-172 L 30,-116 L -38,-116 Z" fill="url(#hagCloak)" />
  <path id="shawl_fold" data-role="collar_front"
        d="M -32,-178 C -10,-154 14,-154 26,-174 L 22,-142 C 6,-130 -14,-130 -30,-146 Z" fill="#322b42" />

  <!-- Aged Scheming Face & Hooked Chin/Nose under Deep Hood -->
  <path id="head_base" data-role="head_base"
        d="M -18,-216 C -20,-196 -16,-174 -4,-164 C 6,-158 18,-162 22,-172 C 26,-186 24,-204 18,-216 Z" fill="url(#hagSkin)" />
  <path id="hook_nose" data-role="face_shading"
        d="M 10,-196 C 24,-192 26,-182 15,-180 Z" fill="#c4b8a6" />

  <!-- Gleaming Emerald Eyes (Subtle visual signature of the disguised Queen!) -->
  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <ellipse id="he_l" cx="-2" cy="-196" rx="4.2" ry="3.4" fill="#fffdf5" />
    <ellipse id="he_r" cx="14" cy="-196" rx="3.8" ry="3.2" fill="#fffdf5" />
    <circle id="hi_l" cx="-1.5" cy="-196" r="2.4" fill="#2da66f" />
    <circle id="hi_r" cx="14.5" cy="-196" r="2.2" fill="#2da66f" />
    <circle id="hp_l" cx="-1.2" cy="-196" r="1.1" fill="#120c1a" />
    <circle id="hp_r" cx="14.8" cy="-196" r="1.0" fill="#120c1a" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="hb_l" d="M -7,-196 L 3,-196" fill="none" stroke="#2c2520" stroke-width="2.2" />
    <path id="hb_r" d="M 10,-196 L 19,-196" fill="none" stroke="#2c2520" stroke-width="2.2" />
  </g>

  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="hbn_l" d="M -8,-204 L 4,-201" fill="none" stroke="#59535e" stroke-width="2.4" />
    <path id="hbn_r" d="M 9,-201 L 20,-204" fill="none" stroke="#59535e" stroke-width="2.4" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="hbg_l" d="M -8,-203 C -3,-207 2,-206 4,-202" fill="none" stroke="#59535e" stroke-width="2.3" />
    <path id="hbg_r" d="M 9,-202 C 13,-206 17,-207 20,-203" fill="none" stroke="#59535e" stroke-width="2.3" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="hbs_l" d="M -8,-206 L 4,-200" fill="none" stroke="#59535e" stroke-width="2.5" />
    <path id="hbs_r" d="M 9,-200 L 20,-206" fill="none" stroke="#59535e" stroke-width="2.5" />
  </g>
  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="hbj_l" d="M -8,-204 C -3,-208 2,-208 4,-203" fill="none" stroke="#59535e" stroke-width="2.3" />
    <path id="hbj_r" d="M 9,-203 C 13,-208 17,-208 20,-204" fill="none" stroke="#59535e" stroke-width="2.3" />
  </g>

  ${buildMouthVisemeSvg(6, -176, "#783c4a", 0.90)}

  <!-- Straggly Grey Locks & Deep Heavy Cowl Hood Over Forehead -->
  <path id="grey_locks" data-role="front_hair"
        d="M -22,-214 C -26,-194 -24,-172 -18,-158 L -12,-164 C -16,-180 -16,-198 -14,-214 Z" fill="#9ea0ab" />
  <path id="hood_cowl" data-role="headgear"
        d="M -38,-182 C -42,-226 -14,-244 26,-226 C 32,-214 28,-204 22,-206 C 6,-218 -14,-216 -22,-196 L -28,-172 Z"
        fill="#1e1a29" stroke="#38314a" stroke-width="1.6" />

  <!-- Wicker Basket + Gnarled Cane / Proffered Poisoned Apple -->
  <g data-slot="pose" data-variant="idle" data-role="arm_front">
    <line id="cane_i" x1="34" y1="-132" x2="40" y2="-2" stroke="#543822" stroke-width="5" />
    <path id="arm_hi_l" d="M -24,-162 L -8,-126 L 0,-132 L -14,-164 Z" fill="#292336" />
    <path id="basket_i" d="M -18,-126 L 16,-126 L 10,-98 L -12,-98 Z" fill="#9e6d3b" stroke="#5e3e1c" stroke-width="2" />
    <circle id="b_ap1" cx="-4" cy="-128" r="5.5" fill="#d91e36" />
    <circle id="b_ap2" cx="6" cy="-128" r="5.5" fill="#c41930" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="arm_front">
    <line id="cane_wa" x1="42" y1="-132" x2="50" y2="-2" stroke="#543822" stroke-width="5" />
    <path id="basket_wa" d="M -14,-126 L 18,-126 L 12,-98 L -8,-98 Z" fill="#9e6d3b" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="arm_front">
    <line id="cane_wb" x1="28" y1="-132" x2="32" y2="-2" stroke="#543822" stroke-width="5" />
    <path id="basket_wb" d="M -20,-126 L 14,-126 L 8,-98 L -14,-98 Z" fill="#9e6d3b" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="arm_front">
    <path id="basket_g" d="M -28,-124 L 4,-124 L -2,-98 L -22,-98 Z" fill="#9e6d3b" stroke="#5e3e1c" stroke-width="2" />
    <path id="arm_hg_r" d="M 16,-160 L 52,-150 L 48,-140 L 12,-150 Z" fill="#292336" />
    <circle id="hag_hand_r" cx="52" cy="-145" r="5" fill="#cfc7b8" />
    <circle id="hag_offer_apple" cx="58" cy="-152" r="8.5" fill="#e61c38" stroke="#6e0716" stroke-width="1.2" />
    <circle id="hag_offer_hi" cx="55.5" cy="-155" r="2.2" fill="#ffffff" />
  </g>
</svg>`;

  writePrefab("storybook/actors/peddler_hag", {
    schema: "vf-prefab.actor/v1",
    id: "peddler_hag",
    style: "storybook",
    svg: "actor.svg",
    traits: { locomotion: "walk", mount_anchor: "ground" },
    bounds: { width: 114, height: 238, head_top_y: -238, chest_y: -148, mouth_box: [-4, -186, 18, -166] },
    poses: ["idle", "walk_a", "walk_b", "gesture"],
    default_slots: { pose: "idle", mouth: "X", eyes: "open", expression: "neutral" },
  }, { "actor.svg": svg });
}

// ============================================================================
// 3. ACTOR: royal_huntsman (Compassionate Woodsman in Forest Cloak & Feathered Cap)
// ============================================================================
function buildRoyalHuntsmanActor() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-120 -315 240 335">
  <defs>
    <linearGradient id="hmTunic" x1="0" y1="-210" x2="0" y2="-100">
      <stop offset="0%" stop-color="#355e47" />
      <stop offset="100%" stop-color="#1e3829" />
    </linearGradient>
    <linearGradient id="hmCloak" x1="0" y1="-212" x2="0" y2="-24">
      <stop offset="0%" stop-color="#4a3828" />
      <stop offset="100%" stop-color="#291e15" />
    </linearGradient>
  </defs>

  <ellipse id="shadow" data-role="shadow" cx="0" cy="0" rx="50" ry="9" fill="rgba(10,12,24,0.44)" />
  <path id="back_cloak" data-role="back_cloak" data-deform="wind_gentle"
        d="M -28,-208 C -56,-156 -60,-84 -52,-24 L 48,-24 C 54,-84 50,-156 26,-208 Z" fill="url(#hmCloak)" />

  <g data-slot="pose" data-variant="idle" data-role="legs">
    <rect id="hl_l" x="-19" y="-106" width="15" height="72" fill="#2b241d" />
    <rect id="hl_r" x="4" y="-106" width="15" height="72" fill="#211b16" />
    <rect id="hb_l" x="-20" y="-38" width="17" height="36" rx="4" fill="#3d281a" />
    <rect id="hb_r" x="3" y="-38" width="17" height="36" rx="4" fill="#301f14" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="legs">
    <path id="hwa_l" d="M -18,-106 L -3,-106 L -26,-4 L -38,-8 Z" fill="#2b241d" />
    <path id="hwa_r" d="M 4,-106 L 19,-106 L 32,-4 L 20,-1 Z" fill="#211b16" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="legs">
    <path id="hwb_l" d="M -16,-106 L -2,-106 L 14,-4 L 2,-4 Z" fill="#2b241d" />
    <path id="hwb_r" d="M 2,-106 L 16,-106 L -10,-4 L -22,-6 Z" fill="#211b16" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="legs">
    <rect id="hg_l" x="-19" y="-106" width="15" height="72" fill="#2b241d" />
    <rect id="hg_r" x="4" y="-106" width="15" height="72" fill="#211b16" />
    <rect id="hgb_l" x="-20" y="-38" width="17" height="36" rx="4" fill="#3d281a" />
    <rect id="hgb_r" x="3" y="-38" width="17" height="36" rx="4" fill="#301f14" />
  </g>

  <path id="neck" data-role="neck" d="M -8,-230 L 8,-230 L 9,-202 L -9,-202 Z" fill="#e6be9e" />
  <path id="torso" data-role="torso_garment"
        d="M -28,-208 L 28,-208 L 24,-104 L -24,-104 Z" fill="url(#hmTunic)" />
  <path id="baldric" data-role="collar_front" d="M -24,-208 L 22,-116 L 14,-110 L -30,-202 Z" fill="#634127" />
  <rect id="belt" data-role="collar_front" x="-25" y="-122" width="50" height="10" rx="2" fill="#3b2516" />

  <path id="head_base" data-role="head_base"
        d="M -21,-270 C -22,-246 -18,-228 -8,-220 C 0,-214 11,-214 18,-221 C 24,-232 24,-250 20,-269 C 14,-282 -14,-282 -21,-270 Z" fill="#ecc5a8" />
  <path id="stubble" data-role="face_shading"
        d="M -18,-238 C -16,-220 -4,-213 8,-214 C 18,-215 22,-224 22,-238 C 16,-226 -10,-226 -18,-238 Z" fill="rgba(74,52,38,0.36)" />

  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <ellipse id="hme_l" cx="-4" cy="-250" rx="3.8" ry="3.8" fill="#2b211a" />
    <ellipse id="hme_r" cx="14" cy="-250" rx="3.5" ry="3.7" fill="#2b211a" />
    <circle id="hmc_l" cx="-5" cy="-251.2" r="1.3" fill="#ffffff" />
    <circle id="hmc_r" cx="13" cy="-251.2" r="1.2" fill="#ffffff" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="hmbl_l" d="M -10,-250 L 2,-250" fill="none" stroke="#2b211a" stroke-width="2.2" />
    <path id="hmbl_r" d="M 9,-250 L 19,-250" fill="none" stroke="#2b211a" stroke-width="2.2" />
  </g>

  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="hmbn_l" d="M -11,-259 L 2,-258" fill="none" stroke="#3b281c" stroke-width="2.6" />
    <path id="hmbn_r" d="M 8,-258 L 19,-259" fill="none" stroke="#3b281c" stroke-width="2.6" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="hmbs_l" d="M -11,-256 L 2,-261" fill="none" stroke="#3b281c" stroke-width="2.6" />
    <path id="hmbs_r" d="M 8,-261 L 19,-256" fill="none" stroke="#3b281c" stroke-width="2.6" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="hmbg_l" d="M -11,-258 C -6,-262 -1,-262 2,-258" fill="none" stroke="#3b281c" stroke-width="2.5" />
    <path id="hmbg_r" d="M 8,-258 C 12,-262 16,-262 19,-258" fill="none" stroke="#3b281c" stroke-width="2.5" />
  </g>
  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="hmbj_l" d="M -11,-260 C -6,-264 -1,-264 2,-259" fill="none" stroke="#3b281c" stroke-width="2.5" />
    <path id="hmbj_r" d="M 8,-259 C 12,-264 16,-264 19,-260" fill="none" stroke="#3b281c" stroke-width="2.5" />
  </g>

  ${buildMouthVisemeSvg(5, -231, "#8f463e", 0.94)}

  <path id="front_hair" data-role="front_hair"
        d="M -23,-260 C -24,-286 24,-286 24,-260 C 14,-270 2,-270 -10,-266 Z" fill="#3d291a" />
  <path id="cap" data-role="headgear"
        d="M -28,-268 C -16,-292 16,-292 30,-268 Z" fill="#2c4f3b" stroke="#1b3325" stroke-width="1.5" />
  <path id="feather" data-role="headgear" d="M -16,-276 C -30,-296 -36,-304 -22,-298 C -14,-294 -12,-284 -14,-276 Z" fill="#c93b3b" />

  <g data-slot="pose" data-variant="idle" data-role="arm_front">
    <path id="hma_i_l" d="M -28,-198 L -32,-144 L -21,-142 L -17,-196 Z" fill="#2d523d" />
    <circle id="hmh_i_l" cx="-26" cy="-142" r="5" fill="#ecc5a8" />
    <path id="hma_i_r" d="M 28,-198 L 32,-144 L 21,-142 L 17,-196 Z" fill="#2d523d" />
    <circle id="hmh_i_r" cx="26" cy="-142" r="5" fill="#ecc5a8" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="arm_front">
    <path id="hma_wa_l" d="M -28,-198 L -42,-148 L -31,-146 L -17,-196 Z" fill="#2d523d" />
    <path id="hma_wa_r" d="M 28,-198 L 42,-148 L 31,-146 L 17,-196 Z" fill="#2d523d" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="arm_front">
    <path id="hma_wb_l" d="M -26,-198 L -14,-146 L -25,-144 L -36,-196 Z" fill="#2d523d" />
    <path id="hma_wb_r" d="M 26,-198 L 14,-146 L 25,-144 L 36,-196 Z" fill="#2d523d" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="arm_front">
    <path id="hma_g_l" d="M -28,-198 L -28,-146 L -17,-144 L -17,-196 Z" fill="#2d523d" />
    <circle id="hmh_g_l" cx="-22" cy="-144" r="5" fill="#ecc5a8" />
    <path id="hma_g_r" d="M 22,-196 L 54,-174 L 48,-165 L 16,-186 Z" fill="#2d523d" />
    <circle id="hmh_g_r" cx="54" cy="-170" r="5.5" fill="#ecc5a8" />
  </g>
</svg>`;

  writePrefab("storybook/actors/royal_huntsman", {
    schema: "vf-prefab.actor/v1",
    id: "royal_huntsman",
    style: "storybook",
    svg: "actor.svg",
    traits: { locomotion: "walk", mount_anchor: "ground" },
    bounds: { width: 112, height: 298, head_top_y: -298, chest_y: -182, mouth_box: [-6, -242, 18, -220] },
    poses: ["idle", "walk_a", "walk_b", "gesture"],
    default_slots: { pose: "idle", mouth: "X", eyes: "open", expression: "sorrow" },
  }, { "actor.svg": svg });
}

// ============================================================================
// 4. ACTORS: mirror_spirit, forest_dwarf, noble_prince
// ============================================================================
function buildMirrorSpiritActor() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-90 -180 180 200">
  <defs>
    <radialGradient id="msAura" cx="0" cy="-78" r="82">
      <stop offset="0%" stop-color="#6fffe9" stop-opacity="0.72" />
      <stop offset="65%" stop-color="#2c7da0" stop-opacity="0.28" />
      <stop offset="100%" stop-color="#0b132b" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="msFace" x1="0" y1="-132" x2="0" y2="-22">
      <stop offset="0%" stop-color="#d7fff7" />
      <stop offset="100%" stop-color="#64dfdf" />
    </linearGradient>
  </defs>

  <circle id="ms_glow" data-role="back_aura" cx="0" cy="-78" r="80" fill="url(#msAura)" />
  <ellipse id="ms_ring" data-role="back_aura" cx="0" cy="-78" rx="54" ry="70" fill="none" stroke="rgba(111,255,233,0.45)" stroke-width="2" />

  <g data-slot="pose" data-variant="idle" data-role="head_base">
    <path id="ms_mask" d="M 0,-134 C 34,-134 48,-108 44,-68 C 40,-34 22,-18 0,-18 C -22,-18 -40,-34 -44,-68 C -48,-108 -34,-134 0,-134 Z" fill="url(#msFace)" opacity="0.88" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="head_base">
    <path id="ms_mask_g" d="M 0,-136 C 36,-136 50,-108 46,-68 C 42,-32 22,-16 0,-16 C -22,-16 -42,-32 -46,-68 C -50,-108 -36,-136 0,-136 Z" fill="url(#msFace)" opacity="0.96" />
  </g>

  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <ellipse id="ms_e_l" cx="-16" cy="-86" rx="8" ry="5" fill="#0b2545" />
    <ellipse id="ms_e_r" cx="16" cy="-86" rx="8" ry="5" fill="#0b2545" />
    <circle id="ms_p_l" cx="-16" cy="-86" r="2.6" fill="#d7fff7" />
    <circle id="ms_p_r" cx="16" cy="-86" r="2.6" fill="#d7fff7" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="ms_b_l" d="M -24,-86 L -8,-86" fill="none" stroke="#0b2545" stroke-width="2.4" />
    <path id="ms_b_r" d="M 8,-86 L 24,-86" fill="none" stroke="#0b2545" stroke-width="2.4" />
  </g>

  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="msb_n_l" d="M -25,-98 C -18,-102 -12,-102 -7,-98" fill="none" stroke="#134e5e" stroke-width="2.2" />
    <path id="msb_n_r" d="M 7,-98 C 12,-102 18,-102 25,-98" fill="none" stroke="#134e5e" stroke-width="2.2" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="msb_g_l" d="M -25,-98 C -18,-104 -12,-104 -7,-99" fill="none" stroke="#134e5e" stroke-width="2.2" />
    <path id="msb_g_r" d="M 7,-99 C 12,-104 18,-104 25,-98" fill="none" stroke="#134e5e" stroke-width="2.2" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="msb_s_l" d="M -25,-96 L -7,-102" fill="none" stroke="#134e5e" stroke-width="2.2" />
    <path id="msb_s_r" d="M 7,-102 L 25,-96" fill="none" stroke="#134e5e" stroke-width="2.2" />
  </g>
  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="msb_j_l" d="M -25,-100 C -18,-106 -12,-106 -7,-100" fill="none" stroke="#134e5e" stroke-width="2.2" />
    <path id="msb_j_r" d="M 7,-100 C 12,-106 18,-106 25,-100" fill="none" stroke="#134e5e" stroke-width="2.2" />
  </g>

  ${buildMouthVisemeSvg(0, -52, "#0b2545", 1.15)}
</svg>`;

  writePrefab("storybook/actors/mirror_spirit", {
    schema: "vf-prefab.actor/v1",
    id: "mirror_spirit",
    style: "storybook",
    svg: "actor.svg",
    traits: { locomotion: "none", mount_anchor: "pedestal" },
    bounds: { width: 120, height: 160, head_top_y: -158, chest_y: -78, mouth_box: [-16, -66, 16, -34] },
    poses: ["idle", "gesture"],
    default_slots: { pose: "idle", mouth: "X", eyes: "open", expression: "neutral" },
  }, { "actor.svg": svg });
}

function buildForestDwarfActor() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-110 -220 220 240">
  <defs>
    <linearGradient id="dwTunic" x1="0" y1="-132" x2="0" y2="-28">
      <stop offset="0%" stop-color="#a85a32" />
      <stop offset="100%" stop-color="#6e361c" />
    </linearGradient>
    <linearGradient id="dwBeard" x1="0" y1="-152" x2="0" y2="-76">
      <stop offset="0%" stop-color="#ffffff" />
      <stop offset="100%" stop-color="#d2dbe8" />
    </linearGradient>
  </defs>

  <ellipse id="shadow" data-role="shadow" cx="0" cy="0" rx="46" ry="8" fill="rgba(10,12,24,0.42)" />

  <g data-slot="pose" data-variant="idle" data-role="legs">
    <rect id="leg_l" x="-19" y="-36" width="14" height="32" rx="4" fill="#4a3122" />
    <rect id="leg_r" x="5" y="-36" width="14" height="32" rx="4" fill="#3d281b" />
    <ellipse id="boot_l" cx="-12" cy="-3" rx="11" ry="5" fill="#2c1b12" />
    <ellipse id="boot_r" cx="12" cy="-3" rx="11" ry="5" fill="#2c1b12" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="legs">
    <rect id="leg_wa_l" x="-26" y="-36" width="14" height="32" rx="4" fill="#4a3122" />
    <rect id="leg_wa_r" x="12" y="-36" width="14" height="32" rx="4" fill="#3d281b" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="legs">
    <rect id="leg_wb_l" x="-10" y="-36" width="14" height="32" rx="4" fill="#4a3122" />
    <rect id="leg_wb_r" x="-4" y="-36" width="14" height="32" rx="4" fill="#3d281b" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="legs">
    <rect id="leg_g_l" x="-19" y="-36" width="14" height="32" rx="4" fill="#4a3122" />
    <rect id="leg_g_r" x="5" y="-36" width="14" height="32" rx="4" fill="#3d281b" />
    <ellipse id="boot_g_l" cx="-12" cy="-3" rx="11" ry="5" fill="#2c1b12" />
    <ellipse id="boot_g_r" cx="12" cy="-3" rx="11" ry="5" fill="#2c1b12" />
  </g>

  <path id="neck" data-role="neck" d="M -8,-148 L 8,-148 L 8,-126 L -8,-126 Z" fill="#f0c8b0" />
  <path id="torso" data-role="torso_garment"
        d="M -32,-128 C -36,-92 -38,-56 -32,-32 L 32,-32 C 38,-56 36,-92 32,-128 Z" fill="url(#dwTunic)" />
  <rect id="belt" data-role="collar_front" x="-34" y="-68" width="68" height="12" rx="4" fill="#2e1e16" />
  <rect id="buckle" data-role="collar_front" x="-9" y="-70" width="18" height="16" rx="3" fill="#f2c45a" />

  <ellipse id="head_base" data-role="head_base" cx="0" cy="-152" rx="28" ry="25" fill="#f5d1bc" />
  <ellipse id="nose" data-role="face_shading" cx="4" cy="-148" rx="7" ry="5.5" fill="#e6a68c" />
  <path id="beard" data-role="face_shading"
        d="M -28,-144 C -36,-106 -18,-76 0,-72 C 18,-76 36,-106 28,-144 C 20,-130 12,-126 4,-126 C -4,-126 -14,-130 -28,-144 Z" fill="url(#dwBeard)" />

  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <circle id="dw_e_l" cx="-8" cy="-158" r="4.2" fill="#1e2436" />
    <circle id="dw_e_r" cx="14" cy="-158" r="4.2" fill="#1e2436" />
    <circle id="dw_c_l" cx="-9.4" cy="-159.4" r="1.4" fill="#ffffff" />
    <circle id="dw_c_r" cx="12.6" cy="-159.4" r="1.4" fill="#ffffff" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="dw_b_l" d="M -13,-158 C -9,-154 -5,-154 -3,-158" fill="none" stroke="#1e2436" stroke-width="2.2" />
    <path id="dw_b_r" d="M 9,-158 C 13,-154 17,-154 19,-158" fill="none" stroke="#1e2436" stroke-width="2.2" />
  </g>

  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="dwn_l" d="M -14,-166 L -3,-165" fill="none" stroke="#e8edf5" stroke-width="3.2" />
    <path id="dwn_r" d="M 8,-165 L 19,-166" fill="none" stroke="#e8edf5" stroke-width="3.2" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="dwg_l" d="M -14,-166 C -9,-170 -5,-170 -3,-166" fill="none" stroke="#e8edf5" stroke-width="3.2" />
    <path id="dwg_r" d="M 8,-166 C 12,-170 16,-170 19,-166" fill="none" stroke="#e8edf5" stroke-width="3.2" />
  </g>
  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="dwj_l" d="M -14,-168 C -9,-173 -5,-172 -3,-167" fill="none" stroke="#e8edf5" stroke-width="3.2" />
    <path id="dwj_r" d="M 8,-167 C 12,-172 16,-173 19,-168" fill="none" stroke="#e8edf5" stroke-width="3.2" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="dws_l" d="M -14,-164 L -3,-169" fill="none" stroke="#e8edf5" stroke-width="3.2" />
    <path id="dws_r" d="M 8,-169 L 19,-164" fill="none" stroke="#e8edf5" stroke-width="3.2" />
  </g>

  ${buildMouthVisemeSvg(4, -138, "#9c3b4c", 0.96)}

  <path id="cap" data-role="headgear"
        d="M -32,-168 C -20,-198 6,-212 36,-198 C 22,-182 28,-172 30,-166 C 10,-174 -12,-174 -32,-168 Z" fill="#3a6b4f" stroke="#224230" stroke-width="1.5" />

  <g data-slot="pose" data-variant="idle" data-role="arm_front">
    <path id="arm_i_l" d="M -30,-118 L -38,-78 L -26,-76 L -18,-116 Z" fill="#8f4a28" />
    <circle id="dwh_i_l" cx="-32" cy="-76" r="5.5" fill="#f5d1bc" />
    <path id="arm_i_r" d="M 30,-118 L 38,-78 L 26,-76 L 18,-116 Z" fill="#8f4a28" />
    <circle id="dwh_i_r" cx="32" cy="-76" r="5.5" fill="#f5d1bc" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="arm_front">
    <path id="arm_wa_l" d="M -30,-118 L -46,-80 L -34,-78 L -18,-116 Z" fill="#8f4a28" />
    <path id="arm_wa_r" d="M 30,-118 L 46,-80 L 34,-78 L 18,-116 Z" fill="#8f4a28" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="arm_front">
    <path id="arm_wb_l" d="M -28,-118 L -16,-78 L -28,-76 L -38,-116 Z" fill="#8f4a28" />
    <path id="arm_wb_r" d="M 28,-118 L 16,-78 L 28,-76 L 38,-116 Z" fill="#8f4a28" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="arm_front">
    <path id="arm_g_l" d="M -30,-118 L -34,-80 L -22,-78 L -18,-116 Z" fill="#8f4a28" />
    <circle id="hand_g_l" cx="-28" cy="-78" r="5.5" fill="#f5d1bc" />
    <path id="arm_g_r" d="M 26,-116 L 52,-132 L 48,-120 L 20,-106 Z" fill="#8f4a28" />
    <circle id="hand_g_r" cx="54" cy="-126" r="6" fill="#f5d1bc" />
  </g>
</svg>`;

  writePrefab("storybook/actors/forest_dwarf", {
    schema: "vf-prefab.actor/v1",
    id: "forest_dwarf",
    style: "storybook",
    svg: "actor.svg",
    traits: { locomotion: "walk", mount_anchor: "ground" },
    bounds: { width: 100, height: 204, head_top_y: -204, chest_y: -112, mouth_box: [-8, -148, 18, -124] },
    poses: ["idle", "walk_a", "walk_b", "gesture"],
    default_slots: { pose: "idle", mouth: "X", eyes: "open", expression: "gentle" },
  }, { "actor.svg": svg });
}

function buildNoblePrinceActor() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-120 -320 240 340">
  <defs>
    <linearGradient id="prTunic" x1="0" y1="-215" x2="0" y2="-110">
      <stop offset="0%" stop-color="#f2ede4" />
      <stop offset="100%" stop-color="#c9c0b1" />
    </linearGradient>
    <linearGradient id="prCape" x1="0" y1="-216" x2="0" y2="-28">
      <stop offset="0%" stop-color="#2c4e82" />
      <stop offset="100%" stop-color="#172a4a" />
    </linearGradient>
  </defs>

  <ellipse id="shadow" data-role="shadow" cx="0" cy="0" rx="48" ry="9" fill="rgba(10,12,24,0.44)" />
  <path id="back_cloak" data-role="back_cloak" data-deform="wind_gentle"
        d="M -26,-214 C -54,-162 -58,-86 -50,-28 L 48,-28 C 56,-86 52,-162 24,-214 Z" fill="url(#prCape)" />

  <g data-slot="pose" data-variant="idle" data-role="legs">
    <path id="pl_l" d="M -18,-112 L -3,-112 L -4,-4 L -16,-4 Z" fill="#223552" />
    <path id="pl_r" d="M 3,-112 L 18,-112 L 16,-4 L 4,-4 Z" fill="#1a2940" />
    <rect id="pb_l" x="-18" y="-36" width="15" height="34" rx="4" fill="#3a281d" />
    <rect id="pb_r" x="3" y="-36" width="15" height="34" rx="4" fill="#2e1f16" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="legs">
    <path id="pl_wa_l" d="M -18,-112 L -3,-112 L -26,-4 L -38,-8 Z" fill="#223552" />
    <path id="pl_wa_r" d="M 3,-112 L 18,-112 L 32,-4 L 20,-1 Z" fill="#1a2940" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="legs">
    <path id="pl_wb_l" d="M -16,-112 L -2,-112 L 14,-4 L 2,-4 Z" fill="#223552" />
    <path id="pl_wb_r" d="M 2,-112 L 16,-112 L -10,-4 L -22,-6 Z" fill="#1a2940" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="legs">
    <path id="pl_g_l" d="M -18,-112 L -3,-112 L -4,-4 L -16,-4 Z" fill="#223552" />
    <path id="pl_g_r" d="M 3,-112 L 18,-112 L 16,-4 L 4,-4 Z" fill="#1a2940" />
    <rect id="pb_g_l" x="-18" y="-36" width="15" height="34" rx="4" fill="#3a281d" />
    <rect id="pb_g_r" x="3" y="-36" width="15" height="34" rx="4" fill="#2e1f16" />
  </g>

  <path id="neck" data-role="neck" d="M -7,-236 L 7,-236 L 8,-206 L -8,-206 Z" fill="#f0cbb5" />
  <path id="bodice" data-role="torso_garment"
        d="M -26,-214 L 26,-214 L 22,-110 L -22,-110 Z" fill="url(#prTunic)" />
  <path id="sash" data-role="collar_front" d="M -22,-214 L 22,-124 L 14,-118 L -28,-208 Z" fill="#c99e3e" />
  <rect id="belt" data-role="collar_front" x="-23" y="-128" width="46" height="9" rx="2" fill="#4f3322" />

  <path id="head_base" data-role="head_base"
        d="M -20,-276 C -22,-252 -18,-234 -8,-225 C 0,-220 10,-220 17,-227 C 23,-237 24,-256 20,-275 C 14,-288 -14,-288 -20,-276 Z" fill="#f4d0bc" />

  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <ellipse id="pe_l" cx="-4" cy="-255" rx="3.8" ry="4.0" fill="#263859" />
    <ellipse id="pe_r" cx="14" cy="-255" rx="3.5" ry="3.9" fill="#263859" />
    <circle id="pc_l" cx="-5.2" cy="-256.5" r="1.4" fill="#ffffff" />
    <circle id="pc_r" cx="12.8" cy="-256.5" r="1.3" fill="#ffffff" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="pbl_l" d="M -10,-255 L 2,-255" fill="none" stroke="#1e2230" stroke-width="2.2" />
    <path id="pbl_r" d="M 9,-255 L 19,-255" fill="none" stroke="#1e2230" stroke-width="2.2" />
  </g>

  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="pbn_l" d="M -11,-265 L 2,-264" fill="none" stroke="#3b281c" stroke-width="2.3" />
    <path id="pbn_r" d="M 8,-264 L 19,-265" fill="none" stroke="#3b281c" stroke-width="2.3" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="pbg_l" d="M -11,-265 C -6,-269 -1,-269 2,-265" fill="none" stroke="#3b281c" stroke-width="2.3" />
    <path id="pbg_r" d="M 8,-265 C 11,-269 16,-269 19,-265" fill="none" stroke="#3b281c" stroke-width="2.3" />
  </g>
  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="pbj_l" d="M -11,-267 C -6,-272 -1,-271 2,-266" fill="none" stroke="#3b281c" stroke-width="2.3" />
    <path id="pbj_r" d="M 8,-266 C 11,-271 16,-272 19,-267" fill="none" stroke="#3b281c" stroke-width="2.3" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="pbs_l" d="M -11,-263 L 2,-268" fill="none" stroke="#3b281c" stroke-width="2.3" />
    <path id="pbs_r" d="M 8,-268 L 19,-263" fill="none" stroke="#3b281c" stroke-width="2.3" />
  </g>

  ${buildMouthVisemeSvg(5, -236, "#9e4a47", 0.94)}

  <path id="front_hair" data-role="front_hair"
        d="M -23,-264 C -24,-294 25,-294 24,-264 C 14,-276 4,-276 -8,-270 C -14,-272 -19,-268 -23,-264 Z" fill="#4f3524" />
  <path id="circlet" data-role="headgear"
        d="M -22,-278 L 0,-292 L 22,-278 L 20,-272 L -20,-272 Z" fill="#f5cc64" />

  <g data-slot="pose" data-variant="idle" data-role="arm_front">
    <path id="pa_i_l" d="M -26,-202 L -30,-148 L -20,-146 L -16,-200 Z" fill="#dfd7ca" />
    <circle id="ph_i_l" cx="-25" cy="-146" r="5" fill="#f4d0bc" />
    <path id="pa_i_r" d="M 26,-202 L 30,-148 L 20,-146 L 16,-200 Z" fill="#dfd7ca" />
    <circle id="ph_i_r" cx="25" cy="-146" r="5" fill="#f4d0bc" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="arm_front">
    <path id="pa_wa_l" d="M -26,-202 L -40,-152 L -30,-150 L -16,-200 Z" fill="#dfd7ca" />
    <path id="pa_wa_r" d="M 26,-202 L 40,-152 L 30,-150 L 16,-200 Z" fill="#dfd7ca" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="arm_front">
    <path id="pa_wb_l" d="M -24,-202 L -14,-150 L -24,-148 L -34,-200 Z" fill="#dfd7ca" />
    <path id="pa_wb_r" d="M 24,-202 L 14,-150 L 24,-148 L 34,-200 Z" fill="#dfd7ca" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="arm_front">
    <path id="pa_g_l" d="M -26,-202 L -26,-150 L -16,-148 L -16,-200 Z" fill="#dfd7ca" />
    <circle id="ph_g_l" cx="-21" cy="-148" r="5.2" fill="#f4d0bc" />
    <path id="pa_g_r" d="M 22,-200 L 52,-180 L 46,-172 L 16,-192 Z" fill="#dfd7ca" />
    <circle id="ph_g_r" cx="52" cy="-176" r="5.5" fill="#f4d0bc" />
  </g>
</svg>`;

  writePrefab("storybook/actors/noble_prince", {
    schema: "vf-prefab.actor/v1",
    id: "noble_prince",
    style: "storybook",
    svg: "actor.svg",
    traits: { locomotion: "walk", mount_anchor: "ground" },
    bounds: { width: 108, height: 294, head_top_y: -294, chest_y: -188, mouth_box: [-6, -246, 18, -224] },
    poses: ["idle", "walk_a", "walk_b", "gesture"],
    default_slots: { pose: "idle", mouth: "X", eyes: "open", expression: "gentle" },
  }, { "actor.svg": svg });
}

// ============================================================================
// 5. SANDWICH SETPIECE: crystal_coffin
//    - `back.svg` (z = 11.4): Carved stone pedestal, gilded filigree base & crimson velvet pillow
//    - `mount` (z = 12.0, offset [0, -48]): Snow White supine rests right on the velvet mattress!
//    - `front.svg` (z = 12.6): Semi-transparent faceted glass canopy & golden ribs OVER Snow White!
// ============================================================================
function buildCrystalCoffinSetpiece() {
  const backSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-210 -160 420 180">
  <defs>
    <linearGradient id="ccStone" x1="0" y1="-48" x2="0" y2="8">
      <stop offset="0%" stop-color="#6c7d9e" />
      <stop offset="100%" stop-color="#364361" />
    </linearGradient>
    <linearGradient id="ccGold" x1="-180" y1="-52" x2="180" y2="0">
      <stop offset="0%" stop-color="#ffe28a" />
      <stop offset="100%" stop-color="#b88425" />
    </linearGradient>
  </defs>

  <!-- Ground Shadow & Carved Marble Bier Base -->
  <ellipse id="cc_shadow" cx="0" cy="6" rx="198" ry="16" fill="rgba(6,10,24,0.52)" />
  <polygon id="cc_plinth" points="-192,4 192,4 176,-16 -176,-16" fill="#2a354f" stroke="#8ea4cc" stroke-width="1.5" />
  <rect id="cc_pedestal" x="-172" y="-48" width="344" height="34" rx="4" fill="url(#ccStone)" stroke="url(#ccGold)" stroke-width="3" />

  <!-- Rear Dark Glass Backdrop Inside Coffin -->
  <polygon id="cc_rear_glass" points="-166,-48 166,-48 142,-128 -142,-128" fill="rgba(26,46,78,0.45)" />

  <!-- Plush Crimson Velvet Mattress & Golden Tassel Pillow (y = -48) -->
  <rect id="cc_mattress" x="-162" y="-56" width="324" height="12" rx="5" fill="#7a1632" stroke="#d9a848" stroke-width="1.5" />
  <ellipse id="cc_pillow" cx="-102" cy="-58" rx="36" ry="12" fill="#a82044" stroke="#f2cc6e" stroke-width="1.8" />
</svg>`;

  const frontSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-210 -160 420 180">
  <!-- Translucent Faceted Crystal Lid Rendered IN FRONT OF Supine Occupant! -->
  <polygon id="cc_glass_front" points="-168,-48 168,-48 142,-128 -142,-128"
           fill="rgba(195,235,255,0.20)" stroke="#ffe082" stroke-width="3.2" />
  <!-- Specular Diagonal Crystal Reflections -->
  <polygon id="cc_gleam_1" points="-54,-48 -26,-48 -2,-126 -28,-126" fill="rgba(255,255,255,0.22)" />
  <polygon id="cc_gleam_2" points="48,-48 64,-48 88,-126 74,-126" fill="rgba(255,255,255,0.18)" />
  <!-- Gilded Facet Ribs & Top Crest (clear of occupant face!) -->
  <line id="cc_rib_l" x1="-136" y1="-48" x2="-116" y2="-128" stroke="#f2c968" stroke-width="2.4" />
  <line id="cc_rib_r" x1="112" y1="-48" x2="94" y2="-128" stroke="#f2c968" stroke-width="2.4" />
  <line id="cc_ridge" x1="-142" y1="-128" x2="142" y2="-128" stroke="#fff0b3" stroke-width="3.5" />
</svg>`;

  writePrefab("storybook/setpieces/crystal_coffin", {
    schema: "vf-prefab.setpiece/v1",
    id: "crystal_coffin",
    style: "storybook",
    back_svg: "back.svg",
    front_svg: "front.svg",
    bounds: { width: 384, height: 140 },
    mount: {
      offset: [0, -52],
      required_posture: "lying_supine",
      occupant_scale: 0.96,
    },
  }, { "back.svg": backSvg, "front.svg": frontSvg });
}

// ============================================================================
// 6. SYMBOLIC MACRO PROPS: poisoned_apple_macro & fallen_apple_macro
// ============================================================================
function buildMacroProps() {
  const poisonSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-200 -200 400 400">
  <defs>
    <radialGradient id="venomHalo" cx="0" cy="0" r="175">
      <stop offset="0%" stop-color="#2ee59d" stop-opacity="0.38" />
      <stop offset="65%" stop-color="#9e142f" stop-opacity="0.16" />
      <stop offset="100%" stop-color="#0b132b" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="appleBody" cx="-28" cy="-24" r="120">
      <stop offset="0%" stop-color="#ff4d6d" />
      <stop offset="60%" stop-color="#c9184a" />
      <stop offset="100%" stop-color="#590d22" />
    </radialGradient>
  </defs>
  <circle id="pa_halo" cx="0" cy="0" r="170" fill="url(#venomHalo)" />
  <circle id="pa_ring" cx="0" cy="0" r="120" fill="none" stroke="rgba(46,229,157,0.48)" stroke-width="2.5" />
  <path id="pa_stem" d="M 0,-72 C 4,-104 16,-122 26,-126" fill="none" stroke="#5c3820" stroke-width="9" />
  <path id="pa_leaf" d="M 10,-106 C 36,-142 78,-128 74,-96 C 46,-92 24,-96 10,-106 Z" fill="#2d9e64" stroke="#185e3a" stroke-width="2.5" />
  <path id="pa_body" d="M 0,-64 C 42,-98 104,-68 96,12 C 88,82 40,108 0,92 C -40,108 -88,82 -96,12 C -104,-68 -42,-98 0,-64 Z" fill="url(#appleBody)" />
  <path id="pa_drip" data-deform="flame_flicker"
        d="M -66,-44 C -40,-70 -18,-56 0,-60 C 18,-56 42,-70 68,-44 C 58,-22 50,12 42,-16 C 34,-36 22,-18 14,18 C 6,-22 -6,-36 -18,-10 C -26,-34 -42,-28 -48,4 C -56,-26 -62,-28 -66,-44 Z"
        fill="rgba(46,229,157,0.85)" />
  <ellipse id="pa_spec" cx="-38" cy="-16" rx="14" ry="28" fill="rgba(255,255,255,0.55)" />
</svg>`;

  writePrefab("storybook/props/poisoned_apple_macro", {
    schema: "vf-prefab.prop/v1",
    id: "poisoned_apple_macro",
    style: "storybook",
    svg: "prop.svg",
    bounds: { width: 340, height: 340 },
  }, { "prop.svg": poisonSvg });

  const fallenSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-240 -180 480 360">
  <defs>
    <radialGradient id="faSpot" cx="0" cy="20" r="190">
      <stop offset="0%" stop-color="#3a5a78" stop-opacity="0.36" />
      <stop offset="100%" stop-color="#0b1320" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="faRed" cx="-16" cy="-10" r="95">
      <stop offset="0%" stop-color="#ff4d6d" />
      <stop offset="100%" stop-color="#690b22" />
    </radialGradient>
  </defs>
  <ellipse id="fa_glow" cx="0" cy="24" rx="200" ry="110" fill="url(#faSpot)" />
  <ellipse id="fa_moss" cx="0" cy="64" rx="190" ry="44" fill="#183328" />
  <ellipse id="fa_shadow" cx="6" cy="58" rx="76" ry="16" fill="rgba(5,8,16,0.65)" />
  <!-- Rolled Crimson Apple with Pale Ivory Bite Mark! -->
  <path id="fa_apple" d="M -18,-38 C 28,-66 82,-30 74,24 C 66,64 16,74 -24,56 C -68,54 -84,8 -62,-28 C -48,-46 -30,-42 -18,-38 Z" fill="url(#faRed)" />
  <ellipse id="fa_bite" cx="56" cy="-6" rx="22" ry="26" fill="#fff5d6" stroke="#d4b483" stroke-width="3" />
  <path id="fa_stem" d="M -64,6 L -96,18" fill="none" stroke="#54351e" stroke-width="7" />
  <ellipse id="fa_hi" cx="-26" cy="-14" rx="18" ry="10" fill="rgba(255,255,255,0.45)" />
  <!-- Scattered White Forest Petals -->
  <circle id="fl_1" cx="-118" cy="52" r="7" fill="#eef6ff" />
  <circle id="fl_2" cx="114" cy="62" r="6" fill="#eef6ff" />
</svg>`;

  writePrefab("storybook/props/fallen_apple_macro", {
    schema: "vf-prefab.prop/v1",
    id: "fallen_apple_macro",
    style: "storybook",
    svg: "prop.svg",
    bounds: { width: 380, height: 300 },
  }, { "prop.svg": fallenSvg });
}

// ============================================================================
// 7. EIGHT MULTIPLANE 5-LAYER PARALLAX STAGES (`16:9` + `9:16`)
//    Every stage includes overscan (-300..+1580) & `data-parallax` (0.18 / 0.42 / 0.76 / 1.0 / 1.36)
// ============================================================================

// Stage 1: winter_castle_window (Snowy ebony window frame, distant snowy spires, warm candle sill)
function buildWinterCastleWindowStage() {
  const svg16x9 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="wcSky" x1="0" y1="0" x2="0" y2="560">
      <stop offset="0%" stop-color="#101d36" />
      <stop offset="100%" stop-color="#2c4870" />
    </linearGradient>
    <radialGradient id="wcCandle" cx="930" cy="435" r="145">
      <stop offset="0%" stop-color="#ffe299" stop-opacity="0.42" />
      <stop offset="100%" stop-color="#ffe299" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect id="sky" data-z="0" data-parallax="0.15" x="-320" y="-100" width="1920" height="700" fill="url(#wcSky)" />
  <path id="snow_hills" data-z="1" data-parallax="0.38" d="M -260,470 C 40,360 340,440 640,370 C 920,310 1220,420 1560,360 L 1560,560 L -260,560 Z" fill="#8aa6c9" />
  <polygon id="spire_1" data-z="1.4" data-parallax="0.45" points="540,410 568,255 596,410" fill="#526d94" />
  <polygon id="spire_2" data-z="1.4" data-parallax="0.45" points="590,415 626,210 662,415" fill="#6482ab" />

  <!-- Ebony Gothic Window Arch & Stone Interior -->
  <path id="stone_wall_l" data-z="3" data-parallax="0.82" d="M -320,-80 L 290,-80 L 290,585 L -320,585 Z" fill="#252033" />
  <path id="stone_wall_r" data-z="3" data-parallax="0.82" d="M 990,-80 L 1600,-80 L 1600,585 L 990,585 Z" fill="#252033" />
  <path id="ebony_arch" data-z="3.4" data-parallax="0.85"
        d="M 270,510 L 270,150 C 270,40 1010,40 1010,150 L 1010,510 L 966,510 L 966,165 C 966,84 314,84 314,165 L 314,510 Z" fill="#15111c" stroke="#3d334d" stroke-width="4" />
  <rect id="ebony_sill" data-z="3.6" data-parallax="0.88" x="240" y="495" width="800" height="86" fill="#1b1624" stroke="#473b59" stroke-width="3" />
  <rect id="snow_ledge" data-z="3.5" data-parallax="0.85" x="314" y="482" width="652" height="16" rx="6" fill="#eef6ff" />

  <g data-z="3.8" data-parallax="0.88">
    <circle id="candle_halo" data-parent="candle_flame" data-light-beam="true" cx="930" cy="435" r="140" fill="url(#wcCandle)" />
    <rect id="candle_wax" x="922" y="446" width="16" height="48" rx="3" fill="#fff6e0" />
    <path id="candle_flame" d="M 930,420 C 937,432 936,442 930,445 C 924,442 923,432 930,420 Z" fill="#ffd966" />
  </g>

  <rect id="floor" data-z="4" x="-320" y="572" width="1920" height="220" fill="#2c233b" />
  <ellipse id="rug" data-z="4.2" cx="620" cy="596" rx="380" ry="34" fill="#6e1d38" stroke="#d4a64a" stroke-width="2.5" />

  <!-- Foreground Multiplane Velvet Drape Silhouettes ('parallax=1.35') -->
  <path id="fg_drape_l" data-z="32" data-parallax="1.35" d="M -180,-80 L 96,-80 C 68,190 42,420 18,740 L -180,740 Z" fill="#3b1022" />
  <path id="fg_drape_r" data-z="32" data-parallax="1.35" d="M 1184,-80 L 1460,-80 L 1460,740 L 1262,740 C 1238,420 1212,190 1184,-80 Z" fill="#3b1022" />
</svg>`;

  const svg9x16 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280">
  <rect id="sky" data-z="0" data-parallax="0.15" x="-200" y="-80" width="1120" height="1040" fill="#1b3054" />
  <path id="ebony_arch" data-z="3" data-parallax="0.85" d="M 90,880 L 90,280 C 90,140 630,140 630,280 L 630,880 L 585,880 L 585,300 C 585,190 135,190 135,300 L 135,880 Z" fill="#15111c" />
  <rect id="floor" data-z="4" x="-200" y="956" width="1120" height="360" fill="#2c233b" />
</svg>`;

  writePrefab("storybook/stages/winter_castle_window", {
    schema: "vf-prefab.stage/v1",
    id: "winter_castle_window",
    style: "storybook",
    environment: "indoor",
    weather: "snow",
    post_process: { warmth: -0.12, vignette: 0.30, bloom_intensity: 0.24 },
    background: [18, 26, 48, 255],
    layouts: {
      "16:9": { width: 1280, height: 720, ground_y: 580, svg: "stage-16x9.svg", anchors: standardStageAnchors16x9(584) },
      "9:16": { width: 720, height: 1280, ground_y: 960, svg: "stage-9x16.svg", anchors: standardStageAnchors9x16(966) },
    },
  }, { "stage-16x9.svg": svg16x9, "stage-9x16.svg": svg9x16 });
}

// Stage 2: royal_mirror_hall (Multiplane Gothic Pillars + Gilded Magic Mirror Pedestal)
function buildRoyalMirrorHallStage() {
  const svg16x9 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="hallWall" x1="0" y1="0" x2="0" y2="580">
      <stop offset="0%" stop-color="#161329" />
      <stop offset="100%" stop-color="#2a2145" />
    </linearGradient>
    <linearGradient id="hallFloor" x1="0" y1="560" x2="0" y2="720">
      <stop offset="0%" stop-color="#352a4a" />
      <stop offset="100%" stop-color="#151122" />
    </linearGradient>
    <radialGradient id="mirrorGlow" cx="840" cy="300" r="245">
      <stop offset="0%" stop-color="#6fffe9" stop-opacity="0.30" />
      <stop offset="100%" stop-color="#6fffe9" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="glassWin" x1="0" y1="80" x2="0" y2="450">
      <stop offset="0%" stop-color="#29528f" />
      <stop offset="100%" stop-color="#142347" />
    </linearGradient>
  </defs>

  <rect id="wall" data-z="0" data-parallax="0.18" x="-320" y="-100" width="1920" height="700" fill="url(#hallWall)" />
  <path id="win_l" data-z="1" data-parallax="0.48" d="M 150,455 L 150,175 C 150,90 300,90 300,175 L 300,455 Z" fill="url(#glassWin)" stroke="#5c4e7a" stroke-width="8" />
  <path id="win_c" data-z="1" data-parallax="0.48" d="M 435,455 L 435,165 C 435,80 575,80 575,165 L 575,455 Z" fill="url(#glassWin)" stroke="#5c4e7a" stroke-width="8" />
  <rect id="mid_pil_1" data-z="2" data-parallax="0.74" x="345" y="-60" width="48" height="640" fill="#221b38" />
  <rect id="mid_pil_2" data-z="2" data-parallax="0.74" x="635" y="-60" width="48" height="640" fill="#221b38" />

  <g data-z="3">
    <ellipse id="mirror_aura" data-parent="mirror_surface" data-light-beam="true" cx="840" cy="300" rx="230" ry="230" fill="url(#mirrorGlow)" />
    <path id="mirror_frame" d="M 738,496 L 738,248 C 738,144 942,144 942,248 L 942,496 Z" fill="#c99636" stroke="#7d5613" stroke-width="5" />
    <path id="mirror_surface" d="M 756,474 L 756,256 C 756,166 924,166 924,256 L 924,474 Z" fill="#0d2a42" stroke="#ffe082" stroke-width="2" />
    <rect id="mirror_base" x="720" y="490" width="240" height="86" rx="6" fill="#4f3e61" stroke="#b8892d" stroke-width="3" />
  </g>

  <rect id="floor" data-z="4" x="-320" y="568" width="1920" height="220" fill="url(#hallFloor)" />
  <path id="carpet" data-z="4.2" d="M 120,576 L 1160,576 L 1280,720 L 0,720 Z" fill="#5e1730" stroke="#c99b42" stroke-width="3" />

  <!-- Foreground Multiplane Gothic Columns & Velvet Drapes ('parallax=1.36') -->
  <rect id="fg_col_l" data-z="32" data-parallax="1.36" x="-95" y="-80" width="155" height="820" fill="#120e1f" />
  <path id="fg_drape_r" data-z="32" data-parallax="1.36" d="M 1190,-80 L 1420,-80 L 1420,760 L 1235,760 Z" fill="#451024" />
</svg>`;

  const svg9x16 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280">
  <defs>
    <radialGradient id="mirrorGlowV" cx="360" cy="480" r="240">
      <stop offset="0%" stop-color="#6fffe9" stop-opacity="0.30" />
      <stop offset="100%" stop-color="#6fffe9" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect id="wall" data-z="0" data-parallax="0.18" x="-200" y="-80" width="1120" height="1040" fill="#201a38" />
  <g data-z="3">
    <ellipse id="mirror_aura" data-parent="mirror_surface" data-light-beam="true" cx="360" cy="480" rx="220" ry="220" fill="url(#mirrorGlowV)" />
    <path id="mirror_frame" d="M 248,680 L 248,408 C 248,292 472,292 472,408 L 472,680 Z" fill="#c99636" stroke="#7d5613" stroke-width="5" />
    <path id="mirror_surface" d="M 268,656 L 268,418 C 268,318 452,318 452,418 L 452,656 Z" fill="#0d2a42" stroke="#ffe082" stroke-width="2" />
    <rect id="mirror_base" x="234" y="674" width="252" height="286" rx="8" fill="#4f3e61" stroke="#b8892d" stroke-width="3" />
  </g>
  <rect id="floor" data-z="4" x="-200" y="952" width="1120" height="360" fill="#231c38" />
</svg>`;

  writePrefab("storybook/stages/royal_mirror_hall", {
    schema: "vf-prefab.stage/v1",
    id: "royal_mirror_hall",
    style: "storybook",
    environment: "indoor",
    weather: "gold_dust",
    post_process: { warmth: -0.08, vignette: 0.34, bloom_intensity: 0.25 },
    background: [22, 18, 42, 255],
    layouts: {
      "16:9": {
        width: 1280,
        height: 720,
        ground_y: 576,
        svg: "stage-16x9.svg",
        anchors: standardStageAnchors16x9(582, {
          slot_right: { pos: [740, 582], scale: 0.96, z: 12, facing: "left" },
          pedestal_top: { pos: [840, 396], scale: 1.0, z: 8, facing: "left" },
        }),
      },
      "9:16": {
        width: 720,
        height: 1280,
        ground_y: 960,
        svg: "stage-9x16.svg",
        anchors: standardStageAnchors9x16(968, {
          pedestal_top: { pos: [360, 582], scale: 1.0, z: 8, facing: "left" },
        }),
      },
    },
  }, { "stage-16x9.svg": svg16x9, "stage-9x16.svg": svg9x16 });
}

// Stage 3: queen_alchemy_dungeon (Stone Vaults + Bubbling Emerald Cauldron + Hanging Chains FG!)
function buildQueenAlchemyDungeonStage() {
  const svg16x9 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="dgWall" x1="0" y1="0" x2="0" y2="580">
      <stop offset="0%" stop-color="#0d131a" />
      <stop offset="100%" stop-color="#1b2830" />
    </linearGradient>
    <radialGradient id="cauldronGlow" cx="650" cy="490" r="240">
      <stop offset="0%" stop-color="#2ee59d" stop-opacity="0.46" />
      <stop offset="100%" stop-color="#2ee59d" stop-opacity="0" />
    </radialGradient>
  </defs>

  <rect id="wall" data-z="0" data-parallax="0.18" x="-320" y="-100" width="1920" height="700" fill="url(#dgWall)" />
  <path id="vault_arch" data-z="1.5" data-parallax="0.52"
        d="M -100,580 L -100,220 C -100,20 1380,20 1380,220 L 1380,580 L 1260,580 L 1260,250 C 1260,95 20,95 20,250 L 20,580 Z" fill="#131c22" />
  <!-- Potion Shelves -->
  <rect id="shelf" data-z="2" data-parallax="0.72" x="880" y="250" width="210" height="260" rx="4" fill="#29201b" stroke="#17110e" stroke-width="4" />
  <circle id="jar1" data-z="2.2" data-parallax="0.72" cx="925" cy="308" r="14" fill="#e63956" />
  <circle id="jar2" data-z="2.2" data-parallax="0.72" cx="975" cy="306" r="16" fill="#2ee59d" />
  <rect id="jar3" data-z="2.2" data-parallax="0.72" x="1020" y="286" width="24" height="38" rx="4" fill="#9b5de5" />

  <!-- Bubbling Emerald Alchemy Cauldron with Parent-Locked Green Halo -->
  <g data-z="3.2" data-parallax="0.92">
    <circle id="brew_halo" data-parent="brew_surface" data-light-beam="true" cx="650" cy="490" r="230" fill="url(#cauldronGlow)" />
    <ellipse id="cauldron_body" cx="650" cy="526" rx="86" ry="56" fill="#1f242d" stroke="#394352" stroke-width="3" />
    <ellipse id="brew_surface" cx="650" cy="482" rx="72" ry="16" fill="#2ee59d" />
  </g>

  <rect id="floor" data-z="4" x="-320" y="568" width="1920" height="220" fill="#141c21" />

  <!-- Foreground Dungeon Arch & Hanging Chains ('parallax=1.38') -->
  <rect id="fg_stone_l" data-z="32" data-parallax="1.38" x="-110" y="-80" width="165" height="820" fill="#090d12" />
  <rect id="fg_chain_1" data-z="32" data-parallax="1.38" x="1140" y="-60" width="10" height="360" fill="#0c1117" />
  <circle id="fg_ring_1" data-z="32" data-parallax="1.38" cx="1145" cy="316" r="18" fill="none" stroke="#0c1117" stroke-width="8" />
</svg>`;

  const svg9x16 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280">
  <rect id="wall" data-z="0" data-parallax="0.18" x="-200" y="-80" width="1120" height="1040" fill="#131e24" />
  <ellipse id="cauldron_body" data-z="3.2" cx="360" cy="910" rx="82" ry="52" fill="#1f242d" />
  <ellipse id="brew_surface" data-z="3.3" cx="360" cy="868" rx="68" ry="15" fill="#2ee59d" />
  <rect id="floor" data-z="4" x="-200" y="952" width="1120" height="360" fill="#0f171c" />
</svg>`;

  writePrefab("storybook/stages/queen_alchemy_dungeon", {
    schema: "vf-prefab.stage/v1",
    id: "queen_alchemy_dungeon",
    style: "storybook",
    environment: "indoor",
    weather: "poison_mist",
    post_process: { warmth: -0.38, vignette: 0.48, bloom_intensity: 0.30 },
    background: [13, 19, 26, 255],
    layouts: {
      "16:9": { width: 1280, height: 720, ground_y: 576, svg: "stage-16x9.svg", anchors: standardStageAnchors16x9(582) },
      "9:16": { width: 720, height: 1280, ground_y: 960, svg: "stage-9x16.svg", anchors: standardStageAnchors9x16(966) },
    },
  }, { "stage-16x9.svg": svg16x9, "stage-9x16.svg": svg9x16 });
}

// Stage 4: dark_thorn_woods (Twisted Multiplane Forest + Foreground Whipping Thorn Trunks!)
function buildDarkThornWoodsStage() {
  const svg16x9 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="twSky" x1="0" y1="0" x2="0" y2="570">
      <stop offset="0%" stop-color="#0a1626" />
      <stop offset="60%" stop-color="#152f42" />
      <stop offset="100%" stop-color="#224a54" />
    </linearGradient>
  </defs>

  <rect id="sky" data-z="0" data-parallax="0.15" x="-320" y="-100" width="1920" height="700" fill="url(#twSky)" />
  <circle id="eerie_moon" data-z="0.5" data-parallax="0.20" cx="1020" cy="145" r="46" fill="#dceefb" opacity="0.85" />

  <!-- Far Mountain & Pine Silhouette ('parallax=0.42') -->
  <path id="far_pines" data-z="1" data-parallax="0.42"
        d="M -260,570 L -120,330 L 10,490 L 160,260 L 310,480 L 490,290 L 650,490 L 830,250 L 990,470 L 1180,280 L 1460,570 Z" fill="#122836" />

  <!-- Midground Gnarled Trees ('parallax=0.76') -->
  <path id="mid_tree_1" data-z="2.2" data-parallax="0.76" d="M 220,575 L 245,120 L 295,120 L 325,575 Z" fill="#0d1e29" />
  <path id="mid_tree_2" data-z="2.2" data-parallax="0.76" d="M 690,575 L 720,90 L 775,90 L 810,575 Z" fill="#0d1e29" />
  <path id="branch_1" data-z="2.3" data-parallax="0.76" d="M 265,240 C 360,180 450,195 520,250 L 505,264 C 440,218 360,212 270,265 Z" fill="#0d1e29" />
  <!-- Ground Mist -->
  <ellipse id="mist_1" data-z="3.2" data-parallax="0.90" cx="640" cy="548" rx="760" ry="46" fill="rgba(148,205,219,0.14)" />

  <rect id="ground" data-z="4" x="-320" y="564" width="1920" height="220" fill="#0e1f21" />
  <path id="trail" data-z="4.2" d="M -220,594 C 240,570 760,608 1480,578 L 1480,628 C 760,646 240,620 -220,636 Z" fill="#233633" />

  <!-- Foreground Twisted Thorn Occluders ('parallax=1.38' — sweep dramatically across lens during LATERAL_TRACK!) -->
  <path id="fg_trunk_l" data-z="32" data-parallax="1.38"
        d="M -140,-80 L 42,-80 C 18,180 28,440 68,740 L -140,740 Z" fill="#071017" />
  <path id="fg_thorn_r" data-z="32" data-parallax="1.38"
        d="M 1215,-80 L 1420,-80 L 1420,740 L 1185,740 C 1225,450 1235,200 1215,-80 Z" fill="#071017" />
</svg>`;

  const svg9x16 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280">
  <rect id="sky" data-z="0" data-parallax="0.15" x="-200" y="-80" width="1120" height="1040" fill="#132b3d" />
  <polygon id="p1" data-z="2" data-parallax="0.72" points="40,960 140,360 240,960" fill="#0d1e29" />
  <polygon id="p2" data-z="2" data-parallax="0.72" points="470,960 580,320 690,960" fill="#0d1e29" />
  <rect id="ground" data-z="4" x="-200" y="952" width="1120" height="360" fill="#0e1f21" />
</svg>`;

  writePrefab("storybook/stages/dark_thorn_woods", {
    schema: "vf-prefab.stage/v1",
    id: "dark_thorn_woods",
    style: "storybook",
    environment: "outdoor",
    weather: "none",
    post_process: { warmth: -0.32, vignette: 0.44, bloom_intensity: 0.16 },
    background: [10, 22, 38, 255],
    layouts: {
      "16:9": { width: 1280, height: 720, ground_y: 576, svg: "stage-16x9.svg", anchors: standardStageAnchors16x9(584) },
      "9:16": { width: 720, height: 1280, ground_y: 960, svg: "stage-9x16.svg", anchors: standardStageAnchors9x16(966) },
    },
  }, { "stage-16x9.svg": svg16x9, "stage-9x16.svg": svg9x16 });
}

// Stage 5: dwarf_cottage_interior (TRUE Cozy Indoor Timber Cottage — Stone Hearth, Oak Table & 7 Mugs!)
function buildDwarfCottageInteriorStage() {
  const svg16x9 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="ciWall" x1="0" y1="0" x2="0" y2="575">
      <stop offset="0%" stop-color="#472d1e" />
      <stop offset="100%" stop-color="#69422b" />
    </linearGradient>
    <radialGradient id="hearthGlow" cx="940" cy="485" r="280">
      <stop offset="0%" stop-color="#ffcf70" stop-opacity="0.46" />
      <stop offset="100%" stop-color="#ff9233" stop-opacity="0" />
    </radialGradient>
  </defs>

  <!-- Warm Timber Plank Walls & Window Showing Starry Forest Outside -->
  <rect id="wall" data-z="0" data-parallax="0.22" x="-320" y="-100" width="1920" height="690" fill="url(#ciWall)" />
  <rect id="beam_top" data-z="1" data-parallax="0.50" x="-320" y="75" width="1920" height="34" fill="#331e13" />
  <rect id="cottage_win" data-z="1.4" data-parallax="0.55" x="180" y="205" width="170" height="155" rx="10" fill="#18344f" stroke="#362014" stroke-width="10" />
  <line id="win_m1" data-z="1.5" data-parallax="0.55" x1="265" y1="205" x2="265" y2="360" stroke="#362014" stroke-width="7" />
  <line id="win_m2" data-z="1.5" data-parallax="0.55" x1="180" y1="282" x2="350" y2="282" stroke="#362014" stroke-width="7" />

  <!-- Long Carved Oak Table & Seven Little Wooden Mugs ('parallax=0.78') -->
  <g data-z="2.2" data-parallax="0.78">
    <rect id="oak_table_top" x="210" y="465" width="380" height="22" rx="5" fill="#8c5835" stroke="#4f2f1a" stroke-width="3" />
    <rect id="oak_leg_l" x="245" y="487" width="24" height="88" fill="#633c22" />
    <rect id="oak_leg_r" x="525" y="487" width="24" height="88" fill="#633c22" />
    <rect id="mug_1" x="245" y="443" width="16" height="22" rx="3" fill="#d9a76a" />
    <rect id="mug_2" x="285" y="443" width="16" height="22" rx="3" fill="#d9a76a" />
    <rect id="mug_3" x="325" y="443" width="16" height="22" rx="3" fill="#d9a76a" />
    <rect id="mug_4" x="365" y="443" width="16" height="22" rx="3" fill="#d9a76a" />
    <rect id="mug_5" x="405" y="443" width="16" height="22" rx="3" fill="#d9a76a" />
    <rect id="mug_6" x="445" y="443" width="16" height="22" rx="3" fill="#d9a76a" />
    <rect id="mug_7" x="485" y="443" width="16" height="22" rx="3" fill="#d9a76a" />
  </g>

  <!-- Stone Hearth Fireplace with Parent-Locked Golden Firelight -->
  <g data-z="2.8" data-parallax="0.86">
    <circle id="fire_halo" data-parent="hearth_flame" data-light-beam="true" cx="940" cy="485" r="270" fill="url(#hearthGlow)" />
    <path id="chimney" d="M 800,575 L 800,110 L 1080,110 L 1080,575 Z" fill="#5c534e" stroke="#3b3430" stroke-width="4" />
    <rect id="mantel" x="772" y="348" width="336" height="28" rx="6" fill="#3d2416" />
    <path id="firebox" d="M 848,575 L 848,445 C 848,388 1032,388 1032,445 L 1032,575 Z" fill="#1f120d" />
    <path id="hearth_flame" data-deform="flame_flicker"
          d="M 940,432 C 974,470 972,535 940,552 C 908,535 906,470 940,432 Z" fill="#ffb84d" />
    <path id="hearth_core" d="M 940,472 C 956,496 955,534 940,546 C 925,534 924,496 940,472 Z" fill="#fff2b2" />
  </g>

  <rect id="floor" data-z="4" x="-320" y="568" width="1920" height="220" fill="#3d2517" />
  <ellipse id="braided_rug" data-z="4.2" cx="630" cy="596" rx="340" ry="32" fill="#8f342a" stroke="#e0b36a" stroke-width="3" />

  <!-- Foreground Timber Posts ('parallax=1.34') -->
  <rect id="fg_post_l" data-z="32" data-parallax="1.34" x="-90" y="-80" width="135" height="820" fill="#24140c" />
  <rect id="fg_post_r" data-z="32" data-parallax="1.34" x="1235" y="-80" width="135" height="820" fill="#24140c" />
</svg>`;

  const svg9x16 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280">
  <rect id="wall" data-z="0" data-parallax="0.22" x="-200" y="-80" width="1120" height="1040" fill="#593724" />
  <path id="chimney" data-z="2.5" d="M 220,956 L 220,420 L 500,420 L 500,956 Z" fill="#5c534e" />
  <path id="firebox" data-z="2.6" d="M 268,956 L 268,810 C 268,750 452,750 452,810 L 452,956 Z" fill="#1f120d" />
  <path id="hearth_flame" data-z="2.7" d="M 360,795 C 392,835 390,905 360,925 C 330,905 328,835 360,795 Z" fill="#ffb84d" />
  <rect id="floor" data-z="4" x="-200" y="952" width="1120" height="360" fill="#3d2517" />
</svg>`;

  writePrefab("storybook/stages/dwarf_cottage_interior", {
    schema: "vf-prefab.stage/v1",
    id: "dwarf_cottage_interior",
    style: "storybook",
    environment: "indoor",
    weather: "gold_dust",
    post_process: { warmth: 0.45, vignette: 0.28, bloom_intensity: 0.34 },
    background: [58, 35, 22, 255],
    layouts: {
      "16:9": { width: 1280, height: 720, ground_y: 576, svg: "stage-16x9.svg", anchors: standardStageAnchors16x9(584) },
      "9:16": { width: 720, height: 1280, ground_y: 960, svg: "stage-9x16.svg", anchors: standardStageAnchors9x16(966) },
    },
  }, { "stage-16x9.svg": svg16x9, "stage-9x16.svg": svg9x16 });
}

// Stage 6: cottage_doorstep_clearing (Woodland Cottage Porch & Garden Fence for the Disguised Hag Scene!)
function buildCottageDoorstepClearingStage() {
  const svg16x9 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="cdSky" x1="0" y1="0" x2="0" y2="560">
      <stop offset="0%" stop-color="#1c4459" />
      <stop offset="100%" stop-color="#4e8982" />
    </linearGradient>
    <radialGradient id="winWarm" cx="350" cy="430" r="140">
      <stop offset="0%" stop-color="#ffd478" stop-opacity="0.38" />
      <stop offset="100%" stop-color="#ffd478" stop-opacity="0" />
    </radialGradient>
  </defs>

  <rect id="sky" data-z="0" data-parallax="0.16" x="-320" y="-100" width="1920" height="690" fill="url(#cdSky)" />
  <path id="hills" data-z="1" data-parallax="0.42" d="M -260,480 C 120,350 560,450 920,340 C 1180,270 1420,410 1580,360 L 1580,580 L -260,580 Z" fill="#26544e" />
  <polygon id="bg_pine1" data-z="1.6" data-parallax="0.65" points="860,575 935,180 1010,575" fill="#1b3f38" />
  <polygon id="bg_pine2" data-z="1.6" data-parallax="0.65" points="1020,575 1105,130 1190,575" fill="#15332d" />

  <!-- Close-Up Timber Cottage Facade on Left ('parallax=0.90') -->
  <g data-z="2.8" data-parallax="0.90">
    <circle id="porch_glow" data-parent="c_win" data-light-beam="true" cx="350" cy="430" r="135" fill="url(#winWarm)" />
    <rect id="c_wall" x="60" y="250" width="430" height="326" rx="8" fill="#6e472d" stroke="#3d2617" stroke-width="5" />
    <polygon id="c_roof" points="18,268 275,95 532,268" fill="#8c3227" stroke="#4d1913" stroke-width="5" />
    <path id="c_door" d="M 165,574 L 165,390 C 165,342 265,342 265,390 L 265,574 Z" fill="#3d2415" stroke="#26150c" stroke-width="4" />
    <rect id="c_win" x="305" y="388" width="96" height="84" rx="8" fill="#ffd275" stroke="#3d2415" stroke-width="6" />
  </g>

  <rect id="ground" data-z="4" x="-320" y="564" width="1920" height="220" fill="#234734" />
  <ellipse id="stone_step" data-z="4.2" cx="430" cy="588" rx="180" ry="22" fill="#636b66" />

  <!-- Foreground Pine Silhouette ('parallax=1.35') -->
  <polygon id="fg_pine_r" data-z="32" data-parallax="1.35" points="1180,740 1310,60 1440,740" fill="#0d211b" />
</svg>`;

  const svg9x16 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280">
  <rect id="sky" data-z="0" data-parallax="0.16" x="-200" y="-80" width="1120" height="1040" fill="#295c63" />
  <rect id="c_wall" data-z="2.8" x="110" y="620" width="380" height="336" fill="#6e472d" />
  <polygon id="c_roof" data-z="2.9" points="75,635 300,480 525,635" fill="#8c3227" />
  <rect id="ground" data-z="4" x="-200" y="952" width="1120" height="360" fill="#234734" />
</svg>`;

  writePrefab("storybook/stages/cottage_doorstep_clearing", {
    schema: "vf-prefab.stage/v1",
    id: "cottage_doorstep_clearing",
    style: "storybook",
    environment: "outdoor",
    weather: "gold_dust",
    post_process: { warmth: 0.14, vignette: 0.28, bloom_intensity: 0.22 },
    background: [28, 68, 89, 255],
    layouts: {
      "16:9": {
        width: 1280,
        height: 720,
        ground_y: 576,
        svg: "stage-16x9.svg",
        anchors: standardStageAnchors16x9(584, {
          slot_left: { pos: [395, 584], scale: 0.98, z: 12, facing: "right" },
          slot_right: { pos: [795, 584], scale: 0.98, z: 12, facing: "left" },
        }),
      },
      "9:16": { width: 720, height: 1280, ground_y: 960, svg: "stage-9x16.svg", anchors: standardStageAnchors9x16(966) },
    },
  }, { "stage-16x9.svg": svg16x9, "stage-9x16.svg": svg9x16 });
}

// Stage 7: crystal_coffin_glade (Moonlit Forest Sanctuary for the Crystal Coffin Vigil & Awakening!)
function buildCrystalCoffinGladeStage() {
  const svg16x9 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="cgSky" x1="0" y1="0" x2="0" y2="570">
      <stop offset="0%" stop-color="#091126" />
      <stop offset="65%" stop-color="#192c54" />
      <stop offset="100%" stop-color="#335285" />
    </linearGradient>
    <radialGradient id="cgMoonHalo" cx="640" cy="126" r="220">
      <stop offset="0%" stop-color="#eef7ff" stop-opacity="0.38" />
      <stop offset="100%" stop-color="#eef7ff" stop-opacity="0" />
    </radialGradient>
  </defs>

  <rect id="sky" data-z="0" data-parallax="0.15" x="-320" y="-100" width="1920" height="700" fill="url(#cgSky)" />
  <circle id="st1" data-z="0.4" data-parallax="0.15" cx="220" cy="95" r="2.4" fill="#ffffff" />
  <circle id="st2" data-z="0.4" data-parallax="0.15" cx="430" cy="128" r="2.6" fill="#fff6d6" />
  <circle id="st3" data-z="0.4" data-parallax="0.15" cx="890" cy="92" r="2.4" fill="#ffffff" />
  <circle id="st4" data-z="0.4" data-parallax="0.15" cx="1080" cy="135" r="2.2" fill="#d9f0ff" />

  <!-- Parent-Locked Sacred Moon & Symmetric Moonbeam Shaft Illuminating Center Altar! -->
  <circle id="moon_halo" data-z="0.8" data-parallax="0.22" data-parent="moon_disc" data-light-beam="true" cx="640" cy="126" r="215" fill="url(#cgMoonHalo)" />
  <polygon id="moon_shaft" data-z="0.9" data-parallax="0.22" data-parent="moon_disc" data-light-beam="true"
           points="585,142 695,142 870,610 410,610" fill="rgba(215,238,255,0.13)" />
  <circle id="moon_disc" data-z="1.0" data-parallax="0.22" cx="640" cy="126" r="52" fill="#fff9e6" />

  <!-- Distant Mountain Sanctuary ('parallax=0.45') -->
  <path id="peaks" data-z="1.6" data-parallax="0.45"
        d="M -260,510 L 40,330 L 290,470 L 540,340 L 760,460 L 1010,320 L 1320,470 L 1560,360 L 1560,580 L -260,580 Z" fill="#18294a" />
  <!-- Silver Birch Trunks ('parallax=0.76') -->
  <rect id="birch_l" data-z="2.4" data-parallax="0.76" x="195" y="-40" width="32" height="620" fill="#8ea4c8" opacity="0.45" />
  <rect id="birch_r" data-z="2.4" data-parallax="0.76" x="1055" y="-40" width="32" height="620" fill="#8ea4c8" opacity="0.45" />

  <rect id="ground" data-z="4" x="-320" y="564" width="1920" height="220" fill="#223659" />
  <ellipse id="sanctuary_dais" data-z="4.2" cx="640" cy="586" rx="340" ry="30" fill="rgba(220,236,255,0.24)" stroke="rgba(255,255,255,0.42)" stroke-width="2" />

  <!-- Foreground Dark Pine Silhouettes ('parallax=1.35') -->
  <polygon id="fg_tree_l" data-z="32" data-parallax="1.35" points="-140,740 -10,110 110,740" fill="#091224" />
  <polygon id="fg_tree_r" data-z="32" data-parallax="1.35" points="1170,740 1290,110 1420,740" fill="#091224" />
</svg>`;

  const svg9x16 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280">
  <rect id="sky" data-z="0" data-parallax="0.15" x="-200" y="-80" width="1120" height="1040" fill="#15264a" />
  <polygon id="moon_shaft" data-z="0.9" data-parallax="0.22" data-parent="moon_disc" data-light-beam="true" points="315,235 405,235 550,990 170,990" fill="rgba(215,238,255,0.13)" />
  <circle id="moon_disc" data-z="1.0" data-parallax="0.22" cx="360" cy="220" r="54" fill="#fff9e6" />
  <rect id="ground" data-z="4" x="-200" y="952" width="1120" height="360" fill="#223659" />
</svg>`;

  writePrefab("storybook/stages/crystal_coffin_glade", {
    schema: "vf-prefab.stage/v1",
    id: "crystal_coffin_glade",
    style: "storybook",
    environment: "outdoor",
    weather: "snow",
    post_process: { warmth: -0.22, vignette: 0.34, bloom_intensity: 0.28 },
    background: [9, 17, 38, 255],
    layouts: {
      "16:9": {
        width: 1280,
        height: 720,
        ground_y: 576,
        svg: "stage-16x9.svg",
        anchors: standardStageAnchors16x9(584, {
          coffin_altar: { pos: [545, 586], scale: 1.0, z: 12, facing: "right" },
          slot_right: { pos: [875, 584], scale: 0.98, z: 12, facing: "left" },
          slot_left: { pos: [435, 584], scale: 0.98, z: 12, facing: "right" },
        }),
      },
      "9:16": {
        width: 720,
        height: 1280,
        ground_y: 960,
        svg: "stage-9x16.svg",
        anchors: standardStageAnchors9x16(968, {
          coffin_altar: { pos: [300, 968], scale: 0.86, z: 12, facing: "right" },
          slot_right: { pos: [540, 968], scale: 0.94, z: 12, facing: "left" },
        }),
      },
    },
  }, { "stage-16x9.svg": svg16x9, "stage-9x16.svg": svg9x16 });
}

// Stage 8: dawn_kingdom_hill (Radiant Golden-Rose Sunrise Over Fairy-Tale Castle Horizon!)
function buildDawnKingdomHillStage() {
  const svg16x9 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="dkSky" x1="0" y1="0" x2="0" y2="560">
      <stop offset="0%" stop-color="#2b3a67" />
      <stop offset="48%" stop-color="#c96b7c" />
      <stop offset="100%" stop-color="#ffd285" />
    </linearGradient>
    <radialGradient id="dawnHalo" cx="640" cy="430" r="360">
      <stop offset="0%" stop-color="#fff3b8" stop-opacity="0.58" />
      <stop offset="100%" stop-color="#ffb35c" stop-opacity="0" />
    </radialGradient>
  </defs>

  <rect id="sky" data-z="0" data-parallax="0.15" x="-320" y="-100" width="1920" height="700" fill="url(#dkSky)" />
  <circle id="sun_halo" data-z="0.6" data-parallax="0.20" data-parent="dawn_sun" data-light-beam="true" cx="640" cy="430" r="350" fill="url(#dawnHalo)" />
  <circle id="dawn_sun" data-z="0.8" data-parallax="0.20" cx="640" cy="430" r="82" fill="#fff7cc" />

  <!-- Distant Fairy-Tale White Castle Tucked Cleanly Behind Sunrise Ridge ('parallax=0.40') -->
  <g data-z="1.2" data-parallax="0.40">
    <rect id="cas_main" x="920" y="340" width="96" height="110" fill="#ead4c5" stroke="#c49e92" stroke-width="2" />
    <polygon id="cas_sp1" points="914,340 942,265 970,340" fill="#c96b7c" />
    <polygon id="cas_sp2" points="966,340 994,245 1022,340" fill="#c96b7c" />
  </g>
  <path id="far_ridge" data-z="1.5" data-parallax="0.40"
        d="M -260,540 C 120,420 460,460 760,410 C 1020,370 1280,450 1560,410 L 1560,580 L -260,580 Z" fill="#6b4e71" />

  <!-- Rolling Green Wildflower Meadow Hill -->
  <path id="meadow" data-z="4" d="M -320,565 C 180,535 760,540 1600,575 L 1600,760 L -320,760 Z" fill="#3a6b4c" />
  <ellipse id="crest" data-z="4.2" cx="640" cy="586" rx="380" ry="30" fill="#4e8a5e" />

  <!-- Foreground Blossom Silhouette ('parallax=1.34') -->
  <circle id="fg_bush_l" data-z="32" data-parallax="1.34" cx="-30" cy="690" r="120" fill="#1e3d2b" />
  <circle id="fg_bush_r" data-z="32" data-parallax="1.34" cx="1310" cy="690" r="120" fill="#1e3d2b" />
</svg>`;

  const svg9x16 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280">
  <rect id="sky" data-z="0" data-parallax="0.15" x="-200" y="-80" width="1120" height="1040" fill="#c96b7c" />
  <circle id="dawn_sun" data-z="0.8" data-parallax="0.20" cx="360" cy="760" r="84" fill="#fff7cc" />
  <rect id="meadow" data-z="4" x="-200" y="952" width="1120" height="360" fill="#3a6b4c" />
</svg>`;

  writePrefab("storybook/stages/dawn_kingdom_hill", {
    schema: "vf-prefab.stage/v1",
    id: "dawn_kingdom_hill",
    style: "storybook",
    environment: "outdoor",
    weather: "gold_dust",
    post_process: { warmth: 0.52, vignette: 0.22, bloom_intensity: 0.36 },
    background: [43, 58, 103, 255],
    layouts: {
      "16:9": { width: 1280, height: 720, ground_y: 576, svg: "stage-16x9.svg", anchors: standardStageAnchors16x9(582) },
      "9:16": { width: 720, height: 1280, ground_y: 960, svg: "stage-9x16.svg", anchors: standardStageAnchors9x16(966) },
    },
  }, { "stage-16x9.svg": svg16x9, "stage-9x16.svg": svg9x16 });
}

buildSnowWhiteActor();
buildSnowWhiteSupineActor();
buildRoyalQueenActor();
buildPeddlerHagActor();
buildRoyalHuntsmanActor();
buildMirrorSpiritActor();
buildForestDwarfActor();
buildNoblePrinceActor();
buildCrystalCoffinSetpiece();
buildMacroProps();

buildWinterCastleWindowStage();
buildRoyalMirrorHallStage();
buildQueenAlchemyDungeonStage();
buildDarkThornWoodsStage();
buildDwarfCottageInteriorStage();
buildCottageDoorstepClearingStage();
buildCrystalCoffinGladeStage();
buildDawnKingdomHillStage();

console.log("[prefabs] Authored VF-Framework v2 Snow White pack: 8 actor forms, 1 sandwich crystal coffin setpiece, 2 macro props, 8 multiplane stages.");
