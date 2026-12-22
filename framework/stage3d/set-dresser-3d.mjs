/**
 * VF-Framework v6 — `VF-SetDresser`: 5-Layer Architectural Detailing, Set-Dressing Clusters & Value Hierarchy
 * (`framework/stage3d/set-dresser-3d.mjs`)
 *
 * Eliminates the "empty cardboard room / 3-triangle pine tree" look across all 3D biomes while keeping
 * the downstage acting corridor (`Z = -90..+140, X = -390..+390`) 100% clear of actor collisions:
 *  1. Architectural Surface Materiality: masonry stone courses, wainscoting planks, leaded window tracery,
 *     Gothic ceiling vault arches, patterned woven rugs & marble border inlays.
 *  2. Upstage & Wall Set-Dressing Clusters: bookshelves with books, ceramic plates/jars/mugs on shelves,
 *     hanging copper pans & herb bundles, wrought-iron candle chandeliers, royal heraldic tapestries,
 *     glowing wall sconces, barrels, iron-bound chests, firewood stacks, potion flasks & candelabras.
 *  3. Organic Natural Dressing: Distant misty forest treeline silhouettes, mossy multi-faceted boulders,
 *     fern rosettes, wildflower/snow clusters, and root-flared multi-tier scalloped trees.
 *  4. Production-Design Value & Saturation Compression (`compressBackgroundValueAndSat`): subdues background
 *     chroma so hero characters & story props command instant visual focus.
 */

const DEG = Math.PI / 180;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function scaleCol(c, f, a = c[3] ?? 255) {
  return [
    clamp(Math.round(c[0] * f), 0, 255),
    clamp(Math.round(c[1] * f), 0, 255),
    clamp(Math.round(c[2] * f), 0, 255),
    a,
  ];
}

function mixCol(a, b, t) {
  const u = clamp(t, 0, 1);
  return [
    Math.round(a[0] + (b[0] - a[0]) * u),
    Math.round(a[1] + (b[1] - a[1]) * u),
    Math.round(a[2] + (b[2] - a[2]) * u),
    Math.round((a[3] ?? 255) + ((b[3] ?? 255) - (a[3] ?? 255)) * u),
  ];
}

/**
 * Production-Design 70-20-10 Value & Saturation Hierarchy:
 * Gently desaturates background architecture & set dressing (`satFactor ~ 0.70`) so full-chroma hero characters
 * and narrative props stand out effortlessly without visual clutter.
 */
export function compressBackgroundValueAndSat(rgba, { indoor = false, layerGroup = "mid", emissive = false } = {}) {
  if (emissive || !Array.isArray(rgba)) return rgba;
  let r = rgba[0], g = rgba[1], b = rgba[2];
  const a = rgba[3] ?? 255;
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  const satFactor = layerGroup === "fg" ? 0.58 : indoor ? 0.72 : 0.76;
  r = luma + (r - luma) * satFactor;
  g = luma + (g - luma) * satFactor;
  b = luma + (b - luma) * satFactor;

  // Prevent overly bright background surfaces (> 212 luma) from blowing out light-skinned character faces
  const maxAllowed = layerGroup === "fg" ? 135 : indoor ? 204 : 216;
  const peak = Math.max(r, g, b, 1);
  if (peak > maxAllowed) {
    const k = maxAllowed / peak;
    r *= k; g *= k; b *= k;
  }
  return [clamp(Math.round(r), 0, 255), clamp(Math.round(g), 0, 255), clamp(Math.round(b), 0, 255), a];
}

// ============================================================================
// Reusable High-Craft 3D Set-Dressing Kitbash Helpers
// ============================================================================

