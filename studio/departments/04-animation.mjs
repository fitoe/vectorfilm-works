/**
 * Department 4: Animation & Performance (`studio/departments/04-animation.mjs`)
 *
 * Enriches `03-layout/shoot.json` with Master Rig v6 acting choreography:
 *   - 6-state Expression Slots (`neutral`, `proud`, `shocked`, `furious`, `gentle`, `sorrow`)
 *   - Theatrical dual-arm acting clips (`enter_stride`, `queen_interrogate`, `queen_fury`,
 *     `mirror_oracle`, `sw_graceful_turn`, `recoil_shock`, `plead_confess`, `run_flee`)
 *   - X-Sheet On-2s stepped holds on dramatic climax beats
 *   - `lip_sync: true` bound cleanly to speaking characters
 */
import fs from "node:fs";

function resolvePerformance(actorId, beat, isSpeaking, isMoving = false) {
  const role = beat.dramatic_role;
  const mood = String(beat.mood || "").toLowerCase();

  if (actorId === "mirror") {
    return { clip: "mirror_oracle", expr: "neutral", hold: "on_1s" };
  }
  // Mood-aware overrides (prevents sad queen when ordering murder, or shocked princess during polite lure!)
  if (mood.includes("collapse") && actorId === "snow_white") {
    return { clip: "collapse_fall", expr: "sorrow", hold: "on_1s" };
  }
  if (actorId === "peddler") {
    return { clip: isMoving ? "enter_stride" : "plead_confess", expr: "gentle", hold: "on_1s" };
  }
  if (actorId === "queen" && (mood.includes("jealous") || mood.includes("wrath") || mood.includes("fury") || mood.includes("crimson"))) {
    return {
      clip: role === "wrath_climax" ? "queen_fury" : "queen_interrogate",
      expr: "furious",
      hold: role === "wrath_climax" ? "on_2s" : "on_1s",
    };
  }
  if (actorId.startsWith("dwarf")) {
    const isGrief = mood.includes("vigil") || mood.includes("grief") || mood.includes("sorrow") || mood.includes("bittersweet");
    return {
      clip: isGrief ? "idle_breathe" : "dwarf_welcome",
      expr: isGrief ? "sorrow" : "gentle",
      hold: "on_1s",
    };
  }
  if (role === "entrance") {
    if (!isMoving && actorId === "huntsman") {
      return { clip: "huntsman_mercy", expr: "sorrow", hold: "on_1s" };
    }
    return {
      clip: isMoving ? "enter_stride" : "idle_breathe",
      expr: actorId === "queen" ? "proud" : actorId === "huntsman" ? "sorrow" : "gentle",
      hold: "on_1s",
    };
  }
  if (role === "escape") {
    return { clip: "run_flee", expr: "shocked", hold: "on_1s" };
  }
  if (role === "exit") {
    return { clip: "enter_stride", expr: "furious", hold: "on_1s" };
  }
  if (role === "confrontation") {
    return { clip: "queen_interrogate", expr: "proud", hold: "on_1s" };
  }
  if (role === "confession") {
    if (actorId === "huntsman") {
      return { clip: "huntsman_mercy", expr: "sorrow", hold: "on_1s" };
    }
    if (actorId === "prince") {
      return {
        clip: mood.includes("sorrow") || mood.includes("grief") ? "plead_confess" : "sw_graceful_turn",
        expr: mood.includes("sorrow") || mood.includes("grief") ? "sorrow" : "gentle",
        hold: "on_1s",
      };
    }
    if (actorId === "snow_white") {
      if (mood.includes("sorrow") || mood.includes("tragedy") || mood.includes("plea")) {
        return { clip: "plead_confess", expr: "sorrow", hold: "on_1s" };
      }
      return { clip: "sw_graceful_turn", expr: "gentle", hold: "on_1s" };
    }
    return isSpeaking
      ? { clip: "plead_confess", expr: "sorrow", hold: "on_1s" }
      : { clip: "idle_breathe", expr: "neutral", hold: "on_1s" };
  }
  if (role === "verdict") {
    if (actorId === "huntsman") {
      return { clip: "huntsman_mercy", expr: "sorrow", hold: "on_1s" };
    }
    if (actorId === "snow_white") {
      if (mood.includes("deceptive") || mood.includes("lure")) {
        return { clip: "idle_breathe", expr: "neutral", hold: "on_1s" };
      }
      if (mood.includes("warm") || mood.includes("hope") || mood.includes("triumph") || beat.speaker === "dwarf" || beat.speaker === "prince") {
        return { clip: "sw_graceful_turn", expr: "gentle", hold: "on_1s" };
      }
      return { clip: "idle_breathe", expr: "sorrow", hold: "on_1s" };
    }
    if (actorId === "prince") {
      return { clip: "idle_breathe", expr: mood.includes("bittersweet") || mood.includes("sorrow") ? "sorrow" : "gentle", hold: "on_1s" };
    }
    return isSpeaking
      ? { clip: "queen_interrogate", expr: "proud", hold: "on_1s" }
      : { clip: "idle_breathe", expr: actorId === "queen" ? "proud" : "neutral", hold: "on_1s" };
  }
  if (role === "reveal") {
    return { clip: "sw_graceful_turn", expr: "gentle", hold: "on_1s" };
  }
  if (role === "reaction_shock") {
    if (mood.includes("collapse")) {
      return { clip: "collapse_fall", expr: "sorrow", hold: "on_1s" };
    }
    return {
      clip: "recoil_shock",
      expr: actorId === "queen" ? "furious" : "shocked",
      hold: "on_1s",
    };
  }
  if (role === "wrath_climax") {
    return { clip: "queen_fury", expr: "furious", hold: "on_2s" };
  }
  if (mood.includes("fury") || mood.includes("wrath")) {
    return { clip: "queen_fury", expr: "furious", hold: "on_2s" };
  }
  return { clip: "idle_breathe", expr: "neutral", hold: "on_1s" };
}

