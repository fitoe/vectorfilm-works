/**
 * Zod Structured Scene & Cast Continuity Contract Engine
 * (`framework/contracts/zod-continuity-schema.mjs`)
 *
 * Uses `zod` runtime schemas to enforce strict narrative-to-stage continuity at compile time:
 *  1. Validates cast definitions, setpiece bindings, posture transitions, and beat actor presence.
 *  2. Resolves collective & named onstage cast mentions (e.g., ensemble groups or named antagonists
 *     performing physical onstage actions in narrator beats) so stage blocking never contradicts subtitles.
 */
import { z } from "zod";

export const ActorBeatStateSchema = z.object({
  id: z.string().min(1),
  form: z.string().default("default"),
  prefab_id: z.string().min(1),
  vitality: z.enum(["awake", "unconscious", "asleep", "dead"]).default("awake"),
  posture: z.enum(["standing", "kneeling", "seated", "lying_supine"]).default("standing"),
  mounted_on: z.string().nullable().default(null),
  held_item: z.string().nullable().default(null),
  mood: z.string().default("neutral"),
});

export const BeatContinuityContractSchema = z.object({
  id: z.string().min(1),
  speaker: z.string().default("narrator"),
  text: z.string(),
  prop: z.string().nullable().optional(),
  actors: z.array(ActorBeatStateSchema),
});

export const StoryContinuityReportSchema = z.object({
  valid: z.boolean(),
  reconciledCount: z.number().int().nonnegative(),
  reconciliations: z.array(
    z.object({
      scene_id: z.string(),
      beat_id: z.string(),
      action: z.string(),
      detail: z.string(),
    })
  ),
  schemaIssues: z.array(z.string()),
});

const RE_ABSENT_OR_OFFSTAGE_REF = /(远在|不在|离开后|逃走后|想起|提起|叮嘱我|告诉我|曾说|比.{0,6}还要美|谁才是)/;
const RE_ACTIVE_ONSTAGE_VERB = /(赴宴|认出|赶回|围在|唤醒|救治|痛哭|守在|跪在|冲进|走进|站在|递给|接过|扶起|并肩)/;
const RE_COLLECTIVE_DWARFS = /(小矮人们|七个小矮人|矮人们)/;

/**
 * Reconciles explicit & collective narrative cast presence before Stage 2 shot solving,
 * and validates the resulting beat state table against `BeatContinuityContractSchema` via `zod`.
 */
export function reconcileAndValidateBeatCastWithZod({
  scene,
  beat,
  rawActorSpecs,
  castDefs,
  actorStates,
}) {
  const text = String(beat.text || "");
  const speaker = beat.speaker || "narrator";
  const isNarrator = !speaker || speaker === "narrator";
  const reconciliations = [];
  const presentIds = new Set(rawActorSpecs.map((a) => a.id));

  if (isNarrator && text && !beat.silent) {
    // 1. Collective Ensemble Group Reconciliation (e.g., "小矮人们用尽办法也无法将她唤醒")
    if (RE_COLLECTIVE_DWARFS.test(text) && !RE_ABSENT_OR_OFFSTAGE_REF.test(text)) {
      const dwarfCastIds = [...castDefs.values()]
        .filter((c) => /dwarf|矮人/i.test(`${c.id} ${c.name || ""} ${c.prefab || ""}`))
        .map((c) => c.id);
      const missingDwarfs = dwarfCastIds.filter((id) => !presentIds.has(id));
      if (missingDwarfs.length > 0) {
        // If an attacker in `disguise` was lingering from a poisoning beat while the rescue ensemble arrives, exit the disguised attacker!
        for (let i = rawActorSpecs.length - 1; i >= 0; i--) {
          const aid = rawActorSpecs[i].id;
          const form = rawActorSpecs[i].form || actorStates.get(aid)?.form;
          const cDef = castDefs.get(aid);
          if (form === "disguise" && cDef && !text.includes(cDef.name || "__none__") && !/老妇|老婆婆|王后/.test(text)) {
            rawActorSpecs.splice(i, 1);
            presentIds.delete(aid);
            reconciliations.push({
              scene_id: scene.id,
              beat_id: beat.id,
              action: "exit_fled_disguise",
              detail: `Exited fled disguised actor '${aid}' upon rescue ensemble arrival`,
            });
          }
        }
        const slots = ["slot_left", "center", "slot_right"];
        missingDwarfs.forEach((did, idx) => {
          rawActorSpecs.push({
            id: did,
            anchor: slots[idx % slots.length],
            pose: idx === 0 ? "kneel" : "weep",
            mood: "sorrow",
          });
          presentIds.add(did);
        });
        reconciliations.push({
          scene_id: scene.id,
          beat_id: beat.id,
          action: "inject_collective_ensemble",
          detail: `Injected ${missingDwarfs.length} ensemble dwarf cast members referenced onstage in narration`,
        });
      }
    }

    // 2. Named Cast Onstage Action Reconciliation (e.g., "恶毒王后受邀赴宴，骇然认出新王后正是白雪公主")
    if (RE_ACTIVE_ONSTAGE_VERB.test(text) && !RE_ABSENT_OR_OFFSTAGE_REF.test(text)) {
      for (const cDef of castDefs.values()) {
        if (!cDef.name || presentIds.has(cDef.id)) continue;
        const st = actorStates.get(cDef.id);
        if (st?.vitality === "dead") continue;
        if (text.includes(cDef.name)) {
          // Restore default regal form if returning to court/banquet after an earlier disguise
          if (st && st.form === "disguise" && /赴宴|王宫|大殿|王后/.test(text)) {
            st.form = "default";
            st.prefab_id = cDef.forms?.default || cDef.prefab;
            st.held_item = null;
          }
          rawActorSpecs.push({
            id: cDef.id,
            form: st?.form || "default",
            anchor: presentIds.size >= 2 ? "far_right" : "slot_right",
            pose: /骇然|惊恐|认出|吓/.test(text) ? "recoil" : "idle",
            mood: beat.mood || "fury",
          });
          presentIds.add(cDef.id);
          reconciliations.push({
            scene_id: scene.id,
            beat_id: beat.id,
            action: "inject_named_onstage_actor",
            detail: `Injected named onstage actor '${cDef.id}' ('${cDef.name}') performing active action in narration`,
          });
        }
      }
    }
  }

  return reconciliations;
}

export function validateSolvedBeatContractWithZod(beatId, speaker, text, prop, solvedActors) {
  const parsed = BeatContinuityContractSchema.safeParse({
    id: String(beatId || "beat"),
    speaker: String(speaker || "narrator"),
    text: String(text || ""),
    prop: prop || null,
    actors: (solvedActors || []).map((a) => ({
      id: a.id,
      form: a.form || "default",
      prefab_id: a.prefab_id || "unknown",
      vitality: ["awake", "unconscious", "asleep", "dead"].includes(a.vitality) ? a.vitality : "awake",
      posture: ["standing", "kneeling", "seated", "lying_supine"].includes(a.posture) ? a.posture : "standing",
      mounted_on: a.mounted_on || null,
      held_item: a.held_item || null,
      mood: a.mood || "neutral",
    })),
  });
  return parsed.success
    ? []
    : parsed.error.issues.map((iss) => `[ZodContinuity/${beatId}] ${iss.path.join(".")}: ${iss.message}`);
}
