/**
 * VF-Cinema Dailies Contact Sheet & Visual QA Review Framework (OpenRV / ShotGrid Dailies inspired)
 *
 * Renders IN / MID / OUT key frames for every shot via vectorfilm-studio.exe,
 * performs geometric safe-zone & subtitle-occlusion Visual QA checks,
 * and outputs an interactive HTML Contact Sheet with toggleable Rule-of-Thirds & Safe-Box overlays.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { VF_STUDIO_BIN, assertEngineInstalled } from "../../scripts/engine.mjs";

function samplePos(posSpec, frac = 0.5) {
  if (Array.isArray(posSpec)) return posSpec;
  const kfs = posSpec?.keyframes;
  if (!Array.isArray(kfs) || kfs.length === 0) return [0, 0];
  if (frac <= 0) return kfs[0][1];
  if (frac >= 1) return kfs[kfs.length - 1][1];
  const a = kfs[0][1];
  const b = kfs[kfs.length - 1][1];
  return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
}

function sampleZoom(zoomSpec, frac = 0.5) {
  if (typeof zoomSpec === "number") return zoomSpec;
  const kfs = zoomSpec?.keyframes;
  if (!Array.isArray(kfs) || kfs.length === 0) return 1.0;
  const a = kfs[0][1];
  const b = kfs[kfs.length - 1][1];
  return a + (b - a) * frac;
}

/**
 * Geometric Visual QA: checks subtitle occlusion & horizontal safe-frame margins for blocked actors.
 */
