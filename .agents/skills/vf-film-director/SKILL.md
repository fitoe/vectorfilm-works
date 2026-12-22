---
name: vf-film-director
description: Produce, refine, inspect, and export pure-vector animated films (Storybook Theatre, Modern Urban, Eastern Guofeng, or Kurzgesagt Infographics) in vectorfilm-works using the compact .vfs screenplay DSL and VF-Framework v5 CLI with minimal tokens.
---

# VF-Film Director Skill (`VF-Framework v5`)

Use this skill whenever the user asks to create, adapt, tweak, QA, preview, or export a pure-vector animation or explainer video in `vectorfilm-works`.

## 1. Golden Token-Saving Rules
1. **NEVER** read `outputs/**/*.json` (hundreds of KB), `prefabs/**/*.svg`, or `legacy_archive/**`.
2. Check available prefabs, voices, and palettes in ~210 tokens:
   ```powershell
   node framework/cli/vf-film.mjs catalog
   ```
3. Inspect a compiled film's shot list, camera rigs, and actor postures in ~180 tokens:
   ```powershell
   node framework/cli/vf-film.mjs inspect outputs/<slug>
   ```
4. Any new `actor`, `stage`, `prop`, or `setpiece` ID you invent is **automatically Kitbashed** into a contract-valid multi-layer SVG prefab (6 humanoid builds + quadruped/avian rigs; fairy-tale, modern urban, and eastern guofeng outfits & stages; macro props; 2-layer sandwich setpieces).

## 2. Authoring `.vfs` Screenplays (`stories/<slug>.vfs`)
Always author screenplays in `.vfs` format (~78% fewer tokens than JSON, with automatic stage-presence inheritance):

```yaml
---
id: bamboo-flute
title: 竹林听雨客
style: storybook # or kurzgesagt
cast:
  scholar: 青衫书生 | bamboo_scholar | solar_warm
  crane: 白鹤灵禽 | white_crane | child_gentle
---
# sc1 [bamboo_mist_valley] (gentle, contemplative, fade)
> cast: scholar@slot_left, crane@slot_right
旁白 (0.48, vfx=petal_wind): 烟雨朦胧的翠竹幽谷里，青衫书生手持水墨折扇驻足溪畔。
scholar (gesture, warm, 0.72): 云深不知处，多亏白鹤引路，才寻得这处听雨亭。
[insert: ink_folding_fan] 旁白 (radiant, 0.85): 折扇轻启，扇面上的水墨远山竟随风泛起金色微光！

# sc2 [pavilion_courtyard_dawn] (dawn, iris)
> cast: scholar@center, crane@slot_right
[finale] 旁白 (dawn, 0.70): 晨曦越过飞檐翘角，清越的鹤鸣在群山间久久回荡。
```

### Kurzgesagt Animated Infographic Shots
For science/business explainers (`style: kurzgesagt`), mix character dialogue with animated data-visualization shots:
- `[chart: bar | 传统串行=72s, 并发构建=11s, 增量缓存=1.4s] 旁白: ...`
- `[chart: flow | 海洋蒸发 -> 云层凝结 -> 高山降雪 -> 溪流汇海] 旁白: ...`
- `[chart: cutaway | 表层大气 -> 对流云带 -> 高压核心] 旁白: ...`

### Poses & Event-Driven VFX
- **Poses**: `idle, gesture, hold_light, kneel, seated, recoil, weep, lean_over, raise_high, lying_supine`
- **VFX (`vfx=...`)**: `lightning, magic_burst, poison_mist, fire_sparks, petal_wind, shatter_burst, shockwave, teardrops`

## 3. Standard Production & Surgical Refinement SOP
1. **Fast Draft Previz (`< 0.5s`)**:
   ```powershell
   node framework/cli/vf-film.mjs build stories/<slug>.vfs --mode draft
   ```
2. **Full Neural-TTS + Ducked Score + GPU QA Build**:
   ```powershell
   node framework/cli/vf-film.mjs build stories/<slug>.vfs --jobs 6
   ```
