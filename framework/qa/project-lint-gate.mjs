/**
 * VF-Framework v5 — Deterministic Project-File Structural, Kinematic, Anatomical,
 * Narrative-Cardinality & `.vf` Dual-Engine Parity QA Gate
 * (`framework/qa/project-lint-gate.mjs`)
 *
 * Catches animation, rigging, deformation, facial-orientation, crowd-blocking, and H5 parity
 * defects directly on the compiled `.json` project file (in ~20-40ms before `.vf` release):
 *
 *  Gate 1 — Limb Bone Coherence & Walk-Cadence Synchronization:
 *    - Detects cross-bone subpart tearing (e.g. front-arm cuff/hand bound to back-arm bone).
 *    - Detects walk-cycle period mismatch (`pose` `walk_a<->walk_b` step vs `bone_arm` half-period)
 *      and double-baked static+bone arm swing conflicts.
 *
 *  Gate 2 — Bilateral Limb Visibility & Angular Activity:
 *    - Geometrically grid-samples `arm_back` & left-hand unoccluded area against higher-Z torso/skirt/beard
 *      layers to prevent "one-armed" silhouettes buried behind clothing.
 *    - Audits `bone_arm_back` vs `bone_arm_front` angular swing range `Δθ` during speech/gesture segments
 *      to prevent frozen/dead secondary arms.
 *
 *  Gate 3 — Off-Origin Deform Pivot & Co-Structure Parallax Drift:
 *    - Flags any `squash_stretch` deform whose `pivot` sits outside its path bounding box (e.g. `[0,0]`
 *      on a fireplace flame at `(1079, 568)` causing 170px lateral drift).
 *    - Flags co-located stage structure sub-layers (e.g. hearth frame vs hearth fire) with mismatched `parallax`.
 *
 *  Gate 4 — Posture Main-Axis vs Facial Anatomy Orientation:
 *    - Auto-detects upright vs horizontal-supine actor symbols by body AABB aspect ratio.
 *    - Enforces face-inside-head containment, and rejects vertically-stacked front-facing twin eyes
 *      or unrotated horizontal mouth slits slicing sideways across horizontal supine heads.
 *
 *  Gate 5 — Narrative Subtitle ↔ Stage Entity Cardinality & Sandwich Containers:
 *    - Reconciles quantified group phrases in scene subtitles (e.g. seven dwarfs / brothers / seven bowls)
 *      against actual distinct on-stage actor instances in that scene.
 *    - Enforces `z(sp_back) < z(supine_occupant) < z(sp_front)` and horizontal supine symbol usage inside biers/beds.
 *
 *  Gate 6 — Project `.json` (WebGPU) ↔ Binary `.vf` (Headless H5 `VectorFilmPlayer`) Parity:
 *    - Instant static feature-contract verification in `fast` mode + automated headless Chromium `.vf` vs WebGPU
 *      pixel-residual verification (`>40 RGB < 6.0%`) in `strict` / `vfParity` mode.
 */
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import os from "node:os";
import { execFileSync, spawn } from "node:child_process";
import { WORKS_ROOT, ENGINE_HOME, resolveEngineBinary, renderGpuFrame } from "../core/engine-bridge.mjs";
import { evaluateRig3DPose, evaluateRig3DTrackAt } from "../rig3d/parametric-3d-rig.mjs";
import { auditPureVectorSceneGraph } from "./vector-scene-inspector.mjs";
import { computeExactPathBBox } from "../core/svg-geometry-core.mjs";
import svgpath from "svgpath";

const CN_NUM_MAP = Object.freeze({
  二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
});

function parseCnOrDigitCount(tok) {
  if (!tok) return null;
  if (/^\d+$/.test(tok)) return Number(tok);
  if (CN_NUM_MAP[tok] !== undefined) return CN_NUM_MAP[tok];
  return null;
}

export function extractLocalPathBBox(d, tx = 0, ty = 0, rotDeg = 0) {
  const rawD = String(d || "").trim();
  if (!rawD || !/[Mm]/.test(rawD)) return null;
  try {
    let targetD = rawD;
    if (rotDeg) {
      const rad = (rotDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      targetD = svgpath(rawD).matrix([cos, sin, -sin, cos, tx, ty]).toString();
      const bb = computeExactPathBBox(targetD, 0, 0);
      if (!bb) return null;
      return {
        ...bb,
        cx: (bb.minX + bb.maxX) * 0.5,
        cy: (bb.minY + bb.maxY) * 0.5,
      };
    }
    const bb = computeExactPathBBox(targetD, tx, ty);
    if (!bb) return null;
    return {
      ...bb,
      cx: (bb.minX + bb.maxX) * 0.5,
      cy: (bb.minY + bb.maxY) * 0.5,
    };
  } catch {
    return null;
  }
}

function unionBBoxes(boxes) {
  const valid = boxes.filter(Boolean);
  if (!valid.length) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const b of valid) {
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    cx: (minX + maxX) * 0.5,
    cy: (minY + maxY) * 0.5,
  };
}

function layerStaticBBox(layer) {
  const d = layer?.vector_shape?.d;
  if (!d) return null;
  const pos = Array.isArray(layer?.transform?.position) ? layer.transform.position : [0, 0];
  const rot = typeof layer?.transform?.rotation === "number" ? layer.transform.rotation : 0;
  return extractLocalPathBBox(d, pos[0] || 0, pos[1] || 0, rot);
}

function getKeyframesArray(animProp) {
  if (animProp && typeof animProp === "object" && Array.isArray(animProp.keyframes)) {
    return animProp.keyframes;
  }
  return null;
}

