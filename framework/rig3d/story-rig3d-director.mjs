/**
 * VF-Rig3D v2 — Content-Agnostic 2.5D Story Character, Multi-Angle Camera, Cel-Lighting & Choreography Director
 * (`framework/rig3d/story-rig3d-director.mjs`)
 *
 * Bridges any VF-Framework story (`story.cast` + `prefabRegistry.actors` + `solvedShots`) into
 * native `.vf` (`VF02`) `VectorSymbol.rig3d` + `SymbolInstance.rig3d_track` 2.5D performances:
 *  - Extracts exact color palettes, proportions, headgear, beard, and garment traits from any bipedal
 *    humanoid prefab (`prefabs/actors/*` or `prefabs/generated/actors/*`) while preserving non-humanoid
 *    creatures (`quadruped`, `avian`) and immobile setpiece portals (`locomotion === "none"`).
 *  - Eliminates `_supine` symbol swaps: horizontal `lying_supine` posture uses the SAME `sym_rig3d_<base>`
 *    character with continuous `pelvisRot: [0, 76, 89]` roll inside sandwich containers!
 *  - True 3D Over-The-Shoulder (`OTS`), 3/4 conversational gaze, biomechanical 3D walk cycles,
 *    bilateral 3D expressive dual-arm acting, Color-Script 3D cel-shading & rim-lighting,
 *    deterministic 2nd-order spring physics, and 3D socket-attached props!
 */

import {
  buildRig3DInstanceLayer,
  buildRig3DSymbolDef,
  createRig3DSpec,
} from "./parametric-3d-rig.mjs";
import { applyStyleAndMatteIntegrationToRig } from "./character-style-presets.mjs";
import {
  buildRetargetedMocapWalkPoses,
  extractSpeechProsodyPeaks,
  solveActingArmsWithIK,
  solveFacsAndSaccadeAt,
  solveFloorConstrainedLowerBodyIK,
} from "./mocap-clips-and-ik.mjs";
import { KITBASH_PALETTES } from "../kitbash/kitbash-composer.mjs";
import { resolveHarmonizedPropSync } from "../assets/public-asset-harvester.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function hexToRgba(hex, alpha = 255) {
  if (!hex || typeof hex !== "string" || !hex.startsWith("#")) return null;
  const h = hex.slice(1);
  if (h.length === 6) {
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
      alpha,
    ];
  }
  return null;
}

function darken(rgba, factor = 0.62) {
  if (!Array.isArray(rgba)) return [32, 24, 38, 255];
  return [
    Math.round(rgba[0] * factor),
    Math.round(rgba[1] * factor),
    Math.round(rgba[2] * factor),
    rgba[3] ?? 255,
  ];
}

function lighten(rgba, boost = 52, alpha = 135) {
  if (!Array.isArray(rgba)) return [120, 120, 160, alpha];
  return [
    Math.min(255, rgba[0] + boost),
    Math.min(255, rgba[1] + boost),
    Math.min(255, rgba[2] + boost + 12),
    alpha,
  ];
}

function extractLayerColor(layers, roleTest) {
  for (const l of layers || []) {
    if (!roleTest(l)) continue;
    const fill = l.vector_shape?.fill;
    if (fill?.kind === "solid" && Array.isArray(fill.color) && fill.color[3] > 180) {
      return [...fill.color];
    }
    if (fill?.kind === "linear_gradient" && Array.isArray(fill.color_start)) {
      return [...fill.color_start];
    }
    if (fill?.kind === "radial_gradient" && Array.isArray(fill.color_inner)) {
      return [...fill.color_inner];
    }
  }
  return null;
}

/**
 * Determines whether an actor prefab is a bipedal humanoid eligible for 2.5D `Rig3D v2` projection.
 * Immobile architectural portals (e.g. magic mirror spirit) & quadrupeds/birds stay bespoke 2D SVGs.
 */
export function isEligibleForRig3D(actorDef, castEntry = null) {
  if (!actorDef) return false;
  if (actorDef.traits?.locomotion === "none") return false;
  if (actorDef.style === "kurzgesagt") return false;
  const creature =
    castEntry?.kitbash?.creature ||
    castEntry?.appearance?.creature ||
    actorDef.appearance?.creature ||
    "humanoid";
  if (creature && creature !== "humanoid") return false;
  return true;
}

const ENSEMBLE_DWARF_VARIANTS = Object.freeze([
  { headgear: "brimmed_hat", beard: "full", hasGlasses: true, faceShape: "kind_elder", primary: [176, 52, 62, 255], secondary: [232, 188, 96, 255], hair: [236, 238, 244, 255] },
  { headgear: "pointed_cap", beard: "full", hasGlasses: false, faceShape: "round_child", primary: [44, 118, 82, 255], secondary: [216, 152, 76, 255], hair: [134, 66, 34, 255] },
  { headgear: "feather_beret", beard: "full", hasGlasses: false, faceShape: "round_child", primary: [214, 126, 42, 255], secondary: [244, 206, 116, 255], hair: [218, 174, 92, 255] },
  { headgear: "brimmed_hat", beard: "goatee", hasGlasses: false, faceShape: "chiseled_hero", primary: [56, 86, 146, 255], secondary: [192, 158, 98, 255], hair: [64, 62, 74, 255] },
  { headgear: "pointed_cap", beard: "full", hasGlasses: false, faceShape: "kind_elder", primary: [48, 126, 134, 255], secondary: [204, 178, 124, 255], hair: [188, 192, 202, 255] },
  { headgear: "feather_beret", beard: "goatee", hasGlasses: true, faceShape: "round_child", primary: [124, 62, 118, 255], secondary: [228, 174, 116, 255], hair: [164, 84, 52, 255] },
  { headgear: "pointed_cap", beard: "none", hasGlasses: false, faceShape: "round_child", primary: [98, 138, 62, 255], secondary: [238, 198, 108, 255], hair: [118, 82, 48, 255] },
]);

