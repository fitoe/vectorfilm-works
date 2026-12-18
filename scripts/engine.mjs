import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const WORKS_ROOT = path.resolve(__dirname, "..");
export const VF_HOME = path.resolve(process.env.VECTORFILM_HOME || path.join(WORKS_ROOT, "..", "vectorfilm"));
export const VF_STUDIO_BIN = path.join(VF_HOME, "target", "release", process.platform === "win32" ? "vectorfilm-studio.exe" : "vectorfilm-studio");
export const VF_AUDIO_PIPELINE = path.join(VF_HOME, "tools", "vf-audio-pipeline.mjs");
export const VF_BATCH_STITCH = path.join(VF_HOME, "tools", "vf-batch-stitch.mjs");
export const VF_QA_PATH = path.join(VF_HOME, "tools", "vf-qa.mjs");

export function assertEngineInstalled() {
  if (!fs.existsSync(VF_HOME)) {
    throw new Error(`VectorFilm engine not found at ${VF_HOME}. Set VECTORFILM_HOME env var to your vectorfilm engine directory.`);
  }
}

export async function loadAuditQa() {
  assertEngineInstalled();
  const mod = await import(pathToFileURL(VF_QA_PATH).href);
  return mod.auditVectorFilmAsset;
}
