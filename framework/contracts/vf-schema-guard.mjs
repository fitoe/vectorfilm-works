/**
 * Strict JS <-> Rust VF02 Schema Guard (`framework/contracts/vf-schema-guard.mjs`)
 *
 * Catches silent Serde fallback bugs BEFORE writing master JSON / exporting VF02:
 *  - radial_gradient using `color_start`/`color_end` instead of `color_inner`/`color_outer`
 *  - linear_gradient using `color_inner`/`color_outer` instead of `color_start`/`color_end`
 *  - symbol_id used instead of `symbol_instance: { symbol }`
 */
export function validateVfSceneSchemaStrict(project) {
  const errors = [];

  const checkFill = (fill, ctx) => {
    if (!fill || typeof fill !== "object") return;
    if (fill.kind === "radial_gradient") {
      if ("color_start" in fill || "color_end" in fill) {
        errors.push(`${ctx}: radial_gradient uses forbidden color_start/color_end (Rust expects color_inner/color_outer)`);
      }
      if (!fill.color_inner && !fill.stops?.length) {
        errors.push(`${ctx}: radial_gradient missing color_inner and stops (would fallback to solid white)`);
      }
    } else if (fill.kind === "linear_gradient") {
      if ("color_inner" in fill || "color_outer" in fill) {
        errors.push(`${ctx}: linear_gradient uses forbidden color_inner/color_outer (Rust expects color_start/color_end)`);
      }
    }
  };

  const checkLayers = (layers, scope) => {
    for (const l of layers || []) {
      if (!l || typeof l !== "object") continue;
      const lid = `${scope}/${l.id || "?"}`;
      if ("symbol_id" in l && !l.symbol_instance) {
        errors.push(`${lid}: uses symbol_id instead of symbol_instance: { symbol }`);
      }
      if (l.vector_shape?.fill) checkFill(l.vector_shape.fill, lid);
      if (l.fill) checkFill(l.fill, lid);
      if (Array.isArray(l.children)) checkLayers(l.children, lid);
    }
  };

  for (const sym of project.symbols || []) {
    checkLayers(sym.layers, `sym:${sym.id}`);
  }
  for (const sh of project.shots || []) {
    checkLayers(sh.layers, `shot:${sh.id}`);
  }

  return { ok: errors.length === 0, errors };
}