const NORDIC_DWARF_VARIANTS = Object.freeze([
  { headgear: "feather_beret", beard: "goatee", hasGlasses: false, faceShape: "chiseled_hero", primary: [194, 92, 68, 255], secondary: [242, 206, 134, 255], hair: [212, 198, 178, 255] },
  { headgear: "brimmed_hat", beard: "full", hasGlasses: true, faceShape: "kind_elder", primary: [42, 136, 148, 255], secondary: [228, 186, 108, 255], hair: [236, 224, 204, 255] },
  { headgear: "pointed_cap", beard: "goatee", hasGlasses: true, faceShape: "round_child", primary: [218, 162, 54, 255], secondary: [78, 96, 128, 255], hair: [148, 86, 52, 255] },
  { headgear: "pointed_cap", beard: "full", hasGlasses: false, faceShape: "kind_elder", primary: [108, 88, 152, 255], secondary: [218, 192, 142, 255], hair: [194, 198, 212, 255] },
  { headgear: "feather_beret", beard: "none", hasGlasses: false, faceShape: "round_child", primary: [112, 146, 108, 255], secondary: [232, 196, 136, 255], hair: [176, 118, 66, 255] },
  { headgear: "brimmed_hat", beard: "goatee", hasGlasses: false, faceShape: "chiseled_hero", primary: [152, 66, 86, 255], secondary: [204, 176, 132, 255], hair: [92, 68, 56, 255] },
  { headgear: "feather_beret", beard: "full", hasGlasses: true, faceShape: "round_child", primary: [68, 118, 172, 255], secondary: [242, 214, 152, 255], hair: [228, 212, 176, 255] },
]);

const NORDIC_HERO_OVERRIDES = Object.freeze({
  princess: { primary: [36, 74, 138, 255], secondary: [236, 186, 68, 255], cape: [228, 132, 118, 255], hair: [34, 28, 42, 255] },
  queen: { primary: [118, 28, 52, 255], secondary: [52, 138, 112, 255], cape: [62, 18, 38, 255], hair: [44, 32, 48, 255] },
  hunter: { primary: [54, 72, 86, 255], secondary: [156, 116, 72, 255], cape: [42, 108, 102, 255], hair: [98, 68, 44, 255] },
  prince: { primary: [58, 128, 178, 255], secondary: [236, 214, 158, 255], cape: [218, 176, 98, 255], hair: [132, 74, 42, 255] },
  crone: { primary: [96, 102, 68, 255], secondary: [158, 92, 62, 255], cape: [76, 82, 58, 255], hair: [198, 196, 188, 255] },
});

function pickDwarfEnsembleVariant(idStr, basePrefabId) {
  const paletteTable = process.env.VF_ART_THEME === "nordic_tapestry" ? NORDIC_DWARF_VARIANTS : ENSEMBLE_DWARF_VARIANTS;
  const numMatch = /(?:dwarf|artisan|miner)[_-]?(\d+)/i.exec(`${castIdHint(idStr)} ${basePrefabId}`);
  if (numMatch) {
    const n = Math.max(1, parseInt(numMatch[1], 10));
    return paletteTable[(n - 1) % paletteTable.length];
  }
  if (/elder|scholar|doc|长者|博学/.test(idStr)) return paletteTable[0];
  if (/smith|forge|铁匠/.test(idStr)) return paletteTable[1];
  if (/lantern|cook|happy|提灯|乐天/.test(idStr)) return paletteTable[2];
  if (/watch|guard|grumpy|守夜/.test(idStr)) return paletteTable[3];
  if (/sleepy|drowsy|瞌睡/.test(idStr)) return paletteTable[4];
  if (/bashful|shy|害羞/.test(idStr)) return paletteTable[5];
  if (/young|dopey|child|小七|年幼/.test(idStr)) return paletteTable[6];
  let h = 0;
  for (let i = 0; i < basePrefabId.length; i++) h = (h * 31 + basePrefabId.charCodeAt(i)) >>> 0;
  return paletteTable[h % paletteTable.length];
}

function castIdHint(s) {
  return String(s || "");
}

/**
 * Synthesizes a `VectorSymbol` (`sym_rig3d_<base_prefab_id>`) from any bipedal actor prefab + cast appearance!
 */
