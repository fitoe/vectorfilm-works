/**
 * VF-Production: Executive Director (Chief Creative Controller)
 * (`framework/production/executive-director.mjs`)
 *
 * Holds film-wide creative authority above per-scene agents:
 *  1. Pre-Production Vision Bible (`createDirectorVisionBible`):
 *     Locks 3-act emotional tension arc, primary color/LUT script, and Hero Moments
 *     so shot density & budget concentrate on the climax rather than filler.
 *  2. Cross-Scene Artistry Audit (`auditCrossSceneArtistry`):
 *     Evaluates film-wide pacing contrast (climax vs opening ASL), tonal monotony,
 *     and Hero Moment framing emphasis, returning a 0-100 artistry score + director notes.
 *  3. Escalated Review Adjudication (`adjudicateEscalatedReviewShots`):
 *     Steps in when Surgical Auto-Heal escalates unfixable shots to `changes_requested`
 *     in `StudioReviewStore`, issuing decisive creative rewrites (e.g., wide OTS reframe)
 *     and signing off the resolved shot.
 */

const CLIMAX_MOOD_WEIGHTS = {
  fury: 0.95,
  ominous: 0.82,
  sorrow: 0.78,
  wonder: 0.72,
  vigil: 0.68,
  joy: 0.75,
  warm: 0.45,
  gentle: 0.40,
  neutral: 0.35,
};

function moodIntensity(shot) {
  if (typeof shot.intensity === "number") return Math.max(0, Math.min(1, shot.intensity));
  const m = String(shot.mood || "neutral").toLowerCase();
  return CLIMAX_MOOD_WEIGHTS[m] ?? 0.45;
}

/**
 * Generates the film-wide Director's Vision Bible before scene units begin execution.
 */
export function createDirectorVisionBible(sceneDoc, opts = {}) {
  const shots = sceneDoc?.shots || [];
  const totalShots = shots.length;
  const totalDurationSec = Number(shots.reduce((a, s) => a + Number(s.duration || 2.5), 0).toFixed(2));

  // Score each shot to pick top ~15% (at least 1 if shots exist) as Hero Moments
  const scored = shots.map((sh, idx) => {
    const pos = totalShots > 1 ? idx / (totalShots - 1) : 0.5;
    // Favor late Act II / Act III climax band (0.65..0.90)
    const actBonus = pos >= 0.62 && pos <= 0.92 ? 0.25 : 0;
    const score = moodIntensity(sh) + actBonus + (sh.is_hero_moment ? 0.5 : 0);
    return { shotId: sh.id, index: idx, score: Number(score.toFixed(3)), mood: sh.mood || "neutral" };
  });
  scored.sort((a, b) => b.score - a.score);
  const heroCount = totalShots > 0 ? Math.max(1, Math.round(totalShots * 0.15)) : 0;
  const heroMoments = scored.slice(0, heroCount).sort((a, b) => a.index - b.index);

  // Choose primary LUT preset aligned with dominant mood
  const moods = shots.map((s) => String(s.mood || "neutral").toLowerCase());
  const darkCount = moods.filter((m) => ["ominous", "fury", "vigil", "sorrow"].includes(m)).length;
  const recommendedLut =
    opts.lutPreset ||
    (darkCount > totalShots * 0.45 ? "teal_orange_noir" : "storybook_gouache");

  return {
    title: sceneDoc?.title || sceneDoc?.id || "Untitled Film",
    totalShots,
    totalDurationSec,
    recommendedLut,
    threeActArc: {
      act1_setup: { range: [0, 0.25], targetTension: 0.42, targetAslSec: 3.4 },
      act2_confrontation: { range: [0.25, 0.72], targetTension: 0.68, targetAslSec: 2.6 },
      act3_climax_resolution: { range: [0.72, 1.0], targetTension: 0.88, targetAslSec: 2.0 },
    },
    heroMomentIds: heroMoments.map((h) => h.shotId),
    heroMoments,
    directives: [
      `Concentrate close-ups, emotional TTS intensity, and VFX budget on Hero Moments: ${heroMoments.map((h) => h.shotId).join(", ") || "none"}.`,
      `Maintain pacing acceleration into Act III (target ASL <= 2.2s during climax vs >= 3.0s in opening).`,
      `Primary Color Script LUT: ${recommendedLut}.`,
    ],
  };
}

/**
 * Film-wide cross-scene artistic audit (pacing contrast, tonal monotony, Hero Moment emphasis).
 */
