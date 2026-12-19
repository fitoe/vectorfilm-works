/**
 * VF-Framework v1 — Zero-Hardcoding Contracts & Validators (`framework/contracts/schemas.mjs`)
 *
 * Enforces strict boundaries between:
 *  1. `vf-prefab/v1` (Visual Assets: Actor Prefabs, Stage Prefabs, Symbolic Prop/Metaphor Prefabs)
 *     - Supports BOTH `storybook` (Cartoon Saloon / Gris theatrical key-pose style)
 *       AND `kurzgesagt` (Geometric Motion-Graphic narrative metaphor style).
 *  2. `vf-story-graph/v1` (Narrative Input: Scenes, Beats, Cast Bindings, Continuity & Trait Rules)
 *
 * ZERO character names or story names exist anywhere in this contract module.
 */

export const SUPPORTED_STYLES = new Set(["storybook", "kurzgesagt"]);
export const LOCOMOTION_MODES = new Set(["walk", "fly", "float", "morph", "none"]);
export const ANCHOR_KINDS = new Set(["ground", "pedestal", "sky", "center", "seat", "bed"]);
export const VITALITY_STATES = new Set(["awake", "asleep", "unconscious"]);
export const POSTURE_MODES = new Set(["standing", "lying_supine", "kneeling", "seated", "floating"]);
export const VISEME_CODES = ["X", "A", "B", "C", "D", "E", "F"];

/**
 * Canonical Anatomical Depth Slots inside an Actor Symbol (-50..+50, scaled by 1e-3 in engine).
 * Enforced at prefab ingestion time so neck-over-clothes or rear-hair-over-throat is impossible.
 */
export const ACTOR_ANATOMY_Z = Object.freeze({
  SHADOW: -40,
  BACK_AURA: -30,
  BACK_CLOAK: -24,
  BACK_HAIR: -18,
  LEGS: -12,
  LOWER_GARMENT: -6,
  COLLAR_BACK: -3,
  NECK: -1,
  TORSO_GARMENT: 2,
  COLLAR_FRONT: 5,
  ARM_BACK: -9,
  HEAD_BASE: 10,
  FACE_SHADING: 12,
  EYES: 16,
  BROWS: 19,
  MOUTH: 22,
  FRONT_HAIR: 26,
  HEADGEAR: 30,
  ARM_FRONT: 34,
  PROP_HAND: 38,
  FG_EFFECT: 44,
});