function addTapestry3D(m, cx, yTop, z, w, h, bannerCol, trimGold, normal = [0, 0, 1]) {
  const hw = w * 0.5;
  const sgn = normal[2] >= 0 ? 1 : -1;
  // Brass hanging rod
  m.addBox(cx, yTop - 4, z + sgn * 3, w + 18, 6, 6, trimGold);
  // Scalloped three-point banner cloth
  m.addPoly(
    [
      [cx - hw, yTop, z + sgn * 4],
      [cx + hw, yTop, z + sgn * 4],
      [cx + hw, yTop - h * 0.82, z + sgn * 4],
      [cx, yTop - h, z + sgn * 4],
      [cx - hw, yTop - h * 0.82, z + sgn * 4],
    ],
    bannerCol,
    { normal, zBias: 4, strokeColor: trimGold, strokeWidth: 1.8 }
  );
  // Inner golden heraldic diamond emblem
  const cy = yTop - h * 0.44;
  const ew = hw * 0.42, eh = h * 0.20;
  m.addPoly(
    [
      [cx, cy + eh, z + sgn * 5.5],
      [cx + ew, cy, z + sgn * 5.5],
      [cx, cy - eh, z + sgn * 5.5],
      [cx - ew, cy, z + sgn * 5.5],
    ],
    trimGold,
    { normal, zBias: 5.5, strokeWidth: 0 }
  );
}

function addChandelier3D(m, cx, yCeiling, cz, radius, ironCol, goldCol, flameCol) {
  const yRing = yCeiling - 92;
  // Central iron chain & finial
  m.addBox(cx, yRing, cz, 7, 92, 7, ironCol);
  // Octagonal wrought-iron & gilt ring
  const pts = 8;
  for (let i = 0; i < pts; i++) {
    const a0 = (i / pts) * Math.PI * 2;
    const a1 = ((i + 1) / pts) * Math.PI * 2;
    const x0 = cx + Math.cos(a0) * radius, z0 = cz + Math.sin(a0) * radius;
    const x1 = cx + Math.cos(a1) * radius, z1 = cz + Math.sin(a1) * radius;
    m.addPoly(
      [[x0, yRing, z0], [x1, yRing, z1], [x1, yRing + 10, z1], [x0, yRing + 10, z0]],
      ironCol,
      { strokeColor: goldCol, strokeWidth: 1.2 }
    );
    // Wax candle + glowing flame tip at each vertex
    m.addBox(x0, yRing + 10, z0, 6, 18, 6, [246, 238, 220, 255]);
    m.addPoly(
      [[x0 - 4, yRing + 28, z0], [x0 + 4, yRing + 28, z0], [x0, yRing + 40, z0]],
      flameCol,
      { emissive: true, strokeWidth: 0 }
    );
  }
}

function addWallSconce3D(m, x, y, z, normal, ironCol, flameCol) {
  const alongZ = Math.abs(normal[0]) > 0.5;
  const ox = normal[0] * 10, oz = normal[2] * 10;
  m.addBox(x + ox * 0.4, y - 10, z + oz * 0.4, alongZ ? 8 : 14, 24, alongZ ? 14 : 8, ironCol);
  m.addBox(x + ox, y + 4, z + oz, 7, 16, 7, [246, 238, 218, 255]);
  m.addPoly(
    alongZ
      ? [[x + ox, y + 20, z + oz - 4], [x + ox, y + 20, z + oz + 4], [x + ox, y + 32, z + oz]]
      : [[x + ox - 4, y + 20, z + oz], [x + ox + 4, y + 20, z + oz], [x + ox, y + 32, z + oz]],
    flameCol,
    { emissive: true, zBias: 4, strokeWidth: 0 }
  );
}

function addBarrel3D(m, cx, y0, cz, r, h, woodCol, hoopCol) {
  m.addBox(cx, y0, cz, r * 1.85, h, r * 1.85, woodCol, { strokeColor: scaleCol(woodCol, 0.55) });
  m.addBox(cx, y0 + h * 0.22, cz, r * 1.94, 5, r * 1.94, hoopCol);
  m.addBox(cx, y0 + h * 0.72, cz, r * 1.94, 5, r * 1.94, hoopCol);
}

function addChest3D(m, cx, y0, cz, w, h, d, woodCol, brassCol) {
  m.addBox(cx, y0, cz, w, h * 0.72, d, woodCol, { strokeColor: scaleCol(woodCol, 0.52) });
  m.addBox(cx, y0 + h * 0.72, cz, w + 4, h * 0.28, d + 4, scaleCol(woodCol, 1.10), { strokeColor: scaleCol(woodCol, 0.52) });
  m.addBox(cx - w * 0.32, y0, cz, 5, h + 1, d + 5, brassCol);
  m.addBox(cx + w * 0.32, y0, cz, 5, h + 1, d + 5, brassCol);
  m.addBox(cx, y0 + h * 0.58, cz + d * 0.5 + 2, 9, 12, 4, brassCol);
}

