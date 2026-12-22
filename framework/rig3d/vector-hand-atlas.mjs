/**
 * VF-Rig3D: Artist-Grade 5-Finger Pure-2D Vector Hand Pose Atlas & Sleeve Rig Helper (Route 2)
 * (`framework/rig3d/vector-hand-atlas.mjs`)
 *
 * Replaces crude procedural mitten/blob hands with curated, clean 5-finger cubic-Bézier
 * animation hand poses (Disney / Toon Boom Harmony style) anchored at wrist origin `(0, 0)`
 * pointing down `+Y`, ready to attach to any 3D wrist socket with exact foreshortening!
 */

export const VECTOR_HAND_POSES = Object.freeze({
  // Natural relaxed slightly-curled 5-finger hand (wrist at 0,0, palm down +Y)
  relaxed: {
    baseD:
      "M -5.5 0 C -6.8 4.5 -8.5 9.2 -9.2 13.5 C -9.6 15.8 -7.2 16.4 -5.8 13.8 C -5.1 12.2 -4.6 10.6 -4.0 10.2 " +
      "C -4.2 14.5 -4.4 19.8 -3.6 22.8 C -3.0 24.4 -1.0 24.2 -0.8 21.8 C -0.6 18.6 -0.6 14.5 -0.3 13.5 " +
      "C 0.0 17.8 0.3 23.0 1.2 25.0 C 2.0 26.4 3.8 25.8 3.6 23.2 C 3.4 19.6 3.0 15.2 3.2 13.8 " +
      "C 3.8 17.6 4.4 21.6 5.4 23.2 C 6.3 24.4 7.8 23.6 7.4 21.0 C 6.8 17.4 6.2 13.8 6.4 12.6 " +
      "C 7.2 15.4 8.0 18.4 9.0 19.6 C 9.8 20.4 11.0 19.4 10.4 17.2 C 9.4 13.2 8.2 7.2 6.0 0 Z",
    creaseD: "M -3.2 8.4 C -0.5 9.6 3.2 9.4 5.8 8.0",
  },
  // Graceful open expressive palm (dialogue / wonder / offering)
  open_palm: {
    baseD:
      "M -5.2 0 C -7.5 3.6 -11.4 6.8 -14.2 9.8 C -15.6 11.4 -13.8 13.4 -11.6 11.8 C -9.4 10.2 -7.4 8.6 -6.2 8.8 " +
      "C -7.2 13.8 -8.6 19.6 -8.4 23.2 C -8.2 25.0 -6.0 25.0 -5.2 22.6 C -4.4 19.2 -3.4 14.2 -2.6 12.8 " +
      "C -2.0 17.8 -1.6 23.8 -0.6 26.4 C 0.2 28.0 2.4 27.6 2.4 24.8 C 2.4 20.6 2.2 15.4 2.8 13.4 " +
      "C 4.0 17.8 5.4 22.8 6.8 24.8 C 7.8 26.2 9.6 25.2 9.0 22.4 C 8.0 18.2 6.8 13.8 7.0 12.2 " +
      "C 8.6 15.4 10.6 18.8 12.0 19.8 C 13.2 20.6 14.4 19.2 13.2 16.8 C 11.2 12.6 9.2 6.8 5.8 0 Z",
    creaseD: "M -4.2 8.6 C -0.4 10.4 3.6 10.2 6.8 8.2",
  },
  // Pointing / commanding gesture (index finger extended, others tucked)
  pointing: {
    baseD:
      "M -5.4 0 C -7.0 4.2 -8.6 8.2 -9.4 11.2 C -10.0 13.4 -7.4 14.4 -5.8 12.2 C -5.0 10.8 -4.4 9.6 -3.8 9.8 " +
      "C -4.0 15.2 -4.2 22.8 -3.4 26.8 C -2.8 28.6 -0.4 28.4 -0.2 25.8 C 0.0 21.8 0.2 16.2 0.8 13.4 " +
      "C 2.2 15.8 4.4 16.4 5.8 14.6 C 7.2 15.6 9.0 14.6 9.2 12.4 C 9.4 8.6 8.0 4.4 5.8 0 Z",
    creaseD: "M 0.8 12.8 C 3.0 13.4 5.8 12.6 7.8 11.0",
  },
  // Holding / gripping prop (apple, lantern, basket handle)
  holding: {
    baseD:
      "M -5.5 0 C -7.8 4.0 -9.8 8.6 -9.0 12.8 C -8.2 15.4 -4.6 15.2 -3.4 12.6 " +
      "C -2.6 16.2 0.4 18.4 3.6 17.8 C 6.8 17.2 9.4 14.6 9.2 10.6 C 9.0 6.6 7.6 3.2 5.8 0 Z",
    creaseD: "M -3.2 11.0 C 0.4 12.8 4.4 12.4 7.4 10.4",
  },
});

export function buildVectorHandLayers(idPrefix, poseName = "relaxed", opts = {}) {
  const hand = VECTOR_HAND_POSES[poseName] || VECTOR_HAND_POSES.relaxed;
  const skin = opts.skin || [255, 240, 230, 255];
  const outline = opts.outline || [124, 88, 82, 240];
  const pos = opts.position || [0, 0];
  const scale = opts.scale || [1, 1];
  const rot = Number(opts.rotation || 0);
  const z = Number(opts.z || 10);

  return [
    {
      id: `${idPrefix}_hand_fill`,
      vector_shape: {
        d: hand.baseD,
        fill: { kind: "solid", color: skin },
        stroke: { color: outline, width: 1.4 },
      },
      transform: { position: pos, scale, rotation: rot, opacity: 1, z },
    },
    {
      id: `${idPrefix}_hand_crease`,
      vector_shape: {
        d: hand.creaseD,
        fill: { kind: "solid", color: [0, 0, 0, 0] },
        stroke: { color: outline, width: 1.0 },
      },
      transform: { position: pos, scale, rotation: rot, opacity: 0.55, z: z + 0.2 },
    },
  ];
}
