/**
 * VF-Framework v8 — Mature Open-Source Library Replacement End-to-End Verification Suite
 * (`framework/qa/test-mature-library-replacements.mjs`)
 *
 * Verifies all 7 replaced hand-rolled capability groups end-to-end (zero bitmap rendering):
 *  1. Neural `WordBoundary` millisecond alignment + V8 ICU `Intl.Segmenter("zh-CN")` NLP
 *  2. `@tonejs/midi` + `spessasynth_core` SoundFont2 (`.sf2`) sampled orchestra + acoustic Foley
 *  3. `svgo` + `svgson` + `svgpath` + `svg-path-bbox` + `culori` geometry & color core
 *  4. `yaml` frontmatter & series-bible parsing + `@xstate/fsm` vitality FSM + `kiwi.js` Cassowary de-overlap
 *  5. `three` (`OBJLoader`, `BVHLoader`, `Vector3`) 3D mesh & mocap pipeline
 *  6. `d3-scale` + `d3-shape` + `@dagrejs/dagre` pure-vector animated infographics
 *  7. Node 24 native `node:sqlite` (`DatabaseSync` WAL) incremental Shot DAG store
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { alignVisemesFromWordBoundaries, VISEME_ALGO_VERSION, synthesizeCleanBgmMp3 } from "../audio/audio-synthesizer.mjs";
import { synthesizeAdaptiveFilmScoreMp3, ensureSfxAssets } from "../audio/sound-designer.mjs";
import { splitSourceNarrativeSentences } from "../director/story-readability.mjs";
import { normalizeAndTransformSvgPath, computeExactPathBBox, parseCssColorToRgba, parseSvgAst } from "../core/svg-geometry-core.mjs";
import { parseVfsScreenplay } from "../contracts/vfs-parser.mjs";
import { parseActorPlacementPeg, parseSceneHeaderPeg } from "../contracts/vfs-grammar.mjs";
import { parseSeriesYamlOrJson } from "../series/series-bible.mjs";
import { ACTOR_VITALITY_FSM } from "../compiler/01-world-state-solver.mjs";
import { parseObjMesh } from "../assets/mesh-to-vector.mjs";
import { loadBvhClip, sampleBvhPoseFrame } from "../rig3d/bvh-loader-and-fabrik.mjs";
import { buildAnimatedInfographicLayers } from "../infographics/infographic-builder.mjs";
import { ShotDagStore } from "../series/incremental-dag.mjs";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vf-mature-libs-"));

try {
  console.log("# VF-QA: Mature Open-Source Library Replacements Suite");

  // 1. Neural WordBoundary Alignment & ICU Intl.Segmenter
  assert.equal(VISEME_ALGO_VERSION, "neural-wordboundary-pinyin-v4");
  const aligned = alignVisemesFromWordBoundaries(
    [
      { startSec: 0.12, durSec: 0.34, text: "白雪公主" },
      { startSec: 0.56, durSec: 0.28, text: "醒来了" },
    ],
    1.1,
    0.05
  );
  assert.ok(aligned.visemes.length >= 6, `Expected >= 6 aligned visemes, got ${aligned.visemes.length}`);
  assert.equal(aligned.visemes[aligned.visemes.length - 1][1], "X", "Must close mouth to X at end");
  const sents = splitSourceNarrativeSentences("隆冬时节，大雪纷飞。王后坐在乌木窗框前缝衣。她盼望一个皮肤如雪的女儿。");
  assert.equal(sents.length, 3, "Intl.Segmenter must split 3 Chinese sentences cleanly");
  console.log("  [PASS 1/7] Neural WordBoundary alignment + ICU Intl.Segmenter verified.");

  // 2. SoundFont2 Sampled Orchestra & Acoustic Foley
  const bgmOut = path.join(tmpDir, "bgm.mp3");
  synthesizeCleanBgmMp3(bgmOut, { durationSec: 2.5, style: "storybook" });
  assert.ok(fs.existsSync(bgmOut) && fs.statSync(bgmOut).size > 2000, "SF2 BGM MP3 must be non-empty");
  const scoreOut = path.join(tmpDir, "score.mp3");
  synthesizeAdaptiveFilmScoreMp3(scoreOut, {
    solvedShots: [{ duration: 3.0, color_script: { id: "royal_omen" }, intensity: 0.82 }],
    totalDuration: 3.5,
    style: "storybook",
  });
  assert.ok(fs.existsSync(scoreOut) && fs.statSync(scoreOut).size > 2000, "SF2 adaptive film score MP3 must be non-empty");
  const sfxDir = path.join(tmpDir, "sfx");
  const sfxMap = ensureSfxAssets(sfxDir);
  assert.equal(Object.keys(sfxMap).length, 18, "Must generate all 18 SF2/lavfi SFX & ambience cues");
  for (const fn of Object.values(sfxMap)) {
    const p = path.join(sfxDir, fn);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 400, `Missing or empty SFX file: ${fn}`);
  }
  console.log("  [PASS 2/7] @tonejs/midi + spessasynth_core SF2 orchestra & 18 Foley cues verified.");

  // 3. svgo + svgson + svgpath + svg-path-bbox + culori
  const arcRes = normalizeAndTransformSvgPath("M 0,50 A 50,50 0 1,1 100,50", { transformStr: "translate(10, 20)" });
  assert.ok(!/[Aa]/.test(arcRes.d), "Arcs must be converted to pure cubic Béziers");
  const exactBb = computeExactPathBBox("M 0,0 C 0,100 100,100 100,0");
  assert.ok(exactBb.maxY < 76 && exactBb.maxY > 74, `Exact cubic extrema maxY should be 75, got ${exactBb.maxY}`);
  const col = parseCssColorToRgba("hsl(210, 80%, 50%)", 0.5);
  assert.deepEqual(col, [25, 128, 230, 128]);
  const ast = parseSvgAst(`<svg viewBox="0 0 100 100"><!-- comment --><circle cx="50" cy="50" r="20" fill="crimson"/></svg>`, { runSvgo: true });
  assert.equal(ast.name, "svg");
  console.log("  [PASS 3/7] svgo + svgson + svgpath + svg-path-bbox + culori verified.");

  // 4. yaml + @xstate/fsm
  const vfs = parseVfsScreenplay(`---
id: demo_yaml
title: "Yaml Test"
cast:
  hero: 英雄 | hero | male_bright
locations:
  hall: hall (biome=castle)
---
# sc1 [hall] (warm)
> cast: hero@slot_left
hero: 你好！
`);
  assert.equal(vfs.id, "demo_yaml");
  assert.equal(vfs.cast.length, 1);
  const bible = parseSeriesYamlOrJson(`id: my_series\ncast:\n  hero: 英雄 | hero | male_bright\n`);
  assert.equal(bible.cast.hero.name, "英雄");
  assert.equal(ACTOR_VITALITY_FSM.transition("awake_standing", "COLLAPSE").value, "unconscious_supine");
  assert.equal(ACTOR_VITALITY_FSM.transition("unconscious_supine", "AWAKEN").value, "awake_standing");
  assert.equal(ACTOR_VITALITY_FSM.transition("dead_supine", "AWAKEN").value, "dead_supine");
  const pegActor = parseActorPlacementPeg("hero@entry_left->slot_left(pose=walk_a, mood=warm)");
  assert.equal(pegActor.id, "hero");
  assert.equal(pegActor.from, "entry_left");
  assert.equal(pegActor.move_to, "slot_left");
  const pegScene = parseSceneHeaderPeg("# sc1 [palace@dawn] (warm, fade)");
  assert.equal(pegScene.location, "palace");
  assert.equal(pegScene.variant, "dawn");
  console.log("  [PASS 4/7] yaml frontmatter/bible + Peggy PEG DSL + @xstate/fsm vitality invariants verified.");

  // 5. Three.js OBJLoader + BVHLoader
  const obj = parseObjMesh("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n");
  assert.equal(obj.vertices.length, 3);
  assert.equal(obj.faces.length, 1);
  const walkClip = loadBvhClip("walk_cycle");
  assert.ok(walkClip.threeSkeleton && walkClip.threeClip, "BVHLoader must attach threeSkeleton & threeClip");
  const pose = sampleBvhPoseFrame(walkClip, 0.25);
  assert.ok(pose && pose.hips && pose.upLegL, "sampleBvhPoseFrame must return retargeted humanoid joints");
  console.log("  [PASS 5/7] Three.js OBJLoader + BVHLoader verified.");

  // 6. d3-scale + d3-shape + @dagrejs/dagre infographics
  for (const directive of [
    "bar | A=25, B=62, C=94",
    "cutaway | 外层 -> 地幔 -> 核心",
    "flow | 输入 -> 编译 -> 渲染 -> 发布",
  ]) {
    const layers = buildAnimatedInfographicLayers("s1", directive, 3.5, 1280, 720);
    assert.ok(layers.length >= 6, `Infographic '${directive}' should produce >= 6 layers`);
    for (const l of layers) {
      if (l.vector_shape?.d) {
        assert.ok(!/[Aa]/.test(l.vector_shape.d), `Infographic path must not contain SVG arc 'A': ${l.id}`);
      }
    }
  }
  console.log("  [PASS 6/7] d3-scale + d3-shape + @dagrejs/dagre pure-vector infographics verified.");

  // 7. Node 24 built-in node:sqlite WAL ShotDagStore
  const dagDir = path.join(tmpDir, "dag");
  const store1 = new ShotDagStore("sqlite_test", "16:9", dagDir);
  assert.ok(store1.filePath.endsWith(".dag.sqlite"), "ShotDagStore must persist to .dag.sqlite");
  store1.set("hash_a", { shotStart: 0, compiledShot: { id: "s1" } });
  store1.set("hash_b", { shotStart: 3, compiledShot: { id: "s2" } });
  store1.save(new Set(["hash_a"])); // prunes hash_b atomically
  const store2 = new ShotDagStore("sqlite_test", "16:9", dagDir);
  assert.equal(store2.get("hash_a")?.compiledShot?.id, "s1");
  assert.equal(store2.get("hash_b"), null);
  console.log("  [PASS 7/7] Node 24 native node:sqlite WAL ShotDagStore verified.");

  console.log("ALL 7 MATURE OPEN-SOURCE LIBRARY REPLACEMENTS PASSED.");
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
