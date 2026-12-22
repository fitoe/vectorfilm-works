/**
 * VF-Rig3D: Exact Half-Edge Topological Boundary 3D -> 2D Pure-Vector Projector (Route 1)
 * (`framework/rig3d/half-edge-3d-projector.mjs`)
 *
 * Eliminates the "shattered glass shards" flaw of naive triangle subsampling:
 *  - NEVER skips triangles (`step = 1` across every sub-mesh).
 *  - For each front-facing cel-shaded connected component, cancels every shared interior
 *    half-edge `(u->v)` against its twin `(v->u)` in O(N) time, leaving ONLY the exact
 *    closed outer boundary loops (0 internal triangle wireframe seams!).
 *  - Smooths each extracted closed boundary loop into C1 Catmull-Rom Cubic Bézier curves
 *    so stylized untextured 3D characters project into clean, crisp 2D cel animation!
 */
import * as THREE from "three";
import { smoothLinearSubpathsToCubicBezier } from "./vrm-to-2d-baker.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));

/**
 * Extracts exact closed outer boundary polygons from a set of consistently-wound
 * front-facing triangles `(i0, i1, i2)` by cancelling opposite interior half-edges in O(N).
 */
export function extractHalfEdgeBoundaryLoops(triangles, projectedVerts) {
  // Count directed edges; shared interior edge (a->b) cancels with (b->a)
  const dirEdges = new Map();
  const addEdge = (a, b) => {
    const revKey = `${b}_${a}`;
    if (dirEdges.has(revKey)) {
      dirEdges.delete(revKey);
    } else {
      dirEdges.set(`${a}_${b}`, [a, b]);
    }
  };

  for (const [i0, i1, i2] of triangles) {
    addEdge(i0, i1);
    addEdge(i1, i2);
    addEdge(i2, i0);
  }

  // Chain remaining boundary directed edges into closed vertex loops
  const nextMap = new Map();
  for (const [a, b] of dirEdges.values()) {
    if (!nextMap.has(a)) nextMap.set(a, []);
    nextMap.get(a).push(b);
  }

  const visited = new Set();
  const loops = [];

  for (const [startA, targets] of nextMap.entries()) {
    for (const firstB of targets) {
      const edgeId = `${startA}_${firstB}`;
      if (visited.has(edgeId)) continue;
      const ring = [startA];
      visited.add(edgeId);
      let cur = firstB;
      let guard = 0;
      while (cur !== startA && guard < 4096) {
        ring.push(cur);
        guard++;
        const outs = nextMap.get(cur) || [];
        let picked = null;
        for (const nxt of outs) {
          const eid = `${cur}_${nxt}`;
          if (!visited.has(eid)) {
            visited.add(eid);
            picked = nxt;
            break;
          }
        }
        if (picked === null) break;
        cur = picked;
      }
      if (ring.length >= 3) {
        const pts = ring.map((vi) => projectedVerts[vi]);
        const d =
          `M ${r2(pts[0][0])} ${r2(pts[0][1])} ` +
          pts
            .slice(1)
            .map((p) => `L ${r2(p[0])} ${r2(p[1])}`)
            .join(" ") +
          " Z";
        loops.push(d);
      }
    }
  }
  return loops;
}

/**
 * Projects a multi-part untextured stylized 3D character (`THREE.Group` of colored sub-meshes)
 * into clean 2D pure-vector cubic-Bézier cel shapes using exact Half-Edge Boundary Cancellation.
 */
