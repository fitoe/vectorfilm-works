/**
 * Side-by-Side 10-Second A/B Comparison HTML Player
 * (`framework/tools/compare-page-html.mjs`)
 */
export const COMPARE_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>VectorFilm 10秒短片对比：有限动画 vs 2D 纸偶骨骼</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", "Microsoft YaHei", sans-serif; background: #0d1017; color: #e8ecf4; padding: 18px 22px; }
  .top { display: flex; justify-content: space-between; align-items: center; max-width: 1460px; margin: 0 auto 14px; }
  .top h1 { margin: 0; font-size: 18px; }
  .top a { color: #8ab4ff; text-decoration: none; font-size: 13px; border: 1px solid #2b354b; padding: 6px 12px; border-radius: 8px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; max-width: 1460px; margin: 0 auto 14px; }
  .card { background: #161b26; border: 1px solid #262f42; border-radius: 12px; padding: 12px; }
  .card-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .card-title { font-size: 14px; font-weight: 700; }
  .badge { font-size: 11px; padding: 3px 8px; border-radius: 99px; font-weight: 600; }
  .b1 { background: #263b5e; color: #8ec5ff; }
  .b2 { background: #1f4738; color: #7ef2ba; }
  canvas { width: 100%; aspect-ratio: 16/9; border-radius: 8px; display: block; background: #1b2230; }
  .controls { max-width: 1460px; margin: 0 auto 16px; background: #161b26; border: 1px solid #262f42; border-radius: 12px; padding: 12px 16px; display: flex; align-items: center; gap: 12px; }
  button { background: #252e42; color: #eef2fa; border: 1px solid #394663; border-radius: 8px; padding: 7px 14px; cursor: pointer; font-size: 13px; }
  button.primary { background: #4c7cff; border-color: #6b93ff; font-weight: 600; }
  input[type=range] { flex: 1; accent-color: #5b8cff; }
  .time { font-variant-numeric: tabular-nums; font-size: 13px; color: #b7c2d9; min-width: 115px; text-align: right; }
  .table-wrap { max-width: 1460px; margin: 0 auto; background: #161b26; border: 1px solid #262f42; border-radius: 12px; padding: 14px 18px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid #242c3e; }
  th { color: #8e9bb5; font-weight: 600; }
  .win { color: #7ef2ba; font-weight: 600; }
  .note { font-size: 12px; color: #95a2bd; margin-top: 8px; }
</style>
</head>
<body>
  <div class="top">
    <h1>VectorFilm 10 秒短片同步对比（同一剧本 · 同一 2D 背景 · 24fps 同步播放）</h1>
    <a href="/">← 返回单帧调试演示台</a>
  </div>

  <div class="grid">
    <div class="card">
      <div class="card-head">
        <span class="card-title">方案 1：日漫「有限动画」关键帧 + 2D 运镜/口型</span>
        <span class="badge b1" id="tag1">加载中...</span>
      </div>
      <canvas id="c1" width="960" height="540"></canvas>
    </div>
    <div class="card">
      <div class="card-head">
        <span class="card-title">方案 2：一次烘出 2D 纸偶（Live2D/Spine 思路）+ 纯 2D 骨骼</span>
        <span class="badge b2" id="tag2">加载中...</span>
      </div>
      <canvas id="c2" width="960" height="540"></canvas>
    </div>
  </div>

  <div class="controls">
    <button id="btnPlay" class="primary">暂停</button>
    <button id="btnRestart">从头同步播放</button>
    <button id="btnSlow">慢放 0.5x</button>
    <input id="scrub" type="range" min="0" max="10" step="0.02" value="0" />
    <span class="time" id="timeLabel">0.00s / 10.00s</span>
  </div>

  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>实测指标（真实本机数据）</th>
          <th>方案 1：日漫有限动画</th>
          <th>方案 2：2D 纸偶骨骼动画</th>
        </tr>
      </thead>
      <tbody id="benchBody">
        <tr><td colspan="3">正在加载实测基准数据...</td></tr>
      </tbody>
    </table>
    <div class="note">观察重点：重点看 0~3.5s（全身招手的流畅度 vs 真实透视）、3.5~7.0s（中近景说话口型与自然度）、7.0~10.0s（特写镜头转头与表情）。</div>
  </div>

<script>
const c1 = document.getElementById("c1").getContext("2d");
const c2 = document.getElementById("c2").getContext("2d");
const W = 960, H = 540, DUR = 10.0;

let playing = true, speed = 1.0, curT = 0, lastNow = performance.now();
let bench = null, opt1Imgs = {}, opt2Imgs = {}, pivots = null;

function loadImg(url) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = url + "?t=" + Date.now();
  });
}

function drawAnimeMeadowBg(ctx, t, camZoom, camPanX, camPanY) {
  ctx.save();
  ctx.translate(W / 2 + camPanX, H / 2 + camPanY);
  ctx.scale(camZoom, camZoom);
  ctx.translate(-W / 2, -H / 2);

  // Warm Ghibli-inspired anime sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#7ab8f5");
  sky.addColorStop(0.55, "#cbe7ff");
  sky.addColorStop(1, "#f7f3dd");
  ctx.fillStyle = sky;
  ctx.fillRect(-100, -100, W + 200, H + 200);

  // Soft sunlit clouds drifting gently
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 290 + t * (8 + i * 2)) % (W + 260)) - 130;
    const cy = 78 + (i % 2) * 34;
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.arc(cx + 38, cy - 10, 52, 0, Math.PI * 2);
    ctx.arc(cx + 82, cy + 4, 38, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant painterly hills
  ctx.fillStyle = "#8cb89f";
  ctx.beginPath();
  ctx.moveTo(-100, H);
  for (let x = -100; x <= W + 100; x += 40) {
    ctx.lineTo(x, 340 + Math.sin(x * 0.006 + 1.2) * 32);
  }
  ctx.lineTo(W + 100, H);
  ctx.fill();

  // Midground meadow
  ctx.fillStyle = "#5b9a68";
  ctx.beginPath();
  ctx.moveTo(-100, H);
  for (let x = -100; x <= W + 100; x += 40) {
    ctx.lineTo(x, 405 + Math.cos(x * 0.008) * 18);
  }
  ctx.lineTo(W + 100, H);
  ctx.fill();

  // Sunbeams
  const rayGrad = ctx.createLinearGradient(120, 0, 480, H);
  rayGrad.addColorStop(0, "rgba(255, 248, 210, 0.22)");
  rayGrad.addColorStop(1, "rgba(255, 248, 210, 0)");
  ctx.fillStyle = rayGrad;
  ctx.beginPath();
  ctx.moveTo(80, 0); ctx.lineTo(310, 0); ctx.lineTo(620, H); ctx.lineTo(290, H);
  ctx.fill();

  ctx.restore();
}

function drawPetalsAndSubtitles(ctx, t) {
  // Drifting sunlit petals / dust motes
  ctx.save();
  for (let i = 0; i < 14; i++) {
    const px = ((i * 83 + t * (28 + (i % 4) * 9)) % (W + 40)) - 20;
    const py = ((i * 59 + t * (16 + (i % 3) * 7) + Math.sin(t * 2 + i) * 14) % (H + 20)) - 10;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255, 232, 240, 0.85)" : "rgba(255, 250, 210, 0.72)";
    ctx.beginPath();
    ctx.ellipse(px, py, 4.5, 2.5, t * 1.4 + i, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtitle bar
  let sub = "";
  let shotTag = "";
  if (t < 3.5) { shotTag = "镜头 1 · 全身 (FS)"; sub = "“嗨！欢迎来到清晨的阳光草地！”"; }
  else if (t < 7.0) { shotTag = "镜头 2 · 中近景对话 (MCU)"; sub = "“看，两种纯 2D 动画方案正在同步为你演示效果呢。”"; }
  else { shotTag = "镜头 3 · 惊讶特写 (CU)"; sub = "“咦？前面林子里好像有什么东西在发光！”"; }

  ctx.fillStyle = "rgba(10, 14, 22, 0.62)";
  ctx.fillRect(14, 14, 178, 28);
  ctx.fillStyle = "#e8ecf4";
  ctx.font = "600 13px 'Segoe UI', 'Microsoft YaHei'";
  ctx.fillText(shotTag, 24, 33);

  ctx.fillStyle = "rgba(10, 14, 22, 0.68)";
  ctx.fillRect(120, H - 54, W - 240, 38);
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 17px 'Microsoft YaHei', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(sub, W / 2, H - 29);
  ctx.textAlign = "left";
  ctx.restore();
}

function renderOption1(t) {
  let key = "s1_wave_a", zoom = 1.0, panX = 0, panY = 0;
  if (t < 3.5) {
    const local = t / 3.5;
    zoom = 1.0 + local * 0.07;
    const step = Math.floor(t * 4.5) % 4;
    key = ["s1_wave_a", "s1_wave_b", "s1_wave_c", "s1_wave_b"][step];
  } else if (t < 7.0) {
    const local = (t - 3.5) / 3.5;
    zoom = 1.02 + local * 0.04;
    panX = -8 + local * 16;
    const beat = Math.floor((t - 3.5) * 6.5) % 8;
    key = beat === 6 ? "s2_talk_blink" : ["s2_talk_aa", "s2_talk_closed", "s2_talk_oh", "s2_talk_aa", "s2_talk_oh", "s2_talk_closed", "s2_talk_blink", "s2_talk_aa"][beat];
  } else {
    const local = (t - 7.0) / 3.0;
    zoom = 1.0 + local * 0.08;
    panY = local * 6;
    key = local < 0.48 ? "s3_cu_a" : "s3_cu_b";
  }

  drawAnimeMeadowBg(c1, t, zoom * 1.05, panX * 0.4, panY * 0.4);
  const im = opt1Imgs[key];
  if (im) {
    const breath = 1 + Math.sin(t * 2.6) * 0.005;
    c1.save();
    c1.translate(W / 2 + panX, H / 2 + panY);
    c1.scale(zoom * breath, zoom * breath);
    c1.drawImage(im, -W / 2, -H / 2, W, H);
    c1.restore();
  }
  drawPetalsAndSubtitles(c1, t);
}

function drawPartRotated(ctx, img, pivotX, pivotY, angleRad, scaleX = 1, scaleY = 1) {
  if (!img) return;
  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate(angleRad);
  ctx.scale(scaleX, scaleY);
  ctx.drawImage(img, -pivotX, -pivotY, W, H);
  ctx.restore();
}

function renderOption2(t) {
  if (!pivots) return;
  // Camera framing matching FS -> MCU -> CU using pure 2D camera zoom & pan
  let camZoom = 1.0, camPanX = 0, camPanY = 0;
  let headKey = "head_happy";
  let armRRot = 0, armLRot = 0, torsoRot = 0, headRot = 0, breatheY = Math.sin(t * 2.6) * 2.2;

  if (t < 3.5) {
    const local = t / 3.5;
    camZoom = 1.0 + local * 0.07;
    headKey = "head_happy";
    // Continuous 60fps smooth wave!
    armRRot = 1.95 + Math.sin(t * 8.5) * 0.34;
    armLRot = -0.08 + Math.sin(t * 2.2) * 0.05;
    torsoRot = Math.sin(t * 2.2) * 0.025;
    headRot = Math.sin(t * 3.0) * 0.06;
  } else if (t < 7.0) {
    const local = (t - 3.5) / 3.5;
    // Zoom into upper body (MCU)
    camZoom = 1.82 + local * 0.06;
    camPanY = 148;
    camPanX = -10 + local * 20;
    const flap = Math.floor(t * 7.5) % 2 === 0;
    headKey = flap ? "head_happy_open" : "head_happy";
    armRRot = 0.55 + Math.sin(t * 5.2) * 0.16;
    armLRot = -0.14 - Math.sin(t * 4.0) * 0.08;
    torsoRot = Math.sin(t * 2.6) * 0.02;
    headRot = Math.sin(t * 4.2) * 0.055;
  } else {
    const local = (t - 7.0) / 3.0;
    // Zoom into face (CU)
    camZoom = 2.65 + local * 0.12;
    camPanY = 360;
    headKey = "head_surprised";
    armRRot = 0.25 + Math.sin(t * 3.0) * 0.04;
    armLRot = -0.22 - Math.sin(t * 3.0) * 0.04;
    torsoRot = -0.02 + local * 0.04;
    headRot = -0.07 + local * 0.12;
  }

  drawAnimeMeadowBg(c2, t, 1.02 + (camZoom - 1) * 0.15, camPanX * 0.12, camPanY * 0.06);

  c2.save();
  c2.translate(W / 2 + camPanX, H / 2 + camPanY);
  c2.scale(camZoom, camZoom);
  c2.translate(-W / 2, -H / 2);

  // Hierarchical 2D puppet rig around exact Blender-baked pixel pivots!
  const [hx, hy] = pivots.hips;
  const [nx, ny] = pivots.neck;
  const [lsx, lsy] = pivots.l_shoulder;
  const [rsx, rsy] = pivots.r_shoulder;

  // 1. Legs (grounded)
  if (opt2Imgs.legs) c2.drawImage(opt2Imgs.legs, 0, 0, W, H);

  // 2. Upper body hierarchy (pivoted at hips with breathing & torso sway)
  c2.save();
  c2.translate(hx, hy + breatheY);
  c2.rotate(torsoRot);
  c2.translate(-hx, -hy);

  // 2a. Arms tucked behind T-shirt sleeves (hides shoulder joint seamlessly!)
  drawPartRotated(c2, opt2Imgs.arm_r, rsx, rsy, armRRot);
  drawPartRotated(c2, opt2Imgs.arm_l, lsx, lsy, armLRot);

  // 2b. Torso (T-shirt + shorts)
  if (opt2Imgs.torso) c2.drawImage(opt2Imgs.torso, 0, 0, W, H);

  // 2c. Head (pivoted at neck)
  drawPartRotated(c2, opt2Imgs[headKey], nx, ny, headRot);

  c2.restore();
  c2.restore();

  drawPetalsAndSubtitles(c2, t);
}

function tick(now) {
  const dt = Math.min(0.1, (now - lastNow) / 1000);
  lastNow = now;
  if (playing && bench) {
    curT = (curT + dt * speed) % DUR;
    document.getElementById("scrub").value = curT.toFixed(2);
  }
  document.getElementById("timeLabel").textContent = curT.toFixed(2) + "s / 10.00s";
  if (bench) {
    renderOption1(curT);
    renderOption2(curT);
  }
  requestAnimationFrame(tick);
}

async function init() {
  const res = await fetch("/ab/benchmark.json?t=" + Date.now());
  bench = await res.json();
  pivots = bench.option2.pivots;

  // Preload Option 1 keyframes
  await Promise.all(bench.option1.frames.map(async (f) => {
    opt1Imgs[f.id] = await loadImg("/ab/option1-limited/" + f.file);
  }));
  // Preload Option 2 2D puppet parts
  await Promise.all(Object.entries(bench.option2.parts).map(async ([k, file]) => {
    opt2Imgs[k] = await loadImg("/ab/option2-puppet/" + file);
  }));

  document.getElementById("tag1").textContent = \`9 关键帧 · \${(bench.option1.film_10s_render_ms/1000).toFixed(1)}s · \${bench.option1.asset_size_kb} KB\`;
  document.getElementById("tag2").textContent = \`8 部件 · 拍片 \${bench.option2.film_10s_render_ms}ms · \${bench.option2.asset_size_kb} KB\`;

  document.getElementById("benchBody").innerHTML = \`
    <tr><td>一次性建角烘焙耗时</td><td class="win">0 秒（直接开拍）</td><td>\${(bench.option2.bake_ms/1000).toFixed(1)} 秒（仅建角时执行 1 次）</td></tr>
    <tr><td>本次 10 秒短片出片耗时</td><td>\${(bench.option1.film_10s_render_ms/1000).toFixed(1)} 秒（调 Blender 9 次）</td><td class="win">\${bench.option2.film_10s_render_ms} 毫秒（0 次调 Blender，实时 60fps）</td></tr>
    <tr><td>推算 3 分钟完整短片出片耗时</td><td>约 \${Math.round(bench.option1.extrapolated_3min_sec/60)} 分钟（\${bench.option1.extrapolated_3min_sec} 秒）</td><td class="win">< 5 秒（纯 2D 实时骨骼合成）</td></tr>
    <tr><td>素材磁盘体积（960×540 RGBA）</td><td>\${bench.option1.asset_size_kb} KB（随镜头数线性增长）</td><td class="win">\${bench.option2.asset_size_kb} KB（整部片子复用 1 套，恒定不变）</td></tr>
    <tr><td>镜头透视与画质</td><td class="win">任意 3D 机位/真特写高清无锯齿、零接缝</td><td>放大特写(CU)会轻微糊、仅正面 2D 平面、大幅抬手有纸偶感</td></tr>
    <tr><td>动作流畅度</td><td>日漫“拍二/拍三”停帧感，靠切换关键姿势</td><td class="win">全程 60fps 丝滑连续摆动、呼吸、招手</td></tr>
  \`;
  requestAnimationFrame(tick);
}

document.getElementById("btnPlay").onclick = () => {
  playing = !playing;
  document.getElementById("btnPlay").textContent = playing ? "暂停" : "继续播放";
};
document.getElementById("btnRestart").onclick = () => { curT = 0; playing = true; document.getElementById("btnPlay").textContent = "暂停"; };
document.getElementById("btnSlow").onclick = () => {
  speed = speed === 1.0 ? 0.5 : 1.0;
  document.getElementById("btnSlow").textContent = speed === 1.0 ? "慢放 0.5x" : "恢复 1.0x";
};
document.getElementById("scrub").oninput = (e) => {
  playing = false;
  document.getElementById("btnPlay").textContent = "继续播放";
  curT = Number(e.target.value);
};

init();
</script>
</body>
</html>`;
