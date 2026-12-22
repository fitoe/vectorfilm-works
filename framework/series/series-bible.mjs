/**
 * VF-Framework v6 — Pillar 1: OpenUSD-Style Layered Series Bible & Variant Set Composition
 * (`framework/series/series-bible.mjs`)
 *
 * Industrial Multi-Episode / Feature-Film Asset Governance:
 *  1. `series.bible.yaml` / `series.bible.json` (`vf-series-bible/v1`):
 *     - Single source of truth for shared `cast`, `locations`, `props`, `setpieces`, `style`,
 *       `narrator_voice`, `leitmotif`, and semantic `version` tags across an entire series or multi-sequence film.
 *  2. Character & Environment Variant Sets (Pixar USD `VariantSets` model):
 *     - Cast variants (`costume` / `form` / `condition`, e.g. `royal`, `battle`, `rags`, `disguise`)
 *       compile directly into distinct `forms` + per-variant 3D appearance/kitbash recipes & optional voice overrides.
 *     - Location variants (`time=dawn|day|dusk|night`, `weather=clear|snow|rain|storm`, or named variants)
 *       materialize derived stage definitions preserving 3D architecture (`biome`, `layout`, `hasPedestal`).
 *  3. Auto-Discovery & SubLayer Override:
 *     - Any `.vfs` or `.story.json` declaring `series: ...` (or residing inside a folder hierarchy with
 *       `series.bible.yaml` / `series.bible.json`) inherits all shared series assets automatically,
 *       while episode-local declarations cleanly override or extend with guest characters/locations.
 *  4. Deterministic SHA-256 Asset Content Fingerprints (`computeSeriesAssetHashes`) for DAG caching & Publish-Lock.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import YAML from "yaml";

function sha256Short(obj) {
  const canonical = typeof obj === "string" ? obj : JSON.stringify(obj);
  return crypto.createHash("sha256").update(canonical).digest("hex").slice(0, 16);
}

function parseKeyValInline(str) {
  const out = {};
  for (const tok of String(str || "").split(/[,;]+/).map((s) => s.trim()).filter(Boolean)) {
    const eq = tok.indexOf("=");
    if (eq > 0) {
      const k = tok.slice(0, eq).trim();
      const v = tok.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      out[k] = v === "true" ? true : v === "false" ? false : v;
    } else {
      out[tok] = true;
    }
  }
  return out;
}

function extractBaseAndParens(raw) {
  const s = String(raw || "").trim();
  const parenOnly = s.match(/^\(([^)]*)\)$/);
  if (parenOnly) return { base: "", opts: parseKeyValInline(parenOnly[1]) };
  const m = s.match(/^([^(]+?)\s*\(([^)]*)\)\s*$/);
  if (!m) return { base: s.replace(/^["']|["']$/g, ""), opts: {} };
  return {
    base: m[1].trim().replace(/^["']|["']$/g, ""),
    opts: parseKeyValInline(m[2]),
  };
}

function parsePipeCastShorthand(id, rhs) {
  const parts = String(rhs || "").split("|").map((p) => p.trim()).filter(Boolean);
  const seg0 = extractBaseAndParens(parts[0] || id);
  const seg1 = parts[1] ? extractBaseAndParens(parts[1]) : null;
  const seg2 = parts[2] ? extractBaseAndParens(parts[2]) : null;
  const opts = { ...seg0.opts, ...(seg1?.opts || {}), ...(seg2?.opts || {}) };

  let prefab = seg1?.base || id;
  let voice = seg2?.base || opts.voice || null;
  if (!seg2 && seg1 && /^(narrator_|female_|male_|child_|solar_)/.test(seg1.base)) {
    voice = seg1.base;
    prefab = id;
  }

  const entry = {
    id: id.trim(),
    name: seg0.base || id.trim(),
    prefab,
    version: String(opts.version || "1.0.0"),
    variants: {},
  };
  if (voice) entry.voice = voice;
  if (opts.scale && !Number.isNaN(Number(opts.scale))) entry.scale = Number(opts.scale);

  const kbKeys = ["palette", "archetype", "headgear", "outfit", "locomotion", "physique", "hair", "facial", "cloak", "creature"];
  const kb = {};
  for (const k of kbKeys) {
    if (opts[k] !== undefined) kb[k] = opts[k];
  }
  if (Object.keys(kb).length > 0) entry.kitbash = kb;
  if (opts.disguise) {
    entry.variants.disguise = { prefab: String(opts.disguise) };
  }
  return entry;
}

function parsePipeLocationShorthand(id, rhs) {
  const parts = String(rhs || "").split("|").map((p) => p.trim()).filter(Boolean);
  const seg0 = extractBaseAndParens(parts[0] || id);
  const extra = parts[1] ? parseKeyValInline(parts[1]) : {};
  const opts = { ...seg0.opts, ...extra };
  const entry = {
    id: id.trim(),
    prefab: seg0.base || id.trim(),
    version: String(opts.version || "1.0.0"),
    variants: {},
  };
  const kb = {};
  for (const k of ["biome", "layout", "weather", "hasPedestal", "indoor"]) {
    if (opts[k] !== undefined) kb[k] = opts[k];
  }
  if (Object.keys(kb).length > 0) entry.kitbash = kb;
  return entry;
}

/**
 * Standards-compliant YAML 1.2 / JSON parser (`yaml` package) tailored for `series.bible.yaml` & `episode.yaml`.
 * Supports full YAML syntax (nested objects, lists, multiline, quotes) as well as `.vfs` pipe shorthands & `variants:`.
 */