function measureRotationRangeInWindow(boneLayer, tMin, tMax) {
  const kfs = getKeyframesArray(boneLayer?.transform?.rotation);
  if (!kfs || !kfs.length) return 0;
  let lo = Infinity;
  let hi = -Infinity;
  for (const kf of kfs) {
    const t = Number(kf[0]);
    const v = Number(kf[1]);
    if (t >= tMin - 1e-3 && t <= tMax + 1e-3 && Number.isFinite(v)) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  return lo <= hi ? hi - lo : 0;
}

function measureWalkBoneHalfPeriod(boneLayer) {
  const kfs = getKeyframesArray(boneLayer?.transform?.rotation);
  if (!kfs) return { halfPeriod: null, amp: 0 };
  const walkKfs = kfs.filter((k) => Number(k[0]) >= 9.99 && Number(k[0]) <= 13.55);
  if (walkKfs.length < 3) return { halfPeriod: null, amp: 0 };
  const extremaTimes = [Number(walkKfs[0][0])];
  let lo = Number(walkKfs[0][1]);
  let hi = lo;
  for (let i = 1; i < walkKfs.length - 1; i++) {
    const prev = Number(walkKfs[i - 1][1]);
    const cur = Number(walkKfs[i][1]);
    const next = Number(walkKfs[i + 1][1]);
    if (cur < lo) lo = cur;
    if (cur > hi) hi = cur;
    const d1 = cur - prev;
    const d2 = next - cur;
    if (d1 * d2 < -1e-3 && Math.abs(d1) > 2 && Math.abs(d2) > 2) {
      extremaTimes.push(Number(walkKfs[i][0]));
    }
  }
  if (extremaTimes.length < 3) return { halfPeriod: null, amp: hi - lo };
  const diffs = [];
  for (let i = 1; i < extremaTimes.length; i++) {
    diffs.push(extremaTimes[i] - extremaTimes[i - 1]);
  }
  diffs.sort((a, b) => a - b);
  return { halfPeriod: diffs[Math.floor(diffs.length / 2)], amp: hi - lo };
}

/**
 * Gate 1 & Gate 2: Articulated Humanoid Rig Coherence, Walk-Cadence Sync,
 * Bilateral Arm Occlusion & Dual-Arm Angular Activity
 */
function checkHumanoidRigsAndDualArms(sceneDoc, aspect, errors) {
  const symMap = new Map((sceneDoc.symbols || []).map((s) => [s.id, s]));

  for (const sym of sceneDoc.symbols || []) {
    if (sym.rig3d?.spec) {
      const sp = sym.rig3d.spec;
      if (!(sp.upperArmLen > 0 && sp.foreArmLen > 0 && sp.shoulderW > 0)) {
        errors.push(`[${aspect}] [Gate1/Rig3D] ${sym.id}: invalid Rig3D bilateral arm dimensions!`);
      }
      continue;
    }
    const layers = sym.layers || [];
    const armFrontBone = layers.find((l) => /___bone_arm_front$/.test(l.id));
    const armBackBone = layers.find((l) => /___bone_arm_back$/.test(l.id));
    if (!armFrontBone && !armBackBone) continue;

    // Require BOTH shoulder bones on articulated 2-armed humanoid rigs
    const hasBackArmLayers = layers.some(
      (l) => l.anatomy_role === "arm_back" || /(?:^|_)(?:ab|ar_ab|arm_.*_l)(?:_|$)/i.test(l.id)
    );
    if (hasBackArmLayers && !armBackBone) {
      errors.push(`[${aspect}] [Gate1/Rig] ${sym.id}: has left/back arm layers but lacks '___bone_arm_back' shoulder joint!`);
      continue;
    }

    // 1A. Cross-bone subpart tearing detection
    const roleParentsByVariant = new Map();
    for (const l of layers) {
      if (!l.parent) continue;
      const onFront = armFrontBone && l.parent === armFrontBone.id;
      const onBack = armBackBone && l.parent === armBackBone.id;
      if (!onFront && !onBack) continue;

      const looksFront =
        l.anatomy_role === "arm_front" ||
        /(?:^|_)(?:af|ar_af|cf_af|hd_af|th_af|arm_.*_r|hand_.*_r|hd_.*_r)(?:_|$)/i.test(l.id);
      const looksBack =
        l.anatomy_role === "arm_back" ||
        /(?:^|_)(?:ab|ar_ab|cf_ab|hd_ab|th_ab|arm_.*_l|hand_.*_l|hd_.*_l)(?:_|$)/i.test(l.id);

      if (looksFront && onBack) {
        errors.push(
          `[${aspect}] [Gate1/CrossBone] ${sym.id}.${l.id} (variant='${l.slot_variant || "-"}'): front-arm subpart bound to back-arm bone '${l.parent}' -> causes walking hand/cuff tearing!`
        );
      } else if (looksBack && onFront) {
        errors.push(
          `[${aspect}] [Gate1/CrossBone] ${sym.id}.${l.id} (variant='${l.slot_variant || "-"}'): back-arm subpart bound to front-arm bone '${l.parent}' -> causes walking hand/cuff tearing!`
        );
      }

      if (l.slot === "pose" && l.slot_variant && (l.anatomy_role === "arm_front" || l.anatomy_role === "arm_back")) {
        const key = `${l.slot_variant}::${l.anatomy_role}`;
        if (!roleParentsByVariant.has(key)) roleParentsByVariant.set(key, new Set());
        roleParentsByVariant.get(key).add(l.parent);
      }
    }
    for (const [key, parentSet] of roleParentsByVariant.entries()) {
      if (parentSet.size > 1) {
        errors.push(
          `[${aspect}] [Gate1/SplitLimb] ${sym.id} (${key}): same limb split across multiple bones (${[...parentSet].join(", ")})!`
        );
      }
    }

    // 1B. Double-baked static walk_a/walk_b jump + large bone swing check
    const walkInfo = measureWalkBoneHalfPeriod(armFrontBone);
    if (walkInfo.amp > 12) {
      const waFront = unionBBoxes(
        layers
          .filter((l) => l.slot === "pose" && l.slot_variant === "walk_a" && l.parent === armFrontBone?.id)
          .map(layerStaticBBox)
      );
      const wbFront = unionBBoxes(
        layers
          .filter((l) => l.slot === "pose" && l.slot_variant === "walk_b" && l.parent === armFrontBone?.id)
          .map(layerStaticBBox)
      );
      if (waFront && wbFront && Math.abs(waFront.cx - wbFront.cx) > 22) {
        errors.push(
          `[${aspect}] [Gate1/WalkDoubleSwing] ${sym.id}: static walk_a/walk_b front-arm center jumps ${Math.abs(waFront.cx - wbFront.cx).toFixed(1)}px while bone_arm_front also swings ${walkInfo.amp.toFixed(1)}° -> causes shoulder dislocation!`
        );
      }
    }

    // Bilateral arm checks apply strictly to 2-armed upright humanoids (exclude armless magic mirrors / creatures / orbs!)
    const isBipedalHumanoid = layers.some(
      (l) =>
        l.anatomy_role === "legs" ||
        l.anatomy_role === "lower_garment" ||
        /_lg_|_bt_|_skirt$|_tunic_hem$|_coat_tails$|_hanfu_skirt$/.test(l.id)
    );
    if (armFrontBone && armBackBone && isBipedalHumanoid) {
      const occluderLayers = layers
        .filter((l) => {
          if (l.slot || !l.vector_shape?.fill) return false;
          if ((l.transform?.opacity ?? 1) < 0.5) return false;
          if (/shadow|back_cloak|back_hair|head_base|face_|ear_|blush|nose|front_hair|hair_sheen|crown|hat_|cap_|hood|rib_|helm/i.test(l.id)) {
            return false;
          }
          const role = l.anatomy_role || "";
          if (["shadow", "back_cloak", "back_hair", "head_base", "face_shading", "front_hair", "headgear"].includes(role)) {
            return false;
          }
          return true;
        })
        .map((l) => ({ id: l.id, z: l.transform?.z ?? 0, bb: layerStaticBBox(l) }))
        .filter((o) => o.bb && o.bb.width > 6 && o.bb.height > 6);

      const poseVariants = new Set(layers.filter((l) => l.slot === "pose").map((l) => l.slot_variant));
      for (const checkVar of ["idle", "gesture", "seated", "weep"]) {
        if (!poseVariants.has(checkVar)) continue;
        const backArmParts = layers
          .filter((l) => l.slot === "pose" && l.slot_variant === checkVar && l.parent === armBackBone.id)
          .map((l) => ({ id: l.id, z: l.transform?.z ?? 0, bb: layerStaticBBox(l) }))
          .filter((p) => p.bb);
        const frontArmParts = layers
          .filter((l) => l.slot === "pose" && l.slot_variant === checkVar && l.parent === armFrontBone.id)
          .filter((l) => layerStaticBBox(l));

        if (frontArmParts.length > 0 && backArmParts.length === 0) {
          errors.push(`[${aspect}] [Gate2/MissingArm] ${sym.id} (pose='${checkVar}'): missing left/back arm layers!`);
          continue;
        }
        if (backArmParts.length === 0) continue;

        const armUnion = unionBBoxes(backArmParts.map((p) => p.bb));
        if (!armUnion || armUnion.width < 2 || armUnion.height < 2) continue;

        // Sample 7x7 grid over back-arm union bbox to measure true unoccluded fraction
        let inArm = 0;
        let visibleInArm = 0;
        const NX = 7;
        const NY = 7;
        for (let ix = 0; ix < NX; ix++) {
          const gx = armUnion.minX + ((ix + 0.5) / NX) * armUnion.width;
          for (let iy = 0; iy < NY; iy++) {
            const gy = armUnion.minY + ((iy + 0.5) / NY) * armUnion.height;
            const hitPart = backArmParts.find(
              (p) => gx >= p.bb.minX && gx <= p.bb.maxX && gy >= p.bb.minY && gy <= p.bb.maxY
            );
            if (!hitPart) continue;
            inArm++;
            const covered = occluderLayers.some(
              (oc) =>
                oc.z > hitPart.z &&
                gx >= oc.bb.minX &&
                gx <= oc.bb.maxX &&
                gy >= oc.bb.minY &&
                gy <= oc.bb.maxY
            );
            if (!covered) visibleInArm++;
          }
        }
        const visRatio = inArm > 0 ? visibleInArm / inArm : 1;
        if (inArm >= 4 && visRatio < 0.30) {
          errors.push(
            `[${aspect}] [Gate2/OneArmOccluded] ${sym.id} (pose='${checkVar}'): left/back arm is ${((1 - visRatio) * 100).toFixed(0)}% buried behind higher-Z torso/skirt/beard layers (visible=${(visRatio * 100).toFixed(0)}% < 30%)!`
          );
        }
      }

      // 2B. Dual-arm speaking/gesture angular activity symmetry check ([5.0..9.0] & sustained [5.65..8.95])
      const frontSpeakRange = measureRotationRangeInWindow(armFrontBone, 5.0, 9.0);
      const backSpeakRange = measureRotationRangeInWindow(armBackBone, 5.0, 9.0);
      const backSustainedRange = measureRotationRangeInWindow(armBackBone, 5.65, 8.95);
      if (frontSpeakRange >= 8.0 && (backSpeakRange / frontSpeakRange < 0.35 || backSustainedRange < 2.5)) {
        errors.push(
          `[${aspect}] [Gate2/OneArmFrozen] ${sym.id}: back-arm speaking angular swing too weak (front Δθ=${frontSpeakRange.toFixed(1)}°, back Δθ=${backSpeakRange.toFixed(1)}°, sustained=${backSustainedRange.toFixed(1)}°) -> appears one-armed!`
        );
      }
    }
  }

  // 1C. Shot-level walk slot cadence vs symbol bone walk half-period synchronization check
  for (const shot of sceneDoc.shots || []) {
    for (const l of shot.layers || []) {
      const inst = l.symbol_instance;
      if (!inst?.symbol) continue;
      const sym = symMap.get(inst.symbol);
      if (!sym) continue;
      const armFrontBone = (sym.layers || []).find((sl) => /___bone_arm_front$/.test(sl.id));
      if (!armFrontBone) continue;
      const { halfPeriod } = measureWalkBoneHalfPeriod(armFrontBone);
      if (!halfPeriod) continue;

      const poseKfs = getKeyframesArray(inst.slots?.pose);
      if (!poseKfs || poseKfs.length < 4) continue;
      const walkSteps = [];
      for (let i = 1; i < poseKfs.length; i++) {
        const v0 = poseKfs[i - 1][1];
        const v1 = poseKfs[i][1];
        if ((v0 === "walk_a" && v1 === "walk_b") || (v0 === "walk_b" && v1 === "walk_a")) {
          walkSteps.push(Number(poseKfs[i][0]) - Number(poseKfs[i - 1][0]));
        }
      }
      if (walkSteps.length >= 2) {
        walkSteps.sort((a, b) => a - b);
        const medianStep = walkSteps[Math.floor(walkSteps.length / 2)];
        if (Math.abs(medianStep - halfPeriod) > 0.07) {
          errors.push(
            `[${aspect}] [Gate1/WalkCadenceDesync] ${shot.id}.${l.id}: walk pose step interval (${medianStep.toFixed(2)}s) != bone_arm swing half-period (${halfPeriod.toFixed(2)}s) -> out-of-phase arm swinging!`
          );
        }
      }
    }
  }
}

/**
 * Gate 3: Off-Origin Deform Pivot & Co-Structure Stage Parallax Drift
 */
function checkDeformPivotsAndParallax(sceneDoc, aspect, errors) {
  const symMap = new Map((sceneDoc.symbols || []).map((s) => [s.id, s]));

  const auditShapeLayerDeforms = (ownerLabel, layer) => {
    const deforms = layer?.vector_shape?.deforms;
    if (!Array.isArray(deforms) || !deforms.length) return;
    const bb = layerStaticBBox(layer);
    if (!bb) return;
    for (const df of deforms) {
      if (df.kind === "squash_stretch") {
        const piv = Array.isArray(df.pivot) ? df.pivot : [0, 0];
        const margin = 22;
        if (
          piv[0] < bb.minX - margin ||
          piv[0] > bb.maxX + margin ||
          piv[1] < bb.minY - margin ||
          piv[1] > bb.maxY + margin
        ) {
          const kfs = getKeyframesArray(df.amount);
          const amtSpan = kfs
            ? Math.max(...kfs.map((k) => Number(k[1]))) - Math.min(...kfs.map((k) => Number(k[1])))
            : Math.abs(Number(df.amount || 0.1));
          const dist = Math.hypot(bb.cx - piv[0], bb.cy - piv[1]);
          const driftPx = dist * Math.max(0.05, amtSpan);
          errors.push(
            `[${aspect}] [Gate3/DeformPivotDrift] ${ownerLabel}.${layer.id}: squash_stretch pivot [${piv[0]},${piv[1]}] lies outside shape bbox [${bb.minX.toFixed(0)}..${bb.maxX.toFixed(0)}, ${bb.minY.toFixed(0)}..${bb.maxY.toFixed(0)}] -> drifts ~${driftPx.toFixed(1)}px!`
          );
        }
      }
    }
  };

  for (const sym of sceneDoc.symbols || []) {
    for (const l of sym.layers || []) {
      auditShapeLayerDeforms(sym.id, l);
    }
  }
  for (const shot of sceneDoc.shots || []) {
    for (const l of shot.layers || []) {
      auditShapeLayerDeforms(shot.id, l);
    }

    // Check co-located architectural stage structures for parallax splits (e.g. hearth_opening vs hearth_fire)
    const structParallax = new Map();
    const recordStruct = (subId, pxVal) => {
      // Skip 3D stage sub-facets (`<stage>_3d_<cam>_<biome>_f3d_N` / `sky3d` / `godray3d`) where stage names like `hearth_cottage_night` aren't fireplace props
      if (/_3d_/.test(subId) && /(?:sky3d|f3d_|aerial_haze|godray3d|floor_vignette)/i.test(subId)) return;
      // Strip stage-ID prefix (`<stage_id>_w_<part>` / `<stage_id>_p_<part>`) so stage names like `v8_hearth_cottage` don't group sky+floor!
      const localPartId = subId.replace(/^.*?_[wp]_/, "");
      const m = localPartId.match(/^(hearth|cauldron|study_win|lancet_c|altar|pedestal)(?:_|$)/i);
      if (!m) return;
      const key = m[1].toLowerCase();
      if (!structParallax.has(key)) structParallax.set(key, []);
      structParallax.get(key).push({ id: localPartId, px: pxVal });
    };

    for (const l of shot.layers || []) {
      if (l.screen_space) continue;
      const px = typeof l.parallax === "number" ? l.parallax : (Array.isArray(l.parallax) ? l.parallax[0] : 1.0);
      if (l.symbol_instance?.symbol && l.symbol_instance.symbol.startsWith("sym_stg_")) {
        const stgSym = symMap.get(l.symbol_instance.symbol);
        for (const sl of stgSym?.layers || []) {
          recordStruct(sl.id, px);
        }
      } else {
        recordStruct(l.id, px);
      }
    }

    for (const [structKey, entries] of structParallax.entries()) {
      if (entries.length < 2) continue;
      const pxs = entries.map((e) => e.px);
      const spread = Math.max(...pxs) - Math.min(...pxs);
      if (spread > 0.06) {
        errors.push(
          `[${aspect}] [Gate3/ParallaxDrift] ${shot.id}: co-located stage structure '${structKey}' split across mismatched parallax planes (spread=${spread.toFixed(2)}: ${entries.map((e) => `${e.id}@${e.px}`).join(", ")})!`
        );
      }
    }
  }
}

/**
 * Gate 4: Posture Main-Axis vs Facial Anatomy Orientation (Supine & Upright)
 */
function checkPostureFacialAnatomy(sceneDoc, aspect, errors) {
  for (const sym of sceneDoc.symbols || []) {
    if (sym.rig3d?.spec) {
      const sp = sym.rig3d.spec;
      if (!(sp.upperArmLen > 0 && sp.foreArmLen > 0 && sp.shoulderW > 0)) {
        errors.push(`[${aspect}] [Gate1/Rig3D] ${sym.id}: invalid Rig3D bilateral arm dimensions!`);
      }
      continue;
    }
    const layers = sym.layers || [];
    const headLayers = layers.filter((l) => l.anatomy_role === "head_base" || /_head_base$|_sup_hd$/.test(l.id));
    const eyeLayers = layers.filter((l) => l.slot === "eyes");
    const mouthLayers = layers.filter((l) => l.slot === "mouth");
    if (!headLayers.length || (!eyeLayers.length && !mouthLayers.length)) continue;

    const headBB = unionBBoxes(headLayers.map(layerStaticBBox));
    if (!headBB) continue;

    const bodyLayers = layers.filter((l) =>
      ["head_base", "torso_garment", "lower_garment", "legs"].includes(l.anatomy_role || "") ||
      /_sup_tor$|_sup_low$|_sup_shoes$|_bodice$|_skirt$|_torso$/.test(l.id)
    );
    const bodyBB = unionBBoxes(bodyLayers.map(layerStaticBBox)) || headBB;
    const isQuadruped = layers.some((l) => /_snout_light$|_chest_ruff$|_qe_o$|_qbr_/.test(l.id));
    const isHorizontalSupine =
      !isQuadruped && (bodyBB.width > bodyBB.height * 1.75 || /_supine$/.test(sym.id));

    // 4A. Facial features must sit inside (or immediately on the surface of) `head_base`
    const padX = Math.max(12, headBB.width * 0.25);
    const padY = Math.max(12, headBB.height * 0.25);
    for (const fl of [...eyeLayers, ...mouthLayers]) {
      const fbb = layerStaticBBox(fl);
      if (!fbb) continue;
      if (
        fbb.cx < headBB.minX - padX ||
        fbb.cx > headBB.maxX + padX ||
        fbb.cy < headBB.minY - padY ||
        fbb.cy > headBB.maxY + padY
      ) {
        errors.push(
          `[${aspect}] [Gate4/DetachedFace] ${sym.id}.${fl.id}: facial feature center (${fbb.cx.toFixed(1)}, ${fbb.cy.toFixed(1)}) lies outside head_base [${headBB.minX.toFixed(1)}..${headBB.maxX.toFixed(1)}, ${headBB.minY.toFixed(1)}..${headBB.maxY.toFixed(1)}]!`
        );
      }
    }

    // 4B. Supine horizontal actor facial orientation checks
    if (isHorizontalSupine) {
      for (const eyeVar of ["blink", "open"]) {
        const varEyes = eyeLayers
          .filter((l) => l.slot_variant === eyeVar)
          .map((l) => ({ id: l.id, bb: layerStaticBBox(l) }))
          .filter((e) => e.bb && Math.max(e.bb.width, e.bb.height) >= 5.2);

        // Detect two primary horizontal front-facing eyes stacked vertically down a supine profile cheek
        for (let i = 0; i < varEyes.length; i++) {
          for (let j = i + 1; j < varEyes.length; j++) {
            const a = varEyes[i];
            const b = varEyes[j];
            const dy = Math.abs(a.bb.cy - b.bb.cy);
            const dx = Math.abs(a.bb.cx - b.bb.cx);
            if (dy >= 7.5 && dx < 6.0 && a.bb.width >= a.bb.height && b.bb.width >= b.bb.height) {
              errors.push(
                `[${aspect}] [Gate4/SupineTwinEyes] ${sym.id} (eyes='${eyeVar}'): two horizontal front-facing eyes ('${a.id}' & '${b.id}', ΔY=${dy.toFixed(1)}px) stacked vertically on horizontal supine head!`
              );
            }
          }
        }
      }

      for (const mVar of ["X", "A"]) {
        const mParts = mouthLayers
          .filter((l) => l.slot_variant === mVar)
          .map((l) => ({ id: l.id, bb: layerStaticBBox(l) }))
          .filter((m) => m.bb);
        const mUnion = unionBBoxes(mParts.map((m) => m.bb));
        if (mUnion && mUnion.width > 6.5 && mUnion.width / Math.max(0.5, mUnion.height) > 3.2) {
          errors.push(
            `[${aspect}] [Gate4/SupineHorizontalMouth] ${sym.id} (mouth='${mVar}'): unrotated upright horizontal mouth slit (${mUnion.width.toFixed(1)}×${mUnion.height.toFixed(1)}px) cuts sideways across horizontal supine head!`
          );
        }
      }
    }
  }
}

/**
 * Gate 5: Narrative Subtitle ↔ Stage Entity Cardinality & Sandwich Setpiece Z-Order
 */
function checkNarrativeCardinalityAndContainers(sceneDoc, qaShots, aspect, errors, { strictDensity = false } = {}) {
  const symMap = new Map((sceneDoc.symbols || []).map((s) => [s.id, s]));
  const docShotMap = new Map((sceneDoc.shots || []).map((s) => [s.id, s]));

  // 5A. Sandwich Container Z-Order & Supine Symbol Verification on compiled shot layers
  for (const shot of sceneDoc.shots || []) {
    const layers = shot.layers || [];
    const backSps = layers.filter((l) => /_sp_back_/.test(l.id));
    for (const backSp of backSps) {
      const spSuffix = backSp.id.split("_sp_back_")[1];
      const frontSp = layers.find((l) => l.id.endsWith(`_sp_front_${spSuffix}`));
      const zBack = backSp.transform?.z ?? 0;
      const zFront = frontSp ? (frontSp.transform?.z ?? Infinity) : Infinity;

      // Check any supine occupant mounted near the bier/bed
      for (const actL of layers) {
        if (!actL.symbol_instance?.symbol || !/_act_/.test(actL.id)) continue;
        const sym = symMap.get(actL.symbol_instance.symbol);
        const rig3dPoses = actL.symbol_instance?.rig3d_track?.poses;
        if (sym?.rig3d && Array.isArray(rig3dPoses) && rig3dPoses.length > 0) {
          const backPos = Array.isArray(backSp.transform?.position) ? backSp.transform.position : [0, 0];
          const actPos = Array.isArray(actL.transform?.position) ? actL.transform.position : [0, 0];
          const isSupine3D = rig3dPoses.some((p) => Math.abs(p.pelvisRot?.[2] || 0) >= 70);
          if (isSupine3D && Math.abs(actPos[0] - backPos[0]) < 160) {
            const zAct = actL.transform?.z ?? 0;
            if (zAct <= zBack || (frontSp && zAct >= zFront)) {
              errors.push(
                `[${aspect}] [Gate5/SandwichZOrder] ${shot.id}.${actL.id}: Rig3D supine occupant z=${zAct} violates sandwich container '${spSuffix}' (z_back=${zBack} < z_actor < z_front=${zFront})!`
              );
            }
          }
          continue;
        }
        const isSupineSym = /_supine$/.test(actL.symbol_instance.symbol);
        const poseSlot = actL.symbol_instance?.slots?.pose;
        const requestsSupine = poseSlot === "lying_supine";
        if (!isSupineSym && !requestsSupine) continue;

        if (requestsSupine && !isSupineSym) {
          const sym = symMap.get(actL.symbol_instance.symbol);
          const bodyBB = unionBBoxes((sym?.layers || []).map(layerStaticBBox));
          if (bodyBB && bodyBB.height > bodyBB.width * 1.2) {
            errors.push(
              `[${aspect}] [Gate5/StandingInBed] ${shot.id}.${actL.id}: posture='lying_supine' uses upright standing symbol '${actL.symbol_instance.symbol}'!`
            );
          }
        }

        const backPos = Array.isArray(backSp.transform?.position) ? backSp.transform.position : [0, 0];
        const actPos = Array.isArray(actL.transform?.position) ? actL.transform.position : [0, 0];
        if (Math.abs(actPos[0] - backPos[0]) < 160) {
          const zAct = actL.transform?.z ?? 0;
          if (zAct <= zBack || (frontSp && zAct >= zFront)) {
            errors.push(
              `[${aspect}] [Gate5/SandwichZOrder] ${shot.id}.${actL.id}: occupant z=${zAct} violates sandwich container '${spSuffix}' (z_back=${zBack} < z_actor < z_front=${zFront})!`
            );
          }
        }
      }
    }
  }

  // 5B. Narrative Subtitle Group Quantifier ↔ On-Stage Distinct Character Cardinality
  // Group consecutive shots by scene (using qaShots if available, else stage symbol prefix)
  const sceneGroups = new Map();
  if (Array.isArray(qaShots) && qaShots.length > 0) {
    for (const qs of qaShots) {
      const ds = docShotMap.get(qs.shot_id);
      if (!ds) continue;
      const stageSym = (ds.layers || []).find((l) => l.symbol_instance?.symbol?.startsWith("sym_stg_"))?.symbol_instance?.symbol || "default";
      const key = qs.scene_id || stageSym;
      if (!sceneGroups.has(key)) sceneGroups.set(key, []);
      sceneGroups.get(key).push({ qs, ds });
    }
  } else {
    let groupIdx = 0;
    let prevStage = null;
    for (const ds of sceneDoc.shots || []) {
      const stageSym = (ds.layers || []).find((l) => l.symbol_instance?.symbol?.startsWith("sym_stg_"))?.symbol_instance?.symbol || ds.id;
      if (stageSym !== prevStage) {
        groupIdx++;
        prevStage = stageSym;
      }
      const key = `seg_${groupIdx}`;
      if (!sceneGroups.has(key)) sceneGroups.set(key, []);
      sceneGroups.get(key).push({ qs: null, ds });
    }
  }

  const ROLE_MATCHERS = [
    {
      label: "dwarf/miner",
      textPatterns: [
        /([二两三四五六七八九十\d]+)\s*(?:个|位|名)[^，。！？\n]{0,8}?(?:小矮人|矮人|矿工)/g,
        /我们\s*([二两三四五六七八九十\d]+)\s*(?:个)?(?:兄弟|矮人)/g,
        /([七7])\s*(?:只小碗|张小床|把小椅)/g,
      ],
      actorTest: (actorId, symId) => /dwarf|miner|elder|smith|artisan/i.test(`${actorId} ${symId}`),
    },
    {
      label: "guard/hunter",
      textPatterns: [
        /([二两三四五六七八九十\d]+)\s*(?:个|位|名)(?:猎人|卫兵|骑士|侍卫)/g,
      ],
      actorTest: (actorId, symId) => /hunter|warden|tracker|guard|knight/i.test(`${actorId} ${symId}`),
    },
  ];

  const otioSubClips = (sceneDoc.tracks || [])
    .filter((tr) => tr.kind === "subtitle" || /subtitle/i.test(tr.id || ""))
    .flatMap((tr) => tr.clips || []);
  const collectShotSubtitleText = (ds, qs) => {
    const parts = [];
    if (qs?.subtitle) parts.push(String(qs.subtitle));
    for (const l of ds.layers || []) {
      if (l.text?.content) parts.push(String(l.text.content));
    }
    if (otioSubClips.length > 0 && typeof ds.start === "number" && typeof ds.duration === "number") {
      const s0 = ds.start + 0.05;
      const s1 = ds.start + ds.duration - 0.05;
      for (const cl of otioSubClips) {
        const c0 = cl.start ?? 0;
        const c1 = c0 + (cl.duration ?? 0);
        if (c1 > s0 && c0 < s1) {
          for (const clLayer of cl.layers || []) {
            if (clLayer.text?.content) parts.push(String(clLayer.text.content));
          }
        }
      }
    }
    return parts.join(" ").trim();
  };

  for (const [sceneKey, items] of sceneGroups.entries()) {
    const subtitles = items
      .map(({ ds, qs }) => collectShotSubtitleText(ds, qs))
      .filter(Boolean)
      .join(" ");
    if (!subtitles) continue;

    const distinctActorsInScene = new Map();
    for (const { ds } of items) {
      for (const l of ds.layers || []) {
        if (l.symbol_instance?.symbol && /_act_/.test(l.id)) {
          const logicalId = l.id.replace(/^S\d+_act_/, "");
          distinctActorsInScene.set(logicalId, l.symbol_instance.symbol);
        }
      }
    }

    for (const rm of ROLE_MATCHERS) {
      const presentRoleIds = [...distinctActorsInScene.entries()]
        .filter(([aid, sid]) => rm.actorTest(aid, sid))
        .map(([aid]) => aid);
      // Only enforce cardinality when that role IS actively staged in this scene (avoids false positives on off-stage dialogue mentions!)
      if (presentRoleIds.length === 0) continue;

      let requiredCount = 0;
      let matchedPhrase = "";
      for (const re of rm.textPatterns) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(subtitles)) !== null) {
          const n = parseCnOrDigitCount(m[1]);
          if (n && n > requiredCount) {
            requiredCount = n;
            matchedPhrase = m[0];
          }
        }
      }

      if (requiredCount >= 2 && presentRoleIds.length < requiredCount) {
        const firstShotId = items[0]?.ds?.id || sceneKey;
        errors.push(
          `[${aspect}] [Gate5/CastCardinality] ${firstShotId} (${sceneKey}): narrative states '${matchedPhrase}' (expected >=${requiredCount} ${rm.label} actors), but only ${presentRoleIds.length} drawn on stage (${presentRoleIds.join(", ")})!`
        );
      }

      // 5C. Per-Shot Quantifier Check (`strictDensity: true`): when a specific coverage shot's OWN subtitle states an explicit group count
      // (e.g. "七位采矿归来的小矮人"), that shot's staged roster must NOT silently drop a member!
      if (strictDensity) {
        const COVERAGE_FOR_COUNT = new Set(["ELS", "WS", "TWO_SHOT", "MS", "OTS", "MCU", "CU"]);
        for (const { qs, ds } of items) {
          if (qs?.shot_size && !COVERAGE_FOR_COUNT.has(qs.shot_size)) continue;
          const shotSub = collectShotSubtitleText(ds, qs);
          if (!shotSub) continue;
          let shotReq = 0;
          let shotPhrase = "";
          for (const re of rm.textPatterns) {
            re.lastIndex = 0;
            let m;
            while ((m = re.exec(shotSub)) !== null) {
              const n = parseCnOrDigitCount(m[1]);
              if (n && n > shotReq) {
                shotReq = n;
                shotPhrase = m[0];
              }
            }
          }
          if (shotReq >= 2) {
            const shotRoleIds = [];
            for (const l of ds.layers || []) {
              if (l.symbol_instance?.symbol && /_act_/.test(l.id)) {
                const logicalId = l.id.replace(/^S\d+_act_/, "");
                if (rm.actorTest(logicalId, l.symbol_instance.symbol)) {
                  shotRoleIds.push(logicalId);
                }
              }
            }
            if (shotRoleIds.length > 0 && shotRoleIds.length < shotReq) {
              errors.push(
                `[${aspect}] [Gate5/ShotCastCardinality] ${ds.id} (${sceneKey}): shot subtitle states '${shotPhrase}' (expected >=${shotReq} ${rm.label} actors on stage), but shot only stages ${shotRoleIds.length} (${shotRoleIds.join(", ")})!`
              );
              break;
            }
          }
        }
      }
    }
  }
}

