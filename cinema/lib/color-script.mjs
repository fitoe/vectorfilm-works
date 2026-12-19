/**
 * VF-Cinema Color Script & LookDev Engine (Pixar Color Script / OCIO inspired)
 *
 * Resolves hierarchical look tokens & post-process grades:
 *   default_look -> scene_grades[scene_id] -> stage variant -> shot_grades[shot_id] -> shot.post_process_override
 * Also expands semantic color tokens ("$color.key_light", "$color.rim_light", etc.) in layer fills/strokes.
 */
import { validateAgainstSchema } from "./schema-validator.mjs";

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function validateColorScript(cs) {
  if (!cs) return { ok: true, errors: [] };
  return validateAgainstSchema(cs, "vf-cinema.colorscript.schema.json");
}

export function resolveShotLook({ colorScript, shot, variantPostProcess = null }) {
  if (!colorScript) {
    return { lookId: null, tokens: {}, postProcess: variantPostProcess || {} };
  }

  const looks = colorScript.looks || {};
  const defaultId = colorScript.default_look || Object.keys(looks)[0] || null;
  const sceneLookId = shot.scene_id ? colorScript.scene_grades?.[shot.scene_id] : null;
  const shotEntry = colorScript.shot_grades?.[shot.id];
  const shotLookId = typeof shotEntry === "string" ? shotEntry : shotEntry?.look || null;

  const activeLookId = shotLookId || sceneLookId || defaultId;
  const baseLook = defaultId ? looks[defaultId] || {} : {};
  const sceneLook = sceneLookId ? looks[sceneLookId] || {} : {};
  const shotLook = shotLookId ? looks[shotLookId] || {} : {};

  const tokens = {
    ...(baseLook.tokens || {}),
    ...(sceneLook.tokens || {}),
    ...(shotLook.tokens || {}),
  };

  const pp = {
    ...(baseLook.post_process || {}),
    ...(sceneLook.post_process || {}),
    ...(variantPostProcess || {}),
    ...(shotLook.post_process || {}),
    ...(shot.post_process_override || {}),
  };

  if (tokens.rim_light && !pp.rim_color) {
    pp.rim_color = [...tokens.rim_light];
  }

  if (shotEntry && typeof shotEntry === "object") {
    if (typeof shotEntry.warmth_delta === "number") {
      pp.warmth = Number(clamp((pp.warmth ?? 0) + shotEntry.warmth_delta, -1, 1).toFixed(3));
    }
    if (typeof shotEntry.vignette_delta === "number") {
      pp.vignette = Number(clamp((pp.vignette ?? 0.2) + shotEntry.vignette_delta, 0, 1).toFixed(3));
    }
    if (typeof shotEntry.bloom_delta === "number") {
      pp.bloom_intensity = Number(clamp((pp.bloom_intensity ?? 0.16) + shotEntry.bloom_delta, 0, 1).toFixed(3));
    }
  }

  return { lookId: activeLookId, tokens, postProcess: pp };
}

/**
 * Recursively replaces string color tokens like "$color.accent" with RGBA arrays from the active look.
 */
export function expandColorTokens(node, tokens) {
  if (!tokens || Object.keys(tokens).length === 0) return node;
  if (typeof node === "string" && node.startsWith("$color.")) {
    const key = node.slice("$color.".length);
    return tokens[key] ? [...tokens[key]] : node;
  }
  if (Array.isArray(node)) {
    return node.map((item) => expandColorTokens(item, tokens));
  }
  if (node && typeof node === "object") {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      out[k] = expandColorTokens(v, tokens);
    }
    return out;
  }
  return node;
}

export function generateColorScriptSummary(colorScript, compiledShots) {
  if (!colorScript) return [];
  return compiledShots.map((s) => {
    const pp = s.post_process || {};
    return {
      shot: s.id,
      warmth: pp.warmth ?? 0,
      vignette: pp.vignette ?? 0,
      bloom: pp.bloom_intensity ?? 0,
      rim: pp.rim_color || null,
    };
  });
}