export function parseSeriesYamlOrJson(rawText, sourcePath = "") {
  const trimmed = String(rawText || "").replace(/^\uFEFF/, "").trim();
  if (!trimmed) return {};
  if (trimmed.startsWith("{") || /\.json$/i.test(sourcePath)) {
    return JSON.parse(trimmed);
  }

  // Pre-normalize hybrid `.vfs` shorthand lines (`key: Name | prefab | voice` followed by indented `variants:`)
  // into strict YAML 1.2 (`key:\n  __inline__: "Name | prefab | voice"\n  variants:`) before `YAML.parse`.
  const rawLines = trimmed.split(/\r?\n/);
  const normLines = [];
  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    if (/^\s*-\s/.test(line)) {
      normLines.push(line);
      continue;
    }
    const m = line.match(/^(\s+)([^:#\s][^:]*):\s+(.+)$/);
    if (m) {
      const curIndent = m[1].length;
      let nextNonEmpty = "";
      for (let j = i + 1; j < rawLines.length; j++) {
        const t = rawLines[j].trim();
        if (t && !t.startsWith("#")) {
          nextNonEmpty = rawLines[j];
          break;
        }
      }
      const nextIndent = nextNonEmpty ? nextNonEmpty.match(/^\s*/)[0].length : 0;
      if (nextIndent > curIndent) {
        const valEsc = m[3].trim().replace(/\\/g, "\\\\").replace(/"/g, '\\"');
        normLines.push(`${m[1]}${m[2]}:`);
        normLines.push(`${" ".repeat(nextIndent)}__inline__: "${valEsc}"`);
        continue;
      }
    }
    normLines.push(line);
  }

  const parsed = YAML.parse(normLines.join("\n"));
  if (!parsed || typeof parsed !== "object") return {};

  const doc = {
    cast: {},
    locations: {},
    props: {},
    setpieces: {},
    episodes: [],
    sequences: [],
  };

  const KB_KEYS = new Set([
    "palette", "archetype", "headgear", "outfit", "physique", "hair",
    "facial", "locomotion", "biome", "layout", "weather", "hasPedestal", "indoor",
  ]);

  const normalizeEntry = (section, id, rawVal) => {
    if (typeof rawVal === "string") {
      if (section === "cast") return parsePipeCastShorthand(id, rawVal);
      if (section === "locations") return parsePipeLocationShorthand(id, rawVal);
      const parsedVal = extractBaseAndParens(rawVal);
      return { id, prefab: parsedVal.base || id, ...parsedVal.opts };
    }
    if (!rawVal || typeof rawVal !== "object") {
      return { id, variants: {} };
    }
    const baseEntry = typeof rawVal.__inline__ === "string"
      ? normalizeEntry(section, id, rawVal.__inline__)
      : { id, variants: {} };
    const out = { ...baseEntry, variants: { ...(baseEntry.variants || {}) } };
    for (const [k, v] of Object.entries(rawVal)) {
      if (k === "__inline__") continue;
      if (k === "variants" && v && typeof v === "object") {
        for (const [vk, vv] of Object.entries(v)) {
          if (typeof vv === "string") {
            const pv = extractBaseAndParens(vv);
            out.variants[vk] = { ...(pv.base ? { prefab: pv.base } : {}), ...pv.opts };
          } else if (vv && typeof vv === "object") {
            out.variants[vk] = { ...vv };
          }
        }
      } else if (KB_KEYS.has(k)) {
        out.kitbash = out.kitbash || {};
        out.kitbash[k] = v;
      } else if (k === "scale") {
        out.scale = Number(v);
      } else {
        out[k] = v;
      }
    }
    return out;
  };

  for (const [key, val] of Object.entries(parsed)) {
    if (["cast", "characters", "actors"].includes(key) && val && typeof val === "object") {
      for (const [id, entryVal] of Object.entries(val)) {
        doc.cast[id] = normalizeEntry("cast", id, entryVal);
      }
    } else if (["locations", "stages"].includes(key) && val && typeof val === "object") {
      for (const [id, entryVal] of Object.entries(val)) {
        doc.locations[id] = normalizeEntry("locations", id, entryVal);
      }
    } else if ((key === "props" || key === "setpieces") && val && typeof val === "object") {
      for (const [id, entryVal] of Object.entries(val)) {
        doc[key][id] = normalizeEntry(key, id, entryVal);
      }
    } else if ((key === "episodes" || key === "sequences") && Array.isArray(val)) {
      doc[key] = val.map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const keys = Object.keys(item);
          if (keys.length === 1 && !["id", "file", "path", "title"].includes(keys[0])) {
            return { id: keys[0], title: String(item[keys[0]]) };
          }
          return { ...item };
        }
        return item;
      });
    } else {
      doc[key] = val;
    }
  }
  return doc;
}

