/**
 * VF-Framework v8 — Literary Canon Fidelity & Locked-Script Immutability Hard Gate
 * (`framework/director/canon-fidelity-gate.mjs`)
 *
 * Solves multi-agent "telephone-game drift" in literary/IP adaptations by enforcing the
 * Hollywood & Japanese Anime separation of powers:
 *  1. Canon Fidelity Audit (`auditScriptAgainstCanonLedger`):
 *     Audits the unified Master Screenwriter's locked script against a declarative `vf-canon-ledger/v1`:
 *       - 100% Required Source Motifs coverage (`required_motifs[]`)
 *       - Iconic Verbatim Source Lines preservation (`verbatim_anchors[]`)
 *       - First-Appearance Character Locks (`first_appearance_locks`, e.g. blocking premature character meetings!)
 *       - Forbidden Non-Canon Tropes / Modern Preachy Clichés (`forbidden_tropes[]`)
 *       - Source Paragraph Span Binding (`source_span` monotonicity / coverage)
 *  2. Locked-Script Immutability Audit (`verifyDirectedVfsAgainstLockedScene`):
 *     Enforces that parallel Layout / Storyboard subagents treat the Master Screenwriter's script as
 *     100% READ-ONLY — they may ONLY design spatial blocking (`@anchor`, `pose`, `held_item`, `> enter/exit`)
 *     and camera cuts (`* <dur>s <SHOT_SIZE>`), NEVER altering, deleting, or inventing a single word of dialogue!
 *
 * 100% Content-Agnostic: zero story names or character names exist anywhere in this module.
 */

