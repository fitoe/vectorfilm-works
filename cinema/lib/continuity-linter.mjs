/**
 * VF-Cinema Continuity & Cinematography Linter (DP & Editor Rules)
 *
 * Checks:
 *  1. Strict JSON Schema compliance (beats, stages, shoot)
 *  2. Referential integrity (stages, variants, marks, props, cast, beat_refs)
 *  3. 180-degree Axis of Action (Line of Action / Screen-Direction Flip)
 *  4. 30-degree Rule / Jump Cut Risk
 *  5. Eyeline Match in Two-Shots & Shot-Reverse-Shot pairs
 *  6. Lead Room / Look Room composition sanity
 *  7. Editorial & Audio Sanity (J/L-Cut bounds, VO overlaps, pacing, beat coverage)
 */
import { validateAgainstSchema } from "./schema-validator.mjs";
import { auditContinuityLedger } from "./script-supervisor.mjs";
import { compileSemanticStage } from "./set-library.mjs";

const SHOT_SIZE_ORDER = {
  ELS: 0,
  WS: 1,
  TWO_SHOT: 2,
  FS: 2,
  MS: 3,
  OTS: 4,
  MCU: 4,
  CU: 5,
  ECU: 6,
  INSERT: 6,
};

function resolveActorScreenOrder(shot, stage) {
  const placed = [];
  for (const b of shot.blocking || []) {
    const mk = stage?.marks?.[b.mark];
    if (!mk) continue;
    const facing = b.facing || mk.facing || "right";
    placed.push({ actor: b.actor, x: mk.pos[0], y: mk.pos[1], z: mk.z, facing, mark: b.mark });
  }
  placed.sort((a, b) => a.x - b.x);
  return placed;
}

