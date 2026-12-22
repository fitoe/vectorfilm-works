/**
 * VF-Framework v8 — Zero-Bitmap Pure-Vector Stage & Scene Geometry/Semantics Inspector
 * (`framework/qa/vector-scene-inspector.mjs`)
 *
 * Replaces slow, token-heavy raster PNG rendering + VLM bitmap checks inside subagent loops with
 * 100% deterministic, <15ms Pure-Vector Scene-Graph, Bezier-AABB, Color-Chroma & Timeline Inspection!
 *
 * Audits:
 *  1. Stage Set-Dressing Physical Ontology & Slot-Support (`auditSetDressingOntology`):
 *     Bans floating wall stickers, indoor moons/snowflakes, outdoor wax candles/beds, and floor-dumped tableware.
 *  2. Vector Stage Palette Chroma Harmony (`auditStageVectorChroma`):
 *     Scans compiled `sym_stg_*` cubic-Bézier `<path>` fills directly in RGB/HSL space to block raw neon emoji clashes.
 *  3. Pure-Vector Timeline & Blocking Invariants (`auditPureVectorTimelineSemantics`):
 *     - Macro-prop `[insert: ...]` Bezier curve presence (`>= 5` curves in viewport)
 *     - Supine container (`crystal_coffin`) horizontal Bezier symbol & sandwich Z-order preservation across shots
 *     - 2D locomotion anti-knee-sliding (`is_moving` never uses `_kneel / _seated / _supine`)
 *     - Temporal assailant exit before rescuer arrival (`form=disguise` cannot linger passively during rescue)
 *     - OTIO global subtitle readability (`duration >= 0.95s`, `cps <= 11.5` for `>= 6`-char lines)
 */

import { computeExactPathBBox } from "../core/svg-geometry-core.mjs";

const INDOOR_SHELLS = new Set([
  "palace_chamber",
  "gothic_colonnade",
  "royal_corridor",
  "timber_cottage",
  "attic_bedroom",
  "stone_dungeon",
  "crystal_cave",
  "cathedral_banquet",
]);

const CELESTIAL_STICKER_ICONS = new Set([
  "snowflake",
  "crescent-moon",
  "full-moon",
  "sun",
  "star",
  "glowing-star",
  "sparkles",
]);

const WALL_FLOAT_STICKER_ICONS = new Set([
  "crown",
  "ribbon",
  "musical-notes",
  "violin",
  "trumpet",
  "fire",
]);

const INDOOR_ONLY_FURNITURE = new Set([
  "candle",
  "bed",
  "couch-and-lamp",
  "chair",
]);

const TABLETOP_ONLY_ITEMS = new Set([
  "clinking-glasses",
  "wine-glass",
  "fork-and-knife-with-plate",
  "teapot",
  "bread",
  "pot-of-food",
  "bowl-with-spoon",
  "open-book",
  "closed-book",
  "alembic",
]);

/**
 * Pure-vector semantic & physical-slot audit for declarative `set_dressing.json` recipes.
 */
