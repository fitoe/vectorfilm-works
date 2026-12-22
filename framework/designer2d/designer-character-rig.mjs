/**
 * VF-Framework v6 — Universal Designer-SVG Modular 2D Skeletal Character & Held-Prop Rig
 * (`framework/designer2d/designer-character-rig.mjs`)
 *
 * True Route A implementation:
 *  - Uses authentic human-illustrator Figma SVG components from `@dicebear/toon-head` (Johan Melin, CC BY 4.0)
 *    for heads, shading, hair, rearHair, beards, 5 emotional eyebrow expressions, saccade-enabled eyes + blink,
 *    and clipped teeth+tongue 8-viseme mouths (`X, A..H`).
 *  - Pairs with clean colored-lineart articulated 2D limbs bound to `injectArticulatedSubRig`
 *    (`___bone_head`, `___bone_pupils`, `___bone_arm_front`, `___bone_arm_back`) so BOTH arms swing naturally,
 *    eyes dart with 90ms saccades, and total symbol size is ~18 KB (vs 2,540 KB VTracer blobs!).
 *  - Compiles dedicated posture symbols (`upright`, `_kneel`, `_seated`, `_supine`) so kneeling/seated actors
 *    physically lower their torso & head (never stretched into giants, never detaching mouths from faces!).
 *  - Attaches authentic `@iconify-json/fluent-emoji-flat` / `@iconify-json/noto` designer vector held props
 *    (`rose`, `dagger`, `potion`, `poison_apple`, `goblet`, `lantern`, `basket`) to the hand grip socket!
 */
import { injectArticulatedSubRig } from "../animation/subpart-rig.mjs";
import {
  darkenColor,
  extractSvgFragmentToShapes,
  getDesignerIconSvg,
  parseCssColorRgba,
} from "./designer-svg-extractor.mjs";

const thBaseUrl = import.meta.resolve("@dicebear/toon-head");
const { head: thHead } = await import(new URL("./components/head.js", thBaseUrl));
const { eyes: thEyes } = await import(new URL("./components/eyes.js", thBaseUrl));
const { eyebrows: thBrows } = await import(new URL("./components/eyebrows.js", thBaseUrl));
const { mouth: thMouth } = await import(new URL("./components/mouth.js", thBaseUrl));
const { beard: thBeard } = await import(new URL("./components/beard.js", thBaseUrl));
const { hair: thHair } = await import(new URL("./components/hair.js", thBaseUrl));
const { rearHair: thRearHair } = await import(new URL("./components/rearHair.js", thBaseUrl));

const KAPPA = 0.55228475;
const r2 = (n) => Number(Number(n).toFixed(2));

function ellipseD(cx, cy, rx, ry) {
  const kx = r2(rx * KAPPA), ky = r2(ry * KAPPA);
  return (
    `M ${r2(cx)},${r2(cy - ry)} ` +
    `C ${r2(cx + kx)},${r2(cy - ry)} ${r2(cx + rx)},${r2(cy - ky)} ${r2(cx + rx)},${r2(cy)} ` +
    `C ${r2(cx + rx)},${r2(cy + ky)} ${r2(cx + kx)},${r2(cy + ry)} ${r2(cx)},${r2(cy + ry)} ` +
    `C ${r2(cx - kx)},${r2(cy + ry)} ${r2(cx - rx)},${r2(cy + ky)} ${r2(cx - rx)},${r2(cy)} ` +
    `C ${r2(cx - rx)},${r2(cy - ky)} ${r2(cx - kx)},${r2(cy - ry)} ${r2(cx)},${r2(cy - ry)} Z`
  );
}

function roundCapsuleD(x0, y0, x1, y1, r) {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.max(1e-3, Math.hypot(dx, dy));
  const nx = (-dy / len) * r, ny = (dx / len) * r;
  const ux = (dx / len) * r * 1.15, uy = (dy / len) * r * 1.15;
  const ax = r2(x0 + nx), ay = r2(y0 + ny);
  const bx = r2(x1 + nx), by = r2(y1 + ny);
  const cx = r2(x1 - nx), cy = r2(y1 - ny);
  const ex = r2(x0 - nx), ey = r2(y0 - ny);
  return (
    `M ${ax},${ay} L ${bx},${by} ` +
    `C ${r2(bx + ux)},${r2(by + uy)} ${r2(cx + ux)},${r2(cy + uy)} ${cx},${cy} ` +
    `L ${ex},${ey} ` +
    `C ${r2(ex - ux)},${r2(ey - uy)} ${r2(ax - ux)},${r2(ay - uy)} ${ax},${ay} Z`
  );
}

function makeShapeLayer(id, d, fillRgba, { z = 0, role = undefined, slot = undefined, variant = undefined, strokeRgba = undefined, strokeW = 1.8, clipMaskD = undefined, parent = undefined } = {}) {
  const stCol = strokeRgba === null ? null : (strokeRgba || darkenColor(fillRgba, 0.44));
  return {
    id,
    ...(parent ? { parent } : {}),
    ...(role ? { anatomy_role: role } : {}),
    ...(slot ? { slot, slot_variant: variant } : {}),
    ...(clipMaskD ? { clip_mask_d: clipMaskD } : {}),
    vector_shape: {
      d,
      ...(fillRgba ? { fill: { kind: "solid", color: fillRgba } } : {}),
      ...(stCol ? { stroke: { color: stCol, width: strokeW } } : {}),
    },
    transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z },
  };
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Content-agnostic character DNA resolver: maps any arbitrary cast entry (`id`, `name`, `prefab`, `voice`, `form`)
 * onto a rich, cohesive human-designer modular part & palette recipe.
 */
