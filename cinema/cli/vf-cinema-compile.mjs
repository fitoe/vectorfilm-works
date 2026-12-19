#!/usr/bin/env node
/**
 * CLI: Compile VF-Cinema v2.0 (12-Module Studio Pipeline) -> vectorfilm.scene/v0
 *
 * Emits:
 *   - <output>.json (vectorfilm.scene/v0)
 *   - <output>.srt & <output>.vtt (Netflix Timed Text broadcast subtitles)
 *   - manifest.lock.json, mix-plan.json, continuity-ledger.json
 *   - optional <output>.otio & <output>.fcpxml (--export-nle)
 *
 * Usage:
 *   node cinema/cli/vf-cinema-compile.mjs <project.shoot.json> [-o output.json]
 *     [--aspect 16:9|9:16|1:1|2.39:1] [--locale locales/en-US.json]
 *     [--verify] [--mix-audio] [--export-nle]
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { compileCinemaProject } from "../lib/compiler.mjs";
import { renderMasterAudioMix } from "../lib/audio-mixer.mjs";
import { exportOpenTimelineIO, exportFcpXml, defaultNlePaths } from "../lib/nle-export.mjs";
import { VF_STUDIO_BIN, loadAuditQa, assertEngineInstalled } from "../../scripts/engine.mjs";

const args = process.argv.slice(2);
const shootPath = args[0];
if (!shootPath) {
  console.error("Usage: node cinema/cli/vf-cinema-compile.mjs <project.shoot.json> [-o output.json] [--aspect 16:9|9:16] [--locale <file>] [--verify] [--export-nle]");
  process.exit(1);
}

const getOpt = (flag, def = null) => {
  const idx = args.indexOf(flag);
  return idx !== -1 ? args[idx + 1] : def;
};

const aspect = getOpt("--aspect", "16:9");
const localePath = getOpt("--locale", null);
const defaultBase = path.basename(shootPath, ".shoot.json");
const outPath = getOpt("-o")
  ? path.resolve(getOpt("-o"))
  : path.resolve(path.dirname(shootPath), "output", `${defaultBase}.json`);
const outDir = path.dirname(outPath);
const verify = args.includes("--verify");
const mixAudio = args.includes("--mix-audio");
const exportNle = args.includes("--export-nle");

const { scene, lint, mixPlan, manifestLock, subtitles, musicTiming, stats } = await compileCinemaProject(shootPath, {
  outputDir: outDir,
  aspect,
  localePath,
});

console.log(`[vf-cinema-compile] Lint: PASS (errors=${lint.errors}, warnings=${lint.warnings})`);
for (const w of lint.issues) {
  console.log(`  [${w.severity.toUpperCase()}] ${w.code} @ ${w.target}: ${w.message}`);
}

const prettyJson = args.includes("--pretty");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outPath, prettyJson ? JSON.stringify(scene, null, 2) : JSON.stringify(scene), "utf8");
fs.writeFileSync(path.join(outDir, "manifest.lock.json"), JSON.stringify(manifestLock, null, 2), "utf8");
fs.writeFileSync(path.join(outDir, "mix-plan.json"), JSON.stringify(mixPlan, null, 2), "utf8");
if (lint.ledger) {
  fs.writeFileSync(path.join(outDir, "continuity-ledger.json"), JSON.stringify(lint.ledger, null, 2), "utf8");
}

const baseNoExt = outPath.replace(/\.json$/i, "");
fs.writeFileSync(`${baseNoExt}.srt`, subtitles.srt, "utf8");
fs.writeFileSync(`${baseNoExt}.vtt`, subtitles.vtt, "utf8");

console.log(
  `[vf-cinema-compile] Built ${scene.project} [${stats.aspect} | locale=${stats.locale}]: ${stats.shots} shots, ${stats.assetsLocked} locked assets, ${stats.layeredClips} layered/held clips, ${stats.stateMachines} StateMachines, ${stats.beatSnaps} beat-snaps, ${stats.subtitleCues} SRT/VTT cues (${stats.duration}s)`
);

if (musicTiming.snaps.length > 0) {
  for (const s of musicTiming.snaps) {
    console.log(`  [BEAT-SNAP] ${s.shot} -> ${s.bar_beat} (${s.original_end}s -> ${s.snapped_end}s, delta=${s.delta}s)`);
  }
}

if (exportNle) {
  const shootDoc = JSON.parse(fs.readFileSync(path.resolve(shootPath), "utf8"));
  const { otioPath, fcpxmlPath } = defaultNlePaths(outPath);
  fs.writeFileSync(otioPath, JSON.stringify(exportOpenTimelineIO({ scene, shoot: shootDoc, fps: 24 }), null, 2), "utf8");
  fs.writeFileSync(fcpxmlPath, exportFcpXml({ scene, fps: 24 }), "utf8");
  console.log(`[vf-cinema-compile] Exported NLE: ${path.basename(otioPath)}, ${path.basename(fcpxmlPath)}`);
}

if (mixAudio) {
  const mixOut = path.join(outDir, `${scene.project}-master-mix.mp3`);
  const mixRes = renderMasterAudioMix({ mixPlan, outputDir: outDir, outAudioPath: mixOut });
  if (mixRes.ok) console.log(`[vf-cinema-compile] Master Audio (-14 LUFS + Auto-Ducking) -> ${mixOut}`);
  else console.log(`[vf-cinema-compile] Master Audio skipped/failed: ${mixRes.reason || mixRes.stderr}`);
}

if (verify) {
  assertEngineInstalled();
  const val = spawnSync(VF_STUDIO_BIN, ["validate", outPath], { stdio: "inherit" });
  if ((val.status ?? 1) !== 0) process.exit(val.status ?? 1);
  const audit = await loadAuditQa();
  const qa = audit(scene, { strictCore: true });
  console.log(`[vf-cinema-compile] QA Gate: ${qa.ok ? "PASS" : "FAIL"} (${qa.score}/100, errors=${qa.errors}, warnings=${qa.warnings})`);
  if (!qa.ok) {
    for (const it of qa.issues) console.error(`  [${it.severity}] ${it.code} @ ${it.target}: ${it.message}`);
    process.exit(1);
  }
}
