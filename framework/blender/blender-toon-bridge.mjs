/**
 * VF-Blender: Headless Blender 4.x 3D -> 2D Toon & Freestyle SVG Bridge
 * (`framework/blender/blender-toon-bridge.mjs`)
 *
 * Locates the installed Blender binary and runs `render_3d_to_2d.py` headlessly to convert
 * real artist-modeled `.vrm` / `.glb` 3D characters into commercial 2D cel animation frames
 * and exact C++ Hidden-Line Removal Freestyle SVG vectors.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RENDER_SCRIPT = path.join(__dirname, "render_3d_to_2d.py");

export function resolveBlenderBinary() {
  if (process.env.VF_BLENDER_BIN && fs.existsSync(process.env.VF_BLENDER_BIN)) {
    return process.env.VF_BLENDER_BIN;
  }
  // 1. Prefer user's installed latest BlenderCLI (e.g. Blender 5.4.0 Alpha)
  const localAppData = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || "C:\\Users\\imjzq", "AppData", "Local");
  const blenderCliExe = path.join(localAppData, "Programs", "BlenderCLI", "blender.exe");
  if (fs.existsSync(blenderCliExe)) {
    return blenderCliExe;
  }
  // 2. Check PATH (`blender` or `blendercli`)
  for (const binName of ["blender", "blendercli"]) {
    const where = spawnSync("where", [binName], { encoding: "utf8" });
    if (where.status === 0 && where.stdout.trim()) {
      const first = where.stdout.trim().split(/\r?\n/)[0].trim();
      if (first.toLowerCase().endsWith("blendercli.cmd")) {
        const exe = path.resolve(path.dirname(first), "..", "blender.exe");
        if (fs.existsSync(exe)) return exe;
      }
      if (fs.existsSync(first)) return first;
    }
  }
  const searchRoots = [
    "C:\\Program Files\\Blender Foundation",
    path.join(process.env.USERPROFILE || "C:\\Users\\imjzq", "Tools", "blender"),
  ];
  for (const baseDir of searchRoots) {
    if (!fs.existsSync(baseDir)) continue;
    const direct = path.join(baseDir, "blender.exe");
    if (fs.existsSync(direct)) return direct;
    const dirs = fs.readdirSync(baseDir).sort().reverse();
    for (const d of dirs) {
      const cand = path.join(baseDir, d, "blender.exe");
      if (fs.existsSync(cand)) return cand;
    }
  }
  throw new Error("Blender executable not found. Install via `winget install BlenderFoundation.Blender` or set VF_BLENDER_BIN.");
}

export function renderModelWithBlenderToon(inputModelPath, opts = {}) {
  const blender = resolveBlenderBinary();
  const absIn = path.resolve(inputModelPath);
  const args = [
    "-b",
    "--factory-startup",
    "--python-exit-code",
    "1",
    "-P",
    RENDER_SCRIPT,
    "--",
    "--input",
    absIn,
    "--yaw",
    String(opts.yawDeg ?? 15),
    "--pitch",
    String(opts.pitchDeg ?? 4),
    "--width",
    String(opts.width ?? 1280),
    "--height",
    String(opts.height ?? 720),
    "--line-thickness",
    String(opts.lineThickness ?? 1.6),
  ];
  if (opts.outPngPath) {
    args.push("--out-png", path.resolve(opts.outPngPath));
  }
  if (opts.outSvgPath) {
    args.push("--out-svg", path.resolve(opts.outSvgPath));
  }
  const res = spawnSync(blender, args, { encoding: "utf8" });
  if (res.status !== 0) {
    throw new Error(`Blender render failed (exit ${res.status}):\n${res.stderr || res.stdout}`);
  }
  return {
    blender,
    outPngPath: opts.outPngPath ? path.resolve(opts.outPngPath) : null,
    outSvgPath: opts.outSvgPath ? path.resolve(opts.outSvgPath) : null,
    stdout: res.stdout,
  };
}

export { BlenderStreamWorker } from "./blender-stream-client.mjs";
export {
  mapMoodToVrmExpression,
  mapShotToBlenderSpec,
  renderCanonicalShotsWithBlender,
} from "./blender-shot-compositor.mjs";