/**
 * Normalizes a parsed Series Bible into canonical `vf-series-bible/v1` structure with deterministic asset hashes.
 */
export function normalizeSeriesBible(rawDoc, biblePath = "") {
  const baseDir = biblePath ? path.dirname(path.resolve(biblePath)) : process.cwd();
  const id = String(rawDoc.id || rawDoc.series_id || path.basename(baseDir) || "series").trim();
  const title = String(rawDoc.title || id).trim();
  const style = String(rawDoc.style || "storybook").trim();
  const version = String(rawDoc.version || "1.0.0").trim();

  const castMap = new Map();
  const rawCast = Array.isArray(rawDoc.cast)
    ? rawDoc.cast
    : Object.entries(rawDoc.cast || {}).map(([k, v]) =>
        typeof v === "string" ? parsePipeCastShorthand(k, v) : { id: k, ...v }
      );
  for (const c of rawCast) {
    if (!c?.id) continue;
    const entry = {
      id: c.id,
      name: c.name || c.id,
      prefab: c.prefab || c.id,
      ...(c.voice ? { voice: c.voice } : {}),
      ...(c.disguise_voice ? { disguise_voice: c.disguise_voice } : {}),
      ...(c.scale ? { scale: Number(c.scale) } : {}),
      ...(c.kitbash ? { kitbash: { ...c.kitbash } } : {}),
      version: String(c.version || version),
      variants: { ...(c.variants || {}) },
    };
    if (c.forms && typeof c.forms === "object") {
      for (const [fk, fv] of Object.entries(c.forms)) {
        if (fk !== "default" && !entry.variants[fk]) {
          entry.variants[fk] = typeof fv === "string" ? { prefab: fv } : fv;
        }
      }
    }
    entry.hash = sha256Short({
      id: entry.id,
      prefab: entry.prefab,
      voice: entry.voice,
      scale: entry.scale,
      kitbash: entry.kitbash,
      variants: entry.variants,
      version: entry.version,
    });
    castMap.set(entry.id, entry);
  }

  const locationMap = new Map();
  const rawLocs = Array.isArray(rawDoc.locations)
    ? rawDoc.locations
    : Object.entries(rawDoc.locations || {}).map(([k, v]) =>
        typeof v === "string" ? parsePipeLocationShorthand(k, v) : { id: k, ...v }
      );
  for (const l of rawLocs) {
    if (!l?.id) continue;
    const entry = {
      id: l.id,
      prefab: l.prefab || l.id,
      ...(l.kitbash ? { kitbash: { ...l.kitbash } } : {}),
      version: String(l.version || version),
      variants: { ...(l.variants || {}) },
    };
    entry.hash = sha256Short({
      id: entry.id,
      prefab: entry.prefab,
      kitbash: entry.kitbash,
      variants: entry.variants,
      version: entry.version,
    });
    locationMap.set(entry.id, entry);
  }

  const propMap = new Map();
  const rawProps = Array.isArray(rawDoc.props)
    ? rawDoc.props
    : Object.entries(rawDoc.props || {}).map(([k, v]) =>
        typeof v === "string" ? { id: k, prefab: v } : { id: k, ...v }
      );
  for (const p of rawProps) {
    if (!p?.id) continue;
    const entry = { id: p.id, prefab: p.prefab || p.id, version: String(p.version || version) };
    entry.hash = sha256Short(entry);
    propMap.set(entry.id, entry);
  }

  const setpieceMap = new Map();
  const rawSetpieces = Array.isArray(rawDoc.setpieces)
    ? rawDoc.setpieces
    : Object.entries(rawDoc.setpieces || {}).map(([k, v]) =>
        typeof v === "string" ? { id: k, prefab: v } : { id: k, ...v }
      );
  for (const sp of rawSetpieces) {
    if (!sp?.id) continue;
    const entry = { id: sp.id, prefab: sp.prefab || sp.id, version: String(sp.version || version) };
    entry.hash = sha256Short(entry);
    setpieceMap.set(entry.id, entry);
  }

  return {
    schema: "vf-series-bible/v1",
    id,
    title,
    style,
    version,
    narrator_voice: rawDoc.narrator_voice || null,
    leitmotif_seed: rawDoc.leitmotif_seed || id,
    summary: rawDoc.summary || "",
    biblePath: biblePath ? path.resolve(biblePath) : null,
    seriesRoot: baseDir,
    cast: castMap,
    locations: locationMap,
    props: propMap,
    setpieces: setpieceMap,
    episodes: Array.isArray(rawDoc.episodes) ? rawDoc.episodes : [],
  };
}

