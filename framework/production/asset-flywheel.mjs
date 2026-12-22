/**
 * VF-Production: Semantic Asset Reuse Flywheel
 * (`framework/production/asset-flywheel.mjs`)
 *
 * Automatically catalogs QA-approved character rigs, stages, props, and color LUTs
 * into a persistent SQLite index (`node:sqlite` WAL). Subsequent films search this
 * flywheel first using ICU `Intl.Segmenter("zh-CN")` + Latin tokenization and reuse
 * existing assets via Variant Set swaps (wardrobe/palette/biome) instead of rebuilding
 * from scratch.
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const zhSegmenter = new Intl.Segmenter("zh-CN", { granularity: "word" });

export function tokenizeSemanticQuery(text) {
  const raw = String(text || "").toLowerCase().trim();
  if (!raw) return [];
  const tokens = new Set();
  for (const seg of zhSegmenter.segment(raw)) {
    const t = seg.segment.trim();
    if (!t || /^[\s\p{P}\p{S}]+$/u.test(t)) continue;
    tokens.add(t);
    // Also add 2-char bigrams for Chinese phrases to improve fuzzy recall
    if (/[\u4e00-\u9fff]{3,}/.test(t)) {
      for (let i = 0; i < t.length - 1; i++) tokens.add(t.slice(i, i + 2));
    }
  }
  return [...tokens];
}

export class AssetFlywheelStore {
  constructor(dbPath) {
    this.dbPath = path.resolve(dbPath);
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    this._withDb((db) => {
      db.exec(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS reusable_assets (
          asset_id TEXT PRIMARY KEY,
          kind TEXT NOT NULL,
          name TEXT NOT NULL,
          style TEXT NOT NULL DEFAULT 'storybook',
          biome TEXT NOT NULL DEFAULT 'generic',
          tags_json TEXT NOT NULL DEFAULT '[]',
          file_path TEXT NOT NULL,
          variant_slots_json TEXT NOT NULL DEFAULT '[]',
          qa_passed INTEGER NOT NULL DEFAULT 1,
          source_project TEXT NOT NULL DEFAULT '',
          reuse_count INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS asset_reuse_log (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          asset_id TEXT NOT NULL,
          target_project TEXT NOT NULL,
          variant_applied TEXT NOT NULL DEFAULT '',
          reused_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_flywheel_kind ON reusable_assets(kind);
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

  /**
   * Publishes an asset into the reusable flywheel. Enforces QA gate pass!
   */
  publishApprovedAsset(asset) {
    if (!asset?.assetId || !asset?.kind || !asset?.name || !asset?.filePath) {
      throw new Error("publishApprovedAsset requires { assetId, kind, name, filePath }");
    }
    if (asset.qaPassed !== true) {
      throw new Error(`Refused to publish unverified asset '${asset.assetId}': qaPassed must be true`);
    }
    const now = new Date().toISOString();
    const tags = Array.isArray(asset.tags) ? asset.tags.map(String) : [];
    const variantSlots = Array.isArray(asset.variantSlots) ? asset.variantSlots.map(String) : ["palette", "wardrobe"];

    this._withDb((db) => {
      db.prepare(
        `INSERT INTO reusable_assets
         (asset_id, kind, name, style, biome, tags_json, file_path, variant_slots_json, qa_passed, source_project, reuse_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 0, ?, ?)
         ON CONFLICT(asset_id) DO UPDATE SET
           name = excluded.name,
           style = excluded.style,
           biome = excluded.biome,
           tags_json = excluded.tags_json,
           file_path = excluded.file_path,
           variant_slots_json = excluded.variant_slots_json,
           source_project = excluded.source_project,
           updated_at = excluded.updated_at`
      ).run(
        String(asset.assetId),
        String(asset.kind),
        String(asset.name),
        String(asset.style || "storybook"),
        String(asset.biome || "generic"),
        JSON.stringify(tags),
        String(asset.filePath),
        JSON.stringify(variantSlots),
        String(asset.sourceProject || ""),
        now,
        now
      );
    });
    return { assetId: asset.assetId, published: true };
  }

  /**
   * Semantic search across QA-approved reusable assets.
   */
  searchReusableAssets(query, opts = {}) {
    const qTokens = tokenizeSemanticQuery(query);
    const kind = opts.kind ? String(opts.kind) : null;
    const style = opts.style ? String(opts.style) : null;
    const limit = Math.max(1, Math.min(50, Number(opts.limit || 5)));

    return this._withDb((db) => {
      const rows = kind
        ? db.prepare(`SELECT * FROM reusable_assets WHERE qa_passed = 1 AND kind = ?`).all(kind)
        : db.prepare(`SELECT * FROM reusable_assets WHERE qa_passed = 1`).all();

      const scored = [];
      for (const r of rows) {
        const tags = JSON.parse(r.tags_json || "[]");
        const corpus = tokenizeSemanticQuery(`${r.asset_id} ${r.name} ${r.biome} ${r.style} ${tags.join(" ")}`);
        const corpusSet = new Set(corpus);

        let score = 0;
        for (const qt of qTokens) {
          if (corpusSet.has(qt)) {
            score += 3;
          } else {
            for (const ct of corpus) {
              if (ct.includes(qt) || qt.includes(ct)) {
                score += 1.5;
                break;
              }
            }
          }
        }
        if (style && r.style === style) score += 1.0;
        if (qTokens.length === 0) score = 1 + Number(r.reuse_count || 0) * 0.1;
        if (score > 0) {
          score += Math.min(2, Number(r.reuse_count || 0) * 0.25);
          const variantSlots = JSON.parse(r.variant_slots_json || "[]");
          scored.push({
            assetId: r.asset_id,
            kind: r.kind,
            name: r.name,
            style: r.style,
            biome: r.biome,
            tags,
            filePath: r.file_path,
            variantSlots,
            sourceProject: r.source_project,
            reuseCount: Number(r.reuse_count || 0),
            score: Number(score.toFixed(2)),
            suggestedVariantAction:
              variantSlots.length > 0
                ? `Reuse base asset and swap Variant Set (${variantSlots.join(", ")})`
                : "Reuse directly",
          });
        }
      }

      scored.sort((a, b) => b.score - a.score || b.reuseCount - a.reuseCount);
      return scored.slice(0, limit);
    });
  }

  recordReuse(assetId, targetProject, variantApplied = "") {
    const now = new Date().toISOString();
    return this._withDb((db) => {
      const info = db
        .prepare(`UPDATE reusable_assets SET reuse_count = reuse_count + 1, updated_at = ? WHERE asset_id = ?`)
        .run(now, String(assetId));
      if (info.changes === 0) throw new Error(`Asset '${assetId}' not found in flywheel`);
      db.prepare(
        `INSERT INTO asset_reuse_log (asset_id, target_project, variant_applied, reused_at) VALUES (?, ?, ?, ?)`
      ).run(String(assetId), String(targetProject || "unknown"), String(variantApplied || ""), now);
      const row = db.prepare(`SELECT reuse_count FROM reusable_assets WHERE asset_id = ?`).get(String(assetId));
      return { assetId, reuseCount: Number(row.reuse_count) };
    });
  }

  getFlywheelStats() {
    return this._withDb((db) => {
      const byKind = db
        .prepare(`SELECT kind, COUNT(*) AS cnt, COALESCE(SUM(reuse_count), 0) AS reuses FROM reusable_assets GROUP BY kind`)
        .all();
      let totalAssets = 0;
      let totalReuses = 0;
      const kinds = {};
      for (const r of byKind) {
        totalAssets += Number(r.cnt);
        totalReuses += Number(r.reuses);
        kinds[r.kind] = { assets: Number(r.cnt), reuses: Number(r.reuses) };
      }
      return {
        totalAssets,
        totalReuses,
        estimatedMinutesSaved: Number((totalReuses * 4.5).toFixed(1)),
        byKind: kinds,
      };
    });
  }
}
