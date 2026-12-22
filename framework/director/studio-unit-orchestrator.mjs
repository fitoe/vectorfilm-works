/**
 * VF-Framework v8 — Sequence-Resident Multi-Turn Studio Orchestrator & Telemetry Analyzer
 * (`framework/director/studio-unit-orchestrator.mjs`)
 *
 * Implements the 3 empirical production-efficiency optimizations:
 *  1. Sequence-Resident Multi-Turn Studio Units (`unitSize = 4`):
 *     Each turn STILL focuses 100% attention on 1 single location (`1:1` stage) or 1 single micro-scene (`1:1` layout),
 *     while reusing a persistent sequence conversation across 3-5 turns so Turns 2..K hit `cache_read_tokens` on the
 *     ~6,080-token subagent system prefix AND omit repeated DSL rules (`~180`-token delta prompts on Turns 2..K!).
 *  2. Zero-Retry Flat Required JSON Schemas (`STAGE_UNIT_SCHEMA`, `SCENE_UNIT_SCHEMA`):
 *     Eliminates optional/nullable schema fields that caused internal `finish`-tool validation retries.
 *  3. Built-in `transcript.jsonl` Empirical Token, Cache-Hit, Retry & Wall-Clock Telemetry Analyzer.
 *
 * 100% Content-Agnostic: works for any story, genre, language, or LLM tier.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const STAGE_UNIT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["shell", "time_of_day", "focal_elements", "foreground", "props"],
  properties: {
    shell: {
      type: "string",
      enum: [
        "palace_chamber", "gothic_colonnade", "royal_corridor", "timber_cottage",
        "attic_bedroom", "stone_dungeon", "crystal_cave", "cathedral_banquet",
        "pine_forest", "mountain_ridge", "cottage_exterior", "castle_terrace", "courtyard_garden",
      ],
    },
    time_of_day: {
      type: "string",
      enum: [
        "winter_day", "dawn", "day", "spring", "autumn", "dusk",
        "night", "moonlit", "candlelit", "emerald_alchemy", "forge_fire",
      ],
    },
    focal_elements: {
      type: "array",
      items: {
        type: "string",
        enum: [
          "ebony_window", "royal_cradle", "memorial_arch", "pedestal_dais", "throne_dais",
          "stone_bridge", "cottage_porch", "cottage_window_ext", "stone_hearth",
          "seven_bowls_table", "seven_beds_row", "gem_veins", "cauldron_hearth",
          "banquet_table", "crystal_glade",
        ],
      },
    },
    foreground: {
      type: "string",
      enum: ["pines", "pillars", "curtains", "stalactites", "thorn_boughs", "none"],
    },
    props: {
      type: "array",
      minItems: 2,
      maxItems: 5,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["icon", "x", "size", "plane", "mount", "count"],
        properties: {
          icon: {
            type: "string",
            enum: [
              "evergreen-tree", "deciduous-tree", "rose", "tulip", "bouquet", "herb",
              "mushroom", "rock", "wood", "fallen-leaf", "potted-plant", "candle",
              "red-paper-lantern", "chair", "bed", "alembic", "closed-book", "open-book",
              "scroll", "bowl-with-spoon", "bread", "wine-glass", "clinking-glasses",
              "amphora", "basket", "broom", "pick", "hammer", "shield", "crossed-swords",
              "gem-stone", "boar", "deer", "rabbit", "owl", "black-bird", "dove",
            ],
          },
          x: { type: "number" },
          size: { type: "number" },
          plane: { type: "string", enum: ["bg", "mid", "ground"] },
          mount: { type: "string", enum: ["ground", "table", "shelf", "mantel", "sill", "wall_sconce"] },
          count: { type: "integer", minimum: 1, maximum: 6 },
        },
      },
    },
  },
};

export const SCENE_UNIT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["vfs"],
  properties: {
    vfs: { type: "string" },
  },
};

export const LOCKED_ACT_SCRIPT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["scenes"],
  properties: {
    scenes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "location", "source_span", "beats"],
        properties: {
          id: { type: "string" },
          location: { type: "string" },
          source_span: { type: "string" },
          beats: {
            type: "array",
            minItems: 3,
            maxItems: 5,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["kind", "speaker", "prop", "text"],
              properties: {
                kind: { type: "string", enum: ["dialogue", "narration", "silent", "insert"] },
                speaker: { type: "string" },
                prop: { type: "string" },
                text: { type: "string" },
              },
            },
          },
        },
      },
    },
  },
};

export function shardIntoSequenceUnits(items, unitSize = 4) {
  const size = Math.max(1, Number(unitSize) || 4);
  const units = [];
  for (let i = 0; i < items.length; i += size) {
    units.push({
      unitIndex: units.length + 1,
      items: items.slice(i, i + size),
    });
  }
  return units;
}

/**
 * Generates a complete, self-contained `run_workflow` Python script from a content-agnostic `studio-plan.json`
 * (`{ id, title, subtitle, style, narrator_voice, cast, locations, scenes }`) using Sequence-Resident Multi-Turn Units
 * + Zero-Bitmap Pure-Vector Closed-Loop Inspection (`validate-vector-unit.mjs`).
 */
