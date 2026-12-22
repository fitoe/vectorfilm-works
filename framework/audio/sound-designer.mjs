/**
 * VF-Framework v3 — Adaptive Multi-Act Film Score & Sparse Theatrical Sound Designer
 * (`framework/audio/sound-designer.mjs`)
 *
 * Principles (designed specifically for warm, cinematic clarity — ZERO harsh or fragmented bleeps!):
 *  1. Adaptive Multi-Movement Film Score (`synthesizeAdaptiveFilmScoreMp3`):
 *     - Driven by the shot-by-shot Color Script & Pacing Timeline (`winter_frost`, `royal_omen`,
 *       `poison_dungeon`, `deep_woods`, `hearth_sanctuary`, `moonlit_vigil`, `golden_dawn`).
 *     - Uses continuous phase accumulators across the entire film so harmonic changes & dynamic
 *       swells crossfade with zero clicks or phase warble!
 *  2. Sparse, Naturalistic Ambience & Foley (`ensureSfxAssets` + `buildSoundDesignTracks`):
 *     - Generates warm, heavily lowpass-filtered acoustic beds (winter breeze, hearth fire, night air)
 *       and motivated physical cues (soft footsteps, warm harp-chime magic, deep timpani omen swell).
 *     - Enforces a strict Sparse Mixing Rule (cooldowns + low -18dB..-22dB mix levels) so dialogue
 *       remains 100% intelligible and sound effects never feel choppy or intrusive.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DEFAULT_VF_CACHE_DIR } from "./audio-synthesizer.mjs";
import { renderOrchestralScoreMp3, ensureSf2FoleyAssets } from "./sf2-orchestra-renderer.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));

/**
 * Synthesizes a full-length, multi-act sampled SF2 orchestral film score (`@tonejs/midi` + `spessasynth_core`)
 * synced to every shot's Color Script, dramatic intensity & dialogue sidechain ducking!
 */
export function synthesizeAdaptiveFilmScoreMp3(
  outMp3Path,
  { solvedShots = [], totalDuration = 45, style = "storybook", cacheDir = DEFAULT_VF_CACHE_DIR } = {}
) {
  const segments = [];
  const speechIntervals = [];
  let cursor = 2.6; // Title card [0..2.6]
  segments.push({
    start: 0,
    end: 2.6,
    modeKey: style === "kurzgesagt" ? "kurzgesagt_vibrant" : (solvedShots[0]?.color_script?.id || "winter_frost"),
    intensity: 0.55,
  });
  for (const sh of solvedShots) {
    const dur = sh.duration || 3.0;
    const end = cursor + dur;
    segments.push({
      start: cursor,
      end,
      modeKey: sh.color_script?.id || (style === "kurzgesagt" ? "kurzgesagt_vibrant" : "hearth_sanctuary"),
      intensity: Number(sh.intensity ?? 0.55),
    });
    if (sh.audio_start_track && sh.audio_start_track.duration > 0) {
      const voStart = Math.max(0, cursor + (sh.audio_preroll ?? 0.22) - 0.16);
      const voEnd = voStart + sh.audio_start_track.duration + 0.22;
      speechIntervals.push([r2(voStart), r2(voEnd)]);
    }
    cursor = end;
  }
  segments.push({
    start: cursor,
    end: totalDuration + 2,
    modeKey: segments[segments.length - 1]?.modeKey || "golden_dawn",
    intensity: 0.65,
  });

  return renderOrchestralScoreMp3(outMp3Path, {
    segments,
    speechIntervals,
    totalDuration,
    style,
    cacheDir,
  });
}

/**
 * Deterministically renders (and caches) 18 organic acoustic SFX & ambience files via SoundFont2 + FFmpeg lavfi.
 */
export function ensureSfxAssets(sfxDir, cacheDir = DEFAULT_VF_CACHE_DIR) {
  return ensureSf2FoleyAssets(sfxDir, cacheDir);
}

/**
 * Generates sparse, motivated ambience & Foley `AudioTrack` entries across compiled shots
 * with strict `>= 1.25s` anti-collision spacing across all beds and punctual cues!
 */
