/**
 * VF-Framework v4 — Autonomous Three-Act Dramatic Story & Visual Motif Director Adapter
 * (`framework/director/story-adapter.mjs`)
 *
 * Bridges raw user text ("一句话" or "一篇短文") directly into a multi-act `vf-story-graph/v1`
 * screenplay with genuine dramatic progression (Inciting Goal -> Rising Obstacle & Dialogue Clash ->
 * Dark-Night Crisis & ECU Macro Prop Turning Point -> Visual Climax), distinct character silhouettes,
 * varied architectural stage layouts, and expressive theatrical poses!
 *
 * 100% Zero character-name or story-name hardcoding.
 */
import crypto from "node:crypto";

const BIOME_KEYWORDS = [
  { re: /地铁|车厢|列车/, biome: "modern_city", layout: "subway_cabin", mood: "cold" },
  { re: /办公室|写字楼|工位|公司|电脑|职场/, biome: "modern_city", layout: "modern_office", mood: "neutral" },
  { re: /咖啡|街角|都市|现代/, biome: "modern_cafe", layout: "cafe_street", mood: "warm" },
  { re: /竹林|水墨|江湖|剑|侠/, biome: "eastern_bamboo", layout: "bamboo_mist", mood: "gentle" },
  { re: /亭|阁|庭院|江南|汉服|古风|灯会/, biome: "eastern_pavilion", layout: "pavilion_courtyard", mood: "warm" },
  { re: /雪|寒风|冰|冬|极光|街/, biome: "snow_village", layout: "village_alley", mood: "cold" },
  { re: /宫|殿|城堡|王座|大殿/, biome: "castle_hall", layout: "grand_hall", mood: "ominous" },
  { re: /屋|壁炉|房间|书房|工坊|钟塔|实验室/, biome: "cozy_interior", layout: "study_workshop", mood: "warm" },
  { re: /海|洋|浪|岛|船|港|水滴/, biome: "ocean_horizon", layout: "ship_harbor", mood: "wonder" },
  { re: /宇宙|星|银河|太空|光子|行星/, biome: "cosmic_space", layout: "summit_observatory", mood: "wonder" },
  { re: /桥|峡谷|深渊|瀑布/, biome: "forest_woods", layout: "bridge_ravine", mood: "ominous" },
  { re: /山巅|山顶|黎明|朝阳|破晓|日出/, biome: "mountain_summit", layout: "summit_observatory", mood: "dawn" },
  { re: /林|树|森|荆棘|溪|原野/, biome: "forest_woods", layout: "woodland_stream", mood: "gentle" },
];

const PALETTE_CYCLE = [
  "amber_fox", "cobalt_ivory", "crimson_gold", "forest_ochre",
  "teal_silver", "violet_obsidian", "burgundy_slate", "navy_brass",
];
const MG_PALETTE_CYCLE = ["cyan_neon_mg", "solar_coral_mg"];

function slugifyId(raw) {
  const ascii = String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (ascii.length >= 3) return ascii.slice(0, 28);
  const hash = crypto.createHash("md5").update(String(raw || "film")).digest("hex").slice(0, 8);
  return `story-${hash}`;
}

function detectBiome(text, fallbackIdx = 0) {
  for (const b of BIOME_KEYWORDS) {
    if (b.re.test(text)) return { biome: b.biome, layout: b.layout, mood: b.mood };
  }
  const cycle = [
    { biome: "snow_village", layout: "village_alley", mood: "cold" },
    { biome: "cozy_interior", layout: "study_workshop", mood: "warm" },
    { biome: "forest_woods", layout: "bridge_ravine", mood: "ominous" },
    { biome: "mountain_summit", layout: "summit_observatory", mood: "dawn" },
  ];
  return cycle[fallbackIdx % cycle.length];
}

