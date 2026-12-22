/**
 * Industrial Open-Source Libraries & Architecture Integration Verification Suite
 * (`framework/qa/test-industrial-libraries.mjs`)
 *
 * Verifies all 5 root-cause library subsystems:
 *  1. BioVision `.bvh` Motion-Capture Parser & Floor Half-Space ($y \ge 0$) Constrained Leg IK (`bvh-loader-and-fabrik.mjs`)
 *  2. Google Skia `pathkit-wasm` 2D Boolean CSG Union (`skia-boolean-csg.mjs`) + Auto-Patch Dual-Pass Hands
 *  3. Offline `@iconify-json/fluent-emoji-flat` & `@iconify-json/openmoji` Prop Stage (`parametric-3d-prop.mjs`)
 *  4. `zod` Scene & Collective Cast Continuity Reconciliation (`zod-continuity-schema.mjs`)
 *  5. `kiwi.js` Cassowary Exact Post-Evaluation Path-AABB Camera Anti-Decapitation Solver (`cassowary-camera-solver.mjs`)
 */
import assert from "node:assert/strict";
import {
  loadBvhClip,
  solveFabrikChain3D,
  solveFloorConstrainedLowerBodyIK,
} from "../rig3d/bvh-loader-and-fabrik.mjs";
import { createRig3DSpec, evaluateRig3DPose } from "../rig3d/parametric-3d-rig.mjs";
import { unionSvgPathsSkia } from "../assets/skia-boolean-csg.mjs";
import { lookupOfflineLibrarySvg } from "../assets/public-asset-harvester.mjs";
import { buildMacroProp3DLayers } from "../stage3d/parametric-3d-prop.mjs";
import { reconcileAndValidateBeatCastWithZod } from "../contracts/zod-continuity-schema.mjs";
import {
  evaluateExactRig3DWorldBoundsAt,
  refineShotCameraWithCassowary,
} from "../compiler/cassowary-camera-solver.mjs";

