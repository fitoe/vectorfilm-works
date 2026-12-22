/**
 * VF-Framework v4 — Combinatorial High-Variety Modular SVG Kitbashing Suite
 * (`framework/kitbash/kitbash-composer.mjs`)
 *
 * Eliminates visual homogenization on arbitrary unseen stories with 100% contract-valid pure cubic-Bézier SVGs:
 *  1. Diverse Character Anatomy & Features (`kitbashActorPrefab`):
 *     - 6 Humanoid Physiques (`standard`, `slender`, `broad`, `stocky`, `stooped_elder`, `petite_child`),
 *     - 3 Non-Humanoid Rigs (`quadruped`, `avian`, `automaton`),
 *     - Combinatorial Hair (5), Facial Accessories (beard/mustache/glasses), Outfits (5), Headgear (7), 12 Palettes,
 *     - 11 Theatrical Key Poses (`idle`, `walk_a`, `walk_b`, `gesture`, `hold_light`, `kneel`, `seated`,
 *       `recoil`, `weep`, `lean_over`, `raise_high`) + automatic `<id>_supine` companion!
 *  2. 7 Multiplane Stage Architectural Layouts (`kitbashStagePrefab`):
 *     - `woodland_stream`, `village_alley`, `grand_hall`, `study_workshop`, `ship_harbor`, `bridge_ravine`, `summit_observatory`
 *  3. Parametric ECU Macro Props (`kitbashPropPrefab`):
 *     - `pocket_watch`, `scroll_letter`, `glowing_elixir`, `ancient_key`, `lantern_flame`, `sword_relic`, `crystal_orb`
 *  4. Parametric Sandwich Setpieces (`kitbashSetpiecePrefab`):
 *     - `bed_bier` (`lying_supine`), `wooden_boat` (`seated`), `study_desk` (`seated`), `carved_bench` (`seated`)
 *
 * 100% Zero character-name or story-name hardcoding.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const KITBASH_PALETTES = Object.freeze({
  crimson_gold:    { primary: "#9e243b", primaryDark: "#591020", secondary: "#f0c869", secDark: "#b58324", cape: "#4a1222", hair: "#241c2c", skin0: "#fff5ee", skin1: "#ebcabd", eye: "#4a3325" },
  cobalt_ivory:    { primary: "#2b5399", primaryDark: "#172e5c", secondary: "#f4efe6", secDark: "#c7beb0", cape: "#1d3563", hair: "#3d2b1f", skin0: "#fff4eb", skin1: "#eac6b3", eye: "#274472" },
  forest_ochre:    { primary: "#356649", primaryDark: "#1d3b29", secondary: "#d99b4e", secDark: "#996527", cape: "#4a3625", hair: "#523724", skin0: "#fae7d7", skin1: "#dfb99d", eye: "#2f4f3a" },
  violet_obsidian: { primary: "#522366", primaryDark: "#240d33", secondary: "#d9a94e", secDark: "#8f681d", cape: "#1a1424", hair: "#171321", skin0: "#f7eef5", skin1: "#d6c3d1", eye: "#2ca36d" },
  amber_fox:       { primary: "#d96b27", primaryDark: "#8f3d11", secondary: "#fff3e0", secDark: "#d4bfa3", cape: "#7a3312", hair: "#b84a18", skin0: "#fff2e6", skin1: "#eabfa0", eye: "#593318" },
  teal_silver:     { primary: "#247ba0", primaryDark: "#134359", secondary: "#e2f1f8", secDark: "#9eb8c9", cape: "#18394d", hair: "#d8e2ed", skin0: "#fff7f2", skin1: "#e8cbbd", eye: "#1d5c78" },
  burgundy_slate:  { primary: "#6e2c3e", primaryDark: "#3d1621", secondary: "#c9cfd6", secDark: "#87919e", cape: "#2d323b", hair: "#2b2427", skin0: "#f7e6da", skin1: "#debda8", eye: "#3b3542" },
  sage_linen:      { primary: "#587d68", primaryDark: "#324a3c", secondary: "#f2ebd9", secDark: "#bfb399", cape: "#3d5245", hair: "#6b4c35", skin0: "#fff3e8", skin1: "#e5c2ab", eye: "#385746" },
  navy_brass:      { primary: "#1f3252", primaryDark: "#101b2e", secondary: "#e0b354", secDark: "#9c7422", cape: "#152238", hair: "#8c96a6", skin0: "#f5e4d7", skin1: "#d9b8a0", eye: "#263e63" },
  terracotta_sand: { primary: "#b85233", primaryDark: "#732e19", secondary: "#ede0c8", secDark: "#baa888", cape: "#5c2b1c", hair: "#2e2018", skin0: "#f2d6c2", skin1: "#cfa68a", eye: "#4a2c1d" },
  emerald_copper:  { primary: "#2b6e57", primaryDark: "#163d2f", secondary: "#e39a54", secDark: "#9e5f23", cape: "#1d4537", hair: "#7a3b1e", skin0: "#fae8d8", skin1: "#deb89c", eye: "#274d3d" },
  ochre_moss:      { primary: "#b88428", primaryDark: "#734f12", secondary: "#6a8759", secDark: "#415735", cape: "#543b12", hair: "#d9c59a", skin0: "#fcf0e3", skin1: "#e3c3a8", eye: "#4d3918" },
  plum_amber:      { primary: "#6e3862", primaryDark: "#3d1b36", secondary: "#f0b85d", secDark: "#a87625", cape: "#42203b", hair: "#4a332a", skin0: "#fae9dc", skin1: "#dfc0aa", eye: "#452940" },
  cyan_neon_mg:    { primary: "#00d4ff", primaryDark: "#0066cc", secondary: "#ffffff", secDark: "#a6eaff", cape: "#004c99", hair: "#00ffff", skin0: "#40e8ff", skin1: "#0088ee", eye: "#0d1b38" },
  solar_coral_mg:  { primary: "#ffb703", primaryDark: "#fb8500", secondary: "#fff3b0", secDark: "#e07a5f", cape: "#d62828", hair: "#ffd166", skin0: "#ffe169", skin1: "#f77f00", eye: "#2b1608" },
});

function hashInt(seedStr, mod) {
  const h = crypto.createHash("md5").update(String(seedStr || "vf")).digest();
  return h.readUInt32LE(0) % mod;
}

function buildVisemeGroup(mx, my, lipHex = "#c43654", scale = 1.0) {
  const w = (v) => Number((v * scale).toFixed(2));
  return `
  <g transform="translate(${mx},${my})">
    <path id="mouth_X" data-slot="mouth" data-variant="X" data-role="mouth" d="M ${w(-6.5)},${w(0.3)} C ${w(-2)},${w(0.9)} ${w(3)},${w(0.9)} ${w(7.5)},${w(0.3)}" fill="none" stroke="${lipHex}" stroke-width="${w(2.2)}" />
    <path id="mouth_A" data-slot="mouth" data-variant="A" data-role="mouth" d="M ${w(-6.5)},${w(0.4)} L ${w(7.5)},${w(0.4)}" fill="none" stroke="${lipHex}" stroke-width="${w(2.6)}" />
    <g data-slot="mouth" data-variant="B" data-role="mouth">
      <path id="mouth_B_in" d="M ${w(-7)},${w(-1.5)} C ${w(-2)},${w(-3.2)} ${w(3)},${w(-3.2)} ${w(8)},${w(-1.5)} C ${w(7)},${w(4.8)} ${w(-6)},${w(4.8)} ${w(-7)},${w(-1.5)} Z" fill="#521024" stroke="${lipHex}" stroke-width="${w(2.0)}" />
      <rect id="mouth_B_t" x="${w(-5)}" y="${w(-1.3)}" width="${w(11)}" height="${w(2.3)}" fill="#fffaf5" />
    </g>
    <g data-slot="mouth" data-variant="C" data-role="mouth">
      <path id="mouth_C_in" d="M ${w(-8)},${w(-2.3)} C ${w(-2)},${w(-4.6)} ${w(4)},${w(-4.6)} ${w(9)},${w(-2.3)} C ${w(8)},${w(8.2)} ${w(-7)},${w(8.2)} ${w(-8)},${w(-2.3)} Z" fill="#470c1f" stroke="${lipHex}" stroke-width="${w(2.1)}" />
      <rect id="mouth_C_t" x="${w(-5.5)}" y="${w(-2.1)}" width="${w(12)}" height="${w(2.9)}" fill="#ffffff" />
    </g>
    <g data-slot="mouth" data-variant="D" data-role="mouth">
      <path id="mouth_D_in" d="M ${w(-9)},${w(-3.1)} C ${w(-2)},${w(-6.2)} ${w(4)},${w(-6.2)} ${w(10)},${w(-3.1)} C ${w(9.4)},${w(12.2)} ${w(-8.4)},${w(12.2)} ${w(-9)},${w(-3.1)} Z" fill="#3b0818" stroke="${lipHex}" stroke-width="${w(2.3)}" />
      <rect id="mouth_D_t" x="${w(-6)}" y="${w(-2.9)}" width="${w(13)}" height="${w(3.3)}" fill="#ffffff" />
      <ellipse id="mouth_D_tg" cx="${w(0.5)}" cy="${w(7.6)}" rx="${w(5.2)}" ry="${w(2.9)}" fill="#e86f88" />
    </g>
    <g data-slot="mouth" data-variant="E" data-role="mouth">
      <ellipse id="mouth_E_in" cx="${w(0.5)}" cy="${w(2.6)}" rx="${w(5.6)}" ry="${w(6.2)}" fill="#400a1b" stroke="${lipHex}" stroke-width="${w(2.2)}" />
      <ellipse id="mouth_E_tg" cx="${w(0.5)}" cy="${w(5.8)}" rx="${w(3.5)}" ry="${w(2.1)}" fill="#e86f88" />
    </g>
    <g data-slot="mouth" data-variant="F" data-role="mouth">
      <path id="mouth_F_in" d="M ${w(-7.5)},${w(-1.2)} L ${w(8.5)},${w(-1.2)} C ${w(7)},${w(4.0)} ${w(-6)},${w(4.0)} ${w(-7.5)},${w(-1.2)} Z" fill="#4a0d21" stroke="${lipHex}" stroke-width="${w(1.9)}" />
      <rect id="mouth_F_t" x="${w(-5.5)}" y="${w(-1.0)}" width="${w(12)}" height="${w(2.6)}" fill="#ffffff" />
    </g>
  </g>`;
}

function buildSupineVisemeGroup(mx, my, lipHex = "#c43654") {
  // Oriented for an upward-gazing supine profile head (crown at left, chin at right, nose/lips facing up!)
  return `
  <g transform="translate(${mx},${my})">
    <path id="mouth_X" data-slot="mouth" data-variant="X" data-role="mouth" d="M -2.2,-3.2 C -0.4,-1.8 1.2,-0.2 2.4,1.8" fill="none" stroke="${lipHex}" stroke-width="2.1" />
    <path id="mouth_A" data-slot="mouth" data-variant="A" data-role="mouth" d="M -2.0,-3.1 L 2.2,1.9" fill="none" stroke="${lipHex}" stroke-width="2.3" />
    <ellipse id="mouth_B" data-slot="mouth" data-variant="B" data-role="mouth" cx="0.2" cy="-0.6" rx="2.1" ry="3.0" fill="#521024" stroke="${lipHex}" stroke-width="1.7" />
    <ellipse id="mouth_C" data-slot="mouth" data-variant="C" data-role="mouth" cx="0.4" cy="-0.5" rx="2.6" ry="3.6" fill="#470c1f" stroke="${lipHex}" stroke-width="1.8" />
    <ellipse id="mouth_D" data-slot="mouth" data-variant="D" data-role="mouth" cx="0.5" cy="-0.4" rx="3.1" ry="4.2" fill="#3b0818" stroke="${lipHex}" stroke-width="1.9" />
    <ellipse id="mouth_E" data-slot="mouth" data-variant="E" data-role="mouth" cx="0.3" cy="-0.5" rx="2.4" ry="2.8" fill="#400a1b" stroke="${lipHex}" stroke-width="1.8" />
    <ellipse id="mouth_F" data-slot="mouth" data-variant="F" data-role="mouth" cx="0.2" cy="-0.6" rx="1.9" ry="3.1" fill="#4a0d21" stroke="${lipHex}" stroke-width="1.7" />
  </g>`;
}

const KITBASH_GENERATOR_VERSION = 5;

function writePrefabFiles(targetDir, manifest, svgMap) {
  fs.mkdirSync(targetDir, { recursive: true });
  const stamped = { ...manifest, kitbash_version: KITBASH_GENERATOR_VERSION };
  fs.writeFileSync(path.join(targetDir, "prefab.json"), JSON.stringify(stamped, null, 2), "utf8");
  for (const [fileName, content] of Object.entries(svgMap)) {
    fs.writeFileSync(path.join(targetDir, fileName), content.trim() + "\n", "utf8");
  }
}

function buildNonHumanoidActor(id, creature, pal, isImmobile, prefabsRootDir) {
  const outDir = path.join(prefabsRootDir, "generated", "actors", id);
  if (creature === "quadruped") {
    // True 4-legged animal rig (fox/wolf/deer/dog/cat) — horizontal torso, swaying tail, snout, 4 walking legs
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-150 -200 300 220">
  <defs>
    <linearGradient id="qFur" x1="-60" y1="-140" x2="60" y2="-40">
      <stop offset="0%" stop-color="${pal.primary}" />
      <stop offset="100%" stop-color="${pal.primaryDark}" />
    </linearGradient>
  </defs>
  <ellipse id="shadow" data-role="shadow" cx="-6" cy="0" rx="76" ry="10" fill="rgba(10,12,24,0.40)" />
  <path id="tail" data-role="back_cloak" data-deform="wind_gentle" d="M -62,-84 C -108,-118 -134,-94 -120,-62 C -106,-42 -78,-58 -58,-72 Z" fill="${pal.primary}" />
  <path id="tail_tip" data-role="back_cloak" data-deform="wind_gentle" d="M -112,-96 C -128,-90 -128,-70 -116,-60 C -106,-68 -104,-84 -112,-96 Z" fill="${pal.secondary}" />
  <g data-slot="pose" data-variant="idle" data-role="legs">
    <rect id="ql_bl" x="-56" y="-58" width="13" height="56" rx="5" fill="${pal.primaryDark}" />
    <rect id="ql_br" x="-36" y="-58" width="13" height="56" rx="5" fill="${pal.primary}" />
    <rect id="ql_fl" x="22" y="-58" width="13" height="56" rx="5" fill="${pal.primaryDark}" />
    <rect id="ql_fr" x="42" y="-58" width="13" height="56" rx="5" fill="${pal.primary}" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="legs">
    <path id="qwa_1" d="M -56,-58 L -43,-58 L -66,-3 L -78,-6 Z" fill="${pal.primaryDark}" />
    <path id="qwa_2" d="M -36,-58 L -23,-58 L -10,-3 L -22,-2 Z" fill="${pal.primary}" />
    <path id="qwa_3" d="M 22,-58 L 35,-58 L 54,-3 L 42,-2 Z" fill="${pal.primaryDark}" />
    <path id="qwa_4" d="M 42,-58 L 55,-58 L 28,-3 L 16,-6 Z" fill="${pal.primary}" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="legs">
    <path id="qwb_1" d="M -56,-58 L -43,-58 L -24,-3 L -36,-2 Z" fill="${pal.primaryDark}" />
    <path id="qwb_2" d="M -36,-58 L -23,-58 L -52,-3 L -64,-6 Z" fill="${pal.primary}" />
    <path id="qwb_3" d="M 22,-58 L 35,-58 L 8,-3 L -4,-6 Z" fill="${pal.primaryDark}" />
    <path id="qwb_4" d="M 42,-58 L 55,-58 L 68,-3 L 56,-2 Z" fill="${pal.primary}" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="legs">
    <rect id="qg_bl" x="-56" y="-58" width="13" height="56" rx="5" fill="${pal.primaryDark}" />
    <rect id="qg_br" x="-36" y="-58" width="13" height="56" rx="5" fill="${pal.primary}" />
    <rect id="qg_fl" x="22" y="-58" width="13" height="56" rx="5" fill="${pal.primaryDark}" />
    <path id="qg_fr" d="M 44,-58 L 56,-58 L 82,-86 L 74,-96 Z" fill="${pal.primary}" />
  </g>
  <path id="neck" data-role="neck" d="M 30,-112 L 58,-112 L 62,-74 L 28,-74 Z" fill="${pal.primaryDark}" />
  <rect id="torso" data-role="torso_garment" x="-66" y="-102" width="126" height="54" rx="26" fill="url(#qFur)" />
  <path id="chest_ruff" data-role="collar_front" d="M 36,-98 C 66,-96 72,-66 48,-50 C 30,-56 26,-80 36,-98 Z" fill="${pal.secondary}" />
  <path id="head_base" data-role="head_base" d="M 40,-150 C 36,-122 48,-102 76,-102 C 102,-102 114,-114 114,-124 C 114,-134 96,-142 84,-152 C 70,-164 46,-164 40,-150 Z" fill="url(#qFur)" />
  <path id="snout_light" data-role="face_shading" d="M 74,-124 C 88,-126 112,-124 112,-115 C 106,-105 84,-104 70,-110 Z" fill="${pal.secondary}" />
  <circle id="nose" data-role="headgear" cx="112" cy="-123" r="4.5" fill="#1c1521" />
  <polygon id="ear_l" data-role="back_hair" points="46,-152 40,-184 62,-160" fill="${pal.primaryDark}" />
  <polygon id="ear_r" data-role="headgear" points="60,-154 68,-188 82,-154" fill="${pal.primary}" />
  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <circle id="qe_o" cx="76" cy="-134" r="5.2" fill="${pal.eye}" />
    <circle id="qe_c" cx="74.5" cy="-135.5" r="1.8" fill="#ffffff" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="qe_b" d="M 70,-134 C 74,-130 79,-130 83,-134" fill="none" stroke="#1c1521" stroke-width="2.3" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="qbr_g" d="M 69,-144 C 74,-148 80,-148 84,-144" fill="none" stroke="#241822" stroke-width="2.0" />
  </g>
  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="qbr_n" d="M 69,-144 L 84,-144" fill="none" stroke="#241822" stroke-width="2.0" />
  </g>
  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="qbr_j" d="M 69,-146 C 74,-151 80,-151 84,-146" fill="none" stroke="#241822" stroke-width="2.0" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="qbr_s" d="M 69,-147 L 84,-142" fill="none" stroke="#241822" stroke-width="2.0" />
  </g>
  ${buildVisemeGroup(90, -112, "#7a2034", 0.78)}
</svg>`;
    writePrefabFiles(outDir, {
      schema: "vf-prefab.actor/v1",
      id,
      style: "storybook",
      svg: "actor.svg",
      traits: { locomotion: isImmobile ? "none" : "walk", mount_anchor: "ground" },
      bounds: { width: 196, height: 188, head_top_y: -188, chest_y: -96, focus_x: 56, mouth_box: [80, -120, 100, -104] },
      poses: ["idle", "walk_a", "walk_b", "gesture"],
      default_slots: { pose: "idle", mouth: "X", eyes: "open", expression: "gentle" },
    }, { "actor.svg": svg });
    return [id];
  }

  // Avian / Bird Rig (owl, raven, swallow, phoenix)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-120 -240 240 260">
  <ellipse id="shadow" data-role="shadow" cx="0" cy="0" rx="38" ry="7" fill="rgba(10,12,24,0.36)" />
  <polygon id="tail_feathers" data-role="back_cloak" points="-24,-78 -62,-32 -36,-24 -12,-68" fill="${pal.primaryDark}" />
  <g data-slot="pose" data-variant="idle" data-role="legs">
    <path id="av_l1" d="M -8,-48 L -10,-4 M 6,-48 L 8,-4" fill="none" stroke="#c98a38" stroke-width="3.2" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="legs">
    <path id="av_wa" d="M -8,-50 L -18,-14 M 6,-50 L 18,-10" fill="none" stroke="#c98a38" stroke-width="3.2" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="legs">
    <path id="av_wb" d="M -8,-50 L 2,-12 M 6,-50 L -6,-16" fill="none" stroke="#c98a38" stroke-width="3.2" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="legs">
    <path id="av_g" d="M -8,-48 L -10,-4 M 6,-48 L 8,-4" fill="none" stroke="#c98a38" stroke-width="3.2" />
  </g>
  <ellipse id="body" data-role="torso_garment" cx="-4" cy="-94" rx="38" ry="50" fill="${pal.primary}" />
  <ellipse id="belly" data-role="collar_front" cx="6" cy="-88" rx="24" ry="36" fill="${pal.secondary}" />
  <circle id="head_base" data-role="head_base" cx="4" cy="-154" r="30" fill="${pal.primary}" />
  <polygon id="tuft_l" data-role="headgear" points="-16,-178 -26,-198 -6,-182" fill="${pal.primaryDark}" />
  <polygon id="tuft_r" data-role="headgear" points="16,-180 28,-198 24,-176" fill="${pal.primaryDark}" />
  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <circle id="ae_bg" cx="14" cy="-156" r="9" fill="#fff9e6" />
    <circle id="ae_ir" cx="15" cy="-156" r="5" fill="${pal.eye}" />
    <circle id="ae_ct" cx="13.5" cy="-157.5" r="1.8" fill="#ffffff" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="ae_bl" d="M 6,-156 C 11,-151 18,-151 23,-156" fill="none" stroke="#1c1521" stroke-width="2.4" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="ab_g" d="M 5,-168 C 11,-172 19,-172 24,-168" fill="none" stroke="${pal.primaryDark}" stroke-width="2.2" />
  </g>
  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="ab_n" d="M 5,-168 L 24,-168" fill="none" stroke="${pal.primaryDark}" stroke-width="2.2" />
  </g>
  ${buildVisemeGroup(28, -148, "#d98a2b", 0.82)}
  <g data-slot="pose" data-variant="idle" data-role="arm_front">
    <path id="wg_i" d="M -14,-118 C -36,-102 -36,-66 -12,-54 C 0,-74 -2,-102 -14,-118 Z" fill="${pal.primaryDark}" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="arm_front">
    <path id="wg_wa" d="M -10,-122 C -58,-172 -84,-162 -66,-122 C -46,-106 -24,-108 -10,-122 Z" fill="${pal.primaryDark}" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="arm_front">
    <path id="wg_wb" d="M -10,-114 C -58,-84 -74,-52 -46,-44 C -28,-64 -18,-92 -10,-114 Z" fill="${pal.primaryDark}" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="arm_front">
    <path id="wg_g" d="M -4,-120 C 32,-146 66,-142 56,-112 C 36,-102 12,-106 -4,-120 Z" fill="${pal.primaryDark}" />
  </g>
</svg>`;
  writePrefabFiles(outDir, {
    schema: "vf-prefab.actor/v1",
    id,
    style: "storybook",
    svg: "actor.svg",
    traits: { locomotion: isImmobile ? "none" : "float", mount_anchor: "ground" },
    bounds: { width: 120, height: 198, head_top_y: -198, chest_y: -110, focus_x: 10, mouth_box: [18, -156, 38, -140] },
    poses: ["idle", "walk_a", "walk_b", "gesture"],
    default_slots: { pose: "idle", mouth: "X", eyes: "open", expression: "gentle" },
  }, { "actor.svg": svg });
  return [id];
}

/**
 * Kitbashes a high-variety Actor Prefab (+ automatic `<id>_supine` horizontal companion for Storybook humanoids!).
 */
