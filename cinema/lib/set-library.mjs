/**
 * VF-Cinema Semantic Scene Description Language (SDL) Compiler & Parametric Set Library
 * (`cinema/lib/set-library.mjs`)
 *
 * Compiles high-level semantic `vf-cinema.sdl/v1` scene descriptions (ZERO raw SVG paths!)
 * into rich, full-color, multiplane 2.5D pure-vector stages (`vf-cinema.stage/v1`).
 *
 * Art direction: Clean full-color modern storybook illustration (Cartoon Saloon / Kurzgesagt),
 * with layered depth planes, warm practical lighting, atmospheric fog, and crisp architectural detail.
 */

const solid = (c) => ({ kind: "solid", color: c });
const linGrad = (x0, y0, x1, y1, c0, c1) => ({ kind: "linear_gradient", start: [x0, y0], end: [x1, y1], color_start: c0, color_end: c1 });
const radGrad = (cx, cy, r, c0, c1) => ({ kind: "radial_gradient", center: [cx, cy], radius: r, color_inner: c0, color_outer: c1 });

const DEPTH_MAP = {
  far_bg:      { z: -28, parallax: 0.26 },
  mid_bg:      { z: -16, parallax: 0.62 },
  play_plane:  { z: -6,  parallax: 0.96 },
  fg_occluder: { z: 30,  parallax: 1.38 },
};

const SKY_PALETTES = {
  twilight_indigo:  { top: [18, 30, 68, 255],   bot: [76, 112, 168, 255], bg: [18, 30, 68, 255] },
  royal_violet:     { top: [34, 18, 62, 255],   bot: [88, 44, 126, 255],  bg: [28, 14, 52, 255] },
  crimson_wrath:    { top: [56, 10, 26, 255],   bot: [148, 28, 48, 255],  bg: [42, 8, 20, 255] },
  icy_tension:      { top: [8, 16, 40, 255],    bot: [34, 62, 104, 255],  bg: [8, 16, 40, 255] },
  midnight_forest:  { top: [12, 26, 52, 255],   bot: [34, 74, 96, 255],   bg: [12, 26, 52, 255] },
  warm_hearth:      { top: [78, 46, 32, 255],   bot: [146, 92, 54, 255],  bg: [64, 38, 26, 255] },
  golden_dawn:      { top: [92, 66, 128, 255],  bot: [252, 182, 118, 255], bg: [92, 66, 128, 255] },
  sunlit_cathedral: { top: [255, 244, 212, 255], bot: [242, 192, 138, 255], bg: [255, 244, 212, 255] },
};

function vec(id, d, fill, z, opts = {}) {
  return {
    id,
    ...(opts.parallax !== undefined ? { parallax: opts.parallax } : {}),
    ...(opts.ambient ? { ambient: opts.ambient } : {}),
    ...(opts.blend_mode ? { blend_mode: opts.blend_mode } : {}),
    vector_shape: {
      ...(d ? { d } : {}),
      ...(opts.path_keyframes ? { path_keyframes: opts.path_keyframes } : {}),
      ...(fill ? { fill } : {}),
      ...(opts.stroke ? { stroke: opts.stroke } : {}),
      ...(opts.deforms ? { deforms: opts.deforms } : {}),
    },
    cel_shade: false,
    transform: {
      position: opts.pos || [0, 0],
      scale: opts.scale || [1, 1],
      rotation: opts.rot || 0,
      opacity: opts.opacity ?? 1,
      z,
    },
  };
}

