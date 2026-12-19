/**
 * VF-Cinema Layered Animation, Motion Retargeting & Native StateMachine Compiler
 * (Maya Animation Layers / Unreal AnimGraph / Rive State Machine inspired)
 *
 * Features:
 *  - Bone Masks: upper_body, head_only, lower_body, arms_only, full_body
 *  - 3-Layer Animation Composition: Base + Override (bone-masked) + Additive (breathe/tremble/glance)
 *  - Proportional Motion Retargeting (scales hip y-bounce by actor_height / 280)
 *  - Emits native VectorFilm v0.4.0 `state_machines` (Rive-style multi-layer StateMachine + 1D BlendTree)
 */

export const BONE_MASKS = {
  full_body: ["hip", "torso", "head", "arm_r", "arm_l", "leg_r", "leg_l", "cloak"],
  upper_body: ["torso", "head", "arm_r", "arm_l", "cloak"],
  head_only: ["head"],
  arms_only: ["arm_r", "arm_l"],
  lower_body: ["hip", "leg_r", "leg_l"],
};

// Built-in additive / secondary micro-acting clips
export const MICRO_ACTING_CLIPS = {
  breathe_calm: {
    duration: 2.8,
    loop: true,
    bones: {
      torso: { rot: [[0, 0], [1.4, 1.8], [2.8, 0]] },
      head: { rot: [[0, 0], [1.4, -1.2], [2.8, 0]] },
    },
  },
  breathe_tense: {
    duration: 1.1,
    loop: true,
    bones: {
      torso: { rot: [[0, -1.5], [0.55, 2.8], [1.1, -1.5]] },
      head: { rot: [[0, 1.5], [0.55, -2.5], [1.1, 1.5]] },
    },
  },
  fear_glance: {
    duration: 1.6,
    loop: true,
    bones: {
      head: { rot: [[0, -8], [0.45, -16], [0.95, 6], [1.6, -8]] },
    },
  },
  angry_tremble: {
    duration: 0.48,
    loop: true,
    bones: {
      head: { rot: [[0, -2.5], [0.12, 2.5], [0.24, -2.0], [0.36, 2.0], [0.48, -2.5]] },
      torso: { rot: [[0, -1.2], [0.24, 1.5], [0.48, -1.2]] },
    },
  },
};

function round2(n) {
  return Number(n.toFixed(2));
}

function sampleTrack(kfs, t, clipDur) {
  if (!Array.isArray(kfs) || kfs.length === 0) return 0;
  const wrapped = clipDur > 0 ? ((t % clipDur) + clipDur) % clipDur : 0;
  if (wrapped <= kfs[0][0]) return kfs[0][1];
  for (let i = 1; i < kfs.length; i++) {
    const [t0, v0] = kfs[i - 1];
    const [t1, v1] = kfs[i];
    if (wrapped <= t1) {
      const f = t1 > t0 ? (wrapped - t0) / (t1 - t0) : 1;
      return v0 + (v1 - v0) * f;
    }
  }
  return kfs[kfs.length - 1][1];
}

function cloneClip(clip) {
  return JSON.parse(JSON.stringify(clip));
}

/**
 * Compiles a 3-layer animation spec (base + override + additive) + proportional retargeting
 * into a concrete clip registered in `animLibrary`.
 */
