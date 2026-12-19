/**
 * VF-Cinema Multi-Aspect Smart Reframe Engine (Netflix / Adobe Auto Reframe inspired)
 *
 * Re-targets a master 16:9 VF-Cinema shoot script natively to:
 *   - 16:9   (1280x720  — YouTube / Bilibili / Studio Master)
 *   - 9:16   (720x1280  — Douyin / TikTok / Shorts / Reels)
 *   - 1:1    (1080x1080 — Instagram / Social Square)
 *   - 2.39:1 (1280x536  — Anamorphic CinemaScope)
 *
 * Instead of dumb center cropping, it recalculates camera zoom/pan around the active
 * subject (and pans across two-shots in portrait mode) + adapts subtitle safe-box geometry.
 */

export const ASPECT_PROFILES = {
  "16:9": {
    id: "16:9",
    label: "16:9 HD Landscape",
    width: 1280,
    height: 720,
    zoomFloor: 1.0,
    portraitMode: false,
    subtitle: { marginX: 140, boxY: 592, boxH: 76, textY: 618, fontSize: 21, maxWidth: 960 },
  },
  "9:16": {
    id: "9:16",
    label: "9:16 Vertical Shorts",
    width: 720,
    height: 1280,
    zoomFloor: 1.62,
    portraitMode: true,
    subtitle: { marginX: 48, boxY: 1050, boxH: 112, textY: 1086, fontSize: 26, maxWidth: 590 },
  },
  "1:1": {
    id: "1:1",
    label: "1:1 Social Square",
    width: 1080,
    height: 1080,
    zoomFloor: 1.42,
    portraitMode: false,
    subtitle: { marginX: 72, boxY: 940, boxH: 96, textY: 988, fontSize: 25, maxWidth: 900 },
  },
  "2.39:1": {
    id: "2.39:1",
    label: "2.39:1 Anamorphic Scope",
    width: 1280,
    height: 536,
    zoomFloor: 1.0,
    portraitMode: false,
    subtitle: { marginX: 140, boxY: 448, boxH: 70, textY: 483, fontSize: 20, maxWidth: 960 },
  },
};

export function getAspectProfile(aspect = "16:9") {
  const key = String(aspect || "16:9").trim();
  if (!ASPECT_PROFILES[key]) {
    throw new Error(`Unsupported aspect profile '${key}'. Supported: ${Object.keys(ASPECT_PROFILES).join(", ")}`);
  }
  return ASPECT_PROFILES[key];
}

function round2(n) {
  return Number(n.toFixed(2));
}

function scaleZoomSpec(zoomSpec, floor) {
  if (floor <= 1.0) return zoomSpec;
  if (typeof zoomSpec === "number") return round2(Math.max(floor, zoomSpec * (floor * 0.86)));
  if (zoomSpec?.keyframes) {
    return {
      keyframes: zoomSpec.keyframes.map(([t, v, ...rest]) => [
        t,
        round2(Math.max(floor, v * (floor * 0.86))),
        ...rest,
      ]),
    };
  }
  return floor;
}

/**
 * Adapts a solved 16:9 camera to the target aspect profile while keeping the primary subject centered.
 */
export function reframeCamera({ camera, shot, stage, profile }) {
  if (!profile || profile.id === "16:9") return camera;
  const out = JSON.parse(JSON.stringify(camera));
  out.zoom = scaleZoomSpec(out.zoom, profile.zoomFloor);

  // World stage is authored on 1280x720 (center 640,360); shift camera offset so portrait/square viewport centers on stage center + subject
  const dxCenter = 640 - profile.width / 2;
  const dyCenter = 360 - profile.height / 2;

  const shiftPos = ([x, y]) => [round2(x + dxCenter), round2(y + dyCenter)];
  if (Array.isArray(out.position)) {
    out.position = shiftPos(out.position);
  } else if (out.position?.keyframes) {
    out.position = {
      keyframes: out.position.keyframes.map(([t, v, ...rest]) => [t, shiftPos(v), ...rest]),
    };
  }

  // In portrait 9:16 TWO_SHOTs, smoothly pan from primary actor to secondary actor so neither is cropped out!
  if (profile.portraitMode && shot.camera?.shot_size === "TWO_SHOT" && shot.camera.subject && shot.camera.secondary_subject) {
    const blockingMap = new Map((shot.blocking || []).map((b) => [b.actor, b]));
    const getX = (id) => {
      if (blockingMap.has(id) && stage.marks?.[blockingMap.get(id).mark]) return stage.marks[blockingMap.get(id).mark].pos[0];
      if (stage.props?.[id]) return stage.props[id].center[0];
      return 640;
    };
    const x1 = getX(shot.camera.subject);
    const x2 = getX(shot.camera.secondary_subject);
    const dur = shot.duration;
    out.position = {
      keyframes: [
        [0, [round2(x1 - profile.width / 2), round2(360 - profile.height / 2)]],
        [round2(dur), [round2(x2 - profile.width / 2), round2(360 - profile.height / 2)], "ease_in_out"],
      ],
    };
  }

  return out;
}

/**
 * Builds aspect-aware screen-space subtitle layers.
 */
export function buildResponsiveSubtitleLayers(shotId, text, profile = ASPECT_PROFILES["16:9"]) {
  const s = profile.subtitle;
  const lineCount = String(text || "").split("\n").length;
  const x0 = s.marginX;
  const x1 = profile.width - s.marginX;
  const y0 = s.boxY;
  const y1 = s.boxY + s.boxH;
  const r = 14;
  const d = `M ${x0},${y0 + r} Q ${x0},${y0} ${x0 + r},${y0} L ${x1 - r},${y0} Q ${x1},${y0} ${x1},${y0 + r} L ${x1},${y1 - r} Q ${x1},${y1} ${x1 - r},${y1} L ${x0 + r},${y1} Q ${x0},${y1} ${x0},${y1 - r} Z`;
  const adjustedTextY = s.boxY + Math.round(s.boxH * 0.50);

  return [
    {
      id: `${shotId}_sub_bg`,
      screen_space: true,
      parallax: 0,
      vector_shape: { d, fill: { kind: "solid", color: [8, 10, 20, 196] }, stroke: { color: [255, 236, 178, 52], width: 1.5, ink: false } },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 90 },
    },
    {
      id: `${shotId}_sub`,
      screen_space: true,
      parallax: 0,
      anchor: "center",
      text: {
        content: text,
        font_size: s.fontSize,
        max_width: s.maxWidth,
        line_height: 1.28,
        color: [255, 252, 245, 255],
        stroke_color: [8, 10, 18, 225],
        stroke_width: 3,
        align: "center",
      },
      transform: { position: [Math.round(profile.width / 2), adjustedTextY], scale: [1, 1], rotation: 0, opacity: 1, z: 95 },
    },
  ];
}
