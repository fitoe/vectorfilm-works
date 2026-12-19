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
