/**
 * VF-Blender: Persistent BlenderCLI 5.4+ `--stream` 3D -> 2D Worker Client
 * (`framework/blender/blender-stream-client.mjs`)
 *
 * Keeps a single headless `blender.exe --stream` process alive, loads `blender_stream_worker.py`
 * once, and dispatches shot render requests over JSONL stdin/stdout with zero cold-start overhead.
 */
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolveBlenderBinary } from "./blender-toon-bridge.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER_SCRIPT = path.join(__dirname, "blender_stream_worker.py");

export class BlenderStreamWorker {
  constructor(opts = {}) {
    this.blenderBin = opts.blenderBin || resolveBlenderBinary();
    this.proc = null;
    this.ready = false;
    this.nextId = 1;
    this.pending = new Map();
    this.stdoutBuf = "";
    this.stderrTail = [];
    this.queue = Promise.resolve();
  }

  async start() {
    if (this.proc && this.ready) return;
    this.proc = spawn(this.blenderBin, ["--stream"], {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    this.stdoutBuf = "";
    this.stderrTail = [];

    this.proc.stdout.setEncoding("utf8");
    this.proc.stdout.on("data", (chunk) => {
      this.stdoutBuf += chunk;
      let nl;
      while ((nl = this.stdoutBuf.indexOf("\n")) !== -1) {
        const line = this.stdoutBuf.slice(0, nl).trim();
        this.stdoutBuf = this.stdoutBuf.slice(nl + 1);
        if (!line) continue;
        try {
          const msg = JSON.parse(line);
          const entry = this.pending.get(msg.id);
          if (entry) {
            this.pending.delete(msg.id);
            if (msg.ok) entry.resolve(msg);
            else entry.reject(new Error(`BlenderCLI stream error: ${JSON.stringify(msg.error || msg)}`));
          }
        } catch {
          // Ignore any non-JSON stdout noise
        }
      }
    });

    // Always drain stderr concurrently (required by BlenderCLI AGENTS.md)
    this.proc.stderr.setEncoding("utf8");
    this.proc.stderr.on("data", (chunk) => {
      this.stderrTail.push(chunk);
      if (this.stderrTail.length > 40) this.stderrTail.shift();
    });

    this.proc.on("exit", (code) => {
      this.ready = false;
      this.proc = null;
      for (const [, entry] of this.pending) {
        entry.reject(new Error(`BlenderCLI stream worker exited unexpectedly (code=${code}): ${this.stderrTail.join("").slice(-400)}`));
      }
      this.pending.clear();
    });

    // Load the persistent worker module into the shared Python namespace
    await this._send("run", [WORKER_SCRIPT.replace(/\\/g, "/")]);
    this.ready = true;
  }

  _send(cmd, args = []) {
    return new Promise((resolve, reject) => {
      if (!this.proc || !this.proc.stdin.writable) {
        return reject(new Error("BlenderCLI stream process is not running"));
      }
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      const payload = JSON.stringify({ id, cmd, args }) + "\n";
      this.proc.stdin.write(payload, "utf8");
    });
  }

  async renderShot(spec) {
    const task = async () => {
      if (!this.proc || !this.ready) {
        await this.start();
      }
      const normalized = {
        ...spec,
        model_path: path.resolve(spec.model_path || spec.modelPath),
        out_png: path.resolve(spec.out_png || spec.outPng),
      };
      const pyExpr = `vf_render_shot(json.loads(${JSON.stringify(JSON.stringify(normalized))}))`;
      const reply = await this._send("eval", [pyExpr]);
      return reply.result;
    };
    const next = this.queue.then(task, task);
    this.queue = next.catch(() => {});
    return next;
  }

  async renderSequence(specs = []) {
    const results = [];
    for (const spec of specs) {
      results.push(await this.renderShot(spec));
    }
    return results;
  }

  async close() {
    if (!this.proc) return;
    const p = this.proc;
    this.ready = false;
    this.proc = null;
    await new Promise((resolve) => {
      p.once("exit", resolve);
      try {
        p.stdin.end();
      } catch {
        resolve();
      }
      setTimeout(() => {
        try { p.kill(); } catch {}
        resolve();
      }, 3000);
    });
  }
}
