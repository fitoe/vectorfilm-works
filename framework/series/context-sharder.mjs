/**
 * VF-Framework v6 — Pillar 4: Hierarchical LLM Context Sharding & Series Workspace Scaffolding
 * (`framework/series/context-sharder.mjs`)
 *
 * Prevents LLM context window bloat, character drift, and pacing collapse on 20-episode series
 * or 60-minute feature films via the 3-Tier Writers' Room Funnel (`L0 Show Bible -> L1 Episode Beat Sheet -> L2 Sequence Packet`):
 *  1. `initSeriesWorkspace`: Scaffolds a standardized multi-episode `Series Workspace` (`series.bible.yaml`,
 *     `episodes/epXX/episode.yaml`, `episodes/epXX/sequences/seqYY.vfs`, `ledgers/`, `packs/`).
 *  2. `buildShardedSequenceContext`: Generates an ultra-compact `< 450-token` L2 Prompt Packet for a single
 *     Sequence, slicing ONLY the participating cast/variants, active locations, and filtered `EntryState`
 *     from the preceding sequence/episode's `ContinuityLedger`.
 *  3. `outlineLongFormIntoSeries`: Partitions long multi-chapter prose/outlines into modular episodes & sequences
 *     with wired `prev_ledger` continuity contracts.
 */
import fs from "node:fs";
import path from "node:path";
import { resolveAndLoadSeriesBible } from "./series-bible.mjs";
import { loadContinuityLedger } from "./continuity-ledger.mjs";
import { resolveEpisodeManifest } from "./incremental-dag.mjs";
import { adaptTextToStoryGraph } from "../director/story-adapter.mjs";
import { storyGraphToVfs } from "../contracts/vfs-parser.mjs";