export function runVisualQa({ scene, shoot }) {
  const W = scene.canvas?.width || 1280;
  const H = scene.canvas?.height || 720;
  const cx = W / 2;
  const cy = H / 2;
  const issues = [];

  const shootById = new Map((shoot?.shots || []).map((s) => [s.id, s]));

  for (const shot of scene.shots || []) {
    const camPos = samplePos(shot.camera?.position, 0.5);
    const zoom = sampleZoom(shot.camera?.zoom, 0.5);
    const hasSubtitle = (shot.layers || []).some((l) => l.id.endsWith("_sub") && l.screen_space);
    const shootShot = shootById.get(shot.id);

    for (const layer of shot.layers || []) {
      if (!layer.symbol_instance || String(layer.symbol_instance.symbol || "").startsWith("stgsym_")) continue;
      const worldPos = samplePos(layer.transform?.position, 0.5);
      const scaleY = Math.abs(layer.transform?.scale?.[1] ?? 1.0);
      const eyeWorldY = worldPos[1] - 220 * scaleY;

      // Project world coordinates to screen space
      const screenX = (worldPos[0] - cx - camPos[0]) * zoom + cx;
      const screenEyeY = (eyeWorldY - cy - camPos[1]) * zoom + cy;

      if (hasSubtitle && screenEyeY > H - 108) {
        issues.push({
          severity: "warning",
          code: "subtitle_occludes_face",
          shot: shot.id,
          layer: layer.id,
          message: `Actor '${layer.id}' face (screenY=${Math.round(screenEyeY)}) overlaps bottom subtitle band (> ${H - 108}).`,
        });
      }
      if (screenX < W * 0.04 || screenX > W * 0.96) {
        issues.push({
          severity: "warning",
          code: "actor_outside_safe_margin",
          shot: shot.id,
          layer: layer.id,
          message: `Actor '${layer.id}' center X (${Math.round(screenX)}px) is outside 4%–96% action-safe margin.`,
        });
      }
    }

    // Check excessive abrupt vignette/warmth swing within same scene unless variant changed
    if (shootShot?.purpose === "reaction" && !shot.post_process) {
      issues.push({
        severity: "info",
        code: "reaction_without_grade",
        shot: shot.id,
        message: `Reaction shot '${shot.id}' has no post_process grade emphasis.`,
      });
    }
  }

  return {
    ok: issues.filter((i) => i.severity === "error").length === 0,
    warnings: issues.filter((i) => i.severity === "warning").length,
    issues,
  };
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

export function generateContactSheet({
  scenePath,
  shoot = null,
  outDir,
  mode = "in_mid_out", // "in_mid_out" | "mid_only"
  thumbWidth = 426,
  thumbHeight = 240,
}) {
  assertEngineInstalled();
  const absScene = path.resolve(scenePath);
  const scene = JSON.parse(fs.readFileSync(absScene, "utf8"));
  const reviewDir = path.resolve(outDir || path.join(path.dirname(absScene), "review"));
  const framesDir = path.join(reviewDir, "frames");
  fs.mkdirSync(framesDir, { recursive: true });

  const shootById = new Map((shoot?.shots || []).map((s) => [s.id, s]));
  const shotCards = [];

  for (const shot of scene.shots || []) {
    const tIn = Number((shot.start + Math.min(0.2, shot.duration * 0.15)).toFixed(2));
    const tMid = Number((shot.start + shot.duration * 0.5).toFixed(2));
    const tOut = Number((shot.start + Math.max(shot.duration - 0.18, shot.duration * 0.82)).toFixed(2));
    const points = mode === "mid_only"
      ? [{ tag: "MID", t: tMid }]
      : [
          { tag: "IN", t: tIn },
          { tag: "MID", t: tMid },
          { tag: "OUT", t: tOut },
        ];

    const frames = [];
    for (const pt of points) {
      const pngName = `${shot.id}_${pt.tag.toLowerCase()}.png`;
      const pngPath = path.join(framesDir, pngName);
      const res = spawnSync(
        VF_STUDIO_BIN,
        ["render", absScene, "--time", String(pt.t), "--out", pngPath, "--width", String(thumbWidth), "--height", String(thumbHeight)],
        { encoding: "utf8" }
      );
      frames.push({
        tag: pt.tag,
        time: pt.t,
        relPath: `frames/${pngName}`,
        ok: res.status === 0 && fs.existsSync(pngPath),
      });
    }

    const sMeta = shootById.get(shot.id);
    shotCards.push({
      id: shot.id,
      start: shot.start,
      duration: shot.duration,
      label: sMeta?.label || shot.id,
      stage: sMeta?.stage || "-",
      variant: sMeta?.variant || "-",
      shot_size: sMeta?.camera?.shot_size || "-",
      movement: sMeta?.camera?.movement?.kind || "static",
      audio_cut: sMeta?.edit?.audio_cut || "straight",
      cut_in: sMeta?.edit?.cut_in || "hard",
      warmth: shot.post_process?.warmth ?? 0,
      vignette: shot.post_process?.vignette ?? 0,
      frames,
    });
  }

  const visualQa = runVisualQa({ scene, shoot });
  const qaPath = path.join(reviewDir, "visual-qa.json");
  fs.writeFileSync(qaPath, JSON.stringify({ project: scene.project, visualQa, shots: shotCards }, null, 2), "utf8");

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>VF-Cinema Dailies Contact Sheet — ${escapeHtml(scene.project)}</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #0d1017; color: #eef2ff; padding: 24px; }
  header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #242b3d; padding-bottom: 14px; margin-bottom: 20px; }
  h1 { margin: 0; font-size: 20px; }
  .meta { color: #94a3b8; font-size: 13px; margin-top: 4px; }
  .controls button { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; padding: 6px 12px; border-radius: 6px; cursor: pointer; margin-left: 8px; }
  .controls button.active { background: #2563eb; border-color: #3b82f6; }
  .shot { background: #141926; border: 1px solid #222a3e; border-radius: 10px; padding: 14px; margin-bottom: 16px; }
  .shot-head { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 10px; font-size: 13px; }
  .badge { padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; background: #1e293b; color: #cbd5e1; }
  .badge.size { background: #312e81; color: #c7d2fe; }
  .badge.jcut { background: #7c2d12; color: #fed7aa; }
  .badge.stage { background: #064e3b; color: #a7f3d0; }
  .frames { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 10px; }
  .frame-wrap { position: relative; border-radius: 6px; overflow: hidden; border: 1px solid #29324a; background: #000; }
  .frame-wrap img { display: block; width: 100%; height: auto; }
  .tag { position: absolute; top: 6px; left: 6px; background: rgba(0,0,0,0.72); color: #f8fafc; font-size: 11px; padding: 2px 6px; border-radius: 4px; }
  .overlay { position: absolute; inset: 0; pointer-events: none; display: none; }
  body.show-guides .overlay { display: block; }
  .qa-box { background: #131c2e; border: 1px solid #263554; border-radius: 8px; padding: 12px 16px; margin-bottom: 20px; font-size: 13px; }
</style>
</head>
<body>
<header>
  <div>
    <h1>VF-Cinema Dailies Contact Sheet — ${escapeHtml(scene.project)}</h1>
    <div class="meta">${scene.shots.length} shots · ${scene.duration}s · Visual QA: ${visualQa.ok ? "PASS" : "FAIL"} (warnings=${visualQa.warnings})</div>
  </div>
  <div class="controls">
    <button id="toggleGuides" class="active" onclick="document.body.classList.toggle('show-guides'); this.classList.toggle('active');">三分线 / 安全框叠加</button>
  </div>
</header>
<div class="qa-box">
  <strong>Visual QA Summary:</strong> ${visualQa.issues.length === 0 ? "所有镜头通过安全框与字幕防遮挡检查。" : visualQa.issues.map((i) => `<div>[${escapeHtml(i.severity)}] ${escapeHtml(i.shot)}: ${escapeHtml(i.message)}</div>`).join("")}
</div>
${shotCards
  .map(
    (c) => `<section class="shot">
  <div class="shot-head">
    <strong>${escapeHtml(c.id)}</strong>
    <span>${escapeHtml(c.label)}</span>
    <span class="badge">${c.start}s · ${c.duration}s</span>
    <span class="badge size">${escapeHtml(c.shot_size)} · ${escapeHtml(c.movement)}</span>
    <span class="badge stage">${escapeHtml(c.stage)} / ${escapeHtml(c.variant)}</span>
    <span class="badge ${c.audio_cut !== "straight" ? "jcut" : ""}">cut:${escapeHtml(c.cut_in)} / audio:${escapeHtml(c.audio_cut)}</span>
  </div>
  <div class="frames">
    ${c.frames
      .map(
        (f) => `<div class="frame-wrap">
      <img src="${escapeHtml(f.relPath)}" alt="${escapeHtml(c.id)} ${f.tag}" />
      <svg class="overlay" viewBox="0 0 1280 720" preserveAspectRatio="none">
        <line x1="426.7" y1="0" x2="426.7" y2="720" stroke="rgba(56,189,248,0.45)" stroke-width="2"/>
        <line x1="853.3" y1="0" x2="853.3" y2="720" stroke="rgba(56,189,248,0.45)" stroke-width="2"/>
        <line x1="0" y1="240" x2="1280" y2="240" stroke="rgba(56,189,248,0.45)" stroke-width="2"/>
        <line x1="0" y1="480" x2="1280" y2="480" stroke="rgba(56,189,248,0.45)" stroke-width="2"/>
        <rect x="64" y="36" width="1152" height="648" fill="none" stroke="rgba(250,204,21,0.4)" stroke-dasharray="8 6" stroke-width="2"/>
        <rect x="124" y="624" width="1032" height="80" fill="none" stroke="rgba(248,113,113,0.45)" stroke-dasharray="6 4" stroke-width="2"/>
      </svg>
      <div class="tag">${f.tag} @ ${f.time}s</div>
    </div>`
      )
      .join("")}
  </div>
</section>`
  )
  .join("\n")}
<script>document.body.classList.add('show-guides');</script>
</body>
</html>`;

  const htmlPath = path.join(reviewDir, "contact-sheet.html");
  fs.writeFileSync(htmlPath, html, "utf8");
  return { htmlPath, qaPath, visualQa, frameCount: shotCards.reduce((n, c) => n + c.frames.length, 0) };
}