export function synthesizeRig3DSymbolForActor(basePrefabId, actorDef, castEntry = null) {
  const app = {
    ...(actorDef.appearance || {}),
    ...(castEntry?.appearance || {}),
    ...(castEntry?.kitbash || {}),
  };
  const kbPal = app.palette && KITBASH_PALETTES[app.palette] ? KITBASH_PALETTES[app.palette] : null;
  const layers = actorDef.symbol?.layers || [];
  const h = Math.abs(actorDef.bounds?.head_top_y || actorDef.bounds?.height || 245);
  const idStr = `${basePrefabId} ${castEntry?.id || ""} ${castEntry?.name || ""} ${castEntry?.role || ""} ${app.archetype || ""} ${app.physique || ""}`.toLowerCase();
  const voiceId = String(castEntry?.voice || "").toLowerCase();

  // 1. Infer Base Archetype from cast/prefab/voice traits (content-agnostic!)
  let archetype = "prince";
  if (/dwarf|stocky|petite_child|artisan/.test(idStr) || (h < 195 && !/crone|hag|peddler/.test(idStr))) {
    archetype = "dwarf";
  } else if (/stooped|crone|peddler|hag|witch/.test(idStr)) {
    archetype = "crone";
  } else if (/queen|empress|sorceress|monarch|王后|女王/.test(idStr) || voiceId.includes("female_regal")) {
    archetype = "queen";
  } else if (
    app.outfit === "gown" ||
    app.physique === "slender" ||
    /snow|princess|maiden|bride|lady|girl|heroine|公主|少女/.test(idStr) ||
    voiceId.includes("female_gentle")
  ) {
    archetype = "princess";
  } else if (app.physique === "broad" || /hunter|warden|guard|ranger|woodsman|tracker|猎人|侍卫/.test(idStr)) {
    archetype = "hunter";
  }

  const isNordic = process.env.VF_ART_THEME === "nordic_tapestry";
  const nordicHero = isNordic ? NORDIC_HERO_OVERRIDES[archetype] : null;
  const dwarfVariant = archetype === "dwarf" ? pickDwarfEnsembleVariant(idStr, basePrefabId) : null;

  // 2. Extract exact colors from Nordic Tapestry theme, `castEntry.kitbash.palette`, dwarf ensemble matrix, or prefab SVG layers!
  const skinCol = (kbPal && hexToRgba(kbPal.skin0)) || extractLayerColor(layers, (l) => l.anatomy_role === "head_base") || undefined;
  const hairCol =
    (nordicHero && [...nordicHero.hair]) ||
    (isNordic && dwarfVariant ? [...dwarfVariant.hair] : null) ||
    (kbPal && hexToRgba(kbPal.hair)) ||
    (dwarfVariant && !kbPal ? [...dwarfVariant.hair] : null) ||
    extractLayerColor(layers, (l) => l.anatomy_role === "front_hair" || l.anatomy_role === "back_hair") ||
    extractLayerColor(layers, (l) => /hair|beard/i.test(l.id)) ||
    undefined;
  const torsoCol =
    (nordicHero && [...nordicHero.primary]) ||
    (isNordic && dwarfVariant ? [...dwarfVariant.primary] : null) ||
    (kbPal && hexToRgba(kbPal.primary)) ||
    (dwarfVariant && !kbPal ? [...dwarfVariant.primary] : null) ||
    extractLayerColor(layers, (l) => l.anatomy_role === "torso" || /torso|bodice|tunic/i.test(l.id)) ||
    undefined;
  const lowerCol =
    (nordicHero && [...nordicHero.secondary]) ||
    (isNordic && dwarfVariant ? [...dwarfVariant.secondary] : null) ||
    (kbPal && hexToRgba(kbPal.secondary)) ||
    (dwarfVariant && !kbPal ? [...dwarfVariant.secondary] : null) ||
    extractLayerColor(layers, (l) => l.anatomy_role === "lower_garment" || /skirt|gown|coat/i.test(l.id)) ||
    undefined;
  const capeCol =
    (nordicHero && nordicHero.cape ? [...nordicHero.cape] : null) ||
    (kbPal && hexToRgba(kbPal.cape)) ||
    extractLayerColor(layers, (l) => l.anatomy_role === "back_cloak" || /cape|cloak/i.test(l.id)) ||
    undefined;
  const headgearCol = extractLayerColor(layers, (l) => l.anatomy_role === "headgear" || /crown|cap|hat|bow|hood/i.test(l.id)) || undefined;

  const facialStr = String(app.facial || app.accessory || "").toLowerCase();
  const hasExplicitFacial = Boolean(app.facial || app.accessory);
  const hasExplicitHeadgear = Boolean(app.headgear);
  const hasGlasses = hasExplicitFacial ? /glass/.test(facialStr) : Boolean(dwarfVariant?.hasGlasses);
  const hasBeardLayer = layers.some((l) => l.anatomy_role === "facial_hair" || /beard|mustache/i.test(l.id)) || /beard/.test(facialStr);
  const hasCloakLayer = layers.some((l) => l.anatomy_role === "back_cloak" || /cape|cloak/i.test(l.id));
  const hasCrownLayer = layers.some((l) => /crown/i.test(l.id)) || /crown/.test(app.headgear || "");
  const hasBrimmedHat = /brimmed/.test(app.headgear || "");
  const hasPointedCap = !hasBrimmedHat && (/pointed_cap/.test(app.headgear || "") || (!dwarfVariant && layers.some((l) => /pointed/i.test(l.id))));
  const hasFeatherCap = /feather/.test(app.headgear || "");
  const hasBowLayer = layers.some((l) => /bow|ribbon/i.test(l.id)) || /ribbon|bow/.test(app.headgear || "");
  const hasHoodLayer = layers.some((l) => /hood/i.test(l.id)) || /hood/.test(app.headgear || "") || archetype === "crone";

  const headgear = !hasExplicitHeadgear && dwarfVariant
    ? dwarfVariant.headgear
    : hasCrownLayer
      ? "crown"
      : hasBrimmedHat
        ? "brimmed_hat"
        : hasHoodLayer
          ? "hood"
          : hasPointedCap
            ? "pointed_cap"
            : hasFeatherCap
              ? "feather_beret"
              : hasBowLayer
                ? "ribbon_bow"
                : app.headgear === "none"
                  ? "none"
                  : dwarfVariant?.headgear;

  const beard = !hasExplicitFacial && dwarfVariant
    ? dwarfVariant.beard
    : hasExplicitFacial && !/beard/.test(facialStr)
      ? "none"
      : /braided|glasses_beard|^beard$/.test(facialStr)
        ? "full"
        : /goatee|short_beard/.test(facialStr) || hasBeardLayer
          ? "goatee"
          : "none";

  const isNearWhite = (col) => Array.isArray(col) && col[0] > 218 && col[1] > 218 && col[2] > 208;
  const primary =
    archetype === "prince" && isNearWhite(torsoCol) && capeCol && !isNearWhite(capeCol)
      ? capeCol
      : torsoCol || lowerCol || (headgearCol && hasPointedCap ? headgearCol : undefined);
  const secondary = lowerCol && torsoCol && lowerCol.join(",") !== torsoCol.join(",")
    ? lowerCol
    : headgearCol && hasCrownLayer
      ? headgearCol
      : undefined;

  const colors = {};
  if (skinCol) {
    colors.skin = skinCol;
    colors.skinShade = darken(skinCol, 0.88);
  }
  if (hairCol) {
    colors.hair = hairCol;
    colors.hairHi = lighten(hairCol, 54, 130);
  }
  if (primary) {
    colors.primary = primary;
    colors.primaryDark = darken(primary, 0.56);
  }
  if (secondary) {
    colors.secondary = secondary;
    colors.secDark = darken(secondary, 0.68);
  }
  if (capeCol) {
    colors.cape = capeCol;
    colors.capeDark = darken(capeCol, 0.58);
  } else if (primary) {
    colors.cape = darken(primary, 0.72);
    colors.capeDark = darken(primary, 0.45);
  }

  const faceShape =
    app.faceShape ||
    dwarfVariant?.faceShape ||
    (archetype === "princess"
      ? "oval_maiden"
      : archetype === "queen"
        ? "regal_cheek"
        : archetype === "dwarf"
          ? "round_child"
          : archetype === "crone"
            ? "kind_elder"
            : "chiseled_hero");

  const baseSpec = createRig3DSpec(archetype, {
    ...(headgear ? { headgear } : {}),
    beard,
    hasGlasses,
    faceShape,
    hasCloak: Boolean(hasCloakLayer || archetype === "queen" || archetype === "princess" || archetype === "prince" || archetype === "crone"),
    colors,
  });
  const spec = applyStyleAndMatteIntegrationToRig(baseSpec, {
    stylePreset: castEntry?.style_preset || process.env.VF_RIG_STYLE || "classical_fairy",
    matteEnvironment: castEntry?.matte_environment || null,
  });

  const symbolId = `sym_rig3d_${basePrefabId}`;
  return {
    symbolId,
    spec,
    symbolDef: buildRig3DSymbolDef(symbolId, spec),
  };
}

