/**
 * VF-Cinema Broadcast Subtitles (Netflix Timed Text Style Guide) & Locale Packs
 *
 * Features:
 *  - Locale Pack overlay (`locales/<lang>.json`) for multi-language text, audio & elastic retiming
 *  - Balanced 2-line wrapping (CJK & Latin punctuation/space aware)
 *  - Shot-Change Snap (2-frame / 0.083s safety gap around visual cut boundaries)
 *  - Reading speed (CPS) audit
 *  - Standard SubRip (.srt) & WebVTT (.vtt) sidecar subtitle export
 */
import fs from "node:fs";
import path from "node:path";

function isMostlyCjk(text) {
  const cjk = (text.match(/[\u4e00-\u9fa5\u3040-\u30ff]/g) || []).length;
  return cjk >= text.length * 0.3;
}

/**
 * Balances subtitle text into at most 2 visually even lines (Netflix Timed Text rule).
 */
export function balanceSubtitleLines(text, maxPerLine = null) {
  const clean = String(text || "").trim().replace(/\s+/g, " ");
  if (!clean) return "";
  const cjk = isMostlyCjk(clean);
  const limit = maxPerLine || (cjk ? 20 : 42);
  if (clean.length <= limit) return clean;

  const mid = Math.floor(clean.length / 2);
  let bestIdx = -1;
  let bestDist = Infinity;

  for (let i = Math.max(4, mid - 14); i <= Math.min(clean.length - 4, mid + 14); i++) {
    const ch = clean[i];
    const isBreak = cjk ? /[，。、；：！？—]/.test(ch) : ch === " ";
    if (isBreak) {
      const dist = Math.abs(i - mid);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = cjk ? i + 1 : i;
      }
    }
  }

  if (bestIdx === -1) bestIdx = mid;
  const line1 = clean.slice(0, bestIdx).trim();
  const line2 = clean.slice(bestIdx).trim();
  return line2 ? `${line1}\n${line2}` : line1;
}

function fmtSrtTime(sec) {
  const msTotal = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(msTotal / 3600000);
  const m = Math.floor((msTotal % 3600000) / 60000);
  const s = Math.floor((msTotal % 60000) / 1000);
  const ms = msTotal % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function fmtVttTime(sec) {
  return fmtSrtTime(sec).replace(",", ".");
}

/**
 * Applies a Locale Pack (e.g. locales/en-US.json) to a deep-cloned beats document.
 */
export function applyLocalePack(beats, localePath) {
  if (!localePath) return { beats, locale: "default", applied: 0 };
  const abs = path.resolve(localePath);
  const pack = JSON.parse(fs.readFileSync(abs, "utf8"));
  const out = JSON.parse(JSON.stringify(beats));
  let applied = 0;

  for (const b of out.beats || []) {
    const tr = pack.beats?.[b.id];
    if (!tr) continue;
    if (tr.text) b.text = tr.text;
    if (tr.subtitle) b.subtitle = tr.subtitle;
    else if (tr.text) b.subtitle = tr.text;
    if (tr.audio && b.audio) {
      b.audio = { ...b.audio, ...tr.audio };
    }
    applied++;
  }

  return { beats: out, locale: pack.locale || path.basename(abs, ".json"), applied };
}

/**
 * Generates broadcast timed-text cues snapped cleanly away from visual shot cut boundaries (2-frame gap),
 * audits CPS reading speed, and formats both .srt and .vtt outputs.
 */
export function buildBroadcastSubtitles({ beats, beatSpans, shotCuts = [], fps = 24 }) {
  const snapGap = Number((2 / fps).toFixed(3)); // Netflix 2-frame shot-change gap (~0.083s)
  const cues = [];
  const cpsWarnings = [];

  for (const beat of beats.beats || []) {
    const span = beatSpans.get(beat.id);
    if (!span) continue;
    const rawText = beat.subtitle || beat.text || "";
    if (!rawText) continue;

    let start = span.start;
    let end = span.end;

    // Shot-Change Snap: avoid flashing subtitle within 2 frames of any visual cut
    for (const cutT of shotCuts) {
      if (Math.abs(start - cutT) < snapGap && start < cutT) start = cutT + snapGap;
      if (Math.abs(end - cutT) < snapGap && end > cutT) end = cutT - snapGap;
    }
    if (end <= start + 0.35) end = start + 0.5;

    const balanced = balanceSubtitleLines(rawText);
    const dur = Math.max(0.4, end - start);
    const cps = Number((rawText.length / dur).toFixed(1));
    const maxCps = isMostlyCjk(rawText) ? 17 : 20;
    if (cps > maxCps) {
      cpsWarnings.push({ beat: beat.id, cps, maxCps, text: rawText });
    }

    cues.push({
      index: cues.length + 1,
      beat_id: beat.id,
      start: Number(start.toFixed(3)),
      end: Number(end.toFixed(3)),
      cps,
      text: balanced,
    });
  }

  const srt = cues
    .map((c) => `${c.index}\n${fmtSrtTime(c.start)} --> ${fmtSrtTime(c.end)}\n${c.text}\n`)
    .join("\n");

  const vtt =
    "WEBVTT\n\n" +
    cues
      .map((c) => `${c.index}\n${fmtVttTime(c.start)} --> ${fmtVttTime(c.end)}\n${c.text}\n`)
      .join("\n");

  return { cues, cpsWarnings, srt, vtt };
}
