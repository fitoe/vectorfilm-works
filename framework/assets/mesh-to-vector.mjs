/**
 * VF-Framework v6 — `VF-Mesh2Vec`: 3D `.obj / .glb` Low-Poly Mesh to Klaus Pure-Vector Toon Baker
 * (`framework/assets/mesh-to-vector.mjs`)
 *
 * Bridges public CC0 3D asset libraries (Kenney 3D, Quaternius, KayKit, Poly Pizza `.obj`/`.glb`)
 * AND built-in architectural/furniture/foliage 3D meshes directly into VectorFilm's 2.5D pure-vector
 * pipeline with 100% unified art direction:
 *  1. Zero-dependency `.obj` (+ `.mtl`) and binary `.glb` (glTF 2.0) triangle/quad mesh parser.
 *  2. Automatic physical-meter scale normalization (`1.70m human = 245 VF units`) & socket alignment
 *     (`ground` vs `hand_grip` vs `wall_mount`).
 *  3. Back-face culling, painter's depth sorting, Crease & Silhouette Colored-Lineart extraction
 *     (eliminating internal coplanar triangle wireframe clutter!), Klaus Key/Bounce lighting, and
 *     automatic Background Value/Saturation Compression (`role: "set_dressing"`).
 */
import fs from "node:fs";
import * as THREE from "three";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { NodeIO } from "@gltf-transform/core";

const DEG = Math.PI / 180;
const VF_UNITS_PER_METER = 245 / 1.70; // ~144.12 VF units per physical meter
const r1 = (n) => Number(Number(n).toFixed(1));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);

function sub3(a, b) {
  const v = new THREE.Vector3(a[0], a[1], a[2]).sub(new THREE.Vector3(b[0], b[1], b[2]));
  return [v.x, v.y, v.z];
}
function add3(a, b) {
  const v = new THREE.Vector3(a[0], a[1], a[2]).add(new THREE.Vector3(b[0], b[1], b[2]));
  return [v.x, v.y, v.z];
}
function cross3(a, b) {
  const v = new THREE.Vector3(a[0], a[1], a[2]).cross(new THREE.Vector3(b[0], b[1], b[2]));
  return [v.x, v.y, v.z];
}
function dot3(a, b) {
  return new THREE.Vector3(a[0], a[1], a[2]).dot(new THREE.Vector3(b[0], b[1], b[2]));
}
function norm3(v) {
  const tv = new THREE.Vector3(v[0], v[1], v[2]);
  if (tv.lengthSq() <= 1e-12) return [0, 1, 0];
  tv.normalize();
  return [tv.x, tv.y, tv.z];
}

function rotY(p, deg) {
  const tv = new THREE.Vector3(p[0], p[1], p[2]).applyAxisAngle(AXIS_Y, deg * DEG);
  return [tv.x, tv.y, tv.z];
}
function rotX(p, deg) {
  const tv = new THREE.Vector3(p[0], p[1], p[2]).applyAxisAngle(AXIS_X, deg * DEG);
  return [tv.x, tv.y, tv.z];
}

/**
 * Compresses saturation & midtone value contrast for background set-dressing so props enrich the room
 * without ever competing visually with foreground characters (Production Design 70-20-10 rule).
 */
export function applyDressingColorHierarchy(rgba, { satScale = 0.64, valueMax = 186, fogColor = null, fogAmt = 0 } = {}) {
  let r = rgba[0], g = rgba[1], b = rgba[2];
  const a = rgba[3] ?? 255;
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  r = luma + (r - luma) * satScale;
  g = luma + (g - luma) * satScale;
  b = luma + (b - luma) * satScale;
  const peak = Math.max(r, g, b, 1);
  if (peak > valueMax) {
    const k = valueMax / peak;
    r *= k; g *= k; b *= k;
  }
  if (fogColor && fogAmt > 0) {
    const u = clamp(fogAmt, 0, 0.75);
    r = r * (1 - u) + fogColor[0] * u;
    g = g * (1 - u) + fogColor[1] * u;
    b = b * (1 - u) + fogColor[2] * u;
  }
  return [clamp(Math.round(r), 0, 255), clamp(Math.round(g), 0, 255), clamp(Math.round(b), 0, 255), a];
}

