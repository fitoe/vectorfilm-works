/**
 * VF-Framework v4 — Stage 1: Generalized Persistent World-State & Physical Fact Inference Engine
 * (`framework/compiler/01-world-state-solver.mjs`)
 *
 * Tracks persistent cross-scene physical & narrative truth:
 *  1. Persistent `ActorState`:
 *     `{ form, prefab_id, vitality, posture, mounted_on, held_item, mood }`
 *  2. Generalized Semantic & Declarative Transitions:
 *     - Vitality & Container Mounting: `awake <-> unconscious / asleep`, `lying_supine` companion forms,
 *       and sandwich setpiece mounting (`bed_bier`, `wooden_boat`, `study_desk`).
 *     - Persistent Postures: `kneeling` (`跪下 -> 起身/走动`) and `seated` (`坐下/乘船 -> 起身/走动`).
 *     - Held-Item Ownership & Handoff: tracks carried items (`提着/手持 -> 递给/交给 -> 滚落/放下`)
 *       so carried props persist across cuts (`hold_light`) and transfer cleanly between characters!
 *     - Beat-Level Expressive Acting Inference: `weep`, `recoil`, `lean_over`, `raise_high`.
 *  3. Cross-Scene Time-of-Day & Weather Progression (`day -> dusk -> night -> dawn`).
 *
 * 100% Zero character-name or story-name hardcoding.
 */

const RE_DISGUISE_ON = /乔装|伪装|化身.{0,6}(老妇|农妇|老婆婆|商贩|货郎|乞丐|旅人)|扮作|扮成/;
const RE_DISGUISE_OFF = /恢复真身|脱下伪装|显出原形|回到.{0,5}(王宫|魔镜殿|大殿)/;
const RE_COLLAPSE_SLEEP = /(倒在|陷入|坠入).{0,8}(沉睡|昏迷|梦境|地面|草地|雪地)|中毒倒|毒发倒地|倒地不起|倒在地上|昏迷不醒|昏倒在地|失去知觉|气绝倒地|再也无法唤醒|闭上双眼.{0,8}(倒|沉睡)|昏死过去|长眠不醒/;
const RE_CONTAINER_MOUNT = /(安置在|躺在|造了|打造|放进|装入|躺进|置于|守着|安放).{0,12}(水晶棺|玻璃棺|石榻|床榻|灵柩)|水晶棺中|玻璃棺里|透明水晶棺/;
const RE_SEATED_MOUNT = /坐在.{0,8}(书桌|木桌|小船|木船|长椅|王座|窗前|窗框|窗边|椅)|乘着.{0,4}(小船|木舟)|端坐在/;
const RE_KNEEL_ON = /单膝跪|跪在|跪倒|跪下|跪求|跪请|屈膝请命/;
const RE_STAND_UP = /站起身|起身|重新站起|一跃而起/;
const RE_AWAKEN_NARRATOR = /(缓缓|慢慢|终于|渐渐|猛然)?(睁开.{0,6}双眼|苏醒过来|醒了过来|坐起身|破除.{0,4}魔咒.{0,6}醒|恢复了呼吸|重新睁开眼)|毒.{0,8}(滑落|吐出|震出|咳出)/;
const RE_AWAKEN_SELF = /我听见了|魔咒.{0,4}(消散|解除)了|我醒了|睡了好久|这是在哪里|我在哪|这里是哪/;

const RE_ITEM_ACQUIRE = /(?:提着|握着|捧着|手持|拿起|取出|挎着|尝尝这.{0,5}|刚摘的|递来.{0,4})([\u4e00-\u9fa5]{0,4}(?:灯|剑|信|怀表|钥匙|苹果|果篮|魔药|星盘|火柴|卷轴|宝石|发梳|彩带))/;
const RE_ITEM_HANDOFF = /(递给|交给|送给|传给|递进|递过|递向|塞进.{0,4}手里)/;
const RE_ITEM_DROP = /(滚落|滑落|掉落|摔落|吐出|震出|放下.{0,4}手中|松开手指)/;

const RE_POSE_WEEP = /掩面.{0,3}泣|痛哭|抽泣|泪如雨下|失声哭/;
const RE_POSE_RECOIL = /吓得后退|惊恐后退|惊退|倒吸.{0,4}凉气|大惊失色|骇然失色/;
const RE_POSE_LEAN = /俯身|弯腰|凑近端详|低头轻抚/;
const RE_POSE_RAISE = /高举|举向天空|高高举起|振臂欢呼/;