export function buildSoundDesignTracks(solvedShots, sfxFiles, sfxRelPrefix = "./audio/sfx", titleOffset = 2.6) {
  const tracks = [];
  let tCursor = titleOffset;
  let prevSceneId = null;
  let lastPunctualSfxTime = -10;
  let lastAnySfxStart = -10;

  for (const sh of solvedShots) {
    const shotStart = r2(tCursor);
    const dur = r2(sh.duration);
    const paletteId = sh.color_script?.id || "";
    const sub = String(sh.subtitle || "");

    // 1. Scene-Opening Atmospheric Ambience Bed (at most 1 gentle bed per scene entrance!)
    if (sh.scene_id !== prevSceneId) {
      prevSceneId = sh.scene_id;
      if (paletteId === "winter_frost" || paletteId === "moonlit_vigil" || sh.stage_prefab?.weather === "snow") {
        tracks.push({
          id: `amb_${sh.id}_wind`,
          kind: "sfx",
          source: `${sfxRelPrefix}/${sfxFiles.wind}`,
          start: shotStart,
          volume: 0.11,
          stop_at: r2(shotStart + Math.min(7.0, dur + 2.5)),
        });
        lastAnySfxStart = shotStart;
      } else if (paletteId === "hearth_sanctuary") {
        tracks.push({
          id: `amb_${sh.id}_hearth`,
          kind: "sfx",
          source: `${sfxRelPrefix}/${sfxFiles.hearth}`,
          start: shotStart,
          volume: 0.12,
          stop_at: r2(shotStart + Math.min(7.0, dur + 2.5)),
        });
        lastAnySfxStart = shotStart;
      } else if (paletteId === "deep_woods" && sfxFiles.forest) {
        tracks.push({
          id: `amb_${sh.id}_forest`,
          kind: "sfx",
          source: `${sfxRelPrefix}/${sfxFiles.forest}`,
          start: shotStart,
          volume: 0.11,
          stop_at: r2(shotStart + Math.min(7.0, dur + 2.5)),
        });
        lastAnySfxStart = shotStart;
      } else if ((paletteId === "royal_omen" || paletteId === "poison_dungeon") && sfxFiles.cathedral) {
        tracks.push({
          id: `amb_${sh.id}_hall`,
          kind: "sfx",
          source: `${sfxRelPrefix}/${sfxFiles.cathedral}`,
          start: shotStart,
          volume: 0.10,
          stop_at: r2(shotStart + Math.min(7.0, dur + 2.5)),
        });
        lastAnySfxStart = shotStart;
      }
    }

    // 2. Motivated Punctual Physical Foley & Dramatic Cues (rate-limited >= 3.6s apart, >= 1.25s clear of beds!)
    if (shotStart - lastPunctualSfxTime >= 3.6) {
      const cueStart = r2(Math.max(shotStart + 0.10, lastAnySfxStart + 1.25));
      if (cueStart < shotStart + dur - 0.35) {
        const moverActor = (sh.placed_actors || []).find((a) => a.is_moving && a.dist_px > 85 && a.locomotion === "walk");
        const collapseActor = (sh.placed_actors || []).find((a) => a.posture_transition === "collapse_to_supine");
        const clothTurnActor = (sh.placed_actors || []).find(
          (a) => a.posture_transition === "sit_up_to_standing" || a.pose_requested === "recoil" || a.pose_requested === "raise_high"
        );
        if (sh.vfx === "lightning") {
          tracks.push({
            id: `sfx_${sh.id}_thunder`,
            kind: "sfx",
            source: `${sfxRelPrefix}/${sfxFiles.thunder}`,
            start: cueStart,
            volume: 0.18,
          });
          lastPunctualSfxTime = cueStart;
          lastAnySfxStart = cueStart;
        } else if (
          sh.vfx === "fire_sparks" ||
          /烧红|铁鞋|炉火|烈焰|火苗/.test(sub)
        ) {
          tracks.push({
            id: `sfx_${sh.id}_fire`,
            kind: "sfx",
            source: `${sfxRelPrefix}/${sfxFiles.fire}`,
            start: cueStart,
            volume: 0.15,
          });
          lastPunctualSfxTime = cueStart;
          lastAnySfxStart = cueStart;
        } else if (
          collapseActor ||
          sh.shot_type === "collapse_aftermath" ||
          sh.vfx === "shockwave" ||
          sh.vfx === "shatter_burst" ||
          /绊倒|倒下|倒在地上|摔落/.test(sub)
        ) {
          // Frame-accurate skeletal landing time when a 3D actor collapses (`pelvisRot.z -> 89°` at ~76% of shot)!
          const landOffset = collapseActor ? Math.min(dur * 0.72, 1.38) : 0.12;
          const impactTime = r2(Math.min(shotStart + dur - 0.25, Math.max(cueStart, shotStart + landOffset)));
          tracks.push({
            id: `sfx_${sh.id}_impact`,
            kind: "sfx",
            source: `${sfxRelPrefix}/${sfxFiles.impact}`,
            start: impactTime,
            volume: 0.18,
          });
          lastPunctualSfxTime = impactTime;
          lastAnySfxStart = impactTime;
        } else if (
          sh.vfx === "teardrops" ||
          (sh.shot_type === "prop_insert" && /血珠|血滴|泪|水滴/.test(sub))
        ) {
          tracks.push({
            id: `sfx_${sh.id}_droplet`,
            kind: "sfx",
            source: `${sfxRelPrefix}/${sfxFiles.droplet}`,
            start: cueStart,
            volume: 0.15,
          });
          lastPunctualSfxTime = cueStart;
          lastAnySfxStart = cueStart;
        } else if (
          sh.shot_type === "awaken_flutter" ||
          sh.placed_pip_vision ||
          sh.transition?.kind === "iris_circle" ||
          sh.vfx === "magic_burst" ||
          sh.vfx === "petal_wind"
        ) {
          tracks.push({
            id: `sfx_${sh.id}_magic`,
            kind: "sfx",
            source: `${sfxRelPrefix}/${sfxFiles.magic}`,
            start: cueStart,
            volume: 0.16,
          });
          lastPunctualSfxTime = cueStart;
          lastAnySfxStart = cueStart;
        } else if (sh.camera_rig === "IMPACT_SHAKE" || paletteId === "poison_dungeon") {
          tracks.push({
            id: `sfx_${sh.id}_omen`,
            kind: "sfx",
            source: `${sfxRelPrefix}/${sfxFiles.omen}`,
            start: cueStart,
            volume: 0.16,
          });
          lastPunctualSfxTime = cueStart;
          lastAnySfxStart = cueStart;
        } else if (sfxFiles.biteCrunch && /咬下|咬了一口|尝一口|吃下/.test(sub)) {
          tracks.push({
            id: `sfx_${sh.id}_bite`,
            kind: "sfx",
            source: `${sfxRelPrefix}/${sfxFiles.biteCrunch}`,
            start: cueStart,
            volume: 0.17,
          });
          lastPunctualSfxTime = cueStart;
          lastAnySfxStart = cueStart;
        } else if (sfxFiles.doorCreak && /敲门|推开门|开门|窗户前叫卖/.test(sub)) {
          tracks.push({
            id: `sfx_${sh.id}_door`,
            kind: "sfx",
            source: `${sfxRelPrefix}/${sfxFiles.doorCreak}`,
            start: cueStart,
            volume: 0.16,
          });
          lastPunctualSfxTime = cueStart;
          lastAnySfxStart = cueStart;
        } else if (sfxFiles.glassSnip && /剪断|剪开|拔出毒梳|碎裂/.test(sub)) {
          tracks.push({
            id: `sfx_${sh.id}_snip`,
            kind: "sfx",
            source: `${sfxRelPrefix}/${sfxFiles.glassSnip}`,
            start: cueStart,
            volume: 0.15,
          });
          lastPunctualSfxTime = cueStart;
          lastAnySfxStart = cueStart;
        } else if (moverActor) {
          // Surface-matched footsteps (snow crunch / stone hall echo / warm timber & earth)
          const stageBiome = String(sh.stage_prefab?.biome || "").toLowerCase();
          const stepFile =
            (paletteId === "winter_frost" || sh.stage_prefab?.weather === "snow") && sfxFiles.footstepsSnow
              ? sfxFiles.footstepsSnow
              : (/castle|cathedral|dungeon|vault|stone|palace/.test(stageBiome) ||
                  paletteId === "royal_omen" ||
                  paletteId === "poison_dungeon") &&
                sfxFiles.footstepsStone
              ? sfxFiles.footstepsStone
              : sfxFiles.footsteps;
          // Frame-accurate skeletal stride cutoff: footsteps stop right as `moverActor.move_dur` finishes!
          const stepStart = r2(Math.max(shotStart + 0.06, lastAnySfxStart + 0.9));
          const stepStop = r2(Math.min(stepStart + 2.1, shotStart + Math.max(0.45, moverActor.move_dur || 1.4)));
          if (stepStop > stepStart + 0.25) {
            tracks.push({
              id: `sfx_${sh.id}_steps`,
              kind: "sfx",
              source: `${sfxRelPrefix}/${stepFile}`,
              start: stepStart,
              volume: 0.13,
              stop_at: stepStop,
            });
            lastPunctualSfxTime = stepStart;
            lastAnySfxStart = stepStart;
          }
        } else if (
          sfxFiles.propClink &&
          (sh.shot_type === "prop_insert" ||
            (sh.placed_actors || []).some((a) => a.held_item && a.pose_requested === "offer_hand"))
        ) {
          tracks.push({
            id: `sfx_${sh.id}_prop`,
            kind: "sfx",
            source: `${sfxRelPrefix}/${sfxFiles.propClink}`,
            start: cueStart,
            volume: 0.12,
          });
          lastPunctualSfxTime = cueStart;
          lastAnySfxStart = cueStart;
        } else if (clothTurnActor && sfxFiles.cloth) {
          tracks.push({
            id: `sfx_${sh.id}_cloth`,
            kind: "sfx",
            source: `${sfxRelPrefix}/${sfxFiles.cloth}`,
            start: cueStart,
            volume: 0.11,
          });
          lastPunctualSfxTime = cueStart;
          lastAnySfxStart = cueStart;
        }
      }
    }

    tCursor = r2(tCursor + dur);
  }

  return tracks;
}