/**
 * Maps Shot Color-Script mood into a motivated 3D key-light vector `lightDir` & `rimColor`.
 */
export function resolveRig3DLightingFromColorScript(colorScript, mood = "") {
  const m = `${colorScript?.preset || ""} ${mood || ""}`.toLowerCase();
  if (/hearth|fire|warm|cottage|candle/.test(m)) {
    return {
      lightDir: [-0.66, 0.24, 0.54],
      rimColor: [255, 204, 118, 156],
    };
  }
  if (/moon|vigil|cold|night|snow|winter/.test(m)) {
    return {
      lightDir: [0.48, 0.74, 0.36],
      rimColor: [176, 226, 255, 152],
    };
  }
  if (/ominous|poison|fury|mirror|dark/.test(m)) {
    return {
      lightDir: [0.18, -0.58, 0.64],
      rimColor: [142, 242, 202, 150],
    };
  }
  if (/dawn|radiant|joy|gold|royal/.test(m)) {
    return {
      lightDir: [0.58, 0.62, 0.48],
      rimColor: [255, 238, 172, 162],
    };
  }
  return {
    lightDir: [-0.52, 0.64, 0.56],
    rimColor: [255, 232, 182, 138],
  };
}

const VISEME_TO_MOUTH = Object.freeze({
  X: [0.0, 0.12],
  A: [0.04, 0.05],
  B: [0.34, 0.18],
  C: [0.62, 0.24],
  D: [0.90, 0.08],
  E: [0.68, -0.18],
  F: [0.36, -0.24],
  G: [0.44, 0.14],
  H: [0.52, 0.06],
});

