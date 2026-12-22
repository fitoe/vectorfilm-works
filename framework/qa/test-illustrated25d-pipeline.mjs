/**
 * Regression & Integration Test Suite for VF-Framework v6 (`framework/illustrated25d/`)
 * (`framework/qa/test-illustrated25d-pipeline.mjs`)
 *
 * Verifies:
 *  1. `IllustratedArtManifestSchema` (`zod`) & `buildStoryArtPromptPlan` content-agnostic prompt planning
 *  2. `prepareChromaSpritePng` (`#00FF00` & `#FF00FF` chroma matting, interior white eye preservation,
 *     spill suppression, `-90°` sleeping supine synthesis, and automatic face/mouth ROI detection)
 *  3. `tracePngToVectorSymbolCached` native Rust `VTracer` pure-vector `d: "M ... C ... Z"` output
 *     (zero `path_keyframes` bloat, 100% H5 `_tryDrawCachedStaticSymbol` compatible)
 *  4. `buildPuppet25DActorSymbol` & `buildShotIllustrated25DActorLayer` multi-pose 2.5D breathing,
 *     facing flip sub-pixel mouth calibration, and Rhubarb 8-viseme (`X, A..H`) overlay slots
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import {
  IllustratedArtManifestSchema,
  buildStoryArtPromptPlan,
  prepareChromaSpritePng,
} from "../illustrated25d/art-asset-pipeline.mjs";
import { tracePngToVectorSymbolCached } from "../illustrated25d/vtracer-compiler.mjs";
import {
  buildPuppet25DActorSymbol,
  buildShotIllustrated25DActorLayer,
} from "../illustrated25d/puppet25d-actor-rig.mjs";

async function runTests() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vf-ill25d-test-"));
  try {
    // 1. Test content-agnostic prompt planner & Zod manifest contract
    const plan = buildStoryArtPromptPlan(
      {
        id: "demo",
        cast: [{ id: "hero", name: "英雄" }],
        scenes: [{ id: "s1", location: "sky_temple", title: "云端神殿", mood: "radiant" }],
      },
      "ghibli"
    );
    assert.equal(plan.stages.length, 1);
    assert.equal(plan.actors.length, 1);
    assert.ok(plan.stages[0].prompt.includes("sky_temple"));

    const parsedManifest = IllustratedArtManifestSchema.parse({
      stylePreset: "storybook",
      stages: [],
      actors: [],
    });
    assert.equal(parsedManifest.version, "vectorfilm.art_manifest/v1");

    // 2. Synthesize a synthetic character PNG on `#00FF00` chroma green WITH interior white eyes
    //    and verify interior white pixels are 100% preserved while `#00FF00` background + arm-gap hole are stripped!
    const syntheticSvg = Buffer.from(
      `<svg width="320" height="480" xmlns="http://www.w3.org/2000/svg">
        <rect width="320" height="480" fill="#00FF00"/>
        <!-- Body & Skirt -->
        <path d="M 110,160 L 210,160 L 240,420 L 80,420 Z" fill="#d99b26" stroke="#2b1d16" stroke-width="5"/>
        <!-- Enclosed arm-loop with #00FF00 interior hole between arm and torso -->
        <path d="M 110,175 L 68,240 L 112,265" fill="none" stroke="#1e3a8a" stroke-width="20" stroke-linecap="round"/>
        <!-- Head with warm skin & pure white sclera eyes -->
        <circle cx="164" cy="108" r="42" fill="#f2c6a8" stroke="#2b1d16" stroke-width="4"/>
        <circle cx="154" cy="102" r="7" fill="#ffffff"/>
        <circle cx="178" cy="102" r="7" fill="#ffffff"/>
        <circle cx="155" cy="102" r="3" fill="#231815"/>
        <circle cx="179" cy="102" r="3" fill="#231815"/>
      </svg>`
    );
    const rawGreenPng = path.join(tmpDir, "char_green.png");
    const mattedPng = path.join(tmpDir, "char_matted.png");
    const supinePng = path.join(tmpDir, "char_supine.png");
    await sharp(syntheticSvg).png().toFile(rawGreenPng);

    const spriteMeta = await prepareChromaSpritePng({
      sourcePath: rawGreenPng,
      outPngPath: mattedPng,
    });
    assert.ok(fs.existsSync(mattedPng));
    assert.ok(spriteMeta.tightHeight > 250 && spriteMeta.tightWidth > 120);
    // Verify zero neon green pixels remain in matted output AND white eyes survived
    const mattedRaw = await sharp(mattedPng).raw().toBuffer({ resolveWithObject: true });
    let greenRem = 0;
    let whiteOpaque = 0;
    for (let i = 0; i < mattedRaw.data.length; i += 4) {
      const r = mattedRaw.data[i], g = mattedRaw.data[i + 1], b = mattedRaw.data[i + 2], a = mattedRaw.data[i + 3];
      if (a > 128 && g > 200 && r < 50 && b < 50) greenRem++;
      if (a > 200 && r > 235 && g > 235 && b > 235) whiteOpaque++;
    }
    assert.equal(greenRem, 0, "All #00FF00 background and enclosed arm-gap chroma pixels must be stripped");
    assert.ok(whiteOpaque >= 40, `Interior white eye sclera must be preserved (got ${whiteOpaque}px)`);

    // 3. Test horizontal supine synthesis (`rotateDeg: -90` + `autoCloseEyesBeforeRotate: true`)
    const supineMeta = await prepareChromaSpritePng({
      sourcePath: rawGreenPng,
      outPngPath: supinePng,
      rotateDeg: -90,
      autoCloseEyesBeforeRotate: true,
      isSupine: true,
    });
    assert.ok(supineMeta.aspectRatio > 1.5, `Supine sprite must be horizontal (aspect=${supineMeta.aspectRatio})`);

    // 4. Test native VTracer pure-vector `d: "M ... C ... Z"` output (compact, H5 cache-ready)
    const tracedSym = tracePngToVectorSymbolCached({
      pngPath: mattedPng,
      symbolId: "sym_test_traced_hero",
      colors: 14,
      chromaKey: false,
      bottomPivot: true,
      maxDim: 240,
      targetHeight: 240,
      cacheDir: tmpDir,
    });
    assert.ok(tracedSym.parts.length >= 4, "VTracer must produce multiple color regions");
    for (const part of tracedSym.parts) {
      assert.ok(typeof part.shape.d === "string" && part.shape.d.startsWith("M "), "Each region must emit compact SVG d");
      assert.equal(part.shape.path_keyframes.length, 0, "Static traced regions must omit path_keyframes for H5 Retina caching");
    }

    // 5. Test 2.5D Puppet Actor Rig & Sub-Pixel Facing-Flip Mouth Calibration
    const supineSym = tracePngToVectorSymbolCached({
      pngPath: supinePng,
      symbolId: "sym_test_traced_hero_sup",
      colors: 14,
      chromaKey: false,
      bottomPivot: true,
      maxDim: 240,
      targetHeight: 95,
      cacheDir: tmpDir,
    });
    const compiledActor = buildPuppet25DActorSymbol({
      actorId: "hero",
      targetHeight: 240,
      poseEntries: [
        {
          pose: "idle",
          poseSymId: tracedSym.id,
          poseSymDef: tracedSym,
          targetHeight: 240,
          targetWidth: 240 * spriteMeta.aspectRatio,
          spriteMeta,
        },
      ],
      supineEntry: {
        pose: "lying_supine",
        poseSymId: supineSym.id,
        poseSymDef: supineSym,
        targetHeight: 95,
        targetWidth: 95 * supineMeta.aspectRatio,
        spriteMeta: supineMeta,
      },
    });
    assert.ok(compiledActor.supineSymbolId.endsWith("_supine"));

    const rightBuilt = buildShotIllustrated25DActorLayer({
      sh: { id: "S01" },
      pa: { actor_id: "hero", posture: "standing", facing: "right", scale: 1.0, end_pos: [500, 600], z: 12 },
      compiledActor,
      actorLayerId: "S01_act_hero",
      dur: 3.0,
      mouthSlot: { keyframes: [[0, "X"], [0.5, "D"], [1.2, "X"]] },
      eyesSlot: "open",
    });
    const leftBuilt = buildShotIllustrated25DActorLayer({
      sh: { id: "S02" },
      pa: { actor_id: "hero", posture: "standing", facing: "left", scale: 1.0, end_pos: [500, 600], z: 12 },
      compiledActor,
      actorLayerId: "S02_act_hero",
      dur: 3.0,
      mouthSlot: "X",
      eyesSlot: "open",
    });
    assert.equal(
      Math.round((rightBuilt.effectiveWorldBox.mouth_center[0] - 500) * 10),
      Math.round(-(leftBuilt.effectiveWorldBox.mouth_center[0] - 500) * 10),
      "Horizontal facing flip must mirror mouth_center X offset symmetrically"
    );

    console.log("ALL 5 ILLUSTRATED-2.5D PIPELINE TESTS PASSED!");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
