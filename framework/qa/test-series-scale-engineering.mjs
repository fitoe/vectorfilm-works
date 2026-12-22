#!/usr/bin/env node
/**
 * VF-Framework v6 — End-to-End 6-Pillar Series & Long-Form Scale Engineering Test Suite
 * (`framework/qa/test-series-scale-engineering.mjs`)
 *
 * Runs entirely in an isolated OS temp directory (`os.tmpdir()`) using existing curated prefabs,
 * leaving ZERO residue or modifications in `stories/`, `outputs/`, or `prefabs/`.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { WORKS_ROOT } from "../core/engine-bridge.mjs";
import { loadPrefabRegistry } from "../prefab-loader/svg-prefab-compiler.mjs";
import { solveCinemaShots } from "../compiler/02-shot-solver.mjs";
import { solveSpatialAndCamera } from "../compiler/03-spatial-camera-solver.mjs";
import { bakeVfMaster } from "../compiler/04-timeline-baker.mjs";
import { synthesizeStoryAudio } from "../audio/audio-synthesizer.mjs";
import { saveContinuityLedger } from "../series/continuity-ledger.mjs";
import { compileMultiSequenceWorldStory } from "../series/incremental-dag.mjs";
import { buildShardedSequenceContext, outlineLongFormIntoSeries } from "../series/context-sharder.mjs";
import { buildSeriesSharedVfPack, packSceneToHlsStream } from "../series/shared-pack-streamer.mjs";
import { analyzeSeriesAssetImpact, writeSeriesPublishLock } from "../series/impact-analyzer.mjs";
import { auditCompiledProjectDocument } from "./project-lint-gate.mjs";

const require = createRequire(import.meta.url);
const { VectorFilmPlayer } = require("C:/Users/imjzq/Projects/vectorfilm/runtime/vectorfilm-player.js");

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "vf-scale-v6-test-"));
const dagCacheDir = path.join(tmpRoot, "dag-cache");
const prefabsDir = path.join(WORKS_ROOT, "prefabs");

async function buildEpisodeInMemoryToDisk(epDir, outDir, prefabRegistry) {
  const multi = compileMultiSequenceWorldStory(epDir, {
    flags: { mode: "draft" },
    prefabsDir,
    prefabRegistry,
    strict: false,
  });
  const worldStory = multi.worldStory;
  const audioMap = await synthesizeStoryAudio(worldStory, path.join(outDir, "audio"), { mode: "draft" });
  const directed = solveCinemaShots(worldStory, audioMap);
  const solved = solveSpatialAndCamera(directed, worldStory, multi.prefabRegistry, "16:9");
  const master = bakeVfMaster({
    story: worldStory,
    solvedShots: solved,
    prefabRegistry: multi.prefabRegistry,
    bgmRelPath: null,
    sfxTracks: [],
    aspect: "16:9",
    outDir,
    skipCover: true,
    useRig3D: true,
    useDagCache: true,
    dagCacheDir,
  });
  const qm = {
    schema: "vf-qa-manifest/v1",
    story_id: worldStory.id,
    title: worldStory.title,
    style: worldStory.style,
    mode: "draft",
    built_at: new Date().toISOString(),
    masters: {
      "16:9": {
        scene_file: path.basename(master.outJsonPath),
        ...master.qaManifest,
      },
    },
  };
  fs.writeFileSync(path.join(outDir, "qa-manifest.json"), JSON.stringify(qm, null, 2), "utf8");
  saveContinuityLedger(worldStory.continuity_ledger, path.join(outDir, "continuity-ledger.json"));
  if (worldStory._seriesRoot && worldStory.episode) {
    saveContinuityLedger(
      worldStory.continuity_ledger,
      path.join(worldStory._seriesRoot, "ledgers", `${worldStory.episode}.ledger.json`)
    );
  }
  return { worldStory, master, qm };
}

try {
  const prefabRegistry = loadPrefabRegistry(prefabsDir);
  const seriesDir = path.join(tmpRoot, "starlight-chronicles");
  fs.mkdirSync(path.join(seriesDir, "episodes", "ep01", "sequences"), { recursive: true });
  fs.mkdirSync(path.join(seriesDir, "episodes", "ep02", "sequences"), { recursive: true });
  fs.mkdirSync(path.join(seriesDir, "ledgers"), { recursive: true });
  fs.mkdirSync(path.join(seriesDir, "packs"), { recursive: true });

  // ---------------------------------------------------------------------------
  // 1. Pillar 1: OpenUSD-Style Series Bible with 8 Cast Members, Character Variants & Stage Variants
  // ---------------------------------------------------------------------------
  fs.writeFileSync(
    path.join(seriesDir, "series.bible.yaml"),
    [
      `id: starlight-chronicles`,
      `title: 星辉编年史`,
      `style: storybook`,
      `version: 1.0.0`,
      `narrator_voice: narrator_warm`,
      `summary: 多集系列剧工程化回归测试圣经`,
      ``,
      `cast:`,
      `  hero: 远行骑士 | noble_prince | solar_warm`,
      `    variants:`,
      `      cloak: royal_huntsman`,
      `  elder: 守殿长者 | kind_elder | male_deep`,
      `  raider: 暗影刺客 | peddler_hag | female_crone`,
      `  bg_guard_1: 卫兵甲 | forest_dwarf | male_deep`,
      `  bg_guard_2: 卫兵乙 | v8_dwarf_smith | male_deep`,
      `  bg_scholar: 史官 | v8_dwarf_elder | male_deep`,
      `  bg_queen: 远古女王 | royal_queen | female_regal`,
      `  bg_maiden: 圣女 | snow_white | female_gentle`,
      ``,
      `locations:`,
      `  palace_hall: sunlit_palace_hall`,
      `    variants:`,
      `      dawn: (time=dawn, mood=dawn)`,
      `  pine_woods: enchanted_pine_forest`,
      `    variants:`,
      `      night: (time=night, weather=snow, mood=cold)`,
      `  hearth_room: dwarf_cottage_interior`,
      ``,
      `props:`,
      `  star_lantern: lit_match_macro`,
      ``,
    ].join("\n"),
    "utf8"
  );

  // Ep01 has 2 sequences (`seq01.vfs` -> `seq02.vfs`) with ZERO local `cast:` or `locations:` declarations!
  fs.writeFileSync(
    path.join(seriesDir, "episodes", "ep01", "episode.yaml"),
    [
      `id: ep01`,
      `title: 第一集：启程与碎灯`,
      `series: ../../series.bible.yaml`,
      `season_num: 1`,
      `episode_num: 1`,
      `sequences:`,
      `  - id: seq01`,
      `    file: sequences/seq01.vfs`,
      `  - id: seq02`,
      `    file: sequences/seq02.vfs`,
    ].join("\n"),
    "utf8"
  );

  fs.writeFileSync(
    path.join(seriesDir, "episodes", "ep01", "sequences", "seq01.vfs"),
    [
      `---`,
      `episode: ep01`,
      `sequence: seq01`,
      `---`,
      `# sc1 [palace_hall@dawn] (dawn, fade)`,
      `> cast: hero@slot_left, elder@slot_right`,
      `旁白 (0.52): 破晓时分，远行骑士在圣殿接过引路暖灯。`,
      `hero (gesture, warm, 0.72, variant=cloak): 我已换上猎林披风，提着暖灯前往北境松林！`,
      `elder (gesture, gentle, 0.66): 一路小心，暗影刺客正在林中设伏。`,
    ].join("\n"),
    "utf8"
  );

  const ep01Seq02Path = path.join(seriesDir, "episodes", "ep01", "sequences", "seq02.vfs");
  const ep01Seq02Initial = [
    `---`,
    `episode: ep01`,
    `sequence: seq02`,
    `---`,
    `# sc1 [pine_woods@night] (ominous, brisk, fade)`,
    `> cast: hero@slot_left, raider@slot_right`,
    `raider (gesture, fury, 0.85): 把星辉交出来！`,
    `[insert: star_lantern] 旁白 (0.88): 激战之中，星火灯罩摔碎在冰岩上！`,
    `旁白 (0.80): 暗影刺客反噬倒地，彻底死去。`,
  ].join("\n");
  fs.writeFileSync(ep01Seq02Path, ep01Seq02Initial, "utf8");

  const ep01Out = path.join(seriesDir, "outputs", "ep01");
  const ep01Res1 = await buildEpisodeInMemoryToDisk(path.join(seriesDir, "episodes", "ep01"), ep01Out, prefabRegistry);

  // Verify Pillar 1: USD inheritance + character & stage variants
  assert.equal(ep01Res1.worldStory.series_id, "starlight-chronicles");
  const heroCast = ep01Res1.worldStory.cast.find((c) => c.id === "hero");
  assert.equal(heroCast?.forms?.cloak, "royal_huntsman", "Hero should inherit 'cloak' variant form from series.bible.yaml");
  assert.ok(
    ep01Res1.worldStory.locations.some((l) => l.id === "pine_woods__night"),
    "Stage environment variant 'pine_woods@night' should derive 'pine_woods__night'"
  );
  // Verify compiled master passes all 7 static project-lint gates!
  const ep01SceneDoc = JSON.parse(fs.readFileSync(ep01Res1.master.outJsonPath, "utf8"));
  const ep01LintErrs = auditCompiledProjectDocument(ep01SceneDoc, ep01Res1.master.qaManifest.shots, { aspect: "16:9" });
  assert.deepEqual(ep01LintErrs, [], `Ep01 should pass all 7 project-lint gates cleanly, got: ${ep01LintErrs.join("; ")}`);
  console.log("  [PASS 1/6] Pillar 1: OpenUSD-Style Series Bible inheritance & character/stage Variant Sets verified.");

  // ---------------------------------------------------------------------------
  // 2. Pillar 3: Cross-Sequence & Cross-Episode Continuity Ledger + `[ContinuityGate]` Traps
  // ---------------------------------------------------------------------------
  const ep01Ledger = ep01Res1.worldStory.continuity_ledger;
  assert.equal(ep01Ledger.actors.hero.form, "cloak", "Hero 'cloak' variant must persist across seq01 -> seq02 into ep01 exit ledger");
  assert.equal(ep01Ledger.actors.hero.held_item, "暖灯", "Hero carried item must persist into ep01 exit ledger");
  assert.equal(ep01Ledger.actors.raider.vitality, "dead", "Deceased raider must be recorded as vitality='dead'");
  assert.equal(ep01Ledger.props.star_lantern.status, "destroyed", "Shattered star_lantern must be recorded as status='destroyed'");

  fs.writeFileSync(
    path.join(seriesDir, "episodes", "ep02", "episode.yaml"),
    [
      `id: ep02`,
      `title: 第二集：风雪余波`,
      `series: ../../series.bible.yaml`,
      `season_num: 1`,
      `episode_num: 2`,
      `prev_ledger: ../../ledgers/ep01.ledger.json`,
      `sequences:`,
      `  - id: seq01`,
      `    file: sequences/seq01.vfs`,
    ].join("\n"),
    "utf8"
  );

  // Trap A: Deceased `raider` speaks outside a flashback -> MUST throw `[ContinuityGate/DeadActorActive]`!
  const ep02Seq01Path = path.join(seriesDir, "episodes", "ep02", "sequences", "seq01.vfs");
  fs.writeFileSync(
    ep02Seq01Path,
    [
      `---`,
      `episode: ep02`,
      `sequence: seq01`,
      `---`,
      `# sc1 [hearth_room] (warm, fade)`,
      `> cast: hero@slot_left, raider@slot_right`,
      `raider (gesture, fury): 我明明在上一集死去了却突然出现！`,
    ].join("\n"),
    "utf8"
  );
  assert.throws(
    () => compileMultiSequenceWorldStory(path.join(seriesDir, "episodes", "ep02"), { prefabsDir, prefabRegistry }),
    /ContinuityGate\/DeadActorActive/,
    "ContinuityGate MUST block deceased actor from speaking in Ep02 outside flashback"
  );

  // Trap B: Destroyed `star_lantern` used in Ep02 -> MUST throw `[ContinuityGate/DestroyedPropUsed]`!
  fs.writeFileSync(
    ep02Seq01Path,
    [
      `---`,
      `episode: ep02`,
      `sequence: seq01`,
      `---`,
      `# sc1 [hearth_room] (warm, fade)`,
      `> cast: hero@center`,
      `[insert: star_lantern] 旁白: 上一集已经摔碎的灯竟然完好无损特写出现！`,
    ].join("\n"),
    "utf8"
  );
  assert.throws(
    () => compileMultiSequenceWorldStory(path.join(seriesDir, "episodes", "ep02"), { prefabsDir, prefabRegistry }),
    /ContinuityGate\/DestroyedPropUsed/,
    "ContinuityGate MUST block destroyed prop reuse in Ep02"
  );

  // Valid Ep02: Flashback scene with `raider` + present-time scene inheriting `hero`'s `cloak` variant from Ep01!
  fs.writeFileSync(
    ep02Seq01Path,
    [
      `---`,
      `episode: ep02`,
      `sequence: seq01`,
      `---`,
      `# sc_flash [palace_hall] (ominous, flashback, fade)`,
      `> cast: raider@center`,
      `旁白 (0.58): 回忆起昔日刺客潜伏的警告，骑士愈发警醒。`,
      ``,
      `# sc2 [hearth_room] (warm, fade)`,
      `> cast: hero@slot_left, elder@slot_right`,
      `hero (gesture, warm, 0.72): 幸好我仍披着猎林披风赶回木屋与长者会合。`,
      `elder (gesture, joy, 0.75): 平安归来就好，新的黎明即将到来！`,
    ].join("\n"),
    "utf8"
  );
  const ep02Out = path.join(seriesDir, "outputs", "ep02");
  const ep02Res = await buildEpisodeInMemoryToDisk(path.join(seriesDir, "episodes", "ep02"), ep02Out, prefabRegistry);
  assert.equal(
    ep02Res.worldStory.continuity_ledger.actors.hero.form,
    "cloak",
    "Ep02 must automatically inherit hero's 'cloak' variant from Ep01 ledger!"
  );
  console.log("  [PASS 2/6] Pillar 3: Cross-Episode Continuity Ledger inheritance & DeadActor/DestroyedProp gates verified.");

  // ---------------------------------------------------------------------------
  // 3. Pillar 2: Multi-Sequence Shot-Level Incremental DAG Cache Hit & Partial Dirty Rebake
  // ---------------------------------------------------------------------------
  const ep01RebuildUnchanged = await buildEpisodeInMemoryToDisk(path.join(seriesDir, "episodes", "ep01"), ep01Out, prefabRegistry);
  assert.equal(
    ep01RebuildUnchanged.master.dagStats.cacheHits,
    ep01RebuildUnchanged.master.dagStats.totalShots,
    "Unchanged rebuild must hit 100% Shot-DAG cache"
  );
  assert.equal(ep01RebuildUnchanged.master.dagStats.rebakedShots, 0);

  // Modify 1 line in seq02 only -> seq01 shots MUST still hit DAG cache while seq02 dirty shot(s) rebake!
  fs.writeFileSync(
    ep01Seq02Path,
    ep01Seq02Initial.replace("把星辉交出来！", "快把星辉古灯交出来，否则休想离开松林！"),
    "utf8"
  );
  const ep01PartialRebuild = await buildEpisodeInMemoryToDisk(path.join(seriesDir, "episodes", "ep01"), ep01Out, prefabRegistry);
  assert.ok(
    ep01PartialRebuild.master.dagStats.cacheHits >= 2 && ep01PartialRebuild.master.dagStats.rebakedShots >= 1,
    `Expected partial DAG cache hit (seq01 cached, seq02 rebaked), got ${JSON.stringify(ep01PartialRebuild.master.dagStats)}`
  );
  console.log(
    `  [PASS 3/6] Pillar 2: Multi-Sequence Assembly & Shot-Level Incremental DAG verified (clean=${ep01RebuildUnchanged.master.dagStats.cacheHits}/${ep01RebuildUnchanged.master.dagStats.totalShots}, 1-line edit hits=${ep01PartialRebuild.master.dagStats.cacheHits}/${ep01PartialRebuild.master.dagStats.totalShots}).`
  );

  // ---------------------------------------------------------------------------
  // 4. Pillar 4: Hierarchical LLM Context Sharder (< 450 Tokens & O(1) Cast/Stage Slicing) + Long-Form Outliner
  // ---------------------------------------------------------------------------
  const ctxShard = buildShardedSequenceContext(seriesDir, {
    episodeId: "ep02",
    sequenceId: "seq01",
    dramaticGoal: "骑士回忆伏击并与长者重聚",
  });
  assert.ok(ctxShard.approxTokens < 450, `Sharded L2 prompt packet must stay < 450 tokens, got ${ctxShard.approxTokens}`);
  assert.equal(ctxShard.slicedCastCount, 3, "Only hero, elder, and raider (3 of 8 Bible cast) should be sliced into L2 context");
  assert.equal(ctxShard.totalCastCount, 8);
  assert.equal(ctxShard.hasEntryLedger, true);
  assert.ok(ctxShard.packet.includes("star_lantern"), "Sharded context must warn LLM about destroyed prop star_lantern");

  const outlinedDir = path.join(tmpRoot, "outlined-series");
  const outlineRes = outlineLongFormIntoSeries(
    outlinedDir,
    "第一章\n旅人在晨曦大殿启程。\n\n第二章\n旅人穿过风雪森林。\n\n第三章\n旅人在木屋点燃炉火。\n\n第四章\n黎明登顶远眺云海。",
    { episodeCount: 2, sequencesPerEpisode: 2, title: "四章长篇测试" }
  );
  assert.equal(outlineRes.generatedFiles.length, 4);
  console.log(`  [PASS 4/6] Pillar 4: LLM Context Sharder (~${ctxShard.approxTokens} tokens, sliced 3/8 cast) & Long-Form Outliner verified.`);

  // ---------------------------------------------------------------------------
  // 5. Pillar 5: Content-Addressed Shared `.vfpack` Deduplication & HLS Sliding-Window Player Streaming
  // ---------------------------------------------------------------------------
  const packOutPath = path.join(seriesDir, "packs", "series-common.vfpack.json");
  const packRes = buildSeriesSharedVfPack(
    [ep01PartialRebuild.master.outJsonPath, ep02Res.master.outJsonPath],
    packOutPath,
    {
      seriesId: "starlight-chronicles",
      seriesTitle: "星辉编年史公共资产包",
      writeSlimEpisodes: true,
    }
  );
  assert.ok(packRes.sharedSymbolCount >= 3, `Expected >= 3 shared Rig3D/UI symbols, got ${packRes.sharedSymbolCount}`);
  assert.ok(packRes.savedBytes > 0, `Expected positive cross-episode dedup savings, got ${packRes.savedBytes}`);

  const streamDir = path.join(ep01Out, "stream");
  const streamRes = packSceneToHlsStream(ep01PartialRebuild.master.outJsonPath, streamDir, {
    targetChunkSecs: 8.0,
    sharedPackPath: packOutPath,
  });
  assert.ok(streamRes.chunkCount >= 2, `Expected >= 2 HLS time chunks, got ${streamRes.chunkCount}`);
  assert.ok(streamRes.sharedSymbolsSkipped >= 2, "Shared pack symbols must not be re-emitted into episode stream symbols/");

  // Verify Headless `VectorFilmPlayer.loadStreamManifest` + `registerSharedPack`!
  const mockCtx2D = new Proxy(
    {
      canvas: { width: 1280, height: 720 },
      measureText: (t) => ({ width: String(t || "").length * 14 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      getImageData: () => ({ data: new Uint8ClampedArray(16) }),
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        return () => {};
      },
    }
  );
  const mockCanvas = {
    width: 1280,
    height: 720,
    getContext: () => mockCtx2D,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
  };
  VectorFilmPlayer.configurePlatform({
    createCanvas: (w, h) => ({ width: w || 1280, height: h || 720, getContext: () => mockCtx2D }),
    createPath2D: () => ({ moveTo() {}, lineTo() {}, bezierCurveTo() {}, quadraticCurveTo() {}, closePath() {} }),
  });

  const player = new VectorFilmPlayer(mockCanvas);
  await player.loadStreamManifest("manifest.vf.json", {
    windowBehind: 2.0,
    windowAhead: 6.0,
    fetcher: async (relPath) => {
      const abs = path.resolve(streamDir, relPath);
      return JSON.parse(fs.readFileSync(abs, "utf8"));
    },
  });
  assert.ok(player.sharedPackSymbols.size >= 3, "Player must hydrate sharedPackSymbols from manifest.shared_packs");
  assert.ok(player.getShots().length >= 1, "Player must load initial chunk shots immediately");
  const endSeekT = Math.max(0.5, streamRes.duration - 1.5);
  await player.prepareStreamWindow(endSeekT);
  assert.ok(player.getShots().some((s) => s.id === "S99_END"), "Seeking near end must stream final chunk on demand");
  player.destroy();
  console.log(
    `  [PASS 5/6] Pillar 5: Shared .vfpack Dedup (-${packRes.dedupRatioPct}%) & HLS Sliding-Window Player (${streamRes.chunkCount} chunks) verified.`
  );

  // ---------------------------------------------------------------------------
  // 6. Pillar 6: Asset Publish-Lock (`series.lock.json`) & Cross-Episode Downstream Impact QA
  // ---------------------------------------------------------------------------
  const lockRes = writeSeriesPublishLock(seriesDir);
  assert.ok(fs.existsSync(lockRes.lockPath));

  // Simulate upgrading `hero` in `series.bible.yaml` (`version=1.1.0`) for Ep03 and checking downstream impact on Ep01 + Ep02!
  const biblePath = path.join(seriesDir, "series.bible.yaml");
  fs.writeFileSync(
    biblePath,
    fs.readFileSync(biblePath, "utf8").replace(
      "hero: 远行骑士 | noble_prince | solar_warm",
      "hero: 远行骑士 | noble_prince (version=1.1.0, scale=1.01) | solar_warm"
    ),
    "utf8"
  );
  const impactRes = analyzeSeriesAssetImpact(seriesDir, { verifyLint: true });
  assert.equal(impactRes.changedOrQueriedAssets.length, 1);
  assert.equal(impactRes.changedOrQueriedAssets[0].asset, "cast.hero");
  assert.equal(impactRes.changedOrQueriedAssets[0].status, "modified_since_lock");
  assert.equal(impactRes.impactedEpisodeCount, 2, "Modifying cast.hero must detect downstream blast radius across both ep01 and ep02");
  assert.equal(impactRes.verifyPassed, true, "Downstream static 7-gate impact verification must pass cleanly");
  console.log("  [PASS 6/6] Pillar 6: Immutable Asset Publish-Lock & Cross-Episode Downstream Impact QA verified.");

  console.log("\nALL 6/6 SERIES & LONG-FORM SCALE ENGINEERING TESTS PASSED!");
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
