/**
 * Generates clean, standalone W3C `.svg` + `prefab.json` files on disk under `prefabs/storybook/` and `prefabs/kurzgesagt/`.
 *
 * Every generated `.svg` is a valid, standalone, human-editable vector file (editable in Figma/Illustrator/Inkscape)
 * that `framework/prefab-loader/svg-prefab-compiler.mjs` ingests purely via XML/SVG attributes — ZERO code coupling!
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

/**
 * Shared 6-Viseme Mouth SVG group (`X`, `B`, `C`, `D`, `E`, `F`) positioned at `(mx, my)`
 * Designed for unmistakable pixel-diff visibility at both CU and WS camera distances!
 */
function buildMouthVisemeSvg(mx, my, lipHex = "#c93b5b", scale = 1.0) {
  const w = (v) => Number((v * scale).toFixed(2));
  return `
  <!-- 6-Viseme Baked Lip-Sync Mouth Slots -->
  <g transform="translate(${mx},${my})">
    <path id="mouth_X" data-slot="mouth" data-variant="X" data-role="mouth"
          d="M ${w(-7)},0 C ${w(-2)},${w(2.4)} ${w(3)},${w(2.4)} ${w(8)},0"
          fill="none" stroke="${lipHex}" stroke-width="${w(2.4)}" />
    <path id="mouth_A" data-slot="mouth" data-variant="A" data-role="mouth"
          d="M ${w(-6.5)},${w(0.4)} L ${w(7.5)},${w(0.4)}"
          fill="none" stroke="${lipHex}" stroke-width="${w(2.8)}" />
    <g data-slot="mouth" data-variant="B" data-role="mouth">
      <path id="mouth_B_in" d="M ${w(-7)},${w(-1.5)} C ${w(-2)},${w(-3.2)} ${w(3)},${w(-3.2)} ${w(8)},${w(-1.5)} C ${w(7)},${w(4.8)} ${w(-6)},${w(4.8)} ${w(-7)},${w(-1.5)} Z"
            fill="#561024" stroke="${lipHex}" stroke-width="${w(2.1)}" />
      <rect id="mouth_B_teeth" x="${w(-5)}" y="${w(-1.4)}" width="${w(11)}" height="${w(2.4)}" fill="#fffaf5" />
    </g>
    <g data-slot="mouth" data-variant="C" data-role="mouth">
      <path id="mouth_C_in" d="M ${w(-8)},${w(-2.4)} C ${w(-2)},${w(-4.8)} ${w(4)},${w(-4.8)} ${w(9)},${w(-2.4)} C ${w(8)},${w(8.2)} ${w(-7)},${w(8.2)} ${w(-8)},${w(-2.4)} Z"
            fill="#4a0d20" stroke="${lipHex}" stroke-width="${w(2.2)}" />
      <rect id="mouth_C_teeth" x="${w(-5.5)}" y="${w(-2.2)}" width="${w(12)}" height="${w(3.0)}" fill="#fffdf9" />
    </g>
    <g data-slot="mouth" data-variant="D" data-role="mouth">
      <path id="mouth_D_in" d="M ${w(-9)},${w(-3.2)} C ${w(-2)},${w(-6.4)} ${w(4)},${w(-6.4)} ${w(10)},${w(-3.2)} C ${w(9.5)},${w(12.5)} ${w(-8.5)},${w(12.5)} ${w(-9)},${w(-3.2)} Z"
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

// ============================================================================
// PACK 1: STORYBOOK THEATRE (Cartoon Saloon / Gris Luminous Layered Storybook)
// ============================================================================

// 1A. Actor: waif_child (Slender barefoot storybook girl in tattered shawl & apron, holding optional match light)
function buildWaifChildActor() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-120 -290 240 310">
  <defs>
    <linearGradient id="shawlGrad" x1="-36" y1="-195" x2="38" y2="-85">
      <stop offset="0%" stop-color="#6f5878" />
      <stop offset="100%" stop-color="#3c2d48" />
    </linearGradient>
    <linearGradient id="dressGrad" x1="0" y1="-145" x2="0" y2="-18">
      <stop offset="0%" stop-color="#516688" />
      <stop offset="100%" stop-color="#29364f" />
    </linearGradient>
    <linearGradient id="apronGrad" x1="0" y1="-115" x2="0" y2="-20">
      <stop offset="0%" stop-color="#d8ceb8" />
      <stop offset="100%" stop-color="#9e927e" />
    </linearGradient>
    <linearGradient id="skinGrad" x1="-18" y1="-252" x2="20" y2="-195">
      <stop offset="0%" stop-color="#fff1e6" />
      <stop offset="100%" stop-color="#e7bfa8" />
    </linearGradient>
    <linearGradient id="hairGrad" x1="-26" y1="-265" x2="26" y2="-190">
      <stop offset="0%" stop-color="#e8b86d" />
      <stop offset="100%" stop-color="#9c6830" />
    </linearGradient>
    <radialGradient id="matchHalo" cx="46" cy="-148" r="64">
      <stop offset="0%" stop-color="#ffe89c" stop-opacity="0.85" />
      <stop offset="100%" stop-color="#ff8c2e" stop-opacity="0" />
    </radialGradient>
  </defs>

  <!-- Ground Contact Shadow -->
  <ellipse id="shadow" data-role="shadow" cx="0" cy="0" rx="44" ry="8" fill="rgba(10,14,28,0.46)" />

  <!-- Back Flowing Hair & Shawl Drape -->
  <path id="back_cloak" data-role="back_cloak" data-deform="wind_gentle"
        d="M -26,-184 C -54,-142 -58,-84 -46,-28 L 44,-28 C 54,-84 48,-142 24,-184 Z" fill="url(#shawlGrad)" />
  <path id="back_hair" data-role="back_hair" data-deform="wind_gentle"
        d="M -26,-238 C -38,-212 -38,-184 -24,-172 C -8,-166 12,-166 26,-174 C 36,-188 34,-214 24,-238 Z" fill="url(#hairGrad)" />

  <!-- Key-Pose Legs (idle / walk_a / walk_b) — deterministic pose states, zero aimless swaying! -->
  <g data-slot="pose" data-variant="idle" data-role="legs">
    <path id="legs_idle_l" d="M -13,-42 L -4,-42 L -5,-2 L -16,-2 Z" fill="#e6beaa" />
    <path id="legs_idle_r" d="M 4,-42 L 13,-42 L 15,-2 L 4,-2 Z" fill="#d9ad97" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="legs">
    <path id="legs_wa_l" d="M -14,-42 L -5,-42 L -22,-3 L -31,-6 Z" fill="#e6beaa" />
    <path id="legs_wa_r" d="M 5,-42 L 14,-42 L 26,-4 L 16,-1 Z" fill="#d9ad97" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="legs">
    <path id="legs_wb_l" d="M -12,-42 L -3,-42 L 10,-2 L 0,-2 Z" fill="#e6beaa" />
    <path id="legs_wb_r" d="M 3,-42 L 12,-42 L -8,-4 L -17,-6 Z" fill="#d9ad97" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="legs">
    <path id="legs_ge_l" d="M -13,-42 L -4,-42 L -5,-2 L -16,-2 Z" fill="#e6beaa" />
    <path id="legs_ge_r" d="M 4,-42 L 13,-42 L 15,-2 L 4,-2 Z" fill="#d9ad97" />
  </g>
  <g data-slot="pose" data-variant="hold_light" data-role="legs">
    <path id="legs_hl_l" d="M -13,-42 L -4,-42 L -5,-2 L -16,-2 Z" fill="#e6beaa" />
    <path id="legs_hl_r" d="M 4,-42 L 13,-42 L 15,-2 L 4,-2 Z" fill="#d9ad97" />
  </g>

  <!-- Pleated Storybook Skirt & Apron -->
  <path id="skirt" data-role="lower_garment" data-deform="wind_gentle"
        d="M -20,-116 L 20,-116 C 36,-82 44,-46 40,-22 L -40,-22 C -44,-46 -36,-82 -20,-116 Z" fill="url(#dressGrad)" />
  <path id="skirt_fold" data-role="lower_garment"
        d="M -12,-114 L -4,-114 L -10,-22 L -22,-22 Z" fill="rgba(18,24,42,0.34)" />
  <path id="apron" data-role="lower_garment"
        d="M -15,-114 L 16,-114 C 26,-82 30,-50 27,-28 L -25,-28 C -28,-50 -24,-82 -15,-114 Z" fill="url(#apronGrad)" />

  <!-- Neck (STRICTLY behind torso_garment: z=-1 < z=2!) -->
  <path id="neck" data-role="neck" d="M -7,-202 L 8,-202 L 10,-174 L -9,-174 Z" fill="url(#skinGrad)" />
  <path id="neck_shadow" data-role="neck" d="M -7,-200 C -2,-192 5,-192 8,-199 L 9,-189 C 3,-185 -3,-185 -8,-190 Z" fill="rgba(160,108,98,0.42)" />

  <!-- Bodice & Wrapped Winter Shawl Collar (TORSO_GARMENT z=2..5, cleanly covering neck base!) -->
  <path id="bodice" data-role="torso_garment" d="M -22,-182 L 22,-182 L 18,-112 L -18,-112 Z" fill="url(#dressGrad)" />
  <path id="shawl_wrap" data-role="collar_front"
        d="M -28,-184 C -10,-168 10,-168 28,-184 L 24,-142 C 6,-128 -8,-128 -24,-142 Z"
        fill="url(#shawlGrad)" stroke="#8e7599" stroke-width="1.5" />

  <!-- Head & Sculpted 3/4 Storybook Face -->
  <ellipse id="ear_l" data-role="head_base" cx="-19" cy="-222" rx="4.5" ry="7" fill="#e4b9a2" />
  <path id="head_base" data-role="head_base"
        d="M -20,-244 C -22,-224 -19,-206 -9,-198 C -1,-192 10,-192 17,-199 C 23,-208 25,-225 21,-243 C 15,-255 -14,-255 -20,-244 Z"
        fill="url(#skinGrad)" />
  <ellipse id="blush_l" data-role="face_shading" cx="-7" cy="-214" rx="6" ry="3.2" fill="rgba(238,128,142,0.42)" />
  <ellipse id="blush_r" data-role="face_shading" cx="15" cy="-214" rx="5.2" ry="3.0" fill="rgba(238,128,142,0.42)" />

  <!-- Eye Blink Slots (open / blink) -->
  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <path id="eye_l_bg" d="M -12,-226 C -8,-232 0,-232 3,-226 C 0,-221 -8,-221 -12,-226 Z" fill="#ffffff" />
    <path id="eye_r_bg" d="M 8,-226 C 11,-232 18,-232 20,-226 C 18,-221 11,-221 8,-226 Z" fill="#ffffff" />
    <ellipse id="iris_l" cx="-3.5" cy="-226" rx="4.0" ry="4.4" fill="#3b6ea8" />
    <ellipse id="iris_r" cx="14.5" cy="-226" rx="3.6" ry="4.3" fill="#3b6ea8" />
    <circle id="pup_l" cx="-3.0" cy="-226" r="2.0" fill="#141829" />
    <circle id="pup_r" cx="15.0" cy="-226" r="1.8" fill="#141829" />
    <circle id="catch_l" cx="-4.6" cy="-227.8" r="1.4" fill="#ffffff" />
    <circle id="catch_r" cx="13.5" cy="-227.8" r="1.3" fill="#ffffff" />
    <path id="lash_l" d="M -13,-227 C -8,-233 0,-233 4,-227" fill="none" stroke="#2a1e2e" stroke-width="2.2" />
    <path id="lash_r" d="M 7,-227 C 11,-233 18,-233 21,-227" fill="none" stroke="#2a1e2e" stroke-width="2.2" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="blink_l" d="M -12,-225 C -8,-221 0,-221 3,-225" fill="none" stroke="#2a1e2e" stroke-width="2.3" />
    <path id="blink_r" d="M 8,-225 C 11,-221 18,-221 20,-225" fill="none" stroke="#2a1e2e" stroke-width="2.3" />
  </g>

  <!-- Expression Brow Slots (neutral / gentle / sorrow / joy) -->
  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="bn_l" d="M -12,-235 C -7,-238 -1,-238 3,-235" fill="none" stroke="#6e4823" stroke-width="2.0" />
    <path id="bn_r" d="M 8,-235 C 12,-238 17,-238 20,-235" fill="none" stroke="#6e4823" stroke-width="2.0" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="bg_l" d="M -12,-235 C -7,-239 -1,-239 3,-236" fill="none" stroke="#6e4823" stroke-width="2.0" />
    <path id="bg_r" d="M 8,-236 C 12,-239 17,-239 20,-235" fill="none" stroke="#6e4823" stroke-width="2.0" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="bs_l" d="M -12,-233 C -7,-235 -1,-239 3,-240" fill="none" stroke="#6e4823" stroke-width="2.2" />
    <path id="bs_r" d="M 8,-240 C 12,-239 17,-235 20,-233" fill="none" stroke="#6e4823" stroke-width="2.2" />
  </g>
  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="bj_l" d="M -12,-237 C -7,-242 -1,-241 3,-237" fill="none" stroke="#6e4823" stroke-width="2.1" />
    <path id="bj_r" d="M 8,-237 C 12,-241 17,-242 20,-237" fill="none" stroke="#6e4823" stroke-width="2.1" />
  </g>

  ${buildMouthVisemeSvg(5, -207, "#c94462", 0.92)}

  <!-- Golden Storybook Fringe & Side Locks -->
  <path id="front_hair" data-role="front_hair"
        d="M -24,-232 C -25,-263 24,-263 25,-232 C 16,-243 5,-245 -5,-239 C -13,-243 -19,-238 -24,-232 Z"
        fill="url(#hairGrad)" />
  <path id="side_lock" data-role="front_hair" data-deform="wind_gentle"
        d="M -23,-238 C -29,-218 -28,-196 -18,-184 C -18,-198 -15,-216 -12,-238 Z"
        fill="url(#hairGrad)" />

  <!-- Key-Pose Front Arms (idle / walk_a / walk_b / gesture / hold_light) -->
  <g data-slot="pose" data-variant="idle" data-role="arm_front">
    <path id="arm_idle_l" d="M -22,-172 C -24,-150 -16,-132 -6,-126 L 0,-132 C -8,-138 -14,-152 -14,-172 Z" fill="#5d4868" />
    <path id="arm_idle_r" d="M 20,-172 C 22,-150 14,-132 4,-126 L -2,-132 C 6,-138 12,-152 12,-172 Z" fill="#5d4868" />
    <circle id="hands_clasped" cx="0" cy="-127" r="5.5" fill="#f3cbb6" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="arm_front">
    <path id="arm_wa_l" d="M -20,-172 L -34,-128 L -26,-125 L -12,-170 Z" fill="#5d4868" />
    <path id="arm_wa_r" d="M 18,-172 L 32,-130 L 24,-126 L 10,-170 Z" fill="#5d4868" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="arm_front">
    <path id="arm_wb_l" d="M -18,-172 L -4,-128 L -12,-125 L -24,-170 Z" fill="#5d4868" />
    <path id="arm_wb_r" d="M 18,-172 L 6,-130 L 14,-126 L 24,-170 Z" fill="#5d4868" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="arm_front">
    <path id="arm_ge_l" d="M -20,-172 L -10,-136 L -2,-140 L -12,-172 Z" fill="#5d4868" />
    <path id="arm_ge_r" d="M 18,-172 L 42,-152 L 37,-145 L 12,-166 Z" fill="#5d4868" />
    <circle id="hand_ge_r" cx="42" cy="-149" r="5" fill="#f3cbb6" />
  </g>
  <g data-slot="pose" data-variant="hold_light" data-role="arm_front">
    <path id="arm_hl_r" d="M 16,-170 L 42,-146 L 37,-139 L 10,-163 Z" fill="#5d4868" />
    <circle id="hand_hl_r" cx="42" cy="-142" r="5" fill="#f3cbb6" />
    <circle id="match_glow" cx="46" cy="-148" r="62" fill="url(#matchHalo)" />
    <line id="match_stick" x1="43" y1="-141" x2="47" y2="-154" stroke="#7a4928" stroke-width="2.6" />
    <path id="match_flame" data-deform="flame_flicker"
          d="M 47,-172 C 55,-160 54,-150 47,-148 C 40,-150 39,-160 47,-172 Z" fill="#ffe680" />
  </g>
</svg>`;

  writePrefab(
    "storybook/actors/waif_child",
    {
      schema: "vf-prefab.actor/v1",
      id: "waif_child",
      style: "storybook",
      svg: "actor.svg",
      traits: { locomotion: "walk", mount_anchor: "ground" },
      bounds: { width: 96, height: 256, head_top_y: -256, chest_y: -162, mouth_box: [-6, -216, 18, -196] },
      poses: ["idle", "walk_a", "walk_b", "gesture", "hold_light"],
      default_slots: { pose: "idle", mouth: "X", eyes: "open", expression: "sorrow" },
    },
    { "actor.svg": svg }
  );
}

