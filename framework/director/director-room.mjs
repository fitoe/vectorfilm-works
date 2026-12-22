/**
 * VF-DirectorRoom v7 — 5-Stage Coarse-to-Fine Cinematography & Attention-Isolated Scene Pipeline
 * (`framework/director/director-room.mjs`)
 *
 * Solves both problems of single-pass story generation:
 *  1. Context Dilution / Mid-Story Collapse:
 *     Splits a film into 5 narrow-attention stages (`L0 Spine` -> `L1 Scene Treatments` ->
 *     `L2 Silent Sub-Action Beats` -> `L3 Per-Scene Ekonte Micro-Shots` -> `L4 Editorial Rhythm Critic`),
 *     so each scene (`20-40s`) is directed in an isolated `< 480-token` prompt packet (by dedicated subagents
 *     or staged passes) with 100% of attention focused on visual storytelling!
 *  2. Cinema Shot-Phrase Density & Sub-Second Micro-Montage:
 *     Replaces "1 sentence = 1 medium shot" with true film Shot Phrases (`0.35s-0.85s` `ECU_HANDS`, `ECU_EYES`,
 *     `ECU_MOUTH`, `ECU_FEET`, `LOW_ANGLE`, `HIGH_ANGLE`, `OTS`, and Ozu/Miyazaki `ENV_PILLOW` breathing shots)
 *     paced dynamically by the L0 Tension Electrocardiogram!
 *
 * 100% Content-Agnostic: zero story or character names exist anywhere in this module.
 */
import fs from "node:fs";
import path from "node:path";
import { WORKS_ROOT } from "../core/engine-bridge.mjs";
import { loadPrefabRegistry } from "../prefab-loader/svg-prefab-compiler.mjs";
import {
  healPhysicalAndPropConstraints,
  loadAndNormalizeStoryInput,
} from "../contracts/story-normalizer.mjs";
import { parseVfsToStoryGraph, storyGraphToVfs } from "../contracts/vfs-parser.mjs";
import { materializeMissingStoryKitbash } from "../kitbash/kitbash-composer.mjs";
import { solveWorldStateTimeline } from "../compiler/01-world-state-solver.mjs";
import { solveCinemaShots } from "../compiler/02-shot-solver.mjs";
import { synthesizeStoryAudio } from "../audio/audio-synthesizer.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));

function classifyScenePacingProfile(peakTension, meanTension, sceneIdx, totalScenes, hasActionOrProp) {
  const isClimaxWindow = totalScenes >= 3 && sceneIdx >= Math.floor(totalScenes * 0.55) && sceneIdx < totalScenes - 1;
  if (peakTension >= 0.80 || (isClimaxWindow && peakTension >= 0.72 && hasActionOrProp)) {
    return {
      profile: "micro_montage_climax",
      targetAslRange: [0.48, 1.35],
      shotsPerBeatTarget: 3.4,
      requireSubSecond: true,
      requirePillow: false,
    };
  }
  if (peakTension >= 0.65 || meanTension >= 0.60) {
    return {
      profile: "dramatic_escalation",
      targetAslRange: [0.85, 1.85],
      shotsPerBeatTarget: 2.6,
      requireSubSecond: true,
      requirePillow: false,
    };
  }
  if (sceneIdx === 0 || sceneIdx === totalScenes - 1 || meanTension <= 0.46) {
    return {
      profile: "lyrical_pillow",
      targetAslRange: [1.45, 2.95],
      shotsPerBeatTarget: 2.0,
      requireSubSecond: false,
      requirePillow: true,
    };
  }
  return {
    profile: "conversational_subtext",
    targetAslRange: [1.05, 2.15],
    shotsPerBeatTarget: 2.3,
    requireSubSecond: false,
    requirePillow: false,
  };
}

/**
 * Stage L0 + L1: Decomposes a coarse story/script into:
 *  - `director.manifest.json` (shared cast, locations, style)
 *  - `00-spine.json` (L0 Tension Electrocardiogram, Pacing Profiles & Visual Motifs)
 *  - `01-treatments/<scId>.treatment.json` (L1 Isolated Per-Scene Treatment Cards with Continuity Entry State!)
 */
