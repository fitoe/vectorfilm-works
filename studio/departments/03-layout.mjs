/**
 * Department 3: Layout & Cinematography (`studio/departments/03-layout.mjs`)
 *
 * Reads `story.bible.json` + `02-art/stages/*.sdl.json` and automatically solves
 * multi-scene camera choreography, blocking marks, shot-size progression (avoiding
 * 30° jump cuts & 180° axis flips), lead room, and editorial transitions.
 */
import fs from "node:fs";
import path from "node:path";
import { WORKS_ROOT } from "../../scripts/engine.mjs";

const ARCHETYPE_SYMBOL = {
  queen: "queen_v6",
  princess: "princess_v6",
  mirror_spirit: "mirror_spirit_v6",
  huntsman: "huntsman_v6",
  prince: "prince_v6",
  dwarf: "dwarf_v6",
  dwarf_blue: "dwarf_blue_v6",
  dwarf_gold: "dwarf_gold_v6",
  peddler: "peddler_v6",
  traveler: "huntsman_v6",
};

function appendEnsembleBlocking(blocking, actors, isHall, focalProp) {
  if (!Array.isArray(actors) || actors.length <= 2 || isHall) return blocking;
  const slots = ["ensemble_l", "ensemble_r"];
  for (let i = 2; i < Math.min(actors.length, 4); i++) {
    const mk = slots[i - 2];
    blocking.push({
      actor: actors[i],
      mark: mk,
      facing: mk === "ensemble_l" ? "right" : "left",
      look_at: actors[0] || focalProp,
    });
  }
  return blocking;
}