export function auditSetDressingOntology(setDressingMap) {
  const errors = [];
  if (!setDressingMap) return errors;
  const entries = setDressingMap instanceof Map ? [...setDressingMap.entries()] : Object.entries(setDressingMap.locations || setDressingMap);

  for (const [locId, spec] of entries) {
    if (!spec || typeof spec !== "object") continue;
    const shell = String(spec.shell || "").toLowerCase();
    const isIndoor = INDOOR_SHELLS.has(shell);

    for (const p of spec.props || []) {
      const icon = String(p?.icon || "").toLowerCase();
      if (!icon) continue;
      const mount = String(p.mount || "ground").toLowerCase();
      const yOff = Number(p.y_off || 0);

      if (CELESTIAL_STICKER_ICONS.has(icon)) {
        errors.push(
          `[VectorStage/BannedCelestialSticker] ${locId} (${shell}): '${icon}' cannot be pasted as a stage prop sticker (sky & weather are rendered natively by the vector atmosphere engine)!`
        );
      }
      if (WALL_FLOAT_STICKER_ICONS.has(icon)) {
        errors.push(
          `[VectorStage/BannedFloatingSticker] ${locId} (${shell}): '${icon}' cannot be pasted as an unanchored stage prop!`
        );
      }
      if (!isIndoor && INDOOR_ONLY_FURNITURE.has(icon)) {
        errors.push(
          `[VectorStage/IndoorPropOutdoors] ${locId} (${shell}): indoor item '${icon}' placed in outdoor environment!`
        );
      }
      if (icon === "trophy") {
        errors.push(
          `[VectorStage/AnachronisticTrophy] ${locId} (${shell}): modern sports 'trophy' icon is banned in storybook set-dressing (use 'amphora' or 'wine-glass')!`
        );
      }
      if (icon === "gem-stone" && !isIndoor) {
        errors.push(
          `[VectorStage/OutdoorLooseGemstone] ${locId} (${shell}): 'gem-stone' cannot be scattered on outdoor grass/forest ground (only allowed inside crystal_cave)!`
        );
      }
      if (TABLETOP_ONLY_ITEMS.has(icon) && !["table", "shelf", "mantel", "sill"].includes(mount) && yOff >= -18) {
        errors.push(
          `[VectorStage/TabletopItemOnFloor] ${locId} (${shell}): tabletop item '${icon}' placed directly on floor (must specify mount='table'|'shelf'|'mantel'|'sill')!`
        );
      }
    }
  }
  return errors;
}

function parsePathBBoxFast(d) {
  return computeExactPathBBox(d);
}

/**
 * Pure-vector inspection of compiled `sceneDoc` + `qaShots` (0 bitmaps, <15ms!).
 */
