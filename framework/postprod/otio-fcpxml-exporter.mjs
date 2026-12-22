/**
 * VF-Framework v9 — OpenTimelineIO (`.otio`) & Final Cut Pro XML (`.fcpxml` v1.10) Interop Exporter
 * (`framework/postprod/otio-fcpxml-exporter.mjs`)
 *
 * Enables seamless round-trip finishing into DaVinci Resolve, Adobe Premiere Pro, Final Cut Pro,
 * and Nuke Studio directly from any compiled VectorFilm `.json` project + `qa-manifest.json`!
 */
import fs from "node:fs";
import path from "node:path";

const r3 = (n) => Number(Number(n).toFixed(3));

function xmlEscape(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function rationalTime(sec, fps = 24) {
  return {
    OTIO_SCHEMA: "RationalTime.1",
    rate: fps,
    value: Math.round(Math.max(0, Number(sec) || 0) * fps),
  };
}

function timeRange(startSec, durSec, fps = 24) {
  return {
    OTIO_SCHEMA: "TimeRange.1",
    duration: rationalTime(durSec, fps),
    start_time: rationalTime(startSec, fps),
  };
}

/**
 * Builds a standards-compliant OpenTimelineIO (`Timeline.1`) JSON object from a compiled VectorFilm scene document.
 */
export function buildOpenTimelineIO(sceneDoc, { fps = 24, mediaBaseUrl = "" } = {}) {
  const shots = sceneDoc?.shots || [];
  const audioTracks = sceneDoc?.audio || [];
  const projectName = sceneDoc?.project || "vectorfilm_project";

  const videoClips = shots.map((sh) => {
    const dur = Math.max(1 / fps, Number(sh.duration) || 2.0);
    const clip = {
      OTIO_SCHEMA: "Clip.2",
      name: sh.id,
      metadata: {
        vectorfilm: {
          shot_id: sh.id,
          start: r3(sh.start || 0),
          duration: r3(dur),
          layer_count: (sh.layers || []).length,
        },
      },
      source_range: timeRange(0, dur, fps),
      media_reference: {
        OTIO_SCHEMA: "ExternalReference.1",
        target_url: `${mediaBaseUrl}${sh.id}.mp4`,
        available_range: timeRange(0, dur, fps),
      },
      markers: [],
    };
    return clip;
  });

  // Group audio tracks into Dialogue (`vo_`), Score (`bgm`/`score`), and SFX/Ambience lanes
  const lanes = { dialogue: [], score: [], sfx: [] };
  for (const a of audioTracks) {
    const id = String(a.id || a.src || "");
    if (/^vo_|dialogue/i.test(id)) lanes.dialogue.push(a);
    else if (/bgm|score|music/i.test(id)) lanes.score.push(a);
    else lanes.sfx.push(a);
  }

  const buildAudioTrack = (name, items) => {
    const sorted = [...items].sort((a, b) => (a.start || 0) - (b.start || 0));
    const children = [];
    let cursor = 0;
    for (const item of sorted) {
      const st = Math.max(0, Number(item.start) || 0);
      const dur = Math.max(0.1, Number(item.duration) || 2.0);
      if (st > cursor + 0.02) {
        children.push({
          OTIO_SCHEMA: "Gap.1",
          name: "",
          source_range: timeRange(0, st - cursor, fps),
        });
      }
      children.push({
        OTIO_SCHEMA: "Clip.2",
        name: item.id || path.basename(String(item.src || "audio")),
        source_range: timeRange(0, dur, fps),
        media_reference: {
          OTIO_SCHEMA: "ExternalReference.1",
          target_url: `${mediaBaseUrl}${item.src || ""}`,
          available_range: timeRange(0, dur, fps),
        },
        metadata: {
          vectorfilm: {
            volume: item.volume ?? 1.0,
            src: item.src || "",
          },
        },
      });
      cursor = Math.max(cursor, st + dur);
    }
    return {
      OTIO_SCHEMA: "Track.1",
      name,
      kind: "Audio",
      children,
    };
  };

  return {
    OTIO_SCHEMA: "Timeline.1",
    name: projectName,
    global_start_time: rationalTime(0, fps),
    metadata: {
      vectorfilm_schema: sceneDoc?.schema || "vectorfilm.scene/v1",
      canvas: sceneDoc?.canvas || { width: 1280, height: 720 },
      duration: r3(sceneDoc?.duration || 0),
    },
    tracks: {
      OTIO_SCHEMA: "Stack.1",
      name: "tracks",
      children: [
        {
          OTIO_SCHEMA: "Track.1",
          name: "V1_Picture",
          kind: "Video",
          children: videoClips,
        },
        buildAudioTrack("A1_Dialogue", lanes.dialogue),
        buildAudioTrack("A2_Score", lanes.score),
        buildAudioTrack("A3_SFX_Ambience", lanes.sfx),
      ],
    },
  };
}

/**
 * Builds a standards-compliant Final Cut Pro XML v1.10 (`.fcpxml`) document for DaVinci Resolve / FCPX / Premiere Pro.
 */
export function buildFcpXml(sceneDoc, { fps = 24 } = {}) {
  const shots = sceneDoc?.shots || [];
  const audioTracks = sceneDoc?.audio || [];
  const w = sceneDoc?.canvas?.width || 1280;
  const h = sceneDoc?.canvas?.height || 720;
  const projectName = sceneDoc?.project || "vectorfilm_project";
  const totalFrames = Math.max(1, Math.round((Number(sceneDoc?.duration) || 1) * fps));

  const resources = [];
  resources.push(
    `    <format id="r1" name="FFVideoFormat${h}p${fps}" frameDuration="1/${fps}s" width="${w}" height="${h}"/>`
  );
  shots.forEach((sh, idx) => {
    const durFrames = Math.max(1, Math.round((Number(sh.duration) || 2) * fps));
    resources.push(
      `    <asset id="v${idx + 1}" name="${xmlEscape(sh.id)}" src="file://./${xmlEscape(sh.id)}.mp4" start="0s" duration="${durFrames}/${fps}s" hasVideo="1"/>`
    );
  });
  audioTracks.forEach((a, idx) => {
    const durFrames = Math.max(1, Math.round((Number(a.duration) || 2) * fps));
    resources.push(
      `    <asset id="a${idx + 1}" name="${xmlEscape(a.id || `audio_${idx + 1}`)}" src="file://${xmlEscape(a.src || "")}" start="0s" duration="${durFrames}/${fps}s" hasAudio="1"/>`
    );
  });

  const spineItems = [];
  let offsetFrames = 0;
  shots.forEach((sh, idx) => {
    const durFrames = Math.max(1, Math.round((Number(sh.duration) || 2) * fps));
    spineItems.push(
      `            <asset-clip name="${xmlEscape(sh.id)}" ref="v${idx + 1}" offset="${offsetFrames}/${fps}s" duration="${durFrames}/${fps}s" start="0s"/>`
    );
    offsetFrames += durFrames;
  });

  const audioNotes = audioTracks.map((a, idx) => {
    const stFrames = Math.max(0, Math.round((Number(a.start) || 0) * fps));
    const durFrames = Math.max(1, Math.round((Number(a.duration) || 2) * fps));
    return `            <asset-clip name="${xmlEscape(a.id || `audio_${idx + 1}`)}" lane="-1" ref="a${idx + 1}" offset="${stFrames}/${fps}s" duration="${durFrames}/${fps}s" start="0s"/>`;
  });

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<!DOCTYPE fcpxml>`,
    `<fcpxml version="1.10">`,
    `  <resources>`,
    ...resources,
    `  </resources>`,
    `  <library>`,
    `    <event name="${xmlEscape(projectName)}">`,
    `      <project name="${xmlEscape(projectName)}">`,
    `        <sequence format="r1" duration="${totalFrames}/${fps}s" tcStart="0s" tcFormat="NDF">`,
    `          <spine>`,
    ...spineItems,
    ...audioNotes,
    `          </spine>`,
    `        </sequence>`,
    `      </project>`,
    `    </event>`,
    `  </library>`,
    `</fcpxml>`,
    "",
  ].join("\n");
}

/**
 * Exports both `<slug>.otio` and `<slug>.fcpxml` into `outDir`.
 */
export function exportPostProdTimelines(sceneDoc, outDir, { fps = 24, slug = null } = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  const baseName = String(slug || sceneDoc?.project || "timeline").replace(/[^a-zA-Z0-9_-]/g, "_");
  const otioPath = path.join(outDir, `${baseName}.otio`);
  const fcpxmlPath = path.join(outDir, `${baseName}.fcpxml`);
  const otio = buildOpenTimelineIO(sceneDoc, { fps });
  const fcpxml = buildFcpXml(sceneDoc, { fps });
  fs.writeFileSync(otioPath, JSON.stringify(otio, null, 2), "utf8");
  fs.writeFileSync(fcpxmlPath, fcpxml, "utf8");
  return { otioPath, fcpxmlPath, shotCount: (sceneDoc?.shots || []).length, audioCount: (sceneDoc?.audio || []).length };
}
