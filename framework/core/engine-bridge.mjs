/**
 * VF-Framework v1 — Unified Engine Bridge (`framework/core/engine-bridge.mjs`)
 *
 * Single zero-story-hardcoding interface to the external Rust/WebGPU VectorFilm Engine (`vectorfilm-studio.exe`).
 * Guarantees 100% evaluation parity across CLI validation, GPU frame rendering, MP4 export, and Studio preview.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const WORKS_ROOT = path.resolve(__dirname, "..", "..");
export const ENGINE_HOME = process.env.VECTORFILM_HOME
  ? path.resolve(process.env.VECTORFILM_HOME)
  : path.resolve(WORKS_ROOT, "..", "vectorfilm");

export function resolveEngineBinary() {
  const candidates = [
    path.join(ENGINE_HOME, "target", "release", "vectorfilm-studio.exe"),
    path.join(ENGINE_HOME, "target", "release", "vectorfilm-cli.exe"),
    path.join(ENGINE_HOME, "target", "release", "vectorfilm-studio"),
    path.join(ENGINE_HOME, "target", "release", "vectorfilm-cli"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error(`VectorFilm engine binary not found. Checked: ${candidates.join(", ")}`);
}

export function validateVfScene(scenePath) {
  const bin = resolveEngineBinary();
  const out = execFileSync(bin, ["validate", path.resolve(scenePath)], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return out.trim();
}

export function renderGpuFrame(scenePath, { time = 0, width = 1280, height = 720, outPath, backend = "gpu" }) {
  const bin = resolveEngineBinary();
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  execFileSync(
    bin,
    [
      "render",
      path.resolve(scenePath),
      "--time",
      Number(time).toFixed(3),
      "--width",
      String(width),
      "--height",
      String(height),
      "--backend",
      backend,
      "--out",
      path.resolve(outPath),
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
  );
  return path.resolve(outPath);
}

export function spawnStudioPreview(scenePath, { port = 7879, backend = "gpu" } = {}) {
  const bin = resolveEngineBinary();
  return spawn(bin, ["preview", path.resolve(scenePath), "--port", String(port), "--backend", backend], {
    cwd: WORKS_ROOT,
    stdio: "inherit",
  });
}

export function exportStudioTarget(scenePath, { outPath, fps = 24, backend = "gpu", width = null, height = null } = {}) {
  const bin = resolveEngineBinary();
  const absOut = path.resolve(outPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  const args = [
    "export",
    path.resolve(scenePath),
    "--fps",
    String(fps),
    "--backend",
    backend,
    "--out",
    absOut,
  ];
  if (width) args.push("--width", String(width));
  if (height) args.push("--height", String(height));
  execFileSync(bin, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return absOut;
}
