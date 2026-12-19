/**
 * VF-Framework v5 — Event-Driven Pure-Vector Cinematic VFX Library
 * (`framework/vfx/vfx-library.mjs`)
 *
 * Provides 8 deterministic, 100% pure-vector event-driven visual effects (`BlendMode::Screen` +
 * animated cubic-Bézier bursts + GPU `ParticleEmitter`s) synced to dramatic beats:
 *  - `lightning`     : Forked sky bolt + double screen-space exposure flash
 *  - `magic_burst`   : Expanding concentric starlight rings + rising golden sparkles
 *  - `poison_mist`   : Billowing toxic ground vapor waves + rising emerald spores
 *  - `fire_sparks`   : Turbulent rising ember particles + warm hearth/fire floor pulse
 *  - `petal_wind`    : Diagonal wind-swept blossom petals across mid-foreground
 *  - `shatter_burst` : Radiating crystalline glass/mirror shards flying outward
 *  - `shockwave`     : Fast expanding energy ripple around the focal point
 *  - `teardrops`     : Glistening teardrop descending from the focal character's eye/cheek
 *
 * Triggered explicitly (`vfx=lightning` in `.vfs` / `"vfx": "magic_burst"` in JSON) OR inferred automatically
 * from high-intensity dramatic prose cues!
 */
import { ellipseToBezierD, rectToBezierD } from "../prefab-loader/svg-prefab-compiler.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));

export const SUPPORTED_VFX = new Set([
  "lightning",
  "magic_burst",
  "poison_mist",
  "fire_sparks",
  "petal_wind",
  "shatter_burst",
  "shockwave",
  "teardrops",
]);

const VFX_SYNONYMS = Object.freeze({
  thunder: "lightning",
  bolt: "lightning",
  storm: "lightning",
  magic: "magic_burst",
  sparkle: "magic_burst",
  miracle: "magic_burst",
  poison: "poison_mist",
  smoke: "poison_mist",
  fog: "poison_mist",
  mist: "poison_mist",
  fire: "fire_sparks",
  embers: "fire_sparks",
  flame: "fire_sparks",
  petals: "petal_wind",
  sakura: "petal_wind",
  blossom: "petal_wind",
  leaves: "petal_wind",
  shatter: "shatter_burst",
  glass: "shatter_burst",
  break: "shatter_burst",
  ripple: "shockwave",
  impact: "shockwave",
  burst: "shockwave",
  tear: "teardrops",
  tears: "teardrops",
  cry: "teardrops",
});

export function normalizeOrInferVfx(explicitVfx, text = "", intensity = 0.5) {
  if (explicitVfx && explicitVfx !== "none") {
    const key = String(explicitVfx).trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (SUPPORTED_VFX.has(key)) return key;
    if (VFX_SYNONYMS[key]) return VFX_SYNONYMS[key];
  }
  const s = String(text || "");
  if (!s) return null;
  if (/闪电|惊雷|雷霆|雷电劈/.test(s)) return "lightning";
  if (/震碎|碎裂|崩裂|粉碎/.test(s)) return "shatter_burst";
  if (/毒雾|黑雾|瘴气|毒烟/.test(s)) return "poison_mist";
  if (/花瓣|落花|飞花|樱花/.test(s)) return "petal_wind";
  if (/火星四溅|烈焰冲天|火光冲天/.test(s)) return "fire_sparks";
  if (intensity >= 0.78 && /迸发.{0,6}光芒|绽放.{0,6}星光|魔咒.{0,4}消散|神迹/.test(s)) return "magic_burst";
  if (intensity >= 0.84 && /气浪|冲击波|轰然震动/.test(s)) return "shockwave";
  return null;
}

/**
 * Builds pure-vector `Layer[]` for a shot's active VFX cue (`z = 23.2 .. 88`).
 */
