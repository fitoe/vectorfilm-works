/**
 * VF-Framework v6 — True Route A (`designer2d`) End-to-End Smoke & Lint Verification Suite
 */
import assert from "node:assert/strict";
import {
  buildDesignerHeldPropLayers,
  synthesizeDesigner2DActorSuite,
} from "../designer2d/designer-character-rig.mjs";
import {
  buildDesigner2DCrystalBierSymbols,
  buildDesigner2DMacroPropLayers,
  buildDesigner2DStageLayers,
} from "../designer2d/designer-stage-composer.mjs";
import { auditCompiledProjectDocument } from "./project-lint-gate.mjs";

const castSpecs = [
  { id: "mother_q", name: "善良王后", voice: "female_gentle" },
  { id: "evil_q", name: "恶毒王后", voice: "female_regal" },
  { id: "evil_q", name: "恶毒王后", voice: "female_crone", form: "disguise" },
  { id: "mirror", name: "魔镜", voice: "male_deep", traits: { locomotion: "none" } },
  { id: "snow", name: "白雪公主", voice: "female_gentle" },
  { id: "hunter", name: "猎人", voice: "male_deep" },
  { id: "dwarf_1", name: "矮人长老", voice: "male_deep" },
  { id: "dwarf_2", name: "铁匠矮人", voice: "male_bright" },
  { id: "dwarf_7", name: "小七矮人", voice: "child_gentle" },
  { id: "prince", name: "王子", voice: "male_bright" },
];

const symbols = [];
const propSymMap = new Map();

for (const c of castSpecs) {
  const key = c.form ? `${c.id}_${c.form}` : c.id;
  const suite = synthesizeDesigner2DActorSuite(key, { id: key, traits: c.traits || {} }, c, c.form || "default");
  symbols.push(suite.upright.symbolDef);
  if (suite.kneel.symbolDef.id !== suite.upright.symbolDef.id) symbols.push(suite.kneel.symbolDef);
  if (suite.seated.symbolDef.id !== suite.upright.symbolDef.id) symbols.push(suite.seated.symbolDef);
  if (suite.supine.symbolDef.id !== suite.upright.symbolDef.id) symbols.push(suite.supine.symbolDef);

  // Verify pure-vector compactness (< 220 layers per character symbol!)
  assert.ok(suite.upright.symbolDef.layers.length < 220, `${key} upright layer count ${suite.upright.symbolDef.layers.length} >= 220`);
  // Verify mouth sits strictly below eyes
  assert.ok(suite.upright.bounds.mouthLocal[1] > suite.upright.bounds.eyeLocal[1] + 2, `${key} mouth not below eyes`);
}

// Verify held prop synthesis
const held = buildDesignerHeldPropLayers(
  "S01",
  { actor_id: "evil_q", vitality: "awake", posture: "standing", held_item: "poison_apple" },
  "S01_act_evil_q",
  [48, -142],
  propSymMap
);
assert.equal(held.length, 1);
for (const ps of propSymMap.values()) symbols.push(ps);

// Verify stages, bier & macro props
const stageIds = [
  "winter_castle_window",
  "royal_mirror_hall",
  "dark_thorn_woods",
  "dwarf_cottage_interior",
  "queen_alchemy_dungeon",
  "cottage_doorstep_clearing",
  "moonlit_glass_glade",
  "dawn_kingdom_hill",
];
for (const sid of stageIds) {
  const stgLayers = buildDesigner2DStageLayers({ stageId: sid, stageHint: sid, W: 1280, H: 720, groundY: 580 });
  assert.ok(stgLayers.length >= 6 && stgLayers.length <= 260, `Stage ${sid} unexpected layer count: ${stgLayers.length}`);
}

const bier = buildDesigner2DCrystalBierSymbols("v8_glass_bier", -42);
symbols.push(bier.backSymbolDef, bier.frontSymbolDef);

for (const pid of ["v8_needle_blood_snow", "v8_ribbon_venom_comb", "v8_half_red_apple", "v8_red_iron_shoes"]) {
  const mp = buildDesigner2DMacroPropLayers({ shotId: "S99", propId: pid, W: 1280, H: 720 });
  assert.ok(mp.length >= 6, `Macro prop ${pid} too few layers`);
}

// Run full Gates 1..10 lint audit on synthesized character & setpiece symbols!
const mockDoc = {
  canvas: { width: 1280, height: 720 },
  symbols,
  shots: [
    {
      id: "S01",
      start: 0,
      duration: 2.0,
      camera: { position: [0, 0], zoom: 1.0 },
      layers: [
        {
          id: "S01_act_evil_q",
          symbol_instance: { symbol: "sym_des2d_evil_q", slots: { pose: "hold_light", mouth: "X", eyes: "open", expression: "fury" } },
          transform: { position: [640, 580], scale: [1, 1], rotation: 0, opacity: 1, z: 12 },
        },
        ...held,
      ],
    },
  ],
};
const qaShots = [
  {
    shot_id: "S01",
    shot_size: "MS",
    duration: 2.0,
    actors: [{ actor_id: "evil_q", vitality: "awake", posture: "standing", held_item: "poison_apple" }],
  },
];
const errs = auditCompiledProjectDocument(mockDoc, qaShots, { aspect: "16:9" });
if (errs.length > 0) {
  console.error("Lint errors:", errs);
  process.exit(1);
}
console.log(`[PASS] True Route A designer2d smoke test passed (${symbols.length} symbols, 0 lint errors across Gates 1..10)!`);
