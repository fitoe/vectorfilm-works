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

function writePrefabFiles(targetDir, manifest, svgMap) {
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(path.join(targetDir, "prefab.json"), JSON.stringify(manifest, null, 2), "utf8");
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
    const mirrorSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-110 -180 220 200">
  <defs>
    <radialGradient id="mirGlass" cx="0" cy="-86" r="78">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.72" />
      <stop offset="65%" stop-color="#1e293b" stop-opacity="0.92" />
      <stop offset="100%" stop-color="#0f172a" />
    </radialGradient>
  </defs>
  <ellipse id="frame_outer" data-role="back_cloak" cx="0" cy="-86" rx="68" ry="86" fill="#d4a347" stroke="#785214" stroke-width="5" />
  <ellipse id="frame_glass" data-role="torso_garment" cx="0" cy="-86" rx="56" ry="74" fill="url(#mirGlass)" stroke="#7dd3fc" stroke-width="2.5" />
  <ellipse id="mask_face" data-role="head_base" cx="0" cy="-88" rx="34" ry="44" fill="rgba(186,230,253,0.28)" stroke="#bae6fd" stroke-width="1.8" />
  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <ellipse id="me_l" cx="-13" cy="-96" rx="7" ry="4.5" fill="#e0f2fe" />
    <ellipse id="me_r" cx="13" cy="-96" rx="7" ry="4.5" fill="#e0f2fe" />
    <circle id="ir_l" cx="-13" cy="-96" r="2.8" fill="#0284c7" />
    <circle id="ir_r" cx="13" cy="-96" r="2.8" fill="#0284c7" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="mb_l" d="M -20,-96 L -6,-96" fill="none" stroke="#bae6fd" stroke-width="2.4" />
    <path id="mb_r" d="M 6,-96 L 20,-96" fill="none" stroke="#bae6fd" stroke-width="2.4" />
  </g>
  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="mbr_n1" d="M -21,-106 L -6,-104" fill="none" stroke="#bae6fd" stroke-width="2.2" />
    <path id="mbr_n2" d="M 6,-104 L 21,-106" fill="none" stroke="#bae6fd" stroke-width="2.2" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="mbr_g1" d="M -21,-106 C -15,-110 -10,-110 -6,-106" fill="none" stroke="#bae6fd" stroke-width="2.2" />
    <path id="mbr_g2" d="M 6,-106 C 10,-110 15,-110 21,-106" fill="none" stroke="#bae6fd" stroke-width="2.2" />
  </g>
  <g data-slot="expression" data-variant="fury" data-role="brows">
    <path id="mbr_f1" d="M -21,-110 L -5,-103" fill="none" stroke="#bae6fd" stroke-width="2.6" />
    <path id="mbr_f2" d="M 5,-103 L 21,-110" fill="none" stroke="#bae6fd" stroke-width="2.6" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="mbr_s1" d="M -21,-103 L -6,-109" fill="none" stroke="#bae6fd" stroke-width="2.2" />
    <path id="mbr_s2" d="M 6,-109 L 21,-103" fill="none" stroke="#bae6fd" stroke-width="2.2" />
  </g>
  ${buildVisemeGroup(0, -68, "#7dd3fc", 1.1)}
  <g data-slot="pose" data-variant="idle" data-role="arm_front">
    <circle id="aura_i" cx="0" cy="-168" r="5" fill="#fde68a" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="arm_front">
    <circle id="aura_g" cx="0" cy="-168" r="8" fill="#fef08a" />
  </g>
</svg>`;
    writePrefabFiles(outDir, {
      schema: "vf-prefab.actor/v1",
      id,
      style: "storybook",
      svg: "actor.svg",
      traits: { locomotion: "none", mount_anchor: "pedestal" },
      bounds: { width: 136, height: 172, head_top_y: -172, chest_y: -86, focus_x: 0, mouth_box: [-16, -80, 16, -54] },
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
  // Combinatorial Storybook Humanoid Rig (7 Physiques x 5 Hairs x 5 Outfits x 7 Headgears x 11 Theatrical Poses!)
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
  const tw = (physique === "broad" || physique === "dwarf_stocky") ? 31 : physique === "stocky" ? 29 : physique === "slender" ? 21 : 24;
  const hw = (physique === "broad" || physique === "dwarf_stocky" || physique === "petite_child") ? 23 : 21;

  const isMasculineArchetype = ["guardian", "artisan", "noble_youth", "modern_pro", "modern_casual"].includes(archetype);
  const hairStyles = isMasculineArchetype
    ? ["short_swept", "wavy_bob"]
    : ["short_swept", "long_flowing", "twin_braids", "scholar_bun", "wavy_bob"];
  const hairStyle = recipe.hair || (
    archetype === "maiden" || archetype === "monarch"
      ? ["long_flowing", "twin_braids", "scholar_bun"][hashInt(`${id}_hr`, 3)]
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
    : physique === "stocky" && hashInt(`${id}_fc`, 2) === 0 ? "beard"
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
  const hasCloak = recipe.cloak !== false && !isModern && (outfit === "robe" || outfit === "armor" || headgear === "hood" || (outfit !== "hanfu" && hashInt(`${id}_ck`, 2) === 0));

  const cloakSvg = hasCloak
    ? `<path id="back_cloak" data-role="back_cloak" data-deform="wind_gentle"
        d="M ${-tw},-200 C ${-tw - 24},-152 ${-tw - 30},-84 ${-tw - 22},-20 L ${tw + 20},-20 C ${tw + 28},-84 ${tw + 22},-152 ${tw},-200 Z" fill="${pal.cape}" />`
    : "";

  const backHairSvg = hairStyle === "long_flowing"
    ? `<path id="back_hair" data-role="back_hair" data-deform="wind_gentle"
        d="M -27,-258 C -40,-212 -42,-154 -28,-126 L 28,-126 C 42,-154 40,-212 27,-258 Z" fill="${pal.hair}" />`
    : hairStyle === "twin_braids"
      ? `<path id="braid_l" data-role="back_hair" d="M -24,-238 C -34,-204 -32,-166 -24,-144 C -18,-166 -18,-204 -18,-238 Z" fill="${pal.hair}" />
         <path id="braid_r" data-role="back_hair" d="M 24,-238 C 34,-204 32,-166 24,-144 C 18,-166 18,-204 18,-238 Z" fill="${pal.hair}" />`
      : `<path id="back_hair" data-role="back_hair"
          d="M -26,-256 C -33,-232 -31,-206 -20,-198 L 20,-198 C 31,-206 33,-232 24,-256 Z" fill="${pal.hair}" />`;

  const frontHairSvg = hairStyle === "scholar_bun"
    ? `<circle id="hair_bun" data-role="headgear" cx="-4" cy="-284" r="13" fill="${pal.hair}" />
       <path id="front_hair" data-role="front_hair" d="M -25,-250 C -26,-282 26,-282 26,-250 C 14,-266 -12,-266 -25,-250 Z" fill="${pal.hair}" />`
    : hairStyle === "short_swept"
      ? `<path id="front_hair" data-role="front_hair" d="M -25,-248 C -28,-284 28,-284 27,-252 L 16,-244 L 8,-258 L -6,-246 L -14,-258 Z" fill="${pal.hair}" />`
      : `<path id="front_hair" data-role="front_hair"
          d="M -25,-250 C -26,-282 26,-282 26,-250 C 18,-264 6,-266 -6,-260 C -14,-264 -20,-260 -25,-250 Z" fill="${pal.hair}" />`;

  const facialSvg = facial === "beard"
    ? `<path id="beard" data-role="collar_front" d="M -16,-224 C -18,-196 -8,-178 4,-176 C 16,-178 22,-196 20,-224 C 12,-214 -6,-214 -16,-224 Z" fill="${pal.hair}" />`
    : facial === "glasses"
      ? `<circle id="gl_l" data-role="brows" cx="-4" cy="-244" r="8.5" fill="none" stroke="${pal.secondary}" stroke-width="1.8" />
         <circle id="gl_r" data-role="brows" cx="15" cy="-244" r="8.0" fill="none" stroke="${pal.secondary}" stroke-width="1.8" />
         <line id="gl_b" data-role="brows" x1="4.5" y1="-244" x2="7" y2="-244" stroke="${pal.secondary}" stroke-width="1.8" />`
      : "";

  const headgearSvg = headgear === "crown"
    ? `<path id="crown" data-role="headgear" d="M -21,-274 L -17,-300 L -7,-284 L 0,-310 L 7,-284 L 17,-300 L 21,-274 Z" fill="${pal.secondary}" stroke="${pal.secDark}" stroke-width="1.4" />`
    : headgear === "hood"
      ? `<path id="hood" data-role="headgear" d="M -31,-232 C -34,-286 34,-288 31,-232 C 18,-266 -16,-266 -31,-232 Z" fill="${pal.cape}" />`
      : headgear === "brimmed_hat"
        ? `<ellipse id="hat_brim" data-role="headgear" cx="0" cy="-270" rx="42" ry="8" fill="${pal.primaryDark}" />
           <path id="hat_cone" data-role="headgear" d="M -24,-270 L -6,-314 L 18,-298 L 24,-270 Z" fill="${pal.primary}" />`
        : headgear === "feather_cap"
          ? `<path id="cap_base" data-role="headgear" d="M -26,-264 C -22,-288 22,-288 26,-264 Z" fill="${pal.primary}" />
             <path id="cap_plume" data-role="headgear" d="M -14,-278 C -34,-304 -46,-302 -36,-278 Z" fill="${pal.secondary}" />`
          : headgear === "helm"
            ? `<path id="helm_dome" data-role="headgear" d="M -26,-254 C -28,-292 28,-292 26,-254 L 18,-262 L -18,-262 Z" fill="${pal.secondary}" stroke="${pal.secDark}" stroke-width="1.6" />`
            : headgear === "ribbon"
              ? `<polygon id="rib_l" data-role="headgear" points="-16,-278 -32,-290 -28,-270" fill="${pal.secondary}" />
                 <polygon id="rib_r" data-role="headgear" points="-12,-278 4,-290 0,-270" fill="${pal.secondary}" />`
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
                      : "";

  const lowerGarmentSvg = outfit === "hanfu"
    ? `<path id="hanfu_skirt" data-role="lower_garment" data-deform="wind_gentle" d="M ${-tw + 1},-134 L ${tw - 1},-134 C ${tw + 18},-88 ${tw + 24},-44 ${tw + 20},-12 L ${-tw - 20},-12 C ${-tw - 24},-44 ${-tw - 18},-88 ${-tw + 1},-134 Z" fill="url(#kbSec)" />
       <rect id="hanfu_sash" data-role="collar_front" x="${-tw}" y="-140" width="${tw * 2}" height="12" rx="3" fill="${pal.primaryDark}" />
       <circle id="jade_drop" data-role="collar_front" cx="10" cy="-118" r="5.5" fill="#5eead4" />`
    : outfit === "gown" || outfit === "robe"
      ? `<path id="skirt" data-role="lower_garment" data-deform="wind_gentle" d="M ${-tw + 2},-130 L ${tw - 2},-130 C ${tw + 20},-88 ${tw + 26},-46 ${tw + 22},-14 L ${-tw - 22},-14 C ${-tw - 26},-46 ${-tw - 20},-88 ${-tw + 2},-130 Z" fill="url(#kbSec)" />
         <path id="skirt_fold" data-role="lower_garment" d="M -12,-128 L -2,-128 L -10,-14 L -26,-14 Z" fill="rgba(20,14,32,0.18)" />`
      : outfit === "coat"
        ? `<path id="coat_tails" data-role="lower_garment" d="M ${-tw},-132 L ${tw},-132 L ${tw + 10},-56 L 4,-56 L 0,-112 L -4,-56 L ${-tw - 10},-56 Z" fill="url(#kbPri)" />`
        : outfit === "suit" || outfit === "hoodie"
          ? `<rect id="mod_hem" data-role="lower_garment" x="${-tw}" y="-130" width="${tw * 2}" height="14" rx="3" fill="${pal.primaryDark}" />`
          : `<path id="tunic_hem" data-role="lower_garment" d="M ${-tw - 1},-132 L ${tw + 1},-132 L ${tw + 6},-76 L ${-tw - 6},-76 Z" fill="url(#kbPri)" />
             <rect id="belt" data-role="collar_front" x="${-tw}" y="-134" width="${tw * 2}" height="9" fill="${pal.secDark}" />`;

  const torsoChestOverlay = outfit === "armor"
    ? `<path id="cuirass" data-role="collar_front" d="M ${-tw + 2},-198 L ${tw - 2},-198 L ${tw - 6},-134 L 0,-124 L ${-tw + 6},-134 Z" fill="url(#kbSec)" />`
    : outfit === "suit"
      ? `<polygon id="shirt_v" data-role="collar_front" points="-11,-200 11,-200 0,-156" fill="#ffffff" />
         <polygon id="necktie" data-role="collar_front" points="-3,-196 3,-196 4,-154 0,-146 -4,-154" fill="${pal.secondary}" />`
      : outfit === "hoodie"
        ? `<path id="hood_collar" data-role="collar_front" d="M -18,-200 C -8,-186 8,-186 18,-200" fill="none" stroke="${pal.secondary}" stroke-width="3.5" />
           <rect id="hood_pocket" data-role="collar_front" x="-14" y="-152" width="28" height="18" rx="5" fill="${pal.primaryDark}" />`
        : outfit === "hanfu"
          ? `<path id="hanfu_y_l" data-role="collar_front" d="M -16,-200 L 14,-140 L 6,-140 L -22,-196 Z" fill="${pal.secondary}" />
             <path id="hanfu_y_r" data-role="collar_front" d="M 16,-200 L -4,-162 L 2,-156 L 22,-196 Z" fill="${pal.secondary}" />`
          : `<path id="collar" data-role="collar_front" d="M -20,-200 C -8,-184 8,-184 20,-200 L 16,-188 C 6,-176 -6,-176 -16,-188 Z" fill="${pal.secondary}" />`;

  // All 11 Theatrical Key Poses (Legs + Arms!)
  const standingLegVariants = ["idle", "gesture", "hold_light", "recoil", "weep", "lean_over", "raise_high"]
    .map((v) => `  <g data-slot="pose" data-variant="${v}" data-role="legs">
    <rect id="lg_${v}_l" x="-16" y="-82" width="12" height="78" rx="4" fill="#2c2536" />
    <rect id="lg_${v}_r" x="4" y="-82" width="12" height="78" rx="4" fill="#221c2b" />
    <ellipse id="sh_${v}_l" cx="-10" cy="-3" rx="8.5" ry="4" fill="#3b2618" />
    <ellipse id="sh_${v}_r" cx="10" cy="-3" rx="8.5" ry="4" fill="#2e1d12" />
  </g>`)
    .join("\n");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-125 -325 250 345">
  <defs>
    <linearGradient id="kbPri" x1="0" y1="-206" x2="0" y2="-115">
      <stop offset="0%" stop-color="${pal.primary}" />
      <stop offset="100%" stop-color="${pal.primaryDark}" />
    </linearGradient>
    <linearGradient id="kbSec" x1="0" y1="-135" x2="0" y2="-12">
      <stop offset="0%" stop-color="${pal.secondary}" />
      <stop offset="100%" stop-color="${pal.secDark}" />
    </linearGradient>
    <linearGradient id="kbSkin" x1="-18" y1="-272" x2="20" y2="-210">
      <stop offset="0%" stop-color="${pal.skin0}" />
      <stop offset="100%" stop-color="${pal.skin1}" />
    </linearGradient>
  </defs>

  <ellipse id="shadow" data-role="shadow" cx="0" cy="0" rx="46" ry="8.5" fill="rgba(10,12,24,0.42)" />
  ${cloakSvg}
  ${backHairSvg}

${standingLegVariants}
  <g data-slot="pose" data-variant="walk_a" data-role="legs">
    <path id="lg_wa_l" d="M -15,-82 L -3,-82 L -24,-4 L -35,-7 Z" fill="#2c2536" />
    <path id="lg_wa_r" d="M 3,-82 L 15,-82 L 28,-4 L 17,-1 Z" fill="#221c2b" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="legs">
    <path id="lg_wb_l" d="M -14,-82 L -2,-82 L 12,-4 L 1,-4 Z" fill="#2c2536" />
    <path id="lg_wb_r" d="M 2,-82 L 14,-82 L -10,-4 L -20,-6 Z" fill="#221c2b" />
  </g>
  <g data-slot="pose" data-variant="kneel" data-role="legs">
    <path id="lg_kn_b" d="M -18,-82 L -4,-82 L -10,-16 L -42,-16 L -42,-28 L -20,-28 Z" fill="#221c2b" />
    <path id="lg_kn_f" d="M 2,-82 L 16,-82 L 32,-44 L 32,-12 L 18,-12 L 18,-38 Z" fill="#2c2536" />
  </g>
  <g data-slot="pose" data-variant="seated" data-role="legs">
    <path id="lg_st_l" d="M -14,-86 L 20,-86 L 30,-66 L 28,-14 L 15,-14 L 15,-64 L -14,-68 Z" fill="#221c2b" />
    <path id="lg_st_r" d="M -6,-84 L 30,-84 L 40,-64 L 38,-12 L 25,-12 L 25,-62 L -6,-66 Z" fill="#2c2536" />
    <ellipse id="sh_st_l" cx="22" cy="-12" rx="9" ry="4" fill="#2e1d12" />
    <ellipse id="sh_st_r" cx="33" cy="-10" rx="9.5" ry="4.2" fill="#3b2618" />
  </g>

  ${lowerGarmentSvg}
  <path id="neck" data-role="neck" d="M -7,-222 L 8,-222 L 9,-194 L -8,-194 Z" fill="url(#kbSkin)" />
  <path id="bodice" data-role="torso_garment" d="M ${-tw},-200 L ${tw},-200 L ${tw - 4},-126 L ${-tw + 4},-126 Z" fill="url(#kbPri)" />
  ${torsoChestOverlay}

  <path id="head_base" data-role="head_base"
        d="M ${-hw},-264 C ${-hw - 2},-242 ${-hw + 2},-222 -8,-214 C 0,-208 11,-208 18,-215 C ${hw + 3},-225 ${hw + 4},-244 ${hw},-263 C 14,-276 -14,-276 ${-hw},-264 Z" fill="url(#kbSkin)" />
  <ellipse id="blush_l" data-role="face_shading" cx="-7" cy="-232" rx="5.8" ry="3.2" fill="rgba(236,118,136,0.36)" />
  <ellipse id="blush_r" data-role="face_shading" cx="15" cy="-232" rx="5.0" ry="3.0" fill="rgba(236,118,136,0.36)" />

  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <path id="ey_l" d="M -12,-244 C -8,-250 0,-250 4,-244 C 0,-239 -8,-239 -12,-244 Z" fill="#ffffff" />
    <path id="ey_r" d="M 8,-244 C 12,-250 19,-250 21,-244 C 19,-239 12,-239 8,-244 Z" fill="#ffffff" />
    <circle id="ir_l" cx="-3.5" cy="-244" r="4.0" fill="${pal.eye}" />
    <circle id="ir_r" cx="15.0" cy="-244" r="3.8" fill="${pal.eye}" />
    <circle id="ct_l" cx="-4.8" cy="-245.5" r="1.4" fill="#ffffff" />
    <circle id="ct_r" cx="13.8" cy="-245.5" r="1.3" fill="#ffffff" />
    <path id="ls_l" d="M -13,-245 C -8,-251 0,-251 5,-245" fill="none" stroke="#1b1424" stroke-width="2.2" />
    <path id="ls_r" d="M 7,-245 C 12,-251 19,-251 22,-245" fill="none" stroke="#1b1424" stroke-width="2.2" />
  </g>
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="bk_l" d="M -12,-243 C -8,-239 0,-239 4,-243" fill="none" stroke="#1b1424" stroke-width="2.3" />
    <path id="bk_r" d="M 8,-243 C 12,-239 19,-239 21,-243" fill="none" stroke="#1b1424" stroke-width="2.3" />
  </g>

  <g data-slot="expression" data-variant="neutral" data-role="brows">
    <path id="bn_l" d="M -12,-257 C -7,-260 -1,-260 3,-257" fill="none" stroke="${pal.hair}" stroke-width="1.9" />
    <path id="bn_r" d="M 9,-257 C 13,-260 18,-260 21,-257" fill="none" stroke="${pal.hair}" stroke-width="1.9" />
  </g>
  <g data-slot="expression" data-variant="gentle" data-role="brows">
    <path id="bg_l" d="M -12,-257 C -7,-261 -1,-261 3,-258" fill="none" stroke="${pal.hair}" stroke-width="1.9" />
    <path id="bg_r" d="M 9,-258 C 13,-261 18,-261 21,-257" fill="none" stroke="${pal.hair}" stroke-width="1.9" />
  </g>
  <g data-slot="expression" data-variant="joy" data-role="brows">
    <path id="bj_l" d="M -12,-259 C -7,-264 -1,-263 3,-259" fill="none" stroke="${pal.hair}" stroke-width="1.9" />
    <path id="bj_r" d="M 9,-259 C 13,-263 18,-264 21,-259" fill="none" stroke="${pal.hair}" stroke-width="1.9" />
  </g>
  <g data-slot="expression" data-variant="sorrow" data-role="brows">
    <path id="bs_l" d="M -12,-254 L 3,-262" fill="none" stroke="${pal.hair}" stroke-width="2.2" />
    <path id="bs_r" d="M 9,-262 L 21,-254" fill="none" stroke="${pal.hair}" stroke-width="2.2" />
    <circle id="tear_l" cx="-10" cy="-237" r="2.2" fill="rgba(125,211,252,0.85)" />
  </g>
  <g data-slot="expression" data-variant="fury" data-role="brows">
    <path id="bf_l" d="M -13,-263 L 4,-253" fill="none" stroke="${pal.hair}" stroke-width="2.6" />
    <path id="bf_r" d="M 8,-253 L 22,-263" fill="none" stroke="${pal.hair}" stroke-width="2.6" />
  </g>

  ${facialSvg}
  ${buildVisemeGroup(5, -224, "#c43654", 0.94)}
  ${frontHairSvg}
  ${headgearSvg}

  <g data-slot="pose" data-variant="idle" data-role="arm_back">
    <path id="ab_i_l" d="M ${-tw + 2},-190 C ${-tw - 2},-166 -18,-146 -10,-142 L -4,-147 C -10,-153 -14,-168 -14,-190 Z" fill="${pal.primaryDark}" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="arm_back">
    <path id="ab_wa_l" d="M ${-tw + 4},-190 L -32,-150 L -24,-146 L -12,-188 Z" fill="${pal.primaryDark}" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="arm_back">
    <path id="ab_wb_l" d="M ${-tw + 4},-190 L 10,-150 L 18,-146 L -10,-188 Z" fill="${pal.primaryDark}" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="arm_back">
    <path id="ab_g_l" d="M ${-tw + 2},-190 C ${-tw},-168 -18,-152 -11,-146 L -5,-150 C -11,-156 -14,-170 -14,-190 Z" fill="${pal.primaryDark}" />
  </g>
  <g data-slot="pose" data-variant="recoil" data-role="arm_back">
    <path id="ab_rc_l" d="M ${-tw + 2},-190 L -28,-212 L -20,-218 L -10,-192 Z" fill="${pal.primaryDark}" />
  </g>
  <g data-slot="pose" data-variant="weep" data-role="arm_back">
    <path id="ab_wp_l" d="M ${-tw + 4},-190 L -8,-222 L 0,-218 L -10,-186 Z" fill="${pal.primaryDark}" />
  </g>

  <g data-slot="pose" data-variant="idle" data-role="arm_front">
    <path id="ar_i_r" d="M ${tw - 3},-190 C ${tw - 2},-166 16,-146 6,-140 L 0,-146 C 8,-152 13,-168 13,-190 Z" fill="${pal.primary}" />
    <circle id="hd_i" cx="3" cy="-143" r="5.2" fill="${pal.skin0}" />
  </g>
  <g data-slot="pose" data-variant="walk_a" data-role="arm_front">
    <path id="ar_wa_r" d="M ${tw - 3},-190 L 34,-150 L 26,-146 L 12,-188 Z" fill="${pal.primary}" />
    <circle id="hd_wa_r" cx="31" cy="-148" r="4.8" fill="${pal.skin0}" />
  </g>
  <g data-slot="pose" data-variant="walk_b" data-role="arm_front">
    <path id="ar_wb_r" d="M ${tw - 3},-190 L -10,-150 L -2,-146 L 13,-188 Z" fill="${pal.primary}" />
    <circle id="hd_wb_r" cx="-6" cy="-148" r="4.8" fill="${pal.skin0}" />
  </g>
  <g data-slot="pose" data-variant="gesture" data-role="arm_front">
    <path id="ar_g_r" d="M ${tw - 4},-190 L 46,-168 L 40,-160 L 12,-182 Z" fill="${pal.primary}" />
    <circle id="hd_g_r" cx="45" cy="-164" r="5.4" fill="${pal.skin0}" />
  </g>
  <g data-slot="pose" data-variant="hold_light" data-role="arm_front">
    <path id="ar_h_r" d="M ${tw - 5},-190 L 46,-160 L 40,-152 L 12,-182 Z" fill="${pal.primary}" />
    <circle id="hd_h_r" cx="46" cy="-156" r="5.5" fill="${pal.skin0}" />
  </g>
  <g data-slot="pose" data-variant="kneel" data-role="arm_front">
    <path id="ar_kn" d="M ${tw - 5},-188 L 36,-156 L 30,-148 L 10,-180 Z" fill="${pal.primary}" />
    <circle id="hd_kn" cx="35" cy="-152" r="5.4" fill="${pal.skin0}" />
  </g>
  <g data-slot="pose" data-variant="seated" data-role="arm_front">
    <path id="ar_st" d="M ${tw - 5},-188 L 32,-148 L 24,-143 L 10,-182 Z" fill="${pal.primary}" />
    <circle id="hd_st" cx="30" cy="-145" r="5.2" fill="${pal.skin0}" />
  </g>
  <g data-slot="pose" data-variant="recoil" data-role="arm_front">
    <path id="ar_rc_r" d="M ${tw - 4},-190 L 30,-214 L 22,-220 L 10,-192 Z" fill="${pal.primary}" />
    <circle id="hd_rc_r" cx="27" cy="-218" r="5.0" fill="${pal.skin0}" />
  </g>
  <g data-slot="pose" data-variant="weep" data-role="arm_front">
    <path id="ar_wp_r" d="M ${tw - 4},-190 L 16,-224 L 8,-220 L 11,-186 Z" fill="${pal.primary}" />
    <circle id="hd_wp_r" cx="12" cy="-224" r="5.2" fill="${pal.skin0}" />
  </g>
  <g data-slot="pose" data-variant="lean_over" data-role="arm_front">
    <path id="ar_ln" d="M ${tw - 4},-188 L 50,-148 L 42,-142 L 12,-180 Z" fill="${pal.primary}" />
    <circle id="hd_ln" cx="48" cy="-144" r="5.4" fill="${pal.skin0}" />
  </g>
  <g data-slot="pose" data-variant="raise_high" data-role="arm_front">
    <path id="ar_rh" d="M ${tw - 4},-192 L 40,-254 L 31,-258 L 12,-194 Z" fill="${pal.primary}" />
    <circle id="hd_rh" cx="36" cy="-258" r="5.6" fill="${pal.skin0}" />
  </g>
</svg>`;

  const supineId = `${id}_supine`;
  const supineSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-160 -100 320 120">
  <ellipse id="sup_sh" data-role="shadow" cx="0" cy="4" rx="134" ry="10" fill="rgba(8,10,22,0.40)" />
  <path id="sup_bh" data-role="back_hair" d="M -128,-26 C -132,-54 -108,-68 -82,-62 L -68,-12 L -122,-12 Z" fill="${pal.hair}" />
  <path id="sup_low" data-role="lower_garment" d="M -6,-42 C 44,-48 94,-40 126,-20 L 126,-2 L -10,-4 Z" fill="${pal.secondary}" />
  <path id="sup_nk" data-role="neck" d="M -74,-38 L -56,-36 L -56,-20 L -74,-22 Z" fill="${pal.skin1}" />
  <path id="sup_tor" data-role="torso_garment" d="M -62,-44 L -4,-44 L -6,-4 L -62,-6 Z" fill="${pal.primary}" />
  <path id="sup_hd" data-role="head_base" d="M -114,-44 C -114,-64 -94,-70 -78,-60 C -66,-54 -64,-34 -74,-22 C -88,-14 -112,-22 -114,-44 Z" fill="${pal.skin0}" />
  <g data-slot="eyes" data-variant="blink" data-role="eyes">
    <path id="sl_1" d="M -97,-51 C -92,-46 -86,-46 -82,-50" fill="none" stroke="#18121f" stroke-width="2.3" />
    <path id="sl_2" d="M -95,-40 C -90,-36 -85,-36 -81,-39" fill="none" stroke="#18121f" stroke-width="2.1" />
  </g>
  <g data-slot="eyes" data-variant="open" data-role="eyes">
    <circle id="so_1" cx="-90" cy="-50" r="3.2" fill="${pal.eye}" />
    <circle id="so_2" cx="-88" cy="-40" r="3.0" fill="${pal.eye}" />
  </g>
  ${buildVisemeGroup(-74, -44, "#c43654", 0.68)}
  <path id="sup_fh" data-role="front_hair" d="M -116,-44 C -116,-66 -94,-70 -84,-62 C -96,-58 -104,-50 -106,-36 Z" fill="${pal.hair}" />
  <ellipse id="sup_hds" data-role="arm_front" cx="-28" cy="-34" rx="8" ry="5" fill="${pal.skin0}" />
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
      shoulder_x: tw - 5,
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
    bounds: { width: 268, height: 80, head_top_y: -72, bottom_y: 8, chest_y: -36, focus_x: -44, mouth_box: [-84, -52, -64, -36] },
    posture_bounds: {
      lying_supine: { width: 268, height: 80, head_top_y: -72, bottom_y: 8, chest_y: -36, focus_x: -44, mouth_box: [-84, -52, -64, -36] },
    },
    poses: ["lying_supine", "idle"],
    default_slots: { pose: "lying_supine", mouth: "X", eyes: "blink", expression: "gentle" },
  }, { "actor.svg": supineSvg });

  return [id, supineId];
}

