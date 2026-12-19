/**
 * VF-Cinema Compiler Backend v2.0 (12-Module Studio Pipeline)
 *
 * Modules:
 *  1. AssetResolver (stage://, cast://, audio://, project:// + manifest.lock.json)
 *  2. Color Script & LookDev (hierarchical grading + $color.* tokens)
 *  3. Dynamic Audio Mixer (multi-bus, sidechain auto-ducking, spatial pan, EBU R128)
 *  4. Layered Animation & StateMachine (Base+Override+Additive + retargeting + v0.4.0 state_machines)
 *  5. Cinematography Solver & DP Continuity Linter (180° axis, 30° jump cut, eyeline, lead room)
 *  6. Script Supervisor Continuity Ledger (cross-shot prop/status/exit audit)
 *  7. X-Sheet Timing & 12-Principles (On-2s/On-3s stepped hold, anticipation/overshoot, 50ms lip-sync pre-roll)
 *  8. DAW Beat Grid & Snap-to-Beat editorial alignment
 *  9. Multi-Aspect Smart Reframe (16:9 / 9:16 / 1:1 / 2.39:1)
 * 10. Netflix Timed Text Subtitles (.srt / .vtt + balanced 2-line + 2-frame shot-change snap) & Locale Packs
 * 11. Dailies Contact Sheet & Visual QA (cinema/lib/contact-sheet.mjs)
 * 12. Incremental Shot Render Graph & NLE Exchange (.otio / .fcpxml)
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { AssetResolver } from "./asset-resolver.mjs";
import { lintCinemaProject } from "./continuity-linter.mjs";
import { solveCamera } from "./cinematography-solver.mjs";
import { validateColorScript, resolveShotLook, expandColorTokens } from "./color-script.mjs";
import { buildAudioMixPlan } from "./audio-mixer.mjs";
import { resolveLayeredClip, buildActorStateMachine } from "./animation-layers.mjs";
import { quantizeClipHold, applyLipSyncPreRoll, applyMovePrinciples } from "./xsheet-timing.mjs";
import { resolveMusicalTiming } from "./beat-grid.mjs";
import { getAspectProfile, reframeCamera, buildResponsiveSubtitleLayers } from "./smart-reframe.mjs";
import { applyLocalePack, balanceSubtitleLines, buildBroadcastSubtitles } from "./localization.mjs";
import { loadStageTracedSymbols } from "./art-pipeline.mjs";
import { compileSemanticStage } from "./set-library.mjs";
import { getAllUnifiedSymbols, STORYBOOK_MG_ANIMATIONS, unifiedActorLayer } from "../../packs/motion-graphics-kit/storybook-mg.mjs";

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function deepMerge(target, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return patch;
  const out = { ...target };
  for (const [k, v] of Object.entries(patch)) {
    if (v && typeof v === "object" && !Array.isArray(v) && out[k] && typeof out[k] === "object" && !Array.isArray(out[k])) {
      out[k] = deepMerge(out[k], v);
    } else {
      out[k] = deepClone(v);
    }
  }
  return out;
}

function round2(n) {
  return Number(n.toFixed(2));
}

function loadVisemesFromRef(visemesFrom, resolver, baseDir) {
  if (!visemesFrom?.file || !visemesFrom?.audio_id) return null;
  const rec = resolver.resolve(visemesFrom.file, { fromDir: baseDir, expectedKind: "visemes" });
  if (!rec.exists) return null;
  const doc = JSON.parse(fs.readFileSync(rec.absPath, "utf8"));
  const found = (doc.audio || []).find((a) => a.id === visemesFrom.audio_id);
  return found?.visemes || null;
}

function resolveStageForShot(stage, variantName, shotId, colorTokens, stageSymbolCache = null) {
  const variantKey = variantName || stage.default_variant || "default";
  const variant = variantName ? stage.variants?.[variantName] : stage.default_variant ? stage.variants?.[stage.default_variant] : null;
  const hideSet = new Set(variant?.hide_layers || []);
  const overrides = variant?.layer_overrides || {};

  const expanded = [];
  for (const rawLayer of stage.layers || []) {
    if (hideSet.has(rawLayer.id)) continue;
    let l = deepClone(rawLayer);
    if (overrides[l.id]) l = deepMerge(l, overrides[l.id]);
    delete l.plane;
    expanded.push(expandColorTokens(l, colorTokens));
  }

  for (const extra of variant?.extra_layers || []) {
    const l = deepClone(extra);
    delete l.plane;
    expanded.push(expandColorTokens(l, colorTokens));
  }

  // Deduplicate static/animated vector_shape stage planes into reusable Symbols (cuts JSON size 65-80%!)
  const layers = [];
  if (stageSymbolCache) {
    const buckets = new Map();
    for (const l of expanded) {
      if (!l.vector_shape || l.particles || l.god_rays || l.fx || l.screen_space) {
        l.id = `${shotId}_${l.id}`;
        layers.push(l);
        continue;
      }
      const z = l.transform?.z ?? 0;
      const px = l.parallax ?? 1;
      // Preserve exact z-layering relative to actors (z=6..12) and washes (z=20)
      const band = z >= 25 ? "fg" : z >= 18 ? "wash" : z >= -10 ? "play" : z >= -20 ? "mid" : "far";
      const bandZ = band === "fg" ? 30 : band === "wash" ? 20 : band === "play" ? -1 : band === "mid" ? -11 : -22;
      const key = `${stage.id || "stage"}__${variantKey}__${band}__p${Math.round(px * 100)}`;
      if (!buckets.has(key)) buckets.set(key, { key, bandZ, px, items: [] });
      buckets.get(key).items.push(l);
    }
    for (const b of buckets.values()) {
      const symId = `stgsym_${b.key.replace(/[^a-zA-Z0-9_]+/g, "_")}`;
      if (!stageSymbolCache.has(symId)) {
        stageSymbolCache.set(symId, {
          id: symId,
          duration: 4,
          layers: b.items,
        });
      }
      layers.push({
        id: `${shotId}_${symId}`,
        parallax: b.px,
        symbol_instance: { symbol: symId },
        transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: b.bandZ },
      });
    }
  } else {
    for (const l of expanded) {
      l.id = `${shotId}_${l.id}`;
      layers.push(l);
    }
  }

  const background = variant?.background || stage.background || [14, 20, 40, 255];
  const postProcess = variant?.post_process ? deepClone(variant.post_process) : null;
  return { layers, background, postProcess };
}

function resolveActorFacing(block, stage, blockingMap) {
  const mk = stage.marks[block.mark];
  if (block.facing) return block.facing;
  if (block.look_at) {
    let targetX = null;
    if (blockingMap.has(block.look_at)) {
      const otherMk = stage.marks[blockingMap.get(block.look_at).mark];
      if (otherMk) targetX = otherMk.pos[0];
    } else if (stage.props?.[block.look_at]) {
      targetX = stage.props[block.look_at].center[0];
    } else if (stage.marks?.[block.look_at]) {
      targetX = stage.marks[block.look_at].pos[0];
    }
    if (targetX !== null) return targetX >= mk.pos[0] ? "right" : "left";
  }
  return mk.facing || "right";
}

export function loadCinemaBundle(shootPath, { outputDir = null, localePath = null } = {}) {
  const absShoot = path.resolve(shootPath);
  const baseDir = path.dirname(absShoot);
  const resolver = new AssetResolver({ projectDir: baseDir, outputDir });
  const shoot = JSON.parse(fs.readFileSync(absShoot, "utf8"));

  const beatsRec = resolver.resolve(shoot.beats_ref, { fromDir: baseDir, expectedKind: "beats" });
  const rawBeats = JSON.parse(fs.readFileSync(beatsRec.absPath, "utf8"));
  const loc = applyLocalePack(rawBeats, localePath);
  const beats = loc.beats;

  let colorScript = null;
  if (shoot.colorscript_ref) {
    const csRec = resolver.resolve(shoot.colorscript_ref, { fromDir: baseDir, expectedKind: "colorscript" });
    colorScript = JSON.parse(fs.readFileSync(csRec.absPath, "utf8"));
  }

  const stages = {};
  const rawSdlStages = {};
  for (const [sid, uri] of Object.entries(shoot.stages || {})) {
    const stRec = resolver.resolve(uri, { fromDir: baseDir, expectedKind: "stage" });
    const parsed = JSON.parse(fs.readFileSync(stRec.absPath, "utf8"));
    if (parsed.schema === "vf-cinema.sdl/v1") {
      rawSdlStages[sid] = parsed;
      stages[sid] = compileSemanticStage(parsed);
    } else {
      stages[sid] = parsed;
    }
  }

  for (const [, c] of Object.entries(shoot.cast || {})) {
    if (c.uri) resolver.resolve(c.uri, { fromDir: baseDir, expectedKind: "cast" });
    else if (c.symbol) resolver.resolve(`cast://${c.symbol}`, { fromDir: baseDir, expectedKind: "cast" });
  }

  return { shoot, beats, locale: loc.locale, stages, colorScript, resolver, baseDir, absShoot, beatsPath: beatsRec.absPath };
}

export async function compileCinemaProject(shootPath, { skipLint = false, outputDir = null, aspect = "16:9", localePath = null } = {}) {
  const bundle = loadCinemaBundle(shootPath, { outputDir, localePath });
  const { shoot, beats, locale, stages, colorScript, resolver, baseDir, absShoot } = bundle;
  const aspectProfile = getAspectProfile(aspect);

  // Support pluggable custom cast packs (e.g. Starlight Cast v4) without coupling to Snow White!
  let baseSymbols = getAllUnifiedSymbols();
  let baseAnimations = STORYBOOK_MG_ANIMATIONS;
  if (shoot.cast_pack) {
    const cpPath = path.resolve(baseDir, shoot.cast_pack);
    const mod = await import(pathToFileURL(cpPath).href);
    if (typeof mod.getAllCastSymbols === "function") baseSymbols = mod.getAllCastSymbols();
    if (typeof mod.getCastAnimations === "function") baseAnimations = mod.getCastAnimations();
  }

  // Resolve musical Beat Grid timing first so linter & compiler share final durations
  const musicTiming = resolveMusicalTiming(shoot.shots, shoot.music_grid || null);
  const timedShoot = {
    ...shoot,
    shots: shoot.shots.map((s, idx) => ({ ...s, duration: musicTiming.durations[idx] })),
  };

  const lint = lintCinemaProject({ shoot: timedShoot, beats, stages });
  if (colorScript) {
    const csVal = validateColorScript(colorScript);
    if (!csVal.ok) {
      for (const e of csVal.errors) {
        lint.issues.push({ severity: "error", code: e.code, target: `colorscript:${e.path}`, message: e.message });
      }
      lint.errors = lint.issues.filter((x) => x.severity === "error").length;
      lint.ok = lint.errors === 0;
    }
  }

  if (!skipLint && !lint.ok) {
    const errText = lint.issues
      .filter((i) => i.severity === "error")
      .map((i) => `  [ERROR] ${i.code} @ ${i.target}: ${i.message}`)
      .join("\n");
    throw new Error(`VF-Cinema lint failed (${lint.errors} errors):\n${errText}`);
  }

  const masterCanvas = { width: 1280, height: 720 };
  const targetCanvas = {
    width: aspectProfile.width,
    height: aspectProfile.height,
    background: [14, 20, 40, 255],
  };
  const fps = beats.fps || 24;
  const defaultHold = shoot.xsheet?.default_hold || "on_1s";
  const lipSyncPreRollMs = shoot.xsheet?.lip_sync_preroll_ms ?? 50;

  const beatById = new Map((beats.beats || []).map((b) => [b.id, b]));
  const compiledShots = [];
  const shotTimeline = [];
  const shotCuts = [];
  const beatFirstShot = new Map();
  const beatSpans = new Map();
  const extraAnimations = {};
  const stateMachines = [];
  const dependencyGraph = {};
  let tCursor = 0;

  const stageSymbolCache = new Map();

  // Optional Cinema Title Card (3.0s golden storybook opening card, auto-offsets all beats & audio cleanly!)
  const useCards = shoot.title_card !== false;
  if (useCards) {
    const titleDur = 3.0;
    const W = targetCanvas.width;
    const H = targetCanvas.height;
    const cx = Math.round(W / 2);
    const cy = Math.round(H / 2);
    const filmTitle = beats.title || shoot.title || shoot.project;
    const padX = Math.round(W * 0.08);
    const padY = Math.round(H * 0.11);
    compiledShots.push({
      id: "S00_TITLE",
      start: 0,
      duration: titleDur,
      ground_y: H,
      background: [16, 12, 34, 255],
      camera: { position: [0, 0], zoom: 1, rotation: 0 },
      transition_in: { kind: "fade", duration: 0.6 },
      layers: [
        {
          id: "S00_bg",
          screen_space: true,
          vector_shape: {
            d: `M 0,0 L ${W},0 L ${W},${H} L 0,${H} Z`,
            fill: { kind: "radial_gradient", center: [cx, cy], radius: Math.round(W * 0.65), color_inner: [46, 26, 78, 255], color_outer: [12, 8, 24, 255] },
          },
          cel_shade: false,
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 0 },
        },
        {
          id: "S00_frame",
          screen_space: true,
          vector_shape: {
            d: `M ${padX},${padY} L ${W - padX},${padY} L ${W - padX},${H - padY} L ${padX},${H - padY} Z`,
            stroke: { color: [238, 198, 104, 185], width: 2.5, ink: false },
          },
          cel_shade: false,
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 4 },
        },
        {
          id: "S00_dust",
          particles: { seed: 901, rate: 20, lifetime: 3.0, spread: [W, H], velocity: [4, -14], velocity_jitter: [14, 10], gravity: [0, 0], color: [255, 230, 152, 185], size: 2.8, scale_range: [0.5, 1.3] },
          transform: { position: [cx, cy], scale: [1, 1], rotation: 0, opacity: 1, z: 6 },
        },
        {
          id: "S00_title_txt",
          screen_space: true,
          anchor: "center",
          text: {
            content: filmTitle,
            font_size: aspectProfile.portraitMode ? 32 : 44,
            max_width: Math.round(W * 0.78),
            line_height: 1.3,
            color: [255, 232, 158, 255],
            stroke_color: [20, 12, 36, 220],
            stroke_width: 2.5,
            align: "center",
          },
          transform: { position: [cx, cy - 16], scale: [1, 1], rotation: 0, opacity: 1, z: 10 },
        },
        {
          id: "S00_credit_txt",
          screen_space: true,
          anchor: "center",
          text: {
            content: "VF-STUDIO PURE-VECTOR CINEMA",
            font_size: aspectProfile.portraitMode ? 14 : 16,
            max_width: Math.round(W * 0.72),
            line_height: 1.2,
            color: [212, 196, 236, 210],
            align: "center",
          },
          transform: { position: [cx, cy + 44], scale: [1, 1], rotation: 0, opacity: 1, z: 10 },
        },
      ],
    });
    tCursor = titleDur;
    shotCuts.push(titleDur);
  }

  // 1. Compile visual shots
  for (const shot of timedShoot.shots) {
    const start = round2(tCursor);
    const dur = round2(shot.duration);
    tCursor = round2(start + dur);
    shotTimeline.push({ shot, start, end: tCursor });
    if (start > 0) shotCuts.push(start);

    for (const bid of shot.beat_refs || []) {
      if (!beatFirstShot.has(bid)) {
        beatFirstShot.set(bid, { shot, start, end: tCursor });
      }
      const prevSpan = beatSpans.get(bid);
      beatSpans.set(bid, {
        start: prevSpan ? Math.min(prevSpan.start, start) : start,
        end: prevSpan ? Math.max(prevSpan.end, tCursor) : tCursor,
      });
    }

    const stage = stages[shot.stage];
    const variantPost = shot.variant ? stage.variants?.[shot.variant]?.post_process : stage.default_variant ? stage.variants?.[stage.default_variant]?.post_process : null;
    const { lookId, tokens: colorTokens, postProcess: gradedPost } = resolveShotLook({
      colorScript,
      shot,
      variantPostProcess: variantPost,
    });

    const { layers, background } = resolveStageForShot(stage, shot.variant, shot.id, colorTokens, stageSymbolCache);
    const blockingMap = new Map((shot.blocking || []).map((b) => [b.actor, b]));
    const shotDeps = [shoot.stages[shot.stage]];

    // Place blocked actors with Layered Animation, X-Sheet On-2s/3s Hold, 12-Principles & StateMachine
    for (const b of shot.blocking || []) {
      const mk = stage.marks[b.mark];
      const castMeta = shoot.cast?.[b.actor] || { symbol: b.actor };
      const facing = resolveActorFacing(b, stage, blockingMap);
      const scale = round2((mk.scale ?? 1.0) * (b.scale_mult ?? 1.0));
      const actorHeight = (castMeta.height ?? mk.actor_height ?? 280) * scale;

      let resolvedClip = resolveLayeredClip({
        block: b,
        baseLibrary: baseAnimations,
        extraLibrary: extraAnimations,
        actorHeight,
      });

      const holdMode = b.hold || defaultHold;
      if (holdMode && holdMode !== "on_1s") {
        const heldId = `${resolvedClip}__${holdMode}`;
        if (!extraAnimations[heldId]) {
          const srcClip = extraAnimations[resolvedClip] || baseAnimations[resolvedClip];
          if (srcClip) extraAnimations[heldId] = quantizeClipHold(srcClip, { hold: holdMode, fps });
        }
        if (extraAnimations[heldId]) resolvedClip = heldId;
      }

      let pos = [...mk.pos];
      if (b.move_to_mark && stage.marks[b.move_to_mark]) {
        const endMk = stage.marks[b.move_to_mark];
        const [t0, t1] = b.move_span || [0, dur];
        pos = applyMovePrinciples({
          startPos: mk.pos,
          endPos: endMk.pos,
          t0,
          t1: Math.min(dur, t1),
          dur,
          anticipation: Boolean(b.anticipation),
          overshoot: Boolean(b.overshoot),
        });
      }

      const layerId = `${shot.id}_${b.actor}`;
      const actorLayer = unifiedActorLayer(layerId, castMeta.symbol, {
        pos,
        scale,
        flip: facing === "left",
        z: mk.z,
        expr: b.expr || "neutral",
        prop: b.prop || "none",
        clip: resolvedClip,
        dur,
        phase: b.phase || 0,
        parallax: mk.parallax ?? 1.0,
        ...(b.entrance ? { entrance: b.entrance } : {}),
        ...(b.rig_params ? { rig_params: b.rig_params } : {}),
        ...(b.lip_sync && castMeta.speaker ? { speaker: castMeta.speaker } : {}),
      });
      if (!b.lip_sync && actorLayer.symbol_instance) {
        actorLayer.symbol_instance.auto_lip_sync = false;
      }
      layers.push(actorLayer);
      shotDeps.push(`cast://${castMeta.symbol}`);

      if (b.state_machine) {
        stateMachines.push(buildActorStateMachine({ shotId: shot.id, actorId: b.actor, layerId, initialMood: b.expr || "neutral" }));
      }
    }

    for (const ex of shot.extra_layers || []) {
      const l = deepClone(ex);
      l.id = `${shot.id}_${l.id}`;
      layers.push(expandColorTokens(l, colorTokens));
    }

    // Optional 2.35:1 Cinema Widescreen Letterbox Matte Bars (screen-space, z=86)
    if (shoot.letterbox && !aspectProfile.portraitMode) {
      const barH = Math.round(targetCanvas.height * 0.115); // ~82px top & bottom on 720p
      layers.push(
        {
          id: `${shot.id}_lb_top`,
          screen_space: true,
          vector_shape: { d: `M 0,0 L ${targetCanvas.width},0 L ${targetCanvas.width},${barH} L 0,${barH} Z`, fill: { kind: "solid", color: [6, 6, 12, 255] } },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 86 },
        },
        {
          id: `${shot.id}_lb_bot`,
          screen_space: true,
          vector_shape: { d: `M 0,${targetCanvas.height - barH} L ${targetCanvas.width},${targetCanvas.height - barH} L ${targetCanvas.width},${targetCanvas.height} L 0,${targetCanvas.height} Z`, fill: { kind: "solid", color: [6, 6, 12, 255] } },
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 86 },
        }
      );
    }

    // Balanced Netflix-style responsive subtitles
    const subSpec = shot.subtitle || { mode: "from_beat" };
    if (subSpec.mode !== "none") {
      let subText = "";
      if (subSpec.mode === "custom" && subSpec.text) {
        subText = subSpec.text;
      } else {
        const refBid = subSpec.beat_id || (shot.beat_refs || [])[0];
        const refBeat = refBid ? beatById.get(refBid) : null;
        subText = refBeat?.subtitle || refBeat?.text || "";
      }
      if (subText) {
        const maxChars = aspectProfile.portraitMode ? 14 : null;
        if (shoot.letterbox && !aspectProfile.portraitMode) {
          // Nest crisp cinema subtitle right inside the bottom letterbox bar (zero overlap with artwork!)
          layers.push({
            id: `${shot.id}_sub`,
            screen_space: true,
            anchor: "center",
            text: {
              content: balanceSubtitleLines(subText, 30),
              font_size: 20,
              max_width: 1080,
              line_height: 1.28,
              color: [248, 242, 226, 255],
              stroke_color: [6, 6, 12, 220],
              stroke_width: 2,
              align: "center",
            },
            transform: { position: [Math.round(targetCanvas.width / 2), targetCanvas.height - 40], scale: [1, 1], rotation: 0, opacity: 1, z: 95 },
          });
        } else {
          layers.push(...buildResponsiveSubtitleLayers(shot.id, balanceSubtitleLines(subText, maxChars), aspectProfile));
        }
      }
    }

    const masterCam = solveCamera({ shot, stage, cast: shoot.cast, canvas: masterCanvas });
    const camera = reframeCamera({ camera: masterCam, shot, stage, profile: aspectProfile });

    const compiledShot = {
      id: shot.id,
      start,
      duration: dur,
      ground_y: stage.ground_y,
      background,
      camera,
      layers,
    };

    if (shot.edit?.cut_in && shot.edit.cut_in !== "hard" && (shot.edit.cut_duration || 0) > 0) {
      const trKind = shot.edit.cut_in === "dissolve" ? "fade" : shot.edit.cut_in;
      compiledShot.transition_in = { kind: trKind, duration: round2(shot.edit.cut_duration) };
    }

    if (gradedPost && Object.keys(gradedPost).length > 0) {
      compiledShot.post_process = gradedPost;
    }

    dependencyGraph[shot.id] = {
      stage: shot.stage,
      variant: shot.variant || stage.default_variant || "default",
      look: lookId,
      aspect: aspectProfile.id,
      deps: [...new Set(shotDeps)],
    };
    compiledShots.push(compiledShot);
  }

  if (useCards) {
    const endDur = 3.0;
    const W = targetCanvas.width;
    const H = targetCanvas.height;
    const cx = Math.round(W / 2);
    const cy = Math.round(H / 2);
    const padX = Math.round(W * 0.08);
    const padY = Math.round(H * 0.11);
    compiledShots.push({
      id: "S99_END",
      start: round2(tCursor),
      duration: endDur,
      ground_y: H,
      background: [16, 12, 34, 255],
      camera: { position: [0, 0], zoom: 1, rotation: 0 },
      transition_in: { kind: "fade", duration: 0.75 },
      layers: [
        {
          id: "S99_bg",
          screen_space: true,
          vector_shape: {
            d: `M 0,0 L ${W},0 L ${W},${H} L 0,${H} Z`,
            fill: { kind: "radial_gradient", center: [cx, cy], radius: Math.round(W * 0.65), color_inner: [46, 26, 78, 255], color_outer: [12, 8, 24, 255] },
          },
          cel_shade: false,
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 0 },
        },
        {
          id: "S99_frame",
          screen_space: true,
          vector_shape: {
            d: `M ${padX},${padY} L ${W - padX},${padY} L ${W - padX},${H - padY} L ${padX},${H - padY} Z`,
            stroke: { color: [238, 198, 104, 185], width: 2.5, ink: false },
          },
          cel_shade: false,
          transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 4 },
        },
        {
          id: "S99_end_txt",
          screen_space: true,
          anchor: "center",
          text: {
            content: "— 剧 终 · Fin —",
            font_size: aspectProfile.portraitMode ? 32 : 42,
            max_width: Math.round(W * 0.78),
            line_height: 1.3,
            color: [255, 232, 158, 255],
            align: "center",
          },
          transform: { position: [cx, cy - 12], scale: [1, 1], rotation: 0, opacity: 1, z: 10 },
        },
        {
          id: "S99_sub_txt",
          screen_space: true,
          anchor: "center",
          text: {
            content: "PRODUCED BY VF-STUDIO v5.0",
            font_size: aspectProfile.portraitMode ? 14 : 15,
            max_width: Math.round(W * 0.72),
            line_height: 1.2,
            color: [212, 196, 236, 195],
            align: "center",
          },
          transform: { position: [cx, cy + 40], scale: [1, 1], rotation: 0, opacity: 1, z: 10 },
        },
      ],
    });
    tCursor = round2(tCursor + endDur);
  }

  const totalDuration = round2(tCursor);

  // 2. Compile decoupled 3-track audio + Lip-Sync Pre-Roll + Dynamic Mix Plan
  const audio = [];
  const resolveAudioSrc = (uri) => {
    if (!uri) return uri;
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(uri)) {
      return resolver.resolveForOutput(uri, baseDir).outputRelative;
    }
    resolver.resolve(uri, { fromDir: outputDir || path.join(baseDir, "output"), expectedKind: "audio" });
    return uri;
  };

  for (const bgm of beats.bgm_tracks || []) {
    audio.push({
      id: bgm.id,
      label: bgm.label || "背景音乐",
      kind: "bgm",
      source: resolveAudioSrc(bgm.source),
      start: round2(bgm.start || 0),
      duration: round2(bgm.duration || totalDuration),
      volume: bgm.volume ?? 0.44,
    });
  }

  const voSpansForSubs = new Map();
  for (const beat of beats.beats || []) {
    const anchor = beatFirstShot.get(beat.id);
    if (!anchor) continue;

    let beatStart = anchor.start + (beat.audio?.offset_in_beat ?? 0.14);
    const edit = anchor.shot.edit || {};
    if (edit.audio_cut === "j_cut") {
      beatStart = Math.max(0, anchor.start - Math.abs(edit.audio_offset_sec || 0.4));
    } else if (edit.audio_cut === "l_cut") {
      beatStart = anchor.start + Math.abs(edit.audio_offset_sec || 0.25);
    }
    beatStart = round2(beatStart);
    const beatDur = round2(beat.audio?.duration || beat.duration);
    voSpansForSubs.set(beat.id, { start: beatStart, end: round2(beatStart + beatDur) });

    if (beat.audio?.source) {
      const rawVisemes = beat.audio.visemes || loadVisemesFromRef(beat.audio.visemes_from, resolver, baseDir);
      const visemes = applyLipSyncPreRoll(rawVisemes, lipSyncPreRollMs);
      const voEntry = {
        id: beat.audio.id || `vo_${beat.id}`,
        label: `${beat.speaker || "narrator"}·${(beat.text || beat.id).slice(0, 12)}`,
        kind: "voice",
        speaker: beat.speaker || "narrator",
        source: resolveAudioSrc(beat.audio.source),
        start: beatStart,
        duration: beatDur,
        volume: beat.audio.volume ?? 1.0,
      };
      if (Array.isArray(visemes) && visemes.length > 0) voEntry.visemes = visemes;
      audio.push(voEntry);
    }

    for (const sfx of beat.sfx || []) {
      audio.push({
        id: sfx.id,
        label: sfx.label || "场景音效",
        kind: "sfx",
        source: resolveAudioSrc(sfx.source),
        start: round2(Math.max(0, beatStart + (sfx.offset || 0))),
        duration: round2(sfx.duration || 1.2),
        volume: sfx.volume ?? 0.34,
      });
    }
  }

  for (let i = 0; i < timedShoot.shots.length; i++) {
    const shot = timedShoot.shots[i];
    const tSfx = shot.edit?.transition_sfx;
    if (tSfx?.source) {
      const cutTime = compiledShots[i].start;
      audio.push({
        id: `sfx_tr_${shot.id}`,
        label: "转场拟音",
        kind: "sfx",
        source: resolveAudioSrc(tSfx.source),
        start: round2(Math.max(0, cutTime - 0.08)),
        duration: round2(tSfx.duration || 0.48),
        volume: tSfx.volume ?? 0.28,
      });
    }
  }

  const mixPlan = buildAudioMixPlan({
    audioClips: audio,
    bgmConfigs: beats.bgm_tracks || [],
    shotTimeline,
    stages,
    cast: shoot.cast,
    totalDuration,
    canvasWidth: masterCanvas.width,
  });

  const subtitles = buildBroadcastSubtitles({
    beats,
    beatSpans: voSpansForSubs.size > 0 ? voSpansForSubs : beatSpans,
    shotCuts,
    fps,
  });

  const manifestLock = resolver.buildManifestLock({
    project: shoot.project,
    shootPath: absShoot,
    dependencyGraph,
  });

  const projectId = [
    shoot.project,
    aspectProfile.id !== "16:9" ? aspectProfile.id.replace(":", "x") : null,
    locale !== "default" ? locale : null,
  ]
    .filter(Boolean)
    .join("-");

  const scene = {
    schema: "vectorfilm.scene/v0",
    project: projectId,
    duration: totalDuration,
    canvas: targetCanvas,
    assets: [],
    audio,
    style_profile: shoot.style_profile || {
      stroke_scale: 1,
      force_ink: false,
      default_cel_shade: false,
      grain: 0.04,
      bloom: 0.16,
    },
    animations: { ...baseAnimations, ...extraAnimations },
    symbols: [...baseSymbols, ...loadStageTracedSymbols(stages, baseDir), ...stageSymbolCache.values()],
    ...(stateMachines.length > 0 ? { state_machines: stateMachines } : {}),
    shots: compiledShots,
  };

  return {
    scene,
    lint,
    mixPlan,
    manifestLock,
    subtitles,
    musicTiming,
    stats: {
      shots: compiledShots.length,
      beats: (beats.beats || []).length,
      stages: Object.keys(stages).length,
      duration: totalDuration,
      aspect: aspectProfile.id,
      locale,
      audioTracks: audio.length,
      layeredClips: Object.keys(extraAnimations).length,
      stateMachines: stateMachines.length,
      assetsLocked: manifestLock.asset_count,
      beatSnaps: musicTiming.snaps.length,
      subtitleCues: subtitles.cues.length,
    },
  };
}
