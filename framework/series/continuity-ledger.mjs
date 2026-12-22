/**
 * VF-Framework v6 — Pillar 3: Cross-Sequence & Cross-Episode Continuity State Ledger
 * (`framework/series/continuity-ledger.mjs`)
 *
 * Prevents multi-sequence and multi-episode continuity errors ("穿帮") at compile time:
 *  1. Hydrates initial world state (`actors`, `props`, `time_of_day`, active `form`/costume variant,
 *     `vitality`, `held_item`, `last_location`) from the preceding sequence/episode's `continuity-ledger.json`.
 *  2. Enforces `[ContinuityGate]` checks:
 *     - `[ContinuityGate/DeadActorActive]`: deceased actor speaking/acting in a non-flashback scene without `revive=true`.
 *     - `[ContinuityGate/DestroyedPropUsed]`: destroyed/shattered prop reused in a non-flashback scene.
 *     - `[ContinuityGate/TeleportWarning]`: diagnostic note when an actor jumps across distant locations
 *       between consecutive scenes/episodes without transition/travel cue.
 *  3. Exports `continuity-ledger.json` (`vf-continuity-ledger/v1`) at the end of every build, sequence, and episode.
 */
import fs from "node:fs";
import path from "node:path";

const RE_PROP_DESTROYED = /(摔碎|粉碎|化为灰烬|化作灰烬|彻底销毁|烧毁|折断|炸裂|碎成.{0,4}片)/;
const RE_ACTOR_DEATH = /(气绝身亡|命丧当场|彻底死去|化作灰烬|坠入深渊身亡|断了气)/;
const RE_TRAVEL_CUE = /(来到|赶到|回到|抵达|穿过|踏入|走进|奔向|逃往|飞往|转眼来到|次日|数日后|第二天)/;

export function createEmptyContinuityLedger({ seriesId = null, episodeId = null, sequenceId = null } = {}) {
  return {
    schema: "vf-continuity-ledger/v1",
    series_id: seriesId,
    episode_id: episodeId,
    sequence_id: sequenceId,
    exported_at: new Date().toISOString(),
    world: {
      time_of_day: "day",
      last_scene_location: null,
    },
    actors: {},
    props: {},
    continuity_warnings: [],
  };
}

export function loadContinuityLedger(ledgerInput, baseDir = process.cwd()) {
  if (!ledgerInput) return null;
  if (typeof ledgerInput === "object" && ledgerInput.schema === "vf-continuity-ledger/v1") {
    return ledgerInput;
  }
  if (typeof ledgerInput === "string") {
    const resolved = path.resolve(baseDir, ledgerInput);
    const target =
      fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()
        ? path.join(resolved, "continuity-ledger.json")
        : resolved;
    if (fs.existsSync(target) && fs.statSync(target).isFile()) {
      return JSON.parse(fs.readFileSync(target, "utf8"));
    }
  }
  return null;
}

export function saveContinuityLedger(ledger, outPath) {
  const target =
    fs.existsSync(outPath) && fs.statSync(outPath).isDirectory()
      ? path.join(outPath, "continuity-ledger.json")
      : outPath;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(ledger, null, 2), "utf8");
  return target;
}

/**
 * Hydrates `actorStates`, `propStates`, and `initialTimeOfDay` from an optional `entryLedger`.
 */
export function hydrateStateFromLedger(entryLedger, actorStates, castDefs) {
  const propStates = new Map();
  const lastLocationByActor = new Map();
  if (!entryLedger) {
    return {
      propStates,
      lastLocationByActor,
      initialTimeOfDay: "day",
    };
  }

  for (const [pid, pInfo] of Object.entries(entryLedger.props || {})) {
    propStates.set(pid, { ...pInfo });
  }

  for (const [aid, aInfo] of Object.entries(entryLedger.actors || {})) {
    if (aInfo.last_location) {
      lastLocationByActor.set(aid, aInfo.last_location);
    }
    const st = actorStates.get(aid);
    const cDef = castDefs.get(aid);
    if (!st || !cDef) continue;
    if (aInfo.form && cDef.forms?.[aInfo.form]) {
      st.form = aInfo.form;
      st.prefab_id = cDef.forms[aInfo.form];
    }
    if (aInfo.vitality) st.vitality = aInfo.vitality;
    if (aInfo.posture) st.posture = aInfo.posture;
    if (aInfo.mounted_on !== undefined) st.mounted_on = aInfo.mounted_on;
    if (aInfo.held_item !== undefined) st.held_item = aInfo.held_item;
    if (aInfo.mood) st.mood = aInfo.mood;
  }

  return {
    propStates,
    lastLocationByActor,
    initialTimeOfDay: entryLedger.world?.time_of_day || "day",
  };
}

/**
 * Inspects a beat for `[ContinuityGate]` violations and updates prop/actor lifecycle state (`destroyed`, `dead`, `last_location`).
 */
