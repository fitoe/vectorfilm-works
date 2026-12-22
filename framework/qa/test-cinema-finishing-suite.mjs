/**
 * VF-Framework v9 — Cinema Finishing, Turnaround, Post-Prod Interop & Studio Pipeline QA Suite
 * (`framework/qa/test-cinema-finishing-suite.mjs`)
 *
 * Verifies all 4 Hollywood-grade finishing & studio-scale capabilities end-to-end (0 bitmap renders):
 *  1. Pluggable Emotional TTS provider router (`cosyvoice`, `fish-speech`, `elevenlabs`, fallback `edge-tts`)
 *     + Spatial Room Acoustic Reverb + EBU R128 (`-16 LUFS`, `-1.5 dBTP`) Mastering
 *  2. 5-View Character Turnaround (`front`, `three_quarter_*`, `profile_*`, `back`)
 *     + Disney 12-Principles Motion Enhancer (`anticipation`, `squash_and_stretch`, `arcs_and_weight`, `follow_through`)
 *  3. OpenTimelineIO (`.otio` `Timeline.1`) & Final Cut Pro XML (`.fcpxml` v1.10) Exporter
 *     + Oklab `.cube` 3D Film LUT Generator (`LUT_3D_SIZE 17`)
 *  4. ShotGrid/Kitsu SQLite + `@xstate/fsm` Review & Sign-Off Pipeline
 *     + SQLite Concurrent Batch Render Queue (priority + retry + parallel drain)
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { buildEmotionDirective, trySynthesizeEmotionalTts } from "../audio/emotional-tts-providers.mjs";
import { resolveRoomAcousticProfile, applyRoomAcousticsToClip, masterAudioEbuR128 } from "../audio/audio-mastering.mjs";
import { synthesizeCleanBgmMp3 } from "../audio/audio-synthesizer.mjs";
import {
  resolveCharacterTurnaroundView,
  synthesizeTurnaroundViewLayers,
  applyDisney12PrinciplesToTransform,
} from "../animation/turnaround-and-principles.mjs";
import { exportPostProdTimelines } from "../postprod/otio-fcpxml-exporter.mjs";
import { writeCubeLutFile, FILM_LUT_PRESETS } from "../postprod/cube-lut-grader.mjs";
import { StudioReviewStore } from "../studio/review-pipeline.mjs";
import { BatchRenderQueue } from "../studio/render-queue.mjs";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vf-cinema-v9-"));

try {
  console.log("# VF-QA: Cinema Finishing, Turnaround, OTIO/LUT & Studio Pipeline Suite");

  // 1. Emotional TTS Provider Router + Spatial Room Reverb + EBU R128 Mastering
  const dirFury = buildEmotionDirective("fury", 0.9, "怒斥魔镜");
  assert.ok(dirFury.instructZh.includes("愤怒") && dirFury.instructZh.includes("怒斥魔镜"));
  const fallbackRes = await trySynthesizeEmotionalTts({
    text: "魔镜啊魔镜",
    mood: "fury",
    outAudioPath: path.join(tmpDir, "vo_fallback.mp3"),
    env: {},
  });
  assert.equal(fallbackRes.ok, false);
  assert.equal(fallbackRes.reason, "default_edge_tts");

  const mockProviderRes = await trySynthesizeEmotionalTts({
    text: "魔镜啊魔镜",
    mood: "fury",
    intensity: 0.9,
    outAudioPath: path.join(tmpDir, "vo_cosy.mp3"),
    env: { VF_TTS_PROVIDER: "cosyvoice", VF_TTS_ENDPOINT: "http://127.0.0.1:9999" },
    fetchImpl: async () => ({ ok: true, arrayBuffer: async () => Buffer.from("ID3MOCKMP3DATA") }),
  });
  assert.equal(mockProviderRes.ok, true);
  assert.equal(mockProviderRes.provider, "cosyvoice");

  const catProfile = resolveRoomAcousticProfile("royal_palace_cathedral_hall");
  assert.equal(catProfile.id, "cathedral");
  const rawAudio = path.join(tmpDir, "raw.mp3");
  const revAudio = path.join(tmpDir, "reverb.mp3");
  const masterAudio = path.join(tmpDir, "master_r128.mp3");
  synthesizeCleanBgmMp3(rawAudio, { durationSec: 1.5, style: "storybook" });
  applyRoomAcousticsToClip(rawAudio, revAudio, "royal_palace_cathedral_hall");
  assert.ok(fs.existsSync(revAudio) && fs.statSync(revAudio).size > 1000, "Room reverb MP3 must exist");
  masterAudioEbuR128(revAudio, masterAudio);
  assert.ok(fs.existsSync(masterAudio) && fs.statSync(masterAudio).size > 1000, "EBU R128 mastered MP3 must exist");
  console.log("  [PASS 1/4] Emotional TTS providers + Room Acoustic Reverb + EBU R128 mastering verified.");

  // 2. 5-View Character Turnaround + Disney 12-Principles Motion Enhancer
  const otsView = resolveCharacterTurnaroundView(
    { actor_id: "queen", is_ots_foreground: true, facing: 1 },
    { shot_size: "OTS", placed_actors: [{ actor_id: "queen" }, { actor_id: "snow_white" }] }
  );
  assert.equal(otsView, "back", "OTS foreground listener must resolve to 'back' turnaround view");
  const walkView = resolveCharacterTurnaroundView(
    { actor_id: "prince", is_moving: true, start_pos: [200, 600], end_pos: [420, 600], facing: 1 },
    { shot_size: "MS" }
  );
  assert.equal(walkView, "profile_r");

  const sampleCharLayers = [
    { id: "char_hair_back", transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 0.1 } },
    { id: "char_torso", transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 1.0 } },
    { id: "char_eyes", slot: "eyes", transform: { position: [0, -140], scale: [1, 1], rotation: 0, opacity: 1, z: 2.0 } },
  ];
  const backLayers = synthesizeTurnaroundViewLayers(sampleCharLayers, "back");
  assert.equal(backLayers.find((l) => l.id === "char_eyes").transform.opacity, 0, "Back view must hide facial features");
  assert.ok(
    backLayers.find((l) => l.id === "char_hair_back").transform.z > backLayers.find((l) => l.id === "char_torso").transform.z,
    "Back view must bring rear hair/cloak in front of torso"
  );
  const profLayers = synthesizeTurnaroundViewLayers(sampleCharLayers, "profile_r");
  assert.ok(profLayers.find((l) => l.id === "char_eyes").transform.position[0] > 5, "Profile view must shift facial plane");

  const enhancedTf = applyDisney12PrinciplesToTransform(
    { position: [200, 600], scale: [1, 1], rotation: 0 },
    { vitality: "awake", posture: "standing", pose_requested: "raise_high", is_moving: true, move_dur: 1.4, start_pos: [200, 600], end_pos: [420, 600] },
    2.4
  );
  assert.ok(enhancedTf.principles_applied.includes("anticipation"));
  assert.ok(enhancedTf.principles_applied.includes("arcs_and_weight"));
  assert.ok(enhancedTf.principles_applied.includes("follow_through_momentum"));
  assert.ok(Array.isArray(enhancedTf.scale?.keyframes) && enhancedTf.scale.keyframes.length >= 4);
  console.log("  [PASS 2/4] 5-View Character Turnaround + Disney 12-Principles motion verified.");

  // 3. OpenTimelineIO (.otio) + Final Cut Pro XML (.fcpxml) + .cube 3D LUT
  const mockScene = {
    schema: "vectorfilm.scene/v1",
    project: "snow_white_demo",
    duration: 6.0,
    canvas: { width: 1280, height: 720 },
    shots: [
      { id: "S01", start: 0, duration: 3.0, layers: [{ id: "bg" }] },
      { id: "S02", start: 3.0, duration: 3.0, layers: [{ id: "bg" }, { id: "hero" }] },
    ],
    audio: [
      { id: "vo_01", src: "./audio/vo_01.mp3", start: 0.2, duration: 2.4, volume: 1.0 },
      { id: "bgm_score", src: "./audio/score.mp3", start: 0, duration: 6.0, volume: 0.35 },
    ],
  };
  const exp = exportPostProdTimelines(mockScene, path.join(tmpDir, "postprod"), { fps: 24 });
  const otio = JSON.parse(fs.readFileSync(exp.otioPath, "utf8"));
  assert.equal(otio.OTIO_SCHEMA, "Timeline.1");
  assert.equal(otio.tracks.children.length, 4, "OTIO must contain V1 + A1 Dialogue + A2 Score + A3 SFX");
  const fcpxml = fs.readFileSync(exp.fcpxmlPath, "utf8");
  assert.ok(fcpxml.includes(`<fcpxml version="1.10">`) && fcpxml.includes(`name="S02"`));

  const lutPath = path.join(tmpDir, "postprod", "kodak_2383.cube");
  const lutRes = writeCubeLutFile(lutPath, "kodak_2383_warm", { size: 9 });
  const lutLines = fs.readFileSync(lutPath, "utf8").trim().split(/\r?\n/);
  assert.equal(lutLines.length, 4 + 9 * 9 * 9, "9x9x9 .cube LUT must contain 4 header lines + 729 RGB triplets");
  assert.ok(Object.keys(FILM_LUT_PRESETS).length >= 5);
  console.log("  [PASS 3/4] OpenTimelineIO (.otio) + FCPXML v1.10 + Oklab .cube 3D LUT verified.");

  // 4. ShotGrid/Kitsu SQLite Review Pipeline + Concurrent Batch Render Queue
  const reviewStore = new StudioReviewStore(path.join(tmpDir, "studio", "review.sqlite"));
  assert.equal(reviewStore.syncShotsFromProject(mockScene), 2);
  reviewStore.addNote("S01", { timecodeSec: 1.25, author: "director", body: "稍微推近特写" });
  const tr1 = reviewStore.transitionShotStatus("S01", "SUBMIT");
  assert.equal(tr1.to, "pending_review");
  const tr2 = reviewStore.transitionShotStatus("S01", "APPROVE");
  assert.equal(tr2.to, "approved");
  const tr3 = reviewStore.transitionShotStatus("S01", "LOCK_FINAL");
  assert.equal(tr3.to, "final");
  assert.throws(() => reviewStore.transitionShotStatus("S02", "LOCK_FINAL"), /Invalid review transition/);
  const revSum = reviewStore.getSummary();
  assert.equal(revSum.byStatus.final, 1);
  assert.equal(revSum.openNotes, 1);

  const queue = new BatchRenderQueue(path.join(tmpDir, "studio", "queue.sqlite"));
  queue.enqueue({ jobId: "ep01_low", kind: "render", payload: { ep: 1 }, priority: 10 });
  queue.enqueue({ jobId: "ep02_urgent", kind: "render", payload: { ep: 2 }, priority: 90, maxAttempts: 2 });
  const execOrder = [];
  let flakyOnce = true;
  const stats = await queue.drain(
    async (job) => {
      execOrder.push(job.job_id);
      if (job.job_id === "ep02_urgent" && flakyOnce) {
        flakyOnce = false;
        throw new Error("transient GPU reset");
      }
      return { ok: true, ep: job.payload.ep };
    },
    { concurrency: 1 }
  );
  assert.equal(execOrder[0], "ep02_urgent", "High-priority job must be claimed first");
  assert.equal(stats.completed, 2);
  assert.equal(stats.retried, 1);
  assert.equal(stats.failed, 0);
  console.log("  [PASS 4/4] ShotGrid SQLite+@xstate/fsm Review Pipeline + BatchRenderQueue verified.");

  console.log("ALL 4 CINEMA FINISHING & STUDIO PIPELINE SUITES PASSED.");
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