// 1B. Actor: kind_elder (Radiant spirit/grandmother in warm ivory-gold robe & shawl)
function buildKindElderActor() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-130 -310 260 330">
  <defs>
    <radialGradient id="elderAura" cx="0" cy="-155" r="145">
      <stop offset="0%" stop-color="#fff0b8" stop-opacity="0.48" />
      <stop offset="100%" stop-color="#ffb84d" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="robeGrad" x1="-42" y1="-205" x2="42" y2="-10">
      <stop offset="0%" stop-color="#fff6dc" />
      <stop offset="100%" stop-color="#d8b878" />
    </linearGradient>
    <linearGradient id="capeGrad" x1="0" y1="-205" x2="0" y2="-12">
      <stop offset="0%" stop-color="#f2d28b" />
      <stop offset="100%" stop-color="#b58338" />
    </linearGradient>
    <linearGradient id="elderSkin" x1="-18" y1="-272" x2="20" y2="-212">
      <stop offset="0%" stop-color="#fff3e8" />
      <stop offset="100%" stop-color="#e5c0ab" />
    </linearGradient>
  </defs>

  <circle id="back_aura" data-role="back_aura" cx="0" cy="-155" r="142" fill="url(#elderAura)" />
  <ellipse id="shadow" data-role="shadow" cx="0" cy="0" rx="52" ry="9" fill="rgba(255,216,130,0.28)" />
  <path id="back_cloak" data-role="back_cloak" data-deform="wind_cloak"
        d="M -30,-202 C -68,-146 -76,-76 -62,-10 L 62,-10 C 76,-76 68,-146 30,-202 Z" fill="url(#capeGrad)" />
  <circle id="back_hair" data-role="back_hair" cx="-16" cy="-254" r="18" fill="#e9e4dc" />

  <g data-slot="pose" data-variant="idle" data-role="legs">
    <rect id="el_leg_l" x="-14" y="-36" width="9" height="34" fill="#9c7336" />
    <rect id="el_leg_r" x="5" y="-36" width="9" height="34" fill="#87612b" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="legs">
    <path id="el_wa_l" d="M -14,-36 L -5,-36 L -18,-2 L -27,-4 Z" fill="#9c7336" />
    <path id="el_wa_r" d="M 5,-36 L 14,-36 L 22,-3 L 13,-1 Z" fill="#87612b" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="legs">
    <path id="el_wb_l" d="M -12,-36 L -3,-36 L 8,-2 L -1,-2 Z" fill="#9c7336" />
    <path id="el_wb_r" d="M 3,-36 L 12,-36 L -8,-3 L -16,-5 Z" fill="#87612b" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="legs">
    <rect id="el_ge_l" x="-14" y="-36" width="9" height="34" fill="#9c7336" />
    <rect id="el_ge_r" x="5" y="-36" width="9" height="34" fill="#87612b" />
  </g>

  <path id="skirt" data-role="lower_garment" data-deform="wind_gentle"
        d="M -24,-130 L 24,-130 C 44,-88 52,-44 48,-8 L -48,-8 C -52,-44 -44,-88 -24,-130 Z" fill="url(#robeGrad)" />

  <!-- Neck strictly behind torso_garment -->
  <path id="neck" data-role="neck" d="M -8,-222 L 8,-222 L 10,-192 L -10,-192 Z" fill="url(#elderSkin)" />

  <path id="torso" data-role="torso_garment" d="M -25,-200 L 25,-200 L 22,-126 L -22,-126 Z" fill="url(#robeGrad)" />
  <path id="collar_front" data-role="collar_front"
        d="M -30,-202 C -10,-184 10,-184 30,-202 L 24,-166 C 8,-154 -8,-154 -24,-166 Z"
        fill="#fffaf0" stroke="#e2c278" stroke-width="1.8" />

  <path id="head_base" data-role="head_base"
        d="M -20,-264 C -22,-242 -19,-224 -9,-216 C 0,-210 11,-210 18,-217 C 24,-226 25,-244 21,-263 C 15,-275 -14,-275 -20,-264 Z"
        fill="url(#elderSkin)" />
  <ellipse id="blush_l" data-role="face_shading" cx="-6" cy="-234" rx="6" ry="3.2" fill="rgba(238,140,142,0.36)" />
  <ellipse id="blush_r" data-role="face_shading" cx="15" cy="-234" rx="5.2" ry="3.0" fill="rgba(238,140,142,0.36)" />

  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <path id="el_eye_l" d="M -12,-245 C -8,-250 0,-250 3,-245 C 0,-241 -8,-241 -12,-245 Z" fill="#ffffff" />
    <path id="el_eye_r" d="M 8,-245 C 11,-250 18,-250 20,-245 C 18,-241 11,-241 8,-245 Z" fill="#ffffff" />
    <circle id="el_ir_l" cx="-3.5" cy="-245" r="3.6" fill="#6b5344" />
    <circle id="el_ir_r" cx="14.5" cy="-245" r="3.4" fill="#6b5344" />
    <circle id="el_ct_l" cx="-4.5" cy="-246.5" r="1.3" fill="#ffffff" />
    <circle id="el_ct_r" cx="13.5" cy="-246.5" r="1.2" fill="#ffffff" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="el_bl_l" d="M -12,-244 C -8,-240 0,-240 3,-244" fill="none" stroke="#4a3830" stroke-width="2.2" />
    <path id="el_bl_r" d="M 8,-244 C 11,-240 18,-240 20,-244" fill="none" stroke="#4a3830" stroke-width="2.2" />
  </g>

  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="el_bg_l" d="M -12,-254 C -7,-258 -1,-258 3,-255" fill="none" stroke="#cfc6b8" stroke-width="2.2" />
    <path id="el_bg_r" d="M 8,-255 C 12,-258 17,-258 20,-254" fill="none" stroke="#cfc6b8" stroke-width="2.2" />
  </g>
  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="el_bn_l" d="M -12,-254 C -7,-257 -1,-257 3,-254" fill="none" stroke="#cfc6b8" stroke-width="2.2" />
    <path id="el_bn_r" d="M 8,-254 C 12,-257 17,-257 20,-254" fill="none" stroke="#cfc6b8" stroke-width="2.2" />
  </g>
  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="el_bj_l" d="M -12,-256 C -7,-261 -1,-260 3,-256" fill="none" stroke="#cfc6b8" stroke-width="2.2" />
    <path id="el_bj_r" d="M 8,-256 C 12,-260 17,-261 20,-256" fill="none" stroke="#cfc6b8" stroke-width="2.2" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="el_bs_l" d="M -12,-252 C -7,-254 -1,-258 3,-259" fill="none" stroke="#cfc6b8" stroke-width="2.2" />
    <path id="el_bs_r" d="M 8,-259 C 12,-258 17,-254 20,-252" fill="none" stroke="#cfc6b8" stroke-width="2.2" />
  </g>

  ${buildMouthVisemeSvg(5, -226, "#b85266", 0.94)}

  <path id="front_hair" data-role="front_hair"
        d="M -22,-256 C -20,-278 20,-278 23,-255 C 12,-266 -8,-266 -22,-256 Z" fill="#f0ece4" />

  <g data-slot="pose" data-variant="idle" data-role="arm_front">
    <path id="el_arm_l" d="M -24,-192 L -14,-146 L -5,-149 L -14,-192 Z" fill="#f5e6c4" />
    <path id="el_arm_r" d="M 22,-192 L 14,-146 L 5,-149 L 14,-192 Z" fill="#f5e6c4" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="arm_front">
    <path id="el_awa_l" d="M -24,-192 L -36,-148 L -27,-145 L -15,-190 Z" fill="#f5e6c4" />
    <path id="el_awa_r" d="M 22,-192 L 34,-148 L 25,-145 L 13,-190 Z" fill="#f5e6c4" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="arm_front">
    <path id="el_awb_l" d="M -22,-192 L -8,-148 L -17,-145 L -28,-190 Z" fill="#f5e6c4" />
    <path id="el_awb_r" d="M 20,-192 L 8,-148 L 17,-145 L 26,-190 Z" fill="#f5e6c4" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="arm_front">
    <path id="el_age_l" d="M -24,-192 L -52,-162 L -46,-154 L -16,-184 Z" fill="#f5e6c4" />
    <path id="el_age_r" d="M 22,-192 L 54,-162 L 48,-154 L 14,-184 Z" fill="#f5e6c4" />
    <circle id="el_h_l" cx="-50" cy="-158" r="5.5" fill="#f5d2be" />
    <circle id="el_h_r" cx="52" cy="-158" r="5.5" fill="#f5d2be" />
  </g>
