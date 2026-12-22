#!/usr/bin/env node
/**
 * VF-Framework v8 — Instant (<20ms) Pure-Vector Unit Validator for Multi-Agent Studio Workflows
 * (`framework/qa/validate-vector-unit.mjs`)
 *
 * Zero bitmap rendering! Inspects pure-vector stage Bezier geometry, physical slot-support ontology,
 * RGB/HSL palette chroma harmony, and VFS micro-scene AST + temporal blocking invariants directly.
 */
import fs from "node:fs";
import {
  buildDeclarativeSetDressedStageLayers,
  computeStageSemanticAnchors,
} from "../designer2d/declarative-set-dresser.mjs";
import { parseVfsToStoryGraph } from "../contracts/vfs-parser.mjs";
import {
  auditPureVectorSceneGraph,
  auditSetDressingOntology,
} from "./vector-scene-inspector.mjs";
import {
  auditScriptAgainstCanonLedger,
  verifyDirectedVfsAgainstLockedScene,
} from "../director/canon-fidelity-gate.mjs";

const ALLOWED_SHELLS = new Set([
  "palace_chamber",
  "gothic_colonnade",
  "royal_corridor",
  "timber_cottage",
  "attic_bedroom",
  "stone_dungeon",
  "crystal_cave",
  "cathedral_banquet",
  "pine_forest",
  "mountain_ridge",
  "cottage_exterior",
  "castle_terrace",
  "courtyard_garden",
]);

const ALLOWED_TOD = new Set([
  "winter_day",
  "dawn",
  "day",
  "spring",
  "autumn",
  "dusk",
  "night",
  "moonlit",
  "candlelit",
  "emerald_alchemy",
  "forge_fire",
]);

function readStdinSync() {
  return fs.readFileSync(0, "utf8");
}

function validateStageJson() {
  const locId = process.argv[3] || "loc_test";
  const raw = readStdinSync();
  const spec = JSON.parse(raw);
  const errors = [];

  const shell = String(spec.shell || "").toLowerCase();
  const tod = String(spec.time_of_day || "").toLowerCase();
  if (!ALLOWED_SHELLS.has(shell)) {
    errors.push(`Invalid shell '${spec.shell}'. Allowed: ${[...ALLOWED_SHELLS].join(", ")}`);
  }
  if (!ALLOWED_TOD.has(tod)) {
    errors.push(`Invalid time_of_day '${spec.time_of_day}'. Allowed: ${[...ALLOWED_TOD].join(", ")}`);
  }
  if (!Array.isArray(spec.props) || spec.props.length < 2) {
    errors.push(`Stage '${locId}' must include at least 2 physical grounded/mounted props.`);
  }

  const map = new Map([[locId, spec]]);
  errors.push(...auditSetDressingOntology(map));

  // Compile actual pure-vector Bezier layers & inspect vector curve count + RGB/HSL chroma harmony!
  const layers = buildDeclarativeSetDressedStageLayers({
    stageId: `sym_stg_${locId}`,
    setSpec: spec,
    W: 1280,
    H: 720,
    groundY: 580,
  });
  let bezierCurveCount = 0;
  for (const l of layers) {
    const d = l?.vector_shape?.d || "";
    const m = d.match(/[CL]/g);
    if (m) bezierCurveCount += m.length;
  }
  if (layers.length < 6 || bezierCurveCount < 16) {
    errors.push(`Stage '${locId}' pure-vector complexity too low (layers=${layers.length}, segments=${bezierCurveCount}).`);
  }

  const mockDoc = {
    symbols: [{ id: `sym_stg_${locId}`, layers }],
    shots: [],
    tracks: [],
  };
  const graphErrs = auditPureVectorSceneGraph(mockDoc, [], { aspect: "16:9", setDressingMap: map });
  errors.push(...graphErrs);

  const semantics = computeStageSemanticAnchors(spec, 1280, 720, 580);
  process.stdout.write(
    JSON.stringify({
      ok: errors.length === 0,
      errors,
      layerCount: layers.length,
      bezierCurveCount,
      blockingGuide: semantics.blockingGuide,
      landmarks: semantics.landmarks,
      surfaces: Object.keys(semantics.surfaces),
    })
  );
}