export function initDirectorRoomWorkspace(storyInputArg, { outProjectDir = null, flags = {} } = {}) {
  const prefabsDir = path.resolve(WORKS_ROOT, flags.prefabs || "prefabs");
  let prefabRegistry = loadPrefabRegistry(prefabsDir);

  const loaded = loadAndNormalizeStoryInput(storyInputArg, {
    flags,
    prefabRegistry,
    strict: Boolean(flags.strict),
  });
  const story = loaded.story;
  const generatedKitbash = materializeMissingStoryKitbash(story, prefabsDir, prefabRegistry);
  if (generatedKitbash > 0) {
    prefabRegistry = loadPrefabRegistry(prefabsDir);
  }
  healPhysicalAndPropConstraints(story, prefabRegistry, { strict: false, healNotes: [] });
  const worldStory = solveWorldStateTimeline(story, prefabRegistry);

  const projectDir = outProjectDir
    ? path.resolve(process.cwd(), outProjectDir)
    : path.resolve(WORKS_ROOT, "projects", worldStory.id);
  const treatmentsDir = path.join(projectDir, "01-treatments");
  const scenesDir = path.join(projectDir, "02-scenes");
  fs.mkdirSync(treatmentsDir, { recursive: true });
  fs.mkdirSync(scenesDir, { recursive: true });

  const totalScenes = (worldStory.scenes || []).length;
  const castById = new Map((worldStory.cast || []).map((c) => [c.id, c]));
  const locById = new Map((worldStory.locations || []).map((l) => [l.id, l]));

  // Track rolling actor continuity state entering each scene!
  const rollingActorState = new Map();
  for (const c of worldStory.cast || []) {
    rollingActorState.set(c.id, {
      vitality: "awake",
      posture: "standing",
      form: c.default_variant || "default",
      held_item: null,
    });
  }

  const spineScenes = [];
  let prevHook = null;

  (worldStory.scenes || []).forEach((sc, scIdx) => {
    const beats = sc.beats || [];
    const tensions = beats.map((b) => Number(b.intensity ?? 0.55));
    const peakTension = tensions.length ? r2(Math.max(...tensions)) : 0.55;
    const meanTension = tensions.length ? r2(tensions.reduce((a, b) => a + b, 0) / tensions.length) : 0.55;

    const activeCastIds = new Set();
    const motifs = new Set();
    let hasActionOrProp = false;

    for (const b of beats) {
      if (b.speaker && b.speaker !== "narrator" && b.speaker !== "silent") activeCastIds.add(b.speaker);
      if (b.prop) {
        motifs.add(`prop:${b.prop}`);
        hasActionOrProp = true;
      }
      for (const a of b.actors || []) {
        activeCastIds.add(a.id);
        if (a.held_item) {
          motifs.add(`held:${a.held_item}`);
          hasActionOrProp = true;
        }
        if (a.move_to || (b.state_transitions || []).length > 0) {
          hasActionOrProp = true;
        }
      }
    }

    const pacingInfo = classifyScenePacingProfile(peakTension, meanTension, scIdx, totalScenes, hasActionOrProp);
    const minTargetShots = Math.max(
      3,
      Math.round(beats.length * pacingInfo.shotsPerBeatTarget) + (pacingInfo.requirePillow ? 1 : 0)
    );

    // Snapshot ONLY the active cast's entry state for this isolated scene!
    const entryCast = [...activeCastIds]
      .map((cid) => {
        const def = castById.get(cid);
        if (!def) return null;
        const st = rollingActorState.get(cid) || {};
        return {
          id: def.id,
          name: def.name || def.id,
          prefab: def.prefab,
          voice: def.voice || "narrator_warm",
          entry_state: { ...st },
        };
      })
      .filter(Boolean);

    // Advance rolling continuity state to end of scene
    for (const b of beats) {
      for (const a of b.actors || []) {
        rollingActorState.set(a.id, {
          vitality: a.vitality || "awake",
          posture: a.posture || "standing",
          form: a.form || "default",
          held_item: a.held_item || null,
        });
      }
    }

    const nextScene = worldStory.scenes[scIdx + 1] || null;
    const nextLead = nextScene
      ? `${nextScene.id} @ ${nextScene.location}: ${(nextScene.beats?.[0]?.text || "").slice(0, 36)}`
      : "FINALE_END";

    const locDef = locById.get(sc.location) || { id: sc.location, prefab: sc.location };
    const spineEntry = {
      scene_id: sc.id,
      index: scIdx + 1,
      location: sc.location,
      beat_count: beats.length,
      peak_tension: peakTension,
      mean_tension: meanTension,
      pacing_profile: pacingInfo.profile,
      target_asl_sec: pacingInfo.targetAslRange,
      target_min_shots: minTargetShots,
      require_sub_second: pacingInfo.requireSubSecond,
      require_pillow_shot: pacingInfo.requirePillow,
      visual_motifs: [...motifs],
    };
    spineScenes.push(spineEntry);

    const treatmentCard = {
      schema: "vf-scene-treatment/v1",
      story_id: worldStory.id,
      story_title: worldStory.title,
      style: worldStory.style,
      ...spineEntry,
      location_spec: locDef,
      setpieces: sc.setpieces || [],
      transition_in: sc.transition || (scIdx === 0 ? "fade" : "cut"),
      prev_scene_hook: prevHook,
      next_scene_lead: nextLead,
      active_cast: entryCast,
      coarse_beats: beats.map((b) => ({
        id: b.id,
        kind: b.kind,
        speaker: b.speaker,
        silent: Boolean(b.silent),
        mood: b.mood,
        intensity: b.intensity ?? 0.55,
        text: b.text,
        ...(b.prop ? { prop: b.prop } : {}),
        ...(b.vfx ? { vfx: b.vfx } : {}),
        ...(b.pip_vision ? { pip_vision: b.pip_vision } : {}),
        ...(b.state_transitions?.length ? { state_transitions: b.state_transitions } : {}),
        actors: (b.actors || []).map((a) => ({
          id: a.id,
          ...(a.from ? { from: a.from } : {}),
          ...(a.move_to ? { move_to: a.move_to } : {}),
          ...(a.anchor ? { anchor: a.anchor } : {}),
          ...(a.pose ? { pose: a.pose } : {}),
          ...(a.mood ? { mood: a.mood } : {}),
          ...(a.form && a.form !== "default" ? { form: a.form } : {}),
          ...(a.posture && a.posture !== "standing" ? { posture: a.posture } : {}),
          ...(a.vitality && a.vitality !== "awake" ? { vitality: a.vitality } : {}),
          ...(a.mounted_on ? { mounted_on: a.mounted_on } : {}),
          ...(a.held_item ? { held_item: a.held_item } : {}),
        })),
      })),
    };

    const lastBeat = beats[beats.length - 1];
    prevHook = lastBeat
      ? `${sc.id} ended on ${lastBeat.speaker}: "${String(lastBeat.text || "").slice(0, 34)}" (mood=${lastBeat.mood || "neutral"})`
      : null;

    fs.writeFileSync(
      path.join(treatmentsDir, `${sc.id}.treatment.json`),
      JSON.stringify(treatmentCard, null, 2),
      "utf8"
    );
  });

  const manifest = {
    schema: "vf-director-room/v1",
    id: worldStory.id,
    title: worldStory.title,
    ...(worldStory.subtitle ? { subtitle: worldStory.subtitle } : {}),
    style: worldStory.style || "storybook",
    ...(worldStory.narrator_voice ? { narrator_voice: worldStory.narrator_voice } : {}),
    cast: worldStory.cast,
    locations: worldStory.locations,
    scene_order: spineScenes.map((s) => s.scene_id),
  };
  const spineDoc = {
    schema: "vf-story-spine/v1",
    id: worldStory.id,
    title: worldStory.title,
    total_scenes: totalScenes,
    electrocardiogram: spineScenes,
  };

  fs.writeFileSync(path.join(projectDir, "director.manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
  fs.writeFileSync(path.join(projectDir, "00-spine.json"), JSON.stringify(spineDoc, null, 2), "utf8");

  return {
    projectDir,
    storyId: worldStory.id,
    sceneIds: spineScenes.map((s) => s.scene_id),
    spine: spineDoc,
  };
}

/**
 * Generates an attention-isolated `< 480-token` Single-Scene Director Prompt Packet
 * so a subagent (`invoke_subagent` / `run_workflow`) can dedicate 100% of its working memory
 * to directing `12..25` micro-shots for ONE single scene (`02-scenes/<sceneId>.shots.vfs`)!
 */
export function buildSingleSceneDirectorPrompt(projectDir, sceneId) {
  const absDir = path.resolve(process.cwd(), projectDir);
  const trPath = path.join(absDir, "01-treatments", `${sceneId}.treatment.json`);
  if (!fs.existsSync(trPath)) {
    throw new Error(`Scene treatment not found: ${trPath}`);
  }
  const tr = JSON.parse(fs.readFileSync(trPath, "utf8"));
  const outSceneVfsPath = path.join(absDir, "02-scenes", `${sceneId}.shots.vfs`);

  const castLines = tr.active_cast.map(
    (c) =>
      `  - ${c.id} (${c.name}): posture=${c.entry_state.posture}, vitality=${c.entry_state.vitality}` +
      `${c.entry_state.held_item ? `, held_item=${c.entry_state.held_item}` : ""}` +
      `${c.entry_state.form !== "default" ? `, form=${c.entry_state.form}` : ""}`
  );
  const beatLines = tr.coarse_beats.map((b, i) => {
    const acts = (b.actors || [])
      .map((a) => `${a.id}${a.from || a.move_to ? `@${a.from || ""}->${a.move_to || ""}` : a.anchor ? `@${a.anchor}` : ""}${a.held_item ? `[hold=${a.held_item}]` : ""}`)
      .join(", ");
    return `  ${i + 1}. [${b.speaker} | mood=${b.mood} | tension=${b.intensity} | actors=${acts || "none"}]: ${b.text}`;
  });

  return [
    `# VF-DirectorRoom Single-Scene Ekonte Brief — Scene '${tr.scene_id}' (${tr.index})`,
    `Target Output File: ${outSceneVfsPath}`,
    `Location: [${tr.location}] (prefab=${tr.location_spec.prefab}) | Style: ${tr.style}`,
    `Pacing Profile: ${tr.pacing_profile} | Peak Tension: ${tr.peak_tension} | Target Shots: >= ${tr.target_min_shots} (ASL ${tr.target_asl_sec[0]}s..${tr.target_asl_sec[1]}s)`,
    `Prev Hook: ${tr.prev_scene_hook || "OPENING_SCENE"} -> Next Lead: ${tr.next_scene_lead}`,
    `Active Cast & Continuity Entry State:`,
    ...castLines,
    `Coarse Beats to Expand (DO NOT drop spoken dialogue; decompose each event into 2-5 visual micro-shots + silent sub-actions!):`,
    ...beatLines,
    ``,
    `## Micro-Shot Ekonte VFS Grammar (write ONLY '# ${tr.scene_id} [${tr.location}]' body, omit frontmatter):`,
    `- Silent beat: \`silent (0.9s, ominous, 0.85): 无声动作\` + \`* ...\` micro-shots`,
    `- Spoken beat: \`speaker (pose, mood, 0.88, held_item=...): 台词\` + indented \`* ...\` cuts:`,
    `  \`  * 0.42s ECU_HANDS @actor (hand=clutch, held_item=dagger): 手部器物微动作\``,
    `  \`  * 0.38s ECU_EYES @other (wonder, reaction): 听者眼神反应（禁用于魔镜等非人形道具）\``,
    `  \`  * 1.35s OTS @actor -> @other: 正反打（禁自越肩；仅威胁用 low_angle，温暖/苏醒用平视）\``,
    `  \`  * 0.90s ENV_PILLOW (empty): 空镜呼吸\``,
    `- Rules: never repeat 3-shot stamps; \`[finale]\` ends on \`ELS (rig=CRANE_UP_FINALE)\`.`,
    `- Sizes: ELS, WS, TWO_SHOT, MS, OTS, MCU, CU, ECU_EYES, ECU_MOUTH, ECU_HANDS, ECU_FEET, ENV_PILLOW, POV`,
    `- Mods: low_angle, high_angle, roll=-3.5, rig=LATERAL_TRACK|IMPACT_SHAKE|STUMBLE_JOLT|DRAMATIC_PUSH_CU|CRANE_UP_FINALE | hand=relaxed|open|graceful|point|fist|cup|grip|clutch`,
  ].join("\n");
}

/**
 * Stage L2 + L3: Deterministically expands a coarse scene treatment (`01-treatments/<sceneId>.treatment.json`)
 * into a fine-grained multi-shot Ekonte `.shots.vfs` (`02-scenes/<sceneId>.shots.vfs`) using Cinema Shot-Phrase grammar!
 */
export function expandSceneTreatmentToEkonteVfs(projectDir, sceneId, { force = false } = {}) {
  const absDir = path.resolve(process.cwd(), projectDir);
  const trPath = path.join(absDir, "01-treatments", `${sceneId}.treatment.json`);
  const outPath = path.join(absDir, "02-scenes", `${sceneId}.shots.vfs`);
  if (!fs.existsSync(trPath)) {
    throw new Error(`Scene treatment not found: ${trPath}`);
  }
  if (!force && fs.existsSync(outPath)) {
    return { sceneId, outPath, skipped: true };
  }

  const tr = JSON.parse(fs.readFileSync(trPath, "utf8"));
  const lines = [];
  const hdrTags = tr.transition_in && tr.transition_in !== "cut" ? ` (${tr.transition_in})` : "";
  lines.push(`# ${tr.scene_id} [${tr.location}]${hdrTags}`);

  if (Array.isArray(tr.setpieces) && tr.setpieces.length > 0) {
    const spStr = tr.setpieces
      .map((sp) => `${sp.id && sp.id !== sp.prefab ? `${sp.id}=` : ""}${sp.prefab}${sp.anchor ? `@${sp.anchor}` : ""}`)
      .join(", ");
    lines.push(`> setpiece: ${spStr}`);
  }

  const firstActors = tr.coarse_beats.find((b) => b.actors?.length > 0)?.actors || [];
  if (firstActors.length > 0) {
    const castStr = firstActors
      .map((a) => `${a.id}${a.anchor && !a.from && !a.move_to ? `@${a.anchor}` : ""}`)
      .join(", ");
    lines.push(`> cast: ${castStr}`);
  }

  const isNonHumanId = (aid) => {
    const c = tr.active_cast.find((x) => x.id === aid);
    return /mirror|oracle|portal|statue/i.test(`${aid} ${c?.prefab || ""} ${c?.name || ""}`);
  };
  const isWarmMood = (m) => /warm|gentle|joy|dawn|radiant|wonder|vigil/.test(String(m || "").toLowerCase());
  const firstMood = tr.coarse_beats[0]?.mood || "neutral";
  const firstHeldActor = firstActors.find((a) => Boolean(a.held_item)) || null;

  // 1. L2 Silent Scene-Opening Pillow / Atmospheric Hook when motivated by Pacing Profile (varied by scene index & mood!)
  if (tr.require_pillow_shot || isWarmMood(firstMood)) {
    lines.push(`silent (0.92s, ${firstMood}): 环境空镜呼吸建立`);
    lines.push(`  * 0.92s ENV_PILLOW (empty): 空间光影与建筑细节留白`);
  } else if (tr.pacing_profile === "micro_montage_climax" && firstActors.length > 0) {
    const humanLead = firstActors.find((a) => !isNonHumanId(a.id) && a.posture !== "lying_supine") || firstActors[0];
    if (firstHeldActor && !isNonHumanId(firstHeldActor.id)) {
      lines.push(`silent (0.84s, +${firstHeldActor.id}(held_item=${firstHeldActor.held_item}), ${firstMood}, ${tr.peak_tension}): 器物与气息先导`);
      lines.push(`  * 0.44s ECU_HANDS @${firstHeldActor.id} (hand=clutch, held_item=${firstHeldActor.held_item}): 手中器物悄然握紧`);
      lines.push(`  * 0.40s CU @${humanLead.id}: 屏息凝神切入`);
    } else if (!isNonHumanId(humanLead.id)) {
      lines.push(`silent (0.85s, ${firstMood}, ${tr.peak_tension}): 空间压迫先导`);
      lines.push(`  * 0.45s ENV_PILLOW (empty): 阴影与空间细节凝滞`);
      lines.push(`  * 0.40s ECU_EYES @${humanLead.id}: 目光微凝`);
    }
  }

  // 2. L3 Beat-by-Beat Cinema Shot-Phrase Decomposition (offline deterministic fallback)
  tr.coarse_beats.forEach((b, bIdx) => {
    const isSpk = b.speaker && b.speaker !== "narrator" && !b.silent;
    const spkLabel = b.silent ? "silent" : (isSpk ? b.speaker : "旁白");
    const intensity = Number(b.intensity ?? 0.55);
    const beatWarm = isWarmMood(b.mood);
    const actors = b.actors || [];
    const primaryAct = (isSpk && actors.find((a) => a.id === b.speaker)) || actors[0] || null;
    const listenerAct =
      actors.find((a) => a.id !== primaryAct?.id && a.vitality !== "unconscious" && !isNonHumanId(a.id)) ||
      actors.find((a) => a.id !== primaryAct?.id && a.vitality !== "unconscious") ||
      actors.find((a) => a.id !== primaryAct?.id) ||
      null;
    const moverAct = actors.find((a) => Boolean(a.move_to)) || null;
    const handoffTr = (b.state_transitions || []).find((t) => t.kind === "handoff");
    const collapseTr = (b.state_transitions || []).find((t) => t.kind === "collapse");

    const bMods = [];
    for (const a of actors) {
      if (isSpk && a.id === b.speaker) {
        if (a.from || a.move_to) bMods.push(`@${a.from || ""}->${a.move_to || ""}`);
        else if (a.anchor) bMods.push(`@${a.anchor}`);
        if (a.pose && a.pose !== "gesture") bMods.push(a.pose);
        if (a.form) bMods.push(`form=${a.form}`);
        if (a.held_item) bMods.push(`held_item=${a.held_item}`);
      } else {
        const sub = [];
        const loc = a.from || a.move_to ? `@${a.from || ""}->${a.move_to || ""}` : (a.anchor ? `@${a.anchor}` : "");
        if (a.pose && a.pose !== "idle") sub.push(a.pose);
        if (a.form) sub.push(`form=${a.form}`);
        if (a.held_item) sub.push(`held_item=${a.held_item}`);
        if (a.posture === "lying_supine") sub.push("lying_supine");
        bMods.push(`+${a.id}${loc}${sub.length ? `(${sub.join(",")})` : ""}`);
      }
    }
    if (b.mood) bMods.push(b.mood);
    bMods.push(String(intensity));
    if (b.vfx) bMods.push(`vfx=${b.vfx}`);
    if (b.pip_vision?.actor_id) bMods.push(`vision=${b.pip_vision.actor_id}`);
    const prefix = b.kind === "insert" && b.prop ? `[insert: ${b.prop}] ` : (b.kind === "finale" ? "[finale] " : "");
    lines.push(`${prefix}${spkLabel} (${bMods.join(", ")}): ${b.text}`);

    // Skip micro-shot sub-lines for pure symbolic macro prop inserts or charts
    if (b.kind === "insert" || b.kind === "chart" || !primaryAct) {
      return;
    }

    const pId = primaryAct.id;
    const pIsHuman = !isNonHumanId(pId);
    const lId = listenerAct?.id && listenerAct.id !== pId ? listenerAct.id : null;
    const lIsHuman = lId ? !isNonHumanId(lId) : false;
    const hasHeldProp = Boolean(handoffTr || actors.some((a) => a.held_item));

    if (b.kind === "finale") {
      if (lId) {
        lines.push(`  * 1.25s TWO_SHOT @${pId} -> @${lId}: 终章人物并肩回望`);
      } else {
        lines.push(`  * 1.15s MCU @${pId}: 终章神采定格`);
      }
      lines.push(`  * 2.20s ELS @${pId} (rig=CRANE_UP_FINALE): 升摇大远景收束全片`);
    } else if (collapseTr) {
      const vicId = collapseTr.actor_id || pId;
      lines.push(`  * 0.42s ECU_MOUTH @${vicId}: 呼吸骤停的瞬间`);
      lines.push(`  * 0.44s ECU_HANDS @${vicId} (hand=open): 手指无力松开`);
      lines.push(`  * 0.46s ECU_FEET @${vicId}: 倒地前脚步踉跄失衡`);
      lines.push(`  * 1.55s WS @${vicId} (high_angle, roll=-3.2): 身影轰然倒下`);
    } else if (moverAct) {
      const mId = moverAct.id;
      lines.push(`  * 1.45s ${bIdx === 0 ? "ELS" : "WS"} @${mId} (rig=LATERAL_TRACK): 移动横移跟拍`);
      if (!isNonHumanId(mId)) {
        lines.push(`  * 0.46s ECU_FEET @${mId}: 脚步踏入停步特写`);
      }
      lines.push(`  * 1.05s ${lId && lId !== mId ? `OTS @${mId} -> @${lId}` : `MCU @${mId}`}: 站定对视反应`);
    } else if (hasHeldProp && intensity >= 0.62) {
      const holderAct = actors.find((a) => a.id === (handoffTr?.from || "")) || actors.find((a) => a.held_item) || primaryAct;
      const holderId = holderAct.id;
      const heldProp = holderAct.held_item || null;
      const targetId = handoffTr?.to || lId || pId;
      if (!isNonHumanId(holderId)) {
        lines.push(`  * 0.46s ECU_HANDS @${holderId} (hand=clutch${heldProp ? `, held_item=${heldProp}` : ""}): 手中器物细节展示`);
      }
      if (targetId && !isNonHumanId(targetId)) {
        lines.push(`  * 0.40s ECU_EYES @${targetId} (reaction): 目光落向器物的微反应`);
      }
      const angleOpt = !beatWarm && intensity >= 0.84 ? ", low_angle" : "";
      lines.push(`  * 1.30s ${lId ? `OTS @${pId} -> @${lId}` : `MCU @${pId}`} (pose=hold_light${angleOpt}): 主体器物叙事推进`);
      if (targetId !== holderId) {
        lines.push(`  * 0.65s CU @${targetId} (reaction): 对方神情反应`);
      }
    } else if (intensity >= 0.78 || tr.pacing_profile === "micro_montage_climax") {
      const menaceAngle = !beatWarm && intensity >= 0.80 ? "low_angle" : "";
      const reactAngle = !beatWarm && intensity >= 0.82 ? "high_angle, " : "";
      if (pIsHuman && bIdx % 2 === 0) {
        lines.push(`  * 0.42s ECU_EYES @${pId}${menaceAngle ? ` (${menaceAngle})` : ""}: 眼神极特写切入`);
      } else if (lIsHuman) {
        lines.push(`  * 0.44s ECU_EYES @${lId} (reaction): 听者瞳孔震动微反应`);
      }
      const mainSize = bIdx % 3 === 0 ? (lId ? `OTS @${pId} -> @${lId}` : `MCU @${pId}`) : (bIdx % 3 === 1 ? `CU @${pId}` : (lId ? `TWO_SHOT @${pId} -> @${lId}` : `MS @${pId}`));
      lines.push(`  * 1.25s ${mainSize}${menaceAngle && !mainSize.startsWith("TWO_SHOT") ? ` (${menaceAngle})` : ""}: 戏剧冲突推进`);
      if (lId) {
        lines.push(`  * 0.56s CU @${lId} (${reactAngle}reaction): 对手反应切出`);
      } else if (pIsHuman) {
        lines.push(`  * 0.46s ECU_HANDS @${pId} (hand=${beatWarm ? "graceful" : "fist"}): 手部肢体潜台词`);
      }
    } else if (isSpk && lId) {
      const openSize = bIdx === 0 ? "TWO_SHOT" : (bIdx % 2 === 1 ? "OTS" : "MCU");
      lines.push(`  * 1.40s ${openSize} @${pId} -> @${lId}: 对话建立与主讲表达`);
      lines.push(`  * 0.55s ${bIdx % 2 === 0 && lIsHuman ? "ECU_EYES" : "CU"} @${lId} (reaction): 听者无声眼神反应（L-Cut）`);
      lines.push(`  * 0.95s CU @${pId}: 情绪落点收束`);
    } else {
      const firstSize = bIdx === 0 && !tr.require_pillow_shot ? "ELS" : "WS";
      lines.push(`  * 1.55s ${firstSize} @${pId}: 空间与人物关系建立`);
      lines.push(`  * 1.05s ${intensity >= 0.65 ? "CU" : "MCU"} @${pId}: 人物神态推进`);
    }
  });

  const content = lines.join("\n") + "\n";
  fs.writeFileSync(outPath, content, "utf8");
  return { sceneId, outPath, skipped: false, lineCount: lines.length };
}

/**
 * Assembles `director.manifest.json` + all `02-scenes/sc*.shots.vfs` into a unified `vf-story-graph/v1`!
 */
export function assembleDirectorRoomStory(projectDir) {
  const absDir = path.resolve(process.cwd(), projectDir);
  const manifestPath = path.join(absDir, "director.manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`director.manifest.json not found in ${absDir}. Run 'director init' first.`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const scenesDir = path.join(absDir, "02-scenes");

  // Auto-expand any missing scene `.shots.vfs` so partial manual/subagent scenes + auto scenes assemble seamlessly!
  for (const scId of manifest.scene_order || []) {
    const scPath = path.join(scenesDir, `${scId}.shots.vfs`);
    if (!fs.existsSync(scPath)) {
      expandSceneTreatmentToEkonteVfs(absDir, scId, { force: false });
    }
  }

  const headerVfs = storyGraphToVfs({
    id: manifest.id,
    title: manifest.title,
    subtitle: manifest.subtitle,
    style: manifest.style,
    narrator_voice: manifest.narrator_voice,
    cast: manifest.cast,
    locations: manifest.locations,
    scenes: [],
  });

  const bodyChunks = (manifest.scene_order || []).map((scId) =>
    fs.readFileSync(path.join(scenesDir, `${scId}.shots.vfs`), "utf8").trim()
  );
  const combinedVfs = `${headerVfs.trim()}\n\n${bodyChunks.join("\n\n")}\n`;
  const combinedVfsPath = path.join(absDir, `${manifest.id}.assembled.vfs`);
  fs.writeFileSync(combinedVfsPath, combinedVfs, "utf8");

  const storyGraph = parseVfsToStoryGraph(combinedVfs, {
    id: manifest.id,
    title: manifest.title,
    style: manifest.style,
  });
  return { storyGraph, combinedVfsPath, manifest };
}

/**
 * Stage L4: Editorial Rhythm, Shot-Phrase Density & Monotony Critic!
 * Audits per-scene ASL, sub-second micro-montage density, socket close-ups, reaction cutaways,
 * and flags ONLY specific weak scenes for targeted single-scene refinement.
 */
export async function critiqueDirectorRoomProject(projectDir, { flags = {} } = {}) {
  const absDir = path.resolve(process.cwd(), projectDir);
  const spinePath = path.join(absDir, "00-spine.json");
  const spine = fs.existsSync(spinePath)
    ? JSON.parse(fs.readFileSync(spinePath, "utf8"))
    : { electrocardiogram: [] };
  const spineByScene = new Map((spine.electrocardiogram || []).map((s) => [s.scene_id, s]));

  const { storyGraph, combinedVfsPath } = assembleDirectorRoomStory(absDir);
  const prefabsDir = path.resolve(WORKS_ROOT, flags.prefabs || "prefabs");
  const prefabRegistry = loadPrefabRegistry(prefabsDir);
  healPhysicalAndPropConstraints(storyGraph, prefabRegistry, { strict: false, healNotes: [] });
  const worldStory = solveWorldStateTimeline(storyGraph, prefabRegistry);
  const draftAudioMap = await synthesizeStoryAudio(worldStory, absDir, { mode: "draft" });
  const solvedShots = solveCinemaShots(worldStory, draftAudioMap);

  const shotsByScene = new Map();
  for (const sh of solvedShots) {
    if (!shotsByScene.has(sh.scene_id)) shotsByScene.set(sh.scene_id, []);
    shotsByScene.get(sh.scene_id).push(sh);
  }

  const sceneReports = [];
  const needsRefinementScenes = [];

  for (const sc of worldStory.scenes || []) {
    const scShots = shotsByScene.get(sc.id) || [];
    const sp = spineByScene.get(sc.id) || {};
    const totalDur = r2(scShots.reduce((a, s) => a + (s.duration || 0), 0));
    const asl = scShots.length > 0 ? r2(totalDur / scShots.length) : 0;
    const subSecondCount = scShots.filter((s) => s.duration < 1.0).length;
    const socketMicroCount = scShots.filter((s) =>
      ["ECU_EYES", "ECU_HANDS", "ECU_MOUTH", "ECU_FEET", "DETAIL_HANDS"].includes(s.shot_size)
    ).length;
    const pillowCount = scShots.filter((s) => s.shot_size === "ENV_PILLOW").length;
    const reactionCount = scShots.filter((s) => s.shot_type === "reaction_cutaway").length;
    const distinctSizes = new Set(scShots.map((s) => s.shot_size)).size;

    const issues = [];
    if ((sc.beats || []).length >= 2 && scShots.length <= (sc.beats || []).length) {
      issues.push(`[1Beat1ShotRegression] Only ${scShots.length} shots for ${sc.beats.length} beats (flat broadcast pacing).`);
    }
    if (sp.require_sub_second && subSecondCount === 0) {
      issues.push(`[ClimaxMissingSubSecond] Pacing '${sp.pacing_profile}' (tension=${sp.peak_tension}) has 0 post-timing <1.0s micro-cuts.`);
    }
    const stretchedInScene = scShots.filter(
      (s) =>
        s.shot_type === "micro_detail" &&
        ["ECU_EYES", "ECU_HANDS", "ECU_MOUTH", "ECU_FEET", "DETAIL_HANDS"].includes(s.shot_size) &&
        Number(s.duration || 0) > 1.25
    );
    if (stretchedInScene.length > 0) {
      issues.push(`[StretchedMicroSocket] ${stretchedInScene.length} micro-socket shot(s) stretched > 1.25s in ${sc.id}.`);
    }
    let runLen = 1;
    for (let i = 1; i < scShots.length; i++) {
      if (scShots[i].shot_size === scShots[i - 1].shot_size) {
        runLen++;
        if (runLen >= 4) {
          issues.push(`[MonotonousShotSizes] 4+ consecutive '${scShots[i].shot_size}' shots in ${sc.id}.`);
          break;
        }
      } else {
        runLen = 1;
      }
    }

    if (issues.length > 0) needsRefinementScenes.push(sc.id);
    sceneReports.push({
      scene_id: sc.id,
      pacing_profile: sp.pacing_profile || "standard",
      beats: (sc.beats || []).length,
      shots: scShots.length,
      duration_sec: totalDur,
      asl_sec: asl,
      sub_second_shots: subSecondCount,
      socket_micro_shots: socketMicroCount,
      pillow_shots: pillowCount,
      reaction_cuts: reactionCount,
      distinct_shot_sizes: distinctSizes,
      status: issues.length === 0 ? "PASS" : "NEEDS_REFINEMENT",
      issues,
    });
  }

  const totalFilmDur = r2(solvedShots.reduce((a, s) => a + (s.duration || 0), 0));
  const report = {
    story_id: worldStory.id,
    assembled_vfs: combinedVfsPath,
    total_scenes: (worldStory.scenes || []).length,
    total_editorial_shots: solvedShots.length,
    total_duration_sec: totalFilmDur,
    film_asl_sec: solvedShots.length ? r2(totalFilmDur / solvedShots.length) : 0,
    total_sub_second_shots: solvedShots.filter((s) => s.duration < 1.0).length,
    total_socket_micro_shots: solvedShots.filter((s) =>
      ["ECU_EYES", "ECU_HANDS", "ECU_MOUTH", "ECU_FEET", "DETAIL_HANDS"].includes(s.shot_size)
    ).length,
    passed: needsRefinementScenes.length === 0,
    needs_refinement_scenes: needsRefinementScenes,
    scenes: sceneReports,
  };

  fs.writeFileSync(path.join(absDir, "03-editorial-critique.json"), JSON.stringify(report, null, 2), "utf8");
  return report;
}