/**
 * Gate 6A: Instant Static `.vf` H5 Runtime Feature Parity Contract
 */
function checkStaticVfPlayerContract(sceneDoc, aspect, errors) {
  const SUPPORTED_TRANSITIONS = new Set(["fade", "wipe_left", "wipe_right", "flash_white", "iris_circle", "whip_pan"]);
  const SUPPORTED_BLENDS = new Set(["normal", "add", "screen", "multiply"]);
  const SUPPORTED_FILTERS = new Set(["drop_shadow", "glow", "blur"]);

  for (const shot of sceneDoc.shots || []) {
    for (const tr of [shot.transition_in, shot.transition_out]) {
      if (tr?.kind && !SUPPORTED_TRANSITIONS.has(tr.kind)) {
        errors.push(`[${aspect}] [Gate6/VfContract] ${shot.id}: unsupported transition kind '${tr.kind}' for .vf H5 player!`);
      }
    }
    for (const l of shot.layers || []) {
      if (l.blend_mode && !SUPPORTED_BLENDS.has(l.blend_mode)) {
        errors.push(`[${aspect}] [Gate6/VfContract] ${shot.id}.${l.id}: unsupported blend_mode '${l.blend_mode}'!`);
      }
      for (const fl of l.filters || []) {
        if (fl.kind && !SUPPORTED_FILTERS.has(fl.kind)) {
          errors.push(`[${aspect}] [Gate6/VfContract] ${shot.id}.${l.id}: unsupported filter kind '${fl.kind}'!`);
        }
      }
    }
  }

  // Verify sibling H5 runtime `vectorfilm-player.js` (if present in workspace) contains all parity capabilities
  const playerJsPath = path.join(ENGINE_HOME, "runtime", "vectorfilm-player.js");
  if (fs.existsSync(playerJsPath)) {
    const src = fs.readFileSync(playerJsPath, "utf8");
    const requiredMarkers = [
      ["_drawSymbolOffscreen", "unified offscreen symbol filter/opacity composition"],
      ["wipe_left", "wipe_left/wipe_right curtain transition"],
      ["shot.camera_shake", "camera_shake TAU envelope"],
      ["pp.warmth", "post_process warmth color grading"],
      ["inst.frame_time", "articulated SymbolInstance.frame_time sampling"],
      ["_drawRig3DSymbol", "native 2.5D Rig3D runtime evaluator"],
    ];
    for (const [marker, desc] of requiredMarkers) {
      if (!src.includes(marker)) {
        errors.push(`[${aspect}] [Gate6/VfPlayerRegression] vectorfilm-player.js missing '${marker}' (${desc})!`);
      }
    }
  }
}