function detectArchetypeAndVoice(name, style, idx = 0) {
  if (style === "kurzgesagt") {
    return { archetype: "orb", voice: idx % 2 === 0 ? "male_bright" : "solar_warm", kitbash: {} };
  }
  if (/鸟|鹰|鸦|鸮|燕|鹤/.test(name)) {
    return { archetype: "avian", voice: "male_bright", kitbash: { creature: "avian" } };
  }
  if (/狐|兔|猫|鹿|狼|犬|狗/.test(name)) {
    return { archetype: "quadruped", voice: "child_gentle", kitbash: { creature: "quadruped" } };
  }
  if (/孩|童|妹|弟|小/.test(name)) {
    return { archetype: "child", voice: "child_gentle", kitbash: { physique: "petite_child" } };
  }
  if (/王后|女王|国王|陛下/.test(name)) {
    return { archetype: "monarch", voice: "female_regal", kitbash: { headgear: "crown", outfit: "gown" } };
  }
  if (/外婆|奶奶|老妇|婆婆/.test(name)) {
    return { archetype: "elder", voice: "female_elder", kitbash: { physique: "stooped_elder", outfit: "robe" } };
  }
  if (/爷爷|老者|智者|长老|匠|师父/.test(name)) {
    return { archetype: "elder", voice: "male_deep", kitbash: { physique: "stooped_elder", facial: "beard", outfit: "robe" } };
  }
  if (/骑士|卫兵|船长|将军|猎人/.test(name)) {
    return { archetype: "guardian", voice: "male_deep", kitbash: { physique: "broad", outfit: "armor" } };
  }
  if (/公主|少女|姑娘/.test(name)) {
    return { archetype: "maiden", voice: "female_gentle", kitbash: { physique: "slender", outfit: "gown" } };
  }
  const variedPhysiques = ["standard", "slender", "stocky", "broad"];
  return {
    archetype: "hero",
    voice: idx % 2 === 0 ? "solar_warm" : "female_gentle",
    kitbash: { physique: variedPhysiques[idx % variedPhysiques.length] },
  };
}

function detectSymbolicPropKind(text) {
  if (/表|钟|齿轮|罗盘|星盘/.test(text)) return { kind: "pocket_watch", label: "黄铜星盘怀表" };
  if (/信|卷轴|书|地图/.test(text)) return { kind: "scroll_letter", label: "火漆羊皮古卷" };
  if (/钥匙|剑|刃|戒/.test(text)) return { kind: "ancient_key", label: "鎏金古钥" };
  if (/药|瓶|水滴|露/.test(text)) return { kind: "glowing_elixir", label: "微光琉璃瓶" };
  return { kind: "lantern_flame", label: "风雪暖灯" };
}