export function validateActorPrefab(prefab) {
  const errors = [];
  const id = prefab?.id || "<unknown_actor>";
  if (prefab?.schema !== "vf-prefab.actor/v1") {
    errors.push(`${id}: schema must be 'vf-prefab.actor/v1'.`);
  }
  if (!SUPPORTED_STYLES.has(prefab?.style)) {
    errors.push(`${id}: style '${prefab?.style}' must be one of ${[...SUPPORTED_STYLES].join(", ")}.`);
  }
  const traits = prefab?.traits || {};
  if (!LOCOMOTION_MODES.has(traits.locomotion)) {
    errors.push(`${id}: traits.locomotion '${traits.locomotion}' invalid.`);
  }
  if (!ANCHOR_KINDS.has(traits.mount_anchor)) {
    errors.push(`${id}: traits.mount_anchor '${traits.mount_anchor}' invalid.`);
  }
  const bounds = prefab?.bounds;
  if (!bounds || typeof bounds.width !== "number" || typeof bounds.height !== "number" || typeof bounds.head_top_y !== "number") {
    errors.push(`${id}: bounds { width, height, head_top_y, chest_y, mouth_box } required for Bounding-Box Camera Framing.`);
  }
  const poses = prefab?.poses || [];
  if (!Array.isArray(poses) || !poses.includes("idle")) {
    errors.push(`${id}: poses[] must include at least 'idle'.`);
  }
  if (traits.locomotion === "walk" && (!poses.includes("walk_a") || !poses.includes("walk_b"))) {
    errors.push(`${id}: walking actor must provide 'walk_a' and 'walk_b' key poses.`);
  }

  // Validate compiled symbol anatomical Z-order invariants if symbol is attached
  if (prefab?.symbol?.layers) {
    const layers = prefab.symbol.layers;
    const zOf = (l) => Number(l?.transform?.z ?? 0);
    const necks = layers.filter((l) => l.anatomy_role === "neck" || /_neck\b/.test(l.id));
    const torsos = layers.filter((l) => l.anatomy_role === "torso_garment" || /_(torso|bodice|coat|dress_top)\b/.test(l.id));
    const heads = layers.filter((l) => l.anatomy_role === "head_base" || /_head_base\b|_face\b/.test(l.id));
    const backHairs = layers.filter((l) => l.anatomy_role === "back_hair" || /_back_hair\b|_back_hood\b/.test(l.id));

    if (necks.length && torsos.length) {
      const maxNeck = Math.max(...necks.map(zOf));
      const minTorso = Math.min(...torsos.map(zOf));
      if (maxNeck >= minTorso) {
        errors.push(`${id}: anatomical Z violation — neck (${maxNeck}) >= torso_garment (${minTorso}).`);
      }
    }
    if (necks.length && heads.length) {
      const maxNeck = Math.max(...necks.map(zOf));
      const minHead = Math.min(...heads.map(zOf));
      if (maxNeck >= minHead) {
        errors.push(`${id}: anatomical Z violation — neck (${maxNeck}) >= head_base (${minHead}).`);
      }
    }
    if (backHairs.length && necks.length) {
      const maxBh = Math.max(...backHairs.map(zOf));
      const minNeck = Math.min(...necks.map(zOf));
      if (maxBh >= minNeck) {
        errors.push(`${id}: anatomical Z violation — back_hair (${maxBh}) >= neck (${minNeck}).`);
      }
    }

    // Check SVG arc prohibition (CPU/GPU parity)
    for (const l of layers) {
      const d = l?.vector_shape?.d;
      if (typeof d === "string" && /\b[Aa]\s*[-0-9.]/.test(d)) {
        errors.push(`${id}.${l.id}: SVG arc 'A/a' command prohibited; use pure cubic Bézier 'C'.`);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

export function validateStagePrefab(stage) {
  const errors = [];
  const id = stage?.id || "<unknown_stage>";
  if (stage?.schema !== "vf-prefab.stage/v1") {
    errors.push(`${id}: schema must be 'vf-prefab.stage/v1'.`);
  }
  if (!SUPPORTED_STYLES.has(stage?.style)) {
    errors.push(`${id}: style '${stage?.style}' invalid.`);
  }
  for (const aspect of ["16:9", "9:16"]) {
    const lay = stage?.layouts?.[aspect];
    if (!lay) {
      errors.push(`${id}: missing native '${aspect}' layout (vertical must be natively laid out, never center-cropped!).`);
      continue;
    }
    const [expW, expH] = aspect === "16:9" ? [1280, 720] : [720, 1280];
    if (lay.width !== expW || lay.height !== expH) {
      errors.push(`${id}[${aspect}]: dimensions ${lay.width}x${lay.height} must be ${expW}x${expH}.`);
    }
    if (typeof lay.ground_y !== "number") {
      errors.push(`${id}[${aspect}]: ground_y number required.`);
    }
    if (!lay.anchors || typeof lay.anchors !== "object" || Object.keys(lay.anchors).length === 0) {
      errors.push(`${id}[${aspect}]: anchors map required.`);
    }
    // Verify parent-child light beam binding: any layer marked `is_light_beam` MUST have `parent` pointing to an existing light source layer!
    const layerIds = new Set((lay.layers || []).map((l) => l.id));
    for (const l of lay.layers || []) {
      if (l.is_light_beam && (!l.parent || !layerIds.has(l.parent))) {
        errors.push(`${id}[${aspect}].${l.id}: light beam must declare 'parent' bound to its light source layer (prevents moonlight drift!).`);
      }
      const d = l?.vector_shape?.d;
      if (typeof d === "string" && /\b[Aa]\s*[-0-9.]/.test(d)) {
        errors.push(`${id}[${aspect}].${l.id}: SVG arc 'A/a' command prohibited.`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

export function validateSetpiecePrefab(setpiece) {
  const errors = [];
  const id = setpiece?.id || "<unknown_setpiece>";
  if (setpiece?.schema !== "vf-prefab.setpiece/v1") {
    errors.push(`${id}: schema must be 'vf-prefab.setpiece/v1'.`);
  }
  if (!SUPPORTED_STYLES.has(setpiece?.style)) {
    errors.push(`${id}: style '${setpiece?.style}' invalid.`);
  }
  if (!setpiece?.mount || !Array.isArray(setpiece.mount.offset) || setpiece.mount.offset.length !== 2) {
    errors.push(`${id}: mount { offset: [dx, dy], required_posture } required.`);
  }
  if (setpiece?.mount?.required_posture && !POSTURE_MODES.has(setpiece.mount.required_posture)) {
    errors.push(`${id}: mount.required_posture '${setpiece.mount.required_posture}' invalid.`);
  }
  for (const sym of [setpiece?.backSymbol, setpiece?.frontSymbol].filter(Boolean)) {
    for (const l of sym.layers || []) {
      const d = l?.vector_shape?.d;
      if (typeof d === "string" && /\b[Aa]\s*[-0-9.]/.test(d)) {
        errors.push(`${id}.${l.id}: SVG arc 'A/a' command prohibited.`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

export function validateStoryGraph(story, prefabRegistry) {
  const errors = [];
  if (story?.schema !== "vf-story-graph/v1") {
    errors.push(`Story '${story?.id}': schema must be 'vf-story-graph/v1'.`);
  }
  if (!SUPPORTED_STYLES.has(story?.style)) {
    errors.push(`Story '${story?.id}': style '${story?.style}' must be 'storybook' or 'kurzgesagt'.`);
  }
  const castMap = new Map();
  for (const c of story?.cast || []) {
    const actorPrefab = prefabRegistry.actors.get(c.prefab);
    if (!actorPrefab) {
      errors.push(`Cast '${c.id}': actor prefab '${c.prefab}' not found in registry.`);
    } else {
      castMap.set(c.id, { ...c, prefabDef: actorPrefab });
    }
    if (c.forms && typeof c.forms === "object") {
      for (const [formKey, formPrefabId] of Object.entries(c.forms)) {
        if (!prefabRegistry.actors.has(formPrefabId)) {
          errors.push(`Cast '${c.id}' form '${formKey}': actor prefab '${formPrefabId}' not found in registry.`);
        }
      }
    }
  }
  const stageMap = new Map();
  for (const loc of story?.locations || []) {
    const stagePrefab = prefabRegistry.stages.get(loc.prefab);
    if (!stagePrefab) {
      errors.push(`Location '${loc.id}': stage prefab '${loc.prefab}' not found in registry.`);
    } else {
      stageMap.set(loc.id, { ...loc, prefabDef: stagePrefab });
    }
  }

  for (const sc of story?.scenes || []) {
    const loc = stageMap.get(sc.location);
    if (!loc) {
      errors.push(`Scene '${sc.id}': unknown location '${sc.location}'.`);
      continue;
    }
    for (const beat of sc.beats || []) {
      for (const act of beat.actors || []) {
        const actorId = typeof act === "string" ? act : act.id;
        const c = castMap.get(actorId);
        if (!c) {
          errors.push(`Beat '${beat.id}': unknown cast member '${actorId}'.`);
          continue;
        }
        // Physical Trait Enforcement: immovable actors (e.g. statues/diagrams with locomotion='none') cannot walk/enter!
        const moveTarget = typeof act === "object" ? act.move_to : null;
        if (c.prefabDef.traits.locomotion === "none" && (moveTarget || (beat.kind === "enter" && beat.mover === actorId))) {
          errors.push(
            `Beat '${beat.id}': cast '${actorId}' uses prefab '${c.prefab}' with traits.locomotion='none' and CANNOT walk or move!`
          );
        }
        // Anchor Capability Enforcement: if actor requires a specific mount_anchor (e.g. 'pedestal'), stage must provide it!
        const reqAnchor = typeof act === "object" && act.anchor ? act.anchor : c.prefabDef.traits.mount_anchor;
        if (reqAnchor === "pedestal") {
          const hasPed16 = Boolean(loc.prefabDef.layouts["16:9"]?.anchors?.pedestal_top);
          const hasPed9 = Boolean(loc.prefabDef.layouts["9:16"]?.anchors?.pedestal_top);
          if (!hasPed16 || !hasPed9) {
            errors.push(`Beat '${beat.id}': cast '${actorId}' requires 'pedestal_top' anchor, which is missing on location '${sc.location}'.`);
          }
        }
      }
      if (beat.prop) {
        if (!prefabRegistry.props.has(beat.prop)) {
          errors.push(`Beat '${beat.id}': symbolic prop/metaphor prefab '${beat.prop}' not found in registry.`);
        }
      }
      for (const sp of beat.setpieces || sc.setpieces || []) {
        const spPrefabId = typeof sp === "string" ? sp : sp.prefab;
        if (spPrefabId && prefabRegistry.setpieces && !prefabRegistry.setpieces.has(spPrefabId)) {
          errors.push(`Beat '${beat.id}': setpiece prefab '${spPrefabId}' not found in registry.`);
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}