/**
 * Resolves and loads `series.bible.yaml` / `series.bible.json` from explicit path or ancestor directory auto-discovery.
 */
export function resolveAndLoadSeriesBible({ explicitSeriesPath = null, storyFilePath = "" } = {}) {
  const candidates = [];
  if (explicitSeriesPath) {
    const base = storyFilePath ? path.dirname(path.resolve(storyFilePath)) : process.cwd();
    const resolved = path.resolve(base, explicitSeriesPath);
    if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
      candidates.push(path.join(resolved, "series.bible.yaml"));
      candidates.push(path.join(resolved, "series.bible.json"));
    } else {
      candidates.push(resolved);
    }
  } else if (storyFilePath) {
    let dir = path.dirname(path.resolve(storyFilePath));
    for (let depth = 0; depth < 4; depth++) {
      candidates.push(path.join(dir, "series.bible.yaml"));
      candidates.push(path.join(dir, "series.bible.yml"));
      candidates.push(path.join(dir, "series.bible.json"));
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }

  for (const cand of candidates) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
      const raw = fs.readFileSync(cand, "utf8");
      return normalizeSeriesBible(parseSeriesYamlOrJson(raw, cand), cand);
    }
  }
  return null;
}

/**
 * Computes a flat map of asset content hashes (`cast.<id>`, `location.<id>`, `prop.<id>`, `setpiece.<id>`)
 * for incremental DAG invalidation and `series.lock.json` downstream impact checks.
 */
export function computeSeriesAssetHashes(bible) {
  if (!bible) return {};
  const hashes = {};
  for (const [id, c] of bible.cast.entries()) hashes[`cast.${id}`] = { version: c.version, hash: c.hash };
  for (const [id, l] of bible.locations.entries()) hashes[`location.${id}`] = { version: l.version, hash: l.hash };
  for (const [id, p] of bible.props.entries()) hashes[`prop.${id}`] = { version: p.version, hash: p.hash };
  for (const [id, s] of bible.setpieces.entries()) hashes[`setpiece.${id}`] = { version: s.version, hash: s.hash };
  return hashes;
}

/**
 * Applies OpenUSD-style SubLayer inheritance & Variant Set expansion onto a raw story object BEFORE normalization!
 *  - Inherits series `style`, `narrator_voice`, shared `cast`, and shared `locations`.
 *  - Expands character `variants` into `forms` + `_variantRecipes` so `variant=battle` / `costume=rags` works anywhere.
 *  - Expands inline scene location variants such as `royal_court(time=night, weather=storm)` or `royal_court@night_storm`
 *    into derived location entries inheriting the base 3D stage architecture!
 */