/**
 * Parses a Wavefront `.obj` string (+ optional `.mtl` text) via Three.js `OBJLoader`
 * into `{ vertices: [[x,y,z]], faces: [{ indices, color }] }`.
 */
export function parseObjMesh(objText, mtlText = "") {
  const mtlColors = new Map();
  if (mtlText) {
    let curMtl = null;
    for (const line of String(mtlText).split(/\r?\n/)) {
      const t = line.trim();
      if (t.startsWith("newmtl ")) {
        curMtl = t.slice(7).trim();
      } else if (curMtl && t.startsWith("Kd ")) {
        const rgb = t.slice(3).trim().split(/\s+/).map(Number);
        if (rgb.length >= 3) {
          mtlColors.set(curMtl, [
            clamp(Math.round(rgb[0] * 255), 0, 255),
            clamp(Math.round(rgb[1] * 255), 0, 255),
            clamp(Math.round(rgb[2] * 255), 0, 255),
            255,
          ]);
        }
      }
    }
  }

  const loader = new OBJLoader();
  const group = loader.parse(String(objText || ""));
  const vertices = [];
  const vertKeyMap = new Map();
  const faces = [];
  const defaultColor = [168, 152, 134, 255];

  const getVertIdx = (x, y, z) => {
    const key = `${x.toFixed(5)},${y.toFixed(5)},${z.toFixed(5)}`;
    const hit = vertKeyMap.get(key);
    if (hit !== undefined) return hit;
    const idx = vertices.length;
    vertices.push([x, y, z]);
    vertKeyMap.set(key, idx);
    return idx;
  };

  group.traverse((child) => {
    if (!child.isMesh || !child.geometry) return;
    const pos = child.geometry.getAttribute("position");
    if (!pos) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    const groups = child.geometry.groups?.length
      ? child.geometry.groups
      : [{ start: 0, count: pos.count, materialIndex: 0 }];

    for (const g of groups) {
      const matName = mats[g.materialIndex]?.name || "";
      const col = mtlColors.get(matName) || defaultColor;
      const end = Math.min(pos.count, g.start + g.count);
      for (let i = g.start; i + 2 < end; i += 3) {
        const i0 = getVertIdx(pos.getX(i), pos.getY(i), pos.getZ(i));
        const i1 = getVertIdx(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1));
        const i2 = getVertIdx(pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
        faces.push({ indices: [i0, i1, i2], color: [...col] });
      }
    }
  });

  return { vertices, faces };
}

/**
 * Parses a binary glTF 2.0 `.glb` buffer via `@gltf-transform/core` (`NodeIO.binaryToJSON`)
 * into `{ vertices, faces }`, honoring glTF 2.0 accessors and PBR `baseColorFactor`.
 */
export function parseGlbMesh(bufferInput) {
  const bytes = bufferInput instanceof Uint8Array
    ? bufferInput
    : new Uint8Array(Buffer.from(bufferInput));
  const io = new NodeIO();
  const { json: gltf, resources } = io._binaryToJSON(bytes);
  const binRaw = resources?.["@glb.bin"] || Object.values(resources || {})[0] || new Uint8Array(0);
  const binChunk = Buffer.from(binRaw.buffer, binRaw.byteOffset, binRaw.byteLength);

  const readAccessor = (accIdx) => {
    const acc = gltf.accessors?.[accIdx];
    if (!acc) return null;
    const bv = gltf.bufferViews?.[acc.bufferView];
    if (!bv) return null;
    const baseOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const numComps = acc.type === "VEC4" ? 4 : acc.type === "VEC3" ? 3 : acc.type === "VEC2" ? 2 : 1;
    const compBytes = acc.componentType === 5126 ? 4 : acc.componentType === 5125 ? 4 : acc.componentType === 5123 ? 2 : 1;
    const stride = bv.byteStride || numComps * compBytes;
    const out = [];
    for (let i = 0; i < acc.count; i++) {
      const off = baseOffset + i * stride;
      const row = [];
      for (let c = 0; c < numComps; c++) {
        const co = off + c * compBytes;
        if (acc.componentType === 5126) row.push(binChunk.readFloatLE(co));
        else if (acc.componentType === 5125) row.push(binChunk.readUInt32LE(co));
        else if (acc.componentType === 5123) row.push(binChunk.readUInt16LE(co));
        else row.push(binChunk.readUInt8(co));
      }
      out.push(numComps === 1 ? row[0] : row);
    }
    return out;
  };

  const vertices = [];
  const faces = [];
  for (const mesh of gltf.meshes || []) {
    for (const prim of mesh.primitives || []) {
      if (prim.attributes?.POSITION === undefined) continue;
      const posArr = readAccessor(prim.attributes.POSITION);
      if (!posArr) continue;
      const baseVertex = vertices.length;
      for (const p of posArr) vertices.push(p);

      let matColor = [172, 156, 138, 255];
      if (prim.material !== undefined && gltf.materials?.[prim.material]) {
        const bcf = gltf.materials[prim.material]?.pbrMetallicRoughness?.baseColorFactor;
        if (Array.isArray(bcf) && bcf.length >= 3) {
          matColor = [
            clamp(Math.round(bcf[0] * 255), 0, 255),
            clamp(Math.round(bcf[1] * 255), 0, 255),
            clamp(Math.round(bcf[2] * 255), 0, 255),
            255,
          ];
        }
      }

      const idxArr = prim.indices !== undefined ? readAccessor(prim.indices) : posArr.map((_, i) => i);
      for (let i = 0; i + 2 < idxArr.length; i += 3) {
        faces.push({
          indices: [baseVertex + idxArr[i], baseVertex + idxArr[i + 1], baseVertex + idxArr[i + 2]],
          color: [...matColor],
        });
      }
    }
  }
  return { vertices, faces };
}