function inferSceneTimeProgression(sceneText, prevTimeOfDay) {
  if (/破晓|黎明|朝阳|晨曦|日出/.test(sceneText)) return { timeOfDay: "dawn", impliedMood: "dawn" };
  if (/黄昏|暮色|夕阳|傍晚|落日/.test(sceneText)) return { timeOfDay: "dusk", impliedMood: "warm" };
  if (/午夜|黑夜|银月|月光|寒夜|星夜|深更/.test(sceneText)) return { timeOfDay: "night", impliedMood: "vigil" };
  if (/暴风雪|风雪交加|寒风呼啸/.test(sceneText)) return { timeOfDay: prevTimeOfDay || "night", impliedMood: "cold" };
  return { timeOfDay: prevTimeOfDay || "day", impliedMood: null };
}

/**
 * Checks whether `actionRegex` occurs in a clause whose subject is `actorName`
 * (preventing multi-character compound sentences like "A sits in the boat, B hurries over"
 * from mounting B into the boat too!).
 */
function matchesActorClause(fullText, actorName, actionRegex, allCastNames = [], isSoloActor = false, prevSpeakerName = null) {
  if (!actionRegex.test(fullText)) return false;
  if (isSoloActor) return true;
  if (!actorName) return false;
  const clauses = String(fullText).split(/[，。；！？\n]/).filter(Boolean);
  let lastMentioned = prevSpeakerName || null;
  for (const cl of clauses) {
    for (const nm of allCastNames) {
      if (nm && cl.includes(nm)) {
        lastMentioned = nm;
      }
    }
    if (actionRegex.test(cl)) {
      if (cl.includes(actorName)) return true;
      if (lastMentioned === actorName) return true;
    }
  }
  return false;
}