export function initSeriesWorkspace(
  targetDir,
  {
    id = null,
    title = "未命名系列剧",
    style = "storybook",
    episodeCount = 2,
  } = {}
) {
  const rootDir = path.resolve(process.cwd(), targetDir);
  const seriesId = String(id || path.basename(rootDir))
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "my-series";

  fs.mkdirSync(path.join(rootDir, "ledgers"), { recursive: true });
  fs.mkdirSync(path.join(rootDir, "packs"), { recursive: true });

  const epEntriesYaml = [];
  const totalEps = Math.max(1, Number(episodeCount) || 2);
  for (let e = 1; e <= totalEps; e++) {
    const epSlug = `ep${String(e).padStart(2, "0")}`;
    epEntriesYaml.push(`  - ${epSlug}: 第${e}集`);
  }

  const biblePath = path.join(rootDir, "series.bible.yaml");
  if (!fs.existsSync(biblePath)) {
    const bibleYaml = [
      `id: ${seriesId}`,
      `title: ${title}`,
      `style: ${style}`,
      `version: 1.0.0`,
      `narrator_voice: narrator_warm`,
      `summary: 跨集共享资产、角色服装/状态变体与连续性世界账本的系列剧工作区`,
      ``,
      `cast:`,
      `  protagonist: 主角 | v6_lead_traveler (palette=cobalt_ivory, archetype=hero, outfit=coat) | solar_warm`,
      `    variants:`,
      `      formal: v6_lead_formal (palette=crimson_gold, outfit=gown, headgear=crown)`,
      `      cloak: v6_lead_cloak (palette=navy_brass, outfit=tunic, cloak=true)`,
      `  mentor: 引路长者 | v6_wise_mentor (palette=forest_ochre, archetype=elder, facial=beard) | male_deep`,
      ``,
      `locations:`,
      `  sanctuary_hall: 圣殿大厅 (biome=castle_hall, layout=grand_hall, hasPedestal=true)`,
      `    variants:`,
      `      night: (time=night, mood=vigil)`,
      `      dawn: (time=dawn, mood=dawn)`,
      `  misty_woods: 迷雾林径 (biome=forest_woods, layout=woodland_stream)`,
      `    variants:`,
      `      snow: (time=night, weather=snow, mood=cold)`,
      ``,
      `props:`,
      `  compass_relic: ancient_key`,
      ``,
      `episodes:`,
      ...epEntriesYaml,
      ``,
    ].join("\n");
    fs.writeFileSync(biblePath, bibleYaml, "utf8");
  }

  const createdEpisodes = [];
  for (let e = 1; e <= totalEps; e++) {
    const epSlug = `ep${String(e).padStart(2, "0")}`;
    const prevSlug = e > 1 ? `ep${String(e - 1).padStart(2, "0")}` : null;
    const epDir = path.join(rootDir, "episodes", epSlug);
    const seqDir = path.join(epDir, "sequences");
    fs.mkdirSync(seqDir, { recursive: true });

    const epYamlPath = path.join(epDir, "episode.yaml");
    if (!fs.existsSync(epYamlPath)) {
      const epLines = [
        `id: ${epSlug}`,
        `title: 第${e}集`,
        `series: ../../series.bible.yaml`,
        `season_num: 1`,
        `episode_num: ${e}`,
        ...(prevSlug ? [`prev_ledger: ../../ledgers/${prevSlug}.ledger.json`] : []),
        `sequences:`,
        `  - id: seq01`,
        `    file: sequences/seq01.vfs`,
        `    title: 开场`,
        `  - id: seq02`,
        `    file: sequences/seq02.vfs`,
        `    title: 推进`,
        ``,
      ];
      fs.writeFileSync(epYamlPath, epLines.join("\n"), "utf8");
    }

    const seq1Path = path.join(seqDir, "seq01.vfs");
    if (!fs.existsSync(seq1Path)) {
      fs.writeFileSync(
        seq1Path,
        [
          `---`,
          `series: ../../../series.bible.yaml`,
          `episode: ${epSlug}`,
          `sequence: seq01`,
          `---`,
          `# sc1 [sanctuary_hall@dawn] (gentle, contemplative, fade)`,
          `> cast: protagonist@slot_left, mentor@slot_right`,
          `旁白 (0.55): 晨光穿透高耸的穹顶，第${e}集的旅程自圣殿启程。`,
          `mentor (gesture, warm, 0.70): 收好这枚古盘，前方的迷雾林径正等待你的抉择。`,
          ``,
        ].join("\n"),
        "utf8"
      );
    }

    const seq2Path = path.join(seqDir, "seq02.vfs");
    if (!fs.existsSync(seq2Path)) {
      fs.writeFileSync(
        seq2Path,
        [
          `---`,
          `series: ../../../series.bible.yaml`,
          `episode: ${epSlug}`,
          `sequence: seq02`,
          `---`,
          `# sc1 [misty_woods@snow] (cold, brisk, fade)`,
          `> cast: protagonist@entry_left->center(variant=cloak)`,
          `protagonist (gesture, wonder, 0.78): 披上御寒斗篷穿过风雪，远处的星火越来越清晰了！`,
          ``,
        ].join("\n"),
        "utf8"
      );
    }
    createdEpisodes.push(epSlug);
  }

  return {
    seriesId,
    rootDir,
    biblePath,
    episodes: createdEpisodes,
  };
}

/**
 * Generates an ultra-compact `< 450-token` L2 Prompt Context Packet for authoring or refining a single Sequence!
 * Filters out non-participating characters/locations so LLM token usage stays constant O(1) even on 50-episode series.
 */
