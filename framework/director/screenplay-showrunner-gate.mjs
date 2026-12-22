/**
 * VF-Framework v7 — 4-Tier Studio Writers' Room Assembler & Showrunner Screenplay Hard Gate
 * (`framework/director/screenplay-showrunner-gate.mjs`)
 *
 * Enforces Pixar / Hollywood Feature Animation & Anime Ekonte screenplay standards BEFORE TTS or GPU rendering:
 *  1. 4-Tier Scene Granularity (`Act -> Sequence -> French Micro-Scene -> Dramatic Beat`):
 *     Blocks coarse 8-9 scene summary scripts; enforces `>= minScenes` (default 24) and `>= minLocations` (default 16).
 *  2. Anti-Audiobook Narration Ratio Cap (`Show, Don't Tell`):
 *     Enforces `narrationBeats / totalBeats <= maxNarrationRatio` (default `<= 0.28`, so `>= 72%` is live dialogue,
 *     silent physical acting beats, and symbolic inserts!).
 *  3. Anti-Plot-Compression / Bundled-Exposition Detector:
 *     Rejects single beats that bundle multi-scene plot jumps ("先...又...幸而", "不久...却...一年后", or > 68 chars).
 *  4. Environmental Freshness & Set-Dressing Coverage:
 *     Verifies every location has a distinct declarative pure-vector `set_dressing` recipe and forbids staying
 *     trapped in one static room for > 3 consecutive micro-scenes.
 *
 * 100% Content-Agnostic: zero character names or story names exist anywhere in this module.
 */
import fs from "node:fs";
import path from "node:path";
import { parseVfsToStoryGraph } from "../contracts/vfs-parser.mjs";
import { auditSetDressingOntology } from "../qa/vector-scene-inspector.mjs";
import { auditScriptAgainstCanonLedger } from "./canon-fidelity-gate.mjs";

const BUNDLED_EXPOSITION_PATTERNS = [
  { re: /不久[^。！？\n]{2,30}一年后/, label: "multi-year time jump bundled into single narrator sentence" },
  { re: /先用?[^。！？\n]{2,26}又[^。！？\n]{2,26}(?:幸而|两次|两度)/, label: "multiple distinct plot attempts bundled into single beat" },
  { re: /翻越[^。！？\n]{2,20}(?:随后|接着|紧接着)[^。！？\n]{2,20}推门/, label: "journey + destination arrival compressed into one sentence" },
];

/**
 * Audits a parsed `vf-story-graph/v1` + optional `setDressingMap` against studio feature screenplay standards.
 */
export function auditFeatureScreenplayQuality(
  story,
  {
    setDressingMap = null,
    canonLedger = null,
    minScenes = 24,
    minLocations = 16,
    maxNarrationRatio = 0.28,
    maxBeatTextLength = 68,
    maxConsecutiveSameLocation = 3,
  } = {}
) {
  const errors = [];
  const warnings = [];
  const scenes = story?.scenes || [];

  if (scenes.length < minScenes) {
    errors.push(
      `[Showrunner/TooFewScenes] Screenplay only has ${scenes.length} scenes (< ${minScenes} required micro-scenes; expand compressed plot jumps into French scenes!).`
    );
  }

  const usedLocations = new Set();
  let runLoc = null;
  let runLen = 0;
  let totalBeats = 0;
  let narrationBeats = 0;
  let dialogueBeats = 0;
  let silentActionBeats = 0;
  let insertBeats = 0;
  let explicitShotDirectives = 0;

  for (const sc of scenes) {
    usedLocations.add(sc.location);
    if (sc.location === runLoc) {
      runLen++;
      if (runLen > maxConsecutiveSameLocation) {
        errors.push(
          `[Showrunner/StagnantLocation] Location '${sc.location}' repeats for ${runLen} consecutive scenes at '${sc.id}' (> ${maxConsecutiveSameLocation}); split into distinct sub-locations!`
        );
      }
    } else {
      runLoc = sc.location;
      runLen = 1;
    }

    if (setDressingMap && !setDressingMap.has(sc.location)) {
      errors.push(
        `[Showrunner/MissingSetDressing] Scene '${sc.id}' references location '${sc.location}', which has no declarative set_dressing recipe!`
      );
    }

    const beats = sc.beats || [];
    if (beats.length < 2) {
      errors.push(`[Showrunner/UnderdevelopedScene] Scene '${sc.id}' only has ${beats.length} beat (< 2 dramatic beats).`);
    } else if (beats.length > 9) {
      warnings.push(`[Showrunner/LongScene] Scene '${sc.id}' has ${beats.length} beats; consider splitting at character entrance/exit.`);
    }

    for (const b of beats) {
      totalBeats++;
      const kind = b.kind || "narration";
      const txt = String(b.line || b.text || "").trim();
      const shotArr = b.shots || b.shot_plan;
      if (Array.isArray(shotArr)) {
        explicitShotDirectives += shotArr.length;
      }

      if (kind === "insert") {
        insertBeats++;
        // Inserts often carry narrator voiceover; count toward narration only if spoken text is long
        if (txt && !b.silent) narrationBeats += 0.5;
      } else if (kind === "action" || b.silent) {
        silentActionBeats++;
      } else if (kind === "dialogue" || (b.speaker && b.speaker !== "narrator")) {
        dialogueBeats++;
      } else {
        narrationBeats++;
      }

      if (txt.length > maxBeatTextLength) {
        errors.push(
          `[Showrunner/WallOfTextBeat] ${sc.id}.${b.id} (${txt.length} chars > ${maxBeatTextLength}): '${txt.slice(0, 34)}...' — split into multiple visual beats!`
        );
      }

      for (const pat of BUNDLED_EXPOSITION_PATTERNS) {
        if (pat.re.test(txt)) {
          errors.push(
            `[Showrunner/BundledExposition] ${sc.id}.${b.id}: ${pat.label} ('${txt.slice(0, 38)}...')!`
          );
        }
      }
    }
  }

  if (usedLocations.size < minLocations) {
    errors.push(
      `[Showrunner/TooFewLocations] Screenplay only uses ${usedLocations.size} distinct locations (< ${minLocations} required sub-locations).`
    );
  }

  const narrationRatio = totalBeats > 0 ? Number((narrationBeats / totalBeats).toFixed(3)) : 0;
  if (narrationRatio > maxNarrationRatio) {
    errors.push(
      `[Showrunner/ExcessiveNarration] Narrator beats account for ${(narrationRatio * 100).toFixed(1)}% of total beats (> ${(maxNarrationRatio * 100).toFixed(0)}% cap; dramatize via character dialogue & silent visual action!).`
    );
  }

  if (setDressingMap) {
    errors.push(...auditSetDressingOntology(setDressingMap));
  }

  let canonMetrics = null;
  if (canonLedger) {
    const canonAudit = auditScriptAgainstCanonLedger(story, canonLedger);
    errors.push(...canonAudit.errors);
    warnings.push(...canonAudit.warnings);
    canonMetrics = canonAudit.metrics;
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    metrics: {
      sceneCount: scenes.length,
      distinctLocationCount: usedLocations.size,
      totalBeats,
      dialogueBeats,
      silentActionBeats,
      insertBeats,
      narrationBeats,
      narrationRatio,
      explicitShotDirectives,
      ...(canonMetrics ? { canon: canonMetrics } : {}),
    },
  };
}

