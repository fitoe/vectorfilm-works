#!/usr/bin/env node
/**
 * VF-LookDev Lab — Route 3 Interactive Experiment Server (`http://127.0.0.1:7888`)
 * (`framework/tools/lookdev-lab-server.mjs`)
 *
 * Combines:
 *   - Route 1: Welded Half-Edge 3D -> 2D Pure-Vector Projection (0 UV seams, 0 glass shards, true 360° ears/hair/cel-shading)
 *   - Route 2: Artist-Grade 5-Finger SVG Vector Hand Pose Atlas attached to exact 3D wrist sockets!
 */
import http from "node:http";
import * as THREE from "three";
import { projectUntextured3DCharacterToPure2D } from "../rig3d/half-edge-3d-projector.mjs";
import { VECTOR_HAND_POSES } from "../rig3d/vector-hand-atlas.mjs";

const PORT = Number(process.env.VF_LAB_PORT || 7888);

const PALETTES = {
  nordic_princess: { bodice: 0x244a8a, skirt: 0xecba44, hair: 0x221c2a, bow: 0xd83248, skin: 0xfff0e4, collar: 0xf8f4ec },
  royal_queen:     { bodice: 0x6e1a36, skirt: 0x2e1226, hair: 0x1a1420, bow: 0xe6b848, skin: 0xfcece4, collar: 0xd8c698 },
  forest_huntsman: { bodice: 0x345242, skirt: 0x48382a, hair: 0x5c3e26, bow: 0x8a5a32, skin: 0xf6dcc8, collar: 0x7c6244 },
  dwarf_artisan:   { bodice: 0xb84a39, skirt: 0x526478, hair: 0xd8d2c6, bow: 0xe8b44c, skin: 0xf8dec8, collar: 0xe6d2b4 },
};

