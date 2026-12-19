#!/usr/bin/env node
/**
 * Publish a VF-Studio production directly to Tianmadao (https://tianmadao.com/api/films)
 * as a single self-contained VF02 `.vf` binary with built-in header cover (flag 0x02).
 *
 * Usage:
 *   node scripts/publish-tianmadao.mjs productions/happy-prince [--channel fairy_tale] [--endpoint https://tianmadao.com]
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { WORKS_ROOT, resolveEngineBinary } from "../framework/core/engine-bridge.mjs";

const args = process.argv.slice(2);
const prodDir = args[0];
if (!prodDir) {
  console.error("Usage: node scripts/publish-tianmadao.mjs <production-dir> [--channel fairy_tale] [--endpoint https://tianmadao.com]");
  process.exit(1);
}

const getArg = (flag, fallback) => {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
};

const channel = getArg("--channel", "fairy_tale");
const endpoint = getArg("--endpoint", "https://tianmadao.com").replace(/\/+$/, "");
const token = process.env.TIANMADAO_TOKEN || "";

const absDir = path.resolve(prodDir);
const slug = path.basename(absDir);
const manifestPath = path.join(absDir, "qa-manifest.json");
const masterPath = fs.existsSync(path.join(absDir, `${slug}.json`))
  ? path.join(absDir, `${slug}.json`)
  : path.join(absDir, "05-master", `${slug}.json`);
const vfPath = path.join(path.dirname(masterPath), `${slug}.vf`);

if (!fs.existsSync(masterPath)) {
  console.error(`Master scene not found: ${masterPath}`);
  process.exit(1);
}

const VF_STUDIO_BIN = resolveEngineBinary();
console.log(`[publish-tianmadao] Exporting VF02 binary -> ${vfPath} ...`);
const exp = spawnSync(VF_STUDIO_BIN, ["export", masterPath, "--out", vfPath], {
  cwd: WORKS_ROOT,
  stdio: "inherit",
});
if (exp.status !== 0 || !fs.existsSync(vfPath)) {
  console.error(`[publish-tianmadao] VF02 export failed (exit ${exp.status})`);
  process.exit(1);
}

let vfBytes = new Uint8Array(fs.readFileSync(vfPath));

// Embed built-in cover (VF02 flag 0x02) if not already embedded by engine
const coverCandidates = [
  path.join(path.dirname(masterPath), "cover-16x9.webp"),
  path.join(path.dirname(masterPath), "cover-16x9.png"),
];
const coverPath = coverCandidates.find((p) => fs.existsSync(p));
if (coverPath && vfBytes.length >= 20 && vfBytes[0] === 0x56 && vfBytes[1] === 0x46 && vfBytes[2] === 0x30 && vfBytes[3] === 0x32 && (vfBytes[4] & 0x02) === 0) {
  let coverBuf = fs.readFileSync(coverPath);
  let mime = coverPath.endsWith(".webp") ? "image/webp" : "image/png";

  // Try compact WebP transcode via ffmpeg (max 720px wide, ~12-30KB)
  if (mime === "image/png") {
    const tmpWebp = path.join(absDir, "05-master", "_cover_tmp.webp");
    const ff = spawnSync("ffmpeg", ["-y", "-i", coverPath, "-vf", "scale=720:-1", "-c:v", "libwebp", "-quality", "78", tmpWebp], { stdio: "ignore" });
    if (ff.status === 0 && fs.existsSync(tmpWebp)) {
      coverBuf = fs.readFileSync(tmpWebp);
      mime = "image/webp";
      fs.unlinkSync(tmpWebp);
    }
  }

  const mimeBytes = new TextEncoder().encode(mime);
  const header = new Uint8Array(vfBytes.subarray(0, 20));
  header[4] = header[4] | 0x02; // Set VF02 built-in cover flag
  const body = vfBytes.subarray(20);

  const out = new Uint8Array(20 + 1 + mimeBytes.length + 4 + coverBuf.length + body.length);
  let off = 0;
  out.set(header, off); off += 20;
  out[off++] = mimeBytes.length;
  out.set(mimeBytes, off); off += mimeBytes.length;
  new DataView(out.buffer).setUint32(off, coverBuf.length, true); off += 4;
  out.set(coverBuf, off); off += coverBuf.length;
  out.set(body, off);

  vfBytes = out;
  fs.writeFileSync(vfPath, vfBytes);
  console.log(`[publish-tianmadao] Embedded built-in ${mime} cover (${(coverBuf.length / 1024).toFixed(1)} KB) into VF02 header.`);
}

const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf8")) : {};
const project = JSON.parse(fs.readFileSync(masterPath, "utf8"));
const title = manifest.title || project.title || slug;
const summary = project.description || `${title} — VF-Framework v5 纯矢量动画电影`;

console.log(`[publish-tianmadao] Uploading "${title}" as pure .vf (${(vfBytes.length / 1024 / 1024).toFixed(2)} MB, ${project.shots?.length || 0} shots)...`);

const curlArgs = [
  "-sS", "-X", "POST", `${endpoint}/api/films`,
  "-H", "Content-Type: application/octet-stream",
  "-H", `X-Film-Title: ${encodeURIComponent(title)}`,
  "-H", `X-Film-Summary: ${encodeURIComponent(summary)}`,
  "-H", `X-Film-Channel: ${channel}`,
  "-H", `X-Film-Duration: ${Number(project.duration || 12)}`,
  "-H", `X-Film-Shots: ${project.shots?.length || 1}`,
  ...(token ? ["-H", `Authorization: Bearer ${token}`] : []),
  "--data-binary", `@${vfPath}`,
];
const up = spawnSync("curl.exe", curlArgs, { encoding: "utf8" });
if (up.status !== 0) {
  console.error(`[publish-tianmadao] Upload failed: ${up.stderr || up.stdout}`);
  process.exit(1);
}
console.log(`[publish-tianmadao] SUCCESS: ${up.stdout}`);