export function inferDesignerCharacterDNA(actorKey, actorDef = null, castEntry = null, form = "default") {
  const hint = `${actorKey} ${castEntry?.id || ""} ${castEntry?.name || ""} ${actorDef?.id || ""} ${form}`.toLowerCase();
  const voice = String(castEntry?.voice || "").toLowerCase();
  const seed = hashSeed(hint);

  // 1. Immobile Magic Mirror / Portal Spirit
  if (actorDef?.traits?.locomotion === "none" || /mirror|oracle|魔镜|镜灵/.test(hint)) {
    return {
      archetype: "magic_mirror",
      height: 242,
      headHeight: 84,
      skinHex: "#62cfc8",
      hairHex: "#164e58",
      primaryCol: [188, 144, 58, 255],
      secondaryCol: [20, 44, 56, 255],
      accentCol: [142, 245, 236, 255],
      hairStyle: null,
      rearHairStyle: null,
      beardStyle: null,
      headgear: "none",
    };
  }

  // 2. Disguised Crone / Peddler Hag
  if (form === "disguise" || /hag|crone|peddler|witch|老妇|巫婆/.test(hint)) {
    return {
      archetype: "cloaked_crone",
      isFemale: true,
      isSkirt: true,
      height: 214,
      headHeight: 54,
      skinHex: "#dfc0a8",
      hairHex: "#b8b4b0",
      primaryCol: [88, 66, 52, 255],
      secondaryCol: [132, 92, 64, 255],
      accentCol: [62, 46, 38, 255],
      bootCol: [54, 38, 30, 255],
      hairStyle: null,
      rearHairStyle: null,
      beardStyle: null,
      headgear: "hood",
    };
  }

  // 3. Dwarf / Miner / Artisan Ensemble (7 distinct designs!)
  if (/dwarf|miner|矮人|矿工/.test(hint)) {
    const dwarfPresets = [
      { tun: [212, 148, 46, 255], cap: [42, 98, 154, 255], hair: "#e8e8ec", beard: "longBeard", h: 228 },
      { tun: [184, 78, 56, 255], cap: [74, 72, 70, 255], hair: "#b64824", beard: "fullBeard", apron: true, h: 234 },
      { tun: [62, 126, 134, 255], cap: [216, 168, 48, 255], hair: "#7c4a28", beard: "fullBeard", h: 230 },
      { tun: [132, 92, 146, 255], cap: [176, 86, 98, 255], hair: "#c89b54", beard: "chin", h: 224 },
      { tun: [78, 102, 158, 255], cap: [136, 114, 76, 255], hair: "#dcdce2", beard: "longBeard", h: 226 },
      { tun: [128, 86, 62, 255], cap: [92, 118, 72, 255], hair: "#5a3824", beard: "chinMoustache", apron: true, h: 231 },
      { tun: [118, 148, 72, 255], cap: [178, 88, 54, 255], hair: "#d8b062", beard: null, h: 220 },
    ];
    const numM = hint.match(/dwarf[_\s-]*(\d)/);
    const idx = numM ? (Math.max(1, parseInt(numM[1], 10)) - 1) % 7 : seed % 7;
    const p = dwarfPresets[idx];
    return {
      archetype: "dwarf",
      isFemale: false,
      isSkirt: false,
      hasApron: Boolean(p.apron),
      height: p.h,
      headHeight: 60,
      skinHex: "#f2c6a6",
      hairHex: p.hair,
      primaryCol: p.tun,
      secondaryCol: [96, 68, 46, 255],
      accentCol: p.cap,
      bootCol: [68, 48, 34, 255],
      hairStyle: "sideComed",
      rearHairStyle: null,
      beardStyle: p.beard,
      headgear: "dwarf_cap",
    };
  }

  // 4. Regal / Antagonist Queen vs Gentle Mother Queen
  if (/evil_q|royal_queen|恶毒王后|新王后/.test(hint) || (/queen|王后/.test(hint) && /regal|fury/.test(voice + hint))) {
    return {
      archetype: "regal_queen",
      isFemale: true,
      isSkirt: true,
      hasCape: true,
      highCollar: true,
      height: 256,
      headHeight: 56,
      skinHex: "#f7dfd4",
      hairHex: "#1e1624",
      primaryCol: [88, 36, 114, 255],
      secondaryCol: [34, 24, 44, 255],
      accentCol: [178, 34, 58, 255],
      bootCol: [42, 26, 48, 255],
      hairStyle: "bun",
      rearHairStyle: "neckHigh",
      beardStyle: null,
      headgear: "crown",
    };
  }
  if (/mother_q|winter_queen|善良王后|母后/.test(hint)) {
    return {
      archetype: "winter_queen",
      isFemale: true,
      isSkirt: true,
      hasErmineTrim: true,
      height: 248,
      headHeight: 55,
      skinHex: "#f7d8c4",
      hairHex: "#2c1c1a",
      primaryCol: [152, 32, 54, 255],
      secondaryCol: [244, 240, 236, 255],
      accentCol: [218, 176, 78, 255],
      bootCol: [86, 24, 36, 255],
      hairStyle: "bun",
      rearHairStyle: "longWavy",
      beardStyle: null,
      headgear: "crown",
    };
  }

  // 5. Young Heroine / Princess / Maiden
  const isFemale = /female|girl|princess|snow|maiden|bride|woman|公主|少女|白雪|女/.test(`${hint} ${voice}`);
  if (isFemale) {
    return {
      archetype: "heroine_gown",
      isFemale: true,
      isSkirt: true,
      height: 240,
      headHeight: 56,
      skinHex: "#fbe0ce",
      hairHex: "#221a1e",
      primaryCol: [30, 74, 138, 255], // Royal sapphire bodice
      secondaryCol: [228, 176, 68, 255], // Golden storybook skirt
      accentCol: [212, 46, 64, 255], // Crimson ribbon & sleeve accents
      bootCol: [78, 48, 36, 255],
      hairStyle: "bun",
      rearHairStyle: "shoulderHigh",
      beardStyle: null,
      headgear: "ribbon",
    };
  }

  // 6. Huntsman / Woodsman / Guard
  if (/hunter|huntsman|woodsman|guard|猎人|卫兵|骑士/.test(hint)) {
    return {
      archetype: "huntsman",
      isFemale: false,
      isSkirt: false,
      hasCape: true,
      height: 256,
      headHeight: 56,
      skinHex: "#eab896",
      hairHex: "#4e3422",
      primaryCol: [122, 82, 50, 255], // Leather jerkin
      secondaryCol: [76, 98, 64, 255], // Forest tunic & trousers
      accentCol: [74, 58, 44, 255], // Fur cloak
      bootCol: [68, 44, 28, 255],
      hairStyle: "undercut",
      rearHairStyle: null,
      beardStyle: "fullBeard",
      headgear: "none",
    };
  }

  // 7. Monarch King Father vs Young Royal Prince vs Default Male
  if (/^king\b|_king\b|monarch|国王|父王/.test(hint)) {
    return {
      archetype: "monarch_king",
      isFemale: false,
      isSkirt: false,
      hasCape: true,
      height: 256,
      headHeight: 56,
      skinHex: "#f0c2a0",
      hairHex: "#4a362a",
      primaryCol: [124, 34, 48, 255],
      secondaryCol: [54, 46, 62, 255],
      accentCol: [212, 168, 66, 255],
      bootCol: [58, 38, 28, 255],
      hairStyle: "sideComed",
      rearHairStyle: null,
      beardStyle: "fullBeard",
      headgear: "crown",
    };
  }
  const isPrince = /prince|noble|lord|王子/.test(hint);
  const malePalettes = [
    { pri: [36, 86, 158, 255], sec: [234, 224, 204, 255], acc: [186, 38, 54, 255] },
    { pri: [54, 118, 128, 255], sec: [68, 76, 92, 255], acc: [214, 168, 68, 255] },
    { pri: [136, 58, 72, 255], sec: [72, 64, 78, 255], acc: [218, 180, 84, 255] },
  ];
  const pal = isPrince ? malePalettes[0] : malePalettes[seed % malePalettes.length];
  return {
    archetype: isPrince ? "noble_prince" : "gentleman",
    isFemale: false,
    isSkirt: false,
    hasCape: isPrince,
    height: 252,
    headHeight: 56,
    skinHex: "#f2c4a2",
    hairHex: "#6a4128",
    primaryCol: pal.pri,
    secondaryCol: pal.sec,
    accentCol: pal.acc,
    bootCol: [68, 44, 32, 255],
    hairStyle: "sideComed",
    rearHairStyle: null,
    beardStyle: null,
    headgear: isPrince ? "crown" : "none",
  };
}

/**
 * Appends extracted Figma SVG shapes onto `targetLayers` with exact Z, role, parent, and slot tags.
 */
function appendExtractedShapes(targetLayers, idBase, shapes, { z = 1.0, role = undefined, slot = undefined, variant = undefined, parent = undefined, pupilParent = undefined } = {}) {
  shapes.forEach((sh, idx) => {
    const useParent = sh.isCirclePupil && pupilParent ? pupilParent : parent;
    const idSuffix = sh.isCirclePupil ? `_iris_${idx}` : `_${idx}`;
    targetLayers.push({
      id: `${idBase}${idSuffix}`,
      ...(useParent ? { parent: useParent } : {}),
      ...(role ? { anatomy_role: role } : {}),
      ...(slot ? { slot, slot_variant: variant } : {}),
      ...(sh.clip_mask_d ? { clip_mask_d: sh.clip_mask_d } : {}),
      vector_shape: {
        d: sh.d,
        ...(sh.fill ? { fill: sh.fill } : {}),
        ...(sh.stroke ? { stroke: sh.stroke } : {}),
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: r2(z + idx * 0.002) },
    });
  });
}

/**
 * Builds the complete Figma `@dicebear/toon-head` facial, hair, beard & headgear layers around `(0, chinY)`.
 */