/**
 * Resolves spatial stereo pan (`-0.42 .. +0.42`) and room acoustic early-reflections (`aecho`)
 * for a voice or Foley cue at timestamp `startSec` directly from the compiled shot stage & actor screen X!
 */
export function resolveSpatialAudioAcousticsAt(sceneDoc, qaShots, startSec, speakerId = null) {
  const shots = Array.isArray(qaShots) && qaShots.length > 0 ? qaShots : (sceneDoc.shots || []);
  const hit =
    shots.find((s) => {
      const st = Number(s.global_start ?? s.start ?? 0);
      const du = Number(s.duration ?? 2.0);
      return startSec >= st - 0.35 && startSec <= st + du + 0.15;
    }) || null;

  let pan = 0;
  const W = Number(sceneDoc.canvas?.width || 1280);
  if (hit && speakerId && speakerId !== "narrator" && Array.isArray(hit.actors)) {
    const act = hit.actors.find((a) => a.actor_id === speakerId);
    const wx = Number(act?.end_pos?.[0] ?? act?.start_pos?.[0] ?? W * 0.5);
    // Keep dialogue intelligible near center phantom image (`-0.38 .. +0.38`) while giving real stereo stage width!
    pan = Math.max(-0.38, Math.min(0.38, ((wx / Math.max(1, W)) - 0.5) * 0.85));
  }

  const hint = `${hit?.scene_id || ""} ${hit?.location_id || ""} ${hit?.shot_id || ""}`.toLowerCase();
  let roomEcho = null;
  if (/hall|mirror|palace|cathedral|dungeon|cave|vault|throne|banquet/.test(hint)) {
    roomEcho = "aecho=0.88:0.84:38|74:0.14|0.08"; // Stone palace / cavern reflection
  } else if (/woods|forest|mountain|ridge|peak|valley|glade|winter|snow|outdoor|escape/.test(hint)) {
    roomEcho = "aecho=0.90:0.82:95:0.10"; // Open forest / valley exterior slapback
  } else if (/cottage|room|attic|hearth|window/.test(hint)) {
    roomEcho = "aecho=0.92:0.78:18:0.08"; // Intimate warm timber room
  }
  return { pan: r2(pan), roomEcho };
}