async function main() {
  console.log("# VF-QA: Industrial Open-Source Libraries & Architecture Suite");

  // 1. BVH Mocap + 3-Point Floor-Constrained Royal Kneel IK (zero floating rear shin!)
  const walkClip = loadBvhClip("walk_cycle.bvh");
  assert.ok(walkClip.frames.length >= 8 && walkClip.jointByName.has("Hips"), "Must parse standard BioVision .bvh skeleton & frames");

  const princeSpec = createRig3DSpec("prince");
  const kneelIK = solveFloorConstrainedLowerBodyIK(princeSpec, { isKneel: true });
  assert.equal(
    kneelIK.legR.hip[0] + kneelIK.legR.knee,
    90,
    "Rear kneeling leg hipPitch + kneeBend must equal exact 90° horizontal floor contact (never 112° floating!)"
  );
  const fabrikPts = solveFabrikChain3D(
    [[0, 50, 0], [0, 25, 0], [0, 0, 0]],
    [20, -15, 10],
    { floorY: 0 }
  );
  assert.ok(fabrikPts.every((p) => p[1] >= -1e-4), "FABRIK floor half-space must clamp all joints >= floorY=0");
  console.log("  [PASS 1/5] BioVision .bvh parser, FABRIK floor half-space & 90° horizontal kneel IK verified.");

  // 2. Google Skia `pathkit-wasm` Boolean CSG Union + Auto-Patch Seamless Hand Layers
  const mergedD = await unionSvgPathsSkia([
    "M 0,0 L 50,0 L 50,30 L 0,30 Z",
    "M 35,5 L 85,5 L 85,25 L 35,25 Z",
  ]);
  assert.ok(mergedD.startsWith("M ") && mergedD.includes("Z"), "Skia pathkit-wasm must produce valid merged SVG path");
  const handEval = evaluateRig3DPose(princeSpec, { handRPose: "point" });
  const palmFill = handEval.shapes.find((s) => s.id === "hand_R");
  const palmInk = handEval.shapes.find((s) => s.id === "hand_ink_R");
  assert.ok(palmInk?.stroke && !palmFill?.stroke, "Auto-Patch hand must separate outer ink underlay from stroke-free skin interior");
  console.log("  [PASS 2/5] Google Skia pathkit-wasm Boolean Union & Auto-Patch dual-pass seamless contours verified.");

  // 3. Offline Fluent Emoji Flat & OpenMoji Vector Asset Resolution (no more fried-egg procedural shoes!)
  for (const q of ["iron_shoe", "comb", "ribbon", "sewing-needle", "drop-of-blood", "red-apple", "trophy", "rose"]) {
    const hit = lookupOfflineLibrarySvg(q);
    assert.ok(hit && hit.svg.includes("<path"), `Offline vector library must resolve '${q}'`);
  }
  const shoeLayers = buildMacroProp3DLayers({ shotId: "S122", propId: "v8_red_iron_shoes", subtitle: "烧红的铁鞋" });
  assert.ok(
    shoeLayers.some((l) => l.id.includes("iron_shoe_L")) && shoeLayers.some((l) => l.id.includes("flame_")),
    "Iron-shoes prop stage must emit sculpted left/right library shoes + forge flames"
  );
  console.log("  [PASS 3/5] Offline @iconify-json/fluent-emoji-flat & @iconify-json/openmoji macro prop stage verified.");

  // 4. Zod Scene & Collective Cast Continuity Reconciliation
  const castDefs = new Map([
    ["prince", { id: "prince", name: "王子", prefab: "prince" }],
    ["snow", { id: "snow", name: "白雪公主", prefab: "snow", forms: { default: "snow" } }],
    ["evil_q", { id: "evil_q", name: "恶毒王后", prefab: "queen", forms: { default: "queen", disguise: "hag" } }],
    ["dwarf_1", { id: "dwarf_1", name: "矮人一", prefab: "dwarf" }],
  ]);
  const actorStates = new Map([
    ["evil_q", { id: "evil_q", form: "disguise", prefab_id: "hag", vitality: "awake" }],
  ]);
  const banquetSpecs = [{ id: "prince" }, { id: "snow" }];
  reconcileAndValidateBeatCastWithZod({
    scene: { id: "sc9" },
    beat: { id: "b1", speaker: "narrator", text: "恶毒王后受邀赴宴，骇然认出新王后正是白雪公主！" },
    rawActorSpecs: banquetSpecs,
    castDefs,
    actorStates,
  });
  assert.ok(
    banquetSpecs.some((a) => a.id === "evil_q" && a.form === "default"),
    "Zod continuity reconciler must stage named banquet antagonist in restored regal form"
  );
  console.log("  [PASS 4/5] Zod narrative-to-stage continuity schema & cast reconciliation verified.");

  // 5. `kiwi.js` Cassowary Exact-Geometry Camera Anti-Decapitation Solver
  const mockShot = {
    id: "S113",
    shot_size: "CU",
    primary_subject: "snow",
    duration: 1.5,
    has_letterbox: true,
    camera: {
      start_pos: [0, 125],
      end_pos: [0, 125],
      start_zoom: 1.75,
      end_zoom: 1.75,
    },
  };
  const snowSpec = createRig3DSpec("princess");
  refineShotCameraWithCassowary({
    sh: mockShot,
    builtRigActors: [
      {
        actor_id: "snow",
        rig3dDef: snowSpec,
        rigTrack: { poses: [{ t: 0, pos: [0, -80, 0], pelvisRot: [0, 76, 89] }] },
        rigScale: [1, 1],
        sampleWorldPos: () => [640, 560],
      },
      {
        actor_id: "prince",
        rig3dDef: princeSpec,
        rigTrack: { poses: [{ t: 0, pos: [0, 0, 0], pelvisRot: [0, 28, 0] }] },
        rigScale: [1, 1],
        sampleWorldPos: () => [480, 555],
      },
    ],
    W: 1280,
    H: 720,
  });
  const exactPrinceBox = evaluateExactRig3DWorldBoundsAt(
    princeSpec,
    { poses: [{ t: 0, pos: [0, 0, 0], pelvisRot: [0, 28, 0] }] },
    [480, 555],
    [1, 1],
    0
  );
  const screenY = 360 + (exactPrinceBox.y0 - 360 - mockShot.camera.start_pos[1]) * mockShot.camera.start_zoom;
  assert.ok(
    screenY >= 84,
    `Cassowary kiwi.js solver must keep co-star's crown clear of 78px letterbox (got screenY=${screenY.toFixed(1)}px)`
  );
  console.log(`  [PASS 5/5] kiwi.js Cassowary exact-AABB camera solver verified (co-star crown screenY=${screenY.toFixed(1)}px >= 84px).`);
  console.log("ALL 5 INDUSTRIAL LIBRARY SUBSYSTEMS PASSED.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
