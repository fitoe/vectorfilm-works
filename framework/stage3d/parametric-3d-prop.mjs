/**
 * VF-Prop3D v2 — Open-Library Vector Illustration (`Fluent Emoji Flat` / `OpenMoji`) & 3D Macro Still-Life Stage
 * (`framework/stage3d/parametric-3d-prop.mjs`)
 *
 * Completely replaces hand-coded procedural ellipse props ("fried-egg" shoes, "matchstick" combs) with
 * authentic multi-layer vector illustrations harvested offline from `@iconify-json/fluent-emoji-flat` (MIT)
 * and `@iconify-json/openmoji` (CC-BY-SA-4.0), harmonized into Klaus colored-lineart & 2.5D bevel layers
 * on a 3D perspective macro tabletop / windowsill / hearth stage.
 */
import {
  harmonizeSvgToKlausPaths,
  inferPropSemanticProfile,
  lookupOfflineLibrarySvg,
} from "../assets/public-asset-harvester.mjs";

const DEG = Math.PI / 180;
const KAPPA = 0.5522847498;
const r1 = (n) => Number(Number(n).toFixed(1));
const r2 = (n) => Number(Number(n).toFixed(2));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function ellipseD(cx, cy, rx, ry, rotDeg = 0) {
  const rad = rotDeg * DEG;
  const c = Math.cos(rad), s = Math.sin(rad);
  const ux = c * rx, uy = s * rx;
  const vx = -s * ry, vy = c * ry;
  const p0 = [cx + ux, cy + uy];
  const p1 = [cx + vx, cy + vy];
  const p2 = [cx - ux, cy - uy];
  const p3 = [cx - vx, cy - vy];
  return (
    `M ${r1(p0[0])},${r1(p0[1])} ` +
    `C ${r1(p0[0] + vx * KAPPA)},${r1(p0[1] + vy * KAPPA)} ${r1(p1[0] + ux * KAPPA)},${r1(p1[1] + uy * KAPPA)} ${r1(p1[0])},${r1(p1[1])} ` +
    `C ${r1(p1[0] - ux * KAPPA)},${r1(p1[1] - uy * KAPPA)} ${r1(p2[0] + vx * KAPPA)},${r1(p2[1] + vy * KAPPA)} ${r1(p2[0])},${r1(p2[1])} ` +
    `C ${r1(p2[0] - vx * KAPPA)},${r1(p2[1] - vy * KAPPA)} ${r1(p3[0] - ux * KAPPA)},${r1(p3[1] - uy * KAPPA)} ${r1(p3[0])},${r1(p3[1])} ` +
    `C ${r1(p3[0] + ux * KAPPA)},${r1(p3[1] + uy * KAPPA)} ${r1(p0[0] - vx * KAPPA)},${r1(p0[1] - vy * KAPPA)} ${r1(p0[0])},${r1(p0[1])} Z`
  );
}

function createMacroCam3D(W, H, pitchDeg = 16, yawDeg = -11, fov = 1180) {
  const cy = Math.cos(-yawDeg * DEG), sy = Math.sin(-yawDeg * DEG);
  const cp = Math.cos(-pitchDeg * DEG), sp = Math.sin(-pitchDeg * DEG);
  const ox = W * 0.5;
  const oy = H * 0.59;
  return {
    pt(x, y, z) {
      const x1 = x * cy + z * sy;
      const z1 = -x * sy + z * cy;
      const y2 = y * cp - z1 * sp;
      const z2 = y * sp + z1 * cp;
      const s = fov / Math.max(140, fov - z2);
      return [ox + x1 * s, oy - y2 * s, s];
    },
    polyD(pts3) {
      const p2 = pts3.map(([x, y, z]) => this.pt(x, y, z));
      let d = `M ${r1(p2[0][0])},${r1(p2[0][1])}`;
      for (let i = 1; i < p2.length; i++) d += ` L ${r1(p2[i][0])},${r1(p2[i][1])}`;
      return d + " Z";
    },
  };
}