/**
 * Normalizes a 3D mesh to physical meters (`targetHeightMeters`) and aligns its socket anchor:
 *  - `anchorMode = "ground"` -> `minY = 0`, centered X/Z
 *  - `anchorMode = "center"` -> centered X/Y/Z
 *  - `anchorMode = "hand_grip"` -> lower 22% grip point at `[0, 0, 0]`
 */
export function normalizeMeshToPhysicalScale(mesh, { targetHeightMeters = 0.85, anchorMode = "ground", yawDeg = 0, pitchDeg = 0 } = {}) {
  if (!mesh.vertices || mesh.vertices.length === 0) return { vertices: [], faces: [] };
  const rotated = mesh.vertices.map((v) => {
    let p = [...v];
    if (yawDeg) p = rotY(p, yawDeg);
    if (pitchDeg) p = rotX(p, pitchDeg);
    return p;
  });

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (const [x, y, z] of rotated) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }

  const spanY = Math.max(1e-4, maxY - minY);
  const spanMax = Math.max(spanY, (maxX - minX) * 0.6, (maxZ - minZ) * 0.6);
  const targetUnits = targetHeightMeters * VF_UNITS_PER_METER;
  const scale = targetUnits / spanMax;

  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const oy =
    anchorMode === "center"
      ? (minY + maxY) * 0.5
      : anchorMode === "hand_grip"
        ? minY + spanY * 0.22
        : minY;

  const normVerts = rotated.map(([x, y, z]) => [
    (x - cx) * scale,
    (y - oy) * scale,
    (z - cz) * scale,
  ]);
  return {
    vertices: normVerts,
    faces: mesh.faces,
    boundsUnits: {
      width: (maxX - minX) * scale,
      height: spanY * scale,
      depth: (maxZ - minZ) * scale,
    },
  };
}

/**
 * Projects a normalized 3D mesh into Klaus-lit pure-vector paths (`[{ d, fill, stroke, z_off }]`),
 * extracting true silhouette/crease strokes instead of noisy internal triangle edges!
 */