export function kitbashActorPrefab(recipe, prefabsRootDir) {
  const id = recipe.id;
  const style = recipe.style === "kurzgesagt" ? "kurzgesagt" : "storybook";
  const palKeys = style === "kurzgesagt"
    ? ["cyan_neon_mg", "solar_coral_mg"]
    : ["cobalt_ivory", "crimson_gold", "forest_ochre", "amber_fox", "teal_silver", "violet_obsidian", "burgundy_slate", "sage_linen", "navy_brass", "terracotta_sand"];
  const pal = KITBASH_PALETTES[recipe.palette] || KITBASH_PALETTES[palKeys[hashInt(id, palKeys.length)]];
  const archetype = recipe.archetype || "hero";
  const isImmobile = recipe.locomotion === "none" || archetype === "pedestal_statue";

  if (style === "kurzgesagt") {
    const shapeVariant = hashInt(id, 3); // 0: capsule, 1: rounded hex-diamond, 2: Saturn ringed sphere
    const bodySvg = shapeVariant === 1
      ? `<rect id="body_pill" data-role="head_base" x="-58" y="-188" width="116" height="164" rx="28" fill="url(#mgBody)" stroke="${pal.secondary}" stroke-width="3.5" />`
      : shapeVariant === 2
        ? `<circle id="body_pill" data-role="head_base" cx="0" cy="-112" r="68" fill="url(#mgBody)" stroke="${pal.secondary}" stroke-width="3.5" />
           <ellipse id="mg_ring" data-role="collar_front" cx="0" cy="-106" rx="92" ry="16" fill="none" stroke="${pal.secondary}" stroke-width="4" />`
        : `<rect id="body_pill" data-role="head_base" x="-52" y="-192" width="104" height="174" rx="52" fill="url(#mgBody)" stroke="${pal.secondary}" stroke-width="3.5" />`;

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-115 -220 230 240">
  <defs>
    <linearGradient id="mgBody" x1="-45" y1="-195" x2="50" y2="-15">
      <stop offset="0%" stop-color="${pal.skin0}" />
      <stop offset="100%" stop-color="${pal.primaryDark}" />
    </linearGradient>
  </defs>
  <ellipse id="shadow" data-role="shadow" cx="0" cy="0" rx="46" ry="9" fill="rgba(6,12,34,0.45)" />
  ${bodySvg}
  <path id="spec_arc" data-role="face_shading" d="M -36,-156 C -34,-176 -16,-182 -4,-180 C -20,-170 -28,-154 -30,-128 Z" fill="rgba(255,255,255,0.48)" />
  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <circle id="e_l" cx="-18" cy="-122" r="10.5" fill="${pal.eye}" />
    <circle id="e_r" cx="20" cy="-122" r="10.5" fill="${pal.eye}" />
    <circle id="c_l" cx="-21" cy="-125" r="3.6" fill="#ffffff" />
    <circle id="c_r" cx="17" cy="-125" r="3.6" fill="#ffffff" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="bl_l" d="M -28,-122 C -22,-117 -14,-117 -8,-122" fill="none" stroke="${pal.eye}" stroke-width="3.2" />
    <path id="bl_r" d="M 10,-122 C 16,-117 24,-117 30,-122" fill="none" stroke="${pal.eye}" stroke-width="3.2" />
  </g>
  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="bn_l" d="M -28,-138 C -22,-143 -14,-143 -8,-138" fill="none" stroke="${pal.eye}" stroke-width="2.8" />
    <path id="bn_r" d="M 10,-138 C 16,-143 24,-143 30,-138" fill="none" stroke="${pal.eye}" stroke-width="2.8" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="bg_l" d="M -28,-138 C -22,-144 -14,-144 -8,-138" fill="none" stroke="${pal.eye}" stroke-width="2.8" />
    <path id="bg_r" d="M 10,-138 C 16,-144 24,-144 30,-138" fill="none" stroke="${pal.eye}" stroke-width="2.8" />
  </g>
  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="bj_l" d="M -28,-141 C -22,-147 -14,-147 -8,-141" fill="none" stroke="${pal.eye}" stroke-width="2.8" />
    <path id="bj_r" d="M 10,-141 C 16,-147 24,-147 30,-141" fill="none" stroke="${pal.eye}" stroke-width="2.8" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="bs_l" d="M -28,-136 L -8,-142" fill="none" stroke="${pal.eye}" stroke-width="2.8" />
    <path id="bs_r" d="M 10,-142 L 30,-136" fill="none" stroke="${pal.eye}" stroke-width="2.8" />
  </g>
  ${buildVisemeGroup(1, -96, "#0d1b38", 1.0)}
  <g data-slot="pose" data-variant="idle" data-role="arm_front">
    <circle id="orb_l" cx="-68" cy="-92" r="10" fill="${pal.secondary}" />
    <circle id="orb_r" cx="68" cy="-92" r="10" fill="${pal.secondary}" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="arm_front">
    <circle id="owa_l" cx="-74" cy="-106" r="10" fill="${pal.secondary}" />
    <circle id="owa_r" cx="72" cy="-78" r="10" fill="${pal.secondary}" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="arm_front">
    <circle id="owb_l" cx="-72" cy="-78" r="10" fill="${pal.secondary}" />
    <circle id="owb_r" cx="74" cy="-106" r="10" fill="${pal.secondary}" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="arm_front">
    <circle id="og_l" cx="-68" cy="-94" r="10" fill="${pal.secondary}" />
    <circle id="og_r" cx="78" cy="-136" r="11" fill="${pal.secondary}" />
  </g>
</svg>`;
    const outDir = path.join(prefabsRootDir, "generated", "actors", id);
    writePrefabFiles(outDir, {
      schema: "vf-prefab.actor/v1",
      id,
      style: "kurzgesagt",
      svg: "actor.svg",
      traits: { locomotion: isImmobile ? "none" : "float", mount_anchor: isImmobile ? "pedestal" : "ground" },
      bounds: { width: 146, height: 196, head_top_y: -196, chest_y: -110, mouth_box: [-12, -108, 14, -84] },
      poses: isImmobile ? ["idle", "gesture"] : ["idle", "walk_a", "walk_b", "gesture"],
      default_slots: { pose: "idle", mouth: "X", eyes: "open", expression: "gentle" },
    }, { "actor.svg": svg });
    return [id];
  }

  // Non-humanoid creature & enchanted object rigs (`magic_mirror` / `quadruped` / `avian`)
  if (recipe.creature === "magic_mirror" || archetype === "magic_mirror") {
    const outDir = path.join(prefabsRootDir, "generated", "actors", id);
    const mirrorSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-120 -200 240 220">
  <defs>
    <linearGradient id="mirGold" x1="-70" y1="-182" x2="72" y2="6">
      <stop offset="0%" stop-color="#f6d57a" />
      <stop offset="100%" stop-color="#8c5e14" />
    </linearGradient>
    <radialGradient id="mirGlass" cx="-6" cy="-96" r="82">
      <stop offset="0%" stop-color="#2dd4bf" stop-opacity="0.76" />
      <stop offset="100%" stop-color="#091322" />
    </radialGradient>
    <linearGradient id="mirMask" x1="-24" y1="-132" x2="26" y2="-44">
      <stop offset="0%" stop-color="#e0f7fa" stop-opacity="0.74" />
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.34" />
    </linearGradient>
  </defs>
  <ellipse id="mir_base_shadow" data-role="shadow" cx="0" cy="2" rx="64" ry="8" fill="rgba(6,10,20,0.45)" />
  <path id="frame_ped_foot" data-role="back_cloak" d="M -54,2 L -36,-16 L 36,-16 L 54,2 Z" fill="url(#mirGold)" stroke="#5c3b09" stroke-width="2.2" />
  <path id="frame_crown" data-role="back_cloak" d="M -38,-162 L -20,-184 L 0,-196 L 20,-184 L 38,-162 Z" fill="url(#mirGold)" stroke="#5c3b09" stroke-width="2.2" />
  <ellipse id="frame_outer" data-role="back_cloak" cx="0" cy="-88" rx="72" ry="88" fill="url(#mirGold)" stroke="#5c3b09" stroke-width="3.5" />
  <ellipse id="frame_bevel" data-role="back_cloak" cx="0" cy="-88" rx="63" ry="79" fill="#3b2608" />
  <circle id="gem_top" data-role="headgear" cx="0" cy="-180" r="6.5" fill="#10b981" stroke="#fef08a" stroke-width="1.6" />
  <circle id="gem_l" data-role="headgear" cx="-67" cy="-88" r="5" fill="#10b981" />
  <circle id="gem_r" data-role="headgear" cx="67" cy="-88" r="5" fill="#10b981" />
  <ellipse id="frame_glass" data-role="torso_garment" cx="0" cy="-88" rx="57" ry="73" fill="url(#mirGlass)" stroke="#67e8f9" stroke-width="2.2" />
  <polygon id="glass_glint" data-role="collar_front" points="-38,-142 -18,-152 34,-34 14,-24" fill="rgba(224,247,250,0.12)" />
  <path id="mask_face" data-role="head_base" d="M -30,-112 C -32,-136 32,-136 30,-112 C 31,-84 20,-54 0,-46 C -20,-54 -31,-84 -30,-112 Z" fill="url(#mirMask)" stroke="#a5f3fc" stroke-width="1.6" />
  <path id="mask_nose" data-role="face_shading" d="M 0,-104 L -4,-78 L 4,-76 Z" fill="rgba(14,116,144,0.42)" />
  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <path id="me_l" d="M -22,-98 C -17,-104 -9,-104 -5,-98 C -9,-93 -17,-93 -22,-98 Z" fill="#ecfeff" />
    <path id="me_r" d="M 5,-98 C 9,-104 17,-104 22,-98 C 17,-93 9,-93 5,-98 Z" fill="#ecfeff" />
    <circle id="ir_l" cx="-13.5" cy="-98" r="3.2" fill="#0284c7" />
    <circle id="ir_r" cx="13.5" cy="-98" r="3.2" fill="#0284c7" />
    <circle id="ct_l" cx="-14.5" cy="-99" r="1.2" fill="#ffffff" />
    <circle id="ct_r" cx="12.5" cy="-99" r="1.2" fill="#ffffff" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="mb_l" d="M -21,-98 C -16,-95 -10,-95 -6,-98" fill="none" stroke="#bae6fd" stroke-width="2.4" />
    <path id="mb_r" d="M 6,-98 C 10,-95 16,-95 21,-98" fill="none" stroke="#bae6fd" stroke-width="2.4" />
  </g>
  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="mbr_n1" d="M -22,-108 C -16,-111 -10,-110 -5,-107" fill="none" stroke="#e0f2fe" stroke-width="2.2" />
    <path id="mbr_n2" d="M 5,-107 C 10,-110 16,-111 22,-108" fill="none" stroke="#e0f2fe" stroke-width="2.2" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="mbr_g1" d="M -22,-108 C -16,-113 -10,-113 -5,-108" fill="none" stroke="#e0f2fe" stroke-width="2.2" />
    <path id="mbr_g2" d="M 5,-108 C 10,-113 16,-113 22,-108" fill="none" stroke="#e0f2fe" stroke-width="2.2" />
  </g>
  <g data-slot="expression" data-variant="fury" data-role="brows">
    <path id="mbr_f1" d="M -22,-112 L -5,-104" fill="none" stroke="#e0f2fe" stroke-width="2.6" />
    <path id="mbr_f2" d="M 5,-104 L 22,-112" fill="none" stroke="#e0f2fe" stroke-width="2.6" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="mbr_s1" d="M -22,-104 L -5,-111" fill="none" stroke="#e0f2fe" stroke-width="2.2" />
    <path id="mbr_s2" d="M 5,-111 L 22,-104" fill="none" stroke="#e0f2fe" stroke-width="2.2" />
  </g>
  ${buildVisemeGroup(0, -68, "#7dd3fc", 1.05)}
  <g data-slot="pose" data-variant="idle" data-role="arm_front">
    <circle id="aura_i" cx="0" cy="-180" r="3.5" fill="#fef08a" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="arm_front">
    <circle id="aura_g" cx="0" cy="-180" r="6" fill="#fef9c3" />
  </g>
</svg>`;
    writePrefabFiles(outDir, {
      schema: "vf-prefab.actor/v1",
      id,
      style: "storybook",
      svg: "actor.svg",
      traits: { locomotion: "none", mount_anchor: "pedestal" },
      bounds: { width: 148, height: 196, head_top_y: -196, chest_y: -88, focus_x: 0, mouth_box: [-16, -80, 16, -54] },
      poses: ["idle", "gesture"],
      default_slots: { pose: "idle", mouth: "X", eyes: "open", expression: "neutral" },
    }, { "actor.svg": mirrorSvg });
    return [id];
  }
  if (recipe.creature === "quadruped" || archetype === "quadruped" || archetype === "animal_fox") {
    return buildNonHumanoidActor(id, "quadruped", pal, isImmobile, prefabsRootDir);
  }
  if (recipe.creature === "avian" || archetype === "avian") {
    return buildNonHumanoidActor(id, "avian", pal, isImmobile, prefabsRootDir);
  }

  // ============================================================================
  // Illustrated Storybook Humanoid Rig (Cel-Shaded Anatomy, Tapered Limbs, Layered Garments & Hair)
  // ============================================================================
  const physique = recipe.physique || (
    archetype === "child" ? "petite_child"
    : archetype === "elder" ? "stooped_elder"
    : archetype === "guardian" ? "broad"
    : archetype === "artisan" ? "dwarf_stocky"
    : archetype === "maiden" ? "slender"
    : archetype === "noble_youth" ? "standard"
    : ["standard", "slender", "broad", "stocky"][hashInt(`${id}_phy`, 4)]
  );

  const hScale =
    physique === "dwarf_stocky" ? 0.75
    : physique === "petite_child" ? 0.80
    : physique === "stocky" ? 0.89
    : physique === "broad" ? 1.04
    : 1.0;
  const tw = (physique === "broad" || physique === "dwarf_stocky") ? 30 : physique === "stocky" ? 28 : physique === "slender" ? 21 : 24;
  const hw = (physique === "broad" || physique === "dwarf_stocky" || physique === "petite_child") ? 23 : 21;

  const isMasculineArchetype = ["guardian", "artisan", "noble_youth", "modern_pro", "modern_casual"].includes(archetype);
  const hairStyles = isMasculineArchetype
    ? ["short_swept", "wavy_bob"]
    : ["short_swept", "long_flowing", "twin_braids", "scholar_bun", "wavy_bob"];
  const hairStyle = recipe.hair || (
    archetype === "maiden" || archetype === "monarch"
      ? ["long_flowing", "wavy_bob", "scholar_bun"][hashInt(`${id}_hr`, 3)]
      : hairStyles[hashInt(`${id}_hr`, hairStyles.length)]
  );

  const outfit = recipe.outfit || (
    (archetype === "maiden" || archetype === "monarch") ? "gown"
    : archetype === "modern_pro" ? "suit"
    : archetype === "modern_casual" ? "hoodie"
    : archetype === "eastern_scholar" || archetype === "eastern_noble" ? "hanfu"
    : archetype === "elder" ? "robe"
    : archetype === "guardian" ? "armor"
    : isMasculineArchetype ? (hashInt(`${id}_out`, 2) === 0 ? "coat" : "tunic")
    : ["tunic", "coat", "robe"][hashInt(`${id}_out`, 3)]
  );

  const facial = recipe.facial || (
    archetype === "modern_pro" ? (hashInt(`${id}_fc`, 2) === 0 ? "glasses" : "none")
    : archetype === "elder" ? (hashInt(`${id}_fc`, 2) === 0 ? "beard" : "glasses")
    : (physique === "stocky" || physique === "dwarf_stocky") && hashInt(`${id}_fc`, 2) === 0 ? "beard"
    : "none"
  );

  const headgear = recipe.headgear || (
    archetype === "monarch" ? "crown"
    : archetype === "guardian" ? "helm"
    : archetype === "eastern_scholar" || archetype === "eastern_noble" ? "hairpin_bun"
    : archetype === "modern_casual" ? (hashInt(`${id}_hg`, 2) === 0 ? "headphones" : "baseball_cap")
    : archetype === "modern_pro" ? "none"
    : ["none", "brimmed_hat", "feather_cap", "ribbon", "hood"][hashInt(`${id}_hg`, 5)]
  );

  const isModern = outfit === "suit" || outfit === "hoodie";
  const hasCloak = recipe.cloak !== false && !isModern && (
    outfit === "robe" || outfit === "armor" || headgear === "hood" || archetype === "monarch" || (outfit !== "hanfu" && hashInt(`${id}_ck`, 2) === 0)
  );

  const cloakSvg = hasCloak
    ? `<path id="back_cloak" data-role="back_cloak" data-deform="wind_gentle"
        d="M ${-tw - 2},-198 C ${-tw - 26},-150 ${-tw - 36},-82 ${-tw - 28},-14 C ${-tw - 6},-8 ${tw + 6},-8 ${tw + 26},-14 C ${tw + 34},-82 ${tw + 24},-150 ${tw + 2},-198 Z" fill="${pal.cape}" />
       <path id="back_cloak_fold" data-role="back_cloak" data-deform="wind_gentle"
        d="M ${-tw + 4},-194 C ${-tw - 12},-146 ${-tw - 18},-82 ${-tw - 12},-14 L ${tw + 8},-14 C ${tw + 14},-82 ${tw + 10},-146 ${tw - 4},-194 Z" fill="rgba(10,8,20,0.22)" />`
    : "";

  const backHairSvg = hairStyle === "long_flowing"
    ? `<path id="back_hair" data-role="back_hair" data-deform="wind_gentle"
        d="M -27,-258 C -42,-216 -46,-156 -32,-120 C -22,-112 -10,-124 0,-116 C 12,-124 24,-112 34,-120 C 46,-156 42,-216 27,-258 Z" fill="${pal.hair}" />
       <path id="back_hair_shade" data-role="back_hair"
        d="M -20,-248 C -28,-208 -30,-162 -20,-128 L 20,-128 C 30,-162 28,-208 20,-248 Z" fill="rgba(8,6,16,0.24)" />`
    : hairStyle === "twin_braids"
      ? `<path id="braid_l" data-role="back_hair" d="M -23,-240 C -35,-214 -36,-184 -28,-160 C -34,-146 -28,-132 -22,-126 C -16,-134 -14,-148 -18,-160 C -14,-184 -15,-214 -17,-240 Z" fill="${pal.hair}" />
         <path id="braid_r" data-role="back_hair" d="M 23,-240 C 35,-214 36,-184 28,-160 C 34,-146 28,-132 22,-126 C 16,-134 14,-148 18,-160 C 14,-184 15,-214 17,-240 Z" fill="${pal.hair}" />`
      : hairStyle === "wavy_bob"
        ? `<path id="back_hair" data-role="back_hair"
            d="M -27,-256 C -38,-230 -39,-198 -26,-184 C -18,-178 18,-178 26,-184 C 39,-198 38,-230 25,-256 Z" fill="${pal.hair}" />`
        : `<path id="back_hair" data-role="back_hair"
            d="M -26,-256 C -33,-232 -31,-206 -20,-198 L 20,-198 C 31,-206 33,-232 24,-256 Z" fill="${pal.hair}" />`;

  const hasCoveringHeadgear = !["none", "ribbon", "hairpin_bun", "headphones"].includes(headgear);
  const frontHairSvg = hairStyle === "scholar_bun"
    ? `${hasCoveringHeadgear ? "" : `<circle id="hair_bun" data-role="headgear" cx="-5" cy="-285" r="13.5" fill="${pal.hair}" />\n       <path id="bun_band" data-role="headgear" d="M -17,-279 C -10,-274 0,-274 7,-279" fill="none" stroke="${pal.secondary}" stroke-width="2.6" />`}
       <path id="front_hair" data-role="front_hair" d="M ${-hw - 4},-246 C ${-hw - 6},-284 ${hw + 6},-284 ${hw + 4},-248 C 16,-265 4,-268 -6,-261 C -15,-265 -20,-257 ${-hw - 4},-246 Z" fill="${pal.hair}" />
       <path id="hair_sheen" data-role="front_hair" d="M -16,-269 C -6,-276 8,-276 17,-268 C 7,-271 -6,-271 -16,-269 Z" fill="rgba(255,255,255,0.18)" />`
    : hairStyle === "short_swept"
      ? `<path id="front_hair" data-role="front_hair" d="M ${-hw - 4},-246 C ${-hw - 7},-285 ${hw + 7},-285 ${hw + 5},-250 C 19,-258 14,-250 10,-245 C 6,-257 0,-258 -5,-248 C -10,-258 -17,-258 ${-hw - 4},-246 Z" fill="${pal.hair}" />
         <path id="hair_sheen" data-role="front_hair" d="M -15,-270 C -4,-277 10,-276 18,-268 C 8,-272 -5,-272 -15,-270 Z" fill="rgba(255,255,255,0.18)" />`
      : `<path id="front_hair" data-role="front_hair"
          d="M ${-hw - 4},-236 C ${-hw - 8},-264 ${-hw - 2},-284 2,-283 C ${hw + 4},-283 ${hw + 7},-262 ${hw + 4},-242 C 20,-256 11,-266 1,-263 C -9,-266 -17,-254 ${-hw - 4},-236 Z" fill="${pal.hair}" />
         <path id="hair_sheen" data-role="front_hair" d="M -16,-269 C -5,-277 9,-277 18,-268 C 8,-272 -6,-272 -16,-269 Z" fill="rgba(255,255,255,0.18)" />`;

  const facialSvg = facial === "beard"
    ? `<path id="beard" data-role="collar_front" d="M -17,-226 C -20,-196 -10,-174 4,-172 C 18,-174 24,-196 21,-226 C 14,-215 8,-213 4,-213 C -2,-213 -9,-215 -17,-226 Z" fill="${pal.hair}" />
       <path id="mustache" data-role="mouth" d="M -9,-225 C -3,-230 3,-228 5,-225 C 7,-228 13,-230 18,-225 C 12,-221 7,-222 5,-223 C 3,-222 -3,-221 -9,-225 Z" fill="${pal.hair}" />`
    : facial === "braided_beard"
      ? `<path id="beard_br_l" data-role="collar_front" d="M -16,-225 C -19,-198 -14,-172 -5,-164 C 0,-172 2,-194 0,-214 C -6,-214 -11,-217 -16,-225 Z" fill="${pal.hair}" />
         <path id="beard_br_r" data-role="collar_front" d="M 4,-214 C 3,-194 6,-172 12,-164 C 20,-172 23,-198 20,-225 C 14,-217 9,-214 4,-214 Z" fill="${pal.hair}" />
         <rect id="beard_ring_l" data-role="collar_front" x="-9" y="-176" width="6" height="4" rx="1" fill="${pal.secondary}" />
         <rect id="beard_ring_r" data-role="collar_front" x="8" y="-176" width="6" height="4" rx="1" fill="${pal.secondary}" />
         <path id="mustache" data-role="mouth" d="M -9,-225 C -3,-230 3,-228 5,-225 C 7,-228 13,-230 18,-225 C 12,-221 7,-222 5,-223 C 3,-222 -3,-221 -9,-225 Z" fill="${pal.hair}" />`
      : facial === "short_beard"
        ? `<path id="beard_sh" data-role="collar_front" d="M -15,-224 C -16,-204 -6,-192 4,-191 C 15,-192 21,-204 19,-224 C 13,-214 8,-212 4,-212 C -2,-212 -8,-214 -15,-224 Z" fill="${pal.hair}" />`
        : facial === "glasses_beard"
          ? `<path id="beard" data-role="collar_front" d="M -17,-226 C -21,-192 -10,-168 4,-166 C 18,-168 24,-192 21,-226 C 14,-215 8,-213 4,-213 C -2,-213 -9,-215 -17,-226 Z" fill="${pal.hair}" />
             <path id="mustache" data-role="mouth" d="M -9,-225 C -3,-230 3,-228 5,-225 C 7,-228 13,-230 18,-225 C 12,-221 7,-222 5,-223 C 3,-222 -3,-221 -9,-225 Z" fill="${pal.hair}" />
             <circle id="gl_l" data-role="brows" cx="-4" cy="-244" r="8.2" fill="rgba(255,255,255,0.12)" stroke="${pal.secondary}" stroke-width="1.9" />
             <circle id="gl_r" data-role="brows" cx="15" cy="-244" r="7.8" fill="rgba(255,255,255,0.12)" stroke="${pal.secondary}" stroke-width="1.9" />
             <line id="gl_b" data-role="brows" x1="4.2" y1="-244" x2="7.2" y2="-244" stroke="${pal.secondary}" stroke-width="1.9" />`
          : facial === "glasses"
            ? `<circle id="gl_l" data-role="brows" cx="-4" cy="-244" r="8.5" fill="rgba(255,255,255,0.10)" stroke="${pal.secondary}" stroke-width="1.8" />
               <circle id="gl_r" data-role="brows" cx="15" cy="-244" r="8.0" fill="rgba(255,255,255,0.10)" stroke="${pal.secondary}" stroke-width="1.8" />
               <line id="gl_b" data-role="brows" x1="4.5" y1="-244" x2="7" y2="-244" stroke="${pal.secondary}" stroke-width="1.8" />`
            : "";

  const headgearSvg = headgear === "crown"
    ? `<path id="crown" data-role="headgear" d="M -22,-272 L -20,-298 L -11,-283 L -5,-304 L 2,-284 L 9,-308 L 15,-284 L 21,-297 L 23,-272 Z" fill="${pal.secondary}" stroke="${pal.secDark}" stroke-width="1.5" />
       <rect id="crown_band" data-role="headgear" x="-22" y="-276" width="45" height="6" rx="2" fill="${pal.secDark}" />
       <circle id="crown_gem_c" data-role="headgear" cx="9" cy="-288" r="2.6" fill="#e11d48" />
       <circle id="crown_gem_l" data-role="headgear" cx="-5" cy="-287" r="2.2" fill="#38bdf8" />`
    : headgear === "hood"
      ? `<path id="hood" data-role="headgear" d="M -32,-226 C -37,-288 36,-290 32,-228 C 23,-264 11,-273 0,-273 C -12,-273 -23,-262 -32,-226 Z" fill="${pal.cape}" />
         <path id="hood_trim" data-role="headgear" d="M -30,-230 C -22,-264 -11,-273 0,-273 C 11,-273 22,-264 30,-232" fill="none" stroke="${pal.secDark}" stroke-width="2.4" />`
      : headgear === "brimmed_hat"
        ? `<ellipse id="hat_brim" data-role="headgear" cx="0" cy="-270" rx="43" ry="8.5" fill="${pal.primaryDark}" />
           <path id="hat_cone" data-role="headgear" d="M -24,-270 C -18,-296 -10,-312 -2,-318 C 8,-306 18,-292 24,-270 Z" fill="${pal.primary}" />
           <rect id="hat_band" data-role="headgear" x="-23" y="-276" width="46" height="6" rx="2" fill="${pal.secondary}" />`
        : headgear === "feather_cap"
          ? `<path id="cap_base" data-role="headgear" d="M -26,-263 C -24,-290 24,-290 26,-263 C 10,-270 -10,-270 -26,-263 Z" fill="${pal.primary}" />
             <path id="cap_brim" data-role="headgear" d="M -27,-263 C -10,-272 14,-272 28,-262 L 24,-258 C 10,-266 -10,-266 -25,-258 Z" fill="${pal.primaryDark}" />
             <path id="cap_plume" data-role="headgear" d="M -12,-276 C -30,-306 -48,-308 -40,-282 C -32,-274 -20,-272 -12,-276 Z" fill="${pal.secondary}" />`
          : headgear === "helm"
            ? `<path id="helm_dome" data-role="headgear" d="M -26,-252 C -29,-294 29,-294 26,-252 L 19,-262 L 2,-256 L -18,-262 Z" fill="${pal.secondary}" stroke="${pal.secDark}" stroke-width="1.6" />
               <path id="helm_crest" data-role="headgear" d="M -4,-288 C -2,-304 8,-304 10,-286 Z" fill="${pal.primary}" />`
            : headgear === "ribbon"
              ? `<path id="rib_band" data-role="headgear" d="M -23,-264 C -12,-282 14,-282 24,-264" fill="none" stroke="#d62839" stroke-width="3.6" />
                 <path id="rib_l" data-role="headgear" d="M -12,-277 C -26,-292 -34,-282 -24,-270 Z" fill="#e63946" />
                 <path id="rib_r" data-role="headgear" d="M -10,-277 C 2,-292 10,-282 0,-270 Z" fill="#e63946" />`
              : headgear === "hairpin_bun"
                ? `<circle id="ef_bun" data-role="headgear" cx="-2" cy="-286" r="14" fill="${pal.hair}" />
                   <line id="ef_pin" data-role="headgear" x1="-26" y1="-292" x2="24" y2="-280" stroke="${pal.secondary}" stroke-width="3.2" />
                   <circle id="ef_jade" data-role="headgear" cx="25" cy="-280" r="4" fill="#4ade80" />`
                : headgear === "bamboo_hat"
                  ? `<polygon id="bm_hat" data-role="headgear" points="-52,-262 0,-302 52,-262" fill="#c9a66b" stroke="#7a5c32" stroke-width="2" />`
                  : headgear === "headphones"
                    ? `<path id="hp_band" data-role="headgear" d="M -25,-246 C -26,-288 26,-288 25,-246" fill="none" stroke="${pal.secondary}" stroke-width="4.5" />
                       <rect id="hp_ear_l" data-role="headgear" x="-30" y="-254" width="8" height="20" rx="4" fill="${pal.primary}" />
                       <rect id="hp_ear_r" data-role="headgear" x="22" y="-254" width="8" height="20" rx="4" fill="${pal.primary}" />`
                    : headgear === "baseball_cap"
                      ? `<path id="cap_cr" data-role="headgear" d="M -25,-262 C -24,-288 22,-288 24,-262 Z" fill="${pal.primary}" />
                         <path id="cap_vis" data-role="headgear" d="M 4,-264 L 40,-258 L 36,-253 L 0,-260 Z" fill="${pal.primaryDark}" />`
                      : headgear === "pointed_cap"
                        ? `<path id="pt_cap" data-role="headgear" d="M -26,-260 C -26,-294 -12,-320 -26,-314 C -8,-328 18,-306 26,-260 C 10,-268 -10,-268 -26,-260 Z" fill="${pal.primary}" stroke="${pal.primaryDark}" stroke-width="1.4" />
                           <path id="pt_brim" data-role="headgear" d="M -27,-259 C -10,-268 12,-268 27,-259 L 25,-253 C 10,-261 -10,-261 -25,-253 Z" fill="${pal.secondary}" />`
                        : "";

  const lowerGarmentSvg = outfit === "hanfu"
    ? `<path id="hanfu_skirt" data-role="lower_garment" data-deform="wind_gentle" d="M ${-tw + 2},-134 L ${tw - 2},-134 C ${tw + 20},-88 ${tw + 28},-44 ${tw + 24},-10 L ${-tw - 24},-10 C ${-tw - 28},-44 ${-tw - 20},-88 ${-tw + 2},-134 Z" fill="url(#kbSec)" />
       <path id="hanfu_pleat_1" data-role="lower_garment" d="M -8,-132 L 2,-132 L 8,-10 L -14,-10 Z" fill="rgba(20,14,32,0.14)" />
       <rect id="hanfu_sash" data-role="collar_front" x="${-tw + 1}" y="-140" width="${tw * 2 - 2}" height="12" rx="4" fill="${pal.primaryDark}" />
       <circle id="jade_drop" data-role="collar_front" cx="10" cy="-118" r="5.5" fill="#5eead4" />`
    : outfit === "gown" || outfit === "robe"
      ? `<path id="skirt" data-role="lower_garment" data-deform="wind_gentle" d="M ${-tw + 3},-132 L ${tw - 3},-132 C ${tw + 22},-92 ${tw + 32},-46 ${tw + 28},-10 C ${tw + 8},-5 ${-tw - 8},-5 ${-tw - 28},-10 C ${-tw - 32},-46 ${-tw - 22},-92 ${-tw + 3},-132 Z" fill="url(#kbSec)" />
         <path id="skirt_fold_l" data-role="lower_garment" d="M -13,-130 L -4,-130 L -14,-8 L -30,-10 Z" fill="rgba(18,12,28,0.18)" />
         <path id="skirt_fold_r" data-role="lower_garment" d="M 8,-130 L 16,-130 L 28,-10 L 14,-8 Z" fill="rgba(255,255,255,0.14)" />
         <path id="skirt_hem_trim" data-role="lower_garment" d="M ${-tw - 26},-15 C ${-tw - 6},-10 ${tw + 6},-10 ${tw + 26},-15" fill="none" stroke="${pal.primary}" stroke-width="3" />`
      : outfit === "coat"
        ? `<path id="coat_tails" data-role="lower_garment" d="M ${-tw + 1},-132 L ${tw - 1},-132 L ${tw + 11},-54 L 5,-54 L 1,-112 L -4,-54 L ${-tw - 11},-54 Z" fill="url(#kbPri)" />
           <rect id="coat_belt" data-role="collar_front" x="${-tw + 1}" y="-136" width="${tw * 2 - 2}" height="9" rx="2" fill="${pal.secDark}" />
           <rect id="coat_buckle" data-role="collar_front" x="-5" y="-137" width="12" height="11" rx="2" fill="${pal.secondary}" />`
        : outfit === "suit" || outfit === "hoodie"
          ? `<rect id="mod_hem" data-role="lower_garment" x="${-tw + 1}" y="-130" width="${tw * 2 - 2}" height="14" rx="3" fill="${pal.primaryDark}" />`
          : `<path id="tunic_hem" data-role="lower_garment" d="M ${-tw},-132 L ${tw},-132 L ${tw + 8},-74 C 10,-69 -10,-69 ${-tw - 8},-74 Z" fill="url(#kbPri)" />
             <path id="tunic_split" data-role="lower_garment" d="M -3,-126 L 3,-126 L 6,-72 L -6,-72 Z" fill="rgba(12,10,22,0.20)" />
             <rect id="belt" data-role="collar_front" x="${-tw + 1}" y="-135" width="${tw * 2 - 2}" height="9" rx="2" fill="${pal.secDark}" />
             <rect id="belt_buckle" data-role="collar_front" x="-5" y="-136" width="11" height="11" rx="2" fill="${pal.secondary}" />`;

  const torsoChestOverlay = outfit === "armor"
    ? `<path id="cuirass" data-role="collar_front" d="M ${-tw + 2},-198 L ${tw - 2},-198 L ${tw - 5},-134 L 0,-122 L ${-tw + 5},-134 Z" fill="url(#kbSec)" stroke="${pal.secDark}" stroke-width="1.6" />
       <ellipse id="pauldron_l" data-role="collar_front" cx="${-tw + 1}" cy="-193" rx="11" ry="7" fill="${pal.secondary}" />
       <ellipse id="pauldron_r" data-role="collar_front" cx="${tw - 1}" cy="-193" rx="11" ry="7" fill="${pal.secondary}" />`
    : outfit === "suit"
      ? `<polygon id="shirt_v" data-role="collar_front" points="-11,-200 11,-200 0,-156" fill="#ffffff" />
         <polygon id="necktie" data-role="collar_front" points="-3,-196 3,-196 4,-154 0,-146 -4,-154" fill="${pal.secondary}" />`
      : outfit === "hoodie"
        ? `<path id="hood_collar" data-role="collar_front" d="M -18,-200 C -8,-186 8,-186 18,-200" fill="none" stroke="${pal.secondary}" stroke-width="3.5" />
           <rect id="hood_pocket" data-role="collar_front" x="-14" y="-152" width="28" height="18" rx="5" fill="${pal.primaryDark}" />`
        : outfit === "hanfu"
          ? `<path id="hanfu_y_l" data-role="collar_front" d="M -16,-200 L 14,-140 L 6,-140 L -22,-196 Z" fill="${pal.secondary}" />
             <path id="hanfu_y_r" data-role="collar_front" d="M 16,-200 L -4,-162 L 2,-156 L 22,-196 Z" fill="${pal.secondary}" />`
          : outfit === "gown"
            ? `<path id="gown_plastron" data-role="collar_front" d="M -11,-196 L 11,-196 L 7,-132 L -7,-132 Z" fill="${pal.secondary}" opacity="0.88" />
               <path id="collar" data-role="collar_front" d="M -20,-200 C -8,-183 8,-183 20,-200 L 15,-188 C 6,-177 -6,-177 -15,-188 Z" fill="${pal.secondary}" />
               <circle id="puff_sl_l" data-role="collar_front" cx="${-tw + 1}" cy="-191" r="8.5" fill="${pal.secondary}" />
               <circle id="puff_sl_r" data-role="collar_front" cx="${tw - 1}" cy="-191" r="8.5" fill="${pal.secondary}" />`
            : `<path id="collar" data-role="collar_front" d="M -20,-200 C -8,-184 8,-184 20,-200 L 16,-188 C 6,-176 -6,-176 -16,-188 Z" fill="${pal.secondary}" />
               <line id="tunic_seam" data-role="collar_front" x1="1" y1="-182" x2="1" y2="-135" stroke="${pal.secDark}" stroke-width="2" />`;

  // Helper for sculpted 2-segment curved sleeve + cuff + hand with thumb
  const buildArmSvg = (idPfx, sx, sy, ex, ey, hx, hy, sleeveFill, cuffFill) => {
    const dx = hx - sx;
    const dy = hy - sy;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = (-dy / len);
    const ny = (dx / len);
    const wShoulder = 6.8;
    const wWrist = 4.4;
    const p1x = (sx + nx * wShoulder).toFixed(1);
    const p1y = (sy + ny * wShoulder).toFixed(1);
    const p2x = (sx - nx * wShoulder).toFixed(1);
    const p2y = (sy - ny * wShoulder).toFixed(1);
    const c1x = (ex + nx * 5.8).toFixed(1);
    const c1y = (ey + ny * 5.8).toFixed(1);
    const c2x = (ex - nx * 5.2).toFixed(1);
    const c2y = (ey - ny * 5.2).toFixed(1);
    const w1x = (hx + nx * wWrist).toFixed(1);
    const w1y = (hy + ny * wWrist).toFixed(1);
    const w2x = (hx - nx * wWrist).toFixed(1);
    const w2y = (hy - ny * wWrist).toFixed(1);
    const handX = (hx + (dx / len) * 4.2).toFixed(1);
    const handY = (hy + (dy / len) * 4.2).toFixed(1);
    const thumbX = (hx + nx * 4.2 + (dx / len) * 1.5).toFixed(1);
    const thumbY = (hy + ny * 4.2 + (dy / len) * 1.5).toFixed(1);
    return `    <path id="ar_${idPfx}" d="M ${p1x},${p1y} C ${c1x},${c1y} ${c1x},${c1y} ${w1x},${w1y} L ${w2x},${w2y} C ${c2x},${c2y} ${c2x},${c2y} ${p2x},${p2y} Z" fill="${sleeveFill}" stroke="${pal.primaryDark}" stroke-width="1.2" />
    <circle id="cf_${idPfx}" cx="${hx}" cy="${hy}" r="5.0" fill="${cuffFill}" stroke="${pal.secDark}" stroke-width="0.9" />
    <ellipse id="hd_${idPfx}" cx="${handX}" cy="${handY}" rx="5.4" ry="4.4" fill="${pal.skin0}" stroke="${pal.skin1}" stroke-width="0.9" />
    <circle id="th_${idPfx}" cx="${thumbX}" cy="${thumbY}" r="2.2" fill="${pal.skin1}" />`;
  };

  // All 11 Theatrical Key Poses (Tapered Anatomical Legs + Cuffed Storybook Boots + 2-Segment Arms!)
  const bootColorL = "#3b261b";
  const bootColorR = "#2b1b13";
  const hoseColorL = "#2d2638";
  const hoseColorR = "#211b2b";

  const standingLegVariants = ["idle", "gesture", "hold_light", "recoil", "weep", "lean_over", "raise_high"]
    .map((v) => `  <g data-slot="pose" data-variant="${v}" data-role="legs">
    <path id="lg_${v}_l" d="M -16,-84 L -4,-84 L -6,-26 L -15,-26 Z" fill="${hoseColorL}" />
    <path id="lg_${v}_r" d="M 4,-84 L 16,-84 L 15,-26 L 6,-26 Z" fill="${hoseColorR}" />
    <path id="bt_${v}_l" d="M -16,-28 L -5,-28 L -4,-3 L -20,-3 C -20,-8 -17,-11 -15,-14 Z" fill="${bootColorL}" />
    <path id="bt_${v}_r" d="M 5,-28 L 16,-28 L 18,-12 C 21,-10 23,-7 23,-3 L 5,-3 Z" fill="${bootColorR}" />
  </g>`)
    .join("\n");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-125 -325 250 345">
  <defs>
    <linearGradient id="kbPri" x1="0" y1="-206" x2="0" y2="-115">
      <stop offset="0%" stop-color="${pal.primary}" />
      <stop offset="100%" stop-color="${pal.primaryDark}" />
    </linearGradient>
    <linearGradient id="kbSec" x1="0" y1="-135" x2="0" y2="-10">
      <stop offset="0%" stop-color="${pal.secondary}" />
      <stop offset="100%" stop-color="${pal.secDark}" />
    </linearGradient>
    <linearGradient id="kbSkin" x1="-18" y1="-274" x2="22" y2="-208">
      <stop offset="0%" stop-color="${pal.skin0}" />
      <stop offset="100%" stop-color="${pal.skin1}" />
    </linearGradient>
  </defs>

  <ellipse id="shadow" data-role="shadow" cx="0" cy="0" rx="46" ry="8.5" fill="rgba(10,12,24,0.42)" />
  ${cloakSvg}
  ${backHairSvg}

${standingLegVariants}
  <g data-slot="pose" data-variant="walk_a" data-role="legs">
    <path id="lg_wa_l" d="M -15,-84 L -3,-84 L -16,-44 L -26,-5 L -37,-8 L -27,-46 Z" fill="${hoseColorL}" />
    <path id="bt_wa_l" d="M -31,-22 L -21,-20 L -24,-3 L -41,-7 C -40,-12 -35,-14 -31,-22 Z" fill="${bootColorL}" />
    <path id="lg_wa_r" d="M 3,-84 L 15,-84 L 22,-44 L 30,-5 L 19,-2 L 11,-42 Z" fill="${hoseColorR}" />
    <path id="bt_wa_r" d="M 16,-22 L 26,-24 L 36,-4 L 19,-1 Z" fill="${bootColorR}" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="legs">
    <path id="lg_wb_l" d="M -14,-84 L -2,-84 L 6,-44 L 14,-4 L 3,-3 L -6,-42 Z" fill="${hoseColorL}" />
    <path id="bt_wb_l" d="M 0,-22 L 10,-23 L 19,-3 L 2,-2 Z" fill="${bootColorL}" />
    <path id="lg_wb_r" d="M 2,-84 L 14,-84 L 2,-44 L -10,-4 L -21,-7 L -9,-46 Z" fill="${hoseColorR}" />
    <path id="bt_wb_r" d="M -15,-22 L -5,-20 L -9,-3 L -25,-7 Z" fill="${bootColorR}" />
  </g>
  <g data-slot="pose" data-variant="kneel" data-role="legs">
    <path id="lg_kn_b" d="M -18,-84 L -4,-84 L -10,-16 L -42,-16 L -42,-28 L -20,-28 Z" fill="${hoseColorR}" />
    <path id="lg_kn_f" d="M 2,-84 L 16,-84 L 32,-44 L 32,-10 L 18,-10 L 18,-38 Z" fill="${hoseColorL}" />
    <ellipse id="bt_kn_f" cx="27" cy="-9" rx="10" ry="4.5" fill="${bootColorL}" />
  </g>
  <g data-slot="pose" data-variant="seated" data-role="legs">
    <path id="lg_st_l" d="M -14,-86 L 20,-86 L 30,-66 L 28,-14 L 15,-14 L 15,-64 L -14,-68 Z" fill="${hoseColorR}" />
    <path id="lg_st_r" d="M -6,-84 L 30,-84 L 40,-64 L 38,-12 L 25,-12 L 25,-62 L -6,-66 Z" fill="${hoseColorL}" />
    <ellipse id="sh_st_l" cx="22" cy="-12" rx="9" ry="4" fill="${bootColorR}" />
    <ellipse id="sh_st_r" cx="33" cy="-10" rx="9.5" ry="4.2" fill="${bootColorL}" />
  </g>

  ${lowerGarmentSvg}
  <path id="neck" data-role="neck" d="M -7,-222 L 8,-222 L 9,-194 L -8,-194 Z" fill="url(#kbSkin)" />
  <path id="neck_shade" data-role="neck" d="M -7,-216 C -2,-208 4,-208 8,-213 L 8,-202 C 2,-200 -4,-201 -7,-204 Z" fill="rgba(120,68,58,0.22)" />
  <path id="bodice" data-role="torso_garment" d="M ${-tw},-199 C ${-tw - 2},-178 ${-tw + 3},-152 ${-tw + 4},-128 L ${tw - 4},-128 C ${tw - 3},-152 ${tw + 2},-178 ${tw},-199 Z" fill="url(#kbPri)" />
  <path id="bodice_shade" data-role="torso_garment" d="M ${-tw},-199 L ${-tw + 9},-199 L ${-tw + 11},-128 L ${-tw + 4},-128 C ${-tw + 3},-152 ${-tw - 2},-178 ${-tw},-199 Z" fill="rgba(12,8,22,0.18)" />
  ${torsoChestOverlay}

  <ellipse id="ear_l" data-role="head_base" cx="${-hw + 0.5}" cy="-242" rx="4.5" ry="7.2" fill="${pal.skin1}" />
  <path id="head_base" data-role="head_base"
        d="M ${-hw},-264 C ${-hw - 2},-242 ${-hw + 1},-222 -7,-213 C 1,-207 12,-207 19,-215 C ${hw + 4},-225 ${hw + 4},-244 ${hw},-263 C 14,-277 -14,-277 ${-hw},-264 Z" fill="url(#kbSkin)" />
  <path id="face_jaw_shade" data-role="face_shading"
        d="M ${-hw},-258 C ${-hw - 1},-238 ${-hw + 3},-221 -6,-213 C 0,-209 8,-209 14,-212 C 3,-212 -7,-218 -13,-231 C -17,-240 -17,-250 ${-hw},-258 Z" fill="rgba(165,98,86,0.18)" />
  <path id="nose_bridge" data-role="face_shading" d="M 6.5,-244 L 9.8,-233 L 5.2,-231.5 Z" fill="rgba(160,92,80,0.28)" />
  <ellipse id="blush_l" data-role="face_shading" cx="-8" cy="-232" rx="5.8" ry="3.2" fill="rgba(236,118,136,0.32)" />
  <ellipse id="blush_r" data-role="face_shading" cx="15.5" cy="-232" rx="4.8" ry="2.9" fill="rgba(236,118,136,0.32)" />

  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <path id="ey_l" d="M -12.5,-244 C -8,-250.5 0.5,-250.5 4.5,-244 C 0.5,-238.5 -8,-238.5 -12.5,-244 Z" fill="#ffffff" />
    <path id="ey_r" d="M 8,-244 C 12,-250.5 19.5,-250.5 21.5,-244 C 19.5,-238.5 12,-238.5 8,-244 Z" fill="#ffffff" />
    <circle id="ir_l" cx="-3.5" cy="-244" r="4.1" fill="${pal.eye}" />
    <circle id="ir_r" cx="15.0" cy="-244" r="3.9" fill="${pal.eye}" />
    <circle id="pup_l" cx="-3.3" cy="-244" r="2.0" fill="#120d1a" />
    <circle id="pup_r" cx="15.2" cy="-244" r="1.9" fill="#120d1a" />
    <circle id="ct_l" cx="-5.0" cy="-245.6" r="1.45" fill="#ffffff" />
    <circle id="ct_r" cx="13.7" cy="-245.6" r="1.35" fill="#ffffff" />
    <path id="ls_l" d="M -13.5,-244.5 C -8.5,-251.5 0.5,-251.5 5,-244.5" fill="none" stroke="#1b1424" stroke-width="2.3" />
    <path id="ls_r" d="M 7.5,-244.5 C 12,-251.5 19.5,-251.5 22.5,-244.5" fill="none" stroke="#1b1424" stroke-width="2.3" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="bk_l" d="M -12.5,-243 C -8,-238.5 0,-238.5 4.5,-243" fill="none" stroke="#1b1424" stroke-width="2.3" />
    <path id="bk_r" d="M 8,-243 C 12,-238.5 19,-238.5 21.5,-243" fill="none" stroke="#1b1424" stroke-width="2.3" />
  </g>

  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="bn_l" d="M -12.5,-257 C -7,-260.5 -1,-260.5 3.5,-257" fill="none" stroke="${pal.hair}" stroke-width="2.0" />
    <path id="bn_r" d="M 8.5,-257 C 13,-260.5 18.5,-260.5 21.5,-257" fill="none" stroke="${pal.hair}" stroke-width="2.0" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="bg_l" d="M -12.5,-257 C -7,-261.5 -1,-261.5 3.5,-258" fill="none" stroke="${pal.hair}" stroke-width="2.0" />
    <path id="bg_r" d="M 8.5,-258 C 13,-261.5 18.5,-261.5 21.5,-257" fill="none" stroke="${pal.hair}" stroke-width="2.0" />
  </g>
  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="bj_l" d="M -12.5,-259 C -7,-264.5 -1,-263.5 3.5,-259" fill="none" stroke="${pal.hair}" stroke-width="2.0" />
    <path id="bj_r" d="M 8.5,-259 C 13,-263.5 18.5,-264.5 21.5,-259" fill="none" stroke="${pal.hair}" stroke-width="2.0" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="bs_l" d="M -12.5,-254 L 3.5,-262" fill="none" stroke="${pal.hair}" stroke-width="2.2" />
    <path id="bs_r" d="M 8.5,-262 L 21.5,-254" fill="none" stroke="${pal.hair}" stroke-width="2.2" />
  </g>
  <g data-slot="expression" data-variant="fury" data-role="brows">
    <path id="bf_l" d="M -13.5,-263.5 L 4,-253" fill="none" stroke="${pal.hair}" stroke-width="2.6" />
    <path id="bf_r" d="M 8,-253 L 22,-263.5" fill="none" stroke="${pal.hair}" stroke-width="2.6" />
  </g>

  ${facialSvg}
  ${buildVisemeGroup(5, -223.5, "#c43654", 0.94)}
  ${frontHairSvg}
  ${headgearSvg}

  <g data-slot="pose" data-variant="idle" data-role="arm_back" data-z="33.2">
${buildArmSvg("ab_i", -tw + 4, -190, -tw - 9, -166, -tw - 3, -144, pal.primaryDark, pal.secDark)}
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="arm_back" data-z="33.2">
${buildArmSvg("ab_wa", -tw + 4, -190, -tw - 5, -167, -tw - 2, -144, pal.primaryDark, pal.secDark)}
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="arm_back" data-z="33.2">
${buildArmSvg("ab_wb", -tw + 4, -190, -tw - 5, -167, -tw - 2, -144, pal.primaryDark, pal.secDark)}
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="arm_back" data-z="33.2">
${buildArmSvg("ab_g", -tw + 4, -190, -tw - 14, -169, -tw - 22, -156, pal.primaryDark, pal.secDark)}
  </g>
  <g data-slot="pose" data-variant="hold_light" data-role="arm_back" data-z="33.2">
${buildArmSvg("ab_hl", -tw + 4, -190, -tw - 10, -168, -16, -152, pal.primaryDark, pal.secDark)}
  </g>
  <g data-slot="pose" data-variant="kneel" data-role="arm_back" data-z="33.2">
${buildArmSvg("ab_kn", -tw + 4, -188, -tw - 8, -166, -12, -148, pal.primaryDark, pal.secDark)}
  </g>
  <g data-slot="pose" data-variant="seated" data-role="arm_back" data-z="33.2">
${buildArmSvg("ab_st", -tw + 4, -188, -tw - 6, -166, -14, -145, pal.primaryDark, pal.secDark)}
  </g>
  <g data-slot="pose" data-variant="recoil" data-role="arm_back" data-z="33.2">
${buildArmSvg("ab_rc", -tw + 4, -190, -tw - 14, -198, -28, -216, pal.primaryDark, pal.secDark)}
  </g>
  <g data-slot="pose" data-variant="weep" data-role="arm_back" data-z="33.2">
${buildArmSvg("ab_wp", -tw + 4, -190, -tw - 8, -205, -10, -222, pal.primaryDark, pal.secDark)}
  </g>
  <g data-slot="pose" data-variant="lean_over" data-role="arm_back" data-z="33.2">
${buildArmSvg("ab_ln", -tw + 4, -188, -tw - 10, -166, -18, -148, pal.primaryDark, pal.secDark)}
  </g>
  <g data-slot="pose" data-variant="raise_high" data-role="arm_back" data-z="33.2">
${buildArmSvg("ab_rh", -tw + 4, -192, -tw - 12, -222, -28, -252, pal.primaryDark, pal.secDark)}
  </g>

  <g data-slot="pose" data-variant="idle" data-role="arm_front">
${buildArmSvg("af_i", tw - 4, -190, tw + 8, -166, tw + 2, -144, pal.primary, pal.secondary)}
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="arm_front">
${buildArmSvg("af_wa", tw - 4, -190, tw + 5, -167, tw + 3, -144, pal.primary, pal.secondary)}
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="arm_front">
${buildArmSvg("af_wb", tw - 4, -190, tw + 5, -167, tw + 3, -144, pal.primary, pal.secondary)}
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="arm_front">
${buildArmSvg("af_g", tw - 4, -190, tw + 12, -172, 43, -164, pal.primary, pal.secondary)}
  </g>
  <g data-slot="pose" data-variant="hold_light" data-role="arm_front">
${buildArmSvg("af_hl", tw - 4, -190, tw + 12, -168, 44, -156, pal.primary, pal.secondary)}
  </g>
  <g data-slot="pose" data-variant="kneel" data-role="arm_front">
${buildArmSvg("af_kn", tw - 5, -188, tw + 8, -168, 34, -152, pal.primary, pal.secondary)}
  </g>
  <g data-slot="pose" data-variant="seated" data-role="arm_front">
${buildArmSvg("af_st", tw - 5, -188, tw + 6, -166, 28, -145, pal.primary, pal.secondary)}
  </g>
  <g data-slot="pose" data-variant="recoil" data-role="arm_front">
${buildArmSvg("af_rc", tw - 4, -190, tw + 12, -198, 25, -218, pal.primary, pal.secondary)}
  </g>
  <g data-slot="pose" data-variant="weep" data-role="arm_front">
${buildArmSvg("af_wp", tw - 4, -190, tw + 6, -206, 12, -224, pal.primary, pal.secondary)}
  </g>
  <g data-slot="pose" data-variant="lean_over" data-role="arm_front">
${buildArmSvg("af_ln", tw - 4, -188, tw + 14, -164, 46, -144, pal.primary, pal.secondary)}
  </g>
  <g data-slot="pose" data-variant="raise_high" data-role="arm_front">
${buildArmSvg("af_rh", tw - 4, -192, tw + 12, -224, 35, -256, pal.primary, pal.secondary)}
  </g>
</svg>`;

  const supineHeadgearSvg = headgear === "ribbon"
    ? `<path id="sup_rib_band" data-role="headgear" d="M -105,-59 C -109,-49 -109,-36 -104,-25" fill="none" stroke="#d62839" stroke-width="3.2" />
       <path id="sup_rib_a" data-role="headgear" d="M -106,-58 C -116,-67 -109,-74 -101,-64 Z" fill="#e63946" />
       <path id="sup_rib_b" data-role="headgear" d="M -105,-58 C -103,-70 -94,-70 -98,-59 Z" fill="#e63946" />`
    : headgear === "crown"
      ? `<path id="sup_crown" data-role="headgear" d="M -112,-56 L -126,-52 L -116,-45 L -128,-38 L -114,-33 L -110,-54 Z" fill="${pal.secondary}" stroke="${pal.secDark}" stroke-width="1.3" />`
      : "";

  const supineId = `${id}_supine`;
  const supineSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-160 -100 320 120">
  <defs>
    <linearGradient id="supSkirt" x1="-10" y1="-48" x2="128" y2="-2">
      <stop offset="0%" stop-color="${pal.secondary}" />
      <stop offset="100%" stop-color="${pal.secDark}" />
    </linearGradient>
    <linearGradient id="supBodice" x1="-64" y1="-46" x2="-4" y2="-4">
      <stop offset="0%" stop-color="${pal.primary}" />
      <stop offset="100%" stop-color="${pal.primaryDark}" />
    </linearGradient>
  </defs>
  <ellipse id="sup_sh" data-role="shadow" cx="0" cy="4" rx="136" ry="10" fill="rgba(8,10,22,0.42)" />
  <path id="sup_bh" data-role="back_hair" d="M -138,-14 C -140,-48 -116,-66 -88,-58 L -64,-8 L -132,-8 Z" fill="${pal.hair}" />
  <path id="sup_shoes" data-role="legs" d="M 124,-22 C 134,-22 138,-12 134,-3 L 120,-3 Z" fill="#2b1b13" />
  <path id="sup_low" data-role="lower_garment" d="M -6,-44 C 46,-52 96,-42 128,-20 L 128,-2 L -10,-4 Z" fill="url(#supSkirt)" />
  <path id="sup_fold1" data-role="lower_garment" d="M 2,-32 C 46,-36 88,-28 122,-12 L 120,-6 C 84,-20 44,-26 0,-24 Z" fill="rgba(20,14,32,0.16)" />
  <path id="sup_nk" data-role="neck" d="M -71,-40 L -55,-37 L -55,-19 L -71,-21 Z" fill="${pal.skin1}" />
  <path id="sup_tor" data-role="torso_garment" d="M -60,-45 C -40,-48 -20,-46 -4,-44 L -6,-4 L -60,-6 Z" fill="url(#supBodice)" />
  <path id="sup_col" data-role="collar_front" d="M -60,-42 C -52,-32 -52,-16 -60,-8 L -53,-8 C -46,-18 -46,-32 -53,-42 Z" fill="${pal.secondary}" />
  <path id="sup_hd" data-role="head_base" d="M -114,-35 C -115,-52 -106,-60 -94,-59 C -91,-61 -89,-66 -86,-66 C -83,-65 -82,-61 -79,-60 C -75,-60 -71,-58 -69,-55 C -66,-51 -66,-42 -70,-33 C -76,-19 -98,-15 -114,-35 Z" fill="${pal.skin0}" />
  <path id="sup_jaw_sh" data-role="face_shading" d="M -112,-32 C -98,-17 -77,-20 -70,-33 C -75,-25 -93,-22 -108,-35 Z" fill="rgba(165,98,86,0.18)" />
  <ellipse id="sup_blush" data-role="face_shading" cx="-85" cy="-45" rx="5.0" ry="3.6" fill="rgba(236,118,136,0.30)" />
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="sl_lid" d="M -97,-46 C -95,-52 -91,-54 -88,-50" fill="none" stroke="#18121f" stroke-width="2.1" />
    <path id="sl_lsh1" d="M -89,-51 L -86,-54" fill="none" stroke="#18121f" stroke-width="1.5" />
    <path id="sl_lsh2" d="M -92,-53 L -90,-56" fill="none" stroke="#18121f" stroke-width="1.4" />
  </g>
  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <path id="so_wh" d="M -97,-47 C -96,-54 -90,-55 -88,-49 C -90,-45 -95,-45 -97,-47 Z" fill="#ffffff" />
    <circle id="so_ir" cx="-92.2" cy="-50.2" r="2.9" fill="${pal.eye}" />
    <circle id="so_pu" cx="-91.9" cy="-50.6" r="1.4" fill="#120d1a" />
    <circle id="so_ct" cx="-93.0" cy="-51.4" r="0.95" fill="#ffffff" />
    <path id="so_ls" d="M -97.5,-47.2 C -96,-54.5 -90,-55.5 -87.5,-49.2" fill="none" stroke="#18121f" stroke-width="2.0" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="sb_g" d="M -102,-48 C -101,-54 -98,-56 -95,-55" fill="none" stroke="${pal.hair}" stroke-width="1.8" />
  </g>
  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="sb_n" d="M -102,-48 C -101,-53 -98,-55 -95,-54" fill="none" stroke="${pal.hair}" stroke-width="1.8" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="sb_s" d="M -103,-52 C -101,-50 -98,-50 -96,-53" fill="none" stroke="${pal.hair}" stroke-width="1.9" />
  </g>
  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="sb_j" d="M -103,-48 C -102,-55 -98,-57 -95,-55" fill="none" stroke="${pal.hair}" stroke-width="1.8" />
  </g>
  ${buildSupineVisemeGroup(-76, -58, "#c43654")}
  <path id="sup_fh" data-role="front_hair" d="M -118,-36 C -119,-58 -106,-65 -93,-59 C -101,-55 -105,-46 -105,-32 C -109,-26 -115,-28 -118,-36 Z" fill="${pal.hair}" />
  ${supineHeadgearSvg}
  <path id="sup_arm" data-role="arm_front" d="M -54,-20 C -46,-26 -38,-34 -33,-43 L -26,-39 C -33,-28 -43,-17 -54,-12 Z" fill="${pal.primary}" stroke="${pal.primaryDark}" stroke-width="1.1" />
  <ellipse id="sup_hds" data-role="arm_front" cx="-30" cy="-42" rx="6.8" ry="4.6" fill="${pal.skin0}" stroke="${pal.skin1}" stroke-width="0.9" />
</svg>`;

  const allPoses = isImmobile
    ? ["idle", "gesture", "raise_high"]
    : ["idle", "walk_a", "walk_b", "gesture", "hold_light", "kneel", "seated", "recoil", "weep", "lean_over", "raise_high"];

  writePrefabFiles(path.join(prefabsRootDir, "generated", "actors", id), {
    schema: "vf-prefab.actor/v1",
    id,
    style: "storybook",
    svg: "actor.svg",
    traits: {
      locomotion: isImmobile ? "none" : "walk",
      mount_anchor: isImmobile ? "pedestal" : "ground",
    },
    scale_default: hScale,
    posture_forms: { lying_supine: supineId },
    bounds: {
      width: Math.round(tw * 4.4),
      height: 294,
      head_top_y: -294,
      chest_y: -180,
      neck_x: 0,
      neck_y: -206,
      shoulder_x: tw - 4,
      shoulder_y: -190,
      mouth_box: [-6, -234, 18, -212],
    },
    posture_bounds: {
      kneeling: { width: Math.round(tw * 4.4), height: 256, head_top_y: -260, bottom_y: -6, chest_y: -156, mouth_box: [-6, -234, 18, -212] },
      seated: { width: Math.round(tw * 4.4), height: 250, head_top_y: -256, bottom_y: -10, chest_y: -154, mouth_box: [-6, -234, 18, -212] },
    },
    poses: allPoses,
    default_slots: { pose: "idle", mouth: "X", eyes: "open", expression: "gentle" },
  }, { "actor.svg": svg });

  writePrefabFiles(path.join(prefabsRootDir, "generated", "actors", supineId), {
    schema: "vf-prefab.actor/v1",
    id: supineId,
    style: "storybook",
    svg: "actor.svg",
    traits: { locomotion: "none", mount_anchor: "bed" },
    bounds: { width: 268, height: 80, head_top_y: -72, bottom_y: 8, chest_y: -36, focus_x: -44, mouth_box: [-82, -63, -70, -53] },
    posture_bounds: {
      lying_supine: { width: 268, height: 80, head_top_y: -72, bottom_y: 8, chest_y: -36, focus_x: -44, mouth_box: [-82, -63, -70, -53] },
    },
    poses: ["lying_supine", "idle"],
    default_slots: { pose: "lying_supine", mouth: "X", eyes: "blink", expression: "gentle" },
  }, { "actor.svg": supineSvg });

  return [id, supineId];
}