</svg>`;

  writePrefab(
    "storybook/actors/kind_elder",
    {
      schema: "vf-prefab.actor/v1",
      id: "kind_elder",
      style: "storybook",
      svg: "actor.svg",
      traits: { locomotion: "walk", mount_anchor: "ground" },
      bounds: { width: 112, height: 278, head_top_y: -278, chest_y: -182, mouth_box: [-6, -236, 18, -214] },
      poses: ["idle", "walk_a", "walk_b", "gesture"],
      default_slots: { pose: "idle", mouth: "X", eyes: "open", expression: "gentle" },
    },
    { "actor.svg": svg }
  );
}

// 1C. Stage: snowy_lantern_street (Native 16:9 AND Native 9:16 SVGs with parent-locked moonbeams!)
function buildSnowyStreetStage() {
  const svg16x9 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="nightSky" x1="640" y1="0" x2="640" y2="720">
      <stop offset="0%" stop-color="#0b132b" />
      <stop offset="100%" stop-color="#1d2d50" />
    </linearGradient>
    <linearGradient id="snowGround" x1="640" y1="548" x2="640" y2="720">
      <stop offset="0%" stop-color="#cfdcf0" />
      <stop offset="100%" stop-color="#7c92b8" />
    </linearGradient>
    <linearGradient id="moonRayGrad" x1="0" y1="0" x2="-180" y2="540">
      <stop offset="0%" stop-color="#dcebff" stop-opacity="0.24" />
      <stop offset="100%" stop-color="#dcebff" stop-opacity="0" />
    </linearGradient>
    <radialGradient id="lampGlow" cx="0" cy="0" r="145">
      <stop offset="0%" stop-color="#ffd97d" stop-opacity="0.52" />
      <stop offset="100%" stop-color="#ff9f2e" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="winWarm" x1="0" y1="-90" x2="0" y2="90">
      <stop offset="0%" stop-color="#ffe8a3" />
      <stop offset="100%" stop-color="#e08e3c" />
    </linearGradient>
  </defs>

  <!-- Far Sky & Twinkling Stars -->
  <rect id="sky" data-z="-40" data-parallax="0.06" x="-160" y="-100" width="1600" height="920" fill="url(#nightSky)" />
  <g data-z="-38" data-parallax="0.10">
    <circle id="st1" cx="180" cy="88" r="2.5" fill="#eef6ff" />
    <circle id="st2" cx="340" cy="132" r="1.8" fill="#eef6ff" />
    <circle id="st3" cx="510" cy="72" r="2.8" fill="#eef6ff" />
    <circle id="st4" cx="730" cy="106" r="2.0" fill="#eef6ff" />
    <circle id="st5" cx="1120" cy="94" r="2.4" fill="#eef6ff" />
  </g>

  <!-- Parent Moon Node + Child Moonbeams (MATHEMATICALLY IMPOSSIBLE TO DRIFT!) -->
  <circle id="moon_disc" data-z="-35" data-parallax="0.15" transform="translate(980,118)" cx="0" cy="0" r="46" fill="#fffbe8" />
  <path id="moon_beams" data-parent="moon_disc" data-light-beam="true" data-z="-34" data-parallax="0.15"
        d="M -28,18 L -380,540 L -240,540 L -4,28 Z M 4,28 L -170,540 L -40,540 L 28,22 Z" fill="url(#moonRayGrad)" />

  <!-- Distant Victorian Rooftops -->
  <path id="skyline" data-z="-26" data-parallax="0.35"
        d="M -80,555 L -80,340 L 70,260 L 190,340 L 190,290 L 320,210 L 430,295 L 590,245 L 720,330 L 890,235 L 1030,320 L 1190,250 L 1360,345 L 1360,555 Z"
        fill="#131e38" />

  <!-- Midground Brick Corner Building & Warm Frosted Shop Window -->
  <g data-z="-14" data-parallax="0.82">
    <rect id="wall_brick" x="110" y="150" width="490" height="408" fill="#232942" />
    <rect id="shop_frame" x="195" y="255" width="240" height="190" rx="10" fill="#3a2824" />
    <rect id="shop_glass" x="210" y="270" width="210" height="160" rx="6" fill="url(#winWarm)" />
    <line id="pane_v" x1="315" y1="270" x2="315" y2="430" stroke="#3a2824" stroke-width="6" />
    <line id="pane_h" x1="210" y1="350" x2="420" y2="350" stroke="#3a2824" stroke-width="6" />
    <path id="window_sill_snow" d="M 186,445 L 444,445 C 440,460 190,460 186,445 Z" fill="#e6f0ff" />
  </g>

  <!-- Wrought-Iron Gas Streetlamp with Parent-Bound Halo -->
  <rect id="lamp_post" data-z="-8" data-parallax="0.92" x="886" y="265" width="12" height="295" fill="#181c2b" />
  <polygon id="lamp_head" data-z="-7" data-parallax="0.92" transform="translate(892,248)" points="-20,-18 20,-18 14,20 -14,20" fill="#ffe799" />
  <circle id="lamp_halo" data-parent="lamp_head" data-light-beam="true" data-z="-6" data-parallax="0.92" cx="0" cy="0" r="142" fill="url(#lampGlow)" />

  <!-- Snowy Cobblestone Sidewalk -->
  <rect id="ground_snow" data-z="-4" data-parallax="1.0" x="-160" y="552" width="1600" height="240" fill="url(#snowGround)" />
  <path id="snow_drift" data-z="-3" data-parallax="1.0"
        d="M -120,556 C 120,534 380,564 640,548 C 900,534 1140,562 1400,546 L 1400,582 L -120,582 Z" fill="#eef5ff" />
</svg>`;

  const svg9x16 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280">
  <defs>
    <linearGradient id="vNightSky" x1="360" y1="0" x2="360" y2="1280">
      <stop offset="0%" stop-color="#091024" />
      <stop offset="100%" stop-color="#1d2d50" />
    </linearGradient>
    <linearGradient id="vSnowGround" x1="360" y1="935" x2="360" y2="1280">
      <stop offset="0%" stop-color="#cfdcf0" />
      <stop offset="100%" stop-color="#7c92b8" />
    </linearGradient>
    <linearGradient id="vMoonRayGrad" x1="0" y1="0" x2="-120" y2="760">
      <stop offset="0%" stop-color="#dcebff" stop-opacity="0.24" />
      <stop offset="100%" stop-color="#dcebff" stop-opacity="0" />
    </linearGradient>
    <radialGradient id="vLampGlow" cx="0" cy="0" r="150">
      <stop offset="0%" stop-color="#ffd97d" stop-opacity="0.52" />
      <stop offset="100%" stop-color="#ff9f2e" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="vWinWarm" x1="0" y1="-100" x2="0" y2="100">
      <stop offset="0%" stop-color="#ffe8a3" />
      <stop offset="100%" stop-color="#e08e3c" />
    </linearGradient>
  </defs>

  <rect id="sky" data-z="-40" data-parallax="0.06" x="-120" y="-120" width="960" height="1520" fill="url(#vNightSky)" />
  <g data-z="-38" data-parallax="0.10">
    <circle id="vst1" cx="110" cy="120" r="2.5" fill="#eef6ff" />
    <circle id="vst2" cx="240" cy="195" r="2.0" fill="#eef6ff" />
    <circle id="vst3" cx="380" cy="95" r="2.8" fill="#eef6ff" />
    <circle id="vst4" cx="610" cy="160" r="2.3" fill="#eef6ff" />
    <circle id="vst5" cx="155" cy="290" r="2.1" fill="#eef6ff" />
  </g>

  <!-- Native Portrait Round Moon + Parent-Bound Moonbeams -->
  <circle id="moon_disc" data-z="-35" data-parallax="0.15" transform="translate(545,175)" cx="0" cy="0" r="48" fill="#fffbe8" />
  <path id="moon_beams" data-parent="moon_disc" data-light-beam="true" data-z="-34" data-parallax="0.15"
        d="M -26,20 L -310,760 L -180,760 L -4,28 Z M 6,28 L -120,760 L -10,760 L 28,22 Z" fill="url(#vMoonRayGrad)" />

  <path id="skyline" data-z="-26" data-parallax="0.35"
        d="M -60,945 L -60,620 L 65,520 L 175,610 L 290,490 L 410,595 L 535,505 L 650,590 L 780,525 L 780,945 Z"
        fill="#131e38" />

  <g data-z="-14" data-parallax="0.84">
    <rect id="wall_brick" x="45" y="470" width="380" height="475" fill="#232942" />
    <rect id="shop_frame" x="95" y="575" width="230" height="205" rx="10" fill="#3a2824" />
    <rect id="shop_glass" x="110" y="590" width="200" height="175" rx="6" fill="url(#vWinWarm)" />
    <line id="pane_v" x1="210" y1="590" x2="210" y2="765" stroke="#3a2824" stroke-width="6" />
    <line id="pane_h" x1="110" y1="678" x2="310" y2="678" stroke="#3a2824" stroke-width="6" />
    <path id="window_sill_snow" d="M 86,780 L 334,780 C 330,796 90,796 86,780 Z" fill="#e6f0ff" />
  </g>

  <rect id="lamp_post" data-z="-8" data-parallax="0.92" x="554" y="615" width="12" height="330" fill="#181c2b" />
  <polygon id="lamp_head" data-z="-7" data-parallax="0.92" transform="translate(560,598)" points="-20,-18 20,-18 14,20 -14,20" fill="#ffe799" />
  <circle id="lamp_halo" data-parent="lamp_head" data-light-beam="true" data-z="-6" data-parallax="0.92" cx="0" cy="0" r="145" fill="url(#vLampGlow)" />

  <rect id="ground_snow" data-z="-4" data-parallax="1.0" x="-100" y="940" width="920" height="380" fill="url(#vSnowGround)" />
  <path id="snow_drift" data-z="-3" data-parallax="1.0"
        d="M -80,944 C 110,926 280,954 440,938 C 580,928 690,950 800,938 L 800,972 L -80,972 Z" fill="#eef5ff" />