function validateSceneVfs() {
  const fmPath = process.argv[3];
  const expectedSceneId = process.argv[4];
  const expectedLocId = process.argv[5];
  const lockedScriptPath = process.argv[6] || null;
  const fmText = fs.readFileSync(fmPath, "utf8").trim();
  let vfsBody = readStdinSync().trim();
  vfsBody = vfsBody.replace(/^```[a-z]*\s*\r?\n/i, "").replace(/\r?\n```\s*$/i, "").trim();
  if (/^---\s*\r?\n[\s\S]*?\r?\n---\s*\r?\n/.test(vfsBody)) {
    vfsBody = vfsBody.replace(/^---\s*\r?\n[\s\S]*?\r?\n---\s*\r?\n/, "").trim();
  }

  const errors = [];
  const VALID_SHOT_SIZES = new Set([
    "ELS", "WS", "TWO_SHOT", "MS", "MCU", "CU", "OTS",
    "ECU", "ECU_EYES", "ECU_MOUTH", "ECU_HANDS", "ECU_FEET", "DETAIL_HANDS", "ENV_PILLOW",
  ]);
  for (const rawL of vfsBody.split(/\r?\n/)) {
    const tl = rawL.trim();
    if (tl.startsWith("*")) {
      const sm = tl.match(/^\*\s*\d+(?:\.\d+)?s\s+([A-Z0-9_]+)/i);
      if (sm && !VALID_SHOT_SIZES.has(sm[1].toUpperCase())) {
        errors.push(
          `Invalid SHOT_SIZE '${sm[1]}' in '${tl.slice(0, 42)}...'! Allowed SHOT_SIZE: ${[...VALID_SHOT_SIZES].join(", ")} (put camera rigs in rig=...).`
        );
      }
    }
  }

  let story;
  try {
    story = parseVfsToStoryGraph(`${fmText}\n\n${vfsBody}\n`);
  } catch (err) {
    process.stdout.write(JSON.stringify({ ok: false, errors: [`VFS parse error: ${err.message}`] }));
    return;
  }

  const declaredCastIds = new Set((story.cast || []).map((c) => c.id));
  // Check raw frontmatter cast IDs strictly so agents never invent undeclared actor IDs!
  const fmOnlyStory = parseVfsToStoryGraph(`${fmText}\n\n# sc_dummy [${expectedLocId}]\nsilent (1.0s): test\n`);
  const allowedCastIds = new Set((fmOnlyStory.cast || []).map((c) => c.id));
  for (const cid of declaredCastIds) {
    if (!allowedCastIds.has(cid)) {
      errors.push(`Undeclared actor ID '${cid}'! Must only use cast IDs from frontmatter: ${[...allowedCastIds].join(", ")}`);
    }
  }

  const scenes = story.scenes || [];
  if (scenes.length !== 1) {
    errors.push(`Expected exactly 1 scene block (# ${expectedSceneId} [${expectedLocId}]), got ${scenes.length}.`);
  }
  const sc = scenes[0];
  if (sc) {
    if (sc.id !== expectedSceneId) {
      errors.push(`Scene header ID must be '${expectedSceneId}', got '${sc.id}'.`);
    }
    if (sc.location !== expectedLocId) {
      errors.push(`Scene location must be '[${expectedLocId}]', got '[${sc.location}]'.`);
    }
    const beats = sc.beats || [];
    if (beats.length < 3 || beats.length > 7) {
      errors.push(`Micro-scene '${expectedSceneId}' must have 3 to 7 dramatic beats (got ${beats.length}).`);
    }
    let shotLines = 0;
    let narrCount = 0;
    for (const b of beats) {
      const txt = String(b.line || b.text || "").trim();
      if (txt.length > 58) {
        errors.push(`Beat text too long (${txt.length} > 58 chars, causes flash/overflow subtitles): '${txt.slice(0, 28)}...'`);
      }
      if (b.kind === "narration" && !b.silent) narrCount++;
      if (Array.isArray(b.shots)) {
        shotLines += b.shots.length;
        for (const s of b.shots) {
          if (Number(s.duration || 0) < 0.85) {
            errors.push(`Micro-shot duration ${s.duration}s < 0.85s minimum readable shot duration!`);
          }
        }
      }
      // Temporal rescue check: disguised villain (`form === "disguise"`) cannot remain on stage with rescuers (`dwarf_*`)!
      const acts = b.actors || [];
      const hasDisguise = acts.some((a) => a.form === "disguise");
      const hasDwarf = acts.some((a) => /^dwarf_\d+$/.test(a.id));
      if (hasDisguise && hasDwarf) {
        errors.push(
          `Temporal blocking error on beat '${b.id}': disguised assailant (form=disguise) and dwarf rescuers appear simultaneously! Add '> exit: evil_q' BEFORE '> enter: dwarf_1...'!`
        );
      }
    }
    if (shotLines < 4) {
      errors.push(`Micro-scene '${expectedSceneId}' must specify at least 4 explicit '* <dur>s <SHOT_SIZE> @<actor>' camera cuts (got ${shotLines}).`);
    }
    if (beats.length > 0 && narrCount > Math.ceil(beats.length * 0.45)) {
      errors.push(`Too many narrator beats (${narrCount}/${beats.length}); dramatize with character dialogue & silent acting beats!`);
    }
    if (lockedScriptPath && fs.existsSync(lockedScriptPath)) {
      const lockedDoc = JSON.parse(fs.readFileSync(lockedScriptPath, "utf8"));
      const lockedScene = (lockedDoc.scenes || []).find((s) => s.id === expectedSceneId);
      if (lockedScene) {
        errors.push(...verifyDirectedVfsAgainstLockedScene(sc, lockedScene));
      }
    }
  }

  process.stdout.write(
    JSON.stringify({
      ok: errors.length === 0,
      errors,
      cleanedVfs: vfsBody,
      beatCount: sc?.beats?.length || 0,
    })
  );
}