export function buildMacroProp3DLayers({
  shotId,
  propId,
  subtitle = "",
  colorScript = null,
  W = 1280,
  H = 720,
}) {
  const hint = `${propId || ""} ${subtitle || ""} ${colorScript?.id || ""}`.toLowerCase();
  const cam = createMacroCam3D(W, H, 16, -11, 1180);
  const layers = [];
  let zCursor = 2.0;

  const pushShape = (suffix, d, fill, stroke = null, extra = {}) => {
    const z = extra.z ?? r2((zCursor += 0.10));
    layers.push({
      id: `${shotId}_p3d_${suffix}`,
      ...(extra.blend_mode ? { blend_mode: extra.blend_mode } : {}),
      ...(extra.filters ? { filters: extra.filters } : {}),
      vector_shape: {
        d,
        ...(fill ? { fill } : {}),
        ...(stroke ? { stroke: { color: stroke[0], width: stroke[1], ink: false } } : {}),
      },
      transform: {
        position: [0, 0],
        scale: [1, 1],
        rotation: 0,
        opacity: extra.opacity ?? 1,
        z,
      },
    });
  };

  const emitLibraryIcon = (tag, iconQuery, { pos, sizePx, anchor = "ground", rotateDeg = 0, flipX = false, colorTransform = null, opacity = 1, blend_mode = null }) => {
    const hit = lookupOfflineLibrarySvg(iconQuery);
    if (!hit) return false;
    const profile = inferPropSemanticProfile(iconQuery);
    const paths = harmonizeSvgToKlausPaths(hit.svg, {
      targetPxOverride: sizePx,
      anchor,
      defaultTint: profile.tint,
      role: "prop",
      translate: pos,
      rotateDeg,
      flipX,
      colorTransform,
    });
    paths.forEach((p, idx) => {
      pushShape(
        `${tag}_${idx}`,
        p.d,
        p.fill ? { kind: "solid", color: p.fill } : null,
        p.stroke ? [p.stroke.color, p.stroke.width] : null,
        {
          opacity,
          ...(blend_mode ? { blend_mode } : {}),
        }
      );
    });
    return paths.length > 0;
  };

  const pad = 220;
  const fullRectD = `M ${-pad},${-pad} L ${W + pad},${-pad} L ${W + pad},${H + pad} L ${-pad},${H + pad} Z`;

  // --------------------------------------------------------------------------
  // CLASS A: Silver Sewing Needle, Silk Spool & Three Blood Drops on Snowy Ebony Sill
  // --------------------------------------------------------------------------
  if (/blood|needle|embroidery|针|血/.test(hint)) {
    pushShape("bg", fullRectD, {
      kind: "linear_gradient",
      start: [W * 0.5, 0],
      end: [W * 0.5, H],
      color_start: [20, 34, 62, 255],
      color_end: [84, 116, 158, 255],
    });
    for (const [bx, by, br, op] of [[240, 210, 64, 0.20], [420, 165, 42, 0.16], [960, 190, 76, 0.18], [1080, 270, 48, 0.15]]) {
      pushShape(`bokeh_${bx}`, ellipseD(bx, by, br, br), { kind: "solid", color: [216, 236, 255, 180] }, null, {
        blend_mode: "screen",
        opacity: op,
        filters: [{ kind: "blur", radius: 8 }],
      });
    }
    pushShape("ebony_wall", cam.polyD([[-640, -420, 212], [640, -420, 212], [640, -78, 212], [-640, -78, 212]]), { kind: "solid", color: [16, 14, 24, 255] });
    pushShape("ebony_top", cam.polyD([[-560, 0, -210], [560, 0, -210], [560, 0, 220], [-560, 0, 220]]), { kind: "solid", color: [34, 28, 38, 255] }, [[16, 12, 20, 255], 2.4]);
    pushShape("ebony_front", cam.polyD([[-560, -85, 220], [560, -85, 220], [560, 0, 220], [-560, 0, 220]]), { kind: "solid", color: [20, 16, 24, 255] }, [[12, 10, 16, 255], 2.2]);

    const sc = cam.pt(35, 12, 10);
    pushShape("snow_ao", ellipseD(sc[0], sc[1] + 18, 295, 88, -3), { kind: "solid", color: [10, 14, 24, 130] });
    pushShape("snow_mound", ellipseD(sc[0], sc[1], 286, 84, -3), {
      kind: "linear_gradient",
      start: [sc[0] - 80, sc[1] - 70],
      end: [sc[0] + 60, sc[1] + 80],
      color_start: [248, 252, 255, 255],
      color_end: [188, 212, 238, 255],
    }, [[142, 168, 202, 220], 2.2]);

    const spoolPt = cam.pt(-220, 18, -10);
    emitLibraryIcon("spool", "fluent-emoji-flat:thread", {
      pos: [spoolPt[0], spoolPt[1]],
      sizePx: 148,
      anchor: "ground",
      rotateDeg: -8,
      colorTransform: (col, idx) => (idx === 1 ? [196, 32, 54, 255] : col),
    });

    const needlePt = cam.pt(-88, 42, 18);
    emitLibraryIcon("needle", "fluent-emoji-flat:sewing-needle", {
      pos: [needlePt[0], needlePt[1]],
      sizePx: 196,
      anchor: "center",
      rotateDeg: 18,
      colorTransform: (col, idx) => (idx === 1 ? [208, 34, 58, 255] : [224, 234, 248, 255]),
    });

    for (const [idx, dx, dz, sz, rot] of [[1, 34, 24, 72, -6], [2, 108, 52, 88, 4], [3, 182, 18, 66, -10]]) {
      const dp = cam.pt(dx, 14, dz);
      pushShape(`snow_dimple_${idx}`, ellipseD(dp[0], dp[1] - 4, sz * 0.48, sz * 0.18), { kind: "solid", color: [156, 182, 216, 175] });
      emitLibraryIcon(`blood_${idx}`, "fluent-emoji-flat:drop-of-blood", {
        pos: [dp[0], dp[1]],
        sizePx: sz,
        anchor: "ground",
        rotateDeg: rot,
      });
    }
    return layers;
  }

  // --------------------------------------------------------------------------
  // CLASS B: Two-Toned Poisoned Apple & Wicker Basket (`Fluent Emoji Flat`)
  // --------------------------------------------------------------------------
  if (/apple|fruit|berry|苹果|毒果/.test(hint)) {
    pushShape("bg", fullRectD, {
      kind: "linear_gradient",
      start: [W * 0.5, 0],
      end: [W * 0.5, H],
      color_start: [22, 42, 48, 255],
      color_end: [58, 88, 78, 255],
    });
    for (const [bx, by, br, col] of [[260, 195, 72, [255, 206, 112, 95]], [980, 180, 84, [132, 238, 168, 75]], [1090, 290, 52, [132, 238, 168, 65]]]) {
      pushShape(`bokeh_${bx}`, ellipseD(bx, by, br, br), { kind: "solid", color: col }, null, {
        blend_mode: "screen",
        filters: [{ kind: "blur", radius: 9 }],
      });
    }
    pushShape("oak_wall", cam.polyD([[-640, -420, 222], [640, -420, 222], [640, -82, 222], [-640, -82, 222]]), { kind: "solid", color: [36, 24, 18, 255] });
    pushShape("oak_top", cam.polyD([[-580, 0, -200], [580, 0, -200], [580, 0, 230], [-580, 0, 230]]), { kind: "solid", color: [112, 74, 46, 255] }, [[52, 32, 18, 255], 2.4]);
    pushShape("oak_front", cam.polyD([[-580, -90, 230], [580, -90, 230], [580, 0, 230], [-580, 0, 230]]), { kind: "solid", color: [72, 46, 28, 255] }, [[42, 24, 14, 255], 2.2]);

    const bskPt = cam.pt(-215, 8, -28);
    emitLibraryIcon("basket", "fluent-emoji-flat:basket", {
      pos: [bskPt[0], bskPt[1]],
      sizePx: 190,
      anchor: "ground",
      rotateDeg: -6,
    });

    const grnPt = cam.pt(-96, 12, -8);
    emitLibraryIcon("apple_safe", "fluent-emoji-flat:green-apple", {
      pos: [grnPt[0], grnPt[1]],
      sizePx: 136,
      anchor: "ground",
      rotateDeg: -10,
    });

    const redPt = cam.pt(76, 14, 34);
    emitLibraryIcon("apple_poison", "fluent-emoji-flat:red-apple", {
      pos: [redPt[0], redPt[1]],
      sizePx: 232,
      anchor: "ground",
      rotateDeg: 5,
    });
    return layers;
  }

  // --------------------------------------------------------------------------
  // CLASS C: Silk Corset Ribbon, 12-Tooth Carved Comb & Alchemy Flask (`Fluent Emoji Flat`)
  // --------------------------------------------------------------------------
  if (/comb|ribbon|lace|corset|venom|梳|彩带|丝带/.test(hint)) {
    pushShape("bg", fullRectD, {
      kind: "linear_gradient",
      start: [W * 0.5, 0],
      end: [W * 0.5, H],
      color_start: [12, 18, 24, 255],
      color_end: [28, 56, 44, 255],
    });
    for (const [bx, by, br] of [[280, 185, 68], [640, 150, 92], [1010, 215, 64]]) {
      pushShape(`bokeh_${bx}`, ellipseD(bx, by, br, br), { kind: "solid", color: [96, 242, 142, 72] }, null, {
        blend_mode: "screen",
        filters: [{ kind: "blur", radius: 10 }],
      });
    }
    pushShape("slate_top", cam.polyD([[-580, 0, -210], [580, 0, -210], [580, 0, 230], [-580, 0, 230]]), { kind: "solid", color: [42, 46, 56, 255] }, [[20, 22, 28, 255], 2.4]);
    pushShape("slate_front", cam.polyD([[-580, -85, 230], [580, -85, 230], [580, 0, 230], [-580, 0, 230]]), { kind: "solid", color: [26, 28, 36, 255] }, [[14, 16, 22, 255], 2.2]);

    const flaskPt = cam.pt(-238, 10, -22);
    emitLibraryIcon("alembic", "fluent-emoji-flat:alembic", {
      pos: [flaskPt[0], flaskPt[1]],
      sizePx: 185,
      anchor: "ground",
    });

    const ribPt = cam.pt(-42, 16, 22);
    emitLibraryIcon("ribbon", "fluent-emoji-flat:ribbon", {
      pos: [ribPt[0], ribPt[1]],
      sizePx: 205,
      anchor: "ground",
      rotateDeg: -12,
    });

    const combPt = cam.pt(175, 22, 26);
    emitLibraryIcon("comb", "fluent-emoji-flat:hair-pick", {
      pos: [combPt[0], combPt[1]],
      sizePx: 215,
      anchor: "ground",
      rotateDeg: 58,
      colorTransform: () => [226, 214, 186, 255],
    });

    for (const [idx, vx, vz, sz] of [[1, 142, 68, 42], [2, 196, 82, 50]]) {
      const vp = cam.pt(vx, 10, vz);
      emitLibraryIcon(`venom_${idx}`, "fluent-emoji-flat:droplet", {
        pos: [vp[0], vp[1]],
        sizePx: sz,
        anchor: "ground",
        colorTransform: () => [86, 236, 128, 245],
      });
    }
    return layers;
  }

  // --------------------------------------------------------------------------
  // CLASS D: Pair of Red-Hot Incandescent Iron Shoes & Roaring Forge Flames (`Fluent Emoji Flat`)
  // --------------------------------------------------------------------------
  if (/shoe|slipper|iron|ember|铁鞋|烧红/.test(hint)) {
    pushShape("bg", fullRectD, {
      kind: "linear_gradient",
      start: [W * 0.5, 0],
      end: [W * 0.5, H],
      color_start: [26, 12, 16, 255],
      color_end: [86, 28, 18, 255],
    });
    pushShape("stone_top", cam.polyD([[-580, 0, -210], [580, 0, -210], [580, 0, 230], [-580, 0, 230]]), { kind: "solid", color: [44, 38, 42, 255] }, [[20, 16, 18, 255], 2.4]);
    pushShape("stone_front", cam.polyD([[-580, -85, 230], [580, -85, 230], [580, 0, 230], [-580, 0, 230]]), { kind: "solid", color: [26, 22, 26, 255] }, [[14, 12, 16, 255], 2.2]);

    const fc = cam.pt(0, 4, 25);
    pushShape("ember_pool", ellipseD(fc[0], fc[1], 320, 96), {
      kind: "radial_gradient",
      center: [fc[0], fc[1]],
      radius: 320,
      color_inner: [255, 118, 28, 155],
      color_outer: [255, 68, 18, 0],
    }, null, { blend_mode: "screen" });

    // Background Forge Flames behind the Iron Shoes
    for (const [idx, fx, fz, fsz] of [[1, -175, -24, 168], [2, 10, -35, 204], [3, 185, -18, 162]]) {
      const fp = cam.pt(fx, 10, fz);
      emitLibraryIcon(`flame_${idx}`, "fluent-emoji-flat:fire", {
        pos: [fp[0], fp[1]],
        sizePx: fsz,
        anchor: "ground",
        opacity: 0.88,
      });
    }

    // Thermally graded incandescent molten-iron color remapper for the sculpted left & right shoes!
    const moltenIronPalette = (col, idx) => {
      if (idx === 0) return [246, 86, 24, 255]; // Incandescent cherry-orange forged upper
      if (idx === 1) return [168, 34, 18, 255]; // Forged dark iron heel block
      return [255, 198, 72, 255];               // White-hot glowing inner sole / edge!
    };

    const leftShoePt = cam.pt(-148, 16, 18);
    emitLibraryIcon("iron_shoe_L", "fluent-emoji-flat:high-heeled-shoe", {
      pos: [leftShoePt[0], leftShoePt[1]],
      sizePx: 196,
      anchor: "ground",
      rotateDeg: -2,
      flipX: false,
      colorTransform: moltenIronPalette,
    });

    const rightShoePt = cam.pt(124, 12, 46);
    emitLibraryIcon("iron_shoe_R", "fluent-emoji-flat:high-heeled-shoe", {
      pos: [rightShoePt[0], rightShoePt[1]],
      sizePx: 212,
      anchor: "ground",
      rotateDeg: 4,
      flipX: false,
      colorTransform: moltenIronPalette,
    });

    for (const [ex, ey, er] of [[420, 235, 7], [580, 175, 5], [740, 210, 8], [860, 165, 6]]) {
      pushShape(`spark_${ex}`, ellipseD(ex, ey, er, er), { kind: "solid", color: [255, 218, 108, 225] }, null, { blend_mode: "screen" });
    }
    return layers;
  }

  // --------------------------------------------------------------------------
  // UNIVERSAL ANY-STORY LIBRARY RESOLVER: Resolves arbitrary `propId` / `subtitle` via 7,760 Open Vector Icons!
  // --------------------------------------------------------------------------
  pushShape("bg", fullRectD, {
    kind: "linear_gradient",
    start: [W * 0.5, 0],
    end: [W * 0.5, H],
    color_start: [20, 24, 46, 255],
    color_end: [54, 48, 82, 255],
  });
  pushShape("plinth_top", cam.polyD([[-460, 0, -180], [460, 0, -180], [460, 0, 200], [-460, 0, 200]]), { kind: "solid", color: [88, 34, 52, 255] }, [[44, 16, 28, 255], 2.4]);
  pushShape("plinth_front", cam.polyD([[-460, -82, 200], [460, -82, 200], [460, 0, 200], [-460, 0, 200]]), { kind: "solid", color: [56, 20, 34, 255] }, [[32, 10, 20, 255], 2.2]);

  const rc = cam.pt(0, 16, 22);
  const resolved =
    emitLibraryIcon("hero_prop", propId || subtitle, { pos: [rc[0], rc[1]], sizePx: 236, anchor: "ground" }) ||
    emitLibraryIcon("hero_prop_fb", "fluent-emoji-flat:gem-stone", { pos: [rc[0], rc[1]], sizePx: 220, anchor: "ground" });
  void resolved;
  return layers;
}