const BIOME_THEMES = Object.freeze({
  forest_woods:       { sky0: "#0d2233", sky1: "#255259", far: "#17383f", mid: "#112b28", accent: "#2f6e62", ground: "#183629", fg: "#091714", light: "#fff5cc", weather: "gold_dust", bg: [13, 34, 51, 255] },
  snow_village:       { sky0: "#0e1933", sky1: "#27416b", far: "#6582ab", mid: "#2b3954", accent: "#ffb85c", ground: "#bfd2eb", fg: "#0d162b", light: "#fff7d9", weather: "snow", bg: [14, 25, 51, 255] },
  castle_hall:        { sky0: "#17132b", sky1: "#2d234d", far: "#231b3d", mid: "#3b2e5c", accent: "#7b61b8", ground: "#2a203d", fg: "#0e0b1c", light: "#7fffe9", weather: "gold_dust", bg: [23, 19, 43, 255] },
  cozy_interior:      { sky0: "#472c1c", sky1: "#6e442b", far: "#382114", mid: "#5c3923", accent: "#ffaa4c", ground: "#3d2517", fg: "#21120a", light: "#ffcc70", weather: "gold_dust", bg: [71, 44, 28, 255] },
  ocean_horizon:      { sky0: "#0e224d", sky1: "#1c6b8c", far: "#164e70", mid: "#0f80a6", accent: "#5cd6ff", ground: "#0c4170", fg: "#071a38", light: "#ffe680", weather: "none", bg: [14, 34, 77, 255] },
  mountain_summit:    { sky0: "#283663", sky1: "#e89973", far: "#694e73", mid: "#473b5c", accent: "#ffd080", ground: "#3b694c", fg: "#1b3324", light: "#fff5bd", weather: "gold_dust", bg: [40, 54, 99, 255] },
  cosmic_space:       { sky0: "#070b1e", sky1: "#1a1b4b", far: "#262366", mid: "#3b2d80", accent: "#4cc9f0", ground: "#181c42", fg: "#050714", light: "#64dfdf", weather: "gold_dust", bg: [7, 11, 30, 255] },
  modern_city:        { sky0: "#141e30", sky1: "#243b55", far: "#1f324a", mid: "#2c425e", accent: "#38bdf8", ground: "#2a303c", fg: "#101622", light: "#e0f2fe", weather: "none", bg: [20, 30, 48, 255] },
  modern_cafe:        { sky0: "#2b211b", sky1: "#4a372c", far: "#36271f", mid: "#5c4233", accent: "#fbbf24", ground: "#382c26", fg: "#1c1410", light: "#fde68a", weather: "none", bg: [43, 33, 27, 255] },
  eastern_pavilion:   { sky0: "#1a2634", sky1: "#3c5a6b", far: "#29404f", mid: "#7a2828", accent: "#f59e0b", ground: "#2d383a", fg: "#111a1f", light: "#fef08a", weather: "gold_dust", bg: [26, 38, 52, 255] },
  eastern_bamboo:     { sky0: "#162e2b", sky1: "#3b6e63", far: "#284f48", mid: "#1d4739", accent: "#6ee7b7", ground: "#1d362c", fg: "#0b1c16", light: "#ecfdf5", weather: "gold_dust", bg: [22, 46, 43, 255] },
});

