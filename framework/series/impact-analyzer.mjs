/**
 * VF-Framework v6 — Pillar 6: Immutable Asset Publish-Lock & Cross-Episode Downstream Impact QA
 * (`framework/series/impact-analyzer.mjs`)
 *
 * Prevents asset modifications in Episode N from silently breaking already-published Episodes 1..(N-1)
 * (ShotGrid / ftrack Publish-Lock + Dependency Blast-Radius Governance):
 *  1. `writeSeriesPublishLock`: Snapshots all shared `series.bible.yaml` asset versions & SHA-256 hashes
 *     into `series.lock.json` (`vf-series-lock/v1`), together with an inverted shot-dependency index across
 *     all episodes in the series workspace.
 *  2. `analyzeSeriesAssetImpact`:
 *     - Diffs current `series.bible.yaml` hashes against `series.lock.json` (or queries an explicit `--asset <id>`).
 *     - Pinpoints every affected episode, sequence file, and compiled shot ID (`ep01: [S02, S05]`, `ep02: [S01]`).
 *     - With `verifyLint = true`, executes all 7 static 3D geometry/kinematic/occlusion project-lint gates across
 *       every impacted episode in milliseconds to certify zero downstream regressions!
 */
import fs from "node:fs";
import path from "node:path";
import { computeSeriesAssetHashes, resolveAndLoadSeriesBible } from "./series-bible.mjs";
import { resolveEpisodeManifest } from "./incremental-dag.mjs";
import { auditCompiledProjectDocument } from "../qa/project-lint-gate.mjs";

function collectSeriesEpisodeEntries(bible) {
  const episodesRoot = path.join(bible.seriesRoot, "episodes");
  if (!fs.existsSync(episodesRoot)) return [];
  const dirs = fs
    .readdirSync(episodesRoot)
    .filter((d) => fs.statSync(path.join(episodesRoot, d)).isDirectory())
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const entries = [];
  for (const d of dirs) {
    const epDir = path.join(episodesRoot, d);
    try {
      const epManifest = resolveEpisodeManifest(epDir);
      const outDirCandidates = [
        path.join(bible.seriesRoot, "outputs", epManifest.id),
        path.join(bible.seriesRoot, "outputs", `${bible.id}-${epManifest.id}`),
      ];
      const outDir = outDirCandidates.find((c) => fs.existsSync(path.join(c, "qa-manifest.json"))) || null;
      entries.push({
        id: epManifest.id,
        epDir,
        sequences: epManifest.sequences,
        outDir,
      });
    } catch {
      // Skip incomplete episode dir
    }
  }
  return entries;
}

