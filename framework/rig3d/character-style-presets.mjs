/**
 * VF-Rig3D: Multi-Style 3D Character Geometry Presets & Matte-Painting Color Integration
 * (`framework/rig3d/character-style-presets.mjs`)
 *
 * Solves the "every 3D character looks like the same recolored mannequin" problem by
 * parameterizing true silhouette proportions (head-to-body ratio, limb taper, eye scale,
 * skirt/shoulder geometry, stroke weight, and cel-shading contrast) AND blending the
 * active matte-painting background's extracted ambient/rim light in Oklab space so 3D
 * characters sit naturally inside hand-painted 2D backgrounds.
 */
import { converter, clampChroma } from "culori";

const toOklab = converter("oklab");
const toRgb = converter("rgb");

export const CHARACTER_STYLE_PRESETS = Object.freeze({
  storybook_chibi: {
    id: "storybook_chibi",
    label: "Storybook Chibi (3.5-Head Picture Book)",
    proportions: {
      headScale: 1.32,
      torsoHeightScale: 0.78,
      torsoWidthScale: 1.08,
      limbLengthScale: 0.76,
      limbThicknessScale: 1.12,
      skirtFlareScale: 1.28,
      eyeScale: 1.35,
    },
    rendering: {
      strokeWidth: 2.2,
      strokeColor: [72, 48, 42, 235],
      celShadowFactor: 0.78,
      rimStrength: 0.45,
      softShading: true,
    },
  },
  anime_cel: {
    id: "anime_cel",
    label: "Anime Cel-Shaded (6.5-Head Feature Anime)",
    proportions: {
      headScale: 0.90,
      torsoHeightScale: 1.12,
      torsoWidthScale: 0.88,
      limbLengthScale: 1.18,
      limbThicknessScale: 0.84,
      skirtFlareScale: 1.05,
      eyeScale: 1.18,
    },
    rendering: {
      strokeWidth: 1.5,
      strokeColor: [24, 22, 34, 255],
      celShadowFactor: 0.64,
      rimStrength: 0.72,
      softShading: false,
    },
  },
  classical_fairy: {
    id: "classical_fairy",
    label: "Classical European Fairy Tale (5.5-Head Gouache)",
    proportions: {
      headScale: 1.0,
      torsoHeightScale: 1.04,
      torsoWidthScale: 0.95,
      limbLengthScale: 1.06,
      limbThicknessScale: 0.92,
      skirtFlareScale: 1.36,
      eyeScale: 1.02,
    },
    rendering: {
      strokeWidth: 1.8,
      strokeColor: [52, 40, 48, 220],
      celShadowFactor: 0.72,
      rimStrength: 0.55,
      softShading: true,
    },
  },
  papercut_folk: {
    id: "papercut_folk",
    label: "Papercut Folklore (4.5-Head Lineless Cutout)",
    proportions: {
      headScale: 1.14,
      torsoHeightScale: 0.92,
      torsoWidthScale: 1.15,
      limbLengthScale: 0.90,
      limbThicknessScale: 1.05,
      skirtFlareScale: 1.42,
      eyeScale: 0.92,
    },
    rendering: {
      strokeWidth: 0.0,
      strokeColor: [0, 0, 0, 0],
      celShadowFactor: 0.68,
      rimStrength: 0.30,
      softShading: false,
    },
  },
});

export function resolveCharacterStylePreset(styleName = "classical_fairy") {
  const key = String(styleName || "classical_fairy").trim().toLowerCase();
  return CHARACTER_STYLE_PRESETS[key] || CHARACTER_STYLE_PRESETS.classical_fairy;
}

/**
 * Perceptually blends two RGBA [0..255] colors in Oklab space (`t` in 0..1).
 */
export function blendRgbaOklab(baseRgba, tintRgba, t = 0.25) {
  if (!Array.isArray(baseRgba) || !Array.isArray(tintRgba)) return baseRgba;
  const weight = Math.max(0, Math.min(1, Number(t) || 0));
  const c1 = toOklab({ mode: "rgb", r: baseRgba[0] / 255, g: baseRgba[1] / 255, b: baseRgba[2] / 255 });
  const c2 = toOklab({ mode: "rgb", r: tintRgba[0] / 255, g: tintRgba[1] / 255, b: tintRgba[2] / 255 });
  const mixed = {
    mode: "oklab",
    l: c1.l + (c2.l - c1.l) * weight,
    a: c1.a + (c2.a - c1.a) * weight,
    b: c1.b + (c2.b - c1.b) * weight,
  };
  const rgb = toRgb(clampChroma(mixed, "oklab"));
  return [
    Math.round(Math.max(0, Math.min(1, rgb.r)) * 255),
    Math.round(Math.max(0, Math.min(1, rgb.g)) * 255),
    Math.round(Math.max(0, Math.min(1, rgb.b)) * 255),
    baseRgba[3] ?? 255,
  ];
}

