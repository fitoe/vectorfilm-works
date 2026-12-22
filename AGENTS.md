# AGENTS.md — VF-Framework v3 Ultra-Low-Token Agent Guide

## 1. Context-Saving Rules (MANDATORY)
- **NEVER read** `outputs/**/*.json` (500 KB+ compiled masters), `prefabs/**/*.svg`, or `legacy_archive/**`.
- Discover all existing assets/voices/palettes in ~220 tokens:
  `node framework/cli/vf-film.mjs catalog`
- Audit any built film's shot list & actor states in ~180 tokens:
  `node framework/cli/vf-film.mjs inspect outputs/<id>`
- Any unseen `actor`, `stage`, `prop`, or `setpiece` ID you invent is **automatically Kitbashed** into a contract-valid multi-layer SVG prefab (6 humanoid builds + quadruped/avian rigs, 7 architectural stage layouts, macro props, and 2-layer sandwich setpieces).

## 2. Authoring Screenplays — Prefer `.vfs` (Saves ~78% Output Tokens vs JSON)
Write `stories/<id>.vfs` (`.story.json` and raw `.txt` / one-liners are also accepted):

```yaml
---
id: lantern-fox
title: 提灯小狐狸
style: storybook # or kurzgesagt
cast:
  fox: 小狐狸 | lantern_fox (palette=amber_fox, archetype=animal_fox) | child_gentle
  owl: 守林猫头鹰 | elder_owl (disguise=hooded_owl) | male_deep
---
# sc1 [snowy_pine_woods] (cold, contemplative, fade)
> cast: fox@entry_left->slot_left, owl@slot_right
旁白 (0.55): 风雪夜里，提着暖灯的小狐狸穿过寂静的松林。
owl (gesture, warm, 0.72): 夜路寒冷，快把灯芯护好，山顶的星光就在前面！
fox (joy, 0.78): 谢谢爷爷，我一定在黎明前把火种送到山巅！

# sc2 [summit_dawn_ridge] (dawn, iris)
> cast: fox@center
[finale] 旁白 (dawn, 0.70): 第一缕朝阳越过云海，温暖的光芒照亮了整片山谷。
```

- **Stage Presence Inheritance**: Actors placed via `> cast:` stay on stage across beats in that scene; speakers default to `gesture` and listeners to `idle`.
- **Poses**: `idle, gesture, hold_light, kneel, seated, recoil, weep, lean_over, raise_high, lying_supine`.
- **VFX (`vfx=...`)**: `lightning, magic_burst, poison_mist, fire_sparks, petal_wind, shatter_burst, shockwave, teardrops`.
- **Animated Charts**: `[chart: bar | A=72, B=11, C=1.4] 旁白: ...` or `[chart: flow | A -> B -> C] 旁白: ...`.
- **Inline Modifiers**: `(pose, mood, 0.0-1.0, @from->to, vfx=..., form=disguise, vision=actor_id, +other@slot_right(sorrow), solo)`.
- **Special Prefixes**: `[insert: prop_id] 旁白: ...`, `[finale] 旁白: ...`, `> setpiece: id=prefab@anchor`, `> override S04: size=CU, rig=DUTCH_MENACE`.

## 3. Fast Build, Patch, Export & Verification Workflow
1. `<0.5s` offline storyboard check: `node framework/cli/vf-film.mjs build stories/<id>.vfs --mode draft`
2. Full neural-TTS + ducked score + Shot-DAG cached GPU QA master: `node framework/cli/vf-film.mjs build stories/<id>.vfs`
3. `<0.15s` surgical single-shot hot-patch: `node framework/cli/vf-film.mjs patch outputs/<id> --shot S04 --zoom 1.42 --vfx lightning`
4. Export `-16 LUFS` broadcast MP4 & single-file `.vf`: `node framework/cli/vf-film.mjs export outputs/<id> --format both`
5. HLS chunked streaming pack (60+ min films): `node framework/cli/vf-film.mjs stream outputs/<id> --chunk-secs 18`
6. Live GPU preview (`http://127.0.0.1:7879`): `node framework/cli/vf-film.mjs preview outputs/<id>`
7. Harvest & style-harmonize public CC0/MIT vector or `.obj/.glb` 3D props: `node framework/cli/vf-film.mjs harvest "<query | file.obj | file.glb | file.svg>"` (note: any custom `held_item` in `.vfs` is also auto-harvested & harmonized into `.vf-cache/public-assets/` during `build`!)