export function buildShardedSequenceContext(
  seriesInput,
  {
    episodeId = "ep01",
    sequenceId = "seq01",
    castIds = null,
    locationIds = null,
    dramaticGoal = "",
  } = {}
) {
  const bible = resolveAndLoadSeriesBible({ explicitSeriesPath: seriesInput });
  if (!bible) {
    throw new Error(`Series Bible not found at '${seriesInput}'. Run 'vf-film series init <dir>' first.`);
  }

  const epDir = path.join(bible.seriesRoot, "episodes", episodeId);
  let activeCastSet = Array.isArray(castIds) && castIds.length > 0 ? new Set(castIds) : null;
  let activeLocSet = Array.isArray(locationIds) && locationIds.length > 0 ? new Set(locationIds) : null;

  // If the sequence file already exists, infer participating cast & locations from it automatically!
  if ((!activeCastSet || !activeLocSet) && fs.existsSync(epDir)) {
    try {
      const epManifest = resolveEpisodeManifest(epDir);
      const targetSeq = epManifest.sequences.find((s) => s.id === sequenceId) || epManifest.sequences[0];
      if (targetSeq && fs.existsSync(targetSeq.filePath)) {
        const rawSeq = fs.readFileSync(targetSeq.filePath, "utf8");
        if (!activeCastSet) {
          const foundCast = [];
          for (const cid of bible.cast.keys()) {
            if (new RegExp(`\\b${cid}\\b`).test(rawSeq)) foundCast.push(cid);
          }
          if (foundCast.length > 0) activeCastSet = new Set(foundCast);
        }
        if (!activeLocSet) {
          const foundLocs = [];
          for (const lid of bible.locations.keys()) {
            if (new RegExp(`\\b${lid}\\b`).test(rawSeq)) foundLocs.push(lid);
          }
          if (foundLocs.length > 0) activeLocSet = new Set(foundLocs);
        }
      }
    } catch {
      // Fallback to top slice
    }
  }

  // Locate most relevant entry Continuity Ledger (previous episode or explicitly saved ledger)
  let ledger = null;
  const m = String(episodeId).match(/^(.*?)(\d+)$/);
  if (m && Number(m[2]) > 1) {
    const prevEp = `${m[1]}${String(Number(m[2]) - 1).padStart(m[2].length, "0")}`;
    for (const cand of [
      path.join(bible.seriesRoot, "ledgers", `${prevEp}.ledger.json`),
      path.join(bible.seriesRoot, "outputs", prevEp, "continuity-ledger.json"),
    ]) {
      if (fs.existsSync(cand)) {
        ledger = loadContinuityLedger(cand);
        break;
      }
    }
  }

  const slicedCast = [];
  for (const [cid, c] of bible.cast.entries()) {
    if (activeCastSet && !activeCastSet.has(cid)) continue;
    const varNames = Object.keys(c.variants || {});
    const varTag = varNames.length > 0 ? ` variants=[${varNames.join("|")}]` : "";
    slicedCast.push(`${cid}(${c.name}, voice=${c.voice || "auto"}${varTag})`);
  }

  const slicedLocs = [];
  for (const [lid, l] of bible.locations.entries()) {
    if (activeLocSet && !activeLocSet.has(lid)) continue;
    const varNames = Object.keys(l.variants || {});
    const varTag = varNames.length > 0 ? ` @${varNames.join("|@")}` : "";
    slicedLocs.push(`${lid}[${l.kitbash?.biome || l.prefab}${varTag}]`);
  }

  const continuityLines = [];
  if (ledger) {
    continuityLines.push(`world_time: ${ledger.world?.time_of_day || "day"} | prev_loc: ${ledger.world?.last_scene_location || "n/a"}`);
    for (const [aid, aSt] of Object.entries(ledger.actors || {})) {
      if (activeCastSet && !activeCastSet.has(aid) && aSt.vitality !== "dead") continue;
      const tags = [
        `vitality=${aSt.vitality}`,
        ...(aSt.form && aSt.form !== "default" ? [`variant=${aSt.form}`] : []),
        ...(aSt.held_item ? [`holding=${aSt.held_item}`] : []),
        ...(aSt.last_location ? [`at=${aSt.last_location}`] : []),
      ];
      continuityLines.push(`  - ${aid}: ${tags.join(", ")}`);
    }
    const destroyedProps = Object.values(ledger.props || {}).filter((p) => p.status === "destroyed");
    if (destroyedProps.length > 0) {
      continuityLines.push(`  - destroyed_props (DO NOT USE): ${destroyedProps.map((p) => p.id).join(", ")}`);
    }
  } else {
    continuityLines.push("world_time: day (fresh series/episode start)");
  }

  const propsList = [...bible.props.keys()];
  const packet = [
    `# VF-Sharded L2 Sequence Prompt Packet (${bible.id} / ${episodeId} / ${sequenceId})`,
    `series: "${bible.title}" (style=${bible.style}, v=${bible.version})${bible.summary ? ` — ${bible.summary}` : ""}`,
    ...(dramaticGoal ? [`dramatic_goal: ${dramaticGoal}`] : []),
    `active_cast (${slicedCast.length}/${bible.cast.size}): ${slicedCast.join("; ") || "none"}`,
    `active_locations (${slicedLocs.length}/${bible.locations.size}): ${slicedLocs.join("; ") || "none"}`,
    ...(propsList.length > 0 ? [`shared_props: ${propsList.join(", ")}`] : []),
    `entry_continuity_contract:`,
    ...continuityLines.map((l) => `  ${l}`),
    `authoring_header:`,
    `  ---`,
    `  series: ../../../series.bible.yaml`,
    `  episode: ${episodeId}`,
    `  sequence: ${sequenceId}`,
    `  ---`,
  ].join("\n");

  const approxTokens = Math.ceil(Buffer.byteLength(packet, "utf8") / 3.4);
  return {
    packet,
    approxTokens,
    slicedCastCount: slicedCast.length,
    totalCastCount: bible.cast.size,
    slicedLocationCount: slicedLocs.length,
    totalLocationCount: bible.locations.size,
    hasEntryLedger: Boolean(ledger),
  };
}

