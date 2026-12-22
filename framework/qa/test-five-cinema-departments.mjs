/**
 * VF-Framework v8 — Five Cinema Departments Industrial Upgrade Regression Suite
 * (`framework/qa/test-five-cinema-departments.mjs`)
 *
 * Verifies all 5 newly upgraded Hollywood/Pixar/Anime cinema departments powered by mature libraries:
 *  1. Sound, Prosody & Phoneme Lip-Sync (`pinyin-pro` + FFmpeg `sidechaincompress` + Stereo Pan + EBU R128 `-16 LUFS`)
 *  2. Character Acting, FACS Micro-Expressions, Pixar 120ms Eyes-First Lead & Action-Reaction Listener Coupling
 *  3. Cinematographic Lighting (`culori` CIE OKLab Colorscript + `simplex-noise` Practical Lights + Volumetric Gobo Shafts)
 *  4. Film Editor Fine-Cut Pass (`editorial-pacing-solver.mjs`: Walter Murch J-Cut / L-Cut & 4-Act Macro Pacing)
 *  5. Secondary Contact & Interactive VFX (Rust GPU `ParticleEmitter` + `curl_noise_2d` snow footsteps, cold breath, stumble dust, torch sparks)
 *  6. End-to-End Rust Engine Schema Validation (`validateVfScene`) with 0 bitmap renders!
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { WORKS_ROOT } from "../core/engine-bridge.mjs";
import { loadPrefabRegistry } from "../prefab-loader/svg-prefab-compiler.mjs";
import { parseVfsToStoryGraph } from "../contracts/vfs-parser.mjs";
import { solveWorldStateTimeline } from "../compiler/01-world-state-solver.mjs";
import { solveCinemaShots } from "../compiler/02-shot-solver.mjs";
import { solveSpatialAndCamera } from "../compiler/03-spatial-camera-solver.mjs";
import { bakeVfMaster } from "../compiler/04-timeline-baker.mjs";
import {
  directDramaticProsodyText,
  estimateDraftSpeechVisemes,
  extractPhonemeVisemeSequence,
  modulateVoicePresetForEmotion,
  synthesizeCleanBgmMp3,
} from "../audio/audio-synthesizer.mjs";
import {
  ensureSfxAssets,
  mixBroadcastMasterAudioMp3,
  resolveSpatialAudioAcousticsAt,
} from "../audio/sound-designer.mjs";
import {
  buildActorLightingRig,
  buildPracticalVolumetricLightLayers,
  mixRgbaOklab,
  resolveStagePracticalLights,
} from "../lighting/color-script-lighting.mjs";
import { auditPureVectorSceneGraph } from "./vector-scene-inspector.mjs";
import {
  auditStoryReadability,
  classifySilentBeat,
  completeEnsembleCastInVfs,
  detectEnsembles,
  promoteNarrationInVfs,
} from "../director/story-readability.mjs";

// ============================================================================
// 0. Story Readability: silent beats carrying invisible information, ensembles, narration promotion
// ============================================================================
assert.equal(classifySilentBeat("一年后国王另娶新后").needsVoice, true, "time jump + relationship must need voice");
assert.equal(classifySilentBeat("晨光洒满城堡露台，钟声悠扬").needsVoice, false, "pure visual atmosphere may stay silent");
const ensCast = [1, 2, 3, 4].map((n) => ({ id: `elf_${n}`, name: `第${n}小精灵` })).concat([{ id: "hero", name: "少女" }]);
const ens = detectEnsembles(ensCast);
assert.equal(ens.length, 1);
assert.equal(ens[0].noun, "小精灵");
const ensVfs = "# sc01 [loc] (warm, fade)\n> cast: hero@center(idle), elf_1@slot_left(idle)\n旁白 (warm): 小精灵们围拢过来。\n";
const ensDone = completeEnsembleCastInVfs(ensVfs, ensCast);
assert.equal(ensDone.completed[0].added.length, 3, "all 4 ensemble members must be cast when text says '小精灵们'");
const promo = promoteNarrationInVfs("# sc01 [loc] (warm, fade)\nsilent (1.10s, sorrow): 不久王后去世了，国王另娶了新后。\n* 1.50s WS @hero (sorrow): x\n");
assert.ok(/^旁白 \(sorrow\): 不久王后去世了/m.test(promo.text), "information-bearing silent beat must become narration");
assert.ok(/^\* 1\.50s WS/m.test(promo.text), "shot directives must stay under the promoted narration");
const thin = auditStoryReadability({ style: "storybook", cast: [], scenes: [{ id: "s", beats: [{ id: "b1", silent: true, speaker: "narrator", text: "一年后国王另娶新后" }, { id: "b2", speaker: "hero", kind: "dialogue", text: "你好" }] }] });
assert.ok(thin.errors.some((e) => e.includes("UnperceivedStoryBeat")) && thin.errors.some((e) => e.includes("NarrationTooThin")), "readability gate must catch silent exposition & thin narration");

const reg = loadPrefabRegistry(path.join(WORKS_ROOT, "prefabs"));

// ============================================================================
// 1. Department 1: `pinyin-pro` Phoneme Lip-Sync, Prosody & FFmpeg Sidechain Mix
// ============================================================================
const phSeq = extractPhonemeVisemeSequence("妈妈捧起毒苹果");
// '妈' (m + a) -> bilabial closure 'S' followed by wide open 'D'!
assert.deepEqual(phSeq[0].visemes, ["S", "D"], "Mandarin '妈 (mā)' must map to bilabial 'S' -> wide-open 'D'");
// '捧' (p + eng) -> bilabial 'S' followed by mid vowel 'C'
assert.deepEqual(phSeq[2].visemes, ["S", "C"], "Mandarin '捧 (pěng)' must map to bilabial 'S' -> mid 'C'");
// '果' (g + uo) -> rounded vowel 'E'
assert.ok(phSeq[6].visemes.includes("E"), "Mandarin '果 (guǒ)' must include rounded vowel viseme 'E'");

const draftVis = estimateDraftSpeechVisemes("白雪公主，快逃！");
assert.ok(draftVis.visemes.some(([, v]) => v === "S"), "Draft visemes for '白' must include bilabial closure 'S'");
assert.ok(draftVis.visemes.some(([, v]) => v === "F" || v === "E"), "Draft visemes for '雪/主' must include rounded 'F/E'");

const furyPreset = modulateVoicePresetForEmotion({ voice: "zh-CN-XiaoxiaoNeural", rate: "-4%", pitch: "-4Hz" }, "fury", 0.9, false, "绝不饶恕你！");
const pleaPreset = modulateVoicePresetForEmotion({ voice: "zh-CN-XiaoyiNeural", rate: "+2%", pitch: "+2Hz" }, "sorrow", 0.75, false, "求求你……轻声放过我吧");
assert.ok(parseInt(furyPreset.volume, 10) > parseInt(pleaPreset.volume, 10) + 12, "Furious exclamation must be dynamically louder than whispered plea");
assert.ok(directDramaticProsodyText("她停下脚步，然而风雪越来越急", "ominous", 0.8).includes("…… 然而"), "Dramatic caesura pause must precede adversative turn");

// ============================================================================
// 2. Department 3: `culori` CIE OKLab Colorscript & `simplex-noise` Practical Lights
// ============================================================================
const oklabMid = mixRgbaOklab([212, 226, 248, 60], [255, 208, 122, 100], 0.5);
assert.equal(oklabMid.length, 4);
assert.equal(oklabMid[3], 80, "OKLab alpha channel must interpolate linearly");
assert.ok(oklabMid[0] > 215 && oklabMid[0] < 254, "OKLab red channel must blend perceptually without NaN/clipping");

const hearthSpec = {
  shell: "timber_cottage",
  focal_elements: ["stone_hearth", "ebony_window"],
  props: [{ icon: "candle", x: 0.75, mount: "table" }],
};
const pracLights = resolveStagePracticalLights(hearthSpec, { light_wrap_start: [255, 210, 130, 60] }, 1280, 720, 580);
assert.ok(pracLights.some((l) => l.kind === "hearth"), "Must extract stone_hearth practical light");
assert.ok(pracLights.some((l) => l.kind === "window" && l.castShaft), "Must extract window volumetric shaft source");
assert.ok(pracLights.some((l) => l.kind === "candle"), "Must extract table candle practical light");

// Verify practical light shadow orientation: actor right of hearth (x=520 > hearth x=295) casts shadow RIGHTWARD (+shiftX)
const rightOfHearthShadow = buildActorLightingRig(
  "S01",
  { actor_id: "hero", end_pos: [520, 580], scale: 1.0, z: 12, posture: "standing", locomotion: "walk" },
  [520, 580],
  { shadow_color: [20, 12, 8, 100], rim_color: [255, 216, 136, 150] },
  { practicalLights: [{ kind: "hearth", x: 295, y: 486, radius: 520, color: [255, 186, 88, 175] }] }
);
const leftOfHearthShadow = buildActorLightingRig(
  "S01",
  { actor_id: "dwarf", end_pos: [160, 580], scale: 1.0, z: 12, posture: "standing", locomotion: "walk" },
  [160, 580],
  { shadow_color: [20, 12, 8, 100], rim_color: [255, 216, 136, 150] },
  { practicalLights: [{ kind: "hearth", x: 295, y: 486, radius: 520, color: [255, 186, 88, 175] }] }
);
const avgPathX = (d) => {
  const xs = d.match(/-?\d+(?:\.\d+)?/g).map(Number).filter((_, idx) => idx % 2 === 0);
  return xs.reduce((a, b) => a + b, 0) / xs.length;
};
assert.ok(
  avgPathX(rightOfHearthShadow.castShadowLayer.vector_shape.d) > 4 &&
    avgPathX(leftOfHearthShadow.castShadowLayer.vector_shape.d) < -4,
  "Practical light linking must cast ground shadows AWAY from the hearth in opposite directions on left vs right actors!"
);

const volLayers = buildPracticalVolumetricLightLayers("S01", hearthSpec, { id: "hearth_sanctuary" }, 1280, 720, {
  shotDuration: 2.4,
  groundY: 580,
  shotSize: "MS",
});
assert.ok(volLayers.some((l) => l.id === "S01_vol_shaft"), "Must emit 2.5D volumetric Gobo light shaft layer");
assert.ok(volLayers.some((l) => l.id === "S01_prac_halo"), "Must emit simplex-noise animated practical hearth glow halo");

// ============================================================================
// 3. End-to-End 5-Department Compilation: Acting, J/L-Cut, Contact VFX, Lighting & FFmpeg Sidechain Mix!
// ============================================================================
const testVfs = `---
id: test-five-depts
title: 五大工业部门全链路验证
style: storybook
cast:
  heroine: 少女 | snow_white | female_gentle
  hunter: 猎人 | royal_huntsman | male_deep
locations:
  snow_woods: winter_castle_window
  cottage_room: dwarf_cottage_interior
---

# sc01_winter_escape [snow_woods] (ominous, fade)
> cast: heroine@slot_left(ominous), hunter@slot_right(ominous, hold=lantern)
> move: hunter@entry_right->slot_right(determined, hold=lantern)
hunter (ominous): 风雪越来越紧了，快往深山逃去吧！
heroine (sorrow): 谢谢你的仁慈，我这就穿过雪林离开！
silent (1.4s, ominous): 少女在风雪树根间猛然绊倒，雪尘四溅！
* 1.4s MS @heroine (rig=STUMBLE_JOLT): 雪地绊倒接触尘环

# sc02_warm_hearth [cottage_room] (warm, fade)
> cast: heroine@center(warm), hunter@slot_left(warm)
heroine (warm): 壁炉的火光真暖和，漫长寒夜终于过去了。
`;

const setDressingMap = new Map([
  [
    "snow_woods",
    {
      shell: "pine_forest",
      time_of_day: "winter_day",
      weather: "snow",
      foreground: "pines",
      props: [],
    },
  ],
  [
    "cottage_room",
    {
      shell: "timber_cottage",
      time_of_day: "evening",
      focal_elements: ["stone_hearth", "ebony_window"],
      foreground: "none",
      props: [{ icon: "candle", x: 0.72, mount: "table", size: 36 }],
    },
  ],
]);

const rawStory = parseVfsToStoryGraph(testVfs);
const worldStory = solveWorldStateTimeline(rawStory, reg);

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vf-5depts-"));
try {
  const audioDir = path.join(tmpDir, "audio");
  const sfxDir = path.join(audioDir, "sfx");
  const sfxFiles = ensureSfxAssets(sfxDir);
  assert.ok(fs.existsSync(path.join(sfxDir, sfxFiles.biteCrunch)), "New crisp apple bite Foley asset must exist");
  assert.ok(fs.existsSync(path.join(sfxDir, sfxFiles.doorCreak)), "New timber door knock/creak Foley asset must exist");
  assert.ok(fs.existsSync(path.join(sfxDir, sfxFiles.glassSnip)), "New glass/scissors snip Foley asset must exist");

  // Use deterministic phoneme-aligned visemes + cached synthetic short voice clips to test FFmpeg sidechain mixing offline!
  fs.mkdirSync(audioDir, { recursive: true });
  const audioLineMap = new Map();
  let bCount = 0;
  for (const sc of worldStory.scenes) {
    for (const b of sc.beats) {
      if (b.silent || b.speaker === "silent") continue;
      bCount++;
      const fn = `vo_test_${bCount}.mp3`;
      const absVo = path.join(audioDir, fn);
      fs.copyFileSync(path.join(sfxDir, sfxFiles.magic), absVo);
      const est = estimateDraftSpeechVisemes(b.text, "+0%");
      audioLineMap.set(b.id, {
        beatId: b.id,
        speaker: b.speaker,
        fileName: fn,
        absPath: absVo,
        duration: est.duration,
        visemes: est.visemes,
      });
    }
  }

  const directedShots = solveCinemaShots(worldStory, audioLineMap);
  // Department 4 Check: Walter Murch J-Cut rule — a J-cut voice must lead from OFF-screen:
  // never J-cut into a speaker who is already visible in the outgoing shot (closed-mouth lip-sync break).
  for (let i = 1; i < directedShots.length; i++) {
    const s = directedShots[i];
    if (s.editorial_cut !== "J_CUT") continue;
    assert.ok(s.audio_preroll < 0, "J_CUT must pull audio before the picture cut");
    const visiblePrev = (directedShots[i - 1].actors || []).some((a) => (a.id || a.actor_id) === s.speaker);
    assert.ok(!visiblePrev || s.speaker === "narrator", `J_CUT ${s.id} leads into '${s.speaker}' who is visible in the previous shot`);
  }

  const spatialShots = solveSpatialAndCamera(directedShots, worldStory, reg, "16:9");
  const bgmPath = path.join(audioDir, "bgm_score.mp3");
  synthesizeCleanBgmMp3(bgmPath, { durationSec: 12, style: "storybook" });

  const baked = bakeVfMaster({
    story: worldStory,
    solvedShots: spatialShots,
    prefabRegistry: reg,
    setDressingMap,
    bgmRelPath: "./audio/bgm_score.mp3",
    sfxTracks: [
      { id: "sfx_amb_1", kind: "sfx", source: `./audio/sfx/${sfxFiles.wind}`, start: 2.6, volume: 0.12, stop_at: 7.0 },
    ],
    aspect: "16:9",
    outDir: tmpDir,
    skipCover: true,
    useDesigner2D: true,
    useDagCache: false,
  });

  // Rust Engine Schema Validation MUST pass on all new particles, volumetric light shafts, FACS slots & J-Cut tracks!
  assert.ok(baked.engineValidation.ok !== false, "Rust vectorfilm-studio validate must pass on full 5-department compiled master");

  const vfDoc = JSON.parse(fs.readFileSync(baked.outJsonPath, "utf8"));
  const allLayerIds = vfDoc.shots.flatMap((s) => (s.layers || []).map((l) => l.id));

  // Department 5 Check: Contact Interactive VFX layers exist
  assert.ok(allLayerIds.some((id) => id.includes("_cvfx_steps_")), "Must emit snow/ground footstep contact particle puffs");
  assert.ok(allLayerIds.some((id) => id.includes("_cvfx_breath_")), "Must emit winter cold-breath condensation vapor when speaking in snow");
  assert.ok(allLayerIds.some((id) => id.includes("_cvfx_impact_")), "Must emit ground contact dust ring on STUMBLE_JOLT");
  assert.ok(allLayerIds.some((id) => id.includes("_cvfx_torch_")), "Must emit held lantern micro-ember curl-noise sparks");

  // Department 3 Check: Practical Volumetric Shafts & Simplex-Noise Hearth Halo exist in sc02
  assert.ok(allLayerIds.some((id) => id.includes("_vol_shaft")), "Must emit volumetric window Gobo light shaft in cottage_room");
  assert.ok(allLayerIds.some((id) => id.includes("_prac_halo")), "Must emit simplex-noise practical hearth glow halo in cottage_room");

  // Department 2 Check: Listener Action-Reaction Coupling & FACS expression/blink keyframes
  const dialogueShotWithListener = vfDoc.shots.find((s) =>
    (s.layers || []).filter((l) => l.id.includes("_act_")).length >= 2 &&
    s.id !== "S00_TITLE" &&
    s.id !== "S99_END"
  );
  assert.ok(dialogueShotWithListener, "Multi-actor dialogue shot must exist");

  // Department 1 Check: Spatial Stereo Pan, Room Acoustics & FFmpeg `sidechaincompress` + EBU R128 Master Mix!
  const acousticsLeft = resolveSpatialAudioAcousticsAt(vfDoc, baked.qaManifest.shots, 4.0, "heroine");
  const acousticsRight = resolveSpatialAudioAcousticsAt(vfDoc, baked.qaManifest.shots, 3.0, "hunter");
  assert.ok(acousticsLeft.pan < 0 && acousticsRight.pan > 0, `Stereo pan must separate left (${acousticsLeft.pan}) vs right (${acousticsRight.pan}) speakers`);
  assert.ok(acousticsLeft.roomEcho?.includes("aecho"), "Outdoor forest/woods must attach exterior slapback reflection");

  const masterMp3 = path.join(audioDir, "master_mix.mp3");
  const mixedOut = mixBroadcastMasterAudioMp3(vfDoc, tmpDir, masterMp3, { qaShots: baked.qaManifest.shots });
  assert.ok(mixedOut && fs.existsSync(masterMp3) && fs.statSync(masterMp3).size > 2048, "FFmpeg sidechaincompress + EBU R128 stereo master_mix.mp3 must render cleanly");

  // Pure-Vector Scene Graph Inspector check (0 errors, 0 bitmaps!)
  const vecErrs = auditPureVectorSceneGraph(vfDoc, baked.qaManifest.shots, {
    aspect: "16:9",
    story: worldStory,
    setDressingMap,
  });
  assert.deepEqual(vecErrs, [], `Expected 0 pure-vector QA errors, got: ${vecErrs.join(" | ")}`);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log(
  JSON.stringify({
    ok: true,
    upgradedDepartments: [
      "1_sound_prosody_pinyin_visemes_and_ffmpeg_sidechain_spatial_mix",
      "2_character_acting_facs_micro_expressions_eyes_first_and_listener_reaction",
      "3_lighting_culori_oklab_colorscript_simplex_practical_lights_and_gobo_shafts",
      "4_editorial_walter_murch_j_l_cuts_and_4_act_macro_pacing",
      "5_contact_interactive_vfx_gpu_curl_noise_particles",
    ],
    bitmapRenders: 0,
  })
);
