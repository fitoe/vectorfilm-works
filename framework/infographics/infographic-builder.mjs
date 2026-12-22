/**
 * VF-Framework v5 — Animated Pure-Vector Infographic & Data-Visualization Shot Builder
 * (`framework/infographics/infographic-builder.mjs`)
 *
 * Brings true Kurzgesagt / Vox motion-graphic visual explainers into the pipeline:
 * Instead of static clip-art, generates multi-layer time-animated pure-vector infographic shots
 * (`bar_growth`, `flow_cycle`, `scale_compare`, `core_cutaway`) with staggered pop-in keyframes,
 * growing bars, sequential causal arrows, and crisp vector typography!
 *
 * Authorable in 1 line of `.vfs`:
 *   `[chart: bar | 串行=72, 并发=11, 增量=1.4] 旁白: ...`
 *   `[chart: flow | 海洋蒸发 -> 云层凝结 -> 山巅降雪 -> 溪流汇海] 旁白: ...`
 *   `[chart: cutaway | 表层大气 -> 对流云带 -> 高压核心] 旁白: ...`
 */
import { scaleBand, scaleLinear } from "d3-scale";
import { arc as d3Arc, line as d3Line } from "d3-shape";
import dagre from "@dagrejs/dagre";
import { normalizeAndTransformSvgPath } from "../core/svg-geometry-core.mjs";
import { rectToBezierD } from "../prefab-loader/svg-prefab-compiler.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));

const CHART_COLORS = [
  [0, 224, 255, 255],   // Cyan Neon
  [255, 183, 3, 255],   // Solar Gold
  [255, 92, 138, 255],  // Coral Magenta
  [74, 222, 128, 255],  // Emerald Mint
  [167, 139, 250, 255], // Violet Glow
];

/**
 * Parses a compact `.vfs` chart spec string such as:
 *   `bar | A=25, B=62, C=94`
 *   `flow | Step 1 -> Step 2 -> Step 3`
 *   `compare | Left=80 vs Right=20`
 *   `cutaway | Outer -> Mantle -> Core`
 */