/**
 * Splits a long-form prose manuscript into modular multi-episode, multi-sequence `.vfs` files
 * inside a Series Workspace, wiring shared `series.bible.yaml` and `prev_ledger` continuity chains!
 */
export function outlineLongFormIntoSeries(
  seriesDir,
  prosePathOrText,
  {
    episodeCount = 2,
    sequencesPerEpisode = 2,
    title = null,
    style = "storybook",
  } = {}
) {
  const candidate = path.resolve(process.cwd(), String(prosePathOrText || ""));
  const rawText =
    fs.existsSync(candidate) && fs.statSync(candidate).isFile()
      ? fs.readFileSync(candidate, "utf8")
      : String(prosePathOrText || "");

  const paragraphs = rawText
    .split(/\r?\n\s*\r?\n|\r?\n(?=#|\s*第[一二三四五六七八九十百0-9]+[章节集幕])/)
    .map((p) => p.trim())
    .filter(Boolean);

  const totalEps = Math.max(1, Number(episodeCount) || 2);
  const seqPerEp = Math.max(1, Number(sequencesPerEpisode) || 2);
  const totalBuckets = totalEps * seqPerEp;

  const buckets = Array.from({ length: totalBuckets }, () => []);
  paragraphs.forEach((p, idx) => {
    const bIdx = Math.min(totalBuckets - 1, Math.floor((idx * totalBuckets) / Math.max(1, paragraphs.length)));
    buckets[bIdx].push(p);
  });

  const rootDir = path.resolve(process.cwd(), seriesDir);
  const seriesId = path.basename(rootDir).toLowerCase().replace(/[^a-z0-9_-]+/g, "-") || "longform-series";

  // Adapt full text once to extract unified recurring cast & locations for `series.bible.yaml`
  const globalAdapted = adaptTextToStoryGraph(rawText, {
    id: seriesId,
    title: title || seriesId,
    style,
  });

  fs.mkdirSync(path.join(rootDir, "ledgers"), { recursive: true });
  fs.mkdirSync(path.join(rootDir, "packs"), { recursive: true });

  const biblePath = path.join(rootDir, "series.bible.yaml");
  const castLines = (globalAdapted.cast || []).map(
    (c) => `  ${c.id}: ${c.name} | ${c.prefab || c.id}${c.voice ? ` | ${c.voice}` : ""}`
  );
  const locLines = (globalAdapted.locations || []).map(
    (l) => `  ${l.id}: ${l.prefab || l.id}`
  );
  const epListLines = Array.from({ length: totalEps }, (_, i) => {
    const epSlug = `ep${String(i + 1).padStart(2, "0")}`;
    return `  - ${epSlug}: 第${i + 1}集`;
  });

  fs.writeFileSync(
    biblePath,
    [
      `id: ${seriesId}`,
      `title: ${globalAdapted.title}`,
      `style: ${style}`,
      `version: 1.0.0`,
      `narrator_voice: narrator_warm`,
      ``,
      `cast:`,
      ...(castLines.length > 0 ? castLines : [`  narrator_lead: 旅人 | solar_warm`]),
      ``,
      `locations:`,
      ...(locLines.length > 0 ? locLines : [`  opening_stage: opening_stage`]),
      ``,
      `episodes:`,
      ...epListLines,
      ``,
    ].join("\n"),
    "utf8"
  );

  const generatedFiles = [];
  for (let e = 0; e < totalEps; e++) {
    const epSlug = `ep${String(e + 1).padStart(2, "0")}`;
    const prevSlug = e > 0 ? `ep${String(e).padStart(2, "0")}` : null;
    const epDir = path.join(rootDir, "episodes", epSlug);
    const seqDir = path.join(epDir, "sequences");
    fs.mkdirSync(seqDir, { recursive: true });

    const seqEntries = [];
    for (let s = 0; s < seqPerEp; s++) {
      const seqSlug = `seq${String(s + 1).padStart(2, "0")}`;
      const chunkText = buckets[e * seqPerEp + s].join("\n\n") || `第${e + 1}集第${s + 1}场过渡。`;
      const seqGraph = adaptTextToStoryGraph(chunkText, {
        id: `${epSlug}_${seqSlug}`,
        title: `${globalAdapted.title} · ${epSlug} ${seqSlug}`,
        style,
      });
      // Strip duplicated cast/locations from sequence `.vfs` so it inherits cleanly from `series.bible.yaml`!
      const rawVfs = storyGraphToVfs(seqGraph);
      const bodyOnly = rawVfs.replace(/^---[\s\S]*?---\r?\n/, "");
      const shardedVfs = [
        `---`,
        `series: ../../../series.bible.yaml`,
        `episode: ${epSlug}`,
        `sequence: ${seqSlug}`,
        `---`,
        bodyOnly.trim(),
        ``,
      ].join("\n");
      const seqPath = path.join(seqDir, `${seqSlug}.vfs`);
      fs.writeFileSync(seqPath, shardedVfs, "utf8");
      generatedFiles.push(seqPath);
      seqEntries.push(`  - id: ${seqSlug}\n    file: sequences/${seqSlug}.vfs`);
    }

    fs.writeFileSync(
      path.join(epDir, "episode.yaml"),
      [
        `id: ${epSlug}`,
        `title: 第${e + 1}集`,
        `series: ../../series.bible.yaml`,
        `season_num: 1`,
        `episode_num: ${e + 1}`,
        ...(prevSlug ? [`prev_ledger: ../../ledgers/${prevSlug}.ledger.json`] : []),
        `sequences:`,
        ...seqEntries,
        ``,
      ].join("\n"),
      "utf8"
    );
  }

  return {
    seriesId,
    biblePath,
    episodeCount: totalEps,
    sequencesPerEpisode: seqPerEp,
    generatedFiles,
  };
}