export function checkAndAdvanceContinuityBeat({
  scene,
  beat,
  speaker,
  rawActorSpecs,
  actorStates,
  castDefs,
  propStates,
  lastLocationByActor,
  checkedSceneActors,
  errors,
  warnings,
}) {
  const isFlashback = Boolean(scene.flashback || beat.flashback);
  const canonicalLoc = scene.canonical_location || scene.location;
  const text = String(beat.text || "");

  // 1. Prop Lifecycle & `[ContinuityGate/DestroyedPropUsed]`
  if (beat.prop) {
    const pState = propStates.get(beat.prop) || { id: beat.prop, status: "intact", holder_id: null, last_location: canonicalLoc };
    if (!isFlashback && pState.status === "destroyed" && !beat.restore_prop) {
      errors.push(
        `[ContinuityGate/DestroyedPropUsed] Beat '${beat.id}' in scene '${scene.id}' uses prop '${beat.prop}', which was already destroyed earlier (${pState.destroyed_in || "previous episode/scene"})!`
      );
    }
    if (!isFlashback && RE_PROP_DESTROYED.test(text)) {
      pState.status = "destroyed";
      pState.destroyed_in = `${scene.id}.${beat.id}`;
    }
    pState.last_location = canonicalLoc;
    propStates.set(beat.prop, pState);
  }

  // 2. Actor Lifecycle (`dead` / `revive`) & Cross-Scene Location Jump Diagnostics
  const presentIds = new Set(rawActorSpecs.map((a) => a.id));
  if (speaker && speaker !== "narrator") presentIds.add(speaker);

  for (const aid of presentIds) {
    const st = actorStates.get(aid);
    const cDef = castDefs.get(aid);
    if (!st || !cDef) continue;
    const spec = rawActorSpecs.find((a) => a.id === aid) || {};

    if (spec.revive) {
      st.vitality = "awake";
      st.posture = "standing";
      st.mounted_on = null;
    }

    if (!isFlashback && st.vitality === "dead" && !spec.revive) {
      errors.push(
        `[ContinuityGate/DeadActorActive] Beat '${beat.id}' in scene '${scene.id}': actor '${aid}' (${cDef.name}) has vitality='dead' from earlier continuity and cannot act/speak outside a flashback without 'revive=true'!`
      );
    }

    // Track location transitions once per actor per scene
    const sceneKey = `${scene.id}::${aid}`;
    if (!isFlashback && !checkedSceneActors.has(sceneKey)) {
      checkedSceneActors.add(sceneKey);
      const prevLoc = lastLocationByActor.get(aid);
      if (prevLoc && prevLoc !== canonicalLoc) {
        const hasEntranceOrTravel =
          Boolean(spec.from || spec.move_to || scene.transition) ||
          RE_TRAVEL_CUE.test(text);
        if (!hasEntranceOrTravel) {
          warnings.push(
            `[Continuity/LocationShift] '${aid}' moved '${prevLoc}' -> '${canonicalLoc}' at ${scene.id}.${beat.id} without explicit travel/transition cue.`
          );
        }
      }
      lastLocationByActor.set(aid, canonicalLoc);
    }

    // Explicit death detection (`vitality: "dead"` or unambiguous fatal narration on solo/named subject)
    if (spec.vitality === "dead") {
      st.vitality = "dead";
      st.posture = "lying_supine";
    } else if (
      !isFlashback &&
      RE_ACTOR_DEATH.test(text) &&
      (text.includes(cDef.name || "__none__") || presentIds.size === 1)
    ) {
      st.vitality = "dead";
      st.posture = "lying_supine";
    }
  }
}

/**
 * Serializes the end-of-run world state into a `vf-continuity-ledger/v1` snapshot.
 */
export function buildExitContinuityLedger({
  story,
  actorStates,
  propStates,
  lastLocationByActor,
  currentTimeOfDay,
  warnings = [],
}) {
  const lastScene = (story.scenes || [])[story.scenes.length - 1] || null;
  const actorsOut = {};
  for (const [aid, st] of actorStates.entries()) {
    actorsOut[aid] = {
      id: aid,
      form: st.form || "default",
      vitality: st.vitality || "awake",
      posture: st.posture || "standing",
      mounted_on: st.mounted_on || null,
      held_item: st.held_item || null,
      mood: st.mood || "neutral",
      last_location: lastLocationByActor.get(aid) || lastScene?.canonical_location || lastScene?.location || null,
    };
  }

  // Also index held items in `props` table so cross-episode prop queries see current holder!
  const propsOut = {};
  for (const [pid, pSt] of propStates.entries()) {
    propsOut[pid] = { ...pSt };
  }
  for (const [aid, st] of actorStates.entries()) {
    if (st.held_item) {
      propsOut[st.held_item] = {
        ...(propsOut[st.held_item] || { id: st.held_item, status: "intact" }),
        holder_id: aid,
        last_location: actorsOut[aid].last_location,
      };
    }
  }

  return {
    schema: "vf-continuity-ledger/v1",
    story_id: story.id,
    series_id: story.series_id || null,
    episode_id: story.episode || story.id,
    sequence_id: story.sequence || null,
    exported_at: new Date().toISOString(),
    world: {
      time_of_day: currentTimeOfDay || "day",
      last_scene_location: lastScene?.canonical_location || lastScene?.location || null,
    },
    actors: actorsOut,
    props: propsOut,
    continuity_warnings: warnings,
  };
}