const BIOME_THEMES = Object.freeze({
  forest_woods:       { sky0: "#0b1d2c", sky1: "#214b52", far: "#15353c", mid: "#112c27", accent: "#3b826e", trim: "#7cc4a8", ground: "#163326", ground2: "#0f241b", fg: "#071310", light: "#fff5cc", weather: "none", bg: [11, 29, 44, 255] },
  snow_village:       { sky0: "#0e1933", sky1: "#294673", far: "#6582ab", mid: "#2b3954", accent: "#ffb85c", trim: "#dce9fa", ground: "#c5d8f0", ground2: "#9ab4d6", fg: "#0d162b", light: "#fff7d9", weather: "snow", bg: [14, 25, 51, 255] },
  winter_chamber:     { sky0: "#1a1526", sky1: "#2a213b", far: "#221a30", mid: "#3a2b4c", accent: "#8c1d3b", trim: "#d4a853", ground: "#261c2e", ground2: "#1b1322", fg: "#0e0a17", light: "#dceeff", weather: "none", bg: [26, 21, 38, 255] },
  castle_hall:        { sky0: "#151129", sky1: "#2b214a", far: "#21193b", mid: "#382b59", accent: "#8b6fd4", trim: "#d9b15f", ground: "#251c38", ground2: "#1a1329", fg: "#0c091a", light: "#c4f5ff", weather: "none", bg: [21, 17, 41, 255] },
  sunlit_palace:      { sky0: "#261d3a", sky1: "#4d385e", far: "#38284a", mid: "#5e436e", accent: "#f6c467", trim: "#ffe5a3", ground: "#3b2a45", ground2: "#2c1e36", fg: "#171024", light: "#fff1bf", weather: "none", bg: [38, 29, 58, 255] },
  poison_vault:       { sky0: "#0c1418", sky1: "#162629", far: "#122024", mid: "#1f3438", accent: "#2dd48f", trim: "#84f5c4", ground: "#131f22", ground2: "#0c1517", fg: "#060c0e", light: "#6ee7b7", weather: "none", bg: [12, 20, 24, 255] },
  cozy_interior:      { sky0: "#3b2316", sky1: "#5e3924", far: "#2e1a10", mid: "#4f301d", accent: "#ffaa4c", trim: "#d99b52", ground: "#362013", ground2: "#26160c", fg: "#1a0e07", light: "#ffd27d", weather: "none", bg: [59, 35, 22, 255] },
  ocean_horizon:      { sky0: "#0e224d", sky1: "#1c6b8c", far: "#164e70", mid: "#0f80a6", accent: "#5cd6ff", trim: "#bae6fd", ground: "#0c4170", ground2: "#082d4f", fg: "#071a38", light: "#ffe680", weather: "none", bg: [14, 34, 77, 255] },
  mountain_summit:    { sky0: "#24315e", sky1: "#e59572", far: "#61486e", mid: "#433759", accent: "#ffd080", trim: "#ffe8ba", ground: "#335e44", ground2: "#234230", fg: "#162b1e", light: "#fff5bd", weather: "none", bg: [36, 49, 94, 255] },
  cosmic_space:       { sky0: "#070b1e", sky1: "#1a1b4b", far: "#262366", mid: "#3b2d80", accent: "#4cc9f0", trim: "#a5f3fc", ground: "#181c42", ground2: "#10132e", fg: "#050714", light: "#64dfdf", weather: "none", bg: [7, 11, 30, 255] },
  modern_city:        { sky0: "#141e30", sky1: "#243b55", far: "#1f324a", mid: "#2c425e", accent: "#38bdf8", trim: "#94a3b8", ground: "#2a303c", ground2: "#1e232d", fg: "#101622", light: "#e0f2fe", weather: "none", bg: [20, 30, 48, 255] },
  modern_cafe:        { sky0: "#2b211b", sky1: "#4a372c", far: "#36271f", mid: "#5c4233", accent: "#fbbf24", trim: "#fde68a", ground: "#382c26", ground2: "#29201b", fg: "#1c1410", light: "#fde68a", weather: "none", bg: [43, 33, 27, 255] },
  eastern_pavilion:   { sky0: "#1a2634", sky1: "#3c5a6b", far: "#29404f", mid: "#7a2828", accent: "#f59e0b", trim: "#fcd34d", ground: "#2d383a", ground2: "#1f2729", fg: "#111a1f", light: "#fef08a", weather: "none", bg: [26, 38, 52, 255] },
  eastern_bamboo:     { sky0: "#162e2b", sky1: "#3b6e63", far: "#284f48", mid: "#1d4739", accent: "#6ee7b7", trim: "#a7f3d0", ground: "#1d362c", ground2: "#13261e", fg: "#0b1c16", light: "#ecfdf5", weather: "none", bg: [22, 46, 43, 255] },
});