/**
 * Gate 7: 2.5D `Rig3D` Cinematography, Posture Realization, Decoupled Mouth Tracks & Mirror PiP Cleanliness
 */
function checkRig3DCinematographyAndPosture(sceneDoc, qaShots, aspect, errors) {
  const qaByShot = new Map((qaShots || []).map((q) => [q.shot_id, q]));
  const symMap = new Map((sceneDoc.symbols || []).map((s) => [s.id, s]));

  for (const shot of sceneDoc.shots || []) {
    const layers = shot.layers || [];
    const qs = qaByShot.get(shot.id);
    const rigActors = layers.filter((l) => l.symbol_instance?.rig3d_track);

    // 7A. Prevent ensemble mass back-turning (`> 1` rear-turned actor in `>= 3` actor shots)
    if (rigActors.length >= 3) {
      const rearTurned = rigActors.filter((l) =>
        (l.symbol_instance.rig3d_track.poses || []).some((p) => Math.abs(p.pelvisRot?.[1] || 0) > 95)
      );
      if (rearTurned.length > 1) {
        errors.push(
          `[${aspect}] [Gate7/Rig3DOtsMassBackTurn] ${shot.id}: ${rearTurned.length}/${rigActors.length} Rig3D actors turned >95° away from camera simultaneously!`
        );
      }
    }

    // 7B. Enforce true 3D seated hip/knee flexion & decoupled mouth_kfs track
    for (const l of rigActors) {
      const tr = l.symbol_instance.rig3d_track;
      const poses = tr.poses || [];
      if (poses.length > 38 && !Array.isArray(tr.mouth_kfs)) {
        errors.push(
          `[${aspect}] [Gate7/Rig3DPoseBloat] ${shot.id}.${l.id}: ${poses.length} un-decoupled full-body poses without 'mouth_kfs' track!`
        );
      }
      if (qs) {
        const logicalId = l.id.replace(/^S\d+_act_/, "");
        const qaAct = (qs.actors || []).find((a) => a.actor_id === logicalId);
        if (qaAct?.posture === "seated" && poses.length > 0) {
          const hasHipBend = poses.some((p) => Math.abs((p.legL?.hip?.[0] ?? p.legL_hp?.[0] ?? 0)) >= 45);
          if (!hasHipBend) {
            errors.push(
              `[${aspect}] [Gate7/Rig3DStandingInChair] ${shot.id}.${l.id}: actor marked posture='seated' has unbent standing legs in Rig3D track!`
            );
          }
        }
        // 7D. Enforce Disney "Eyes Alive" live micro-saccades on awake standing dialogue shots >= 3.0s
        if (
          qaAct?.vitality === "awake" &&
          qaAct?.posture === "standing" &&
          !qaAct?.is_moving &&
          (shot.duration || 0) >= 3.0 &&
          poses.length >= 4
        ) {
          const g0 = poses[0].gaze || [0, 0];
          const hasSaccade = poses.some(
            (p) => Math.hypot((p.gaze?.[0] ?? 0) - g0[0], (p.gaze?.[1] ?? 0) - g0[1]) > 0.8
          );
          if (!hasSaccade) {
            errors.push(
              `[${aspect}] [Gate7/Rig3DFrozenGaze] ${shot.id}.${l.id}: awake character has frozen dead-stare gaze across ${poses.length} poses (${shot.duration}s)!`
            );
          }
        }
      }
    }

    // 7C. Prevent portal spirit double-ghosting over 2.5D PiP vision reflections
    const hasPip = layers.some((l) => /_pip_/.test(l.id));
    if (hasPip && rigActors.length > 0 && qs) {
      for (const qaAct of qs.actors || []) {
        if (qaAct.locomotion === "none") {
          const portalL = layers.find((l) => l.id === `${shot.id}_act_${qaAct.actor_id}`);
          const opKfs = portalL?.transform?.opacity?.keyframes;
          if (Array.isArray(opKfs)) {
            const minOp = Math.min(...opKfs.map((k) => Number(k[1] ?? 1)));
            if (minOp > 0.05) {
              errors.push(
                `[${aspect}] [Gate7/MirrorPipDoubleGhost] ${shot.id}.${portalL.id}: immobile portal spirit retains opacity=${minOp} over active PiP reflection!`
              );
            }
          }
        }
      }
    }

    // 7E. Enforce OTS foreground listener depth (`z >= primary.z`) & awake reaction-cutaway targeting + vacated bier clearance!
    if (rigActors.length > 0 && qs) {
      const primLayer = layers.find((l) => l.id === `${shot.id}_act_${qs.primary_subject}`);
      const primZ = Number(primLayer?.transform?.z ?? 12);
      if (qs.shot_size === "OTS") {
        for (const l of rigActors) {
          if (l === primLayer) continue;
          const isRear = (l.symbol_instance?.rig3d_track?.poses || []).some(
            (p) => Math.abs(p.pelvisRot?.[1] || 0) > 95 && Math.abs(p.pelvisRot?.[2] || 0) < 35
          );
          const lz = Number(l.transform?.z ?? 12);
          if (isRear && lz < primZ - 0.05) {
            errors.push(
              `[${aspect}] [Gate7/Rig3DOtsBehindSpeaker] ${shot.id}.${l.id}: rear-turned OTS listener is BEHIND primary speaker (z=${lz} < primary z=${primZ})!`
            );
          }
        }
      }
      if (qs.shot_type === "reaction_cutaway") {
        const primQa = (qs.actors || []).find((a) => a.actor_id === qs.primary_subject);
        const hasAwakeMobile = (qs.actors || []).some(
          (a) => a.actor_id !== qs.primary_subject && a.vitality === "awake" && a.locomotion !== "none"
        );
        if (primQa?.vitality === "unconscious" && hasAwakeMobile) {
          errors.push(
            `[${aspect}] [Gate7/ReactionCutawayUnconscious] ${shot.id}: reaction_cutaway targeted unconscious '${qs.primary_subject}' while awake listeners were present!`
          );
        }
      }
      if (["TWO_SHOT", "OTS", "MCU", "CU"].includes(qs.shot_size)) {
        const anySupine = (qs.actors || []).some((a) => a.posture === "lying_supine" || a.mounted_on);
        if (!anySupine) {
          for (const sp of qs.setpieces || []) {
            if (sp.required_posture === "lying_supine") {
              const spBackL = layers.find((l) => l.id === `${shot.id}_sp_back_${sp.id}`);
              if (spBackL && Number(spBackL.transform?.z ?? 0) >= 10.5) {
                errors.push(
                  `[${aspect}] [Gate7/VacatedContainerBlocking] ${shot.id}: empty supine container '${sp.id}' blocks foreground dialogue at z=${spBackL.transform.z}!`
                );
              }
            }
          }
        }
      }
    }
    void symMap;
  }
}