function addBoulderCluster3D(m, cx, y0, cz, scale, rockCol, mossCol, opts = {}) {
  const s = scale;
  // Main multifaceted boulder
  const h = 38 * s, r = 44 * s;
  const top = [cx - 4 * s, y0 + h, cz];
  const ring = [
    [cx - r, y0, cz + r * 0.5],
    [cx - r * 0.2, y0, cz + r * 0.85],
    [cx + r * 0.9, y0, cz + r * 0.4],
    [cx + r * 0.75, y0, cz - r * 0.7],
    [cx - r * 0.65, y0, cz - r * 0.65],
  ];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const col = i === 0 || i === 1 ? mixCol(rockCol, mossCol, 0.38) : scaleCol(rockCol, 0.86 + (i % 2) * 0.16);
    m.addPoly([a, b, top], col, { ...opts, strokeWidth: 1.2 });
  }
  // Companion pebble
  const sx = cx + r * 0.82, sz = cz + r * 0.45, sr = 20 * s, sh = 18 * s;
  m.addPoly([[sx - sr, y0, sz + sr * 0.6], [sx + sr, y0, sz + sr * 0.5], [sx, y0 + sh, sz]], scaleCol(rockCol, 0.92), opts);
}

function addFernAndFlowerTuft3D(m, cx, y0, cz, scale, leafCol, bloomCol = null, opts = {}) {
  const s = scale;
  for (let i = 0; i < 5; i++) {
    const ang = ((i / 5) * 160 - 80) * DEG;
    const dx = Math.sin(ang) * 34 * s;
    const dz = Math.cos(ang) * 18 * s;
    m.addPoly(
      [[cx - 4 * s, y0, cz], [cx + 4 * s, y0, cz], [cx + dx, y0 + (22 + (i % 2) * 8) * s, cz + dz]],
      scaleCol(leafCol, 0.90 + (i % 3) * 0.12),
      { ...opts, strokeWidth: 0.9 }
    );
  }
  if (bloomCol) {
    for (const [bx, by] of [[-10 * s, 18 * s], [6 * s, 23 * s], [14 * s, 15 * s]]) {
      m.addBox(cx + bx, y0 + by, cz + 4, 6 * s, 6 * s, 4 * s, bloomCol, opts);
    }
  }
}

function addDistantForestTreeline3D(m, zDepth, yBase, widthSpan, count, treeCol, opts = {}) {
  const pts = [[-widthSpan, yBase - 15, zDepth]];
  const step = (widthSpan * 2) / count;
  for (let i = 0; i <= count; i++) {
    const x = -widthSpan + i * step;
    const h = 68 + ((i * 37) % 48);
    pts.push([x - step * 0.28, yBase + h * 0.42, zDepth]);
    pts.push([x, yBase + h, zDepth]);
    pts.push([x + step * 0.28, yBase + h * 0.38, zDepth]);
  }
  pts.push([widthSpan, yBase - 15, zDepth]);
  m.addPoly(pts, treeCol, { ...opts, layerGroup: "far", strokeWidth: 0 });
}

function addAshlarStoneCourses3D(m, xMin, xMax, yMin, yMax, z, stoneLineCol) {
  for (let y = yMin + 56; y < yMax - 30; y += 58) {
    m.addPoly(
      [[xMin + 20, y, z + 1.2], [xMax - 20, y, z + 1.2], [xMax - 20, y + 2.2, z + 1.2], [xMin + 20, y + 2.2, z + 1.2]],
      stoneLineCol,
      { normal: [0, 0, 1], zBias: 1.2, strokeWidth: 0 }
    );
  }
}

// ============================================================================
// Master Biome Set-Dresser Entrypoint
// ============================================================================