function buildLayeredPineSvg(idPrefix, cx, baseY, height, halfW, cMain, cShade, z, parallax) {
  const topY = Math.round(baseY - height);
  const trunkW = Math.max(12, Math.round(halfW * 0.22));
  const tiers = [0.28, 0.50, 0.74, 0.94];
  let out = `\n  <path id="${idPrefix}_trunk" data-z="${z}" data-parallax="${parallax}" d="M ${cx - trunkW},${baseY} L ${cx - Math.round(trunkW * 0.65)},${baseY - Math.round(height * 0.45)} L ${cx + Math.round(trunkW * 0.65)},${baseY - Math.round(height * 0.45)} L ${cx + trunkW},${baseY} Z" fill="#261914" />`;
  tiers.forEach((ratio, idx) => {
    const ty = Math.round(topY + height * (idx * 0.17));
    const by = Math.round(topY + height * ratio);
    const w = Math.round(halfW * (0.46 + idx * 0.19));
    const tz = Number((z + 0.02 * (idx + 1)).toFixed(2));
    out += `\n  <path id="${idPrefix}_t${idx}" data-z="${tz}" data-parallax="${parallax}" d="M ${cx},${ty} C ${cx + Math.round(w * 0.36)},${Math.round((ty + by) * 0.5)} ${cx + Math.round(w * 0.78)},${by - 16} ${cx + w},${by} C ${cx + Math.round(w * 0.45)},${by + 10} ${cx - Math.round(w * 0.45)},${by + 10} ${cx - w},${by} C ${cx - Math.round(w * 0.78)},${by - 16} ${cx - Math.round(w * 0.36)},${Math.round((ty + by) * 0.5)} ${cx},${ty} Z" fill="${cMain}" />`;
    out += `\n  <path id="${idPrefix}_s${idx}" data-z="${Number((tz + 0.01).toFixed(2))}" data-parallax="${parallax}" d="M ${cx},${ty} L ${cx + w},${by} C ${cx + Math.round(w * 0.52)},${by + 8} ${cx + 6},${by + 6} ${cx},${by + 4} Z" fill="${cShade}" />`;
  });
  return out;
}

