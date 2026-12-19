#!/usr/bin/env node
/**
 * CLI: Export compiled VF-Cinema scene to OpenTimelineIO (.otio) & DaVinci Resolve / FCP (.fcpxml).
 * Usage: node cinema/cli/vf-cinema-export-nle.mjs <scene.json> [--shoot <project.shoot.json>] [--fps 24]
 */
import fs from "node:fs";
import path from "node:path";
import { exportOpenTimelineIO, exportFcpXml, defaultNlePaths } from "../lib/nle-export.mjs";

const args = process.argv.slice(2);
const scenePath = args[0];
if (!scenePath) {
  console.error("Usage: node cinema/cli/vf-cinema-export-nle.mjs <scene.json> [--shoot <project.shoot.json>] [--fps 24]");
  process.exit(1);
}

const shootIdx = args.indexOf("--shoot");
const shoot = shootIdx !== -1 ? JSON.parse(fs.readFileSync(path.resolve(args[shootIdx + 1]), "utf8")) : null;
const fpsIdx = args.indexOf("--fps");
const fps = fpsIdx !== -1 ? Number(args[fpsIdx + 1]) : 24;

const scene = JSON.parse(fs.readFileSync(path.resolve(scenePath), "utf8"));
const { otioPath, fcpxmlPath } = defaultNlePaths(scenePath);

const otio = exportOpenTimelineIO({ scene, shoot, fps });
const fcpxml = exportFcpXml({ scene, fps });

fs.writeFileSync(otioPath, JSON.stringify(otio, null, 2), "utf8");
fs.writeFileSync(fcpxmlPath, fcpxml, "utf8");

console.log(`[vf-cinema-export-nle] Exported OpenTimelineIO -> ${otioPath}`);
console.log(`[vf-cinema-export-nle] Exported FCPXML v1.10 -> ${fcpxmlPath}`);
