/**
 * VF-Production: Telemetry Ledger & Model Tiering Router
 * (`framework/production/production-telemetry.mjs`)
 *
 * Tracks per-run, per-department wall-clock time, token consumption, DAG cache hit rates,
 * QA first-pass rates, and surgical auto-heal counts in a zero-dependency Node 24
 * `node:sqlite` WAL database. Also provides role-based Model Tiering so high-reasoning
 * models are reserved for Showrunner/Canon review while high-volume scene work routes to
 * fast lightweight models (~60-75% cost reduction).
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";

export const MODEL_TIER_COSTS = {
  pro: { label: "Pro / High Reasoning", relativeCost: 1.0, modelHint: "pro" },
  medium: { label: "Balanced Medium", relativeCost: 0.35, modelHint: "Gemini Helium (Medium)" },
  flash: { label: "Fast Lightweight", relativeCost: 0.18, modelHint: "flash" },
  local: { label: "Local Deterministic Engine", relativeCost: 0.0, modelHint: "local-rust-js" },
};

export const MODEL_ROUTING_POLICY = {
  executive_director: { tier: "pro", rationale: "Film-wide Vision Bible, Hero Moments, cross-scene artistry & final cut adjudication" },
  first_assistant_director: { tier: "medium", rationale: "Call sheet scheduling, script continuity supervision & budget circuit breaker" },
  showrunner: { tier: "pro", rationale: "Macro story architecture, canon fidelity & arc pacing" },
  canon_auditor: { tier: "pro", rationale: "Strict source-text fidelity & continuity verification" },
  final_director: { tier: "pro", rationale: "Final creative sign-off & cross-act emotional coherence" },
  scene_writer: { tier: "medium", rationale: "Bounded single-scene screenplay & beat expansion" },
  cinematographer: { tier: "flash", rationale: "Structured shot grammar & camera rig parameters" },
  dialogue_polish: { tier: "flash", rationale: "Pacing-locked narration & dialogue rhythm polish" },
  shot_healer: { tier: "flash", rationale: "Targeted single-shot QA lint patch generation" },
  asset_tagger: { tier: "flash", rationale: "Asset flywheel metadata & semantic tagging" },
  audio_engine: { tier: "local", rationale: "TTS / SF2 / FFmpeg EBU R128 deterministic synthesis" },
  compiler_engine: { tier: "local", rationale: "Deterministic world-state, Cassowary & Vello compilation" },
  qa_gate: { tier: "local", rationale: "Pure-vector 10-gate deterministic static lint" },
};

/**
 * Resolves the optimal model tier for a studio role under a chosen budget mode.
 * @param {string} role
 * @param {{ budgetMode?: "quality"|"balanced"|"economy" }} [opts]
 */
export function resolveModelForRole(role, opts = {}) {
  const budgetMode = opts.budgetMode || "balanced";
  const base = MODEL_ROUTING_POLICY[role] || { tier: "flash", rationale: "Default high-throughput production task" };
  let tier = base.tier;

  if (budgetMode === "economy" && tier === "medium") tier = "flash";
  if (budgetMode === "economy" && tier === "pro" && role !== "canon_auditor") tier = "medium";
  if (budgetMode === "quality" && tier === "flash") tier = "medium";

  const meta = MODEL_TIER_COSTS[tier] || MODEL_TIER_COSTS.flash;
  return {
    role,
    tier,
    modelHint: meta.modelHint,
    relativeCost: meta.relativeCost,
    rationale: base.rationale,
  };
}