function solveShotForBeat(beat, scene, loc, shotNum, prevShot) {
  const sid = `S${String(shotNum).padStart(2, "0")}`;
  const isHall = loc.biome === "gothic_hall";
  const isFirstInScene = !prevShot || prevShot.scene_id !== scene.id;
  const role = beat.dramatic_role;
  const variant = beat.variant || "default_twilight";

  const moodStr = String(beat.mood || "").toLowerCase();
  const baseEdit = isFirstInScene
    ? !prevShot
      ? { cut_in: "fade", cut_duration: 0.75, audio_cut: "straight", audio_offset_sec: 0 }
      : moodStr.includes("awakening") || moodStr.includes("miraculous")
        ? { cut_in: "flash_cut", cut_duration: 0.4, audio_cut: "straight", audio_offset_sec: 0 }
        : moodStr.includes("vigil") || moodStr.includes("moonlit_suspense") || moodStr.includes("triumph")
          ? { cut_in: "iris_circle", cut_duration: 0.65, audio_cut: "straight", audio_offset_sec: 0 }
          : { cut_in: "fade", cut_duration: 0.65, audio_cut: "straight", audio_offset_sec: 0 }
    : role === "establish" || role === "entrance" || role === "suspense_hold" || role === "reveal" || role === "escape" || role === "exit"
      ? { cut_in: "dissolve", cut_duration: 0.45, audio_cut: "straight", audio_offset_sec: 0 }
      : { cut_in: "hard", cut_duration: 0, audio_cut: "straight", audio_offset_sec: 0 };

  const subtitle =
    beat.kind === "action_silent"
      ? { mode: "none" }
      : { mode: "from_beat", beat_id: beat.id };

  const focalProp = isHall ? "mirror_face" : "focal_center";

  // 1. Establishing shot (ELS)
  if (role === "establish") {
    return {
      id: sid,
      scene_id: scene.id,
      label: `Silent Establish: ${loc.name}`,
      stage: loc.id,
      variant,
      duration: beat.duration,
      purpose: "establish",
      beat_refs: [beat.id],
      subtitle,
      edit: baseEdit,
      camera: {
        shot_size: "ELS",
        subject: focalProp,
        composition: "center",
        movement: { kind: "push_in", strength: 0.22, easing: "ease_in_out" },
        axis_side: "front",
      },
      blocking: [],
    };
  }

  // 2. Entrance tracking (WS — safely 1+ step away from ELS and TWO_SHOT)
  if (role === "entrance") {
    const primary = beat.actors[0];
    const secondary = beat.actors[1];
    const targetMark = isHall ? "queen_confront" : "clearing_left";
    const blocking = [
      {
        actor: primary,
        mark: "entry_left",
        move_to_mark: targetMark,
        facing: "right",
        look_at: secondary || focalProp,
      },
    ];
    if (secondary) {
      blocking.push({
        actor: secondary,
        mark: "clearing_right",
        facing: "left",
        look_at: primary,
      });
    }
    appendEnsembleBlocking(blocking, beat.actors, isHall, focalProp);
    return {
      id: sid,
      scene_id: scene.id,
      label: `Silent Entrance: ${primary}`,
      stage: loc.id,
      variant,
      duration: beat.duration,
      purpose: "tracking",
      beat_refs: [beat.id],
      subtitle,
      edit: baseEdit,
      camera: {
        shot_size: "WS",
        subject: primary,
        composition: "lead_room_auto",
        movement: { kind: "track", strength: 0.28, easing: "ease_in_out" },
        axis_side: "front",
      },
      blocking,
    };
  }

  // 3. Confrontation Two-Shot
  if (role === "confrontation") {
    const actor = beat.actors[0];
    return {
      id: sid,
      scene_id: scene.id,
      label: `Two-Shot: ${actor} Confronts`,
      stage: loc.id,
      variant,
      duration: beat.duration,
      purpose: "two_shot",
      beat_refs: [beat.id],
      subtitle,
      edit: baseEdit,
      camera: {
        shot_size: "TWO_SHOT",
        subject: actor,
        secondary_subject: focalProp,
        composition: "center",
        movement: { kind: "push_in", strength: 0.16, easing: "ease_out" },
        axis_side: "front",
      },
      blocking: [
        { actor, mark: isHall ? "queen_confront" : "clearing_left", facing: "right", look_at: focalProp },
      ],
    };
  }

  // 4. Suspense Hold Insert (mirror / focal detail)
  if (role === "suspense_hold") {
    const actor = beat.actors[0];
    return {
      id: sid,
      scene_id: scene.id,
      label: `Silent Insert: Oracle Awakens`,
      stage: loc.id,
      variant,
      duration: beat.duration,
      purpose: "insert",
      beat_refs: [beat.id],
      subtitle,
      edit: baseEdit,
      camera: {
        shot_size: "INSERT",
        subject: focalProp,
        composition: "center",
        movement: { kind: "push_in", strength: 0.24, easing: "ease_in_out" },
        axis_side: "front",
      },
      blocking: actor
        ? [{ actor, mark: isHall ? "mirror_center" : "center_stage", facing: "left", look_at: isHall ? "queen_confront" : "clearing_left" }]
        : [],
    };
  }

  // 5. Verdict / Confession OTS
  if (role === "verdict" || role === "confession") {
    const leftActor = beat.actors[0];
    const rightActor = beat.actors[1] || beat.speaker;
    const isTwoShotFallback = prevShot?.camera?.shot_size === "OTS";
    return {
      id: sid,
      scene_id: scene.id,
      label: `${isTwoShotFallback ? "Two-Shot" : "OTS"}: ${rightActor} Speaks`,
      stage: loc.id,
      variant,
      duration: beat.duration,
      purpose: isTwoShotFallback ? "two_shot" : "ots",
      beat_refs: [beat.id],
      subtitle,
      edit: baseEdit,
      camera: {
        shot_size: isTwoShotFallback ? "TWO_SHOT" : "OTS",
        subject: rightActor,
        secondary_subject: leftActor,
        composition: isTwoShotFallback ? "center" : "rule_of_thirds_right",
        movement: { kind: isTwoShotFallback ? "pull_out" : "push_in", strength: 0.15, easing: "ease_in_out" },
        axis_side: "front",
      },
      blocking: appendEnsembleBlocking(
        [
          { actor: leftActor, mark: isHall ? "queen_confront" : "clearing_left", facing: "right", look_at: rightActor },
          { actor: rightActor, mark: isHall ? (rightActor === "mirror" ? "mirror_center" : "clearing_right") : "clearing_right", facing: "left", look_at: leftActor },
        ],
        beat.actors,
        isHall,
        focalProp
      ),
    };
  }

  // 6. Golden Vision Reveal (MS in hall / warm MCU in cottage)
  if (role === "reveal") {
    const actor = beat.actors[0];
    const isCottage = loc.biome === "warm_cottage";
    return {
      id: sid,
      scene_id: scene.id,
      label: `Vision Reveal: ${actor}`,
      stage: loc.id,
      variant,
      duration: beat.duration,
      purpose: "reveal",
      beat_refs: [beat.id],
      subtitle,
      edit: baseEdit,
      camera: {
        shot_size: isCottage ? "MCU" : "MS",
        subject: actor,
        composition: isCottage ? "rule_of_thirds_left" : "center",
        movement: { kind: "push_in", strength: 0.22, easing: "ease_in_out" },
        axis_side: "front",
      },
      blocking: [
        {
          actor,
          mark: isHall ? "vision_stage" : "center_stage",
          facing: isCottage ? "right" : "left",
          look_at: isHall ? "queen_confront" : isCottage ? "clearing_right" : "clearing_left",
        },
      ],
    };
  }

  // 7. Shock / Reaction MCU
  if (role === "reaction_shock") {
    const actor = beat.actors[0];
    return {
      id: sid,
      scene_id: scene.id,
      label: `Reaction MCU: ${actor} Shock`,
      stage: loc.id,
      variant,
      duration: beat.duration,
      purpose: "reaction",
      beat_refs: [beat.id],
      subtitle,
      edit: baseEdit,
      camera: {
        shot_size: "MCU",
        subject: actor,
        composition: "rule_of_thirds_left",
        movement: { kind: "push_in", strength: 0.24, easing: "ease_out" },
        ...(isHall ? { dutch_roll: -3.2 } : {}),
        axis_side: "front",
      },
      blocking: [
        { actor, mark: isHall ? "queen_confront" : "clearing_left", facing: "right", look_at: focalProp },
      ],
    };
  }

  // 8. Silent Wrath Climax CU (Dutch roll + handheld tremor)
  if (role === "wrath_climax") {
    const actor = beat.actors[0];
    return {
      id: sid,
      scene_id: scene.id,
      label: `Silent Climax CU: ${actor} Wrath`,
      stage: loc.id,
      variant,
      duration: beat.duration,
      purpose: "hold_beat",
      beat_refs: [beat.id],
      subtitle,
      edit: baseEdit,
      camera: {
        shot_size: "CU",
        subject: actor,
        composition: "center",
        movement: { kind: "push_in", strength: 0.22, easing: "ease_in" },
        dutch_roll: -6.0,
        handheld_shake: { intensity: 2.2, freq: 9 },
        axis_side: "front",
      },
      blocking: [
        { actor, mark: isHall ? "queen_confront" : "clearing_left", facing: "right", look_at: focalProp },
      ],
    };
  }

  // 9. Escape / Exit WS
  const actor = beat.actors[0];
  const exitMark = isHall ? "exit_left" : "exit_right";
  const startMark = isHall ? "queen_confront" : "clearing_left";
  return {
    id: sid,
    scene_id: scene.id,
    label: `Silent Exit: ${actor}`,
    stage: loc.id,
    variant,
    duration: beat.duration,
    purpose: "action",
    beat_refs: [beat.id],
    subtitle,
    edit: baseEdit,
    camera: {
      shot_size: "WS",
      subject: focalProp,
      composition: "center",
      movement: { kind: "pull_out", strength: 0.18, easing: "ease_in_out" },
      axis_side: "front",
    },
    blocking: actor
      ? [{ actor, mark: startMark, move_to_mark: exitMark, facing: isHall ? "left" : "right" }]
      : [],
  };
}