export function buildShotVfxLayers(shot, W, H, seedNum = 1) {
  const vfxKind = shot.vfx;
  if (!vfxKind || !SUPPORTED_VFX.has(vfxKind)) return [];

  const dur = r2(shot.duration || 3.0);
  const primary = (shot.placed_actors || []).find((a) => a.actor_id === shot.primary_subject) || shot.placed_actors?.[0] || null;
  const fxX = primary ? r2(primary.world_box.focus_x) : r2(W * 0.5);
  const fxY = primary ? r2(primary.world_box.chest_y) : r2(H * 0.48);
  const layers = [];

  if (vfxKind === "lightning") {
    const bx = r2(W * 0.62);
    const boltD = `M ${bx},-40 L ${bx - 46},145 L ${bx + 8},152 L ${bx - 64},330 L ${bx - 12},336 L ${bx - 88},545 L ${bx - 18},315 L ${bx - 68},308 L ${bx + 4},132 L ${bx - 40},126 Z`;
    layers.push(
      {
        id: `${shot.id}_vfx_bolt`,
        blend_mode: "screen",
        vector_shape: {
          d: boltD,
          fill: { kind: "solid", color: [225, 245, 255, 250] },
          stroke: { color: [120, 200, 255, 220], width: 4, ink: false },
        },
        transform: {
          position: [0, 0],
          scale: [1, 1],
          rotation: 0,
          opacity: {
            keyframes: [
              [0, 0],
              [0.12, 0],
              [0.16, 1.0],
              [0.26, 0.15],
              [0.32, 0.92],
              [0.58, 0, "ease_out"],
              [dur, 0],
            ],
          },
          z: 23.4,
        },
      },
      {
        id: `${shot.id}_vfx_flash`,
        screen_space: true,
        blend_mode: "screen",
        vector_shape: {
          d: rectToBezierD(0, 0, W, H),
          fill: { kind: "solid", color: [215, 238, 255, 135] },
        },
        transform: {
          position: [0, 0],
          scale: [1, 1],
          rotation: 0,
          opacity: {
            keyframes: [
              [0, 0],
              [0.14, 0],
              [0.17, 0.85],
              [0.28, 0.1],
              [0.33, 0.65],
              [0.68, 0, "ease_out"],
              [dur, 0],
            ],
          },
          z: 86,
        },
      }
    );
    return layers;
  }

  if (vfxKind === "magic_burst" || vfxKind === "shockwave") {
    const isMagic = vfxKind === "magic_burst";
    const ringCol = isMagic ? [255, 232, 145, 235] : [165, 235, 255, 225];
    const t0 = 0.18;
    const tEnd = r2(Math.min(dur - 0.1, 1.45));

    layers.push({
      id: `${shot.id}_vfx_ring1`,
      blend_mode: "screen",
      vector_shape: {
        d: ellipseToBezierD(0, 0, 95, isMagic ? 95 : 52),
        stroke: { color: ringCol, width: 4.5, ink: false },
      },
      transform: {
        position: [fxX, fxY],
        scale: {
          keyframes: [
            [0, [0.15, 0.15]],
            [t0, [0.15, 0.15]],
            [tEnd, [2.35, 2.35], "ease_out"],
            [dur, [2.5, 2.5]],
          ],
        },
        rotation: 0,
        opacity: {
          keyframes: [
            [0, 0],
            [t0, 0.92],
            [tEnd, 0, "ease_out"],
            [dur, 0],
          ],
        },
        z: 23.6,
      },
    });

    if (isMagic) {
      layers.push({
        id: `${shot.id}_vfx_sparkles`,
        blend_mode: "screen",
        vector_shape: {
          d: ellipseToBezierD(0, 0, 5.5, 5.5),
          fill: { kind: "solid", color: [255, 244, 185, 230] },
        },
        particles: {
          seed: 700 + seedNum,
          rate: 18,
          lifetime: 1.8,
          spread: [220, 140],
          velocity: [0, -58],
          velocity_jitter: [36, 22],
          gravity: [0, -12],
          scale_range: [0.35, 1.15],
          rotation_speed: 35,
          turbulence_strength: 18,
          turbulence_scale: 0.01,
        },
        transform: { position: [fxX, fxY + 25], scale: [1, 1], rotation: 0, opacity: 0.88, z: 23.7 },
      });
    }
    return layers;
  }

  if (vfxKind === "shatter_burst") {
    const shards = [
      [-18, -22, -135, -110, -42],
      [22, -26, 145, -98, 54],
      [-26, 14, -150, 78, -68],
      [24, 18, 138, 86, 48],
      [0, -30, 12, -148, 28],
    ];
    shards.forEach(([sx, sy, ex, ey, rot], i) => {
      layers.push({
        id: `${shot.id}_vfx_shard_${i}`,
        blend_mode: "screen",
        vector_shape: {
          d: "M -14,-8 L 12,-14 L 16,10 L -8,14 Z",
          fill: { kind: "solid", color: [210, 245, 255, 210] },
          stroke: { color: [255, 255, 255, 240], width: 1.5, ink: false },
        },
        transform: {
          position: {
            keyframes: [
              [0, [fxX + sx, fxY + sy]],
              [0.14, [fxX + sx, fxY + sy]],
              [r2(Math.min(dur, 1.15)), [fxX + ex, fxY + ey], "ease_out"],
            ],
          },
          scale: [1, 1],
          rotation: { keyframes: [[0, 0], [r2(Math.min(dur, 1.15)), rot, "ease_out"]] },
          opacity: { keyframes: [[0, 0], [0.14, 0.95], [r2(Math.min(dur, 1.15)), 0, "ease_out"], [dur, 0]] },
          z: 23.8,
        },
      });
    });
    return layers;
  }

  if (vfxKind === "poison_mist") {
    const gy = shot.stage_layout?.ground_y || H - 140;
    layers.push(
      {
        id: `${shot.id}_vfx_mist_band`,
        blend_mode: "screen",
        vector_shape: {
          d: ellipseToBezierD(W * 0.5, gy - 18, W * 0.62, 68),
          fill: { kind: "solid", color: [46, 215, 135, 68] },
        },
        transform: {
          position: [0, 0],
          scale: { keyframes: [[0, [0.94, 0.85]], [r2(dur * 0.5), [1.04, 1.12], "ease_in_out"], [dur, [0.98, 0.95]]] },
          rotation: 0,
          opacity: 0.85,
          z: 23.3,
        },
      },
      {
        id: `${shot.id}_vfx_spores`,
        blend_mode: "screen",
        vector_shape: {
          d: ellipseToBezierD(0, 0, 6, 6),
          fill: { kind: "solid", color: [110, 255, 175, 170] },
        },
        particles: {
          seed: 810 + seedNum,
          rate: 14,
          lifetime: 2.6,
          spread: [W * 0.75, 60],
          velocity: [8, -36],
          velocity_jitter: [22, 12],
          gravity: [0, -4],
          scale_range: [0.4, 1.2],
          rotation_speed: 12,
          turbulence_strength: 16,
          turbulence_scale: 0.008,
        },
        transform: { position: [W * 0.5, gy - 10], scale: [1, 1], rotation: 0, opacity: 0.8, z: 23.4 },
      }
    );
    return layers;
  }

  if (vfxKind === "fire_sparks") {
    const gy = shot.stage_layout?.ground_y || H - 140;
    layers.push({
      id: `${shot.id}_vfx_embers`,
      blend_mode: "screen",
      vector_shape: {
        d: ellipseToBezierD(0, 0, 4.5, 4.5),
        fill: { kind: "solid", color: [255, 176, 58, 235] },
      },
      particles: {
        seed: 920 + seedNum,
        rate: 22,
        lifetime: 2.1,
        spread: [W * 0.65, 50],
        velocity: [22, -88],
        velocity_jitter: [34, 24],
        gravity: [0, -14],
        scale_range: [0.3, 1.0],
        rotation_speed: 40,
        turbulence_strength: 26,
        turbulence_scale: 0.012,
      },
      transform: { position: [W * 0.5, gy], scale: [1, 1], rotation: 0, opacity: 0.9, z: 23.5 },
    });
    return layers;
  }

  if (vfxKind === "petal_wind") {
    layers.push({
      id: `${shot.id}_vfx_petals`,
      vector_shape: {
        d: "M -7,0 C -3,-5 4,-5 8,0 C 4,5 -3,5 -7,0 Z",
        fill: { kind: "solid", color: [255, 196, 214, 220] },
      },
      particles: {
        seed: 640 + seedNum,
        rate: 15,
        lifetime: 3.4,
        spread: [W * 0.9, H * 0.55],
        velocity: [-78, 42],
        velocity_jitter: [24, 18],
        gravity: [0, 12],
        scale_range: [0.55, 1.25],
        rotation_speed: 65,
        turbulence_strength: 20,
        turbulence_scale: 0.008,
      },
      transform: { position: [W * 0.65, H * 0.25], scale: [1, 1], rotation: 0, opacity: 0.88, z: 23.5 },
    });
    return layers;
  }

  if (vfxKind === "teardrops" && primary) {
    const mx = primary.world_box.mouth_center[0];
    const my = primary.world_box.mouth_center[1] - 14 * (primary.scale || 1);
    layers.push({
      id: `${shot.id}_vfx_tear`,
      blend_mode: "screen",
      vector_shape: {
        d: "M 0,-6 C 4,-1 4,4 0,6 C -4,4 -4,-1 0,-6 Z",
        fill: { kind: "solid", color: [195, 238, 255, 235] },
      },
      transform: {
        position: {
          keyframes: [
            [0.2, [mx, my]],
            [r2(Math.min(dur - 0.1, 1.65)), [mx, r2(my + 26 * (primary.scale || 1))], "ease_in"],
          ],
        },
        scale: [1, 1],
        rotation: 0,
        opacity: { keyframes: [[0, 0], [0.22, 0.92], [r2(Math.min(dur - 0.1, 1.65)), 0], [dur, 0]] },
        z: r2((primary.z || 12) + 0.45),
      },
    });
  }

  return layers;
}
