/**
 * VF-Framework v8 — Pure-Vector Audit Root-Fixes Regression Suite
 * (`framework/qa/test-pure-vector-audit-fixes.mjs`)
 *
 * Verifies all 7 engineering & pure-vector rendering root fixes without remaking any production film.
 */
import assert from "node:assert/strict";
import path from "node:path";
import { WORKS_ROOT } from "../core/engine-bridge.mjs";
import { loadPrefabRegistry } from "../prefab-loader/svg-prefab-compiler.mjs";
import { normalizeMoodToken, normalizePoseToken, parseVfsToStoryGraph } from "../contracts/vfs-parser.mjs";
import { solveWorldStateTimeline } from "../compiler/01-world-state-solver.mjs";
import { buildDesignerHeldPropLayers, synthesizeDesigner2DActorSuite } from "../designer2d/designer-character-rig.mjs";
import { buildDeclarativeSetDressedStageLayers } from "../designer2d/declarative-set-dresser.mjs";
import { buildDesigner2DCrystalBierSymbols } from "../designer2d/designer-stage-composer.mjs";
import { auditPureVectorSceneGraph, auditSetDressingOntology } from "./vector-scene-inspector.mjs";

const reg = loadPrefabRegistry(path.join(WORKS_ROOT, "prefabs"));

// 1. Verify 95+ Pose & Mood Synonyms + Per-Actor Mood Isolation
assert.equal(normalizeMoodToken("enraged"), "fury");
assert.equal(normalizeMoodToken("tense"), "ominous");
assert.equal(normalizeMoodToken("alarmed"), "sorrow");
assert.equal(normalizeMoodToken("tender"), "gentle");
assert.equal(normalizePoseToken("inspecting"), "lean_over");
assert.equal(normalizePoseToken("standing_gentle"), "idle");
assert.equal(normalizePoseToken("sewing"), "hold_light");

// 2. Verify World-State Clause Attribution, Rescue Awakening, Cross-Scene Faint Reset & Child Age Scale
const testVfs = `---
id: test-audit-fixes
title: 回归测试
style: storybook
cast:
  heroine: 少女 | snow_white | female_gentle
  villain: 反派 | royal_queen (disguise=peddler_hag) | female_regal (disguise=female_crone)
  helper: 守护者 | forest_dwarf | male_deep
locations:
  loc_a: cottage_doorstep_clearing
  loc_b: cottage_doorstep_clearing
---

# sc01_childhood [loc_a] (warm, fade)
> cast: heroine@center(standing_gentle, joy)
silent (1.0s, warm): 少女到了七岁时美丽如晴朗白昼。

# sc02_faint_and_rescue [loc_a] (ominous, fade)
> cast: villain@slot_left(sly, form=disguise), heroine@center(tender)
silent (1.0s, ominous): 反派勒紧系带，少女倒在地上断了呼吸。
> exit: villain
> enter: helper@entry_right->slot_right(determined)
silent (1.0s, warm): 守护者连忙剪断系带，少女微微喘出一口气，慢慢苏醒过来。

# sc03_next_visit [loc_b] (ominous, fade)
> cast: villain@slot_left(form=disguise), heroine@center(gentle)
villain (sly): 好货色，快来看看吧！

# sc04_villain_end [loc_b] (fury, fade)
> cast: heroine@slot_left(warm), villain@slot_right(enraged)
silent (1.2s, fury): 反派被迫穿上烧红的铁鞋跳起舞来，直至倒地毙命。
`;

const rawStory = parseVfsToStoryGraph(testVfs);
const solved = solveWorldStateTimeline(rawStory, reg);

// sc01: 7-year-old age_scale = 0.72
const sc1Hero = solved.scenes[0].beats[0].actors.find((a) => a.id === "heroine");
assert.equal(sc1Hero.age_scale, 0.72, "7-year-old character must receive age_scale=0.72");

// sc02: Beat 0 collapses heroine ONLY (villain stays standing!), Beat 1 wakes heroine on silent rescue!
const sc2b0Hero = solved.scenes[1].beats[0].actors.find((a) => a.id === "heroine");
const sc2b0Vil = solved.scenes[1].beats[0].actors.find((a) => a.id === "villain");
assert.equal(sc2b0Hero.posture, "lying_supine");
assert.equal(sc2b0Vil.posture, "standing", "Villain must NOT be mis-collapsed by victim collapse clause");
const sc2b1Hero = solved.scenes[1].beats[1].actors.find((a) => a.id === "heroine");
assert.equal(sc2b1Hero.vitality, "awake", "Silent rescue clause must wake heroine within sc02");
assert.equal(sc2b1Hero.posture, "standing");

// sc03: Heroine must start standing & awake when disguised visitor arrives!
const sc3b0Hero = solved.scenes[2].beats[0].actors.find((a) => a.id === "heroine");
assert.equal(sc3b0Hero.posture, "standing");
assert.equal(sc3b0Hero.vitality, "awake");