export async function runLayoutDepartment(ctx) {
  const bible = JSON.parse(fs.readFileSync(ctx.paths.storyBible, "utf8"));
  const existingBeats = fs.existsSync(ctx.paths.beats)
    ? JSON.parse(fs.readFileSync(ctx.paths.beats, "utf8"))
    : null;
  const calibratedDur = new Map(
    (existingBeats?.beats || []).map((b) => [b.id, Number(b.duration || 0)])
  );
  const rigPathAbs = path.join(WORKS_ROOT, "studio", "assets", "rig-v7", "storybook-cast.mjs");
  const castPackRel = path.relative(ctx.dirs.layout, rigPathAbs).replace(/\\/g, "/");

  const stages = {};
  for (const loc of bible.locations) {
    stages[loc.id] = path.relative(ctx.dirs.layout, path.join(ctx.dirs.stages, `${loc.id}.sdl.json`)).replace(/\\/g, "/");
  }

  const cast = {};
  for (const c of bible.cast) {
    cast[c.id] = {
      symbol: ARCHETYPE_SYMBOL[c.archetype] || "princess_v6",
      speaker: c.voice || c.id,
      height: c.height || 295,
      eye_offset_y: c.eye_offset_y || -255,
    };
  }

  const shots = [];
  let shotNum = 1;
  for (const sc of bible.scenes) {
    const loc = bible.locations.find((l) => l.id === sc.location_id);
    for (const beat of sc.beats) {
      const prev = shots.length ? shots[shots.length - 1] : null;
      const effBeat = calibratedDur.get(beat.id) > beat.duration
        ? { ...beat, duration: calibratedDur.get(beat.id) }
        : beat;
      shots.push(solveShotForBeat(effBeat, sc, loc, shotNum++, prev));
    }
  }

  const shoot = {
    schema: "vf-cinema.shoot/v1",
    project: bible.project,
    beats_ref: path.relative(ctx.dirs.layout, ctx.paths.beats).replace(/\\/g, "/"),
    cast_pack: castPackRel,
    colorscript_ref: path.relative(ctx.dirs.layout, ctx.paths.colorscript).replace(/\\/g, "/"),
    canvas: { width: 1280, height: 720 },
    music_grid: {
      bpm: bible.bpm || 96,
      beats_per_bar: 4,
      snap_to_beat: true,
    },
    style_profile: {
      name: "VF-Studio Pipeline v3.0 (Rig v6 + SDL v2)",
      letterbox: true,
      subtitle_safe_margin: 44,
    },
    stages,
    cast,
    shots,
  };

  fs.writeFileSync(ctx.paths.shoot, JSON.stringify(shoot, null, 2), "utf8");

  return {
    summary: `${shots.length} shots choreographed across ${bible.scenes.length} scene(s)`,
    outputs: [ctx.paths.shoot],
  };
}