function buildSetPieceLayers(piece) {
  const { id, type, x, y, depth = "mid_bg", scale = 1.0, glow_color } = piece;
  const dm = DEPTH_MAP[depth] || DEPTH_MAP.mid_bg;
  const z = dm.z;
  const px = dm.parallax;
  const sc = [scale, scale];
  const out = [];

  if (type === "stained_glass_arch") {
    const gc = glow_color || [136, 186, 255, 210];
    // Gothic pointed stone arch + stained-glass jewel rosette + diagonal moonlight shaft
    out.push(vec(`${id}_beam`, "M -52,-100 L 62,-100 L 165,250 L -120,250 Z", linGrad(0, -100, 30, 250, [gc[0], gc[1], gc[2], 38], [gc[0], gc[1], gc[2], 0]), z - 0.5, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_stone_outer`, "M -84,224 L -84,-116 C -84,-184 -42,-234 0,-252 C 42,-234 84,-184 84,-116 L 84,224 Z", linGrad(-84, -252, 84, 224, [72, 48, 108, 255], [30, 18, 52, 255]), z, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_frame`, "M -72,216 L -72,-112 C -72,-172 -34,-216 0,-234 C 34,-216 72,-172 72,-112 L 72,216 Z", linGrad(0, -234, 0, 216, [44, 26, 72, 255], [22, 12, 40, 255]), z + 0.4, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_glass`, "M -60,208 L -60,-108 C -60,-162 -28,-200 0,-216 C 28,-200 60,-162 60,-108 L 60,208 Z", linGrad(0, -216, 0, 208, gc, [54, 72, 146, 230]), z + 0.9, { pos: [x, y], scale: sc, parallax: px }));
    // Jewel-toned stained-glass rose medallion + accent panes
    out.push(vec(`${id}_rose_outer`, "M 0,-182 C 20,-182 36,-166 36,-146 C 36,-126 20,-110 0,-110 C -20,-110 -36,-126 -36,-146 C -36,-166 -20,-182 0,-182 Z", radGrad(0, -146, 36, [255, 224, 134, 215], [148, 84, 216, 175]), z + 1.2, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_jewels`, "M -46,-68 L -14,-68 L -14,26 L -46,26 Z M 14,-68 L 46,-68 L 46,26 L 14,26 Z", solid([134, 96, 208, 65]), z + 1.3, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_mullion`, "M 0,-216 L 0,208 M -60,-78 L 60,-78 M -60,34 L 60,34 M -60,124 L 60,124 M -36,-146 L 36,-146 M -26,-172 L 26,-120 M 26,-172 L -26,-120", null, z + 2, { pos: [x, y], scale: sc, parallax: px, stroke: { color: [38, 22, 62, 235], width: 3.2, ink: false } }));
    out.push(vec(`${id}_sill`, "M -92,216 L 92,216 L 86,232 L -86,232 Z", linGrad(0, 216, 0, 232, [96, 68, 134, 255], [44, 28, 72, 255]), z + 2.2, { pos: [x, y], scale: sc, parallax: px }));
  } else if (type === "stone_pillar") {
    out.push(vec(`${id}_shaft`, "M -46,-360 L 46,-360 L 52,360 L -52,360 Z", linGrad(-48, 0, 48, 0, [86, 58, 126, 255], [32, 20, 54, 255]), z, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_flutes`, "M -22,-340 L -22,340 M 0,-340 L 0,340 M 22,-340 L 22,340", null, z + 1, { pos: [x, y], scale: sc, parallax: px, stroke: { color: [24, 14, 42, 130], width: 3, ink: false } }));
    out.push(vec(`${id}_cap`, "M -62,-360 L 62,-360 L 54,-324 L -54,-324 Z M -62,318 L 62,318 L 68,360 L -68,360 Z", linGrad(-60, 0, 60, 0, [226, 184, 92, 255], [134, 92, 34, 255]), z + 2, { pos: [x, y], scale: sc, parallax: px }));
  } else if (type === "magic_mirror") {
    const mc = glow_color || [112, 255, 224, 240];
    out.push(vec(`${id}_aura`, "M -260,0 C -260,-150 -145,-270 0,-270 C 145,-270 260,-150 260,0 C 260,150 145,270 0,270 C -145,270 -260,150 -260,0 Z", radGrad(0, 0, 260, [mc[0], mc[1], mc[2], 95], [mc[0], mc[1], mc[2], 0]), z - 2, { pos: [x, y], scale: sc, parallax: px, ambient: { kind: "pulse", amp: 8, freq: 1.6 } }));
    out.push({ id: `${id}_rings`, fx: { kind: "magic_rings", x, y, radius: Math.round(195 * scale), color: [mc[0], mc[1], mc[2], 210] }, transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: z - 1 } });
    out.push(vec(`${id}_frame_outer`, "M -156,-206 C -156,-286 156,-286 156,-206 L 156,196 C 156,260 -156,260 -156,196 Z", linGrad(-150, -250, 150, 240, [254, 224, 122, 255], [142, 90, 24, 255]), z, { pos: [x, y], scale: sc, parallax: px, stroke: { color: [255, 244, 186, 225], width: 2.5, ink: false } }));
    out.push(vec(`${id}_filigree_inner`, "M -140,-194 C -140,-260 140,-260 140,-194 L 140,186 C 140,242 -140,242 -140,186 Z", null, z + 0.5, { pos: [x, y], scale: sc, parallax: px, stroke: { color: [126, 76, 20, 185], width: 3.0, ink: false } }));
    out.push(vec(`${id}_crown_crest`, "M -62,-252 L -42,-298 L -16,-266 L 0,-318 L 16,-266 L 42,-298 L 62,-252 Z", linGrad(0, -318, 0, -252, [255, 236, 142, 255], [178, 118, 32, 255]), z + 1, { pos: [x, y], scale: sc, parallax: px, stroke: { color: [255, 246, 198, 195], width: 1.8, ink: false } }));
    out.push(vec(`${id}_crest_gem`, "M 0,-288 C 7,-288 12,-280 12,-272 C 12,-264 7,-258 0,-258 C -7,-258 -12,-264 -12,-272 C -12,-280 -7,-288 0,-288 Z", radGrad(0, -274, 12, [164, 255, 238, 255], [22, 148, 138, 255]), z + 1.2, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_glass`, "M -126,-184 C -126,-238 126,-238 126,-184 L 126,176 C 126,226 -126,226 -126,176 Z", radGrad(0, -14, 215, mc, [18, 56, 74, 255]), z + 1, { pos: [x, y], scale: sc, parallax: px }));
    // True cubic Bézier Shape-Morphing (`path_keyframes`) mystic mist swirling inside the Magic Mirror!
    out.push(vec(`${id}_morph_mist`, null, radGrad(0, 0, 120, [168, 255, 240, 115], [24, 134, 136, 0]), z + 1.5, {
      pos: [x, y],
      scale: sc,
      parallax: px,
      path_keyframes: [
        {
          time: 0.0,
          path: {
            start: [-95, 110],
            closed: true,
            segments: [
              { ctrl1: [-110, -20], ctrl2: [-40, -120], to: [15, -135] },
              { ctrl1: [85, -110], ctrl2: [110, 10], to: [80, 120] },
              { ctrl1: [20, 160], ctrl2: [-60, 155], to: [-95, 110] },
            ],
          },
        },
        {
          time: 2.2,
          path: {
            start: [-80, 130],
            closed: true,
            segments: [
              { ctrl1: [-120, 20], ctrl2: [-70, -140], to: [-10, -145] },
              { ctrl1: [70, -135], ctrl2: [120, -30], to: [95, 95] },
              { ctrl1: [45, 165], ctrl2: [-30, 170], to: [-80, 130] },
            ],
          },
        },
        {
          time: 4.4,
          path: {
            start: [-95, 110],
            closed: true,
            segments: [
              { ctrl1: [-110, -20], ctrl2: [-40, -120], to: [15, -135] },
              { ctrl1: [85, -110], ctrl2: [110, 10], to: [80, 120] },
              { ctrl1: [20, 160], ctrl2: [-60, 155], to: [-95, 110] },
            ],
          },
        },
      ],
    }));
    out.push(vec(`${id}_sheen`, "M -96,-142 L -46,-176 L -96,-48 Z M 46,84 L 96,42 L 96,126 Z", solid([255, 255, 255, 58]), z + 2, { pos: [x, y], scale: sc, parallax: px }));
    out.push({ id: `${id}_sparks`, particles: { seed: 333, rate: 22, lifetime: 3.4, spread: [250, 340], velocity: [0, -34], velocity_jitter: [22, 16], gravity: [0, 0], color: [164, 255, 234, 235], size: 3.4, scale_range: [0.5, 1.4] }, transform: { position: [x, y], scale: [1, 1], rotation: 0, opacity: 1, z: z + 4 } });
  } else if (type === "candle_sconce") {
    const fc = glow_color || [255, 210, 108, 255];
    out.push(vec(`${id}_halo`, "M -90,-40 C -90,-90 -50,-130 0,-130 C 50,-130 90,-90 90,-40 C 90,10 50,50 0,50 C -50,50 -90,10 -90,-40 Z", radGrad(0, -40, 90, [fc[0], fc[1], fc[2], 115], [fc[0], fc[1], fc[2], 0]), z, { pos: [x, y], scale: sc, parallax: px, ambient: { kind: "flicker", freq: 3.2 } }));
    out.push(vec(`${id}_bracket`, "M -28,10 L 28,10 L 18,30 L 6,30 L 6,72 L -6,72 L -6,30 L -18,30 Z", solid([184, 136, 48, 255]), z + 1, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_wax`, "M -8,-30 L 8,-30 L 8,10 L -8,10 Z", solid([250, 242, 224, 255]), z + 1, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_flame`, "M 0,-64 C 12,-46 12,-32 0,-28 C -12,-32 -12,-46 0,-64 Z", radGrad(0, -44, 18, [255, 252, 214, 255], [255, 146, 42, 255]), z + 2, {
      pos: [x, y], scale: sc, parallax: px,
      deforms: [
        { kind: "bend", angle_deg: { keyframes: [[0, -10], [0.55, 11, "ease_in_out"], [1.2, -7, "ease_in_out"], [1.8, -10]] }, pivot: [0, -28], span: 40 },
        { kind: "squash_stretch", amount: { keyframes: [[0, -0.06], [0.45, 0.12, "ease_in_out"], [0.9, -0.06]] }, pivot: [0, -28] },
      ],
    }));
  } else if (type === "royal_banner") {
    const bWind = [{ kind: "wind_flow", strength: 9, speed: 1.8, anchor_y: -140, span: 300 }];
    out.push(vec(`${id}_rod`, "M -48,-146 L 48,-146 L 48,-136 L -48,-136 Z", linGrad(-48, 0, 48, 0, [252, 224, 122, 255], [156, 102, 28, 255]), z + 1.4, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_cloth`, "M -38,-138 L 38,-138 L 38,122 L 0,166 L -38,122 Z", linGrad(0, -138, 0, 166, [156, 26, 58, 255], [72, 10, 30, 255]), z, {
      pos: [x, y], scale: sc, parallax: px,
      stroke: { color: [238, 192, 86, 220], width: 2.5, ink: false },
      deforms: bWind,
    }));
    out.push(vec(`${id}_fold_l`, "M -32,-134 L -16,-134 L -18,126 L -32,118 Z", solid([54, 8, 24, 95]), z + 0.4, { pos: [x, y], scale: sc, parallax: px, deforms: bWind }));
    out.push(vec(`${id}_fold_r`, "M 12,-134 L 28,-134 L 26,120 L 14,132 Z", solid([224, 62, 92, 65]), z + 0.4, { pos: [x, y], scale: sc, parallax: px, deforms: bWind }));
    out.push(vec(`${id}_crest`, "M 0,-64 L 18,-28 L 0,8 L -18,-28 Z", linGrad(0, -64, 0, 8, [255, 232, 128, 245], [186, 126, 36, 235]), z + 1, { pos: [x, y], scale: sc, parallax: px, deforms: bWind }));
    out.push(vec(`${id}_crest_in`, "M 0,-46 L 8,-28 L 0,-10 L -8,-28 Z", solid([148, 24, 54, 255]), z + 1.1, { pos: [x, y], scale: sc, parallax: px, deforms: bWind }));
  } else if (type === "pine_grove") {
    // Eyvind Earle multi-tiered storybook pines (separate non-overlapping depth layers for crisp silhouettes!)
    const pine = (ox, h, w) => `M ${ox},${-h} C ${ox + w * 0.12},${-h * 0.84} ${ox + w * 0.24},${-h * 0.78} ${ox + w * 0.32},${-h * 0.72} C ${ox + w * 0.22},${-h * 0.70} ${ox + w * 0.16},${-h * 0.70} ${ox + w * 0.14},${-h * 0.70} C ${ox + w * 0.24},${-h * 0.56} ${ox + w * 0.36},${-h * 0.48} ${ox + w * 0.46},${-h * 0.42} C ${ox + w * 0.32},${-h * 0.40} ${ox + w * 0.24},${-h * 0.40} ${ox + w * 0.20},${-h * 0.40} C ${ox + w * 0.34},${-h * 0.24} ${ox + w * 0.46},${-h * 0.14} ${ox + w * 0.56},-4 C ${ox + w * 0.22},4 ${ox - w * 0.22},4 ${ox - w * 0.56},-4 C ${ox - w * 0.46},${-h * 0.14} ${ox - w * 0.34},${-h * 0.24} ${ox - w * 0.20},${-h * 0.40} C ${ox - w * 0.24},${-h * 0.40} ${ox - w * 0.32},${-h * 0.40} ${ox - w * 0.46},${-h * 0.42} C ${ox - w * 0.36},${-h * 0.48} ${ox - w * 0.24},${-h * 0.56} ${ox - w * 0.14},${-h * 0.70} C ${ox - w * 0.16},${-h * 0.70} ${ox - w * 0.22},${-h * 0.70} ${ox - w * 0.32},${-h * 0.72} C ${ox - w * 0.24},${-h * 0.78} ${ox - w * 0.12},${-h * 0.84} ${ox},${-h} Z`;
    const snowCap = (ox, h, w) => `M ${ox},${-h} C ${ox + w * 0.12},${-h * 0.85} ${ox + w * 0.22},${-h * 0.78} ${ox + w * 0.30},${-h * 0.73} C ${ox + w * 0.16},${-h * 0.76} ${ox + w * 0.04},${-h * 0.82} ${ox},${-h} Z M ${ox + w * 0.14},${-h * 0.69} C ${ox + w * 0.26},${-h * 0.56} ${ox + w * 0.36},${-h * 0.48} ${ox + w * 0.44},${-h * 0.43} C ${ox + w * 0.28},${-h * 0.46} ${ox + w * 0.18},${-h * 0.54} ${ox + w * 0.14},${-h * 0.69} Z`;
    const pineWind = [{ kind: "wind_flow", strength: 11, speed: 1.3, anchor_y: 0, span: 340 }];
    // Back grove silhouette layer
    out.push(vec(`${id}_back_trees`, `${pine(-205, 228, 118)} ${pine(72, 260, 126)}`, linGrad(0, -260, 0, 0, [34, 64, 96, 225], [16, 32, 54, 240]), z - 1.2, { pos: [x, y], scale: sc, parallax: px * 0.9 }));
    // Bark trunks
    out.push(vec(`${id}_trunks`, "M -148,-4 L -130,-4 L -126,52 L -152,52 Z M -10,-4 L 12,-4 L 16,52 L -14,52 Z M 136,-4 L 154,-4 L 158,52 L 132,52 Z", solid([24, 20, 32, 255]), z - 0.5, { pos: [x, y], scale: sc, parallax: px }));
    // Main hero pines + snow caps + mossy ground drift
    out.push(vec(`${id}_trees`, `${pine(-138, 282, 140)} ${pine(0, 348, 166)} ${pine(146, 266, 134)}`, linGrad(0, -348, 0, 0, [28, 72, 84, 255], [10, 28, 42, 255]), z, { pos: [x, y], scale: sc, parallax: px, deforms: pineWind }));
    out.push(vec(`${id}_snow_rim`, `${snowCap(-138, 282, 140)} ${snowCap(0, 348, 166)} ${snowCap(146, 266, 134)}`, solid([214, 236, 255, 155]), z + 0.5, { pos: [x, y], scale: sc, parallax: px, deforms: pineWind }));
    out.push(vec(`${id}_snow_drift`, "M -220,38 C -140,12 -60,22 20,16 C 100,10 170,22 230,42 L 230,68 L -220,68 Z", linGrad(0, 10, 0, 68, [168, 204, 238, 105], [42, 68, 92, 0]), z + 0.8, { pos: [x, y], scale: sc, parallax: px }));
  } else if (type === "distant_castle") {
    out.push(vec(`${id}_castle`, "M -130,0 L -130,-128 L -102,-196 L -74,-128 L -74,-96 L -32,-96 L -32,-176 L 0,-252 L 32,-176 L 32,-104 L 76,-104 L 76,-148 L 104,-208 L 132,-148 L 132,0 Z", linGrad(0, -252, 0, 0, [56, 74, 126, 255], [24, 34, 68, 255]), z, { pos: [x, y], scale: sc, parallax: px }));
  } else if (type === "mountain_range") {
    // 3 atmospheric layered mountain ridges with moonlit snow caps (zero flat-triangle look!)
    out.push(vec(`${id}_far_ridge`, "M -780,0 C -620,-120 -520,-210 -410,-230 C -290,-250 -180,-120 -60,-150 C 80,-185 180,-275 310,-260 C 440,-245 580,-140 820,-190 L 820,240 L -780,240 Z", linGrad(0, -275, 0, 120, [86, 118, 174, 230], [42, 62, 108, 240]), z - 2, { pos: [x, y], scale: sc, parallax: px * 0.78 }));
    out.push(vec(`${id}_mid_ridge`, "M -780,20 C -580,-90 -440,-186 -310,-168 C -170,-148 -60,-234 70,-212 C 210,-188 330,-112 490,-182 C 620,-238 720,-130 820,-60 L 820,240 L -780,240 Z", linGrad(0, -234, 0, 140, [62, 90, 142, 255], [26, 40, 76, 255]), z, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_snow_caps`, "M -310,-168 C -270,-162 -238,-146 -212,-128 C -256,-132 -284,-138 -310,-168 Z M 70,-212 C 118,-204 156,-184 188,-160 C 134,-166 96,-178 70,-212 Z M 490,-182 C 534,-202 572,-188 602,-162 C 556,-162 520,-168 490,-182 Z", solid([206, 232, 255, 130]), z + 0.5, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_valley_mist`, "M -780,-40 L 820,-40 L 820,160 L -780,160 Z", linGrad(0, -40, 0, 140, [132, 172, 224, 0], [112, 152, 206, 82]), z + 1, { pos: [x, y], scale: sc, parallax: px }));
  } else if (type === "fg_arch_frame") {
    // Cinematic foreground dark framing columns/arch at extreme edges (parallax 1.38)
    out.push(vec(`${id}_frame`, "M -720,-420 L 720,-420 L 720,420 L 585,420 L 585,-220 C 585,-340 -585,-340 -585,-220 L -585,420 L -720,420 Z", solid([18, 10, 32, 155]), z, { pos: [x, y], scale: sc, parallax: px }));
  } else if (type === "fg_pine_boughs") {
    // Foreground pine branch silhouettes framing forest edges for deep 2.5D parallax
    out.push(vec(`${id}_boughs_l`, "M -700,-380 L -430,-380 C -490,-270 -540,-160 -570,-40 L -605,390 L -700,390 Z", solid([10, 22, 34, 170]), z, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_boughs_r`, "M 700,-380 L 430,-380 C 490,-270 540,-160 570,-40 L 605,390 L 700,390 Z", solid([10, 22, 34, 170]), z, { pos: [x, y], scale: sc, parallax: px }));
  } else if (type === "hearth_fireplace") {
    // Warm hearth stone chimney + timber mantel + glowing ember bed + layered flickering flames + floor light pool
    out.push(vec(`${id}_chimney`, "M -138,-268 L 138,-268 L 154,162 L -154,162 Z", linGrad(0, -268, 0, 162, [126, 86, 62, 255], [74, 48, 34, 255]), z, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_bricks`, "M -112,-210 L -42,-210 L -42,-188 L -112,-188 Z M 18,-210 L 96,-210 L 96,-188 L 18,-188 Z M -78,-154 L 6,-154 L 6,-132 L -78,-132 Z M 38,-154 L 112,-154 L 112,-132 L 38,-132 Z", solid([96, 62, 44, 145]), z + 0.3, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_mantel`, "M -166,-44 L 166,-44 L 160,-18 L -160,-18 Z", linGrad(0, -44, 0, -18, [162, 102, 56, 255], [98, 56, 30, 255]), z + 0.6, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_kettle`, "M -118,-44 C -124,-64 -108,-78 -92,-78 C -76,-78 -60,-64 -66,-44 Z", linGrad(-92, -78, -92, -44, [242, 198, 108, 255], [168, 114, 42, 255]), z + 0.7, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_vase`, "M 76,-44 L 84,-76 L 106,-76 L 114,-44 Z", linGrad(95, -76, 95, -44, [218, 92, 74, 255], [136, 44, 42, 255]), z + 0.7, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_firebox`, "M -84,162 L -84,26 C -84,-30 84,-30 84,26 L 84,162 Z", solid([34, 16, 12, 255]), z + 1, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_logs`, "M -58,154 L 58,142 L 62,158 L -56,162 Z", solid([72, 38, 22, 255]), z + 1.4, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_floor_pool`, "M -240,175 C -240,145 -132,126 0,126 C 132,126 240,145 240,175 C 240,205 132,226 0,226 C -132,226 -240,205 -240,175 Z", radGrad(0, 175, 235, [255, 194, 88, 118], [255, 132, 42, 0]), z + 1.8, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_glow`, "M -195,84 C -195,-44 -108,-126 0,-126 C 108,-126 195,-44 195,84 C 195,186 108,248 0,248 C -108,248 -195,186 -195,84 Z", radGrad(0, 84, 195, [255, 196, 92, 125], [255, 118, 32, 0]), z + 2, { pos: [x, y], scale: sc, parallax: px, ambient: { kind: "flicker", freq: 3.6 } }));
    out.push(vec(`${id}_flames_outer`, "M -48,154 C -58,90 -20,46 0,14 C 22,50 58,90 48,154 Z", linGrad(0, 14, 0, 154, [255, 226, 112, 255], [238, 86, 26, 255]), z + 2.8, { pos: [x, y], scale: sc, parallax: px, deforms: [{ kind: "bend", angle_deg: { keyframes: [[0, -6], [0.55, 7, "ease_in_out"], [1.1, -6]] }, pivot: [0, 154], span: 140 }] }));
    out.push(vec(`${id}_flames`, "M -26,154 C -32,106 -12,72 0,48 C 12,72 32,106 26,154 Z", linGrad(0, 48, 0, 154, [255, 252, 206, 255], [255, 168, 52, 255]), z + 3.2, { pos: [x, y], scale: sc, parallax: px, deforms: [{ kind: "squash_stretch", amount: { keyframes: [[0, 0.94], [0.42, 1.09, "ease_in_out"], [0.85, 0.94]] }, pivot: [0, 154] }] }));
  } else if (type === "cottage_beams") {
    // Cozy timber ceiling rafters framing the top of the cottage (never occludes windows!)
    out.push(vec(`${id}_top_beam`, "M -740,-380 L 740,-380 L 740,-312 L -740,-312 Z", linGrad(0, -380, 0, -312, [74, 42, 24, 255], [46, 24, 14, 255]), z, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_brace_l`, "M -640,-312 L -560,-312 L -640,-212 Z", solid([58, 32, 18, 255]), z + 0.2, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_brace_r`, "M 640,-312 L 560,-312 L 640,-212 Z", solid([58, 32, 18, 255]), z + 0.2, { pos: [x, y], scale: sc, parallax: px }));
  } else if (type === "cottage_table") {
    // Cozy wooden dwarf table + woven rug + ceramic bowls + steaming soup + stool
    out.push(vec(`${id}_rug`, "M -195,72 C -195,44 -108,28 0,28 C 108,28 195,44 195,72 C 195,100 108,118 0,118 C -108,118 -195,100 -195,72 Z", linGrad(-195, 72, 195, 72, [172, 46, 56, 225], [116, 26, 36, 225]), z - 1, { pos: [x, y], scale: sc, parallax: px, stroke: { color: [242, 198, 96, 180], width: 3, ink: false } }));
    out.push(vec(`${id}_leg_l`, "M -92,-12 L -74,-12 L -80,66 L -98,66 Z", solid([88, 52, 28, 255]), z, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_leg_r`, "M 74,-12 L 92,-12 L 98,66 L 80,66 Z", solid([88, 52, 28, 255]), z, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_top`, "M -130,-28 L 130,-28 L 118,-8 L -118,-8 Z", linGrad(0, -28, 0, -8, [168, 108, 62, 255], [104, 60, 34, 255]), z + 0.4, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_bowl`, "M -52,-28 C -52,-50 -10,-50 -10,-28 Z", solid([242, 186, 78, 255]), z + 0.6, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_mug`, "M 26,-28 L 30,-56 L 54,-56 L 58,-28 Z", solid([224, 92, 74, 255]), z + 0.6, { pos: [x, y], scale: sc, parallax: px }));
  } else if (type === "cottage_bookshelf") {
    // Storybook timber bookshelf packed with colorful illustrated book spines & hanging herbs
    out.push(vec(`${id}_case`, "M -74,-146 L 74,-146 L 78,124 L -78,124 Z", linGrad(-74, -146, 74, 124, [118, 72, 42, 255], [68, 40, 22, 255]), z, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_in_1`, "M -62,-126 L 62,-126 L 62,-62 L -62,-62 Z", solid([46, 26, 16, 255]), z + 0.2, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_in_2`, "M -62,-44 L 62,-44 L 62,22 L -62,22 Z", solid([46, 26, 16, 255]), z + 0.2, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_in_3`, "M -62,40 L 62,40 L 62,106 L -62,106 Z", solid([46, 26, 16, 255]), z + 0.2, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_books_red`, "M -54,-114 L -38,-114 L -38,-62 L -54,-62 Z M 10,-32 L 26,-32 L 26,22 L 10,22 Z M -48,54 L -30,54 L -30,106 L -48,106 Z", solid([198, 56, 68, 255]), z + 0.4, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_books_blue`, "M -36,-106 L -20,-106 L -20,-62 L -36,-62 Z M -54,-36 L -34,-36 L -34,22 L -54,22 Z M 22,48 L 42,48 L 42,106 L 22,106 Z", solid([58, 108, 178, 255]), z + 0.4, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_books_gold`, "M -18,-118 L -2,-118 L -2,-62 L -18,-62 Z M -30,-28 L -14,-28 L -14,22 L -30,22 Z M -26,60 L -8,60 L -8,106 L -26,106 Z", solid([236, 184, 72, 255]), z + 0.4, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_books_green`, "M 2,-110 L 22,-110 L 22,-62 L 2,-62 Z M 30,-38 L 48,-38 L 48,22 L 30,22 Z M -4,52 L 16,52 L 16,106 L -4,106 Z", solid([54, 148, 104, 255]), z + 0.4, { pos: [x, y], scale: sc, parallax: px }));
  } else if (type === "glass_coffin") {
    // Luminous faceted Crystal Glass Coffin resting on a stone-and-blossom summit bier
    out.push(vec(`${id}_glow`, "M -240,10 C -240,-90 -132,-160 0,-160 C 132,-160 240,-90 240,10 C 240,95 132,145 0,145 C -132,145 -240,95 -240,10 Z", radGrad(0, 0, 235, [186, 242, 255, 118], [134, 212, 255, 0]), z - 0.8, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_bier_base`, "M -215,54 L 215,54 L 235,108 L -235,108 Z", linGrad(0, 54, 0, 108, [122, 136, 168, 255], [64, 74, 104, 255]), z, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_bier_gold`, "M -205,46 L 205,46 L 215,58 L -215,58 Z", linGrad(-200, 0, 200, 0, [252, 224, 128, 255], [168, 114, 34, 255]), z + 0.3, { pos: [x, y], scale: sc, parallax: px }));
    // Resting cushion inside the crystal coffin
    out.push(vec(`${id}_pillow`, "M -178,44 L 178,44 L 166,18 L -166,18 Z", linGrad(0, 18, 0, 44, [242, 236, 248, 235], [186, 198, 228, 235]), z + 0.5, { pos: [x, y], scale: sc, parallax: px }));
    // Sleeping Snow White silhouette softly visible inside the crystal coffin
    out.push(vec(`${id}_sw_dress`, "M -132,36 C -80,8 40,8 128,36 L 128,44 L -132,44 Z", linGrad(-132, 18, 128, 36, [255, 224, 108, 230], [52, 108, 212, 230]), z + 0.7, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_sw_head`, "M -138,16 C -152,16 -160,26 -156,36 C -144,40 -128,38 -124,26 C -124,18 -130,16 -138,16 Z", solid([254, 238, 228, 245]), z + 0.8, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_sw_hair`, "M -154,14 C -166,18 -168,34 -154,40 C -146,34 -146,20 -154,14 Z", solid([24, 20, 44, 255]), z + 0.85, { pos: [x, y], scale: sc, parallax: px }));
    // Transparent faceted crystal glass lid + golden filigree frame + diagonal specular reflections
    out.push(vec(`${id}_glass_body`, "M -196,46 L -164,-34 L 164,-34 L 196,46 Z", linGrad(0, -34, 0, 46, [214, 248, 255, 110], [128, 198, 246, 85]), z + 1.2, { pos: [x, y], scale: sc, parallax: px, stroke: { color: [242, 252, 255, 225], width: 3.0, ink: false } }));
    out.push(vec(`${id}_glass_facet`, "M -140,-30 L -86,-30 L -118,44 L -166,44 Z M 42,-30 L 82,-30 L 52,44 L 18,44 Z", solid([255, 255, 255, 78]), z + 1.5, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_gold_rim`, "M -164,-34 L 164,-34", null, z + 1.6, { pos: [x, y], scale: sc, parallax: px, stroke: { color: [255, 228, 132, 225], width: 3.5, ink: false } }));
  } else if (type === "glass_coffin_open") {
    // Empty, open Crystal Glass Coffin after Snow White has awakened (ZERO double-Snow-White bug!)
    out.push(vec(`${id}_glow`, "M -240,10 C -240,-90 -132,-160 0,-160 C 132,-160 240,-90 240,10 C 240,95 132,145 0,145 C -132,145 -240,95 -240,10 Z", radGrad(0, 0, 235, [255, 236, 168, 110], [255, 198, 96, 0]), z - 0.8, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_bier_base`, "M -215,54 L 215,54 L 235,108 L -235,108 Z", linGrad(0, 54, 0, 108, [122, 136, 168, 255], [64, 74, 104, 255]), z, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_bier_gold`, "M -205,46 L 205,46 L 215,58 L -215,58 Z", linGrad(-200, 0, 200, 0, [252, 224, 128, 255], [168, 114, 34, 255]), z + 0.3, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_pillow`, "M -178,44 L 178,44 L 166,18 L -166,18 Z", linGrad(0, 18, 0, 44, [242, 236, 248, 235], [186, 198, 228, 235]), z + 0.5, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_glass_empty`, "M -196,46 L -178,4 L 178,4 L 196,46 Z", linGrad(0, 4, 0, 46, [214, 248, 255, 85], [128, 198, 246, 65]), z + 1.2, { pos: [x, y], scale: sc, parallax: px, stroke: { color: [242, 252, 255, 215], width: 2.8, ink: false } }));
  } else if (type === "moonlit_path") {
    out.push(vec(`${id}_path`, "M -90,0 L 90,0 L 290,190 L -290,190 Z", linGrad(0, 0, 0, 190, [92, 128, 158, 145], [24, 44, 62, 180]), z, { pos: [x, y], scale: sc, parallax: px }));
  }

  return out;
}

/**
 * Compiles a semantic `vf-cinema.sdl/v1` scene file into a standard `vf-cinema.stage/v1` object.
 */
export function compileSemanticStage(sdl) {
  const atm = sdl.atmosphere || { sky: "royal_violet" };
  const skyKey = atm.sky || atm.sky_preset || "royal_violet";
  const skyPal = SKY_PALETTES[skyKey] || SKY_PALETTES.royal_violet;
  const layers = [];

  // 1. Atmospheric Sky & Subtle Fog
  layers.push(vec("sdl_sky", "M -260,-120 L 1540,-120 L 1540,840 L -260,840 Z", linGrad(640, 0, 640, 720, skyPal.top, skyPal.bot), -42, { parallax: 0.08 }));

  if (atm.celestial && atm.celestial !== "none") {
    const [cx, cy] = atm.celestial_pos || [920, 160];
    if (atm.celestial === "full_moon" || atm.celestial === "sunrise") {
      const cInner = atm.celestial === "sunrise" ? [255, 248, 206, 210] : [255, 250, 224, 175];
      layers.push(vec("sdl_cel_halo", `M ${cx - 170},${cy} C ${cx - 170},${cy - 94} ${cx - 94},${cy - 170} ${cx},${cy - 170} C ${cx + 94},${cy - 170} ${cx + 170},${cy - 94} ${cx + 170},${cy} C ${cx + 170},${cy + 94} ${cx + 94},${cy + 170} ${cx},${cy + 170} C ${cx - 94},${cy + 170} ${cx - 170},${cy + 94} ${cx - 170},${cy} Z`, radGrad(cx, cy, 170, cInner, [cInner[0], cInner[1], cInner[2], 0]), -36, { parallax: 0.16, ambient: { kind: "pulse", amp: 5, freq: 1.2 } }));
      layers.push(vec("sdl_cel_disc", `M ${cx - 54},${cy} C ${cx - 54},${cy - 30} ${cx - 30},${cy - 54} ${cx},${cy - 54} C ${cx + 30},${cy - 54} ${cx + 54},${cy - 30} ${cx + 54},${cy} C ${cx + 54},${cy + 30} ${cx + 30},${cy + 54} ${cx},${cy + 54} C ${cx - 30},${cy + 54} ${cx - 54},${cy + 30} ${cx - 54},${cy} Z`, solid([255, 252, 236, 255]), -34, { parallax: 0.16 }));
    }
    if (atm.celestial === "aurora") {
      layers.push(vec("sdl_aurora", "M -140,160 Q 260,54 640,144 T 1440,104 L 1440,264 Q 980,186 640,250 T -140,240 Z", linGrad(0, 70, 1280, 260, [92, 236, 224, 72], [174, 126, 248, 56]), -36, { parallax: 0.15, ambient: { kind: "drift", amp: 14 } }));
    }
  }

  // 2. Floor / Terrain
  const fl = sdl.floor || { material: "marble_carpet", y: 544 };
  const fy = fl.y ?? 544;
  const flMat = fl.material || fl.kind || "marble_carpet";
  if (flMat === "marble_carpet" || flMat === "marble_checker") {
    layers.push(vec("sdl_floor", `M -240,${fy} L 1520,${fy} L 1520,780 L -240,780 Z`, linGrad(640, fy, 640, 780, [56, 36, 84, 255], [22, 12, 38, 255]), -12, { parallax: 0.94 }));
    layers.push(vec("sdl_carpet", `M 160,${fy} L 1120,${fy} L 1280,780 L 0,780 Z`, linGrad(640, fy, 640, 780, [138, 24, 52, 255], [52, 8, 24, 255]), -10, { parallax: 0.96, stroke: { color: [232, 188, 86, 175], width: 3, ink: false } }));
  } else if (flMat === "snow_hill") {
    layers.push(vec("sdl_floor", `M -240,${fy} Q 320,${fy - 42} 640,${fy - 8} T 1520,${fy - 22} L 1520,780 L -240,780 Z`, linGrad(0, fy - 40, 0, 780, [228, 238, 254, 255], [156, 178, 214, 255]), -12, { parallax: 0.92 }));
  } else if (flMat === "forest_moss") {
    layers.push(vec("sdl_floor", `M -240,${fy} L 1520,${fy} L 1520,780 L -240,780 Z`, linGrad(0, fy, 0, 780, [28, 58, 54, 255], [10, 20, 26, 255]), -12, { parallax: 0.96 }));
  } else {
    layers.push(vec("sdl_floor", `M -240,${fy} L 1520,${fy} L 1520,780 L -240,780 Z`, linGrad(0, fy, 0, 780, [118, 76, 46, 255], [54, 32, 20, 255]), -12, { parallax: 0.96 }));
  }

  // 3. Semantic Set Pieces (Parametric Architecture & Practical Props)
  for (const piece of sdl.set_pieces || []) {
    layers.push(...buildSetPieceLayers(piece));
  }

  // 4. Volumetric God Rays & Atmospheric Weather
  if (atm.god_rays) {
    const [gx, gy] = atm.celestial_pos || [640, 120];
    layers.push({ id: "sdl_god_rays", god_rays: { origin: [gx, gy], ray_count: 7, length: 920, angle_deg: 108, spread_deg: 56, color: [232, 240, 255, 58] }, transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: -8 } });
  }
  if (atm.weather === "snow" || atm.weather === "snow_gentle") {
    layers.push({ id: "sdl_weather", particles: { seed: 707, rate: 26, lifetime: 5.0, spread: [1320, 120], velocity: [-22, 54], velocity_jitter: [18, 16], gravity: [0, 6], color: [242, 250, 255, 165], size: 2.2, scale_range: [0.4, 1.1] }, transform: { position: [640, 20], scale: [1, 1], rotation: 0, opacity: 1, z: 24 } });
  } else if (atm.weather === "dust_motes" || atm.weather === "gold_dust") {
    layers.push({ id: "sdl_weather", particles: { seed: 414, rate: 22, lifetime: 4.2, spread: [1120, 480], velocity: [4, -14], velocity_jitter: [18, 12], gravity: [0, 0], color: [255, 232, 168, 195], size: 3.0, scale_range: [0.5, 1.4] }, transform: { position: [640, 340], scale: [1, 1], rotation: 0, opacity: 1, z: 22 } });
  } else if (atm.weather === "embers") {
    layers.push({ id: "sdl_weather", particles: { seed: 666, rate: 28, lifetime: 3.0, spread: [920, 220], velocity: [0, -96], velocity_jitter: [44, 30], gravity: [0, 0], color: [255, 152, 62, 235], size: 3.8, scale_range: [0.5, 1.5] }, transform: { position: [640, 520], scale: [1, 1], rotation: 0, opacity: 1, z: 24 } });
  }

  // 5. Compile semantic variants (e.g. sky shift + lighting wash)
  const compiledVariants = {};
  for (const [vName, vSpec] of Object.entries(sdl.variants || {})) {
    const vOut = { description: vSpec.description || vName, layer_overrides: {}, extra_layers: [] };
    const vSky = vSpec.sky || vSpec.sky_preset;
    if (vSky && SKY_PALETTES[vSky]) {
      const vp = SKY_PALETTES[vSky];
      vOut.background = vp.bg;
      vOut.layer_overrides.sdl_sky = { vector_shape: { fill: linGrad(640, 0, 640, 720, vp.top, vp.bot) } };
    }
    const vWash = vSpec.mood_wash || vSpec.tint;
    if (vWash) {
      const safeWash = [vWash[0], vWash[1], vWash[2], Math.min(vWash[3] ?? 26, 28)];
      vOut.extra_layers.push(vec(`wash_${vName}`, "M -260,-120 L 1540,-120 L 1540,840 L -260,840 Z", solid(safeWash), 20));
    }
    if (vSpec.post_process) vOut.post_process = vSpec.post_process;
    else if (vSpec.vignette !== undefined) vOut.post_process = { vignette: vSpec.vignette };
    compiledVariants[vName] = vOut;
  }

  // Normalize props to vf-cinema.stage/v1 schema ({ center, size, z })
  const compiledProps = {};
  for (const [pid, p] of Object.entries(sdl.props || {})) {
    const size = Array.isArray(p.size)
      ? p.size
      : Array.isArray(p.bounds) && p.bounds.length === 4
        ? [Math.max(40, Math.abs(p.bounds[2] - p.bounds[0])), Math.max(40, Math.abs(p.bounds[3] - p.bounds[1]))]
        : [240, 320];
    compiledProps[pid] = {
      center: p.center || [640, 360],
      size,
      z: p.z ?? 0,
    };
  }

  return {
    schema: "vf-cinema.stage/v1",
    id: sdl.id,
    name: sdl.name,
    canvas: { width: 1280, height: 720 },
    ground_y: sdl.ground_y ?? 588,
    background: skyPal.bg,
    default_variant: sdl.default_variant || Object.keys(compiledVariants)[0],
    perspective: 880,
    marks: sdl.marks,
    props: compiledProps,
    camera_presets: sdl.camera_presets || {},
    layers,
    variants: compiledVariants,
  };
}
