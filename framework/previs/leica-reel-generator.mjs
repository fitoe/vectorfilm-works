/**
 * FilmOS Built-in Previs Engine: Zero-Dependency Leica Reel & Storyboard Contact Sheet Generator
 * (`framework/previs/leica-reel-generator.mjs`)
 *
 * Allows the decoupled Film Industry Framework to run a 100% self-contained closed loop
 * (`Screenplay -> Directing -> Camera/Blocking -> Lip-Sync & Audio -> Playable Leica Reel MP4`)
 * WITHOUT depending on any external 2D or 3D visual rendering engine!
 *
 * Renders Hollywood-standard Previs wireframe storyboard frames (perspective floor grid, actor
 * blocking silhouettes, facing vectors, live viseme mouth meters, camera move arrows, 2.39:1
 * safe-zone reticle, timecode slate & subtitles) via `sharp` + `ffmpeg`.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import sharp from "sharp";
import { CanonicalFilmIRSchema } from "../contracts/canonical-film-ir.mjs";
import { projectSemanticActorBounds } from "../compiler/semantic-camera-solver.mjs";
import { buildEbuR128LoudnormFilter } from "../audio/audio-mastering.mjs";

const MOOD_PALETTES = Object.freeze({
  joy:     { bgTop: "#1f2e46", bgBot: "#3b4d5e", grid: "#6ca6cd", accent: "#ffd166", fig: "#8ecae6" },
  warm:    { bgTop: "#2b2333", bgBot: "#4a3748", grid: "#b5838d", accent: "#ffb703", fig: "#f4a261" },
  ominous: { bgTop: "#111622", bgBot: "#24192c", grid: "#6c4675", accent: "#ef476f", fig: "#9d8189" },
  fury:    { bgTop: "#1f0f18", bgBot: "#3b1522", grid: "#9e2a2b", accent: "#ff4d6d", fig: "#e07a5f" },
  sorrow:  { bgTop: "#141e2b", bgBot: "#233345", grid: "#4f6d8a", accent: "#90e0ef", fig: "#8da9c4" },
  wonder:  { bgTop: "#181b38", bgBot: "#2d325a", grid: "#7b68ee", accent: "#72efdd", fig: "#b8c0ff" },
  neutral: { bgTop: "#18202c", bgBot: "#283446", grid: "#526785", accent: "#64dfdf", fig: "#a9bcd0" },
});

function pickPalette(mood = "neutral") {
  const k = String(mood || "neutral").toLowerCase();
  for (const [name, pal] of Object.entries(MOOD_PALETTES)) {
    if (k.includes(name)) return pal;
  }
  return MOOD_PALETTES.neutral;
}

function escXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatSmpteTimecode(sec, fps = 24) {
  const totalFrames = Math.max(0, Math.floor(sec * fps));
  const ff = totalFrames % fps;
  const totalSec = Math.floor(totalFrames / fps);
  const ss = totalSec % 60;
  const mm = Math.floor(totalSec / 60) % 60;
  const hh = Math.floor(totalSec / 3600);
  return [hh, mm, ss, ff].map((v) => String(v).padStart(2, "0")).join(":");
}

function sampleVisemeAt(visemes = [], localT = 0) {
  if (!Array.isArray(visemes) || visemes.length === 0) return { viseme: "neutral", weight: 0 };
  let cur = { viseme: "neutral", weight: 0 };
  for (const kf of visemes) {
    if (kf.t <= localT) cur = kf;
    else break;
  }
  return cur;
}

/**
 * Generates a single Previs storyboard frame as an SVG string (rasterized by `sharp`).
 */
