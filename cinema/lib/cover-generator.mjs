/**
 * VF-Studio Automatic Cinema Cover / Poster Generator (`cinema/lib/cover-generator.mjs`)
 *
 * Automatically composes and GPU-renders 16:9 (`cover-16x9.png`) and 9:16 (`cover-9x16.png`)
 * theatrical movie posters from any compiled `vectorfilm.scene/v0` master scene:
 *   - Picks the highest-impact hero shot (preferring dramatic multi-character or iconic reveal shots)
 *   - Strips dialogue subtitle bars so the key art stays clean
 *   - Adds a cinematic bottom-up gradient vignette, golden filigree border, luminous gold film title,
 *     and studio credit badge — 100% pure-vector rendered via `vectorfilm-studio.exe --backend gpu`.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { VF_STUDIO_BIN } from "../../scripts/engine.mjs";

function pickHeroShot(scene) {
  const storyShots = (scene.shots || []).filter(
    (s) => s.id !== "S00_TITLE" && s.id !== "S99_END"
  );
  if (!storyShots.length) return (scene.shots || [])[0] || null;

  // Score shots: prefer 2+ character hero confrontation/reveal shots with rich scenery
  let best = storyShots[0];
  let bestScore = -1;
  for (const sh of storyShots) {
    const actors = (sh.layers || []).filter(
      (l) => l.symbol_instance && !String(l.symbol_instance.symbol || "").startsWith("stgsym_")
    );
    let score = actors.length * 10;
    if (actors.some((a) => String(a.symbol_instance.symbol).startsWith("princess"))) score += 12;
    if (actors.some((a) => String(a.symbol_instance.symbol).startsWith("prince_"))) score += 22;
    if (actors.some((a) => String(a.symbol_instance.symbol).startsWith("queen"))) score += 8;
    // Prefer joyful/radiant hero expressions for movie posters over sorrow/shock beats
    if (actors.some((a) => a.symbol_instance?.slots?.expression === "gentle")) score += 12;
    // Prefer composed dialogue/reveal shots over mid-walk entrance shots
    if (actors.every((a) => Array.isArray(a.transform?.position))) score += 10;
    // Slight preference for mid/late iconic climax or triumph shots
    if (sh.post_process?.warmth) score += 6;
    if (score > bestScore) {
      bestScore = score;
      best = sh;
    }
  }
  return best;
}

function buildPosterScene(masterScene, { title, subtitle, width, height }) {
  const heroShot = pickHeroShot(masterScene);
  const cx = Math.round(width / 2);
  const portrait = height > width;
  const padX = Math.round(width * 0.04);
  const padY = Math.round(height * 0.045);

  // Clone hero shot layers, stripping dialogue subtitle bars & letterboxes
  const cleanLayers = JSON.parse(JSON.stringify(heroShot?.layers || [])).filter((l) => {
    const id = String(l.id || "");
    return !id.includes("_sub") && !id.includes("_lb_");
  });

  // Dramatic poster vignette & gold framing + title typography
  const titleY = portrait ? Math.round(height * 0.78) : Math.round(height * 0.78);
  const subY = portrait ? titleY + 62 : titleY + 54;
  const gradTopY = portrait ? Math.round(height * 0.48) : Math.round(height * 0.45);

  cleanLayers.push(
    {
      id: "poster_vignette_bot",
      screen_space: true,
      vector_shape: {
        d: `M 0,${gradTopY} L ${width},${gradTopY} L ${width},${height} L 0,${height} Z`,
        fill: {
          kind: "linear_gradient",
          start: [cx, gradTopY],
          end: [cx, height],
          color_start: [10, 8, 22, 0],
          color_end: [10, 8, 22, 232],
        },
      },
      cel_shade: false,
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 82 },
    },
    {
      id: "poster_vignette_top",
      screen_space: true,
      vector_shape: {
        d: `M 0,0 L ${width},0 L ${width},${Math.round(height * 0.22)} L 0,${Math.round(height * 0.22)} Z`,
        fill: {
          kind: "linear_gradient",
          start: [cx, 0],
          end: [cx, Math.round(height * 0.22)],
          color_start: [10, 8, 22, 165],
          color_end: [10, 8, 22, 0],
        },
      },
      cel_shade: false,
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 82 },
    },
    {
      id: "poster_gold_frame",
      screen_space: true,
      vector_shape: {
        d: `M ${padX},${padY} L ${width - padX},${padY} L ${width - padX},${height - padY} L ${padX},${height - padY} Z`,
        stroke: { color: [246, 206, 112, 195], width: 2.5, ink: false },
      },
      cel_shade: false,
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 88 },
    },
    {
      id: "poster_badge",
      screen_space: true,
      anchor: "center",
      text: {
        content: "VF-STUDIO PURE-VECTOR CINEMA",
        font_size: portrait ? 15 : 14,
        max_width: Math.round(width * 0.8),
        line_height: 1.2,
        color: [242, 214, 146, 225],
        align: "center",
      },
      transform: { position: [cx, padY + 34], scale: [1, 1], rotation: 0, opacity: 1, z: 92 },
    },
    {
      id: "poster_title",
      screen_space: true,
      anchor: "center",
      text: {
        content: title,
        font_size: portrait ? 42 : 52,
        max_width: Math.round(width * 0.86),
        line_height: 1.25,
        color: [255, 236, 168, 255],
        stroke_color: [16, 10, 28, 245],
        stroke_width: 4,
        align: "center",
      },
      transform: { position: [cx, titleY], scale: [1, 1], rotation: 0, opacity: 1, z: 95 },
    },
    {
      id: "poster_subtitle",
      screen_space: true,
      anchor: "center",
      text: {
        content: subtitle,
        font_size: portrait ? 18 : 19,
        max_width: Math.round(width * 0.82),
        line_height: 1.3,
        color: [232, 224, 246, 235],
        stroke_color: [12, 8, 24, 220],
        stroke_width: 2,
        align: "center",
      },
      transform: { position: [cx, subY], scale: [1, 1], rotation: 0, opacity: 1, z: 95 },
    }
  );

  // Frame camera nicely for poster (slight zoom-out on portrait so both heroes stay centered)
  const baseCam = heroShot?.camera || { position: [0, 0], zoom: 1, rotation: 0 };
  const posterCam = portrait
    ? { position: [0, 0], zoom: 1.48, rotation: 0 }
    : { position: [0, -10], zoom: Math.min(1.06, typeof baseCam.zoom === "number" ? baseCam.zoom : 1.0), rotation: 0 };

  const posterDur = Number(heroShot?.duration || 4.0);
  return {
    schema: "vectorfilm.scene/v0",
    project: `${masterScene.project}-cover`,
    duration: posterDur,
    canvas: { width, height, background: heroShot?.background || [16, 12, 34, 255] },
    assets: [],
    audio: [],
    style_profile: masterScene.style_profile,
    animations: masterScene.animations || {},
    symbols: masterScene.symbols || [],
    shots: [
      {
        id: "POSTER",
        start: 0,
        duration: posterDur,
        ground_y: heroShot?.ground_y ?? 594,
        background: heroShot?.background || [16, 12, 34, 255],
        camera: posterCam,
        layers: cleanLayers,
        ...(heroShot?.post_process ? { post_process: heroShot.post_process } : {}),
      },
    ],
  };
}

export function generateCoverPosters({ masterScenePath, outDir, title, subtitle = "100% PURE-VECTOR ANIMATED FEATURE SHORT", vertical = true }) {
  const masterScene = JSON.parse(fs.readFileSync(masterScenePath, "utf8"));
  const outputs = [];
  const specs = [
    { name: "cover-16x9.png", width: 1280, height: 720 },
    ...(vertical ? [{ name: "cover-9x16.png", width: 720, height: 1280 }] : []),
  ];

  for (const spec of specs) {
    const posterScene = buildPosterScene(masterScene, {
      title: title || masterScene.project,
      subtitle,
      width: spec.width,
      height: spec.height,
    });
    const tmpJson = path.join(outDir, `_tmp_${spec.name}.json`);
    const outPng = path.join(outDir, spec.name);
    fs.writeFileSync(tmpJson, JSON.stringify(posterScene), "utf8");
    const res = spawnSync(
      VF_STUDIO_BIN,
      ["render", tmpJson, "--time", "0.5", "--out", outPng, "--width", String(spec.width), "--height", String(spec.height), "--backend", "gpu"],
      { stdio: "pipe", encoding: "utf8" }
    );
    try { fs.unlinkSync(tmpJson); } catch {}
    if (res.status !== 0) {
      throw new Error(`Cover render failed for ${spec.name}: ${res.stderr || res.stdout}`);
    }
    outputs.push(outPng);
  }
  return outputs;
}