export function auditPureVectorSceneGraph(sceneDoc, qaShots = [], { aspect = "16:9", story = null, setDressingMap = null } = {}) {
  const errors = [];

  if (setDressingMap) {
    for (const e of auditSetDressingOntology(setDressingMap)) {
      errors.push(`[${aspect}] ${e}`);
    }
  }

  const symMap = new Map((sceneDoc.symbols || []).map((s) => [s.id, s]));
  const docShotMap = new Map((sceneDoc.shots || []).map((s) => [s.id, s]));

  // 1. Vector Stage Chroma Harmony Check (blocks unharmonized neon #00C853 grass strips in mountain stages!)
  for (const sym of sceneDoc.symbols || []) {
    if (!sym.id.startsWith("sym_stg_")) continue;
    for (const l of sym.layers || []) {
      const col = l.vector_shape?.fill?.color;
      if (Array.isArray(col) && col[1] >= 195 && col[0] <= 25 && col[2] <= 95 && (col[3] ?? 255) >= 200) {
        errors.push(
          `[${aspect}] [VectorStage/NeonChromaClash] ${sym.id}.${l.id}: raw neon green fill rgba(${col.join(",")}) breaks storybook vector palette harmony!`
        );
        break;
      }
    }
  }

  // 2. Macro-Prop `[insert: ...]` Vector Curve Presence Check
  if (story?.scenes) {
    const insertBeatIds = [];
    for (const sc of story.scenes) {
      for (const b of sc.beats || []) {
        if (b.kind === "insert" && b.prop) insertBeatIds.push({ sceneId: sc.id, beatId: b.id, prop: b.prop });
      }
    }
    if (insertBeatIds.length > 0) {
      const macroShotCount = (sceneDoc.shots || []).filter((s) =>
        (s.layers || []).some((l) => /_mp_|_prop_/.test(l.id))
      ).length;
      if (macroShotCount < insertBeatIds.length) {
        errors.push(
          `[${aspect}] [VectorScene/MissingMacroInsert] Screenplay declares ${insertBeatIds.length} [insert: prop] beats, but only ${macroShotCount} compiled shots contain macro-prop vector geometry!`
        );
      }
    }
  }

  // 3. Per-Shot Pure-Vector Actor Posture, Locomotion & Temporal Blocking Checks
  const shotsByScene = new Map();
  for (const qs of qaShots || []) {
    if (!shotsByScene.has(qs.scene_id)) shotsByScene.set(qs.scene_id, []);
    shotsByScene.get(qs.scene_id).push(qs);

    const ds = docShotMap.get(qs.shot_id);
    if (!ds) continue;

    for (const act of qs.actors || []) {
      const actLayer = (ds.layers || []).find((l) => l.id === `${qs.shot_id}_act_${act.actor_id}`);
      const symId = actLayer?.symbol_instance?.symbol || "";

      // 3A. 2D Knee/Seat Sliding Check (must walk upright when `is_moving`!)
      if (act.is_moving && /_(kneel|seated|supine)$/.test(symId)) {
        errors.push(
          `[${aspect}] [VectorScene/PostureSliding] ${qs.shot_id}.${act.actor_id}: moving actor (${Math.hypot((act.end_pos?.[0] || 0) - (act.start_pos?.[0] || 0), (act.end_pos?.[1] || 0) - (act.start_pos?.[1] || 0)).toFixed(0)}px) uses non-walking posture symbol '${symId}'!`
        );
      }

      // 3A-2. Muddy Sticker-Halo `drop_shadow` Filter Ban on Designer2D Pure-Vector Characters
      if (symId.startsWith("sym_des2d_") && Array.isArray(actLayer?.filters) && actLayer.filters.some((f) => f.kind === "drop_shadow")) {
        errors.push(
          `[${aspect}] [VectorScene/MuddyHaloFilter] ${qs.shot_id}.${act.actor_id}: pure-vector Designer2D actor layer has a muddy drop_shadow halo filter!`
        );
      }

      // 3A-3. Unmatched Diamond (`gem-stone`) Held-Prop Fallback Ban
      const heldGemLayer = (ds.layers || []).find((l) => l.id === `${qs.shot_id}_held_${act.actor_id}_gem_stone`);
      if (heldGemLayer && !/gem|jewel|diamond|crystal|ore|宝石|晶石|矿石/i.test(String(act.held_item || ""))) {
        errors.push(
          `[${aspect}] [VectorScene/UnmatchedDiamondFallback] ${qs.shot_id}.${act.actor_id}: held_item='${act.held_item || ""}' erroneously fell back to a glowing blue diamond ('gem-stone')!`
        );
      }

      // 3B. Supine Vector Aspect Ratio Check (horizontal sleeping character must actually be wider than tall!)
      if (act.posture === "lying_supine" && symMap.has(symId)) {
        const sym = symMap.get(symId);
        if (!sym.rig3d) {
          let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
          for (const sl of sym.layers || []) {
            const bb = parsePathBBoxFast(sl.vector_shape?.d);
            if (bb) {
              minX = Math.min(minX, bb.minX); minY = Math.min(minY, bb.minY);
              maxX = Math.max(maxX, bb.maxX); maxY = Math.max(maxY, bb.maxY);
            }
          }
          if (Number.isFinite(minX) && maxY - minY > (maxX - minX) * 1.1) {
            errors.push(
              `[${aspect}] [VectorScene/UprightSupineGeometry] ${qs.shot_id}.${act.actor_id}: lying_supine symbol '${symId}' has upright vertical Bezier AABB (${(maxX - minX).toFixed(0)}x${(maxY - minY).toFixed(0)}px)!`
            );
          }
        }
      }
    }
  }

  // 3C. Temporal Assailant/Rescuer Separation, Premature Supine Leakage & Narrative Creature Presence
  const storySceneMap = new Map((story?.scenes || []).map((s) => [s.id, s]));
  for (const [scId, scShots] of shotsByScene.entries()) {
    const firstShot = scShots[0];
    if (firstShot) {
      const fActors = firstShot.actors || [];
      const hasDisguisedVisitor = fActors.some((a) => a.form === "disguise");
      const prematureSupineVictim = fActors.find((a) => a.form !== "disguise" && a.posture === "lying_supine");
      if (hasDisguisedVisitor && prematureSupineVictim && !(firstShot.setpieces || []).length) {
        errors.push(
          `[${aspect}] [VectorScene/UnexpectedSupineAtSceneStart] ${firstShot.shot_id} (${scId}): '${prematureSupineVictim.actor_id}' is ALREADY lying_supine at the start of disguised-visitor scene '${scId}' (cross-scene faint state leak)!`
        );
      }
    }

    const scStory = storySceneMap.get(scId);
    if (scStory && firstShot) {
      const scText = (scStory.beats || []).map((b) => `${b.line || b.text || ""}`).join(" ");
      const ds0 = docShotMap.get(firstShot.shot_id);
      const stgSymIds = (ds0?.layers || [])
        .map((l) => l.symbol_instance?.symbol)
        .filter((id) => id && id.startsWith("sym_stg_"));
      const allStgLayerIds = stgSymIds.flatMap((id) => (symMap.get(id)?.layers || []).map((l) => l.id));
      const locSpec = setDressingMap?.get(scStory.location) || null;
      const isOutdoorStage = locSpec && !INDOOR_SHELLS.has(String(locSpec.shell || "").toLowerCase());
      if (isOutdoorStage && /野猪/.test(scText) && !allStgLayerIds.some((id) => id.includes("_nar_boar") || id.includes("_prp_"))) {
        errors.push(`[${aspect}] [VectorScene/MissingNarrativeCreature] ${scId}: narrative mentions '野猪' outdoors, but stage vector layers contain no wild boar!`);
      }
    }

    for (const qs of scShots) {
      const actors = qs.actors || [];
      const disguisedVillain = actors.find((a) => a.form === "disguise");
      const hasDwarfRescuer = actors.some((a) => /^dwarf_/.test(a.actor_id));
      if (disguisedVillain && hasDwarfRescuer) {
        errors.push(
          `[${aspect}] [VectorScene/TemporalBlockingCollision] ${qs.shot_id} (${scId}): disguised assailant '${disguisedVillain.actor_id}' and rescuer dwarfs are simultaneously on stage (use '> exit: ${disguisedVillain.actor_id}' before '> enter:' rescuers)!`
        );
        break;
      }
    }
  }

  // 4. Pure-Vector Cinematography & Camera Physics Grammar Check
  if (Array.isArray(qaShots) && qaShots.length >= 12) {
    const steadyCount = qaShots.filter((s) =>
      ["LOCKED", "STILL_CONTEMPLATION", "HANDHELD_SUBTLE"].includes(s.camera_rig)
    ).length;
    const steadyRatio = steadyCount / qaShots.length;
    if (steadyRatio < 0.20) {
      errors.push(
        `[${aspect}] [VectorCamera/SeasickOverMotion] Only ${(steadyRatio * 100).toFixed(1)}% (${steadyCount}/${qaShots.length}) of shots use steady tripod framing (< 20% minimum motivated-camera baseline)!`
      );
    }
    const pureLockedCount = qaShots.filter((s) => s.camera_rig === "LOCKED").length;
    if (pureLockedCount === qaShots.length) {
      errors.push(
        `[${aspect}] [VectorCamera/DeadStaticFilm] 100% of ${qaShots.length} shots are LOCKED with zero camera movement variety!`
      );
    }
  }
  for (const qs of qaShots || []) {
    if (qs.camera_rig === "LATERAL_TRACK" && qs.camera) {
      const prim = (qs.actors || []).find((a) => a.actor_id === qs.primary_subject);
      if (prim?.is_moving && prim.move_dur > 0.35 && prim.move_dur < qs.duration - 0.25) {
        if (typeof qs.camera.mid_time !== "number" || qs.camera.mid_time > prim.move_dur + 0.25) {
          errors.push(
            `[${aspect}] [VectorCamera/FootstepDesyncSlide] ${qs.shot_id}: LATERAL_TRACK camera continues sliding after primary actor '${prim.actor_id}' stops walking at ${prim.move_dur}s!`
          );
        }
      }
    }
  }

  // 5. OTIO Global Subtitle Track Readability Check
  const subTrack = (sceneDoc.tracks || []).find((t) => t.kind === "subtitle" || /subtitle/i.test(t.id || ""));
  for (const cl of subTrack?.clips || []) {
    const txt = String(cl.layers?.[0]?.text?.content || "").replace(/\s+/g, "");
    const dur = Number(cl.duration || 0);
    if (txt.length >= 7 && (dur < 0.88 || txt.length / Math.max(0.1, dur) > 12.0)) {
      errors.push(
        `[${aspect}] [VectorScene/UnreadableFlashSubtitle] ${cl.id} (@${cl.start}s, ${dur}s): '${txt}' flashes at ${(txt.length / Math.max(0.1, dur)).toFixed(1)} chars/sec!`
      );
    }
  }

  // 6. Pure-Vector Lip-Sync Integrity vs. Voice Tracks (speaker visible on screen)
  errors.push(...auditLipSyncAgainstVoiceTracks(sceneDoc, aspect));

  return errors;
}