export function buildPrevisFrameSvg(cfir, shot, shotIdx, localT, globalT) {
  const W = cfir.canvas?.width || 1280;
  const H = cfir.canvas?.height || 720;
  const progress = Math.max(0, Math.min(1, shot.duration > 0 ? localT / shot.duration : 0));
  const pal = pickPalette(shot.mood);
  const castById = new Map((cfir.cast || []).map((c) => [c.id, c]));

  const zoom = shot.camera.zoom_start + (shot.camera.zoom_end - shot.camera.zoom_start) * progress;
  const panX = shot.camera.pan_start[0] + (shot.camera.pan_end[0] - shot.camera.pan_start[0]) * progress;
  const panY = shot.camera.pan_start[1] + (shot.camera.pan_end[1] - shot.camera.pan_start[1]) * progress;

  const horizonY = Math.round(H * 0.56 + shot.camera.pitch_deg * 2.2);
  const vanishX = Math.round(W * 0.5 - shot.camera.yaw_deg * 4.5);

  // Perspective floor grid lines
  const gridLines = [];
  for (let i = -8; i <= 8; i++) {
    const xBot = vanishX + i * 165;
    gridLines.push(`<line x1="${vanishX}" y1="${horizonY}" x2="${xBot}" y2="${H}" stroke="${pal.grid}" stroke-opacity="0.28" stroke-width="1.2"/>`);
  }
  for (let r = 1; r <= 6; r++) {
    const t = Math.pow(r / 6, 1.55);
    const y = Math.round(horizonY + (H - horizonY) * t);
    gridLines.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="${pal.grid}" stroke-opacity="0.24" stroke-width="1"/>`);
  }

  // Actor blocking mannequins inside camera transform
  const actorEls = [];
  for (const blk of shot.blocking || []) {
    const castMember = castById.get(blk.actor_id);
    const act = (shot.acting || []).find((a) => a.actor_id === blk.actor_id) || {};
    const box = projectSemanticActorBounds(blk, castMember, W, H);
    const cx = box.centerX;
    const w = box.x1 - box.x0;
    const h = box.pixelH;
    const headR = Math.max(12, w * 0.24);
    const headCy = box.headY + headR;
    const torsoTop = headCy + headR * 1.08;
    const torsoH = Math.max(24, h * 0.42);
    const vis = sampleVisemeAt(act.lip_sync_visemes, localT);
    const mouthOpenH = Math.max(2, Math.round(vis.weight * headR * 0.42));
    const isSpeaking = vis.weight > 0.15;
    const facingDir = Math.sign(blk.facing_yaw_deg || 1);

    actorEls.push(`
      <g>
        <!-- Ground blocking shadow & stage marker -->
        <ellipse cx="${cx}" cy="${box.y1}" rx="${(w * 0.48).toFixed(1)}" ry="${(w * 0.12).toFixed(1)}" fill="#000" fill-opacity="0.35" stroke="${pal.accent}" stroke-opacity="0.6" stroke-dasharray="4 3"/>
        <!-- Legs & Torso Storyboard Mannequin -->
        <line x1="${(cx - w * 0.16).toFixed(1)}" y1="${(torsoTop + torsoH).toFixed(1)}" x2="${(cx - w * 0.18).toFixed(1)}" y2="${box.y1}" stroke="${pal.fig}" stroke-width="${Math.max(4, w * 0.11).toFixed(1)}" stroke-linecap="round"/>
        <line x1="${(cx + w * 0.16).toFixed(1)}" y1="${(torsoTop + torsoH).toFixed(1)}" x2="${(cx + w * 0.18).toFixed(1)}" y2="${box.y1}" stroke="${pal.fig}" stroke-width="${Math.max(4, w * 0.11).toFixed(1)}" stroke-linecap="round"/>
        <rect x="${(cx - w * 0.34).toFixed(1)}" y="${torsoTop.toFixed(1)}" width="${(w * 0.68).toFixed(1)}" height="${torsoH.toFixed(1)}" rx="${(w * 0.14).toFixed(1)}" fill="${pal.fig}" fill-opacity="0.82" stroke="#ffffff" stroke-opacity="0.65" stroke-width="1.6"/>
        <!-- Head & Eye-line Cross + Live Viseme Lip-Sync Indicator -->
        <circle cx="${cx}" cy="${headCy.toFixed(1)}" r="${headR.toFixed(1)}" fill="${pal.fig}" stroke="#ffffff" stroke-width="1.8"/>
        <line x1="${(cx - headR * 0.85).toFixed(1)}" y1="${(headCy - headR * 0.12).toFixed(1)}" x2="${(cx + headR * 0.85).toFixed(1)}" y2="${(headCy - headR * 0.12).toFixed(1)}" stroke="#101824" stroke-width="1.8"/>
        <ellipse cx="${(cx + facingDir * headR * 0.22).toFixed(1)}" cy="${(headCy + headR * 0.38).toFixed(1)}" rx="${(headR * 0.24).toFixed(1)}" ry="${mouthOpenH}" fill="${isSpeaking ? pal.accent : "#182232"}"/>
        ${isSpeaking ? `<circle cx="${cx}" cy="${headCy.toFixed(1)}" r="${(headR * 1.32).toFixed(1)}" fill="none" stroke="${pal.accent}" stroke-width="1.8" stroke-dasharray="5 4"/>` : ""}
        <!-- Facing vector arrow & Actor Slate Tag -->
        <line x1="${cx}" y1="${(torsoTop + torsoH * 0.35).toFixed(1)}" x2="${(cx + facingDir * w * 0.65).toFixed(1)}" y2="${(torsoTop + torsoH * 0.35).toFixed(1)}" stroke="${pal.accent}" stroke-width="2.2"/>
        <rect x="${(cx - 58).toFixed(1)}" y="${(torsoTop + 8).toFixed(1)}" width="116" height="36" rx="5" fill="#0d131f" fill-opacity="0.78"/>
        <text x="${cx}" y="${(torsoTop + 23).toFixed(1)}" fill="#ffffff" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="11" font-weight="700" text-anchor="middle">${escXml(castMember?.name || blk.actor_id)}</text>
        <text x="${cx}" y="${(torsoTop + 37).toFixed(1)}" fill="${pal.accent}" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="10" text-anchor="middle">${escXml(act.action || "idle")} · ${escXml(act.emotion || "neutral")}</text>
      </g>
    `);
  }

  const lbH = Math.round(H * 0.105);
  const tc = formatSmpteTimecode(globalT, cfir.fps || 24);
  const moveLabel = String(shot.camera.movement || "static").toUpperCase();
  const heroTag = shot.is_hero_moment ? "  ★ HERO MOMENT" : "";
  const subText = shot.subtitle || shot.dialogue || shot.narration || "";
  const speakerPrefix = shot.speaker_id && shot.dialogue ? `[${castById.get(shot.speaker_id)?.name || shot.speaker_id}] ` : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${pal.bgTop}"/>
      <stop offset="100%" stop-color="${pal.bgBot}"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <!-- Camera Viewport Transform -->
  <g transform="translate(${(W * 0.5).toFixed(1)}, ${(H * 0.5).toFixed(1)}) scale(${zoom.toFixed(3)}) translate(${(-W * 0.5 - panX).toFixed(1)}, ${(-H * 0.5 - panY).toFixed(1)})">
    <line x1="0" y1="${horizonY}" x2="${W}" y2="${horizonY}" stroke="${pal.grid}" stroke-opacity="0.55" stroke-width="1.5"/>
    ${gridLines.join("\n    ")}
    ${actorEls.join("\n")}
  </g>
  <!-- Rule-of-Thirds & Safe Action Reticle -->
  <line x1="${(W / 3).toFixed(1)}" y1="${lbH}" x2="${(W / 3).toFixed(1)}" y2="${H - lbH}" stroke="#ffffff" stroke-opacity="0.10" stroke-dasharray="6 6"/>
  <line x1="${((W * 2) / 3).toFixed(1)}" y1="${lbH}" x2="${((W * 2) / 3).toFixed(1)}" y2="${H - lbH}" stroke="#ffffff" stroke-opacity="0.10" stroke-dasharray="6 6"/>
  <line x1="0" y1="${(H * 0.37).toFixed(1)}" x2="${W}" y2="${(H * 0.37).toFixed(1)}" stroke="#ffffff" stroke-opacity="0.10" stroke-dasharray="6 6"/>
  <!-- 2.39:1 Studio Previs Letterbox Slates -->
  <rect x="0" y="0" width="${W}" height="${lbH}" fill="#090d14" fill-opacity="0.90"/>
  <rect x="0" y="${H - lbH}" width="${W}" height="${lbH}" fill="#090d14" fill-opacity="0.90"/>
  <!-- Top HUD Slate -->
  <text x="24" y="${Math.round(lbH * 0.62)}" fill="#e6edf8" font-family="Consolas, Segoe UI, Microsoft YaHei, monospace" font-size="16" font-weight="700">FILMOS PREVIS  |  ${escXml(shot.scene_id.toUpperCase())} · ${escXml(shot.id)} (#${shotIdx + 1}/${cfir.shots.length})  |  ${escXml(shot.shot_size)} ${shot.lens_mm}mm  |  CAM: ${moveLabel} (Z ${zoom.toFixed(2)}x, YAW ${shot.camera.yaw_deg}°)</text>
  <text x="${W - 24}" y="${Math.round(lbH * 0.62)}" fill="${pal.accent}" font-family="Consolas, Segoe UI, Microsoft YaHei, monospace" font-size="15" font-weight="700" text-anchor="end">STAGE: ${escXml(shot.stage_id)} · MOOD: ${escXml(shot.mood)}${escXml(heroTag)}</text>
  <!-- Bottom Timecode & Subtitle Slate -->
  <text x="24" y="${Math.round(H - lbH * 0.38)}" fill="#8fa3c0" font-family="Consolas, monospace" font-size="16" font-weight="700">TC ${tc}</text>
  <text x="${W * 0.5}" y="${Math.round(H - lbH * 0.36)}" fill="#ffffff" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="20" font-weight="600" text-anchor="middle">${escXml((speakerPrefix + subText).slice(0, 56))}</text>
</svg>`;
}

/**
 * Synthesizes an offline Mastered Previs Audio WAV track (chordal mood score + dialogue syllable cues)
 * so `leica-reel.mp4` plays with real EBU R128 broadcast-normalized audio completely offline.
 */
function buildOfflinePrevisGuideWav(cfir, wavPath) {
  const sampleRate = 22050;
  const totalSec = Math.max(1.0, cfir.shots.reduce((a, s) => a + s.duration, 0));
  const totalSamples = Math.floor(totalSec * sampleRate);
  const pcm = new Int16Array(totalSamples);

  // Build shot timeline intervals
  let cursor = 0;
  const intervals = cfir.shots.map((s) => {
    const start = cursor;
    cursor += s.duration;
    return { start, end: cursor, shot: s };
  });

  let shotPtr = 0;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    while (shotPtr + 1 < intervals.length && t >= intervals[shotPtr].end) {
      shotPtr++;
    }
    const iv = intervals[shotPtr];
    const localT = t - iv.start;
    const mood = String(iv.shot.mood || "neutral").toLowerCase();
    // Gentle warm studio score triad (minor for dark/sorrow, major for warm/joy)
    const isMinor = ["ominous", "fury", "sorrow"].some((m) => mood.includes(m));
    const rootHz = isMinor ? 220.0 : 261.63;
    const thirdHz = isMinor ? 261.63 : 329.63;
    const fifthHz = isMinor ? 329.63 : 392.0;

    let sample =
      0.08 * Math.sin(2 * Math.PI * rootHz * t) +
      0.06 * Math.sin(2 * Math.PI * thirdHz * t) +
      0.05 * Math.sin(2 * Math.PI * fifthHz * t);

    // Subtle slate click on shot cut (first 25ms)
    if (localT < 0.025) {
      sample += 0.18 * Math.sin(2 * Math.PI * 880 * localT) * (1 - localT / 0.025);
    }

    // Soft vocal-formant guide pulse synced with active lip-sync viseme
    const speakingAct = (iv.shot.acting || []).find((a) => a.lip_sync_visemes?.length > 0);
    if (speakingAct) {
      const vis = sampleVisemeAt(speakingAct.lip_sync_visemes, localT);
      if (vis.weight > 0.15) {
        const f1 = vis.viseme === "aa" ? 520 : vis.viseme === "oh" ? 440 : 370;
        sample += 0.11 * vis.weight * Math.sin(2 * Math.PI * f1 * t);
      }
    }

    const clamped = Math.max(-0.95, Math.min(0.95, sample));
    pcm[i] = Math.round(clamped * 32767);
  }

  // Write standard 16-bit mono RIFF WAV
  const header = Buffer.alloc(44);
  const dataBytes = pcm.byteLength;
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // Mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataBytes, 40);

  fs.mkdirSync(path.dirname(wavPath), { recursive: true });
  fs.writeFileSync(wavPath, Buffer.concat([header, Buffer.from(pcm.buffer)]));
  return wavPath;
}

