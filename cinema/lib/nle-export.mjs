/**
 * VF-Cinema NLE Exchange Exporter (OpenTimelineIO .otio & FCPXML v1.10 for DaVinci Resolve / Premiere / FCP)
 *
 * Exports the full multi-track editorial timeline (V1 Video Shots + Transitions + Markers,
 * A1 Voice with J/L-Cut offsets, A2 SFX, A3 BGM) to industry-standard exchange formats.
 */
import path from "node:path";

function rTime(sec, rate = 24) {
  return { OTIO_SCHEMA: "RationalTime.1", value: Math.round(sec * rate), rate };
}

function tRange(startSec, durSec, rate = 24) {
  return {
    OTIO_SCHEMA: "TimeRange.1",
    start_time: rTime(startSec, rate),
    duration: rTime(durSec, rate),
  };
}

function buildAudioTrackOtio(name, clips, rate = 24) {
  const sorted = [...clips].sort((a, b) => (a.start || 0) - (b.start || 0));
  const children = [];
  let cursor = 0;

  for (const c of sorted) {
    const start = Math.max(cursor, c.start || 0);
    const gap = start - cursor;
    if (gap > 0.02) {
      children.push({
        OTIO_SCHEMA: "Gap.1",
        name: "gap",
        source_range: tRange(0, gap, rate),
      });
    }
    const dur = c.duration || 1.0;
    children.push({
      OTIO_SCHEMA: "Clip.1",
      name: c.id,
      media_reference: {
        OTIO_SCHEMA: "ExternalReference.1",
        target_url: c.source,
        available_range: tRange(0, dur, rate),
      },
      source_range: tRange(0, dur, rate),
      metadata: {
        vf_cinema: { kind: c.kind, speaker: c.speaker || null, volume: c.volume ?? 1.0 },
      },
    });
    cursor = start + dur;
  }

  return {
    OTIO_SCHEMA: "Track.1",
    name,
    kind: "Audio",
    children,
  };
}

/**
 * Exports a standard OpenTimelineIO (.otio) JSON object.
 */
export function exportOpenTimelineIO({ scene, shoot = null, fps = 24 }) {
  const shootById = new Map((shoot?.shots || []).map((s) => [s.id, s]));
  const vChildren = [];

  for (const shot of scene.shots || []) {
    const sMeta = shootById.get(shot.id);
    if (shot.transition_in && shot.transition_in.duration > 0 && vChildren.length > 0) {
      const half = shot.transition_in.duration / 2;
      vChildren.push({
        OTIO_SCHEMA: "Transition.1",
        name: shot.transition_in.kind,
        transition_type: "SMPTE_Dissolve",
        in_offset: rTime(half, fps),
        out_offset: rTime(half, fps),
      });
    }

    const markers = [];
    if (sMeta?.edit?.audio_cut && sMeta.edit.audio_cut !== "straight") {
      markers.push({
        OTIO_SCHEMA: "Marker.1",
        name: `${sMeta.edit.audio_cut.toUpperCase()} (${sMeta.edit.audio_offset_sec || 0}s)`,
        color: "ORANGE",
        marked_range: tRange(0, 0.04, fps),
      });
    }

    vChildren.push({
      OTIO_SCHEMA: "Clip.1",
      name: shot.id,
      media_reference: {
        OTIO_SCHEMA: "ExternalReference.1",
        target_url: `.vf-cache/shots/${shot.id}/`,
        available_range: tRange(0, shot.duration, fps),
      },
      source_range: tRange(0, shot.duration, fps),
      markers,
      metadata: {
        vf_cinema: {
          stage: sMeta?.stage || null,
          variant: sMeta?.variant || null,
          shot_size: sMeta?.camera?.shot_size || null,
          purpose: sMeta?.purpose || null,
        },
      },
    });
  }

  const audio = scene.audio || [];
  const voiceClips = audio.filter((a) => a.kind === "voice");
  const sfxClips = audio.filter((a) => a.kind === "sfx");
  const bgmClips = audio.filter((a) => a.kind === "bgm");

  return {
    OTIO_SCHEMA: "Timeline.1",
    name: scene.project,
    global_start_time: rTime(0, fps),
    metadata: {
      vf_cinema_exporter: "v1.0",
      canvas: scene.canvas,
    },
    tracks: {
      OTIO_SCHEMA: "Stack.1",
      name: "tracks",
      children: [
        {
          OTIO_SCHEMA: "Track.1",
          name: "V1_Shots",
          kind: "Video",
          children: vChildren,
        },
        buildAudioTrackOtio("A1_Voice", voiceClips, fps),
        buildAudioTrackOtio("A2_SFX", sfxClips, fps),
        buildAudioTrackOtio("A3_BGM", bgmClips, fps),
      ],
    },
  };
}

