/**
 * Department 5: Sound & Music — 3-Bus Cinema Audio (`studio/departments/05-sound.mjs`)
 *
 * Beat-only synthesis:
 *   - ONLY dialogue/narration beats receive Edge-TTS + Visemes (silent beats stay 100% silent!)
 *   - Synthesizes continuous emotional orchestral BGM with sidechain auto-ducking
 *   - Automatically pads beat & shot durations so speech is never clipped
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { VF_AUDIO_PIPELINE, WORKS_ROOT } from "../../scripts/engine.mjs";

export async function runSoundDepartment(ctx) {
  if (ctx.skipAudio) {
    return { summary: "Audio skipped (--no-audio)", outputs: [] };
  }

  const beatsDoc = JSON.parse(fs.readFileSync(ctx.paths.beats, "utf8"));
  const shootDoc = JSON.parse(fs.readFileSync(ctx.paths.shoot, "utf8"));
  const audioDir = ctx.dirs.audio;
  fs.mkdirSync(audioDir, { recursive: true });

  // Build 1-shot-per-beat helper JSON (ONLY spoken beats get dialogue entries!)
  let tCursor = 0;
  const helperShots = [];
  for (const beat of beatsDoc.beats) {
    const dur = Number(beat.duration || 3.0);
    const hasSpeech =
      (beat.kind === "dialogue" || beat.kind === "narration") &&
      beat.text &&
      beat.text.trim().length > 0;
    const mappedSpeaker = beat.speaker === "huntsman" ? "prince" : beat.speaker || "narrator";
    helperShots.push({
      id: beat.id,
      start: Number(tCursor.toFixed(2)),
      duration: dur,
      speaker: mappedSpeaker,
      ...(hasSpeech ? { dialogue: [{ speaker: mappedSpeaker, text: beat.text.trim(), delay: 0.15 }] } : {}),
      layers: [],
    });
    tCursor += dur;
  }

  const helperPath = path.join(audioDir, "_tts-helper.json");
  fs.writeFileSync(
    helperPath,
    JSON.stringify(
      {
        schema: "vectorfilm.scene/v0",
        project: ctx.project,
        canvas: { width: 1280, height: 720 },
        shots: helperShots,
      },
      null,
      2
    ),
    "utf8"
  );

  const res = spawnSync(process.execPath, [VF_AUDIO_PIPELINE, helperPath, "--out-dir", audioDir], {
    cwd: WORKS_ROOT,
    stdio: "inherit",
    env: process.env,
  });
  if (res.status !== 0) {
    throw new Error(`Dept 05-sound failed running vf-audio-pipeline.mjs (exit ${res.status})`);
  }

  const enriched = JSON.parse(fs.readFileSync(helperPath, "utf8"));
  const audioEntries = enriched.audio || [];
  const relFromBeats = (fname) => path.relative(ctx.dirs.story, path.join(audioDir, fname)).replace(/\\/g, "/");

  // Bind BGM track
  const bgmEntry = audioEntries.find(
    (a) => String(a.id || "").includes("bgm") || a.role === "bgm" || a.kind === "bgm"
  );
  if (bgmEntry) {
    const bgmFile = path.basename(bgmEntry.source || bgmEntry.src || "bgm_score.mp3");
    beatsDoc.bgm_tracks = [
      {
        id: "bgm_main",
        label: "VF-Studio Orchestral Score",
        source: relFromBeats(bgmFile),
        start: 0,
        duration: Number(bgmEntry.duration || tCursor),
        volume: 0.36,
        duck_volume: 0.14,
        duck_attack: 0.2,
        duck_release: 0.45,
      },
    ];
  }

  // Bind per-beat dialogue MP3s + visemes + expand durations if needed
  const durationByBeat = new Map();
  let dialogueTracks = 0;
  for (const beat of beatsDoc.beats) {
    if (beat.kind !== "dialogue" && beat.kind !== "narration") continue;
    const match = audioEntries.find(
      (a) =>
        (a.id && a.id.includes(beat.id)) ||
        (a.shot_id && a.shot_id === beat.id) ||
        (a.source && path.basename(a.source).includes(beat.id))
    );
    if (!match) continue;
    const mp3Name = path.basename(match.source || match.src);
    const spokenDur = Number(match.duration || beat.duration);
    const paddedDur = Number(Math.max(beat.duration, spokenDur + 0.65).toFixed(2));
    beat.duration = paddedDur;
    durationByBeat.set(beat.id, paddedDur);
    beat.audio = {
      id: `vo_${beat.id}`,
      source: relFromBeats(mp3Name),
      duration: spokenDur,
      volume: 1.0,
      offset_in_beat: 0.18,
      ...(Array.isArray(match.visemes) && match.visemes.length > 0 ? { visemes: match.visemes } : {}),
    };
    dialogueTracks++;
  }

  for (const shot of shootDoc.shots || []) {
    const primaryBeat = shot.subtitle?.beat_id || (shot.beat_refs || [])[0];
    if (primaryBeat && durationByBeat.has(primaryBeat)) {
      shot.duration = Math.max(shot.duration, durationByBeat.get(primaryBeat));
    }
  }

  fs.writeFileSync(ctx.paths.beats, JSON.stringify(beatsDoc, null, 2), "utf8");
  fs.writeFileSync(ctx.paths.shoot, JSON.stringify(shootDoc, null, 2), "utf8");
  try { fs.unlinkSync(helperPath); } catch {}

  const silentCount = beatsDoc.beats.filter((b) => b.kind === "action_silent").length;
  return {
    summary: `${dialogueTracks} voice tracks + visemes | ${silentCount} pure silent beats preserved | orchestral BGM`,
    outputs: [ctx.dirs.audio],
  };
}