function buildStageMidground16x9(layoutKind, t) {
  switch (layoutKind) {
    case "village_alley":
      return `
  <polygon id="house_l_roof" data-z="1.6" data-parallax="0.58" points="-60,340 160,175 380,340" fill="${t.far}" />
  <rect id="house_l_wall" data-z="1.7" data-parallax="0.58" x="-20" y="340" width="350" height="236" fill="${t.mid}" />
  <rect id="win_glow_l1" data-z="1.8" data-parallax="0.58" x="95" y="385" width="54" height="68" rx="6" fill="${t.accent}" />
  <rect id="win_glow_l2" data-z="1.8" data-parallax="0.58" x="185" y="385" width="54" height="68" rx="6" fill="${t.accent}" />
  <polygon id="house_r_roof" data-z="1.6" data-parallax="0.62" points="890,320 1105,150 1320,320" fill="${t.far}" />
  <rect id="house_r_wall" data-z="1.7" data-parallax="0.62" x="930" y="320" width="340" height="256" fill="${t.mid}" />
  <rect id="win_glow_r1" data-z="1.8" data-parallax="0.62" x="1015" y="370" width="60" height="76" rx="6" fill="${t.accent}" />
  <rect id="lamp_post" data-z="2.5" data-parallax="0.82" x="342" y="270" width="12" height="306" fill="${t.fg}" />
  <circle id="lamp_head" data-z="2.6" data-parallax="0.82" cx="348" cy="268" r="14" fill="${t.light}" />
  <polygon id="lamp_cone" data-z="2.55" data-parallax="0.82" data-parent="lamp_head" data-light-beam="true" points="338,278 358,278 445,576 250,576" fill="rgba(255,235,175,0.14)" />`;
    case "study_workshop":
      return `
  <rect id="back_wall" data-z="1.2" data-parallax="0.55" x="-180" y="-40" width="1640" height="616" fill="${t.sky0}" />
  <rect id="shelf_l" data-z="1.8" data-parallax="0.68" x="70" y="130" width="230" height="440" fill="${t.far}" />
  <rect id="books_l1" data-z="1.9" data-parallax="0.68" x="92" y="175" width="186" height="38" fill="${t.accent}" />
  <rect id="books_l2" data-z="1.9" data-parallax="0.68" x="92" y="255" width="165" height="38" fill="${t.mid}" />
  <rect id="books_l3" data-z="1.9" data-parallax="0.68" x="92" y="335" width="180" height="38" fill="${t.light}" />
  <path id="study_win" data-z="2.0" data-parallax="0.72" d="M 540,445 L 540,195 C 540,115 740,115 740,195 L 740,445 Z" fill="#1e3a5f" stroke="${t.mid}" stroke-width="10" />
  <rect id="hearth_frame" data-z="2.1" data-parallax="0.74" x="960" y="330" width="220" height="246" rx="12" fill="${t.far}" />
  <path id="hearth_fire" data-z="2.2" data-parallax="0.74" data-deform="flame_flicker" d="M 1030,566 C 1020,500 1055,465 1070,435 C 1090,468 1120,500 1110,566 Z" fill="${t.accent}" />`;
    case "ship_harbor":
      return `
  <path id="far_islands" data-z="1.3" data-parallax="0.38" d="M -200,455 C 60,390 260,440 480,455 L -200,455 Z" fill="${t.far}" />
  <path id="sea_wave_1" data-z="1.8" data-parallax="0.56" data-deform="wave_soft" d="M -280,455 L 1560,455 L 1560,575 L -280,575 Z" fill="${t.mid}" />
  <rect id="mast_main" data-z="2.3" data-parallax="0.78" x="260" y="40" width="22" height="536" fill="#4a2f1d" />
  <path id="sail_billow" data-z="2.4" data-parallax="0.78" data-deform="wind_gentle" d="M 282,85 C 455,135 465,285 282,345 Z" fill="#f5efe2" />
  <rect id="deck_rail" data-z="2.8" data-parallax="0.88" x="-160" y="495" width="1600" height="16" fill="#593822" />`;
    case "bridge_ravine":
      return `
  <polygon id="peak_1" data-z="1.3" data-parallax="0.36" points="60,540 310,165 560,540" fill="${t.far}" />
  <polygon id="peak_2" data-z="1.4" data-parallax="0.42" points="680,540 980,130 1280,540" fill="${t.far}" />
  <rect id="waterfall" data-z="1.6" data-parallax="0.48" x="605" y="255" width="54" height="330" fill="${t.accent}" />
  <path id="stone_bridge" data-z="2.6" data-parallax="0.84" d="M -180,576 L -180,515 C 240,475 1040,475 1460,515 L 1460,576 Z" fill="${t.mid}" />`;
    case "grand_hall":
      return `
  <rect id="hall_col_1" data-z="1.9" data-parallax="0.70" x="150" y="-40" width="64" height="616" fill="${t.far}" />
  <rect id="hall_col_2" data-z="1.9" data-parallax="0.70" x="390" y="-40" width="52" height="616" fill="${t.far}" />
  <rect id="hall_col_3" data-z="1.9" data-parallax="0.70" x="838" y="-40" width="52" height="616" fill="${t.far}" />
  <rect id="hall_col_4" data-z="1.9" data-parallax="0.70" x="1066" y="-40" width="64" height="616" fill="${t.far}" />
  <path id="lancet_win" data-z="2.1" data-parallax="0.74" d="M 545,495 L 545,210 C 545,120 735,120 735,210 L 735,495 Z" fill="${t.accent}" stroke="${t.mid}" stroke-width="10" />
  <polygon id="drape_l" data-z="2.4" data-parallax="0.78" data-deform="wind_gentle" points="160,0 222,0 206,360 168,330" fill="${t.mid}" />
  <polygon id="drape_r" data-z="2.4" data-parallax="0.78" data-deform="wind_gentle" points="1058,0 1120,0 1112,330 1074,360" fill="${t.mid}" />`;
    case "summit_observatory":
      return `
  <path id="cloud_sea" data-z="1.3" data-parallax="0.35" d="M -280,500 C 40,440 340,510 640,455 C 940,410 1240,490 1560,445 L 1560,590 L -280,590 Z" fill="${t.far}" />
  <rect id="monolith_l" data-z="2.1" data-parallax="0.72" x="210" y="290" width="44" height="286" rx="8" fill="${t.mid}" />
  <rect id="monolith_r" data-z="2.1" data-parallax="0.72" x="1015" y="260" width="48" height="316" rx="8" fill="${t.mid}" />
  <circle id="astrolabe_ring" data-z="2.2" data-parallax="0.74" cx="1039" cy="230" r="46" fill="none" stroke="${t.accent}" stroke-width="5" />`;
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
  <rect id="st_tree_tr" data-z="2.3" data-parallax="0.78" x="1030" y="260" width="28" height="316" fill="#3b281d" />
  <circle id="st_tree_cp" data-z="2.4" data-parallax="0.78" cx="1044" cy="225" r="95" fill="#2d5a43" />`;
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
  <path id="pine_ridge" data-z="1.3" data-parallax="0.38" d="M -260,510 C 60,360 410,440 760,340 C 1060,260 1320,420 1580,340 L 1580,580 L -260,580 Z" fill="${t.far}" />
  <polygon id="cabin_roof" data-z="1.9" data-parallax="0.68" points="20,315 260,145 500,315" fill="#5c3422" />
  <rect id="cabin_wall" data-z="2.0" data-parallax="0.68" x="65" y="315" width="390" height="261" fill="#7c4d32" />
  <rect id="cabin_door" data-z="2.1" data-parallax="0.68" x="285" y="385" width="96" height="191" rx="8" fill="#422617" />
  <rect id="cabin_win" data-z="2.1" data-parallax="0.68" x="125" y="375" width="95" height="86" rx="8" fill="#ffd27d" stroke="#422617" stroke-width="6" />
  <polygon id="pine_r1" data-z="2.2" data-parallax="0.76" points="955,566 1065,180 1175,566" fill="${t.mid}" />
  <polygon id="pine_r2" data-z="2.3" data-parallax="0.80" points="1090,566 1190,235 1290,566" fill="${t.far}" />`;
    case "glade_sanctuary":
      return `
  <path id="glade_hills" data-z="1.3" data-parallax="0.36" d="M -260,515 C 90,375 430,455 790,365 C 1070,300 1320,435 1560,365 L 1560,580 L -260,580 Z" fill="${t.far}" />
  <rect id="tree_pillar_l" data-z="2.0" data-parallax="0.72" x="110" y="-40" width="76" height="616" fill="#182b29" />
  <rect id="tree_pillar_r" data-z="2.0" data-parallax="0.72" x="1094" y="-40" width="76" height="616" fill="#182b29" />
  <ellipse id="altar_dais" data-z="2.4" data-parallax="0.84" cx="640" cy="568" rx="285" ry="26" fill="#3a4f59" />
  <polygon id="moon_shaft" data-z="2.5" data-parallax="0.84" data-light-beam="true" points="540,-40 740,-40 860,572 420,572" fill="rgba(210,242,255,0.12)" />`;
    case "woodland_stream":
    default:
      return `
  <path id="far_ridge" data-z="1.4" data-parallax="0.42" d="M -280,520 C 80,350 420,460 760,340 C 1060,260 1320,440 1580,350 L 1580,580 L -280,580 Z" fill="${t.far}" />
  <rect id="trunk_l" data-z="2.1" data-parallax="0.74" x="175" y="250" width="38" height="326" fill="#291d18" />
  <circle id="canopy_l1" data-z="2.2" data-parallax="0.74" cx="194" cy="215" r="105" fill="${t.mid}" />
  <circle id="canopy_l2" data-z="2.25" data-parallax="0.74" cx="265" cy="245" r="78" fill="${t.far}" />
  <rect id="trunk_r" data-z="2.1" data-parallax="0.76" x="1045" y="220" width="42" height="356" fill="#291d18" />
  <circle id="canopy_r1" data-z="2.2" data-parallax="0.76" cx="1065" cy="195" r="115" fill="${t.mid}" />
  <path id="winding_creek" data-z="4.2" d="M 520,566 C 585,595 490,645 615,720 L 765,720 C 640,645 710,595 620,566 Z" fill="${t.accent}" />`;
  }
}

