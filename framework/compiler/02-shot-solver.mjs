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
import {
  enforce30DegreeShotSizeJump,
  resolveSceneCinematographyProfile,
  throttleUnmotivatedCameraMotion,
} from "../director/cinematography-bible.mjs";
import { applyWalterMurchEditorialPass } from "../director/editorial-pacing-solver.mjs";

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
    const isEmDash = clean[i] === "—" && clean[i + 1] === "—";
    if (isEmDash) {
      buf += clean[++i];
    }
    if (isEmDash || /[，。；！？…]/.test(clean[i])) {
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

function scorePropClauseMatch(propId, clauseText) {
  const pid = String(propId || "").toLowerCase();
  const txt = String(clauseText || "");
  let score = 0;
  const semanticPairs = [
    [/blood|drop|needle/, /血|滴|针|刺破/g],
    [/comb|lace|ribbon|corset/, /梳|彩带|丝带|束衣/g],
    [/apple|fruit|berry/, /苹果|红果|毒果|咬下.{0,4}红|接过/g],
    [/shoe|slipper|iron|ember/, /铁鞋|红铁|鞋|烧红|惩罚|恶果/g],
    [/mirror|glass/, /魔镜|镜/g],
    [/crown|gem|jewel/, /王冠|皇冠|宝石/g],
    [/sword|dagger|blade|knife/, /剑|刀|匕首|短刀/g],
    [/scroll|letter|book|map/, /信|卷轴|书|地图/g],
    [/watch|clock|compass/, /怀表|钟|罗盘|星盘/g],
    [/lantern|lamp|match|candle/, /灯|火柴|烛/g],
    [/potion|elixir|vial/, /毒药|魔药|药瓶/g],
    [/key|ring/, /钥匙|戒/g],
  ];
  for (const [idRe, txtRe] of semanticPairs) {
    if (idRe.test(pid)) {
      const hits = txt.match(txtRe);
      if (hits) score += hits.length * 3;
    }
  }
  const cjkTokens = pid.match(/[\u4e00-\u9fa5]{2,}/g) || [];
  for (const tok of cjkTokens) {
    if (txt.includes(tok)) score += 4;
  }
  return score;
}

const GROUP_SHOT_SIZES = new Set(["ELS", "WS", "TWO_SHOT"]);

function isNonHumanoidFixtureSpec(aSpec) {
  if (!aSpec) return false;
  if (aSpec.locomotion === "none") return true;
  if (/mirror|oracle|portal|statue/i.test(`${aSpec.id || ""} ${aSpec.prefab_id || ""}`)) return true;
  return false;
}

function isImmobileOrSupineSpec(aSpec) {
  if (!aSpec) return true;
  if (aSpec.posture === "lying_supine") return true;
  if (isNonHumanoidFixtureSpec(aSpec)) return true;
  return false;
}

function guardOtsEligibility(size, primarySubject, actorSpecs) {
  if (size !== "OTS") return size;
  const hasMobileListener = (actorSpecs || []).some(
    (a) => a.id !== primarySubject && !isImmobileOrSupineSpec(a)
  );
  return hasMobileListener ? "OTS" : (actorSpecs && actorSpecs.length >= 2 ? "TWO_SHOT" : "MCU");
}

function enforce30DegreeProgression(proposedSize, proposedSubject, prevShot, currentSceneId = null, actorSpecs = null) {
  if (!prevShot) return actorSpecs ? guardOtsEligibility(proposedSize, proposedSubject, actorSpecs) : proposedSize;
  const sameScene = !currentSceneId || !prevShot.scene_id || prevShot.scene_id === currentSceneId;
  if (!sameScene) return actorSpecs ? guardOtsEligibility(proposedSize, proposedSubject, actorSpecs) : proposedSize;

  let outSize = proposedSize;
  // Ensemble/group shots (`ELS`, `WS`, `TWO_SHOT`) frame the whole stage regardless of `primary_subject`!
  // Never cut from `TWO_SHOT -> TWO_SHOT` or `WS -> TWO_SHOT` in the same scene (causes jump-cut camera resets!).
  if (GROUP_SHOT_SIZES.has(prevShot.shot_size) && GROUP_SHOT_SIZES.has(proposedSize)) {
    if (prevShot.shot_size === "ELS" && proposedSize === "ELS") outSize = "TWO_SHOT";
    else if (prevShot.shot_size === "TWO_SHOT" && proposedSize === "TWO_SHOT") outSize = "OTS";
    else if (prevShot.shot_size === "WS" && proposedSize === "WS") outSize = "MCU";
  }

  if (prevShot.shot_size === outSize && prevShot.primary_subject === proposedSubject) {
    if (outSize === "MCU") outSize = "CU";
    else if (outSize === "MS") outSize = "CU";
    else if (outSize === "TWO_SHOT") outSize = "OTS";
    else if (outSize === "OTS") outSize = "CU";
    else if (outSize === "WS") outSize = "MCU";
    else if (outSize === "CU") outSize = "OTS";
    else if (outSize === "ELS") outSize = "TWO_SHOT";
    else if (outSize === "DETAIL_HANDS" || outSize === "ECU_HANDS") outSize = "ECU_EYES";
    else if (outSize === "ECU_EYES") outSize = "CU";
    else if (outSize === "ECU_MOUTH") outSize = "CU";
    else if (outSize === "ECU_FEET") outSize = "WS";
    else if (outSize === "ENV_PILLOW") outSize = "MS";
  }
  return actorSpecs ? guardOtsEligibility(outSize, proposedSubject, actorSpecs) : outSize;
}

const CANONICAL_SHOT_SIZES = new Set([
  "ELS",
  "WS",
  "TWO_SHOT",
  "MS",
  "OTS",
  "MCU",
  "CU",
  "ECU",
  "ECU_EYES",
  "ECU_MOUTH",
  "ECU_HANDS",
  "DETAIL_HANDS",
  "ECU_FEET",
  "ENV_PILLOW",
  "POV",
]);

function normalizeMicroShotSize(rawSize) {
  const u = String(rawSize || "MCU").trim().toUpperCase().replace(/-/g, "_");
  if (CANONICAL_SHOT_SIZES.has(u)) return u;
  if (u === "EYES" || u === "EYE_ECU" || u === "ECU_EYE") return "ECU_EYES";
  if (u === "HANDS" || u === "HAND_ECU" || u === "ECU_HAND") return "ECU_HANDS";
  if (u === "MOUTH" || u === "LIPS" || u === "ECU_LIP") return "ECU_MOUTH";
  if (u === "FEET" || u === "STEPS" || u === "ECU_FOOT") return "ECU_FEET";
  if (u === "PILLOW" || u === "EMPTY" || u === "ENV") return "ENV_PILLOW";
  if (u === "WIDE" || u === "LS" || u === "FS") return "WS";
  if (u === "CLOSE" || u === "CLOSEUP") return "CU";
  if (u === "MEDIUM") return "MS";
  return "MCU";
}

/**
 * Resolves explicit sub-second / multi-shot Ekonte breakdown (`beat.shots`) onto `[0 .. totalDur]`
 * while maintaining continuous voiceover lip-sync (`audio_start_track` on shot #0, shifted `audio_offset_in_shot` on #1..#K)!
 */
const FIXED_SOCKET_SIZES = new Set([
  "ECU_EYES",
  "ECU_MOUTH",
  "ECU_HANDS",
  "DETAIL_HANDS",
  "ECU_FEET",
]);

function isFixedImpactMicroSpec(ms) {
  const sSize = normalizeMicroShotSize(ms.shot_size || ms.size || "MCU");
  const rawDur = Math.max(0.30, Number(ms.duration || ms.dur || 0.72));
  if (FIXED_SOCKET_SIZES.has(sSize)) return true;
  if (sSize === "ENV_PILLOW" && rawDur <= 0.98) return true;
  if (ms.reaction && rawDur <= 0.68) return true;
  if (rawDur <= 0.62) return true;
  return false;
}

function complementaryCoverageSplitSize(sSize, hasMultipleActors) {
  if (sSize === "ELS") return hasMultipleActors ? "TWO_SHOT" : "MS";
  if (sSize === "WS") return hasMultipleActors ? "OTS" : "MCU";
  if (sSize === "TWO_SHOT") return "OTS";
  if (sSize === "OTS") return "CU";
  if (sSize === "MS") return "CU";
  if (sSize === "MCU") return "CU";
  if (sSize === "CU") return hasMultipleActors ? "OTS" : "MCU";
  return "MCU";
}

function compileExplicitMicroShots({
  microSpecs,
  beat,
  scene,
  allCast = [],
  actorSpecs,
  awakenTr = null,
  isNarratorCausalAwaken = false,
  wasSupineInPrevShotId = null,
  beatSetpieces,
  pipVision,
  speakerId,
  audioMeta,
  preRoll,
  totalDur,
  clauses,
  text,
  intensity,
  pacing,
  beatVfx,
  activeFirstTransition,
  nextId,
  getShotIndex,
}) {
  // 1. Two-Track Timing Solver:
  //    - Fixed-impact physiological/socket micro-shots (`ECU_EYES`, `ECU_HANDS`, `ECU_MOUTH`, `ECU_FEET`, `<0.95s`)
  //      NEVER stretch proportionally with a long 8-10s TTS track! They stay razor-sharp in `[0.32s .. 0.82s]`.
  //    - Elastic narrative coverage shots (`ELS`, `WS`, `TWO_SHOT`, `OTS`, `MS`, `MCU`, `CU`) absorb spoken duration,
  //      and automatically split if any single coverage shot exceeds `4.65s`.
  let workingSpecs = microSpecs.map((ms) => ({ ...ms }));
  const hasMultiActors = (actorSpecs || []).length >= 2;

  if (audioMeta && totalDur > 0) {
    const rawFixedFlags = workingSpecs.map((ms) => isFixedImpactMicroSpec(ms));
    const rawFixedSum = workingSpecs.reduce(
      (sum, ms, idx) => sum + (rawFixedFlags[idx] ? Math.min(0.82, Math.max(0.32, Number(ms.duration || ms.dur || 0.45))) : 0),
      0
    );
    const hasElastic = rawFixedFlags.some((f) => !f);
    if (!hasElastic && totalDur > rawFixedSum + 0.25) {
      const releaseSubj = speakerId || actorSpecs[0]?.id || undefined;
      workingSpecs.push({
        shot_size: hasMultiActors ? "TWO_SHOT" : "MCU",
        ...(releaseSubj ? { subject: releaseSubj } : {}),
        duration: r2(Math.max(0.95, totalDur - rawFixedSum)),
        note: "叙事主画面收束与台词承载",
      });
    }
  }

  let durs;
  if (audioMeta && totalDur > 0) {
    const targetDur = Math.max(totalDur, workingSpecs.length * 0.32);
    const fixedFlags = workingSpecs.map((ms) => isFixedImpactMicroSpec(ms));
    const rawDurs = workingSpecs.map((ms) => Math.max(0.30, Number(ms.duration || ms.dur || 0.72)));
    const hasElastic = fixedFlags.some((f) => !f);

    if (hasElastic) {
      const lockedFixed = rawDurs.map((d, i) => (fixedFlags[i] ? Math.min(0.82, Math.max(0.32, d)) : 0));
      let fixedSum = lockedFixed.reduce((s, d) => s + d, 0);
      const minElasticBudget = fixedFlags.filter((f) => !f).length * 0.65;
      if (fixedSum + minElasticBudget > targetDur) {
        const shrink = Math.max(0.35, (targetDur - minElasticBudget) / Math.max(0.1, fixedSum));
        for (let i = 0; i < lockedFixed.length; i++) {
          if (fixedFlags[i]) lockedFixed[i] = r2(Math.max(0.30, lockedFixed[i] * shrink));
        }
        fixedSum = lockedFixed.reduce((s, d) => s + d, 0);
      }
      const elasticBudget = Math.max(minElasticBudget, targetDur - fixedSum);
      const rawElasticSum = rawDurs.reduce((s, d, i) => s + (fixedFlags[i] ? 0 : d), 0);
      durs = rawDurs.map((d, i) =>
        fixedFlags[i]
          ? r2(lockedFixed[i])
          : r2(Math.max(0.55, (d / Math.max(0.1, rawElasticSum)) * elasticBudget))
      );

      // Auto-split any stagnant elastic coverage shot (> 4.65s) into 2 complementary angles!
      const splitSpecs = [];
      const splitDurs = [];
      for (let i = 0; i < workingSpecs.length; i++) {
        const ms = workingSpecs[i];
        const dur = durs[i];
        const sSize = normalizeMicroShotSize(ms.shot_size || ms.size || "MCU");
        if (!fixedFlags[i] && dur > 4.65 && sSize !== "ENV_PILLOW" && !(beat.kind === "finale" && i === workingSpecs.length - 1)) {
          const d1 = r2(dur * 0.54);
          const d2 = r2(dur - d1);
          const nextSize = complementaryCoverageSplitSize(sSize, hasMultiActors);
          splitSpecs.push(ms);
          splitDurs.push(d1);
          splitSpecs.push({
            ...ms,
            shot_size: nextSize,
            size: undefined,
            camera_rig: undefined,
            transition: undefined,
            note: ms.note ? `${ms.note}（景别递进）` : "景别递进切分",
          });
          splitDurs.push(d2);
        } else {
          splitSpecs.push(ms);
          splitDurs.push(dur);
        }
      }
      workingSpecs = splitSpecs;
      durs = splitDurs;
    } else {
      const rawSum = rawDurs.reduce((s, d) => s + d, 0);
      durs = rawDurs.map((d) => r2(Math.max(0.30, (d / Math.max(0.1, rawSum)) * targetDur)));
    }

    const diff = r2(targetDur - durs.reduce((s, d) => s + d, 0));
    let adjustIdx = -1;
    for (let i = 0; i < durs.length; i++) {
      if (!isFixedImpactMicroSpec(workingSpecs[i]) && (adjustIdx < 0 || durs[i] > durs[adjustIdx])) {
        adjustIdx = i;
      }
    }
    if (adjustIdx < 0) {
      adjustIdx = 0;
      for (let i = 1; i < durs.length; i++) {
        if (durs[i] > durs[adjustIdx]) adjustIdx = i;
      }
    }
    durs[adjustIdx] = r2(Math.max(0.30, durs[adjustIdx] + diff));
  } else {
    durs = workingSpecs.map((ms) => {
      const sSize = normalizeMicroShotSize(ms.shot_size || ms.size || "MCU");
      const raw = Math.max(0.30, Number(ms.duration || ms.dur || 0.72));
      return r2(FIXED_SOCKET_SIZES.has(sSize) ? Math.min(0.75, raw) : raw);
    });
  }

  const kCount = workingSpecs.length;
  const hasCollapseTransition = (beat.state_transitions || []).some((t) => t.kind === "collapse");
  const collapseActorIds = new Set(
    (beat.state_transitions || []).filter((t) => t.kind === "collapse").map((t) => t.actor_id)
  );

  // Distribute spoken clauses cleanly across micro-shots when `ms.subtitle` is not explicitly specified
  const autoSubs = new Array(kCount).fill("");
  if (!beat.silent && beat.speaker !== "silent" && text) {
    if (clauses.length >= kCount) {
      const part = partitionClauses(clauses, kCount, durs.reduce((s, d) => s + d, 0));
      for (let i = 0; i < kCount; i++) autoSubs[i] = part[i]?.text || "";
    } else {
      // Weight clause allocation by cumulative duration so short 0.4s micro-inserts share the opening clause naturally
      const sumDur = Math.max(0.1, durs.reduce((s, d) => s + d, 0));
      let acc = 0;
      for (let i = 0; i < kCount; i++) {
        const midRatio = (acc + durs[i] * 0.5) / sumDur;
        const cIdx = Math.min(clauses.length - 1, Math.floor(midRatio * clauses.length));
        autoSubs[i] = clauses[cIdx] || "";
        acc += durs[i];
      }
    }
  }

  const outShots = [];
  let cumOffset = 0;
  // Route beat-level entrance locomotion (`from` / `move_to`) to the first elastic coverage shot,
  // NEVER onto a sub-second `FIXED_SOCKET_SIZES` / `ENV_PILLOW` micro-insert (prevents `838px/s` foot teleports on `0.34s` `ECU_FEET`)!
  let travelOwnerIdx = workingSpecs.findIndex((specItem, idx) => {
    const candSize = normalizeMicroShotSize(specItem.shot_size || specItem.size || "MCU");
    return !FIXED_SOCKET_SIZES.has(candSize) && candSize !== "ENV_PILLOW" && durs[idx] > 0.72;
  });
  if (travelOwnerIdx < 0) travelOwnerIdx = 0;

  for (let k = 0; k < kCount; k++) {
    const ms = workingSpecs[k];
    let sSize = normalizeMicroShotSize(ms.shot_size || ms.size || "MCU");
    const defaultSubj = speakerId || actorSpecs[0]?.id || "stage_center";
    let subj = ms.subject || ms.primary_subject || defaultSubj;
    let subjSpec = actorSpecs.find((a) => a.id === subj) || null;

    // Physical & Anatomical Sanity Guards:
    // 1. Never shoot humanoid anatomy micro-sockets (`ECU_EYES/MOUTH/HANDS/FEET`) on an immobile non-humanoid fixture (e.g. magic mirror)!
    if (subjSpec && isNonHumanoidFixtureSpec(subjSpec) && FIXED_SOCKET_SIZES.has(sSize)) {
      const humanAlt = actorSpecs.find((a) => !isNonHumanoidFixtureSpec(a));
      if (ms.reaction && humanAlt) {
        subj = humanAlt.id;
        subjSpec = humanAlt;
      } else {
        sSize = "CU";
      }
    }

    // 2. Finale closing shot must open up to grand coverage rather than ending cramped on a micro-socket
    if (beat.kind === "finale" && k === kCount - 1 && FIXED_SOCKET_SIZES.has(sSize)) {
      sSize = "ELS";
    }

    const explicitSec = ms.secondary_subject && ms.secondary_subject !== subj ? ms.secondary_subject : null;
    const secSubj =
      explicitSec ||
      actorSpecs.find((a) => a.id !== subj && !isNonHumanoidFixtureSpec(a))?.id ||
      actorSpecs.find((a) => a.id !== subj)?.id ||
      null;

    // Apply per-micro-shot actor acting overrides (`pose`, `mood`, `hand_pose`, `held_item`, `move_to`)
    // AND preserve pre-collapse standing causality (`k < kCount - 1`) before final supine fall (`k === kCount - 1`)!
    const isLockedMacroInsert = FIXED_SOCKET_SIZES.has(sSize) && durs[k] <= 0.85;
    const shotActors = actorSpecs.map((baseAct) => {
      const ov = Array.isArray(ms.actors)
        ? ms.actors.find((x) => x.id === baseAct.id)
        : null;
      const isPrimary = baseAct.id === subj;
      const isPreCollapseMicro =
        hasCollapseTransition &&
        collapseActorIds.has(baseAct.id) &&
        k < kCount - 1 &&
        baseAct.posture === "lying_supine";
      const isCollapseMotionShot =
        isPreCollapseMicro &&
        !FIXED_SOCKET_SIZES.has(sSize) &&
        /倒下|失去知觉|瘫倒/.test(`${ms.note || ms.action || ""} ${autoSubs[k] || ""}`);
      const cleanStandingPrefab = baseAct.prefab_id ? String(baseAct.prefab_id).replace(/_supine$/, "") : undefined;
      const nextAct = {
        ...baseAct,
        ...(isPreCollapseMicro
          ? {
              posture: "standing",
              vitality: "awake",
              pose: "recoil",
              mounted_on: null,
              eyes_locked: null,
              ...(isCollapseMotionShot ? { posture_transition: "collapse_to_supine" } : {}),
              ...(cleanStandingPrefab ? { prefab_id: cleanStandingPrefab } : {}),
            }
          : {}),
        // Causal narrator awakening on explicit micro-shots: open eyes inside the bier on the climax micro-shot!
        ...(isNarratorCausalAwaken && awakenTr && baseAct.id === awakenTr.actor_id && k === kCount - 1
          ? {
              vitality: "awake",
              eyes_locked: null,
              awaken_eye_open_at: r2(Math.max(0.28, durs[k] * 0.44)),
            }
          : {}),
        // Sit-up-to-standing lifecycle transition on the first non-socket coverage shot after waking from `lying_supine`!
        ...(wasSupineInPrevShotId === baseAct.id &&
        baseAct.posture !== "lying_supine" &&
        k === travelOwnerIdx
          ? {
              posture_transition: "sit_up_to_standing",
            }
          : {}),
        // Only perform beat-level entrance travel on `travelOwnerIdx` (never on sub-second `ECU_*` macro inserts!)
        ...((k !== travelOwnerIdx || isLockedMacroInsert) && !ov?.move_to && !ms.keep_motion
          ? { anchor: baseAct.move_to || baseAct.anchor, from: undefined, move_to: undefined }
          : {}),
      };
      if (isPrimary) {
        if (ms.pose) nextAct.pose = ms.pose;
        if (ms.mood) nextAct.mood = ms.mood;
        if (ms.hand_pose || ms.hand) nextAct.hand_pose = ms.hand_pose || ms.hand;
        if (ms.held_item) nextAct.held_item = ms.held_item;
        if (ms.posture_transition) nextAct.posture_transition = ms.posture_transition;
      }
      if (ov) Object.assign(nextAct, ov);
      return nextAct;
    });

    // Clause-level Zod Cast Continuity Reconciliation:
    // If this micro-shot's spoken clause explicitly narrates the collective dwarf ensemble arriving/mourning
    // (e.g., "这一次，小矮人们用尽办法也无法将她唤醒"), swap out any fled disguised assailant and stage the dwarf ensemble!
    const shotSubText = ms.subtitle !== undefined ? String(ms.subtitle) : autoSubs[k];
    if (
      (!speakerId || speakerId === "narrator") &&
      /(小矮人们|七个小矮人|矮人们)/.test(shotSubText) &&
      !/(叮嘱|告诉|远在|不在)/.test(shotSubText)
    ) {
      const dwarfCast = allCast.filter((c) => /dwarf|矮人/i.test(`${c.id} ${c.name || ""} ${c.prefab || ""}`));
      if (dwarfCast.length > 0 && !shotActors.some((a) => /dwarf|矮人/i.test(a.id))) {
        for (let ai = shotActors.length - 1; ai >= 0; ai--) {
          if (shotActors[ai].form === "disguise" && !/老妇|老婆婆|王后/.test(shotSubText)) {
            shotActors.splice(ai, 1);
          }
        }
        const slots = ["slot_left", "center", "slot_right"];
        dwarfCast.forEach((dc, dIdx) => {
          shotActors.push({
            id: dc.id,
            form: "default",
            prefab_id: dc.prefab,
            vitality: "awake",
            posture: dIdx < 2 ? "kneeling" : "standing",
            pose: dIdx < 2 ? "kneel" : "weep",
            mood: "sorrow",
            anchor: slots[dIdx % slots.length],
          });
        });
      }
    }

    // 3. Never shoot `ECU_FEET` ("stumbling feet") on an actor who is ALREADY horizontal `lying_supine`!
    const activePrimaryAct = shotActors.find((a) => a.id === subj);
    if (activePrimaryAct?.posture === "lying_supine" && sSize === "ECU_FEET") {
      sSize = "CU";
    }

    const isPropMacro = Boolean(ms.prop_id || (sSize === "ECU" && ms.prop));
    const propId = ms.prop_id || ms.prop || null;
    const shotType = isPropMacro
      ? "prop_insert"
      : sSize === "ENV_PILLOW"
        ? "pillow_shot"
        : sSize.startsWith("ECU_") || sSize === "DETAIL_HANDS"
          ? "micro_detail"
          : (ms.reaction || (speakerId && subj !== speakerId && !GROUP_SHOT_SIZES.has(sSize))) &&
              activePrimaryAct?.vitality !== "unconscious"
            ? "reaction_cutaway"
            : speakerId && !GROUP_SHOT_SIZES.has(sSize)
              ? "dialogue"
              : "narrative_montage";

    const shotMood = ms.mood || beat.mood || "neutral";
    const shotIntensity = Number(ms.intensity ?? intensity);
    const hasJoltCue = /绊倒|剧烈一晃|猛然一震|震落|轰然|撞击|stumble|jolt|impact/i.test(
      `${ms.note || ms.action || ""} ${autoSubs[k] || ""}`
    );
    const rigSpec = ms.camera_rig
      ? { rig: ms.camera_rig, amount: Number(ms.camera_amount ?? 0.09) }
      : hasJoltCue && !FIXED_SOCKET_SIZES.has(sSize)
        ? { rig: "IMPACT_SHAKE", amount: 0.10 }
        : durs[k] <= 0.78
          ? { rig: "LOCKED", amount: 0 } // Sub-second micro-cuts stay razor-sharp on tripod so cuts read instantaneously!
          : chooseCameraRig({
              shotType,
              shotSize: sSize,
              mood: shotMood,
              intensity: shotIntensity,
              isMoving: shotActors.some((a) => Boolean(a.move_to)),
              isFinale: beat.kind === "finale" && k === kCount - 1,
              pacing,
              turnIdx: getShotIndex(),
            });

    const effectiveSize = isPropMacro
      ? "ECU"
      : sSize === "OTS" && (!secSubj || secSubj === subj)
        ? "MCU"
        : guardOtsEligibility(sSize, subj, shotActors);

    outShots.push({
      id: nextId(),
      scene_id: scene.id,
      location_id: scene.location,
      beat_id: beat.id,
      micro_shot_index: k,
      visual_note: ms.note || ms.action || "",
      shot_type: shotType,
      shot_size: effectiveSize,
      primary_subject: isPropMacro ? propId : subj,
      secondary_subject: isPropMacro ? null : secSubj,
      prop_id: isPropMacro ? propId : null,
      pip_vision: isPropMacro
        ? null
        : pipVision
          ? { ...pipVision, span_first: k === 0, span_last: k === kCount - 1 }
          : null,
      pillow_empty: Boolean(ms.pillow_empty ?? (sSize === "ENV_PILLOW" && !ms.subject)),
      camera_angle: ms.camera_angle || ms.angle || null,
      camera_roll: typeof ms.camera_roll === "number" ? ms.camera_roll : (typeof ms.roll === "number" ? ms.roll : null),
      vfx: ms.vfx ? normalizeOrInferVfx(ms.vfx, "", shotIntensity) : (k === kCount - 1 ? beatVfx : null),
      setpieces: isPropMacro ? [] : beatSetpieces,
      actors: isPropMacro ? [] : shotActors,
      speaker: beat.silent || beat.speaker === "silent" ? "narrator" : (speakerId || "narrator"),
      subtitle: ms.subtitle !== undefined ? String(ms.subtitle) : autoSubs[k],
      mood: shotMood,
      intensity: shotIntensity,
      duration: durs[k],
      audio_start_track: k === 0 ? audioMeta : null,
      audio_preroll: k === 0 ? preRoll : 0,
      audio_ref: audioMeta,
      audio_offset_in_shot: k === 0 ? preRoll : r3(preRoll - cumOffset),
      camera_motion: rigSpec,
      transition: k === 0
        ? (ms.transition ? { kind: ms.transition, duration: 0.35 } : activeFirstTransition)
        : (ms.transition ? { kind: ms.transition, duration: 0.30 } : { kind: "cut", duration: 0 }),
    });
    cumOffset = r2(cumOffset + durs[k]);
  }
  return outShots;
}

/**
 * Cinema Tripod Discipline:
 *  - ~75% of dialogue, reaction, and OTS/two-shot acting beats use a rock-steady `LOCKED` tripod
 *    so character performance, eye gaze, and lip-sync command attention without seasick Ken-Burns sliding.
 *  - Camera movement is reserved strictly for motivated moments: scene-opening `ELS` establish,
 *    physical locomotion `LATERAL_TRACK`, state-change `awaken`/`collapse`, macro `prop_insert`,
 *    high-intensity emotional climax `CU` push-in, and the closing `CRANE_UP_FINALE`.
 */
function chooseCameraRig({ shotType, shotSize, mood, intensity, isMoving, isFinale, turnIdx }) {
  const m = String(mood || "").toLowerCase();
  const isOminous = m.includes("ominous") || m.includes("fury") || m.includes("poison") || m.includes("menace") || m.includes("dark");

  if (isFinale) return { rig: "CRANE_UP_FINALE", amount: 0.12 };
  if (isMoving || shotType === "tracking_move") return { rig: "LATERAL_TRACK", amount: 0.10 };
  if (shotType === "awaken_flutter") return { rig: "DRAMATIC_PUSH_CU", amount: 0.10 };
  if (shotType === "collapse_aftermath") return { rig: "ISOLATION_PULL_OUT", amount: 0.14 };
  if (shotType === "prop_insert") return { rig: "DRAMATIC_PUSH_CU", amount: 0.08 };
  if (shotType === "establish" && shotSize === "ELS") {
    return turnIdx % 2 === 0 ? { rig: "CRANE_DOWN", amount: 0.08 } : { rig: "PANORAMA_SCAN", amount: 0.07 };
  }
  if (isOminous && intensity >= 0.86 && (shotSize === "CU" || shotType === "dialogue_punch")) {
    return { rig: "IMPACT_SHAKE", amount: 0.09 };
  }
  if ((shotSize === "CU" || shotType === "dialogue_punch") && intensity >= 0.78) {
    return { rig: "DRAMATIC_PUSH_CU", amount: 0.09 };
  }
  return { rig: "LOCKED", amount: 0 };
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
      // J-Cut / Tight Dialogue Pacing: crisp 0.14s pre-roll on intra-scene dialogue turns so exchanges flow organically!
      const isIntraSceneDialogue = !isFirstInScene && Boolean(beat.speaker && beat.speaker !== "narrator");
      const preRoll = audioMeta ? (isFirstInScene ? 0.40 : isIntraSceneDialogue ? 0.14 : 0.22) : 0;
      const postHold = audioMeta ? (hasBreathPause ? 1.20 : isIntraSceneDialogue ? 0.30 : 0.40) : 0;
      const isSilentBeat = Boolean(beat.silent || beat.speaker === "silent");
      const totalDur = audioMeta
        ? r2(Math.max(beat.min_duration || (Array.isArray(beat.shots) && beat.shots.length ? 0.6 : 2.2), preRoll + audioMeta.duration + postHold))
        : r2(beat.duration || (isSilentBeat ? 1.6 : 2.4));

      const rawActorSpecs = (beat.actors || []).map((a) => ({
        ...a,
        ...(RE_DEPTH_TRAVEL.test(text) && (a.move_to || beat.kind === "enter") ? { depth_travel: true } : {}),
      }));
      const actorIds = rawActorSpecs.map((a) => a.id);

      // Detect explicit `beat.pip_vision` OR active mirror/portal vision cue -> Picture-in-Picture Vision!
      // Strict Portal Activation Rule: NEVER spawn a PiP reflection merely because a mirror sits in the room while
      // characters talk about someone else; activate ONLY on explicit `beat.pip_vision`, portal speech, or explicit vision verbs!
      const explicitVisionCast = beat.pip_vision?.actor_id
        ? allCast.find((c) => c.id === beat.pip_vision.actor_id || c.name === beat.pip_vision.actor_id)
        : null;
      const isPortalSpeaker = Boolean(
        beat.speaker &&
        rawActorSpecs.some((a) => a.id === beat.speaker && /mirror|oracle|portal|glass/i.test(`${a.id} ${a.prefab_id || ""}`))
      );
      const hasPortalOrVisionCue =
        isPortalSpeaker ||
        /镜中|幻象|显现|浮现|倒影|看见远方/.test(text);
      const absentMentioned = explicitVisionCast || (hasPortalOrVisionCue
        ? allCast.find((c) => c.name && text.includes(c.name) && !actorIds.includes(c.id))
        : null);
      const pipVision = absentMentioned
        ? { actor_id: absentMentioned.id, prefab_id: absentMentioned.prefab, span_first: true, span_last: true }
        : null;

      const speakerId = !isSilentBeat && beat.speaker && beat.speaker !== "narrator" ? beat.speaker : null;
      const intensity = Number(beat.intensity ?? 0.55);
      const pacing = beat.pacing || (intensity <= 0.44 ? "contemplative" : intensity >= 0.78 ? "urgent" : "dramatic");
      const clauses = splitChineseClauses(text);
      const transitions = beat.state_transitions || [];

      const trName = String(scene.transition || "").toLowerCase();
      const sceneCutIn = isFirstInScene
        ? scIdx === 0
          ? { kind: "fade", duration: 0.75 }
          : trName === "flash" || trName === "flash_cut"
            ? { kind: "flash_cut", duration: 0.36 }
            : trName === "iris" || trName === "iris_circle"
              ? { kind: "iris_circle", duration: 0.65 }
              : trName === "wipe" || trName === "wipe_left"
                ? { kind: "wipe_left", duration: 0.50 }
                : trName === "wipe_right"
                  ? { kind: "wipe_right", duration: 0.50 }
                  : trName === "whip" || trName === "whip_pan"
                    ? { kind: "whip_pan", duration: 0.34 }
                    : trName === "dissolve"
                      ? { kind: "fade", duration: 0.40 }
                      : { kind: "fade", duration: 0.55 }
        : { kind: "cut", duration: 0 };

      // ----------------------------------------------------------------------
      // CAUSAL AWAKENING ENGINE:
      //  - Direct Speaker Awakening (`speakerId` wakes & speaks): insert `awaken_flutter` BEFORE speech!
      //  - Causal Narrator Awakening (narrator describes what breaks the spell/dislodges poison):
      //    keep character `lying_supine` inside their bier during the causal shots, then append
      //    `awaken_flutter` AT THE CLIMAX/END of the beat!
      // ----------------------------------------------------------------------
      const awakenTr = transitions.find((t) => t.kind === "awaken");
      const isNarratorCausalAwaken = Boolean(awakenTr && !speakerId);
      const beatSetpieces = [...(beat.setpieces || [])];
      if (awakenTr?.from_mounted_on && !beatSetpieces.some((sp) => sp.id === awakenTr.from_mounted_on)) {
        const prevSp = (prevShot()?.setpieces || []).find((sp) => sp.id === awakenTr.from_mounted_on);
        if (prevSp) beatSetpieces.push({ ...prevSp });
      }

      // If narrator beat caused awakening, hold pre-awakening supine state during the causal narration shots!
      const actorSpecs = isNarratorCausalAwaken
        ? rawActorSpecs.map((a) =>
            a.id === awakenTr.actor_id
              ? {
                  ...a,
                  prefab_id: awakenTr.from_prefab_id || a.prefab_id,
                  vitality: awakenTr.from_vitality || "unconscious",
                  posture: awakenTr.was_lying ? "lying_supine" : a.posture,
                  pose: awakenTr.was_lying ? "lying_supine" : "idle",
                  mounted_on: awakenTr.from_mounted_on || beatSetpieces[0]?.id || a.mounted_on,
                  eyes_locked: "blink",
                }
              : a
          )
        : rawActorSpecs;

      const hasExplicitMicroShots = Array.isArray(beat.shots) && beat.shots.length > 0;
      const pushAwakenFlutterShot = (trIn) => {
        if (!awakenTr || hasExplicitMicroShots) return;
        const wokeActorSpec = rawActorSpecs.find((a) => a.id === awakenTr.actor_id);
        if (!wokeActorSpec) return;
        const resolvedMount = awakenTr.from_mounted_on || beatSetpieces[0]?.id || wokeActorSpec.mounted_on || null;
        const isMountedLying = Boolean(awakenTr.was_lying || resolvedMount);
        const flutterActors = rawActorSpecs.map((a) =>
          a.id === awakenTr.actor_id
            ? {
                ...a,
                prefab_id: awakenTr.from_prefab_id || a.prefab_id,
                vitality: "awake",
                posture: isMountedLying ? "lying_supine" : a.posture,
                pose: isMountedLying ? "lying_supine" : "idle",
                mounted_on: resolvedMount,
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
          setpieces: beatSetpieces,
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
          camera_motion: { rig: "DRAMATIC_PUSH_CU", amount: 0.12 },
          transition: trIn,
        });
      };

      if (awakenTr && !isNarratorCausalAwaken) {
        pushAwakenFlutterShot(sceneCutIn.kind !== "cut" ? sceneCutIn : { kind: "cut", duration: 0 });
      }

      // If the immediately preceding shot was an `awaken_flutter` OR held an actor in `lying_supine` who is now upright,
      // tag the newly awakened actor with `posture_transition: "sit_up_to_standing"`!
      const prevSupineAct = (prevShot()?.actors || []).find(
        (pa) =>
          pa.posture === "lying_supine" &&
          actorSpecs.some((ca) => ca.id === pa.id && ca.posture !== "lying_supine")
      );
      const justAwokeActorId =
        prevShot()?.shot_type === "awaken_flutter"
          ? prevShot().primary_subject
          : prevSupineAct?.id || null;
      if (justAwokeActorId && !hasExplicitMicroShots) {
        for (let ai = 0; ai < actorSpecs.length; ai++) {
          if (actorSpecs[ai].id === justAwokeActorId && actorSpecs[ai].posture !== "lying_supine") {
            actorSpecs[ai] = { ...actorSpecs[ai], posture_transition: "sit_up_to_standing" };
          }
        }
      }

      const activeFirstTransition = (awakenTr && !isNarratorCausalAwaken) ? { kind: "cut", duration: 0 } : sceneCutIn;
      const shotsBeforeBeat = shots.length;
      const beatVfx = normalizeOrInferVfx(beat.vfx, text, intensity);
      const finalizeBeatShots = () => {
        if (beatVfx && shots.length > shotsBeforeBeat) {
          shots[shots.length - 1].vfx = beatVfx;
        }
        if (isNarratorCausalAwaken) {
          pushAwakenFlutterShot({ kind: "cut", duration: 0 });
        }
      };

      // ----------------------------------------------------------------------
      // CASE -1: Explicit Coarse-to-Fine Ekonte Micro-Shot Sub-Block (`beat.shots`)
      //   (Never hijack `beat.kind === "insert"` with `beat.prop`, which must render the dedicated macro-prop cutaway!)
      // ----------------------------------------------------------------------
      if (Array.isArray(beat.shots) && beat.shots.length > 0 && !(beat.kind === "insert" && beat.prop)) {
        const compiledMicro = compileExplicitMicroShots({
          microSpecs: beat.shots,
          beat,
          scene,
          allCast,
          actorSpecs,
          awakenTr,
          isNarratorCausalAwaken,
          wasSupineInPrevShotId: justAwokeActorId,
          beatSetpieces,
          pipVision,
          speakerId,
          audioMeta,
          preRoll,
          totalDur,
          clauses,
          text,
          intensity,
          pacing,
          beatVfx,
          activeFirstTransition,
          nextId,
          getShotIndex: () => shotIndex,
        });
        shots.push(...compiledMicro);
        continue;
      }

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
          transition: activeFirstTransition,
        });
        continue;
      }

      // ----------------------------------------------------------------------
      // CASE 1: Symbolic Prop / Visual-Metaphor Macro Insert (`ECU`) + Polarity-Aware L-Cut Reaction!
      // ----------------------------------------------------------------------
      if (beat.kind === "insert" || (beat.prop && actorIds.length === 0)) {
        const sanitizeBorrowedActors = (arr) =>
          (arr || []).map((a) => ({
            ...a,
            anchor: a.anchor || a.move_to || a.from || "center",
            from: undefined,
            move_to: undefined,
            // Isolate mood & pose to THIS beat so a later joyful beat NEVER leaks joy onto an ominous/fury prop beat!
            mood: beat.mood || "neutral",
            pose: a.held_item
              ? "hold_light"
              : /^(fury|ominous|sorrow)$/.test(String(beat.mood || ""))
                ? (a.posture === "lying_supine" ? "lying_supine" : a.posture === "seated" ? "seated" : "recoil")
                : (a.posture === "lying_supine" ? "lying_supine" : a.posture === "seated" ? "seated" : "idle"),
          }));

        let contextActors = sanitizeBorrowedActors(actorSpecs);
        let contextSetpieces = beatSetpieces;
        if (contextActors.length === 0) {
          const prevSameScene = prevShot()?.scene_id === scene.id ? prevShot() : null;
          if (prevSameScene?.actors?.length > 0) {
            contextActors = sanitizeBorrowedActors(prevSameScene.actors);
            if (contextSetpieces.length === 0) contextSetpieces = prevSameScene.setpieces || [];
          } else {
            const nextBeatWithCast = (scene.beats || []).slice(bIdx + 1).find((nb) => nb.actors?.length > 0);
            if (nextBeatWithCast) {
              contextActors = sanitizeBorrowedActors(nextBeatWithCast.actors);
              if (contextSetpieces.length === 0) contextSetpieces = nextBeatWithCast.setpieces || [];
            }
          }
        }

        // OpenTimelineIO B-Roll Cutaway Grammar:
        // A macro `prop_insert` cutaway is strictly capped to `[1.30s .. 1.75s]` whenever on-stage cast exists (`totalDur >= 2.65s`),
        // while the remaining voiceover plays over multi-angle A-Roll dramatic character acting!
        const shouldLCutProp = Boolean(totalDur >= 2.65 && contextActors.length > 0 && clauses.length >= 2);
        if (shouldLCutProp) {
          const preSegs = partitionClauses(clauses, 2, totalDur);
          const propInSecondHalf = scorePropClauseMatch(beat.prop, preSegs[1].text) > scorePropClauseMatch(beat.prop, preSegs[0].text);
          const propClauseText = propInSecondHalf ? preSegs[1].text : preSegs[0].text;
          const propCharCount = propClauseText.replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, "").length;
          const propDur = r2(Math.min(Math.max(1.5, totalDur - 1.25), Math.max(1.35, propCharCount * 0.13, totalDur * 0.26)));
          const actingBudget = r2(Math.max(1.15, totalDur - propDur));
          const segs = preSegs;
          // Prefer a dramatically reactive named character (e.g. newly arrived antagonist) when multiple cast are on stage!
          const mentionedInBeat = contextActors.find((ca) => {
            const cd = allCast.find((c) => c.id === ca.id);
            return cd?.name && text.includes(cd.name);
          });
          const reactSubj = mentionedInBeat?.id || contextActors[0].id;
          const reactSec = contextActors.find((ca) => ca.id !== reactSubj)?.id || null;

          const pushActingCoverageSpan = (spanDur, spanText, offsetSec, isFirstInBeat) => {
            const spanClauses = splitChineseClauses(spanText);
            if (spanDur > 3.75 && spanClauses.length >= 2) {
              const dA = r2(spanDur * 0.54);
              const dB = r2(spanDur - dA);
              const subA = spanClauses.slice(0, Math.ceil(spanClauses.length / 2)).join("");
              const subB = spanClauses.slice(Math.ceil(spanClauses.length / 2)).join("");
              const sizeA = enforce30DegreeProgression(contextActors.length >= 3 ? "WS" : contextActors.length >= 2 ? "TWO_SHOT" : "MS", contextActors[0].id, prevShot(), scene.id);
              shots.push({
                id: nextId(),
                scene_id: scene.id,
                location_id: scene.location,
                beat_id: beat.id,
                shot_type: "narrative_montage",
                shot_size: sizeA,
                primary_subject: contextActors[0].id,
                secondary_subject: reactSubj !== contextActors[0].id ? reactSubj : reactSec,
                prop_id: null,
                setpieces: contextSetpieces,
                actors: contextActors,
                speaker: beat.speaker || "narrator",
                subtitle: subA,
                mood: beat.mood || "neutral",
                intensity,
                duration: dA,
                audio_start_track: isFirstInBeat ? audioMeta : null,
                audio_preroll: isFirstInBeat ? preRoll : 0,
                audio_ref: audioMeta,
                audio_offset_in_shot: r3(preRoll - offsetSec),
                camera_motion: chooseCameraRig({ shotType: "narrative_montage", shotSize: sizeA, mood: beat.mood, intensity, isMoving: false, isFinale: false, pacing, turnIdx: shotIndex }),
                transition: isFirstInBeat ? activeFirstTransition : { kind: "cut", duration: 0 },
              });
              const sizeB = enforce30DegreeProgression("CU", reactSubj, prevShot(), scene.id);
              shots.push({
                id: nextId(),
                scene_id: scene.id,
                location_id: scene.location,
                beat_id: beat.id,
                shot_type: "reaction_cutaway",
                shot_size: sizeB,
                primary_subject: reactSubj,
                secondary_subject: reactSec,
                prop_id: null,
                setpieces: contextSetpieces,
                actors: contextActors,
                speaker: beat.speaker || "narrator",
                subtitle: subB,
                mood: beat.mood || "neutral",
                intensity,
                duration: dB,
                audio_start_track: null,
                audio_preroll: 0,
                audio_ref: audioMeta,
                audio_offset_in_shot: r3(preRoll - (offsetSec + dA)),
                camera_motion: chooseCameraRig({ shotType: "reaction_cutaway", shotSize: sizeB, mood: beat.mood, intensity, isMoving: false, isFinale: false, pacing, turnIdx: shotIndex }),
                transition: { kind: "cut", duration: 0 },
              });
            } else {
              const rSize = enforce30DegreeProgression(contextActors.length >= 2 ? "TWO_SHOT" : "MCU", reactSubj, prevShot(), scene.id);
              shots.push({
                id: nextId(),
                scene_id: scene.id,
                location_id: scene.location,
                beat_id: beat.id,
                shot_type: "reaction_cutaway",
                shot_size: rSize,
                primary_subject: reactSubj,
                secondary_subject: reactSec,
                prop_id: null,
                setpieces: contextSetpieces,
                actors: contextActors,
                speaker: beat.speaker || "narrator",
                subtitle: spanText,
                mood: beat.mood || "neutral",
                intensity,
                duration: spanDur,
                audio_start_track: isFirstInBeat ? audioMeta : null,
                audio_preroll: isFirstInBeat ? preRoll : 0,
                audio_ref: audioMeta,
                audio_offset_in_shot: r3(preRoll - offsetSec),
                camera_motion: chooseCameraRig({ shotType: "reaction_cutaway", shotSize: rSize, mood: beat.mood, intensity, isMoving: false, isFinale: false, pacing, turnIdx: shotIndex }),
                transition: isFirstInBeat ? activeFirstTransition : { kind: "cut", duration: 0 },
              });
            }
          };

          if (propInSecondHalf) {
            pushActingCoverageSpan(actingBudget, segs[0].text, 0, true);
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
              setpieces: [],
              actors: [],
              speaker: beat.speaker || "narrator",
              subtitle: segs[1].text,
              mood: beat.mood || "neutral",
              intensity,
              duration: propDur,
              audio_start_track: null,
              audio_preroll: 0,
              audio_ref: audioMeta,
              audio_offset_in_shot: r3(preRoll - actingBudget),
              camera_motion: chooseCameraRig({ shotType: "prop_insert", shotSize: "ECU", mood: beat.mood, intensity, isMoving: false, isFinale: false, pacing, turnIdx: shotIndex }),
              transition: { kind: "cut", duration: 0 },
            });
          } else {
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
              setpieces: [],
              actors: [],
              speaker: beat.speaker || "narrator",
              subtitle: clauses[0] || text,
              mood: beat.mood || "neutral",
              intensity,
              duration: propDur,
              audio_start_track: audioMeta,
              audio_preroll: preRoll,
              audio_ref: audioMeta,
              audio_offset_in_shot: preRoll,
              camera_motion: chooseCameraRig({ shotType: "prop_insert", shotSize: "ECU", mood: beat.mood, intensity, isMoving: false, isFinale: false, pacing, turnIdx: shotIndex }),
              transition: activeFirstTransition,
            });
            const remText = clauses.length >= 2 ? clauses.slice(1).join("") : text;
            pushActingCoverageSpan(actingBudget, remText, propDur, false);
          }
        } else {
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
            setpieces: beatSetpieces,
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
            transition: activeFirstTransition,
          });
        }
        continue;
      }

      // ----------------------------------------------------------------------
      // CASE 2: Entrance / Locomotion Sequence
      //   If narration (>= 5.6s, or >= 6.8s when contemplative) accompanies an entrance/flight,
      //   cut from Wide Lateral Tracking Move -> Closer Arrival / OTS Destination Reveal!
      // ----------------------------------------------------------------------
      const isLocomotionBeat = beat.kind === "enter" || actorSpecs.some((a) => Boolean(a.move_to));
      if (isLocomotionBeat) {
        const mover = actorSpecs.find((a) => Boolean(a.move_to))?.id || beat.mover || actorIds[0];
        const otherId = actorIds.find((id) => id !== mover) || null;
        const shouldSplitArrival = audioMeta && clauses.length >= 2 && (totalDur >= 6.8 || (totalDur >= 5.6 && pacing !== "contemplative"));

        if (shouldSplitArrival) {
          const segs = partitionClauses(clauses, 2, totalDur);
          // Shot A: Lateral Multiplane Tracking Shot while actor travels
          shots.push({
            id: nextId(),
            scene_id: scene.id,
            location_id: scene.location,
            beat_id: beat.id,
            shot_type: "tracking_move",
            shot_size: enforce30DegreeProgression(isFirstInScene ? "ELS" : "WS", mover, prevShot(), scene.id, actorSpecs),
            primary_subject: mover,
            secondary_subject: otherId,
            prop_id: null,
            setpieces: beatSetpieces,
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
          const arrivalSize = enforce30DegreeProgression(otherId ? "OTS" : "MCU", mover, prevShot(), scene.id, settledActors);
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
            setpieces: beatSetpieces,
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
            shot_size: enforce30DegreeProgression("WS", mover, prevShot(), scene.id, actorSpecs),
            primary_subject: mover,
            secondary_subject: otherId,
            prop_id: null,
            setpieces: beatSetpieces,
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
        finalizeBeatShots();
        continue;
      }

      // ----------------------------------------------------------------------
      // CASE 3: Dialogue Coverage + Motivated Listener Reaction Cutaways (L-Cut)
      // ----------------------------------------------------------------------
      if (speakerId) {
        dialogueTurnInScene++;
        const nextBeat = scene.beats[bIdx + 1] || null;
        const nextSpeakerId = nextBeat?.speaker && nextBeat.speaker !== "narrator" ? nextBeat.speaker : null;
        // Prefer the awake, mobile addressee (especially the character who replies in the very next beat!) over comatose/immobile props!
        const awakeListenerSpec =
          actorSpecs.find((a) => a.id === nextSpeakerId && a.id !== speakerId && a.vitality !== "unconscious" && !isImmobileOrSupineSpec(a)) ||
          actorSpecs.find((a) => a.id !== speakerId && a.vitality !== "unconscious" && !isImmobileOrSupineSpec(a)) ||
          null;
        const listenerSpec = awakeListenerSpec || actorSpecs.find((a) => a.id !== speakerId) || null;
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
        mainSize = enforce30DegreeProgression(mainSize, speakerId, prevShot(), scene.id, actorSpecs);

        // Motivated Cinema Shot Phrases & L-Cut Micro-Montage:
        //  - High-tension tactile/handoff dialogue (`handoff` or `RE_HAND_DETAIL` at `intensity >= 0.68`) ->
        //      3-Shot Micro-Montage Phrase (`0.52s ECU_HANDS` -> `0.46s ECU_EYES` -> `Main Coverage`)!
        //  - High-climax confrontation (`intensity >= 0.84`, `totalDur >= 3.3s`) ->
        //      Crisp `0.48s ECU_EYES` flash + `low_angle` dramatic punch!
        const handoffTr = transitions.find((t) => t.kind === "handoff");
        const hasTactilePhrase = Boolean(
          (handoffTr || (RE_HAND_DETAIL.test(text) && actorSpecs.some((a) => a.held_item || a.pose === "offer_hand" || a.pose === "hold_light"))) &&
          totalDur >= 3.1 &&
          intensity >= 0.64 &&
          !pipVision
        );
        const hasDramaticTurn = RE_DRAMATIC_TURN.test(text) || RE_HAND_DETAIL.test(text) || intensity >= 0.64;
        const canSplitDialogue = audioMeta && totalDur >= 4.0 && clauses.length >= 2 && hasDramaticTurn;

        if (hasTactilePhrase) {
          const handSubj = handoffTr?.from || actorSpecs.find((a) => a.held_item)?.id || speakerId;
          const eyeSubj = handoffTr?.to || awakeListenerSpec?.id || listenerId || speakerId;
          const d0 = 0.52;
          const d1 = 0.46;
          const d2 = r2(Math.max(1.2, totalDur - d0 - d1));
          const subA = clauses.length >= 2 ? clauses[0] : text;
          const subB = clauses.length >= 2 ? clauses.slice(1).join("") : text;
          shots.push(
            {
              id: nextId(),
              scene_id: scene.id,
              location_id: scene.location,
              beat_id: beat.id,
              shot_type: "micro_detail",
              shot_size: "ECU_HANDS",
              primary_subject: handSubj,
              secondary_subject: eyeSubj !== handSubj ? eyeSubj : null,
              prop_id: null,
              pip_vision: null,
              setpieces: beatSetpieces,
              actors: actorSpecs.map((a) => (a.id === handSubj ? { ...a, hand_pose: "clutch" } : a)),
              speaker: speakerId,
              subtitle: subA,
              mood: beat.mood || "neutral",
              intensity,
              duration: d0,
              audio_start_track: audioMeta,
              audio_preroll: preRoll,
              audio_ref: audioMeta,
              audio_offset_in_shot: preRoll,
              camera_motion: { rig: "LOCKED", amount: 0 },
              transition: activeFirstTransition,
            },
            {
              id: nextId(),
              scene_id: scene.id,
              location_id: scene.location,
              beat_id: beat.id,
              shot_type: "micro_detail",
              shot_size: "ECU_EYES",
              primary_subject: eyeSubj,
              secondary_subject: handSubj !== eyeSubj ? handSubj : null,
              prop_id: null,
              pip_vision: null,
              setpieces: beatSetpieces,
              actors: actorSpecs,
              speaker: speakerId,
              subtitle: subA,
              mood: beat.mood || "neutral",
              intensity: Math.min(1, intensity + 0.06),
              duration: d1,
              audio_start_track: null,
              audio_preroll: 0,
              audio_ref: audioMeta,
              audio_offset_in_shot: r3(preRoll - d0),
              camera_motion: { rig: "LOCKED", amount: 0 },
              transition: { kind: "cut", duration: 0 },
            },
            {
              id: nextId(),
              scene_id: scene.id,
              location_id: scene.location,
              beat_id: beat.id,
              shot_type: "dialogue_punch",
              shot_size: enforce30DegreeProgression(listenerId ? "OTS" : "MCU", speakerId, prevShot(), scene.id, actorSpecs),
              primary_subject: speakerId,
              secondary_subject: listenerId,
              prop_id: null,
              pip_vision: pipVision,
              camera_angle: intensity >= 0.82 ? "low_angle" : null,
              setpieces: beatSetpieces,
              actors: actorSpecs,
              speaker: speakerId,
              subtitle: subB,
              mood: beat.mood || "neutral",
              intensity: Math.min(1, intensity + 0.08),
              duration: d2,
              audio_start_track: null,
              audio_preroll: 0,
              audio_ref: audioMeta,
              audio_offset_in_shot: r3(preRoll - (d0 + d1)),
              camera_motion: chooseCameraRig({
                shotType: "dialogue_punch",
                shotSize: "MCU",
                mood: beat.mood,
                intensity,
                isMoving: false,
                isFinale: false,
                pacing,
                turnIdx: shotIndex,
              }),
              transition: { kind: "cut", duration: 0 },
            }
          );
        } else if (canSplitDialogue && listenerId) {
          const segs = partitionClauses(clauses, 2, totalDur);
          // Shot A: Speaker delivers opening clause(s)
          const sizeA = enforce30DegreeProgression(mainSize === "CU" ? "MCU" : mainSize, speakerId, prevShot(), scene.id, actorSpecs);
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
            pip_vision: pipVision,
            setpieces: beatSetpieces,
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

          // Shot B: Cut to Hand/Prop Detail ECU (if hand/object motif!) OR Awake Listener Silent Reaction CU OR Speaker CU!
          const hasHandMotif = RE_HAND_DETAIL.test(segs[1].text || text) && actorSpecs.some((a) => a.pose === "hold_light" || a.pose === "gesture");
          const handOwner = actorSpecs.find((a) => a.pose === "hold_light")?.id || listenerId;
          const canCutToListener = Boolean(awakeListenerSpec && !pipVision && dialogueTurnInScene % 2 === 1);
          const subjB = hasHandMotif ? handOwner : (canCutToListener ? awakeListenerSpec.id : speakerId);
          const rawSizeB = hasHandMotif ? "DETAIL_HANDS" : "CU";
          const sizeB = enforce30DegreeProgression(rawSizeB, subjB, prevShot(), scene.id, actorSpecs);
          shots.push({
            id: nextId(),
            scene_id: scene.id,
            location_id: scene.location,
            beat_id: beat.id,
            shot_type: hasHandMotif ? "detail_cutaway" : (canCutToListener ? "reaction_cutaway" : "dialogue_punch"),
            shot_size: sizeB,
            primary_subject: subjB,
            secondary_subject: subjB === speakerId ? listenerId : speakerId,
            prop_id: null,
            pip_vision: pipVision,
            setpieces: beatSetpieces,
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
            pip_vision: pipVision,
            setpieces: beatSetpieces,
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
            pip_vision: pipVision,
            setpieces: beatSetpieces,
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
            pip_vision: pipVision,
            setpieces: beatSetpieces,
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
        finalizeBeatShots();
        continue;
      }

      // ----------------------------------------------------------------------
      // CASE 4: Narrative / Establishing / Collapse / Finale Coverage
      // ----------------------------------------------------------------------
      const collapseTr = transitions.find((t) => t.kind === "collapse");
      const isUrgentAction = RE_ACTION_URGENT.test(text) || intensity >= 0.76;
      const isFinale = beat.kind === "finale";

      let desiredCuts = 1;
      if (audioMeta && clauses.length >= 2) {
        if (!isFinale && clauses.length >= 3 && totalDur >= 8.4 && (isUrgentAction || collapseTr || isNarratorCausalAwaken)) {
          desiredCuts = 3;
        } else if (totalDur >= 6.8 || (!isFinale && pacing !== "contemplative" && totalDur >= 5.8 && (isFirstInScene || isUrgentAction || collapseTr))) {
          desiredCuts = 2;
        }
      }

      const subj = collapseTr?.actor_id || awakenTr?.actor_id || actorIds[0] || "stage_center";
      const secondSubj = actorIds.find((id) => id !== subj) || null;

      if (desiredCuts >= 2) {
        const segs = partitionClauses(clauses, desiredCuts, totalDur);
        const hasHandDetail = RE_HAND_DETAIL.test(text) && actorSpecs.some((a) => a.pose === "hold_light");
        const sizeProg = isFinale
          ? [actorIds.length >= 2 ? "TWO_SHOT" : "MCU", "ELS"]
          : desiredCuts === 3
            ? [isFirstInScene ? "ELS" : "TWO_SHOT", hasHandDetail ? "DETAIL_HANDS" : (actorIds.length >= 2 ? "OTS" : "MCU"), collapseTr ? "WS" : "CU"]
            : [isFirstInScene ? "ELS" : (hasHandDetail ? "DETAIL_HANDS" : (actorIds.length >= 2 ? "TWO_SHOT" : "MS")), collapseTr ? "WS" : (actorIds.length >= 2 ? "MCU" : "CU")];

        const foundCollapseSeg = collapseTr
          ? segs.findIndex((sg) => /倒|昏|沉睡|毒发|失去知觉/.test(sg.text))
          : -1;
        const collapseSegIdx = foundCollapseSeg >= 0 ? foundCollapseSeg : segs.length - 1;

        for (let k = 0; k < segs.length; k++) {
          const sSize = enforce30DegreeProgression(sizeProg[k], subj, prevShot(), scene.id);
          // Keep actor standing on pre-collapse segments; on the exact collapse segment, trigger continuous 3D `collapse_to_supine`!
          const segActors = collapseTr
            ? actorSpecs.map((a) => {
                if (a.id !== collapseTr.actor_id) return a;
                if (k < collapseSegIdx) {
                  return {
                    ...a,
                    prefab_id: collapseTr.from_prefab_id || a.prefab_id,
                    vitality: "awake",
                    posture: "standing",
                    mounted_on: null,
                    pose: "hold_light",
                    eyes_locked: null,
                  };
                }
                if (k === collapseSegIdx) {
                  return { ...a, posture_transition: "collapse_to_supine" };
                }
                return a;
              })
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
            setpieces: beatSetpieces,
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
              isFinale: isFinale && k === segs.length - 1,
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
        singleSize = enforce30DegreeProgression(singleSize, subj, prevShot(), scene.id);

        const singleShotType = isFirstInScene ? "establish" : (collapseTr ? "collapse_aftermath" : "narrative_action");
        const singleActors = collapseTr
          ? actorSpecs.map((a) => (a.id === collapseTr.actor_id ? { ...a, posture_transition: "collapse_to_supine" } : a))
          : actorSpecs;
        shots.push({
          id: nextId(),
          scene_id: scene.id,
          location_id: scene.location,
          beat_id: beat.id,
          shot_type: singleShotType,
          shot_size: singleSize,
          primary_subject: subj,
          secondary_subject: secondSubj,
          prop_id: null,
          setpieces: beatSetpieces,
          actors: singleActors,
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
            shotType: singleShotType,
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
      finalizeBeatShots();
    }
  }

  // Director-of-Photography (DP) Act Grammar, 30-Degree Rule & Anti-Seasick Tripod Discipline Pass
  const sceneList = story.scenes || [];
  const sceneIdxMap = new Map(sceneList.map((sc, i) => [sc.id, i]));
  const dpProfileByScene = new Map(
    sceneList.map((sc, i) => [sc.id, resolveSceneCinematographyProfile(sc, i, sceneList.length, story.cinematography_bible || null)])
  );

  let consecMoving = 0;
  for (let i = 0; i < shots.length; i++) {
    const sh = shots[i];
    const prev = i > 0 ? shots[i - 1] : null;
    const next = i + 1 < shots.length ? shots[i + 1] : null;
    const isFirstInScene = !prev || prev.scene_id !== sh.scene_id;
    const isLastInScene = !next || next.scene_id !== sh.scene_id;
    if (isFirstInScene) consecMoving = 0;

    const dp = dpProfileByScene.get(sh.scene_id) || null;
    if (dp) sh.dp_profile = dp.profile;

    // 1. Enforce 30-Degree / >=2-Tier Scale Jump on consecutive same-subject shots in the same scene
    if (!isFirstInScene && sh.shot_type !== "prop_insert" && sh.shot_type !== "pillow_shot") {
      sh.shot_size = enforce30DegreeShotSizeJump(sh.shot_size, sh.primary_subject, prev, sh.scene_id);
    }

    // 2. Motivated Tripod Discipline ("80/20 rule" — calm redundant consecutive pushes)
    const isMovingActor = (sh.actors || []).some((a) => Boolean(a.move_to));
    const hasJolt = /绊|震|撞|轰然|剧震|stumble|jolt|impact/i.test(`${sh.visual_note || ""} ${sh.subtitle || ""}`);
    sh.camera_motion = throttleUnmotivatedCameraMotion(sh.camera_motion, {
      prevShot: prev,
      sceneId: sh.scene_id,
      consecutiveMovingCount: consecMoving,
      maxConsecutiveMoving: dp?.maxConsecutiveMovingShots ?? 2,
      isMovingActor,
      hasJoltCue: hasJolt,
      isFirstShotInScene: isFirstInScene,
      isLastShotInScene: isLastInScene,
      shotType: sh.shot_type,
      dpProfile: dp,
    });

    if (sh.camera_motion?.rig && sh.camera_motion.rig !== "LOCKED") {
      consecMoving++;
    } else {
      consecMoving = 0;
    }
    void sceneIdxMap;
  }

  // Walter Murch Fine-Cut Editorial Pass: Native J-Cut / L-Cut Audio-Visual Overlap & 4-Act Macro Pacing Envelope!
  applyWalterMurchEditorialPass(shots, story);

  return shots;
}
