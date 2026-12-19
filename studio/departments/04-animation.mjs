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

function resolvePerformance(actorId, beat, isSpeaking) {
  const role = beat.dramatic_role;
  const mood = beat.mood || "";

  if (actorId === "mirror") {
    return { clip: "mirror_oracle", expr: "neutral", hold: "on_1s" };
  }
  if (role === "entrance") {
    return {
      clip: "enter_stride",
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
    return isSpeaking
      ? { clip: "plead_confess", expr: "sorrow", hold: "on_1s" }
      : { clip: "idle_breathe", expr: "shocked", hold: "on_1s" };
  }
  if (role === "verdict") {
    return isSpeaking
      ? { clip: actorId === "huntsman" ? "plead_confess" : "queen_interrogate", expr: actorId === "huntsman" ? "sorrow" : "proud", hold: "on_1s" }
      : { clip: "idle_breathe", expr: actorId === "queen" ? "proud" : "shocked", hold: "on_1s" };
  }
  if (role === "reveal") {
    return { clip: "sw_graceful_turn", expr: "gentle", hold: "on_1s" };
  }
  if (role === "reaction_shock") {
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
      const perf = resolvePerformance(block.actor, primaryBeat, isSpeaking);
      block.clip = perf.clip;
      block.expr = perf.expr;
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
