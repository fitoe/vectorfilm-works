/**
 * VF-Contracts: Single-Trunk Pipeline Architecture Registry & Engine Boundary
 * (`framework/contracts/pipeline-architecture.mjs`)
 *
 * Declares `rig3d_to_vector` (3D Skeleton/Stage Projection -> Pure Stylized Vector + Vello GPU)
 * as the single canonical production trunk, explicitly marking historical exploration branches
 * (`designer2d`, `illustrated25d`, `kitbash`) as `archived_compat` so new films never fragment
 * across competing routes.
 */
import { CANONICAL_IR_VERSION } from "./canonical-scene-ir.mjs";
import { CFIR_VERSION } from "./canonical-film-ir.mjs";

export const CANONICAL_PIPELINE_ROUTE = "rig3d_to_vector";
export const FILMOS_STUDIO_ROUTE = "filmos_universal";

/**
 * Dual-Framework Decoupled Architecture Manifest:
 *   1. StudioCore (this framework): Pure render-agnostic film industry brain & workflows.
 *   2. External Visual Stage Framework (separate standalone repo): 2D or 3D visual rendering engine.
 */
export const FILMOS_DECOUPLED_MANIFEST = Object.freeze({
  architecture: "dual_framework_decoupled",
  cfirVersion: CFIR_VERSION,
  ufpVersion: "1.0",
  studioCoreFramework: {
    role: "Render-Agnostic Film Industry Brain, Directing, Sound, Editorial & Studio Production",
    departments: [
      "framework/contracts/ (CFIR v2, Universal Film Package, RendererCapability Handshake)",
      "framework/director/ (Canon Fidelity, Showrunner, Story Readability, Editorial Pacing)",
      "framework/production/ (Executive Director, 1st AD, 3-Stage Gates, Surgical Auto-Heal, Telemetry, Asset Flywheel)",
      "framework/compiler/ (World-State Timeline, Shot Solver, Semantic Cassowary Camera Solver)",
      "framework/audio/ (Emotional TTS, Viseme Lip-Sync, SF2 Orchestra, EBU R128 Mastering)",
      "framework/postprod/ (OpenTimelineIO .otio, Final Cut .fcpxml, Oklab .cube 3D LUT)",
      "framework/studio/ & framework/series/ (SQLite Review Store, Batch Queue, Continuity Ledger)",
      "framework/previs/ (Built-in Zero-Dependency Previs Leica Reel MP4 & Contact Sheet)",
    ],
  },
  externalRendererBoundary: {
    handoffProtocol: "Universal Film Package (UFP directory) + RendererCapabilityManifest JSON + CLI/JSON-RPC",
    isolatedLegacySeeds: [
      "framework/blender/ (Externalizable 3D/Cel seed)",
      "framework/rig3d/ & framework/stage3d/ (Externalizable 3D projection seed)",
      "framework/designer2d/ & framework/illustrated25d/ & framework/kitbash/ (Archived legacy 2D seeds)",
    ],
  },
});

export const PIPELINE_ROUTES = Object.freeze({
  filmos_universal: {
    id: "filmos_universal",
    status: "canonical_trunk",
    description:
      "Render-Agnostic Film Industry Production Trunk: Screenplay -> Executive Director & 1st AD -> Semantic Cassowary Camera -> Master Audio & Visemes -> OTIO/LUT -> Universal Film Package (CFIR v2) + Previs Leica Reel -> External 2D/3D Framework",
    modules: [
      "framework/contracts/",
      "framework/director/",
      "framework/compiler/",
      "framework/audio/",
      "framework/production/",
      "framework/postprod/",
      "framework/studio/",
      "framework/previs/",
    ],
  },
  rig3d_to_vector: {
    id: "rig3d_to_vector",
    status: "canonical_trunk",
    description:
      "Pure 3D-to-2D Cel & Vector Trunk: BlenderCLI 5.4+ (--stream EEVEE 2-Step Cel + Freestyle Ink + VRM 1.0 VRMC_node_constraint & BlendShape Expressions) + Clean 2D Stage/Background Compositing + Vello GPU",
    modules: ["framework/blender/", "framework/rig3d/", "framework/stage3d/", "framework/assets/", "framework/production/"],
  },
  designer2d: {
    id: "designer2d",
    status: "archived_compat",
    description: "Legacy pure-2D declarative character/stage route (retained for backward regression compatibility only).",
    modules: ["framework/designer2d/"],
  },
  illustrated25d: {
    id: "illustrated25d",
    status: "archived_compat",
    description: "Legacy bitmap-generation + VTracer vectorization route (retained for backward regression compatibility only).",
    modules: ["framework/illustrated25d/"],
  },
  kitbash: {
    id: "kitbash",
    status: "archived_compat",
    description: "Legacy SVG kitbash assembly route (superseded by Asset Flywheel + Public Asset Harvester).",
    modules: ["framework/kitbash/"],
  },
});

export const ENGINE_BOUNDARY_MANIFEST = Object.freeze({
  irVersion: CANONICAL_IR_VERSION,
  canonicalTrunk: CANONICAL_PIPELINE_ROUTE,
  rustCoreEngine: {
    owner: "vectorfilm (Rust workspace)",
    responsibilities: [
      "Deterministic pure-vector scene validation & geometry invariants",
      "Vello GPU compute vector rendering & PNG/MP4 frame rasterization",
      "Kurbo Bezier geometry, Rapier2D physics, Glam linear algebra, Cosmic-Text shaping",
      "VTracer image vectorization & PSD/SVGA/SWF binary format plugins",
    ],
  },
  thinJsOrchestrationLayer: {
    owner: "vectorfilm-works/framework/production (Node.js)",
    responsibilities: [
      "Executive Director (Vision Bible, Hero Moments, Cross-Scene Artistry, Escalation Adjudication)",
      "First Assistant Director & Script Supervisor (Call Sheet, Continuity Audit, Budget Circuit Breaker)",
      "3-Stage Progressive Pipeline (Animatic -> Blocking -> Final) & Surgical Auto-Heal",
      "SQLite Asset Flywheel, Production Telemetry, Studio Review Store & Concurrent Batch Render Queue",
    ],
  },
});

/**
 * Resolves a requested pipeline route, defaulting to the single canonical trunk (`rig3d_to_vector`)
 * and flagging legacy compatibility routes clearly.
 */
export function resolvePipelineRoute(requested = CANONICAL_PIPELINE_ROUTE) {
  const key = String(requested || CANONICAL_PIPELINE_ROUTE).trim().toLowerCase();
  const route = PIPELINE_ROUTES[key];
  if (!route) {
    throw new Error(
      `Unknown pipeline route '${requested}'. Canonical trunk is '${CANONICAL_PIPELINE_ROUTE}'.`
    );
  }
  return {
    ...route,
    isCanonical: route.status === "canonical_trunk",
    warning:
      route.status === "archived_compat"
        ? `Route '${route.id}' is archived_compat; prefer canonical trunk '${CANONICAL_PIPELINE_ROUTE}' for all new productions.`
        : null,
  };
}