// sc04: Per-actor mood isolation (heroine keeps 'warm', villain gets 'fury') & villain collapses on '倒地毙命'!
const sc4b0Hero = solved.scenes[3].beats[0].actors.find((a) => a.id === "heroine");
const sc4b0Vil = solved.scenes[3].beats[0].actors.find((a) => a.id === "villain");
assert.equal(sc4b0Hero.mood, "warm", "Bystander heroine must retain 'warm' mood instead of copying beat 'fury'");
assert.equal(sc4b0Vil.posture, "lying_supine", "Villain must collapse on '倒地毙命' clause");

// 3. Verify Held-Prop Embroidery Hoop & Zero Blue-Diamond Fallback + Stern Mouth Variant 'S'
const propMap = new Map();
const embLayers = buildDesignerHeldPropLayers("S01", { actor_id: "q", vitality: "awake", posture: "seated", held_item: "embroidery" }, "S01_act_q", [36, -120], propMap);
assert.equal(embLayers.length, 1);
assert.ok(embLayers[0].symbol_instance.symbol.includes("sewing-needle_hoop"), "embroidery must map to sewing-needle_hoop, never gem-stone");

const unknownHeld = buildDesignerHeldPropLayers("S02", { actor_id: "q", vitality: "awake", posture: "standing", held_item: "prop" }, "S02_act_q", [36, -120], propMap);
assert.equal(unknownHeld.length, 0, "Generic 'prop' must render empty hand, never glowing blue diamond");

const qSuite = synthesizeDesigner2DActorSuite("villain", null, { id: "villain", name: "继母王后", prefab: "royal_queen" });
assert.ok(qSuite.upright.symbolDef.layers.some((l) => l.slot === "mouth" && l.slot_variant === "S"), "Character rig must include stern closed mouth variant 'S'");

// 4. Verify Window-Opening Clearance for wall_sconce + Narrative Creature Materializer + Coffin Gold Inscription
const ebonyLayers = buildDeclarativeSetDressedStageLayers({
  stageId: "stg_ebony",
  setSpec: {
    shell: "palace_chamber",
    time_of_day: "winter_day",
    focal_elements: ["ebony_window"],
    foreground: "curtains",
    props: [{ icon: "candle", x: 0.66, size: 42, plane: "mid", mount: "wall_sconce", count: 1 }],
  },
  W: 1280,
  H: 720,
  groundY: 580,
});
const sconceBracket = ebonyLayers.find((l) => l.id.includes("_sconce_pl_"));
assert.ok(sconceBracket, "wall_sconce bracket must exist");
const sconceXs = sconceBracket.vector_shape.d.match(/-?\d+(?:\.\d+)?/g).filter((_, i) => i % 2 === 0).map(Number);
const sconceCenterX = (Math.min(...sconceXs) + Math.max(...sconceXs)) * 0.5;
assert.ok(sconceCenterX < 640 || sconceCenterX > 1050, `wall_sconce (${sconceCenterX}) must be snapped outside ebony_window glass [670..1020]!`);

const boarStage = buildDeclarativeSetDressedStageLayers({
  stageId: "stg_boar",
  setSpec: { shell: "pine_forest", time_of_day: "dusk", focal_elements: [], foreground: "pines", props: [{ icon: "rock", x: 0.2, size: 50, plane: "ground", mount: "ground", count: 1 }] },
  narrativeText: "猎人刺死一头小野猪取肺和肝交差。",
});
assert.ok(boarStage.some((l) => l.id.includes("_nar_boar")), "Stage mentioning 野猪 must materialize pure-vector boar layers");

const coffinSyms = buildDesigner2DCrystalBierSymbols("crystal_coffin", -52);
assert.ok(coffinSyms.frontSymbolDef.layers.some((l) => l.id.includes("_gold_inscription")), "Crystal coffin must include golden royal inscription filigree");

// 5. Verify Pure-Vector Inspector New Hard Gates
const ontoErrs = auditSetDressingOntology(new Map([
  ["loc_bad1", { shell: "cathedral_banquet", props: [{ icon: "trophy", mount: "table", x: 0.5, size: 40 }] }],
  ["loc_bad2", { shell: "pine_forest", props: [{ icon: "gem-stone", mount: "ground", x: 0.5, size: 40 }] }],
]));
assert.ok(ontoErrs.some((e) => e.includes("AnachronisticTrophy")), "Must block modern sports trophy");
assert.ok(ontoErrs.some((e) => e.includes("OutdoorLooseGemstone")), "Must block outdoor loose gem-stone");

const graphErrs = auditPureVectorSceneGraph(
  {
    symbols: [{ id: "sym_des2d_hero", layers: [] }],
    shots: [{ id: "S01", layers: [{ id: "S01_act_hero", filters: [{ kind: "drop_shadow" }], symbol_instance: { symbol: "sym_des2d_hero" } }] }],
    tracks: [],
  },
  [{ shot_id: "S01", scene_id: "sc_t", actors: [{ actor_id: "hag", form: "disguise", posture: "standing" }, { actor_id: "hero", form: "default", posture: "lying_supine" }] }]
);
assert.ok(graphErrs.some((e) => e.includes("MuddyHaloFilter")), "Must block muddy drop_shadow halo on Designer2D character");
assert.ok(graphErrs.some((e) => e.includes("UnexpectedSupineAtSceneStart")), "Must block cross-scene faint leakage at scene start");

console.log("[PASS] All 7 pure-vector audit root fixes & regression gates verified (0 errors)!");