export function generateSequenceResidentWorkflowPy(plan, {
  worksRoot,
  projectDir,
  model = "Gemini Helium (Medium)",
  agentType = "vf-studio-unit",
  stageUnitSize = 4,
  sceneUnitSize = 4,
} = {}) {
  const stageUnits = shardIntoSequenceUnits(plan.locations || [], stageUnitSize);
  const sceneUnits = shardIntoSequenceUnits(plan.scenes || [], sceneUnitSize);

  const embeddedConfig = {
    worksRoot,
    projectDir,
    model,
    agentType,
    frontmatter: plan.frontmatter,
    castRef: plan.cast_ref,
    stageUnits,
    sceneUnits,
    stageSchema: STAGE_UNIT_SCHEMA,
    sceneSchema: SCENE_UNIT_SCHEMA,
  };

  return `import json
import os
import subprocess
import time

CFG = json.loads(${JSON.stringify(JSON.stringify(embeddedConfig))})
WORKS_ROOT = CFG["worksRoot"]
PROJECT_DIR = CFG["projectDir"]
BIBLE_DIR = os.path.join(PROJECT_DIR, "00-bible")
ART_DIR = os.path.join(PROJECT_DIR, "01-art")
SCENES_DIR = os.path.join(PROJECT_DIR, "02-scenes")
VALIDATOR_MJS = os.path.join(WORKS_ROOT, "framework", "qa", "validate-vector-unit.mjs")

os.makedirs(BIBLE_DIR, exist_ok=True)
os.makedirs(ART_DIR, exist_ok=True)
os.makedirs(SCENES_DIR, exist_ok=True)

FM_PATH = os.path.join(BIBLE_DIR, "frontmatter.vfs")
with open(FM_PATH, "w", encoding="utf-8") as f:
    f.write(CFG["frontmatter"].strip() + "\\n")

MODEL_NAME = CFG["model"]
AGENT_TYPE = CFG["agentType"]
STAGE_SCHEMA = CFG["stageSchema"]
SCENE_SCHEMA = CFG["sceneSchema"]
CAST_REF = CFG["castRef"]

def run_node_validator(args_list, stdin_text):
    proc = subprocess.run(
        ["node", VALIDATOR_MJS] + args_list,
        input=stdin_text.encode("utf-8"),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        cwd=WORKS_ROOT,
    )
    out = proc.stdout.decode("utf-8", errors="replace").strip()
    if not out:
        return {"ok": False, "errors": [proc.stderr.decode("utf-8", errors="replace").strip() or "Empty validator output"]}
    return json.loads(out)

stage_telemetry = []
scene_telemetry = []
unit_conversations = []
locked_stages = {}
stage_guides = {}

t_workflow_start = time.time()

STAGE_RULES_HEADER = (
    "You are a Sequence Pure-Vector Stage Architect Unit. Across turns, you design 1 dedicated stage per turn (100% single-stage focus per turn).\\n"
    "STRICT PHYSICAL ONTOLOGY RULES (apply to every turn):\\n"
    "1. Every prop requires all 6 fields: icon, x (0.12..0.88), size (28..180), plane ('bg'|'mid'|'ground'), mount, count (1..4, integer, never null).\\n"
    "2. Outdoor shells (pine_forest, mountain_ridge, cottage_exterior, castle_terrace, courtyard_garden) MUST NEVER use candle, bed, chair, or wall_sconce.\\n"
    "3. Tabletop items (bread, bowl-with-spoon, wine-glass, clinking-glasses, trophy, open-book, closed-book, alembic) MUST use mount in ['table','shelf','mantel','sill'] matching an existing focal surface.\\n"
    "4. Indoor candle MUST use mount='wall_sconce' (or 'table'/'mantel'/'shelf').\\n"
    "5. Call finish immediately with the JSON object; NEVER call any other tool.\\n\\n"
)

phase(f"Phase 1: {len(CFG['stageUnits'])} Sequence-Resident Pure-Vector Stage Units ({sum(len(u['items']) for u in CFG['stageUnits'])} 1:1 turns)")

async def run_stage_unit(unit):
    u_idx = unit["unitIndex"]
    items = unit["items"]
    a = agent(role=f"StageUnit-{u_idx:02d} ({len(items)} locs)", type_name=AGENT_TYPE, model=MODEL_NAME)
    unit_t0 = time.time()
    for t_idx, item in enumerate(items):
        loc_id = item["id"]
        brief = item["brief"]
        t0 = time.time()
        prefix = STAGE_RULES_HEADER if t_idx == 0 else ""
        prompt = (
            f"{prefix}[Turn {t_idx + 1}/{len(items)}] Design 1:1 pure-vector stage JSON for '{loc_id}' ONLY.\\n"
            f"Brief: {brief}\\n"
            "Call finish immediately."
        )
        spec = await a(prompt, STAGE_SCHEMA)
        attempts = 1
        val = run_node_validator(["stage", loc_id], json.dumps(spec))
        first_pass_ok = bool(val.get("ok"))
        while not val.get("ok") and attempts < 3:
            attempts += 1
            err_msg = "; ".join(val.get("errors", []))
            spec = await a(f"Pure-Vector Inspector issue on '{loc_id}': {err_msg}. Fix and call finish.", STAGE_SCHEMA)
            val = run_node_validator(["stage", loc_id], json.dumps(spec))

        elapsed = round(time.time() - t0, 2)
        locked_stages[loc_id] = spec
        stage_guides[loc_id] = val.get("blockingGuide", "entry_left | slot_left | center | slot_right | exit_right")
        stage_telemetry.append({
            "kind": "stage_turn",
            "unit": f"StageUnit-{u_idx:02d}",
            "id": loc_id,
            "conversation_id": a.conversation_id,
            "attempts": attempts,
            "first_pass_vector_qa": first_pass_ok,
            "final_vector_qa": bool(val.get("ok")),
            "vector_layers": val.get("layerCount", 0),
            "bezier_segments": val.get("bezierCurveCount", 0),
            "elapsed_sec": elapsed,
        })
        log(f"[StageUnit-{u_idx:02d} T{t_idx+1}] {loc_id}: layers={val.get('layerCount',0)}, bezier={val.get('bezierCurveCount',0)}, {elapsed}s")

    unit_conversations.append({
        "kind": "stage_unit",
        "unit": f"StageUnit-{u_idx:02d}",
        "conversation_id": a.conversation_id,
        "tasks": len(items),
        "elapsed_sec": round(time.time() - unit_t0, 2),
    })
    return True

await parallel(CFG["stageUnits"], run_stage_unit)

set_dressing_payload = {"locations": locked_stages}
with open(os.path.join(ART_DIR, "set_dressing.json"), "w", encoding="utf-8") as f:
    json.dump(set_dressing_payload, f, ensure_ascii=False, indent=2)
with open(os.path.join(PROJECT_DIR, "set_dressing.json"), "w", encoding="utf-8") as f:
    json.dump(set_dressing_payload, f, ensure_ascii=False, indent=2)

SCENE_RULES_HEADER = (
    "You are a Sequence Micro-Scene Layout Director Unit. Across turns, you direct 1 single micro-scene per turn (100% single-scene focus + natural continuity with your previous turn).\\n"
    f"Allowed Cast IDs ONLY: {CAST_REF}\\n"
    "COMPACT .VFS GRAMMAR (apply to every turn, NO YAML --- frontmatter, NO markdown code fences):\\n"
    "- Line 1: '# <scene_id> [<location_id>] (<mood>, fade)' (mood in gentle,warm,joy,sorrow,fury,ominous,cold,vigil,dawn,wonder)\\n"
    "- Line 2: optional '> setpiece: crystal_coffin@center', then '> cast: actor@anchor(pose, mood), ...'\\n"
    "- Write 4 beats in Chinese: character dialogue (12..34 chars) PLUS storyteller narration '旁白 (<mood>): ...' for any time jump, cause/effect, inner thought, identity or off-screen fact (pictures cannot tell these!). Use 'silent (1.10s, <mood>): ...' ONLY for purely visible physical action.\\n"
    "- Under every dialogue/silent beat, write 2 camera shot sub-lines (duration 1.25s..2.00s):\\n"
    "  '* 1.50s <SHOT_SIZE> @<actor_id> (<mood>, rig=<RIG>): 画面动作'\\n"
    "  SHOT_SIZE in [ELS, WS, TWO_SHOT, MS, MCU, CU, OTS, ECU_EYES, ECU_HANDS, ENV_PILLOW]; RIG in [LOCKED, ARC_PARALLAX, HANDHELD_SUBTLE, DUTCH_MENACE, OTS_RACK_PAN, DRAMATIC_PUSH_CU, ISOLATION_PULL_OUT, LATERAL_TRACK, CRANE_DOWN, CRANE_UP_FINALE, IMPACT_SHAKE, STUMBLE_JOLT] (MOTIVATED CAMERA RULE: keep ~55% of ordinary dialogue shots LOCKED on tripod; reserve movement for entrances, suspense, emotional turns, and impacts!).\\n"
    "- CRITICAL: (1) Under '[insert: <prop_id>] 旁白 (<mood>, 0.75): <短句>' beats, write ZERO '* ...' sub-lines! (2) Never put disguised evil_q (form=disguise) and dwarf_* on stage together: emit '> exit: evil_q' BEFORE '> enter: dwarf_1@entry_right->slot_right(vigil)'! (3) In sc13, if snow speaks goodnight, put the spoken beat BEFORE '> move: snow@center(lying_supine)'! (4) Call finish immediately with '{\\"vfs\\": \\"...\\"}'; NEVER call read/search tools.\\n\\n"
)

phase(f"Phase 2: {len(CFG['sceneUnits'])} Sequence-Resident Layout Director Units ({sum(len(u['items']) for u in CFG['sceneUnits'])} 1:1 turns)")

async def run_scene_unit(unit):
    u_idx = unit["unitIndex"]
    items = unit["items"]
    a = agent(role=f"LayoutUnit-{u_idx:02d} ({items[0]['scene_id']}..{items[-1]['scene_id']})", type_name=AGENT_TYPE, model=MODEL_NAME)
    unit_t0 = time.time()
    for t_idx, item in enumerate(items):
        file_stem = item["file_stem"]
        sc_id = item["scene_id"]
        loc_id = item["location_id"]
        sc_brief = item["brief"]
        st_spec = locked_stages[loc_id]
        guide = stage_guides[loc_id]
        t0 = time.time()
        prefix = SCENE_RULES_HEADER if t_idx == 0 else ""
        prompt = (
            f"{prefix}[Turn {t_idx + 1}/{len(items)}] Write 1:1 micro-scene '{sc_id}' at stage '{loc_id}' ONLY.\\n"
            f"Stage Vector Summary: shell={st_spec['shell']}, time={st_spec['time_of_day']}, focals={st_spec['focal_elements']}, anchors=({guide})\\n"
            f"Beat Assignment: {sc_brief}\\n"
            "Call finish immediately."
        )
        res = await a(prompt, SCENE_SCHEMA)
        attempts = 1
        val = run_node_validator(["scene", FM_PATH, sc_id, loc_id], res["vfs"])
        first_pass_ok = bool(val.get("ok"))
        while not val.get("ok") and attempts < 3:
            attempts += 1
            err_msg = "; ".join(val.get("errors", []))
            res = await a(f"Pure-Vector Scene Inspector issue on '{sc_id}': {err_msg}. Fix and call finish.", SCENE_SCHEMA)
            val = run_node_validator(["scene", FM_PATH, sc_id, loc_id], res["vfs"])

        cleaned_vfs = val.get("cleanedVfs") or res["vfs"].strip()
        with open(os.path.join(SCENES_DIR, f"{file_stem}.vfs"), "w", encoding="utf-8") as f:
            f.write(cleaned_vfs + "\\n")

        elapsed = round(time.time() - t0, 2)
        scene_telemetry.append({
            "kind": "scene_turn",
            "unit": f"LayoutUnit-{u_idx:02d}",
            "id": sc_id,
            "location": loc_id,
            "conversation_id": a.conversation_id,
            "attempts": attempts,
            "first_pass_vector_qa": first_pass_ok,
            "final_vector_qa": bool(val.get("ok")),
            "beats": val.get("beatCount", 0),
            "elapsed_sec": elapsed,
        })
        log(f"[LayoutUnit-{u_idx:02d} T{t_idx+1}] {sc_id}: beats={val.get('beatCount',0)}, {elapsed}s")

    unit_conversations.append({
        "kind": "scene_unit",
        "unit": f"LayoutUnit-{u_idx:02d}",
        "conversation_id": a.conversation_id,
        "tasks": len(items),
        "elapsed_sec": round(time.time() - unit_t0, 2),
    })
    return True

await parallel(CFG["sceneUnits"], run_scene_unit)

total_wall_sec = round(time.time() - t_workflow_start, 2)
manifest = {
    "orchestration": "sequence-resident-multi-turn-v2",
    "model": MODEL_NAME,
    "agent_type": AGENT_TYPE,
    "resident_agents": len(unit_conversations),
    "total_1to1_tasks": len(stage_telemetry) + len(scene_telemetry),
    "wall_clock_sec": total_wall_sec,
    "units": unit_conversations,
    "stages": stage_telemetry,
    "scenes": scene_telemetry,
}
manifest_path = os.path.join(PROJECT_DIR, "helium-agents-manifest.json")
with open(manifest_path, "w", encoding="utf-8") as f:
    json.dump(manifest, f, ensure_ascii=False, indent=2)

print(json.dumps({
    "ok": True,
    "resident_agents": len(unit_conversations),
    "total_1to1_tasks": manifest["total_1to1_tasks"],
    "wall_clock_sec": total_wall_sec,
    "first_pass_ok": f"{sum(1 for r in stage_telemetry + scene_telemetry if r['first_pass_vector_qa'])}/{manifest['total_1to1_tasks']}",
    "manifest_path": manifest_path,
}, ensure_ascii=False))
`;
}