function validateCanonScript() {
  const canonLedgerPath = process.argv[3];
  const canonLedger = JSON.parse(fs.readFileSync(canonLedgerPath, "utf8"));
  const lockedScript = JSON.parse(readStdinSync());
  const res = auditScriptAgainstCanonLedger(lockedScript, canonLedger);

  // Also check basic structural invariants per scene (2..6 beats, concise lines <= 54 chars)
  const scenes = lockedScript.scenes || [];
  for (const sc of scenes) {
    if (!sc.id || !sc.location || !Array.isArray(sc.beats) || sc.beats.length < 2 || sc.beats.length > 6) {
      res.errors.push(`[CanonScript/SceneShape] Scene '${sc?.id || "?"}' must have id, location, and 2..6 beats (got ${sc?.beats?.length || 0}).`);
    }
    for (const b of sc.beats || []) {
      const txt = String(b.text || "").trim();
      if (!txt || txt.length > 54) {
        res.errors.push(`[CanonScript/LineLength] ${sc.id} (${b.speaker || b.kind}): line length ${txt.length} must be 1..54 chars ('${txt.slice(0, 24)}...').`);
      }
    }
  }
  res.ok = res.errors.length === 0;
  process.stdout.write(JSON.stringify(res));
}

const mode = process.argv[2];
if (mode === "stage") {
  validateStageJson();
} else if (mode === "scene") {
  validateSceneVfs();
} else if (mode === "canon") {
  validateCanonScript();
} else {
  console.error("Usage: validate-vector-unit.mjs <stage|scene|canon> ...");
  process.exit(1);
}