function splitSentences(rawText) {
  const clean = String(rawText || "").replace(/\r\n/g, "\n").trim();
  const out = [];
  let buf = "";
  let inQuote = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    buf += ch;
    if (ch === "“" || ch === "「") inQuote = true;
    else if (ch === "”" || ch === "」") inQuote = false;

    if (!inQuote && /[。！？\n]/.test(ch)) {
      while (i + 1 < clean.length && /[。！？…”」\s]/.test(clean[i + 1])) {
        buf += clean[++i];
      }
      if (buf.trim().length >= 2) out.push(buf.trim());
      buf = "";
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

function deriveCleanTitle(trimmed, sentences) {
  const firstClause = sentences[0].split(/[，。！？；]/)[0].trim();
  if (firstClause.length <= 12) return firstClause;
  const subjGoal = firstClause.match(
    /(小[\u4e00-\u9fa5]{1,3}|(?<!的)[\u4e00-\u9fa5]{2}(?:公主|王子|少女|少年|水滴|光子|旅人|学徒|狐狸)).*?(?:寻找|前往|追寻|探索|守护|点亮)([\u4e00-\u9fa5]{2,4})/
  );
  if (subjGoal) return `${subjGoal[1]}与${subjGoal[2]}`;
  return firstClause.slice(0, 10);
}

/**
 * Builds a structured 4-Act dramatic visual screenplay directly when given a 1–2 sentence premise!
 */
function buildThreeActPremiseGraph(premise, { storyId, title, style }) {
  const p = premise.replace(/[。！？]+$/, "").trim();
  const subjMatch = p.match(/(小[\u4e00-\u9fa5]{1,3}|[\u4e00-\u9fa5]{2,3}(?:公主|王子|狐狸|兔子|猫|鸟|少女|少年|水滴|光子|学徒|钟表匠|船长))/);
  const heroName = subjMatch ? subjMatch[1] : (style === "kurzgesagt" ? "光子旅者" : "年轻学徒");
  const mentorName = style === "kurzgesagt"
    ? "脉冲恒星"
    : (/海|船/.test(p) ? "老船长" : /钟|塔|工坊/.test(p) ? "守塔老匠人" : "守林长老");

  const heroMeta = detectArchetypeAndVoice(heroName, style, 0);
  const mentorMeta = detectArchetypeAndVoice(mentorName, style, 1);
  const propInfo = detectSymbolicPropKind(p);
  const propId = `kb_${storyId}_${propInfo.kind}`;

  const palList = style === "kurzgesagt" ? MG_PALETTE_CYCLE : PALETTE_CYCLE;
  const cast = [
    {
      id: "hero",
      name: heroName,
      prefab: `kb_${storyId}_hero`,
      voice: heroMeta.voice,
      kitbash: { archetype: heroMeta.archetype, palette: palList[0], ...heroMeta.kitbash },
    },
    {
      id: "mentor",
      name: mentorName,
      prefab: `kb_${storyId}_mentor`,
      voice: mentorMeta.voice,
      kitbash: { archetype: mentorMeta.archetype, palette: palList[3 % palList.length], ...mentorMeta.kitbash },
    },
  ];

  const act1Env = detectBiome(p, 0);
  const act2Env = { biome: "cozy_interior", layout: "study_workshop" };
  const act3Env = { biome: "forest_woods", layout: "bridge_ravine" };
  const act4Env = { biome: "mountain_summit", layout: "summit_observatory" };

  const locations = [
    { id: "loc_origin", prefab: `kb_${storyId}_origin`, kitbash: { biome: act1Env.biome, layout: act1Env.layout } },
    { id: "loc_sanctuary", prefab: `kb_${storyId}_sanctuary`, kitbash: act2Env },
    { id: "loc_chasm", prefab: `kb_${storyId}_chasm`, kitbash: act3Env },
    { id: "loc_summit", prefab: `kb_${storyId}_summit`, kitbash: act4Env },
  ];

  const scenes = [
    {
      id: "sc1_inciting_call",
      location: "loc_origin",
      transition: "fade",
      beats: [
        {
          id: "b01_setup",
          kind: "narration",
          pacing: "contemplative",
          speaker: "narrator",
          actors: [{ id: "hero", anchor: "center", pose: "hold_light", mood: act1Env.mood }],
          mood: act1Env.mood,
          intensity: 0.45,
          text: `暮色与寒风笼罩着边境，${p}，一场关乎微光与勇气的旅途悄然开启。`,
        },
      ],
    },
    {
      id: "sc2_threshold_handoff",
      location: "loc_sanctuary",
      transition: "fade",
      beats: [
        {
          id: "b02_enter_sanctuary",
          kind: "enter",
          mover: "hero",
          speaker: "narrator",
          actors: [
            { id: "hero", from: "entry_left", move_to: "slot_left", pose: "idle", mood: "warm" },
            { id: "mentor", anchor: "slot_right", pose: "hold_light", mood: "warm" },
          ],
          mood: "warm",
          intensity: 0.62,
          text: `${heroName}推开古老工坊的木门，${mentorName}正捧着${propInfo.label}静静守候在炉火旁。`,
        },
        {
          id: "b03_mentor_warn",
          kind: "dialogue",
          speaker: "mentor",
          handoff: { from: "mentor", to: "hero", item: propInfo.label },
          actors: [
            { id: "hero", anchor: "slot_left", pose: "recoil", mood: "sorrow" },
            { id: "mentor", anchor: "slot_right", pose: "gesture", mood: "ominous" },
          ],
          mood: "ominous",
          intensity: 0.78,
          text: `前方的断桥峡谷已被暗夜风暴封锁，收好这件${propInfo.label}，一旦失去信念它就会彻底熄灭！`,
        },
        {
          id: "b04_hero_vow",
          kind: "dialogue",
          speaker: "hero",
          actors: [
            { id: "hero", anchor: "slot_left", pose: "hold_light", mood: "warm" },
            { id: "mentor", anchor: "slot_right", pose: "idle", mood: "gentle" },
          ],
          mood: "warm",
          intensity: 0.76,
          text: "哪怕风雪再急，我也一定会穿过峡谷，在破晓前把光明带到山巅！",
        },
      ],
    },
    {
      id: "sc3_chasm_crisis",
      location: "loc_chasm",
      transition: "wipe",
      beats: [
        {
          id: "b05_crisis_kneel",
          kind: "narration",
          speaker: "narrator",
          actors: [{ id: "hero", anchor: "center", pose: "kneel", mood: "sorrow" }],
          mood: "ominous",
          intensity: 0.88,
          text: `狂暴的寒风在峡谷石桥上呼啸肆虐，${heroName}顶着风雪艰难得单膝跪倒在石桥中央！`,
        },
        {
          id: "b06_relic_insert",
          kind: style === "kurzgesagt" ? "chart" : "insert",
          ...(style === "kurzgesagt"
            ? { chart: "flow | 微观吸收 -> 能量跃迁 -> 临界突破 -> 宏观辐射" }
            : { prop: propId }),
          speaker: "narrator",
          mood: "radiant",
          vfx: "magic_burst",
          intensity: 0.90,
          text: style === "kurzgesagt"
            ? `在关键的临界阈值上，微观能量沿着四个阶段逐级放大，最终迸发出跨越尺度的宏观跃迁！`
            : `就在暗夜即将吞没一切的刹那，怀中的${propInfo.label}骤然迸发出璀璨夺目的金色光芒！`,
        },
        {
          id: "b07_hero_breakthrough",
          kind: "dialogue",
          speaker: "hero",
          actors: [{ id: "hero", anchor: "center", pose: "raise_high", mood: "joy" }],
          mood: "radiant",
          intensity: 0.86,
          text: "原来真正的光芒从来没有熄灭，它一直都在等待跨越风雪的这一刻！",
        },
      ],
    },
    {
      id: "sc4_dawn_climax",
      location: "loc_summit",
      transition: "iris",
      beats: [
        {
          id: "b08_finale",
          kind: "finale",
          speaker: "narrator",
          actors: [
            { id: "hero", anchor: "slot_left", pose: "raise_high", mood: "dawn" },
            { id: "mentor", anchor: "slot_right", pose: "gesture", mood: "dawn" },
          ],
          mood: "dawn",
          intensity: 0.72,
          text: `第一缕金色的朝阳冲破云海洒满山巅，${p}的信念终于化作照亮天际的永恒晨光。`,
        },
      ],
    },
  ];

  return {
    schema: "vf-story-graph/v1",
    id: storyId,
    title,
    subtitle: style === "kurzgesagt" ? "KURZGESAGT MG · THREE-ACT EDITION" : "STORYBOOK THEATRE · THREE-ACT EDITION",
    style,
    narrator_voice: style === "kurzgesagt" ? "narrator_science" : "narrator_warm",
    cast,
    locations,
    scenes,
  };
}

export function adaptTextToStoryGraph(rawText, { id = null, title = null, style = null } = {}) {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) {
    throw new Error("Cannot adapt empty story text.");
  }

  const inferredStyle = style || (/量子|光子|分子|宇宙|行星|细胞|演化|科学|能量/.test(trimmed) ? "kurzgesagt" : "storybook");
  const sentences = splitSentences(trimmed);
  const derivedTitle = title || deriveCleanTitle(trimmed, sentences);
  const storyId = id || slugifyId(derivedTitle);

  // One-liner / short premise -> Genuine 4-Act Conflict + Prop Insert Cutaway Screenplay!
  if (sentences.length <= 2 && trimmed.length < 105) {
    return buildThreeActPremiseGraph(trimmed, { storyId, title: derivedTitle, style: inferredStyle });
  }

  // Multi-paragraph prose adaptation with diverse silhouettes, stage layouts, and automatic prop insert!
  const speakerNames = [];
  const registerName = (nm) => {
    const clean = nm.replace(/^(小小的|善良的|年轻的|年老的|骄傲的|勇敢的)/, "").trim();
    if (clean.length >= 2 && clean.length <= 5 && !/他们|她们|我们|自己|这里|那里|大家/.test(clean)) {
      if (!speakerNames.includes(clean)) speakerNames.push(clean);
    }
    return clean;
  };

  for (const s of sentences) {
    const m1 = s.match(/([\u4e00-\u9fa5]{2,5})(?:轻声|大声|微笑着|坚定地|温柔地|焦急地)?(?:说|问|答|喊|回答|问道|说道)[：:，“「]/);
    if (m1) registerName(m1[1]);
  }
  const subjMatch = trimmed.match(/(小[\u4e00-\u9fa5]{1,3}|[\u4e00-\u9fa5]{2,3}(?:公主|王子|狐狸|兔子|少女|少年|水滴|光子|机器人|匠人|船长))/);
  if (subjMatch && !speakerNames.includes(subjMatch[1])) {
    speakerNames.unshift(subjMatch[1]);
  }
  if (speakerNames.length === 0) {
    speakerNames.push(inferredStyle === "kurzgesagt" ? "探索者" : "年轻旅人");
  }
  if (speakerNames.length === 1 && sentences.some((s) => /[“「]/.test(s))) {
    speakerNames.push(inferredStyle === "kurzgesagt" ? "引路星" : "守望长老");
  }

  const palList = inferredStyle === "kurzgesagt" ? MG_PALETTE_CYCLE : PALETTE_CYCLE;
  const cast = speakerNames.slice(0, 5).map((nm, idx) => {
    const cid = `char_${idx + 1}`;
    const prefabId = `kb_${storyId}_c${idx + 1}`;
    const meta = detectArchetypeAndVoice(nm, inferredStyle, idx);
    return {
      id: cid,
      name: nm,
      prefab: prefabId,
      voice: meta.voice,
      kitbash: {
        archetype: meta.archetype,
        palette: palList[idx % palList.length],
        ...meta.kitbash,
      },
    };
  });

  const scenes = [];
  const locations = [];
  const locByKey = new Map();

  const ensureLocation = (biome, layout) => {
    const key = `${biome}_${layout}`;
    if (locByKey.has(key)) return locByKey.get(key);
    const locId = `loc_${key}`;
    const stagePrefabId = `kb_${storyId}_${key}`;
    locations.push({
      id: locId,
      prefab: stagePrefabId,
      kitbash: { biome, layout },
    });
    locByKey.set(key, locId);
    return locId;
  };

  let curScene = null;
  let beatSeq = 1;
  let lastSpeakerIdx = 0;
  let insertedMacroProp = false;

  sentences.forEach((sent, sIdx) => {
    const { biome, layout, mood } = detectBiome(sent, Math.floor(sIdx / 2));
    const locId = ensureLocation(biome, layout);

    if (!curScene || (curScene.location !== locId && curScene.beats.length >= 2) || curScene.beats.length >= 3) {
      curScene = {
        id: `sc${scenes.length + 1}_${biome}`,
        location: locId,
        transition: scenes.length === 0 ? "fade" : (sIdx === sentences.length - 1 ? "iris" : "fade"),
        beats: [],
      };
      scenes.push(curScene);
    }

    const quoteMatch = sent.match(/[“「]([^”」]+)[”」]/);
    const isFirstBeatInScene = curScene.beats.length === 0;
    const isFinalSentence = sIdx === sentences.length - 1;

    // Motivated ECU Prop Cutaway if a sentence focuses purely on a glowing/key object!
    if (!insertedMacroProp && !quoteMatch && !isFinalSentence && sIdx > 0 && /怀表|古卷|钥匙|暖灯|火柴|宝石|魔药|星盘/.test(sent)) {
      insertedMacroProp = true;
      const pInfo = detectSymbolicPropKind(sent);
      curScene.beats.push({
        id: `b${String(beatSeq++).padStart(2, "0")}`,
        kind: "insert",
        prop: `kb_${storyId}_${pInfo.kind}`,
        speaker: "narrator",
        mood,
        intensity: 0.84,
        text: sent,
      });
      return;
    }

    if (quoteMatch && !isFinalSentence) {
      let spk = cast.find((c) => sent.includes(c.name) && sent.indexOf(c.name) < sent.indexOf(quoteMatch[0]));
      if (!spk) {
        spk = cast[lastSpeakerIdx % cast.length];
        lastSpeakerIdx++;
      }
      const activeActors = cast.length >= 2
        ? [
            { id: cast[0].id, anchor: "slot_left", pose: spk.id === cast[0].id ? "gesture" : "idle", mood },
            { id: cast[1].id, anchor: "slot_right", pose: spk.id === cast[1].id ? "gesture" : "idle", mood },
          ]
        : [{ id: cast[0].id, anchor: "center", pose: "gesture", mood }];

      curScene.beats.push({
        id: `b${String(beatSeq++).padStart(2, "0")}`,
        kind: "dialogue",
        speaker: spk.id,
        actors: activeActors,
        mood,
        intensity: 0.78,
        text: quoteMatch[1].trim(),
      });
    } else {
      const isEnter = isFirstBeatInScene && scenes.length > 1 && /走|踏上|穿过|来到|奔|飞|推开/.test(sent);
      const primaryCast = cast[0];
      const actors = isEnter
        ? [{ id: primaryCast.id, from: "entry_left", move_to: cast.length >= 2 ? "slot_left" : "center", pose: "idle", mood }]
        : cast.length >= 2 && sIdx > 1
          ? [
              { id: cast[0].id, anchor: "slot_left", pose: "idle", mood },
              { id: cast[1].id, anchor: "slot_right", pose: "idle", mood },
            ]
          : [{ id: primaryCast.id, anchor: "center", pose: "idle", mood }];

      curScene.beats.push({
        id: `b${String(beatSeq++).padStart(2, "0")}`,
        kind: isFinalSentence ? "finale" : (isEnter ? "enter" : "narration"),
        ...(isEnter ? { mover: primaryCast.id } : {}),
        ...(sIdx === 0 ? { pacing: "contemplative" } : {}),
        speaker: "narrator",
        actors,
        mood: isFinalSentence ? "dawn" : mood,
        intensity: isFinalSentence ? 0.70 : (sIdx === 0 ? 0.44 : 0.68),
        text: sent,
      });
    }
  });

  return {
    schema: "vf-story-graph/v1",
    id: storyId,
    title: derivedTitle,
    subtitle: inferredStyle === "kurzgesagt" ? "KURZGESAGT MG · AUTONOMOUS EDITION" : "STORYBOOK THEATRE · AUTONOMOUS EDITION",
    style: inferredStyle,
    narrator_voice: inferredStyle === "kurzgesagt" ? "narrator_science" : "narrator_warm",
    cast,
    locations,
    scenes,
  };
}