export function lintCinemaProject({ shoot, beats, stages }) {
  const issues = [];
  const push = (severity, code, target, message, hint = "") => {
    issues.push({ severity, code, target, message, ...(hint ? { hint } : {}) });
  };

  // 1. Schema validation
  const shootVal = validateAgainstSchema(shoot, "vf-cinema.shoot.schema.json");
  for (const e of shootVal.errors) push("error", e.code, `shoot:${e.path}`, e.message);

  const beatsVal = validateAgainstSchema(beats, "vf-cinema.beats.schema.json");
  for (const e of beatsVal.errors) push("error", e.code, `beats:${e.path}`, e.message);

  const compiledStages = {};
  for (const [sid, rawStage] of Object.entries(stages)) {
    if (rawStage?.schema === "vf-cinema.sdl/v1") {
      const sdlVal = validateAgainstSchema(rawStage, "vf-cinema.sdl.schema.json");
      for (const e of sdlVal.errors) push("error", e.code, `sdl:${sid}:${e.path}`, e.message);
      compiledStages[sid] = compileSemanticStage(rawStage);
    } else {
      compiledStages[sid] = rawStage;
    }
    const stVal = validateAgainstSchema(compiledStages[sid], "vf-cinema.stage.schema.json");
    for (const e of stVal.errors) push("error", e.code, `stage:${sid}:${e.path}`, e.message);
  }
  stages = compiledStages;

  const beatById = new Map((beats.beats || []).map((b) => [b.id, b]));
  const referencedBeats = new Set();

  // Compute visual shot start/end timeline
  let tCursor = 0;
  const timeline = (shoot.shots || []).map((shot) => {
    const start = Number(tCursor.toFixed(3));
    const end = Number((tCursor + (shot.duration || 0)).toFixed(3));
    tCursor = end;
    return { shot, start, end };
  });

  // Track previous shot state for continuity checks
  let prev = null;

  for (let idx = 0; idx < timeline.length; idx++) {
    const { shot, start } = timeline[idx];
    const stage = stages[shot.stage];

    // 2. Referential integrity
    if (!stage) {
      push("error", "missing_stage", shot.id, `Shot references unknown stage '${shot.stage}'.`);
      prev = null;
      continue;
    }

    if (shot.variant && (!stage.variants || !stage.variants[shot.variant])) {
      push("error", "missing_variant", shot.id, `Stage '${shot.stage}' does not define variant '${shot.variant}'.`);
    }

    const actorsInShot = new Map();
    for (const b of shot.blocking || []) {
      if (!stage.marks?.[b.mark]) {
        push("error", "missing_mark", `${shot.id}.${b.actor}`, `Mark '${b.mark}' not found on stage '${shot.stage}'.`);
      }
      if (b.move_to_mark && !stage.marks?.[b.move_to_mark]) {
        push("error", "missing_move_mark", `${shot.id}.${b.actor}`, `move_to_mark '${b.move_to_mark}' not found on stage '${shot.stage}'.`);
      }
      if (shoot.cast && !shoot.cast[b.actor]) {
        push("warning", "undeclared_cast", `${shot.id}.${b.actor}`, `Actor '${b.actor}' is not declared in shoot.cast (falling back to symbol id).`);
      }
      actorsInShot.set(b.actor, b);
    }

    // Check camera subject / secondary_subject / preset
    const cam = shot.camera || {};
    if (cam.preset && !stage.camera_presets?.[cam.preset]) {
      push("error", "missing_camera_preset", shot.id, `Camera preset '${cam.preset}' not found on stage '${shot.stage}'.`);
    }
    const resolveTarget = (t) => !t || actorsInShot.has(t) || Boolean(stage.props?.[t]) || Boolean(stage.marks?.[t]);
    if (cam.subject && !resolveTarget(cam.subject)) {
      push("error", "unresolved_camera_subject", shot.id, `Camera subject '${cam.subject}' is neither a blocked actor, prop, nor mark in shot '${shot.id}'.`);
    }
    if (cam.secondary_subject && !resolveTarget(cam.secondary_subject)) {
      push("error", "unresolved_secondary_subject", shot.id, `Camera secondary_subject '${cam.secondary_subject}' is unresolved in shot '${shot.id}'.`);
    }
    if (cam.dof?.enabled && cam.dof.focus_target && !resolveTarget(cam.dof.focus_target)) {
      push("warning", "unresolved_dof_target", shot.id, `DOF focus_target '${cam.dof.focus_target}' could not be resolved.`);
    }

    // Beat references
    for (const bid of shot.beat_refs || []) {
      if (!beatById.has(bid)) {
        push("error", "missing_beat_ref", shot.id, `Shot references unknown beat '${bid}'.`);
      } else {
        referencedBeats.add(bid);
      }
    }

    // 3. Lead Room check (single-subject MCU/CU/MS)
    if (cam.subject && actorsInShot.has(cam.subject) && ["MS", "MCU", "CU"].includes(cam.shot_size)) {
      const b = actorsInShot.get(cam.subject);
      const mk = stage.marks?.[b.mark];
      const facing = b.facing || mk?.facing || "right";
      if (cam.composition === "rule_of_thirds_right" && facing === "right") {
        push("warning", "lead_room_violation", shot.id, `Actor '${cam.subject}' faces RIGHT while placed on right third (short-sided framing).`, "Use 'lead_room_auto' or 'rule_of_thirds_left' so the actor looks into open frame space.");
      }
      if (cam.composition === "rule_of_thirds_left" && facing === "left") {
        push("warning", "lead_room_violation", shot.id, `Actor '${cam.subject}' faces LEFT while placed on left third (short-sided framing).`, "Use 'lead_room_auto' or 'rule_of_thirds_right' so the actor looks into open frame space.");
      }
    }

    // 4. Eyeline Match inside TWO_SHOT
    const order = resolveActorScreenOrder(shot, stage);
    if (cam.shot_size === "TWO_SHOT" && order.length >= 2) {
      const leftA = order[0];
      const rightA = order[order.length - 1];
      if (leftA.facing === "left" && rightA.facing === "right") {
        push("warning", "eyeline_back_to_back", shot.id, `In TWO_SHOT, left actor '${leftA.actor}' faces left while right actor '${rightA.actor}' faces right (back-to-back).`, "Confirm if intentional alienation; otherwise face them toward each other.");
      }
    }

    // 5. Inter-shot continuity checks (same stage & same scene)
    if (prev && prev.shot.stage === shot.stage && (prev.shot.scene_id || "") === (shot.scene_id || "")) {
      const prevAxis = prev.shot.camera?.axis_side || "front";
      const curAxis = cam.axis_side || "front";
      const isNeutralBridge = prev.shot.purpose === "insert" || shot.purpose === "insert" || prevAxis === "neutral" || curAxis === "neutral";

      // 180-degree Axis check
      if (!isNeutralBridge && prevAxis !== curAxis) {
        push("error", "axis_crossing_180", `${prev.shot.id} -> ${shot.id}`, `Camera crossed the 180-degree line of action (${prevAxis} -> ${curAxis}) on stage '${shot.stage}' without a neutral/insert bridge.`, "Keep camera on the same axis_side or insert a neutral cutaway/insert shot.");
      }

      // Actor left/right screen swap check (unless someone moved)
      if (!isNeutralBridge && prev.order.length >= 2 && order.length >= 2) {
        const shared = prev.order.map((a) => a.actor).filter((id) => order.some((b) => b.actor === id));
        if (shared.length >= 2) {
          const prevPair = shared.slice(0, 2);
          const curIdx0 = order.findIndex((o) => o.actor === prevPair[0]);
          const curIdx1 = order.findIndex((o) => o.actor === prevPair[1]);
          const anyMoved = (prev.shot.blocking || []).some((b) => b.move_to_mark) || (shot.blocking || []).some((b) => b.move_to_mark);
          if (curIdx0 > curIdx1 && !anyMoved) {
            push("error", "screen_direction_flip", `${prev.shot.id} -> ${shot.id}`, `Actors '${prevPair[0]}' and '${prevPair[1]}' swapped left/right screen order without on-screen movement (180° jump).`);
          }
        }
      }

      // 30-degree Rule / Jump Cut check
      const prevRank = SHOT_SIZE_ORDER[prev.shot.camera?.shot_size] ?? 3;
      const curRank = SHOT_SIZE_ORDER[cam.shot_size] ?? 3;
      const sameSubject = prev.shot.camera?.subject && prev.shot.camera.subject === cam.subject;
      const sameVariant = (prev.shot.variant || stage.default_variant) === (shot.variant || stage.default_variant);
      if (sameSubject && sameVariant && Math.abs(curRank - prevRank) === 0 && shot.purpose !== "action" && shot.purpose !== "tracking") {
        push("warning", "jump_cut_30deg", `${prev.shot.id} -> ${shot.id}`, `Consecutive shots on '${shot.stage}' frame the same subject '${cam.subject}' at identical shot size '${cam.shot_size}' (risk of 30° jump cut).`, "Change shot size by at least 2 steps (e.g. WS -> MCU or MS -> CU), switch to OTS/Insert, or change stage variant.");
      }
    }

    // 6. Editorial & pacing checks
    if (shot.duration < 0.65 && shot.purpose !== "insert" && shot.purpose !== "action") {
      push("warning", "flash_pacing", shot.id, `Shot duration ${shot.duration}s is very short for purpose '${shot.purpose || "unspecified"}'.`);
    }
    if (shot.duration > 9.0 && (!cam.movement || cam.movement.kind === "static")) {
      push("warning", "static_long_take", shot.id, `Static shot '${shot.id}' lasts ${shot.duration}s without camera movement.`, "Consider splitting into shot/reaction/insert or adding subtle push_in/pan.");
    }
    if (shot.edit?.audio_cut === "j_cut") {
      const lead = Math.abs(shot.edit.audio_offset_sec || 0);
      if (start - lead < 0) {
        push("error", "j_cut_underflow", shot.id, `J-Cut lead (${lead}s) at shot start ${start}s goes before t=0.`);
      }
    }

    prev = { shot, order, start };
  }

  // 7. Beat coverage & Voice Track Overlap check (including J/L-Cut offsets)
  const beatFirstShot = new Map();
  for (const item of timeline) {
    for (const bid of item.shot.beat_refs || []) {
      if (!beatFirstShot.has(bid)) beatFirstShot.set(bid, item);
    }
  }
  const voSpans = [];
  for (const b of beats.beats || []) {
    if (!referencedBeats.has(b.id)) {
      push("warning", "uncovered_beat", b.id, `Narrative beat '${b.id}' is not referenced by any shot in shoot script.`);
      continue;
    }
    if (b.audio?.source) {
      const anchor = beatFirstShot.get(b.id);
      let s = anchor.start + (b.audio.offset_in_beat ?? 0.14);
      const edit = anchor.shot.edit || {};
      if (edit.audio_cut === "j_cut") s = Math.max(0, anchor.start - Math.abs(edit.audio_offset_sec || 0.4));
      else if (edit.audio_cut === "l_cut") s = anchor.start + Math.abs(edit.audio_offset_sec || 0.25);
      const dur = b.audio.duration || b.duration;
      voSpans.push({ id: b.id, start: Number(s.toFixed(2)), end: Number((s + dur).toFixed(2)) });
    }
  }
  voSpans.sort((a, b) => a.start - b.start);
  for (let i = 1; i < voSpans.length; i++) {
    const prevVo = voSpans[i - 1];
    const curVo = voSpans[i];
    if (curVo.start < prevVo.end - 0.02) {
      push(
        "warning",
        "vo_overlap",
        `${prevVo.id} -> ${curVo.id}`,
        `Voice track '${curVo.id}' starts at ${curVo.start}s while '${prevVo.id}' ends at ${prevVo.end}s (overlap ${(prevVo.end - curVo.start).toFixed(2)}s).`,
        "Add breathing room to the preceding shot or reduce J-Cut audio_offset_sec."
      );
    }
  }

  // 8. Script Supervisor World & Prop Continuity Ledger
  const supervisor = auditContinuityLedger({ shoot, beats });
  for (const it of supervisor.issues) issues.push(it);

  const errors = issues.filter((x) => x.severity === "error").length;
  const warnings = issues.filter((x) => x.severity === "warning").length;
  return { ok: errors === 0, errors, warnings, issues, ledger: supervisor };
}
