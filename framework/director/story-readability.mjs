/**
 * VF-Framework v8 — Story Readability & Perceivable-Channel Coverage
 * (`framework/director/story-readability.mjs`)
 *
 * Industry basis:
 *  - Pixar story-reel "sound-off / picture-off" test: every story beat must reach the audience through a channel
 *    that is actually delivered (spoken dialogue, spoken narration, or a visual the engine can verifiably depict).
 *  - Storyteller-driven limited animation (まんが日本昔ばなし, Simsala Grimm): the narrator carries exposition,
 *    time jumps, causality and inner states; pictures illustrate what the narrator says.
 *
 * Provides:
 *  1. `classifySilentBeat(text)`        — does a silent beat carry information pictures cannot show?
 *  2. `auditStoryReadability(story)`    — perceivable-channel coverage of the source text, unperceived silent beats,
 *                                          narration ratio band per genre, ensemble under-casting.
 *  3. `promoteNarrationInVfs(vfsText)`  — rewrites information-bearing silent beats into storyteller narration
 *                                          (source-anchored wording; original shot directives are kept underneath).
 *  4. `completeEnsembleCastInVfs(...)`  — when a scene refers to a whole ensemble ("七个矮人 / 矮人们"), casts all members.
 *
 * 100% content-agnostic: no story or character names are hardcoded.
 */

const r3 = (n) => Number(Number(n).toFixed(3));

// Information pictures in our limited-animation engine cannot convey on their own.
const NON_DEPICTABLE_PATTERNS = [
  { tag: "time_jump", re: /不久|一年|几年|多年|年后|岁|那天|一天|三天|几天|傍晚|清晨|黄昏|深夜|天黑|从此|终于|随后|此后|这时|当晚|次日|很快/ },
  { tag: "causality_or_deception", re: /因为|所以|于是|原来|才明白|明白|知道|得知|以为|骗|假意|假装|竟|识破|认出|发现/ },
  { tag: "inner_state", re: /心中|心里|心头|暗想|期盼|嫉妒|恨|可怜|心软|魂飞魄散|诱惑|得意|害怕|惊恐|绝望|希望|欣慰|不忍/ },
  { tag: "identity_or_relation", re: /另娶|新后|继母|王子|农妇|老妇人|小贩|新娘|女儿|妻子|主人|同伴|亲手/ },
  { tag: "invisible_state", re: /断了气|毙命|死|窒息|苏醒|醒来|昏|不省人事|中毒|毒性|活着|呼吸|吸了口气|叹了口气/ },
  { tag: "count_or_detail", re: /七|每|第[一二三四五六七八九十]|肝|肺|铭文|金字|系带|毒梳|毒苹果|铁鞋|请柬/ },
];

export function classifySilentBeat(text) {
  const t = String(text || "");
  const reasons = NON_DEPICTABLE_PATTERNS.filter((p) => p.re.test(t)).map((p) => p.tag);
  return { needsVoice: reasons.length > 0, reasons };
}

const ZH_SENTENCE_SEGMENTER = new Intl.Segmenter("zh-CN", { granularity: "sentence" });
const ZH_WORD_SEGMENTER = new Intl.Segmenter("zh-CN", { granularity: "word" });