3. **Surgical Single-Shot Hot-Patch (`< 0.15s`, zero re-cut of other shots)**:
   ```powershell
   node framework/cli/vf-film.mjs patch outputs/<slug> --shot S04 --zoom 1.42 --roll -3.0 --vfx lightning
   ```
4. **Broadcast `-16 LUFS` MP4 + Single-File `.vf` Master Export**:
   ```powershell
   node framework/cli/vf-film.mjs export outputs/<slug> --format both --fps 24
   ```

## 4. Scale-Adaptive Project Routing & Series Engineering (`VF-Framework v6`)
**ALWAYS pick the lightest tier that fits the project's actual scale (NEVER over-engineer short films!):**
- **Tier 1 — Single Short / Explainer (`< 6 min`, `< 80 shots`, standalone)**: Use a **single file** `stories/<slug>.vfs` + `vf-film.mjs build stories/<slug>.vfs` (Section 2–3 above). Do NOT create `series.bible.yaml` or multi-folder workspaces for standalone shorts; Shot-DAG incremental caching still runs automatically under the hood.
- **Tier 2 — Single Mid/Long-Form Film (`8–60 min`, `80–600 shots`, 1 film)**: Use **1 `series.bible.yaml` + modular sequence files** (`episodes/feature/sequences/seq01..seq12.vfs`) + `vf-film.mjs stream` HLS chunked output so LLM context stays focused per 2–3 min sequence and startup playback stays `< 0.3s`.
- **Tier 3 — Multi-Episode Series / Shared IP (`2–50+ episodes`, recurring cast/stages)**: Use the **full `Series Workspace`** below (`series init`, `series context`, `ContinuityLedger`, `series pack`, `series lock/impact`). *(A Tier-1 `.vfs` pilot can be promoted to Tier 3 later simply by moving its `cast`/`locations` into `series.bible.yaml` without rewriting beats.)*

### Tier 2 & Tier 3 Commands:
1. **Scaffold Series Workspace** (`series.bible.yaml` OpenUSD-style shared cast/stage/prop registry + Variant Sets):
   ```powershell
   node framework/cli/vf-film.mjs series init series/<slug> --title "剧名" --episodes 12
   ```
   *(Or split a long manuscript automatically: `node framework/cli/vf-film.mjs series outline series/<slug> --from manuscript.txt --episodes 6 --sequences 3`)*
2. **Generate `< 450-token` L2 Sharded Prompt Context** before writing each Sequence (`episodes/epXX/sequences/seqYY.vfs`):
   ```powershell
   node framework/cli/vf-film.mjs series context series/<slug> --episode ep02 --sequence seq01
   ```
   - Omit `cast:` and `locations:` in sequence `.vfs` — shared assets inherit automatically from `series.bible.yaml`.
   - Switch character costume/state variants via `hero (gesture, variant=cloak): ...` or `> variant: hero=royal`, and environment variants via `# sc1 [palace_hall@night]`.
3. **Shot-DAG Incremental Build & Cross-Episode Continuity Gate**:
   ```powershell
   node framework/cli/vf-film.mjs series build series/<slug> --episode ep02
   ```
   - Chains `ContinuityLedger` (`seq01 -> seq02` and `ep01 -> ep02`), blocking deceased-actor or destroyed-prop continuity bugs (`[ContinuityGate]`; use `(flashback)` on flashback scenes or `revive=true` for revivals).
4. **Shared `.vfpack` Deduplication, HLS Chunked Streaming & Downstream Impact QA**:
   ```powershell
   node framework/cli/vf-film.mjs series pack series/<slug> --slim
   node framework/cli/vf-film.mjs stream series/<slug>/outputs/ep01 --shared-pack series/<slug>/packs/series-common.vfpack.json
   node framework/cli/vf-film.mjs series lock series/<slug>
   node framework/cli/vf-film.mjs series impact series/<slug> --verify
   ```
   - Publish episodes to Tianmadao with series playlist & shared pack metadata:
     `node scripts/publish-tianmadao.mjs series/<slug>/outputs/ep01 --series <slug> --season 1 --episode 1 --pack series/<slug>/packs/series-common.vfpack.json`

