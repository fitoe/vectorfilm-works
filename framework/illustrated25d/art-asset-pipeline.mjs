/**
 * VF-Framework v6 — Universal 2.5D Illustrated Art & Matting Pipeline
 * (`framework/illustrated25d/art-asset-pipeline.mjs`)
 *
 * Content-agnostic industrial pipeline that bridges commercial storybook / illustrated art
 * (from local art plates, pose sheets, or pluggable AI image providers) into clean,
 * chroma-matted, face-anchored RGBA PNG plates ready for native `VTracer` pure-vector compilation.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import { z } from "zod";

export const StylePresetSchema = z.enum([
  "storybook",
  "ghibli",
  "xianxia",
  "scifi",
  "kurzgesagt",
]);

export const CharacterPoseSliceSchema = z.object({
  pose: z.enum(["idle", "gesture", "hold_light", "kneel", "seated", "lying_supine", "walk_a", "walk_b"]),
  source: z.string(),
  /** Optional normalized crop `[x0, y0, x1, y1]` in `[0..1]` for multi-figure sprite sheets */
  cropNorm: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  /** Optional horizontal flip so canonical base sprite faces right (`+X`) */
  flipHorizontal: z.boolean().optional(),
  /** Optional rotation in degrees (e.g. `-90` to convert an upright calm pose into a horizontal `lying_supine` pose) */
  rotateDeg: z.number().optional(),
  /** Optional automatic eyelid closure before rotation for peaceful sleeping `lying_supine` synthesis */
  autoCloseEyesBeforeRotate: z.boolean().optional(),
});

export const IllustratedActorAssetSchema = z.object({
  actorId: z.string(),
  form: z.string().default("default"),
  targetHeight: z.number().min(80).max(560).default(245),
  poses: z.array(CharacterPoseSliceSchema).min(1),
  /** Optional explicit normalized face anchor `[fx, fy]` within tight character bbox `[0..1]` */
  faceAnchorNorm: z.tuple([z.number(), z.number()]).optional(),
  /** Optional hue/brightness shift `{ saturation, brightness, hue }` for ensemble variants (e.g. 7 dwarfs) */
  modulate: z
    .object({
      brightness: z.number().optional(),
      saturation: z.number().optional(),
      hue: z.number().optional(),
    })
    .optional(),
});

export const IllustratedStageAssetSchema = z.object({
  stageId: z.string(),
  aliases: z.array(z.string()).default([]),
  source: z.string(),
  colors: z.number().int().min(8).max(64).default(42),
  maxDim: z.number().int().min(180).max(720).default(520),
});

export const IllustratedPropAssetSchema = z.object({
  propId: z.string(),
  aliases: z.array(z.string()).default([]),
  source: z.string(),
  fullBleed: z.boolean().default(true),
  colors: z.number().int().min(8).max(64).default(40),
  maxDim: z.number().int().min(180).max(720).default(500),
});

export const IllustratedSetpieceAssetSchema = z.object({
  setpieceId: z.string(),
  aliases: z.array(z.string()).default([]),
  source: z.string(),
  cropNorm: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  targetHeight: z.number().min(60).max(480).default(185),
  translucentFrontGlass: z.boolean().default(false),
});

export const IllustratedArtManifestSchema = z.object({
  version: z.literal("vectorfilm.art_manifest/v1").default("vectorfilm.art_manifest/v1"),
  stylePreset: StylePresetSchema.default("storybook"),
  stages: z.array(IllustratedStageAssetSchema).default([]),
  props: z.array(IllustratedPropAssetSchema).default([]),
  setpieces: z.array(IllustratedSetpieceAssetSchema).default([]),
  actors: z.array(IllustratedActorAssetSchema).default([]),
});

export const STYLE_BIBLE_PROMPTS = Object.freeze({
  storybook:
    "2D animated feature film art in the cohesive style of Cartoon Saloon (Song of the Sea) and Klaus, crisp flat-shaded European storybook vector color blocks, warm painterly lighting, stylized dark colored-lineart contours, zero text, zero watermarks.",
  ghibli:
    "Hand-painted 2D cel-animated film art with clean anime ink lineart, lush gouache background color blocks, soft natural lighting, zero text, zero watermarks.",
  xianxia:
    "2D Chinese donghua ink-and-color vector illustration, flowing silk lineart, atmospheric mineral-pigment color blocks, zero text, zero watermarks.",
  scifi:
    "Crisp 2D graphic sci-fi animation concept art, geometric vector color blocks, high-contrast rim lighting, clean dark linework, zero text, zero watermarks.",
  kurzgesagt:
    "Flat geometric motion-graphics vector illustration in Kurzgesagt style, rounded geometric shapes, vibrant gradients, zero outlines, zero text.",
});

