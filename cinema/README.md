# VF-Cinema v1.0 — Professional Pure-Vector Cinema Language & Compiler

`cinema/` is a studio-grade, decoupled filmmaking DSL and compiler toolchain for **VectorFilm Works**, inspired by **Fountain / AV-Script** (story & beats), **OpenUSD** (reusable multiplane stages with non-destructive variants), **OpenTimelineIO** (decoupled editorial & audio timeline with J/L-Cuts), and **PSL / Cinemachine** (declarative cinematography & blocking).

## Architecture

```
  act1.fountain ──► [vf-fountain] ──► act1.beats.json     (Narrative & Audio Timeline)
                                             │
  stages/*.stage.json ───────────────────────┼──► [vf-cinema-lint] ──► DP & Editor Rules
                                             │        (180° Axis, 30° Jump Cut, Eyeline, Lead Room)
  act1.shoot.json ───────────────────────────┘
                                             │
                                             ▼
                                   [vf-cinema-compile]
                                             │
                                             ▼
                                   vectorfilm.scene/v0
                                   (validate + QA 100/100)
```

## Schemas

- `schemas/vf-cinema.beats.schema.json` (`vf-cinema.beats/v1`): Scenes, narrative beats, emotion curves, BGM/VO/SFX tracks. Zero camera coordinates.
- `schemas/vf-cinema.stage.schema.json` (`vf-cinema.stage/v1`): Reusable 2.5D multiplane sets, named blocking `marks`, focal `props`, `camera_presets`, `axis_of_action`, and OpenUSD-style `variants`.
- `schemas/vf-cinema.shoot.schema.json` (`vf-cinema.shoot/v1`): Shot-by-shot cinematography (`ELS`..`ECU`, `TWO_SHOT`, `OTS`, `INSERT`), composition (`lead_room_auto`, `rule_of_thirds_*`), camera movement, layered actor blocking (`anim_layers`, `state_machine`), and editorial J/L-Cuts.
- `schemas/vf-cinema.colorscript.schema.json` (`vf-cinema.colorscript/v1`): Pixar Color Script & OCIO-inspired film-wide emotional looks, semantic `$color.*` tokens, and per-scene/shot grading.

## 6 Framework Modules (`cinema/lib/`)

1. `asset-resolver.mjs`: Logical URI resolution (`stage://`, `cast://`, `motion://`, `audio://`, `project://`) + SHA-256 `manifest.lock.json` dependency graph.
2. `color-script.mjs`: Hierarchical LookDev grading (`default_look -> scene_grades -> stage variant -> shot_grades -> override`) & `$color.*` token expansion.
3. `audio-mixer.mjs`: Multi-bus gain staging (`voice/sfx/bgm`), sidechain Auto-Ducking envelopes, screen-space stereo panning, and optional FFmpeg EBU R128 (`-14 LUFS`) master mixdown.
4. `animation-layers.mjs`: 3-layer animation blending (`Base + Override (bone-masked) + Additive`), proportional motion retargeting, and native VectorFilm v0.4.0 `state_machines` emission.
5. `contact-sheet.mjs`: Dailies Contact Sheet (`IN/MID/OUT` frames + toggleable Rule-of-Thirds & safe-box overlays) + geometric Visual QA (subtitle face-occlusion & safe-margin checks).
6. `render-graph.mjs`: Per-shot SHA-256 content-addressed cache + parallel multi-worker incremental rendering.

## CLI Usage

```bash
# 1. Parse a Fountain screenplay into vf-cinema.beats/v1
npm run cinema:fountain

# 2. Run Schema + Cinematography/Continuity Linter
npm run cinema:lint

# 3. Compile (+ manifest.lock.json + mix-plan.json + engine validate & QA 100/100)
npm run cinema:act1

# 4. Generate Dailies Contact Sheet (IN/MID/OUT PNGs + Visual QA)
npm run cinema:review

# 5. Execute Incremental Shot Render Graph (parallel + SHA-256 cache)
npm run cinema:render
```