function sampleVisemeOpenAt(visKfs, t) {
  if (!Array.isArray(visKfs) || visKfs.length === 0) return [0, 0.1];
  let code = "X";
  for (const kf of visKfs) {
    if (t >= kf[0]) code = kf[1];
    else break;
  }
  return VISEME_TO_MOUTH[code] || [0, 0.1];
}

/**
 * Generates a full cinematographic 3D performance layer (`buildRig3DInstanceLayer`) for actor `pa` in shot `sh`!
 */
export function buildShotRig3DActorLayer({
  sh,
  pa,
  actorLayerId,
  symbolId,
  spec,
  dur,
  perfPosition,
  actorScale,
  actorOpacity = 1,
  rimFilters = [],
  isActiveSpeaker = false,
  visemeKeyframes = null,
  seedIdx = 0,
}) {
  const browMood = (() => {
    const m = String(pa.mood || "").toLowerCase();
    if (/fury|angry|rage|ominous|poison/.test(m)) return "fury";
    if (/sorrow|sad|cold|plea|vigil|weep|fear/.test(m)) return "sorrow";
    if (/joy|warm|radiant|dawn|bright/.test(m)) return "joy";
    return "gentle";
  })();

  const { lightDir, rimColor } = resolveRig3DLightingFromColorScript(sh.color_script, pa.mood);
  const faceSign = pa.facing === "left" ? -1 : 1;

  // OTS Rule: Use the foreground-elevated `pa.is_ots_foreground` listener resolved by Stage 3 (`z >= primary.z + 1.0`)!
  const isOtsForeground = Boolean(
    pa.is_ots_foreground || (sh.ots_foreground_id && sh.ots_foreground_id === pa.actor_id)
  );

  // Theatrical 3/4 OTS Rule: keep foreground OTS character in an appealing 3/4 profile (`56°` body + `12°` head = `68°` <= `75°`)
  // instead of turning `116°` backwards into a faceless back-of-head ball!
  const baseYaw = isOtsForeground
    ? faceSign * 56
    : sh.shot_size === "CU" || sh.shot_size === "MCU"
      ? faceSign * 22
      : faceSign * 34;

  const poses = [];
  const mouthKfs = [];
  if (isActiveSpeaker && Array.isArray(visemeKeyframes) && visemeKeyframes.length > 0) {
    for (const kf of visemeKeyframes) {
      const vt = r2(clamp(kf[0], 0, dur));
      const [mo, ms] = VISEME_TO_MOUTH[kf[1]] || [0.02, 0.1];
      mouthKfs.push([vt, r2(mo), r2(ms)]);
    }
    const silentEndT = r2(Math.max(0.08, dur - 0.14));
    const [endMo, endMs] = sampleVisemeOpenAt(visemeKeyframes, silentEndT);
    mouthKfs.push([silentEndT, r2(endMo), r2(endMs)]);
  }

  // CASE A0: Continuous 3D Collapse Transition (`Standing -> Stagger/Kneel -> 90° Horizontal Supine`)!
  if (pa.posture_transition === "collapse_to_supine") {
    const supineY = -spec.hipY * 0.80;
    const tBuckle = r2(Math.min(dur * 0.36, 1.05));
    const tLand = r2(Math.min(dur * 0.82, Math.max(tBuckle + 0.45, dur - 0.35)));
    poses.push(
      {
        t: 0,
        easing: "ease_in",
        pos: [0, 0, 0],
        pelvisRot: [0, faceSign * 26, 0],
        spineRot: [-8, 0, 0],
        headRot: [-12, 0, 0],
        armL: { shoulder: [-58, 18, 22], elbow: 88 },
        armR: { shoulder: [-62, -18, -22], elbow: 92 },
        legL: { hip: [-10, 0, 2], knee: 18 },
        legR: { hip: [-8, 0, -2], knee: 14 },
        gaze: [-faceSign * 5.5, 1.8],
        blink: 0.35,
        mouthOpen: 0.32,
        browMood: "sorrow",
      },
      {
        t: tBuckle,
        easing: "ease_in_out",
        pos: [0, -spec.thighLen * 0.56, 0],
        pelvisRot: [6, 52, 34],
        spineRot: [14, 0, 0],
        headRot: [10, -8, 0],
        armL: { shoulder: [-34, 20, 18], elbow: 94 },
        armR: { shoulder: [-30, -20, -18], elbow: 90 },
        legL: { hip: [-54, 0, 3], knee: 96 },
        legR: { hip: [-44, 0, -3], knee: 88 },
        gaze: [-faceSign * 2.0, -2.5],
        blink: 0.85,
        mouthOpen: 0.12,
        browMood: "sorrow",
      },
      {
        t: tLand,
        easing: "ease_out",
        pos: [0, supineY, 0],
        pelvisRot: [0, 76, 89],
        spineRot: [0, 0, 0],
        headRot: [0, 0, 0],
        armL: { shoulder: [-14, 24, 12], elbow: 96 },
        armR: { shoulder: [-14, -24, -12], elbow: 96 },
        legL: { hip: [-4, 0, 2], knee: 8 },
        legR: { hip: [-4, 0, -2], knee: 8 },
        blink: 1.0,
        mouthOpen: 0.02,
        browMood: "gentle",
      },
      {
        t: dur,
        easing: "ease_in_out",
        pos: [0, supineY, 0],
        pelvisRot: [0, 76, 89],
        headRot: [0, 0, 0],
        armL: { shoulder: [-14, 24, 12], elbow: 96 },
        armR: { shoulder: [-14, -24, -12], elbow: 96 },
        blink: 1.0,
        mouthOpen: 0.02,
        browMood: "gentle",
      }
    );
  } else if (pa.posture === "lying_supine") {
    // CASE A: Horizontal Supine Occupant (Crystal Bier / Bed) — ZERO `_supine` symbol swap!
    const supineY = -spec.hipY * 0.80;
    const awakenAt = typeof pa.awaken_eye_open_at === "number" ? pa.awaken_eye_open_at : null;
    if (awakenAt !== null) {
      const openT = r2(clamp(awakenAt, 0.25, dur - 0.25));
      poses.push(
        {
          t: 0,
          easing: "ease_in_out",
          pos: [0, supineY, 0],
          pelvisRot: [0, 76, 89],
          spineRot: [0, 0, 0],
          headRot: [0, 0, 0],
          armL: { shoulder: [-14, 24, 12], elbow: 96 },
          armR: { shoulder: [-14, -24, -12], elbow: 96 },
          blink: 1.0,
          mouthOpen: 0.02,
          browMood: "gentle",
        },
        {
          t: openT,
          easing: "ease_out",
          pos: [0, supineY, 0],
          pelvisRot: [0, 76, 89],
          spineRot: [4, 0, 0],
          headRot: [4, -10, 0],
          armL: { shoulder: [-16, 20, 14], elbow: 90 },
          armR: { shoulder: [-16, -20, -14], elbow: 90 },
          blink: 0.15,
          mouthOpen: 0.18,
          browMood: "joy",
        },
        {
          t: dur,
          easing: "ease_in_out",
          pos: [0, supineY + 4, 0],
          pelvisRot: [0, 68, 84],
          spineRot: [8, 0, 0],
          headRot: [6, -22, 0],
          armL: { shoulder: [-18, 16, 16], elbow: 80 },
          armR: { shoulder: [-18, -16, -16], elbow: 80 },
          blink: 0.0,
          mouthOpen: 0.14,
          mouthSpread: 0.22,
          browMood: "joy",
        }
      );
    } else {
      poses.push(
        {
          t: 0,
          easing: "ease_in_out",
          pos: [0, supineY, 0],
          pelvisRot: [0, 76, 89],
          headRot: [0, 0, 0],
          armL: { shoulder: [-14, 24, 12], elbow: 96 },
          armR: { shoulder: [-14, -24, -12], elbow: 96 },
          blink: 1.0,
          mouthOpen: 0.02,
          browMood: "gentle",
        },
        {
          t: dur,
          easing: "ease_in_out",
          pos: [0, supineY, 0],
          pelvisRot: [0, 76, 89],
          headRot: [0, 0, 0],
          armL: { shoulder: [-13, 23, 12], elbow: 94 },
          armR: { shoulder: [-13, -23, -12], elbow: 94 },
          blink: 1.0,
          mouthOpen: 0.02,
          browMood: "gentle",
        }
      );
    }
  } else {
    // CASE B: Standing / Seated / Kneeling / Sit-Up Awakening / Mocap-Retargeted Walking / 3D Analytic IK + FACS & Disney Saccades!
    const isSeated = pa.posture === "seated" || pa.pose_requested === "seated";
    const isKneel = !isSeated && (pa.posture === "kneeling" || pa.pose_requested === "kneel" || pa.pose_requested === "weep");
    const req = pa.pose_requested || "idle";
    const isCroneArch = spec.archetype === "crone";

    // Multi-Contact Floor Half-Space ($y \ge 0$) Lower-Body IK Solver (exact 3-point contact for kneel, flat feet for seated/standing!)
    const lowerIK = solveFloorConstrainedLowerBodyIK(spec, { isSeated, isKneel, pelvisPitch: 0 });
    const baseY = lowerIK.baseY;
    const postureLegs = {
      legL: lowerIK.legL,
      legR: lowerIK.legR,
    };

    let tStart = 0;
    if (pa.posture_transition === "sit_up_to_standing") {
      // Smooth continuous 3D `Supine Sit-Up (72°) -> Kneeling Rise (26°) -> Standing Upright (0°)`!
      const riseDur = r2(Math.min(1.42, dur * 0.42));
      poses.push(
        {
          t: 0,
          easing: "ease_out",
          pos: [0, -spec.hipY * 0.64, 0],
          pelvisRot: [0, 62, 72],
          spineRot: [12, 0, 0],
          headRot: [8, -16, 0],
          armL: { shoulder: [-28, 14, 18], elbow: 74 },
          armR: { shoulder: [-28, -14, -18], elbow: 74 },
          legL: { hip: [-36, 0, 3], knee: 64 },
          legR: { hip: [-32, 0, -3], knee: 60 },
          blink: 0.1,
          browLift: 0.42,
          eyeWide: 0.35,
          mouthOpen: 0.08,
          browMood,
        },
        {
          t: r2(riseDur * 0.55),
          easing: "ease_in_out",
          pos: [0, -spec.thighLen * 0.42, 0],
          pelvisRot: [6, baseYaw * 0.6 + 22, 24],
          spineRot: [10, 0, 0],
          headRot: [4, -8, 0],
          armL: { shoulder: [-34, 12, 20], elbow: 68 },
          armR: { shoulder: [-36, -12, -20], elbow: 66 },
          legL: { hip: [-48, 0, 3], knee: 88 },
          legR: { hip: [-34, 0, -3], knee: 72 },
          blink: 0.0,
          browLift: 0.35,
          eyeWide: 0.25,
          mouthOpen: 0.06,
          browMood,
        }
      );
      tStart = riseDur;
    } else if (pa.is_moving && pa.move_dur > 0.25) {
      // Locomotion-to-Posture State Machine (`Walk -> Arrival Stop -> Settle/Kneel/Sit`):
      // NEVER skip walk cycles when end-posture is `kneeling` or `seated` (eliminates knee-sliding across the floor!)
      poses.push(
        ...buildRetargetedMocapWalkPoses({
          spec,
          moveDur: pa.move_dur,
          faceSign,
          browMood,
          heldItem: pa.held_item || null,
          phaseOffset: r2((seedIdx * 0.43) % 2.0),
        })
      );
      if (isKneel || isSeated) {
        // Plant both feet upright at `pa.move_dur` arrival before lowering into `kneel` / `seated` at `settleStart`!
        poses.push({
          t: r2(Math.min(dur - 0.16, pa.move_dur)),
          easing: "ease_out",
          pos: [0, 0, 0],
          pelvisRot: [2, r2(baseYaw), 0],
          spineRot: [6, 0, 0],
          headRot: [4, r2(-faceSign * 8), 0],
          armL: { shoulder: [-14, 6, 16], elbow: 32 },
          armR: { shoulder: [-16, -6, -16], elbow: 34 },
          legL: { hip: [-8, 0, 2], knee: 14 },
          legR: { hip: [4, 0, -2], knee: 10 },
          gaze: [-faceSign * 5, 0],
          blink: 0,
          mouthOpen: 0.02,
          mouthSpread: 0.1,
          browMood,
        });
      }
      tStart = r2(pa.move_dur);
    }

    // Prosody-Synced Smooth `ease_in_out` Body & FACS Choreography (decoupled from dense `mouth_kfs`!)
    const settleStart =
      poses.length > 0
        ? r2(Math.min(dur, Math.max(tStart, (poses[poses.length - 1].t ?? 0) + 0.28)))
        : tStart;
    const prosodyPeaks = isActiveSpeaker ? extractSpeechProsodyPeaks(visemeKeyframes, settleStart, dur) : [];
    const accentByTime = new Map(prosodyPeaks.map((p) => [p.t, p.strength]));

    const span = Math.max(0.3, dur - settleStart);
    const beatStep = isActiveSpeaker ? Math.min(0.85, Math.max(0.54, span * 0.30)) : Math.min(1.15, Math.max(0.60, span * 0.45));
    const candidateTimes = [settleStart, dur, ...prosodyPeaks.map((p) => p.t)];
    for (let bt = settleStart; bt <= dur + 0.01; bt += beatStep) {
      candidateTimes.push(r2(Math.min(dur, bt)));
    }
    candidateTimes.sort((a, b) => a - b);
    // Filter out timestamps closer than 0.26s so easing curves stay buttery-smooth and pose count stays compact!
    const sortedTimes = [];
    for (const ct of candidateTimes) {
      if (sortedTimes.length === 0 || ct - sortedTimes[sortedTimes.length - 1] >= 0.26 || ct === dur) {
        if (sortedTimes.length > 0 && ct === dur && dur - sortedTimes[sortedTimes.length - 1] < 0.14 && sortedTimes.length > 1) {
          sortedTimes[sortedTimes.length - 1] = dur;
        } else {
          sortedTimes.push(ct);
        }
      }
    }

    let prevHeadYaw = null;
    const isReactionSubject = sh.shot_type === "reaction_cutaway" && pa.actor_id === sh.primary_subject;
    sortedTimes.forEach((clampedT, idx) => {
      const reactionPulse = isReactionSubject && idx >= 1 ? (idx % 2 === 1 ? 0.85 : 0.35) : 0;
      const accentStrength = Math.max(accentByTime.get(clampedT) || 0, reactionPulse);
      const isAccentBeat = accentStrength > 0;
      const phRaw = Math.sin(idx * 1.65 + (seedIdx % 5) * 0.7);
      const ph01 = clamp((phRaw + 1) * 0.5 + accentStrength * 0.32, 0, 1);

      const baseHunch = isCroneArch ? 16 : 0;
      const spineLean =
        baseHunch +
        (req === "recoil"
          ? -11
          : req === "lean_over" || isKneel
            ? 12
            : isSeated
              ? 3
              : isActiveSpeaker || isReactionSubject
                ? 3 + phRaw * 2.5 + accentStrength * 3.5
                : phRaw * 1.5);
      const headYaw = isOtsForeground
        ? faceSign * 12
        : -faceSign * 8 + phRaw * (isActiveSpeaker || isReactionSubject ? 7.5 : 3.5);
      const headPitch =
        (isCroneArch ? -7 : 0) +
        (isKneel ? 10 : isActiveSpeaker || isReactionSubject ? phRaw * 4.2 + accentStrength * 5.0 : phRaw * 2.0);
      const headYawDelta = prevHeadYaw === null ? 0 : headYaw - prevHeadYaw;
      prevHeadYaw = headYaw;

      const facs = solveFacsAndSaccadeAt({
        mood: pa.mood,
        browMood,
        reqPose: req,
        isActiveSpeaker: isActiveSpeaker || isReactionSubject,
        isAccentBeat,
        accentStrength,
        faceSign,
        beatIdx: idx,
        seedIdx,
        headYawDelta,
        eyesLocked: pa.eyes_locked || null,
      });

      const ikArms = solveActingArmsWithIK({
        spec,
        pa,
        sh,
        faceSign,
        isActiveSpeaker: isActiveSpeaker || isReactionSubject,
        isSeated,
        isKneel,
        ph: ph01,
      });
      if (pa.hand_pose) {
        if (ikArms.armR) ikArms.armR.handPose = pa.hand_pose;
        if (ikArms.armL && !pa.held_item) ikArms.armL.handPose = pa.hand_pose;
      }

      poses.push({
        t: clampedT,
        easing: "ease_in_out",
        pos: [0, r2(baseY), 0],
        pelvisRot: [0, r2(baseYaw + phRaw * 3.5), 0],
        spineRot: [r2(spineLean), r2(phRaw * 3.2), 0],
        headRot: [r2(headPitch), r2(headYaw), r2(phRaw * 1.8)],
        ...ikArms,
        ...postureLegs,
        gaze: facs.gaze,
        blink: facs.blink,
        browLift: facs.browLift,
        eyeSquint: facs.eyeSquint,
        eyeWide: facs.eyeWide,
        mouthOpen: 0.02,
        mouthSpread: 0.1,
        browMood,
      });
    });
  }

  // Subtle cinema camera 3D perspective angle (`LOW_HERO` / `HIGH_VULNERABLE` / gentle 3D orbit on long contemplative shots!)
  const rigName = String(sh.camera?.rig || "");
  let orbitPitch = 0;
  let orbitYaw = 0;
  if (rigName === "DUTCH_MENACE") orbitPitch = -9;
  else if (rigName === "CRANE_DOWN" || rigName === "ISOLATION_PULL_OUT") orbitPitch = 8;
  else if (sh.shot_size === "ELS" || sh.shot_size === "WS") orbitPitch = 4;

  if (dur >= 3.2 && (rigName === "STILL_CONTEMPLATION" || rigName === "ISOLATION_PULL_OUT") && pa.posture === "lying_supine") {
    orbitYaw = {
      keyframes: [
        [0, -14, "ease_in_out"],
        [dur, 14, "ease_in_out"],
      ],
    };
  }

  const sockets = [];
  if (pa.held_item && pa.vitality === "awake" && pa.posture !== "lying_supine") {
    const propStr = String(pa.held_item);
    const isBuiltInHandShader = /apple|苹果|果|lantern|lamp|灯|火|烛|dagger|sword|blade|knife|匕首|剑|刀/i.test(propStr);
    const harvested = !isBuiltInHandShader ? resolveHarmonizedPropSync(propStr, { role: "prop", anchorOverride: "hand_grip" }) : null;
    sockets.push({
      socket: "hand_r",
      prop: propStr,
      from: 0,
      to: dur,
      ...(harvested?.paths?.length ? { paths: harvested.paths, scale: 0.72 } : {}),
    });
  }

  // Scale calibration: `Rig3DSpec` adult standing height is `~245px` (dwarf `~172px`);
  // match the prefab's world `bounds.height` so camera framing & ensemble de-overlap stay 100% calibrated!
  const rigNativeH = spec.hipY + spec.spineLen + spec.neckLen + spec.headRy * 1.75;
  const prefabH = Math.max(130, Math.abs(pa.posture === "lying_supine" ? 245 : (pa.prefab_height || rigNativeH)));
  const calibratedScale = r2(Math.abs(actorScale) * (prefabH / Math.max(120, rigNativeH)));

  const worldMove = pa.is_moving && pa.move_dur > 0.15
    ? {
        startPos: pa.start_pos,
        endPos: pa.end_pos,
        moveDur: pa.move_dur,
        scale: calibratedScale,
      }
    : null;

  const built = buildRig3DInstanceLayer({
    layerId: actorLayerId,
    symbolId,
    spec,
    duration: dur,
    position: perfPosition,
    scale: [calibratedScale, calibratedScale], // ALWAYS positive X scale — true 3D yaw handles left/right facing!
    z: pa.z,
    speaker: null,
    poses,
    mouthKfs,
    worldMove,
    camera: {
      fov: sh.cinemachine?.fov || 960,
      orbit_yaw: orbitYaw,
      orbit_pitch: orbitPitch,
      target: [0, Math.round(spec.hipY * 0.8), 0],
    },
    lightDir,
    rimColor,
    sockets,
    filters: Array.isArray(rimFilters) ? rimFilters.filter((f) => f?.kind === "blur") : [],
  });

  built.transform.opacity = actorOpacity;
  return built;
}