/**
 * Renders a complete Previs Leica Reel (`leica-reel.mp4` + `storyboard-sheet.png`) from a CFIR v2 document.
 */
export async function renderPrevisLeicaReel(cfirInput, opts = {}) {
  const cfir = CanonicalFilmIRSchema.parse(cfirInput);
  const outDir = path.resolve(opts.outDir);
  const framesDir = path.join(outDir, "previs_frames");
  fs.mkdirSync(framesDir, { recursive: true });

  const fps = Math.max(4, Math.min(30, Number(opts.fps || 12)));
  const W = cfir.canvas.width;
  const H = cfir.canvas.height;

  let frameIndex = 0;
  let globalT = 0;
  const midpointBuffers = [];

  for (let sIdx = 0; sIdx < cfir.shots.length; sIdx++) {
    const shot = cfir.shots[sIdx];
    const shotFrames = Math.max(1, Math.round(shot.duration * fps));
    const midFrame = Math.floor(shotFrames / 2);

    for (let f = 0; f < shotFrames; f++) {
      const localT = f / fps;
      const svg = buildPrevisFrameSvg(cfir, shot, sIdx, localT, globalT + localT);
      const framePath = path.join(framesDir, `frame_${String(frameIndex).padStart(5, "0")}.png`);
      const pngBuf = await sharp(Buffer.from(svg)).png({ compressionLevel: 6 }).toBuffer();
      fs.writeFileSync(framePath, pngBuf);
      if (f === midFrame) {
        midpointBuffers.push({ shotId: shot.id, buffer: pngBuf });
      }
      frameIndex++;
    }
    globalT += shot.duration;
  }

  // Compose Storyboard Contact Sheet (`storyboard-sheet.png`)
  const cols = Math.min(3, Math.max(1, midpointBuffers.length));
  const rows = Math.ceil(midpointBuffers.length / cols);
  const thumbW = 480;
  const thumbH = Math.round(thumbW * (H / W));
  const composites = [];

  for (let i = 0; i < midpointBuffers.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const resized = await sharp(midpointBuffers[i].buffer).resize(thumbW, thumbH).png().toBuffer();
    composites.push({ input: resized, left: col * thumbW, top: row * thumbH });
  }

  const contactSheetPath = path.join(outDir, "storyboard-sheet.png");
  await sharp({
    create: {
      width: cols * thumbW,
      height: Math.max(1, rows * thumbH),
      channels: 4,
      background: { r: 10, g: 13, b: 20, alpha: 1 },
    },
  })
    .composite(composites)
    .png()
    .toFile(contactSheetPath);

  // Build offline audio & mux MP4 via FFmpeg with EBU R128 loudnorm if ffmpeg is available
  const audioPath = opts.audioPath && fs.existsSync(opts.audioPath)
    ? opts.audioPath
    : buildOfflinePrevisGuideWav(cfir, path.join(outDir, "audio", "previs-guide.wav"));

  const mp4Path = path.join(outDir, "leica-reel.mp4");
  let mp4Created = false;
  const ffCheck = spawnSync("ffmpeg", ["-version"], { encoding: "utf8", windowsHide: true });
  if (ffCheck.status === 0) {
    const loudnorm = buildEbuR128LoudnormFilter();
    const mux = spawnSync(
      "ffmpeg",
      [
        "-y", "-v", "error",
        "-framerate", String(fps),
        "-i", path.join(framesDir, "frame_%05d.png"),
        "-i", audioPath,
        "-af", loudnorm,
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-preset", "veryfast",
        "-crf", "23",
        "-c:a", "aac",
        "-b:a", "128k",
        "-shortest",
        mp4Path,
      ],
      { encoding: "utf8", windowsHide: true }
    );
    mp4Created = mux.status === 0 && fs.existsSync(mp4Path);
  }

  // Clean up temporary PNG sequence once MP4 & contact sheet are baked (unless keepFrames=true)
  if (mp4Created && !opts.keepFrames) {
    fs.rmSync(framesDir, { recursive: true, force: true });
  }

  return {
    frameCount: frameIndex,
    fps,
    durationSec: Number(globalT.toFixed(2)),
    contactSheetPath,
    audioPath,
    mp4Path: mp4Created ? mp4Path : null,
  };
}
