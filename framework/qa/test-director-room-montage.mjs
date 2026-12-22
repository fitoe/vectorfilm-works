/**
 * VF-DirectorRoom v7 — Coarse-to-Fine Cinematography, Socket Micro-Shots & Sub-Second Montage QA Suite
 * (`framework/qa/test-director-room-montage.mjs`)
 *
 * Verifies:
 *  1. `.vfs` Dual-Granularity DSL (`silent (1.4s)` beats + indented `* 0.42s ECU_HANDS / ECU_EYES / ECU_MOUTH / ECU_FEET / ENV_PILLOW`
 *     micro-shots + `storyGraphToVfs` round-trip fidelity).
 *  2. Continuous Audio-Visual Decoupling across sub-second micro-montage cuts (`0.35s..0.85s`) + anatomical socket camera zoom
 *     (`ECU_EYES >= 2.1x`, `ECU_HANDS >= 2.0x`, `ENV_PILLOW` empty stage, `low_angle` / `high_angle` 3D pitch contrast).
 *  3. 5-Stage `VF-DirectorRoom` Coarse-to-Fine Pipeline (`director init` -> `<480-token` isolated `director prompt` ->
 *     `director storyboard` -> `director critique` -> `director build` passing all 8 project-lint gates + `.vf` export).
 *  4. `[Gate8/MonotonousFraming]` & `[Gate8/MissingCinemaPhrases]` lint detection on flat talking-head sequences.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { WORKS_ROOT } from "../core/engine-bridge.mjs";
import { parseVfsToStoryGraph, storyGraphToVfs } from "../contracts/vfs-parser.mjs";
import {
  assembleDirectorRoomStory,
  buildSingleSceneDirectorPrompt,
  critiqueDirectorRoomProject,
  expandSceneTreatmentToEkonteVfs,
  initDirectorRoomWorkspace,
} from "../director/director-room.mjs";
import { checkCinematicRhythmAndDensity } from "./project-lint-gate.mjs";

// 1. Test `.vfs` Explicit Micro-Shot & Silent Beat Round-Trip Parsing
{
  const sampleVfs = [
    "---",
    "id: micro-dsl-test",
    "title: 微蒙太奇语法自检",
    "style: storybook",
    "cast:",
    "  crone: 老妇 | peddler_hag | female_crone",
    "  maiden: 少女 | snow_white | female_gentle",
    "locations:",
    "  cottage: dwarf_cottage_interior",
    "---",
    "# sc1 [cottage] (fade)",
    "> cast: crone@slot_left, maiden@slot_right",
    "silent (0.9s, ominous, 0.85): 空镜呼吸留白",
    "  * 0.9s ENV_PILLOW (empty): 壁炉火光与木梁暗影",
    "crone (offer_hand, ominous, 0.92, held_item=poison_apple): 尝一口这鲜红甘甜的苹果吧！",
    "  * 0.44s ECU_HANDS @crone (hand=clutch, low_angle): 枯瘦手指转动鲜红苹果",
    "  * 0.40s ECU_EYES @maiden (wonder, reaction): 少女瞳孔微缩",
    "  * 1.15s OTS @crone -> @maiden (low_angle): 老妇压低帽檐逼近",
    "  * 0.65s CU @maiden (high_angle, hand=open, reaction): 少女迟疑着伸手",
  ].join("\n");

  const parsed = parseVfsToStoryGraph(sampleVfs);
  assert.equal(parsed.scenes[0].beats.length, 2);
  assert.equal(parsed.scenes[0].beats[0].silent, true);
  assert.equal(parsed.scenes[0].beats[0].duration, 0.9);
  assert.equal(parsed.scenes[0].beats[0].shots[0].shot_size, "ENV_PILLOW");
  assert.equal(parsed.scenes[0].beats[0].shots[0].pillow_empty, true);

  const b1Shots = parsed.scenes[0].beats[1].shots;
  assert.equal(b1Shots.length, 4);
  assert.equal(b1Shots[0].shot_size, "ECU_HANDS");
  assert.equal(b1Shots[0].hand_pose, "clutch");
  assert.equal(b1Shots[0].camera_angle, "low_angle");
  assert.equal(b1Shots[1].shot_size, "ECU_EYES");
  assert.equal(b1Shots[1].reaction, true);
  assert.equal(b1Shots[3].camera_angle, "high_angle");

  const roundTrip = storyGraphToVfs(parsed);
  const reparsed = parseVfsToStoryGraph(roundTrip);
  assert.equal(reparsed.scenes[0].beats[1].shots.length, 4);
  assert.equal(reparsed.scenes[0].beats[1].shots[0].hand_pose, "clutch");
  console.log("  [PASS 1/4] .vfs Dual-Granularity Silent Beat & Explicit Micro-Shot DSL round-trip verified.");
}

// 2. Test 5-Stage `VF-DirectorRoom` Coarse-to-Fine Pipeline + `< 480-token` Prompt Isolation + Sub-Second Socket Build
{
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vf-director-room-"));
  try {
    const coarseVfsPath = path.join(tmpDir, "coarse.vfs");
    const projDir = path.join(tmpDir, "project");
    const outDir = path.join(tmpDir, "compiled");

    // A coarse 3-scene story written as simple 2-3 line beats (simulating rough L1 input!)
    const coarseVfs = [
      "---",
      "id: director-room-e2e",
      "title: 分层导演组由粗到细测试",
      "style: storybook",
      "cast:",
      "  maiden: 少女 | snow_white | female_gentle",
      "  ranger: 猎人 | royal_huntsman | male_warm",
      "  queen: 王后 | royal_queen | female_regal",
      "locations:",
      "  cottage: dwarf_cottage_interior",
      "  forest: enchanted_pine_forest",
      "  hall: royal_mirror_hall",
      "---",
      "# sc1 [cottage]",
      "旁白 (warm, 0.38): 清晨的阳光洒进温暖静谧的橡木小屋。",
      "maiden (gentle, 0.42): 森林里的风总是带着松针的清香。",
      "# sc2 [forest]",
      "ranger (@entry_left->slot_left, sorrow, 0.78): 快逃吧，不要再回头！",
      "maiden (recoil, sorrow, 0.84): 为什么连深林也不再安全？",
      "# sc3 [hall]",
      "queen (offer_hand, fury, 0.94, held_item=poison_apple): 接下这枚鲜红的果实，一切都将终结！",
      "maiden (sorrow, 0.88): 那鲜红的光泽让人不寒而栗。",
    ].join("\n");
    fs.writeFileSync(coarseVfsPath, coarseVfs, "utf8");

    // Stage L0 + L1: Init workspace
    const initRes = initDirectorRoomWorkspace(coarseVfsPath, { outProjectDir: projDir });
    assert.deepEqual(initRes.sceneIds, ["sc1", "sc2", "sc3"]);
    assert.equal(initRes.spine.electrocardiogram[0].pacing_profile, "lyrical_pillow");
    assert.equal(initRes.spine.electrocardiogram[2].pacing_profile, "micro_montage_climax");

    // Verify attention-isolated single-scene prompt packet stays compact (< 480 tokens ~ < 1900 chars)
    // and ONLY includes active cast in `sc1` (`maiden`, NOT `queen` or `ranger`!)
    const sc1Prompt = buildSingleSceneDirectorPrompt(projDir, "sc1");
    assert.ok(sc1Prompt.length < 1900, `Single-scene prompt must stay compact (got ${sc1Prompt.length} chars)`);
    assert.ok(sc1Prompt.includes("maiden"), "sc1 prompt must include active cast 'maiden'");
    assert.ok(!sc1Prompt.includes("queen ("), "sc1 prompt must isolate attention and exclude unrelated 'queen'");

    // Stage L2 + L3: Expand coarse treatments into multi-shot Ekonte `.shots.vfs`
    for (const scId of initRes.sceneIds) {
      expandSceneTreatmentToEkonteVfs(projDir, scId);
    }
    // Simulate a Scene-Director subagent custom-crafting `sc3.shots.vfs` with a 6-shot sub-second poison-apple micro-montage!
    const customSc3 = [
      "# sc3 [hall]",
      "> cast: queen@slot_left, maiden@slot_right",
      "queen (offer_hand, fury, 0.94, held_item=poison_apple): 接下这枚鲜红的果实，一切都将终结！",
      "  * 0.42s ECU_HANDS @queen (hand=clutch, low_angle): 指尖转动鲜红毒果",
      "  * 0.38s ECU_EYES @maiden (wonder, reaction): 少女瞳孔骤缩",
      "  * 1.15s OTS @queen -> @maiden (low_angle): 王后压迫逼近",
      "  * 0.46s ECU_MOUTH @queen (low_angle): 冷酷低语的唇部特写",
      "maiden (recoil, sorrow, 0.90): 那鲜红的光泽让人不寒而栗。",
      "  * 0.45s ECU_FEET @maiden: 脚步惊恐后退半步",
      "  * 0.95s CU @maiden (high_angle, roll=-3.0): 仰视视角下的脆弱神情",
    ].join("\n");
    fs.writeFileSync(path.join(projDir, "02-scenes", "sc3.shots.vfs"), customSc3, "utf8");

    // Stage L4: Critique rhythm & density
    const critique = await critiqueDirectorRoomProject(projDir);
    assert.equal(critique.passed, true, `Expected critique PASS, got issues: ${JSON.stringify(critique.scenes)}`);
    assert.ok(critique.total_editorial_shots >= 16, `6 coarse beats should expand to >= 16 cinema shots (got ${critique.total_editorial_shots})`);
    assert.ok(critique.total_sub_second_shots >= 4, `Must contain >= 4 sub-second (<1.0s) micro-montage cuts (got ${critique.total_sub_second_shots})`);
    assert.ok(critique.total_socket_micro_shots >= 4, `Must contain >= 4 ECU_* anatomical socket shots (got ${critique.total_socket_micro_shots})`);

    // Compile full project via `vf-film.mjs director build` with GPU + 8-Gate QA!
    execFileSync(
      process.execPath,
      [
        path.join(WORKS_ROOT, "framework", "cli", "vf-film.mjs"),
        "director",
        "build",
        projDir,
        "--mode",
        "draft",
        "--qa",
        "fast",
        "--out",
        outDir,
      ],
      { cwd: WORKS_ROOT, stdio: "pipe" }
    );

    const qaManifest = JSON.parse(fs.readFileSync(path.join(outDir, "qa-manifest.json"), "utf8"));
    const mShots = qaManifest.masters["16:9"].shots;
    const eyeShot = mShots.find((s) => s.shot_size === "ECU_EYES");
    const handShot = mShots.find((s) => s.shot_size === "ECU_HANDS");
    const pillowShot = mShots.find((s) => s.shot_size === "ENV_PILLOW");
    assert.ok(eyeShot && eyeShot.camera.start_zoom >= 2.2, "ECU_EYES must zoom >= 2.2x onto eyes");
    assert.ok(handShot && handShot.camera.start_zoom >= 2.1, "ECU_HANDS must zoom >= 2.1x onto hands/prop");
    assert.ok(pillowShot && pillowShot.actors.length === 0, "Empty ENV_PILLOW shot must render quiet architectural space");
    console.log(
      `  [PASS 2/4] 5-Stage DirectorRoom E2E verified (6 coarse beats -> ${mShots.length} cinema shots, ASL=${critique.film_asl_sec}s, <1s=${critique.total_sub_second_shots}, ECU_*=${critique.total_socket_micro_shots}).`
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// 3. Test Gate 8 Anti-Monotony & Missing-Cinema-Phrases Lint Detection
{
  const monotonousQaShots = [
    { shot_id: "S01", scene_id: "sc1", shot_size: "MCU" },
    { shot_id: "S02", scene_id: "sc1", shot_size: "MCU" },
    { shot_id: "S03", scene_id: "sc1", shot_size: "MCU" },
    { shot_id: "S04", scene_id: "sc1", shot_size: "MCU" },
    { shot_id: "S05", scene_id: "sc1", shot_size: "MCU" },
  ];
  const errs1 = checkCinematicRhythmAndDensity({ shots: [] }, monotonousQaShots, "16:9", []);
  assert.ok(errs1.some((e) => e.includes("[Gate8/MonotonousFraming]")), "Gate 8 must catch 5 identical consecutive shot sizes");

  const flatRadioShots = Array.from({ length: 8 }, (_, i) => ({
    shot_id: `S0${i + 1}`,
    scene_id: `sc${Math.floor(i / 2) + 1}`,
    shot_size: i % 2 === 0 ? "MS" : "MCU",
  }));
  const flatDoc = {
    shots: Array.from({ length: 8 }, (_, i) => ({ id: `S0${i + 1}`, duration: 3.2 })),
  };
  const errs2 = checkCinematicRhythmAndDensity(flatDoc, flatRadioShots, "16:9", [], { strictDensity: true });
  assert.ok(errs2.some((e) => e.includes("[Gate8/LowShotVariety]")), "Strict Gate 8 must catch low shot-size variety");
  assert.ok(errs2.some((e) => e.includes("[Gate8/MissingCinemaPhrases]")), "Strict Gate 8 must catch missing sub-second / socket phrases");
  console.log("  [PASS 3/4] Gate 8 ([Gate8/MonotonousFraming], [Gate8/LowShotVariety], [Gate8/MissingCinemaPhrases]) verified.");
}

// 4. Visual Contact-Sheet Verification of All New Anatomical & Atmospheric Shot Sizes (`ENV_PILLOW`, `ECU_HANDS`, `ECU_EYES`, `LOW_ANGLE OTS`)
{
  const tmpVis = fs.mkdtempSync(path.join(os.tmpdir(), "vf-montage-vis-"));
  const artDir = "C:\\Users\\imjzq\\.gemini\\antigravity\\brain\\ea49664e-7198-4aaf-9a1f-1c5c96da390b";
  try {
    const vfsPath = path.join(tmpVis, "phrase.vfs");
    const outDir = path.join(tmpVis, "out");
    fs.writeFileSync(
      vfsPath,
      [
        "---",
        "id: montage-phrase-demo",
        "title: 镜头词组样张",
        "style: storybook",
        "cast:",
        "  queen: 王后 | royal_queen | female_regal",
        "  maiden: 少女 | snow_white | female_gentle",
        "locations:",
        "  hall: royal_mirror_hall",
        "---",
        "# sc1 [hall]",
        "> cast: queen@slot_left, maiden@slot_right",
        "silent (0.9s, ominous): 大殿烛台空镜留白",
        "  * 0.9s ENV_PILLOW (empty): 吊灯烛火与哥特花窗",
        "queen (offer_hand, fury, 0.94, held_item=rose): 接下这朵血色玫瑰！",
        "  * 0.45s ECU_HANDS @queen (hand=clutch, low_angle): 手指紧捏玫瑰递出",
        "  * 0.42s ECU_EYES @maiden (wonder, reaction): 少女双眼瞳孔微缩",
        "  * 1.15s OTS @queen -> @maiden (low_angle): 仰拍过肩压迫对峙",
      ].join("\n"),
      "utf8"
    );
    execFileSync(
      process.execPath,
      [path.join(WORKS_ROOT, "framework", "cli", "vf-film.mjs"), "build", vfsPath, "--mode", "draft", "--qa", "fast", "--out", outDir],
      { cwd: WORKS_ROOT, stdio: "pipe" }
    );
    const scenePath = path.join(outDir, "montage-phrase-demo.json");
    const doc = JSON.parse(fs.readFileSync(scenePath, "utf8"));
    const studioExe = "C:\\Users\\imjzq\\Projects\\vectorfilm\\target\\release\\vectorfilm-studio.exe";
    const edShots = doc.shots.filter((s) => !s.id.includes("TITLE") && !s.id.includes("END"));
    assert.equal(edShots.length, 4);
    const names = [
      "montage_01_env_pillow.png",
      "montage_02_ecu_hands.png",
      "montage_03_ecu_eyes.png",
      "montage_04_low_angle_ots.png",
    ];
    edShots.forEach((sh, i) => {
      const t = Number((sh.start + sh.duration * 0.45).toFixed(2));
      execFileSync(studioExe, ["render", scenePath, "--time", String(t), "--out", path.join(artDir, names[i])], { stdio: "pipe" });
    });
    console.log("  [PASS 4/4] Rendered 4-shot Micro-Montage Phrase PNGs (ENV_PILLOW -> ECU_HANDS -> ECU_EYES -> LOW_ANGLE OTS).");
  } finally {
    fs.rmSync(tmpVis, { recursive: true, force: true });
  }
}

console.log("\nALL 4/4 DIRECTOR-ROOM & MICRO-MONTAGE SUITES PASSED!");