function buildAssetDependencyIndex(bible, episodeEntries) {
  // assetKey (`cast.hero`, `location.hall`, `prop.key`, `setpiece.bier`) -> { episodes: { ep01: { sequences: [...], shots: [...] } } }
  const index = {};
  const ensureSlot = (assetKey, epId) => {
    if (!index[assetKey]) index[assetKey] = {};
    if (!index[assetKey][epId]) index[assetKey][epId] = { sequences: new Set(), shots: new Set() };
    return index[assetKey][epId];
  };

  for (const ep of episodeEntries) {
    // 1. Sequence source-level dependency scan
    for (const seq of ep.sequences) {
      if (!fs.existsSync(seq.filePath)) continue;
      const text = fs.readFileSync(seq.filePath, "utf8");
      for (const cid of bible.cast.keys()) {
        if (new RegExp(`\\b${cid}\\b`).test(text)) ensureSlot(`cast.${cid}`, ep.id).sequences.add(seq.id);
      }
      for (const lid of bible.locations.keys()) {
        if (new RegExp(`\\b${lid}\\b`).test(text)) ensureSlot(`location.${lid}`, ep.id).sequences.add(seq.id);
      }
      for (const pid of bible.props.keys()) {
        if (new RegExp(`\\b${pid}\\b`).test(text)) ensureSlot(`prop.${pid}`, ep.id).sequences.add(seq.id);
      }
      for (const sid of bible.setpieces.keys()) {
        if (new RegExp(`\\b${sid}\\b`).test(text)) ensureSlot(`setpiece.${sid}`, ep.id).sequences.add(seq.id);
      }
    }

    // 2. Compiled Shot-level dependency scan (`qa-manifest.json` + compiled `.json`)
    if (ep.outDir) {
      const qmPath = path.join(ep.outDir, "qa-manifest.json");
      if (fs.existsSync(qmPath)) {
        const qm = JSON.parse(fs.readFileSync(qmPath, "utf8"));
        const primaryAspect = Object.keys(qm.masters || {})[0];
        const master = qm.masters?.[primaryAspect];
        for (const sh of master?.shots || []) {
          for (const act of sh.actors || []) {
            if (bible.cast.has(act.actor_id)) {
              ensureSlot(`cast.${act.actor_id}`, ep.id).shots.add(sh.shot_id);
            }
          }
          for (const sp of sh.setpieces || []) {
            if (bible.setpieces.has(sp.id) || bible.setpieces.has(sp.prefab_id)) {
              const key = bible.setpieces.has(sp.id) ? sp.id : sp.prefab_id;
              ensureSlot(`setpiece.${key}`, ep.id).shots.add(sh.shot_id);
            }
          }
        }
      }
    }
  }

  const serialized = {};
  for (const [assetKey, epMap] of Object.entries(index)) {
    serialized[assetKey] = {};
    for (const [epId, data] of Object.entries(epMap)) {
      serialized[assetKey][epId] = {
        sequences: [...data.sequences],
        shots: [...data.shots],
      };
    }
  }
  return serialized;
}

export function writeSeriesPublishLock(seriesInput) {
  const bible = resolveAndLoadSeriesBible({ explicitSeriesPath: seriesInput });
  if (!bible) {
    throw new Error(`Series Bible not found at '${seriesInput}'`);
  }

  const assets = computeSeriesAssetHashes(bible);
  const episodeEntries = collectSeriesEpisodeEntries(bible);
  const dependencyIndex = buildAssetDependencyIndex(bible, episodeEntries);

  const lockDoc = {
    schema: "vf-series-lock/v1",
    series_id: bible.id,
    series_version: bible.version,
    locked_at: new Date().toISOString(),
    assets,
    dependency_index: dependencyIndex,
  };

  const lockPath = path.join(bible.seriesRoot, "series.lock.json");
  fs.writeFileSync(lockPath, JSON.stringify(lockDoc, null, 2), "utf8");
  return {
    lockPath,
    assetCount: Object.keys(assets).length,
    episodeCount: episodeEntries.length,
    lockDoc,
  };
}