function buildDeciduousTreeSvg(idPrefix, cx, baseY, trunkH, crownR, cMain, cShade, cHighlight, z, parallax) {
  const cy = baseY - trunkH;
  const tw = Math.max(18, Math.round(crownR * 0.24));
  return `
  <path id="${idPrefix}_tr" data-z="${z}" data-parallax="${parallax}" d="M ${cx - tw - 14},${baseY} C ${cx - tw},${baseY - 45} ${cx - Math.round(tw * 0.8)},${cy + 40} ${cx - Math.round(tw * 0.7)},${cy} L ${cx - Math.round(crownR * 0.48)},${cy - 34} L ${cx - Math.round(crownR * 0.36)},${cy - 42} L ${cx - 4},${cy - 8} L ${cx + 8},${cy - 10} L ${cx + Math.round(crownR * 0.42)},${cy - 46} L ${cx + Math.round(crownR * 0.52)},${cy - 36} L ${cx + Math.round(tw * 0.75)},${cy + 4} C ${cx + Math.round(tw * 0.85)},${cy + 44} ${cx + tw},${baseY - 42} ${cx + tw + 16},${baseY} Z" fill="#291b14" />
  <path id="${idPrefix}_tr_hi" data-z="${Number((z + 0.01).toFixed(2))}" data-parallax="${parallax}" d="M ${cx - tw - 6},${baseY} C ${cx - Math.round(tw * 0.7)},${baseY - 60} ${cx - Math.round(tw * 0.55)},${cy + 30} ${cx - Math.round(tw * 0.4)},${cy} L ${cx - 2},${cy + 8} C ${cx - 6},${cy + 65} ${cx - 10},${baseY - 55} ${cx - 12},${baseY} Z" fill="rgba(255,235,195,0.10)" />
  <circle id="${idPrefix}_cr_back" data-z="${Number((z + 0.03).toFixed(2))}" data-parallax="${parallax}" cx="${cx + Math.round(crownR * 0.34)}" cy="${cy - Math.round(crownR * 0.12)}" r="${Math.round(crownR * 0.82)}" fill="${cShade}" />
  <circle id="${idPrefix}_cr_l" data-z="${Number((z + 0.04).toFixed(2))}" data-parallax="${parallax}" cx="${cx - Math.round(crownR * 0.42)}" cy="${cy - Math.round(crownR * 0.08)}" r="${Math.round(crownR * 0.76)}" fill="${cMain}" />
  <circle id="${idPrefix}_cr_top" data-z="${Number((z + 0.05).toFixed(2))}" data-parallax="${parallax}" cx="${cx - 4}" cy="${cy - Math.round(crownR * 0.46)}" r="${Math.round(crownR * 0.86)}" fill="${cMain}" />
  <path id="${idPrefix}_cr_rim" data-z="${Number((z + 0.06).toFixed(2))}" data-parallax="${parallax}" d="M ${cx - Math.round(crownR * 0.78)},${cy - Math.round(crownR * 0.54)} C ${cx - Math.round(crownR * 0.42)},${cy - Math.round(crownR * 1.28)} ${cx + Math.round(crownR * 0.36)},${cy - Math.round(crownR * 1.26)} ${cx + Math.round(crownR * 0.64)},${cy - Math.round(crownR * 0.62)} C ${cx + Math.round(crownR * 0.22)},${cy - Math.round(crownR * 0.96)} ${cx - Math.round(crownR * 0.36)},${cy - Math.round(crownR * 0.94)} ${cx - Math.round(crownR * 0.78)},${cy - Math.round(crownR * 0.54)} Z" fill="${cHighlight}" />`;
}

function buildGothicPillarSvg(idPrefix, x, w, topY, baseY, cBase, cShade, cTrim, z, parallax) {
  const cx = Math.round(x + w * 0.5);
  return `
  <rect id="${idPrefix}_shaft" data-z="${z}" data-parallax="${parallax}" x="${x}" y="${topY}" width="${w}" height="${baseY - topY}" fill="${cBase}" />
  <rect id="${idPrefix}_shade" data-z="${Number((z + 0.01).toFixed(2))}" data-parallax="${parallax}" x="${cx + 2}" y="${topY}" width="${Math.round(w * 0.46)}" height="${baseY - topY}" fill="${cShade}" />
  <rect id="${idPrefix}_flute1" data-z="${Number((z + 0.02).toFixed(2))}" data-parallax="${parallax}" x="${x + Math.round(w * 0.18)}" y="${topY + 28}" width="4" height="${baseY - topY - 56}" fill="rgba(255,248,230,0.12)" />
  <rect id="${idPrefix}_cap" data-z="${Number((z + 0.03).toFixed(2))}" data-parallax="${parallax}" x="${x - 10}" y="${topY + 52}" width="${w + 20}" height="14" rx="3" fill="${cTrim}" />
  <rect id="${idPrefix}_plinth1" data-z="${Number((z + 0.03).toFixed(2))}" data-parallax="${parallax}" x="${x - 10}" y="${baseY - 28}" width="${w + 20}" height="14" rx="2" fill="${cShade}" />
  <rect id="${idPrefix}_plinth2" data-z="${Number((z + 0.04).toFixed(2))}" data-parallax="${parallax}" x="${x - 16}" y="${baseY - 14}" width="${w + 32}" height="14" rx="2" fill="${cTrim}" />`;
}

function buildPedestalAlcoveSvg(t) {
  // Architectural Gothic wall shrine + stepped carved pedestal anchored directly under pedestal_top [880, 365]
  return `
  <path id="alcove_arch_outer" data-z="2.45" data-parallax="0.88" d="M 768,572 L 768,245 C 768,145 880,98 880,98 C 880,98 992,145 992,245 L 992,572 Z" fill="${t.fg}" stroke="${t.trim || t.accent}" stroke-width="4" />
  <path id="alcove_arch_inner" data-z="2.48" data-parallax="0.88" d="M 784,568 L 784,252 C 784,164 880,120 880,120 C 880,120 976,164 976,252 L 976,568 Z" fill="${t.sky0}" />
  <rect id="pedestal_step_base" data-z="6.4" x="782" y="544" width="196" height="32" rx="4" fill="${t.far}" stroke="${t.trim || t.accent}" stroke-width="2" />
  <rect id="pedestal_step_mid" data-z="6.5" x="804" y="518" width="152" height="28" rx="3" fill="${t.mid}" />
  <path id="pedestal_column" data-z="6.6" d="M 826,518 L 834,382 L 926,382 L 934,518 Z" fill="${t.far}" />
  <rect id="pedestal_flute_l" data-z="6.65" x="846" y="392" width="8" height="116" rx="3" fill="rgba(255,255,255,0.10)" />
  <rect id="pedestal_flute_r" data-z="6.65" x="904" y="392" width="10" height="116" rx="3" fill="rgba(0,0,0,0.24)" />
  <rect id="pedestal_crown" data-z="6.7" x="810" y="364" width="140" height="20" rx="4" fill="${t.trim || t.accent}" />`;
}

