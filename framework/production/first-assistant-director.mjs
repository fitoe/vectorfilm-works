/**
 * VF-Production: First Assistant Director (1st AD) & Script Supervisor
 * (`framework/production/first-assistant-director.mjs`)
 *
 * Keeps the entire virtual film crew on schedule, on budget, and continuity-clean:
 *  1. Call Sheet & Priority Scheduling (`buildProductionCallSheet`):
 *     Groups shots by location/set to maximize cache reuse, flags high-risk ensemble/action
 *     scenes, assigns render priority & model tier overrides, and queries Asset Flywheel hits.
 *  2. Script Supervisor Continuity Audit (`auditScriptContinuity`):
 *     Checks cross-shot screen direction (exit-right -> enter-left), intra-scene wardrobe
 *     continuity, and abrupt day/night jumps.
 *  3. Budget & Reshoot Circuit Breaker (`evaluateBudgetCircuitBreaker`):
 *     Watches Production Telemetry and triggers `amber` (downgrade to economy routing) or
 *     `tripped` (freeze non-hero reshoots) before runaway token burn occurs.
 *  4. Executive Wrap Report (`generateExecutiveWrapReport`):
 *     Compresses all department outputs into a one-page producer decision brief.
 */
import { resolveModelForRole } from "./production-telemetry.mjs";

/**
 * Generates a pre-production Call Sheet grouping shots by location & risk level.
 */
export function buildProductionCallSheet(sceneDoc, opts = {}) {
  const shots = sceneDoc?.shots || [];
  const budgetMode = opts.budgetMode || "balanced";
  const flywheelStore = opts.flywheelStore || null;

  const groupsByLoc = new Map();
  for (const sh of shots) {
    const loc = String(sh.location || sh.biome || "default_stage");
    if (!groupsByLoc.has(loc)) groupsByLoc.set(loc, []);
    groupsByLoc.get(loc).push(sh);
  }

  const scheduleBlocks = [];
  for (const [location, locShots] of groupsByLoc.entries()) {
    const maxActors = locShots.reduce((m, s) => Math.max(m, (s.actors || s.placed_actors || []).length), 0);
    const hasHighAction = locShots.some((s) => ["fury", "ominous"].includes(String(s.mood || "").toLowerCase()) || Boolean(s.vfx));
    const riskLevel = maxActors >= 4 || (maxActors >= 3 && hasHighAction) ? "high" : hasHighAction ? "medium" : "low";
    const renderPriority = riskLevel === "high" ? 95 : riskLevel === "medium" ? 75 : 50;
    const writerRoute = resolveModelForRole(
      riskLevel === "high" ? "showrunner" : "scene_writer",
      { budgetMode }
    );

    const reusableMatches = flywheelStore
      ? flywheelStore.searchReusableAssets(location, { limit: 3 })
      : [];

    scheduleBlocks.push({
      location,
      shotIds: locShots.map((s) => s.id),
      shotCount: locShots.length,
      maxActors,
      riskLevel,
      renderPriority,
      assignedWriterTier: writerRoute.tier,
      flywheelHits: reusableMatches.map((m) => m.assetId),
    });
  }

  // Schedule high-risk blocks first so defects surface early
  scheduleBlocks.sort((a, b) => b.renderPriority - a.renderPriority);

  return {
    projectId: sceneDoc?.id || sceneDoc?.title || "untitled",
    totalShots: shots.length,
    totalLocations: scheduleBlocks.length,
    highRiskBlocks: scheduleBlocks.filter((b) => b.riskLevel === "high").length,
    scheduleBlocks,
  };
}

/**
 * Script Supervisor cross-shot continuity checks:
 *  - Screen direction (exit_direction -> entry_direction match)
 *  - Intra-scene wardrobe continuity
 *  - Intra-scene abrupt day/night jumps
 */
export function auditScriptContinuity(sceneDoc) {
  const shots = sceneDoc?.shots || [];
  const violations = [];

  for (let i = 1; i < shots.length; i++) {
    const prev = shots[i - 1];
    const cur = shots[i];
    const sameScene = prev.scene_id && cur.scene_id && prev.scene_id === cur.scene_id;

    // 1. Screen Direction: exit right -> enter left (and vice versa)
    if (prev.exit_direction && cur.entry_direction) {
      const expectedEntry = prev.exit_direction === "right" ? "left" : prev.exit_direction === "left" ? "right" : null;
      if (expectedEntry && cur.entry_direction !== expectedEntry) {
        violations.push({
          code: "ScreenDirectionBreak",
          severity: "warning",
          shotId: cur.id,
          prevShotId: prev.id,
          message: `Actor exited '${prev.exit_direction}' in ${prev.id} but entered '${cur.entry_direction}' in ${cur.id} (expected '${expectedEntry}').`,
        });
      }
    }

    // 2. Intra-scene Time-of-Day jump
    if (sameScene && prev.time_of_day && cur.time_of_day && prev.time_of_day !== cur.time_of_day) {
      violations.push({
        code: "TimeOfDayJump",
        severity: "error",
        shotId: cur.id,
        prevShotId: prev.id,
        message: `Abrupt time_of_day jump ('${prev.time_of_day}' -> '${cur.time_of_day}') within same scene '${cur.scene_id}'.`,
      });
    }

    // 3. Intra-scene Wardrobe continuity for matching actors
    if (sameScene && prev.wardrobe_map && cur.wardrobe_map) {
      for (const [actorId, prevOutfit] of Object.entries(prev.wardrobe_map)) {
        const curOutfit = cur.wardrobe_map[actorId];
        if (curOutfit && curOutfit !== prevOutfit) {
          violations.push({
            code: "WardrobeContinuityBreak",
            severity: "error",
            shotId: cur.id,
            prevShotId: prev.id,
            actorId,
            message: `Actor '${actorId}' wardrobe changed ('${prevOutfit}' -> '${curOutfit}') inside scene '${cur.scene_id}'.`,
          });
        }
      }
    }
  }

  return {
    passed: violations.filter((v) => v.severity === "error").length === 0,
    errorCount: violations.filter((v) => v.severity === "error").length,
    warningCount: violations.filter((v) => v.severity === "warning").length,
    violations,
  };
}