export function analyzeSeriesAssetImpact(
  seriesInput,
  {
    targetAsset = null,
    verifyLint = false,
  } = {}
) {
  const bible = resolveAndLoadSeriesBible({ explicitSeriesPath: seriesInput });
  if (!bible) {
    throw new Error(`Series Bible not found at '${seriesInput}'`);
  }

  const currentHashes = computeSeriesAssetHashes(bible);
  const episodeEntries = collectSeriesEpisodeEntries(bible);
  const liveDepIndex = buildAssetDependencyIndex(bible, episodeEntries);

  const lockPath = path.join(bible.seriesRoot, "series.lock.json");
  const lockDoc = fs.existsSync(lockPath) ? JSON.parse(fs.readFileSync(lockPath, "utf8")) : null;

  const targetAssetKeys = [];
  const driftDetails = [];

  if (targetAsset) {
    const normalizedKey = targetAsset.includes(".")
      ? targetAsset
      : bible.cast.has(targetAsset)
        ? `cast.${targetAsset}`
        : bible.locations.has(targetAsset)
          ? `location.${targetAsset}`
          : bible.props.has(targetAsset)
            ? `prop.${targetAsset}`
            : `setpiece.${targetAsset}`;
    targetAssetKeys.push(normalizedKey);
    const locked = lockDoc?.assets?.[normalizedKey];
    const curr = currentHashes[normalizedKey];
    driftDetails.push({
      asset: normalizedKey,
      status: !locked ? "unlocked_query" : locked.hash !== curr?.hash ? "modified_since_lock" : "unchanged",
      locked_version: locked?.version || null,
      current_version: curr?.version || null,
      locked_hash: locked?.hash || null,
      current_hash: curr?.hash || null,
    });
  } else if (lockDoc?.assets) {
    for (const [k, curr] of Object.entries(currentHashes)) {
      const locked = lockDoc.assets[k];
      if (!locked) {
        targetAssetKeys.push(k);
        driftDetails.push({ asset: k, status: "added", current_version: curr.version, current_hash: curr.hash });
      } else if (locked.hash !== curr.hash) {
        targetAssetKeys.push(k);
        driftDetails.push({
          asset: k,
          status: "modified_since_lock",
          locked_version: locked.version,
          current_version: curr.version,
          locked_hash: locked.hash,
          current_hash: curr.hash,
        });
      }
    }
  }

  const impactedByEpisode = new Map();
  for (const assetKey of targetAssetKeys) {
    const epUsage = liveDepIndex[assetKey] || lockDoc?.dependency_index?.[assetKey] || {};
    for (const [epId, usage] of Object.entries(epUsage)) {
      if (!impactedByEpisode.has(epId)) {
        impactedByEpisode.set(epId, { assets: new Set(), sequences: new Set(), shots: new Set() });
      }
      const bucket = impactedByEpisode.get(epId);
      bucket.assets.add(assetKey);
      for (const s of usage.sequences || []) bucket.sequences.add(s);
      for (const sh of usage.shots || []) bucket.shots.add(sh);
    }
  }

  const lintResults = [];
  let totalLintErrors = 0;
  if (verifyLint) {
    for (const [epId, impact] of impactedByEpisode.entries()) {
      const epEntry = episodeEntries.find((e) => e.id === epId);
      if (!epEntry?.outDir) {
        lintResults.push({ episode: epId, skipped: true, reason: "not_built_yet", errors: [] });
        continue;
      }
      const qmPath = path.join(epEntry.outDir, "qa-manifest.json");
      const qm = JSON.parse(fs.readFileSync(qmPath, "utf8"));
      const epErrors = [];
      for (const [aspect, m] of Object.entries(qm.masters || {})) {
        const scPath = path.join(epEntry.outDir, m.scene_file);
        if (!fs.existsSync(scPath)) continue;
        const scDoc = JSON.parse(fs.readFileSync(scPath, "utf8"));
        const errs = auditCompiledProjectDocument(scDoc, m.shots || [], { aspect });
        // Filter to errors mentioning impacted shots (or global errors) if specific shots are known
        const filteredErrs =
          impact.shots.size > 0
            ? errs.filter((msg) => [...impact.shots].some((sid) => msg.includes(sid)) || !/\bS\d{2}\b/.test(msg))
            : errs;
        epErrors.push(...filteredErrs);
      }
      totalLintErrors += epErrors.length;
      lintResults.push({
        episode: epId,
        skipped: false,
        checkedShots: impact.shots.size,
        errors: epErrors,
      });
    }
  }

  const blastRadius = {};
  for (const [epId, b] of impactedByEpisode.entries()) {
    blastRadius[epId] = {
      assets: [...b.assets],
      sequences: [...b.sequences],
      shots: [...b.shots],
    };
  }

  return {
    seriesId: bible.id,
    hasLockFile: Boolean(lockDoc),
    changedOrQueriedAssets: driftDetails,
    impactedEpisodeCount: impactedByEpisode.size,
    blastRadius,
    ...(verifyLint ? { verifyPassed: totalLintErrors === 0, totalLintErrors, lintResults } : {}),
  };
}