/**
 * Gate 8: Cinematic Shot-Phrase Density, Micro-Montage & Anti-Monotony Editorial Rhythm Gate
 */
export function checkCinematicRhythmAndDensity(sceneDoc, qaShots = [], aspect = "16:9", errors = [], { strictDensity = false } = {}) {
  if (!Array.isArray(qaShots) || qaShots.length < 4) return errors;

  // 8A. Anti-Monotony Framing Gate: prohibit 5+ consecutive shots in the same scene with identical `shot_size`
  let streak = 1;
  for (let i = 1; i < qaShots.length; i++) {
    const prev = qaShots[i - 1];
    const curr = qaShots[i];
    if (curr.scene_id && curr.scene_id === prev.scene_id && curr.shot_size === prev.shot_size) {
      streak++;
      const limit = strictDensity ? 4 : 5;
      if (streak >= limit) {
        errors.push(
          `[${aspect}] [Gate8/MonotonousFraming] Scene '${curr.scene_id}' (${curr.shot_id}): ${streak} consecutive identical '${curr.shot_size}' shots -> flat talking-head monotony!`
        );
        break;
      }
    } else {
      streak = 1;
    }
  }

  // 8B. Physical & Anatomical Micro-Socket Integrity (always enforced across all films!):
  //  - Prohibit `ECU_EYES / ECU_MOUTH / ECU_HANDS / ECU_FEET` on non-humanoid immobile fixtures (e.g. magic mirror)
  //  - Prohibit `ECU_FEET` on horizontal `lying_supine` actors
  //  - Prohibit 42% adult-giant height outliers inside a standing dwarf ensemble
  const symMap = new Map((sceneDoc?.symbols || []).map((s) => [s.id, s]));
  const docShotMap = new Map((sceneDoc?.shots || []).map((s) => [s.id, s]));
  const ANATOMY_ECU_SIZES = new Set(["ECU_EYES", "ECU_MOUTH", "ECU_HANDS", "DETAIL_HANDS", "ECU_FEET"]);

  let reportedDwarfOutlier = false;
  for (const qs of qaShots) {
    if (ANATOMY_ECU_SIZES.has(qs.shot_size) && qs.primary_subject) {
      const subjAct = (qs.actors || []).find((a) => a.actor_id === qs.primary_subject);
      const ds = docShotMap.get(qs.shot_id);
      const actLayer = (ds?.layers || []).find((l) => l.id === `${qs.shot_id}_act_${qs.primary_subject}`);
      const sym = actLayer?.symbol_instance?.symbol ? symMap.get(actLayer.symbol_instance.symbol) : null;
      const isImmobileNonHuman =
        !sym?.rig3d &&
        ((subjAct?.locomotion === "none" && subjAct?.posture !== "lying_supine") ||
          /mirror|oracle|portal|statue/i.test(`${qs.primary_subject} ${subjAct?.prefab_id || ""}`));
      if (isImmobileNonHuman) {
        errors.push(
          `[${aspect}] [Gate8/NonHumanoidSocketECU] ${qs.shot_id} (${qs.scene_id}): humanoid anatomy close-up '${qs.shot_size}' targets immobile non-humanoid fixture '${qs.primary_subject}'!`
        );
      }
      if (qs.shot_size === "ECU_FEET" && subjAct?.posture === "lying_supine") {
        errors.push(
          `[${aspect}] [Gate8/SupineFeetECU] ${qs.shot_id} (${qs.scene_id}): 'ECU_FEET' targets '${qs.primary_subject}' who is already horizontal 'lying_supine'!`
        );
      }
    }

    // Dwarf Ensemble Stature Consistency Check (`maxH / minH <= 1.28`)
    if (!reportedDwarfOutlier) {
      const standingDwarfs = (qs.actors || []).filter(
        (a) =>
          a.posture === "standing" &&
          /dwarf|矮人/.test(`${a.actor_id} ${a.prefab_id || ""}`.toLowerCase()) &&
          a.world_box &&
          a.world_box.y1 - a.world_box.y0 > 20
      );
      if (standingDwarfs.length >= 3) {
        const heights = standingDwarfs.map((a) => a.world_box.y1 - a.world_box.y0);
        const minH = Math.min(...heights);
        const maxH = Math.max(...heights);
        if (maxH / Math.max(1, minH) > 1.28) {
          errors.push(
            `[${aspect}] [Gate8/DwarfStatureOutlier] ${qs.shot_id} (${qs.scene_id}): standing dwarf height outlier (${minH.toFixed(1)}px vs ${maxH.toFixed(1)}px, ratio=${(maxH / minH).toFixed(2)} > 1.28)!`
          );
          reportedDwarfOutlier = true;
        }
      }
    }
  }

  // 8C. Coarse-to-Fine DirectorRoom Strict Density & Anti-Template Gate (`strictDensity: true`):
  //     Verifies multi-shot visual decomposition, post-TTS sub-second retention, and rejects cookie-cutter 3-shot stamps!
  if (strictDensity) {
    const distinctSizes = new Set(qaShots.map((s) => s.shot_size));
    if (qaShots.length >= 6 && distinctSizes.size < 3) {
      errors.push(
        `[${aspect}] [Gate8/LowShotVariety] Film uses only ${distinctSizes.size} shot size(s) across ${qaShots.length} shots (require >= 3 distinct scales)!`
      );
    }
    const docShots = (sceneDoc?.shots || []).filter((s) => !/^S00_TITLE$|^S\d+_END$|^S99_END$/.test(s.id));
    const subSecDocShots = docShots.filter((s) => Number(s.duration || 2) < 1.0);
    const hasMicroOrSocket =
      subSecDocShots.length > 0 ||
      qaShots.some((s) => ["ECU_EYES", "ECU_HANDS", "ECU_MOUTH", "ECU_FEET", "DETAIL_HANDS", "ENV_PILLOW"].includes(s.shot_size));
    if (qaShots.length >= 8 && !hasMicroOrSocket) {
      errors.push(
        `[${aspect}] [Gate8/MissingCinemaPhrases] ${qaShots.length}-shot sequence has 0 sub-second (<1.0s) micro-cuts and 0 socket/pillow shots (ECU_EYES/ECU_HANDS/ENV_PILLOW)!`
      );
    }
    if (docShots.length >= 16 && subSecDocShots.length === 0) {
      errors.push(
        `[${aspect}] [Gate8/PostTtsSubSecondLost] ${docShots.length}-shot film lost ALL sub-second (<1.0s) cuts after TTS baking!`
      );
    }

    // Reject micro-detail socket inserts (`ECU_EYES/HANDS/MOUTH/FEET`) stretched past 1.25s by voiceover scaling
    const stretchedSockets = qaShots.filter(
      (s) => s.shot_type === "micro_detail" && ANATOMY_ECU_SIZES.has(s.shot_size) && Number(s.duration || 0) > 1.25
    );
    if (stretchedSockets.length > 0) {
      const sample = stretchedSockets.slice(0, 3).map((s) => `${s.shot_id}(${s.shot_size}=${Number(s.duration).toFixed(2)}s)`).join(", ");
      errors.push(
        `[${aspect}] [Gate8/StretchedMicroSocket] ${stretchedSockets.length} physiological micro-socket shot(s) stretched > 1.25s (${sample})!`
      );
    }

    // Anti-Cookie-Cutter Phrase Triplet Gate: prohibit repeating the exact same 3-shot `(size:angle)` phrase >= 4 times across scenes!
    if (qaShots.length >= 20) {
      const tripletScenes = new Map();
      const tripletCounts = new Map();
      for (let i = 0; i <= qaShots.length - 3; i++) {
        const a = qaShots[i], b = qaShots[i + 1], c = qaShots[i + 2];
        const hasStyledCut =
          [a, b, c].some((x) => ANATOMY_ECU_SIZES.has(x.shot_size) || Boolean(x.camera_angle));
        if (!hasStyledCut) continue;
        const sig = `${a.shot_size}:${a.camera_angle || "lvl"} -> ${b.shot_size}:${b.camera_angle || "lvl"} -> ${c.shot_size}:${c.camera_angle || "lvl"}`;
        tripletCounts.set(sig, (tripletCounts.get(sig) || 0) + 1);
        if (!tripletScenes.has(sig)) tripletScenes.set(sig, new Set());
        if (a.scene_id) tripletScenes.get(sig).add(a.scene_id);
      }
      for (const [sig, count] of tripletCounts.entries()) {
        const scSet = tripletScenes.get(sig);
        if (count >= 4 && scSet && scSet.size >= 3) {
          errors.push(
            `[${aspect}] [Gate8/CookieCutterTriplet] Mechanical 3-shot stamp '${sig}' repeated ${count} times across ${scSet.size} scenes!`
          );
          break;
        }
      }
    }
  }

  return errors;
}