</svg>`;

  writePrefab(
    "storybook/stages/snowy_lantern_street",
    {
      schema: "vf-prefab.stage/v1",
      id: "snowy_lantern_street",
      style: "storybook",
      weather: "snow",
      background: [11, 19, 43, 255],
      layouts: {
        "16:9": {
          width: 1280,
          height: 720,
          ground_y: 576,
          svg: "stage-16x9.svg",
          anchors: {
            entry_left:  { pos: [170, 582], scale: 0.94, z: 10, facing: "right" },
            slot_left:   { pos: [445, 582], scale: 1.0,  z: 12, facing: "right" },
            center:      { pos: [610, 582], scale: 1.0,  z: 12, facing: "right" },
            slot_right:  { pos: [790, 582], scale: 1.0,  z: 12, facing: "left" },
            exit_right:  { pos: [1100, 582], scale: 0.94, z: 10, facing: "right" },
            focal_prop:  { pos: [315, 355], size: [240, 200] },
          },
        },
        "9:16": {
          width: 720,
          height: 1280,
          ground_y: 964,
          svg: "stage-9x16.svg",
          anchors: {
            entry_left:  { pos: [105, 972], scale: 0.90, z: 10, facing: "right" },
            slot_left:   { pos: [235, 972], scale: 0.96, z: 12, facing: "right" },
            center:      { pos: [355, 972], scale: 0.98, z: 12, facing: "right" },
            slot_right:  { pos: [495, 972], scale: 0.96, z: 12, facing: "left" },
            exit_right:  { pos: [615, 972], scale: 0.90, z: 10, facing: "right" },
            focal_prop:  { pos: [215, 680], size: [230, 210] },
          },
        },
      },
    },
    { "stage-16x9.svg": svg16x9, "stage-9x16.svg": svg9x16 }
  );
}

// 1D. Stage: warm_vision_sanctuary (Radiant golden hearth & starlit sanctuary, native 16:9 + 9:16)
function buildWarmSanctuaryStage() {
  const svg16x9 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="warmWall" x1="640" y1="0" x2="640" y2="560">
      <stop offset="0%" stop-color="#3a1f36" />
      <stop offset="100%" stop-color="#7c3f38" />
    </linearGradient>
    <linearGradient id="woodFloor" x1="640" y1="548" x2="640" y2="720">
      <stop offset="0%" stop-color="#6e3d28" />
      <stop offset="100%" stop-color="#3b1e14" />
    </linearGradient>
    <radialGradient id="hearthGlow" cx="0" cy="0" r="240">
      <stop offset="0%" stop-color="#ffe596" stop-opacity="0.62" />
      <stop offset="100%" stop-color="#ff8826" stop-opacity="0" />
    </radialGradient>
  </defs>

  <rect id="wall" data-z="-40" data-parallax="0.1" x="-160" y="-100" width="1600" height="700" fill="url(#warmWall)" />
  <!-- Stained Glass Arch Left & Evergreen Tree Right -->
  <g data-z="-22" data-parallax="0.78">
    <rect id="arch_l" x="150" y="160" width="150" height="270" rx="75" fill="#2c3e6e" stroke="#d4a259" stroke-width="8" />
    <polygon id="tree_t1" points="1030,130 1135,285 925,285" fill="#1f5c44" />
    <polygon id="tree_t2" points="1030,220 1165,400 895,400" fill="#194d38" />
    <polygon id="tree_t3" points="1030,320 1190,520 870,520" fill="#133d2c" />
    <circle id="orn1" cx="1005" cy="255" r="7" fill="#ffd966" />
    <circle id="orn2" cx="1065" cy="345" r="8" fill="#ff5c77" />
    <circle id="orn3" cx="980" cy="435" r="8" fill="#ffd966" />
    <circle id="orn4" cx="1085" cy="455" r="7" fill="#ffe899" />
  </g>

  <!-- Central Hearth Fireplace with Parent-Locked Firelight Halo -->
  <g data-z="-14" data-parallax="0.90">
    <rect id="chimney" x="480" y="110" width="320" height="445" fill="#59352c" />
    <rect id="mantel" x="445" y="325" width="390" height="28" rx="6" fill="#8c5438" />
    <rect id="fire_box" x="535" y="375" width="210" height="180" rx="55" fill="#241112" />
    <circle id="wreath" cx="640" cy="225" r="56" fill="none" stroke="#2d7a53" stroke-width="18" />
    <polygon id="wreath_bow" points="640,268 622,296 658,296" fill="#d9385a" />
  </g>
  <path id="hearth_fire" data-z="-12" data-parallax="0.90" data-deform="flame_flicker" transform="translate(640,495)"
        d="M 0,-95 C 44,-52 46,-8 0,25 C -46,-8 -44,-52 0,-95 Z" fill="#ffb84d" />
  <circle id="hearth_halo" data-parent="hearth_fire" data-light-beam="true" data-z="-11" data-parallax="0.90" cx="0" cy="-25" r="235" fill="url(#hearthGlow)" />

  <rect id="floor" data-z="-5" data-parallax="1.0" x="-160" y="550" width="1600" height="240" fill="url(#woodFloor)" />
  <ellipse id="rug" data-z="-4" data-parallax="1.0" cx="640" cy="595" rx="330" ry="34" fill="#8c243b" stroke="#e0b05c" stroke-width="3" />
</svg>`;

  const svg9x16 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280">
  <defs>
    <linearGradient id="vWarmWall" x1="360" y1="0" x2="360" y2="950">
      <stop offset="0%" stop-color="#331a30" />
      <stop offset="100%" stop-color="#7c3f38" />
    </linearGradient>
    <linearGradient id="vWoodFloor" x1="360" y1="935" x2="360" y2="1280">
      <stop offset="0%" stop-color="#6e3d28" />
      <stop offset="100%" stop-color="#3b1e14" />
    </linearGradient>
    <radialGradient id="vHearthGlow" cx="0" cy="0" r="250">
      <stop offset="0%" stop-color="#ffe596" stop-opacity="0.62" />
      <stop offset="100%" stop-color="#ff8826" stop-opacity="0" />
    </radialGradient>
  </defs>

  <rect id="wall" data-z="-40" data-parallax="0.1" x="-100" y="-100" width="920" height="1080" fill="url(#vWarmWall)" />
  <g data-z="-22" data-parallax="0.80">
    <rect id="arch_l" x="55" y="455" width="120" height="240" rx="60" fill="#2c3e6e" stroke="#d4a259" stroke-width="7" />
    <polygon id="tree_t1" points="595,440 675,585 515,585" fill="#1f5c44" />
    <polygon id="tree_t2" points="595,535 695,710 495,710" fill="#194d38" />
    <polygon id="tree_t3" points="595,645 710,855 480,855" fill="#133d2c" />
    <circle id="orn1" cx="575" cy="565" r="7" fill="#ffd966" />
    <circle id="orn2" cx="620" cy="665" r="8" fill="#ff5c77" />
    <circle id="orn3" cx="565" cy="765" r="8" fill="#ffd966" />
  </g>

  <g data-z="-14" data-parallax="0.90">
    <rect id="chimney" x="215" y="420" width="290" height="525" fill="#59352c" />
    <rect id="mantel" x="185" y="690" width="350" height="28" rx="6" fill="#8c5438" />
    <rect id="fire_box" x="260" y="745" width="200" height="198" rx="55" fill="#241112" />
    <circle id="wreath" cx="360" cy="555" r="54" fill="none" stroke="#2d7a53" stroke-width="18" />
    <polygon id="wreath_bow" points="360,598 342,626 378,626" fill="#d9385a" />
  </g>
  <path id="hearth_fire" data-z="-12" data-parallax="0.90" data-deform="flame_flicker" transform="translate(360,875)"
        d="M 0,-95 C 44,-52 46,-8 0,25 C -46,-8 -44,-52 0,-95 Z" fill="#ffb84d" />
  <circle id="hearth_halo" data-parent="hearth_fire" data-light-beam="true" data-z="-11" data-parallax="0.90" cx="0" cy="-25" r="245" fill="url(#vHearthGlow)" />

  <rect id="floor" data-z="-5" data-parallax="1.0" x="-100" y="940" width="920" height="380" fill="url(#vWoodFloor)" />
  <ellipse id="rug" data-z="-4" data-parallax="1.0" cx="360" cy="984" rx="235" ry="30" fill="#8c243b" stroke="#e0b05c" stroke-width="3" />
