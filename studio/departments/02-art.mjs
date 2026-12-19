/**
 * Department 2: Art Direction, Color Script & Semantic SDL v2 (`studio/departments/02-art.mjs`)
 *
 * Reads `01-story/story.bible.json` and produces:
 *   - `02-art/art.bible.json`
 *   - `02-art/colorscript.json` (vf-cinema.colorscript/v1)
 *   - `02-art/stages/<location_id>.sdl.json` (vf-cinema.sdl/v1 — ZERO raw SVG paths!)
 */
import fs from "node:fs";
import path from "node:path";
import { buildBiomeSDL } from "../assets/sets-v2/biomes.mjs";

export async function runArtDepartment(ctx) {
  const bible = JSON.parse(fs.readFileSync(ctx.paths.storyBible, "utf8"));
  const stageFiles = [];

  for (const loc of bible.locations) {
    const sdl = buildBiomeSDL({
      id: loc.id,
      name: loc.name,
      biome: loc.biome,
      weather: loc.weather,
      project: bible.project,
    });
    const outPath = path.join(ctx.dirs.stages, `${loc.id}.sdl.json`);
    fs.writeFileSync(outPath, JSON.stringify(sdl, null, 2), "utf8");
    stageFiles.push(outPath);
  }

  const artBible = {
    schema: "vf-studio.art-bible/v1",
    project: bible.project,
    style: "Full-Color Theatrical Storybook Illustration (Master Rig v6 + 4-Plane SDL v2)",
    rig_standard: "studio/assets/rig-v6/master-rig.mjs",
    locations: bible.locations.map((l) => ({ id: l.id, biome: l.biome, sdl: `./stages/${l.id}.sdl.json` })),
    cast_symbols: bible.cast.map((c) => ({
      id: c.id,
      archetype: c.archetype,
      symbol: `${c.archetype}_v6`,
    })),
  };

  const colorscript = {
    schema: "vf-cinema.colorscript/v1",
    project: bible.project,
    default_look: "twilight_intrigue",
    looks: {
      twilight_intrigue: {
        label: "Royal Violet & Moonlit Twilight",
        mood: "gothic_fairytale_drama",
        tokens: {
          key_light: [255, 214, 128, 255],
          fill_light: [76, 52, 118, 255],
          rim_light: [112, 248, 224, 255],
          atmosphere: [34, 18, 62, 255],
          accent: [224, 178, 76, 255],
        },
        post_process: { vignette: 0.24, bloom_threshold: 0.80, bloom_intensity: 0.30 },
      },
      emerald_oracle: {
        label: "Emerald Oracle & Forest Mist",
        mood: "eerie_suspense",
        tokens: {
          key_light: [128, 255, 228, 255],
          rim_light: [68, 224, 198, 255],
        },
        post_process: { vignette: 0.28, bloom_threshold: 0.76, bloom_intensity: 0.36 },
      },
      golden_vision: {
        label: "Golden Fairytale Vision",
        mood: "radiant_reveal",
        tokens: {
          key_light: [255, 232, 156, 255],
          rim_light: [255, 206, 118, 255],
        },
        post_process: { vignette: 0.16, warmth: 0.12, bloom_threshold: 0.75, bloom_intensity: 0.34 },
      },
      crimson_wrath: {
        label: "Crimson Wrath & Danger",
        mood: "crimson_wrath",
        tokens: {
          key_light: [255, 118, 96, 255],
          rim_light: [232, 42, 68, 255],
        },
        post_process: { vignette: 0.40, bloom_threshold: 0.74, bloom_intensity: 0.38 },
      },
    },
    shot_overrides: {},
  };

  // Map shot_overrides from beat variants
  let shotIdx = 1;
  for (const sc of bible.scenes) {
    for (const b of sc.beats) {
      const sid = `S${String(shotIdx).padStart(2, "0")}`;
      if (b.variant && b.variant !== "default_twilight" && colorscript.looks[b.variant]) {
        colorscript.shot_overrides[sid] = { look: b.variant };
      }
      shotIdx++;
    }
  }

  fs.writeFileSync(ctx.paths.artBible, JSON.stringify(artBible, null, 2), "utf8");
  fs.writeFileSync(ctx.paths.colorscript, JSON.stringify(colorscript, null, 2), "utf8");

  return {
    summary: `${stageFiles.length} semantic SDL v2 stages + ColorScript (${Object.keys(colorscript.looks).length} looks)`,
    outputs: [ctx.paths.artBible, ctx.paths.colorscript, ...stageFiles],
  };
}