export function projectUntextured3DCharacterToPure2D(rootGroup, opts = {}) {
  const width = Number(opts.width || 320);
  const height = Number(opts.height || 320);
  const yawRad = THREE.MathUtils.degToRad(Number(opts.yawDeg || 0));
  const pitchRad = THREE.MathUtils.degToRad(Number(opts.pitchDeg || 4));
  const dist = Number(opts.cameraDistance || 3.4);

  const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 50);
  camera.position.set(
    Math.sin(yawRad) * Math.cos(pitchRad) * dist,
    Number(opts.cameraY ?? 1.02) + Math.sin(pitchRad) * dist,
    Math.cos(yawRad) * Math.cos(pitchRad) * dist
  );
  camera.lookAt(0, Number(opts.targetY ?? 0.92), 0);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  const lightDir = new THREE.Vector3(...(opts.lightDir || [-0.45, 0.72, 0.55])).normalize();
  rootGroup.updateMatrixWorld(true);

  const renderedParts = [];
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const norm = new THREE.Vector3();
  const toCam = new THREE.Vector3();

  rootGroup.traverse((node) => {
    if (!node.isMesh || !node.geometry || node.visible === false) return;
    const geom = node.geometry;
    const posAttr = geom.getAttribute("position");
    if (!posAttr) return;
    const indexAttr = geom.getIndex();
    const mat = Array.isArray(node.material) ? node.material[0] : node.material;
    const col = mat?.color || new THREE.Color(0.8, 0.8, 0.8);
    const baseRgba = [Math.round(col.r * 255), Math.round(col.g * 255), Math.round(col.b * 255), 255];
    const shadowRgba = [
      Math.round(baseRgba[0] * 0.72),
      Math.round(baseRgba[1] * 0.70),
      Math.round(baseRgba[2] * 0.78),
      255,
    ];
    const strokeCol = node.userData?.strokeColor || [
      Math.round(baseRgba[0] * 0.35),
      Math.round(baseRgba[1] * 0.32),
      Math.round(baseRgba[2] * 0.40),
      240,
    ];
    const strokeW = node.userData?.strokeWidth ?? 1.8;

    // Weld coincident UV-seam vertices (e.g. Lathe/Cylinder theta=0 & 2pi) so internal seam lines cancel 100%!
    const weldMap = new Map();
    const origToWelded = new Int32Array(posAttr.count);
    const worldVerts = [];
    const projVerts = [];
    const doWeld = opts.weldSeams !== false;

    for (let i = 0; i < posAttr.count; i++) {
      const wv = new THREE.Vector3().fromBufferAttribute(posAttr, i).applyMatrix4(node.matrixWorld);
      const key = doWeld
        ? `${Math.round(wv.x * 2000)}_${Math.round(wv.y * 2000)}_${Math.round(wv.z * 2000)}`
        : String(i);
      let wi = weldMap.get(key);
      if (wi === undefined) {
        wi = worldVerts.length;
        weldMap.set(key, wi);
        worldVerts.push(wv);
        const ndc = wv.clone().project(camera);
        projVerts.push([ndc.x * (width * 0.5), -((ndc.y * 0.5 + 0.5) * height), ndc.z]);
      }
      origToWelded[i] = wi;
    }

    const frontTris = [];
    const litTris = [];
    const shadowTris = [];
    let zSum = 0;
    const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);

    for (let t = 0; t < triCount; t++) {
      const i0 = origToWelded[indexAttr ? indexAttr.getX(t * 3) : t * 3];
      const i1 = origToWelded[indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1];
      const i2 = origToWelded[indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2];
      if (i0 === i1 || i1 === i2 || i2 === i0) continue;

      p0.copy(worldVerts[i0]);
      p1.copy(worldVerts[i1]);
      p2.copy(worldVerts[i2]);

      e1.subVectors(p1, p0);
      e2.subVectors(p2, p0);
      norm.crossVectors(e1, e2);
      if (norm.lengthSq() < 1e-12) continue;
      norm.normalize();
      toCam.subVectors(camera.position, p0).normalize();
      if (norm.dot(toCam) <= 0.0) continue;

      frontTris.push([i0, i1, i2]);
      const avgZ = (projVerts[i0][2] + projVerts[i1][2] + projVerts[i2][2]) / 3;
      zSum += avgZ;
      if (norm.dot(lightDir) >= 0.08) litTris.push([i0, i1, i2]);
      else shadowTris.push([i0, i1, i2]);
    }

    if (frontTris.length === 0) return;
    const partAvgZ = zSum / frontTris.length + (node.userData?.zBias || 0);

    // 1. Full outer silhouette of this 3D sub-mesh (exact half-edge boundary!)
    const silLoops = extractHalfEdgeBoundaryLoops(frontTris, projVerts);
    const smoothSil = silLoops.map((l) => smoothLinearSubpathsToCubicBezier(l, 0.22)).join(" ");

    // 2. Optional cel shadow band inside this sub-mesh (no stroke!)
    const shLoops =
      node.userData?.noCelShadow || shadowTris.length === 0
        ? []
        : extractHalfEdgeBoundaryLoops(shadowTris, projVerts);
    const smoothSh = shLoops.map((l) => smoothLinearSubpathsToCubicBezier(l, 0.22)).join(" ");

    if (smoothSil) {
      renderedParts.push({
        id: node.name || "part",
        avgZ: partAvgZ,
        d: smoothSil,
        fill: { kind: "solid", color: baseRgba },
        stroke: strokeW > 0 ? { color: strokeCol, width: strokeW } : undefined,
        shadowD: smoothSh || null,
        shadowFill: { kind: "solid", color: shadowRgba },
      });
    }
  });

  // Painter's sort back -> front (larger NDC Z first)
  renderedParts.sort((a, b) => b.avgZ - a.avgZ);

  const layers = [];
  renderedParts.forEach((pt, idx) => {
    layers.push({
      id: `${pt.id}_base_${idx}`,
      vector_shape: {
        d: pt.d,
        fill: pt.fill,
        ...(pt.stroke ? { stroke: pt.stroke } : {}),
      },
      transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: idx * 2 },
    });
    if (pt.shadowD) {
      layers.push({
        id: `${pt.id}_cel_${idx}`,
        vector_shape: {
          d: pt.shadowD,
          fill: pt.shadowFill,
        },
        transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 0.45, z: idx * 2 + 1 },
      });
    }
  });

  return { partCount: renderedParts.length, layers };
}