## 5. Coarse-to-Fine Multi-Stage Cinematography & Micro-Montage (`VF-DirectorRoom v7`)
**NEVER write a multi-scene film as a flat 1-sentence-1-shot radio script in a single attention pass!** Use the 5-level Coarse-to-Fine funnel so every scene gets full creative focus and sub-second cinema shot phrases (`0.35s–0.85s`):
1. **L0 Spine & L1 Scene Breakdown** (`00-spine.json` + `01-treatments/scXX.treatment.json`):
   `node framework/cli/vf-film.mjs director init stories/<id>.vfs --out projects/<id>`
2. **L2/L3 Attention-Isolated Per-Scene Ekonte Storyboarding** (`02-scenes/scXX.shots.vfs`):
   - For each scene `scXX`, generate its isolated `< 480-token` prompt packet (`node framework/cli/vf-film.mjs director prompt projects/<id> --scene sc01`) and delegate each scene to a dedicated Scene-Director subagent (or staged per-scene pass) — or run baseline expansion `node framework/cli/vf-film.mjs director storyboard projects/<id>` and hand-refine climax scenes.
   - Decompose events into **Cinema Shot Phrases** using explicit micro-shot lines (`* <dur> <SIZE> @actor (modifiers): note`) & `silent (1.4s): ...` beats:
     - Socket micro-shots: `ECU_EYES`, `ECU_HANDS`, `ECU_MOUTH`, `ECU_FEET`, `ENV_PILLOW` (empty pillow breathing), `POV`, `OTS`, `CU`, `MCU`, `MS`, `TWO_SHOT`, `WS`, `ELS`
     - Angles & hands: `low_angle`, `high_angle`, `roll=-3.5`, `reaction`, `hand=clutch|open|point|fist|cup|graceful|grip`
3. **L4 Editorial Rhythm Critique & Final Assembly Build**:
   `node framework/cli/vf-film.mjs director critique projects/<id> --strict`
   `node framework/cli/vf-film.mjs director build projects/<id> --qa strict --out outputs/<id>`

## 4. Scale-Adaptive Project Routing & Series Workflow (`VF-Framework v6`)
**Pick the lightest tier that fits — NEVER over-engineer standalone short films:**
- **Tier 1 (`< 6 min` / `< 80 shots` standalone short)**: Write **one single file** `stories/<id>.vfs` -> `vf-film.mjs build stories/<id>.vfs`. Do NOT scaffold `series.bible.yaml` or sequence folders (Shot-DAG caching already works automatically).
- **Tier 2 (`8–60 min` / `80–600 shots` single feature)**: Use `series.bible.yaml` + modular `sequences/seq01..seq12.vfs` + `vf-film.mjs stream` HLS chunking so each 2–3 min sequence is authored cleanly without LLM context bloat.
- **Tier 3 (`2–50+ episodes` series / shared IP)**: Use the full `Series Workspace` below (`series.bible.yaml` variants + cross-episode `ContinuityLedger` + shared `.vfpack` + `series.lock.json` impact QA):

1. **Initialize Series Workspace** (`series.bible.yaml` + `episodes/epXX/sequences/seqYY.vfs` + `ledgers/`):
   `node framework/cli/vf-film.mjs series init series/<slug> --title "剧名" --episodes 12`
   *(or auto-split a long novel: `node framework/cli/vf-film.mjs series outline series/<slug> --from novel.txt --episodes 6 --sequences 3`)*
2. **Author with `<450-token` L2 Sharded Context** (slices ONLY active cast variants, locations & preceding `ContinuityLedger`):
   `node framework/cli/vf-film.mjs series context series/<slug> --episode ep02 --sequence seq01`
   - Sequence `.vfs` inherits all shared `cast` & `locations` from `series.bible.yaml` automatically!
   - Use character variants (`hero(variant=cloak)` or `> variant: hero=formal`) & stage variants (`# sc1 [palace_hall@night]`).
3. **Incremental DAG Build + Continuity Gate** (chains `ep01 -> ep02` world state, blocks dead-actor / destroyed-prop continuity bugs, caches unchanged shots):
   `node framework/cli/vf-film.mjs series build series/<slug> --episode ep02`
4. **Shared `.vfpack` Deduplication & Asset Publish-Lock Impact QA**:
   - Extract cross-episode shared 3D rigs/stages: `node framework/cli/vf-film.mjs series pack series/<slug> --slim`
   - Lock published assets & verify downstream blast radius across episodes:
     `node framework/cli/vf-film.mjs series lock series/<slug>`
     `node framework/cli/vf-film.mjs series impact series/<slug> --verify`