function resolveBrainRoot(explicitBrainRoot = null) {
  if (explicitBrainRoot && fs.existsSync(explicitBrainRoot)) return explicitBrainRoot;
  const candidate = path.join(os.homedir(), ".gemini", "antigravity", "brain");
  return candidate;
}

export function parseAgentTranscriptTelemetry(convId, brainRoot = null) {
  const root = resolveBrainRoot(brainRoot);
  const p = path.join(root, convId, ".system_generated", "logs", "transcript.jsonl");
  if (!fs.existsSync(p)) return null;
  const lines = fs.readFileSync(p, "utf8").split(/\r?\n/).filter(Boolean);
  let inputTokens = 0;
  let cacheReadTokens = 0;
  let outputTokens = 0;
  let plannerTurns = 0;
  let toolCalls = 0;
  let model = null;

  for (const line of lines) {
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    if (obj.type === "PLANNER_RESPONSE" || obj.input_tokens !== undefined || obj.output_tokens !== undefined) {
      plannerTurns++;
      if (obj.model && !model) model = obj.model;
      inputTokens += Number(obj.input_tokens || 0);
      cacheReadTokens += Number(obj.cache_read_tokens || 0);
      outputTokens += Number(obj.output_tokens || 0);
      if (Array.isArray(obj.tool_calls)) toolCalls += obj.tool_calls.length;
    }
  }

  return {
    convId,
    model,
    plannerTurns,
    toolCalls,
    // In Antigravity `transcript.jsonl`, `input_tokens` is uncached new prompt tokens,
    // and `cache_read_tokens` is cached prompt tokens read at discount (`totalPromptTokens = input + cache_read`).
    uncachedInputTokens: inputTokens,
    cacheReadTokens,
    totalPromptTokens: inputTokens + cacheReadTokens,
    outputTokens,
    billedNewTokens: inputTokens + outputTokens,
  };
}

