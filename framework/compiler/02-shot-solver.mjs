/**
 * VF-Framework v2 — Stage 2: Cinema Tension-Driven Montage & Audio-Visual Decoupling Solver
 * (`framework/compiler/02-shot-solver.mjs`)
 *
 * True Cinema Editorial Grammar (NEVER mechanical 1-sentence-1-shot AND NEVER arbitrary fixed shot quotas):
 *  - Decouples Audio Clips (continuous voice tracks) from Visual Shots (editorial cuts).
 *  - Determines shot count & duration organically from DRAMATIC NECESSITY & PACING CURVE:
 *     1. Contemplative / Lyrical / Vigil beats -> Hold 1 breathing long take (`STILL_CONTEMPLATION`, `CRANE_DOWN`, `ISOLATION_PULL_OUT`).
 *     2. Multi-clause Spatial / Action Narration -> Decomposes along natural clause turns into 2–3 visual shots
 *        (e.g. `ELS` Panorama/Crane -> `MS` Lateral Track -> `OTS` Reveal) while narration plays seamlessly across cuts!
 *     3. Dramatic 2-Person Dialogue -> Cuts at emotional turns to Listener Silent Reaction `CU` (L-cut voice continues!)
 *        or escalates `TWO_SHOT` -> `OTS` -> `MCU` -> `CU` obeying the 30° rule.
 *     4. Physical State Transitions (`collapse` into coma / `awaken` from slumber) -> Automatically inserts
 *        motivated silent visual cinema beats (e.g. 1.7s `CU` eye-flutter awakening inside the crystal coffin,
 *        or 1.5s `ISOLATION_PULL_OUT` collapse aftermath)!
 *
 * 100% Zero character-name or story-name hardcoding.
 */

import { normalizeOrInferVfx } from "../vfx/vfx-library.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));
const r3 = (n) => Number(Number(n).toFixed(3));

const RE_ACTION_URGENT = /逃|奔跑|惊恐|荆棘|追|毒|雷|闪|怒|咆哮|破碎|颤抖|刺|黑暗/;
const RE_DRAMATIC_TURN = /但|然而|可是|却|不可能|绝不|竟然|原来|终于/;
const RE_HAND_DETAIL = /双手|手指|指间|尝一尝|尝一口|咬下|递给|接过|握紧|抓紧|抽出一根|擦亮/;
const RE_DEPTH_TRAVEL = /深处|远道而来|穿过重重|穿越|越过|一步步|蹒跚|徘徊/;
const RE_BREATH_PAUSE = /倒在|沉睡|长眠|睁开.{0,4}双眼|苏醒|寂静无声|永恒/;

function splitChineseClauses(text) {
  const clean = String(text || "").trim();
  if (!clean) return [];
  const parts = [];
  let buf = "";
  for (let i = 0; i < clean.length; i++) {
    buf += clean[i];
    if (/[，。；！？…]/.test(clean[i])) {
      // Merge ellipsis or double punctuation
      while (i + 1 < clean.length && /[。！？…”’」』.]/.test(clean[i + 1])) {
        buf += clean[++i];
      }
      if (buf.trim().length >= 5) {
        parts.push(buf.trim());
        buf = "";
      }
    }
  }
  if (buf.trim()) {
    if (parts.length > 0 && buf.trim().length < 5) {
      parts[parts.length - 1] += buf.trim();
    } else {
      parts.push(buf.trim());
    }
  }
  return parts.length > 0 ? parts : [clean];
}

/**
 * Groups clauses into `targetGroups` balanced segments (2 or 3) proportional to character count.
 */