</svg>`;

  writePrefab(
    "storybook/stages/warm_vision_sanctuary",
    {
      schema: "vf-prefab.stage/v1",
      id: "warm_vision_sanctuary",
      style: "storybook",
      weather: "gold_dust",
      background: [58, 31, 54, 255],
      layouts: {
        "16:9": {
          width: 1280,
          height: 720,
          ground_y: 578,
          svg: "stage-16x9.svg",
          anchors: {
            entry_left:  { pos: [190, 584], scale: 0.94, z: 10, facing: "right" },
            slot_left:   { pos: [445, 584], scale: 1.0,  z: 12, facing: "right" },
            center:      { pos: [640, 584], scale: 1.02, z: 12, facing: "right" },
            slot_right:  { pos: [835, 584], scale: 1.0,  z: 12, facing: "left" },
            exit_right:  { pos: [1090, 584], scale: 0.94, z: 10, facing: "right" },
            focal_prop:  { pos: [640, 420], size: [300, 260] },
          },
        },
        "9:16": {
          width: 720,
          height: 1280,
          ground_y: 966,
          svg: "stage-9x16.svg",
          anchors: {
            entry_left:  { pos: [105, 974], scale: 0.90, z: 10, facing: "right" },
            slot_left:   { pos: [225, 974], scale: 0.96, z: 12, facing: "right" },
            center:      { pos: [360, 974], scale: 0.98, z: 12, facing: "right" },
            slot_right:  { pos: [495, 974], scale: 0.96, z: 12, facing: "left" },
            exit_right:  { pos: [615, 974], scale: 0.90, z: 10, facing: "right" },
            focal_prop:  { pos: [360, 780], size: [260, 260] },
          },
        },
      },
    },
    { "stage-16x9.svg": svg16x9, "stage-9x16.svg": svg9x16 }
  );
}

// 1E. Symbolic ECU Insert Prop: lit_match_macro
function buildLitMatchProp() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-220 -220 440 440">
  <defs>
    <radialGradient id="macroOuter" cx="0" cy="-35" r="195">
      <stop offset="0%" stop-color="#ffd269" stop-opacity="0.72" />
      <stop offset="100%" stop-color="#ff6a1a" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="flameOuter" x1="0" y1="-145" x2="0" y2="35">
      <stop offset="0%" stop-color="#fff4b8" />
      <stop offset="100%" stop-color="#ff7b24" />
    </linearGradient>
  </defs>
  <circle id="halo_outer" data-z="1" cx="0" cy="-35" r="190" fill="url(#macroOuter)" />
  <rect id="wood_stem" data-z="4" x="-9" y="18" width="18" height="165" rx="5" fill="#7d4a27" />
  <ellipse id="char_head" data-z="5" cx="0" cy="16" rx="13" ry="16" fill="#2b1918" />
  <path id="flame_main" data-z="6" data-deform="flame_flicker"
        d="M 0,-138 C 56,-76 58,-6 0,24 C -58,-6 -56,-76 0,-138 Z" fill="url(#flameOuter)" />
  <path id="flame_core" data-z="7" data-deform="flame_flicker"
        d="M 0,-84 C 26,-46 28,-4 0,16 C -28,-4 -26,-46 0,-84 Z" fill="#ffffff" />
</svg>`;

  writePrefab(
    "storybook/props/lit_match_macro",
    {
      schema: "vf-prefab.prop/v1",
      id: "lit_match_macro",
      style: "storybook",
      svg: "prop.svg",
      bounds: { width: 320, height: 320 },
    },
    { "prop.svg": svg }
  );
}