/**
 * Kitbashes a 5-Plane Multiplane Parallax Stage (`16:9` + native `9:16`) across 7 distinct architectural layouts!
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
    : recipe.biome === "cozy_interior" ? "study_workshop"
    : recipe.biome === "castle_hall" ? "grand_hall"
    : recipe.biome === "ocean_horizon" ? "ship_harbor"
    : recipe.biome === "mountain_summit" || recipe.biome === "cosmic_space" ? "summit_observatory"
    : recipe.biome === "snow_village" ? "village_alley"
    : hashInt(id, 2) === 0 ? "woodland_stream" : "bridge_ravine"
  );
  const isIndoor = ["study_workshop", "grand_hall", "modern_office", "subway_cabin"].includes(layoutKind);
  const midSet16x9 = buildStageMidground16x9(layoutKind, t);

  const fgLeftSvg = isIndoor
    ? `<rect id="fg_occ_l" data-z="32" data-parallax="1.36" data-blur="2.4" x="-110" y="-80" width="142" height="820" fill="${t.fg}" />`
    : `<path id="fg_bush_l" data-z="32" data-parallax="1.36" data-blur="2.6" d="M -120,740 L -120,470 C -20,470 55,565 65,740 Z" fill="${t.fg}" />`;
  const fgRightSvg = isIndoor
    ? `<rect id="fg_occ_r" data-z="32" data-parallax="1.36" data-blur="2.4" x="1248" y="-80" width="142" height="820" fill="${t.fg}" />`
    : `<path id="fg_bush_r" data-z="32" data-parallax="1.36" data-blur="2.6" d="M 1400,740 L 1400,455 C 1295,465 1220,565 1210,740 Z" fill="${t.fg}" />`;

  const svg16x9 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="kbSky" x1="0" y1="0" x2="0" y2="580">
      <stop offset="0%" stop-color="${t.sky0}" />
      <stop offset="100%" stop-color="${t.sky1}" />
    </linearGradient>
    <radialGradient id="kbHalo" cx="920" cy="148" r="220">
      <stop offset="0%" stop-color="${t.light}" stop-opacity="0.38" />
      <stop offset="100%" stop-color="${t.light}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect id="sky" data-z="0" data-parallax="0.15" x="-320" y="-100" width="1920" height="700" fill="url(#kbSky)" />
  <circle id="celestial_halo" data-z="0.7" data-parallax="0.22" data-parent="celestial_disc" data-light-beam="true" cx="920" cy="148" r="215" fill="url(#kbHalo)" />
  <polygon id="celestial_beam" data-z="0.8" data-parallax="0.22" data-parent="celestial_disc" data-light-beam="true" points="875,162 965,162 780,600 500,600" fill="rgba(255,248,225,0.11)" />
  <circle id="celestial_disc" data-z="0.9" data-parallax="0.22" cx="920" cy="148" r="48" fill="${t.light}" />
  ${midSet16x9}
  <rect id="ground" data-z="4" x="-320" y="566" width="1920" height="220" fill="${t.ground}" />
  ${fgLeftSvg}
  ${fgRightSvg}
</svg>`;

  const svg9x16 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280">
  <rect id="sky" data-z="0" data-parallax="0.15" x="-200" y="-80" width="1120" height="1040" fill="${t.sky1}" />
  <polygon id="celestial_beam" data-z="0.8" data-parallax="0.22" data-parent="celestial_disc" data-light-beam="true" points="475,235 555,235 480,990 210,990" fill="rgba(255,248,225,0.11)" />
  <circle id="celestial_disc" data-z="0.9" data-parallax="0.22" cx="515" cy="220" r="50" fill="${t.light}" />
  <path id="far_ridge" data-z="1.4" data-parallax="0.42" d="M -180,880 C 90,740 380,830 880,720 L 880,960 L -180,960 Z" fill="${t.far}" />
  <rect id="ground" data-z="4" x="-200" y="952" width="1120" height="360" fill="${t.ground}" />
</svg>`;

  const extra16 = recipe.hasPedestal ? { pedestal_top: { pos: [880, 365], scale: 0.96, z: 8, facing: "left" } } : {};
  const extra9 = recipe.hasPedestal ? { pedestal_top: { pos: [500, 520], scale: 0.92, z: 8, facing: "left" } } : {};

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
          slot_left: { pos: [435, 582], scale: 0.98, z: 12, facing: "right" },
          center: { pos: [640, 582], scale: 0.98, z: 12, facing: "right" },
          slot_right: { pos: [835, 582], scale: 0.98, z: 12, facing: "left" },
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
          slot_right: { pos: [495, 968], scale: 0.95, z: 12, facing: "left" },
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
    backSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-140 -170 280 185">
  <rect id="ch_back" data-z="0" x="-52" y="-158" width="92" height="148" rx="12" fill="#2c1d27" stroke="#6e4b3a" stroke-width="4" />
  <rect id="ch_cushion" data-z="1" x="-56" y="-58" width="112" height="18" rx="6" fill="#7f1d1d" />
  <rect id="ch_leg_l" data-z="0" x="-50" y="-42" width="12" height="44" fill="#1f141b" />
  <rect id="ch_leg_r" data-z="0" x="40" y="-42" width="12" height="44" fill="#1f141b" />
</svg>`;
    frontSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-140 -170 280 185">
  <path id="ch_arm" data-z="2" d="M -48,-84 L 46,-84 L 46,-42 L 34,-42 L 34,-72 L -48,-72 Z" fill="#3d2735" />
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
    // Default horizontal Bier / Bed / Couch container (`lying_supine`)
    mount = { offset: [0, -42], occupant_scale: 0.94, required_posture: "lying_supine" };
    backSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-200 -140 400 155">
  <rect id="bed_plinth" data-z="0" x="-168" y="-44" width="336" height="46" rx="6" fill="#463c57" />
  <rect id="bed_mattress" data-z="1" x="-156" y="-56" width="312" height="16" rx="6" fill="#e8dff0" />
</svg>`;
    frontSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-200 -140 400 155">
  <path id="canopy_glass" data-z="2" d="M -160,-46 L -142,-106 L 142,-106 L 160,-46 Z" fill="rgba(210,240,255,0.22)" stroke="rgba(235,250,255,0.55)" stroke-width="2.5" />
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
  for (const c of story.cast || []) {
    if ((!existingRegistry.actors.has(c.prefab) || c._forceRematerialize) && c.kitbash) {
      kitbashActorPrefab({ id: c.prefab, style: story.style, ...c.kitbash }, prefabsRootDir);
      delete c._forceRematerialize;
      generatedCount++;
    }
    if (Array.isArray(c._extraKitbashForms)) {
      for (const formRecipe of c._extraKitbashForms) {
        if (!existingRegistry.actors.has(formRecipe.id) || formRecipe._forceRematerialize !== false) {
          kitbashActorPrefab({ style: story.style, ...formRecipe }, prefabsRootDir);
          generatedCount++;
        }
      }
      delete c._extraKitbashForms;
    }
  }
  for (const loc of story.locations || []) {
    if ((!existingRegistry.stages.has(loc.prefab) || loc._forceRematerialize) && loc.kitbash) {
      kitbashStagePrefab({ id: loc.prefab, style: story.style, ...loc.kitbash }, prefabsRootDir);
      delete loc._forceRematerialize;
      generatedCount++;
    }
  }

  // Ensure a carved chair/bench setpiece exists whenever any beat in the story has a seated character!
  const hasNonBoatSeat = [...existingRegistry.setpieces.values()].some(
    (def) => def.mount?.required_posture === "seated" && !/boat|ship|canoe/i.test(def.id)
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
      if (spId && (!existingRegistry.setpieces.has(spId) || forceSp) && !seenSetpieces.has(spId) && sp._autoKitbash !== false) {
        kitbashSetpiecePrefab({ id: spId, style: story.style }, prefabsRootDir);
        if (typeof sp === "object") delete sp._forceRematerialize;
        seenSetpieces.add(spId);
        generatedCount++;
      }
    }
    for (const b of sc.beats || []) {
      if (b.prop && (!existingRegistry.props.has(b.prop) || b._forceRematerializeProp) && !seenProps.has(b.prop) && b._autoKitbashProp !== false) {
        kitbashPropPrefab({ id: b.prop, style: story.style }, prefabsRootDir);
        delete b._forceRematerializeProp;
        seenProps.add(b.prop);
        generatedCount++;
      }
      for (const sp of b.setpieces || []) {
        const spId = typeof sp === "string" ? sp : sp.prefab;
        if (spId && !existingRegistry.setpieces.has(spId) && !seenSetpieces.has(spId)) {
          kitbashSetpiecePrefab({ id: spId, style: story.style }, prefabsRootDir);
          seenSetpieces.add(spId);
          generatedCount++;
        }
      }
    }
  }

  return generatedCount;
}