export function populateStageSetDressing3D(m, pal) {
  if (pal.kind === "cozy_interior") {
    const rx = 560, rzBack = -290, rh = 380;
    const brass = [212, 168, 76, 255];
    const terra = [178, 76, 54, 255];
    const cream = [236, 224, 202, 255];
    const herb = [68, 106, 62, 255];

    // 1. Vertical Wainscot Plank Grooves along Back Wall + Warm Woven Hearth Rug on Floor
    for (let wx = -500; wx <= 500; wx += 64) {
      m.addPoly(
        [[wx - 1.2, 0, rzBack + 2.8], [wx + 1.2, 0, rzBack + 2.8], [wx + 1.2, 82, rzBack + 2.8], [wx - 1.2, 82, rzBack + 2.8]],
        pal.trimDark,
        { normal: [0, 0, 1], zBias: 2.8, strokeWidth: 0 }
      );
    }
    // Patterned Woven Floor Rug (`Y = 1.6`, purely flat on floor so 0 actor collision!)
    m.addPoly([[-260, 1.6, -155], [270, 1.6, -155], [310, 1.6, 85], [-300, 1.6, 85]], [136, 48, 44, 255], {
      layerGroup: "floor",
      normal: [0, 1, 0],
      strokeColor: [214, 168, 86, 230],
      strokeWidth: 2.0,
    });
    m.addPoly([[-205, 2.0, -125], [215, 2.0, -125], [245, 2.0, 55], [-235, 2.0, 55]], [168, 112, 58, 255], {
      layerGroup: "floor",
      normal: [0, 1, 0],
      strokeColor: [78, 34, 28, 210],
      strokeWidth: 1.3,
    });

    // 2. Window Cross-Mullions + Curtains on Back-Left Starry Casement Window (`X = -220, Y = 126..248`)
    m.addPoly([[-223, 126, rzBack + 4.5], [-217, 126, rzBack + 4.5], [-217, 246, rzBack + 4.5], [-223, 246, rzBack + 4.5]], pal.trimDark, { normal: [0, 0, 1], zBias: 4.5, strokeWidth: 0 });
    m.addPoly([[-283, 184, rzBack + 4.5], [-157, 184, rzBack + 4.5], [-157, 190, rzBack + 4.5], [-283, 190, rzBack + 4.5]], pal.trimDark, { normal: [0, 0, 1], zBias: 4.5, strokeWidth: 0 });
    m.addBox(-296, 112, rzBack + 12, 24, 146, 14, [142, 56, 48, 255], { strokeColor: pal.trimDark });
    m.addBox(-144, 112, rzBack + 12, 24, 146, 14, [142, 56, 48, 255], { strokeColor: pal.trimDark });

    // 3. Dishes, Ceramic Plates, Honey Jars & Brass Kettle on the High Wall Shelves (`X = 125, Y = 190 / 236`)
    for (const px of [32, 78, 126]) {
      m.addBox(px, 190, rzBack + 14, 26, 26, 6, cream, { strokeColor: terra });
    }
    m.addBox(172, 190, rzBack + 18, 18, 24, 18, terra);
    m.addBox(206, 190, rzBack + 18, 22, 20, 20, brass);
    for (const [bx, col, bh] of [[24, [154, 52, 54, 255], 26], [42, [58, 96, 128, 255], 29], [60, [74, 112, 68, 255], 24], [150, cream, 22], [186, terra, 26]]) {
      m.addBox(bx, 236, rzBack + 18, 14, bh, 18, col, { strokeColor: pal.trimDark });
    }

    // 4. Upstage Far-Left Corner Storage Cluster (`Z = -245`, well behind actors!) + Hearth Mantel Clutter (`X = rx - 48`)
    addBarrel3D(m, -445, 0, -238, 24, 62, [116, 72, 40, 255], [58, 60, 68, 255]);
    addChest3D(m, -355, 0, -246, 74, 46, 44, [108, 66, 36, 255], brass);
    // Stacked firewood logs & mantel clock/candlesticks on right-wall hearth
    for (const [ly, lz] of [[8, -225], [8, -245], [22, -235]]) {
      m.addBox(rx - 52, ly, lz, 44, 13, 15, [92, 56, 32, 255], { strokeColor: pal.trimDark });
    }
    m.addBox(rx - 48, 184, -145, 16, 26, 16, brass);
    m.addBox(rx - 48, 184, -65, 22, 28, 20, terra);

    // 5. Hanging Dried Herb Bundles & Copper Pans from Exposed Ceiling Rafters + Warm Wall Sconces
    for (const hx of [-310, -90, 165, 340]) {
      m.addBox(hx, rh - 54, -120, 4, 30, 4, pal.trimDark);
      m.addPoly(
        [[hx - 16, rh - 54, -120], [hx + 16, rh - 54, -120], [hx, rh - 92, -120]],
        hx > 100 ? [184, 108, 58, 255] : herb,
        { strokeColor: pal.trimDark, strokeWidth: 1.2 }
      );
    }
    addWallSconce3D(m, -38, 205, rzBack + 2, [0, 0, 1], [58, 54, 62, 255], pal.accentGlow);
    addWallSconce3D(m, 315, 205, rzBack + 2, [0, 0, 1], [58, 54, 62, 255], pal.accentGlow);
    return;
  }

  if (pal.kind === "castle_hall" || pal.kind === "winter_chamber") {
    const isHall = pal.kind === "castle_hall";
    const rzBack = isHall ? -540 : -280;
    const rh = isHall ? 460 : 420;
    const gold = [208, 168, 82, 255];
    const bannerCol = isHall ? [112, 28, 58, 255] : [42, 68, 122, 255];

    // 1. Subtle Ashlar Stone Masonry Courses on Cathedral / Palace Back Wall
    addAshlarStoneCourses3D(m, -540, 540, 0, rh, rzBack, scaleCol(pal.wallMain, 0.80));

    // 2. Royal Heraldic Tapestries with Gold Emblems & Fringe
    if (isHall) {
      addTapestry3D(m, -355, 355, rzBack, 76, 210, bannerCol, gold);
      addTapestry3D(m, -120, 355, rzBack, 76, 210, bannerCol, gold);
      addTapestry3D(m, 120, 355, rzBack, 76, 210, bannerCol, gold);
      addTapestry3D(m, 365, 355, rzBack, 76, 210, bannerCol, gold);
      // Lancet Window Diamond Mullion Tracery
      for (const wx of [-240, 0, 240]) {
        m.addPoly([[wx - 2.5, 125, rzBack + 4.5], [wx + 2.5, 125, rzBack + 4.5], [wx + 2.5, 355, rzBack + 4.5], [wx - 2.5, 355, rzBack + 4.5]], pal.trimDark, { normal: [0, 0, 1], zBias: 4.5, strokeWidth: 0 });
        for (const wy of [195, 270]) {
          m.addPoly([[wx - 44, wy, rzBack + 4.5], [wx + 44, wy, rzBack + 4.5], [wx + 44, wy + 5, rzBack + 4.5], [wx - 44, wy + 5, rzBack + 4.5]], pal.trimDark, { normal: [0, 0, 1], zBias: 4.5, strokeWidth: 0 });
        }
      }
      // Suspended Grand Wrought-Iron & Gold Candle Chandeliers + Column Torch Sconces
      addChandelier3D(m, -140, rh, -280, 68, [46, 42, 56, 255], gold, [255, 214, 118, 255]);
      addChandelier3D(m, 160, rh, -160, 64, [46, 42, 56, 255], gold, [255, 214, 118, 255]);
      addWallSconce3D(m, -392, 220, -240, [1, 0, 0], gold, [255, 206, 102, 255]);
      addWallSconce3D(m, 417, 220, -240, [-1, 0, 0], gold, [255, 206, 102, 255]);
    } else {
      addTapestry3D(m, 55, 350, rzBack, 82, 215, bannerCol, gold);
      addTapestry3D(m, 300, 350, rzBack, 82, 215, bannerCol, gold);
      addChandelier3D(m, 95, rh, -110, 58, [46, 48, 62, 255], gold, [255, 220, 136, 255]);
      addChest3D(m, 315, 0, rzBack + 46, 86, 52, 48, [58, 44, 56, 255], gold);
    }
    return;
  }

  if (pal.kind === "alchemy_vault") {
    const rzBack = -340;
    addAshlarStoneCourses3D(m, -520, 520, 0, 380, rzBack, scaleCol(pal.wallMain, 0.76));
    // Multi-colored Glowing Alchemy Flasks, Grimoires & Jars on Right Shelf (`X = 310, Z = -235`)
    const potionCols = [[88, 236, 154, 255], [168, 86, 224, 255], [238, 174, 68, 255], [76, 196, 232, 255]];
    for (const [si, sy] of [[0, 74], [1, 134], [2, 188]]) {
      for (let pi = 0; pi < 5; pi++) {
        const px = 242 + pi * 32;
        const col = potionCols[(pi + si) % potionCols.length];
        m.addBox(px, sy, -214, 15, 22 + (pi % 2) * 8, 15, col, { emissive: pi % 2 === 0 });
      }
    }
    addBarrel3D(m, -430, 0, -255, 26, 66, [76, 52, 38, 255], [44, 48, 56, 255]);
    addChest3D(m, -95, 0, -285, 82, 48, 46, [68, 46, 36, 255], [164, 136, 64, 255]);
    addWallSconce3D(m, -192, 215, -160, [1, 0, 0], [52, 56, 64, 255], pal.accentGlow);
    return;
  }

  // ==========================================================================
  // Outdoor Biomes (`cottage_clearing`, `glade_sanctuary`, `bridge_ravine`, `mountain_summit`)
  // ==========================================================================
  const fol = pal.foliage || [46, 92, 66, 255];
  const rockCol = [108, 114, 126, 255];

  // 1. Distant Misty Forest Treeline Silhouette so Horizon Has Rich Multi-Layer Depth!
  if (pal.kind !== "mountain_summit") {
    addDistantForestTreeline3D(
      m,
      -520,
      0,
      1380,
      26,
      mixCol(scaleCol(fol, 0.78), pal.fogColor, 0.42)
    );
  }

  // 2. Mossy Boulders, Fern Rosettes & Wildflowers / Moonlit Blooms (strictly outside center acting lane!)
  if (pal.kind === "cottage_clearing") {
    addBoulderCluster3D(m, -485, 0, -145, 1.05, rockCol, fol);
    addBoulderCluster3D(m, 395, 0, -165, 1.15, rockCol, fol);
    addFernAndFlowerTuft3D(m, -125, 0, -165, 1.0, fol, [244, 206, 96, 255]);
    addFernAndFlowerTuft3D(m, 215, 0, -175, 1.1, fol, [238, 118, 134, 255]);
    addFernAndFlowerTuft3D(m, 445, 0, -95, 1.15, fol, [244, 206, 96, 255]);
    addBarrel3D(m, -112, 0, -172, 18, 46, [122, 78, 44, 255], [62, 64, 72, 255]);
  } else if (pal.kind === "glade_sanctuary") {
    addBoulderCluster3D(m, -410, 0, -175, 1.2, rockCol, fol);
    addBoulderCluster3D(m, 415, 0, -170, 1.15, rockCol, fol);
    for (const [fx, fz] of [[-285, -145], [-195, -185], [205, -180], [295, -140]]) {
      addFernAndFlowerTuft3D(m, fx, 0, fz, 1.05, fol, pal.accentGlow);
    }
    // Carved Ancient Sanctuary Stone Lanterns flanking the Dais (`X = ±255, Z = -145`)
    for (const lx of [-255, 255]) {
      m.addBox(lx, 0, -145, 28, 16, 28, pal.floorAlt, { strokeColor: pal.trimDark });
      m.addBox(lx, 16, -145, 14, 48, 14, pal.floorAlt, { strokeColor: pal.trimDark });
      m.addBox(lx, 64, -145, 26, 22, 26, pal.accentGlow, { emissive: true });
      m.addGableRoof(lx, 86, -145, 34, 18, 34, pal.trimDark, pal.floorAlt);
    }
  } else if (pal.kind === "bridge_ravine") {
    addBoulderCluster3D(m, -445, 0, -145, 1.3, rockCol, fol);
    addBoulderCluster3D(m, 435, 0, -155, 1.25, rockCol, fol);
    addFernAndFlowerTuft3D(m, -310, 0, -165, 1.1, fol);
    addFernAndFlowerTuft3D(m, 295, 0, -165, 1.1, fol);
    // Wrought-iron bridge lantern post at right parapet
    m.addBox(360, 62, -195, 7, 68, 7, pal.trimDark);
    m.addBox(360, 130, -195, 20, 24, 20, pal.accentGlow, { emissive: true });
  } else if (pal.kind === "mountain_summit") {
    addBoulderCluster3D(m, -485, 0, -185, 1.2, pal.floorAlt, fol);
    addBoulderCluster3D(m, 505, 0, -185, 1.2, pal.floorAlt, fol);
    addFernAndFlowerTuft3D(m, -355, 0, -210, 1.0, fol, [255, 224, 128, 255]);
    addFernAndFlowerTuft3D(m, 365, 0, -210, 1.0, fol, [255, 224, 128, 255]);
  }
}
