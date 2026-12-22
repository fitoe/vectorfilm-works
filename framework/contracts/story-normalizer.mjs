/**
 * VF-Framework v3 — Multi-LLM Tolerant Parser & 3-Tier Self-Healing Story Normalizer
 * (`framework/contracts/story-normalizer.mjs`)
 *
 * Guarantees high first-pass success across diverse LLMs (flagship, reasoning, and 7B–32B open models)
 * with ZERO visual quality loss and ZERO story/character hardcoding:
 *
 *  - Syntax Layer: strips `<think>` blocks & markdown code fences, repairs JSONC comments, trailing
 *    commas, unquoted keys, Python literals, and unescaped inner quotes inside CJK strings.
 *  - Alias Layer: normalizes `camelCase` / alternative keys (`shotSize`, `moveTo`, `bg`, `line`, etc.)
 *    and maps speaker display names back to canonical cast IDs.
 *  - Tier 1 (Synonym Alignment): maps natural-language enum guesses (`left -> slot_left`,
 *    `talk -> gesture`, `angry -> fury`, `female -> female_gentle`).
 *  - Tier 2 (Dynamic Semantic Registry Match): matches approximate asset names dynamically against
 *    whatever prefabs exist in `prefabRegistry` (zero hardcoded asset IDs!).
 *  - Tier 3 (Automatic Kitbash Fallback & Physical Trait Healing): synthesizes parametric SVG Kitbash
 *    recipes for brand-new unseen characters/stages and heals immovable-actor / missing-anchor edge cases.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { VOICE_ARCHETYPES } from "../audio/audio-synthesizer.mjs";
import { KITBASH_PALETTES } from "../kitbash/kitbash-composer.mjs";
import { adaptTextToStoryGraph } from "../director/story-adapter.mjs";
import { isVfsDocument, parseVfsScreenplay, stripCodeFencesAndThink } from "./vfs-parser.mjs";
import { composeStoryWithSeriesBible, resolveAndLoadSeriesBible } from "../series/series-bible.mjs";

export class VfDiagnosticError extends Error {
  constructor({ code, field, message, candidates = [], fix = "" }) {
    const payload = {
      ok: false,
      error_code: code,
      field,
      message,
      ...(candidates.length > 0 ? { closest_candidates: candidates.slice(0, 5) } : {}),
      ...(fix ? { one_line_fix: fix } : {}),
    };
    super(JSON.stringify(payload));
    this.name = "VfDiagnosticError";
    this.diagnostic = payload;
  }
}

const STYLE_SYNONYMS = Object.freeze({
  storybook: "storybook",
  fairy: "storybook",
  fairytale: "storybook",
  illustration: "storybook",
  picturebook: "storybook",
  theatrical: "storybook",
  "2d": "storybook",
  kurzgesagt: "kurzgesagt",
  mg: "kurzgesagt",
  motion: "kurzgesagt",
  motion_graphic: "kurzgesagt",
  science: "kurzgesagt",
  infographic: "kurzgesagt",
  flat: "kurzgesagt",
});

const ANCHOR_SYNONYMS = Object.freeze({
  left: "slot_left",
  l: "slot_left",
  stage_left: "slot_left",
  mid_left: "slot_left",
  right: "slot_right",
  r: "slot_right",
  stage_right: "slot_right",
  mid_right: "slot_right",
  center: "center",
  centre: "center",
  mid: "center",
  middle: "center",
  c: "center",
  enter_left: "entry_left",
  in_left: "entry_left",
  off_left: "entry_left",
  far_left: "entry_left",
  door_left: "entry_left",
  enter_right: "exit_right",
  in_right: "exit_right",
  out_right: "exit_right",
  off_right: "exit_right",
  far_right: "exit_right",
  leave_right: "exit_right",
  top: "pedestal_top",
  pedestal: "pedestal_top",
  high: "pedestal_top",
  mirror: "pedestal_top",
  statue: "pedestal_top",
  bg_left: "depth_far_left",
  back_left: "depth_far_left",
  far_bg_left: "depth_far_left",
  bg_center: "depth_far_center",
  back_center: "depth_far_center",
  bg: "depth_far_center",
  bg_right: "depth_far_right",
  back_right: "depth_far_right",
  far_bg_right: "depth_far_right",
  fg_left: "foreground_left",
  front_left: "foreground_left",
  fg_right: "foreground_right",
  front_right: "foreground_right",
});

const POSE_SYNONYMS = Object.freeze({
  idle: "idle",
  stand: "idle",
  standing: "idle",
  wait: "idle",
  waiting: "idle",
  listen: "idle",
  listening: "idle",
  calm: "idle",
  normal: "idle",
  default: "idle",
  static: "idle",
  gesture: "gesture",
  talk: "gesture",
  talking: "gesture",
  speak: "gesture",
  speaking: "gesture",
  explain: "gesture",
  point: "gesture",
  pointing: "gesture",
  wave: "gesture",
  shout: "gesture",
  angry: "gesture",
  act: "gesture",
  pray: "gesture",
  plead: "gesture",
  hold_light: "hold_light",
  hold: "hold_light",
  holding: "hold_light",
  offer: "hold_light",
  offering: "hold_light",
  carry: "hold_light",
  lantern: "hold_light",
  prop: "hold_light",
  walk_a: "walk_a",
  walk: "walk_a",
  walking: "walk_a",
  run: "walk_a",
  running: "walk_a",
  move: "walk_a",
  walk_b: "walk_b",
  lying_supine: "lying_supine",
  supine: "lying_supine",
  sleep: "lying_supine",
  sleeping: "lying_supine",
  asleep: "lying_supine",
  unconscious: "lying_supine",
  coma: "lying_supine",
  faint: "lying_supine",
  dead: "lying_supine",
  lie: "lying_supine",
  lying: "lying_supine",
  kneel: "kneel",
  kneeling: "kneel",
  beg: "kneel",
  seated: "seated",
  sit: "seated",
  sitting: "seated",
  recoil: "recoil",
  shock: "recoil",
  shocked: "recoil",
  gasp: "recoil",
  step_back: "recoil",
  weep: "weep",
  cry: "weep",
  crying: "weep",
  sob: "weep",
  mourn: "weep",
  lean_over: "lean_over",
  lean: "lean_over",
  bow: "lean_over",
  inspect: "lean_over",
  comfort: "lean_over",
  raise_high: "raise_high",
  raise: "raise_high",
  cheer: "raise_high",
  triumph: "raise_high",
  cast_spell: "raise_high",
});

const MOOD_SYNONYMS = Object.freeze({
  neutral: "neutral",
  normal: "neutral",
  calm: "gentle",
  gentle: "gentle",
  soft: "gentle",
  kind: "gentle",
  tender: "gentle",
  peaceful: "gentle",
  serene: "gentle",
  warm: "warm",
  cozy: "warm",
  loving: "warm",
  kindly: "warm",
  joy: "joy",
  happy: "joy",
  cheerful: "joy",
  glad: "joy",
  smile: "joy",
  excited: "joy",
  sorrow: "sorrow",
  sad: "sorrow",
  grief: "sorrow",
  cry: "sorrow",
  crying: "sorrow",
  fear: "sorrow",
  afraid: "sorrow",
  scared: "sorrow",
  panic: "sorrow",
  lonely: "sorrow",
  fury: "fury",
  angry: "fury",
  mad: "fury",
  rage: "fury",
  furious: "fury",
  jealous: "fury",
  wrath: "fury",
  ominous: "ominous",
  dark: "ominous",
  tense: "ominous",
  suspense: "ominous",
  eerie: "ominous",
  danger: "ominous",
  menacing: "ominous",
  poison: "poison",
  toxic: "poison",
  cursed: "poison",
  curse: "poison",
  sinister: "poison",
  cold: "cold",
  icy: "cold",
  winter: "cold",
  freezing: "cold",
  vigil: "vigil",
  mourn: "vigil",
  moonlit: "vigil",
  solemn: "vigil",
  radiant: "radiant",
  miracle: "radiant",
  magic: "radiant",
  awakening: "radiant",
  dawn: "dawn",
  sunrise: "dawn",
  morning: "dawn",
  hopeful: "dawn",
  triumph: "dawn",
  wonder: "wonder",
  curious: "wonder",
  awe: "wonder",
  cosmic: "wonder",
});

const VOICE_SYNONYMS = Object.freeze({
  female: "female_gentle",
  girl: "female_gentle",
  young_female: "female_gentle",
  maiden: "female_gentle",
  princess: "female_gentle",
  woman: "female_regal",
  queen: "female_regal",
  mature_female: "female_regal",
  royal_female: "female_regal",
  old_woman: "female_crone",
  witch: "female_crone",
  crone: "female_crone",
  hag: "female_crone",
  grandma: "female_elder",
  elder_female: "female_elder",
  child: "child_gentle",
  kid: "child_gentle",
  boy: "child_gentle",
  little_girl: "child_gentle",
  male: "solar_warm",
  man: "solar_warm",
  young_male: "solar_warm",
  hero: "solar_warm",
  prince: "solar_warm",
  warm_male: "solar_warm",
  bright_male: "male_bright",
  teen_male: "male_bright",
  energetic: "male_bright",
  deep_male: "male_deep",
  old_man: "male_deep",
  elder_male: "male_deep",
  king: "male_deep",
  spirit: "male_deep",
  narrator: "narrator_warm",
  science: "narrator_science",
  documentary: "narrator_science",
});

const TRANSITION_SYNONYMS = Object.freeze({
  fade: "fade",
  dissolve: "fade",
  crossfade: "fade",
  wipe: "wipe",
  slide: "wipe",
  flash: "flash",
  white_flash: "flash",
  iris: "iris",
  circle: "iris",
  iris_circle: "iris",
  cut: "cut",
  none: "cut",
});

// Generic bilingual concept clusters for dynamic semantic prefab matching (zero hardcoded asset IDs!)
const SEMANTIC_CONCEPTS = [
  ["winter", "snow", "snowy", "frost", "blizzard", "icicle", "雪", "隆冬", "寒冬", "冰霜", "风雪"],
  ["window", "sill", "atelier", "ebony", "sewing", "窗", "窗框", "乌木", "绣"],
  ["castle", "palace", "royal", "hall", "throne", "court", "chamber", "sanctum", "王宫", "皇宫", "宫殿", "大殿", "城堡"],
  ["mirror", "oracle", "verdict", "spirit", "portal", "statue", "pedestal", "魔镜", "神谕", "镜灵", "雕像", "石柱"],
  ["forest", "woods", "thorn", "bramble", "ravine", "pine", "tree", "jungle", "森林", "密林", "树林", "荆棘", "深山"],
  ["cottage", "cabin", "room", "interior", "hearth", "fireplace", "木屋", "小屋", "室内", "壁炉"],
  ["door", "doorstep", "porch", "clearing", "yard", "门前", "门口", "木屋门", "院子", "空地"],
  ["street", "alley", "town", "village", "长街", "街道", "街角", "小镇", "村落"],
  ["dungeon", "alchemy", "alchemist", "cellar", "vault", "crypt", "cauldron", "poison", "地牢", "密室", "炼金", "酒窖", "地窖", "毒药"],
  ["glade", "altar", "fern", "moon", "moonlit", "vigil", "月光", "祭坛", "林间"],
  ["coffin", "bier", "barrow", "crystal", "glass", "sapphire", "水晶棺", "玻璃棺", "灵柩"],
  ["sanctuary", "vision", "dream", "圣所", "幻境"],
  ["dawn", "sunrise", "morning", "hill", "summit", "citadel", "terrace", "kingdom", "horizon", "黎明", "破晓", "朝阳", "日出", "山巅", "王城", "王国"],
  ["ocean", "sea", "harbor", "ship", "droplet", "atmosphere", "大海", "海洋", "海面", "水滴", "港口"],
  ["space", "cosmic", "star", "galaxy", "planet", "宇宙", "星空", "太空"],
  ["maiden", "princess", "heroine", "girl", "lady", "公主", "少女", "姑娘"],
  ["queen", "monarch", "empress", "sovereign", "king", "王后", "女王", "国王", "陛下"],
  ["crone", "hag", "witch", "peddler", "apothecary", "veiled", "disguise", "老妇", "老婆婆", "巫婆", "货郎", "药婆"],
  ["elder", "grandma", "grandmother", "sage", "老者", "奶奶", "外婆", "长老"],
  ["hunter", "huntsman", "ranger", "guard", "knight", "warrior", "猎人", "骑士", "卫兵", "游侠"],
  ["dwarf", "miner", "artisan", "smith", "矮人", "矿工", "铁匠", "工匠"],
  ["prince", "cavalier", "hero", "traveler", "youth", "王子", "少年", "旅人", "勇者"],
  ["child", "waif", "kid", "orphan", "孩童", "小女孩", "小孩", "孤儿"],
  ["apple", "poisoned_apple", "crimson_ivory", "苹果", "毒苹果"],
  ["match", "candle", "torch", "火柴", "烛火"],
  ["needle", "blood", "embroidery", "绣针", "鲜血", "血滴"],
  ["corset", "comb", "ribbon", "lace", "彩带", "发梳", "束衣"],
  ["slipper", "shoe", "iron", "ember", "铁鞋", "红铁", "舞鞋"],
  ["bird", "owl", "raven", "crow", "eagle", "swallow", "avian", "鸟", "鸮", "鹰", "鸦", "燕", "鹤"],
  ["fox", "wolf", "dog", "hound", "cat", "deer", "rabbit", "horse", "狐", "狼", "犬", "狗", "猫", "鹿", "兔", "马"],
];

function detectEntityKind(text) {
  const s = String(text || "").toLowerCase();
  const hasHumanRole = /\b(princess|queen|king|prince|scholar|elder|knight|hunter|huntsman|maiden|dwarf|doctor|student|lawyer|girl|boy|man|woman|human|humanoid)\b|公主|王后|女王|国王|王子|学者|书生|长老|老者|老妇|骑士|猎人|少女|矮人|少年|孩童/.test(s);
  if (hasHumanRole) return "humanoid_or_stage";
  if (/\b(bird|owl|raven|crow|eagle|swallow|phoenix|avian)\b|小鸟|飞鸟|猫头鹰|乌鸦|老鹰|燕子|凤凰|仙鹤/.test(s)) return "avian";
  if (/\b(fox|wolf|dog|hound|cat|deer|rabbit|horse|bear|quadruped)\b|狐狸|野狼|恶狼|猎犬|小狗|猫咪|小猫|梅花鹿|小鹿|兔子|白兔|骏马|白马|战马|小马|狗熊/.test(s)) return "quadruped";
  return "humanoid_or_stage";
}

function slugifyId(raw, prefix = "item") {
  const ascii = String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (ascii.length >= 2) return ascii.slice(0, 36);
  const hash = crypto.createHash("md5").update(String(raw || prefix)).digest("hex").slice(0, 8);
  return `${prefix}-${hash}`;
}

/**
 * Tolerant JSON / JSONC parser that rescues common LLM syntax errors:
 *  - Markdown fences & `<think>` reasoning blocks
 *  - Leading/trailing prose around `{ ... }`
 *  - `//` and `/* ... *\/` comments
 *  - Trailing commas `[1, 2,]` / `{"a": 1,}`
 *  - Unquoted object keys `{ id: "x" }`
 *  - Unescaped ASCII double quotes inside CJK strings (`"text": "她说："你好""`)
 */
