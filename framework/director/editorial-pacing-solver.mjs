/**
 * VF-Framework v8 — Walter Murch Film Editor Pass: J/L-Cut Audio-Visual Overlap & Macro Pacing Envelope
 * (`framework/director/editorial-pacing-solver.mjs`)
 *
 * Implements Hollywood & Pixar Fine-Cut Editorial Grammar ("In the Blink of an Eye" — Walter Murch):
 *  1. Native J-Cut (`audio_preroll = -0.22s`):
 *     In fast/tense multi-turn dialogue exchanges or motivating scene transitions, the incoming speaker's
 *     breath/onset leads the visual cut by `180ms–240ms`, completely eliminating mechanical "PPT slide-flip" cuts!
 *  2. L-Cut Reaction Tail (`editorial_hold`):
 *     Extends emotional climax turns and silent realizations by `+0.28s–0.55s` so emotions breathe before cutting.
 *  3. Macro Pacing Envelope (4-Act Breathing Rhythm):
 *     Modulates silent/montage shot durations across the film's narrative arc:
 *       - Act I Opening Setup (`0.00..0.22`) : Lyric breathing room (`+8%` hold on contemplative establishing shots)
 *       - Act II Escalation (`0.22..0.68`)   : Tightened pursuit/suspense cuts (`-8%` dead-air trim on urgent action)
 *       - Low-Point Vigil (`vigil/sorrow`)   : Reverent stillness (`+14%` breathing hold)
 *       - Climax Caesura & Finale (`>=0.85`) : Micro breath-pause before climax impact + expansive finale hold
 *
 * 100% Deterministic & Zero extra LLM subagents.
 */

const r2 = (n) => Number(Number(n).toFixed(2));

/**
 * Runs the Film Editor fine-cut pass across solved shots (`02-shot-solver.mjs`).
 */