// ============================================================================
// PACK 2: KURZGESAGT MOTION-GRAPHIC NARRATIVE (Vibrant Geometric Metaphor)
// ============================================================================

// 2A. Actor: droplet_hero (Kurzgesagt expressive geometric water molecule / droplet protagonist)
function buildDropletHeroActor() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-120 -240 240 260">
  <defs>
    <linearGradient id="dropBody" x1="-45" y1="-210" x2="55" y2="-20">
      <stop offset="0%" stop-color="#29f2ff" />
      <stop offset="100%" stop-color="#0077ff" />
    </linearGradient>
    <radialGradient id="dropAura" cx="0" cy="-115" r="105">
      <stop offset="0%" stop-color="#00e5ff" stop-opacity="0.38" />
      <stop offset="100%" stop-color="#0055ff" stop-opacity="0" />
    </radialGradient>
  </defs>

  <circle id="aura" data-role="back_aura" cx="0" cy="-115" r="102" fill="url(#dropAura)" />
  <ellipse id="shadow" data-role="shadow" cx="0" cy="0" rx="44" ry="8" fill="rgba(4,12,36,0.38)" />

  <!-- Key-Pose Geometric Body Variants (idle / float_rise / condense / gesture) -->
  <g data-slot="pose" data-variant="idle" data-role="torso_garment">
    <path id="body_idle" d="M 0,-212 C 36,-162 66,-126 66,-82 C 66,-42 36,-14 0,-14 C -36,-14 -66,-42 -66,-82 C -66,-126 -36,-162 0,-212 Z"
          fill="url(#dropBody)" stroke="#9efaff" stroke-width="3" />
    <path id="shine_idle" d="M -38,-112 C -36,-136 -20,-160 -6,-178 C -18,-152 -24,-128 -24,-104 C -24,-96 -38,-98 -38,-112 Z"
          fill="rgba(255,255,255,0.68)" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="torso_garment">
    <path id="body_wa" d="M 6,-218 C 40,-166 64,-128 62,-84 C 60,-44 32,-18 -2,-18 C -38,-18 -64,-44 -62,-84 C -60,-128 -28,-166 6,-218 Z"
          fill="url(#dropBody)" stroke="#9efaff" stroke-width="3" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="torso_garment">
    <path id="body_wb" d="M -6,-206 C 32,-158 68,-124 68,-80 C 68,-40 38,-12 2,-12 C -34,-12 -68,-40 -68,-80 C -68,-124 -40,-158 -6,-206 Z"
          fill="url(#dropBody)" stroke="#9efaff" stroke-width="3" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="torso_garment">
    <path id="body_ge" d="M 0,-214 C 38,-164 68,-126 68,-82 C 68,-42 38,-14 0,-14 C -38,-14 -68,-42 -68,-82 C -68,-126 -38,-164 0,-214 Z"
          fill="url(#dropBody)" stroke="#ffffff" stroke-width="3.5" />
    <circle id="orb_l" cx="-84" cy="-105" r="11" fill="#70f8ff" />
    <circle id="orb_r" cx="84" cy="-105" r="11" fill="#70f8ff" />
  </g>

  <!-- Big Iconic Kurzgesagt Eyes -->
  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <circle id="kg_eyel" cx="-20" cy="-96" r="12" fill="#0b1026" />
    <circle id="kg_eyer" cx="22" cy="-96" r="12" fill="#0b1026" />
    <circle id="kg_spl" cx="-24" cy="-100" r="4.2" fill="#ffffff" />
    <circle id="kg_spr" cx="18" cy="-100" r="4.2" fill="#ffffff" />
    <circle id="kg_sp2l" cx="-16" cy="-92" r="1.8" fill="#ffffff" />
    <circle id="kg_sp2r" cx="26" cy="-92" r="1.8" fill="#ffffff" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <rect id="kg_bll" x="-32" y="-98" width="24" height="4.5" rx="2" fill="#0b1026" />
    <rect id="kg_blr" x="10" y="-98" width="24" height="4.5" rx="2" fill="#0b1026" />
  </g>

  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <rect id="kbn_l" x="-31" y="-116" width="20" height="4" rx="2" fill="#0b1026" />
    <rect id="kbn_r" x="13" y="-116" width="20" height="4" rx="2" fill="#0b1026" />
  </g>
  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="kbj_l" d="M -31,-115 C -25,-122 -16,-122 -10,-115" fill="none" stroke="#0b1026" stroke-width="4" />
    <path id="kbj_r" d="M 12,-115 C 18,-122 27,-122 33,-115" fill="none" stroke="#0b1026" stroke-width="4" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="kbg_l" d="M -31,-115 C -25,-120 -16,-120 -10,-115" fill="none" stroke="#0b1026" stroke-width="3.6" />
    <path id="kbg_r" d="M 12,-115 C 18,-120 27,-120 33,-115" fill="none" stroke="#0b1026" stroke-width="3.6" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <line id="kbs_l" x1="-31" y1="-113" x2="-11" y2="-119" stroke="#0b1026" stroke-width="3.8" />
    <line id="kbs_r" x1="13" y1="-119" x2="33" y2="-113" stroke="#0b1026" stroke-width="3.8" />
  </g>

  <ellipse id="cheek_l" data-role="face_shading" cx="-36" cy="-82" rx="8" ry="4.5" fill="rgba(255,82,119,0.52)" />
  <ellipse id="cheek_r" data-role="face_shading" cx="38" cy="-82" rx="8" ry="4.5" fill="rgba(255,82,119,0.52)" />

  ${buildMouthVisemeSvg(1, -72, "#0b1026", 1.15)}
</svg>`;

  writePrefab(
    "kurzgesagt/actors/droplet_hero",
    {
      schema: "vf-prefab.actor/v1",
      id: "droplet_hero",
      style: "kurzgesagt",
      svg: "actor.svg",
      traits: { locomotion: "float", mount_anchor: "ground" },
      bounds: { width: 140, height: 214, head_top_y: -214, chest_y: -110, mouth_box: [-14, -86, 18, -56] },
      poses: ["idle", "walk_a", "walk_b", "gesture"],
      default_slots: { pose: "idle", mouth: "X", eyes: "open", expression: "joy" },
    },
    { "actor.svg": svg }
  );
}

// 2B. Actor: sun_core (Kurzgesagt radiant solar character, sky-anchored!)
function buildSunCoreActor() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-150 -250 300 280">
  <defs>
    <radialGradient id="sunCorona" cx="0" cy="-120" r="138">
      <stop offset="0%" stop-color="#fff176" stop-opacity="0.65" />
      <stop offset="100%" stop-color="#ff6d00" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="sunDisc" x1="-60" y1="-190" x2="60" y2="-50">
      <stop offset="0%" stop-color="#ffee58" />
      <stop offset="100%" stop-color="#ff9100" />
    </linearGradient>
  </defs>

  <circle id="corona_outer" data-role="back_aura" cx="0" cy="-120" r="134" fill="url(#sunCorona)" />
  <circle id="corona_mid" data-role="back_cloak" cx="0" cy="-120" r="96" fill="rgba(255,196,0,0.34)" />
  <circle id="sun_body" data-role="torso_garment" cx="0" cy="-120" r="76" fill="url(#sunDisc)" stroke="#fff9c4" stroke-width="4" />

  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <circle id="sun_el" cx="-24" cy="-128" r="11" fill="#3e1c00" />
    <circle id="sun_er" cx="24" cy="-128" r="11" fill="#3e1c00" />
    <circle id="sun_cl" cx="-27" cy="-132" r="3.8" fill="#ffffff" />
    <circle id="sun_cr" cx="21" cy="-132" r="3.8" fill="#ffffff" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <rect id="sun_bl" x="-35" y="-130" width="22" height="4.5" rx="2" fill="#3e1c00" />
    <rect id="sun_br" x="13" y="-130" width="22" height="4.5" rx="2" fill="#3e1c00" />
  </g>

  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="sbj_l" d="M -35,-146 C -28,-153 -18,-153 -12,-146" fill="none" stroke="#5c2800" stroke-width="4" />
    <path id="sbj_r" d="M 12,-146 C 18,-153 28,-153 35,-146" fill="none" stroke="#5c2800" stroke-width="4" />
  </g>
  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <rect id="sbn_l" x="-34" y="-147" width="20" height="4" rx="2" fill="#5c2800" />
    <rect id="sbn_r" x="14" y="-147" width="20" height="4" rx="2" fill="#5c2800" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="sbg_l" d="M -35,-146 C -28,-151 -18,-151 -12,-146" fill="none" stroke="#5c2800" stroke-width="3.6" />
    <path id="sbg_r" d="M 12,-146 C 18,-151 28,-151 35,-146" fill="none" stroke="#5c2800" stroke-width="3.6" />
  </g>

  ${buildMouthVisemeSvg(0, -104, "#5c2800", 1.2)}
</svg>`;

  writePrefab(
    "kurzgesagt/actors/sun_core",
    {
      schema: "vf-prefab.actor/v1",
      id: "sun_core",
      style: "kurzgesagt",
      svg: "actor.svg",
      traits: { locomotion: "none", mount_anchor: "pedestal" },
      bounds: { width: 192, height: 220, head_top_y: -210, chest_y: -120, mouth_box: [-16, -118, 16, -88] },
      poses: ["idle"],
      default_slots: { pose: "idle", mouth: "X", eyes: "open", expression: "joy" },
    },
    { "actor.svg": svg }
  );
}