/**
 * Gate 9: Rig3D Character Anatomy, Topological Z-Order, Kinematics, Ensemble Distinctiveness & Macro-Socket Framing Gate
 */
export function checkRig3DCharacterAnatomyAndFraming(sceneDoc, qaShots = [], aspect = "16:9", errors = []) {
  const symbols = sceneDoc?.symbols || [];
  const rigSyms = symbols.filter((s) => Boolean(s?.rig3d?.spec));
  if (rigSyms.length === 0) return errors;

  const symMap = new Map(rigSyms.map((s) => [s.id, s]));
  const W = sceneDoc?.canvas?.width || 1280;
  const H = sceneDoc?.canvas?.height || 720;

  // 9A & 9E. Symbol-Level Topological Draw-Order Invariants & Ensemble Dwarf Distinctiveness
  const dwarfTraitSigs = new Set();
  const dwarfColorSigs = new Set();
  const dwarfSyms = [];
  for (const sym of rigSyms) {
    const spec = sym.rig3d.spec;
    const ev = evaluateRig3DPose(spec, {});
    const bhZ = ev.parts?.back_hair?.z;
    const nkZ = ev.parts?.neck?.z;
    if (typeof bhZ === "number" && typeof nkZ === "number" && bhZ >= nkZ) {
      errors.push(
        `[${aspect}] [Gate9/TopologicalZInversion] ${sym.id}: back_hair.z (${bhZ}) >= neck.z (${nkZ}) -> hair renders in front of throat like a beard!`
      );
    }
    const bdZ = ev.parts?.beard?.z;
    const moZ = ev.parts?.mouth_outer?.z;
    if (typeof bdZ === "number" && typeof moZ === "number" && bdZ >= moZ) {
      errors.push(
        `[${aspect}] [Gate9/TopologicalZInversion] ${sym.id}: beard.z (${bdZ}) >= mouth_outer.z (${moZ}) -> lip-sync buried behind beard!`
      );
    }
    if (spec.archetype === "dwarf" && !/_pip_/i.test(sym.id)) {
      dwarfSyms.push(sym);
      dwarfTraitSigs.add(`${spec.headgear || "cap"}|${spec.beard || "full"}|${Boolean(spec.hasGlasses)}`);
      const p = (spec.colors?.primary || []).slice(0, 3).join(",");
      const h = (spec.colors?.hair || []).slice(0, 3).join(",");
      dwarfColorSigs.add(`${p}|${h}`);
    }
  }
  if (dwarfSyms.length >= 3) {
    if (dwarfTraitSigs.size < Math.min(3, dwarfSyms.length)) {
      errors.push(
        `[${aspect}] [Gate9/ClonedEnsembleDwarfs] ${dwarfSyms.length} dwarf symbols share only ${dwarfTraitSigs.size} silhouette trait combination(s) (headgear/beard/glasses)!`
      );
    }
    if (dwarfColorSigs.size < dwarfSyms.length) {
      errors.push(
        `[${aspect}] [Gate9/ClonedEnsembleDwarfs] ${dwarfSyms.length} dwarf symbols have colliding tunic+hair color palettes (${dwarfColorSigs.size} unique < ${dwarfSyms.length})!`
      );
    }
  }

  // 9B, 9C, 9D, 9F, 9G. Shot & Track-Level Kinematics, Sub-Part Filter Isolation & Macro-Socket Framing
  const qaByShotId = new Map((qaShots || []).map((q) => [q.shot_id, q]));
  const MACRO_ORGAN_SIZES = new Set(["ECU_EYES", "ECU_MOUTH", "ECU_HANDS", "DETAIL_HANDS", "ECU_FEET"]);
  let totalPoses = 0;
  let hyperDualElbowPoses = 0;

  const sampleAnim2D = (anim, lt, fb = [0, 0]) => {
    if (Array.isArray(anim) && anim.length >= 2) return anim;
    const kfs = anim?.keyframes;
    if (!Array.isArray(kfs) || kfs.length === 0) return fb;
    if (lt <= kfs[0][0]) return kfs[0][1];
    const last = kfs[kfs.length - 1];
    if (lt >= last[0]) return last[1];
    for (let i = 0; i < kfs.length - 1; i++) {
      const a = kfs[i], b = kfs[i + 1];
      if (lt >= a[0] && lt <= b[0]) {
        const u = (lt - a[0]) / Math.max(1e-5, b[0] - a[0]);
        return [a[1][0] + (b[1][0] - a[1][0]) * u, a[1][1] + (b[1][1] - a[1][1]) * u];
      }
    }
    return last[1];
  };
  const sampleAnimNum = (anim, lt, fb = 1) => {
    if (typeof anim === "number") return anim;
    const kfs = anim?.keyframes;
    if (!Array.isArray(kfs) || kfs.length === 0) return fb;
    if (lt <= kfs[0][0]) return kfs[0][1];
    const last = kfs[kfs.length - 1];
    if (lt >= last[0]) return last[1];
    for (let i = 0; i < kfs.length - 1; i++) {
      const a = kfs[i], b = kfs[i + 1];
      if (lt >= a[0] && lt <= b[0]) {
        const u = (lt - a[0]) / Math.max(1e-5, b[0] - a[0]);
        return a[1] + (b[1] - a[1]) * u;
      }
    }
    return last[1];
  };

  for (const shot of sceneDoc?.shots || []) {
    const qs = qaByShotId.get(shot.id);
    const dur = Number(shot.duration || 2);
    for (const l of shot.layers || []) {
      const symId = l.symbol_instance?.symbol;
      const sym = symId ? symMap.get(symId) : null;
      if (!sym) continue;

      // 9G. Prohibit drop_shadow / glow directly on Rig3D layers (duplicates across 40 face/bang sub-shapes!)
      if (Array.isArray(l.filters) && l.filters.some((f) => f?.kind === "drop_shadow" || f?.kind === "glow")) {
        errors.push(
          `[${aspect}] [Gate9/Rig3DSubPartShadowBleed] ${shot.id}.${l.id}: Rig3D layer carries '${l.filters.map((f) => f.kind).join(",")}' filter which bleeds across internal bang/face sub-paths!`
        );
      }

      const track = l.symbol_instance?.rig3d_track;
      const poses = track?.poses || [];
      for (const p of poses) {
        totalPoses++;
        const pRoll = Math.abs(p.pelvisRot?.[2] || 0);
        if (pRoll < 40) {
          const netYaw = Math.abs((p.pelvisRot?.[1] || 0) + (p.spineRot?.[1] || 0) + (p.headRot?.[1] || 0));
          if (netYaw > 86) {
            errors.push(
              `[${aspect}] [Gate9/ExcessiveBackTurnYaw] ${shot.id}.${l.id} (t=${p.t}s): upright actor turned ${netYaw.toFixed(1)}° (> 86°) into faceless back-of-head!`
            );
            break;
          }
        }
        const elL = Math.abs(p.armL?.elbow ?? p.armL_el ?? 0);
        const elR = Math.abs(p.armR?.elbow ?? p.armR_el ?? 0);
        if (elL > 108 && elR > 108) hyperDualElbowPoses++;
      }

      // 9C. Detect Knee-Sliding Locomotion (moving > 45px in world X while both knees are bent > 72° during active walk phase!)
      const posKfs = l.transform?.position?.keyframes;
      if (Array.isArray(posKfs) && posKfs.length >= 2 && poses.length > 0) {
        const p0 = posKfs[0][1], p1 = posKfs[posKfs.length - 1][1];
        const moveEndT = Number(posKfs[posKfs.length - 1][0] || 0);
        const dx = Math.hypot((p1?.[0] || 0) - (p0?.[0] || 0), (p1?.[1] || 0) - (p0?.[1] || 0));
        if (dx > 45 && moveEndT > 0.35) {
          const walkWindowPoses = poses.filter((p) => Number(p.t ?? 0) <= moveEndT * 0.65);
          const allKneeling =
            walkWindowPoses.length > 0 &&
            walkWindowPoses.every(
              (p) =>
                Math.abs(p.legL?.knee ?? p.legL_kn ?? 0) > 72 &&
                Math.abs(p.legR?.knee ?? p.legR_kn ?? 0) > 72
            );
          if (allKneeling) {
            errors.push(
              `[${aspect}] [Gate9/KneeSlidingLocomotion] ${shot.id}.${l.id}: actor slides ${dx.toFixed(0)}px across floor frozen on bent knees without walking!`
            );
          }
        }
      }

      // 9F. Macro-Socket Screen-Space Framing Verification (`ECU_EYES`, `ECU_MOUTH`, `ECU_HANDS`, `ECU_FEET`)
      if (qs && MACRO_ORGAN_SIZES.has(qs.shot_size) && l.id === `${shot.id}_act_${qs.primary_subject}` && track) {
        const midT = dur * 0.5;
        const ev = evaluateRig3DTrackAt(sym.rig3d, track, midT);
        const sks = ev?.sockets || {};
        let sk = sks.head;
        if (qs.shot_size === "ECU_EYES") sk = sks.eyes || sks.head;
        else if (qs.shot_size === "ECU_MOUTH") sk = sks.mouth || sks.head;
        else if (qs.shot_size === "ECU_FEET") sk = sks.feet || sks.torso;
        else sk = (sks.hand_l && sks.hand_r ? (sks.hand_l.y <= sks.hand_r.y ? sks.hand_l : sks.hand_r) : (sks.hand_r || sks.hand_l)) || sks.torso;
        if (sk) {
          const wp = sampleAnim2D(l.transform?.position, midT, [W * 0.5, H * 0.75]);
          const sc = Array.isArray(l.transform?.scale) ? l.transform.scale : [1, 1];
          const worldOrgan = [wp[0] + sk.x * sc[0], wp[1] + sk.y * sc[1]];
          const camPos = sampleAnim2D(shot.camera?.position, midT, [0, 0]);
          const camZoom = sampleAnimNum(shot.camera?.zoom, midT, 1);
          const sx = W * 0.5 + (worldOrgan[0] - W * 0.5 - camPos[0]) * camZoom;
          const sy = H * 0.5 + (worldOrgan[1] - H * 0.5 - camPos[1]) * camZoom;
          if (sx < W * 0.08 || sx > W * 0.92 || sy < H * 0.06 || sy > H * 0.92) {
            errors.push(
              `[${aspect}] [Gate9/MacroSocketOffScreen] ${shot.id} (${qs.shot_size} on '${qs.primary_subject}'): target 3D organ projects off-frame at (${sx.toFixed(1)}, ${sy.toFixed(1)}) outside ${W}x${H}!`
            );
          }
        }
      }
    }
  }

  if (totalPoses >= 10 && hyperDualElbowPoses / totalPoses > 0.08) {
    errors.push(
      `[${aspect}] [Gate9/KangarooElbowHyperFlexion] ${hyperDualElbowPoses}/${totalPoses} poses (${((hyperDualElbowPoses / totalPoses) * 100).toFixed(1)}% > 8%) suffer dual >108° chin-clamped elbow hyper-flexion!`
    );
  }

  return errors;
}

