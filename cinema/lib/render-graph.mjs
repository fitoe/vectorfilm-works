/**
 * VF-Cinema Incremental Shot Render Graph & Content-Addressed Cache
 * (Remotion / Pixar Tractor / Content-Addressed Build Graph inspired)
 *
 * Computes per-shot SHA-256 cache keys so editing 1 shot only re-renders that shot,
 * while all unchanged shots are instant cache HITs. Renders dirty shots concurrently
 * via isolated single-shot scene slices + vectorfilm-studio.exe.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { VF_STUDIO_BIN, assertEngineInstalled } from "../../scripts/engine.mjs";

function sha256(obj) {
  return crypto.createHash("sha256").update(JSON.stringify(obj)).digest("hex").slice(0, 16);
}

export function computeShotCacheKey({ shot, scene, renderOpts }) {
  // Normalize start time out of the hash so reordering or trimming an earlier shot doesn't invalidate later shots!
  const { start: _ignoredStart, ...shotContent } = shot;
  return sha256({
    shot: shotContent,
    canvas: scene.canvas,
    style_profile: scene.style_profile,
    renderOpts,
  });
}

function buildIsolatedShotScene(scene, shot) {
  const isolatedShot = { ...JSON.parse(JSON.stringify(shot)), start: 0 };
  return {
    schema: scene.schema || "vectorfilm.scene/v0",
    project: `${scene.project}__${shot.id}`,
    duration: shot.duration,
    canvas: scene.canvas,
    assets: scene.assets || [],
    audio: [],
    style_profile: scene.style_profile,
    animations: scene.animations || {},
    symbols: scene.symbols || [],
    shots: [isolatedShot],
  };
}

function runStudioAsync(args) {
  return new Promise((resolve) => {
    const child = spawn(VF_STUDIO_BIN, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("close", (code) => resolve({ ok: code === 0, code, stderr }));
  });
}

async function runPool(items, concurrency, workerFn) {
  const results = new Array(items.length);
  let nextIdx = 0;
  async function worker() {
    while (nextIdx < items.length) {
      const i = nextIdx++;
      results[i] = await workerFn(items[i], i);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export async function executeIncrementalRenderGraph({
  scenePath,
  cacheDir = null,
  fps = 12,
  width = 640,
  height = 360,
  backend = "cpu",
  concurrency = Math.min(4, Math.max(1, os.cpus().length)),
  dryRun = false,
} = {}) {
  assertEngineInstalled();
  const absScene = path.resolve(scenePath);
  const scene = JSON.parse(fs.readFileSync(absScene, "utf8"));
  const rootCache = path.resolve(cacheDir || path.join(path.dirname(absScene), ".vf-cache"));
  const shotsCacheDir = path.join(rootCache, "shots");
  const manifestPath = path.join(rootCache, "render-graph.json");
  fs.mkdirSync(shotsCacheDir, { recursive: true });

  const prevManifest = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, "utf8"))
    : { shots: {} };

  const renderOpts = { fps, width, height, backend };
  const plan = (scene.shots || []).map((shot) => {
    const hash = computeShotCacheKey({ shot, scene, renderOpts });
    const shotOutDir = path.join(shotsCacheDir, `${shot.id}_${hash}`);
    const prev = prevManifest.shots?.[shot.id];
    const hasFiles = fs.existsSync(shotOutDir) && fs.readdirSync(shotOutDir).some((f) => f.endsWith(".png"));
    const hit = Boolean(prev && prev.hash === hash && hasFiles);
    return { shot, hash, shotOutDir, status: hit ? "HIT" : "DIRTY" };
  });

  const hits = plan.filter((p) => p.status === "HIT");
  const dirty = plan.filter((p) => p.status === "DIRTY");

  if (!dryRun && dirty.length > 0) {
    await runPool(dirty, concurrency, async (item) => {
      fs.mkdirSync(item.shotOutDir, { recursive: true });
      const miniPath = path.join(item.shotOutDir, "shot.scene.json");
      fs.writeFileSync(miniPath, JSON.stringify(buildIsolatedShotScene(scene, item.shot)), "utf8");
      const res = await runStudioAsync([
        "render",
        miniPath,
        "--fps",
        String(fps),
        "--width",
        String(width),
        "--height",
        String(height),
        "--backend",
        backend,
        "--out",
        item.shotOutDir,
      ]);
      if (!res.ok) {
        throw new Error(`Render failed for shot '${item.shot.id}': ${res.stderr}`);
      }
      item.renderedFrames = fs.readdirSync(item.shotOutDir).filter((f) => f.endsWith(".png")).length;
    });
  }

  const nextManifest = {
    schema: "vf-cinema.render-graph/v1",
    project: scene.project,
    updated_at: new Date().toISOString(),
    render_opts: renderOpts,
    shots: {},
  };

  for (const item of plan) {
    const frameCount = fs.existsSync(item.shotOutDir)
      ? fs.readdirSync(item.shotOutDir).filter((f) => f.endsWith(".png")).length
      : 0;
    nextManifest.shots[item.shot.id] = {
      hash: item.hash,
      status: item.status,
      frames: frameCount,
      dir: path.relative(rootCache, item.shotOutDir).replace(/\\/g, "/"),
    };
  }

  if (!dryRun) {
    fs.writeFileSync(manifestPath, JSON.stringify(nextManifest, null, 2), "utf8");
  }

  return {
    project: scene.project,
    totalShots: plan.length,
    hits: hits.length,
    dirty: dirty.length,
    manifestPath,
    plan: plan.map((p) => ({ id: p.shot.id, hash: p.hash, status: p.status })),
  };
}
