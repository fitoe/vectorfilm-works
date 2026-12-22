/**
 * 3-Way Pure-Vector vs Hybrid Zoom Comparison HTML Page
 * (`framework/tools/compare3-page-html.mjs`)
 */
export const COMPARE3_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>VectorFilm 三路对比：原生 3D→SVG vs Rust 矢量化 vs 2D 混合</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", "Microsoft YaHei", sans-serif; background: #0d1017; color: #e8ecf4; padding: 18px 22px; }
  .top { display: flex; justify-content: space-between; align-items: center; max-width: 1520px; margin: 0 auto 14px; gap: 12px; flex-wrap: wrap; }
  .top h1 { margin: 0; font-size: 18px; }
  .nav { display: flex; gap: 8px; }
  .nav a, button { color: #e8ecf4; background: #212a3d; text-decoration: none; font-size: 13px; border: 1px solid #35425e; padding: 6px 12px; border-radius: 8px; cursor: pointer; }
  button.active { background: #4c7cff; border-color: #6b93ff; font-weight: 600; }
  .toolbar { max-width: 1520px; margin: 0 auto 14px; background: #161b26; border: 1px solid #262f42; border-radius: 12px; padding: 10px 14px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .toolbar span { font-size: 13px; color: #9aa7c2; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; max-width: 1520px; margin: 0 auto 16px; }
  .card { background: #161b26; border: 1px solid #262f42; border-radius: 12px; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
  .card-title { font-size: 14px; font-weight: 700; }
  .meta { font-size: 12px; color: #8ec5ff; }
  .viewport { width: 100%; aspect-ratio: 16/9; border-radius: 8px; overflow: hidden; background: linear-gradient(180deg, #cce6ff 0%, #f5f2dc 70%, #86b38b 100%); position: relative; border: 1px solid #2d374c; }
  .viewport img { width: 100%; height: 100%; object-fit: contain; transform-origin: 50% 28%; transition: transform 0.2s ease; display: block; }
  .table-wrap { max-width: 1520px; margin: 0 auto; background: #161b26; border: 1px solid #262f42; border-radius: 12px; padding: 14px 18px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid #242c3e; }
  th { color: #8e9bb5; }
  .win { color: #7ef2ba; font-weight: 600; }
</style>
</head>
<body>
  <div class="top">
    <h1>三路实测对比：Blender 原生 3D→SVG vs Rust 赛璐璐矢量化 vs 2D 混合位图</h1>
    <div class="nav">
      <a href="/compare">10秒动态对比</a>
      <a href="/">单帧调试台</a>
    </div>
  </div>

  <div class="toolbar">
    <span>镜头切换：</span>
    <button id="shotFS" class="active">全身招手 (FS)</button>
    <button id="shotCU">惊讶特写 (CU)</button>
    <span style="margin-left:16px">同步放大看锯齿/五官细节：</span>
    <button class="zbtn active" data-z="1">100%</button>
    <button class="zbtn" data-z="2.2">220%（看脸部）</button>
    <button class="zbtn" data-z="3.8">380%（极限放大）</button>
  </div>

  <div class="grid">
    <div class="card">
      <div class="card-title">路子 A：Blender 5.4 原生 3D→SVG（零位图 Trace）</div>
      <div class="meta" id="metaA">加载中...</div>
      <div class="viewport"><img id="imgA" alt="Route A SVG" /></div>
    </div>
    <div class="card">
      <div class="card-title">路子 B：Blender 赛璐璐 → Rust 矢量化 SVG（100% 纯矢量）</div>
      <div class="meta" id="metaB">加载中...</div>
      <div class="viewport"><img id="imgB" alt="Route B SVG" /></div>
    </div>
    <div class="card">
      <div class="card-title">路子 C：Blender 透明关键帧 PNG（2D 混合）</div>
      <div class="meta" id="metaC">加载中...</div>
      <div class="viewport"><img id="imgC" alt="Route C PNG" /></div>
    </div>
  </div>

  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>实测维度</th>
          <th>路子 A：原生 3D→SVG（零 Trace）</th>
          <th>路子 B：赛璐璐 → Rust 纯矢量 SVG</th>
          <th>路子 C：透明关键帧 PNG（2D 混合）</th>
        </tr>
      </thead>
      <tbody id="tbody"></tbody>
    </table>
  </div>

<script>
let report = null, curShot = "fs", curZoom = 1.0;

function render() {
  if (!report) return;
  const d = report[curShot];
  const t = Date.now();
  document.getElementById("imgA").src = "/ab3/" + d.routeA.file + "?t=" + t;
  document.getElementById("imgB").src = "/ab3/" + d.routeB.file + "?t=" + t;
  document.getElementById("imgC").src = "/ab3/" + d.routeC.file + "?t=" + t;

  document.getElementById("metaA").textContent = \`纯矢量 SVG · \${d.routeA.size_kb} KB · \${d.routeA.total_ms}ms · \${d.routeA.tri_count} 三角面 + \${d.routeA.ink_strokes} 墨线\`;
  document.getElementById("metaB").textContent = \`纯矢量 SVG · \${d.routeB.size_kb} KB · \${d.routeB.total_ms}ms（Trace 仅 \${d.routeB.trace_ms}ms）· \${d.routeB.path_count} 条贝塞尔路径\`;
  document.getElementById("metaC").textContent = \`透明 PNG 位图 · \${d.routeC.size_kb} KB · \${d.routeC.total_ms}ms · 原生 EEVEE 赛璐璐 + Freestyle\`;

  document.getElementById("tbody").innerHTML = \`
    <tr><td>是否 100% 纯矢量</td><td class="win">是（原生 3D 投影，零位图）</td><td class="win">是（平滑三次贝塞尔路径）</td><td>否（透明位图）</td></tr>
    <tr><td>单帧文件体积</td><td>\${d.routeA.size_kb} KB（高模三角面多）</td><td class="win">\${d.routeB.size_kb} KB（最轻量）</td><td>\${d.routeC.size_kb} KB</td></tr>
    <tr><td>单帧生成耗时</td><td>\${d.routeA.total_ms} ms</td><td>\${d.routeB.total_ms} ms（Trace 仅 \${d.routeB.trace_ms}ms）</td><td class="win">\${d.routeC.total_ms} ms</td></tr>
    <tr><td>五官与纹理细节</td><td>纯平色材质，无腮红/瞳孔渐变贴图</td><td>保留大部分五官与腮红色块，微简化</td><td class="win">100% 保留画师原画贴图与墨线</td></tr>
    <tr><td>380% 极限放大清晰度</td><td class="win">无限锐利（无像素锯齿）</td><td class="win">无限锐利（平滑曲线无锯齿）</td><td>出现像素模糊/锯齿</td></tr>
  \`;
  applyZoom();
}

function applyZoom() {
  const origin = curShot === "cu" ? "50% 42%" : "50% 18%";
  for (const id of ["imgA", "imgB", "imgC"]) {
    const el = document.getElementById(id);
    el.style.transformOrigin = origin;
    el.style.transform = \`scale(\${curZoom})\`;
  }
}

document.getElementById("shotFS").onclick = () => {
  curShot = "fs";
  document.getElementById("shotFS").classList.add("active");
  document.getElementById("shotCU").classList.remove("active");
  render();
};
document.getElementById("shotCU").onclick = () => {
  curShot = "cu";
  document.getElementById("shotCU").classList.add("active");
  document.getElementById("shotFS").classList.remove("active");
  render();
};
document.querySelectorAll(".zbtn").forEach((b) => {
  b.onclick = () => {
    curZoom = Number(b.dataset.z);
    document.querySelectorAll(".zbtn").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    applyZoom();
  };
});

fetch("/ab3/report.json?t=" + Date.now()).then((r) => r.json()).then((j) => { report = j; render(); });
</script>
</body>
</html>`;