/**
 * Gate 10: True-Vector Hygiene, Universal Facial Anatomy (`mouthY > eyeY`), Posture Stature & Held-Prop Fidelity
 */
function checkTrueVectorHygieneAndPropFidelity(sceneDoc, qaShots, aspect, errors) {
  const symbols = sceneDoc.symbols || [];
  const symMap = new Map(symbols.map((s) => [s.id, s]));

  // 10A. Symbol Part-Count Hygiene & Non-Empty Geometry Guarantee
  //      (blocks both 1,800-part VTracer raster-mosaic bloat AND 0-part invisible supine/actor symbols!)
  for (const sym of symbols) {
    if (sym.rig3d) continue;
    const partCount = (sym.layers || []).length + (sym.parts || []).length;
    if (partCount < 1) {
      errors.push(
        `[${aspect}] [Gate10/EmptySymbolGeometry] ${sym.id}: symbol has 0 drawable vector layers/parts (invisible actor/prop/setpiece)!`
      );
    } else if (partCount > 450) {
      errors.push(
        `[${aspect}] [Gate10/SymbolBloat] ${sym.id}: contains ${partCount} vector layers (> 450 true-vector modular cap; indicates traced raster mosaic bloat)!`
      );
    }
  }

  // 10B. Universal Facial Anatomy Invariant across ALL upright/kneeling/seated character & spirit symbols
  for (const sym of symbols) {
    if (/_supine$/.test(sym.id) || sym.rig3d) continue;
    const layers = sym.layers || [];
    const openEyeBoxes = layers
      .filter((l) => l.slot === "eyes" && l.slot_variant === "open")
      .map(layerStaticBBox)
      .filter(Boolean);
    const mouthBoxes = layers
      .filter((l) => l.slot === "mouth" && (l.slot_variant === "X" || l.slot_variant === "D"))
      .map(layerStaticBBox)
      .filter(Boolean);
    if (openEyeBoxes.length === 0 || mouthBoxes.length === 0) continue;

    const eyeBB = unionBBoxes(openEyeBoxes);
    const mouthBB = unionBBoxes(mouthBoxes);
    if (eyeBB && mouthBB && !(mouthBB.cy > eyeBB.cy + 2.0)) {
      errors.push(
        `[${aspect}] [Gate10/InvertedMouthAboveEyes] ${sym.id}: mouth center Y (${mouthBB.cy.toFixed(1)}) is not below eye center Y (${eyeBB.cy.toFixed(1)})!`
      );
    }
    const headBoxes = layers
      .filter((l) => l.anatomy_role === "head_base")
      .map(layerStaticBBox)
      .filter(Boolean);
    if (headBoxes.length > 0 && mouthBB) {
      const headBB = unionBBoxes(headBoxes);
      if (
        headBB &&
        (mouthBB.cx < headBB.minX - 5 ||
          mouthBB.cx > headBB.maxX + 5 ||
          mouthBB.cy < headBB.minY - 4 ||
          mouthBB.cy > headBB.maxY + 8)
      ) {
        errors.push(
          `[${aspect}] [Gate10/DetachedMouthOutsideHead] ${sym.id}: mouth center (${mouthBB.cx.toFixed(1)}, ${mouthBB.cy.toFixed(1)}) falls outside head_base [${headBB.minX.toFixed(1)}..${headBB.maxX.toFixed(1)}, ${headBB.minY.toFixed(1)}..${headBB.maxY.toFixed(1)}]!`
        );
      }
    }
  }

  // 10C. Kneeling / Seated Posture Stature Realism (must be genuinely lower than upright standing height!)
  for (const sym of symbols) {
    const m = sym.id.match(/^(sym_des2d_.+)_(kneel|seated)$/);
    if (!m) continue;
    const upSym = symMap.get(m[1]);
    if (!upSym) continue;
    const subBB = unionBBoxes((sym.layers || []).filter((l) => l.vector_shape).map(layerStaticBBox).filter(Boolean));
    const upBB = unionBBoxes((upSym.layers || []).filter((l) => l.vector_shape).map(layerStaticBBox).filter(Boolean));
    if (subBB && upBB && upBB.height > 80 && subBB.height >= upBB.height * 0.92) {
      errors.push(
        `[${aspect}] [Gate10/StretchedPostureHeight] ${sym.id}: ${m[2]} symbol height (${subBB.height.toFixed(1)}px) is not physically lowered below upright '${upSym.id}' (${upBB.height.toFixed(1)}px)!`
      );
    }
  }

  // 10D. Held-Prop Screenplay Reconciliation (`held_item` -> compiled `_held_` layer!)
  if (Array.isArray(qaShots) && qaShots.length > 0) {
    const docShotMap = new Map((sceneDoc.shots || []).map((s) => [s.id, s]));
    for (const qs of qaShots) {
      const ds = docShotMap.get(qs.shot_id);
      if (!ds) continue;
      for (const act of qs.actors || []) {
        if (!act.held_item || act.vitality !== "awake" || act.posture === "lying_supine") continue;
        if (act.pose_requested === "weep" || act.pose_requested === "recoil") continue;
        // Generic placeholder items (`prop`, `item`, `none`, `object`) intentionally render an empty hand (no blue-diamond fallback!)
        if (/^(prop|item|object|thing|none|null|empty)$/i.test(String(act.held_item).trim())) continue;
        const prefix = `${ds.id}_held_${act.actor_id}_`;
        const hasHeldLayer = (ds.layers || []).some((l) => String(l.id || "").startsWith(prefix));
        if (!hasHeldLayer) {
          errors.push(
            `[${aspect}] [Gate10/MissingHeldProp] ${ds.id} (${act.actor_id}): screenplay specifies held_item='${act.held_item}', but no '${prefix}*' prop layer was compiled!`
          );
        }
      }
    }
  }
}