function xmlEsc(s) {
  return String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function fcpTime(sec, fps = 24) {
  const frames = Math.max(0, Math.round(sec * fps));
  return `${frames * 100}/${fps * 100}s`;
}

/**
 * Exports a DaVinci Resolve / Final Cut Pro X compatible FCPXML v1.10 document.
 */
export function exportFcpXml({ scene, fps = 24 }) {
  const W = scene.canvas?.width || 1280;
  const H = scene.canvas?.height || 720;
  const assets = [];
  let rIdx = 2;

  const shotAssetIds = new Map();
  for (const shot of scene.shots || []) {
    const rid = `r${rIdx++}`;
    shotAssetIds.set(shot.id, rid);
    assets.push(
      `    <asset id="${rid}" name="${xmlEsc(shot.id)}" start="0s" duration="${fcpTime(shot.duration, fps)}" hasVideo="1" format="r1"><media-rep kind="original-media" src="file://./.vf-cache/shots/${xmlEsc(shot.id)}/"/></asset>`
    );
  }

  const audioAssetIds = new Map();
  for (const a of scene.audio || []) {
    const rid = `r${rIdx++}`;
    audioAssetIds.set(a.id, rid);
    assets.push(
      `    <asset id="${rid}" name="${xmlEsc(a.id)}" start="0s" duration="${fcpTime(a.duration || 1, fps)}" hasAudio="1" audioSources="1" audioChannels="2" audioRate="48000"><media-rep kind="original-media" src="file://./${xmlEsc(a.source)}"/></asset>`
    );
  }

  const spineClips = (scene.shots || [])
    .map((shot, idx) => {
      const rid = shotAssetIds.get(shot.id);
      // Attach audio tracks on lanes -1 (voice), -2 (sfx), -3 (bgm) to the first video clip for clean Resolve import
      let attachedAudio = "";
      if (idx === 0) {
        attachedAudio = (scene.audio || [])
          .map((a) => {
            const arid = audioAssetIds.get(a.id);
            const lane = a.kind === "voice" ? -1 : a.kind === "sfx" ? -2 : -3;
            return `\n              <asset-clip ref="${arid}" lane="${lane}" offset="${fcpTime(a.start || 0, fps)}" name="${xmlEsc(a.id)}" duration="${fcpTime(a.duration || 1, fps)}" start="0s"/>`;
          })
          .join("");
      }
      return `            <asset-clip ref="${rid}" offset="${fcpTime(shot.start, fps)}" name="${xmlEsc(shot.id)}" duration="${fcpTime(shot.duration, fps)}" start="0s" format="r1">${attachedAudio}${attachedAudio ? "\n            " : ""}</asset-clip>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.10">
  <resources>
    <format id="r1" name="FFVideoFormat${H}p${fps}" frameDuration="100/${fps * 100}s" width="${W}" height="${H}"/>
${assets.join("\n")}
  </resources>
  <library>
    <event name="${xmlEsc(scene.project)}">
      <project name="${xmlEsc(scene.project)}">
        <sequence format="r1" duration="${fcpTime(scene.duration, fps)}" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k">
          <spine>
${spineClips}
          </spine>
        </sequence>
      </project>
    </event>
  </library>
</fcpxml>
`;
}

export function defaultNlePaths(scenePath) {
  const base = path.resolve(scenePath).replace(/\.json$/i, "");
  return { otioPath: `${base}.otio`, fcpxmlPath: `${base}.fcpxml` };
}
