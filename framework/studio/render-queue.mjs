/**
 * VF-Framework v9 — Persistent Concurrent Batch Render Queue (Deadline / Tractor Style)
 * (`framework/studio/render-queue.mjs`)
 *
 * SQLite-backed (`node:sqlite` WAL) render farm job queue supporting:
 *  - Priority scheduling, multi-worker concurrency pool, automatic retry with max attempts,
 *    and persistent status tracking (`queued | running | completed | failed | cancelled`).
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";

export class BatchRenderQueue {
  constructor(dbPath) {
    this.dbPath = path.resolve(dbPath);
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    this._withDb((db) => {
      db.exec(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS render_jobs (
          job_id TEXT PRIMARY KEY,
          kind TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          priority INTEGER NOT NULL DEFAULT 50,
          status TEXT NOT NULL DEFAULT 'queued',
          attempts INTEGER NOT NULL DEFAULT 0,
          max_attempts INTEGER NOT NULL DEFAULT 2,
          error TEXT,
          result_json TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
    });
  }

  _withDb(fn) {
    const db = new DatabaseSync(this.dbPath);
    try {
      return fn(db);
    } finally {
      try { db.close(); } catch {}
    }
  }

  enqueue({ kind = "build_episode", payload = {}, priority = 50, maxAttempts = 2, jobId = null } = {}) {
    const id = jobId || `job_${crypto.randomBytes(6).toString("hex")}`;
    const now = new Date().toISOString();
    return this._withDb((db) => {
      db.prepare(
        `INSERT OR REPLACE INTO render_jobs
         (job_id, kind, payload_json, priority, status, attempts, max_attempts, error, result_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'queued', 0, ?, NULL, NULL, ?, ?)`
      ).run(id, kind, JSON.stringify(payload), Number(priority) || 50, Number(maxAttempts) || 2, now, now);
      return { job_id: id, kind, priority, status: "queued" };
    });
  }

  listJobs(statusFilter = null) {
    return this._withDb((db) => {
      const rows = statusFilter
        ? db.prepare("SELECT * FROM render_jobs WHERE status = ? ORDER BY priority DESC, created_at ASC").all(statusFilter)
        : db.prepare("SELECT * FROM render_jobs ORDER BY priority DESC, created_at ASC").all();
      return rows.map((r) => ({
        ...r,
        payload: JSON.parse(r.payload_json),
        result: r.result_json ? JSON.parse(r.result_json) : null,
      }));
    });
  }

  _claimNextJob() {
    const now = new Date().toISOString();
    return this._withDb((db) => {
      const row = db
        .prepare("SELECT * FROM render_jobs WHERE status = 'queued' ORDER BY priority DESC, created_at ASC LIMIT 1")
        .get();
      if (!row) return null;
      db.prepare("UPDATE render_jobs SET status = 'running', attempts = attempts + 1, updated_at = ? WHERE job_id = ?")
        .run(now, row.job_id);
      return {
        ...row,
        attempts: row.attempts + 1,
        payload: JSON.parse(row.payload_json),
      };
    });
  }

  _finishJob(jobId, { ok, result = null, error = null, retry = false }) {
    const now = new Date().toISOString();
    const status = ok ? "completed" : (retry ? "queued" : "failed");
    this._withDb((db) => {
      db.prepare("UPDATE render_jobs SET status = ?, result_json = ?, error = ?, updated_at = ? WHERE job_id = ?")
        .run(status, result !== null ? JSON.stringify(result) : null, error, now, jobId);
    });
  }

  /**
   * Executes all queued jobs using an async worker pool (`concurrency` workers in parallel).
   */
  async drain(workerFn, { concurrency = 2 } = {}) {
    const workers = Math.max(1, Number(concurrency) || 1);
    const stats = { completed: 0, failed: 0, retried: 0 };

    const runWorker = async () => {
      while (true) {
        const job = this._claimNextJob();
        if (!job) break;
        try {
          const result = await workerFn(job);
          this._finishJob(job.job_id, { ok: true, result });
          stats.completed++;
        } catch (err) {
          const canRetry = job.attempts < job.max_attempts;
          this._finishJob(job.job_id, { ok: false, error: err?.message || String(err), retry: canRetry });
          if (canRetry) stats.retried++;
          else stats.failed++;
        }
      }
    };

    await Promise.all(Array.from({ length: workers }, () => runWorker()));
    return stats;
  }
}