export function resolveLayeredClip({ block, baseLibrary, extraLibrary, actorHeight = 280 }) {
  const allClips = { ...MICRO_ACTING_CLIPS, ...baseLibrary, ...extraLibrary };
  const layers = block.anim_layers;
  const heightRatio = Math.max(0.55, Math.min(1.4, actorHeight / 280));

  // Fast path: plain clip without layering or extreme retargeting
  if (!layers && Math.abs(heightRatio - 1.0) < 0.08) {
    return block.clip || "idle";
  }

  const baseName = layers?.base || block.clip || "idle";
  const baseClip = allClips[baseName] || allClips.idle;
  const overrideSpec = layers?.override || null;
  const additiveSpec = layers?.additive || null;

  const compId = [
    "comp",
    baseName,
    overrideSpec ? `ov_${overrideSpec.mask || "upper_body"}_${overrideSpec.clip}` : null,
    additiveSpec ? `add_${additiveSpec.clip}` : null,
    Math.abs(heightRatio - 1.0) >= 0.08 ? `h${Math.round(heightRatio * 100)}` : null,
  ]
    .filter(Boolean)
    .join("__");

  if (extraLibrary[compId]) return compId;

  const out = cloneClip(baseClip);
  const dur = out.duration || 2.0;

  // 1. Apply Override Layer (bone-masked)
  if (overrideSpec && allClips[overrideSpec.clip]) {
    const ovClip = allClips[overrideSpec.clip];
    const maskBones = new Set(BONE_MASKS[overrideSpec.mask || "upper_body"] || BONE_MASKS.upper_body);
    const weight = overrideSpec.weight ?? 1.0;

    for (const [bone, tracks] of Object.entries(ovClip.bones || {})) {
      if (!maskBones.has(bone)) continue;
      if (!out.bones[bone]) out.bones[bone] = {};
      for (const [prop, kfs] of Object.entries(tracks)) {
        const baseKfs = out.bones[bone][prop];
        const sampleTimes = [0, 0.25, 0.5, 0.75, 1.0].map((f) => round2(f * dur));
        out.bones[bone][prop] = sampleTimes.map((t) => {
          const ovVal = sampleTrack(kfs, t, ovClip.duration || dur);
          const bVal = baseKfs ? sampleTrack(baseKfs, t, dur) : 0;
          return [t, round2(bVal * (1 - weight) + ovVal * weight)];
        });
      }
    }
  }

  // 2. Apply Additive Layer
  if (additiveSpec && allClips[additiveSpec.clip]) {
    const addClip = allClips[additiveSpec.clip];
    const weight = additiveSpec.weight ?? 0.5;
    for (const [bone, tracks] of Object.entries(addClip.bones || {})) {
      if (!out.bones[bone]) out.bones[bone] = {};
      for (const [prop, kfs] of Object.entries(tracks)) {
        const baseKfs = out.bones[bone][prop];
        const sampleTimes = [0, 0.2, 0.4, 0.6, 0.8, 1.0].map((f) => round2(f * dur));
        out.bones[bone][prop] = sampleTimes.map((t) => {
          const addVal = sampleTrack(kfs, t, addClip.duration || dur) * weight;
          const bVal = baseKfs ? sampleTrack(baseKfs, t, dur) : 0;
          return [t, round2(bVal + addVal)];
        });
      }
    }
  }

  // 3. Proportional Motion Retargeting (hip bounce scales with leg/body height)
  if (Math.abs(heightRatio - 1.0) >= 0.08 && out.bones?.hip?.y) {
    out.bones.hip.y = out.bones.hip.y.map(([t, v, ...rest]) => [t, round2(v * heightRatio), ...rest]);
  }

  extraLibrary[compId] = out;
  return compId;
}

/**
 * Generates a native VectorFilm v0.4.0 `StateMachine` for an actor layer in a shot,
 * exposing `tension` (1D BlendTree) and `excited` trigger for interactive Studio / <vf-player> playback.
 */
export function buildActorStateMachine({ shotId, actorId, layerId, initialMood = "neutral" }) {
  return {
    id: `sm_${shotId}_${actorId}`,
    inputs: [
      { type: "number", name: "tension", default: initialMood === "angry" || initialMood === "fear" ? 0.8 : 0.2 },
      { type: "bool", name: "speaking", default: false },
      { type: "trigger", name: "react" },
    ],
    layers: [
      {
        name: "posture_intensity",
        initial_state: "calm",
        blend_mode: "additive",
        states: [
          {
            name: "calm",
            target_layer: layerId,
            blend_tree: {
              input: "tension",
              stops: [
                { threshold: 0.0, props: { rotation: 0.0 } },
                { threshold: 0.5, props: { rotation: 1.2 } },
                { threshold: 1.0, props: { rotation: 3.2 } },
              ],
            },
          },
          {
            name: "reactive",
            target_layer: layerId,
            props: { rotation: -2.8 },
          },
        ],
        transitions: [
          {
            from: "calm",
            to: "reactive",
            blend_duration: 0.18,
            trigger: "react",
            conditions: [{ input: "tension", op: "gte", value: 0.65 }],
          },
          {
            from: "reactive",
            to: "calm",
            blend_duration: 0.35,
            conditions: [{ input: "tension", op: "lt", value: 0.45 }],
          },
        ],
      },
    ],
  };
}