## 5. Studio Art Quality, 3D-to-Vector Baker & Public Asset Harvester (`VF-HeroRig v2` + `VF-SetDresser` + `VF-AssetHarvester`)
- **Characters (`VF-HeroRig v2`)**: Automatically renders sculpted facial archetypes (`oval_maiden`, `regal_cheek`, `chiseled_hero`, `round_child`, `kind_elder`), 3D ears, 7-layer soulful eyes, parted multi-clump hair, 8-pose articulated vector hands, and hue-matched Colored Lineart across both Rust WebGPU/resvg and H5 `.vf` runtime.
- **3D Set Dressing (`VF-SetDresser`)**: Automatically dresses every 3D stage with architectural materiality (floor planks, stone courses, rafters, window tracery), foreground/background prop clusters outside the actor blocking corridor, and 70-20-10 background value/saturation hierarchy.
- **Public CC0/MIT & 3D `.obj/.glb` Prop Harvester**:
  - Any custom `held_item` in `.vfs` (e.g. `held_item=compass`, `held_item=rose`, `held_item=scroll`, `held_item=potion`) automatically searches whitelisted open-source collections (`Iconify Open API`: `fluent-emoji-flat`, `twemoji`, `game-icons`, `lucide`, `tabler`, `ph`) or falls back offline to `VF-Mesh2Vec` 3D low-poly toon projection, harmonizes strokes/colors/physical meters/hand-grip sockets, and caches provenance in `.vf-cache/public-assets/`.
  - Pre-import or inspect any public query or local `.obj` / `.glb` / `.svg` asset directly:
    ```powershell
    node framework/cli/vf-film.mjs harvest "vintage lantern"
    node framework/cli/vf-film.mjs harvest ./assets/chair.obj --role set_dressing --anchor ground
    ```

## 6. Coarse-to-Fine Multi-Agent Cinematography & Sub-Second Micro-Montage (`VF-DirectorRoom v7`)
To prevent mid-story attention decay ("plot-summary collapse") and achieve genuine cinema visual density (3–6 linked micro-shots for a single dramatic moment), **always author multi-scene films coarse-to-fine**:

1. **Lock L0 Tension Spine & L1 Isolated Scene Treatments**:
   ```powershell
   node framework/cli/vf-film.mjs director init stories/<id>.vfs --out projects/<id>
   ```
2. **Direct One Scene at a Time (Multi-Subagent Fan-Out or Staged Per-Scene Focus)**:
   - Slice the `< 480-token` isolated prompt for each scene:
     ```powershell
     node framework/cli/vf-film.mjs director prompt projects/<id> --scene sc01
     ```
   - Dispatch parallel/staged Scene-Director subagents (1 subagent = 1 scene -> `projects/<id>/02-scenes/scXX.shots.vfs`), or seed with `node framework/cli/vf-film.mjs director storyboard projects/<id>` and refine key scenes.
   - Use **Shot Phrases** (`0.35s–0.90s` sub-second cuts + silent physical beats + L-cut reactions + pillow breathing shots):
     ```vfs
     silent (0.95s, gentle): 烛火摇曳的空镜留白
       * 0.95s ENV_PILLOW (empty): 大殿高处烛台与花窗光束
     queen (offer_hand, ominous, 0.92, held_item=poison_apple): 尝一口这鲜红甘甜的苹果吧！
       * 0.44s ECU_HANDS @queen (hand=clutch, low_angle): 枯瘦手指将鲜红果面转向镜头
       * 0.40s ECU_EYES @snow (wonder, reaction): 少女瞳孔微缩、高光颤动
       * 1.15s OTS @queen -> @snow (low_angle): 老妇压低帽檐逼近
       * 0.65s CU @snow (high_angle, hand=open, reaction): 少女迟疑着抬起手
     ```
3. **Audit Editorial Rhythm & Compile Master**:
   ```powershell
   node framework/cli/vf-film.mjs director critique projects/<id> --strict
   node framework/cli/vf-film.mjs director build projects/<id> --qa strict --out outputs/<id>
   ```