export function parseTolerantJson(rawInput) {
  let text = stripCodeFencesAndThink(rawInput);

  // Extract outermost `{ ... }` if surrounded by conversational prose
  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    text = text.slice(firstBrace, lastBrace + 1);
  }

  try {
    return JSON.parse(text);
  } catch (_firstErr) {
    // Pass 1: State-machine scanner to strip comments & escape inner quotes inside strings
    let out = "";
    let inStr = false;
    let esc = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1] || "";

      if (!inStr) {
        // Strip single-line comment
        if (ch === "/" && next === "/") {
          while (i < text.length && text[i] !== "\n") i++;
          out += "\n";
          continue;
        }
        // Strip block comment
        if (ch === "/" && next === "*") {
          i += 2;
          while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
          i++;
          continue;
        }
        // Replace smart quotes used outside strings as JSON delimiters
        if (ch === "“" || ch === "”") {
          inStr = true;
          out += '"';
          continue;
        }
        if (ch === '"') {
          inStr = true;
          out += '"';
          continue;
        }
        out += ch;
      } else {
        if (esc) {
          out += ch;
          esc = false;
          continue;
        }
        if (ch === "\\") {
          out += ch;
          esc = true;
          continue;
        }
        if (ch === "\n" || ch === "\r") {
          if (ch === "\n") out += "\\n";
          continue;
        }
        if (ch === '"') {
          // Look ahead past spaces: in valid JSON, a closing quote is followed by `:`, `,`, `}`, `]`
          let j = i + 1;
          while (j < text.length && (text[j] === " " || text[j] === "\t" || text[j] === "\r" || text[j] === "\n")) {
            j++;
          }
          const follow = text[j] || "";
          if (follow === ":" || follow === "," || follow === "}" || follow === "]" || follow === "") {
            inStr = false;
            out += '"';
          } else {
            // Unescaped inner quote inside dialogue text! Convert to CJK smart quote safely.
            out += "“";
          }
          continue;
        }
        out += ch;
      }
    }

    // Pass 2: Quote unquoted object keys `{ key_name: ... }`, strip trailing commas, fix Python literals
    let repaired = out
      .replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_-]*)(\s*:)/g, '$1"$2"$3')
      .replace(/,\s*([}\]])/g, "$1")
      .replace(/:\s*True\b/g, ": true")
      .replace(/:\s*False\b/g, ": false")
      .replace(/:\s*(?:None|undefined)\b/g, ": null");

    try {
      return JSON.parse(repaired);
    } catch (secondErr) {
      throw new VfDiagnosticError({
        code: "INVALID_JSON_SYNTAX",
        field: "root",
        message: `JSON parse failed even after auto-repair: ${secondErr.message}`,
        fix: "Prefer compact .vfs screenplay format (`--- ... ---` + `# sc1 [stage]`) to avoid JSON syntax errors.",
      });
    }
  }
}

function extractTokensAndConcepts(text) {
  const lower = String(text || "").toLowerCase();
  const rawTokens = new Set(
    lower
      .split(/[^a-z0-9\u4e00-\u9fa5]+/)
      .filter((t) => t.length >= 2 || /[\u4e00-\u9fa5]/.test(t))
  );
  const tokenArr = [...rawTokens];
  const concepts = new Set();
  SEMANTIC_CONCEPTS.forEach((cluster, idx) => {
    for (const kw of cluster) {
      if (/^[a-z0-9_]+$/.test(kw)) {
        const parts = kw.split("_");
        const matched = parts.length > 1
          ? parts.every((p) => rawTokens.has(p))
          : (rawTokens.has(kw) ||
            (kw.length >= 4 && tokenArr.some((t) => t.length >= 4 && (t.startsWith(kw) || kw.startsWith(t)))));
        if (matched) {
          concepts.add(`c_${idx}`);
          break;
        }
      } else if (lower.includes(kw)) {
        concepts.add(`c_${idx}`);
        break;
      }
    }
  });
  return { rawTokens, concepts, lower };
}

/**
 * Dynamically finds the closest prefab in a registry map (`actors`, `stages`, `props`, `setpieces`)
 * without any hardcoded prefab names. Prioritizes curated (`!is_generated`) high-art prefabs.
 */