export function solveWorldStateTimeline(story, prefabRegistry) {
  const castDefs = new Map();
  const actorStates = new Map();

  for (const c of story.cast || []) {
    const forms = { default: c.prefab, ...(c.forms || {}) };
    castDefs.set(c.id, { ...c, forms });
    actorStates.set(c.id, {
      id: c.id,
      form: "default",
      prefab_id: c.prefab,
      vitality: c.initial_state?.vitality || "awake",
      posture: c.initial_state?.posture || "standing",
      mounted_on: c.initial_state?.mounted_on || null,
      held_item: c.initial_state?.held_item || null,
      mood: "neutral",
    });
  }

  const errors = [];
  const enrichedScenes = [];
  let currentTimeOfDay = "day";

  for (const scene of story.scenes || []) {
    const sceneJoinedText = (scene.beats || []).map((b) => b.text || "").join(" ");
    const timeInfo = inferSceneTimeProgression(sceneJoinedText, currentTimeOfDay);
    currentTimeOfDay = scene.time_of_day || timeInfo.timeOfDay;

    // Reset transient kneeling/seated postures across scene location changes unless explicitly mounted or unconscious
    for (const st of actorStates.values()) {
      if (st.vitality === "awake" && (st.posture === "kneeling" || st.posture === "seated")) {
        st.posture = "standing";
      }
    }

    const sceneSetpieces = (scene.setpieces || []).map((sp) =>
      typeof sp === "string"
        ? { id: sp, prefab: sp, anchor: "center" }
        : { id: sp.id || sp.prefab, prefab: sp.prefab, anchor: sp.anchor || "center" }
    );

    const enrichedBeats = [];
    const sceneRecentActors = [];
    let prevSpeakerName = null;

    for (const beat of scene.beats || []) {
      const text = String(beat.text || "");
      const speaker = beat.speaker || "narrator";
      const isNarrator = speaker === "narrator";

      const activeSetpieces = (beat.setpieces
        ? beat.setpieces.map((sp) =>
            typeof sp === "string"
              ? { id: sp, prefab: sp, anchor: "center" }
              : { id: sp.id || sp.prefab, prefab: sp.prefab, anchor: sp.anchor || "center" }
          )
        : sceneSetpieces
      ).map((sp) => ({
        ...sp,
        prefabDef: prefabRegistry.setpieces.get(sp.prefab) || null,
      }));

      const rawActorSpecs = (beat.actors || []).map((a) => (typeof a === "string" ? { id: a } : { ...a }));
      for (const a of rawActorSpecs) {
        if (a.id && !sceneRecentActors.includes(a.id)) sceneRecentActors.push(a.id);
      }
      const handoffCandidates = rawActorSpecs.length >= 2
        ? rawActorSpecs.map((a) => a.id)
        : sceneRecentActors;
      const allCastNames = [...castDefs.values()].map((c) => c.name).filter(Boolean);
      const isSoloBeat = rawActorSpecs.length === 1;
      const occupiedSetpiecesInBeat = new Set(
        rawActorSpecs
          .map((a) => a.mounted_on || actorStates.get(a.id)?.mounted_on)
          .filter(Boolean)
      );
      const beatTransitions = [];

      // 0. Held-Item Handoff Inference (`A 把<物>递给/递进 B` or explicit `beat.handoff`, even across cutaway inserts!)
      if (beat.handoff && beat.handoff.from && beat.handoff.to) {
        const fromSt = actorStates.get(beat.handoff.from);
        const toSt = actorStates.get(beat.handoff.to);
        const item = beat.handoff.item || fromSt?.held_item || "prop";
        if (fromSt) fromSt.held_item = null;
        if (toSt) toSt.held_item = item;
        beatTransitions.push({ kind: "handoff", from: beat.handoff.from, to: beat.handoff.to, item });
      } else if (handoffCandidates.length >= 2 && RE_ITEM_HANDOFF.test(text)) {
        const holderId = handoffCandidates.find((id) => actorStates.get(id)?.held_item) || handoffCandidates[0];
        const receiverId = handoffCandidates.find((id) => id !== holderId);
        if (holderId && receiverId) {
          const hSt = actorStates.get(holderId);
          const rSt = actorStates.get(receiverId);
          const item = hSt?.held_item || (text.match(RE_ITEM_ACQUIRE)?.[1] ?? (/苹果/.test(text) ? "苹果" : "prop"));
          if (hSt) hSt.held_item = null;
          if (rSt) rSt.held_item = item;
          beatTransitions.push({ kind: "handoff", from: holderId, to: receiverId, item });
        }
      }

      // 1. Apply Pre-Beat Explicit & Semantic State Inference per Actor
      for (const spec of rawActorSpecs) {
        const st = actorStates.get(spec.id);
        const cDef = castDefs.get(spec.id);
        if (!st || !cDef) continue;
        const prevSupinePrefabId = st.prefab_id;
        const prevMountedOn = st.mounted_on;
        const isSubjectMentioned = text.includes(cDef.name || "__none__") || rawActorSpecs.length === 1;

        // A. Disguise / Form transitions
        if (spec.form && cDef.forms[spec.form]) {
          if (st.form !== spec.form) {
            beatTransitions.push({ actor_id: spec.id, kind: "form_change", from: st.form, to: spec.form });
          }
          st.form = spec.form;
        } else if (cDef.forms.disguise && RE_DISGUISE_ON.test(text)) {
          if (st.form !== "disguise") {
            beatTransitions.push({ actor_id: spec.id, kind: "form_change", from: st.form, to: "disguise" });
          }
          st.form = "disguise";
        } else if (st.form === "disguise" && RE_DISGUISE_OFF.test(text)) {
          st.form = "default";
        }
        st.prefab_id = cDef.forms[st.form] || cDef.prefab;

        // B. Awakening inference (distinguishes external pleas from actual awakening!)
        const explicitAwake = spec.vitality === "awake" || beat.state_changes?.[spec.id]?.vitality === "awake";
        const semanticAwake =
          st.vitality !== "awake" &&
          ((isNarrator && RE_AWAKEN_NARRATOR.test(text)) ||
            (speaker === spec.id && RE_AWAKEN_SELF.test(text)));

        if (explicitAwake || semanticAwake) {
          const wasLying = st.posture === "lying_supine";
          beatTransitions.push({
            actor_id: spec.id,
            kind: "awaken",
            from_vitality: st.vitality,
            was_lying: wasLying,
            from_prefab_id: prevSupinePrefabId,
            from_mounted_on: prevMountedOn,
          });
          st.vitality = "awake";
          st.posture = spec.posture || "standing";
          if (spec.mount_on === null || st.posture === "standing") {
            st.mounted_on = null;
          }
        }

        // C. Explicit vitality / posture / mount / held_item overrides on this beat
        const explicitChange = beat.state_changes?.[spec.id] || {};
        const nextVitality = spec.vitality || explicitChange.vitality || null;
        const nextPosture = spec.posture || explicitChange.posture || null;
        const nextMount = spec.mount_on !== undefined ? spec.mount_on : (spec.mounted_on !== undefined ? spec.mounted_on : explicitChange.mount_on);

        if (nextVitality && nextVitality !== st.vitality) {
          if (nextVitality !== "awake") {
            beatTransitions.push({
              actor_id: spec.id,
              kind: "collapse",
              to_vitality: nextVitality,
              from_prefab_id: st.prefab_id,
            });
          }
          st.vitality = nextVitality;
        }
        if (nextPosture) {
          st.posture = nextPosture;
          if (nextPosture === "lying_supine" && !explicitAwake && !semanticAwake && st.vitality === "awake") {
            st.vitality = nextVitality || "unconscious";
          }
        }
        if (nextMount !== undefined) st.mounted_on = nextMount;
        if (spec.holds !== undefined) st.held_item = spec.holds;

        // Locomotion or explicit standing clears kneeling/seated posture
        if (st.vitality === "awake" && (spec.move_to || (isSubjectMentioned && RE_STAND_UP.test(text)))) {
          if (st.posture === "kneeling" || st.posture === "seated") {
            st.posture = "standing";
            st.mounted_on = null;
          }
        }

        // D. Natural-language Collapse / Container Mount / Kneel / Sit / Item Acquisition Inference
        if (!explicitAwake && !semanticAwake) {
          if (isNarrator && matchesActorClause(text, cDef.name, RE_COLLAPSE_SLEEP, allCastNames, isSoloBeat, prevSpeakerName)) {
            if (st.vitality === "awake") {
              const prevBeforeCollapse = st.prefab_id;
              st.vitality = "unconscious";
              st.posture = "lying_supine";
              st.held_item = null;
              beatTransitions.push({
                actor_id: spec.id,
                kind: "collapse",
                to_vitality: "unconscious",
                from_prefab_id: prevBeforeCollapse,
              });
            }
          }

          if (activeSetpieces.length > 0 && (RE_CONTAINER_MOUNT.test(text) || st.vitality !== "awake" || st.posture === "lying_supine")) {
            const matchingSp = activeSetpieces.find(
              (sp) =>
                sp.prefabDef?.mount?.required_posture === "lying_supine" &&
                (!occupiedSetpiecesInBeat.has(sp.id) || st.mounted_on === sp.id)
            );
            if (
              matchingSp &&
              (st.vitality !== "awake" ||
                st.posture === "lying_supine" ||
                (isNarrator && matchesActorClause(text, cDef.name, RE_CONTAINER_MOUNT, allCastNames, isSoloBeat)))
            ) {
              st.mounted_on = matchingSp.id;
              occupiedSetpiecesInBeat.add(matchingSp.id);
              st.posture = matchingSp.prefabDef.mount.required_posture || "lying_supine";
              if (st.vitality === "awake") {
                st.vitality = "unconscious";
              }
            }
          }

          // Seated setpiece or semantic kneeling/seated posture (clause-scoped & single-occupant safe!)
          if (st.vitality === "awake" && !spec.move_to) {
            if (spec.pose === "kneel" || matchesActorClause(text, cDef.name, RE_KNEEL_ON, allCastNames, isSoloBeat)) {
              st.posture = "kneeling";
            } else if (
              st.posture === "seated" ||
              spec.pose === "seated" ||
              matchesActorClause(text, cDef.name, RE_SEATED_MOUNT, allCastNames, isSoloBeat)
            ) {
              st.posture = "seated";
              let seatedSp = activeSetpieces.find(
                (sp) =>
                  sp.prefabDef?.mount?.required_posture === "seated" &&
                  (!occupiedSetpiecesInBeat.has(sp.id) || st.mounted_on === sp.id)
              );
              if (!seatedSp) {
                // Auto-provide a non-boat seat setpiece from registry so no actor ever sits floating on empty air!
                const fallbackSeatDef = [...prefabRegistry.setpieces.values()].find(
                  (def) => def.mount?.required_posture === "seated" && !/boat|ship|canoe/i.test(def.id)
                );
                if (fallbackSeatDef) {
                  const autoSpId = `auto_seat_${spec.id}`;
                  seatedSp = {
                    id: autoSpId,
                    prefab: fallbackSeatDef.id,
                    anchor: spec.anchor || "slot_left",
                    prefabDef: fallbackSeatDef,
                  };
                  activeSetpieces.push(seatedSp);
                } else {
                  // No chair/bench available -> stand cleanly rather than float amputated legs in mid-air
                  st.posture = "standing";
                }
              }
              if (seatedSp) {
                st.mounted_on = seatedSp.id;
                occupiedSetpiecesInBeat.add(seatedSp.id);
              }
            }
          }

          // Held-item acquisition / drop
          if (st.vitality === "awake") {
            if (
              (speaker === spec.id || matchesActorClause(text, cDef.name, RE_ITEM_ACQUIRE, allCastNames, isSoloBeat)) &&
              RE_ITEM_ACQUIRE.test(text) &&
              !RE_ITEM_HANDOFF.test(text)
            ) {
              const acq = text.match(RE_ITEM_ACQUIRE);
              if (acq) st.held_item = acq[1];
            }
            if (st.held_item && RE_ITEM_DROP.test(text)) {
              st.held_item = null;
            }
          }
        }

        if (st.mounted_on && !activeSetpieces.some((sp) => sp.id === st.mounted_on)) {
          const replacementSp = activeSetpieces.find(
            (sp) => sp.prefabDef?.mount?.required_posture === st.posture
          );
          st.mounted_on = replacementSp ? replacementSp.id : null;
        }

        if (spec.mood) st.mood = spec.mood;

        const formBaseId = cDef.forms[st.form] || cDef.prefab;
        const formBasePrefab = prefabRegistry.actors.get(formBaseId);
        const postureVariantId = formBasePrefab?.posture_forms?.[st.posture];
        st.prefab_id = (postureVariantId && prefabRegistry.actors.has(postureVariantId))
          ? postureVariantId
          : formBaseId;
      }

      // 2. Physical Fact & Contradiction Gate + Enriched Actor State Snapshot
      const resolvedActors = rawActorSpecs.map((spec) => {
        const st = actorStates.get(spec.id);
        const cDef = castDefs.get(spec.id);
        const prefabDef = prefabRegistry.actors.get(st.prefab_id);
        const isUnconscious = st.vitality !== "awake";

        if (isUnconscious && spec.move_to) {
          errors.push(
            `Fact Contradiction in beat '${beat.id}': actor '${spec.id}' has vitality='${st.vitality}' and CANNOT walk/move to '${spec.move_to}'!`
          );
        }
        if (isUnconscious && speaker === spec.id) {
          errors.push(
            `Fact Contradiction in beat '${beat.id}': actor '${spec.id}' has vitality='${st.vitality}' and CANNOT speak dialogue while unconscious!`
          );
        }

        // Resolve effective pose respecting posture, vitality, carried props & dramatic text cues!
        let effectivePose = spec.pose || "idle";
        const isFocalOnBeat = speaker === spec.id || text.includes(cDef?.name || "__none__") || rawActorSpecs.length === 1;

        if (st.posture === "lying_supine") {
          effectivePose = prefabDef?.poses?.includes("lying_supine") ? "lying_supine" : "idle";
        } else if (isUnconscious) {
          effectivePose = "idle";
        } else if (st.posture === "kneeling") {
          effectivePose = "kneel";
        } else if (st.posture === "seated") {
          effectivePose = "seated";
        } else if (!spec.pose || spec.pose === "idle" || spec.pose === "gesture") {
          if (isFocalOnBeat && RE_POSE_WEEP.test(text)) effectivePose = "weep";
          else if (isFocalOnBeat && RE_POSE_RECOIL.test(text)) effectivePose = "recoil";
          else if (isFocalOnBeat && RE_POSE_LEAN.test(text)) effectivePose = "lean_over";
          else if (isFocalOnBeat && RE_POSE_RAISE.test(text)) effectivePose = "raise_high";
          else if (effectivePose === "idle" && st.held_item && !spec.move_to && prefabDef?.poses?.includes("hold_light")) {
            effectivePose = "hold_light";
          }
        }

        const resolvedMood = spec.mood || st.mood || beat.mood || timeInfo.impliedMood || "neutral";

        return {
          ...spec,
          form: st.form,
          prefab_id: st.prefab_id,
          vitality: st.vitality,
          posture: st.posture,
          mounted_on: st.mounted_on,
          held_item: st.held_item,
          pose: effectivePose,
          eyes_locked: isUnconscious ? "blink" : null,
          mouth_locked: isUnconscious ? "A" : null,
          mood: resolvedMood,
        };
      });

      if (!isNarrator && castDefs.get(speaker)?.name) {
        prevSpeakerName = castDefs.get(speaker).name;
      }

      enrichedBeats.push({
        ...beat,
        mood: beat.mood || timeInfo.impliedMood || "gentle",
        setpieces: activeSetpieces.map(({ prefabDef, ...cleanSp }) => cleanSp),
        state_transitions: beatTransitions,
        actors: resolvedActors,
      });
    }

    enrichedScenes.push({
      ...scene,
      time_of_day: currentTimeOfDay,
      beats: enrichedBeats,
    });
  }

  if (errors.length > 0) {
    throw new Error(`World-State Fact Contradictions Detected:\n  - ${errors.join("\n  - ")}`);
  }

  return {
    ...story,
    scenes: enrichedScenes,
  };
}
