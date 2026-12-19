/**
 * VF-Cinema Musical Beat Grid & Snap-to-Beat Editorial Engine
 * (DAW Bar-Beat-Tick / Music-Driven Editing inspired)
 *
 * Allows shots to declare symbolic durations ("2 bars", "4 beats") or snap their
 * visual cut points onto the nearest musical beat / half-bar / bar of the BGM.
 */

function round2(n) {
  return Number(n.toFixed(2));
}

export function createBeatGrid({ bpm = 96, beatsPerBar = 4, offsetSec = 0 } = {}) {
  const beatDur = 60 / Math.max(30, bpm);
  const barDur = beatDur * beatsPerBar;

  return {
    bpm,
    beatsPerBar,
    offsetSec,
    beatDur,
    barDur,
    parseSymbolicDuration(spec) {
      if (typeof spec === "number") return spec;
      if (typeof spec !== "string") return null;
      const m = spec.trim().match(/^(\d+(?:\.\d+)?)\s*(bar|bars|beat|beats)$/i);
      if (!m) return null;
      const n = Number(m[1]);
      return /bar/i.test(m[2]) ? round2(n * barDur) : round2(n * beatDur);
    },
    nearestGridPoint(timeSec, mode = "beat") {
      const step = mode === "bar" ? barDur : mode === "half_bar" ? barDur / 2 : beatDur;
      const rel = timeSec - offsetSec;
      const idx = Math.round(rel / step);
      const snapped = Math.max(0, offsetSec + idx * step);
      const totalBeats = (snapped - offsetSec) / beatDur;
      const bar = Math.floor(totalBeats / beatsPerBar) + 1;
      const beat = Math.round((totalBeats % beatsPerBar) * 10) / 10 + 1;
      return {
        snapped: round2(snapped),
        delta: round2(snapped - timeSec),
        bar,
        beat,
      };
    },
  };
}

/**
 * Resolves shot durations (supporting symbolic bars/beats and snap_to_beat alignment).
 * Returns adjusted durations & a structured snap report without mutating input shots.
 */
export function resolveMusicalTiming(shots, musicSpec = null) {
  if (!musicSpec || !musicSpec.bpm) {
    return {
      grid: null,
      durations: shots.map((s) => round2(typeof s.duration === "number" ? s.duration : 2.5)),
      snaps: [],
    };
  }

  const grid = createBeatGrid({
    bpm: musicSpec.bpm,
    beatsPerBar: musicSpec.beats_per_bar || 4,
    offsetSec: musicSpec.offset_sec || 0,
  });

  const durations = [];
  const snaps = [];
  let cursor = 0;

  for (const shot of shots) {
    const rawDur = grid.parseSymbolicDuration(shot.duration) ?? Number(shot.duration || 2.5);
    const snapMode = shot.edit?.snap_to_beat;
    const maxShift = shot.edit?.snap_tolerance_sec ?? 0.32;
    let finalDur = rawDur;

    if (snapMode && snapMode !== "none") {
      const targetEnd = cursor + rawDur;
      const pt = grid.nearestGridPoint(targetEnd, snapMode);
      if (Math.abs(pt.delta) <= maxShift && rawDur + pt.delta >= 0.45) {
        finalDur = round2(rawDur + pt.delta);
        snaps.push({
          shot: shot.id,
          mode: snapMode,
          original_end: round2(targetEnd),
          snapped_end: pt.snapped,
          delta: pt.delta,
          bar_beat: `Bar ${pt.bar} · Beat ${pt.beat}`,
        });
      }
    }

    durations.push(round2(finalDur));
    cursor = round2(cursor + finalDur);
  }

  return { grid, durations, snaps };
}
