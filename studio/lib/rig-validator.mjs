/**
 * VF-Studio Framework-Level Skeletal Rig Integrity Validator
 * (`studio/lib/rig-validator.mjs`)
 *
 * Prevents whole classes of visual/rig defects across ALL future productions and cast packs:
 *  1. `rig_world_vs_local_coords`: Recomputes accumulated parent-local rest coordinates exactly like
 *     `vectorfilm-player.js::_solveSkeleton` and fails if any bone flies outside anatomical bounds
 *     (immediately catching world-coordinates accidentally written as parent-local offsets!).
 *  2. `rig_orphan_bone_bind`: Fails if any layer references a `bone_bind` missing from `skeleton.bones`.
 *  3. `rig_auto_blink_locked`: Fails if `default_rig_params.auto_blink === 1` (which locks eyes shut).
 *  4. `rig_svg_arc_command`: Warns/fails if any vector path uses SVG `A/a` arcs (CPU/GPU divergence).
 */

export function validateSceneRigs(sceneDoc) {
  const errors = [];
  const warnings = [];
  const symbols = sceneDoc?.symbols || [];

  for (const sym of symbols) {
    const sid = sym.id || "<unnamed>";
    const bones = sym?.skeleton?.bones;
    if (!Array.isArray(bones) || bones.length === 0) continue;

    // 1. Check auto_blink lock
    if (sym.default_rig_params && sym.default_rig_params.auto_blink === 1) {
      errors.push(`[rig_auto_blink_locked] ${sid}: default_rig_params.auto_blink=1 forces eyes closed; must be 0.`);
    }

    // 2. Recompute accumulated parent-local rest world positions (exact _solveSkeleton math)
    const byId = new Map(bones.map((b) => [b.id, b]));
    const restWorld = new Map();
    const resolveRest = (b, depth = 0) => {
      if (restWorld.has(b.id)) return restWorld.get(b.id);
      if (depth > 16) {
        errors.push(`[rig_bone_cycle] ${sid}.${b.id}: cyclic bone parent chain.`);
        return { x: 0, y: 0, rot: 0 };
      }
      const rx = b.x || 0;
      const ry = b.y || 0;
      const rrot = b.rot || 0;
      if (b.parent && byId.has(b.parent)) {
        const p = resolveRest(byId.get(b.parent), depth + 1);
        const rad = (p.rot * Math.PI) / 180;
        const c = Math.cos(rad);
        const s = Math.sin(rad);
        const out = {
          x: p.x + rx * c - ry * s,
          y: p.y + rx * s + ry * c,
          rot: p.rot + rrot,
        };
        restWorld.set(b.id, out);
        return out;
      }
      const out = { x: rx, y: ry, rot: rrot };
      restWorld.set(b.id, out);
      return out;
    };

    for (const b of bones) {
      const rw = resolveRest(b);
      if (rw.y < -420 || rw.y > 60 || Math.abs(rw.x) > 180) {
        errors.push(
          `[rig_world_vs_local_coords] ${sid}.${b.id}: accumulated rest pos (${rw.x.toFixed(1)}, ${rw.y.toFixed(1)}) is outside anatomical bounds — check parent-local offset!`
        );
      }
    }

    // 3. Validate layer bone_bind references and SVG arc usage
    for (const layer of sym.layers || []) {
      if (layer.bone_bind && !byId.has(layer.bone_bind)) {
        errors.push(`[rig_orphan_bone_bind] ${sid}.${layer.id}: bone_bind '${layer.bone_bind}' not found in skeleton.`);
      }
      const d = layer.vector_shape?.d;
      if (typeof d === "string" && /\b[Aa]\s*[-0-9.]/.test(d)) {
        warnings.push(`[rig_svg_arc_command] ${sid}.${layer.id}: SVG arc command 'A/a' found; prefer smooth cubic Bézier 'C' for CPU/GPU parity.`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    checked_symbols: symbols.filter((s) => Array.isArray(s?.skeleton?.bones) && s.skeleton.bones.length > 0).length,
    errors,
    warnings,
  };
}