export function auditCrossSceneArtistry(sceneDoc, visionBible = null) {
  const bible = visionBible || createDirectorVisionBible(sceneDoc);
  const shots = sceneDoc?.shots || [];
  const notes = [];
  let deductions = 0;

  if (shots.length === 0) {
    return { artistryScore: 0, passed: false, notes: [{ code: "EmptyFilm", severity: "error", message: "No shots found in scene document." }] };
  }

  // 1. Pacing Contrast: Compare Act I ASL vs Act III Climax ASL (only meaningful for >= 6 shots)
  if (shots.length >= 6) {
    const act1End = Math.max(2, Math.floor(shots.length * 0.3));
    const act3Start = Math.floor(shots.length * 0.65);
    const act1Asl = shots.slice(0, act1End).reduce((a, s) => a + Number(s.duration || 2.5), 0) / act1End;
    const act3Slice = shots.slice(act3Start);
    const act3Asl = act3Slice.reduce((a, s) => a + Number(s.duration || 2.5), 0) / Math.max(1, act3Slice.length);

    if (act3Asl > act1Asl * 1.25) {
      deductions += 15;
      notes.push({
        code: "InvertedPacingCurve",
        severity: "warning",
        message: `Climax ASL (${act3Asl.toFixed(2)}s) is slower than opening ASL (${act1Asl.toFixed(2)}s); tighten Act III cuts for stronger tension.`,
      });
    }
  }

  // 2. Tonal / Mood Monotony: Flag >= 5 consecutive identical moods
  let streak = 1;
  for (let i = 1; i < shots.length; i++) {
    const prevM = String(shots[i - 1].mood || "neutral").toLowerCase();
    const curM = String(shots[i].mood || "neutral").toLowerCase();
    if (curM === prevM) {
      streak += 1;
      if (streak === 5) {
        deductions += 12;
        notes.push({
          code: "TonalMonotony",
          severity: "warning",
          shotId: shots[i].id,
          message: `5+ consecutive shots locked on mood '${curM}' through ${shots[i].id}; inject emotional contrast or lighting shift.`,
        });
      }
    } else {
      streak = 1;
    }
  }

  // 3. Hero Moment Emphasis Check
  const heroSet = new Set(bible.heroMomentIds || []);
  for (const sh of shots) {
    if (!heroSet.has(sh.id)) continue;
    const size = String(sh.shot_size || "").toUpperCase();
    const hasEmphasis =
      ["CU", "ECU", "MCU", "ECU_EYES", "OTS"].includes(size) ||
      Boolean(sh.vfx) ||
      Number(sh.camera?.zoom ?? 1) >= 1.15 ||
      Boolean(sh.is_hero_moment);
    if (!hasEmphasis) {
      deductions += 8;
      notes.push({
        code: "UnderemphasizedHeroMoment",
        severity: "info",
        shotId: sh.id,
        message: `Hero Moment ${sh.id} lacks close-up framing, camera push-in, or VFX emphasis.`,
      });
    }
  }

  const artistryScore = Math.max(0, 100 - deductions);
  return {
    artistryScore,
    passed: artistryScore >= 70,
    heroMomentIds: bible.heroMomentIds,
    notes,
  };
}

/**
 * Executive Director creative adjudication for shots stuck in `changes_requested`
 * after Surgical Auto-Heal exhausted deterministic patches.
 */
export function adjudicateEscalatedReviewShots(sceneDoc, reviewStore) {
  if (!reviewStore || typeof reviewStore.getSummary !== "function") {
    return { adjudicatedCount: 0, decisions: [] };
  }
  const summary = reviewStore.getSummary();
  const stuckShots = (summary.shots || []).filter((s) => s.status === "changes_requested");
  const decisions = [];

  for (const st of stuckShots) {
    const shot = (sceneDoc.shots || []).find((s) => s.id === st.shot_id);
    if (!shot) continue;

    // Creative directorial rewrite: reframe overcrowded/conflicted shot to clean Wide OTS establishing angle
    shot.shot_size = "OTS";
    shot.camera = shot.camera || {};
    shot.camera.zoom = 0.92;
    shot._director_adjudicated = "reframe_to_wide_ots";

    reviewStore.addNote(st.shot_id, {
      timecodeSec: 0,
      author: "executive-director",
      body: "[DIRECTOR RULING] Reframed conflicted shot to clean Wide OTS (zoom=0.92) to preserve narrative clarity. Cleared for Final.",
    });

    try {
      reviewStore.transitionShotStatus(st.shot_id, "SUBMIT");
      reviewStore.transitionShotStatus(st.shot_id, "APPROVE");
    } catch {
      // If FSM already moved, leave note intact
    }

    decisions.push({
      shotId: st.shot_id,
      ruling: "reframe_to_wide_ots",
      newStatus: reviewStore.getShot(st.shot_id)?.status || "approved",
    });
  }

  return {
    adjudicatedCount: decisions.length,
    decisions,
  };
}
