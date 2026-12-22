/**
 * VF-Framework v9 — Pluggable Emotional TTS Provider Router
 * (`framework/audio/emotional-tts-providers.mjs`)
 *
 * Bridges VectorFilm's beat-level dramatic direction (`mood`, `intensity`, `acting_note`)
 * to expressive neural voice engines while preserving zero-config offline/edge-tts reliability:
 *  - `edge-tts`   (default): Microsoft Neural TTS + exact 100ns `WordBoundary` timestamps
 *  - `cosyvoice`  (HTTP API): Alibaba CosyVoice2 instruct-controlled emotional speech (`VF_TTS_ENDPOINT`)
 *  - `fish-speech`(HTTP API): Fish Speech v1.5 expressive voice cloning (`VF_TTS_ENDPOINT`, `VF_TTS_API_KEY`)
 *  - `elevenlabs` (HTTP API): ElevenLabs Multilingual v2 with stability/style modulation (`VF_TTS_API_KEY`)
 */
import fs from "node:fs";
import path from "node:path";

const EMOTION_INSTRUCT_MAP = Object.freeze({
  fury:    { zh: "用愤怒、严厉、充满压迫感的语气说", en: "angry, commanding, intense", stability: 0.35, style: 0.85 },
  sorrow:  { zh: "用悲伤、低沉、略带哽咽的语气说", en: "sorrowful, tender, tearful", stability: 0.42, style: 0.78 },
  ominous: { zh: "用阴沉、压低声音、令人不寒而栗的语气说", en: "ominous, hushed, sinister", stability: 0.48, style: 0.72 },
  joy:     { zh: "用欢快、明亮、充满喜悦的语气说", en: "joyful, bright, energetic", stability: 0.40, style: 0.80 },
  wonder:  { zh: "用惊叹、轻柔而充满好奇的语气说", en: "awed, gentle, wonder-filled", stability: 0.45, style: 0.70 },
  vigil:   { zh: "用警惕、坚定、克制而严肃的语气说", en: "alert, resolute, serious", stability: 0.55, style: 0.55 },
  warm:    { zh: "用温暖、慈祥、娓娓道来的语气说", en: "warm, comforting, storyteller", stability: 0.58, style: 0.50 },
  gentle:  { zh: "用温柔、柔和、轻声细语的语气说", en: "gentle, soft, compassionate", stability: 0.55, style: 0.55 },
  neutral: { zh: "用自然、清晰、富有叙事感的语气说", en: "natural, clear, narrative", stability: 0.62, style: 0.40 },
});

export function resolveEmotionalTtsConfig(env = process.env) {
  const provider = String(env.VF_TTS_PROVIDER || "edge-tts").trim().toLowerCase();
  const endpoint = String(env.VF_TTS_ENDPOINT || "").trim();
  const apiKey = String(env.VF_TTS_API_KEY || env.ELEVENLABS_API_KEY || "").trim();
  return { provider, endpoint, apiKey };
}

export function buildEmotionDirective(mood = "neutral", intensity = 0.6, actingNote = "") {
  const m = String(mood || "neutral").toLowerCase();
  const base = EMOTION_INSTRUCT_MAP[m] || EMOTION_INSTRUCT_MAP.neutral;
  const clamped = Math.max(0, Math.min(1, Number(intensity) || 0.6));
  return {
    mood: m,
    intensity: clamped,
    instructZh: actingNote ? `${base.zh}（${actingNote}）` : base.zh,
    instructEn: actingNote ? `${base.en}; ${actingNote}` : base.en,
    stability: Number((base.stability - (clamped - 0.5) * 0.14).toFixed(2)),
    style: Number(Math.min(1, base.style + (clamped - 0.5) * 0.25).toFixed(2)),
  };
}

/**
 * Attempts expressive neural TTS synthesis via configured external provider (`cosyvoice` / `fish-speech` / `elevenlabs`).
 * Returns `{ ok: true, audioPath, provider }` on success, or `{ ok: false, reason }` so caller falls back cleanly to `edge-tts`.
 */
export async function trySynthesizeEmotionalTts({
  text,
  voiceId = "",
  mood = "neutral",
  intensity = 0.6,
  actingNote = "",
  outAudioPath,
  env = process.env,
  fetchImpl = globalThis.fetch,
}) {
  const cfg = resolveEmotionalTtsConfig(env);
  if (cfg.provider === "edge-tts" || !fetchImpl) {
    return { ok: false, reason: "default_edge_tts" };
  }
  const directive = buildEmotionDirective(mood, intensity, actingNote);
  fs.mkdirSync(path.dirname(outAudioPath), { recursive: true });

  try {
    if (cfg.provider === "cosyvoice" && cfg.endpoint) {
      const res = await fetchImpl(`${cfg.endpoint.replace(/\/$/, "")}/api/v1/tts/instruct`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
        },
        body: JSON.stringify({
          text,
          speaker: voiceId || "中文女",
          instruct_text: directive.instructZh,
          format: "mp3",
        }),
      });
      if (!res.ok) return { ok: false, reason: `cosyvoice_http_${res.status}` };
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(outAudioPath, buf);
      return { ok: true, audioPath: outAudioPath, provider: "cosyvoice", directive };
    }

    if (cfg.provider === "fish-speech" && cfg.endpoint) {
      const res = await fetchImpl(`${cfg.endpoint.replace(/\/$/, "")}/v1/tts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
        },
        body: JSON.stringify({
          text,
          reference_id: voiceId || undefined,
          format: "mp3",
          emotion: directive.instructEn,
        }),
      });
      if (!res.ok) return { ok: false, reason: `fish_speech_http_${res.status}` };
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(outAudioPath, buf);
      return { ok: true, audioPath: outAudioPath, provider: "fish-speech", directive };
    }

    if (cfg.provider === "elevenlabs" && cfg.apiKey && voiceId) {
      const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`;
      const res = await fetchImpl(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "xi-api-key": cfg.apiKey,
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_multilingual_v2",
          voice_settings: {
            stability: directive.stability,
            similarity_boost: 0.78,
            style: directive.style,
            use_speaker_boost: true,
          },
        }),
      });
      if (!res.ok) return { ok: false, reason: `elevenlabs_http_${res.status}` };
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(outAudioPath, buf);
      return { ok: true, audioPath: outAudioPath, provider: "elevenlabs", directive };
    }
  } catch (err) {
    return { ok: false, reason: `provider_error:${err.message}` };
  }

  return { ok: false, reason: "provider_not_configured" };
}