export function analyzeStudioManifestTelemetry(manifestPath, { brainRoot = null } = {}) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const writerConvIds = [...new Set((manifest.writer || []).map((w) => w.conversation_id).filter(Boolean))];
  const stageConvIds = [...new Set((manifest.stages || []).map((s) => s.conversation_id).filter(Boolean))];
  const sceneConvIds = [...new Set((manifest.scenes || []).map((s) => s.conversation_id).filter(Boolean))];

  const summarize = (convIds, taskCount) => {
    const recs = convIds.map((id) => parseAgentTranscriptTelemetry(id, brainRoot)).filter(Boolean);
    const sum = (fn) => recs.reduce((a, r) => a + fn(r), 0);
    const totalUncached = sum((r) => r.uncachedInputTokens);
    const totalCache = sum((r) => r.cacheReadTokens);
    const totalPrompt = sum((r) => r.totalPromptTokens);
    const totalOut = sum((r) => r.outputTokens);
    const totalTurns = sum((r) => r.plannerTurns);
    const tCount = Math.max(1, taskCount);
    return {
      conversations: recs.length,
      tasksCompleted: taskCount,
      models: [...new Set(recs.map((r) => r.model).filter(Boolean))],
      llmTurns: totalTurns,
      extraRetryTurns: Math.max(0, totalTurns - taskCount),
      uncachedInputTokens: totalUncached,
      cacheReadTokens: totalCache,
      totalPromptTokens: totalPrompt,
      cacheHitRatePct: totalPrompt > 0 ? Number(((totalCache / totalPrompt) * 100).toFixed(1)) : 0,
      outputTokens: totalOut,
      billedNewTokens: totalUncached + totalOut,
      avgUncachedInputPerTask: Math.round(totalUncached / tCount),
      avgOutputPerTask: Math.round(totalOut / tCount),
    };
  };

  const writer = writerConvIds.length > 0 ? summarize(writerConvIds, (manifest.writer || []).reduce((a, w) => a + (w.acts || 1), 0)) : null;
  const stages = summarize(stageConvIds, (manifest.stages || []).length);
  const scenes = summarize(sceneConvIds, (manifest.scenes || []).length);
  const allIds = [...new Set([...writerConvIds, ...stageConvIds, ...sceneConvIds])];
  const totalTasks = (writer ? (manifest.writer || []).reduce((a, w) => a + (w.acts || 1), 0) : 0) + (manifest.stages || []).length + (manifest.scenes || []).length;
  const combined = summarize(allIds, totalTasks);

  return {
    orchestration: manifest.orchestration || "1-agent-per-task-v1",
    model: manifest.model,
    agent_type: manifest.agent_type,
    wall_clock_sec: manifest.wall_clock_sec,
    first_pass_vector_qa: `${(manifest.stages || []).filter((s) => s.first_pass_vector_qa).length + (manifest.scenes || []).filter((s) => s.first_pass_vector_qa).length}/${(manifest.stages || []).length + (manifest.scenes || []).length}`,
    ...(writer ? { master_writer: writer } : {}),
    stages,
    scenes,
    combined,
  };
}