export function findClosestPrefab(queryText, registryMap, preferredStyle = null, options = {}) {
  if (!registryMap || registryMap.size === 0 || !queryText) return { bestId: null, score: 0, candidates: [] };
  const { curatedOnly = false, excludeIds = null, requireIndoor = false, requirePedestal = false } = options;
  const q = extractTokensAndConcepts(queryText);
  const qKind = detectEntityKind(queryText);
  const qTokenArr = [...q.rawTokens];
  const scored = [];

  for (const [candId, def] of registryMap.entries()) {
    if (curatedOnly && def?.is_generated) continue;
    if (excludeIds && excludeIds.has(candId)) continue;
    if (/_supine$/.test(candId) && !/supine|sleep|躺|卧/.test(q.lower)) continue;
    // Spatial-Entity Compatibility Veto: never place an indoor wall/mirror scene into an outdoor stage!
    if (requireIndoor && def?.environment === "outdoor") continue;

    const metaText = [
      candId,
      def?.name || "",
      def?.environment || "",
      def?.weather || "",
      ...(Array.isArray(def?.tags) ? def.tags : []),
    ].join(" ");

    // Species / Entity Kind & Dwarf Stature Veto:
    //  - Never map an avian/quadruped animal onto a humanoid actor or vice-versa!
    //  - Never map a dwarf/stocky character onto an adult-height curated prefab (e.g. `kind_elder`) or vice-versa!
    const cKind = detectEntityKind(metaText);
    if (qKind !== cKind) continue;
    const qIsDwarf = /dwarf|矮人|矿工/.test(q.lower);
    const cIsDwarf = /dwarf|矮人|矿工/.test(metaText.toLowerCase()) || (typeof def?.scale_default === "number" && def.scale_default <= 0.80);
    if (qIsDwarf !== cIsDwarf && def?.traits?.locomotion !== undefined) continue;

    const c = extractTokensAndConcepts(metaText);
    const cTokenArr = [...c.rawTokens];

    let score = 0;
    if (candId.toLowerCase() === q.lower) {
      score = 1.0;
    } else {
      let tokHits = 0;
      for (const qt of qTokenArr) {
        if (
          c.rawTokens.has(qt) ||
          (qt.length >= 4 && cTokenArr.some((ct) => ct.length >= 4 && (ct.startsWith(qt) || qt.startsWith(ct))))
        ) {
          tokHits++;
        }
      }
      const denomTok = Math.max(1, Math.min(q.rawTokens.size, Math.max(1, c.rawTokens.size)));
      const tokScore = q.rawTokens.size > 0 ? Math.min(1, tokHits / denomTok) : 0;

      let conceptHits = 0;
      for (const cid of q.concepts) {
        if (c.concepts.has(cid)) conceptHits++;
      }
      let conceptF1 = 0;
      if (q.concepts.size > 0 && c.concepts.size > 0 && conceptHits > 0) {
        const prec = conceptHits / q.concepts.size;
        const rec = conceptHits / c.concepts.size;
        conceptF1 = (2 * prec * rec) / (prec + rec);
      }

      score =
        0.68 * conceptF1 +
        0.22 * tokScore +
        (conceptHits >= 2 ? 0.14 : 0) +
        (tokHits >= 1 ? 0.08 : 0);
      score = Math.min(0.98, score);
    }

    if (requirePedestal && def?.layouts && !def?.layouts?.["16:9"]?.anchors?.pedestal_top) {
      score *= 0.32;
    }
    if (def?.is_generated) {
      score *= 0.42;
    }
    if (preferredStyle && def?.style && def.style !== preferredStyle) {
      score *= 0.55;
    }
    scored.push({ id: candId, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return {
    bestId: scored[0]?.id || null,
    score: scored[0]?.score || 0,
    candidates: scored.filter((s) => s.score > 0.15).slice(0, 5).map((s) => s.id),
  };
}

/**
 * Normalizes free-form LLM `archetype` values (including voice names like `female_regal`, `male_deep`, `mirror_spirit`)
 * into canonical, gender- & silhouette-safe Kitbash recipes.
 */
export function normalizeKitbashActorRecipe(castEntry, style, index = 0) {
  const existing = castEntry.kitbash && typeof castEntry.kitbash === "object" ? { ...castEntry.kitbash } : {};
  const rawArch = String(existing.archetype || "").toLowerCase();
  const hint = `${castEntry.id || ""} ${castEntry.name || ""} ${castEntry.prefab || ""} ${rawArch} ${castEntry.voice || ""}`.toLowerCase();
  const mgPalettes = ["cyan_neon_mg", "solar_coral_mg"];
  const sbPalettes = ["cobalt_ivory", "crimson_gold", "forest_ochre", "amber_fox", "teal_silver", "violet_obsidian", "navy_brass", "burgundy_slate"];

  const palette = (existing.palette && KITBASH_PALETTES[existing.palette])
    ? existing.palette
    : style === "kurzgesagt"
      ? mgPalettes[index % mgPalettes.length]
      : (/obsidian|witch|hag|dark|shadow|evil|恶毒|巫|魔|暗/.test(hint) ? "violet_obsidian"
        : /queen|monarch|royal|crimson|王后|国王|红/.test(hint) ? "crimson_gold"
        : /hunt|forest|wood|ranger|猎|林|游侠/.test(hint) ? "forest_ochre"
        : /dwarf|miner|smith|矮人|矿工|铁匠/.test(hint) ? ["terracotta_sand", "emerald_copper", "amber_fox", "navy_brass", "ochre_moss", "plum_amber", "sage_linen"][index % 7]
        : /fox|child|warm|sun|狐|童|暖/.test(hint) ? "amber_fox"
        : /ice|snow|silver|moon|mirror|雪|银|冰|镜/.test(hint) ? "teal_silver"
        : sbPalettes[index % sbPalettes.length]);

  if (style === "kurzgesagt") {
    return { ...existing, palette, archetype: "orb" };
  }
  if (/mirror_spirit|magic_mirror|oracle|mirror|魔镜|镜灵|神谕/.test(hint)) {
    return { ...existing, palette, archetype: "magic_mirror", creature: "magic_mirror", locomotion: "none" };
  }
  if (/pedestal_statue|statue|pillar|monument|雕像|石柱/.test(hint)) {
    return { ...existing, palette, archetype: "pedestal_statue", locomotion: "none", physique: "standard", outfit: "coat", headgear: "crown" };
  }
  const explicitHuman =
    existing.creature === "humanoid" ||
    /\b(princess|queen|king|prince|scholar|elder|knight|hunter|huntsman|maiden|dwarf|doctor|student|lawyer|sage|merchant)\b|公主|王后|女王|国王|王子|学者|书生|长老|老者|老妇|骑士|猎人|少女|矮人/.test(hint);
  if (!explicitHuman && (existing.creature === "avian" || /\b(bird|owl|raven|crow|eagle|swallow|phoenix|avian)\b|小鸟|飞鸟|猫头鹰|乌鸦|老鹰|燕子|凤凰|仙鹤/.test(hint))) {
    return { ...existing, palette, archetype: "avian", creature: "avian" };
  }
  if (!explicitHuman && (existing.creature === "quadruped" || /\b(fox|cat|rabbit|deer|wolf|dog|hound|horse|bear|quadruped)\b|狐狸|野狼|恶狼|猎犬|小狗|猫咪|小猫|梅花鹿|小鹿|兔子|白兔|骏马|白马|战马|小马|狗熊/.test(hint))) {
    return { ...existing, palette, archetype: "quadruped", creature: "quadruped" };
  }
  if (/hanfu|ancient|guofeng|scholar_east|wuxia|immortal|eastern_|汉服|古风|书生|侠客|公子|仙|道长|将军/.test(hint)) {
    return { ...existing, palette, archetype: "eastern_scholar", outfit: existing.outfit || "hanfu", headgear: existing.headgear || "hairpin_bun" };
  }
  if (/modern_pro|office|ceo|manager|lawyer|doctor|colleague|职场|总监|经理|白领|律师|医生|同事|西装/.test(hint)) {
    return { ...existing, palette, archetype: "modern_pro", outfit: existing.outfit || "suit", headgear: "none" };
  }
  if (/modern_casual|student|coder|developer|gamer|程序员|学生|设计师|耳机|卫衣/.test(hint)) {
    return { ...existing, palette, archetype: "modern_casual", outfit: existing.outfit || "hoodie" };
  }
  if (/crone|hag|witch|apothecary|peddler|female_crone|female_elder|老妇|老婆婆|巫|药婆|货郎/.test(hint)) {
    const isShadowyDisguise = /crone|hag|witch|peddler|老妇|老婆婆|巫|货郎/.test(hint);
    return {
      ...existing,
      palette: existing.palette || (isShadowyDisguise ? "burgundy_slate" : palette),
      archetype: "elder",
      physique: "stooped_elder",
      hair: existing.hair || "scholar_bun",
      facial: "none",
      headgear: existing.headgear || "hood",
      outfit: existing.outfit || (isShadowyDisguise ? "robe" : "gown"),
      cloak: true,
    };
  }
  if (/queen|empress|female_regal|王后|女王|太后|王妃/.test(hint)) {
    return {
      ...existing,
      palette,
      archetype: "monarch",
      physique: "slender",
      hair: existing.hair || "long_flowing",
      facial: "none",
      headgear: existing.headgear || "crown",
      outfit: existing.outfit || "gown",
    };
  }
  if (/king|emperor|国王|皇帝|君主/.test(hint)) {
    return {
      ...existing,
      palette,
      archetype: "monarch",
      physique: "broad",
      hair: existing.hair || "short_swept",
      facial: existing.facial || "beard",
      headgear: existing.headgear || "crown",
      outfit: existing.outfit || "coat",
    };
  }
  if (/dwarf|miner|smith|artisan|矮人|矿工|铁匠|工匠/.test(hint)) {
    const dwarfFacials = ["glasses_beard", "braided_beard", "beard", "short_beard", "beard", "braided_beard", "glasses"];
    const dwarfCaps = ["brimmed_hat", "pointed_cap", "pointed_cap", "pointed_cap", "hood", "pointed_cap", "feather_cap"];
    const dwarfOutfits = ["coat", "tunic", "coat", "tunic", "coat", "tunic", "tunic"];
    return {
      ...existing,
      palette,
      archetype: "artisan",
      physique: "dwarf_stocky",
      hair: existing.hair || "short_swept",
      facial: existing.facial || dwarfFacials[index % dwarfFacials.length],
      headgear: existing.headgear || dwarfCaps[index % dwarfCaps.length],
      outfit: existing.outfit || dwarfOutfits[index % dwarfOutfits.length],
    };
  }
  if (/knight|guard|soldier|captain|warrior|hunter|huntsman|ranger|guardian|骑士|卫兵|船长|战士|猎人|游侠/.test(hint)) {
    return {
      ...existing,
      palette,
      archetype: "guardian",
      physique: "broad",
      hair: existing.hair || "short_swept",
      facial: existing.facial || "none",
      headgear: existing.headgear || "feather_cap",
      outfit: existing.outfit || "tunic",
    };
  }
  if (/princess|maiden|heroine|lady|girl|female_gentle|female|公主|少女|姑娘|小姐/.test(hint)) {
    return {
      ...existing,
      palette,
      archetype: "maiden",
      physique: "slender",
      hair: existing.hair || "long_flowing",
      facial: "none",
      headgear: existing.headgear || "ribbon",
      outfit: existing.outfit || "gown",
    };
  }
  if (/child|kid|waif|boy|orphan|child_gentle|孩|童|孤儿/.test(hint)) {
    return {
      ...existing,
      palette,
      archetype: "child",
      physique: "petite_child",
      facial: "none",
      headgear: existing.headgear || "none",
      outfit: existing.outfit || "tunic",
    };
  }
  if (/prince|cavalier|hero|youth|traveler|male_bright|male_deep|solar_warm|王子|少年|青年|旅人|勇者/.test(hint)) {
    return {
      ...existing,
      palette,
      archetype: "noble_youth",
      physique: "standard",
      hair: existing.hair || "short_swept",
      facial: "none",
      headgear: existing.headgear || (/prince|王子/.test(hint) ? "crown" : "none"),
      outfit: existing.outfit || "coat",
    };
  }
  return {
    ...existing,
    palette,
    archetype: "noble_youth",
    physique: existing.physique || "standard",
    hair: existing.hair || "short_swept",
    facial: existing.facial || "none",
    headgear: existing.headgear || "none",
    outfit: existing.outfit || "coat",
  };
}

function inferKitbashStageRecipe(locEntry, sceneTextHint, { needsPedestal = false, requiresIndoor = false } = {}, index = 0) {
  const idHint = `${locEntry.id || ""} ${locEntry.prefab || ""}`.toLowerCase();
  const textHint = String(sceneTextHint || "").toLowerCase();
  const fullHint = `${idHint} ${textHint}`;
  let biome = requiresIndoor || needsPedestal ? "castle_hall" : "forest_woods";
  let layout = requiresIndoor || needsPedestal ? "grand_hall" : undefined;

  // Match primarily on explicit location ID/prefab tokens and multi-char environmental phrases (never single-char '雪'/'水' inside character names!)
  if (/subway|metro|train|地铁|车厢|列车/.test(fullHint)) {
    biome = "modern_city";
    layout = "subway_cabin";
  } else if (/office|company|desk|meeting|skyscraper|办公室|写字楼|工位|会议室|公司/.test(fullHint)) {
    biome = "modern_city";
    layout = "modern_office";
  } else if (/cafe|coffee|bistro|urban_street|咖啡|街角|奶茶|餐厅/.test(fullHint)) {
    biome = "modern_cafe";
    layout = "cafe_street";
  } else if (/bamboo|wuxia|ink|竹林|竹海|水墨|幽谷/.test(fullHint)) {
    biome = "eastern_bamboo";
    layout = "bamboo_mist";
  } else if (/pavilion|courtyard|pagoda|palace_east|亭|阁|楼台|庭院|江南|灯会/.test(fullHint)) {
    biome = "eastern_pavilion";
    layout = "pavilion_courtyard";
  } else if (/poison|venom|alchemy|alchemist|cauldron|dungeon|cellar|vault|crypt|毒药|炼金|地牢|密室|地窖/.test(idHint) || (/炼金|毒药|地牢|密室/.test(textHint) && requiresIndoor)) {
    biome = "poison_vault";
    layout = "alchemy_vault";
  } else if (/window|atelier|ebony|frost_chamber|乌木窗|窗框/.test(idHint) || ((/snow|winter|frost/.test(idHint) || /乌木窗/.test(textHint)) && /chamber|room|castle|palace|hall|窗/.test(fullHint) && !/street|alley|village/.test(idHint))) {
    biome = "winter_chamber";
    layout = "ebony_window_chamber";
  } else if (!requiresIndoor && (/street|alley|village|长街|街道|小镇/.test(idHint) || /鹅毛大雪.{0,12}街|风雪长街/.test(textHint))) {
    biome = "snow_village";
    layout = "village_alley";
  } else if (/sunlit|dawn|sunrise|wedding|coronation|朝阳|黎明|婚礼|加冕/.test(idHint) && /palace|hall|castle|throne|court|殿|宫|堡/.test(idHint)) {
    biome = "sunlit_palace";
    layout = "grand_hall";
  } else if (/castle|palace|hall|throne|chamber|sanctum|court|mirror|oracle|宫|殿|堡|王座|魔镜/.test(idHint)) {
    biome = "castle_hall";
    layout = "grand_hall";
  } else if (/cottage|cabin|room|interior|hearth|木屋|小屋|室内|壁炉/.test(idHint) && !/doorstep|porch|clearing|woods|门前|门口|空地/.test(idHint)) {
    biome = "cozy_interior";
    layout = "study_workshop";
  } else if (!requiresIndoor && /glade|sanctuary|fern|altar|coffin|bier|barrow|moonlit|moonlight|水晶棺|祭坛|林间/.test(idHint)) {
    biome = "forest_woods";
    layout = "glade_sanctuary";
  } else if (!requiresIndoor && /hill|summit|dawn|sunrise|citadel|terrace|mountain|山巅|黎明|破晓|朝阳|王城/.test(idHint)) {
    biome = "mountain_summit";
    layout = "summit_observatory";
  } else if (!requiresIndoor && (/ocean|sea|island|coast|harbor|dock|ship|大海|海洋|海面|港口|甲板/.test(idHint) || /大海|海面|港口|甲板|航行/.test(textHint))) {
    biome = "ocean_horizon";
    layout = "ship_harbor";
  } else if (!requiresIndoor && /space|cosmic|galaxy|planet|宇宙|星空|太空/.test(idHint)) {
    biome = "cosmic_space";
    layout = "summit_observatory";
  } else if (!requiresIndoor && /porch|doorstep|clearing|门前|门口|空地/.test(idHint)) {
    biome = "forest_woods";
    layout = "cottage_clearing";
  } else if (!requiresIndoor && /forest|woods|bramble|thorn|ravine|pine|森林|密林|荆棘/.test(idHint)) {
    biome = "forest_woods";
    layout = "woodland_stream";
  } else if (requiresIndoor || needsPedestal) {
    biome = "castle_hall";
    layout = "grand_hall";
  } else if (index % 4 === 1) {
    biome = "cozy_interior";
    layout = "study_workshop";
  }

  // HARD SPATIAL CONTRACT: An indoor wall/mirror fixture (`needsPedestal && requiresIndoor`) can NEVER be placed outdoors!
  const outdoorLayouts = new Set(["woodland_stream", "cottage_clearing", "glade_sanctuary", "bridge_ravine", "ship_harbor", "village_alley", "summit_observatory", "bamboo_mist"]);
  if ((requiresIndoor || needsPedestal) && outdoorLayouts.has(layout)) {
    biome = /poison|venom|alchemy|毒/.test(fullHint) ? "poison_vault" : "castle_hall";
    layout = biome === "poison_vault" ? "alchemy_vault" : "grand_hall";
  }

  // Zero-default particles: ONLY enable weather particles when natural snowfall or storm rain is explicitly present!
  let weather = "none";
  if (layout !== "grand_hall" && layout !== "alchemy_vault" && layout !== "study_workshop") {
    if (/snow|frost|blizzard|鹅毛大雪|大雪.{0,6}飘|暴风雪|风雪交加/.test(`${idHint} ${textHint.slice(0, 80)}`)) {
      weather = "snow";
    } else if (/rain|storm|downpour|暴雨|大雨倾盆/.test(`${idHint} ${textHint.slice(0, 80)}`)) {
      weather = "rain";
    }
  } else if (layout === "ebony_window_chamber" && /snow|frost|大雪|雪/.test(`${idHint} ${textHint.slice(0, 80)}`)) {
    weather = "snow";
  }

  return {
    biome,
    ...(layout ? { layout } : {}),
    weather,
    ...(needsPedestal ? { hasPedestal: true } : {}),
  };
}

function normalizeVoice(rawVoice, hintText, style) {
  if (rawVoice && VOICE_ARCHETYPES[rawVoice]) return rawVoice;
  const key = String(rawVoice || "").trim().toLowerCase();
  if (key && VOICE_SYNONYMS[key]) return VOICE_SYNONYMS[key];
  const h = String(hintText || "").toLowerCase();
  if (style === "kurzgesagt") return "male_bright";
  if (/孩|童|小|child|kid/.test(h)) return "child_gentle";
  if (/老妇|巫|婆婆|crone|hag|witch/.test(h)) return "female_crone";
  if (/奶奶|外婆|grandma/.test(h)) return "female_elder";
  if (/王后|女王|queen|empress/.test(h)) return "female_regal";
  if (/公主|少女|姑娘|女|princess|maiden|girl|female/.test(h)) return "female_gentle";
  if (/魔镜|老者|国王|猎人|长老|king|elder|spirit|hunter|deep/.test(h)) return "male_deep";
  if (/矮人|少年|伙伴|dwarf|teen/.test(h)) return "male_bright";
  return "solar_warm";
}

function normalizeAnchor(rawAnchor, healNotes, ctxPath) {
  if (!rawAnchor) return rawAnchor;
  const key = String(rawAnchor).trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (ANCHOR_SYNONYMS[key]) {
    if (ANCHOR_SYNONYMS[key] !== rawAnchor) {
      healNotes.push(`${ctxPath}: anchor '${rawAnchor}' -> '${ANCHOR_SYNONYMS[key]}'`);
    }
    return ANCHOR_SYNONYMS[key];
  }
  return key;
}

function normalizePose(rawPose, healNotes, ctxPath) {
  if (!rawPose) return "idle";
  const key = String(rawPose).trim().toLowerCase().replace(/[\s-]+/g, "_");
  const mapped = POSE_SYNONYMS[key] || "idle";
  if (mapped !== rawPose) {
    healNotes.push(`${ctxPath}: pose '${rawPose}' -> '${mapped}'`);
  }
  return mapped;
}

function normalizeMood(rawMood) {
  if (!rawMood) return "gentle";
  const key = String(rawMood).trim().toLowerCase().replace(/[\s-]+/g, "_");
  return MOOD_SYNONYMS[key] || "gentle";
}

/**
 * Stage 1 Normalizer (runs BEFORE `materializeMissingStoryKitbash`):
 *  - Repairs field aliases & structure
 *  - Maps Tier-1 enum synonyms & Tier-2 close prefab matches
 *  - Injects Tier-3 `kitbash` recipes for any unknown cast/stage prefabs (unless `strict: true`)
 */
export function normalizeAndHealStoryGraph(rawStory, { prefabRegistry, strict = false, flags = {} } = {}) {
  if (!rawStory || typeof rawStory !== "object") {
    throw new VfDiagnosticError({
      code: "EMPTY_STORY_OBJECT",
      field: "root",
      message: "Story input did not produce a valid object.",
    });
  }

  const healNotes = [];
  const rawStyle = String(flags.style || rawStory.style || rawStory.visual_style || "storybook").trim().toLowerCase();
  const style = STYLE_SYNONYMS[rawStyle] || "storybook";

  const title = String(flags.title || rawStory.title || rawStory.name || rawStory.id || "未命名动画短片").trim();
  const id = slugifyId(flags.id || rawStory.id || rawStory.slug || rawStory.project || title, "story");
  const narratorVoice = normalizeVoice(
    rawStory.narrator_voice || rawStory.narratorVoice,
    "narrator",
    style
  );

  // 1. Normalize Cast Array
  const rawCast = Array.isArray(rawStory.cast)
    ? rawStory.cast
    : Array.isArray(rawStory.characters)
      ? rawStory.characters
      : Array.isArray(rawStory.actors)
        ? rawStory.actors
        : Array.isArray(rawStory.roles)
          ? rawStory.roles
          : [];

  const castById = new Map();
  const castIdByName = new Map();

  rawCast.forEach((rc, idx) => {
    const obj = typeof rc === "string" ? { id: rc, name: rc, prefab: rc } : { ...rc };
    const cid = String(obj.id || slugifyId(obj.name || `actor_${idx + 1}`, "actor")).trim();
    const cname = String(obj.name || obj.label || obj.displayName || cid).trim();
    let prefab = String(obj.prefab || obj.character || obj.actor_prefab || obj.asset || obj.avatar || cid).trim();

    const voice = normalizeVoice(obj.voice || obj.voice_id || obj.voiceArchetype, `${cid} ${cname} ${prefab}`, style);
    const entry = {
      id: cid,
      name: cname,
      prefab,
      voice,
    };
    if (typeof obj.scale === "number") entry.scale = obj.scale;

    const disguisePrefab = obj.forms?.disguise || obj.disguise_prefab || obj.disguisePrefab || null;
    if (obj.forms && typeof obj.forms === "object") {
      entry.forms = { ...obj.forms };
    } else if (disguisePrefab) {
      entry.forms = { default: prefab, disguise: String(disguisePrefab).trim() };
    }
    const disguiseVoice = obj.disguise_voice || obj.disguiseVoice || null;
    if (disguiseVoice) {
      entry.disguise_voice = normalizeVoice(disguiseVoice, "crone disguise", style);
    }
    if (obj.kitbash && typeof obj.kitbash === "object") {
      const kb = { ...obj.kitbash };
      if (kb.palette && !KITBASH_PALETTES[kb.palette]) delete kb.palette;
      entry.kitbash = kb;
    }
    if (obj.variant_recipes && typeof obj.variant_recipes === "object") {
      entry.variant_recipes = { ...obj.variant_recipes };
    }
    if (obj.asset_hash) entry.asset_hash = obj.asset_hash;
    if (obj.asset_version) entry.asset_version = obj.asset_version;
    if (obj.active_default_variant) entry.active_default_variant = obj.active_default_variant;

    castById.set(cid, entry);
    castIdByName.set(cname, cid);
    castIdByName.set(cname.toLowerCase(), cid);
  });

  // 2. Normalize Locations Map
  const rawLocs = Array.isArray(rawStory.locations)
    ? rawStory.locations
    : Array.isArray(rawStory.stages)
      ? rawStory.stages
      : Array.isArray(rawStory.environments)
        ? rawStory.environments
        : Array.isArray(rawStory.backgrounds)
          ? rawStory.backgrounds
          : [];

  const locationsById = new Map();
  for (const rl of rawLocs) {
    const obj = typeof rl === "string" ? { id: rl, prefab: rl } : { ...rl };
    const lid = String(obj.id || obj.name || obj.prefab || "stage_1").trim();
    const lprefab = String(obj.prefab || obj.stage || obj.asset || lid).trim();
    const locEntry = { id: lid, prefab: lprefab };
    if (obj.kitbash && typeof obj.kitbash === "object") {
      locEntry.kitbash = { ...obj.kitbash };
    }
    if (obj.asset_hash) locEntry.asset_hash = obj.asset_hash;
    if (obj.asset_version) locEntry.asset_version = obj.asset_version;
    locationsById.set(lid, locEntry);
  }

  // 3. Normalize Scenes & Beats (including Stage-Presence Inheritance if an LLM omitted `actors` on follow-up dialogue lines!)
  let rawScenes = Array.isArray(rawStory.scenes)
    ? rawStory.scenes
    : Array.isArray(rawStory.acts)
      ? rawStory.acts
      : Array.isArray(rawStory.chapters)
        ? rawStory.chapters
        : null;

  if (!rawScenes && Array.isArray(rawStory.beats)) {
    const fallbackLoc = locationsById.keys().next().value || "main_stage";
    rawScenes = [{ id: "sc1", location: fallbackLoc, beats: rawStory.beats }];
  }
  if (!Array.isArray(rawScenes) || rawScenes.length === 0) {
    throw new VfDiagnosticError({
      code: "MISSING_SCENES",
      field: "scenes",
      message: "Story contains 0 scenes or beats.",
      fix: "Add at least one `# sc1 [stage_id]` scene with spoken dialogue or narration lines.",
    });
  }

  const sceneTextHintsByLoc = new Map();
  const locNeedsPedestal = new Set();
  const scenes = [];
  let globalBeatIdx = 0;

  rawScenes.forEach((rsc, sIdx) => {
    const scId = String(rsc.id || `sc${sIdx + 1}`).trim();
    const locRef = String(rsc.location || rsc.stage || rsc.bg || rsc.background || rsc.place || `stage_${sIdx + 1}`).trim();
    if (!locationsById.has(locRef)) {
      locationsById.set(locRef, { id: locRef, prefab: locRef });
    }

    const rawTransition = rsc.transition ? String(rsc.transition).trim().toLowerCase() : null;
    const transition = rawTransition ? (TRANSITION_SYNONYMS[rawTransition] || "fade") : undefined;

    const rawBeats = Array.isArray(rsc.beats)
      ? rsc.beats
      : Array.isArray(rsc.lines)
        ? rsc.lines
        : Array.isArray(rsc.dialogues)
          ? rsc.dialogues
          : Array.isArray(rsc.shots)
            ? rsc.shots
            : [];

    const inheritedActors = new Map(); // actorId -> { id, anchor, mood, form }
    const normBeats = [];

    rawBeats.forEach((rb) => {
      if (typeof rb === "string") {
        rb = { speaker: "narrator", text: rb };
      }
      const text = String(rb.text ?? rb.line ?? rb.content ?? rb.dialogue ?? rb.narration ?? rb.say ?? "").trim();
      if (!text) return;
      globalBeatIdx++;
      const beatId = String(rb.id || `b${String(globalBeatIdx).padStart(2, "0")}`).trim();

      let rawSpk = String(rb.speaker ?? rb.role ?? rb.who ?? rb.character ?? "narrator").trim();
      const isSilentBeat = Boolean(rb.silent || /^(silent|默片|无声)$/i.test(rawSpk));
      let speaker = "narrator";
      if (!isSilentBeat && !/^(narrator|旁白|叙述|画外音|narration|voiceover|vo|)$/i.test(rawSpk)) {
        if (castById.has(rawSpk)) {
          speaker = rawSpk;
        } else if (castIdByName.has(rawSpk) || castIdByName.has(rawSpk.toLowerCase())) {
          speaker = castIdByName.get(rawSpk) || castIdByName.get(rawSpk.toLowerCase());
        } else {
          // Auto-register undeclared speaker so partial LLM outputs still compile!
          const newId = slugifyId(rawSpk, `cast_${castById.size + 1}`);
          if (!castById.has(newId)) {
            castById.set(newId, {
              id: newId,
              name: rawSpk,
              prefab: newId,
              voice: normalizeVoice(null, rawSpk, style),
            });
            castIdByName.set(rawSpk, newId);
            healNotes.push(`beat '${beatId}': auto-registered undeclared speaker '${rawSpk}' as cast '${newId}'`);
          }
          speaker = newId;
        }
      }

      const prevHint = sceneTextHintsByLoc.get(locRef) || "";
      sceneTextHintsByLoc.set(locRef, `${prevHint} ${text}`);

      let kind = String(rb.kind || (rb.chart ? "chart" : rb.prop ? "insert" : speaker === "narrator" ? "narration" : "dialogue"))
        .trim()
        .toLowerCase();
      if (!["narration", "dialogue", "enter", "insert", "chart", "finale", "action"].includes(kind)) {
        kind = speaker === "narrator" ? "narration" : "dialogue";
      }

      const mood = normalizeMood(rb.mood || rsc.mood);
      const intensity = typeof rb.intensity === "number"
        ? Math.max(0.1, Math.min(1.0, rb.intensity))
        : typeof rb.tension === "number"
          ? Math.max(0.1, Math.min(1.0, rb.tension))
          : undefined;

      let rawActors = Array.isArray(rb.actors) ? rb.actors : null;
      const normActors = [];
      let detectedMover = rb.mover || null;

      if (rawActors && rawActors.length > 0) {
        rawActors.forEach((ra, aIdx) => {
          const aObj = typeof ra === "string" ? { id: ra } : { ...ra };
          let aid = String(aObj.id || aObj.actor || aObj.character || "").trim();
          if (!aid) return;
          if (!castById.has(aid)) {
            if (castIdByName.has(aid) || castIdByName.has(aid.toLowerCase())) {
              aid = castIdByName.get(aid) || castIdByName.get(aid.toLowerCase());
            } else {
              const newId = slugifyId(aid, `cast_${castById.size + 1}`);
              if (!castById.has(newId)) {
                castById.set(newId, {
                  id: newId,
                  name: aid,
                  prefab: newId,
                  voice: normalizeVoice(null, aid, style),
                });
                castIdByName.set(aid, newId);
                healNotes.push(`beat '${beatId}': auto-registered undeclared actor '${aid}' as cast '${newId}'`);
              }
              aid = newId;
            }
          }

          const from = normalizeAnchor(aObj.from || aObj.startAnchor || aObj.enterFrom, healNotes, `${beatId}.${aid}`);
          const moveTo = normalizeAnchor(aObj.move_to || aObj.moveTo || aObj.to || aObj.target, healNotes, `${beatId}.${aid}`);
          const anchor = normalizeAnchor(aObj.anchor || aObj.slot || aObj.position, healNotes, `${beatId}.${aid}`);
          if (anchor === "pedestal_top" || moveTo === "pedestal_top") {
            locNeedsPedestal.add(locRef);
          }

          const entry = {
            id: aid,
            pose: normalizePose(aObj.pose || (aid === speaker && !moveTo ? "gesture" : "idle"), healNotes, `${beatId}.${aid}`),
            mood: normalizeMood(aObj.mood || mood),
          };
          if (from) entry.from = from;
          if (moveTo) {
            entry.move_to = moveTo;
            detectedMover = detectedMover || aid;
          } else if (anchor) {
            entry.anchor = anchor;
          } else if (inheritedActors.get(aid)?.anchor) {
            entry.anchor = inheritedActors.get(aid).anchor;
          } else if (rawActors.length === 1) {
            entry.anchor = "center";
          } else if (aIdx === 0) {
            entry.anchor = "slot_left";
          } else if (aIdx === 1) {
            entry.anchor = "slot_right";
          }

          if (aObj.form || aObj.variant || aObj.costume) entry.form = aObj.form || aObj.variant || aObj.costume;
          if (aObj.revive) entry.revive = true;
          if (aObj.mounted_on || aObj.mountedOn || aObj.in) {
            entry.mounted_on = aObj.mounted_on || aObj.mountedOn || aObj.in;
          }
          if (aObj.vitality) entry.vitality = aObj.vitality;
          if (aObj.posture) entry.posture = aObj.posture;
          if (aObj.held_item || aObj.hold || aObj.item) {
            entry.held_item = aObj.held_item || aObj.hold || aObj.item;
          }

          normActors.push(entry);
          inheritedActors.set(aid, {
            id: aid,
            anchor: entry.move_to || entry.anchor,
            mood: entry.mood,
            form: entry.form,
          });
        });
      } else if (kind !== "insert" && kind !== "chart") {
        // LLM omitted `actors: [...]` on this beat -> inherit active stage actors (and ensure speaker is present!)
        if (speaker !== "narrator" && !inheritedActors.has(speaker)) {
          const slots = ["slot_left", "slot_right", "center"];
          inheritedActors.set(speaker, {
            id: speaker,
            anchor: slots[inheritedActors.size % slots.length],
            mood,
          });
        }
        for (const [aid, st] of inheritedActors.entries()) {
          normActors.push({
            id: aid,
            ...(st.anchor ? { anchor: st.anchor } : {}),
            pose: aid === speaker ? "gesture" : "idle",
            mood: aid === speaker ? mood : (st.mood || mood),
            ...(st.form ? { form: st.form } : {}),
          });
        }
      }

      if (detectedMover && kind === "narration") {
        kind = "enter";
      }

      const outBeat = {
        id: beatId,
        kind,
        speaker,
        ...(normActors.length > 0 ? { actors: normActors } : {}),
        mood,
        ...(typeof intensity === "number" ? { intensity } : {}),
        text,
      };
      if (isSilentBeat) outBeat.silent = true;
      if (typeof rb.duration === "number" && rb.duration > 0) outBeat.duration = rb.duration;
      if (rb.pacing) outBeat.pacing = rb.pacing;
      if (detectedMover && kind === "enter") outBeat.mover = detectedMover;
      if (rb.prop) outBeat.prop = String(rb.prop).trim();
      if (rb.chart) outBeat.chart = rb.chart;
      if (rb.vfx) outBeat.vfx = String(rb.vfx).trim();
      if (rb.setpieces) outBeat.setpieces = rb.setpieces;
      const rawMicroShots = Array.isArray(rb.shots) ? rb.shots : (Array.isArray(rb.micro_shots) ? rb.micro_shots : null);
      if (rawMicroShots && rawMicroShots.length > 0) {
        outBeat.shots = rawMicroShots.map((ms) => {
          const normSubj = ms.subject ? (castIdByName.get(ms.subject) || castIdByName.get(String(ms.subject).toLowerCase()) || ms.subject) : undefined;
          const normSec = ms.secondary_subject ? (castIdByName.get(ms.secondary_subject) || castIdByName.get(String(ms.secondary_subject).toLowerCase()) || ms.secondary_subject) : undefined;
          return {
            ...ms,
            ...(normSubj ? { subject: normSubj } : {}),
            ...(normSec ? { secondary_subject: normSec } : {}),
          };
        });
      }
      const rawVision = rb.pip_vision || rb.pipVision || rb.vision;
      if (rawVision) {
        outBeat.pip_vision = typeof rawVision === "string"
          ? { actor_id: castIdByName.get(rawVision) || rawVision }
          : { ...rawVision, actor_id: castIdByName.get(rawVision.actor_id) || rawVision.actor_id };
      }

      normBeats.push(outBeat);
    });

    if (normBeats.length > 0) {
      const scOut = {
        id: scId,
        location: locRef,
        ...(rsc.canonical_location ? { canonical_location: rsc.canonical_location } : {}),
        ...(rsc.time_of_day ? { time_of_day: rsc.time_of_day } : {}),
        ...(rsc.flashback ? { flashback: true } : {}),
        ...(transition ? { transition } : {}),
        ...(Array.isArray(rsc.setpieces) ? { setpieces: rsc.setpieces } : {}),
        beats: normBeats,
      };
      scenes.push(scOut);
    }
  });

  // 4. Tier-2 Dynamic Registry Match (Curated-First, Collision-Free) & Tier-3 Normalized Kitbash Synthesis
  if (prefabRegistry) {
    const allowCurated = process.env.VF_NO_CURATED !== "1";
    const isCurated = (map, key) => allowCurated && map.has(key) && !map.get(key)?.is_generated;

    // Rank cast by scene/beat presence so major characters claim shared curated archetypes first (e.g. main Queen vs Prologue Queen)
    const castPresence = new Map();
    for (const sc of scenes) {
      for (const b of sc.beats || []) {
        if (b.speaker && b.speaker !== "narrator") {
          castPresence.set(b.speaker, (castPresence.get(b.speaker) || 0) + 2);
        }
        for (const a of b.actors || []) {
          const aid = typeof a === "string" ? a : a.id;
          if (aid) castPresence.set(aid, (castPresence.get(aid) || 0) + 1);
        }
      }
    }

    const claimedCuratedActors = new Set();
    for (const c of castById.values()) {
      if (isCurated(prefabRegistry.actors, c.prefab)) {
        claimedCuratedActors.add(c.prefab);
      }
    }

    const orderedCast = [...castById.values()].sort(
      (a, b) => (castPresence.get(b.id) || 0) - (castPresence.get(a.id) || 0)
    );

    let castIdx = 0;
    for (const c of orderedCast) {
      const hasExplicitRegisteredPrefab = prefabRegistry.actors.has(c.prefab);
      const hasCustomKitbashTraits = c.kitbash && Object.keys(c.kitbash).length > 0;
      if (!isCurated(prefabRegistry.actors, c.prefab) && !(hasExplicitRegisteredPrefab && hasCustomKitbashTraits)) {
        const match = allowCurated && !hasCustomKitbashTraits
          ? findClosestPrefab(`${c.prefab} ${c.name}`, prefabRegistry.actors, style, {
              curatedOnly: true,
              excludeIds: claimedCuratedActors,
            })
          : { bestId: null, score: 0, candidates: [] };
        if (match.bestId && match.score >= 0.45) {
          healNotes.push(`cast '${c.id}': mapped prefab '${c.prefab}' -> curated '${match.bestId}'`);
          if (c.forms?.default === c.prefab) c.forms.default = match.bestId;
          c.prefab = match.bestId;
          if (c.kitbash) {
            c.appearance = { ...(c.appearance || {}), ...c.kitbash };
          }
          delete c.kitbash;
          claimedCuratedActors.add(match.bestId);
        } else if (strict && !prefabRegistry.actors.has(c.prefab)) {
          throw new VfDiagnosticError({
            code: "UNKNOWN_ACTOR_PREFAB",
            field: `cast.${c.id}.prefab`,
            message: `Actor prefab '${c.prefab}' not found in registry.`,
            candidates: match.candidates,
            fix: match.bestId
              ? `Use prefab '${match.bestId}', or omit --strict to auto-kitbash '${c.prefab}'.`
              : `Run 'node framework/cli/vf-film.mjs catalog' or omit --strict to auto-kitbash.`,
          });
        } else if (!hasExplicitRegisteredPrefab) {
          c.kitbash = normalizeKitbashActorRecipe(c, style, castIdx);
          c._forceRematerialize = true;
          healNotes.push(`cast '${c.id}': synthesized kitbash recipe for '${c.prefab}' (${c.kitbash.archetype}/${c.kitbash.palette})`);
        }
      }

      // Also verify or heal alternate `forms` (e.g. `disguise`)
      if (c.forms && typeof c.forms === "object") {
        for (const [fKey, fPrefab] of Object.entries(c.forms)) {
          if (fKey === "default" && c.forms[fKey] === c.prefab) continue;
          if (!isCurated(prefabRegistry.actors, fPrefab)) {
            const fm = allowCurated
              ? findClosestPrefab(`${fPrefab} ${fKey}`, prefabRegistry.actors, style, {
                  curatedOnly: true,
                  excludeIds: claimedCuratedActors,
                })
              : { bestId: null, score: 0, candidates: [] };
            if (fm.bestId && fm.score >= 0.52) {
              healNotes.push(`cast '${c.id}'.forms.${fKey}: mapped '${fPrefab}' -> curated '${fm.bestId}'`);
              c.forms[fKey] = fm.bestId;
              claimedCuratedActors.add(fm.bestId);
            } else if (strict && !prefabRegistry.actors.has(fPrefab)) {
              throw new VfDiagnosticError({
                code: "UNKNOWN_FORM_PREFAB",
                field: `cast.${c.id}.forms.${fKey}`,
                message: `Form prefab '${fPrefab}' not found in registry.`,
                candidates: fm.candidates,
              });
            } else {
              const explicitVarRecipe = c.variant_recipes?.[fKey] || null;
              c._extraKitbashForms = c._extraKitbashForms || [];
              c._extraKitbashForms.push({
                id: fPrefab,
                ...normalizeKitbashActorRecipe(
                  { id: fPrefab, name: fKey, prefab: fPrefab, ...(explicitVarRecipe ? { kitbash: explicitVarRecipe } : {}) },
                  style,
                  castIdx + 3
                ),
                ...(explicitVarRecipe || {}),
              });
              healNotes.push(`cast '${c.id}'.forms.${fKey}: synthesized kitbash form '${fPrefab}'`);
            }
          }
        }
      }
      castIdx++;
    }

    // Derive Spatial-Entity Compatibility constraints BEFORE matching stages:
    // Any scene hosting an indoor pedestal/mirror actor (or explicit indoor chamber/vault/hall keywords)
    // MUST resolve to an indoor stage with a proper pedestal niche — NEVER an outdoor forest!
    const locNeedsPedestal = new Set();
    const locRequiresIndoor = new Set();
    const sceneTextHintsByLoc = new Map();
    for (const sc of scenes) {
      const locObj = locationsById.get(sc.location);
      const locStr = `${sc.id || ""} ${sc.location || ""} ${locObj?.prefab || ""}`.toLowerCase();
      const isExplicitExterior = /doorstep|porch|clearing|exterior|woods|forest|glade|ridge|hill|summit|trail|street|门前|门口|林|山|野|街/.test(locStr);
      if (!isExplicitExterior && /chamber|sanctum|vault|crypt|dungeon|cellar|hall|palace|castle|throne|atelier|interior|room|cottage|cabin|宫|殿|室|房|屋|牢|窖|斋|阁/.test(locStr)) {
        locRequiresIndoor.add(sc.location);
      }
      const prevHints = sceneTextHintsByLoc.get(sc.location) || "";
      const beatTexts = (sc.beats || []).map((b) => b.text || "").join(" ");
      sceneTextHintsByLoc.set(sc.location, `${prevHints} ${sc.id || ""} ${beatTexts}`.trim());
      for (const b of sc.beats || []) {
        for (const a of b.actors || []) {
          const aid = typeof a === "string" ? a : a.id;
          const cEntry = castById.get(aid);
          if (!cEntry) continue;
          const aDef = prefabRegistry.actors.get(cEntry.prefab);
          const kbArch = cEntry.kitbash?.archetype || "";
          const actorHint = `${cEntry.id} ${cEntry.name || ""} ${cEntry.prefab || ""} ${kbArch}`.toLowerCase();
          const isPedestalEntity =
            aDef?.traits?.mount_anchor === "pedestal" ||
            cEntry.kitbash?.locomotion === "none" ||
            kbArch === "magic_mirror" ||
            kbArch === "pedestal_statue" ||
            /mirror|oracle|魔镜|镜灵/.test(actorHint);
          const isIndoorMirrorFixture =
            kbArch === "magic_mirror" ||
            /mirror|oracle|魔镜|镜灵/.test(actorHint);
          if (isPedestalEntity) {
            locNeedsPedestal.add(sc.location);
          }
          if (isIndoorMirrorFixture) {
            locRequiresIndoor.add(sc.location);
          }
        }
      }
    }

    const claimedCuratedStages = new Set();
    for (const loc of locationsById.values()) {
      if (isCurated(prefabRegistry.stages, loc.prefab)) {
        claimedCuratedStages.add(loc.prefab);
      }
    }

    let locIdx = 0;
    for (const loc of locationsById.values()) {
      const reqPedestal = locNeedsPedestal.has(loc.id);
      const reqIndoor = locRequiresIndoor.has(loc.id);
      if (!isCurated(prefabRegistry.stages, loc.prefab)) {
        const match = allowCurated
          ? findClosestPrefab(`${loc.prefab} ${loc.id}`, prefabRegistry.stages, style, {
              curatedOnly: true,
              excludeIds: claimedCuratedStages,
              requireIndoor: reqIndoor,
              requirePedestal: reqPedestal,
            })
          : { bestId: null, score: 0, candidates: [] };
        if (match.bestId && match.score >= 0.44) {
          healNotes.push(`location '${loc.id}': mapped stage '${loc.prefab}' -> curated '${match.bestId}'`);
          loc.stage_traits = { ...(loc.stage_traits || {}), ...(loc.kitbash || {}), orig_prefab: loc.prefab };
          loc.prefab = match.bestId;
          delete loc.kitbash;
          claimedCuratedStages.add(match.bestId);
        } else if (strict && !prefabRegistry.stages.has(loc.prefab)) {
          throw new VfDiagnosticError({
            code: "UNKNOWN_STAGE_PREFAB",
            field: `locations.${loc.id}.prefab`,
            message: `Stage prefab '${loc.prefab}' not found in registry.`,
            candidates: match.candidates,
            fix: match.bestId
              ? `Use stage '${match.bestId}', or omit --strict to auto-kitbash '${loc.prefab}'.`
              : `Run 'node framework/cli/vf-film.mjs catalog' or omit --strict to auto-kitbash.`,
          });
        } else {
          loc.kitbash = {
            ...inferKitbashStageRecipe(
              loc,
              sceneTextHintsByLoc.get(loc.id) || "",
              { needsPedestal: reqPedestal, requiresIndoor: reqIndoor },
              locIdx
            ),
            ...(loc.kitbash || {}),
          };
          if (reqPedestal) loc.kitbash.hasPedestal = true;
          loc._forceRematerialize = true;
          healNotes.push(`location '${loc.id}': synthesized kitbash stage '${loc.prefab}' (biome=${loc.kitbash.biome}, layout=${loc.kitbash.layout || "auto"})`);
        }
      }
      locIdx++;
    }

    // Also run Tier-2 curated match on Props & Setpieces BEFORE Kitbash materialization, and heal seasonal VFX mismatches
    for (const sc of scenes) {
      const resolvedLoc = locationsById.get(sc.location);
      const stageDef = resolvedLoc ? prefabRegistry.stages.get(resolvedLoc.prefab) : null;
      const isWinterSnowStage =
        stageDef?.weather === "snow" ||
        resolvedLoc?.kitbash?.weather === "snow" ||
        /winter|snow|隆冬|鹅毛大雪|风雪/.test(`${sc.location} ${resolvedLoc?.prefab || ""}`);

      for (const sp of sc.setpieces || []) {
        const spObj = typeof sp === "string" ? { id: sp, prefab: sp } : sp;
        if (spObj.prefab && !isCurated(prefabRegistry.setpieces, spObj.prefab)) {
          const m = allowCurated
            ? findClosestPrefab(spObj.prefab, prefabRegistry.setpieces, style, { curatedOnly: true })
            : { bestId: null, score: 0, candidates: [] };
          if (m.bestId && m.score >= 0.50) {
            healNotes.push(`scene '${sc.id}': mapped setpiece '${spObj.prefab}' -> curated '${m.bestId}'`);
            spObj.prefab = m.bestId;
          } else if (strict && !prefabRegistry.setpieces.has(spObj.prefab)) {
            throw new VfDiagnosticError({
              code: "UNKNOWN_SETPIECE_PREFAB",
              field: `scenes.${sc.id}.setpieces`,
              message: `Setpiece prefab '${spObj.prefab}' not found in registry.`,
              candidates: m.candidates,
            });
          } else {
            spObj._forceRematerialize = true;
            healNotes.push(`scene '${sc.id}': queued custom setpiece kitbash '${spObj.prefab}'`);
          }
        }
      }
      for (const beat of sc.beats || []) {
        // Prevent pink spring cherry-blossom petals (`petal_wind`) from blowing during winter snowstorms or cold dark woods!
        if (beat.vfx === "petal_wind" && (isWinterSnowStage || beat.mood === "cold" || /雪|寒风|冰/.test(beat.text || ""))) {
          delete beat.vfx;
          healNotes.push(`beat '${beat.id}': removed spring 'petal_wind' VFX from winter/cold shot`);
        }

        if (beat.prop && !isCurated(prefabRegistry.props, beat.prop)) {
          const pm = allowCurated
            ? findClosestPrefab(beat.prop, prefabRegistry.props, style, { curatedOnly: true })
            : { bestId: null, score: 0, candidates: [] };
          if (pm.bestId && pm.score >= 0.56) {
            healNotes.push(`beat '${beat.id}': mapped prop '${beat.prop}' -> curated '${pm.bestId}'`);
            beat.prop = pm.bestId;
          } else if (strict && !prefabRegistry.props.has(beat.prop)) {
            throw new VfDiagnosticError({
              code: "UNKNOWN_PROP_PREFAB",
              field: `beats.${beat.id}.prop`,
              message: `Prop prefab '${beat.prop}' not found in registry.`,
              candidates: pm.candidates,
            });
          } else {
            beat._forceRematerializeProp = true;
            healNotes.push(`beat '${beat.id}': queued custom macro prop kitbash '${beat.prop}'`);
          }
        }
      }
    }
  }

  const normalizedStory = {
    schema: "vf-story-graph/v1",
    id,
    title,
    ...(rawStory.subtitle ? { subtitle: String(rawStory.subtitle).trim() } : {}),
    ...(rawStory.series_id ? { series_id: String(rawStory.series_id).trim() } : {}),
    ...(rawStory.series_title ? { series_title: String(rawStory.series_title).trim() } : {}),
    ...(rawStory.series_version ? { series_version: String(rawStory.series_version).trim() } : {}),
    ...(rawStory.episode ? { episode: String(rawStory.episode).trim() } : {}),
    ...(rawStory.sequence ? { sequence: String(rawStory.sequence).trim() } : {}),
    ...(rawStory.season ? { season: String(rawStory.season).trim() } : {}),
    ...(rawStory.prev_ledger ? { prev_ledger: String(rawStory.prev_ledger).trim() } : {}),
    style,
    narrator_voice: narratorVoice,
    cast: [...castById.values()],
    locations: [...locationsById.values()],
    ...(rawStory.shot_overrides && typeof rawStory.shot_overrides === "object"
      ? { shot_overrides: rawStory.shot_overrides }
      : {}),
    scenes,
  };

  return { story: normalizedStory, healNotes };
}

/**
 * Stage 2 Post-Kitbash Physical & Prop Healer (runs AFTER `materializeMissingStoryKitbash` reloads `prefabRegistry`):
 * Ensures immovable actors, unsupported poses, missing stage anchors, or hallucinated prop/setpiece names
 * gracefully self-heal instead of crashing in `!strict` mode.
 */
export function healPhysicalAndPropConstraints(story, prefabRegistry, { strict = false, healNotes = [] } = {}) {
  if (strict || !prefabRegistry) return healNotes;

  const castMap = new Map((story.cast || []).map((c) => [c.id, { ...c, def: prefabRegistry.actors.get(c.prefab) }]));
  const locMap = new Map((story.locations || []).map((l) => [l.id, { ...l, def: prefabRegistry.stages.get(l.prefab) }]));

  for (const sc of story.scenes || []) {
    const loc = locMap.get(sc.location);
    const anchors16 = loc?.def?.layouts?.["16:9"]?.anchors || {};

    // Heal scene-level setpieces
    if (Array.isArray(sc.setpieces)) {
      sc.setpieces = sc.setpieces.filter((sp) => {
        const spId = typeof sp === "string" ? sp : sp.prefab;
        if (prefabRegistry.setpieces.has(spId)) return true;
        const m = findClosestPrefab(spId, prefabRegistry.setpieces, story.style);
        if (m.bestId && m.score >= 0.5) {
          healNotes.push(`scene '${sc.id}': mapped setpiece '${spId}' -> '${m.bestId}'`);
          if (typeof sp === "object") sp.prefab = m.bestId;
          return true;
        }
        healNotes.push(`scene '${sc.id}': dropped unknown setpiece '${spId}'`);
        return false;
      });
    }

    for (const beat of sc.beats || []) {
      // Heal macro prop inserts
      if (beat.prop && !prefabRegistry.props.has(beat.prop)) {
        const pm = findClosestPrefab(beat.prop, prefabRegistry.props, story.style);
        if (pm.bestId && pm.score >= 0.55) {
          healNotes.push(`beat '${beat.id}': mapped prop '${beat.prop}' -> '${pm.bestId}'`);
          beat.prop = pm.bestId;
        } else {
          healNotes.push(`beat '${beat.id}': unknown prop '${beat.prop}' degraded cleanly to narration shot`);
          delete beat.prop;
          if (beat.kind === "insert") beat.kind = "narration";
        }
      }

      for (const act of beat.actors || []) {
        if (typeof act !== "object") continue;
        const c = castMap.get(act.id);
        if (!c?.def) continue;

        // 1. Immovable actor (`locomotion === 'none'`) cannot have `move_to`!
        if (c.def.traits?.locomotion === "none" && act.move_to) {
          healNotes.push(`beat '${beat.id}': immovable actor '${act.id}' cannot walk; pinned to static anchor`);
          act.anchor = c.def.traits.mount_anchor === "pedestal" && anchors16.pedestal_top
            ? "pedestal_top"
            : act.move_to;
          delete act.move_to;
          delete act.from;
          if (beat.mover === act.id) {
            delete beat.mover;
            if (beat.kind === "enter") beat.kind = beat.speaker === "narrator" ? "narration" : "dialogue";
          }
        }

        // 2. Pedestal mounting alignment: snap pedestal-mounted immobile actors (e.g. magic mirror / statue) onto `pedestal_top` when available!
        if (c.def.traits?.mount_anchor === "pedestal" && anchors16.pedestal_top && act.anchor !== "pedestal_top") {
          act.anchor = "pedestal_top";
          delete act.move_to;
          delete act.from;
          healNotes.push(`beat '${beat.id}': mounted pedestal actor '${act.id}' onto 'pedestal_top'`);
        } else {
          const effAnchor = act.anchor || c.def.traits?.mount_anchor;
          if ((effAnchor === "pedestal" || effAnchor === "pedestal_top") && !anchors16.pedestal_top) {
            act.anchor = anchors16.slot_right ? "slot_right" : "center";
            healNotes.push(`beat '${beat.id}': stage '${sc.location}' lacks 'pedestal_top'; placed '${act.id}' at '${act.anchor}'`);
          }
        }

        // 3. Pose compatibility check against prefab's declared `poses[]`
        if (act.pose && Array.isArray(c.def.poses) && !c.def.poses.includes(act.pose) && act.pose !== "lying_supine") {
          const fallbackPose = c.def.poses.includes("gesture") && act.id === beat.speaker ? "gesture" : "idle";
          act.pose = fallbackPose;
        }
      }
    }
  }

  return healNotes;
}

/**
 * Unified story loader supporting:
 *  1. `.vfs` / `.vfs.md` compact screenplay files or raw strings
 *  2. `.story.json` / `.json` / dirty JSONC files or raw strings
 *  3. `.txt` / `.md` prose files or direct CLI one-liner strings
 */
export function loadAndNormalizeStoryInput(inputArg, { flags = {}, prefabRegistry = null, strict = false } = {}) {
  const candidatePath = path.resolve(process.cwd(), inputArg);
  let rawText = String(inputArg || "");
  let filePath = "";

  if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
    filePath = candidatePath;
    rawText = fs.readFileSync(candidatePath, "utf8");
  }

  const stripped = stripCodeFencesAndThink(rawText);
  let rawStoryObj;
  let sourceFormat = "prose";

  if (isVfsDocument(rawText, filePath)) {
    sourceFormat = "vfs";
    rawStoryObj = parseVfsScreenplay(rawText, {
      id: flags.id || null,
      fallbackId: filePath ? path.basename(filePath).replace(/\.(?:story\.)?vfs(?:\.md)?$/i, "") : null,
      title: flags.title || null,
      style: flags.style || null,
    });
  } else if (
    /\.jsonc?$/i.test(filePath) ||
    stripped.startsWith("{") ||
    (/[{][\s\S]*?(?:"?(?:scenes|acts|cast|characters)"?\s*:)/i.test(stripped) && stripped.includes("}"))
  ) {
    sourceFormat = "json";
    rawStoryObj = parseTolerantJson(rawText);
  } else {
    sourceFormat = "prose";
    rawStoryObj = adaptTextToStoryGraph(stripped, {
      id: flags.id || (filePath ? path.basename(filePath, path.extname(filePath)) : null),
      title: flags.title || null,
      style: flags.style || null,
    });
  }

  const seriesBible = resolveAndLoadSeriesBible({
    explicitSeriesPath: flags.series || rawStoryObj?.series || null,
    storyFilePath: filePath,
  });
  if (seriesBible) {
    rawStoryObj = composeStoryWithSeriesBible(rawStoryObj, seriesBible);
  }

  const { story, healNotes } = normalizeAndHealStoryGraph(rawStoryObj, {
    prefabRegistry,
    strict,
    flags,
  });
  if (seriesBible) {
    story._seriesBiblePath = seriesBible.biblePath;
    story._seriesRoot = seriesBible.seriesRoot;
  }

  return { story, healNotes, sourceFormat, seriesBible };
}
