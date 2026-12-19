/**
 * VF-Cinema Asset URI Resolver & Dependency Manifest (OpenUSD ArResolver / AYON inspired)
 *
 * Resolves logical URIs into deterministic workspace file paths + SHA-256 content hashes:
 *   - stage://<name>[@version]        -> project stages/<name>.stage.json or packs/stages/
 *   - cast://<name>[@version]         -> packs/storybook-cast/<name>.vfpack.json
 *   - motion://<name>[@version]       -> packs/motions/<name>.motion.json
 *   - audio://<project>/<file>        -> resolved relative to works root / audio mount
 *   - project://<project>/<subpath>   -> resolved relative to projects/<project>/<subpath>
 *   - relative paths (./ or ../)      -> resolved relative to baseDir (backward compatible)
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { WORKS_ROOT } from "../../scripts/engine.mjs";

export function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(buf).digest("hex").slice(0, 16);
}

export function sha256Json(obj) {
  return crypto.createHash("sha256").update(JSON.stringify(obj)).digest("hex").slice(0, 16);
}

export class AssetResolver {
  constructor({ projectDir, outputDir = null, mounts = {} } = {}) {
    this.projectDir = path.resolve(projectDir);
    this.outputDir = outputDir ? path.resolve(outputDir) : path.join(this.projectDir, "output");
    this.mounts = {
      stages: [path.join(this.projectDir, "stages"), path.join(WORKS_ROOT, "packs", "stages")],
      cast: [path.join(WORKS_ROOT, "packs", "storybook-cast")],
      motions: [path.join(WORKS_ROOT, "packs", "motions")],
      projects: [path.join(WORKS_ROOT, "projects")],
      ...mounts,
    };
    this.records = new Map();
  }

  _stripVersion(raw) {
    const at = raw.indexOf("@");
    if (at === -1) return { name: raw, version: "latest" };
    return { name: raw.slice(0, at), version: raw.slice(at + 1) || "latest" };
  }

  _record(uri, absPath, kind, version = "latest") {
    const exists = fs.existsSync(absPath);
    const hash = exists && fs.statSync(absPath).isFile() ? sha256File(absPath) : null;
    const entry = {
      uri,
      kind,
      version,
      path: path.relative(WORKS_ROOT, absPath).replace(/\\/g, "/"),
      absPath,
      exists,
      sha256: hash,
    };
    this.records.set(uri, entry);
    return entry;
  }

  resolve(uri, { fromDir = this.projectDir, expectedKind = "file" } = {}) {
    if (!uri || typeof uri !== "string") {
      throw new Error(`Invalid asset URI: ${uri}`);
    }

    // Standard relative or absolute file path
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(uri)) {
      const abs = path.resolve(fromDir, uri);
      return this._record(uri, abs, expectedKind);
    }

    const idx = uri.indexOf("://");
    const scheme = uri.slice(0, idx).toLowerCase();
    const rest = uri.slice(idx + 3);

    if (scheme === "stage") {
      const { name, version } = this._stripVersion(rest);
      const candidates = name.endsWith(".sdl.json") || name.endsWith(".stage.json")
        ? [name]
        : [`${name}.sdl.json`, `${name}.stage.json`];
      for (const dir of this.mounts.stages) {
        for (const fname of candidates) {
          const candidate = path.join(dir, fname);
          if (fs.existsSync(candidate)) return this._record(uri, candidate, "stage", version);
        }
      }
      return this._record(uri, path.join(this.mounts.stages[0], candidates[0]), "stage", version);
    }

    if (scheme === "cast") {
      const { name, version } = this._stripVersion(rest);
      const fname = name.endsWith(".vfpack.json") ? name : `${name}.vfpack.json`;
      for (const dir of this.mounts.cast) {
        const candidate = path.join(dir, fname);
        if (fs.existsSync(candidate)) return this._record(uri, candidate, "cast", version);
      }
      return this._record(uri, path.join(this.mounts.cast[0], fname), "cast", version);
    }

    if (scheme === "motion") {
      const { name, version } = this._stripVersion(rest);
      const fname = name.endsWith(".motion.json") ? name : `${name}.motion.json`;
      for (const dir of this.mounts.motions) {
        const candidate = path.join(dir, fname);
        if (fs.existsSync(candidate)) return this._record(uri, candidate, "motion", version);
      }
      return this._record(uri, path.join(this.mounts.motions[0], fname), "motion", version);
    }

    if (scheme === "audio") {
      // Format: audio://<alias_or_project>/<subpath>
      // Supports audio://sw-v3-act1/vo_01.mp3 or audio://projects/...
      const parts = rest.split("/");
      const head = parts[0];
      const tail = parts.slice(1).join("/");
      const candidates = [
        path.join(this.projectDir, "audio", rest),
        path.join(WORKS_ROOT, "projects", "snow-white-v3", "output", "audio", head, tail),
        path.join(WORKS_ROOT, "projects", "snow-white-v3", "batches", "audio", head, tail),
        path.join(WORKS_ROOT, "projects", head, "audio", tail),
        path.join(WORKS_ROOT, "projects", rest),
      ];
      for (const c of candidates) {
        if (fs.existsSync(c)) return this._record(uri, c, "audio");
      }
      return this._record(uri, candidates[0], "audio");
    }

    if (scheme === "project") {
      const abs = path.join(WORKS_ROOT, "projects", rest);
      return this._record(uri, abs, expectedKind);
    }

    throw new Error(`Unsupported VF-Cinema asset URI scheme '${scheme}://' in '${uri}'.`);
  }

  /**
   * Resolve an audio URI and return a clean POSIX relative path from outputDir
   * so vectorfilm-studio.exe validate & Studio preview can load it directly.
   */
  resolveForOutput(uri, fromDir = this.projectDir) {
    const rec = this.resolve(uri, { fromDir, expectedKind: "audio" });
    const rel = path.relative(this.outputDir, rec.absPath).replace(/\\/g, "/");
    return { ...rec, outputRelative: rel };
  }

  buildManifestLock({ project, shootPath, dependencyGraph = {} }) {
    const assets = {};
    for (const [uri, rec] of [...this.records.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      assets[uri] = {
        kind: rec.kind,
        version: rec.version,
        path: rec.path,
        exists: rec.exists,
        sha256: rec.sha256,
      };
    }
    return {
      schema: "vf-cinema.manifest-lock/v1",
      project,
      shoot: path.relative(WORKS_ROOT, path.resolve(shootPath)).replace(/\\/g, "/"),
      generated_at: new Date().toISOString(),
      asset_count: Object.keys(assets).length,
      assets,
      dependency_graph: dependencyGraph,
    };
  }
}