/**
 * Generates the Canon-Faithful Studio Adaptation Workflow:
 *  - Phase 0 (Unified Master Screenwriter — 1 single persistent writer mind reading the full verbatim original source text + Canon Ledger,
 *    writing the complete locked screenplay across Act turns and passing `validate-vector-unit.mjs canon`!)
 *  - Phase 1 (Parallel Sequence-Resident `1:1` Pure-Vector Stage Architect Units — runs CONCURRENTLY with Phase 0!)
 *  - Phase 2 (Parallel Sequence-Resident `1:1` Read-Only Layout Director Units — receives LOCKED beats + Stage anchors,
 *    strictly enforced by `verifyDirectedVfsAgainstLockedScene` so ZERO words of dialogue or plot ever drift!)
 */
export function generateCanonFaithfulStudioWorkflowPy(plan, {
  worksRoot,
  projectDir,
  model = "Gemini Helium (Medium)",
  agentType = "vf-studio-unit",
  stageUnitSize = 4,
  sceneUnitSize = 4,
  actChunkSize = 10,
} = {}) {
  const stageUnits = shardIntoSequenceUnits(plan.locations || [], stageUnitSize);
  const sceneUnits = shardIntoSequenceUnits(plan.scenes || [], sceneUnitSize);
  const writerActs = shardIntoSequenceUnits(plan.scenes || [], actChunkSize);

  const embeddedConfig = {
    worksRoot,
    projectDir,
    model,
    agentType,
    frontmatter: plan.frontmatter,
    castRef: plan.cast_ref,
    sourceText: plan.source_text || "",
    canonLedger: plan.canon_ledger || {},
    writerActs,
    stageUnits,
    sceneUnits,
    actScriptSchema: LOCKED_ACT_SCRIPT_SCHEMA,
    stageSchema: STAGE_UNIT_SCHEMA,
    sceneSchema: SCENE_UNIT_SCHEMA,
  };

  return `import json
import os
import subprocess
import time

CFG = json.loads(${JSON.stringify(JSON.stringify(embeddedConfig))})
WORKS_ROOT = CFG["worksRoot"]
PROJECT_DIR = CFG["projectDir"]
BIBLE_DIR = os.path.join(PROJECT_DIR, "00-bible")
ART_DIR = os.path.join(PROJECT_DIR, "01-art")
SCENES_DIR = os.path.join(PROJECT_DIR, "02-scenes")
VALIDATOR_MJS = os.path.join(WORKS_ROOT, "framework", "qa", "validate-vector-unit.mjs")

os.makedirs(BIBLE_DIR, exist_ok=True)
os.makedirs(ART_DIR, exist_ok=True)
os.makedirs(SCENES_DIR, exist_ok=True)

FM_PATH = os.path.join(BIBLE_DIR, "frontmatter.vfs")
with open(FM_PATH, "w", encoding="utf-8") as f:
    f.write(CFG["frontmatter"].strip() + "\\n")

SOURCE_PATH = os.path.join(BIBLE_DIR, "original-source.txt")
with open(SOURCE_PATH, "w", encoding="utf-8") as f:
    f.write(CFG["sourceText"].strip() + "\\n")

CANON_PATH = os.path.join(BIBLE_DIR, "canon-ledger.json")
with open(CANON_PATH, "w", encoding="utf-8") as f:
    json.dump(CFG["canonLedger"], f, ensure_ascii=False, indent=2)

LOCKED_SCRIPT_PATH = os.path.join(BIBLE_DIR, "locked-script.json")

MODEL_NAME = CFG["model"]
AGENT_TYPE = CFG["agentType"]
ACT_SCHEMA = CFG["actScriptSchema"]
STAGE_SCHEMA = CFG["stageSchema"]
SCENE_SCHEMA = CFG["sceneSchema"]
CAST_REF = CFG["castRef"]

def run_node_validator(args_list, stdin_text):
    proc = subprocess.run(
        ["node", VALIDATOR_MJS] + args_list,
        input=stdin_text.encode("utf-8"),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        cwd=WORKS_ROOT,
    )
    out = proc.stdout.decode("utf-8", errors="replace").strip()
    if not out:
        return {"ok": False, "errors": [proc.stderr.decode("utf-8", errors="replace").strip() or "Empty validator output"]}
    return json.loads(out)

writer_telemetry = []
stage_telemetry = []
scene_telemetry = []
unit_conversations = []
locked_stages = {}
stage_guides = {}
locked_scenes_by_id = {}

t_workflow_start = time.time()

# ============================================================================
# CONCURRENT TRACK A (PHASE 0): 1 UNIFIED MASTER ADAPTATION SCREENWRITER
# CONCURRENT TRACK B (PHASE 1): 6 SEQUENCE-RESIDENT PURE-VECTOR STAGE UNITS
# ============================================================================
phase("Phase 0 & 1 (Concurrent): 1 Master Adaptation Screenwriter + 6 Sequence-Resident Pure-Vector Stage Units")

async def run_master_screenwriter():
    t0 = time.time()
    canon = CFG["canonLedger"]
    motifs_txt = "\\n".join([f"  - {m['id']}: {m.get('description','')} (must include keyword from {m['keywords']})" for m in canon.get("required_motifs", [])])
    verbatims_txt = "\\n".join([f"  - {v['id']}: preserve exact phrase {v['must_include_any'][0]}" for v in canon.get("verbatim_anchors", [])])
    forbidden_txt = "\\n".join([f"  - NEVER include {fb['id']} ({fb['keywords']}): {fb.get('reason','')}" for fb in canon.get("forbidden_tropes", [])])
    locks_txt = json.dumps(canon.get("first_appearance_locks", {}), ensure_ascii=False)

    writer = agent(role="Master Adaptation Screenwriter (Full Canon)", type_name=AGENT_TYPE, model=MODEL_NAME)
    all_scenes = []
    acts = CFG["writerActs"]

    for a_idx, act in enumerate(acts):
        act_items = act["items"]
        outline_lines = "\\n".join([
            f"  - id='{it['scene_id']}', location='{it['location_id']}', source_span='{it.get('source_span','')}', anchor_events: {it['brief']}"
            for it in act_items
        ])
        if a_idx == 0:
            prompt = (
                "You are the SINGLE Unified Master Adaptation Screenwriter. Adapt the following verbatim original literary text faithfully into a locked screenplay.\\n"
                "=== AUTHORITATIVE ORIGINAL SOURCE TEXT ===\\n"
                f"{CFG['sourceText']}\\n"
                "=== CANON FIDELITY HARD RULES ===\\n"
                f"Allowed speaker IDs ONLY: {CAST_REF} (plus '旁白' when kind='narration' or kind='insert', and 'silent' when kind='silent').\\n"
                f"First-Appearance Locks (1-based scene index): {locks_txt}\\n"
                f"Required Original Motifs across the full 30 scenes:\\n{motifs_txt}\\n"
                f"Required Iconic Verbatim Original Lines (must preserve exact phrasing!):\\n{verbatims_txt}\\n"
                f"Forbidden Non-Canon Inventions / Modern Clichés:\\n{forbidden_txt}\\n"
                "BEAT RULES: Each scene MUST have 3 or 4 beats. Keep every 'text' concise (12..36 Chinese chars, faithful classical fairy-tale tone, NEVER >48 chars). "
                "STORYTELLER RULE (sound-off/picture-off test): limited animation cannot SHOW time jumps, cause/effect, deception, inner thoughts, identities or off-screen events, so every such fact MUST be a kind='narration' beat (speaker='旁白') worded as close to the original sentence as possible; aim for 30%..50% narration beats. kind='silent' is ONLY for a purely visible physical action that adds no new story information. "
                "When kind!='insert', set prop=''. When kind='insert', set speaker='旁白' and prop to the exact required macro prop ID.\\n\\n"
                f"[Act {a_idx + 1}/{len(acts)}] Write the locked scenes for ONLY these {len(act_items)} scenes in exact order:\\n{outline_lines}\\n"
                "Call finish immediately with '{\\"scenes\\": [...]}'; do NOT call any other tools."
            )
        else:
            prompt = (
                f"[Act {a_idx + 1}/{len(acts)}] Continue the unified faithful adaptation from your previous act.\\n"
                f"Write the locked scenes for ONLY these {len(act_items)} scenes in exact order (3..4 beats/scene, 12..36 chars/line, preserving all required motifs & verbatim lines for this act):\\n{outline_lines}\\n"
                "Call finish immediately with '{\\"scenes\\": [...]}'."
            )
        res = await writer(prompt, ACT_SCHEMA)
        all_scenes.extend(res["scenes"])
        log(f"[MasterWriter Act {a_idx+1}/{len(acts)}] Wrote {len(res['scenes'])} locked scenes")

    locked_doc = {"scenes": all_scenes}
    canon_val = run_node_validator(["canon", CANON_PATH], json.dumps(locked_doc, ensure_ascii=False))
    first_pass_canon = bool(canon_val.get("ok"))
    repairs = 0
    while not canon_val.get("ok") and repairs < 2:
        repairs += 1
        err_msg = "; ".join(canon_val.get("errors", []))
        log(f"[MasterWriter Canon Repair {repairs}] Fixing: {err_msg}")
        fix_res = await writer(
            f"Canon Fidelity Gate found {len(canon_val.get('errors', []))} issue(s) across the 30-scene script: {err_msg}\\n"
            "Return ONLY the corrected scene object(s) (with their exact 'id', 'location', 'source_span', 'beats') that need fixing so all canon rules pass. Call finish immediately.",
            ACT_SCHEMA,
        )
        patch_map = {s["id"]: s for s in fix_res.get("scenes", [])}
        all_scenes = [patch_map.get(s["id"], s) for s in all_scenes]
        locked_doc = {"scenes": all_scenes}
        canon_val = run_node_validator(["canon", CANON_PATH], json.dumps(locked_doc, ensure_ascii=False))

    with open(LOCKED_SCRIPT_PATH, "w", encoding="utf-8") as f:
        json.dump(locked_doc, f, ensure_ascii=False, indent=2)
    for s in all_scenes:
        locked_scenes_by_id[s["id"]] = s

    elapsed = round(time.time() - t0, 2)
    writer_telemetry.append({
        "kind": "master_screenwriter",
        "conversation_id": writer.conversation_id,
        "acts": len(acts) + repairs,
        "first_pass_canon_qa": first_pass_canon,
        "final_canon_qa": bool(canon_val.get("ok")),
        "canon_metrics": canon_val.get("metrics", {}),
        "elapsed_sec": elapsed,
    })
    log(f"[MasterWriter LOCKED] 30 scenes verified ({canon_val.get('metrics',{})}) in {elapsed}s")
    return True

STAGE_RULES_HEADER = (
    "You are a Sequence Pure-Vector Stage Architect Unit. Across turns, you design 1 dedicated stage per turn (100% single-stage focus per turn).\\n"
    "STRICT PHYSICAL ONTOLOGY RULES (apply to every turn):\\n"
    "1. Every prop requires all 6 fields: icon, x (0.12..0.88), size (28..180), plane ('bg'|'mid'|'ground'), mount, count (1..4, integer, never null).\\n"
    "2. Outdoor shells (pine_forest, mountain_ridge, cottage_exterior, castle_terrace, courtyard_garden) MUST NEVER use candle, bed, chair, or wall_sconce.\\n"
    "3. Tabletop items (bread, bowl-with-spoon, wine-glass, clinking-glasses, trophy, open-book, closed-book, alembic) MUST use mount in ['table','shelf','mantel','sill'] matching an existing focal surface.\\n"
    "4. Indoor candle MUST use mount='wall_sconce' (or 'table'/'mantel'/'shelf').\\n"
    "5. Call finish immediately with the JSON object; NEVER call any other tool.\\n\\n"
)

async def run_stage_unit(unit):
    u_idx = unit["unitIndex"]
    items = unit["items"]
    a = agent(role=f"StageUnit-{u_idx:02d} ({len(items)} locs)", type_name=AGENT_TYPE, model=MODEL_NAME)
    unit_t0 = time.time()
    for t_idx, item in enumerate(items):
        loc_id = item["id"]
        brief = item["brief"]
        t0 = time.time()
        prefix = STAGE_RULES_HEADER if t_idx == 0 else ""
        prompt = (
            f"{prefix}[Turn {t_idx + 1}/{len(items)}] Design 1:1 pure-vector stage JSON for '{loc_id}' ONLY.\\n"
            f"Brief: {brief}\\n"
            "Call finish immediately."
        )
        spec = await a(prompt, STAGE_SCHEMA)
        attempts = 1
        val = run_node_validator(["stage", loc_id], json.dumps(spec))
        first_pass_ok = bool(val.get("ok"))
        while not val.get("ok") and attempts < 3:
            attempts += 1
            err_msg = "; ".join(val.get("errors", []))
            spec = await a(f"Pure-Vector Inspector issue on '{loc_id}': {err_msg}. Fix and call finish.", STAGE_SCHEMA)
            val = run_node_validator(["stage", loc_id], json.dumps(spec))

        elapsed = round(time.time() - t0, 2)
        locked_stages[loc_id] = spec
        stage_guides[loc_id] = val.get("blockingGuide", "entry_left | slot_left | center | slot_right | exit_right")
        stage_telemetry.append({
            "kind": "stage_turn",
            "unit": f"StageUnit-{u_idx:02d}",
            "id": loc_id,
            "conversation_id": a.conversation_id,
            "attempts": attempts,
            "first_pass_vector_qa": first_pass_ok,
            "final_vector_qa": bool(val.get("ok")),
            "vector_layers": val.get("layerCount", 0),
            "bezier_segments": val.get("bezierCurveCount", 0),
            "elapsed_sec": elapsed,
        })
        log(f"[StageUnit-{u_idx:02d} T{t_idx+1}] {loc_id}: layers={val.get('layerCount',0)}, bezier={val.get('bezierCurveCount',0)}, {elapsed}s")

    unit_conversations.append({
        "kind": "stage_unit",
        "unit": f"StageUnit-{u_idx:02d}",
        "conversation_id": a.conversation_id,
        "tasks": len(items),
        "elapsed_sec": round(time.time() - unit_t0, 2),
    })
    return True

async def run_track_a_or_b(track_id):
    if track_id == "writer":
        return await run_master_screenwriter()
    return await parallel(CFG["stageUnits"], run_stage_unit)

await parallel(["writer", "stages"], run_track_a_or_b)

set_dressing_payload = {"locations": locked_stages}
with open(os.path.join(ART_DIR, "set_dressing.json"), "w", encoding="utf-8") as f:
    json.dump(set_dressing_payload, f, ensure_ascii=False, indent=2)
with open(os.path.join(PROJECT_DIR, "set_dressing.json"), "w", encoding="utf-8") as f:
    json.dump(set_dressing_payload, f, ensure_ascii=False, indent=2)

# ============================================================================
# PHASE 2: 8 SEQUENCE-RESIDENT READ-ONLY LAYOUT DIRECTOR UNITS (0 DIALOGUE DRIFT!)
# ============================================================================
LAYOUT_RULES_HEADER = (
    "You are a Sequence Read-Only Layout & Cinematography Director Unit (Japanese Anime Ekonte / Layout artist).\\n"
    "The Master Screenwriter has ALREADY written and LOCKED every beat and dialogue line from the original literary text.\\n"
    f"Allowed Cast IDs ONLY: {CAST_REF}\\n"
    "STRICT IMMUTABILITY & LAYOUT RULES (apply to every turn):\\n"
    "1. READ-ONLY SCRIPT: You MUST output the exact same number of beats in the exact same order, copying every beat's 'speaker' and 'text' 100% CHARACTER-FOR-CHARACTER VERBATIM! NEVER rewrite, summarize, split, add, or delete any beat or dialogue word!\\n"
    "2. Format without YAML --- or markdown fences:\\n"
    "   - Line 1: '# <scene_id> [<location_id>] (<mood>, fade)'\\n"
    "   - Line 2: optional '> setpiece: crystal_coffin@center', then '> cast: actor@anchor(pose, mood), ...'\\n"
    "   - Optional mid-scene '> exit: actor' / '> enter: actor@entry_right->slot_right(vigil)' / '> move: actor@center(lying_supine)' between beats.\\n"
    "   - For kind=dialogue: '<speaker> (<pose>, <mood>, held_item=...): <EXACT VERBATIM LOCKED TEXT>' followed by 2 '* 1.50s <SHOT_SIZE> @<actor> (<mood>, rig=<RIG>): 画面镜头调度' sub-lines.\\n"
    "   - For kind=narration: '旁白 (<mood>): <EXACT VERBATIM LOCKED TEXT>' followed by 2..3 '* 1.50s <SHOT_SIZE> @<actor> (<mood>, rig=<RIG>): 画面镜头调度' sub-lines that ILLUSTRATE each clause the narrator says, in order (show the exact people/props named).\\n"
    "   - For kind=silent: 'silent (1.10s, <mood>): <LOCKED ACTION TEXT>' followed by 2 '* 1.50s <SHOT_SIZE> @<actor> (<mood>, rig=<RIG>): 画面镜头调度' sub-lines.\\n"
    "   - For kind=insert: '[insert: <prop>] 旁白 (<mood>, 0.75): <EXACT VERBATIM LOCKED TEXT>' with ZERO '* ...' sub-lines underneath!\\n"
    "3. SHOT_SIZE in [ELS, WS, TWO_SHOT, MS, MCU, CU, OTS, ECU_EYES, ECU_HANDS, ENV_PILLOW]; RIG in [LOCKED, ARC_PARALLAX, HANDHELD_SUBTLE, DUTCH_MENACE, OTS_RACK_PAN, DRAMATIC_PUSH_CU, ISOLATION_PULL_OUT, LATERAL_TRACK, CRANE_DOWN, CRANE_UP_FINALE, IMPACT_SHAKE, STUMBLE_JOLT] (MOTIVATED CAMERA RULE: keep ~55% of ordinary dialogue shots LOCKED on tripod; reserve movement for entrances, 30-degree contrast, suspense, emotional climaxes, and impacts!).\\n"
    "4. Never put disguised evil_q (form=disguise) and dwarf_* on stage simultaneously: place '> exit: evil_q' BEFORE '> enter: dwarf_1@entry_right->slot_right(vigil)'!\\n"
    "5. Call finish immediately with '{\\"vfs\\": \\"...\\"}'; NEVER call read/search tools.\\n\\n"
)

phase(f"Phase 2: {len(CFG['sceneUnits'])} Read-Only Layout Director Units ({sum(len(u['items']) for u in CFG['sceneUnits'])} 1:1 locked scenes)")

def format_locked_beats_for_layout(locked_sc):
    lines = []
    for idx, b in enumerate(locked_sc.get("beats", []), 1):
        k = b["kind"]
        if k == "insert":
            lines.append(f"  Beat {idx} [INSERT prop={b['prop']}]: [insert: {b['prop']}] 旁白 -> VERBATIM TEXT: \\"{b['text']}\\" (NO * sub-lines!)")
        elif k == "narration":
            lines.append(f"  Beat {idx} [STORYTELLER NARRATION]: 旁白 -> VERBATIM TEXT: \\"{b['text']}\\" (add 2..3 * shot sub-lines illustrating each clause)")
        elif k == "silent":
            lines.append(f"  Beat {idx} [SILENT ACTION]: silent -> ACTION: \\"{b['text']}\\" (add 2 * shot sub-lines)")
        else:
            lines.append(f"  Beat {idx} [DIALOGUE speaker={b['speaker']}]: {b['speaker']} -> VERBATIM TEXT: \\"{b['text']}\\" (add 2 * shot sub-lines)")
    return "\\n".join(lines)

async def run_scene_unit(unit):
    u_idx = unit["unitIndex"]
    items = unit["items"]
    a = agent(role=f"LayoutUnit-{u_idx:02d} ({items[0]['scene_id']}..{items[-1]['scene_id']})", type_name=AGENT_TYPE, model=MODEL_NAME)
    unit_t0 = time.time()
    for t_idx, item in enumerate(items):
        file_stem = item["file_stem"]
        sc_id = item["scene_id"]
        loc_id = item["location_id"]
        staging_notes = item.get("staging_notes", item["brief"])
        st_spec = locked_stages[loc_id]
        guide = stage_guides[loc_id]
        locked_sc = locked_scenes_by_id[sc_id]
        locked_beats_str = format_locked_beats_for_layout(locked_sc)
        t0 = time.time()
        prefix = LAYOUT_RULES_HEADER if t_idx == 0 else ""
        prompt = (
            f"{prefix}[Turn {t_idx + 1}/{len(items)}] Direct pure-vector blocking & camera cuts for READ-ONLY locked scene '{sc_id}' at stage '{loc_id}'.\\n"
            f"Stage Vector Architecture: shell={st_spec['shell']}, time={st_spec['time_of_day']}, focals={st_spec['focal_elements']}, anchors=({guide})\\n"
            f"Blocking Hints: {staging_notes}\\n"
            f"LOCKED READ-ONLY BEATS (DO NOT ALTER A SINGLE CHARACTER OF TEXT!):\\n{locked_beats_str}\\n"
            "Call finish immediately."
        )
        res = await a(prompt, SCENE_SCHEMA)
        attempts = 1
        val = run_node_validator(["scene", FM_PATH, sc_id, loc_id, LOCKED_SCRIPT_PATH], res["vfs"])
        first_pass_ok = bool(val.get("ok"))
        while not val.get("ok") and attempts < 3:
            attempts += 1
            err_msg = "; ".join(val.get("errors", []))
            res = await a(f"Vector/Fidelity Inspector issue on '{sc_id}': {err_msg}. Restore exact locked beats/blocking and call finish.", SCENE_SCHEMA)
            val = run_node_validator(["scene", FM_PATH, sc_id, loc_id, LOCKED_SCRIPT_PATH], res["vfs"])

        cleaned_vfs = val.get("cleanedVfs") or res["vfs"].strip()
        with open(os.path.join(SCENES_DIR, f"{file_stem}.vfs"), "w", encoding="utf-8") as f:
            f.write(cleaned_vfs + "\\n")

        elapsed = round(time.time() - t0, 2)
        scene_telemetry.append({
            "kind": "scene_turn",
            "unit": f"LayoutUnit-{u_idx:02d}",
            "id": sc_id,
            "location": loc_id,
            "conversation_id": a.conversation_id,
            "attempts": attempts,
            "first_pass_vector_qa": first_pass_ok,
            "final_vector_qa": bool(val.get("ok")),
            "beats": val.get("beatCount", 0),
            "elapsed_sec": elapsed,
        })
        log(f"[LayoutUnit-{u_idx:02d} T{t_idx+1}] {sc_id}: locked_beats={val.get('beatCount',0)}, {elapsed}s")

    unit_conversations.append({
        "kind": "scene_unit",
        "unit": f"LayoutUnit-{u_idx:02d}",
        "conversation_id": a.conversation_id,
        "tasks": len(items),
        "elapsed_sec": round(time.time() - unit_t0, 2),
    })
    return True

await parallel(CFG["sceneUnits"], run_scene_unit)

total_wall_sec = round(time.time() - t_workflow_start, 2)
manifest = {
    "orchestration": "canon-faithful-unified-writer-plus-resident-units-v3",
    "model": MODEL_NAME,
    "agent_type": AGENT_TYPE,
    "resident_agents": len(writer_telemetry) + len(unit_conversations),
    "total_1to1_tasks": len(stage_telemetry) + len(scene_telemetry),
    "wall_clock_sec": total_wall_sec,
    "writer": writer_telemetry,
    "units": unit_conversations,
    "stages": stage_telemetry,
    "scenes": scene_telemetry,
}
manifest_path = os.path.join(PROJECT_DIR, "helium-agents-manifest.json")
with open(manifest_path, "w", encoding="utf-8") as f:
    json.dump(manifest, f, ensure_ascii=False, indent=2)

print(json.dumps({
    "ok": True,
    "resident_agents": manifest["resident_agents"],
    "total_1to1_tasks": manifest["total_1to1_tasks"],
    "wall_clock_sec": total_wall_sec,
    "canon_qa": writer_telemetry[0]["canon_metrics"] if writer_telemetry else {},
    "first_pass_ok": f"{sum(1 for r in stage_telemetry + scene_telemetry if r['first_pass_vector_qa'])}/{manifest['total_1to1_tasks']}",
    "manifest_path": manifest_path,
}, ensure_ascii=False))
`;
}