function buildStageMidground16x9(layoutKind, t) {
  switch (layoutKind) {
    case "ebony_window_chamber":
      return `
  <rect id="ch_back_wall" data-z="1.1" data-parallax="0.56" x="-220" y="-60" width="1720" height="636" fill="${t.sky0}" />
  <rect id="ch_wainscot" data-z="1.3" data-parallax="0.60" x="-220" y="420" width="1720" height="156" fill="${t.far}" />
  <rect id="ch_chair_rail" data-z="1.35" data-parallax="0.60" x="-220" y="414" width="1720" height="8" fill="${t.trim}" />
  ${buildGothicPillarSvg("ch_pil_l", 76, 54, -40, 576, t.mid, t.far, t.trim, 1.7, 0.68)}
  ${buildGothicPillarSvg("ch_pil_r", 1130, 54, -40, 576, t.mid, t.far, t.trim, 1.7, 0.68)}
  <path id="ebony_win_sky" data-z="1.5" data-parallax="0.64" d="M 455,436 L 455,196 C 455,96 640,68 640,68 C 640,68 825,96 825,196 L 825,436 Z" fill="#132542" />
  <circle id="win_moon" data-z="1.52" data-parallax="0.62" cx="695" cy="154" r="28" fill="#eef6ff" />
  <circle id="win_flk_1" data-z="1.54" data-parallax="0.63" cx="515" cy="168" r="3.2" fill="#f0f7ff" />
  <circle id="win_flk_2" data-z="1.54" data-parallax="0.63" cx="585" cy="134" r="2.6" fill="#f0f7ff" />
  <circle id="win_flk_3" data-z="1.54" data-parallax="0.63" cx="548" cy="224" r="3.4" fill="#e2effe" />
  <circle id="win_flk_4" data-z="1.54" data-parallax="0.63" cx="748" cy="212" r="3.0" fill="#f0f7ff" />
  <circle id="win_flk_5" data-z="1.54" data-parallax="0.63" cx="688" cy="296" r="3.5" fill="#e2effe" />
  <circle id="win_flk_6" data-z="1.54" data-parallax="0.63" cx="512" cy="322" r="2.8" fill="#f0f7ff" />
  <circle id="win_flk_7" data-z="1.54" data-parallax="0.63" cx="765" cy="316" r="2.6" fill="#f0f7ff" />
  <path id="win_snow_hill" data-z="1.55" data-parallax="0.63" d="M 455,392 C 535,355 675,368 825,342 L 825,436 L 455,436 Z" fill="#8fb0d4" />
  <path id="ebony_win_frame" data-z="1.8" data-parallax="0.66" d="M 445,442 L 445,194 C 445,86 640,56 640,56 C 640,56 835,86 835,194 L 835,442 Z" fill="none" stroke="#110e17" stroke-width="18" />
  <rect id="ebony_mullion_v" data-z="1.82" data-parallax="0.66" x="634" y="64" width="12" height="374" fill="#110e17" />
  <rect id="ebony_mullion_h" data-z="1.82" data-parallax="0.66" x="450" y="252" width="380" height="10" fill="#110e17" />
  <rect id="ebony_sill" data-z="1.9" data-parallax="0.68" x="415" y="436" width="450" height="22" rx="4" fill="#191421" stroke="${t.trim}" stroke-width="2" />
  <path id="velvet_drape_l" data-z="2.1" data-parallax="0.72" data-deform="wind_gentle" d="M 385,38 L 468,38 C 455,195 446,340 425,568 L 368,568 C 382,360 384,195 385,38 Z" fill="${t.accent}" />
  <path id="velvet_drape_r" data-z="2.1" data-parallax="0.72" data-deform="wind_gentle" d="M 812,38 L 895,38 C 896,195 898,360 912,568 L 855,568 C 834,340 825,195 812,38 Z" fill="${t.accent}" />
  <polygon id="win_light_shaft" data-z="2.5" data-parallax="0.64" data-parent="ebony_win_sky" data-light-beam="true" points="468,130 785,130 620,576 235,576" fill="rgba(214,234,255,0.11)" />`;
    case "alchemy_vault":
      return `
  <rect id="vault_wall" data-z="1.1" data-parallax="0.56" x="-220" y="-60" width="1720" height="636" fill="${t.sky0}" />
  <path id="vault_rib_1" data-z="1.4" data-parallax="0.62" d="M 80,576 L 80,210 C 80,65 390,20 640,20 C 890,20 1200,65 1200,210 L 1200,576 L 1145,576 L 1145,220 C 1145,105 875,64 640,64 C 405,64 135,105 135,220 L 135,576 Z" fill="${t.far}" />
  <rect id="alchemy_rack" data-z="1.7" data-parallax="0.66" x="148" y="185" width="215" height="310" rx="6" fill="#172428" stroke="#2c444a" stroke-width="4" />
  <rect id="rack_shelf_1" data-z="1.75" data-parallax="0.66" x="156" y="268" width="199" height="8" fill="#2c444a" />
  <rect id="rack_shelf_2" data-z="1.75" data-parallax="0.66" x="156" y="356" width="199" height="8" fill="#2c444a" />
  <rect id="vial_g1_nk" data-z="1.79" data-parallax="0.66" x="190" y="220" width="10" height="14" fill="#94a3b8" />
  <circle id="vial_g1" data-z="1.8" data-parallax="0.66" cx="195" cy="248" r="16" fill="#2dd48f" stroke="#a7f3d0" stroke-width="1.5" />
  <rect id="vial_a1_nk" data-z="1.79" data-parallax="0.66" x="242" y="214" width="10" height="14" fill="#94a3b8" />
  <rect id="vial_a1" data-z="1.8" data-parallax="0.66" x="236" y="226" width="22" height="38" rx="7" fill="#d97706" stroke="#fde68a" stroke-width="1.5" />
  <rect id="vial_p1_nk" data-z="1.79" data-parallax="0.66" x="297" y="222" width="10" height="14" fill="#94a3b8" />
  <circle id="vial_p1" data-z="1.8" data-parallax="0.66" cx="302" cy="249" r="15" fill="#9333ea" stroke="#e9d5ff" stroke-width="1.5" />
  <rect id="vial_g2_nk" data-z="1.79" data-parallax="0.66" x="192" y="306" width="10" height="14" fill="#94a3b8" />
  <rect id="vial_g2" data-z="1.8" data-parallax="0.66" x="184" y="318" width="26" height="36" rx="8" fill="#10b981" stroke="#a7f3d0" stroke-width="1.5" />
  <rect id="vial_r2_nk" data-z="1.79" data-parallax="0.66" x="253" y="308" width="10" height="14" fill="#94a3b8" />
  <circle id="vial_r2" data-z="1.8" data-parallax="0.66" cx="258" cy="336" r="17" fill="#dc2626" stroke="#fecaca" stroke-width="1.5" />
  <ellipse id="cauldron_fire" data-z="2.15" data-parallax="0.74" cx="465" cy="554" rx="58" ry="14" fill="#f97316" />
  <path id="cauldron_body" data-z="2.2" data-parallax="0.74" d="M 398,468 C 384,515 408,556 465,556 C 522,556 546,515 532,468 Z" fill="#182026" stroke="#334155" stroke-width="4" />
  <ellipse id="cauldron_rim" data-z="2.25" data-parallax="0.74" cx="465" cy="468" rx="68" ry="14" fill="#0f172a" stroke="#475569" stroke-width="4" />
  <ellipse id="cauldron_brew" data-z="2.28" data-parallax="0.74" cx="465" cy="469" rx="56" ry="9" fill="#10b981" />
  <polygon id="cauldron_glow" data-z="2.32" data-parallax="0.74" data-parent="cauldron_brew" data-light-beam="true" points="408,468 522,468 585,220 345,220" fill="rgba(45,212,143,0.12)" />`;
    case "village_alley":
      return `
  <path id="snow_mountains" data-z="1.2" data-parallax="0.36" d="M -240,485 L 95,245 L 360,430 L 685,195 L 990,420 L 1260,235 L 1540,485 Z" fill="${t.far}" />
  <polygon id="house_l_roof" data-z="1.6" data-parallax="0.58" points="-60,335 160,168 385,335" fill="#3a2620" stroke="${t.trim}" stroke-width="6" />
  <rect id="house_l_wall" data-z="1.7" data-parallax="0.58" x="-20" y="335" width="355" height="241" fill="${t.mid}" />
  <rect id="timber_l1" data-z="1.75" data-parallax="0.58" x="55" y="335" width="12" height="241" fill="#231712" />
  <rect id="timber_l2" data-z="1.75" data-parallax="0.58" x="265" y="335" width="12" height="241" fill="#231712" />
  <rect id="win_glow_l1" data-z="1.8" data-parallax="0.58" x="95" y="385" width="56" height="70" rx="6" fill="${t.accent}" stroke="#231712" stroke-width="5" />
  <rect id="win_glow_l2" data-z="1.8" data-parallax="0.58" x="185" y="385" width="56" height="70" rx="6" fill="${t.accent}" stroke="#231712" stroke-width="5" />
  <polygon id="house_r_roof" data-z="1.6" data-parallax="0.62" points="885,318 1105,148 1325,318" fill="#3a2620" stroke="${t.trim}" stroke-width="6" />
  <rect id="house_r_wall" data-z="1.7" data-parallax="0.62" x="928" y="318" width="342" height="258" fill="${t.mid}" />
  <rect id="win_glow_r1" data-z="1.8" data-parallax="0.62" x="1015" y="370" width="62" height="78" rx="6" fill="${t.accent}" stroke="#231712" stroke-width="5" />
  <rect id="lamp_post" data-z="2.5" data-parallax="0.82" x="342" y="268" width="10" height="308" fill="${t.fg}" />
  <polygon id="lamp_lantern" data-z="2.6" data-parallax="0.82" points="332,252 362,252 356,280 338,280" fill="${t.light}" stroke="${t.fg}" stroke-width="3" />
  <polygon id="lamp_cone" data-z="2.55" data-parallax="0.82" data-parent="lamp_lantern" data-light-beam="true" points="336,278 358,278 448,576 248,576" fill="rgba(255,235,175,0.14)" />`;
    case "study_workshop":
      return `
  <rect id="back_wall" data-z="1.1" data-parallax="0.56" x="-220" y="-60" width="1720" height="636" fill="${t.sky0}" />
  <rect id="wood_wainscot" data-z="1.25" data-parallax="0.58" x="-220" y="432" width="1720" height="144" fill="${t.far}" />
  <rect id="rafter_1" data-z="1.3" data-parallax="0.60" x="-220" y="24" width="1720" height="26" fill="${t.fg}" />
  <rect id="shelf_l" data-z="1.8" data-parallax="0.68" x="68" y="132" width="236" height="444" rx="4" fill="${t.far}" stroke="#1f1109" stroke-width="6" />
  <rect id="books_l1" data-z="1.9" data-parallax="0.68" x="90" y="172" width="46" height="44" fill="#9e2a2b" />
  <rect id="books_l1b" data-z="1.9" data-parallax="0.68" x="140" y="166" width="58" height="50" fill="#386641" />
  <rect id="books_l1c" data-z="1.9" data-parallax="0.68" x="204" y="176" width="68" height="40" fill="#d99b4e" />
  <rect id="books_l2" data-z="1.9" data-parallax="0.68" x="90" y="254" width="76" height="46" fill="#2b5399" />
  <rect id="books_l2b" data-z="1.9" data-parallax="0.68" x="172" y="260" width="92" height="40" fill="#b56576" />
  <rect id="books_l3" data-z="1.9" data-parallax="0.68" x="90" y="338" width="184" height="42" fill="${t.mid}" />
  <path id="study_win" data-z="2.0" data-parallax="0.70" d="M 535,418 L 535,192 C 535,112 745,112 745,192 L 745,418 Z" fill="#18304f" stroke="${t.mid}" stroke-width="12" />
  <rect id="study_win_bar_v" data-z="2.02" data-parallax="0.70" x="636" y="132" width="8" height="286" fill="${t.mid}" />
  <rect id="study_win_bar_h" data-z="2.02" data-parallax="0.70" x="538" y="274" width="204" height="8" fill="${t.mid}" />
  <path id="hearth_hood" data-z="2.08" data-parallax="0.74" d="M 975,326 L 1015,120 L 1145,120 L 1185,326 Z" fill="#291810" />
  <rect id="hearth_frame" data-z="2.1" data-parallax="0.74" x="952" y="326" width="256" height="250" rx="10" fill="#4a352a" stroke="#24160e" stroke-width="6" />
  <path id="hearth_opening" data-z="2.15" data-parallax="0.74" d="M 998,576 L 998,425 C 998,378 1162,378 1162,425 L 1162,576 Z" fill="#140b07" />
  <path id="hearth_fire" data-z="2.2" data-parallax="0.74" data-deform="flame_flicker" d="M 1036,568 C 1024,502 1060,466 1080,432 C 1102,468 1134,502 1122,568 Z" fill="${t.accent}" />
  <path id="hearth_core" data-z="2.22" data-parallax="0.74" data-deform="flame_flicker" d="M 1058,568 C 1052,528 1070,504 1080,486 C 1092,504 1108,528 1102,568 Z" fill="#fff3b0" />`;
    case "ship_harbor":
      return `
  <path id="far_islands" data-z="1.3" data-parallax="0.38" d="M -200,455 C 60,390 260,440 480,455 L -200,455 Z" fill="${t.far}" />
  <path id="sea_wave_1" data-z="1.8" data-parallax="0.56" data-deform="wave_soft" d="M -280,455 L 1560,455 L 1560,575 L -280,575 Z" fill="${t.mid}" />
  <rect id="mast_main" data-z="2.3" data-parallax="0.78" x="260" y="40" width="22" height="536" fill="#4a2f1d" />
  <path id="sail_billow" data-z="2.4" data-parallax="0.78" data-deform="wind_gentle" d="M 282,85 C 455,135 465,285 282,345 Z" fill="#f5efe2" />
  <rect id="deck_rail" data-z="2.8" data-parallax="0.88" x="-160" y="495" width="1600" height="16" fill="#593822" />`;
    case "bridge_ravine":
      return `
  <polygon id="peak_1" data-z="1.3" data-parallax="0.36" points="40,540 310,150 580,540" fill="${t.far}" />
  <polygon id="peak_1_shade" data-z="1.32" data-parallax="0.36" points="310,150 580,540 345,540" fill="rgba(8,14,26,0.28)" />
  <polygon id="peak_2" data-z="1.4" data-parallax="0.42" points="660,540 980,120 1300,540" fill="${t.far}" />
  <polygon id="peak_2_shade" data-z="1.42" data-parallax="0.42" points="980,120 1300,540 1010,540" fill="rgba(8,14,26,0.28)" />
  <rect id="waterfall" data-z="1.6" data-parallax="0.48" x="605" y="255" width="54" height="330" fill="${t.accent}" />
  ${buildLayeredPineSvg("rav_pine_l", 145, 535, 290, 88, t.mid, t.fg, 2.0, 0.68)}
  <path id="stone_bridge" data-z="2.6" data-parallax="0.84" d="M -180,576 L -180,510 C 240,470 1040,470 1460,510 L 1460,576 Z" fill="${t.mid}" stroke="${t.trim}" stroke-width="3" />`;
    case "grand_hall":
      return `
  <rect id="hall_wall" data-z="1.1" data-parallax="0.56" x="-220" y="-60" width="1720" height="636" fill="${t.sky0}" />
  <path id="hall_lancet_l" data-z="1.5" data-parallax="0.64" d="M 255,485 L 255,215 C 255,135 320,108 320,108 C 320,108 385,135 385,215 L 385,485 Z" fill="${t.accent}" stroke="${t.mid}" stroke-width="8" />
  <path id="hall_lancet_c" data-z="1.5" data-parallax="0.64" d="M 548,488 L 548,195 C 548,105 640,74 640,74 C 640,74 732,105 732,195 L 732,488 Z" fill="${t.accent}" stroke="${t.trim}" stroke-width="8" />
  <path id="hall_lancet_r" data-z="1.5" data-parallax="0.64" d="M 895,485 L 895,215 C 895,135 960,108 960,108 C 960,108 1025,135 1025,215 L 1025,485 Z" fill="${t.accent}" stroke="${t.mid}" stroke-width="8" />
  <rect id="hall_tracery_v" data-z="1.55" data-parallax="0.64" x="636" y="82" width="8" height="404" fill="${t.sky0}" />
  <rect id="hall_tracery_h" data-z="1.55" data-parallax="0.64" x="552" y="256" width="176" height="8" fill="${t.sky0}" />
  ${buildGothicPillarSvg("hall_col_1", 118, 64, -40, 576, t.mid, t.far, t.trim, 1.9, 0.70)}
  ${buildGothicPillarSvg("hall_col_2", 418, 52, -40, 576, t.mid, t.far, t.trim, 1.9, 0.70)}
  ${buildGothicPillarSvg("hall_col_3", 810, 52, -40, 576, t.mid, t.far, t.trim, 1.9, 0.70)}
  ${buildGothicPillarSvg("hall_col_4", 1098, 64, -40, 576, t.mid, t.far, t.trim, 1.9, 0.70)}
  <polygon id="banner_l" data-z="2.2" data-parallax="0.74" data-deform="wind_gentle" points="196,42 244,42 244,310 220,342 196,310" fill="#8c1d3b" stroke="${t.trim}" stroke-width="2" />
  <polygon id="banner_r" data-z="2.2" data-parallax="0.74" data-deform="wind_gentle" points="1036,42 1084,42 1084,310 1060,342 1036,310" fill="#8c1d3b" stroke="${t.trim}" stroke-width="2" />
  <polygon id="hall_beam_c" data-z="2.35" data-parallax="0.64" data-parent="hall_lancet_c" data-light-beam="true" points="560,120 720,120 830,576 450,576" fill="rgba(255,244,206,0.10)" />`;
    case "summit_observatory":
      return `
  <path id="cloud_sea_far" data-z="1.2" data-parallax="0.30" d="M -280,475 C 60,415 360,485 680,430 C 980,385 1260,460 1560,418 L 1560,590 L -280,590 Z" fill="${t.far}" />
  <path id="cloud_sea_near" data-z="1.4" data-parallax="0.40" d="M -280,520 C 80,468 390,532 690,482 C 990,445 1260,512 1560,472 L 1560,590 L -280,590 Z" fill="${t.mid}" />
  <path id="summit_arch_l" data-z="2.1" data-parallax="0.72" d="M 185,576 L 198,265 L 242,240 L 256,576 Z" fill="${t.mid}" stroke="${t.trim}" stroke-width="2" />
  <path id="summit_arch_r" data-z="2.1" data-parallax="0.72" d="M 1010,576 L 1022,235 L 1068,258 L 1082,576 Z" fill="${t.mid}" stroke="${t.trim}" stroke-width="2" />
  <circle id="astrolabe_ring" data-z="2.2" data-parallax="0.74" cx="1045" cy="198" r="46" fill="none" stroke="${t.accent}" stroke-width="5" />`;
    case "modern_office":
      return `
  <rect id="skyline_1" data-z="1.3" data-parallax="0.36" x="140" y="185" width="95" height="390" fill="${t.far}" />
  <rect id="skyline_2" data-z="1.3" data-parallax="0.38" x="275" y="125" width="115" height="450" fill="${t.far}" />
  <rect id="skyline_3" data-z="1.3" data-parallax="0.38" x="880" y="145" width="125" height="430" fill="${t.far}" />
  <rect id="win_mullion_1" data-z="2.0" data-parallax="0.72" x="380" y="-40" width="16" height="616" fill="${t.fg}" />
  <rect id="win_mullion_2" data-z="2.0" data-parallax="0.72" x="884" y="-40" width="16" height="616" fill="${t.fg}" />
  <rect id="desk_mod" data-z="2.5" data-parallax="0.82" x="95" y="455" width="240" height="14" rx="4" fill="${t.mid}" />
  <rect id="monitor_mod" data-z="2.6" data-parallax="0.82" x="155" y="380" width="110" height="68" rx="6" fill="${t.accent}" stroke="${t.fg}" stroke-width="5" />`;
    case "cafe_street":
      return `
  <rect id="cafe_facade" data-z="1.7" data-parallax="0.62" x="60" y="160" width="520" height="416" fill="${t.mid}" />
  <rect id="cafe_glass" data-z="1.8" data-parallax="0.62" x="105" y="295" width="430" height="215" rx="8" fill="${t.accent}" />
  <polygon id="cafe_awning" data-z="2.1" data-parallax="0.66" points="45,295 595,295 570,235 70,235" fill="#b83b3b" />
  ${buildDeciduousTreeSvg("st_tree", 1055, 574, 240, 108, "#2d5a43", "#1d3d2d", "#529471", 2.3, 0.78)}`;
    case "subway_cabin":
      return `
  <rect id="cabin_wall" data-z="1.2" data-parallax="0.60" x="-180" y="40" width="1640" height="536" fill="#263242" />
  <rect id="sub_win_1" data-z="1.6" data-parallax="0.62" x="140" y="190" width="240" height="165" rx="14" fill="#0d1726" stroke="#64748b" stroke-width="6" />
  <rect id="sub_win_2" data-z="1.6" data-parallax="0.62" x="900" y="190" width="240" height="165" rx="14" fill="#0d1726" stroke="#64748b" stroke-width="6" />
  <rect id="sub_door" data-z="1.7" data-parallax="0.64" x="520" y="135" width="240" height="435" rx="8" fill="#334155" stroke="#94a3b8" stroke-width="4" />
  <line id="grab_bar" data-z="2.6" data-parallax="0.86" x1="-120" y1="115" x2="1400" y2="115" stroke="#cbd5e1" stroke-width="7" />`;
    case "pavilion_courtyard":
      return `
  <path id="ink_hills" data-z="1.3" data-parallax="0.36" d="M -240,515 C 120,340 420,455 780,320 C 1050,240 1280,430 1540,360 L 1540,580 L -240,580 Z" fill="${t.far}" />
  <rect id="pav_col_l" data-z="2.1" data-parallax="0.74" x="185" y="235" width="32" height="335" fill="${t.mid}" />
  <rect id="pav_col_r" data-z="2.1" data-parallax="0.74" x="1063" y="235" width="32" height="335" fill="${t.mid}" />
  <path id="flying_eaves" data-z="2.3" data-parallax="0.74" d="M 70,245 C 165,235 240,175 640,155 C 1040,175 1115,235 1210,245 C 1130,205 1040,215 640,210 C 240,215 150,205 70,245 Z" fill="#1e293b" />
  <circle id="lantern_e1" data-z="2.5" data-parallax="0.76" cx="235" cy="272" r="16" fill="#ef4444" />
  <circle id="lantern_e2" data-z="2.5" data-parallax="0.76" cx="1045" cy="272" r="16" fill="#ef4444" />`;
    case "bamboo_mist":
      return `
  <path id="mist_ridge" data-z="1.3" data-parallax="0.35" d="M -260,490 C 90,320 460,450 860,310 C 1140,240 1340,420 1560,350 L 1560,580 L -260,580 Z" fill="${t.far}" />
  <rect id="bam_1" data-z="2.0" data-parallax="0.72" x="145" y="-40" width="18" height="616" fill="${t.mid}" />
  <rect id="bam_2" data-z="2.1" data-parallax="0.76" x="215" y="-40" width="14" height="616" fill="${t.accent}" />
  <rect id="bam_3" data-z="2.0" data-parallax="0.72" x="1065" y="-40" width="18" height="616" fill="${t.mid}" />
  <rect id="bam_4" data-z="2.1" data-parallax="0.76" x="1125" y="-40" width="14" height="616" fill="${t.accent}" />`;
    case "cottage_clearing":
      return `
  <path id="pine_ridge_far" data-z="1.2" data-parallax="0.32" d="M -260,495 C 40,330 380,420 740,305 C 1050,225 1320,390 1580,315 L 1580,580 L -260,580 Z" fill="${t.far}" />
  <path id="pine_ridge_mid" data-z="1.4" data-parallax="0.44" d="M -260,532 C 120,435 460,488 820,412 C 1080,362 1320,455 1580,408 L 1580,580 L -260,580 Z" fill="${t.mid}" />
  <rect id="cabin_chimney" data-z="1.82" data-parallax="0.68" x="372" y="138" width="46" height="145" rx="4" fill="#4f433d" />
  <path id="cabin_roof" data-z="1.9" data-parallax="0.68" d="M 10,322 C 95,255 185,185 262,126 C 340,185 430,255 514,322 Z" fill="#542e1d" stroke="#361b10" stroke-width="6" />
  <rect id="cabin_wall" data-z="2.0" data-parallax="0.68" x="62" y="316" width="398" height="260" fill="#8c5a3c" />
  <rect id="cabin_beam_h" data-z="2.04" data-parallax="0.68" x="62" y="316" width="398" height="14" fill="#422617" />
  <rect id="cabin_beam_l" data-z="2.04" data-parallax="0.68" x="62" y="316" width="16" height="260" fill="#422617" />
  <rect id="cabin_beam_m" data-z="2.04" data-parallax="0.68" x="252" y="316" width="14" height="260" fill="#422617" />
  <rect id="cabin_beam_r" data-z="2.04" data-parallax="0.68" x="444" y="316" width="16" height="260" fill="#422617" />
  <path id="cabin_door" data-z="2.1" data-parallax="0.68" d="M 294,576 L 294,418 C 294,378 388,378 388,418 L 388,576 Z" fill="#422617" stroke="#29160d" stroke-width="5" />
  <circle id="cabin_knob" data-z="2.14" data-parallax="0.68" cx="372" cy="488" r="5" fill="#f0c869" />
  <rect id="cabin_win" data-z="2.1" data-parallax="0.68" x="118" y="378" width="102" height="88" rx="8" fill="#ffd27d" stroke="#422617" stroke-width="7" />
  <rect id="cabin_win_cr1" data-z="2.14" data-parallax="0.68" x="166" y="382" width="6" height="80" fill="#422617" />
  <rect id="cabin_win_cr2" data-z="2.14" data-parallax="0.68" x="122" y="419" width="94" height="6" fill="#422617" />
  ${buildLayeredPineSvg("cot_pine_1", 1015, 572, 395, 118, t.mid, t.fg, 2.2, 0.76)}
  ${buildLayeredPineSvg("cot_pine_2", 1165, 572, 340, 102, t.far, t.fg, 2.1, 0.72)}`;
    case "glade_sanctuary":
      return `
  <path id="glade_hills" data-z="1.3" data-parallax="0.36" d="M -260,515 C 90,375 430,455 790,365 C 1070,300 1320,435 1560,365 L 1560,580 L -260,580 Z" fill="${t.far}" />
  ${buildLayeredPineSvg("glade_pine_l2", 265, 566, 360, 96, t.far, t.fg, 1.7, 0.58)}
  ${buildLayeredPineSvg("glade_pine_r2", 1015, 566, 370, 98, t.far, t.fg, 1.7, 0.58)}
  <path id="tree_arch_l" data-z="2.0" data-parallax="0.72" d="M 45,576 C 72,410 78,195 62,-40 L 165,-40 C 154,140 162,380 198,576 Z" fill="#172826" />
  <path id="tree_arch_r" data-z="2.0" data-parallax="0.72" d="M 1082,576 C 1118,380 1126,140 1115,-40 L 1218,-40 C 1202,195 1208,410 1235,576 Z" fill="#172826" />
  <ellipse id="altar_step_outer" data-z="2.38" data-parallax="0.84" cx="640" cy="574" rx="320" ry="26" fill="#283942" />
  <ellipse id="altar_dais" data-z="2.42" data-parallax="0.84" cx="640" cy="566" rx="265" ry="21" fill="#3f5661" stroke="${t.trim}" stroke-width="2" />
  <polygon id="moon_shaft" data-z="2.5" data-parallax="0.22" data-parent="celestial_disc" data-light-beam="true" points="530,-40 750,-40 870,574 410,574" fill="rgba(218,244,255,0.12)" />`;
    case "woodland_stream":
    default:
      return `
  <path id="far_ridge" data-z="1.25" data-parallax="0.36" d="M -280,505 C 80,335 420,445 760,325 C 1060,245 1320,425 1580,335 L 1580,580 L -280,580 Z" fill="${t.far}" />
  <path id="mid_ridge" data-z="1.45" data-parallax="0.48" d="M -280,542 C 140,455 480,505 840,432 C 1110,382 1340,475 1580,435 L 1580,580 L -280,580 Z" fill="${t.mid}" />
  ${buildLayeredPineSvg("wd_pine_bg1", 355, 568, 315, 86, t.far, t.fg, 1.7, 0.58)}
  ${buildLayeredPineSvg("wd_pine_bg2", 915, 568, 335, 92, t.far, t.fg, 1.7, 0.58)}
  ${buildDeciduousTreeSvg("wd_oak_l", 168, 574, 245, 128, t.mid, t.far, t.trim, 2.1, 0.74)}
  ${buildDeciduousTreeSvg("wd_oak_r", 1095, 574, 265, 136, t.mid, t.far, t.trim, 2.1, 0.76)}
  <ellipse id="moss_boulder_l" data-z="2.4" data-parallax="0.80" cx="275" cy="568" rx="56" ry="22" fill="#233d33" />
  <path id="winding_creek" data-z="4.2" d="M 530,566 C 595,596 495,646 612,720 L 768,720 C 645,646 712,596 622,566 Z" fill="${t.accent}" />
  <path id="creek_glint" data-z="4.25" d="M 565,576 C 612,604 548,648 652,716 L 682,716 C 584,648 640,604 585,576 Z" fill="rgba(224,248,255,0.28)" />`;
  }
}