export class ProductionTelemetryStore {
  constructor(dbPath) {
    this.dbPath = path.resolve(dbPath);
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    this._withDb((db) => {
      db.exec(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS production_runs (
          run_id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          tier TEXT NOT NULL DEFAULT 'standard',
          stage TEXT NOT NULL DEFAULT 'final',
          status TEXT NOT NULL DEFAULT 'running',
          started_at TEXT NOT NULL,
          finished_at TEXT
        );
        CREATE TABLE IF NOT EXISTS department_events (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          run_id TEXT NOT NULL,
          department TEXT NOT NULL,
          stage TEXT NOT NULL,
          model_tier TEXT NOT NULL DEFAULT 'local',
          prompt_tokens INTEGER NOT NULL DEFAULT 0,
          completion_tokens INTEGER NOT NULL DEFAULT 0,
          wall_ms REAL NOT NULL DEFAULT 0,
          cache_hits INTEGER NOT NULL DEFAULT 0,
          cache_misses INTEGER NOT NULL DEFAULT 0,
          qa_passed INTEGER NOT NULL DEFAULT 1,
          auto_heals INTEGER NOT NULL DEFAULT 0,
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_dept_events_run ON department_events(run_id);
      `);
    });
  }

  _withDb(fn) {
    const db = new DatabaseSync(this.dbPath);
    try {
      return fn(db);
    } finally {
      db.close();
    }
  }

  startRun(projectId, opts = {}) {
    const runId = opts.runId || `run_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const now = new Date().toISOString();
    this._withDb((db) => {
      db.prepare(
        `INSERT INTO production_runs (run_id, project_id, tier, stage, status, started_at)
         VALUES (?, ?, ?, ?, 'running', ?)`
      ).run(runId, String(projectId), String(opts.tier || "standard"), String(opts.stage || "final"), now);
    });
    return runId;
  }

  recordEvent(runId, evt = {}) {
    const now = new Date().toISOString();
    this._withDb((db) => {
      db.prepare(
        `INSERT INTO department_events
         (run_id, department, stage, model_tier, prompt_tokens, completion_tokens, wall_ms, cache_hits, cache_misses, qa_passed, auto_heals, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        String(runId),
        String(evt.department || "compiler_engine"),
        String(evt.stage || "final"),
        String(evt.modelTier || "local"),
        Math.max(0, Math.round(Number(evt.promptTokens || 0))),
        Math.max(0, Math.round(Number(evt.completionTokens || 0))),
        Math.max(0, Number(evt.wallMs || 0)),
        Math.max(0, Math.round(Number(evt.cacheHits || 0))),
        Math.max(0, Math.round(Number(evt.cacheMisses || 0))),
        evt.qaPassed === false ? 0 : 1,
        Math.max(0, Math.round(Number(evt.autoHeals || 0))),
        String(evt.notes || ""),
        now
      );
    });
  }

  finishRun(runId, status = "completed") {
    const now = new Date().toISOString();
    this._withDb((db) => {
      db.prepare(`UPDATE production_runs SET status = ?, finished_at = ? WHERE run_id = ?`).run(
        String(status),
        now,
        String(runId)
      );
    });
  }

  generateReport(runId) {
    return this._withDb((db) => {
      const run = db.prepare(`SELECT * FROM production_runs WHERE run_id = ?`).get(String(runId));
      if (!run) throw new Error(`Telemetry run '${runId}' not found`);
      const events = db
        .prepare(`SELECT * FROM department_events WHERE run_id = ? ORDER BY id ASC`)
        .all(String(runId));

      let totalWallMs = 0;
      let totalPromptTokens = 0;
      let totalCompletionTokens = 0;
      let weightedCostUnits = 0;
      let baselineProUnits = 0;
      let totalCacheHits = 0;
      let totalCacheMisses = 0;
      let qaEvents = 0;
      let qaFirstPass = 0;
      let totalAutoHeals = 0;
      const byDepartment = {};

      for (const e of events) {
        totalWallMs += Number(e.wall_ms || 0);
        const tokens = Number(e.prompt_tokens || 0) + Number(e.completion_tokens || 0);
        totalPromptTokens += Number(e.prompt_tokens || 0);
        totalCompletionTokens += Number(e.completion_tokens || 0);

        const tierMeta = MODEL_TIER_COSTS[e.model_tier] || MODEL_TIER_COSTS.flash;
        if (tokens > 0) {
          weightedCostUnits += tokens * tierMeta.relativeCost;
          baselineProUnits += tokens * MODEL_TIER_COSTS.pro.relativeCost;
        }
        totalCacheHits += Number(e.cache_hits || 0);
        totalCacheMisses += Number(e.cache_misses || 0);
        totalAutoHeals += Number(e.auto_heals || 0);
        if (e.department === "qa_gate" || e.department === "shot_healer") {
          qaEvents += 1;
          if (e.qa_passed === 1) qaFirstPass += 1;
        }

        if (!byDepartment[e.department]) {
          byDepartment[e.department] = { wallMs: 0, tokens: 0, events: 0, modelTier: e.model_tier, autoHeals: 0 };
        }
        byDepartment[e.department].wallMs += Number(e.wall_ms || 0);
        byDepartment[e.department].tokens += tokens;
        byDepartment[e.department].events += 1;
        byDepartment[e.department].autoHeals += Number(e.auto_heals || 0);
      }

      const totalTokens = totalPromptTokens + totalCompletionTokens;
      const cacheTotal = totalCacheHits + totalCacheMisses;
      const cacheHitRate = cacheTotal > 0 ? Number((totalCacheHits / cacheTotal).toFixed(4)) : 0;
      const qaFirstPassRate = qaEvents > 0 ? Number((qaFirstPass / qaEvents).toFixed(4)) : 1;
      const savingsPct =
        baselineProUnits > 0
          ? Number((((baselineProUnits - weightedCostUnits) / baselineProUnits) * 100).toFixed(1))
          : 0;

      return {
        runId: run.run_id,
        projectId: run.project_id,
        tier: run.tier,
        stage: run.stage,
        status: run.status,
        startedAt: run.started_at,
        finishedAt: run.finished_at,
        totals: {
          wallMs: Number(totalWallMs.toFixed(1)),
          promptTokens: totalPromptTokens,
          completionTokens: totalCompletionTokens,
          totalTokens,
          estimatedCostSavingsPct: savingsPct,
          cacheHits: totalCacheHits,
          cacheMisses: totalCacheMisses,
          cacheHitRate,
          qaFirstPassRate,
          totalAutoHeals,
        },
        byDepartment,
      };
    });
  }

  listRecentRuns(limit = 10) {
    return this._withDb((db) =>
      db
        .prepare(`SELECT * FROM production_runs ORDER BY started_at DESC LIMIT ?`)
        .all(Math.max(1, Math.min(100, Number(limit || 10))))
    );
  }
}

export function formatTelemetryMarkdown(report) {
  const lines = [
    `# Production Telemetry Report — ${report.projectId}`,
    `- **Run ID**: \`${report.runId}\` | **Tier**: \`${report.tier}\` | **Stage**: \`${report.stage}\` | **Status**: \`${report.status}\``,
    `- **Total Wall Time**: ${(report.totals.wallMs / 1000).toFixed(2)}s`,
    `- **Total Tokens**: ${report.totals.totalTokens.toLocaleString()} (Model Tiering Savings vs All-Pro: **${report.totals.estimatedCostSavingsPct}%**)`,
    `- **DAG Cache Hit Rate**: ${(report.totals.cacheHitRate * 100).toFixed(1)}% (${report.totals.cacheHits}/${report.totals.cacheHits + report.totals.cacheMisses})`,
    `- **QA First-Pass Rate**: ${(report.totals.qaFirstPassRate * 100).toFixed(1)}% | **Surgical Auto-Heals**: ${report.totals.totalAutoHeals}`,
    ``,
    `| Department | Model Tier | Events | Tokens | Wall (ms) | Auto-Heals |`,
    `| :--- | :--- | ---: | ---: | ---: | ---: |`,
  ];
  for (const [dept, d] of Object.entries(report.byDepartment || {})) {
    lines.push(`| ${dept} | \`${d.modelTier}\` | ${d.events} | ${d.tokens} | ${d.wallMs.toFixed(1)} | ${d.autoHeals} |`);
  }
  return lines.join("\n") + "\n";
}
