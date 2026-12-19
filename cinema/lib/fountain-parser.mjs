/**
 * Fountain (.fountain) Screenplay Parser -> VF-Cinema Beats (vf-cinema.beats/v1)
 *
 * Supports standard Fountain syntax:
 *  - Title page metadata (Title, Project, Act, FPS, BGM)
 *  - Scene headings: INT. / EXT. / INT./EXT. LOCATION - TIME
 *  - Character cues (UPPERCASE or @Character) with (V.O.) / (O.S.) extensions
 *  - Parentheticals & dialogue blocks
 *  - Action paragraphs
 *  - Fountain inline notes [[key: value | key2: value2]] for Beat IDs, emotion, audio bindings & SFX
 */

function parseNoteDirectives(noteText) {
  const out = {};
  for (const seg of noteText.split("|")) {
    const idx = seg.indexOf(":");
    if (idx === -1) continue;
    const k = seg.slice(0, idx).trim().toLowerCase();
    const v = seg.slice(idx + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

function slugify(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32) || "scene";
}

function isSceneHeading(line) {
  return /^(INT\.\/EXT\.|I\/E\.|INT\.|EXT\.)\s+/i.test(line);
}

function isCharacterCue(line) {
  if (!line) return false;
  if (line.startsWith("@")) return true;
  if (line.startsWith("[[") || line.startsWith(">") || line.startsWith("#")) return false;
  if (isSceneHeading(line)) return false;
  // Standard Fountain character cue: ALL CAPS ASCII (with optional (V.O.) / (O.S.))
  return /^[A-Z][A-Z0-9 _\-]+(\s*\([^)]+\))?$/.test(line);
}

function estimateDurationFromText(text) {
  const clean = String(text || "").trim();
  if (!clean) return 2.0;
  // Chinese ~4.2 chars/sec, English ~2.8 words/sec
  const cjk = (clean.match(/[\u4e00-\u9fa5]/g) || []).length;
  const words = clean.replace(/[\u4e00-\u9fa5]/g, " ").trim().split(/\s+/).filter(Boolean).length;
  return Number(Math.max(1.5, cjk / 4.2 + words / 2.8 + 0.6).toFixed(2));
}

export function parseFountain(sourceText) {
  const lines = sourceText.replace(/\r\n/g, "\n").split("\n");
  const meta = {};
  let i = 0;

  // 1. Parse Fountain Title Page (key: value pairs before first blank line)
  while (i < lines.length && lines[i].trim() !== "") {
    const m = lines[i].match(/^([A-Za-z0-9_\- ]+):\s*(.*)$/);
    if (!m) break;
    meta[m[1].trim().toLowerCase()] = m[2].trim();
    i++;
  }
  while (i < lines.length && lines[i].trim() === "") i++;

  const scenes = [];
  const beats = [];
  const bgmTracks = [];

  if (meta.bgm) {
    const parts = meta.bgm.split("|").map((s) => s.trim());
    bgmTracks.push({
      id: "bgm_main",
      label: "主配乐",
      source: parts[0],
      start: 0,
      ...(parts[1] ? { duration: Number(parts[1]) } : {}),
      volume: parts[2] ? Number(parts[2]) : 0.44,
      duck_volume: parts[3] ? Number(parts[3]) : 0.16,
      duck_attack: 0.2,
      duck_release: 0.45,
    });
  }

  let currentScene = null;
  let pendingNote = {};
  let pendingAction = [];
  let cursor = 0;

  const ensureScene = () => {
    if (!currentScene) {
      currentScene = {
        id: "sc01_default",
        slugline: "INT. STAGE - NIGHT",
        int_ext: "INT",
        location: "STAGE",
        time_of_day: "NIGHT",
      };
      scenes.push(currentScene);
    }
    return currentScene;
  };

  const buildBeatFromPending = ({ kind, speaker, text, note, actionText }) => {
    const sc = ensureScene();
    const idx = beats.length + 1;
    const id = note.beat || `b${String(idx).padStart(2, "0")}_${slugify(speaker || kind)}`;
    const dur = note.duration ? Number(note.duration) : estimateDurationFromText(text || actionText);
    const start = note.start !== undefined ? Number(note.start) : Number(cursor.toFixed(2));

    const beat = {
      id,
      scene_id: sc.id,
      kind,
      ...(speaker ? { speaker } : {}),
      ...(text ? { text, subtitle: note.subtitle || text } : {}),
      ...(actionText ? { action_note: actionText } : {}),
      emotion: {
        mood: note.mood || "neutral",
        tension: note.tension !== undefined ? Number(note.tension) : 0.35,
        valence: note.valence !== undefined ? Number(note.valence) : 0,
      },
      start,
      duration: dur,
    };

    if (note.audio) {
      beat.audio = {
        id: note.audio_id || `vo_${String(idx).padStart(2, "0")}`,
        source: note.audio,
        duration: note.audio_dur ? Number(note.audio_dur) : dur,
        volume: note.audio_vol ? Number(note.audio_vol) : 1.0,
        offset_in_beat: note.audio_offset ? Number(note.audio_offset) : 0,
      };
      if (note.visemes_file && note.visemes_id) {
        beat.audio.visemes_from = { file: note.visemes_file, audio_id: note.visemes_id };
      }
    }

    if (note.sfx) {
      // Format: source@offset@dur@vol (comma separated for multiple)
      beat.sfx = note.sfx.split(",").map((entry, sIdx) => {
        const [src, off = "0", sDur = "0.8", sVol = "0.34"] = entry.trim().split("@");
        return {
          id: `sfx_${id}_${sIdx + 1}`,
          label: note.sfx_label || "场景音效",
          source: src.trim(),
          offset: Number(off),
          duration: Number(sDur),
          volume: Number(sVol),
        };
      });
    }

    beats.push(beat);
    cursor = Math.max(cursor, start + dur);
  };

  while (i < lines.length) {
    const raw = lines[i].trim();
    i++;

    if (!raw || raw.startsWith("#")) continue;

    // Inline note [[ ... ]]
    const noteMatch = raw.match(/^\[\[(.*)\]\]$/);
    if (noteMatch) {
      Object.assign(pendingNote, parseNoteDirectives(noteMatch[1]));
      continue;
    }

    // Scene heading
    if (isSceneHeading(raw)) {
      if (pendingAction.length > 0 && pendingNote.kind === "action_silent") {
        buildBeatFromPending({ kind: "action_silent", text: "", note: pendingNote, actionText: pendingAction.join(" ") });
        pendingAction = [];
        pendingNote = {};
      }
      const m = raw.match(/^(INT\.\/EXT\.|I\/E\.|INT\.|EXT\.)\s+(.+?)(?:\s+-\s+(.+))?$/i);
      const ieRaw = (m?.[1] || "INT.").toUpperCase().replace(/\.$/, "");
      const int_ext = ieRaw.includes("/") ? "INT/EXT" : ieRaw === "EXT" ? "EXT" : "INT";
      const location = (m?.[2] || "STAGE").trim();
      const time_of_day = (m?.[3] || "NIGHT").trim();
      const scId = pendingNote.scene || `sc${String(scenes.length + 1).padStart(2, "0")}_${slugify(location)}`;
      currentScene = {
        id: scId,
        slugline: raw,
        int_ext,
        location,
        time_of_day,
        ...(pendingNote.summary ? { summary: pendingNote.summary } : {}),
      };
      scenes.push(currentScene);
      pendingNote = {};
      pendingAction = [];
      continue;
    }

    // Character dialogue cue
    if (isCharacterCue(raw)) {
      const cleanCue = raw.replace(/^@/, "");
      const extMatch = cleanCue.match(/\(([^)]+)\)/);
      const ext = extMatch ? extMatch[1].toUpperCase() : "";
      const speakerRaw = cleanCue.replace(/\s*\([^)]+\)\s*/g, "").trim();
      const speaker = pendingNote.speaker || speakerRaw.toLowerCase().replace(/\s+/g, "_");
      const kind = pendingNote.kind || (ext.includes("V.O") || speaker === "narrator" ? "narration" : "dialogue");

      const dialogueLines = [];
      let parenthetical = "";
      while (i < lines.length && lines[i].trim() !== "") {
        const dl = lines[i].trim();
        if (/^\(.*\)$/.test(dl)) {
          parenthetical = dl.slice(1, -1);
        } else {
          dialogueLines.push(dl);
        }
        i++;
      }

      const actionNote = [pendingAction.join(" "), parenthetical].filter(Boolean).join(" | ");
      buildBeatFromPending({
        kind,
        speaker,
        text: dialogueLines.join(" "),
        note: pendingNote,
        actionText: actionNote,
      });
      pendingAction = [];
      pendingNote = {};
      continue;
    }

    // Action line
    pendingAction.push(raw);
    if (pendingNote.kind === "action_silent" || pendingNote.kind === "stinger") {
      buildBeatFromPending({
        kind: pendingNote.kind,
        text: "",
        note: pendingNote,
        actionText: pendingAction.join(" "),
      });
      pendingAction = [];
      pendingNote = {};
    }
  }

  return {
    schema: "vf-cinema.beats/v1",
    project: meta.project || slugify(meta.title || "untitled"),
    title: meta.title || "Untitled Film",
    act: meta.act ? Number(meta.act) : 1,
    fps: meta.fps ? Number(meta.fps) : 24,
    bgm_tracks: bgmTracks,
    scenes,
    beats,
  };
}
