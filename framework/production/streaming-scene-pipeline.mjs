/**
 * VF-Production: Overlapped Streaming Scene Pipeline
 * (`framework/production/streaming-scene-pipeline.mjs`)
 *
 * Replaces strictly serial film builds (all audio -> all compile -> all render) with
 * per-scene overlapped pipelining backed by SQLite `BatchRenderQueue`. As soon as
 * Scene N finishes audio synthesis, it flows immediately into compile -> QA/auto-heal ->
 * render while Scene N+1 is still synthesizing audio. Finally emits a lossless FFmpeg
 * concat demuxer manifest + EBU R128 master filter spec.
 */
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { BatchRenderQueue } from "../studio/render-queue.mjs";
import { buildEbuR128LoudnormFilter } from "../audio/audio-mastering.mjs";

/**
 * Generates an FFmpeg concat demuxer list file for lossless scene chunk assembly.
 */
export function writeFfmpegConcatManifest(chunkPaths, outListPath) {
  fs.mkdirSync(path.dirname(outListPath), { recursive: true });
  const lines = chunkPaths.map((p) => {
    const normalized = path.resolve(p).replace(/\\/g, "/").replace(/'/g, "'\\''");
    return `file '${normalized}'`;
  });
  fs.writeFileSync(outListPath, lines.join("\n") + "\n", "utf8");
  return {
    listPath: outListPath,
    chunkCount: chunkPaths.length,
    ffmpegConcatArgs: [
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      outListPath,
      "-c:v",
      "copy",
      "-af",
      buildEbuR128LoudnormFilter(),
    ],
  };
}

/**
 * Executes an overlapped multi-scene streaming pipeline.
 *
 * @param {Array<{ sceneId: string, priority?: number, payload?: any }>} scenes
 * @param {{
 *   queueDbPath: string,
 *   outDir: string,
 *   concurrency?: number,
 *   handlers: {
 *     audio: (scene: any) => Promise<any>,
 *     compile: (scene: any, audioRes: any) => Promise<any>,
 *     qaHeal?: (scene: any, compileRes: any) => Promise<any>,
 *     render: (scene: any, compiled: any) => Promise<{ chunkPath: string }>,
 *   },
 *   telemetry?: { store: any, runId: string }
 * }} opts
 */
export async function runStreamingScenePipeline(scenes, opts) {
  const concurrency = Math.max(1, Math.min(8, Number(opts.concurrency || 3)));
  const queue = new BatchRenderQueue(opts.queueDbPath);
  const tStart = performance.now();

  // Enqueue every scene into the persistent SQLite render queue
  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    queue.enqueue({
      id: `scene_${sc.sceneId}`,
      kind: "scene_chunk",
      priority: Number(sc.priority ?? 100 - i),
      payload: { sceneIndex: i, sceneId: sc.sceneId, projectId: sc.projectId || "film", ...(sc.payload || {}) },
    });
  }

  const sceneResults = new Map();
  let sequentialSumMs = 0;

  const queueSummary = await queue.drain(
    async (job) => {
      const sc = scenes[job.payload.sceneIndex];
      const scStart = performance.now();

      const tA = performance.now();
      const audioRes = await opts.handlers.audio(sc);
      const audioMs = performance.now() - tA;

      const tC = performance.now();
      const compileRes = await opts.handlers.compile(sc, audioRes);
      const compileMs = performance.now() - tC;

      const tQ = performance.now();
      const qaRes = opts.handlers.qaHeal ? await opts.handlers.qaHeal(sc, compileRes) : { healed: true };
      const qaMs = performance.now() - tQ;

      const tR = performance.now();
      const renderRes = await opts.handlers.render(sc, compileRes);
      const renderMs = performance.now() - tR;

      const totalSceneMs = performance.now() - scStart;
      sequentialSumMs += totalSceneMs;

      sceneResults.set(sc.sceneId, {
        sceneId: sc.sceneId,
        sceneIndex: job.payload.sceneIndex,
        chunkPath: renderRes?.chunkPath || path.join(opts.outDir, `${sc.sceneId}.mp4`),
        timingsMs: {
          audio: Number(audioMs.toFixed(1)),
          compile: Number(compileMs.toFixed(1)),
          qaHeal: Number(qaMs.toFixed(1)),
          render: Number(renderMs.toFixed(1)),
          total: Number(totalSceneMs.toFixed(1)),
        },
        qaRes,
      });
    },
    { concurrency }
  );

  const wallMs = Number((performance.now() - tStart).toFixed(1));
  const ordered = scenes.map((s) => sceneResults.get(s.sceneId)).filter(Boolean);
  const concatManifest = writeFfmpegConcatManifest(
    ordered.map((r) => r.chunkPath),
    path.join(opts.outDir, "concat-list.txt")
  );

  const overlapSpeedup = wallMs > 0 ? Number((sequentialSumMs / wallMs).toFixed(2)) : 1.0;

  if (opts.telemetry?.store && opts.telemetry?.runId) {
    opts.telemetry.store.recordEvent(opts.telemetry.runId, {
      department: "compiler_engine",
      stage: "final",
      modelTier: "local",
      wallMs,
      notes: `streaming_scenes=${ordered.length}, concurrency=${concurrency}, speedup=${overlapSpeedup}x`,
    });
  }

  return {
    ok: queueSummary.failed === 0,
    scenesCompleted: ordered.length,
    concurrency,
    wallMs,
    sequentialEquivalentMs: Number(sequentialSumMs.toFixed(1)),
    overlapSpeedup,
    concatManifest,
    queueSummary,
    scenes: ordered,
  };
}