export function composeStoryWithSeriesBible(rawStory, bible) {
  if (!bible || !rawStory || typeof rawStory !== "object") return rawStory;

  const composed = { ...rawStory };
  composed.series_id = bible.id;
  composed.series_title = bible.title;
  composed.series_version = bible.version;
  if (!composed.style && bible.style) composed.style = bible.style;
  if (!composed.narrator_voice && bible.narrator_voice) composed.narrator_voice = bible.narrator_voice;

  // 1. Merge Cast (Bible base layer + Episode local override layer)
  const localCastList = Array.isArray(composed.cast) ? composed.cast : [];
  const localCastById = new Map(localCastList.filter((c) => c?.id).map((c) => [c.id, c]));
  const mergedCast = [];

  const buildCastWithVariants = (bibleCast, localOverride = null) => {
    const isPlaceholderLocal =
      localOverride &&
      (!localOverride.prefab || localOverride.prefab === localOverride.id || localOverride.prefab.startsWith("@series")) &&
      !localOverride.kitbash &&
      !localOverride.voice;

    const merged = {
      id: bibleCast.id,
      name: (!isPlaceholderLocal && localOverride?.name && localOverride.name !== localOverride.id)
        ? localOverride.name
        : bibleCast.name,
      prefab: (!isPlaceholderLocal && localOverride?.prefab && !localOverride.prefab.startsWith("@series"))
        ? localOverride.prefab
        : bibleCast.prefab,
      ...(bibleCast.voice ? { voice: bibleCast.voice } : {}),
      ...(localOverride?.voice ? { voice: localOverride.voice } : {}),
      ...(bibleCast.disguise_voice ? { disguise_voice: bibleCast.disguise_voice } : {}),
      ...(localOverride?.disguise_voice ? { disguise_voice: localOverride.disguise_voice } : {}),
      ...(bibleCast.scale ? { scale: bibleCast.scale } : {}),
      ...(localOverride?.scale ? { scale: localOverride.scale } : {}),
      ...(bibleCast.kitbash || localOverride?.kitbash
        ? { kitbash: { ...(bibleCast.kitbash || {}), ...(localOverride?.kitbash || {}) } }
        : {}),
      forms: { default: bibleCast.prefab, ...(localOverride?.forms || {}) },
      variant_recipes: {},
      asset_hash: bibleCast.hash,
      asset_version: bibleCast.version,
    };

    const allVariants = { ...(bibleCast.variants || {}), ...(localOverride?.variants || {}) };
    for (const [vName, vSpecRaw] of Object.entries(allVariants)) {
      const vSpec = typeof vSpecRaw === "string" ? { prefab: vSpecRaw } : (vSpecRaw || {});
      const vPrefab = vSpec.prefab || `${bibleCast.prefab}_${vName}`;
      merged.forms[vName] = vPrefab;
      const vKb = { ...(merged.kitbash || {}) };
      for (const k of ["palette", "archetype", "headgear", "outfit", "physique", "hair", "facial", "cloak", "creature"]) {
        if (vSpec[k] !== undefined) vKb[k] = vSpec[k];
      }
      if (Object.keys(vKb).length > 0) {
        merged.variant_recipes[vName] = { id: vPrefab, ...vKb };
      }
      if (vSpec.voice && vName === "disguise" && !merged.disguise_voice) {
        merged.disguise_voice = vSpec.voice;
      }
    }

    // Apply default episode-level variant if requested (`hero: @series(variant=battle)`)
    const defaultVar = localOverride?.default_variant || localOverride?.variant;
    if (defaultVar && merged.forms[defaultVar]) {
      merged.active_default_variant = defaultVar;
    }

    return merged;
  };

  for (const [cid, bCast] of bible.cast.entries()) {
    const localOv = localCastById.get(cid) || null;
    mergedCast.push(buildCastWithVariants(bCast, localOv));
    localCastById.delete(cid);
  }
  for (const guest of localCastById.values()) {
    mergedCast.push(guest);
  }
  composed.cast = mergedCast;

  // 2. Merge Locations & Expand Scene Environment Variants (`# sc1 [royal_court(time=night, weather=storm)]` or `royal_court@night`)
  const localLocList = Array.isArray(composed.locations) ? composed.locations : [];
  const locById = new Map();
  for (const [lid, bLoc] of bible.locations.entries()) {
    locById.set(lid, {
      id: lid,
      prefab: bLoc.prefab,
      ...(bLoc.kitbash ? { kitbash: { ...bLoc.kitbash } } : {}),
      variants: { ...(bLoc.variants || {}) },
      asset_hash: bLoc.hash,
      asset_version: bLoc.version,
    });
  }
  for (const lLoc of localLocList) {
    if (!lLoc?.id) continue;
    if (locById.has(lLoc.id)) {
      const base = locById.get(lLoc.id);
      const keepPrefab = !lLoc.prefab || lLoc.prefab === lLoc.id || lLoc.prefab.startsWith("@series");
      locById.set(lLoc.id, {
        ...base,
        ...lLoc,
        prefab: keepPrefab ? base.prefab : lLoc.prefab,
        ...(base.kitbash || lLoc.kitbash ? { kitbash: { ...(base.kitbash || {}), ...(lLoc.kitbash || {}) } } : {}),
      });
    } else {
      locById.set(lLoc.id, lLoc);
    }
  }

  // Rewrite scenes referencing location variant expressions (`stage_id(time=night, weather=snow)` or `stage_id@night`)
  const expandedScenes = [];
  for (const sc of composed.scenes || []) {
    const newSc = { ...sc };
    const rawLocRef = String(sc.location || "").trim();
    let baseLocId = rawLocRef;
    let varName = sc.location_variant || null;
    let inlineOpts = {};

    const parenM = rawLocRef.match(/^([^(]+?)\s*\(([^)]*)\)\s*$/);
    if (parenM) {
      baseLocId = parenM[1].trim();
      inlineOpts = parseKeyValInline(parenM[2]);
    }
    if (baseLocId.includes("@")) {
      const [bId, vTag] = baseLocId.split("@").map((s) => s.trim());
      baseLocId = bId;
      varName = vTag || varName;
    }
    if (inlineOpts.variant) varName = String(inlineOpts.variant);

    const baseLoc = locById.get(baseLocId);
    const namedVarSpec = (varName && baseLoc?.variants?.[varName]) || {};
    const mergedEnv = { ...namedVarSpec, ...inlineOpts };

    if (mergedEnv.time || mergedEnv.time_of_day) {
      newSc.time_of_day = String(mergedEnv.time || mergedEnv.time_of_day);
    }
    if (mergedEnv.mood && !newSc.mood) {
      newSc.mood = String(mergedEnv.mood);
    }

    const hasStageMod = Boolean(varName || mergedEnv.weather || mergedEnv.biome || mergedEnv.prefab);
    if (baseLoc && hasStageMod) {
      const suffix = varName || [mergedEnv.time, mergedEnv.weather].filter(Boolean).join("_") || "var";
      const derivedId = `${baseLocId}__${suffix}`.replace(/[^a-zA-Z0-9_-]/g, "_");
      if (!locById.has(derivedId)) {
        locById.set(derivedId, {
          id: derivedId,
          prefab: mergedEnv.prefab || baseLoc.prefab,
          kitbash: {
            ...(baseLoc.kitbash || {}),
            ...(mergedEnv.biome ? { biome: mergedEnv.biome } : {}),
            ...(mergedEnv.weather ? { weather: mergedEnv.weather } : {}),
          },
          asset_hash: sha256Short({ base: baseLoc.asset_hash, suffix, mergedEnv }),
          asset_version: baseLoc.asset_version || "1.0.0",
        });
      }
      newSc.location = derivedId;
      newSc.canonical_location = baseLocId;
    } else {
      newSc.location = baseLocId;
      newSc.canonical_location = baseLocId;
    }

    // Map `variant` / `costume` on beat actors to `form` + default episode variant fallback
    newSc.beats = (sc.beats || []).map((b) => {
      if (!Array.isArray(b.actors)) return b;
      return {
        ...b,
        actors: b.actors.map((a) => {
          const ao = typeof a === "string" ? { id: a } : { ...a };
          const cDef = mergedCast.find((x) => x.id === ao.id);
          const reqVar = ao.variant || ao.costume || (!ao.form && cDef?.active_default_variant ? cDef.active_default_variant : null);
          if (reqVar) {
            ao.form = reqVar;
          }
          return ao;
        }),
      };
    });

    expandedScenes.push(newSc);
  }

  composed.locations = [...locById.values()];
  composed.scenes = expandedScenes;
  return composed;
}