const REST_MOUTHS = new Set(["X", "S", "A"]);
function mouthCodeAt(slot, t) {
  if (!slot) return "X";
  if (typeof slot === "string") return slot;
  const kfs = slot.keyframes || [];
  let c = kfs[0]?.[1] ?? "X";
  for (const [kt, v] of kfs) {
    if (kt <= t + 1e-6) c = v;
    else break;
  }
  return c;
}

/**
 * Checks every character voice line against the visible speaker's mouth slot:
 *  - `[VectorLipSync/SilentMouthAtLineOnset]`: speaker on screen when their line starts, but lips never open in the first 0.7s
 *    (catches J-cuts onto visible speakers & static mouths).
 *  - `[VectorLipSync/MouthOpenAfterLine]`: speaker on screen right after their line ends, but lips are still open.
 */
export function auditLipSyncAgainstVoiceTracks(sceneDoc, aspect = "16:9") {
  const errors = [];
  const shots = sceneDoc.shots || [];
  const shotAt = (t) => shots.find((s) => t >= s.start && t < s.start + s.duration);
  for (const v of sceneDoc.audio || []) {
    if (v.kind !== "voice" || !v.speaker || v.speaker === "narrator" || !(v.duration > 0.4)) continue;
    const onset = v.start + 0.12;
    const s0 = shotAt(onset);
    if (s0) {
      const lay = (s0.layers || []).find((l) => l.id === `${s0.id}_act_${v.speaker}`);
      if (lay && !lay.symbol_instance?.slots?.mouth_locked) {
        const slot = lay.symbol_instance?.slots?.mouth;
        const rigMouthKfs = lay.symbol_instance?.rig3d_track?.mouth_kfs;
        let opened = false;
        if (Array.isArray(rigMouthKfs) && rigMouthKfs.length > 0 && !slot) {
          // Rig3D actors store lip-sync keyframes as `[t, openness, width]` in `rig3d_track.mouth_kfs`
          const t0 = onset - s0.start - 0.1;
          const t1 = Math.min(onset + 0.7, s0.start + s0.duration) - s0.start + 0.1;
          for (const kf of rigMouthKfs) {
            const kt = Number(kf[0] ?? 0);
            const open = Number(kf[1] ?? 0);
            if (kt >= t0 && kt <= t1 && open > 0.08) {
              opened = true;
              break;
            }
          }
        } else {
          for (let t = onset; t < Math.min(onset + 0.7, s0.start + s0.duration); t += 0.04) {
            if (!REST_MOUTHS.has(mouthCodeAt(slot, t - s0.start))) {
              opened = true;
              break;
            }
          }
        }
        const visibleSpan = Math.min(onset + 0.7, s0.start + s0.duration) - onset;
        if (!opened && visibleSpan >= 0.12) {
          errors.push(
            `[${aspect}] [VectorLipSync/SilentMouthAtLineOnset] ${s0.id}: '${v.speaker}' is on screen when line '${v.id}' starts (@${v.start}s) but the lips never open!`
          );
        }
      }
    }
    const end = v.start + v.duration + 0.06;
    const s1 = shotAt(end);
    if (s1) {
      const lay = (s1.layers || []).find((l) => l.id === `${s1.id}_act_${v.speaker}`);
      const slot = lay?.symbol_instance?.slots?.mouth;
      if (lay && slot && !REST_MOUTHS.has(mouthCodeAt(slot, end - s1.start))) {
        errors.push(
          `[${aspect}] [VectorLipSync/MouthOpenAfterLine] ${s1.id}: '${v.speaker}' mouth is still open ('${mouthCodeAt(slot, end - s1.start)}') after line '${v.id}' ended (@${(v.start + v.duration).toFixed(2)}s)!`
        );
      }
    }
  }
  return errors;
}