// 2C. Kurzgesagt Stage: ocean_horizon_mg (Native 16:9 + 9:16 geometric waves, pill clouds & solar pedestal anchor!)
function buildOceanHorizonMgStage() {
  const svg16x9 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="kgSky" x1="640" y1="0" x2="640" y2="540">
      <stop offset="0%" stop-color="#101b4b" />
      <stop offset="100%" stop-color="#00b4d8" />
    </linearGradient>
    <linearGradient id="kgSeaDeep" x1="640" y1="500" x2="640" y2="720">
      <stop offset="0%" stop-color="#0077b6" />
      <stop offset="100%" stop-color="#03045e" />
    </linearGradient>
    <linearGradient id="kgSunBeam" x1="0" y1="0" x2="-220" y2="460">
      <stop offset="0%" stop-color="#ffee58" stop-opacity="0.26" />
      <stop offset="100%" stop-color="#00e5ff" stop-opacity="0" />
    </linearGradient>
  </defs>

  <rect id="sky" data-z="-40" data-parallax="0.06" x="-160" y="-100" width="1600" height="720" fill="url(#kgSky)" />
  <!-- Kurzgesagt Rounded Pill Clouds -->
  <g data-z="-30" data-parallax="0.22">
    <rect id="pill_c1" x="110" y="130" width="210" height="44" rx="22" fill="rgba(255,255,255,0.22)" />
    <rect id="pill_c2" x="155" y="106" width="120" height="38" rx="19" fill="rgba(255,255,255,0.28)" />
    <rect id="pill_c3" x="620" y="165" width="180" height="38" rx="19" fill="rgba(255,255,255,0.18)" />
  </g>

  <!-- Solar Anchor Halo + Parent-Locked Diagonal Energy Beams -->
  <circle id="solar_node" data-z="-26" data-parallax="0.18" transform="translate(935,175)" cx="0" cy="0" r="32" fill="rgba(255,238,88,0.35)" />
  <path id="solar_beams" data-parent="solar_node" data-light-beam="true" data-z="-25" data-parallax="0.18"
        d="M -35,20 L -520,440 L -320,440 L 10,35 Z M 20,35 L -240,440 L -80,440 L 55,15 Z" fill="url(#kgSunBeam)" />

  <!-- Geometric Mountain Islands -->
  <polygon id="island_l" data-z="-18" data-parallax="0.55" points="60,515 220,335 390,515" fill="#184e77" />
  <polygon id="island_l_hi" data-z="-17" data-parallax="0.55" points="220,335 305,515 390,515" fill="#1e6091" />

  <!-- Multi-layered Kurzgesagt Ocean Waves -->
  <path id="wave_back" data-z="-10" data-parallax="0.85" data-deform="wave_soft"
        d="M -160,495 C 120,470 380,520 640,495 C 900,470 1160,520 1440,495 L 1440,760 L -160,760 Z" fill="#0096c7" />
  <rect id="sea_front" data-z="-5" data-parallax="1.0" x="-160" y="535" width="1600" height="240" fill="url(#kgSeaDeep)" />
  <rect id="foam_pill1" data-z="-4" data-parallax="1.0" x="210" y="558" width="140" height="12" rx="6" fill="rgba(144,224,239,0.45)" />
  <rect id="foam_pill2" data-z="-4" data-parallax="1.0" x="780" y="582" width="190" height="12" rx="6" fill="rgba(144,224,239,0.38)" />
</svg>`;

  const svg9x16 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280">
  <defs>
    <linearGradient id="vKgSky" x1="360" y1="0" x2="360" y2="940">
      <stop offset="0%" stop-color="#0b1026" />
      <stop offset="50%" stop-color="#142864" />
      <stop offset="100%" stop-color="#00b4d8" />
    </linearGradient>
    <linearGradient id="vKgSeaDeep" x1="360" y1="900" x2="360" y2="1280">
      <stop offset="0%" stop-color="#0077b6" />
      <stop offset="100%" stop-color="#03045e" />
    </linearGradient>
    <linearGradient id="vKgSunBeam" x1="0" y1="0" x2="-150" y2="680">
      <stop offset="0%" stop-color="#ffee58" stop-opacity="0.26" />
      <stop offset="100%" stop-color="#00e5ff" stop-opacity="0" />
    </linearGradient>
  </defs>

  <rect id="sky" data-z="-40" data-parallax="0.06" x="-100" y="-100" width="920" height="1080" fill="url(#vKgSky)" />
  <g data-z="-30" data-parallax="0.22">
    <rect id="pill_c1" x="65" y="230" width="190" height="42" rx="21" fill="rgba(255,255,255,0.22)" />
    <rect id="pill_c2" x="105" y="206" width="110" height="36" rx="18" fill="rgba(255,255,255,0.28)" />
    <rect id="pill_c3" x="455" y="360" width="175" height="38" rx="19" fill="rgba(255,255,255,0.18)" />
  </g>

  <circle id="solar_node" data-z="-26" data-parallax="0.18" transform="translate(525,295)" cx="0" cy="0" r="32" fill="rgba(255,238,88,0.35)" />
  <path id="solar_beams" data-parent="solar_node" data-light-beam="true" data-z="-25" data-parallax="0.18"
        d="M -35,20 L -360,680 L -210,680 L 10,35 Z M 20,35 L -150,680 L -20,680 L 55,15 Z" fill="url(#vKgSunBeam)" />

  <polygon id="island_l" data-z="-18" data-parallax="0.55" points="20,900 155,710 295,900" fill="#184e77" />
  <polygon id="island_l_hi" data-z="-17" data-parallax="0.55" points="155,710 225,900 295,900" fill="#1e6091" />

  <path id="wave_back" data-z="-10" data-parallax="0.85" data-deform="wave_soft"
        d="M -100,885 C 90,860 270,910 450,885 C 610,862 720,905 840,885 L 840,1340 L -100,1340 Z" fill="#0096c7" />
  <rect id="sea_front" data-z="-5" data-parallax="1.0" x="-100" y="925" width="920" height="400" fill="url(#vKgSeaDeep)" />
  <rect id="foam_pill1" data-z="-4" data-parallax="1.0" x="110" y="962" width="135" height="12" rx="6" fill="rgba(144,224,239,0.45)" />
  <rect id="foam_pill2" data-z="-4" data-parallax="1.0" x="430" y="994" width="165" height="12" rx="6" fill="rgba(144,224,239,0.38)" />
</svg>`;

  writePrefab(
    "kurzgesagt/stages/ocean_horizon_mg",
    {
      schema: "vf-prefab.stage/v1",
      id: "ocean_horizon_mg",
      style: "kurzgesagt",
      weather: "none",
      background: [16, 27, 75, 255],
      layouts: {
        "16:9": {
          width: 1280,
          height: 720,
          ground_y: 558,
          svg: "stage-16x9.svg",
          anchors: {
            entry_left:   { pos: [180, 565], scale: 0.95, z: 10, facing: "right" },
            slot_left:    { pos: [440, 565], scale: 1.05, z: 12, facing: "right" },
            center:       { pos: [600, 565], scale: 1.08, z: 12, facing: "right" },
            slot_right:   { pos: [820, 565], scale: 1.05, z: 12, facing: "left" },
            exit_right:   { pos: [1090, 565], scale: 0.95, z: 10, facing: "right" },
            pedestal_top: { pos: [935, 295], scale: 0.96, z: 8,  facing: "left" },
            focal_prop:   { pos: [640, 380], size: [320, 240] },
          },
        },
        "9:16": {
          width: 720,
          height: 1280,
          ground_y: 952,
          svg: "stage-9x16.svg",
          anchors: {
            entry_left:   { pos: [110, 958], scale: 0.92, z: 10, facing: "right" },
            slot_left:    { pos: [240, 958], scale: 1.0,  z: 12, facing: "right" },
            center:       { pos: [350, 958], scale: 1.04, z: 12, facing: "right" },
            slot_right:   { pos: [490, 958], scale: 1.0,  z: 12, facing: "left" },
            exit_right:   { pos: [610, 958], scale: 0.92, z: 10, facing: "right" },
            pedestal_top: { pos: [525, 415], scale: 0.92, z: 8,  facing: "left" },
            focal_prop:   { pos: [360, 680], size: [280, 260] },
          },
        },
      },
    },
    { "stage-16x9.svg": svg16x9, "stage-9x16.svg": svg9x16 }
  );
}

