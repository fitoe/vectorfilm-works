/**
 * VF-Framework v9 — ShotGrid / Kitsu-Style Review, Frame-Accurate Notes & Sign-Off Pipeline
 * (`framework/studio/review-pipeline.mjs`)
 *
 * Backed by Node 24 native `node:sqlite` (`DatabaseSync` WAL) + `@xstate/fsm` formal approval state machine:
 *  - Tracks every shot's review status (`wip -> pending_review -> approved -> final` or `changes_requested -> wip`).
 *  - Stores frame/timecode-accurate director & supervisor notes with resolution status.
 *  - Exports a standalone Dailies Review Report (JSON + HTML) for studio sign-off.
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createMachine } from "@xstate/fsm";

export const SHOT_REVIEW_FSM = createMachine({
  id: "shotReview",
  initial: "wip",
  states: {
    wip: {
      on: {
        SUBMIT: "pending_review",
        APPROVE: "approved",
      },
    },
    pending_review: {
      on: {
        REQUEST_CHANGES: "changes_requested",
        APPROVE: "approved",
      },
    },
    changes_requested: {
      on: {
        START_WORK: "wip",
        SUBMIT: "pending_review",
      },
    },
    approved: {
      on: {
        LOCK_FINAL: "final",
        REQUEST_CHANGES: "changes_requested",
      },
    },
    final: {
      on: {
        REOPEN: "wip",
      },
    },
  },
});

export class StudioReviewStore {
  constructor(dbPath) {
    this.dbPath = path.resolve(dbPath);
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    this._withDb((db) => {
      db.exec(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS shot_reviews (
          shot_id TEXT PRIMARY KEY,
          status TEXT NOT NULL DEFAULT 'wip',
          assignee TEXT NOT NULL DEFAULT '',
          version INTEGER NOT NULL DEFAULT 1,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS review_notes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          shot_id TEXT NOT NULL,
          timecode_sec REAL NOT NULL DEFAULT 0,
          author TEXT NOT NULL DEFAULT 'director',
          body TEXT NOT NULL,
          resolved INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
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

  syncShotsFromProject(sceneDoc, { defaultAssignee = "unit_a" } = {}) {
    const now = new Date().toISOString();
    return this._withDb((db) => {
      const stmt = db.prepare(
        "INSERT OR IGNORE INTO shot_reviews (shot_id, status, assignee, version, updated_at) VALUES (?, 'wip', ?, 1, ?)"
      );
      let count = 0;
      for (const sh of sceneDoc?.shots || []) {
        stmt.run(sh.id, defaultAssignee, now);
        count++;
      }
      return count;
    });
  }

  transitionShotStatus(shotId, eventName, { assignee = null } = {}) {
    const now = new Date().toISOString();
    return this._withDb((db) => {
      const row = db.prepare("SELECT status, assignee, version FROM shot_reviews WHERE shot_id = ?").get(shotId);
      const curStatus = row?.status || "wip";
      const next = SHOT_REVIEW_FSM.transition(curStatus, eventName);
      if (!next.changed && next.value === curStatus) {
        throw new Error(`Invalid review transition '${eventName}' from status '${curStatus}' on shot '${shotId}'`);
      }
      const nextVer = next.value === "pending_review" ? (row?.version || 1) + 1 : (row?.version || 1);
      const nextAssignee = assignee !== null ? assignee : (row?.assignee || "");
      db.prepare(
        "INSERT OR REPLACE INTO shot_reviews (shot_id, status, assignee, version, updated_at) VALUES (?, ?, ?, ?, ?)"
      ).run(shotId, next.value, nextAssignee, nextVer, now);
      return { shot_id: shotId, from: curStatus, to: next.value, version: nextVer };
    });
  }

  addNote(shotId, { timecodeSec = 0, author = "director", body = "" } = {}) {
    const now = new Date().toISOString();
    return this._withDb((db) => {
      const res = db
        .prepare("INSERT INTO review_notes (shot_id, timecode_sec, author, body, resolved, created_at) VALUES (?, ?, ?, ?, 0, ?)")
        .run(shotId, Number(timecodeSec) || 0, String(author), String(body), now);
      return { id: Number(res.lastInsertRowid), shot_id: shotId, timecode_sec: Number(timecodeSec) || 0, author, body };
    });
  }

  resolveNote(noteId) {
    return this._withDb((db) => {
      db.prepare("UPDATE review_notes SET resolved = 1 WHERE id = ?").run(Number(noteId));
      return { id: Number(noteId), resolved: true };
    });
  }

  getShot(shotId) {
    return this._withDb((db) =>
      db.prepare("SELECT shot_id, status, assignee, version, updated_at FROM shot_reviews WHERE shot_id = ?").get(shotId) || null
    );
  }

  getSummary() {
    return this._withDb((db) => {
      const shots = db.prepare("SELECT shot_id, status, assignee, version, updated_at FROM shot_reviews ORDER BY shot_id").all();
      const notes = db.prepare("SELECT id, shot_id, timecode_sec, author, body, resolved, created_at FROM review_notes ORDER BY id").all();
      const byStatus = {};
      for (const s of shots) byStatus[s.status] = (byStatus[s.status] || 0) + 1;
      const openNotes = notes.filter((n) => !n.resolved).length;
      return { totalShots: shots.length, byStatus, openNotes, totalNotes: notes.length, shots, notes };
    });
  }
}