/**
 * Applies a Character Style Preset + Matte-Painting Color Environment onto a Rig3D spec,
 * modifying true silhouette proportions and harmonizing shadow/rim colors with the background.
 */
export function applyStyleAndMatteIntegrationToRig(rigSpec, opts = {}) {
  const spec = structuredClone(rigSpec || {});
  const preset = resolveCharacterStylePreset(opts.stylePreset || spec.style_preset || "classical_fairy");
  const matteEnv = opts.matteEnvironment || null;

  spec.style_preset = preset.id;
  spec.proportions = {
    ...(spec.proportions || {}),
    ...preset.proportions,
  };
  spec.rendering = {
    ...(spec.rendering || {}),
    ...preset.rendering,
  };

  // Scale actual Rig3D runtime geometry dimensions so head-to-body ratio & silhouette truly change on screen!
  const p = preset.proportions;
  const sc = (val, factor) => (typeof val === "number" ? Number((val * factor).toFixed(2)) : val);
  if (typeof spec.headRx === "number") spec.headRx = sc(spec.headRx, p.headScale);
  if (typeof spec.headRy === "number") spec.headRy = sc(spec.headRy, p.headScale);
  if (typeof spec.headRz === "number") spec.headRz = sc(spec.headRz, p.headScale);
  if (typeof spec.spineLen === "number") spec.spineLen = sc(spec.spineLen, p.torsoHeightScale);
  if (typeof spec.shoulderW === "number") spec.shoulderW = sc(spec.shoulderW, p.torsoWidthScale);
  if (typeof spec.upperArmLen === "number") spec.upperArmLen = sc(spec.upperArmLen, p.limbLengthScale);
  if (typeof spec.foreArmLen === "number") spec.foreArmLen = sc(spec.foreArmLen, p.limbLengthScale);
  if (typeof spec.thighLen === "number") spec.thighLen = sc(spec.thighLen, p.limbLengthScale);
  if (typeof spec.shinLen === "number") spec.shinLen = sc(spec.shinLen, p.limbLengthScale);
  if (typeof spec.hipY === "number") spec.hipY = sc(spec.hipY, p.limbLengthScale);
  if (Array.isArray(spec.waistR)) spec.waistR = [sc(spec.waistR[0], p.torsoWidthScale), sc(spec.waistR[1], p.torsoWidthScale)];
  if (Array.isArray(spec.chestR)) spec.chestR = [sc(spec.chestR[0], p.torsoWidthScale), sc(spec.chestR[1], p.torsoWidthScale)];
  if (Array.isArray(spec.skirtR)) spec.skirtR = [sc(spec.skirtR[0], p.skirtFlareScale), sc(spec.skirtR[1], p.skirtFlareScale)];
  if (typeof spec.skirtHemY === "number") spec.skirtHemY = sc(spec.skirtHemY, p.limbLengthScale);

  if (spec.colors && matteEnv) {
    const ambient = matteEnv.ambientTint;
    const key = matteEnv.keyLightTint;
    const rim = matteEnv.rimLightTint;
    const mixAmt = Number(opts.integrationStrength ?? 0.24);

    if (ambient && spec.colors.primaryDark) {
      spec.colors.primaryDark = blendRgbaOklab(spec.colors.primaryDark, ambient, mixAmt * 1.25);
    }
    if (ambient && spec.colors.skinShade) {
      spec.colors.skinShade = blendRgbaOklab(spec.colors.skinShade, ambient, mixAmt * 0.65);
    }
    if (key && spec.colors.primary) {
      spec.colors.primary = blendRgbaOklab(spec.colors.primary, key, mixAmt * 0.5);
    }
    if (key && spec.colors.secondary) {
      spec.colors.secondary = blendRgbaOklab(spec.colors.secondary, key, mixAmt * 0.5);
    }
    if (rim) {
      spec.colors.rimLight = [...rim];
    }
    if (matteEnv.fogColor) {
      spec.colors.depthFog = [...matteEnv.fogColor];
    }
  }

  return spec;
}
