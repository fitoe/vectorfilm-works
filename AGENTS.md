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
2. Full neural-TTS + ducked score + GPU QA master: `node framework/cli/vf-film.mjs build stories/<id>.vfs`
3. `<0.15s` surgical single-shot hot-patch: `node framework/cli/vf-film.mjs patch outputs/<id> --shot S04 --zoom 1.42 --vfx lightning`
4. Export `-16 LUFS` broadcast MP4 & single-file `.vf`: `node framework/cli/vf-film.mjs export outputs/<id> --format both`
5. Live GPU preview (`http://127.0.0.1:7879`): `node framework/cli/vf-film.mjs preview outputs/<id>`