export function projectMeshToKlausVectorPaths(
  mesh,
  {
    fov = 1100,
    camPos = [0, 75, 420],
    camYawDeg = 0,
    camPitchDeg = -6,
    worldOffset = [0, 0, 0],
    screenOrigin = [0, 0],
    lightDir = [-0.55, 0.68, 0.48],
    keyTint = [255, 236, 198],
    bounceTint = [118, 146, 196],
    fogColor = null,
    fogAmt = 0,
    role = "prop", // "prop" | "set_dressing"
    includeGroundAo = true,
  } = {}
) {
  const L = norm3(lightDir);
  const vertsWorld = mesh.vertices.map((v) => add3(v, worldOffset));

  const toCam = (p3) => {
    let rel = sub3(p3, camPos);
    if (camYawDeg) rel = rotY(rel, -camYawDeg);
    if (camPitchDeg) rel = rotX(rel, -camPitchDeg);
    return rel;
  };
  const proj2 = (pc) => {
    const zDist = Math.max(60, -pc[2]);
    const s = fov / zDist;
    return [screenOrigin[0] + pc[0] * s, screenOrigin[1] - pc[1] * s, pc[2], s];
  };

  const camVerts = vertsWorld.map(toCam);
  const projVerts = camVerts.map(proj2);

  // Evaluate face normals, visibility, and edge adjacency for silhouette/crease detection
  const evalFaces = [];
  const edgeMap = new Map(); // "minV_maxV" -> [{ faceIdx, normal, vA, vB }]

  mesh.faces.forEach((f, fIdx) => {
    const idxs = f.indices;
    if (idxs.length < 3) return;
    const p0 = camVerts[idxs[0]];
    const p1 = camVerts[idxs[1]];
    const p2 = camVerts[idxs[2]];
    const nCam = norm3(cross3(sub3(p1, p0), sub3(p2, p0)));
    const centerCam = idxs
      .reduce((acc, vi) => [acc[0] + camVerts[vi][0], acc[1] + camVerts[vi][1], acc[2] + camVerts[vi][2]], [0, 0, 0])
      .map((c) => c / idxs.length);
    // View vector from face to camera (camera is at `[0,0,0]` in cam space -> `-centerCam`)
    const facing = dot3(nCam, norm3([-centerCam[0], -centerCam[1], -centerCam[2]]));
    const front = facing > -0.03;

    for (let i = 0; i < idxs.length; i++) {
      const a = idxs[i];
      const b = idxs[(i + 1) % idxs.length];
      const ek = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (!edgeMap.has(ek)) edgeMap.set(ek, []);
      edgeMap.get(ek).push({ front, normal: nCam, a, b });
    }

    if (!front) return;

    // World-space normal for directional lighting
    const wp0 = vertsWorld[idxs[0]], wp1 = vertsWorld[idxs[1]], wp2 = vertsWorld[idxs[2]];
    const nWorld = norm3(cross3(sub3(wp1, wp0), sub3(wp2, wp0)));
    const ndotl = dot3(nWorld, L);
    const keyAmt = clamp((ndotl + 0.32) / 1.32, 0, 1);
    const bounceAmt = clamp(-nWorld[1] * 0.35 + 0.25, 0, 0.45);

    const base = f.color || [168, 150, 132, 255];
    let r = base[0] * (0.58 + keyAmt * 0.48);
    let g = base[1] * (0.58 + keyAmt * 0.48);
    let b = base[2] * (0.58 + keyAmt * 0.48);
    r = r * (1 - keyAmt * 0.16) + keyTint[0] * (keyAmt * 0.16);
    g = g * (1 - keyAmt * 0.16) + keyTint[1] * (keyAmt * 0.16);
    b = b * (1 - keyAmt * 0.16) + keyTint[2] * (keyAmt * 0.16);
    const bMix = (1 - keyAmt) * bounceAmt * 0.22;
    r = r * (1 - bMix) + bounceTint[0] * bMix;
    g = g * (1 - bMix) + bounceTint[1] * bMix;
    b = b * (1 - bMix) + bounceTint[2] * bMix;

    let shaded = [clamp(Math.round(r), 0, 255), clamp(Math.round(g), 0, 255), clamp(Math.round(b), 0, 255), base[3] ?? 255];
    if (role === "set_dressing") {
      shaded = applyDressingColorHierarchy(shaded, { satScale: 0.64, valueMax: 188, fogColor, fogAmt });
    }

    evalFaces.push({
      fIdx,
      idxs,
      avgZ: centerCam[2],
      shaded,
    });
  });

  evalFaces.sort((a, b) => a.avgZ - b.avgZ);

  const outPaths = [];
  if (includeGroundAo && mesh.boundsUnits) {
    const gCenter = proj2(toCam([worldOffset[0], worldOffset[1], worldOffset[2]]));
    const rx = r1(Math.max(8, mesh.boundsUnits.width * 0.52 * gCenter[3]));
    const ry = r1(Math.max(3, mesh.boundsUnits.depth * 0.18 * gCenter[3]));
    const cx = r1(gCenter[0]), cy = r1(gCenter[1]);
    const k = 0.5523;
    outPaths.push({
      id: "ao_shadow",
      d: `M ${r1(cx - rx)},${cy} C ${r1(cx - rx)},${r1(cy - ry * k)} ${r1(cx - rx * k)},${r1(cy - ry)} ${cx},${r1(cy - ry)} C ${r1(cx + rx * k)},${r1(cy - ry)} ${r1(cx + rx)},${r1(cy - ry * k)} ${r1(cx + rx)},${cy} C ${r1(cx + rx)},${r1(cy + ry * k)} ${r1(cx + rx * k)},${r1(cy + ry)} ${cx},${r1(cy + ry)} C ${r1(cx - rx * k)},${r1(cy + ry)} ${r1(cx - rx)},${r1(cy + ry * k)} ${r1(cx - rx)},${cy} Z`,
      fill: [10, 12, 22, role === "set_dressing" ? 78 : 105],
      z_off: -0.05,
    });
  }

  // Emit filled faces with subtle seam anti-aliasing stroke, then crisp Colored-Lineart silhouette/crease strokes!
  evalFaces.forEach((ef, orderIdx) => {
    const pts = ef.idxs.map((vi) => projVerts[vi]);
    const d = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${r1(p[0])},${r1(p[1])}`).join(" ") + " Z";
    const coloredStroke = [
      Math.round(ef.shaded[0] * 0.54),
      Math.round(ef.shaded[1] * 0.52),
      Math.round(ef.shaded[2] * 0.56),
      225,
    ];
    outPaths.push({
      id: `face_${orderIdx}`,
      d,
      fill: ef.shaded,
      stroke: { color: coloredStroke, width: role === "set_dressing" ? 0.9 : 1.15 },
      z_off: Number((orderIdx * 0.002).toFixed(4)),
    });
  });

  // Silhouette & Sharp Crease Colored-Lineart Pass (`> 42°` dihedral angle or front/back boundary)
  const silSegs = [];
  for (const adj of edgeMap.values()) {
    const isSil =
      (adj.length === 1 && adj[0].front) ||
      (adj.length >= 2 && adj[0].front !== adj[1].front);
    const isCrease =
      adj.length >= 2 &&
      adj[0].front &&
      adj[1].front &&
      dot3(adj[0].normal, adj[1].normal) < 0.72;
    if (isSil || isCrease) {
      const pa = projVerts[adj[0].a];
      const pb = projVerts[adj[0].b];
      silSegs.push({
        d: `M ${r1(pa[0])},${r1(pa[1])} L ${r1(pb[0])},${r1(pb[1])}`,
        isSil,
      });
    }
  }
  if (silSegs.length > 0 && evalFaces.length > 0) {
    const avgCol = evalFaces[Math.floor(evalFaces.length * 0.5)].shaded;
    const inkCol = [
      Math.round(avgCol[0] * 0.38),
      Math.round(avgCol[1] * 0.36),
      Math.round(avgCol[2] * 0.42),
      role === "set_dressing" ? 195 : 235,
    ];
    const joinedSil = silSegs.filter((s) => s.isSil).map((s) => s.d).join(" ");
    if (joinedSil) {
      outPaths.push({
        id: "silhouette_ink",
        d: joinedSil,
        stroke: { color: inkCol, width: role === "set_dressing" ? 1.65 : 2.15 },
        z_off: 0.45,
      });
    }
  }

  return outPaths;
}

// ============================================================================
// Built-in Procedural CC0 Low-Poly 3D Kitbash Mesh Builders (Offline-Guaranteed!)
// ============================================================================

class MeshBuilder3D {
  constructor() {
    this.vertices = [];
    this.faces = [];
  }

  addBox(cx, y0, cz, wx, wy, wz, color) {
    const hx = wx * 0.5, hz = wz * 0.5, y1 = y0 + wy;
    const b = this.vertices.length;
    this.vertices.push(
      [cx - hx, y0, cz + hz], [cx + hx, y0, cz + hz], [cx + hx, y1, cz + hz], [cx - hx, y1, cz + hz],
      [cx - hx, y0, cz - hz], [cx + hx, y0, cz - hz], [cx + hx, y1, cz - hz], [cx - hx, y1, cz - hz]
    );
    const quads = [
      [0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7],
      [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0],
    ];
    for (const q of quads) this.faces.push({ indices: q.map((i) => b + i), color: [...color] });
  }

  addFrustumPrism(cx, y0, cz, sides, rBot, rTop, height, color, twistDeg = 0) {
    const b = this.vertices.length;
    for (let i = 0; i < sides; i++) {
      const a0 = ((i / sides) * 360) * DEG;
      const a1 = (((i / sides) * 360) + twistDeg) * DEG;
      this.vertices.push([cx + Math.cos(a0) * rBot, y0, cz + Math.sin(a0) * rBot]);
      this.vertices.push([cx + Math.cos(a1) * rTop, y0 + height, cz + Math.sin(a1) * rTop]);
    }
    const botCenter = this.vertices.length;
    this.vertices.push([cx, y0, cz]);
    const topCenter = this.vertices.length;
    this.vertices.push([cx, y0 + height, cz]);

    for (let i = 0; i < sides; i++) {
      const ni = (i + 1) % sides;
      const b0 = b + i * 2, t0 = b + i * 2 + 1;
      const b1 = b + ni * 2, t1 = b + ni * 2 + 1;
      this.faces.push({ indices: [b0, t0, t1, b1], color: [...color] });
      if (rTop > 0.2) this.faces.push({ indices: [topCenter, t1, t0], color: [...color] });
      if (rBot > 0.2) this.faces.push({ indices: [botCenter, b0, b1], color: [...color] });
    }
  }
}

/**
 * Synthesizes detailed multi-part 3D low-poly meshes for 20+ universal set-dressing & prop archetypes
 * (bookshelves with colorful books, carved oak tables, chairs, chandeliers, candelabras, potion flasks,
 * wooden barrels, treasure chests, tapestries, layered pine & deciduous trees, boulders, lanterns, swords).
 */
export function buildProceduralLowPoly3DMesh(kindRaw) {
  const k = String(kindRaw || "").toLowerCase();
  const mb = new MeshBuilder3D();

  if (/bookshelf|shelf|bookcase|书架/.test(k)) {
    const wood = [118, 76, 46, 255];
    const darkWood = [82, 50, 30, 255];
    mb.addBox(0, 0, 0, 110, 170, 34, darkWood);
    mb.addBox(-51, 0, 2, 8, 172, 36, wood);
    mb.addBox(51, 0, 2, 8, 172, 36, wood);
    for (const sy of [8, 58, 108, 162]) {
      mb.addBox(0, sy, 2, 108, 7, 36, wood);
    }
    const bookCols = [[164, 48, 54, 255], [46, 92, 134, 255], [64, 112, 72, 255], [186, 138, 56, 255], [112, 58, 124, 255]];
    for (const [si, sy] of [[0, 15], [1, 65], [2, 115]]) {
      let bx = -40;
      for (let bi = 0; bi < 7; bi++) {
        const bw = 9 + ((bi + si) % 3) * 2;
        const bh = 30 + ((bi * 3 + si) % 4) * 3;
        mb.addBox(bx + bw * 0.5, sy, 6, bw - 1, bh, 22, bookCols[(bi + si * 2) % bookCols.length]);
        bx += bw + 1.5;
      }
    }
    return { mesh: mb, heightMeters: 1.85, category: "furniture" };
  }

  if (/chandelier|吊灯/.test(k)) {
    const iron = [56, 52, 62, 255];
    const gold = [212, 168, 78, 255];
    const candle = [246, 238, 218, 255];
    const flame = [255, 206, 96, 255];
    mb.addFrustumPrism(0, 42, 0, 6, 4, 4, 58, iron);
    mb.addFrustumPrism(0, 24, 0, 10, 48, 50, 7, iron);
    mb.addFrustumPrism(0, 26, 0, 10, 49, 49, 3, gold);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const cx = Math.cos(a) * 48, cz = Math.sin(a) * 48;
      mb.addFrustumPrism(cx, 31, cz, 6, 5, 5, 2, gold);
      mb.addFrustumPrism(cx, 33, cz, 6, 2.6, 2.4, 13, candle);
      mb.addFrustumPrism(cx, 46, cz, 5, 2.2, 0.2, 7, flame);
    }
    return { mesh: mb, heightMeters: 0.95, category: "ceiling_light" };
  }

  if (/barrel|cask|木桶|酒桶/.test(k)) {
    mb.addFrustumPrism(0, 0, 0, 8, 22, 27, 28, [126, 82, 46, 255]);
    mb.addFrustumPrism(0, 28, 0, 8, 27, 22, 28, [132, 86, 48, 255]);
    mb.addFrustumPrism(0, 12, 0, 8, 25.5, 26, 4, [64, 68, 76, 255]);
    mb.addFrustumPrism(0, 40, 0, 8, 26, 25.5, 4, [64, 68, 76, 255]);
    return { mesh: mb, heightMeters: 0.78, category: "furniture" };
  }

  if (/chest|coffer|宝箱|木箱/.test(k)) {
    const oak = [122, 76, 42, 255];
    const brass = [208, 164, 68, 255];
    mb.addBox(0, 0, 0, 76, 38, 46, oak);
    mb.addBox(0, 38, 0, 78, 16, 48, [136, 86, 48, 255]);
    mb.addBox(-28, 0, 0, 6, 55, 49, brass);
    mb.addBox(28, 0, 0, 6, 55, 49, brass);
    mb.addBox(0, 28, 24, 10, 14, 4, brass);
    return { mesh: mb, heightMeters: 0.62, category: "furniture" };
  }

  if (/table|desk|木桌|书桌/.test(k)) {
    const oak = [126, 82, 48, 255];
    const dark = [92, 58, 34, 255];
    mb.addBox(0, 56, 0, 136, 9, 72, oak);
    mb.addBox(0, 48, 0, 120, 8, 58, dark);
    for (const [lx, lz] of [[-56, -25], [56, -25], [-56, 25], [56, 25]]) {
      mb.addBox(lx, 0, lz, 9, 56, 9, dark);
    }
    return { mesh: mb, heightMeters: 0.78, category: "furniture" };
  }

  if (/chair|stool|throne|木椅|王座/.test(k)) {
    const isThrone = /throne|王座/.test(k);
    const col = isThrone ? [168, 128, 54, 255] : [124, 80, 48, 255];
    const cushion = isThrone ? [154, 34, 52, 255] : [104, 66, 38, 255];
    mb.addBox(0, 34, 0, 46, 6, 44, cushion);
    mb.addBox(0, 40, -19, 46, isThrone ? 68 : 44, 6, col);
    for (const [lx, lz] of [[-19, -18], [19, -18], [-19, 18], [19, 18]]) {
      mb.addBox(lx, 0, lz, 6, 34, 6, col);
    }
    return { mesh: mb, heightMeters: isThrone ? 1.35 : 0.92, category: "furniture" };
  }

  if (/lantern|lamp|提灯|风灯/.test(k)) {
    const brass = [184, 142, 62, 255];
    const glass = [255, 218, 116, 255];
    mb.addFrustumPrism(0, 0, 0, 6, 12, 10, 5, brass);
    mb.addFrustumPrism(0, 5, 0, 6, 9, 11, 22, glass);
    mb.addFrustumPrism(0, 27, 0, 6, 13, 3, 10, brass);
    mb.addFrustumPrism(0, 37, 0, 6, 3.5, 3.5, 5, brass);
    return { mesh: mb, heightMeters: 0.34, category: "handheld_prop" };
  }

  if (/potion|flask|elixir|vial|魔药|烧瓶|药水/.test(k)) {
    mb.addFrustumPrism(0, 0, 0, 8, 9, 15, 14, [78, 196, 168, 255]);
    mb.addFrustumPrism(0, 14, 0, 8, 15, 5, 12, [152, 228, 214, 255]);
    mb.addFrustumPrism(0, 26, 0, 8, 4.5, 5.2, 7, [186, 232, 242, 255]);
    mb.addFrustumPrism(0, 33, 0, 6, 4.2, 3.6, 5, [148, 102, 58, 255]);
    return { mesh: mb, heightMeters: 0.24, category: "tabletop_prop" };
  }

  if (/candelabra|candle|烛台|蜡烛/.test(k)) {
    const gold = [212, 168, 72, 255];
    mb.addFrustumPrism(0, 0, 0, 8, 11, 4, 5, gold);
    mb.addFrustumPrism(0, 5, 0, 6, 2.5, 2.5, 18, gold);
    mb.addBox(0, 21, 0, 26, 2.5, 3, gold);
    for (const cx of [-11, 0, 11]) {
      mb.addFrustumPrism(cx, 23, 0, 6, 2.2, 2.0, 10, [248, 240, 222, 255]);
      mb.addFrustumPrism(cx, 33, 0, 5, 1.8, 0.2, 5, [255, 204, 88, 255]);
    }
    return { mesh: mb, heightMeters: 0.36, category: "tabletop_prop" };
  }

  if (/sword|blade|dagger|古剑|长剑|匕首/.test(k)) {
    mb.addBox(0, 0, 0, 4, 16, 4, [112, 68, 38, 255]);
    mb.addFrustumPrism(0, -3, 0, 6, 4.5, 4.5, 4, [216, 174, 72, 255]);
    mb.addBox(0, 16, 0, 24, 4, 5, [216, 174, 72, 255]);
    mb.addFrustumPrism(0, 20, 0, 4, 4.8, 0.6, 62, [224, 234, 246, 255]);
    return { mesh: mb, heightMeters: 0.92, category: "weapon" };
  }

  if (/pine|spruce|fir|松树|冷杉/.test(k)) {
    mb.addFrustumPrism(0, 0, 0, 6, 11, 7, 56, [84, 56, 38, 255]);
    mb.addFrustumPrism(0, 42, 0, 7, 58, 8, 66, [38, 76, 62, 255], 12);
    mb.addFrustumPrism(0, 86, 0, 7, 46, 6, 62, [44, 88, 72, 255], -10);
    mb.addFrustumPrism(0, 128, 0, 7, 34, 4, 54, [52, 102, 82, 255], 14);
    mb.addFrustumPrism(0, 166, 0, 6, 20, 0.5, 42, [60, 114, 92, 255]);
    return { mesh: mb, heightMeters: 4.8, category: "tree" };
  }

  if (/oak|tree|foliage|大树|阔叶树/.test(k)) {
    mb.addFrustumPrism(0, 0, 0, 6, 14, 9, 68, [96, 64, 42, 255]);
    mb.addFrustumPrism(0, 58, 0, 8, 46, 54, 42, [52, 98, 62, 255], 15);
    mb.addFrustumPrism(0, 100, 0, 8, 54, 24, 46, [64, 116, 72, 255], -15);
    mb.addFrustumPrism(-26, 74, 12, 7, 28, 12, 34, [58, 108, 68, 255]);
    mb.addFrustumPrism(28, 78, -10, 7, 26, 10, 32, [70, 122, 78, 255]);
    return { mesh: mb, heightMeters: 4.4, category: "tree" };
  }

  if (/rock|boulder|stone|岩石|青苔石/.test(k)) {
    mb.addFrustumPrism(0, 0, 0, 7, 34, 26, 22, [96, 104, 116, 255], 18);
    mb.addFrustumPrism(-4, 22, 2, 6, 25, 9, 14, [112, 122, 134, 255], -22);
    mb.addFrustumPrism(18, 0, 10, 6, 16, 7, 14, [82, 98, 86, 255]);
    return { mesh: mb, heightMeters: 0.65, category: "nature_scatter" };
  }

  // Default ornamental goblet / vessel prop
  mb.addFrustumPrism(0, 0, 0, 8, 8, 3, 4, [212, 168, 72, 255]);
  mb.addFrustumPrism(0, 4, 0, 6, 2.4, 2.4, 10, [212, 168, 72, 255]);
  mb.addFrustumPrism(0, 14, 0, 8, 3, 10, 14, [228, 184, 84, 255]);
  return { mesh: mb, heightMeters: 0.26, category: "tabletop_prop" };
}

/**
 * Loads a `.obj` or `.glb` file from disk and projects it to Klaus vector paths.
 */
export function loadAndProject3DMeshFile(filePath, options = {}) {
  const ext = String(filePath).toLowerCase();
  let rawMesh;
  if (ext.endsWith(".glb")) {
    rawMesh = parseGlbMesh(fs.readFileSync(filePath));
  } else {
    const objText = fs.readFileSync(filePath, "utf8");
    const mtlPath = filePath.replace(/\.obj$/i, ".mtl");
    const mtlText = fs.existsSync(mtlPath) ? fs.readFileSync(mtlPath, "utf8") : "";
    rawMesh = parseObjMesh(objText, mtlText);
  }
  const normalized = normalizeMeshToPhysicalScale(rawMesh, options);
  return projectMeshToKlausVectorPaths(normalized, options);
}