function partitionClauses(clauses, targetGroups, totalDur) {
  if (clauses.length <= 1 || targetGroups <= 1) {
    return [{ text: clauses.join(""), duration: totalDur, offset: 0 }];
  }
  const groups = Math.min(targetGroups, clauses.length);
  const totalChars = Math.max(1, clauses.reduce((s, c) => s + c.length, 0));
  const buckets = [];
  let cursorIdx = 0;

  for (let g = 0; g < groups; g++) {
    if (g === groups - 1) {
      buckets.push(clauses.slice(cursorIdx).join(""));
      break;
    }
    const idealChars = totalChars / groups;
    let acc = 0;
    let take = 0;
    while (cursorIdx + take < clauses.length - (groups - 1 - g)) {
      acc += clauses[cursorIdx + take].length;
      take++;
      if (acc >= idealChars * 0.78) break;
    }
    buckets.push(clauses.slice(cursorIdx, cursorIdx + Math.max(1, take)).join(""));
    cursorIdx += Math.max(1, take);
  }

  let tOffset = 0;
  return buckets.map((segText, idx) => {
    const ratio = segText.length / totalChars;
    const segDur = idx === buckets.length - 1
      ? r2(Math.max(1.4, totalDur - tOffset))
      : r2(Math.max(1.6, totalDur * ratio));
    const entry = { text: segText, duration: segDur, offset: r2(tOffset) };
    tOffset = r2(tOffset + segDur);
    return entry;
  });
}

function enforce30DegreeProgression(proposedSize, proposedSubject, prevShot) {
  if (!prevShot) return proposedSize;
  if (prevShot.shot_size === proposedSize && prevShot.primary_subject === proposedSubject) {
    if (proposedSize === "MCU") return "CU";
    if (proposedSize === "MS") return "MCU";
    if (proposedSize === "TWO_SHOT") return "OTS";
    if (proposedSize === "OTS") return "MCU";
    if (proposedSize === "WS") return "MS";
    if (proposedSize === "CU") return "MCU";
    if (proposedSize === "ELS") return "WS";
    if (proposedSize === "DETAIL_HANDS") return "CU";
  }
  return proposedSize;
}

function chooseCameraRig({ shotType, shotSize, mood, intensity, isMoving, isFinale, pacing, turnIdx }) {
  const m = String(mood || "").toLowerCase();
  const isOminous = m.includes("ominous") || m.includes("fury") || m.includes("poison") || m.includes("menace") || m.includes("dark");
  const isContemplative = pacing === "contemplative" || m.includes("vigil") || m.includes("calm");

  if (isFinale) return { rig: "CRANE_UP_FINALE", amount: 0.14 };
  if (isMoving || shotType === "tracking_move") return { rig: "LATERAL_TRACK", amount: 0.12 };
  if (shotType === "awaken_flutter") return { rig: "DRAMATIC_PUSH_CU", amount: 0.16 };
  if (shotType === "collapse_aftermath") return { rig: "ISOLATION_PULL_OUT", amount: 0.20 };
  if (shotType === "prop_insert") return isOminous ? { rig: "DUTCH_MENACE", amount: 0.14 } : { rig: "DRAMATIC_PUSH_CU", amount: 0.12 };
  if (isOminous && intensity >= 0.80) {
    return shotSize === "CU" ? { rig: "IMPACT_SHAKE", amount: 0.14 } : { rig: "DUTCH_MENACE", amount: 0.11 };
  }
  if (shotSize === "ELS") {
    return turnIdx % 2 === 0 ? { rig: "CRANE_DOWN", amount: 0.10 } : { rig: "PANORAMA_SCAN", amount: 0.10 };
  }
  if (isContemplative && intensity <= 0.48) {
    return shotSize === "WS" ? { rig: "ISOLATION_PULL_OUT", amount: 0.08 } : { rig: "STILL_CONTEMPLATION", amount: 0.03 };
  }
  if (shotSize === "DETAIL_HANDS") return { rig: "DRAMATIC_PUSH_CU", amount: 0.12 };
  if (shotSize === "OTS") return { rig: "OTS_RACK_PAN", amount: 0.09 };
  if (shotSize === "CU" || (shotSize === "MCU" && intensity >= 0.75)) return { rig: "DRAMATIC_PUSH_CU", amount: 0.15 };
  if (shotSize === "TWO_SHOT") return { rig: "PANORAMA_SCAN", amount: 0.07 };
  return { rig: "DRAMATIC_PUSH_CU", amount: 0.09 };
}