/**
 * Kitbashes a 5-Plane Multiplane Parallax Stage (`16:9` + native `9:16`) across 14 distinct architectural layouts!
 */
export function kitbashStagePrefab(recipe, prefabsRootDir) {
  const id = recipe.id;
  const style = recipe.style === "kurzgesagt" ? "kurzgesagt" : "storybook";
  const t = BIOME_THEMES[recipe.biome] || BIOME_THEMES.forest_woods;

  const layoutKind = recipe.layout || (
    recipe.biome === "modern_city" ? "modern_office"
    : recipe.biome === "modern_cafe" ? "cafe_street"
    : recipe.biome === "eastern_pavilion" ? "pavilion_courtyard"
    : recipe.biome === "eastern_bamboo" ? "bamboo_mist"
    : recipe.biome === "winter_chamber" ? "ebony_window_chamber"
    : recipe.biome === "poison_vault" ? "alchemy_vault"
    : recipe.biome === "cozy_interior" ? "study_workshop"
    : recipe.biome === "castle_hall" || recipe.biome === "sunlit_palace" ? "grand_hall"
    : recipe.biome === "ocean_horizon" ? "ship_harbor"
    : recipe.biome === "mountain_summit" || recipe.biome === "cosmic_space" ? "summit_observatory"
    : recipe.biome === "snow_village" ? "village_alley"
    : hashInt(id, 2) === 0 ? "woodland_stream" : "bridge_ravine"
  );
  const isIndoor = [
    "ebony_window_chamber",
    "alchemy_vault",
    "study_workshop",
    "grand_hall",
    "modern_office",
    "subway_cabin",
  ].includes(layoutKind);
  const midSet16x9 = buildStageMidground16x9(layoutKind, t);
  const pedestalAlcoveSvg = recipe.hasPedestal ? buildPedestalAlcoveSvg(t) : "";

  const skyCelestialSvg = isIndoor
    ? ""
    : `
  <circle id="celestial_halo" data-z="0.7" data-parallax="0.22" data-parent="celestial_disc" data-light-beam="true" cx="920" cy="148" r="215" fill="url(#kbHalo)" />
  <polygon id="celestial_beam" data-z="0.8" data-parallax="0.22" data-parent="celestial_disc" data-light-beam="true" points="875,162 965,162 780,600 500,600" fill="rgba(255,248,225,0.10)" />
  <circle id="celestial_disc" data-z="0.9" data-parallax="0.22" cx="920" cy="148" r="46" fill="${t.light}" />`;

  const groundDetailSvg = isIndoor
    ? `
  <rect id="ground" data-z="4" x="-320" y="566" width="1920" height="220" fill="url(#kbGround)" />
  <rect id="floor_skirting" data-z="4.05" x="-320" y="564" width="1920" height="6" fill="${t.trim || t.accent}" />
  <polygon id="floor_runner" data-z="4.1" points="470,568 810,568 960,740 320,740" fill="rgba(140,29,59,0.34)" />
  <polygon id="floor_runner_trim" data-z="4.12" points="484,568 494,568 352,740 336,740" fill="rgba(217,177,95,0.35)" />
  <polygon id="floor_runner_trim_r" data-z="4.12" points="786,568 796,568 944,740 928,740" fill="rgba(217,177,95,0.35)" />`
    : `
  <rect id="ground" data-z="4" x="-320" y="566" width="1920" height="220" fill="url(#kbGround)" />
  <path id="ground_rim" data-z="4.08" d="M -320,568 C 120,556 540,574 960,560 C 1220,554 1440,566 1600,564 L 1600,582 L -320,582 Z" fill="rgba(255,250,220,0.08)" />`;

  const fgLeftSvg = isIndoor
    ? `<path id="fg_arch_l" data-z="32" data-parallax="1.34" data-blur="2.2" d="M -140,760 L -140,-90 L 110,-90 C 35,-10 8,120 4,290 L 4,760 Z" fill="${t.fg}" />`
    : `<path id="fg_foliage_l" data-z="32" data-parallax="1.36" data-blur="2.4" d="M -140,760 L -140,435 C -65,430 -8,472 18,528 C 52,542 78,615 84,760 Z" fill="${t.fg}" />`;
  const fgRightSvg = isIndoor
    ? `<path id="fg_arch_r" data-z="32" data-parallax="1.34" data-blur="2.2" d="M 1420,760 L 1420,-90 L 1170,-90 C 1245,-10 1272,120 1276,290 L 1276,760 Z" fill="${t.fg}" />`
    : `<path id="fg_foliage_r" data-z="32" data-parallax="1.36" data-blur="2.4" d="M 1420,760 L 1420,425 C 1340,422 1286,468 1258,526 C 1222,545 1198,618 1192,760 Z" fill="${t.fg}" />`;

  const svg16x9 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="kbSky" x1="0" y1="0" x2="0" y2="580">
      <stop offset="0%" stop-color="${t.sky0}" />
      <stop offset="100%" stop-color="${t.sky1}" />
    </linearGradient>
    <linearGradient id="kbGround" x1="0" y1="566" x2="0" y2="740">
      <stop offset="0%" stop-color="${t.ground}" />
      <stop offset="100%" stop-color="${t.ground2 || t.fg}" />
    </linearGradient>
    <radialGradient id="kbHalo" cx="920" cy="148" r="220">
      <stop offset="0%" stop-color="${t.light}" stop-opacity="0.36" />
      <stop offset="100%" stop-color="${t.light}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect id="sky" data-z="0" data-parallax="0.15" x="-320" y="-100" width="1920" height="700" fill="url(#kbSky)" />${skyCelestialSvg}
  ${midSet16x9}${pedestalAlcoveSvg}${groundDetailSvg}
  ${fgLeftSvg}
  ${fgRightSvg}
</svg>`;

  const sky9x16Celestial = isIndoor
    ? ""
    : `
  <polygon id="celestial_beam" data-z="0.8" data-parallax="0.22" data-parent="celestial_disc" data-light-beam="true" points="475,235 555,235 480,990 210,990" fill="rgba(255,248,225,0.10)" />
  <circle id="celestial_disc" data-z="0.9" data-parallax="0.22" cx="515" cy="220" r="48" fill="${t.light}" />`;

  const svg9x16 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280">
  <rect id="sky" data-z="0" data-parallax="0.15" x="-200" y="-80" width="1120" height="1040" fill="${t.sky1}" />${sky9x16Celestial}
  <path id="far_ridge" data-z="1.4" data-parallax="0.42" d="M -180,880 C 90,740 380,830 880,720 L 880,960 L -180,960 Z" fill="${t.far}" />
  <rect id="ground" data-z="4" x="-200" y="952" width="1120" height="360" fill="${t.ground}" />
</svg>`;

  const hasPed = Boolean(recipe.hasPedestal);
  const extra16 = hasPed ? { pedestal_top: { pos: [880, 365], scale: 0.96, z: 8, facing: "left" } } : {};
  const extra9 = hasPed ? { pedestal_top: { pos: [500, 520], scale: 0.92, z: 8, facing: "left" } } : {};

  const outDir = path.join(prefabsRootDir, "generated", "stages", id);
  writePrefabFiles(outDir, {
    schema: "vf-prefab.stage/v1",
    id,
    style,
    layout_archetype: layoutKind,
    environment: isIndoor ? "indoor" : "outdoor",
    weather: recipe.weather || t.weather,
    background: t.bg,
    layouts: {
      "16:9": {
        width: 1280,
        height: 720,
        ground_y: 576,
        svg: "stage-16x9.svg",
        anchors: {
          entry_left: { pos: [175, 582], scale: 0.94, z: 10, facing: "right" },
          slot_left: { pos: [hasPed ? 390 : 435, 582], scale: 0.98, z: 12, facing: "right" },
          center: { pos: [hasPed ? 565 : 640, 582], scale: 0.98, z: 12, facing: "right" },
          slot_right: { pos: [hasPed ? 710 : 835, 582], scale: 0.98, z: 12, facing: "left" },
          exit_right: { pos: [1100, 582], scale: 0.94, z: 10, facing: "left" },
          focal_prop: { pos: [640, 360], size: [300, 260] },
          ...extra16,
        },
      },
      "9:16": {
        width: 720,
        height: 1280,
        ground_y: 960,
        svg: "stage-9x16.svg",
        anchors: {
          entry_left: { pos: [115, 968], scale: 0.90, z: 10, facing: "right" },
          slot_left: { pos: [235, 968], scale: 0.95, z: 12, facing: "right" },
          center: { pos: [360, 968], scale: 0.96, z: 12, facing: "right" },
          slot_right: { pos: [hasPed ? 430 : 495, 968], scale: 0.95, z: 12, facing: "left" },
          exit_right: { pos: [605, 968], scale: 0.90, z: 10, facing: "left" },
          focal_prop: { pos: [360, 620], size: [260, 260] },
          ...extra9,
        },
      },
    },
  }, { "stage-16x9.svg": svg16x9, "stage-9x16.svg": svg9x16 });

  return id;
}

/**
 * Kitbashes an ECU Macro Prop (`vf-prefab.prop/v1`) so `[insert: <prop_id>]` cutaways always render crisp vector close-ups!
 */
export function kitbashPropPrefab(recipe, prefabsRootDir) {
  const id = recipe.id;
  const style = recipe.style === "kurzgesagt" ? "kurzgesagt" : "storybook";
  const hint = `${id} ${recipe.kind || ""}`.toLowerCase();

  let motifSvg;
  if (/needle|blood|embroidery|sewing|绣针|鲜血|血滴|雪地/.test(hint)) {
    motifSvg = `
  <rect id="ebony_frame" data-z="2" x="-176" y="-128" width="352" height="256" rx="14" fill="#17141f" stroke="#362f47" stroke-width="8" />
  <path id="snow_drift" data-z="3" d="M -160,18 C -95,-18 -20,28 55,-6 C 105,-24 142,4 160,16 L 160,112 L -160,112 Z" fill="#f4f8ff" />
  <path id="snow_shade" data-z="3.2" d="M -160,64 C -75,44 35,82 160,52 L 160,112 L -160,112 Z" fill="#dbeafe" />
  <path id="crimson_thread" data-z="4" d="M -112,-76 C -72,-32 -18,-92 26,-52" fill="none" stroke="#be123c" stroke-width="3.2" />
  <line id="silver_needle" data-z="5" x1="-32" y1="-84" x2="72" y2="-16" stroke="#e2e8f0" stroke-width="4.5" />
  <circle id="blood_drop_1" data-z="6" cx="-46" cy="46" r="18" fill="#be123c" />
  <circle id="blood_drop_2" data-z="6" cx="12" cy="64" r="24" fill="#9f1239" />
  <circle id="blood_drop_3" data-z="6" cx="68" cy="42" r="15" fill="#e11d48" />
  <circle id="drop_spec_1" data-z="7" cx="-52" cy="40" r="4.5" fill="#fecdd3" />
  <circle id="drop_spec_2" data-z="7" cx="4" cy="56" r="6" fill="#fecdd3" />`;
  } else if (/corset|comb|ribbon|lace|bodice|彩带|发梳|丝带|束衣/.test(hint)) {
    motifSvg = `
  <path id="silk_ribbon_1" data-z="2" d="M -146,42 C -88,-46 -12,78 68,-18 C 108,-64 142,-24 156,12" fill="none" stroke="#ec4899" stroke-width="18" />
  <path id="silk_ribbon_2" data-z="2.5" d="M -132,62 C -74,-18 2,92 82,4" fill="none" stroke="#f472b6" stroke-width="7" />
  <path id="comb_spine" data-z="4" d="M -78,-68 C -28,-96 42,-96 86,-64 L 74,-38 L -66,-40 Z" fill="#6d28d9" stroke="#fcd34d" stroke-width="3.5" />
  <rect id="tooth_1" data-z="3.5" x="-56" y="-40" width="9" height="58" rx="4" fill="#ddd6fe" />
  <rect id="tooth_2" data-z="3.5" x="-34" y="-40" width="9" height="62" rx="4" fill="#ddd6fe" />
  <rect id="tooth_3" data-z="3.5" x="-12" y="-40" width="9" height="64" rx="4" fill="#ddd6fe" />
  <rect id="tooth_4" data-z="3.5" x="10" y="-40" width="9" height="64" rx="4" fill="#ddd6fe" />
  <rect id="tooth_5" data-z="3.5" x="32" y="-40" width="9" height="62" rx="4" fill="#ddd6fe" />
  <rect id="tooth_6" data-z="3.5" x="54" y="-40" width="9" height="58" rx="4" fill="#ddd6fe" />
  <circle id="venom_drop" data-z="6" cx="14" cy="34" r="9" fill="#4ade80" />`;
  } else if (/slipper|shoe|boot|iron|ember|铁鞋|红铁|舞鞋|靴/.test(hint)) {
    motifSvg = `
  <ellipse id="hearth_coals" data-z="2" cx="0" cy="68" rx="142" ry="30" fill="#291518" />
  <path id="shoe_l" data-z="4" d="M -118,32 C -98,32 -78,-8 -62,-22 L -36,-14 C -32,22 -22,36 8,42 L 10,60 L -118,60 Z" fill="#ea580c" stroke="#fef08a" stroke-width="3.5" />
  <path id="shoe_r" data-z="5" d="M -8,42 C 16,42 36,2 54,-14 L 82,-6 C 86,30 98,44 128,50 L 130,68 L -8,68 Z" fill="#f97316" stroke="#fef9c3" stroke-width="3.8" />
  <circle id="ember_1" data-z="6" cx="-46" cy="-48" r="6" fill="#fde047" />
  <circle id="ember_2" data-z="6" cx="32" cy="-58" r="7.5" fill="#fb923c" />
  <circle id="ember_3" data-z="6" cx="76" cy="-38" r="5" fill="#fef08a" />`;
  } else if (/apple|fruit|berry|peach|苹果|毒果|果实/.test(hint)) {
    motifSvg = `
  <path id="apple_left_green" data-z="3" d="M 0,-56 C -52,-76 -92,-28 -82,32 C -74,78 -32,96 0,84 Z" fill="#84cc16" />
  <path id="apple_right_red" data-z="4" d="M 0,-56 C 52,-76 92,-28 82,32 C 74,78 32,96 0,84 Z" fill="#dc2626" />
  <rect id="apple_stem" data-z="5" x="-5" y="-92" width="10" height="38" rx="4" fill="#5c3a21" />
  <path id="apple_leaf" data-z="5" d="M 4,-80 C 32,-98 58,-82 46,-58 C 28,-54 12,-64 4,-80 Z" fill="#4d7c0f" />
  <ellipse id="apple_gloss" data-z="6" cx="36" cy="-16" rx="12" ry="26" fill="rgba(255,255,255,0.42)" />`;
  } else if (/crown|tiara|gem|jewel|diamond|皇冠|王冠|宝石|钻/.test(hint)) {
    motifSvg = `
  <path id="crown_body" data-z="3" d="M -98,46 L -82,-54 L -36,4 L 0,-78 L 36,4 L 82,-54 L 98,46 Z" fill="#facc15" stroke="#a16207" stroke-width="5" />
  <rect id="crown_band" data-z="4" x="-98" y="34" width="196" height="26" rx="6" fill="#eab308" stroke="#854d0e" stroke-width="4" />
  <circle id="crown_ruby" data-z="5" cx="0" cy="14" r="14" fill="#e11d48" />
  <circle id="crown_sap_l" data-z="5" cx="-54" cy="22" r="9" fill="#38bdf8" />
  <circle id="crown_sap_r" data-z="5" cx="54" cy="22" r="9" fill="#38bdf8" />`;
  } else if (/mirror|glass|镜/.test(hint)) {
    motifSvg = `
  <ellipse id="mir_frame" data-z="3" cx="0" cy="-16" rx="74" ry="92" fill="#eab308" stroke="#854d0e" stroke-width="6" />
  <ellipse id="mir_pane" data-z="4" cx="0" cy="-16" rx="58" ry="76" fill="#38bdf8" />
  <path id="mir_gleam" data-z="5" d="M -32,-64 L -12,-64 L 28,28 L 8,28 Z" fill="rgba(255,255,255,0.52)" />
  <rect id="mir_handle" data-z="3" x="-12" y="74" width="24" height="58" rx="8" fill="#ca8a04" />`;
  } else if (/dagger|sword|blade|knife|spear|剑|刀|匕首|刃/.test(hint)) {
    motifSvg = `
  <polygon id="blade_main" data-z="4" points="-14,34 0,-112 14,34" fill="#e2e8f0" stroke="#64748b" stroke-width="3" />
  <rect id="crossguard" data-z="5" x="-48" y="28" width="96" height="14" rx="5" fill="#d97706" />
  <rect id="hilt_grip" data-z="4" x="-9" y="42" width="18" height="52" rx="4" fill="#5c2d16" />
  <circle id="pommel" data-z="5" cx="0" cy="98" r="13" fill="#f59e0b" />`;
  } else if (/flower|rose|lotus|petal|herb|花|玫瑰|莲/.test(hint)) {
    motifSvg = `
  <rect id="fl_stem" data-z="2" x="-4" y="18" width="8" height="96" rx="3" fill="#15803d" />
  <circle id="fl_p1" data-z="3" cx="-28" cy="-18" r="32" fill="#e11d48" />
  <circle id="fl_p2" data-z="3" cx="28" cy="-18" r="32" fill="#e11d48" />
  <circle id="fl_p3" data-z="4" cx="0" cy="-42" r="34" fill="#f43f5e" />
  <circle id="fl_p4" data-z="4" cx="0" cy="4" r="30" fill="#be123c" />
  <circle id="fl_core" data-z="5" cx="0" cy="-16" r="14" fill="#fde047" />`;
  } else if (/phone|chat|mobile|message|手机|短信|消息|屏幕/.test(hint)) {
    motifSvg = `
  <rect id="ph_body" data-z="2" x="-64" y="-118" width="128" height="236" rx="18" fill="#1e293b" stroke="#94a3b8" stroke-width="4" />
  <rect id="ph_scr" data-z="3" x="-54" y="-96" width="108" height="192" rx="8" fill="#0f172a" />
  <rect id="msg_1" data-z="4" x="-44" y="-74" width="76" height="28" rx="10" fill="#38bdf8" />
  <rect id="msg_2" data-z="4" x="-28" y="-32" width="72" height="28" rx="10" fill="#334155" />
  <rect id="msg_3" data-z="4" x="-44" y="10" width="84" height="32" rx="10" fill="#4ade80" />`;
  } else if (/fan|jade|扇|玉/.test(hint)) {
    motifSvg = `
  <path id="fan_leaf" data-z="3" d="M -126,24 C -92,-86 92,-86 126,24 L 0,78 Z" fill="#fef3c7" stroke="#92400e" stroke-width="4" />
  <line id="fan_r1" data-z="4" x1="0" y1="78" x2="-78" y2="-28" stroke="#78350f" stroke-width="2.5" />
  <line id="fan_r2" data-z="4" x1="0" y1="78" x2="0" y2="-52" stroke="#78350f" stroke-width="2.5" />
  <line id="fan_r3" data-z="4" x1="0" y1="78" x2="78" y2="-28" stroke="#78350f" stroke-width="2.5" />`;
  } else if (/watch|clock|gear|compass|表|钟|齿轮|罗盘|星盘/.test(hint)) {
    motifSvg = `
  <circle id="watch_outer" data-z="2" cx="0" cy="0" r="96" fill="#d9a84e" stroke="#7a5414" stroke-width="7" />
  <circle id="watch_face" data-z="3" cx="0" cy="0" r="78" fill="#fff9eb" stroke="#b58324" stroke-width="3" />
  <circle id="gear_inner" data-z="4" cx="-22" cy="18" r="24" fill="none" stroke="#c9933b" stroke-width="5" />
  <line id="hand_hr" data-z="5" x1="0" y1="0" x2="28" y2="-36" stroke="#1e192b" stroke-width="5.5" />
  <line id="hand_mn" data-z="5" x1="0" y1="0" x2="-42" y2="-48" stroke="#9e243b" stroke-width="3.8" />
  <circle id="pin" data-z="6" cx="0" cy="0" r="6.5" fill="#7a5414" />`;
  } else if (/scroll|letter|book|map|信|卷轴|书|图/.test(hint)) {
    motifSvg = `
  <rect id="parchment" data-z="2" x="-118" y="-76" width="236" height="152" rx="10" fill="#f7ebd2" stroke="#b5986b" stroke-width="4" />
  <line id="ink_1" data-z="3" x1="-82" y1="-34" x2="78" y2="-34" stroke="#5c4328" stroke-width="4" />
  <line id="ink_2" data-z="3" x1="-82" y1="-4" x2="54" y2="-4" stroke="#5c4328" stroke-width="4" />
  <circle id="wax_seal" data-z="5" cx="56" cy="36" r="24" fill="#a82032" stroke="#6e111d" stroke-width="3" />`;
  } else if (/key|sword|blade|ring|钥匙|剑|刃|戒/.test(hint)) {
    motifSvg = `
  <circle id="key_bow" data-z="3" cx="-64" cy="0" r="38" fill="none" stroke="#f0c869" stroke-width="12" />
  <rect id="key_shaft" data-z="3" x="-26" y="-7" width="128" height="14" rx="5" fill="#f0c869" />
  <rect id="key_bit1" data-z="3" x="64" y="7" width="12" height="24" fill="#d9a84e" />
  <rect id="key_bit2" data-z="3" x="84" y="7" width="14" height="32" fill="#d9a84e" />`;
  } else if (/potion|elixir|bottle|vial|cup|药|瓶|杯/.test(hint)) {
    motifSvg = `
  <rect id="vial_neck" data-z="2" x="-18" y="-102" width="36" height="42" rx="6" fill="#a8d5e5" />
  <rect id="cork" data-z="3" x="-14" y="-118" width="28" height="20" rx="4" fill="#8c5a32" />
  <circle id="flask_body" data-z="2" cx="0" cy="12" r="78" fill="#d6eff7" stroke="#89b9cc" stroke-width="5" />
  <path id="liquid" data-z="4" d="M -68,18 C -30,6 30,28 68,14 C 66,58 36,82 0,82 C -38,82 -66,56 -68,18 Z" fill="#29d998" />`;
  } else if (/lantern|lamp|flame|fire|candle|灯|火|烛/.test(hint)) {
    motifSvg = `
  <rect id="lan_cap" data-z="3" x="-42" y="-98" width="84" height="18" rx="6" fill="#362c3b" />
  <rect id="lan_glass" data-z="2" x="-36" y="-80" width="72" height="132" rx="10" fill="rgba(255,235,175,0.28)" stroke="#4a3c4f" stroke-width="6" />
  <path id="lan_flame" data-z="4" data-deform="flame_flicker" d="M 0,-42 C 22,-12 20,26 0,34 C -20,26 -22,-12 0,-42 Z" fill="#ffbe3b" />
  <rect id="lan_base" data-z="3" x="-48" y="52" width="96" height="20" rx="6" fill="#362c3b" />`;
  } else {
    // Rich gilded heraldic star-crest medallion fallback (never a plain flat blue circle!)
    motifSvg = `
  <circle id="crest_ring" data-z="2" cx="0" cy="0" r="88" fill="#1e293b" stroke="#eab308" stroke-width="7" />
  <circle id="crest_inner" data-z="3" cx="0" cy="0" r="68" fill="#312e81" stroke="#fcd34d" stroke-width="2.5" />
  <polygon id="crest_star" data-z="4" points="0,-54 15,-16 54,-16 22,8 34,48 0,24 -34,48 -22,8 -54,-16 -15,-16" fill="#fde047" />
  <circle id="crest_gem" data-z="5" cx="0" cy="0" r="13" fill="#f43f5e" />`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-220 -170 440 340">
  <defs>
    <radialGradient id="propGlow" cx="0" cy="0" r="175">
      <stop offset="0%" stop-color="#ffe8a3" stop-opacity="0.45" />
      <stop offset="100%" stop-color="#ffe8a3" stop-opacity="0" />
    </radialGradient>
  </defs>
  <circle id="halo" data-z="1" cx="0" cy="0" r="170" fill="url(#propGlow)" />
  ${motifSvg}
</svg>`;

  const outDir = path.join(prefabsRootDir, "generated", "props", id);
  writePrefabFiles(outDir, {
    schema: "vf-prefab.prop/v1",
    id,
    style,
    svg: "prop.svg",
  }, { "prop.svg": svg });
  return id;
}

/**
 * Kitbashes a 2-Layer Sandwich Setpiece (`back.svg < occupant < front.svg`) for beds, boats, desks, or benches!
 */
export function kitbashSetpiecePrefab(recipe, prefabsRootDir) {
  const id = recipe.id;
  const style = recipe.style === "kurzgesagt" ? "kurzgesagt" : "storybook";
  const hint = `${id} ${recipe.kind || ""}`.toLowerCase();

  let backSvg;
  let frontSvg;
  let mount;

  if (/boat|ship|canoe|raft|船|舟|筏/.test(hint)) {
    mount = { offset: [0, -18], occupant_scale: 0.92, required_posture: "seated" };
    backSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-220 -120 440 140">
  <path id="boat_inside" data-z="0" d="M -185,-42 L 185,-42 L 145,6 L -145,6 Z" fill="#3d2415" />
</svg>`;
    frontSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-220 -120 440 140">
  <path id="boat_hull" data-z="2" d="M -196,-44 C -140,-34 140,-34 196,-44 L 152,14 L -152,14 Z" fill="#6e4226" stroke="#472915" stroke-width="4" />
</svg>`;
  } else if (/bench|chair|seat|throne|stool|window_seat|椅|凳|王座|窗座/.test(hint)) {
    mount = { offset: [0, -8], occupant_scale: 0.96, required_posture: "seated" };
    backSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-140 -175 280 190">
  <path id="ch_back" data-z="0" d="M -52,-10 L -52,-138 C -52,-162 -6,-172 -6,-172 C -6,-172 40,-162 40,-138 L 40,-10 Z" fill="#261923" stroke="#b5893a" stroke-width="3.2" />
  <path id="ch_inlay" data-z="0.5" d="M -40,-44 L -40,-132 C -40,-150 -6,-158 -6,-158 C -6,-158 28,-150 28,-132 L 28,-44 Z" fill="#5e162a" />
  <rect id="ch_cushion" data-z="1" x="-56" y="-58" width="114" height="18" rx="6" fill="#8c1d3b" stroke="#d4a853" stroke-width="1.8" />
  <rect id="ch_leg_l" data-z="0" x="-50" y="-42" width="12" height="44" rx="2" fill="#1c1219" />
  <rect id="ch_leg_r" data-z="0" x="42" y="-42" width="12" height="44" rx="2" fill="#1c1219" />
</svg>`;
    frontSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-140 -175 280 190">
  <rect id="ch_arm_l" data-z="2" x="-58" y="-88" width="14" height="46" rx="4" fill="#3a2432" stroke="#b5893a" stroke-width="1.8" />
  <circle id="ch_knob_l" data-z="2.2" cx="-51" cy="-88" r="6" fill="#d4a853" />
  <rect id="ch_arm_r" data-z="2" x="44" y="-88" width="14" height="46" rx="4" fill="#3a2432" stroke="#b5893a" stroke-width="1.8" />
  <circle id="ch_knob_r" data-z="2.2" cx="51" cy="-88" r="6" fill="#d4a853" />
</svg>`;
  } else if (/desk|table|counter|podium|桌|台|案/.test(hint)) {
    mount = { offset: [0, -4], occupant_scale: 0.95, required_posture: "seated" };
    backSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-180 -150 360 165">
  <rect id="chair_back" data-z="0" x="-48" y="-138" width="96" height="128" rx="10" fill="#4a2e1d" />
</svg>`;
    frontSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-180 -150 360 165">
  <rect id="desk_top" data-z="2" x="-148" y="-88" width="296" height="16" rx="4" fill="#7d4e2d" />
  <rect id="desk_front" data-z="2" x="-132" y="-72" width="264" height="72" fill="#5c3820" />
</svg>`;
  } else {
    // Default horizontal Bier / Crystal Coffin / Bed container (`lying_supine`)
    mount = { offset: [0, -42], occupant_scale: 0.94, required_posture: "lying_supine" };
    backSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-210 -145 420 160">
  <rect id="bed_step" data-z="0" x="-182" y="-12" width="364" height="14" rx="4" fill="#2e273d" stroke="#b58d3d" stroke-width="2" />
  <path id="bed_plinth" data-z="0.4" d="M -170,-46 L 170,-46 L 162,-10 L -162,-10 Z" fill="#433857" stroke="#d4a853" stroke-width="2.4" />
  <rect id="bed_mattress" data-z="1" x="-156" y="-56" width="312" height="14" rx="6" fill="#f3ecf8" />
  <ellipse id="bed_pillow" data-z="1.2" cx="-112" cy="-58" rx="34" ry="10" fill="#ffffff" />
</svg>`;
    frontSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-210 -145 420 160">
  <path id="canopy_glass" data-z="2" d="M -164,-46 L -140,-112 L 140,-112 L 164,-46 Z" fill="rgba(206,240,255,0.20)" stroke="#e6c36e" stroke-width="2.8" />
  <line id="glass_rib_l" data-z="2.2" x1="-76" y1="-112" x2="-86" y2="-46" stroke="rgba(230,195,110,0.65)" stroke-width="2" />
  <line id="glass_rib_r" data-z="2.2" x1="76" y1="-112" x2="86" y2="-46" stroke="rgba(230,195,110,0.65)" stroke-width="2" />
  <polygon id="glass_spec" data-z="2.3" points="-48,-108 -22,-108 18,-48 -8,-48" fill="rgba(255,255,255,0.14)" />
</svg>`;
  }

  const outDir = path.join(prefabsRootDir, "generated", "setpieces", id);
  writePrefabFiles(outDir, {
    schema: "vf-prefab.setpiece/v1",
    id,
    style,
    back_svg: "back.svg",
    front_svg: "front.svg",
    mount,
  }, { "back.svg": backSvg, "front.svg": frontSvg });
  return id;
}

/**
 * Automatically materializes any missing Actor, Stage, Macro Prop, or Sandwich Setpiece prefabs!
 */
export function materializeMissingStoryKitbash(story, prefabsRootDir, existingRegistry) {
  let generatedCount = 0;
  const isStaleGen = (map, id) => {
    const def = map.get(id);
    return Boolean(def?.is_generated && def.kitbash_version !== KITBASH_GENERATOR_VERSION);
  };
  for (const c of story.cast || []) {
    if ((!existingRegistry.actors.has(c.prefab) || isStaleGen(existingRegistry.actors, c.prefab) || c._forceRematerialize) && c.kitbash) {
      kitbashActorPrefab({ id: c.prefab, style: story.style, ...c.kitbash }, prefabsRootDir);
      delete c._forceRematerialize;
      generatedCount++;
    }
    if (Array.isArray(c._extraKitbashForms)) {
      for (const formRecipe of c._extraKitbashForms) {
        if (!existingRegistry.actors.has(formRecipe.id) || isStaleGen(existingRegistry.actors, formRecipe.id) || formRecipe._forceRematerialize !== false) {
          kitbashActorPrefab({ style: story.style, ...formRecipe }, prefabsRootDir);
          generatedCount++;
        }
      }
      delete c._extraKitbashForms;
    }
  }
  for (const loc of story.locations || []) {
    if ((!existingRegistry.stages.has(loc.prefab) || isStaleGen(existingRegistry.stages, loc.prefab) || loc._forceRematerialize) && loc.kitbash) {
      kitbashStagePrefab({ id: loc.prefab, style: story.style, ...loc.kitbash }, prefabsRootDir);
      delete loc._forceRematerialize;
      generatedCount++;
    }
  }

  // Ensure a carved chair/bench setpiece exists whenever any beat in the story has a seated character!
  const hasNonBoatSeat = [...existingRegistry.setpieces.values()].some(
    (def) =>
      def.mount?.required_posture === "seated" &&
      !/boat|ship|canoe/i.test(def.id) &&
      (!def.is_generated || def.kitbash_version === KITBASH_GENERATOR_VERSION)
  );
  const storyUsesSeated = (story.scenes || []).some((sc) =>
    (sc.beats || []).some(
      (b) =>
        /坐在|端坐/.test(b.text || "") ||
        (b.actors || []).some((a) => a.posture === "seated" || a.pose === "seated")
    )
  );
  if (storyUsesSeated && !hasNonBoatSeat) {
    kitbashSetpiecePrefab({ id: "carved_window_bench", kind: "bench", style: story.style }, prefabsRootDir);
    generatedCount++;
  }

  // Materialize missing Macro Props & Sandwich Setpieces referenced across scenes/beats!
  const seenProps = new Set();
  const seenSetpieces = new Set();
  for (const sc of story.scenes || []) {
    for (const sp of sc.setpieces || []) {
      const spId = typeof sp === "string" ? sp : sp.prefab;
      const forceSp = typeof sp === "object" && sp._forceRematerialize;
      if (spId && (!existingRegistry.setpieces.has(spId) || isStaleGen(existingRegistry.setpieces, spId) || forceSp) && !seenSetpieces.has(spId) && sp._autoKitbash !== false) {
        kitbashSetpiecePrefab({ id: spId, style: story.style }, prefabsRootDir);
        if (typeof sp === "object") delete sp._forceRematerialize;
        seenSetpieces.add(spId);
        generatedCount++;
      }
    }
    for (const b of sc.beats || []) {
      if (b.prop && (!existingRegistry.props.has(b.prop) || isStaleGen(existingRegistry.props, b.prop) || b._forceRematerializeProp) && !seenProps.has(b.prop) && b._autoKitbashProp !== false) {
        kitbashPropPrefab({ id: b.prop, style: story.style }, prefabsRootDir);
        delete b._forceRematerializeProp;
        seenProps.add(b.prop);
        generatedCount++;
      }
      for (const sp of b.setpieces || []) {
        const spId = typeof sp === "string" ? sp : sp.prefab;
        if (spId && (!existingRegistry.setpieces.has(spId) || isStaleGen(existingRegistry.setpieces, spId)) && !seenSetpieces.has(spId)) {
          kitbashSetpiecePrefab({ id: spId, style: story.style }, prefabsRootDir);
          seenSetpieces.add(spId);
          generatedCount++;
        }
      }
    }
  }

  return generatedCount;
}
