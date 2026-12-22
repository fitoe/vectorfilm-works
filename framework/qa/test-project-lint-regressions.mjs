/**
 * Automated Regression Verification Suite for `project-lint-gate.mjs`
 * (`framework/qa/test-project-lint-regressions.mjs`)
 *
 * Verifies 0 false-positives on clean production master AND 100% deterministic catch rate
 * across all historical structural, kinematic, anatomical, cardinality, and container defects.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { WORKS_ROOT } from "../core/engine-bridge.mjs";
import { auditCompiledProjectDocument } from "./project-lint-gate.mjs";
import { buildRig3DSymbolDef } from "../rig3d/parametric-3d-rig.mjs";

const outDir = path.join(WORKS_ROOT, "outputs", "snow-white-v8");
const manifest = JSON.parse(fs.readFileSync(path.join(outDir, "qa-manifest.json"), "utf8"));
const master = manifest.masters["16:9"];
const cleanDoc = JSON.parse(fs.readFileSync(path.join(outDir, master.scene_file), "utf8"));
const qaShots = master.shots;

const cloneDoc = () => JSON.parse(JSON.stringify(cleanDoc));

// 0. Baseline Clean Production Master -> MUST have 0 errors
const baselineErrors = auditCompiledProjectDocument(cleanDoc, qaShots, { aspect: "16:9" });
assert.deepEqual(baselineErrors, [], `Expected 0 errors on clean master, got:\n${baselineErrors.join("\n")}`);
console.log("  [PASS 0/7] Clean production master passed all 6 static gates with 0 false positives.");

// 1A. Regression: Cross-bone front-arm cuff/hand bound to back-arm bone (`walk_b` tearing)
{
  const doc = cloneDoc();
  const sym = doc.symbols.find((s) => s.layers?.some((l) => /_cf_af_wb$/.test(l.id)));
  const backBone = sym.layers.find((l) => /___bone_arm_back$/.test(l.id));
  const cuff = sym.layers.find((l) => /_cf_af_wb$/.test(l.id));
  cuff.parent = backBone.id;
  const errs = auditCompiledProjectDocument(doc, qaShots);
  assert(errs.some((e) => e.includes("[Gate1/CrossBone]")), `Expected [Gate1/CrossBone], got: ${errs.join(" | ")}`);
  console.log("  [PASS 1/7] Caught cross-bone walking hand/cuff tearing ([Gate1/CrossBone]).");
}

// 1B. Regression: Walk-cycle bone swing half-period (0.46s) desynced from 0.23s pose step interval
{
  const doc = cloneDoc();
  const sym = doc.symbols.find((s) => s.id === "sym_v8_jealous_monarch");
  const frontBone = sym.layers.find((l) => /___bone_arm_front$/.test(l.id));
  frontBone.transform.rotation.keyframes = frontBone.transform.rotation.keyframes.filter(
    (kf) => kf[0] < 10.0 || kf[0] > 14.0
  );
  frontBone.transform.rotation.keyframes.push(
    [10.0, 11.0],
    [10.46, -11.0, "ease_in_out"],
    [10.92, 11.0, "ease_in_out"],
    [11.38, -11.0, "ease_in_out"],
    [11.84, 11.0, "ease_in_out"],
    [12.30, -11.0, "ease_in_out"],
    [14.0, 0.0]
  );
  frontBone.transform.rotation.keyframes.sort((a, b) => a[0] - b[0]);
  const errs = auditCompiledProjectDocument(doc, qaShots);
  assert(errs.some((e) => e.includes("[Gate1/WalkCadenceDesync]")), `Expected [Gate1/WalkCadenceDesync], got: ${errs.join(" | ")}`);
  console.log("  [PASS 2/7] Caught walk-cycle pose step vs bone half-period desync ([Gate1/WalkCadenceDesync]).");
}

// 2A. Regression: Left/back arm buried at z = -9 behind bodice & skirt
{
  const doc = cloneDoc();
  const sym = doc.symbols.find((s) => s.id === "sym_v8_winter_queen");
  const backBone = sym.layers.find((l) => /___bone_arm_back$/.test(l.id));
  for (const l of sym.layers) {
    if (l.parent === backBone.id && l.slot_variant === "idle") {
      l.transform.z = -9;
      l.vector_shape.d = "M -20,-188 L -8,-188 L -8,-140 L -20,-140 Z";
    }
  }
  const errs = auditCompiledProjectDocument(doc, qaShots);
  assert(errs.some((e) => e.includes("[Gate2/OneArmOccluded]")), `Expected [Gate2/OneArmOccluded], got: ${errs.join(" | ")}`);
  console.log("  [PASS 3/7] Caught left/back arm buried behind clothing/beard ([Gate2/OneArmOccluded]).");
}

// 2B. Regression: Frozen/weak secondary arm during speaking segment [5.0..9.0]
{
  const doc = cloneDoc();
  const sym = doc.symbols.find((s) => s.id === "sym_v8_forest_tracker");
  const backBone = sym.layers.find((l) => /___bone_arm_back$/.test(l.id));
  backBone.transform.rotation.keyframes = backBone.transform.rotation.keyframes.map((kf) =>
    kf[0] >= 5.0 && kf[0] <= 9.0 ? [kf[0], Number((kf[1] * 0.12).toFixed(2))] : kf
  );
  const errs = auditCompiledProjectDocument(doc, qaShots);
  assert(errs.some((e) => e.includes("[Gate2/OneArmFrozen]")), `Expected [Gate2/OneArmFrozen], got: ${errs.join(" | ")}`);
  console.log("  [PASS 4/7] Caught frozen/weak secondary arm during dialogue ([Gate2/OneArmFrozen]).");
}

// 3. Regression: Hearth flame squash_stretch pivot at [0, 0] causing 170px lateral drift
{
  const doc = cloneDoc();
  const hearthSym = doc.symbols.find((s) => s.layers?.some((l) => l.id.includes("hearth_fire")));
  const fire = hearthSym.layers.find((l) => l.id.includes("hearth_fire"));
  fire.vector_shape.deforms[0].pivot = [0, 0];
  const errs = auditCompiledProjectDocument(doc, qaShots);
  assert(errs.some((e) => e.includes("[Gate3/DeformPivotDrift]")), `Expected [Gate3/DeformPivotDrift], got: ${errs.join(" | ")}`);
  console.log("  [PASS 5/7] Caught off-origin hearth flame squash_stretch pivot [0,0] ([Gate3/DeformPivotDrift]).");
}

// 4. Regression: Supine princess stacked twin horizontal front-eyes + unrotated horizontal mouth slit
{
  const doc = cloneDoc();
  const sup = doc.symbols.find((s) => s.id === "sym_v8_fair_maiden_supine");
  sup.layers.push(
    {
      id: "reg_sl_1",
      slot: "eyes",
      slot_variant: "blink",
      vector_shape: { d: "M -98,-51 C -93,-46 -87,-46 -82,-50" },
      transform: { position: [0, 0], rotation: 0, z: 16 },
    },
    {
      id: "reg_sl_2",
      slot: "eyes",
      slot_variant: "blink",
      vector_shape: { d: "M -96,-40 C -91,-36 -85,-36 -81,-39" },
      transform: { position: [0, 0], rotation: 0, z: 16 },
    }
  );
  const mouthA = sup.layers.find((l) => l.slot === "mouth" && l.slot_variant === "A");
  mouthA.vector_shape.d = "M -4.42,0.27 L 5.1,0.27";
  mouthA.transform.position = [-74, -44];
  mouthA.transform.rotation = 0;
  const errs = auditCompiledProjectDocument(doc, qaShots);
  assert(errs.some((e) => e.includes("[Gate4/SupineTwinEyes]")), `Expected [Gate4/SupineTwinEyes], got: ${errs.join(" | ")}`);
  assert(errs.some((e) => e.includes("[Gate4/SupineHorizontalMouth]")), `Expected [Gate4/SupineHorizontalMouth], got: ${errs.join(" | ")}`);
  console.log("  [PASS 6/7] Caught supine stacked front-eyes & sideways horizontal mouth ([Gate4/SupineTwinEyes] + [Gate4/SupineHorizontalMouth]).");
}

// 5. Regression: Seven dwarfs mentioned in scene subtitles with only 1 dwarf drawn + broken coffin sandwich Z
{
  const doc = cloneDoc();
  for (const sh of doc.shots) {
    sh.layers = (sh.layers || []).filter((l) => !/_act_dwarf_[234567]$/.test(l.id));
    const frontBier = sh.layers.find((l) => l.id.includes("_sp_front_bier"));
    if (frontBier) frontBier.transform.z = 5; // below supine occupant z=12!
  }
  const errs = auditCompiledProjectDocument(doc, qaShots);
  assert(errs.some((e) => e.includes("[Gate5/CastCardinality]")), `Expected [Gate5/CastCardinality], got: ${errs.join(" | ")}`);
  assert(errs.some((e) => e.includes("[Gate5/SandwichZOrder]")), `Expected [Gate5/SandwichZOrder], got: ${errs.join(" | ")}`);
  console.log("  [PASS 7/8] Caught 7-dwarf cardinality mismatch & coffin sandwich Z-order violation ([Gate5/CastCardinality] + [Gate5/SandwichZOrder]).");
}

// 6. Regression: Gate 9 Rig3D Character Anatomy, Sub-Part Shadow Bleed, Back-Turn Yaw, Knee-Sliding, Cloned Dwarfs & Off-Screen Macro Socket
{
  const d1 = buildRig3DSymbolDef("sym_rig3d_dw1", "dwarf");
  const d2 = buildRig3DSymbolDef("sym_rig3d_dw2", "dwarf");
  const d3 = buildRig3DSymbolDef("sym_rig3d_dw3", "dwarf");
  const hero = buildRig3DSymbolDef("sym_rig3d_hero", "prince");
  const rigDoc = {
    canvas: { width: 1280, height: 720 },
    symbols: [d1, d2, d3, hero],
    shots: [
      {
        id: "S01",
        start: 0,
        duration: 2.0,
        camera: { position: [0, 700], zoom: 4.1 },
        layers: [
          {
            id: "S01_act_hero",
            filters: [{ kind: "drop_shadow", offset: [0, 2], blur: 4, color: [0, 0, 0, 120] }],
            transform: {
              position: {
                keyframes: [
                  [0, [220, 560], "ease_in_out"],
                  [1.4, [580, 560], "ease_in_out"],
                ],
              },
              scale: [1, 1],
              rotation: 0,
              opacity: 1,
              z: 12,
            },
            symbol_instance: {
              symbol: "sym_rig3d_hero",
              rig3d_track: {
                poses: [
                  {
                    t: 0,
                    pelvisRot: [0, 116, 0],
                    headRot: [0, -10, 0],
                    legL: { hip: [-52, 0, 3], knee: 96 },
                    legR: { hip: [-38, 0, -3], knee: 88 },
                    armL: { shoulder: [-30, 0, 15], elbow: 124 },
                    armR: { shoulder: [-30, 0, -15], elbow: 124 },
                  },
                  {
                    t: 1.4,
                    pelvisRot: [0, 34, 0],
                    legL: { hip: [-52, 0, 3], knee: 96 },
                    legR: { hip: [-38, 0, -3], knee: 88 },
                    armL: { shoulder: [-30, 0, 15], elbow: 40 },
                    armR: { shoulder: [-30, 0, -15], elbow: 40 },
                  },
                ],
              },
            },
          },
        ],
      },
    ],
  };
  const rigQaShots = [
    {
      shot_id: "S01",
      scene_id: "sc_test",
      shot_type: "micro_detail",
      shot_size: "ECU_MOUTH",
      primary_subject: "hero",
      duration: 2.0,
      actors: [{ actor_id: "hero", posture: "standing", vitality: "awake" }],
    },
  ];
  const errs = auditCompiledProjectDocument(rigDoc, rigQaShots);
  assert(errs.some((e) => e.includes("[Gate9/ClonedEnsembleDwarfs]")), `Expected [Gate9/ClonedEnsembleDwarfs], got: ${errs.join(" | ")}`);
  assert(errs.some((e) => e.includes("[Gate9/Rig3DSubPartShadowBleed]")), `Expected [Gate9/Rig3DSubPartShadowBleed], got: ${errs.join(" | ")}`);
  assert(errs.some((e) => e.includes("[Gate9/ExcessiveBackTurnYaw]")), `Expected [Gate9/ExcessiveBackTurnYaw], got: ${errs.join(" | ")}`);
  assert(errs.some((e) => e.includes("[Gate9/KneeSlidingLocomotion]")), `Expected [Gate9/KneeSlidingLocomotion], got: ${errs.join(" | ")}`);
  assert(errs.some((e) => e.includes("[Gate9/MacroSocketOffScreen]")), `Expected [Gate9/MacroSocketOffScreen], got: ${errs.join(" | ")}`);
  console.log("  [PASS 8/8] Caught Rig3D cloned dwarfs, subpart shadow bleed, back-turn yaw, knee-sliding & off-screen macro socket ([Gate9/*]).");
}

console.log("\nALL 8/8 PROJECT-LINT REGRESSION TESTS PASSED!");