/**
 * Runs all deterministic Project-File QA Gates (`Gates 1..10`) in ~20-50ms with zero GPU/browser cost.
 */
export function auditCompiledProjectDocument(
  sceneDoc,
  qaShots = [],
  { aspect = "16:9", strictDensity = false, story = null, setDressingMap = null } = {}
) {
  const errors = [];
  checkHumanoidRigsAndDualArms(sceneDoc, aspect, errors);
  checkDeformPivotsAndParallax(sceneDoc, aspect, errors);
  checkPostureFacialAnatomy(sceneDoc, aspect, errors);
  checkNarrativeCardinalityAndContainers(sceneDoc, qaShots, aspect, errors, { strictDensity });
  checkStaticVfPlayerContract(sceneDoc, aspect, errors);
  checkRig3DCinematographyAndPosture(sceneDoc, qaShots, aspect, errors);
  checkCinematicRhythmAndDensity(sceneDoc, qaShots, aspect, errors, { strictDensity });
  checkRig3DCharacterAnatomyAndFraming(sceneDoc, qaShots, aspect, errors);
  checkTrueVectorHygieneAndPropFidelity(sceneDoc, qaShots, aspect, errors);
  errors.push(...auditPureVectorSceneGraph(sceneDoc, qaShots, { aspect, story, setDressingMap }));
  return errors;
}

/**
 * Gate 6B: Automated Headless Chromium `.vf` (`VectorFilmPlayer`) vs Native WebGPU (`.json`) Pixel-Residual Gate.
 * Executed automatically in `--qa strict` (or when `vfParity: true` is requested).
 */
export async function runVfDualEngineParityGate(scenePath, sceneDoc, { aspect = "16:9", maxGt40Pct = 6.0 } = {}) {
  const playerJsPath = path.join(ENGINE_HOME, "runtime", "vectorfilm-player.js");
  const edgePaths = [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  ];
  const browserBin = edgePaths.find((p) => fs.existsSync(p));
  if (!fs.existsSync(playerJsPath) || !browserBin) {
    return { skipped: true, reason: "player.js or headless Chromium/Edge not found", samples: [], errors: [] };
  }

  const W = sceneDoc.canvas?.width || 1280;
  const H = sceneDoc.canvas?.height || 720;
  const shots = (sceneDoc.shots || []).filter((s) => s.id !== "S00_TITLE" && s.id !== "S99_END");
  if (!shots.length) return { skipped: true, reason: "no editorial shots", samples: [], errors: [] };

  // Auto-select up to 3 high-risk representative timestamps:
  //  1. Shot with PiP/glow/screen filter or translucent symbol
  //  2. Shot with wipe/fade transition or camera_shake
  //  3. Shot with multi-character ensemble or strong warmth color grade
  const picks = [];
  const usedIds = new Set();
  const addPick = (shot, localT, tag) => {
    if (!shot || usedIds.has(shot.id)) return;
    usedIds.add(shot.id);
    const t = Number((shot.start + Math.max(0.08, Math.min(shot.duration - 0.08, localT))).toFixed(2));
    picks.push({ id: `${shot.id}_${tag}`, shot_id: shot.id, t });
  };

  const pipShot = shots.find((s) =>
    (s.layers || []).some((l) => l.symbol_instance && ((l.filters && l.filters.length > 0) || (l.blend_mode && l.blend_mode !== "normal")))
  );
  addPick(pipShot, (pipShot?.duration || 2) * 0.5, "pip_filter");

  const wipeShot = shots.find((s) => s.transition_in?.kind === "wipe_left" || s.transition_in?.kind === "wipe_right");
  if (wipeShot) {
    addPick(wipeShot, (wipeShot.transition_in.duration || 0.5) * 0.5, "wipe");
  } else {
    const shakeShot = shots.find((s) => s.camera_shake);
    addPick(shakeShot, (shakeShot?.camera_shake?.start || 0.14) + 0.12, "shake");
  }

  const ensembleOrWarmShot =
    shots.find((s) => (s.layers || []).filter((l) => /_act_/.test(l.id)).length >= 4) ||
    shots.reduce((best, cur) => (Math.abs(cur.post_process?.warmth || 0) > Math.abs(best?.post_process?.warmth || 0) ? cur : best), shots[0]);
  addPick(ensembleOrWarmShot, (ensembleOrWarmShot?.duration || 2) * 0.5, "ensemble_grade");

  if (picks.length === 0) addPick(shots[0], shots[0].duration * 0.5, "mid");

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vf-dual-qa-"));
  const vfPath = path.join(tmpDir, "audit.vf");
  const errors = [];
  const sampleReports = [];

  try {
    const studioBin = resolveEngineBinary();
    execFileSync(
      studioBin,
      ["export", path.resolve(scenePath), "--fps", "24", "--out", vfPath],
      {
        cwd: path.dirname(scenePath),
        env: { ...process.env, VECTORFILM_VF_COVER: "0" },
        stdio: "ignore",
      }
    );

    for (const pk of picks) {
      renderGpuFrame(scenePath, {
        time: pk.t,
        width: W,
        height: H,
        outPath: path.join(tmpDir, `${pk.id}_gpu.png`),
      });
    }

    let resolveDone;
    const donePromise = new Promise((r) => { resolveDone = r; });
    const browserErrors = [];

    const html = `<!doctype html><html><head><meta charset="utf-8"></head>
<body style="margin:0;background:#000"><canvas id="cv" width="${W}" height="${H}"></canvas>
<script src="/player.js"></script>
<script>
(async () => {
  try {
    const cv = document.getElementById("cv");
    const player = new VectorFilmPlayer(cv);
    const buf = await (await fetch("/audit.vf")).arrayBuffer();
    const project = await VectorFilmPlayer.decodeVf(buf);
    player.load(project, 0);
    await new Promise(r => setTimeout(r, 120));
    for (const pk of ${JSON.stringify(picks)}) {
      player.seek(pk.t);
      await fetch("/save?id=" + encodeURIComponent(pk.id), { method: "POST", body: cv.toDataURL("image/png") });
    }
    await fetch("/done", { method: "POST" });
  } catch (e) {
    await fetch("/err", { method: "POST", body: String(e && e.stack || e) });
  }
})();
</script></body></html>`;

    const server = http.createServer((req, res) => {
      const u = new URL(req.url, "http://127.0.0.1");
      if (u.pathname === "/") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(html);
      } else if (u.pathname === "/player.js") {
        res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
        res.end(fs.readFileSync(playerJsPath));
      } else if (u.pathname === "/audit.vf") {
        res.writeHead(200, { "Content-Type": "application/octet-stream" });
        res.end(fs.readFileSync(vfPath));
      } else if (u.pathname === "/save") {
        const chunks = [];
        req.on("data", (d) => chunks.push(d));
        req.on("end", () => {
          const b64 = Buffer.concat(chunks).toString("utf8").replace(/^data:image\/png;base64,/, "");
          fs.writeFileSync(path.join(tmpDir, `${u.searchParams.get("id")}_h5.png`), Buffer.from(b64, "base64"));
          res.writeHead(200);
          res.end("ok");
        });
      } else if (u.pathname === "/err") {
        const chunks = [];
        req.on("data", (d) => chunks.push(d));
        req.on("end", () => {
          browserErrors.push(Buffer.concat(chunks).toString("utf8"));
          res.writeHead(200);
          res.end("ok");
          resolveDone();
        });
      } else if (u.pathname === "/done") {
        res.writeHead(200);
        res.end("ok");
        resolveDone();
      } else {
        res.writeHead(404);
        res.end();
      }
    });

    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const port = server.address().port;
    const proc = spawn(
      browserBin,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        `--user-data-dir=${path.join(tmpDir, "profile")}`,
        `http://127.0.0.1:${port}/`,
      ],
      { stdio: "ignore" }
    );
    proc.unref();

    try {
      await Promise.race([
        donePromise,
        new Promise((_, rej) => setTimeout(() => rej(new Error("Headless H5 .vf parity timeout")), 25000)),
      ]);
    } finally {
      try { proc.kill(); } catch {}
      server.close();
    }

    if (browserErrors.length) {
      errors.push(`[${aspect}] [Gate6/VfRuntimeError] Headless H5 player threw: ${browserErrors[0]}`);
      return { skipped: false, samples: sampleReports, errors };
    }

    const decodeRgb = (p) =>
      execFileSync("ffmpeg", ["-v", "error", "-i", p, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], {
        maxBuffer: W * H * 3 + 1024 * 1024,
      });

    for (const pk of picks) {
      const gpuBuf = decodeRgb(path.join(tmpDir, `${pk.id}_gpu.png`));
      const h5Buf = decodeRgb(path.join(tmpDir, `${pk.id}_h5.png`));
      const nPx = gpuBuf.length / 3;
      let sum = 0;
      let gt40 = 0;
      for (let i = 0; i < gpuBuf.length; i += 3) {
        const d = Math.hypot(gpuBuf[i] - h5Buf[i], gpuBuf[i + 1] - h5Buf[i + 1], gpuBuf[i + 2] - h5Buf[i + 2]);
        sum += d;
        if (d > 40) gt40++;
      }
      const meanRgb = Number((sum / nPx).toFixed(2));
      const pctGt40 = Number(((gt40 / nPx) * 100).toFixed(2));
      sampleReports.push({ shot_id: pk.shot_id, time: pk.t, meanRgb, pctGt40 });
      if (pctGt40 > maxGt40Pct) {
        errors.push(
          `[${aspect}] [Gate6/VfPixelDivergence] ${pk.shot_id} (t=${pk.t}s): .vf H5 render diverged from WebGPU project (${pctGt40}% pixels >40 RGB > ${maxGt40Pct}%, meanRgb=${meanRgb})!`
        );
      }
    }
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }

  return { skipped: false, samples: sampleReports, errors };
}