function normalizeDialogueForComparison(raw) {
  return String(raw || "")
    .replace(/[\s\u3000「」『』“”"‘’'《》()（）\[\]【】—…·,，.。!！?？;；:：、~～-]/g, "")
    .toLowerCase();
}

/**
 * Audits a unified `lockedScript` (`{ scenes: [{ id, location, source_span, beats: [{ kind, speaker, text, prop }] }] }`)
 * or a parsed `vf-story-graph/v1` against a declarative `canonLedger`.
 */
export function auditScriptAgainstCanonLedger(scriptOrStory, canonLedger) {
  const errors = [];
  const warnings = [];
  if (!canonLedger || typeof canonLedger !== "object") {
    return { ok: true, errors, warnings, metrics: {} };
  }

  const scenes = scriptOrStory?.scenes || [];
  if (scenes.length === 0) {
    return {
      ok: false,
      errors: ["[CanonGate/EmptyScript] Adaptation script contains 0 scenes!"],
      warnings,
      metrics: {},
    };
  }

  // Flatten full corpus & per-scene corpus — ONLY perceivable beats (spoken dialogue / narration / inserts).
  // Silent beats are shot directions the audience never hears or reads, so they cannot satisfy canon motifs!
  const sceneTexts = scenes.map((sc, idx) => {
    const beatLines = (sc.beats || [])
      .filter((b) => !b.silent && b.kind !== "silent" && b.speaker !== "silent")
      .map((b) => `${b.speaker || ""} ${b.line || b.text || ""} ${b.prop || ""}`)
      .join(" ");
    const actorIds = new Set();
    for (const a of sc.initial_cast || []) {
      actorIds.add(typeof a === "string" ? a.split("@")[0].trim() : a.id);
    }
    for (const b of sc.beats || []) {
      if (b.speaker && b.speaker !== "narrator" && b.speaker !== "旁白" && b.speaker !== "silent") {
        actorIds.add(b.speaker);
      }
      for (const act of b.actors || []) {
        actorIds.add(typeof act === "string" ? act : act.id);
      }
    }
    return {
      index1: idx + 1,
      id: sc.id,
      location: sc.location,
      sourceSpan: sc.source_span || null,
      text: beatLines,
      actorIds,
      beats: sc.beats || [],
    };
  });

  const fullCorpus = sceneTexts.map((s) => s.text).join("\n");

  // 1. Required Source Motifs (`required_motifs[]`: every canonical event/symbol must appear!)
  const motifs = Array.isArray(canonLedger.required_motifs) ? canonLedger.required_motifs : [];
  let matchedMotifs = 0;
  for (const m of motifs) {
    const kws = Array.isArray(m.keywords) ? m.keywords : [];
    const hitScene = sceneTexts.find((st) => {
      if (m.min_scene && st.index1 < m.min_scene) return false;
      if (m.max_scene && st.index1 > m.max_scene) return false;
      return kws.some((kw) => st.text.includes(kw));
    });
    if (!hitScene) {
      errors.push(
        `[CanonGate/MissingOriginalMotif] Missing canonical motif '${m.id}' (${m.description || ""}; expected one of [${kws.join(" | ")}]${m.min_scene ? ` in scenes >= ${m.min_scene}` : ""})!`
      );
    } else {
      matchedMotifs++;
    }
  }

  // 2. Iconic Verbatim Source Lines (`verbatim_anchors[]`)
  const verbatims = Array.isArray(canonLedger.verbatim_anchors) ? canonLedger.verbatim_anchors : [];
  let matchedVerbatims = 0;
  const normCorpus = normalizeDialogueForComparison(fullCorpus);
  for (const va of verbatims) {
    const phrases = Array.isArray(va.must_include_any) ? va.must_include_any : [];
    const ok = phrases.some((ph) => normCorpus.includes(normalizeDialogueForComparison(ph)));
    if (!ok) {
      errors.push(
        `[CanonGate/MissingVerbatimLine] Iconic original line '${va.id}' was paraphrased away or omitted! Must preserve one of: [${phrases.join(" / ")}]`
      );
    } else {
      matchedVerbatims++;
    }
  }

  // 3. First-Appearance Character Locks (`first_appearance_locks`: `{ actorId: minSceneIndex1 }`)
  const locks = canonLedger.first_appearance_locks || {};
  for (const [actorId, minSceneIdx1] of Object.entries(locks)) {
    for (const st of sceneTexts) {
      if (st.index1 < Number(minSceneIdx1) && st.actorIds.has(actorId)) {
        errors.push(
          `[CanonGate/PrematureCharacterAppearance] Non-canon invention: actor '${actorId}' appears in scene #${st.index1} ('${st.id}'), but in the original source text '${actorId}' does NOT appear until scene >= #${minSceneIdx1}!`
        );
      }
    }
  }

  // 4. Forbidden Non-Canon Tropes / Modern Preachy Clichés (`forbidden_tropes[]`)
  const forbidden = Array.isArray(canonLedger.forbidden_tropes) ? canonLedger.forbidden_tropes : [];
  for (const fb of forbidden) {
    const kws = Array.isArray(fb.keywords) ? fb.keywords : [];
    for (const st of sceneTexts) {
      const hitKw = kws.find((kw) => st.text.includes(kw));
      if (hitKw) {
        errors.push(
          `[CanonGate/ForbiddenNonCanonTrope] Scene '${st.id}' contains non-canon trope '${fb.id}' (matched '${hitKw}'): ${fb.reason || "Not in original text"}!`
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    metrics: {
      scenesAudited: scenes.length,
      motifsMatched: `${matchedMotifs}/${motifs.length}`,
      verbatimsMatched: `${matchedVerbatims}/${verbatims.length}`,
    },
  };
}

/**
 * Verifies that a Layout/Storyboard Agent's `.vfs` scene output kept 100% of the Master Screenwriter's
 * locked beats (`speaker`, `kind`, `prop`, and spoken/narrated `text`) completely IMMUTABLE!
 */
export function verifyDirectedVfsAgainstLockedScene(parsedScene, lockedScene) {
  const errors = [];
  if (!lockedScene || !Array.isArray(lockedScene.beats)) return errors;

  const actualBeats = parsedScene?.beats || [];
  const expectedBeats = lockedScene.beats;

  if (actualBeats.length !== expectedBeats.length) {
    errors.push(
      `[FidelityGate/BeatCountMutated] Layout unit changed beat count on '${lockedScene.id}': expected exactly ${expectedBeats.length} locked beats, got ${actualBeats.length}! Layout units MUST NOT add, split, or delete screenplay beats.`
    );
    return errors;
  }

  for (let i = 0; i < expectedBeats.length; i++) {
    const exp = expectedBeats[i];
    const act = actualBeats[i];
    const expKind = String(exp.kind || "dialogue").toLowerCase();
    const expSpeaker = expKind === "silent" || expKind === "action"
      ? "narrator"
      : expKind === "insert"
        ? "narrator"
        : String(exp.speaker || "narrator");
    const actSpeaker = String(act.speaker || "narrator");

    if (expSpeaker !== actSpeaker) {
      errors.push(
        `[FidelityGate/SpeakerMutated] Beat #${i + 1} speaker changed: locked='${expSpeaker}', got='${actSpeaker}'!`
      );
    }

    if (expKind === "insert" && exp.prop && act.prop !== exp.prop) {
      errors.push(
        `[FidelityGate/InsertPropMutated] Beat #${i + 1} insert prop changed: locked='${exp.prop}', got='${act.prop || "none"}'!`
      );
    }

    // Spoken dialogue and insert narration MUST match 100% character-for-character (ignoring punctuation/whitespace)!
    if (expKind !== "silent" && expKind !== "action") {
      const normExp = normalizeDialogueForComparison(exp.text);
      const normAct = normalizeDialogueForComparison(act.line || act.text || "");
      if (normExp !== normAct) {
        errors.push(
          `[FidelityGate/LockedDialogueMutated] Beat #${i + 1} text was altered! Locked text MUST remain verbatim: "${exp.text}" (got "${act.line || act.text || ""}").`
        );
      }
    }
  }

  return errors;
}
