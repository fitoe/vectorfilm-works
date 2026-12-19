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
    out.push(vec(`${id}_frame`, "M -76,220 L -76,-120 C -76,-220 76,-220 76,-120 L 76,220 Z", linGrad(0, -220, 0, 220, [52, 34, 82, 255], [28, 18, 48, 255]), z, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_glass`, "M -62,210 L -62,-116 C -62,-198 62,-198 62,-116 L 62,210 Z", linGrad(0, -198, 0, 210, gc, [58, 76, 148, 225]), z + 1, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_mullion`, "M 0,-198 L 0,210 M -62,-40 L 62,-40 M -62,65 L 62,65 M -42,-142 C -20,-168 20,-168 42,-142", null, z + 2, { pos: [x, y], scale: sc, parallax: px, stroke: { color: [42, 26, 66, 235], width: 4, ink: false } }));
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
    out.push(vec(`${id}_cloth`, "M -36,-140 L 36,-140 L 36,120 L 0,162 L -36,120 Z", linGrad(0, -140, 0, 162, [148, 26, 56, 255], [76, 12, 32, 255]), z, {
      pos: [x, y], scale: sc, parallax: px,
      stroke: { color: [232, 186, 82, 210], width: 2.5, ink: false },
      deforms: [{ kind: "wind_flow", strength: 10, speed: 1.8, anchor_y: -140, span: 300 }],
    }));
    out.push(vec(`${id}_crest`, "M 0,-54 L 14,-24 L 0,6 L -14,-24 Z", solid([246, 206, 98, 235]), z + 1, {
      pos: [x, y], scale: sc, parallax: px,
      deforms: [{ kind: "wind_flow", strength: 10, speed: 1.8, anchor_y: -140, span: 300 }],
    }));
  } else if (type === "pine_grove") {
    const pine = (ox, h, w) => `M ${ox},${-h} C ${ox + w * 0.16},${-h * 0.82} ${ox + w * 0.24},${-h * 0.74} ${ox + w * 0.34},${-h * 0.70} L ${ox + w * 0.16},${-h * 0.70} C ${ox + w * 0.28},${-h * 0.56} ${ox + w * 0.38},${-h * 0.45} ${ox + w * 0.48},${-h * 0.38} L ${ox + w * 0.24},${-h * 0.38} C ${ox + w * 0.38},${-h * 0.22} ${ox + w * 0.48},${-h * 0.10} ${ox + w * 0.58},0 L ${ox - w * 0.58},0 C ${ox - w * 0.48},${-h * 0.10} ${ox - w * 0.38},${-h * 0.22} ${ox - w * 0.24},${-h * 0.38} L ${ox - w * 0.48},${-h * 0.38} C ${ox - w * 0.38},${-h * 0.45} ${ox - w * 0.28},${-h * 0.56} ${ox - w * 0.16},${-h * 0.70} L ${ox - w * 0.34},${-h * 0.70} C ${ox - w * 0.24},${-h * 0.74} ${ox - w * 0.16},${-h * 0.82} ${ox},${-h} Z`;
    const snowRim = (ox, h, w) => `M ${ox},${-h} C ${ox + w * 0.14},${-h * 0.84} ${ox + w * 0.22},${-h * 0.76} ${ox + w * 0.32},${-h * 0.71} L ${ox + w * 0.14},${-h * 0.72} Z M ${ox + w * 0.16},${-h * 0.68} C ${ox + w * 0.28},${-h * 0.54} ${ox + w * 0.38},${-h * 0.44} ${ox + w * 0.46},${-h * 0.39} L ${ox + w * 0.24},${-h * 0.40} Z`;
    const trunks = "M -150,0 L -130,0 L -128,46 L -152,46 Z M -12,0 L 12,0 L 14,46 L -14,46 Z M 136,0 L 154,0 L 156,46 L 134,46 Z";
    const pineWind = [{ kind: "wind_flow", strength: 13, speed: 1.35, anchor_y: 0, span: 320 }];
    out.push(vec(`${id}_trunks`, trunks, solid([26, 22, 32, 255]), z - 0.5, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_trees`, `${pine(-140, 265, 134)} ${pine(0, 330, 158)} ${pine(145, 248, 128)}`, linGrad(0, -330, 0, 0, [30, 68, 82, 255], [14, 32, 46, 255]), z, { pos: [x, y], scale: sc, parallax: px, deforms: pineWind }));
    out.push(vec(`${id}_snow_rim`, `${snowRim(-140, 265, 134)} ${snowRim(0, 330, 158)} ${snowRim(145, 248, 128)}`, solid([198, 228, 252, 135]), z + 0.5, { pos: [x, y], scale: sc, parallax: px, deforms: pineWind }));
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
    out.push(vec(`${id}_chimney`, "M -130,-260 L 130,-260 L 145,160 L -145,160 Z", linGrad(0, -260, 0, 160, [118, 82, 62, 255], [68, 44, 34, 255]), z, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_firebox`, "M -76,160 L -76,22 C -76,-34 76,-34 76,22 L 76,160 Z", solid([32, 16, 14, 255]), z + 1, { pos: [x, y], scale: sc, parallax: px }));
    out.push(vec(`${id}_glow`, "M -180,80 C -180,-40 -100,-120 0,-120 C 100,-120 180,-40 180,80 C 180,180 100,240 0,240 C -100,240 -180,180 -180,80 Z", radGrad(0, 80, 180, [255, 178, 72, 140], [255, 118, 32, 0]), z + 2, { pos: [x, y], scale: sc, parallax: px, blend_mode: "screen", ambient: { kind: "flicker", freq: 3.6 } }));
    out.push(vec(`${id}_flames`, "M -36,154 C -44,96 -16,58 0,26 C 18,62 46,96 36,154 Z", linGrad(0, 26, 0, 154, [255, 248, 176, 255], [244, 108, 32, 255]), z + 3, { pos: [x, y], scale: sc, parallax: px, ambient: { kind: "pulse", amp: 8, freq: 4.8 } }));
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
      layers.push(vec("sdl_aurora", "M -140,160 Q 260,54 640,144 T 1440,104 L 1440,264 Q 980,186 640,250 T -140,240 Z", linGrad(0, 70, 1280, 260, [92, 236, 224, 78], [174, 126, 248, 62]), -36, { parallax: 0.15, ambient: { kind: "drift", amp: 14 }, blend_mode: "screen" }));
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
      vOut.extra_layers.push(vec(`wash_${vName}`, "M -260,-120 L 1540,-120 L 1540,840 L -260,840 Z", solid(vWash), 20, { blend_mode: "screen" }));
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
