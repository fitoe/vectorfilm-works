# VectorFilm Works

Independent pure-vector animation production workspace, completely decoupled from the **VectorFilm Core Engine** (`../vectorfilm` or `VECTORFILM_HOME`).

## Quick Start

```bash
# Build all 3 Snow White batches, stitch continuous BGM, QA gate & validate
npm run build:snow-white

# Launch VectorFilm Studio live preview at http://127.0.0.1:7878
npm run preview

# Run strict QA gate & Rust engine validation
npm run qa
npm run validate
```

## Directory Layout

- `packs/` — Reusable pure-vector character packs, Motion Graphics visual kits & humanoid motion libraries
- `scripts/` — Story batch builders and thin wrappers calling the external `vectorfilm` engine
- `projects/snow-white/` — Snow White director scripts, per-act batches, and stitched output