/**
 * Loads a `set_dressing.json` object (`{ locations: { locId: setSpec } }` or `{ locId: setSpec }`) into a `Map`.
 */
export function loadSetDressingMap(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const obj = raw?.locations && typeof raw.locations === "object" && !raw.locations.shell ? raw.locations : raw;
  const map = new Map();
  for (const [k, v] of Object.entries(obj || {})) {
    if (v && typeof v === "object" && v.shell) {
      map.set(k, v);
    }
  }
  return map.size > 0 ? map : null;
}

/**
 * Assembles a 4-Tier Studio Workspace (`frontmatter.vfs` + `01-art/set_dressing.json` + `02-scenes/*.vfs`)
 * into a single verified `<projectDir>/<storyId>.vfs` + `<projectDir>/set_dressing.json` and runs Showrunner Gate!
 */
export function assembleAndAuditStudioWorkspace(projectDir, gateOpts = {}) {
  const absDir = path.resolve(projectDir);
  const headerPath = path.join(absDir, "00-bible", "frontmatter.vfs");
  const artPath = fs.existsSync(path.join(absDir, "01-art", "set_dressing.json"))
    ? path.join(absDir, "01-art", "set_dressing.json")
    : path.join(absDir, "set_dressing.json");
  const scenesDir = path.join(absDir, "02-scenes");

  if (!fs.existsSync(headerPath)) {
    throw new Error(`Missing studio frontmatter header: ${headerPath}`);
  }
  if (!fs.existsSync(scenesDir)) {
    throw new Error(`Missing studio scenes directory: ${scenesDir}`);
  }

  const headerText = fs.readFileSync(headerPath, "utf8").trim();
  const sceneFiles = fs
    .readdirSync(scenesDir)
    .filter((f) => f.endsWith(".vfs"))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  if (sceneFiles.length === 0) {
    throw new Error(`No .vfs scene files found in ${scenesDir}`);
  }

  const sceneBlocks = sceneFiles.map((f) => {
    let txt = fs.readFileSync(path.join(scenesDir, f), "utf8").trim();
    // Strip accidental fenced code blocks or duplicate frontmatter if a scene agent emitted one
    txt = txt.replace(/^```[a-z]*\s*\r?\n/i, "").replace(/\r?\n```\s*$/i, "").trim();
    if (/^---\s*\r?\n[\s\S]*?\r?\n---\s*\r?\n/.test(txt)) {
      txt = txt.replace(/^---\s*\r?\n[\s\S]*?\r?\n---\s*\r?\n/, "").trim();
    }
    return txt;
  });

  const fullVfs = `${headerText}\n\n${sceneBlocks.join("\n\n")}\n`;
  const parsedStory = parseVfsToStoryGraph(fullVfs);
  const setDressingMap = loadSetDressingMap(artPath);
  const canonPath = [
    path.join(absDir, "00-bible", "canon-ledger.json"),
    path.join(absDir, "canon-ledger.json"),
  ].find((p) => fs.existsSync(p));
  const canonLedger = canonPath ? JSON.parse(fs.readFileSync(canonPath, "utf8")) : null;
  if (canonPath && path.dirname(canonPath) !== absDir) {
    fs.copyFileSync(canonPath, path.join(absDir, "canon-ledger.json"));
  }

  if (fs.existsSync(artPath) && path.dirname(artPath) !== absDir) {
    fs.copyFileSync(artPath, path.join(absDir, "set_dressing.json"));
  }

  const outVfsPath = path.join(absDir, `${parsedStory.id || path.basename(absDir)}.vfs`);
  fs.writeFileSync(outVfsPath, fullVfs, "utf8");

  const audit = auditFeatureScreenplayQuality(parsedStory, {
    setDressingMap,
    canonLedger,
    ...gateOpts,
  });
  fs.writeFileSync(path.join(absDir, "showrunner-report.json"), JSON.stringify(audit, null, 2), "utf8");

  return {
    outVfsPath,
    story: parsedStory,
    setDressingMap,
    audit,
  };
}