function buildRoute3Character({
  paletteKey = "nordic_princess",
  action = "gesture",
  phase = 0,
  handL = "open_palm",
  handR = "pointing",
  yawDeg = 16,
  pitchDeg = 4,
  weldSeams = true,
}) {
  const pal = PALETTES[paletteKey] || PALETTES.nordic_princess;
  const root = new THREE.Group();
  const mat = (hex) => new THREE.MeshBasicMaterial({ color: hex });
  const addMesh = (parent, geom, hex, name, pos = [0, 0, 0], rot = [0, 0, 0], extra = {}) => {
    const m = new THREE.Mesh(geom, mat(hex));
    m.name = name;
    m.position.set(...pos);
    m.rotation.set(...rot.map((d) => THREE.MathUtils.degToRad(d)));
    m.userData = extra;
    parent.add(m);
    return m;
  };

  const s = Math.sin(phase * Math.PI * 2);
  const c = Math.cos(phase * Math.PI * 2);

  let armLRot = [8, 0, 16];
  let armRRot = [-18, 10, -24];
  let foreLRot = [-24, 0, 8];
  let foreRRot = [-46, 0, -12];
  let headRot = [s * 3, c * 8, s * 2];
  let stride = 0;

  if (action === "idle") {
    armLRot = [4 + s * 4, 0, 14];
    armRRot = [4 - s * 4, 0, -14];
    foreLRot = [-16 - s * 4, 0, 6];
    foreRRot = [-16 + s * 4, 0, -6];
  } else if (action === "gesture") {
    armLRot = [-36 + s * 10, -10, 30];
    armRRot = [-32 - s * 12, 12, -28];
    foreLRot = [-50 + c * 10, 0, 14];
    foreRRot = [-44 - c * 12, 0, -12];
  } else if (action === "walk") {
    stride = s;
    armLRot = [28 * s, 0, 12];
    armRRot = [-28 * s, 0, -12];
    foreLRot = [-20 - 10 * Math.max(0, -s), 0, 0];
    foreRRot = [-20 - 10 * Math.max(0, s), 0, 0];
    headRot = [0, -8 + s * 4, 0];
  } else if (action === "raise") {
    armLRot = [-110 + s * 8, 0, 26];
    armRRot = [-115 - s * 8, 0, -26];
    foreLRot = [-25, 0, 10];
    foreRRot = [-25, 0, -10];
  }

  // Flared pleated gown / tunic
  const skirtPts = [
    new THREE.Vector2(0.01, 0.04),
    new THREE.Vector2(0.41, 0.04),
    new THREE.Vector2(0.35, 0.36),
    new THREE.Vector2(0.24, 0.70),
    new THREE.Vector2(0.14, 0.88),
    new THREE.Vector2(0.01, 0.88),
  ];
  addMesh(root, new THREE.LatheGeometry(skirtPts, 24), pal.skirt, "gown_skirt");
  addMesh(root, new THREE.SphereGeometry(0.06, 12, 10), 0x44242a, "boot_l", [-0.10, 0.05, 0.04 + stride * 0.14]);
  addMesh(root, new THREE.SphereGeometry(0.06, 12, 10), 0x44242a, "boot_r", [0.10, 0.05, 0.04 - stride * 0.14]);

  // Fitted bodice + collar + neck
  const bodicePts = [
    new THREE.Vector2(0.01, 0.85),
    new THREE.Vector2(0.14, 0.86),
    new THREE.Vector2(0.17, 1.18),
    new THREE.Vector2(0.12, 1.32),
    new THREE.Vector2(0.01, 1.32),
  ];
  addMesh(root, new THREE.LatheGeometry(bodicePts, 20), pal.bodice, "bodice");
  addMesh(root, new THREE.CylinderGeometry(0.155, 0.12, 0.085, 18), pal.collar, "collar", [0, 1.33, -0.02], [12, 0, 0]);
  addMesh(root, new THREE.CylinderGeometry(0.052, 0.062, 0.12, 14), pal.skin, "neck", [0, 1.36, 0]);

  // Head Group (3D continuous ears, hair volume, bow, face)
  const headGrp = new THREE.Group();
  headGrp.position.set(0, 1.54, 0);
  headGrp.rotation.set(...headRot.map((d) => THREE.MathUtils.degToRad(d)));
  root.add(headGrp);

  const hairBack = new THREE.SphereGeometry(0.228, 20, 18);
  hairBack.scale(1.06, 1.12, 0.96);
  addMesh(headGrp, hairBack, pal.hair, "hair_back", [0, -0.02, -0.058]);

  const headGeom = new THREE.SphereGeometry(0.184, 20, 18);
  headGeom.scale(0.96, 1.06, 0.96);
  addMesh(headGrp, headGeom, pal.skin, "head_base", [0, 0, 0.01]);

  const earGeom = new THREE.SphereGeometry(0.036, 12, 10);
  earGeom.scale(0.65, 1.15, 0.7);
  addMesh(headGrp, earGeom, pal.skin, "ear_l", [-0.174, -0.02, -0.01]);
  addMesh(headGrp, earGeom, pal.skin, "ear_r", [0.174, -0.02, -0.01]);

  const bangsGeom = new THREE.SphereGeometry(0.194, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.48);
  addMesh(headGrp, bangsGeom, pal.hair, "hair_bangs", [0, 0.024, 0.014], [-16, 0, 0]);

  const bowGeom = new THREE.SphereGeometry(0.052, 12, 10);
  bowGeom.scale(1.5, 0.8, 0.7);
  addMesh(headGrp, bowGeom, pal.bow, "bow_l", [-0.07, 0.21, 0.02], [0, 0, 18]);
  addMesh(headGrp, bowGeom, pal.bow, "bow_r", [0.07, 0.21, 0.02], [0, 0, -18]);
  addMesh(headGrp, new THREE.SphereGeometry(0.030, 10, 10), pal.bow, "bow_knot", [0, 0.205, 0.035]);

  const eyeGeom = new THREE.SphereGeometry(0.025, 12, 10);
  eyeGeom.scale(1.0, 1.16, 0.5);
  addMesh(headGrp, eyeGeom, 0x261a2e, "eye_l", [-0.068, 0.01, 0.168], [0, 0, 0], { noCelShadow: true, strokeWidth: 0 });
  addMesh(headGrp, eyeGeom, 0x261a2e, "eye_r", [0.068, 0.01, 0.168], [0, 0, 0], { noCelShadow: true, strokeWidth: 0 });
  const lipGeom = new THREE.SphereGeometry(0.021, 10, 8);
  lipGeom.scale(1.5, 0.65, 0.5);
  addMesh(headGrp, lipGeom, 0xd43852, "mouth", [0, -0.078, 0.168], [0, 0, 0], { noCelShadow: true, strokeWidth: 0 });

  // Articulated 3D Arms with exact 3D Wrist Socket Markers (for Route 2 5-finger SVG hands!)
  const wristSockets = {};
  const buildArm = (side, shRot, elRot, handPoseName) => {
    const sgn = side === "l" ? -1 : 1;
    const shGrp = new THREE.Group();
    shGrp.position.set(sgn * 0.185, 1.24, 0);
    shGrp.rotation.set(...shRot.map((d) => THREE.MathUtils.degToRad(d)));
    root.add(shGrp);

    const puff = new THREE.SphereGeometry(0.084, 16, 12);
    puff.scale(0.95, 1.15, 0.95);
    addMesh(shGrp, puff, pal.bodice, `puff_${side}`, [0, -0.06, 0]);
    addMesh(shGrp, new THREE.CylinderGeometry(0.041, 0.035, 0.22, 14), pal.skin, `uarm_${side}`, [0, -0.18, 0]);

    const elGrp = new THREE.Group();
    elGrp.position.set(0, -0.28, 0);
    elGrp.rotation.set(...elRot.map((d) => THREE.MathUtils.degToRad(d)));
    shGrp.add(elGrp);

    addMesh(elGrp, new THREE.CylinderGeometry(0.033, 0.025, 0.22, 14), pal.skin, `farm_${side}`, [0, -0.11, 0]);

    // 3D wrist & elbow markers for exact 2D hand placement & orientation!
    const wristMarker = new THREE.Object3D();
    wristMarker.position.set(0, -0.22, 0);
    elGrp.add(wristMarker);

    const elbowMarker = new THREE.Object3D();
    elbowMarker.position.set(0, 0, 0);
    elGrp.add(elbowMarker);

    wristSockets[side] = { wristMarker, elbowMarker, handPoseName, sgn };
  };

  buildArm("l", armLRot, foreLRot, handL);
  buildArm("r", armRRot, foreRRot, handR);

  // Project welded 3D body -> clean 2D cubic-Bézier layers
  const width = 460;
  const height = 460;
  const proj = projectUntextured3DCharacterToPure2D(root, {
    width,
    height,
    yawDeg,
    pitchDeg,
    cameraDistance: 3.25,
    weldSeams,
  });

  // Project 3D wrist sockets using the EXACT same camera to attach Route 2 5-finger SVG hands!
  const yawRad = THREE.MathUtils.degToRad(yawDeg);
  const pitchRad = THREE.MathUtils.degToRad(pitchDeg);
  const dist = 3.25;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(
    Math.sin(yawRad) * Math.cos(pitchRad) * dist,
    1.02 + Math.sin(pitchRad) * dist,
    Math.cos(yawRad) * Math.cos(pitchRad) * dist
  );
  camera.lookAt(0, 0.92, 0);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  const projPt = (obj) => {
    const v = new THREE.Vector3();
    obj.getWorldPosition(v);
    const ndc = v.project(camera);
    return [ndc.x * (width * 0.5), -((ndc.y * 0.5 + 0.5) * height), ndc.z];
  };

  const skinRgba = [(pal.skin >> 16) & 255, (pal.skin >> 8) & 255, pal.skin & 255, 255];
  const skinOut = [132, 92, 86, 235];
  const hands = [];

  for (const [side, info] of Object.entries(wristSockets)) {
    const wp = projPt(info.wristMarker);
    const ep = projPt(info.elbowMarker);
    const angDeg = Math.atan2(wp[1] - ep[1], wp[0] - ep[0]) * (180 / Math.PI) - 90;
    const handDef = VECTOR_HAND_POSES[info.handPoseName] || VECTOR_HAND_POSES.relaxed;
    hands.push({
      side,
      x: Number(wp[0].toFixed(2)),
      y: Number(wp[1].toFixed(2)),
      z: wp[2],
      rotDeg: Number(angDeg.toFixed(1)),
      flipX: info.sgn,
      baseD: handDef.baseD,
      creaseD: handDef.creaseD,
      fill: skinRgba,
      stroke: skinOut,
    });
  }

  return {
    partCount: proj.partCount,
    layers: proj.layers,
    hands,
  };
}