// 2D. Kurzgesagt Stage: upper_atmosphere_mg (Stratosphere pill-cloud deck + aurora, native 16:9 + 9:16)
function buildUpperAtmosphereMgStage() {
  const svg16x9 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="stratSky" x1="640" y1="0" x2="640" y2="720">
      <stop offset="0%" stop-color="#070b1e" />
      <stop offset="55%" stop-color="#241754" />
      <stop offset="100%" stop-color="#480ca8" />
    </linearGradient>
    <linearGradient id="cloudDeck" x1="640" y1="510" x2="640" y2="720">
      <stop offset="0%" stop-color="#f8f9fa" />
      <stop offset="100%" stop-color="#b8c0ff" />
    </linearGradient>
  </defs>

  <rect id="sky" data-z="-40" data-parallax="0.06" x="-160" y="-100" width="1600" height="900" fill="url(#stratSky)" />
  <g data-z="-34" data-parallax="0.14">
    <circle id="ks1" cx="160" cy="95" r="3" fill="#00f5d4" />
    <circle id="ks2" cx="385" cy="145" r="4" fill="#fee440" />
    <circle id="ks3" cx="690" cy="82" r="3" fill="#ff5277" />
    <circle id="ks4" cx="1060" cy="128" r="3.5" fill="#00bbf9" />
  </g>
  <path id="aurora" data-z="-28" data-parallax="0.24" data-deform="wave_soft"
        d="M -120,235 C 220,130 520,295 860,175 C 1060,115 1240,205 1400,165 L 1400,265 C 1180,300 980,215 780,275 C 480,365 180,225 -120,315 Z"
        fill="rgba(0,245,212,0.22)" />

  <!-- Pill Cloud Floor Deck -->
  <g data-z="-8" data-parallax="0.94">
    <circle id="cd1" cx="180" cy="560" r="95" fill="#e9ecef" />
    <circle id="cd2" cx="370" cy="545" r="115" fill="#ffffff" />
    <circle id="cd3" cx="610" cy="555" r="125" fill="#f8f9fa" />
    <circle id="cd4" cx="860" cy="542" r="118" fill="#ffffff" />
    <circle id="cd5" cx="1095" cy="558" r="102" fill="#e9ecef" />
    <rect id="cd_base" x="-160" y="555" width="1600" height="240" fill="url(#cloudDeck)" />
  </g>
</svg>`;

  const svg9x16 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280">
  <defs>
    <linearGradient id="vStratSky" x1="360" y1="0" x2="360" y2="1280">
      <stop offset="0%" stop-color="#070b1e" />
      <stop offset="55%" stop-color="#241754" />
      <stop offset="100%" stop-color="#480ca8" />
    </linearGradient>
    <linearGradient id="vCloudDeck" x1="360" y1="910" x2="360" y2="1280">
      <stop offset="0%" stop-color="#f8f9fa" />
      <stop offset="100%" stop-color="#b8c0ff" />
    </linearGradient>
  </defs>

  <rect id="sky" data-z="-40" data-parallax="0.06" x="-100" y="-100" width="920" height="1480" fill="url(#vStratSky)" />
  <g data-z="-34" data-parallax="0.14">
    <circle id="vks1" cx="110" cy="145" r="3.5" fill="#00f5d4" />
    <circle id="vks2" cx="295" cy="235" r="4" fill="#fee440" />
    <circle id="vks3" cx="540" cy="128" r="3.5" fill="#ff5277" />
    <circle id="vks4" cx="615" cy="295" r="3.5" fill="#00bbf9" />
  </g>
  <path id="aurora" data-z="-28" data-parallax="0.24" data-deform="wave_soft"
        d="M -80,440 C 140,340 340,510 560,390 C 660,340 740,380 800,360 L 800,475 C 680,505 540,435 410,495 C 220,575 60,445 -80,525 Z"
        fill="rgba(0,245,212,0.24)" />

  <g data-z="-8" data-parallax="0.94">
    <circle id="vcd1" cx="115" cy="950" r="95" fill="#e9ecef" />
    <circle id="vcd2" cx="285" cy="935" r="112" fill="#ffffff" />
    <circle id="vcd3" cx="465" cy="942" r="115" fill="#f8f9fa" />
    <circle id="vcd4" cx="635" cy="952" r="96" fill="#ffffff" />
    <rect id="vcd_base" x="-100" y="945" width="920" height="390" fill="url(#vCloudDeck)" />
  </g>
</svg>`;

  writePrefab(
    "kurzgesagt/stages/upper_atmosphere_mg",
    {
      schema: "vf-prefab.stage/v1",
      id: "upper_atmosphere_mg",
      style: "kurzgesagt",
      weather: "snow",
      background: [7, 11, 30, 255],
      layouts: {
        "16:9": {
          width: 1280,
          height: 720,
          ground_y: 556,
          svg: "stage-16x9.svg",
          anchors: {
            entry_left:   { pos: [190, 560], scale: 0.95, z: 10, facing: "right" },
            slot_left:    { pos: [450, 560], scale: 1.05, z: 12, facing: "right" },
            center:       { pos: [640, 560], scale: 1.08, z: 12, facing: "right" },
            slot_right:   { pos: [830, 560], scale: 1.05, z: 12, facing: "left" },
            exit_right:   { pos: [1090, 560], scale: 0.95, z: 10, facing: "right" },
            pedestal_top: { pos: [960, 230], scale: 0.92, z: 8,  facing: "left" },
            focal_prop:   { pos: [640, 340], size: [340, 260] },
          },
        },
        "9:16": {
          width: 720,
          height: 1280,
          ground_y: 948,
          svg: "stage-9x16.svg",
          anchors: {
            entry_left:   { pos: [110, 952], scale: 0.92, z: 10, facing: "right" },
            slot_left:    { pos: [235, 952], scale: 1.0,  z: 12, facing: "right" },
            center:       { pos: [360, 952], scale: 1.04, z: 12, facing: "right" },
            slot_right:   { pos: [490, 952], scale: 1.0,  z: 12, facing: "left" },
            exit_right:   { pos: [610, 952], scale: 0.92, z: 10, facing: "right" },
            pedestal_top: { pos: [530, 360], scale: 0.88, z: 8,  facing: "left" },
            focal_prop:   { pos: [360, 640], size: [290, 260] },
          },
        },
      },
    },
    { "stage-16x9.svg": svg16x9, "stage-9x16.svg": svg9x16 }
  );
}

// 2E. Kurzgesagt Visual-Metaphor Insert Prop: molecular_h2o_diagram
function buildMolecularH2oProp() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-240 -220 480 440">
  <defs>
    <radialGradient id="atomGlow" cx="0" cy="0" r="185">
      <stop offset="0%" stop-color="#00f5d4" stop-opacity="0.34" />
      <stop offset="100%" stop-color="#7c4dff" stop-opacity="0" />
    </radialGradient>
  </defs>
  <circle id="bg_ring1" data-z="1" cx="0" cy="0" r="175" fill="url(#atomGlow)" stroke="rgba(0,229,255,0.35)" stroke-width="3" />
  <circle id="bg_ring2" data-z="2" cx="0" cy="0" r="122" fill="none" stroke="rgba(255,196,0,0.45)" stroke-width="3" />
  <!-- Covalent Bond Bars -->
  <line id="bond_l" data-z="4" x1="0" y1="18" x2="-92" y2="-64" stroke="#ffffff" stroke-width="14" />
  <line id="bond_r" data-z="4" x1="0" y1="18" x2="92" y2="-64" stroke="#ffffff" stroke-width="14" />
  <!-- Oxygen & Hydrogen Geometric Spheres -->
  <circle id="oxygen" data-z="6" cx="0" cy="22" r="56" fill="#ff5277" stroke="#ffd6e0" stroke-width="5" />
  <circle id="hydro_l" data-z="7" cx="-96" cy="-68" r="34" fill="#00e5ff" stroke="#caf0f8" stroke-width="4" />
  <circle id="hydro_r" data-z="7" cx="96" cy="-68" r="34" fill="#00e5ff" stroke="#caf0f8" stroke-width="4" />
</svg>`;

  writePrefab(
    "kurzgesagt/props/molecular_h2o_diagram",
    {
      schema: "vf-prefab.prop/v1",
      id: "molecular_h2o_diagram",
      style: "kurzgesagt",
      svg: "prop.svg",
      bounds: { width: 360, height: 360 },
    },
    { "prop.svg": svg }
  );
}

buildWaifChildActor();
buildKindElderActor();
buildSnowyStreetStage();
buildWarmSanctuaryStage();
buildLitMatchProp();
buildDropletHeroActor();
buildSunCoreActor();
buildOceanHorizonMgStage();
buildUpperAtmosphereMgStage();
buildMolecularH2oProp();
console.log("[prefabs] Authored & saved standalone SVG + prefab.json packs for 'storybook' and 'kurzgesagt'.");