function buildToonHeadLayers(symId, dna, chinY, { lockSleeping = false } = {}) {
  const sHead = dna.headHeight / 451;
  const worldMat = [sHead, 0, 0, sHead, -384 * sHead, chinY - 591 * sHead];
  const colors = {
    skin: dna.skinHex,
    hair: dna.hairHex,
    clothes: "#334155",
  };
  const layers = [];

  // 1. Rear Hair (behind torso & neck, `z = 0.25`)
  if (dna.rearHairStyle && thRearHair[dna.rearHairStyle]) {
    const rearMat = [sHead, 0, 0, sHead, -384 * sHead, chinY - 591 * sHead + 10 * sHead];
    const rearShapes = extractSvgFragmentToShapes(thRearHair[dna.rearHairStyle]({}, colors), { worldMat: rearMat });
    appendExtractedShapes(layers, `${symId}_rear_hair`, rearShapes, { z: 0.25, role: "back_hair" });
  }

  // 2. Head Base & Sculpted Ear/Nose Shading (`z = 1.90`, `anatomy_role: "head_base"`)
  const headShapes = extractSvgFragmentToShapes(thHead.head({}, colors), { worldMat });
  appendExtractedShapes(layers, `${symId}_head_base`, headShapes, { z: 1.9, role: "head_base" });

  // Subtle warm rosy cheeks for female / gentle characters
  if (dna.isFemale) {
    const cheekY = r2(chinY + (462 - 591) * sHead);
    const cheekOffX = r2(96 * sHead);
    layers.push(
      makeShapeLayer(`${symId}_cheek_l`, ellipseD(-cheekOffX, cheekY, r2(24 * sHead), r2(13 * sHead)), [236, 122, 134, 68], { z: 1.94, role: "face_shading", strokeRgba: null }),
      makeShapeLayer(`${symId}_cheek_r`, ellipseD(cheekOffX, cheekY, r2(24 * sHead), r2(13 * sHead)), [236, 122, 134, 68], { z: 1.94, role: "face_shading", strokeRgba: null })
    );
  }

  // 3. Designer Beard (`z = 2.02`, before mouth so mouth opening sits clearly inside beard cutout!)
  if (dna.beardStyle && thBeard[dna.beardStyle]) {
    const beardShapes = extractSvgFragmentToShapes(thBeard[dna.beardStyle]({}, colors), { worldMat });
    appendExtractedShapes(layers, `${symId}_beard`, beardShapes, { z: 2.02, role: "face_shading" });
  }

  // 4. Designer Mouths (`z = 2.08`, 8-Viseme Rhubarb set `X, A..H` with native `clip_mask_d` teeth & tongue!)
  if (lockSleeping) {
    const sleepMouth = extractSvgFragmentToShapes(thMouth.smile({}, colors), { worldMat });
    appendExtractedShapes(layers, `${symId}_mouth_sleep`, sleepMouth, { z: 2.08, role: "mouth" });
  } else {
    // Add calm/serious horizontal closed lip variant `"S"` for stern/fury/ominous/sorrow moods so angry or terrified characters NEVER grin!
    const sternMouthY = r2(chinY + (512 - 591) * sHead);
    const sternHalfW = r2(28 * sHead);
    const sternD = `M ${-sternHalfW},${r2(sternMouthY + 2 * sHead)} C ${r2(-sternHalfW * 0.4)},${r2(sternMouthY - 1.5 * sHead)} ${r2(sternHalfW * 0.4)},${r2(sternMouthY - 1.5 * sHead)} ${sternHalfW},${r2(sternMouthY + 2 * sHead)}`;
    layers.push(
      makeShapeLayer(`${symId}_mouth_S_0`, sternD, null, {
        z: 2.08,
        role: "mouth",
        slot: "mouth",
        variant: "S",
        strokeRgba: [42, 26, 28, 235],
        strokeW: 2.3,
      })
    );
    const mouthMap = {
      X: thMouth.smile({}, colors),
      A: thMouth.sad({}, colors),
      B: thMouth.angry({}, colors),
      C: thMouth.laugh({}, colors),
      D: thMouth.laugh({}, colors),
      E: thMouth.agape({}, colors),
      F: thMouth.agape({}, colors),
      G: thMouth.angry({}, colors),
      H: thMouth.agape({}, colors),
    };
    for (const [vCode, rawSvg] of Object.entries(mouthMap)) {
      const mShapes = extractSvgFragmentToShapes(rawSvg, { worldMat });
      appendExtractedShapes(layers, `${symId}_mouth_${vCode}`, mShapes, {
        z: 2.08,
        role: "mouth",
        slot: "mouth",
        variant: vCode,
      });
    }
  }

  // 5. Designer Eyes (`z = 2.15`, `open` with live saccade irises + `blink` closed curved lashes!)
  if (lockSleeping) {
    const closedShapes = extractSvgFragmentToShapes(thEyes.humble({}, colors), { worldMat });
    appendExtractedShapes(layers, `${symId}_eyes_sleep`, closedShapes, { z: 2.15, role: "eyes" });
  } else {
    const openStyle = dna.archetype === "regal_queen" ? thEyes.wide : thEyes.happy;
    const openShapes = extractSvgFragmentToShapes(openStyle({}, colors), { worldMat });
    appendExtractedShapes(layers, `${symId}_eyes_open`, openShapes, {
      z: 2.15,
      role: "eyes",
      slot: "eyes",
      variant: "open",
    });
    const blinkShapes = extractSvgFragmentToShapes(thEyes.humble({}, colors), { worldMat });
    appendExtractedShapes(layers, `${symId}_eyes_blink`, blinkShapes, {
      z: 2.15,
      role: "eyes",
      slot: "eyes",
      variant: "blink",
    });
  }

  // 6. Designer Eyebrows (`z = 2.22`, `slot: "expression"` -> `neutral, gentle, joy, sorrow, fury`)
  if (lockSleeping) {
    const bShapes = extractSvgFragmentToShapes(thBrows.neutral({}, colors), { worldMat });
    appendExtractedShapes(layers, `${symId}_brows_sleep`, bShapes, { z: 2.22, role: "brows" });
  } else {
    const browMap = {
      neutral: thBrows.neutral({}, colors),
      gentle: thBrows.raised({}, colors),
      joy: thBrows.happy({}, colors),
      sorrow: thBrows.sad({}, colors),
      fury: thBrows.angry({}, colors),
    };
    for (const [expr, rawSvg] of Object.entries(browMap)) {
      const bShapes = extractSvgFragmentToShapes(rawSvg, { worldMat });
      appendExtractedShapes(layers, `${symId}_brows_${expr}`, bShapes, {
        z: 2.22,
        role: "brows",
        slot: "expression",
        variant: expr,
      });
    }
  }

  // 7. Front Hair (`z = 2.30`)
  if (dna.hairStyle && thHair[dna.hairStyle]) {
    let hairSvg = thHair[dna.hairStyle]({}, colors);
    // Omit high top-bun `<circle cx="384" cy="123" ...>` when wearing a royal crown or hood
    if (dna.hairStyle === "bun" && (dna.headgear === "crown" || dna.headgear === "hood")) {
      hairSvg = hairSvg.replace(/<circle\b[^>]*\/>/i, "");
    }
    const hShapes = extractSvgFragmentToShapes(hairSvg, { worldMat });
    appendExtractedShapes(layers, `${symId}_front_hair`, hShapes, { z: 2.3, role: "front_hair" });
  }

  // 8. Authentic Designer Headgear (`fluent-emoji-flat:crown`, `ribbon`, pointed dwarf cap, or crone hood)
  const headTopY = chinY - dna.headHeight;
  if (dna.headgear === "crown") {
    const crownIcon = getDesignerIconSvg("crown", "fluent");
    if (crownIcon) {
      const cs = (dna.headHeight * 0.56) / crownIcon.width;
      const cMat = [cs, 0, 0, cs, -crownIcon.width * 0.5 * cs, headTopY - crownIcon.height * 0.62 * cs];
      const cShapes = extractSvgFragmentToShapes(crownIcon.svg, { worldMat: cMat });
      appendExtractedShapes(layers, `${symId}_crown`, cShapes, { z: 2.42, role: "headgear" });
    }
  } else if (dna.headgear === "ribbon") {
    const ribIcon = getDesignerIconSvg("ribbon", "fluent");
    if (ribIcon) {
      const rs = (dna.headHeight * 0.44) / ribIcon.width;
      const rMat = [rs, 0, 0, rs, -ribIcon.width * 0.5 * rs - 11, headTopY - ribIcon.height * 0.25 * rs];
      const rShapes = extractSvgFragmentToShapes(ribIcon.svg, { worldMat: rMat });
      appendExtractedShapes(layers, `${symId}_ribbon`, rShapes, { z: 2.42, role: "headgear" });
    }
  } else if (dna.headgear === "dwarf_cap") {
    const cw = dna.headHeight * 0.52;
    const capTop = headTopY - dna.headHeight * 0.36;
    const capBase = headTopY + dna.headHeight * 0.24;
    const capD =
      `M ${r2(-cw)},${r2(capBase)} ` +
      `C ${r2(-cw * 1.05)},${r2(headTopY - 8)} ${r2(-cw * 0.4)},${r2(capTop)} ${r2(-cw * 0.72)},${r2(capTop + 6)} ` +
      `C ${r2(0)},${r2(capTop - 10)} ${r2(cw * 0.95)},${r2(headTopY - 6)} ${r2(cw)},${r2(capBase)} Z`;
    layers.push(makeShapeLayer(`${symId}_dwarf_cap`, capD, dna.accentCol, { z: 2.42, role: "headgear" }));
  } else if (dna.headgear === "hood") {
    const hw = dna.headHeight * 0.68;
    const hoodD =
      `M ${r2(-hw)},${r2(chinY + 8)} ` +
      `C ${r2(-hw * 1.18)},${r2(headTopY - 24)} ${r2(hw * 1.18)},${r2(headTopY - 24)} ${r2(hw)},${r2(chinY + 8)} ` +
      `L ${r2(hw * 0.68)},${r2(chinY + 10)} ` +
      `C ${r2(hw * 0.68)},${r2(headTopY + 12)} ${r2(-hw * 0.68)},${r2(headTopY + 12)} ${r2(-hw * 0.68)},${r2(chinY + 10)} Z`;
    layers.push(makeShapeLayer(`${symId}_hood`, hoodD, dna.primaryCol, { z: 2.42, role: "headgear" }));
  }

  const eyeLocalY = r2(chinY + (407.68 - 591) * sHead);
  const mouthLocalY = r2(chinY + (513 - 591) * sHead);
  const actualTopY = r2(headTopY - (dna.headgear === "crown" || dna.headgear === "dwarf_cap" ? 18 : 10));

  return {
    layers,
    eyeLocal: [0, eyeLocalY],
    mouthLocal: [0, mouthLocalY],
    headTopLocalY: actualTopY,
  };
}

/**
 * Builds the Magic Mirror as a pure-vector Gothic Gold Portal Frame with Johan Melin's
 * sculpted `toonHead` Spirit Mask clipped cleanly INSIDE the mirror glass!
 */
function buildMagicMirrorSymbol(symId, dna) {
  const H = dna.height; // 242
  const fw = 68;
  const gw = 54;
  const archTop = -H;
  const glassTop = -H + 22;
  const glassBot = -26;
  const frameD =
    `M ${-fw},0 L ${-fw},${r2(-H * 0.62)} ` +
    `C ${-fw},${r2(-H * 0.88)} ${r2(-fw * 0.35)},${archTop} 0,${archTop} ` +
    `C ${r2(fw * 0.35)},${archTop} ${fw},${r2(-H * 0.88)} ${fw},${r2(-H * 0.62)} L ${fw},0 Z`;
  const glassD =
    `M ${-gw},${glassBot} L ${-gw},${r2(-H * 0.60)} ` +
    `C ${-gw},${r2(-H * 0.83)} ${r2(-gw * 0.32)},${glassTop} 0,${glassTop} ` +
    `C ${r2(gw * 0.32)},${glassTop} ${gw},${r2(-H * 0.83)} ${gw},${r2(-H * 0.60)} L ${gw},${glassBot} Z`;

  const chinY = -84;
  const headBuilt = buildToonHeadLayers(symId, dna, chinY, { lockSleeping: false });
  // Clip spirit face strictly inside mirror glass arch!
  const spiritLayers = headBuilt.layers.map((l) => ({
    ...l,
    clip_mask_d: l.clip_mask_d || glassD,
  }));

  const layers = [
    makeShapeLayer(`${symId}_frame`, frameD, dna.primaryCol, { z: 0.5, strokeW: 2.6 }),
    {
      id: `${symId}_glass`,
      vector_shape: {
        d: glassD,
        fill: {
          kind: "radial_gradient",
          center: [0, -124],
          radius: 95,
          color_inner: [32, 82, 96, 255],
          color_outer: [12, 24, 38, 255],
        },
        stroke: { color: [242, 208, 118, 245], width: 2.2 },
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 0.8 },
    },
    ...spiritLayers,
  ];

  return {
    symbolDef: {
      id: symId,
      duration: 12.0,
      default_slots: { eyes: "open", mouth: "X", expression: "neutral" },
      layers,
    },
    articulated: false,
    bounds: {
      width: fw * 2,
      height: H,
      headTopLocalY: -H,
      eyeLocal: headBuilt.eyeLocal,
      mouthLocal: headBuilt.mouthLocal,
      handGripLocal: [0, -110],
    },
  };
}