const HTML_PAGE = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>VectorFilm Route 3 Look-Dev Lab (3D Welded Half-Edge + 5-Finger SVG Hands)</title>
<style>
  * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  body { margin: 0; background: #14171f; color: #eceff4; display: flex; height: 100vh; overflow: hidden; }
  .stage { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative; background: radial-gradient(circle at 50% 40%, #262c3a 0%, #14171f 75%); }
  svg#preview { width: 560px; height: 560px; background: #f3efe7; border-radius: 14px; box-shadow: 0 24px 60px rgba(0,0,0,0.45); }
  .badge { position: absolute; top: 18px; left: 22px; background: rgba(20,23,31,0.82); border: 1px solid #353e52; padding: 8px 14px; border-radius: 8px; font-size: 13px; color: #a7b4cc; }
  .badge b { color: #f6c453; }
  .panel { width: 340px; background: #1b202b; border-left: 1px solid #2c3445; padding: 20px; overflow-y: auto; display: flex; flex-direction: column; gap: 14px; }
  h2 { margin: 0 0 4px 0; font-size: 16px; color: #f6c453; }
  .ctrl { display: flex; flex-direction: column; gap: 6px; font-size: 13px; }
  .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  input[type=range] { width: 100%; accent-color: #f6c453; }
  select, button { background: #262d3d; color: #eceff4; border: 1px solid #3b465e; border-radius: 6px; padding: 7px 10px; font-size: 13px; cursor: pointer; }
  button.active { background: #f6c453; color: #14171f; font-weight: 600; border-color: #f6c453; }
  .stats { font-size: 12px; color: #8c99b0; background: #141821; padding: 10px; border-radius: 8px; line-height: 1.6; }
</style>
</head>
<body>
  <div class="stage">
    <div class="badge"><b>Route 3 Look-Dev Lab</b> · Welded Half-Edge 3D→2D + 5-Finger SVG Hand Atlas</div>
    <svg id="preview" viewBox="-260 -470 520 520" xmlns="http://www.w3.org/2000/svg">
      <rect x="-260" y="-470" width="520" height="520" fill="#f3efe7" />
      <rect x="-260" y="-40" width="520" height="90" fill="#dad2c4" />
      <ellipse cx="0" cy="-4" rx="92" ry="14" fill="rgba(40,34,28,0.16)" />
      <g id="actorRoot"></g>
    </svg>
  </div>
  <div class="panel">
    <h2>Route 3 实时实验台</h2>
    <div class="ctrl">
      <div class="row"><span>360° 水平转面 (Yaw)</span><strong id="yawVal">16°</strong></div>
      <input id="yaw" type="range" min="-180" max="180" value="16" />
    </div>
    <div class="ctrl">
      <div class="row"><span>机位俯仰 (Pitch)</span><strong id="pitchVal">4°</strong></div>
      <input id="pitch" type="range" min="-20" max="30" value="4" />
    </div>
    <div class="row">
      <button id="btnSpin" style="flex:1">自动 360° 转台</button>
      <button id="btnPlay" class="active" style="flex:1">动作循环: 开</button>
    </div>
    <div class="ctrl">
      <span>动作姿态 (Action)</span>
      <select id="action">
        <option value="gesture" selected>表达手势 (Gesture)</option>
        <option value="idle">站立呼吸 (Idle)</option>
        <option value="walk">行进摆臂 (Walk)</option>
        <option value="raise">高举双臂 (Raise High)</option>
      </select>
    </div>
    <div class="ctrl">
      <span>左手五指手型 (Left Hand SVG)</span>
      <select id="handL">
        <option value="open_palm" selected>张开五指 (open_palm)</option>
        <option value="relaxed">自然微曲 (relaxed)</option>
        <option value="pointing">食指指点 (pointing)</option>
        <option value="holding">握持道具 (holding)</option>
      </select>
    </div>
    <div class="ctrl">
      <span>右手五指手型 (Right Hand SVG)</span>
      <select id="handR">
        <option value="pointing" selected>食指指点 (pointing)</option>
        <option value="open_palm">张开五指 (open_palm)</option>
        <option value="relaxed">自然微曲 (relaxed)</option>
        <option value="holding">握持道具 (holding)</option>
      </select>
    </div>
    <div class="ctrl">
      <span>角色造型配色 (Palette)</span>
      <select id="palette">
        <option value="nordic_princess" selected>白雪公主 (Nordic Princess)</option>
        <option value="royal_queen">继母王后 (Royal Queen)</option>
        <option value="forest_huntsman">森林猎人 (Forest Huntsman)</option>
        <option value="dwarf_artisan">矮人工匠 (Dwarf Artisan)</option>
      </select>
    </div>
    <label class="row" style="font-size:13px; cursor:pointer">
      <span>重合顶点焊接 (消除中缝线)</span>
      <input id="weld" type="checkbox" checked />
    </label>
    <div class="stats" id="stats">Loading...</div>
  </div>
<script>
const $ = (id) => document.getElementById(id);
const rgba = (c) => \`rgba(\${c[0]},\${c[1]},\${c[2]},\${((c[3] ?? 255)/255).toFixed(2)})\`;
let spinning = false, playing = true, phase = 0, inflight = false;

async function refresh() {
  if (inflight) return;
  inflight = true;
  const t0 = performance.now();
  const params = new URLSearchParams({
    yaw: $("yaw").value,
    pitch: $("pitch").value,
    action: $("action").value,
    handL: $("handL").value,
    handR: $("handR").value,
    palette: $("palette").value,
    weld: $("weld").checked ? "1" : "0",
    phase: phase.toFixed(3),
  });
  try {
    const res = await fetch("/api/frame?" + params.toString());
    const data = await res.json();
    const g = $("actorRoot");
    let html = "";
    for (const l of data.layers) {
      const fill = l.vector_shape.fill ? rgba(l.vector_shape.fill.color) : "none";
      const st = l.vector_shape.stroke ? \`stroke="\${rgba(l.vector_shape.stroke.color)}" stroke-width="\${l.vector_shape.stroke.width}" stroke-linejoin="round" stroke-linecap="round"\` : "";
      html += \`<path d="\${l.vector_shape.d}" fill="\${fill}" fill-opacity="\${l.transform.opacity}" \${st} />\`;
    }
    for (const h of data.hands) {
      const tf = \`translate(\${h.x}, \${h.y}) rotate(\${h.rotDeg}) scale(\${h.flipX * 1.15}, 1.15)\`;
      html += \`<g transform="\${tf}">\`;
      html += \`<path d="\${h.baseD}" fill="\${rgba(h.fill)}" stroke="\${rgba(h.stroke)}" stroke-width="1.35" stroke-linejoin="round" />\`;
      html += \`<path d="\${h.creaseD}" fill="none" stroke="\${rgba(h.stroke)}" stroke-width="0.95" stroke-opacity="0.55" />\`;
      html += \`</g>\`;
    }
    g.innerHTML = html;
    const ms = (performance.now() - t0).toFixed(1);
    $("stats").innerHTML = \`纯 2D 矢量图层: <b>\${data.layers.length}</b> · 3D 部件数: <b>\${data.partCount}</b><br/>五指手型挂点: <b>2</b> · 单帧投影耗时: <b>\${ms} ms</b><br/>状态: 100% 纯 2D SVG/Bézier (零 WebGL)\`;
  } finally {
    inflight = false;
  }
}

$("yaw").oninput = () => { $("yawVal").textContent = $("yaw").value + "°"; refresh(); };
$("pitch").oninput = () => { $("pitchVal").textContent = $("pitch").value + "°"; refresh(); };
for (const id of ["action", "handL", "handR", "palette", "weld"]) $(id).onchange = refresh;
$("btnSpin").onclick = () => { spinning = !spinning; $("btnSpin").classList.toggle("active", spinning); };
$("btnPlay").onclick = () => { playing = !playing; $("btnPlay").classList.toggle("active", playing); $("btnPlay").textContent = playing ? "动作循环: 开" : "动作循环: 关"; };

setInterval(() => {
  let dirty = false;
  if (spinning) {
    let y = Number($("yaw").value) + 4;
    if (y > 180) y = -180;
    $("yaw").value = y;
    $("yawVal").textContent = y + "°";
    dirty = true;
  }
  if (playing) {
    phase = (phase + 0.04) % 1;
    dirty = true;
  }
  if (dirty) refresh();
}, 80);

refresh();
</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (url.pathname === "/api/frame") {
    const data = buildRoute3Character({
      yawDeg: Number(url.searchParams.get("yaw") ?? 16),
      pitchDeg: Number(url.searchParams.get("pitch") ?? 4),
      action: url.searchParams.get("action") || "gesture",
      handL: url.searchParams.get("handL") || "open_palm",
      handR: url.searchParams.get("handR") || "pointing",
      paletteKey: url.searchParams.get("palette") || "nordic_princess",
      weldSeams: url.searchParams.get("weld") !== "0",
      phase: Number(url.searchParams.get("phase") ?? 0),
    });
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(data));
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(HTML_PAGE);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[VF-LookDev-Lab] Route 3 Interactive Server running at http://127.0.0.1:${PORT}`);
});
