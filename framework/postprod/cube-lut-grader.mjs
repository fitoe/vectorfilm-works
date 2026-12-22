/**
 * VF-Framework v9 — Standard `.cube` 3D Film LUT Generator & FFmpeg `lut3d` Color Grader
 * (`framework/postprod/cube-lut-grader.mjs`)
 *
 * Generates standard Adobe/DaVinci Resolve `.cube` 3D LUT files (`LUT_3D_SIZE 17`) computed in
 * perceptually uniform Oklab space via `culori`, and applies them to rendered MP4s via FFmpeg `lut3d`.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { converter } from "culori";

const toOklab = converter("oklab");
const toRgb = converter("rgb");
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export const FILM_LUT_PRESETS = Object.freeze({
  kodak_2383_warm: {
    title: "VF Kodak 2383 Warm Storybook Print",
    contrast: 1.08,
    sat: 1.06,
    shadowTint: { a: -0.012, b: -0.022 }, // cool teal shadows
    highlightTint: { a: 0.012, b: 0.028 }, // warm amber highlights
  },
  nordic_winter_frost: {
    title: "VF Nordic Winter Frost",
    contrast: 1.06,
    sat: 0.94,
    shadowTint: { a: -0.014, b: -0.032 },
    highlightTint: { a: 0.004, b: 0.010 },
  },
  teal_orange_epic: {
    title: "VF Cinematic Teal & Amber",
    contrast: 1.12,
    sat: 1.10,
    shadowTint: { a: -0.022, b: -0.028 },
    highlightTint: { a: 0.018, b: 0.034 },
  },
  storybook_gouache: {
    title: "VF Klaus Gouache Storybook",
    contrast: 1.04,
    sat: 1.04,
    shadowTint: { a: 0.006, b: -0.014 },
    highlightTint: { a: 0.010, b: 0.024 },
  },
  noir_gothic: {
    title: "VF Gothic Shadow Contrast",
    contrast: 1.18,
    sat: 0.80,
    shadowTint: { a: -0.008, b: -0.018 },
    highlightTint: { a: 0.006, b: 0.012 },
  },
});

/**
 * Generates an Adobe/Resolve-compatible `.cube` 3D LUT string (`LUT_3D_SIZE size`) in Oklab space.
 */
export function generateCubeLutContent(presetKey = "storybook_gouache", { size = 17 } = {}) {
  const preset = FILM_LUT_PRESETS[presetKey] || FILM_LUT_PRESETS.storybook_gouache;
  const n = Math.max(5, Math.min(33, Math.round(size)));
  const lines = [
    `TITLE "${preset.title}"`,
    `DOMAIN_MIN 0.0 0.0 0.0`,
    `DOMAIN_MAX 1.0 1.0 1.0`,
    `LUT_3D_SIZE ${n}`,
  ];

  // Standard `.cube` order: Red varies fastest, then Green, then Blue
  for (let bi = 0; bi < n; bi++) {
    const b = bi / (n - 1);
    for (let gi = 0; gi < n; gi++) {
      const g = gi / (n - 1);
      for (let ri = 0; ri < n; ri++) {
        const r = ri / (n - 1);
        const lab = toOklab({ mode: "rgb", r, g, b });
        // S-curve contrast around mid-grey L = 0.52
        const lRaw = lab.l ?? 0;
        const lNew = clamp01(0.52 + (lRaw - 0.52) * preset.contrast);
        const hiW = Math.pow(lNew, 1.4);
        const shW = Math.pow(1 - lNew, 1.5);
        const aNew = (lab.a ?? 0) * preset.sat + preset.shadowTint.a * shW + preset.highlightTint.a * hiW;
        const bNew = (lab.b ?? 0) * preset.sat + preset.shadowTint.b * shW + preset.highlightTint.b * hiW;
        const outRgb = toRgb({ mode: "oklab", l: lNew, a: aNew, b: bNew });
        lines.push(
          `${clamp01(outRgb.r ?? r).toFixed(6)} ${clamp01(outRgb.g ?? g).toFixed(6)} ${clamp01(outRgb.b ?? b).toFixed(6)}`
        );
      }
    }
  }
  return lines.join("\n") + "\n";
}

export function writeCubeLutFile(outCubePath, presetKey = "storybook_gouache", opts = {}) {
  fs.mkdirSync(path.dirname(outCubePath), { recursive: true });
  const content = generateCubeLutContent(presetKey, opts);
  fs.writeFileSync(outCubePath, content, "utf8");
  return { outCubePath, presetKey, bytes: Buffer.byteLength(content, "utf8") };
}

/**
 * Applies a `.cube` 3D LUT onto a rendered MP4 using FFmpeg's native `lut3d` filter.
 */
export function applyCubeLutToVideo(inMp4Path, outMp4Path, cubePath) {
  fs.mkdirSync(path.dirname(outMp4Path), { recursive: true });
  const escapedCube = path.resolve(cubePath).replace(/\\/g, "/").replace(/:/g, "\\:");
  execFileSync("ffmpeg", [
    "-y", "-v", "error",
    "-i", inMp4Path,
    "-vf", `lut3d=file='${escapedCube}':interp=tetrahedral`,
    "-c:a", "copy",
    outMp4Path,
  ]);
  return outMp4Path;
}