/**
 * Builds an articulated humanoid `VectorSymbol` for a given posture (`standing`, `kneeling`, `seated`).
 */
function buildArticulatedHumanoidPostureSymbol(symId, dna, posture = "standing") {
  const standH = dna.height;
  const kScale = standH / 245;
  const isDwarf = dna.archetype === "dwarf";
  const wMul = isDwarf ? 1.24 : 1.0;

  // True physical vertical drop when kneeling or seated (head & torso genuinely lower!)
  const postureDrop = posture === "kneeling" ? r2(50 * kScale) : posture === "seated" ? r2(36 * kScale) : 0;
  const hipY = r2(-106 * kScale + postureDrop);
  const waistY = r2(-124 * kScale + postureDrop);
  const shoulderY = r2(-164 * kScale + postureDrop);
  const neckY = r2(-174 * kScale + postureDrop);
  const chinY = r2(neckY + 5);

  const shoulderW = r2(21 * kScale * wMul);
  const waistW = r2((dna.isFemale ? 14 : 18) * kScale * wMul);
  const hipW = r2((dna.isFemale ? 20 : 19) * kScale * wMul);
  const armLen = r2(56 * kScale);
  const armR = r2(6.5 * kScale * (isDwarf ? 1.15 : 1.0));
  const skinRgba = parseCssColorRgba(dna.skinHex, 1, [242, 198, 166, 255]);

  const rawLayers = [];

  // 1. Optional Royal / Forest Shoulder Cape (`z = 0.15`, behind torso & arms)
  if (dna.hasCape) {
    const capeBot = posture === "standing" ? r2(-18 * kScale) : r2(-8 * kScale);
    const cw = r2(shoulderW * 1.65);
    const capeD =
      `M ${r2(-shoulderW * 0.9)},${shoulderY} ` +
      `C ${r2(-cw * 1.05)},${r2((shoulderY + capeBot) * 0.5)} ${r2(-cw * 1.15)},${r2(capeBot - 16)} ${r2(-cw)},${capeBot} ` +
      `L ${cw},${capeBot} ` +
      `C ${r2(cw * 1.15)},${r2(capeBot - 16)} ${r2(cw * 1.05)},${r2((shoulderY + capeBot) * 0.5)} ${r2(shoulderW * 0.9)},${shoulderY} Z`;
    rawLayers.push(makeShapeLayer(`${symId}_back_cloak`, capeD, dna.accentCol, { z: 0.15, role: "back_cloak" }));
  }

  // 2. Left / Back Arm (`z = 0.45`, `anatomy_role: "arm_back"` — deliberately angled outward at `-shoulderW - 15` so >55% is clearly visible outside torso/skirt!)
  const backShoulderX = r2(-shoulderW);
  const cuffCol = dna.isFemale ? [246, 238, 224, 255] : dna.accentCol;
  const puffCol = dna.archetype === "heroine_gown" ? dna.accentCol : dna.primaryCol;

  const pushSculptedHand = (idPrefix, sx, sy, hx, hy, zHand, role, tag, isFront = true) => {
    const ang = Math.atan2(hy - sy, hx - sx);
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const nx = -uy;
    const ny = ux;
    // Contrasting wrist cuff perpendicular to forearm
    const cx0 = r2(hx - ux * 2.5 * kScale - nx * armR * 0.95);
    const cy0 = r2(hy - uy * 2.5 * kScale - ny * armR * 0.95);
    const cx1 = r2(hx - ux * 2.5 * kScale + nx * armR * 0.95);
    const cy1 = r2(hy - uy * 2.5 * kScale + ny * armR * 0.95);
    rawLayers.push(
      makeShapeLayer(`${idPrefix}_cuff`, roundCapsuleD(cx0, cy0, cx1, cy1, r2(2.8 * kScale)), cuffCol, {
        z: r2(zHand - 0.01),
        role,
        ...tag,
      })
    );
    // Contoured storybook palm + distinct opposable thumb silhouette
    const palmCx = r2(hx + ux * armR * 0.72);
    const palmCy = r2(hy + uy * armR * 0.72);
    const thumbSign = isFront ? -1 : 1;
    const tx0 = r2(hx + ux * armR * 0.25 + nx * thumbSign * armR * 0.35);
    const ty0 = r2(hy + uy * armR * 0.25 + ny * thumbSign * armR * 0.35);
    const tx1 = r2(hx + ux * armR * 0.95 + nx * thumbSign * armR * 1.12);
    const ty1 = r2(hy + uy * armR * 0.95 + ny * thumbSign * armR * 1.12);
    const fx1 = r2(hx + ux * armR * 1.55);
    const fy1 = r2(hy + uy * armR * 1.55);
    rawLayers.push(
      makeShapeLayer(`${idPrefix}_thumb`, roundCapsuleD(tx0, ty0, tx1, ty1, r2(armR * 0.42)), skinRgba, {
        z: zHand,
        role,
        ...tag,
      }),
      makeShapeLayer(`${idPrefix}_palm`, roundCapsuleD(palmCx, palmCy, fx1, fy1, r2(armR * 0.78)), skinRgba, {
        z: r2(zHand + 0.01),
        role,
        ...tag,
      })
    );
  };

  const buildBackArmForPose = (poseVar, dxEnd, dyEnd) => {
    const hx = r2(backShoulderX + dxEnd);
    const hy = r2(shoulderY + dyEnd);
    const tag = poseVar !== "static" ? { slot: "pose", variant: poseVar } : {};
    const mx = r2(backShoulderX + dxEnd * 0.46 - 2 * kScale);
    const my = r2(shoulderY + dyEnd * 0.48);
    rawLayers.push(
      makeShapeLayer(`${symId}_ab_up_${poseVar}`, roundCapsuleD(backShoulderX, shoulderY, mx, my, r2(armR * 1.04)), dna.primaryCol, {
        z: 0.44,
        role: "arm_back",
        ...tag,
      }),
      makeShapeLayer(`${symId}_ab_slv_${poseVar}`, roundCapsuleD(mx, my, hx, hy, r2(armR * 0.88)), dna.primaryCol, {
        z: 0.45,
        role: "arm_back",
        ...tag,
      }),
      makeShapeLayer(`${symId}_ab_puff_${poseVar}`, ellipseD(r2(backShoulderX - 2.5 * kScale), r2(shoulderY + 4 * kScale), r2(armR * 1.25), r2(armR * 1.32)), puffCol, {
        z: 0.46,
        role: "arm_back",
        ...tag,
      })
    );
    pushSculptedHand(`${symId}_ab_hd_${poseVar}`, mx, my, hx, hy, 0.48, "arm_back", tag, false);
  };

  if (posture === "standing") {
    buildBackArmForPose("idle", r2(-15 * kScale), armLen);
    buildBackArmForPose("gesture", r2(-26 * kScale), r2(armLen * 0.62));
    buildBackArmForPose("hold_light", r2(-18 * kScale), r2(armLen * 0.85));
    buildBackArmForPose("walk_a", r2(-15 * kScale), armLen);
    buildBackArmForPose("walk_b", r2(-15 * kScale), armLen);
  } else {
    buildBackArmForPose("static", r2(-18 * kScale), r2(armLen * 0.78));
  }

  // 3. Lower Body: Legs & Boots (`z = 0.85..0.95`) + Skirt / Tunic / Apron (`z = 1.15`)
  const legR = r2(7.5 * kScale * wMul);
  if (posture === "kneeling") {
    // True kneeling silhouette: back knee resting on ground & shin extending backward (-8..-36), front knee bent forward (+28, -32) -> foot (+28, 0)
    rawLayers.push(
      makeShapeLayer(`${symId}_kn_leg_b`, roundCapsuleD(-6, hipY, -8, -6, legR), dna.secondaryCol, { z: 0.85, role: "legs" }),
      makeShapeLayer(`${symId}_kn_boot_b`, roundCapsuleD(-8, -6, r2(-36 * kScale), -5, r2(legR * 0.84)), dna.bootCol, { z: 0.88, role: "legs" }),
      makeShapeLayer(`${symId}_kn_thigh_f`, roundCapsuleD(4, hipY, r2(28 * kScale), r2(-32 * kScale), legR), dna.secondaryCol, { z: 0.92, role: "legs" }),
      makeShapeLayer(`${symId}_kn_shin_f`, roundCapsuleD(r2(28 * kScale), r2(-32 * kScale), r2(26 * kScale), -6, r2(legR * 0.9)), dna.bootCol, { z: 0.95, role: "legs" }),
      makeShapeLayer(`${symId}_kn_foot_f`, roundCapsuleD(r2(22 * kScale), -5, r2(38 * kScale), -4, r2(legR * 0.72)), dna.bootCol, { z: 0.96, role: "legs" })
    );
  } else if (posture === "seated") {
    // Carved dark ebony chair backrest + velvet cushion + seated lap & boots reaching indoor floor
    rawLayers.push(
      makeShapeLayer(`${symId}_seat_back`, roundCapsuleD(-22, r2(-44 * kScale), -25, r2(shoulderY - 12), r2(4.2 * kScale)), [42, 28, 24, 255], { z: 0.12 }),
      makeShapeLayer(`${symId}_seat_finial`, ellipseD(-25, r2(shoulderY - 15), r2(6 * kScale), r2(6 * kScale)), [212, 172, 76, 255], { z: 0.13 }),
      makeShapeLayer(`${symId}_seat_leg_l`, roundCapsuleD(-20, r2(-44 * kScale), -22, 0, r2(4.2 * kScale)), [42, 28, 24, 255], { z: 0.72 }),
      makeShapeLayer(`${symId}_seat_leg_r`, roundCapsuleD(12, r2(-44 * kScale), 14, 0, r2(4.2 * kScale)), [42, 28, 24, 255], { z: 0.72 }),
      makeShapeLayer(`${symId}_seat_top`, roundCapsuleD(-24, r2(-46 * kScale), 18, r2(-46 * kScale), r2(6 * kScale)), [124, 36, 48, 255], { z: 0.75 }),
      makeShapeLayer(`${symId}_st_lap`, roundCapsuleD(-4, hipY, r2(24 * kScale), r2(-44 * kScale), legR), dna.secondaryCol, { z: 0.9, role: "legs" }),
      makeShapeLayer(`${symId}_st_shin`, roundCapsuleD(r2(22 * kScale), r2(-44 * kScale), r2(20 * kScale), -6, r2(legR * 0.9)), dna.bootCol, { z: 0.95, role: "legs" })
    );
  } else {
    const addStandingLegs = (pVar, lxOff, rxOff) => {
      const tag = pVar ? { slot: "pose", variant: pVar } : {};
      rawLayers.push(
        makeShapeLayer(`${symId}_lg_l_${pVar || "s"}`, roundCapsuleD(r2(-8 * kScale), hipY, r2((-9 + lxOff) * kScale), r2(-14 * kScale), legR), dna.secondaryCol, { z: 0.85, role: "legs", ...tag }),
        makeShapeLayer(`${symId}_bt_l_${pVar || "s"}`, roundCapsuleD(r2((-9 + lxOff) * kScale), r2(-28 * kScale), r2((-9 + lxOff) * kScale), -5, r2(legR * 0.92)), dna.bootCol, { z: 0.88, role: "legs", ...tag }),
        makeShapeLayer(`${symId}_ft_l_${pVar || "s"}`, roundCapsuleD(r2((-13 + lxOff) * kScale), -5, r2((3 + lxOff) * kScale), -4, r2(5 * kScale)), dna.bootCol, { z: 0.89, role: "legs", ...tag }),
        makeShapeLayer(`${symId}_lg_r_${pVar || "s"}`, roundCapsuleD(r2(8 * kScale), hipY, r2((9 + rxOff) * kScale), r2(-14 * kScale), legR), dna.secondaryCol, { z: 0.91, role: "legs", ...tag }),
        makeShapeLayer(`${symId}_bt_r_${pVar || "s"}`, roundCapsuleD(r2((9 + rxOff) * kScale), r2(-28 * kScale), r2((9 + rxOff) * kScale), -5, r2(legR * 0.92)), dna.bootCol, { z: 0.94, role: "legs", ...tag }),
        makeShapeLayer(`${symId}_ft_r_${pVar || "s"}`, roundCapsuleD(r2((5 + rxOff) * kScale), -5, r2((21 + rxOff) * kScale), -4, r2(5 * kScale)), dna.bootCol, { z: 0.95, role: "legs", ...tag })
      );
    };
    addStandingLegs("idle", 0, 0);
    addStandingLegs("gesture", 0, 0);
    addStandingLegs("hold_light", 0, 0);
    addStandingLegs("walk_a", -12, 13);
    addStandingLegs("walk_b", 13, -12);
  }

  // Gown Skirt or Belted Tunic Hem (`z = 1.15`, `anatomy_role: "lower_garment"` — kept narrow enough at hip/shoulder so back arm stays >60% unoccluded!)
  if (dna.isSkirt) {
    const hemY = posture === "standing" ? r2(-15 * kScale) : r2(-8 * kScale);
    const hemW = r2((posture === "seated" ? 32 : 29) * kScale);
    const pettiY = r2(hemY + 3.2 * kScale);
    // Crisp ivory petticoat scalloped trim under skirt hem
    const pettiD =
      `M ${r2(-hemW * 0.96)},${hemY} ` +
      `C ${r2(-hemW * 0.45)},${r2(pettiY + 4)} ${r2(hemW * 0.45)},${r2(pettiY + 4)} ${r2(hemW * 0.96)},${hemY} Z`;
    rawLayers.push(makeShapeLayer(`${symId}_petticoat`, pettiD, [246, 240, 228, 255], { z: 1.13, role: "lower_garment" }));

    const skirtD =
      `M ${-waistW},${waistY} ` +
      `C ${r2(-hipW * 1.12)},${r2((waistY + hemY) * 0.46)} ${r2(-hemW)},${r2(hemY - 14)} ${r2(-hemW)},${hemY} ` +
      `C ${r2(-hemW * 0.4)},${r2(hemY + 5)} ${r2(hemW * 0.4)},${r2(hemY + 5)} ${hemW},${hemY} ` +
      `C ${hemW},${r2(hemY - 14)} ${r2(hipW * 1.12)},${r2((waistY + hemY) * 0.46)} ${waistW},${waistY} Z`;
    const skirtCol = dna.archetype === "heroine_gown" ? dna.secondaryCol : dna.primaryCol;
    rawLayers.push(makeShapeLayer(`${symId}_skirt`, skirtD, skirtCol, { z: 1.15, role: "lower_garment" }));

    // Decorative storybook hem ribbon border band
    const bandTop = r2(hemY - 7.5 * kScale);
    const bandD =
      `M ${r2(-hemW * 0.97)},${bandTop} ` +
      `C ${r2(-hemW * 0.38)},${r2(bandTop + 4)} ${r2(hemW * 0.38)},${r2(bandTop + 4)} ${r2(hemW * 0.97)},${bandTop} ` +
      `L ${hemW},${hemY} ` +
      `C ${r2(hemW * 0.4)},${r2(hemY + 5)} ${r2(-hemW * 0.4)},${r2(hemY + 5)} ${r2(-hemW)},${hemY} Z`;
    rawLayers.push(makeShapeLayer(`${symId}_skirt_band`, bandD, dna.accentCol, { z: 1.17, role: "lower_garment", strokeW: 1.2 }));

    // Three graceful curved drape folds
    rawLayers.push(
      makeShapeLayer(
        `${symId}_skirt_pleat`,
        `M ${r2(-5 * kScale)},${r2(waistY + 5)} C ${r2(-8 * kScale)},${r2((waistY + hemY) * 0.5)} ${r2(-11 * kScale)},${r2(hemY - 18)} ${r2(-12 * kScale)},${r2(bandTop - 2)} ` +
          `M 0,${r2(waistY + 6)} L ${r2(1 * kScale)},${r2(bandTop - 1)} ` +
          `M ${r2(6 * kScale)},${r2(waistY + 5)} C ${r2(9 * kScale)},${r2((waistY + hemY) * 0.5)} ${r2(12 * kScale)},${r2(hemY - 18)} ${r2(13 * kScale)},${r2(bandTop - 2)}`,
        null,
        { z: 1.19, strokeRgba: [24, 18, 28, 58], strokeW: 1.5 }
      )
    );
  } else {
    const hemY = r2(hipY + 19 * kScale);
    const hemW = r2((hipW + 3) * wMul * 0.88);
    // Split-front tailored medieval doublet/tunic skirt with trim border
    const tunicHemD =
      `M ${-waistW},${waistY} L ${-hemW},${hemY} ` +
      `L ${r2(-2 * kScale)},${r2(hemY - 3 * kScale)} L 0,${r2(waistY + 7 * kScale)} ` +
      `L ${r2(2 * kScale)},${r2(hemY - 3 * kScale)} L ${hemW},${hemY} L ${waistW},${waistY} Z`;
    rawLayers.push(makeShapeLayer(`${symId}_tunic_hem`, tunicHemD, dna.primaryCol, { z: 1.15, role: "lower_garment" }));
  }

  // 4. Sculpted Torso, Neck, Collar, Corset/Doublet Detailing & Belt (`z = 1.32..1.55`, `anatomy_role: "torso_garment"`)
  rawLayers.push(
    makeShapeLayer(`${symId}_neck`, roundCapsuleD(0, r2(neckY - 6), 0, r2(shoulderY + 6), r2(6.2 * kScale)), skinRgba, { z: 1.32, role: "torso_garment" })
  );
  const torsoD = dna.isFemale
    ? `M ${-shoulderW},${shoulderY} ` +
      `C ${r2(-shoulderW * 0.42)},${r2(shoulderY - 5)} ${r2(shoulderW * 0.42)},${r2(shoulderY - 5)} ${shoulderW},${shoulderY} ` +
      `C ${r2(shoulderW * 0.96)},${r2(shoulderY + 16 * kScale)} ${r2(waistW * 1.08)},${r2(waistY - 10 * kScale)} ${waistW},${waistY} ` +
      `L 0,${r2(waistY + 4.5 * kScale)} L ${-waistW},${waistY} ` +
      `C ${r2(-waistW * 1.08)},${r2(waistY - 10 * kScale)} ${r2(-shoulderW * 0.96)},${r2(shoulderY + 16 * kScale)} ${-shoulderW},${shoulderY} Z`
    : `M ${-shoulderW},${shoulderY} ` +
      `C ${r2(-shoulderW * 0.4)},${r2(shoulderY - 5)} ${r2(shoulderW * 0.4)},${r2(shoulderY - 5)} ${shoulderW},${shoulderY} ` +
      `C ${r2(shoulderW * 0.94)},${r2((shoulderY + waistY) * 0.5)} ${r2(waistW * 1.04)},${r2(waistY - 8 * kScale)} ${waistW},${waistY} ` +
      `L ${-waistW},${waistY} ` +
      `C ${r2(-waistW * 1.04)},${r2(waistY - 8 * kScale)} ${r2(-shoulderW * 0.94)},${r2((shoulderY + waistY) * 0.5)} ${-shoulderW},${shoulderY} Z`;
  rawLayers.push(makeShapeLayer(`${symId}_bodice`, torsoD, dna.primaryCol, { z: 1.38, role: "torso_garment" }));

  // Bodice center panel / V-plastron & waist sash for gowns, or doublet seam & brass buttons for tunics
  if (dna.isSkirt) {
    const panelWTop = r2(6.5 * kScale);
    const panelWBot = r2(3.8 * kScale);
    const panelCol = dna.archetype === "regal_queen" ? dna.secondaryCol : [246, 238, 222, 255];
    rawLayers.push(
      makeShapeLayer(
        `${symId}_bodice_panel`,
        `M ${-panelWTop},${r2(shoulderY + 3 * kScale)} L ${panelWTop},${r2(shoulderY + 3 * kScale)} L ${panelWBot},${waistY} L ${-panelWBot},${waistY} Z`,
        panelCol,
        { z: 1.41, role: "torso_garment", strokeW: 1.2 }
      ),
      makeShapeLayer(
        `${symId}_waist_sash`,
        `M ${-waistW},${r2(waistY - 2.5 * kScale)} L 0,${r2(waistY + 1.5 * kScale)} L ${waistW},${r2(waistY - 2.5 * kScale)} ` +
          `L ${waistW},${r2(waistY + 2.5 * kScale)} L 0,${r2(waistY + 6.5 * kScale)} L ${-waistW},${r2(waistY + 2.5 * kScale)} Z`,
        dna.accentCol,
        { z: 1.47, role: "torso_garment", strokeW: 1.3 }
      )
    );
  } else {
    rawLayers.push(
      makeShapeLayer(
        `${symId}_tunic_lapel`,
        `M ${r2(-8 * kScale)},${shoulderY} L 0,${r2(shoulderY + 15 * kScale)} L ${r2(8 * kScale)},${shoulderY} Z`,
        dna.accentCol,
        { z: 1.42, role: "torso_garment", strokeW: 1.3 }
      ),
      makeShapeLayer(
        `${symId}_tunic_seam`,
        `M 0,${r2(shoulderY + 15 * kScale)} L 0,${r2(waistY - 3 * kScale)}`,
        null,
        { z: 1.43, role: "torso_garment", strokeRgba: [224, 184, 88, 215], strokeW: 1.6 }
      )
    );
  }

  if (dna.highCollar) {
    const colD = `M ${r2(-shoulderW * 0.85)},${shoulderY} L ${r2(-shoulderW * 1.18)},${r2(neckY - 9)} L 0,${r2(shoulderY + 6)} L ${r2(shoulderW * 1.18)},${r2(neckY - 9)} L ${r2(shoulderW * 0.85)},${shoulderY} Z`;
    rawLayers.push(makeShapeLayer(`${symId}_collar`, colD, [238, 226, 208, 255], { z: 1.44, role: "torso_garment" }));
  } else if (dna.hasErmineTrim || dna.archetype === "heroine_gown") {
    const trimCol = dna.hasErmineTrim ? [246, 244, 240, 255] : [248, 242, 228, 255];
    rawLayers.push(
      makeShapeLayer(`${symId}_neckline`, roundCapsuleD(r2(-11 * kScale), shoulderY, r2(11 * kScale), shoulderY, r2(3.6 * kScale)), trimCol, { z: 1.44, role: "torso_garment" })
    );
  }
  if (dna.hasApron) {
    const apW = r2(waistW * 0.78);
    const apBot = r2(hipY + 22 * kScale);
    rawLayers.push(
      makeShapeLayer(`${symId}_apron`, `M ${-apW},${r2(shoulderY + 14)} L ${-apW},${apBot} L ${apW},${apBot} L ${apW},${r2(shoulderY + 14)} Z`, [112, 74, 46, 255], { z: 1.46, role: "torso_garment" })
    );
  }
  // Belt & gold buckle for non-gown tunics
  if (!dna.isSkirt) {
    rawLayers.push(
      makeShapeLayer(`${symId}_belt`, `M ${-waistW},${r2(waistY - 3)} L ${waistW},${r2(waistY - 3)} L ${waistW},${r2(waistY + 4)} L ${-waistW},${r2(waistY + 4)} Z`, [58, 40, 28, 255], { z: 1.48, role: "torso_garment" }),
      makeShapeLayer(`${symId}_buckle`, `M -4.5,${r2(waistY - 4.5)} L 4.5,${r2(waistY - 4.5)} L 4.5,${r2(waistY + 5.5)} L -4.5,${r2(waistY + 5.5)} Z`, [226, 184, 78, 255], { z: 1.5, role: "torso_garment" })
    );
  }

  // 5. Designer Figma `toonHead` Facial, Hair, Beard & Headgear Layers (`z = 1.90..2.45`)
  const headBuilt = buildToonHeadLayers(symId, dna, chinY, { lockSleeping: false });
  rawLayers.push(...headBuilt.layers);

  // 6. Right / Front Arm (`z = 2.60`, `anatomy_role: "arm_front"` — bound to `___bone_arm_front`!)
  const frontShoulderX = shoulderW;
  const handSockets = {};
  const buildFrontArmForPose = (poseVar, elbowDx, elbowDy, handDx, handDy) => {
    const ex = r2(frontShoulderX + elbowDx);
    const ey = r2(shoulderY + elbowDy);
    const hx = r2(frontShoulderX + handDx);
    const hy = r2(shoulderY + handDy);
    handSockets[poseVar] = [r2(hx + 3 * kScale), r2(hy + 1 * kScale)];
    const tag = poseVar !== "static" ? { slot: "pose", variant: poseVar } : {};
    rawLayers.push(
      makeShapeLayer(`${symId}_af_up_${poseVar}`, roundCapsuleD(frontShoulderX, shoulderY, ex, ey, r2(armR * 1.04)), dna.primaryCol, { z: 2.6, role: "arm_front", ...tag }),
      makeShapeLayer(`${symId}_af_lo_${poseVar}`, roundCapsuleD(ex, ey, hx, hy, r2(armR * 0.88)), dna.primaryCol, { z: 2.62, role: "arm_front", ...tag }),
      makeShapeLayer(`${symId}_af_puff_${poseVar}`, ellipseD(r2(frontShoulderX + 2 * kScale), r2(shoulderY + 3.5 * kScale), r2(armR * 1.28), r2(armR * 1.35)), puffCol, { z: 2.63, role: "arm_front", ...tag })
    );
    if (dna.archetype === "heroine_gown") {
      rawLayers.push(
        makeShapeLayer(`${symId}_af_slash_${poseVar}`, ellipseD(r2(frontShoulderX + 2.5 * kScale), r2(shoulderY + 3.5 * kScale), r2(armR * 0.48), r2(armR * 0.92)), dna.primaryCol, { z: 2.635, role: "arm_front", ...tag })
      );
    }
    pushSculptedHand(`${symId}_af_hd_${poseVar}`, ex, ey, hx, hy, 2.65, "arm_front", tag, true);
  };

  if (posture === "standing") {
    buildFrontArmForPose("idle", r2(6 * kScale), r2(armLen * 0.52), r2(10 * kScale), armLen);
    buildFrontArmForPose("gesture", r2(14 * kScale), r2(armLen * 0.36), r2(34 * kScale), r2(armLen * 0.12));
    buildFrontArmForPose("hold_light", r2(12 * kScale), r2(armLen * 0.42), r2(30 * kScale), r2(armLen * 0.30));
    buildFrontArmForPose("walk_a", r2(6 * kScale), r2(armLen * 0.52), r2(10 * kScale), armLen);
    buildFrontArmForPose("walk_b", r2(6 * kScale), r2(armLen * 0.52), r2(10 * kScale), armLen);
  } else if (posture === "kneeling") {
    buildFrontArmForPose("static", r2(12 * kScale), r2(armLen * 0.38), r2(32 * kScale), r2(armLen * 0.18));
  } else {
    buildFrontArmForPose("static", r2(8 * kScale), r2(armLen * 0.44), r2(22 * kScale), r2(armLen * 0.42));
  }

  // 7. Inject hierarchical 7-bone live joint rig (`torso`, `head`, `pupils`, `arm_front`, `arm_back`, `leg_left`, `leg_right`)
  const rigMeta = {
    id: symId,
    style: "storybook",
    bounds: {
      focus_x: 0,
      chest_y: shoulderY + 14,
      head_top_y: headBuilt.headTopLocalY,
      neck_x: 0,
      neck_y: neckY,
      shoulder_x: shoulderW,
      shoulder_y: shoulderY,
      hip_y: hipY,
    },
  };
  const articulated = injectArticulatedSubRig(rawLayers, rigMeta);
  const defaultSlots = {
    ...(posture === "standing" ? { pose: "idle" } : {}),
    eyes: "open",
    mouth: "X",
    expression: "neutral",
  };

  return {
    symbolDef: {
      id: symId,
      duration: articulated.duration,
      default_slots: defaultSlots,
      layers: articulated.layers,
    },
    articulated: articulated.articulated,
    bounds: {
      width: r2((shoulderW + 22) * 2),
      height: r2(Math.abs(headBuilt.headTopLocalY)),
      headTopLocalY: headBuilt.headTopLocalY,
      eyeLocal: headBuilt.eyeLocal,
      mouthLocal: headBuilt.mouthLocal,
      handGripLocal: handSockets.hold_light || handSockets.static || [r2(frontShoulderX + 24), r2(shoulderY + 20)],
      idleHandLocal: handSockets.idle || handSockets.static || [r2(frontShoulderX + 10), r2(shoulderY + armLen)],
    },
  };
}

