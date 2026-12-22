#!/usr/bin/env node
/**
 * VectorFilm Blender 4.2.9 LTS 3D -> 2D Anime Demo Server (`http://127.0.0.1:7899`)
 * (`framework/tools/blender-demo-server.mjs`)
 *
 * Interactive local demo showcase for real 54-bone VRM -> Blender EEVEE 2-Step Cel +
 * Freestyle Ink Line Art 2D rendering:
 *  - Instant playback of pre-rendered 12-frame 360° turntable & animation (with transparent alpha over selectable 2D backgrounds)
 *  - Live custom render endpoint (`/api/render-live`) calling headless Blender 4.2.9 LTS on demand
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BlenderStreamWorker } from "../blender/blender-stream-client.mjs";
import { COMPARE_HTML } from "./compare-page-html.mjs";
import { COMPARE3_HTML } from "./compare3-page-html.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKS_ROOT = path.resolve(__dirname, "..", "..");
const DEMO_DIR = path.join(WORKS_ROOT, "outputs", "blender-demo");
const AB_DIR = path.join(WORKS_ROOT, "outputs", "ab-compare-10s");
const AB3_DIR = path.join(WORKS_ROOT, "outputs", "ab-compare-3routes");
const DEFAULT_VRM = path.join(WORKS_ROOT, "assets", "vrm", "sample_vrm1.vrm");
const PORT = Number(process.env.VF_BLENDER_DEMO_PORT || 7899);

const streamWorker = new BlenderStreamWorker();
let activeRender = false;

const HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>VectorFilm · Blender 3D→2D 商业动画演示台</title>
<style>
  * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  body { margin: 0; background: #11141b; color: #eceff4; display: flex; height: 100vh; overflow: hidden; }
  .viewport { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative; padding: 24px; }
  .canvas-box { width: 960px; max-width: 100%; aspect-ratio: 16 / 9; border-radius: 14px; overflow: hidden; position: relative; box-shadow: 0 24px 64px rgba(0,0,0,0.55); border: 1px solid #2b3346; transition: background 0.3s; }
  .bg-studio { background: radial-gradient(circle at 50% 35%, #faf7f2 0%, #e7dfd1 100%); }
  .bg-forest { background: linear-gradient(180deg, #1b3847 0%, #3a6b6c 52%, #24453a 100%); }
  .bg-palace { background: linear-gradient(180deg, #1f1b38 0%, #423466 58%, #2a223d 100%); }
  .bg-checker { background: repeating-conic-gradient(#d8dce6 0% 25%, #f2f4f8 0% 50%) 50% / 24px 24px; }
  .canvas-box img { width: 100%; height: 100%; object-fit: contain; display: block; }
  .pill { position: absolute; top: 14px; left: 16px; background: rgba(17,20,27,0.82); backdrop-filter: blur(8px); padding: 7px 14px; border-radius: 999px; font-size: 12px; color: #c4d0e6; border: 1px solid rgba(255,255,255,0.1); }
  .pill b { color: #f6c453; }
  .panel { width: 340px; background: #181c26; border-left: 1px solid #283042; padding: 20px; overflow-y: auto; display: flex; flex-direction: column; gap: 15px; }
  h2 { margin: 0; font-size: 16px; color: #f6c453; }
  .sub { font-size: 12px; color: #8c99b0; line-height: 1.5; margin-top: -8px; }
  .group { background: #12151e; border: 1px solid #242b3b; border-radius: 10px; padding: 13px; display: flex; flex-direction: column; gap: 10px; }
  .group-title { font-size: 12px; font-weight: 600; color: #9db0ce; text-transform: uppercase; letter-spacing: 0.4px; }
  .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13px; }
  input[type=range] { width: 100%; accent-color: #f6c453; }
  select, button { background: #232a3a; color: #eceff4; border: 1px solid #37425a; border-radius: 7px; padding: 8px 11px; font-size: 13px; cursor: pointer; }
  button.primary { background: #f6c453; color: #11141b; border-color: #f6c453; font-weight: 600; }
  button:disabled { opacity: 0.5; cursor: wait; }
  .status { font-size: 12px; color: #8c99b0; line-height: 1.5; }
</style>
</head>
<body>
  <div class="viewport">
    <div id="stageBox" class="canvas-box bg-studio">
      <div class="pill"><b>Blender 4.2.9 LTS</b> · 真实 54 骨骼 VRM → 2D 赛璐璐 + Freestyle 墨线</div>
      <img id="frameImg" src="/frames/frame_00.png" alt="Blender 2D Cel Frame" />
    </div>
  </div>
  <div class="panel">
    <h2>3D → 2D 商业动画演示台</h2>
    <div class="sub">使用真实 VRM 角色经无头 Blender 渲染透明通道 2D 赛璐璐帧，彻底告别手写木偶感。</div>

    <div class="group">
      <div class="group-title">1. 预渲染 360° 演示序列（实时流畅）</div>
      <div class="row">
        <button id="btnPlay" class="primary" style="flex:1">暂停播放</button>
        <button id="btnStep" style="flex:1">下一帧</button>
      </div>
      <div class="row"><span>当前帧</span><strong id="frameLabel">0 / 12 (Yaw -180°)</strong></div>
      <input id="scrub" type="range" min="0" max="11" value="0" />
      <div class="row">
        <span>2D 合成背景</span>
        <select id="bgSelect">
          <option value="bg-studio" selected>暖白绘本棚拍</option>
          <option value="bg-forest">幽暗森林渐变</option>
          <option value="bg-palace">紫金王宫大殿</option>
          <option value="bg-checker">透明 Alpha 棋盘格</option>
        </select>
      </div>
    </div>

    <div class="group">
      <div class="group-title">2. Blender 实时按需重渲（约 6~8 秒）</div>
      <div class="row"><span>视角 Yaw</span><strong id="yawLabel">18°</strong></div>
      <input id="yaw" type="range" min="-180" max="180" value="18" />
      <div class="row"><span>俯仰 Pitch</span><strong id="pitchLabel">3°</strong></div>
      <input id="pitch" type="range" min="-20" max="30" value="3" />
      <div class="row">
        <span>角色动作姿态</span>
        <select id="pose">
          <option value="gesture" selected>说话手势 (Gesture)</option>
          <option value="relaxed">自然垂手 (Relaxed)</option>
          <option value="wave">挥手打招呼 (Wave)</option>
          <option value="bow">躬身行礼 (Bow)</option>
        </select>
      </div>
      <div class="row"><span>角色表情</span>
        <select id="expr">
          <option value="neutral">平静 (neutral)</option>
          <option value="happy" selected>开心 (happy)</option>
          <option value="surprised">惊讶 (surprised)</option>
          <option value="sad">悲伤 (sad)</option>
          <option value="angry">生气 (angry)</option>
          <option value="relaxed">放松 (relaxed)</option>
        </select>
      </div>
      <div class="row"><span>电影景别</span>
        <select id="shotSize">
          <option value="FS" selected>全身 (FS)</option>
          <option value="MS">中景 (MS)</option>
          <option value="MCU">中近景 (MCU)</option>
          <option value="CU">面部特写 (CU)</option>
        </select>
      </div>
      <div class="row"><span>墨线粗细</span><strong id="thickLabel">1.35px</strong></div>
      <input id="thick" type="range" min="0.6" max="3.0" step="0.15" value="1.35" />
      <button id="btnRender" class="primary">BlenderCLI 5.4 常驻流式秒渲染</button>
    </div>

    <div class="status" id="status">正在加载 12 帧演示序列...</div>
  </div>
<script>
const $ = (id) => document.getElementById(id);
let frames = [];
let idx = 0;
let playing = true;
let liveMode = false;

async function init() {
  const res = await fetch("/frames/manifest.json");
  const data = await res.json();
  frames = data.frames || [];
  $("scrub").max = Math.max(0, frames.length - 1);
  // Preload all 12 frames for zero-flicker playback
  for (const f of frames) { const im = new Image(); im.src = "/frames/" + f.file; }
  showFrame(0);
  $("status").textContent = \`已加载 \${frames.length} 帧透明通道 2D 赛璐璐序列（960×540），支持 360° 流畅旋转与自定义实时重渲。\`;
}

function showFrame(i) {
  if (!frames.length) return;
  liveMode = false;
  idx = (i + frames.length) % frames.length;
  const f = frames[idx];
  $("frameImg").src = "/frames/" + f.file;
  $("scrub").value = idx;
  $("frameLabel").textContent = \`\${idx + 1} / \${frames.length} (Yaw \${f.yaw}°)\`;
}

$("btnPlay").onclick = () => {
  playing = !playing;
  $("btnPlay").textContent = playing ? "暂停播放" : "继续播放";
};
$("btnStep").onclick = () => { playing = false; $("btnPlay").textContent = "继续播放"; showFrame(idx + 1); };
$("scrub").oninput = () => { playing = false; $("btnPlay").textContent = "继续播放"; showFrame(Number($("scrub").value)); };
$("bgSelect").onchange = () => { $("stageBox").className = "canvas-box " + $("bgSelect").value; };
$("yaw").oninput = () => { $("yawLabel").textContent = $("yaw").value + "°"; };
$("pitch").oninput = () => { $("pitchLabel").textContent = $("pitch").value + "°"; };
$("thick").oninput = () => { $("thickLabel").textContent = $("thick").value + "px"; };

$("btnRender").onclick = async () => {
  playing = false;
  $("btnPlay").textContent = "继续播放";
  $("btnRender").disabled = true;
  $("status").textContent = "正在通过 BlenderCLI 5.4 常驻 --stream 进程渲染...";
  const t0 = performance.now();
  try {
    const qs = new URLSearchParams({
      yaw: $("yaw").value,
      pitch: $("pitch").value,
      pose: $("pose").value,
      expr: $("expr").value,
      shotSize: $("shotSize").value,
      thick: $("thick").value,
    });
    const res = await fetch("/api/render-live?" + qs.toString());
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || "Render failed");
    liveMode = true;
    $("frameImg").src = "/frames/live.png?t=" + Date.now();
    $("frameLabel").textContent = \`实时渲染 (Yaw \${$("yaw").value}°, \${$("pose").value}, \${$("expr").value}, \${$("shotSize").value})\`;
    $("status").textContent = \`BlenderCLI 5.4 流式渲染完成，耗时 \${((performance.now() - t0) / 1000).toFixed(2)} 秒（\${data.model_cached ? "模型命中内存缓存" : "首次冷加载"}）。\`;
  } catch (e) {
    $("status").textContent = "渲染失败：" + e.message;
  } finally {
    $("btnRender").disabled = false;
  }
};

setInterval(() => {
  if (playing && !liveMode && frames.length > 0) showFrame(idx + 1);
}, 240);

init();
</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (url.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(HTML);
    return;
  }
  if (url.pathname === "/compare") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(COMPARE_HTML);
    return;
  }
  if (url.pathname === "/compare3") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(COMPARE3_HTML);
    return;
  }
  if (url.pathname.startsWith("/ab3/")) {
    const rel = url.pathname.slice(5).replace(/\.\./g, "");
    const fp = path.join(AB3_DIR, rel);
    if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ctype = rel.endsWith(".json") ? "application/json; charset=utf-8" : rel.endsWith(".svg") ? "image/svg+xml; charset=utf-8" : "image/png";
    res.writeHead(200, { "Content-Type": ctype, "Cache-Control": "no-cache" });
    fs.createReadStream(fp).pipe(res);
    return;
  }
  if (url.pathname.startsWith("/ab/")) {
    const rel = url.pathname.slice(4).replace(/\.\./g, "");
    const fp = path.join(AB_DIR, rel);
    if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ctype = rel.endsWith(".json") ? "application/json; charset=utf-8" : "image/png";
    res.writeHead(200, { "Content-Type": ctype, "Cache-Control": "no-cache" });
    fs.createReadStream(fp).pipe(res);
    return;
  }
  if (url.pathname.startsWith("/frames/")) {
    const rel = path.basename(url.pathname);
    const fp = path.join(DEMO_DIR, rel);
    if (!fs.existsSync(fp)) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ctype = rel.endsWith(".json") ? "application/json; charset=utf-8" : "image/png";
    res.writeHead(200, { "Content-Type": ctype, "Cache-Control": "no-cache" });
    fs.createReadStream(fp).pipe(res);
    return;
  }
  if (url.pathname === "/api/render-live") {
    if (activeRender) {
      res.writeHead(429, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "Blender is busy rendering another frame" }));
      return;
    }
    activeRender = true;
    streamWorker.renderShot({
      model_path: DEFAULT_VRM,
      out_png: path.join(DEMO_DIR, "live.png"),
      width: 960,
      height: 540,
      yaw: Number(url.searchParams.get("yaw") ?? 18),
      pitch: Number(url.searchParams.get("pitch") ?? 3),
      pose: String(url.searchParams.get("pose") || "gesture"),
      expression: String(url.searchParams.get("expr") || "happy"),
      expression_weight: 0.9,
      shot_size: String(url.searchParams.get("shotSize") || "FS"),
      line_thickness: Number(url.searchParams.get("thick") ?? 1.35),
      transparent: true,
    }).then((info) => {
      activeRender = false;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, file: "/frames/live.png", ...info }));
    }).catch((err) => {
      activeRender = false;
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: String(err.message || err) }));
    });
    return;
  }
  res.writeHead(404);
  res.end("Not found");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[VF-BlenderDemoServer] Running at http://127.0.0.1:${PORT}`);
});
