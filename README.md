# VectorFilm Works — VF-Framework v3

Industrial pure-vector film production pipeline powered by the external **VectorFilm Core Engine** (`../vectorfilm` or `VECTORFILM_HOME`). Supports both **Storybook Theatre** (`storybook`) and **Kurzgesagt Motion-Graphic** (`kurzgesagt`) visual styles, with Multi-LLM self-healing, `.vfs` compact screenplay DSL, global content-addressable `.vf-cache/`, and 6-way parallel TTS synthesis.

> **AI Agents / LLMs**: Read [`AGENTS.md`](./AGENTS.md) (~450 tokens) first and run `npm run film:catalog` instead of scanning `prefabs/` or `outputs/`.

## Quick Start

```bash
# 1. List available actors, multiplane stages, props, voices & auto-Kitbash palettes (~220 tokens)
npm run film:catalog

# 2. Build from .vfs compact screenplay, .story.json, .txt, or a direct one-liner!
node framework/cli/vf-film.mjs build stories/snow-white.story.json

# 3. Ultra-fast (<0.5s) offline storyboard preview while iterating on blocking/camera
node framework/cli/vf-film.mjs build stories/snow-white.story.json --mode draft

# 4. Inspect compiled shot timeline & actor state trajectory without reading 500 KB JSON
node framework/cli/vf-film.mjs inspect outputs/snow-white

# 5. Export broadcast-normalized (-16 LUFS) MP4 video + single-file .vf master container
node framework/cli/vf-film.mjs export outputs/snow-white --format both

# 6. Launch VectorFilm Studio GPU live preview at http://127.0.0.1:7879
npm run film:preview
```

## Architecture Layout

- `AGENTS.md` — `<500-token` quick-reference guide for external LLMs (`.vfs` grammar + zero-bloat workflow)
- `framework/` — 100% content-agnostic 5-stage film compiler:
  - `contracts/` — `.vfs` screenplay DSL parser (`vfs-parser.mjs`), 3-tier self-healing JSONC/enum/asset normalizer (`story-normalizer.mjs`), and strict anatomical/stage validators (`schemas.mjs`)
  - `compiler/` — Persistent World-State & Fact Inference (`01`), Montage & L-Cut Shot Solver (`02`), Multiplane Bounding-Box Camera & Z-Depth Solver (`03`), Timeline Baker (`04`)
  - `lighting/` & `animation/` — Color Script ambient/light-wrap/DoF (`color-script-lighting.mjs`) & 12-Principles continuous acting physics (`acting-physics.mjs`)
  - `audio/` — Global SHA-256 cached 6-worker parallel TTS + 6-viseme waveform extractor (`audio-synthesizer.mjs`) & adaptive multi-act `Int16Array` film score (`sound-designer.mjs`)
  - `kitbash/` & `director/` — Parametric SVG actor/stage kitbasher (`kitbash-composer.mjs`) & prose/one-liner adapter (`story-adapter.mjs`)
- `prefabs/` — W3C `.svg` + `prefab.json` actors, 5-layer parallax stages, sandwich setpieces, and macro props
- `stories/` — Screenplays (`.vfs` or `.story.json`)
- `outputs/` — Compiled pure-vector masters (`<id>.json`, `<id>.srt`, `cover-16x9.png`, `qa-manifest.json`, `audio/`)