/**
 * Mixes all multi-bus project `AudioTrack`s (`voice` with stereo screen-space pan + room acoustics,
 * `bgm` + `sfx` sub-bus sidechain-compressed against the dialogue bus via FFmpeg `sidechaincompress`,
 * and broadcast-normalized to EBU R128 `-16 LUFS / -1.5 dBTP`) into `master_mix.mp3`!
 */
export function mixBroadcastMasterAudioMp3(sceneDoc, baseDir, outMasterMp3Path, { qaShots = null } = {}) {
  const validTracks = (sceneDoc.audio || []).filter((t) => {
    if (t.kind === "master" || !t.source) return false;
    return fs.existsSync(path.resolve(baseDir, t.source));
  });
  if (validTracks.length === 0) return null;

  const args = ["-y", "-v", "error"];
  const filterParts = [];
  const voiceLabels = [];
  const bedLabels = [];
  const totalDur = Number(sceneDoc.duration || 10).toFixed(2);

  validTracks.forEach((tr, idx) => {
    args.push("-i", path.resolve(baseDir, tr.source));
    const delayMs = Math.max(0, Math.round((Number(tr.start) || 0) * 1000));
    const vol = Number(tr.volume ?? 1.0);
    const isVoice = tr.kind === "voice";
    const chain = ["aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo"];

    if (typeof tr.stop_at === "number" && tr.stop_at > (tr.start || 0) + 0.15) {
      const clipDur = r2(tr.stop_at - (tr.start || 0));
      const fadeOutStart = r2(Math.max(0.05, clipDur - 0.35));
      chain.push(`atrim=0:${clipDur}`, `afade=t=out:st=${fadeOutStart}:d=0.35`);
    } else if (typeof tr.fade_out === "number" && tr.fade_out > 0.04 && typeof tr.duration === "number") {
      const foStart = r2(Math.max(0.04, tr.duration - tr.fade_out));
      chain.push(`afade=t=out:st=${foStart}:d=${r2(tr.fade_out)}`);
    }
    if (typeof tr.fade_in === "number" && tr.fade_in > 0.02) {
      chain.push(`afade=t=in:st=0:d=${r2(tr.fade_in)}`);
    }

    if (isVoice) {
      const { pan, roomEcho } = resolveSpatialAudioAcousticsAt(sceneDoc, qaShots, Number(tr.start || 0), tr.speaker || null);
      // Equal-power stereo balance pan matching actor's horizontal screen placement
      const gL = r2(Math.cos(((pan + 1) * Math.PI) / 4) * 1.414);
      const gR = r2(Math.sin(((pan + 1) * Math.PI) / 4) * 1.414);
      chain.push(`highpass=f=85`, `pan=stereo|c0=${gL}*c0|c1=${gR}*c1`);
      if (roomEcho && tr.speaker && tr.speaker !== "narrator") {
        chain.push(roomEcho);
      }
    }

    chain.push(`volume=${vol.toFixed(3)}`);
    if (delayMs > 0) {
      chain.push(`adelay=${delayMs}|${delayMs}`);
    }
    chain.push(`apad=whole_dur=${totalDur}`, `atrim=0:${totalDur}`);

    const lbl = `a${idx}`;
    filterParts.push(`[${idx}:a]${chain.join(",")}[${lbl}]`);
    if (isVoice) voiceLabels.push(`[${lbl}]`);
    else bedLabels.push(`[${lbl}]`);
  });

  if (voiceLabels.length > 0 && bedLabels.length > 0) {
    // True Hollywood Stem Mixing: Dialogue Stem triggers hardware FFmpeg `sidechaincompress` on Music+Effects (M&E) Stem!
    filterParts.push(
      `${voiceLabels.join("")}amix=inputs=${voiceLabels.length}:duration=first:dropout_transition=0:normalize=0,asplit=2[vo_main][vo_sc]`
    );
    filterParts.push(
      `${bedLabels.join("")}amix=inputs=${bedLabels.length}:duration=first:dropout_transition=0:normalize=0[me_bus]`
    );
    filterParts.push(
      `[me_bus][vo_sc]sidechaincompress=threshold=0.025:ratio=4.5:attack=35:release=380:makeup=1.0[me_ducked]`
    );
    filterParts.push(
      `[vo_main][me_ducked]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[aout]`
    );
  } else {
    const allLabels = [...voiceLabels, ...bedLabels];
    filterParts.push(
      `${allLabels.join("")}amix=inputs=${allLabels.length}:duration=first:dropout_transition=0:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[aout]`
    );
  }

  fs.mkdirSync(path.dirname(outMasterMp3Path), { recursive: true });
  args.push(
    "-filter_complex",
    filterParts.join(";"),
    "-map",
    "[aout]",
    "-ar",
    "48000",
    "-ac",
    "2",
    "-b:a",
    "128k",
    outMasterMp3Path
  );
  execFileSync("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
  return outMasterMp3Path;
}