export function parseChartDirective(rawSpec, fallbackText = "") {
  if (rawSpec && typeof rawSpec === "object") return rawSpec;
  const s = String(rawSpec || "").trim();
  const pipeIdx = s.indexOf("|");
  const kindRaw = (pipeIdx >= 0 ? s.slice(0, pipeIdx) : s).trim().toLowerCase();
  const body = pipeIdx >= 0 ? s.slice(pipeIdx + 1).trim() : "";

  let kind = "flow_cycle";
  if (/^bar|hist|column|柱/.test(kindRaw)) kind = "bar_growth";
  else if (/^comp|vs|天平|对比/.test(kindRaw)) kind = "scale_compare";
  else if (/^cut|layer|core|剖面|结构/.test(kindRaw)) kind = "core_cutaway";
  else if (/^flow|cycle|step|流程|循环/.test(kindRaw)) kind = "flow_cycle";

  if (kind === "bar_growth" || kind === "scale_compare") {
    const tokens = body
      .split(/[,，]|(?:\s+vs\s+)/i)
      .map((t) => t.trim())
      .filter(Boolean);
    const items = tokens.map((tok, i) => {
      const m = tok.match(/^([^=:：]+)[=:：]\s*([-+]?\d+(?:\.\d+)?)\s*(.*)$/);
      if (m) {
        return { label: m[1].trim(), value: Number(m[2]), unit: (m[3] || "").trim() };
      }
      return { label: tok, value: (i + 1) * 30, unit: "" };
    });
    return {
      kind,
      items: items.length >= 2 ? items : [
        { label: "阶段 A", value: 32, unit: "" },
        { label: "阶段 B", value: 68, unit: "" },
        { label: "阶段 C", value: 96, unit: "" },
      ],
    };
  }

  // `flow_cycle` or `core_cutaway`
  let nodes = body
    .split(/->|→|[,，]/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (nodes.length < 2 && fallbackText) {
    nodes = fallbackText
      .split(/[，。；、]/)
      .map((t) => t.trim().slice(0, 8))
      .filter((t) => t.length >= 2)
      .slice(0, 4);
  }
  if (nodes.length < 2) {
    nodes = ["能量输入", "系统演化", "临界跃迁", "稳态循环"];
  }
  return {
    kind,
    nodes: nodes.slice(0, 5),
  };
}

/**
 * Generates animated pure-vector `Layer[]` for an infographic shot (`z = 11..22`).
 */
export function buildAnimatedInfographicLayers(shotId, chartSpec, shotDur, W, H) {
  const spec = parseChartDirective(chartSpec);
  const isPortrait = H > W;
  const layers = [];

  const cardW = isPortrait ? W - 88 : Math.min(920, W - 220);
  const cardH = isPortrait ? 520 : 410;
  const cx = W * 0.5;
  const cy = isPortrait ? H * 0.44 : H * 0.45;
  const x0 = r2(cx - cardW * 0.5);
  const y0 = r2(cy - cardH * 0.5);

  // Sleek frosted dark-glass backdrop card
  layers.push({
    id: `${shotId}_ig_card`,
    vector_shape: {
      d: rectToBezierD(x0, y0, cardW, cardH, 22, 22),
      fill: {
        kind: "linear_gradient",
        start: [x0, y0],
        end: [x0, y0 + cardH],
        color_start: [14, 23, 52, 228],
        color_end: [8, 13, 34, 238],
      },
      stroke: { color: [96, 205, 255, 110], width: 2.2, ink: false },
    },
    transform: {
      position: [0, 0],
      scale: [1, 1],
      rotation: 0,
      opacity: { keyframes: [[0, 0], [0.28, 1, "ease_out"], [shotDur, 1]] },
      z: 11,
    },
  });

  if (spec.kind === "bar_growth" || spec.kind === "scale_compare") {
    const items = (spec.items || []).slice(0, 5);
    const maxVal = Math.max(1, ...items.map((it) => Math.abs(it.value || 1)));
    const baseLineY = r2(y0 + cardH - 76);
    const maxBarH = cardH - 150;
    const xScale = scaleBand()
      .domain(items.map((_, i) => String(i)))
      .range([x0 + 55, x0 + cardW - 55])
      .paddingInner(0.38)
      .paddingOuter(0.24);
    const yScale = scaleLinear().domain([0, maxVal]).range([0, maxBarH]);
    const barW = Math.min(96, xScale.bandwidth());
    const slotW = xScale.step();

    // Subtle horizontal grid lines using D3 linear scale ticks
    for (let g = 0; g <= 3; g++) {
      const gy = r2(baseLineY - yScale((maxVal * g) / 3));
      layers.push({
        id: `${shotId}_ig_grid_${g}`,
        vector_shape: {
          d: `M ${r2(x0 + 44)},${gy} L ${r2(x0 + cardW - 44)},${gy}`,
          stroke: { color: [140, 185, 255, g === 0 ? 130 : 38], width: g === 0 ? 2.2 : 1.2, ink: false },
        },
        transform: { position: [0, 0], scale: [1, 1], rotation: 0, opacity: 1, z: 12 },
      });
    }

    items.forEach((it, idx) => {
      const col = CHART_COLORS[idx % CHART_COLORS.length];
      const barCenterX = r2((xScale(String(idx)) ?? (x0 + 55)) + xScale.bandwidth() * 0.5);
      const targetH = Math.max(18, yScale(Math.abs(it.value)));
      const delay = r2(0.18 + idx * 0.22);
      const endGrow = r2(Math.min(shotDur - 0.15, delay + 0.68));

      // Bar drawn in local coordinates `[ -barW/2 .. +barW/2, -targetH .. 0 ]` positioned at `[barCenterX, baseLineY]`
      // so `scale: [1, 0.02] -> [1, 1.04] -> [1, 1.0]` grows cleanly upward from the baseline with overshoot!
      layers.push({
        id: `${shotId}_ig_bar_${idx}`,
        vector_shape: {
          d: rectToBezierD(-barW * 0.5, -targetH, barW, targetH, 10, 10),
          fill: {
            kind: "linear_gradient",
            start: [0, -targetH],
            end: [0, 0],
            color_start: col,
            color_end: [Math.round(col[0] * 0.55), Math.round(col[1] * 0.55), Math.round(col[2] * 0.65), 255],
          },
          stroke: { color: [255, 255, 255, 140], width: 1.8, ink: false },
        },
        transform: {
          position: [barCenterX, baseLineY],
          scale: {
            keyframes: [
              [0, [1, 0.01]],
              [delay, [1, 0.01]],
              [endGrow, [1, 1.04], "ease_out"],
              [r2(Math.min(shotDur, endGrow + 0.22)), [1, 1.0], "ease_in_out"],
              [shotDur, [1, 1.0]],
            ],
          },
          rotation: 0,
          opacity: { keyframes: [[0, 0], [delay, 1], [shotDur, 1]] },
          z: 14,
        },
      });

      // Value label above bar + category label below baseline
      layers.push(
        {
          id: `${shotId}_ig_val_${idx}`,
          anchor: "center",
          text: {
            content: `${it.value}${it.unit || ""}`,
            font_size: 20,
            max_width: slotW,
            line_height: 1.1,
            color: col,
            align: "center",
          },
          transform: {
            position: [barCenterX, r2(baseLineY - targetH - 22)],
            scale: [1, 1],
            rotation: 0,
            opacity: { keyframes: [[0, 0], [r2(delay + 0.25), 0], [endGrow, 1, "ease_out"], [shotDur, 1]] },
            z: 16,
          },
        },
        {
          id: `${shotId}_ig_lbl_${idx}`,
          anchor: "center",
          text: {
            content: it.label,
            font_size: 17,
            max_width: slotW - 8,
            line_height: 1.2,
            color: [235, 244, 255, 245],
            align: "center",
          },
          transform: {
            position: [barCenterX, r2(baseLineY + 28)],
            scale: [1, 1],
            rotation: 0,
            opacity: 1,
            z: 16,
          },
        }
      );
    });
    return layers;
  }

  if (spec.kind === "core_cutaway") {
    const nodes = spec.nodes || [];
    const maxR = Math.min(cardW, cardH) * 0.36;
    const center = [r2(cx - (isPortrait ? 0 : cardW * 0.14)), r2(cy)];
    const rScale = scaleLinear().domain([0, Math.max(1, nodes.length)]).range([maxR, 26]);
    const calloutYScale = scaleLinear()
      .domain([0, Math.max(1, nodes.length - 1)])
      .range([y0 + 78, y0 + cardH - 62]);

    nodes.forEach((label, idx) => {
      const r = r2(Math.max(26, rScale(idx)));
      const col = CHART_COLORS[idx % CHART_COLORS.length];
      const delay = r2(0.15 + idx * 0.28);
      const settle = r2(Math.min(shotDur - 0.1, delay + 0.45));
      const rawRingD = d3Arc().innerRadius(0).outerRadius(r).startAngle(0).endAngle(Math.PI * 2)();
      const ringCubicD = normalizeAndTransformSvgPath(rawRingD).d;

      layers.push({
        id: `${shotId}_ig_ring_${idx}`,
        vector_shape: {
          d: ringCubicD,
          fill: { kind: "solid", color: [col[0], col[1], col[2], idx === nodes.length - 1 ? 245 : 175] },
          stroke: { color: [255, 255, 255, 190], width: 2.2, ink: false },
        },
        transform: {
          position: center,
          scale: {
            keyframes: [
              [0, [0.1, 0.1]],
              [delay, [0.1, 0.1]],
              [settle, [1.04, 1.04], "ease_out"],
              [r2(Math.min(shotDur, settle + 0.2)), [1, 1], "ease_in_out"],
            ],
          },
          rotation: 0,
          opacity: { keyframes: [[0, 0], [delay, 1], [shotDur, 1]] },
          z: r2(13 + idx * 0.5),
        },
      });

      const calloutY = r2(calloutYScale(idx));
      const calloutX = isPortrait ? r2(cx + maxR * 0.65) : r2(cx + cardW * 0.18);
      const leaderD = d3Line()([
        [r2(center[0] + r * 0.55), r2(center[1] - r * 0.25)],
        [r2(calloutX - 68), calloutY],
      ]);
      layers.push(
        {
          id: `${shotId}_ig_line_${idx}`,
          vector_shape: {
            d: leaderD,
            stroke: { color: [255, 255, 255, 150], width: 1.8, ink: false },
          },
          transform: {
            position: [0, 0],
            scale: [1, 1],
            rotation: 0,
            opacity: { keyframes: [[0, 0], [delay, 0], [settle, 1], [shotDur, 1]] },
            z: 17,
          },
        },
        {
          id: `${shotId}_ig_tag_${idx}`,
          anchor: "center",
          text: {
            content: `${idx + 1}. ${label}`,
            font_size: 18,
            max_width: 220,
            line_height: 1.2,
            color: col,
            align: "center",
          },
          transform: {
            position: [calloutX, calloutY],
            scale: [1, 1],
            rotation: 0,
            opacity: { keyframes: [[0, 0], [delay, 0], [settle, 1], [shotDur, 1]] },
            z: 18,
          },
        }
      );
    });
    return layers;
  }

  // Default: `flow_cycle` — Automatic `@dagrejs/dagre` directed graph layout + `d3-shape` edge routing!
  const nodes = spec.nodes || [];
  const count = nodes.length;
  const spanW = cardW - 96;
  const stepX = spanW / Math.max(1, count);
  const pillW = Math.min(168, stepX * 0.76);
  const pillH = 76;

  const g = new dagre.graphlib.Graph();
  g.setGraph({
    rankdir: isPortrait ? "TB" : "LR",
    nodesep: 28,
    ranksep: isPortrait ? Math.max(30, (cardH - 120 - count * pillH) / Math.max(1, count - 1)) : Math.max(28, (spanW - count * pillW) / Math.max(1, count - 1)),
    marginx: 16,
    marginy: 16,
  });
  g.setDefaultEdgeLabel(() => ({}));
  nodes.forEach((label, idx) => g.setNode(`n${idx}`, { label, width: pillW, height: pillH }));
  for (let idx = 0; idx < count - 1; idx++) g.setEdge(`n${idx}`, `n${idx + 1}`);
  dagre.layout(g);

  const gInfo = g.graph();
  const offX = cx - (gInfo.width || 0) * 0.5;
  const offY = cy - (gInfo.height || 0) * 0.5;

  nodes.forEach((label, idx) => {
    const col = CHART_COLORS[idx % CHART_COLORS.length];
    const nd = g.node(`n${idx}`);
    const nx = r2(offX + nd.x);
    const ny = r2(offY + nd.y);
    const delay = r2(0.16 + idx * 0.34);
    const popEnd = r2(Math.min(shotDur - 0.12, delay + 0.38));

    layers.push(
      {
        id: `${shotId}_ig_node_${idx}`,
        vector_shape: {
          d: rectToBezierD(-pillW * 0.5, -pillH * 0.5, pillW, pillH, 18, 18),
          fill: { kind: "solid", color: [col[0], col[1], col[2], 48] },
          stroke: { color: col, width: 3.0, ink: false },
        },
        transform: {
          position: [nx, ny],
          scale: {
            keyframes: [
              [0, [0.4, 0.4]],
              [delay, [0.4, 0.4]],
              [popEnd, [1.06, 1.06], "ease_out"],
              [r2(Math.min(shotDur, popEnd + 0.16)), [1, 1], "ease_in_out"],
            ],
          },
          rotation: 0,
          opacity: { keyframes: [[0, 0], [delay, 1], [shotDur, 1]] },
          z: 14,
        },
      },
      {
        id: `${shotId}_ig_ntxt_${idx}`,
        anchor: "center",
        text: {
          content: label,
          font_size: 18,
          max_width: pillW - 18,
          line_height: 1.2,
          color: [250, 253, 255, 255],
          align: "center",
        },
        transform: {
          position: [nx, ny],
          scale: [1, 1],
          rotation: 0,
          opacity: { keyframes: [[0, 0], [delay, 0], [popEnd, 1], [shotDur, 1]] },
          z: 16,
        },
      }
    );

    if (idx < count - 1) {
      const edge = g.edge(`n${idx}`, `n${idx + 1}`);
      const pts = (edge?.points || []).map((p) => [r2(offX + p.x), r2(offY + p.y)]);
      const last = pts[pts.length - 1] || [nx, ny];
      const arrowDelay = r2(delay + 0.20);
      const arrowEnd = r2(Math.min(shotDur - 0.1, arrowDelay + 0.28));
      const head = isPortrait
        ? `M ${r2(last[0] - 8)},${r2(last[1] - 10)} L ${last[0]},${last[1]} L ${r2(last[0] + 8)},${r2(last[1] - 10)}`
        : `M ${r2(last[0] - 10)},${r2(last[1] - 8)} L ${last[0]},${last[1]} L ${r2(last[0] - 10)},${r2(last[1] + 8)}`;
      const arrowD = `${d3Line()(pts)} ${head}`;

      layers.push({
        id: `${shotId}_ig_arr_${idx}`,
        vector_shape: {
          d: arrowD,
          stroke: { color: [165, 225, 255, 220], width: 3.0, ink: false },
        },
        transform: {
          position: [0, 0],
          scale: [1, 1],
          rotation: 0,
          opacity: { keyframes: [[0, 0], [arrowDelay, 0], [arrowEnd, 1, "ease_out"], [shotDur, 1]] },
          z: 15,
        },
      });
    }
  });

  return layers;
}