/**
 * Generates deterministic style-consistent prompts for any arbitrary user story (`story.cast`, `story.scenes`)
 * so external image providers (Gemini Imagen / OpenAI `gpt-image-1` / ComfyUI) or studio artists
 * can materialize an `IllustratedArtManifest` for any new story without touching engine code.
 */
export function buildStoryArtPromptPlan(story, stylePreset = "storybook") {
  const styleBible = STYLE_BIBLE_PROMPTS[stylePreset] || STYLE_BIBLE_PROMPTS.storybook;
  const stages = [];
  const seenLocs = new Set();
  for (const sc of story.scenes || []) {
    const loc = sc.location || sc.stage || sc.id;
    if (seenLocs.has(loc)) continue;
    seenLocs.add(loc);
    stages.push({
      stageId: loc,
      aspectRatio: "16:9",
      prompt: `${styleBible} Empty 16:9 animated film background stage for location '${loc}' (${sc.title || loc}, mood: ${sc.mood || "cinematic"}). Strictly no characters, no people, no text.`,
    });
  }
  const actors = (story.cast || []).map((c) => ({
    actorId: c.id,
    chromaScreen: "#00FF00",
    aspectRatio: "16:9",
    prompt: `${styleBible} Full-body 2-pose character sheet (standing idle on left, expressive conversation gesture on right) for '${c.name || c.id}' (${c.role || "character"}), isolated on flat solid #00FF00 chroma background with wide separation and zero floor shadow.`,
  }));
  return { stylePreset, styleBible, stages, actors };
}

/**
 * Optional external AI image generation adapter (OpenAI Images / Google Gemini Imagen REST API).
 * Automatically used when a manifest asset is missing on disk and `OPENAI_API_KEY` or `GEMINI_API_KEY` is set.
 */
export async function generateMissingImageViaProvider({ prompt, outPath, aspectRatio = "16:9" }) {
  if (fs.existsSync(outPath)) return outPath;
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (geminiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(geminiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instances: [{ prompt }],
        parameters: { sampleCount: 1, aspectRatio },
      }),
    });
    if (res.ok) {
      const json = await res.json();
      const b64 = json?.predictions?.[0]?.bytesBase64Encoded;
      if (b64) {
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        await sharp(Buffer.from(b64, "base64")).png().toFile(outPath);
        return outPath;
      }
    }
  }

  if (openaiKey) {
    const size = aspectRatio === "9:16" ? "1024x1536" : "1536x1024";
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-image-1",
        prompt,
        size,
      }),
    });
    if (res.ok) {
      const json = await res.json();
      const b64 = json?.data?.[0]?.b64_json;
      if (b64) {
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        await sharp(Buffer.from(b64, "base64")).png().toFile(outPath);
        return outPath;
      }
    }
  }
  return null;
}

/**
 * High-precision `sharp` Chroma-Screen (`#00FF00` Green & `#FF00FF` Magenta) + 4-Border Flood-Fill Matting,
 * Spill Suppression, Tight Alpha Cropping, and Automatic Face/Eye/Mouth Anchor Detection!
 */