/**
 * Budget & Reshoot Circuit Breaker monitoring Production Telemetry.
 */
export function evaluateBudgetCircuitBreaker(telemetryReport, limits = {}) {
  const maxTokens = Number(limits.maxTokens ?? 250000);
  const maxAutoHeals = Number(limits.maxAutoHeals ?? 12);
  const maxWallMs = Number(limits.maxWallMs ?? 600000);

  const totals = telemetryReport?.totals || { totalTokens: 0, totalAutoHeals: 0, wallMs: 0 };
  const tokenRatio = maxTokens > 0 ? totals.totalTokens / maxTokens : 0;
  const healRatio = maxAutoHeals > 0 ? totals.totalAutoHeals / maxAutoHeals : 0;
  const wallRatio = maxWallMs > 0 ? totals.wallMs / maxWallMs : 0;
  const peakRatio = Math.max(tokenRatio, healRatio, wallRatio);

  if (peakRatio >= 1.0) {
    return {
      status: "tripped",
      peakRatio: Number(peakRatio.toFixed(2)),
      recommendedBudgetMode: "economy",
      actions: [
        "CIRCUIT BREAKER TRIPPED: Freeze non-hero reshoots immediately.",
        "Downgrade all remaining scene writers & cinematographers to 'economy' (flash) routing.",
        "Escalate remaining issues to Executive Director for single-pass ruling.",
      ],
    };
  }
  if (peakRatio >= 0.8) {
    return {
      status: "amber",
      peakRatio: Number(peakRatio.toFixed(2)),
      recommendedBudgetMode: "economy",
      actions: [
        "Budget >= 80% consumed: Switch non-hero scenes to 'economy' model tiering.",
      ],
    };
  }
  return {
    status: "green",
    peakRatio: Number(peakRatio.toFixed(2)),
    recommendedBudgetMode: "balanced",
    actions: ["Within budget & reshoot guardrails."],
  };
}

/**
 * Compresses all department outputs into a concise 1-page Producer Decision Brief (Markdown).
 */
export function generateExecutiveWrapReport({
  projectId,
  visionBible,
  artistryAudit,
  callSheet,
  continuityAudit,
  budgetGuard,
  adjudication,
  telemetryReport,
}) {
  const decisionsNeeded = [];
  if (artistryAudit && !artistryAudit.passed) {
    decisionsNeeded.push(`Review cross-scene artistry score (${artistryAudit.artistryScore}/100) and ${artistryAudit.notes.length} director note(s).`);
  }
  if (continuityAudit && !continuityAudit.passed) {
    decisionsNeeded.push(`Resolve ${continuityAudit.errorCount} Script Supervisor continuity error(s) before Final lock.`);
  }
  if (budgetGuard?.status === "tripped") {
    decisionsNeeded.push(`Approve budget override or lock current cut (Circuit Breaker TRIPPED at ${(budgetGuard.peakRatio * 100).toFixed(0)}%).`);
  }

  const lines = [
    `# Executive Wrap Report — ${projectId}`,
    ``,
    `## 1. Producer Decisions Needed (${decisionsNeeded.length})`,
    ...(decisionsNeeded.length > 0
      ? decisionsNeeded.map((d, i) => `${i + 1}. ${d}`)
      : [`- None — all creative, continuity, and budget gates passed cleanly.`]),
    ``,
    `## 2. Executive Director Summary`,
    `- **Artistry Score**: ${artistryAudit?.artistryScore ?? 100}/100 (${artistryAudit?.passed === false ? "NEEDS REVIEW" : "APPROVED"})`,
    `- **Hero Moments**: ${(visionBible?.heroMomentIds || []).join(", ") || "none"}`,
    `- **Recommended LUT**: \`${visionBible?.recommendedLut || "storybook_gouache"}\``,
    `- **Escalated Shots Adjudicated**: ${adjudication?.adjudicatedCount ?? 0}`,
    ``,
    `## 3. First Assistant Director (1st AD) & Script Supervisor`,
    `- **Call Sheet**: ${callSheet?.totalShots ?? 0} shots across ${callSheet?.totalLocations ?? 0} locations (${callSheet?.highRiskBlocks ?? 0} high-risk blocks)`,
    `- **Continuity Audit**: ${continuityAudit?.errorCount ?? 0} errors, ${continuityAudit?.warningCount ?? 0} warnings`,
    `- **Budget Guard**: \`${(budgetGuard?.status || "green").toUpperCase()}\` (peak ratio: ${((budgetGuard?.peakRatio || 0) * 100).toFixed(0)}%, recommended routing: \`${budgetGuard?.recommendedBudgetMode || "balanced"}\`)`,
    `- **Telemetry**: ${telemetryReport?.totals?.totalTokens ?? 0} tokens (tiering savings: ${telemetryReport?.totals?.estimatedCostSavingsPct ?? 0}%), ${((telemetryReport?.totals?.wallMs ?? 0) / 1000).toFixed(2)}s wall time`,
  ];
  return lines.join("\n") + "\n";
}