function bigrams(s) {
  const out = new Map();
  // Combine ICU word tokens + character bigrams for robust Chinese lexical & morphological similarity
  for (const seg of ZH_WORD_SEGMENTER.segment(String(s || ""))) {
    if (seg.isWordLike) {
      const w = seg.segment.toLowerCase();
      out.set(`w:${w}`, (out.get(`w:${w}`) || 0) + 1);
    }
  }
  const clean = String(s || "").replace(/[\s\u3000「」『』“”"‘’'《》()（）\[\]【】—…·,，.。!！?？;；:：、~～-]/g, "");
  for (let i = 0; i + 1 < clean.length; i++) {
    const g = clean.slice(i, i + 2);
    out.set(g, (out.get(g) || 0) + 1);
  }
  return out;
}

export function diceSimilarity(a, b) {
  const A = bigrams(a);
  const B = bigrams(b);
  let inter = 0;
  let na = 0;
  let nb = 0;
  for (const v of A.values()) na += v;
  for (const v of B.values()) nb += v;
  for (const [g, v] of A) inter += Math.min(v, B.get(g) || 0);
  return na + nb > 0 ? (2 * inter) / (na + nb) : 0;
}

/**
 * Splits source prose into narrative sentences, removing quoted dialogue (dialogue is voiced by characters).
 */
export function splitSourceNarrativeSentences(sourceText) {
  const out = [];
  const paras = String(sourceText || "").split(/\r?\n/).map((p) => p.trim()).filter(Boolean);
  paras.forEach((p, pIdx) => {
    // Quote-aware: quoted dialogue becomes a sentence boundary (characters voice it), dangling speech verbs are dropped.
    const raw0 = p.replace(/^【[^】]*】/, "");
    const body = raw0
      .replace(/[：:]?\s*“[^”]*”/g, "。")
      .replace(/(命令道|说道|问道|喊道|冷笑道|告诫道|恳求道|答道|惊叹|叫卖|狂叫|回答|说|问|道|喜出望外地说|惊奇地喊)(?=。)/g, "")
      .replace(/[，；]\s*(?=。)/g, "")
      .replace(/。+/g, "。")
      .replace(/([！？])。/g, "$1");
    const cleanSet = new Set(
      [...ZH_SENTENCE_SEGMENTER.segment(raw0)]
        .map((s) => s.segment.trim())
        .filter((t) => t && !/[“”：:]/.test(t))
    );
    for (const seg of ZH_SENTENCE_SEGMENTER.segment(body)) {
      const raw = seg.segment;
      const narrative = raw.replace(/^[，。！？”\s]+/, "").replace(/[，,：:]\s*$/g, "").trim();
      if (narrative.replace(/[，。！？、\s]/g, "").length >= 8) {
        const text = /[。！？]$/.test(narrative) ? narrative : `${narrative}。`;
        out.push({ paragraph: pIdx + 1, text, clean: cleanSet.has(text) });
      }
    }
  });
  return out;
}

/**
 * Fraction of `needle`'s character bigrams found in `hay` (asymmetric containment; robust to length mismatch).
 */
export function containment(needle, hay) {
  const A = bigrams(needle);
  const B = bigrams(hay);
  let na = 0;
  let inter = 0;
  for (const [g, v] of A) {
    na += v;
    inter += Math.min(v, B.get(g) || 0);
  }
  return na > 0 ? inter / na : 0;
}

const isCovered = (src, txt) => containment(src, txt) >= 0.45 || diceSimilarity(src, txt) >= 0.3;

function isPerceivableBeat(b) {
  if (!b || b.silent) return false;
  return Boolean(String(b.text || b.line || "").trim());
}

/**
 * Detects ensembles (`base_1..base_N`, N >= 3) and the shared display noun of their names (e.g. "矮人").
 */
export function detectEnsembles(cast = []) {
  const groups = new Map();
  for (const c of cast) {
    const m = String(c.id || "").match(/^(.+?)_(\d+)$/);
    if (!m) continue;
    if (!groups.has(m[1])) groups.set(m[1], []);
    groups.get(m[1]).push(c);
  }
  const out = [];
  for (const [base, members] of groups) {
    if (members.length < 3) continue;
    const names = members.map((m) => String(m.name || ""));
    let noun = "";
    const first = names[0] || "";
    for (let len = Math.min(4, first.length); len >= 2 && !noun; len--) {
      for (let i = 0; i + len <= first.length; i++) {
        const sub = first.slice(i, i + len);
        if (!/[第一二三四五六七八九十]/.test(sub) && names.every((n) => n.includes(sub))) {
          noun = sub;
          break;
        }
      }
    }
    out.push({ base, size: members.length, ids: members.map((m) => m.id), noun });
  }
  return out;
}

const ZH_NUM = ["零", "一", "二", "两", "三", "四", "五", "六", "七", "八", "九", "十"];
function ensembleMentionRe(group) {
  if (!group.noun) return null;
  const numZh = group.size <= 10 ? (group.size === 2 ? "[二两]" : ZH_NUM[group.size + (group.size >= 3 ? 1 : 0)]) : String(group.size);
  return new RegExp(`${numZh}[个位名]?[^，。！？]{0,3}${group.noun}|${group.noun}们`);
}

/**
 * Perceivable-channel story audit (sound-off / picture-off test on the compiled story graph).
 */
export function auditStoryReadability(
  story,
  { sourceText = "", style = story?.style || "storybook", minCoverage = 0.78, coverThreshold = 0.3, narrationBand = null } = {}
) {
  const errors = [];
  const warnings = [];
  const scenes = story?.scenes || [];
  const isStorybook = style === "storybook";
  const band = narrationBand || (isStorybook ? [0.22, 0.6] : [0, 0.28]);

  let totalBeats = 0;
  let narrationBeats = 0;
  const perceivedTexts = [];
  const unperceived = [];
  for (const sc of scenes) {
    for (const b of sc.beats || []) {
      totalBeats++;
      const txt = String(b.text || b.line || "").trim();
      if (isPerceivableBeat(b)) {
        perceivedTexts.push(txt);
        if (b.speaker === "narrator") narrationBeats++;
      } else if (b.silent && txt) {
        const cls = classifySilentBeat(txt);
        if (cls.needsVoice) unperceived.push({ scene: sc.id, beat: b.id, text: txt, reasons: cls.reasons });
      }
    }
  }
  for (const u of unperceived) {
    const msg = `[StoryReadability/UnperceivedStoryBeat] ${u.scene}.${u.beat} carries story information pictures cannot show (${u.reasons.join(", ")}), but it is a silent beat (no voice, no subtitle): '${u.text.slice(0, 30)}...'`;
    (isStorybook ? errors : warnings).push(msg);
  }

  const narrationRatio = totalBeats ? r3(narrationBeats / totalBeats) : 0;
  if (narrationRatio < band[0]) {
    (isStorybook ? errors : warnings).push(
      `[StoryReadability/NarrationTooThin] Spoken narration is ${(narrationRatio * 100).toFixed(1)}% of beats (< ${(band[0] * 100).toFixed(0)}% for '${style}' storyteller genre); exposition, time jumps and causality are not reaching the audience.`
    );
  } else if (narrationRatio > band[1]) {
    warnings.push(`[StoryReadability/NarrationHeavy] Spoken narration is ${(narrationRatio * 100).toFixed(1)}% of beats (> ${(band[1] * 100).toFixed(0)}%).`);
  }

  // Source coverage through perceivable channels only
  let coverage = null;
  const uncovered = [];
  if (sourceText) {
    const sents = splitSourceNarrativeSentences(sourceText);
    let covered = 0;
    for (const s of sents) {
      let best = 0;
      for (const t of perceivedTexts) best = Math.max(best, isCovered(s.text, t) ? 1 : Math.max(containment(s.text, t), diceSimilarity(s.text, t)));
      if (best >= 1) covered++;
      else uncovered.push({ ...s, best: r3(best) });
    }
    coverage = sents.length ? r3(covered / sents.length) : 1;
    if (coverage < minCoverage) {
      errors.push(
        `[StoryReadability/SourceNotPerceived] Only ${(coverage * 100).toFixed(1)}% of source narrative sentences reach the audience via voice (< ${(minCoverage * 100).toFixed(0)}%). Uncovered e.g.: ${uncovered
          .slice(0, 3)
          .map((u) => `P${u.paragraph}'${u.text.slice(0, 18)}…'`)
          .join(" | ")}`
      );
    }
  }

  // Ensemble under-casting
  const ensembles = detectEnsembles(story?.cast || []);
  for (const g of ensembles) {
    const re = ensembleMentionRe(g);
    if (!re) continue;
    for (const sc of scenes) {
      const scText = (sc.beats || []).map((b) => `${b.text || b.line || ""}`).join(" ");
      if (!re.test(scText)) continue;
      const present = new Set();
      for (const b of sc.beats || []) for (const a of b.actors || []) {
        const id = typeof a === "string" ? a : a.id;
        if (g.ids.includes(id)) present.add(id);
      }
      if (present.size > 0 && present.size < g.size) {
        errors.push(
          `[StoryReadability/EnsembleUnderCast] ${sc.id}: text refers to the whole ensemble ('${g.noun}', ${g.size} members) but only ${present.size} are on stage (${[...present].join(",")}).`
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    metrics: {
      totalBeats,
      narrationBeats,
      narrationRatio,
      unperceivedSilentBeats: unperceived.length,
      sourceCoverage: coverage,
      uncoveredSourceSentences: uncovered.length,
    },
    uncovered,
  };
}

/**
 * Rewrites a `.vfs` text: information-bearing `silent (...)` beats become storyteller narration (`旁白 (mood): ...`),
 * preferring the closest original source sentence (Dice >= 0.34, <= 60 chars). Shot directives stay underneath,
 * so the pictures illustrate exactly what the narrator says.
 * Optionally bridges uncovered source sentences as extra narration beats into the best-matching scene.
 */
export function promoteNarrationInVfs(vfsText, { sourceText = "", bridgeUncovered = false, maxLen = 60, minSourceDice = 0.34 } = {}) {
  const lines = String(vfsText).split(/\r?\n/);
  const sents = sourceText ? splitSourceNarrativeSentences(sourceText) : [];
  const used = new Set();
  let promoted = 0;
  let sourceWorded = 0;
  const out = [];
  for (const line of lines) {
    const m = line.match(/^silent\s*\(([^)]*)\)\s*[:：]\s*(.+)$/);
    if (!m) {
      out.push(line);
      continue;
    }
    const params = m[1].split(/[,，]/).map((s) => s.trim()).filter((s) => s && !/^\d+(?:\.\d+)?s$/.test(s));
    const text = m[2].trim();
    if (!classifySilentBeat(text).needsVoice) {
      out.push(line);
      continue;
    }
    let narration = text;
    let best = null;
    sents.forEach((s, idx) => {
      // Only quote-free original sentences are reused verbatim (never splice dialogue fragments into narration)
      if (used.has(idx) || !s.clean || s.text.length > maxLen) return;
      const d = diceSimilarity(text, s.text);
      const both = Math.min(containment(s.text, text), containment(text, s.text));
      const score = Math.max(d, both);
      if ((d >= minSourceDice || both >= 0.5) && (!best || score > best.d)) best = { d: score, idx, text: s.text };
    });
    if (best) {
      narration = best.text;
      used.add(best.idx);
      sourceWorded++;
    }
    out.push(`旁白 (${params.join(", ") || "gentle"}): ${narration}`);
    promoted++;
  }

  let bridged = 0;
  let result = out.join("\n");
  if (bridgeUncovered && sents.length) {
    // Bridge source sentences that the audience never hears, in CHRONOLOGICAL order:
    //  - each voiced line is anchored to the source sentence it covers (if any);
    //  - an uncovered sentence k is inserted right after the beat anchored to the closest earlier sentence
    //    (or before the beat anchored to the closest later sentence);
    //  - it is skipped when the destination scene's voiced text already covers it (no redundant retelling).
    const voicedRe = /^(?!\s*[*>#@-])(?!silent)[^\n:：(（]+\([^)]*\)\s*[:：]\s*(.+)$/;
    const resLines = result.split("\n");
    const sceneOfLine = [];
    let curScene = -1;
    resLines.forEach((l, li) => {
      if (l.startsWith("# ")) curScene = li;
      sceneOfLine[li] = curScene;
    });
    const sceneVoiced = new Map();
    const anchors = []; // { line, sent }
    resLines.forEach((l, li) => {
      const vt = l.match(voicedRe)?.[1];
      if (!vt) return;
      const sc = sceneOfLine[li];
      sceneVoiced.set(sc, `${sceneVoiced.get(sc) || ""} ${vt}`);
      let bestK = -1;
      let bestC = 0.45;
      sents.forEach((s, k) => {
        const c = Math.max(containment(s.text, vt), containment(vt, s.text));
        if (c >= bestC) {
          bestC = c;
          bestK = k;
        }
      });
      if (bestK >= 0) anchors.push({ line: li, sent: bestK });
    });
    const endOfBeat = (li) => {
      let at = li;
      while (at + 1 < resLines.length && /^\s*\*/.test(resLines[at + 1])) at++;
      return at;
    };
    const insertAfter = new Map();
    sents.forEach((s, k) => {
      if (s.text.length > maxLen) return;
      if (anchors.some((a) => a.sent === k)) return;
      const prev = anchors.filter((a) => a.sent < k).sort((a, b) => b.sent - a.sent || b.line - a.line)[0];
      const next = anchors.filter((a) => a.sent > k).sort((a, b) => a.sent - b.sent || a.line - b.line)[0];
      let at;
      if (prev && (!next || next.line > prev.line)) at = endOfBeat(prev.line);
      else if (next) {
        at = next.line - 1;
        while (at > 0 && /^>/.test(resLines[at])) at--;
        if (resLines[at]?.startsWith("# ")) at = Math.max(at, next.line - 1);
      } else return;
      const destScene = sceneOfLine[Math.max(0, at)];
      if (isCovered(s.text, sceneVoiced.get(destScene) || "") || containment(s.text, sceneVoiced.get(destScene) || "") >= 0.5) return;
      if (!insertAfter.has(at)) insertAfter.set(at, []);
      insertAfter.get(at).push(s.text);
      sceneVoiced.set(destScene, `${sceneVoiced.get(destScene) || ""} ${s.text}`);
      anchors.push({ line: at, sent: k });
    });
    const merged = [];
    resLines.forEach((l, li) => {
      merged.push(l);
      for (const t of insertAfter.get(li) || []) {
        const mood = (resLines[sceneOfLine[li]] || "").match(/\(([^,)]+)/)?.[1]?.trim() || "gentle";
        merged.push(`旁白 (${mood}): ${t}`);
        bridged++;
      }
    });
    result = merged.join("\n");
  }
  return { text: result, promoted, sourceWorded, bridged };
}

const FLANK_ANCHORS = ["flank_l1", "flank_r1", "flank_l2", "flank_r2", "flank_l3", "flank_r3", "flank_l4", "flank_r4"];
const ARC_ANCHORS = ["slot_far_left", "slot_mid_left", "slot_inner_left", "slot_center_left", "slot_center_right", "slot_inner_right", "slot_mid_right", "slot_far_right"];

/**
 * Casts every ensemble member into scenes whose text refers to the whole ensemble, re-blocking members into a
 * formation (flank formation around a centre actor, otherwise an 8-slot theatrical arc).
 */
export function completeEnsembleCastInVfs(vfsText, cast = []) {
  const groups = detectEnsembles(cast);
  if (!groups.length) return { text: vfsText, completed: [] };
  const blocks = String(vfsText).split(/(?=^# )/m);
  const completed = [];
  for (let bi = 0; bi < blocks.length; bi++) {
    const blk = blocks[bi];
    if (!blk.startsWith("# ")) continue;
    const castM = blk.match(/^>\s*cast:\s*(.+)$/m);
    if (!castM) continue;
    for (const g of groups) {
      const re = ensembleMentionRe(g);
      if (!re || !re.test(blk)) continue;
      const entries = castM[1].split(/,\s*(?![^()]*\))/).map((s) => s.trim()).filter(Boolean);
      const parsed = entries.map((e) => {
        const mm = e.match(/^([A-Za-z0-9_]+)(?:@([A-Za-z0-9_>\-]+))?(\(.*\))?$/);
        return { raw: e, id: mm?.[1], anchor: mm?.[2] || "", args: mm?.[3] || "" };
      });
      const members = parsed.filter((p) => g.ids.includes(p.id));
      if (members.length === 0 || members.length >= g.size) continue;
      const others = parsed.filter((p) => !g.ids.includes(p.id));
      const hasCentre = others.some((o) => /^center$/.test(o.anchor));
      const anchors = hasCentre ? FLANK_ANCHORS : ARC_ANCHORS;
      const template = members[0].args || "(idle)";
      const memberById = new Map(members.map((m) => [m.id, m]));
      const ordered = g.ids.map((id, i) => {
        const keep = memberById.get(id);
        const args = keep ? keep.args : template.replace(/\b(working|hurry|mourning|vigil|kneeling|standing|idle)\b/, (w) => w);
        return `${id}@${anchors[i % anchors.length]}${args}`;
      });
      const newCast = [...others.map((o) => o.raw), ...ordered].join(", ");
      blocks[bi] = blk.replace(castM[0], `> cast: ${newCast}`);
      completed.push({ scene: blk.match(/^# (\S+)/)[1], added: g.ids.filter((id) => !memberById.has(id)) });
    }
  }
  return { text: blocks.join(""), completed };
}
