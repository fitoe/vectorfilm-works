/**
 * VF-Framework v6 — Script Continuity & Pacing Curve Gate (`framework/contracts/script-continuity-lint.mjs`)
 *
 * Catches screenwriting continuity errors BEFORE TTS & rendering:
 *  1. Ensemble Count Mismatch: e.g. text says "四个小矮人/四名矮人" when 7 dwarfs are cast.
 *  2. Canonical Name Drift: e.g. sudden batch-stitch nickname ("雪儿" instead of "白雪/白雪公主").
 *  3. Robotic Flat Pacing (warning): alerts if >= 10 scenes have near-zero beat-count variance.
 */

const CN_NUM = { "一": 1, "二": 2, "两": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10 };

export function auditScriptContinuity(story) {
  const errors = [];
  const warnings = [];
  const scenes = story.scenes || [];
  const cast = story.cast || [];

  // Detect dwarf ensemble size in global cast
  const globalDwarfs = cast.filter((c) => /^dwarf_\d+$/i.test(c.id));
  const hasSnowWhite = cast.some((c) => c.id === "snow" && /白雪/.test(c.name || ""));

  const beatCounts = [];

  for (const sc of scenes) {
    const sceneDwarfs = (sc.cast || []).filter((c) => /^dwarf_\d+$/i.test(c.actor_id || c.id || "")).length;
    const beats = sc.beats || [];
    beatCounts.push(beats.length);

    for (const b of beats) {
      const texts = [b.text || "", b.visual || "", ...(b.shots || []).map((s) => s.description || s.visual || "")];
      for (const txt of texts) {
        if (!txt) continue;

        // 1. Check dwarf count mismatch
        if (globalDwarfs.length >= 5) {
          const m = txt.match(/([一二两三四五六七八九十\d]+)[个名位](?:小)?矮人/);
          if (m) {
            const mentioned = CN_NUM[m[1]] ?? Number(m[1]);
            if (Number.isFinite(mentioned) && mentioned > 2 && mentioned < globalDwarfs.length) {
              // If scene has all 7 dwarfs or text casually says "四个小矮人" when story has 7 dwarfs
              if (sceneDwarfs === globalDwarfs.length || (sceneDwarfs > 0 && sceneDwarfs !== mentioned) || mentioned === 4) {
                errors.push(
                  `[Continuity/EnsembleCount] ${sc.id}: text says '${m[0]}' but story ensemble has ${globalDwarfs.length} dwarfs (scene cast=${sceneDwarfs})`
                );
              }
            }
          }
        }

        // 2. Check sudden nickname drift ("雪儿" when canonical name is 白雪/白雪公主)
        if (hasSnowWhite && /雪儿/.test(txt)) {
          errors.push(
            `[Continuity/NameDrift] ${sc.id}: uncanonical nickname '雪儿' found (use canonical '白雪' or '白雪公主')`
          );
        }
      }
    }
  }

  // 3. Check flat robotic pacing across long films
  if (beatCounts.length >= 10) {
    const mean = beatCounts.reduce((a, b) => a + b, 0) / beatCounts.length;
    const variance = beatCounts.reduce((a, b) => a + (b - mean) ** 2, 0) / beatCounts.length;
    const stdDev = Math.sqrt(variance);
    if (stdDev < 0.45) {
      warnings.push(
        `[Pacing/TooUniform] ${beatCounts.length} scenes have nearly identical beat counts (mean=${mean.toFixed(2)}, stdDev=${stdDev.toFixed(2)} < 0.45); vary climax vs transition scene weights.`
      );
    }
  }

  return {
    ok: errors.length === 0,
    errors: [...new Set(errors)],
    warnings,
  };
}
