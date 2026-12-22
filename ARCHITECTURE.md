# VectorFilm Industrial Architecture (`vf-ir/1.0`)

## 1. Single Canonical Trunk (`rig3d_to_vector`)
All new films, featurettes, and multi-episode series run on **one unified production trunk**:

- **Canonical Trunk**: `rig3d_to_vector` (**100% Pure 3D-to-2D Vector**)
  - **Foreground Characters (Compile-Time 3D -> 100% Pure-2D `.vf` Vector)**:
    - **Compile-Time VRM -> Pure-2D Cel Baker (`framework/rig3d/vrm-to-2d-baker.mjs`)**: Loads real `.vrm` 3D characters (`@pixiv/three-vrm`, 54 humanoid/finger bones + 18 expressions + 57 SpringBones), evaluates CPU `SkinnedMesh` deformation in Three.js, merges co-colored depth bands via **Google Skia `pathkit-wasm` Boolean Union**, smooths polygon facets into **C1 Cubic Bézier curves**, and bakes 12fps ("on twos") pose-deduplicated pure-2D `VectorSymbol` layers (ZERO browser WebGL).
    - **Multi-Style Procedural Rig3D (`framework/rig3d/character-style-presets.mjs` + Rust `rig3d.rs` & Web `player.js`)**: Zero-asset pure-2D fallback with unified hair silhouettes and smooth ear Z-stability + BVH/FABRIK IK.
  - **Backgrounds (Clean 3D Architectural Projection)**:
    - `framework/stage3d/parametric-3d-stage.mjs`: Clean, uncluttered multiplane 3D architectural stages (image-generation + `vtracer` backgrounds are retired due to visual clutter).
  - **Public Asset & Reuse Layer**: `framework/assets/` (`.obj`/`.glb`/`.svg` harvester + Skia boolean CSG) + `framework/production/asset-flywheel.mjs` (SQLite semantic reuse library).
  - **Cinema Finishing**: Emotional TTS (`cosyvoice`/`fish-speech`/`elevenlabs`/`edge-tts`) + Room Acoustics & EBU R128 (`-16 LUFS`) + 5-View Turnaround + Disney 12 Principles + Oklab `.cube` 3D LUT + OpenTimelineIO (`.otio`) / `.fcpxml`.

### Archived Compatibility Branches (`archived_compat`)
Historical exploratory routes are preserved strictly for backward regression tests and **must not** be used as defaults for new films:
- `framework/designer2d/` (`archived_compat`)
- `framework/illustrated25d/` (`archived_compat`)
- `framework/kitbash/` (`archived_compat`)

## 2. Canonical Scene IR (`vf-ir/1.0`) — Single Source of Truth
Defined and Zod-validated in `framework/contracts/canonical-scene-ir.mjs`:
- Every department (Executive Director, 1st AD, Staged Pipeline, Surgical Auto-Heal, Turnaround, OTIO/FCPXML, Rust Engine) operates on `CanonicalSceneIR`.
- `normalizeToCanonicalIR(doc)` losslessly upgrades legacy field aliases (`z_index` -> `transform.z`, `visible: false` -> `transform.opacity: 0`, `placed_actors` -> `actors`, `biome` -> `location`).

## 3. Clean Rust / JS Engine Boundary
- **Rust Core Engine (`vectorfilm`)**: Deterministic pure-vector validation, Vello GPU compute rendering, Kurbo Bezier math, Rapier2D physics, Glam transforms, Cosmic-Text layout, VTracer, and PSD/SVGA/SWF binary plugins.
- **Thin JS AI Orchestration (`vectorfilm-works/framework/production/`)**:
  - `executive-director.mjs`: Vision Bible, Hero Moments, Cross-Scene Artistry Audit, Escalation Adjudication.
  - `first-assistant-director.mjs`: Call Sheet scheduling, Script Supervisor continuity checks, Budget Circuit Breaker, 1-page Executive Wrap Report.
  - `staged-production-pipeline.mjs`: 3-Stage progressive gates (`animatic` -> `blocking` -> `final`) across `draft` / `standard` / `cinema` tiers.
  - `surgical-auto-heal.mjs`, `streaming-scene-pipeline.mjs`, `production-telemetry.mjs`, `asset-flywheel.mjs`.