export async function prepareChromaSpritePng({
  sourcePath,
  outPngPath,
  cropNorm = null,
  flipHorizontal = false,
  rotateDeg = 0,
  autoCloseEyesBeforeRotate = false,
  modulate = null,
  isSupine = false,
}) {
  let img = sharp(sourcePath).ensureAlpha();
  const meta = await img.metadata();
  const fullW = meta.width || 1280;
  const fullH = meta.height || 720;

  if (cropNorm) {
    const left = Math.max(0, Math.min(fullW - 2, Math.round(cropNorm[0] * fullW)));
    const top = Math.max(0, Math.min(fullH - 2, Math.round(cropNorm[1] * fullH)));
    const right = Math.max(left + 2, Math.min(fullW, Math.round(cropNorm[2] * fullW)));
    const bottom = Math.max(top + 2, Math.min(fullH, Math.round(cropNorm[3] * fullH)));
    img = img.extract({ left, top, width: right - left, height: bottom - top });
  }
  if (flipHorizontal) {
    img = img.flop();
  }

  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  const rgba = Buffer.from(data);

  // Sample 4 corners to identify background color & chroma mode
  const cornerCoords = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
  ];
  let bg = [0, 255, 0, 255];
  for (const [cx, cy] of cornerCoords) {
    const off = (cy * w + cx) * 4;
    if (rgba[off + 3] >= 128) {
      bg = [rgba[off], rgba[off + 1], rgba[off + 2], rgba[off + 3]];
      break;
    }
  }
  const isGreenChroma = bg[1] - Math.max(bg[0], bg[2]) >= 45;
  const isMagentaChroma = Math.min(bg[0], bg[2]) - bg[1] >= 45;
  const isDarkKey = !isGreenChroma && !isMagentaChroma && bg[0] <= 36 && bg[1] <= 56 && bg[2] <= 66;
  const tol = isGreenChroma || isMagentaChroma ? 54 : isDarkKey ? 44 : 34;

  const matchesBorderBg = (off) => {
    if (rgba[off + 3] < 128) return false;
    return (
      Math.abs(rgba[off] - bg[0]) <= tol &&
      Math.abs(rgba[off + 1] - bg[1]) <= tol &&
      Math.abs(rgba[off + 2] - bg[2]) <= tol
    );
  };

  // Pass 1: 4-border BFS flood fill
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let qHead = 0;
  let qTail = 0;
  const pushIfBg = (x, y) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    const off = idx * 4;
    if (matchesBorderBg(off)) {
      visited[idx] = 1;
      queue[qTail++] = idx;
    }
  };
  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }
  while (qHead < qTail) {
    const idx = queue[qHead++];
    rgba[idx * 4 + 3] = 0;
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) pushIfBg(x - 1, y);
    if (x + 1 < w) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y + 1 < h) pushIfBg(x, y + 1);
  }

  // Pass 2: Chroma interior holes + JPEG edge spill neutralization
  if (isGreenChroma) {
    for (let i = 0; i < w * h; i++) {
      const off = i * 4;
      if (rgba[off + 3] < 128) continue;
      const r = rgba[off];
      const g = rgba[off + 1];
      const b = rgba[off + 2];
      const rbMax = Math.max(r, b);
      if (g >= 85 && g - rbMax >= 34) {
        rgba[off + 3] = 0;
      } else if (g - rbMax > 8) {
        rgba[off + 1] = rbMax;
      }
    }
  } else if (isMagentaChroma) {
    for (let i = 0; i < w * h; i++) {
      const off = i * 4;
      if (rgba[off + 3] < 128) continue;
      const r = rgba[off];
      const g = rgba[off + 1];
      const b = rgba[off + 2];
      const rbMin = Math.min(r, b);
      if (rbMin >= 85 && rbMin - g >= 36 && Math.abs(r - b) <= 68) {
        rgba[off + 3] = 0;
      } else if (rbMin - g > 12 && Math.abs(r - b) <= 46) {
        const clamped = Math.round((g + rbMin) * 0.5);
        rgba[off] = Math.min(r, clamped);
        rgba[off + 2] = Math.min(b, clamped);
      }
    }
  }

  // Pass 3: 1px isolated chroma-fringe cleanup & tight opaque bounding box
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const off = (y * w + x) * 4;
      if (rgba[off + 3] < 128) {
        rgba[off] = 0;
        rgba[off + 1] = 0;
        rgba[off + 2] = 0;
        rgba[off + 3] = 0;
        continue;
      }
      // Strip single-pixel orphan noise specks
      let opaqueNbrs = 0;
      if (x > 0 && rgba[off - 4 + 3] >= 128) opaqueNbrs++;
      if (x + 1 < w && rgba[off + 4 + 3] >= 128) opaqueNbrs++;
      if (y > 0 && rgba[off - w * 4 + 3] >= 128) opaqueNbrs++;
      if (y + 1 < h && rgba[off + w * 4 + 3] >= 128) opaqueNbrs++;
      if (opaqueNbrs <= 1) {
        rgba[off + 3] = 0;
        continue;
      }
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX <= minX || maxY <= minY) {
    throw new Error(`Chroma matting produced empty sprite for '${sourcePath}'`);
  }

  const pad = 6;
  const cX0 = Math.max(0, minX - pad);
  const cY0 = Math.max(0, minY - pad);
  const cX1 = Math.min(w, maxX + 1 + pad);
  const cY1 = Math.min(h, maxY + 1 + pad);
  const cropW = cX1 - cX0;
  const cropH = cY1 - cY0;

  // Detect warm skin-tone centroid inside the upper head zone (or left/right head zone for supine)
  const tightW = maxX - minX + 1;
  const tightH = maxY - minY + 1;
  let skinSumX = 0, skinSumY = 0, skinR = 0, skinG = 0, skinB = 0, skinCount = 0;

  for (let y = minY; y <= maxY; y++) {
    const ny = (y - minY) / Math.max(1, tightH);
    for (let x = minX; x <= maxX; x++) {
      const nx = (x - minX) / Math.max(1, tightW);
      if (!isSupine) {
        // Upright character head resides in top 3..30% of full body height
        if (ny < 0.03 || ny > 0.30 || nx < 0.15 || nx > 0.85) continue;
      } else {
        // Supine character head resides on left 4..34% of horizontal body
        if (nx < 0.04 || nx > 0.34 || ny < 0.08 || ny > 0.78) continue;
      }
      const off = (y * w + x) * 4;
      if (rgba[off + 3] < 200) continue;
      const r = rgba[off], g = rgba[off + 1], b = rgba[off + 2];
      // Warm human skin-tone detector (ivory, fair, warm tan, weathered)
      const isSkin =
        r >= 145 &&
        g >= 105 &&
        b >= 80 &&
        r > g + 8 &&
        g >= b - 6 &&
        r - b >= 22 &&
        r - b <= 115;
      if (isSkin) {
        skinSumX += nx;
        skinSumY += ny;
        skinR += r;
        skinG += g;
        skinB += b;
        skinCount++;
      }
    }
  }

  const faceNormX = skinCount >= 20 ? skinSumX / skinCount : isSupine ? 0.18 : 0.52;
  const faceNormY = skinCount >= 20 ? skinSumY / skinCount : isSupine ? 0.38 : 0.145;
  const avgSkin =
    skinCount >= 20
      ? [Math.round(skinR / skinCount), Math.round(skinG / skinCount), Math.round(skinB / skinCount), 255]
      : [236, 198, 174, 255];

  let outSharp = sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).extract({
    left: cX0,
    top: cY0,
    width: cropW,
    height: cropH,
  });

  // Optional peaceful sleeping eyelid closure before rotating upright character to horizontal `lying_supine`
  if (autoCloseEyesBeforeRotate) {
    const croppedBuf = await outSharp.raw().toBuffer();
    const cw = cropW;
    const ch = cropH;
    const [sr, sg, sb] = avgSkin;
    // Detect dark pupil/eye pixels inside upper face region and gently blend skin-tone closed eyelids + lower lash
    const eyeTop = Math.max(2, Math.round(ch * 0.065));
    const eyeBot = Math.min(ch - 2, Math.round(ch * 0.145));
    const eyeLeft = Math.max(2, Math.round(cw * 0.28));
    const eyeRight = Math.min(cw - 2, Math.round(cw * 0.76));
    for (let y = eyeTop; y <= eyeBot; y++) {
      for (let x = eyeLeft; x <= eyeRight; x++) {
        const off = (y * cw + x) * 4;
        if (croppedBuf[off + 3] < 200) continue;
        const r = croppedBuf[off], g = croppedBuf[off + 1], b = croppedBuf[off + 2];
        // White sclera or dark iris surrounded by face skin (exclude dark hair top/sides by requiring warm skin nearby below)
        const belowY = Math.min(ch - 1, y + Math.max(4, Math.round(ch * 0.022)));
        const bOff = (belowY * cw + x) * 4;
        const br = croppedBuf[bOff], bgG = croppedBuf[bOff + 1], bb = croppedBuf[bOff + 2];
        const hasSkinBelow = br >= 150 && bgG >= 105 && br - bb >= 20;
        if (!hasSkinBelow) continue;
        const isEyeScleraOrIris = (r > 215 && g > 210 && b > 205) || (r < 110 && g < 90 && b < 90);
        if (isEyeScleraOrIris) {
          croppedBuf[off] = Math.max(0, sr - 8);
          croppedBuf[off + 1] = Math.max(0, sg - 10);
          croppedBuf[off + 2] = Math.max(0, sb - 8);
        }
      }
    }
    outSharp = sharp(croppedBuf, { raw: { width: cw, height: ch, channels: 4 } });
  }

  if (rotateDeg && Math.abs(rotateDeg) > 0.1) {
    outSharp = outSharp.rotate(rotateDeg, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
  }
  if (modulate && (modulate.hue || modulate.saturation || modulate.brightness)) {
    // Skin- & beard-preserving garment re-tinting: shifts ONLY colorful clothing pixels,
    // leaving warm human faces/hands, white beards, and dark outlines 100% natural!
    const { data: modData, info: modInfo } = await outSharp.raw().toBuffer({ resolveWithObject: true });
    const hueShiftRad = ((Number(modulate.hue || 0) * Math.PI) / 180);
    const cosA = Math.cos(hueShiftRad);
    const sinA = Math.sin(hueShiftRad);
    const satMul = Number(modulate.saturation ?? 1.0);
    const briMul = Number(modulate.brightness ?? 1.0);
    for (let i = 0; i < modData.length; i += 4) {
      if (modData[i + 3] < 128) continue;
      const r = modData[i], g = modData[i + 1], b = modData[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const chroma = maxC - minC;
      // Preserve warm human skin & russet/orange-red/blonde hair/beards + neutral white/gray/black
      const isHumanSkinOrWarmHair =
        r >= 110 && g >= 48 && b >= 18 && r > g + 6 && g >= b - 4 && r - b >= 18 && r - b <= 195;
      if (isHumanSkinOrWarmHair || chroma < 26 || maxC < 52) continue;
      // YIQ / opponent-color hue rotation on colorful garment pixels only
      const yLuma = 0.299 * r + 0.587 * g + 0.114 * b;
      const iCh = (0.596 * r - 0.274 * g - 0.322 * b) * satMul;
      const qCh = (0.211 * r - 0.523 * g + 0.312 * b) * satMul;
      const iRot = iCh * cosA - qCh * sinA;
      const qRot = iCh * sinA + qCh * cosA;
      const nr = (yLuma + 0.956 * iRot + 0.621 * qRot) * briMul;
      const ng = (yLuma - 0.272 * iRot - 0.647 * qRot) * briMul;
      const nb = (yLuma - 1.106 * iRot + 1.703 * qRot) * briMul;
      modData[i] = Math.max(0, Math.min(255, Math.round(nr)));
      modData[i + 1] = Math.max(0, Math.min(255, Math.round(ng)));
      modData[i + 2] = Math.max(0, Math.min(255, Math.round(nb)));
    }
    outSharp = sharp(modData, {
      raw: { width: modInfo.width, height: modInfo.height, channels: 4 },
    });
  }
  fs.mkdirSync(path.dirname(outPngPath), { recursive: true });
  await outSharp.png().toFile(outPngPath);

  const finalMeta = await sharp(outPngPath).metadata();
  const finalW = finalMeta.width || tightW;
  const finalH = finalMeta.height || tightH;

  return {
    outPngPath,
    tightWidth: finalW,
    tightHeight: finalH,
    aspectRatio: Number((finalW / Math.max(1, finalH)).toFixed(4)),
    faceNorm: isSupine && rotateDeg ? [0.13, 0.42] : [Number(faceNormX.toFixed(4)), Number(faceNormY.toFixed(4))],
    eyeNorm: isSupine
      ? [0.12, 0.36]
      : [Number(faceNormX.toFixed(4)), Number(Math.max(0.05, faceNormY - 0.022).toFixed(4))],
    mouthNorm: isSupine
      ? [0.15, 0.44]
      : [Number(faceNormX.toFixed(4)), Number(Math.min(0.34, faceNormY + 0.034).toFixed(4))],
    skinColor: avgSkin,
  };
}

/**
 * Converts any `.jpg` / `.webp` / `.png` background or macro prop illustration into a normalized
 * `1280x720` (or custom canvas) RGBA PNG plate for `VTracer`.
 */
export async function prepareFullBleedPlatePng({ sourcePath, outPngPath, width = 1280, height = 720 }) {
  fs.mkdirSync(path.dirname(outPngPath), { recursive: true });
  await sharp(sourcePath)
    .resize(width, height, { fit: "cover", position: "centre" })
    .ensureAlpha()
    .png()
    .toFile(outPngPath);
  return outPngPath;
}

export function hashFileAndSpec(filePath, specObj) {
  const h = crypto.createHash("sha256");
  if (fs.existsSync(filePath)) {
    const st = fs.statSync(filePath);
    h.update(`${filePath}:${st.size}:${Math.floor(st.mtimeMs)}`);
  } else {
    h.update(String(filePath));
  }
  h.update(JSON.stringify(specObj));
  return h.digest("hex").slice(0, 16);
}