function build25DHeadTurn(role, dur) {
  const d = Number((dur || 3.5).toFixed(2));
  const m = Number((d * 0.45).toFixed(2));
  if (role === "confrontation") {
    return {
      head_yaw:   { keyframes: [[0, -0.15], [m, 0.42, "ease_in_out"], [d, 0.25, "ease_in_out"]] },
      head_pitch: { keyframes: [[0, -0.10], [m, -0.22, "ease_in_out"], [d, -0.12, "ease_in_out"]] },
    };
  }
  if (role === "reaction_shock") {
    return {
      head_yaw:   { keyframes: [[0, 0.25], [0.45, -0.35, "ease_out"], [d, 0.15, "ease_in_out"]] },
      head_pitch: { keyframes: [[0, 0.0],  [0.45, -0.25, "ease_out"], [d, -0.05, "ease_in_out"]] },
    };
  }
  if (role === "wrath_climax") {
    return {
      head_yaw:   { keyframes: [[0, 0.15], [0.55, 0.48, "ease_out"], [d, 0.35, "ease_in_out"]] },
      head_pitch: { keyframes: [[0, -0.10], [0.55, 0.28, "ease_out"], [d, 0.20, "ease_in_out"]] },
    };
  }
  if (role === "reveal") {
    return {
      head_yaw:   { keyframes: [[0, -0.38], [m, 0.32, "ease_in_out"], [d, 0.12, "ease_in_out"]] },
      head_pitch: { keyframes: [[0, 0.10],  [m, -0.12, "ease_in_out"], [d, 0.0, "ease_in_out"]] },
    };
  }
  if (role === "confession") {
    return {
      head_yaw:   { keyframes: [[0, 0.10], [m, 0.38, "ease_in_out"], [d, 0.22, "ease_in_out"]] },
      head_pitch: { keyframes: [[0, 0.24], [m, 0.04, "ease_in_out"], [d, 0.14, "ease_in_out"]] },
    };
  }
  return {
    head_yaw:   { keyframes: [[0, -0.12], [m, 0.24, "ease_in_out"], [d, 0.08, "ease_in_out"]] },
    head_pitch: { keyframes: [[0, 0.0],   [m, -0.08, "ease_in_out"], [d, 0.0, "ease_in_out"]] },
  };
}

export async function runAnimationDepartment(ctx) {
  const bible = JSON.parse(fs.readFileSync(ctx.paths.storyBible, "utf8"));
  const shoot = JSON.parse(fs.readFileSync(ctx.paths.shoot, "utf8"));

  const beatById = new Map();
  for (const sc of bible.scenes) {
    for (const b of sc.beats) beatById.set(b.id, b);
  }

  let animatedActors = 0;
  let lipSyncCount = 0;
  let on2sCount = 0;
  let rig25DCount = 0;

  for (const shot of shoot.shots) {
    const primaryBeat = beatById.get((shot.beat_refs || [])[0]);
    if (!primaryBeat) continue;

    for (const block of shot.blocking || []) {
      const isSpeaking = primaryBeat.kind === "dialogue" && primaryBeat.speaker === block.actor;
      const isMoving = Boolean(block.move_to_mark);
      const perf = resolvePerformance(block.actor, primaryBeat, isSpeaking, isMoving);
      block.clip = perf.clip;
      block.expr = perf.expr;
      if (primaryBeat.prop && block.actor === "queen") {
        block.prop = primaryBeat.prop;
        block.state_change = `equip_${primaryBeat.prop}`;
      }
      block.rig_params = build25DHeadTurn(primaryBeat.dramatic_role, shot.duration);
      rig25DCount++;
      if (perf.hold && perf.hold !== "on_1s") {
        block.hold = perf.hold;
        on2sCount++;
      }
      if (isSpeaking) {
        block.lip_sync = true;
        lipSyncCount++;
      }
      animatedActors++;
    }
  }

  fs.writeFileSync(ctx.paths.shoot, JSON.stringify(shoot, null, 2), "utf8");

  return {
    summary: `${animatedActors} Rig-v6.5 performances | ${rig25DCount} 2.5D head-turn curves | ${lipSyncCount} lip-sync cues | ${on2sCount} On-2s holds`,
    outputs: [ctx.paths.shoot],
  };
}