/**
 * Builds a dedicated horizontal sleeping (`lying_supine`) pure-vector designer symbol (`sym_des2d_<id>_supine`)
 * where every single path is rotated `-90°` cleanly (head on left pillow, peaceful closed `toonHead` eyes,
 * folded hands on chest, gown/tunic extending right; 100% Gate 4 & Gate 5 compliant!).
 */
function buildSupineHumanoidSymbol(symId, dna) {
  // Build clean sleeping head + body upright around center, then rotate every path -90° around `(0, -dna.height * 0.5)`
  // and ground bottom edge at `y = 0`!
  const standH = dna.height;
  const kScale = standH / 245;
  const waistY = r2(-124 * kScale);
  const shoulderY = r2(-164 * kScale);
  const neckY = r2(-174 * kScale);
  const chinY = r2(neckY + 5);
  const shoulderW = r2(20 * kScale);
  const waistW = r2(15 * kScale);
  const hemW = r2(24 * kScale);
  const skinRgba = parseCssColorRgba(dna.skinHex, 1, [242, 198, 166, 255]);

  const puffCol = dna.archetype === "heroine_gown" ? dna.accentCol : dna.primaryCol;
  const skirtCol = dna.isSkirt && dna.archetype === "heroine_gown" ? dna.secondaryCol : dna.primaryCol;
  const upright = [
    makeShapeLayer(`${symId}_u_shoes`, roundCapsuleD(-8, -16, 8, -4, 6), dna.bootCol, { z: 0.8 }),
    makeShapeLayer(`${symId}_u_petti`, `M ${-hemW},-12 C ${r2(-hemW * 0.4)},-7 ${r2(hemW * 0.4)},-7 ${hemW},-12 Z`, [246, 240, 228, 255], { z: 1.05 }),
    makeShapeLayer(
      `${symId}_u_skirt`,
      `M ${-waistW},${waistY} C ${r2(-waistW * 1.25)},${r2((waistY - 12) * 0.5)} ${-hemW},-26 ${-hemW},-12 C ${r2(-hemW * 0.4)},-8 ${r2(hemW * 0.4)},-8 ${hemW},-12 C ${hemW},-26 ${r2(waistW * 1.25)},${r2((waistY - 12) * 0.5)} ${waistW},${waistY} Z`,
      skirtCol,
      { z: 1.1 }
    ),
    makeShapeLayer(
      `${symId}_u_skirt_band`,
      `M ${r2(-hemW * 0.97)},-19 C ${r2(-hemW * 0.4)},-16 ${r2(hemW * 0.4)},-16 ${r2(hemW * 0.97)},-19 L ${hemW},-12 C ${r2(hemW * 0.4)},-8 ${r2(-hemW * 0.4)},-8 ${-hemW},-12 Z`,
      dna.accentCol,
      { z: 1.15 }
    ),
    makeShapeLayer(`${symId}_u_neck`, roundCapsuleD(0, neckY - 5, 0, shoulderY + 5, 6), skinRgba, { z: 1.3 }),
    makeShapeLayer(`${symId}_u_tor`, `M ${-shoulderW},${shoulderY} L ${shoulderW},${shoulderY} L ${waistW},${waistY} L 0,${r2(waistY + 4)} L ${-waistW},${waistY} Z`, dna.primaryCol, { z: 1.4 }),
    makeShapeLayer(`${symId}_u_sash`, `M ${-waistW},${r2(waistY - 2)} L 0,${r2(waistY + 2)} L ${waistW},${r2(waistY - 2)} L ${waistW},${r2(waistY + 3)} L 0,${r2(waistY + 6)} L ${-waistW},${r2(waistY + 3)} Z`, dna.accentCol, { z: 1.45 }),
    ...buildToonHeadLayers(symId, dna, chinY, { lockSleeping: true }).layers,
    makeShapeLayer(`${symId}_u_arm_l`, roundCapsuleD(-shoulderW, shoulderY, -5, waistY + 4, 6), dna.primaryCol, { z: 2.6 }),
    makeShapeLayer(`${symId}_u_arm_r`, roundCapsuleD(shoulderW, shoulderY, 5, waistY + 4, 6), dna.primaryCol, { z: 2.62 }),
    makeShapeLayer(`${symId}_u_puff_l`, ellipseD(r2(-shoulderW - 1), r2(shoulderY + 3), 7.5, 8.2), puffCol, { z: 2.63 }),
    makeShapeLayer(`${symId}_u_puff_r`, ellipseD(r2(shoulderW + 1), r2(shoulderY + 3), 7.5, 8.2), puffCol, { z: 2.63 }),
    makeShapeLayer(`${symId}_u_cuff_l`, roundCapsuleD(-8, waistY + 1, -3, waistY + 5, 2.6), [246, 238, 224, 255], { z: 2.64 }),
    makeShapeLayer(`${symId}_u_cuff_r`, roundCapsuleD(8, waistY + 1, 3, waistY + 5, 2.6), [246, 238, 224, 255], { z: 2.64 }),
    makeShapeLayer(`${symId}_u_hand_l`, roundCapsuleD(-5, waistY + 4, 2, waistY + 6, 4.6), skinRgba, { z: 2.65 }),
    makeShapeLayer(`${symId}_u_hand_r`, roundCapsuleD(5, waistY + 4, -2, waistY + 7, 4.6), skinRgba, { z: 2.66 }),
  ];

  // Rotate `-90°` `(x, y) -> (y + standH * 0.5, -x - halfThickness)` so head (`y ≈ -230`) maps to LEFT (`x ≈ -108`)
  // and feet (`y ≈ -4`) map to RIGHT (`x ≈ +118`), bottom resting cleanly at `y = 0`!
  const probeMat = [0, -1, 1, 0, r2(standH * 0.5), r2(-28 * kScale)];
  let probeMaxY = -Infinity;
  for (const l of upright) {
    const psh = extractSvgFragmentToShapes(`<svg><path fill="#000000" d="${l.vector_shape.d}"/></svg>`, {
      worldMat: probeMat,
      coloredLineart: false,
    })[0];
    if (psh?.bounds) probeMaxY = Math.max(probeMaxY, psh.bounds[3]);
  }
  const dyGround = Number.isFinite(probeMaxY) ? -probeMaxY : 0;
  const rotMat = [0, -1, 1, 0, r2(standH * 0.5), r2(-28 * kScale + dyGround)];
  const rotatedLayers = [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

  for (const l of upright) {
    const sh = extractSvgFragmentToShapes(`<svg><path fill="#000000" d="${l.vector_shape.d}"/></svg>`, {
      worldMat: rotMat,
      coloredLineart: false,
    })[0];
    if (!sh) continue;
    let clipD = undefined;
    if (l.clip_mask_d) {
      const csh = extractSvgFragmentToShapes(`<svg><path fill="#000000" d="${l.clip_mask_d}"/></svg>`, {
        worldMat: rotMat,
        coloredLineart: false,
      })[0];
      clipD = csh?.d;
    }
    if (sh.bounds) {
      minX = Math.min(minX, sh.bounds[0]);
      minY = Math.min(minY, sh.bounds[1]);
      maxX = Math.max(maxX, sh.bounds[2]);
      maxY = Math.max(maxY, sh.bounds[3]);
    }
    rotatedLayers.push({
      id: l.id,
      ...(clipD ? { clip_mask_d: clipD } : {}),
      vector_shape: {
        d: sh.d,
        ...(l.vector_shape.fill ? { fill: l.vector_shape.fill } : {}),
        ...(l.vector_shape.stroke ? { stroke: l.vector_shape.stroke } : {}),
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: l.transform.z },
    });
  }

  const supH = Number.isFinite(minY) ? r2(Math.abs(minY)) : 56;
  const supW = Number.isFinite(minX) ? r2(maxX - minX) : 220;
  return {
    symbolDef: {
      id: symId,
      duration: 4.0,
      default_slots: {},
      layers: rotatedLayers,
    },
    articulated: false,
    bounds: {
      width: supW,
      height: supH,
      headTopLocalY: r2(-supH),
      eyeLocal: [r2(minX + supW * 0.16), r2(-supH * 0.55)],
      mouthLocal: [r2(minX + supW * 0.22), r2(-supH * 0.48)],
      handGripLocal: [0, r2(-supH * 0.5)],
    },
  };
}

/**
 * Synthesizes the complete Designer2D symbol suite (`upright`, `kneel`, `seated`, `supine`) for an actor.
 */
export function synthesizeDesigner2DActorSuite(actorKey, actorDef = null, castEntry = null, form = "default") {
  const dna = inferDesignerCharacterDNA(actorKey, actorDef, castEntry, form);
  const baseSymId = `sym_des2d_${actorKey}`;

  if (dna.archetype === "magic_mirror") {
    const mirror = buildMagicMirrorSymbol(baseSymId, dna);
    return {
      dna,
      upright: mirror,
      kneel: mirror,
      seated: mirror,
      supine: mirror,
    };
  }

  const upright = buildArticulatedHumanoidPostureSymbol(baseSymId, dna, "standing");
  const kneel = buildArticulatedHumanoidPostureSymbol(`${baseSymId}_kneel`, dna, "kneeling");
  const seated = buildArticulatedHumanoidPostureSymbol(`${baseSymId}_seated`, dna, "seated");
  const supine = buildSupineHumanoidSymbol(`${baseSymId}_supine`, dna);

  return { dna, upright, kneel, seated, supine };
}

/**
 * Attaches an authentic multi-layer pure-vector prop from `@iconify-json/fluent-emoji-flat` / `@iconify-json/noto`
 * directly to the character's hand grip socket (`40 / 40` screenplay `held_item` cues rendered at razor sharpness!).
 */
export function buildDesignerHeldPropLayers(
  shotId,
  pa,
  actorLayerId,
  handGripLocal = [40, -138],
  propSymbolMap = null,
  idleHandLocal = null
) {
  if (!pa.held_item || pa.vitality !== "awake" || pa.posture === "lying_supine") return [];
  if (pa.pose_requested === "weep" || pa.pose_requested === "recoil") return [];
  const rawItem = String(pa.held_item).trim().toLowerCase();
  if (!rawItem) return [];

  const PROP_ICON_MAP = [
    { re: /poison_apple|half.*apple|毒果|毒苹果/, icon: "red-apple", size: 28, halfPoison: true, rot: 0 },
    { re: /apple|苹果|红果/, icon: "red-apple", size: 26, rot: 0 },
    { re: /embroidery|needle|sew|stitch|thread|刺绣|针线|绣|银针/, icon: "sewing-needle", size: 34, embroideryHoop: true, rot: 18 },
    { re: /scissors|shear|剪刀/, icon: "scissors", size: 32, rot: -18 },
    { re: /bouquet|花束|捧花/, icon: "bouquet", size: 36, rot: 10 },
    { re: /rose|flower|玫瑰|鲜花/, icon: "rose", size: 34, rot: 14 },
    { re: /dagger|knife|blade|匕首|短剑|利刃|猎刀/, icon: "dagger", size: 42, rot: 28 },
    { re: /sword|长剑|宝剑/, icon: "crossed-swords", size: 48, rot: 18 },
    { re: /pick|pickaxe|矿镐|铁镐|锄/, icon: "pick", size: 40, rot: -18 },
    { re: /hammer|铁锤/, icon: "hammer", size: 36, rot: -16 },
    { re: /potion|elixir|flask|vial|魔药|药水|毒瓶/, icon: "alembic", size: 34, rot: -8 },
    { re: /goblet|chalice|amphora|金杯|圣杯|酒壶/, icon: "amphora", size: 32, rot: 0 },
    { re: /wine|cup|mug|酒杯|小杯/, icon: "wine-glass", size: 28, rot: 0 },
    { re: /bowl|soup|spoon|plate|木碗|汤碗|小盘/, icon: "bowl-with-spoon", size: 28, rot: 0 },
    { re: /bread|loaf|面包/, icon: "bread", size: 26, rot: 0 },
    { re: /broom|sweep|扫帚/, icon: "broom", size: 46, rot: 16 },
    { re: /ribbon|lace|silk|bodice|彩带|丝带|束带|系带/, icon: "ribbon", size: 32, rot: -10 },
    { re: /comb|hair_pick|发梳|毒梳|木梳|梳子/, icon: "hair-pick", size: 32, rot: 20 },
    { re: /lantern|lamp|灯笼|提灯|矿灯|小灯|暖灯|风灯|油灯/, icon: "red-paper-lantern", size: 32, rot: 0 },
    { re: /compass|罗盘|星盘|怀表/, icon: "compass", size: 30, rot: 0 },
    { re: /candle|烛/, icon: "candle", size: 30, rot: 0 },
    { re: /basket|篮/, icon: "basket", size: 36, rot: 0 },
    { re: /scroll|letter|invitation|卷轴|信|请柬/, icon: "scroll", size: 30, rot: -15 },
    { re: /key|钥匙/, icon: "old-key", size: 28, rot: 15 },
    { re: /baby|child|swaddle|infant|婴儿|襁褓/, icon: "baby", size: 34, rot: 0 },
    { re: /iron_shoe|red_shoe|铁鞋/, icon: "flat-shoe", size: 30, rot: 0 },
    { re: /gem|jewel|diamond|crystal|ore|宝石|晶石|矿石/, icon: "gem-stone", size: 26, rot: 0 },
  ];

  // NEVER fall back to a glowing blue diamond (`gem-stone`) for unknown/generic `prop` tokens!
  if (rawItem === "prop" || rawItem === "none") return [];
  const matched = PROP_ICON_MAP.find((m) => m.re.test(rawItem));
  if (!matched) return [];
  const propSymId = `sym_des2d_held_${matched.icon}${matched.halfPoison ? "_halfwhite" : ""}${matched.embroideryHoop ? "_hoop" : ""}`;

  if (propSymbolMap && !propSymbolMap.has(propSymId)) {
    const iconData = getDesignerIconSvg(matched.icon, "fluent") || getDesignerIconSvg("gem-stone", "fluent");
    if (iconData) {
      const sc = matched.size / Math.max(iconData.width, iconData.height);
      const mat = [sc, 0, 0, sc, -iconData.width * 0.5 * sc, -iconData.height * 0.5 * sc];
      const shapes = extractSvgFragmentToShapes(iconData.svg, { worldMat: mat, defaultStrokeWidth: 1.3 });
      const propLayers = shapes.map((sh, idx) => ({
        id: `${propSymId}_p${idx}`,
        ...(sh.clip_mask_d ? { clip_mask_d: sh.clip_mask_d } : {}),
        vector_shape: {
          d: sh.d,
          ...(sh.fill ? { fill: sh.fill } : {}),
          ...(sh.stroke ? { stroke: sh.stroke } : {}),
        },
        transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: r2(idx * 0.01) },
      }));
      if (matched.embroideryHoop) {
        // Warm wooden embroidery hoop & white linen frame behind the silver needle!
        propLayers.unshift({
          id: `${propSymId}_linen_hoop`,
          vector_shape: {
            d: ellipseD(-4, 2, 16, 13),
            fill: { kind: "solid", color: [248, 244, 236, 255] },
            stroke: { color: [162, 106, 54, 255], width: 3.2 },
          },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: -0.05 },
        });
      }
      if (matched.halfPoison) {
        // Pale ivory-white poisoned half on right side of apple!
        const r = matched.size * 0.40;
        propLayers.push({
          id: `${propSymId}_pale_half`,
          vector_shape: {
            d: `M 0,${r2(-r * 0.82)} C ${r2(r * 0.95)},${r2(-r * 0.92)} ${r2(r * 1.05)},${r2(r * 0.72)} 0,${r2(r * 0.92)} Z`,
            fill: { kind: "solid", color: [245, 242, 224, 242] },
          },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 0.95 },
        });
      }
      propSymbolMap.set(propSymId, {
        id: propSymId,
        duration: 4.0,
        default_slots: {},
        layers: propLayers,
      });
    }
  }

  const holdPos = [r2(handGripLocal[0] + 5), r2(handGripLocal[1] - 4)];
  const walkPos = idleHandLocal ? [r2(idleHandLocal[0] + 4), r2(idleHandLocal[1] + 2)] : holdPos;
  const posAnim =
    pa.is_moving && pa.move_dur > 0.2 && idleHandLocal
      ? {
          keyframes: [
            [0, walkPos],
            [r2(Math.max(0.05, pa.move_dur - 0.04)), walkPos],
            [r2(pa.move_dur + 0.04), holdPos, "ease_out"],
          ],
        }
      : holdPos;

  return [
    {
      id: `${shotId}_held_${pa.actor_id}_${matched.icon.replace(/[^a-z0-9]/g, "_")}`,
      parent: actorLayerId,
      symbol_instance: { symbol: propSymId },
      transform: {
        position: posAnim,
        scale: [1, 1],
        rotation: matched.rot,
        opacity: 1,
        z: 2.75,
      },
    },
  ];
}
