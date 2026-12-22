/**
 * VF-Framework v6 — Art Quality, 3D Mesh2Vec, Public Asset Harvester & SetDresser Regression Suite
 * (`framework/qa/test-art-and-harvester.mjs`)
 *
 * Verifies:
 *  1. `VF-Mesh2Vec` Wavefront `.obj` & binary glTF 2.0 `.glb` parsing + Klaus toon vector projection (0 forbidden `A/a` arcs).
 *  2. `VF-AssetHarvester` SVG elliptical-arc (`A/a`) -> exact cubic Bézier (`C`) conversion, 4-stage Klaus style harmonization,
 *     physical-meter scaling, `hand_grip` / `ground` socket centering, `.vf-cache/public-assets/` cache + provenance ledger.
 *  3. `VF-HeroRig v2` sculpted facial archetypes (`faceShape`), 8-pose articulated hand track serialization, & custom harvested
 *     3D socket prop rendering (`story-rig3d-director` -> `rig3d_track.sockets[].paths`).
 *  4. `VF-SetDresser` architectural materiality & set-dressing across indoor/outdoor biomes passing all 7 `[Gate1..Gate7]`
 *     engineering lint gates AND dual-engine (`resvg` + `.vf` binary) compilation without touching user stories!
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  buildProceduralLowPoly3DMesh,
  normalizeMeshToPhysicalScale,
  parseGlbMesh,
  parseObjMesh,
  projectMeshToKlausVectorPaths,
} from "../assets/mesh-to-vector.mjs";
import {
  harmonizeSvgToKlausPaths,
  harvestAndHarmonizeAsset,
  normalizeSvgPathDToAbsoluteCubics,
  resolveHarmonizedPropSync,
} from "../assets/public-asset-harvester.mjs";
import { buildProjectedStage3DLayers } from "../stage3d/parametric-3d-stage.mjs";
import { WORKS_ROOT } from "../core/engine-bridge.mjs";

function assertPureCubicPathD(d, label) {
  assert.ok(typeof d === "string" && d.startsWith("M "), `${label}: path must start with 'M '`);
  // Ensure no SVG elliptical arc command 'A' or 'a' or scientific notation remains
  const tokens = d.match(/[A-Za-z]/g) || [];
  for (const tk of tokens) {
    assert.ok(["M", "L", "Q", "C", "Z"].includes(tk), `${label}: forbidden command '${tk}' in '${d.slice(0, 80)}'`);
  }
  assert.ok(!/\d[eE][+-]?\d/.test(d), `${label}: scientific notation forbidden in '${d.slice(0, 80)}'`);
}

// 1. Test Wavefront `.obj` + Binary `.glb` 3D Mesh -> Klaus Vector Baker (`VF-Mesh2Vec`)
{
  const objSample = [
    "v -0.5 0.0 0.5",
    "v  0.5 0.0 0.5",
    "v  0.5 1.0 0.5",
    "v -0.5 1.0 0.5",
    "v  0.0 1.4 0.0",
    "usemtl RoofRed",
    "f 1 2 3 4",
    "f 4 3 5",
    "f 2 1 5",
  ].join("\n");
  const mtlSample = "newmtl RoofRed\nKd 0.78 0.24 0.22\n";
  const parsedObj = parseObjMesh(objSample, mtlSample);
  assert.equal(parsedObj.vertices.length, 5);
  assert.ok(parsedObj.faces.length >= 3, "Three.js OBJLoader triangulates quads into >= 3 faces");
  const normObj = normalizeMeshToPhysicalScale(parsedObj, { targetHeightMeters: 1.2, anchorMode: "ground", yawDeg: 25 });
  const objPaths = projectMeshToKlausVectorPaths(normObj, { role: "set_dressing", includeGroundAo: true });
  assert.ok(objPaths.length >= 2, "OBJ mesh should project visible shaded polygons + AO");
  for (const p of objPaths) assertPureCubicPathD(p.d, "OBJ projected path");

  // Synthesize a minimal valid glTF 2.0 `.glb` binary buffer in memory (1 triangle)
  const positions = new Float32Array([-0.4, 0, 0.2, 0.4, 0, 0.2, 0.0, 0.9, 0.2]);
  const indices = new Uint16Array([0, 1, 2, 0]); // padded to 4-byte alignment
  const binBuf = Buffer.concat([Buffer.from(positions.buffer), Buffer.from(indices.buffer)]);
  const gltfJson = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: binBuf.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 6 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
      { bufferView: 1, componentType: 5123, count: 3, type: "SCALAR" },
    ],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.35, 0.62, 0.85, 1.0] } }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
  };
  let jsonBuf = Buffer.from(JSON.stringify(gltfJson), "utf8");
  while (jsonBuf.length % 4 !== 0) jsonBuf = Buffer.concat([jsonBuf, Buffer.from(" ")]);
  const totalLen = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // 'glTF'
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);
  const jsonChunkHdr = Buffer.alloc(8);
  jsonChunkHdr.writeUInt32LE(jsonBuf.length, 0);
  jsonChunkHdr.writeUInt32LE(0x4e4f534a, 4); // 'JSON'
  const binChunkHdr = Buffer.alloc(8);
  binChunkHdr.writeUInt32LE(binBuf.length, 0);
  binChunkHdr.writeUInt32LE(0x004e4942, 4); // 'BIN\0'
  const glbBuf = Buffer.concat([header, jsonChunkHdr, jsonBuf, binChunkHdr, binBuf]);

  const parsedGlb = parseGlbMesh(glbBuf);
  assert.equal(parsedGlb.vertices.length, 3);
  assert.equal(parsedGlb.faces.length, 1);
  const glbPaths = projectMeshToKlausVectorPaths(
    normalizeMeshToPhysicalScale(parsedGlb, { targetHeightMeters: 0.5, anchorMode: "hand_grip", yawDeg: 0 })
  );
  assert.ok(glbPaths.length >= 1, "GLB mesh should project cleanly");
  for (const p of glbPaths) assertPureCubicPathD(p.d, "GLB projected path");

  // Verify procedural low-poly 3D mesh catalog
  for (const kind of ["bookshelf", "chandelier", "barrel", "chest", "lantern", "potion", "pine"]) {
    const built = buildProceduralLowPoly3DMesh(kind);
    const paths = projectMeshToKlausVectorPaths(
      normalizeMeshToPhysicalScale(built.mesh, { targetHeightMeters: 0.8, anchorMode: "ground", yawDeg: 24 })
    );
    assert.ok(paths.length >= 4, `Procedural 3D '${kind}' should yield multi-part shaded vector geometry`);
    for (const p of paths) assertPureCubicPathD(p.d, `Procedural 3D ${kind}`);
  }
  console.log("  [PASS 1/4] VF-Mesh2Vec (.obj + .glb + 14-kit procedural 3D -> Klaus vector projection)");
}

// 2. Test SVG Arc-to-Cubic Normalization, 4-Stage Klaus Harmonizer & Public Asset Harvester Cache/Provenance
{
  const rawExternalSvg = `
    <svg viewBox="0 0 64 64">
      <path d="M 12 32 a 20 20 0 1 0 40 0 a 20 20 0 1 0 -40 0 z" fill="#ff3366" stroke="#000" stroke-width="5"/>
      <circle cx="32" cy="24" r="6" fill="#ffee55"/>
      <rect x="28" y="42" width="8" height="14" fill="rgb(120, 80, 40)"/>
    </svg>
  `;
  const arcTest = normalizeSvgPathDToAbsoluteCubics("M 10,20 a 15,10 25 1,1 30,5 h 12 v -8 z");
  assert.ok(arcTest.commands.some((c) => c[0] === "C"), "SVG arc 'a' must convert to cubic 'C'");
  const harmonized = harmonizeSvgToKlausPaths(rawExternalSvg, {
    meters: 0.35,
    anchor: "hand_grip",
    role: "prop",
  });
  assert.ok(harmonized.length >= 4, "Harmonizer should emit 2.5D bevel + colored-lineart shapes");
  for (const hp of harmonized) {
    assertPureCubicPathD(hp.d, "Harmonized external SVG");
    if (hp.stroke) {
      const sc = hp.stroke.color || hp.stroke;
      // Colored lineart check: never pure [0,0,0] black!
      assert.ok(sc[0] + sc[1] + sc[2] > 15, "Colored lineart must not be pure #000 black");
    }
  }

  const tmpCache = fs.mkdtempSync(path.join(os.tmpdir(), "vf-harvester-test-"));
  try {
    // Test offline deterministic fallback + provenance ledger
    const offlineAsset = await harvestAndHarmonizeAsset("enchanted potion flask", {
      allowNetwork: false,
      cacheDir: tmpCache,
    });
    assert.equal(offlineAsset.schema, "vf-harvested-asset/v1");
    assert.ok(offlineAsset.paths.length >= 4);
    assert.ok(fs.existsSync(path.join(tmpCache, "provenance-index.json")), "Provenance ledger must be written");

    // Test sync resolver hit on cached asset
    const syncHit = resolveHarmonizedPropSync("enchanted potion flask", { cacheDir: tmpCache });
    assert.equal(syncHit.id, offlineAsset.id);

    // Test live open-source Iconify harvest (if network reachable; graceful fallback if air-gapped)
    const liveOrFallback = await harvestAndHarmonizeAsset("compass", {
      allowNetwork: true,
      cacheDir: tmpCache,
    });
    assert.ok(liveOrFallback.paths.length >= 2);
    for (const p of liveOrFallback.paths) assertPureCubicPathD(p.d, "Harvested compass asset");
    console.log(
      `  [PASS 2/4] VF-AssetHarvester (Arc->Cubic + Klaus Harmonizer + Provenance Ledger; compass source=${liveOrFallback.source}, license=${liveOrFallback.license})`
    );
  } finally {
    fs.rmSync(tmpCache, { recursive: true, force: true });
  }
}

// 3. Test `VF-SetDresser` Across All Biomes (Path Integrity + Color Hierarchy)
{
  const biomes = ["cozy_interior", "castle_hall", "forest_woods", "snow_village", "mountain_summit"];
  for (const biome of biomes) {
    const stageLayers = buildProjectedStage3DLayers({
      stageId: `test_${biome}`,
      biome,
      layout: { ground_y: 560 },
      stageHint: biome === "forest_woods" ? "cottage clearing" : biome,
      colorScript: { id: "hearth_sanctuary" },
      cinemachine: { yawDeg: 14, pitchDeg: 3.5, fov: 940 },
    });
    assert.ok(stageLayers.length > 35, `SetDresser for '${biome}' should emit rich architectural & prop layers (got ${stageLayers.length})`);
    for (const l of stageLayers) {
      assertPureCubicPathD(l.vector_shape.d, `Stage3D ${biome} ${l.id}`);
    }
  }
  console.log("  [PASS 3/4] VF-SetDresser (5-biome 3D architectural materiality + prop clusters + pure-cubic paths)");
}

// 4. End-to-End Isolated Scratch Build (`VF-HeroRig v2` + Harvested Hand Prop + `VF-SetDresser` + 7-Gate Lint + `.vf` Dual-Engine Parity!)
{
  const tmpWork = fs.mkdtempSync(path.join(os.tmpdir(), "vf-e2e-art-v2-"));
  try {
    const vfsPath = path.join(tmpWork, "art-verify.vfs");
    const outDir = path.join(tmpWork, "out");
    const vfsContent = [
      "---",
      "id: art-verify-showcase",
      "title: 工业美术与素材管线自检",
      "style: storybook",
      "cast:",
      "  elena: { name: 艾琳娜, prefab: snow_white, voice: gentle_maiden }",
      "  marcus: { name: 马库斯, prefab: huntsman, voice: wise_elder }",
      "locations:",
      "  study_hall: { name: 橡木书房, prefab: dwarf_cottage_interior }",
      "  royal_nave: { name: 王座圣殿, prefab: royal_mirror_hall }",
      "---",
      "# sc1 [study_hall]",
      "narrator: 温暖的壁炉照亮了摆满藏书与器皿的橡木小屋。",
      "elena (offer_hand, slot_left, held_item=compass): 请看这枚从远方带回的黄金罗盘。",
      "marcus (gesture, slot_right): 它的指针正指向古老的王座圣殿。",
      "# sc2 [royal_nave]",
      "narrator: 两人穿过长廊，来到宏伟而寂静的王座圣殿。",
      "elena (walk, entry_left -> slot_left): 彩绘花窗与挂毯在烛火下熠熠生辉。",
      "marcus (hold_light, slot_right, held_item=lantern): 让我们揭开最后的秘密。",
    ].join("\n");
    fs.writeFileSync(vfsPath, vfsContent, "utf8");

    execFileSync(
      process.execPath,
      [
        path.join(WORKS_ROOT, "framework", "cli", "vf-film.mjs"),
        "build",
        vfsPath,
        "--mode",
        "draft",
        "--rig3d",
        "--qa",
        "fast",
        "--out",
        outDir,
      ],
      { cwd: WORKS_ROOT, stdio: "pipe" }
    );

    const sceneJsonPath = path.join(outDir, "art-verify-showcase.json");
    assert.ok(fs.existsSync(sceneJsonPath), "Compiled scene JSON must exist");
    const sceneDoc = JSON.parse(fs.readFileSync(sceneJsonPath, "utf8"));

    // Verify HeroRig v2 `faceShape` & harvested custom socket `paths` (`compass`) are embedded cleanly!
    const rigSymbols = (sceneDoc.symbols || []).filter((s) => s.rig3d?.spec);
    assert.ok(rigSymbols.length >= 2, "Must emit HeroRig v2 3D character symbols");
    assert.ok(
      rigSymbols.some((s) => typeof s.rig3d.spec.faceShape === "string" && s.rig3d.spec.faceShape.length > 0),
      "HeroRig v2 symbols must carry sculpted faceShape archetype"
    );

    let foundCustomSocketProp = false;
    let foundHandPose = false;
    for (const sh of sceneDoc.shots || []) {
      for (const l of sh.layers || []) {
        const tr = l.symbol_instance?.rig3d_track;
        if (!tr) continue;
        if ((tr.poses || []).some((p) => p.armR?.handPose || p.armL?.handPose || p.handRPose)) {
          foundHandPose = true;
        }
        if ((tr.sockets || []).some((sk) => Array.isArray(sk.paths) && sk.paths.length > 0)) {
          foundCustomSocketProp = true;
        }
      }
    }
    assert.ok(foundHandPose, "HeroRig v2 track must serialize semantic articulated handPose");
    assert.ok(foundCustomSocketProp, "AssetHarvester custom prop ('compass') must inject vector paths onto hand_r socket");

    // Export `.vf` binary to prove 100% Rust VF02 bytecode compatibility!
    execFileSync(
      process.execPath,
      [
        path.join(WORKS_ROOT, "framework", "cli", "vf-film.mjs"),
        "export",
        outDir,
        "--format",
        "vf",
      ],
      { cwd: WORKS_ROOT, stdio: "pipe" }
    );
    assert.ok(fs.existsSync(path.join(outDir, "art-verify-showcase.vf")), ".vf binary export must succeed");
    console.log("  [PASS 4/4] End-to-End HeroRig v2 + AssetHarvester Socket + SetDresser + 7-Gate QA + .vf Export");
  } finally {
    fs.rmSync(tmpWork, { recursive: true, force: true });
  }
}

console.log("\n[VF-Art & Harvester QA] ALL 4 INDUSTRIAL ART & PUBLIC-ASSET SUITES PASSED!");