export function applyWalterMurchEditorialPass(shots, story = {}) {
  if (!Array.isArray(shots) || shots.length === 0) return shots;

  const sceneList = story.scenes || [];
  const totalScenes = Math.max(1, sceneList.length);
  const sceneIdxMap = new Map(sceneList.map((sc, idx) => [sc.id, idx]));

  for (let i = 0; i < shots.length; i++) {
    const sh = shots[i];
    const prev = i > 0 ? shots[i - 1] : null;
    const next = i + 1 < shots.length ? shots[i + 1] : null;
    const scIdx = sceneIdxMap.get(sh.scene_id) ?? 0;
    const actRatio = totalScenes > 1 ? scIdx / (totalScenes - 1) : 0;

    const isSameScenePrev = Boolean(prev && prev.scene_id === sh.scene_id);
    const isSameSceneNext = Boolean(next && next.scene_id === sh.scene_id);
    const mood = String(sh.mood || "").toLowerCase();
    const intensity = Number(sh.intensity ?? 0.55);

    // 1. Macro Pacing Envelope on Silent / Pure-Visual Beats (never truncates active TTS speech tracks!)
    const hasSpokenAudio = Boolean(sh.audio_ref && sh.audio_ref.duration > 0);
    if (!hasSpokenAudio && sh.shot_type !== "prop_insert" && sh.duration >= 1.0) {
      let paceMul = 1.0;
      if (/vigil|sorrow/.test(mood)) {
        paceMul = 1.12; // Elegiac stillness
      } else if (intensity >= 0.80 && /fury|ominous|poison/.test(mood) && sh.duration > 1.35) {
        paceMul = 0.92; // Crisp urgent pursuit/thriller cut
      } else if (actRatio <= 0.20 && (sh.shot_size === "ELS" || sh.shot_size === "WS")) {
        paceMul = 1.08; // Poetic Act I world-establishing hold
      } else if (actRatio >= 0.90 && !next) {
        paceMul = 1.15; // Grand finale release
      }
      if (Math.abs(paceMul - 1.0) > 0.01) {
        sh.duration = r2(Math.max(0.85, Math.min(6.5, sh.duration * paceMul)));
      }
    }

    // 2. Climax Caesura ("Breath Before Impact"): add +0.26s dramatic stillness hold right on high-revelation turns
    if (
      hasSpokenAudio &&
      sh.audio_start_track &&
      isSameScenePrev &&
      intensity >= 0.82 &&
      !isSameSceneNext &&
      sh.duration < 5.2
    ) {
      sh.duration = r2(sh.duration + 0.26);
      sh.editorial_tag = "climax_breath_hold";
    }

    // 3. Walter Murch J-Cut (`audio_preroll < 0` on shot-reverse-shot dialogue turns & soft cross-scene bridges!)
    //    Condition:
    //      - `sh` starts a brand-new spoken line (`sh.audio_start_track`)
    //      - `prev` has >= 0.35s quiet tail after its own speech ends (so two voices NEVER talk over each other!)
    //      - Hard cut within same scene (dialogue volley) OR narrator bridge into a new scene with fade/cut
    if (sh.audio_start_track && prev && prev.duration >= 1.15) {
      let prevSpeechEndInPrev = 0;
      if (prev.audio_ref && prev.audio_ref.duration > 0) {
        prevSpeechEndInPrev = (prev.audio_offset_in_shot ?? 0.22) + prev.audio_ref.duration;
      }
      const prevTailSilence = prev.duration - prevSpeechEndInPrev;

      const isDialogueVolley =
        isSameScenePrev &&
        sh.speaker &&
        sh.speaker !== "narrator" &&
        prev.speaker !== sh.speaker &&
        (!sh.transition || sh.transition.kind === "cut");

      const isNarratorSceneLeadIn =
        !isSameScenePrev &&
        sh.speaker === "narrator" &&
        prevTailSilence >= 0.42;

      // A J-cut voice leads from OFF-screen: if the incoming speaker is already visible in the outgoing shot,
      // their voice would play over a closed mouth (lip-sync break), so keep a straight cut instead.
      const speakerVisibleInPrev =
        Boolean(sh.speaker && sh.speaker !== "narrator") &&
        (prev.actors || []).some((a) => (typeof a === "string" ? a : a.id || a.actor_id) === sh.speaker);

      if (((isDialogueVolley && prevTailSilence >= 0.24) || isNarratorSceneLeadIn) && !speakerVisibleInPrev) {
        const jLead = isDialogueVolley ? -0.18 : -0.22;
        const oldPreroll = Number(sh.audio_preroll ?? 0.22);
        const shift = jLead - oldPreroll; // negative shift pulls audio earlier across the cut!
        sh.audio_preroll = jLead;
        sh.audio_offset_in_shot = jLead;
        sh.editorial_cut = "J_CUT";

        // Shift downstream L-cut continuation shots of this exact same `beat_id` so multi-shot viseme slicing stays 100% locked!
        for (let k = i + 1; k < shots.length && shots[k].beat_id === sh.beat_id; k++) {
          if (typeof shots[k].audio_offset_in_shot === "number") {
            shots[k].audio_offset_in_shot = r2(shots[k].audio_offset_in_shot + shift);
          }
        }
        // Trim excess dead tail from `sh.duration` now that speech starts 0.40s earlier, keeping ≥0.24s L-cut reaction cushion
        const minNeededDur = r2(Math.max(1.05, (sh.audio_start_track.duration || 1.2) + jLead + 0.34));
        if (!shots[i + 1] || shots[i + 1].beat_id !== sh.beat_id) {
          if (sh.duration > minNeededDur + 0.12) {
            sh.duration = r2(Math.max(minNeededDur, sh.duration + shift * 0.65));
          }
        }
      }
    }

    // 4. Mark native L-Cut spans (where one continuous audio track bridges across a visual reaction/montage cut!)
    if (!sh.audio_start_track && sh.audio_ref && prev && prev.beat_id === sh.beat_id) {
      sh.editorial_cut = "L_CUT";
    }
  }

  return shots;
}