export function solveCinemaShots(story, audioLineMap) {
  const shots = [];
  let shotIndex = 1;
  const nextId = () => `S${String(shotIndex++).padStart(2, "0")}`;
  const allCast = story.cast || [];

  for (let scIdx = 0; scIdx < (story.scenes || []).length; scIdx++) {
    const scene = story.scenes[scIdx];
    let dialogueTurnInScene = 0;

    for (let bIdx = 0; bIdx < (scene.beats || []).length; bIdx++) {
      const beat = scene.beats[bIdx];
      const audioMeta = audioLineMap.get(beat.id) || null;
      const isFirstInScene = bIdx === 0;
      const prevShot = () => (shots.length > 0 ? shots[shots.length - 1] : null);

      const text = String(beat.text || "");
      const hasBreathPause = RE_BREATH_PAUSE.test(text) || beat.kind === "finale" || beat.pacing === "contemplative";
      const preRoll = audioMeta ? (isFirstInScene ? 0.42 : 0.24) : 0;
      const postHold = audioMeta ? (hasBreathPause ? 1.25 : 0.42) : 0;
      const totalDur = audioMeta
        ? r2(Math.max(beat.min_duration || 2.2, preRoll + audioMeta.duration + postHold))
        : r2(beat.duration || 2.4);

      const actorSpecs = (beat.actors || []).map((a) => ({
        ...a,
        ...(RE_DEPTH_TRAVEL.test(text) && (a.move_to || beat.kind === "enter") ? { depth_travel: true } : {}),
      }));
      const actorIds = actorSpecs.map((a) => a.id);

      // Detect absent cast member referenced by name in dialogue/vision -> Picture-in-Picture Vision!
      const absentMentioned = allCast.find(
        (c) => c.name && text.includes(c.name) && !actorIds.includes(c.id)
      );
      const pipVision = absentMentioned
        ? { actor_id: absentMentioned.id, prefab_id: absentMentioned.prefab }
        : null;

      const speakerId = beat.speaker && beat.speaker !== "narrator" ? beat.speaker : null;
      const intensity = Number(beat.intensity ?? 0.55);
      const pacing = beat.pacing || (intensity <= 0.44 ? "contemplative" : intensity >= 0.78 ? "urgent" : "dramatic");
      const clauses = splitChineseClauses(text);
      const transitions = beat.state_transitions || [];

      const sceneCutIn = isFirstInScene
        ? scIdx === 0
          ? { kind: "fade", duration: 0.75 }
          : scene.transition === "flash"
            ? { kind: "flash_cut", duration: 0.38 }
            : scene.transition === "iris"
              ? { kind: "iris_circle", duration: 0.65 }
              : scene.transition === "wipe"
                ? { kind: "wipe_left", duration: 0.50 }
                : { kind: "fade", duration: 0.55 }
        : { kind: "cut", duration: 0 };

      // ----------------------------------------------------------------------
      // PRE-BEAT CINEMA INSERT: Awakening Eye-Flutter Shot!
      // When an unconscious/lying character awakens in this beat, first show a
      // 1.75s silent close-up of them still lying in their bier/mount as their
      // eyes flutter open at t=0.90s BEFORE they stand up or speak!
      // ----------------------------------------------------------------------
      const awakenTr = transitions.find((t) => t.kind === "awaken");
      if (awakenTr) {
        const wokeActorSpec = actorSpecs.find((a) => a.id === awakenTr.actor_id);
        if (wokeActorSpec) {
          const flutterActors = actorSpecs.map((a) =>
            a.id === awakenTr.actor_id
              ? {
                  ...a,
                  prefab_id: awakenTr.from_prefab_id || a.prefab_id,
                  posture: awakenTr.was_lying ? "lying_supine" : a.posture,
                  pose: awakenTr.was_lying ? "lying_supine" : "idle",
                  mounted_on: awakenTr.from_mounted_on || beat.setpieces?.[0]?.id || a.mounted_on,
                  awaken_eye_open_at: 0.88,
                  mouth_locked: "X",
                }
              : { ...a, move_to: undefined }
          );
          shots.push({
            id: nextId(),
            scene_id: scene.id,
            location_id: scene.location,
            beat_id: `${beat.id}_awaken`,
            shot_type: "awaken_flutter",
            shot_size: "CU",
            primary_subject: awakenTr.actor_id,
            secondary_subject: null,
            prop_id: null,
            setpieces: beat.setpieces || [],
            actors: flutterActors,
            speaker: "narrator",
            subtitle: "",
            mood: "radiant",
            intensity: 0.88,
            duration: 1.8,
            audio_start_track: null,
            audio_preroll: 0,
            audio_ref: null,
            audio_offset_in_shot: 0,
            camera_motion: { rig: "DRAMATIC_PUSH_CU", amount: 0.16 },
            transition: sceneCutIn.kind !== "cut" ? sceneCutIn : { kind: "fade", duration: 0.35 },
          });
        }
      }

      const activeFirstTransition = awakenTr ? { kind: "fade", duration: 0.35 } : sceneCutIn;
      const shotsBeforeBeat = shots.length;
      const beatVfx = normalizeOrInferVfx(beat.vfx, text, intensity);
      const stampBeatVfx = () => {
        if (beatVfx && shots.length > shotsBeforeBeat) {
          shots[shots.length - 1].vfx = beatVfx;
        }
      };

      // ----------------------------------------------------------------------
      // CASE 0: Animated Pure-Vector Data Visualization / Infographic Shot (`chart`)
      // ----------------------------------------------------------------------
      if (beat.kind === "chart" || beat.chart) {
        shots.push({
          id: nextId(),
          scene_id: scene.id,
          location_id: scene.location,
          beat_id: beat.id,
          shot_type: "infographic_chart",
          shot_size: "WS",
          primary_subject: "chart",
          secondary_subject: null,
          prop_id: null,
          chart_spec: beat.chart || text,
          vfx: beatVfx,
          setpieces: [],
          actors: [],
          speaker: beat.speaker || "narrator",
          subtitle: text,
          mood: beat.mood || "wonder",
          intensity,
          duration: totalDur,
          audio_start_track: audioMeta,
          audio_preroll: preRoll,
          audio_ref: audioMeta,
          audio_offset_in_shot: preRoll,
          camera_motion: { rig: "STILL_CONTEMPLATION", amount: 0.03 },
          transition: activeFirstTransition.kind !== "cut" ? activeFirstTransition : { kind: "fade", duration: 0.32 },
        });
        continue;
      }

      // ----------------------------------------------------------------------
      // CASE 1: Symbolic Prop / Visual-Metaphor Macro Insert (`ECU`)
      // ----------------------------------------------------------------------
      if (beat.kind === "insert" || (beat.prop && actorIds.length === 0)) {
        shots.push({
          id: nextId(),
          scene_id: scene.id,
          location_id: scene.location,
          beat_id: beat.id,
          shot_type: "prop_insert",
          shot_size: "ECU",
          primary_subject: beat.prop,
          secondary_subject: null,
          prop_id: beat.prop,
          vfx: beatVfx,
          setpieces: beat.setpieces || [],
          actors: [],
          speaker: beat.speaker || "narrator",
          subtitle: text,
          mood: beat.mood || "neutral",
          intensity,
          duration: totalDur,
          audio_start_track: audioMeta,
          audio_preroll: preRoll,
          audio_ref: audioMeta,
          audio_offset_in_shot: preRoll,
          camera_motion: chooseCameraRig({
            shotType: "prop_insert",
            shotSize: "ECU",
            mood: beat.mood,
            intensity,
            isMoving: false,
            isFinale: false,
            pacing,
            turnIdx: shotIndex,
          }),
          transition: activeFirstTransition.kind !== "cut" ? activeFirstTransition : { kind: "fade", duration: 0.32 },
        });
        continue;
      }

      // ----------------------------------------------------------------------
      // CASE 2: Entrance / Locomotion Sequence
      //   If long narration (>= 5.6s & >= 2 clauses) accompanies an entrance/flight,
      //   cut from Wide Lateral Tracking Move -> Closer Arrival / OTS Destination Reveal!
      // ----------------------------------------------------------------------
      const isLocomotionBeat = beat.kind === "enter" || actorSpecs.some((a) => Boolean(a.move_to));
      if (isLocomotionBeat) {
        const mover = actorSpecs.find((a) => Boolean(a.move_to))?.id || beat.mover || actorIds[0];
        const otherId = actorIds.find((id) => id !== mover) || null;
        const shouldSplitArrival = audioMeta && totalDur >= 5.6 && clauses.length >= 2 && pacing !== "contemplative";

        if (shouldSplitArrival) {
          const segs = partitionClauses(clauses, 2, totalDur);
          // Shot A: Lateral Multiplane Tracking Shot while actor travels
          shots.push({
            id: nextId(),
            scene_id: scene.id,
            location_id: scene.location,
            beat_id: beat.id,
            shot_type: "tracking_move",
            shot_size: enforce30DegreeProgression(isFirstInScene ? "ELS" : "WS", mover, prevShot()),
            primary_subject: mover,
            secondary_subject: otherId,
            prop_id: null,
            setpieces: beat.setpieces || [],
            actors: actorSpecs,
            speaker: beat.speaker || "narrator",
            subtitle: segs[0].text,
            mood: beat.mood || "neutral",
            intensity,
            duration: segs[0].duration,
            audio_start_track: audioMeta,
            audio_preroll: preRoll,
            audio_ref: audioMeta,
            audio_offset_in_shot: preRoll,
            camera_motion: { rig: "LATERAL_TRACK", amount: 0.13 },
            transition: activeFirstTransition,
          });
          // Shot B: Settled Arrival Closer Framing (OTS if meeting another character/setpiece, else MCU)
          const settledActors = actorSpecs.map((a) => ({
            ...a,
            anchor: a.move_to || a.anchor,
            from: undefined,
            move_to: undefined,
          }));
          const arrivalSize = enforce30DegreeProgression(otherId ? "TWO_SHOT" : "MCU", mover, prevShot());
          shots.push({
            id: nextId(),
            scene_id: scene.id,
            location_id: scene.location,
            beat_id: beat.id,
            shot_type: "arrival_reveal",
            shot_size: arrivalSize,
            primary_subject: mover,
            secondary_subject: otherId,
            prop_id: null,
            setpieces: beat.setpieces || [],
            actors: settledActors,
            speaker: beat.speaker || "narrator",
            subtitle: segs[1].text,
            mood: beat.mood || "neutral",
            intensity,
            duration: segs[1].duration,
            audio_start_track: null,
            audio_preroll: 0,
            audio_ref: audioMeta,
            audio_offset_in_shot: r3(preRoll - segs[1].offset),
            camera_motion: chooseCameraRig({
              shotType: "arrival_reveal",
              shotSize: arrivalSize,
              mood: beat.mood,
              intensity,
              isMoving: false,
              isFinale: false,
              pacing,
              turnIdx: shotIndex,
            }),
            transition: { kind: "cut", duration: 0 },
          });
        } else {
          shots.push({
            id: nextId(),
            scene_id: scene.id,
            location_id: scene.location,
            beat_id: beat.id,
            shot_type: "tracking_move",
            shot_size: enforce30DegreeProgression("WS", mover, prevShot()),
            primary_subject: mover,
            secondary_subject: otherId,
            prop_id: null,
            setpieces: beat.setpieces || [],
            actors: actorSpecs,
            speaker: beat.speaker || "narrator",
            subtitle: text,
            mood: beat.mood || "neutral",
            intensity,
            duration: totalDur,
            audio_start_track: audioMeta,
            audio_preroll: preRoll,
            audio_ref: audioMeta,
            audio_offset_in_shot: preRoll,
            camera_motion: { rig: "LATERAL_TRACK", amount: 0.12 },
            transition: activeFirstTransition,
          });
        }
        stampBeatVfx();
        continue;
      }

      // ----------------------------------------------------------------------
      // CASE 3: Dialogue Coverage + Motivated Listener Reaction Cutaways (L-Cut)
      // ----------------------------------------------------------------------
      if (speakerId) {
        dialogueTurnInScene++;
        const listenerSpec = actorSpecs.find((a) => a.id !== speakerId) || null;
        const listenerId = listenerSpec?.id || null;

        let mainSize = "MCU";
        if (actorIds.length >= 2) {
          if (dialogueTurnInScene === 1) mainSize = "TWO_SHOT";
          else if (intensity >= 0.84) mainSize = "CU";
          else if (dialogueTurnInScene % 2 === 0) mainSize = "OTS";
          else mainSize = "MCU";
        } else {
          mainSize = intensity >= 0.80 ? "CU" : "MCU";
        }
        mainSize = enforce30DegreeProgression(mainSize, speakerId, prevShot());

        // Motivated Reaction Cutaway or Dramatic Punchline Escalation:
        // Only split dialogue when dramatic length (>= 5.0s) & multi-clause & high stakes / dramatic turn!
        const hasDramaticTurn = RE_DRAMATIC_TURN.test(text) || intensity >= 0.76;
        const canSplitDialogue = audioMeta && totalDur >= 5.0 && clauses.length >= 2 && hasDramaticTurn;

        if (canSplitDialogue && listenerId) {
          const segs = partitionClauses(clauses, 2, totalDur);
          // Shot A: Speaker delivers opening clause(s)
          const sizeA = mainSize === "CU" ? "MCU" : mainSize;
          shots.push({
            id: nextId(),
            scene_id: scene.id,
            location_id: scene.location,
            beat_id: beat.id,
            shot_type: "dialogue",
            shot_size: sizeA,
            primary_subject: speakerId,
            secondary_subject: listenerId,
            prop_id: null,
            setpieces: beat.setpieces || [],
            actors: actorSpecs,
            speaker: speakerId,
            subtitle: segs[0].text,
            mood: beat.mood || "neutral",
            intensity,
            duration: segs[0].duration,
            audio_start_track: audioMeta,
            audio_preroll: preRoll,
            audio_ref: audioMeta,
            audio_offset_in_shot: preRoll,
            camera_motion: chooseCameraRig({
              shotType: "dialogue",
              shotSize: sizeA,
              mood: beat.mood,
              intensity,
              isMoving: false,
              isFinale: false,
              pacing,
              turnIdx: shotIndex,
            }),
            transition: activeFirstTransition,
          });

          // Shot B: Cut to Hand/Prop Detail ECU (if hand/object motif!) OR Listener Silent Reaction CU OR Speaker CU!
          const hasHandMotif = RE_HAND_DETAIL.test(segs[1].text || text) && actorSpecs.some((a) => a.pose === "hold_light" || a.pose === "gesture");
          const handOwner = actorSpecs.find((a) => a.pose === "hold_light")?.id || listenerId;
          const cutToListener = listenerSpec.vitality === "unconscious" || dialogueTurnInScene % 2 === 1;
          const subjB = hasHandMotif ? handOwner : (cutToListener && !pipVision ? listenerId : speakerId);
          const rawSizeB = hasHandMotif ? "DETAIL_HANDS" : "CU";
          const sizeB = enforce30DegreeProgression(rawSizeB, subjB, prevShot());
          shots.push({
            id: nextId(),
            scene_id: scene.id,
            location_id: scene.location,
            beat_id: beat.id,
            shot_type: hasHandMotif ? "detail_cutaway" : (cutToListener ? "reaction_cutaway" : "dialogue_punch"),
            shot_size: sizeB,
            primary_subject: subjB,
            secondary_subject: subjB === speakerId ? listenerId : speakerId,
            prop_id: null,
            pip_vision: pipVision,
            setpieces: beat.setpieces || [],
            actors: actorSpecs,
            speaker: speakerId, // Voiceover continues seamlessly from speakerId!
            subtitle: segs[1].text,
            mood: beat.mood || "neutral",
            intensity: Math.min(1, intensity + 0.08),
            duration: segs[1].duration,
            audio_start_track: null,
            audio_preroll: 0,
            audio_ref: audioMeta,
            audio_offset_in_shot: r3(preRoll - segs[1].offset),
            camera_motion: chooseCameraRig({
              shotType: "reaction_cutaway",
              shotSize: sizeB,
              mood: beat.mood,
              intensity: Math.min(1, intensity + 0.08),
              isMoving: false,
              isFinale: false,
              pacing,
              turnIdx: shotIndex,
            }),
            transition: { kind: "cut", duration: 0 },
          });
        } else if (canSplitDialogue && !listenerId && clauses.length >= 2) {
          // Solo dramatic monologue escalation: MS/MCU -> intense CU push-in on final vow!
          const segs = partitionClauses(clauses, 2, totalDur);
          shots.push({
            id: nextId(),
            scene_id: scene.id,
            location_id: scene.location,
            beat_id: beat.id,
            shot_type: "dialogue",
            shot_size: "MS",
            primary_subject: speakerId,
            secondary_subject: null,
            prop_id: null,
            setpieces: beat.setpieces || [],
            actors: actorSpecs,
            speaker: speakerId,
            subtitle: segs[0].text,
            mood: beat.mood || "neutral",
            intensity,
            duration: segs[0].duration,
            audio_start_track: audioMeta,
            audio_preroll: preRoll,
            audio_ref: audioMeta,
            audio_offset_in_shot: preRoll,
            camera_motion: chooseCameraRig({
              shotType: "dialogue",
              shotSize: "MS",
              mood: beat.mood,
              intensity,
              isMoving: false,
              isFinale: false,
              pacing,
              turnIdx: shotIndex,
            }),
            transition: activeFirstTransition,
          });
          shots.push({
            id: nextId(),
            scene_id: scene.id,
            location_id: scene.location,
            beat_id: beat.id,
            shot_type: "dialogue_punch",
            shot_size: "CU",
            primary_subject: speakerId,
            secondary_subject: null,
            prop_id: null,
            setpieces: beat.setpieces || [],
            actors: actorSpecs,
            speaker: speakerId,
            subtitle: segs[1].text,
            mood: beat.mood || "neutral",
            intensity: Math.min(1, intensity + 0.1),
            duration: segs[1].duration,
            audio_start_track: null,
            audio_preroll: 0,
            audio_ref: audioMeta,
            audio_offset_in_shot: r3(preRoll - segs[1].offset),
            camera_motion: chooseCameraRig({
              shotType: "dialogue_punch",
              shotSize: "CU",
              mood: beat.mood,
              intensity: Math.min(1, intensity + 0.1),
              isMoving: false,
              isFinale: false,
              pacing,
              turnIdx: shotIndex,
            }),
            transition: { kind: "cut", duration: 0 },
          });
        } else {
          shots.push({
            id: nextId(),
            scene_id: scene.id,
            location_id: scene.location,
            beat_id: beat.id,
            shot_type: "dialogue",
            shot_size: mainSize,
            primary_subject: speakerId,
            secondary_subject: listenerId,
            prop_id: null,
            setpieces: beat.setpieces || [],
            actors: actorSpecs,
            speaker: speakerId,
            subtitle: text,
            mood: beat.mood || "neutral",
            intensity,
            duration: totalDur,
            audio_start_track: audioMeta,
            audio_preroll: preRoll,
            audio_ref: audioMeta,
            audio_offset_in_shot: preRoll,
            camera_motion: chooseCameraRig({
              shotType: "dialogue",
              shotSize: mainSize,
              mood: beat.mood,
              intensity,
              isMoving: false,
              isFinale: false,
              pacing,
              turnIdx: shotIndex,
            }),
            transition: activeFirstTransition,
          });
        }
        continue;
      }

      // ----------------------------------------------------------------------
      // CASE 4: Narrative / Establishing / Collapse / Finale Coverage
      //   - Contemplative / quiet vigil / finale -> 1 breathing long take!
      //   - Urgent / action / multi-clause spatial opening -> 2 or 3 montage shots!
      // ----------------------------------------------------------------------
      const collapseTr = transitions.find((t) => t.kind === "collapse");
      const isUrgentAction = RE_ACTION_URGENT.test(text) || intensity >= 0.76;
      const isFinale = beat.kind === "finale";

      let desiredCuts = 1;
      if (!isFinale && pacing !== "contemplative" && audioMeta) {
        if (clauses.length >= 3 && totalDur >= 7.2 && (isUrgentAction || isFirstInScene)) {
          desiredCuts = 3;
        } else if (clauses.length >= 2 && totalDur >= 5.2 && (isFirstInScene || isUrgentAction || collapseTr)) {
          desiredCuts = 2;
        }
      }

      const subj = collapseTr?.actor_id || actorIds[0] || "stage_center";
      const secondSubj = actorIds.find((id) => id !== subj) || null;

      if (desiredCuts >= 2) {
        const segs = partitionClauses(clauses, desiredCuts, totalDur);
        const hasHandDetail = RE_HAND_DETAIL.test(text) && actorSpecs.some((a) => a.pose === "hold_light");
        const sizeProg = desiredCuts === 3
          ? [isFirstInScene ? "ELS" : "TWO_SHOT", hasHandDetail ? "DETAIL_HANDS" : (actorIds.length >= 2 ? "TWO_SHOT" : "MS"), collapseTr ? "WS" : "MCU"]
          : [isFirstInScene ? "ELS" : (hasHandDetail ? "DETAIL_HANDS" : (actorIds.length >= 2 ? "TWO_SHOT" : "WS")), collapseTr ? "WS" : (actorIds.length >= 2 ? "TWO_SHOT" : "MS")];

        const foundCollapseSeg = collapseTr
          ? segs.findIndex((sg) => /倒|昏|沉睡|毒发|失去知觉/.test(sg.text))
          : -1;
        const collapseSegIdx = foundCollapseSeg >= 0 ? foundCollapseSeg : segs.length - 1;

        for (let k = 0; k < segs.length; k++) {
          const sSize = enforce30DegreeProgression(sizeProg[k], subj, prevShot());
          // Keep actor standing only on pre-collapse segments; once the collapse clause arrives, lay supine!
          const segActors = (collapseTr && k < collapseSegIdx)
            ? actorSpecs.map((a) =>
                a.id === collapseTr.actor_id
                  ? {
                      ...a,
                      prefab_id: collapseTr.from_prefab_id || a.prefab_id,
                      vitality: "awake",
                      posture: "standing",
                      mounted_on: null,
                      pose: "hold_light",
                      eyes_locked: null,
                    }
                  : a
              )
            : actorSpecs;

          shots.push({
            id: nextId(),
            scene_id: scene.id,
            location_id: scene.location,
            beat_id: beat.id,
            shot_type: k === 0 && isFirstInScene ? "establish" : (collapseTr && k === segs.length - 1 ? "collapse_aftermath" : "narrative_montage"),
            shot_size: sSize,
            primary_subject: subj,
            secondary_subject: secondSubj,
            prop_id: null,
            setpieces: beat.setpieces || [],
            actors: segActors,
            speaker: "narrator",
            subtitle: segs[k].text,
            mood: beat.mood || "neutral",
            intensity,
            duration: segs[k].duration,
            audio_start_track: k === 0 ? audioMeta : null,
            audio_preroll: k === 0 ? preRoll : 0,
            audio_ref: audioMeta,
            audio_offset_in_shot: k === 0 ? preRoll : r3(preRoll - segs[k].offset),
            camera_motion: chooseCameraRig({
              shotType: collapseTr && k === segs.length - 1 ? "collapse_aftermath" : "narrative_montage",
              shotSize: sSize,
              mood: beat.mood,
              intensity,
              isMoving: false,
              isFinale: false,
              pacing,
              turnIdx: shotIndex,
            }),
            transition: k === 0 ? activeFirstTransition : { kind: "cut", duration: 0 },
          });
        }
      } else {
        let singleSize = isFinale
          ? "ELS"
          : isFirstInScene
            ? "ELS"
            : actorIds.length >= 2
              ? "TWO_SHOT"
              : intensity >= 0.75
                ? "MCU"
                : "WS";
        singleSize = enforce30DegreeProgression(singleSize, subj, prevShot());

        shots.push({
          id: nextId(),
          scene_id: scene.id,
          location_id: scene.location,
          beat_id: beat.id,
          shot_type: isFirstInScene ? "establish" : (collapseTr ? "collapse_aftermath" : "narrative_action"),
          shot_size: singleSize,
          primary_subject: subj,
          secondary_subject: secondSubj,
          prop_id: null,
          setpieces: beat.setpieces || [],
          actors: actorSpecs,
          speaker: "narrator",
          subtitle: text,
          mood: beat.mood || "neutral",
          intensity,
          duration: totalDur,
          audio_start_track: audioMeta,
          audio_preroll: preRoll,
          audio_ref: audioMeta,
          audio_offset_in_shot: preRoll,
          camera_motion: chooseCameraRig({
            shotType: collapseTr ? "collapse_aftermath" : "narrative_action",
            shotSize: singleSize,
            mood: beat.mood,
            intensity,
            isMoving: false,
            isFinale,
            pacing,
            turnIdx: shotIndex,
          }),
          transition: activeFirstTransition,
        });
      }
      stampBeatVfx();
    }
  }

  return shots;
}
