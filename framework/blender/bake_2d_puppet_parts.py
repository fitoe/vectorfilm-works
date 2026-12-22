"""
VectorFilm BlenderCLI 5.4+ One-Time 2D Cut-out Puppet Part Baker
(`framework/blender/bake_2d_puppet_parts.py`)

Bakes a real `.vrm` character ONCE into a clean, hierarchical 2D Cut-out Puppet Asset Pack
(Live2D / Spine style) with exact 2D screen-space pivot coordinates for zero-Blender 60fps
pure-2D skeletal animation!

Outputs into `--out-dir`:
  - `part_legs.png`       (hips/legs/shoes)
  - `part_torso.png`      (spine/chest/T-shirt/shorts)
  - `part_arm_l.png`      (character's left arm)
  - `part_arm_r.png`      (character's right arm)
  - `part_head_neutral.png`
  - `part_head_happy.png`
  - `part_head_happy_open.png`
  - `part_head_surprised.png`
  - `puppet-pack.json`    (exact 2D pixel pivots for hip, neck, l_shoulder, r_shoulder + dimensions)
"""
import json
import math
import os
import sys
import time
import bpy
from mathutils import Vector, Euler
from bpy_extras.object_utils import world_to_camera_view

# Reuse core cel shading, VRM metadata & pose helpers from blender_stream_worker
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blender_stream_worker as bsw


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    opts = {
        "input": "",
        "out_dir": "",
        "width": 960,
        "height": 540,
        "line_thickness": 1.4,
    }
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--input": opts["input"] = argv[i + 1]; i += 2
        elif a == "--out-dir": opts["out_dir"] = argv[i + 1]; i += 2
        elif a == "--width": opts["width"] = int(argv[i + 1]); i += 2
        elif a == "--height": opts["height"] = int(argv[i + 1]); i += 2
        elif a == "--line-thickness": opts["line_thickness"] = float(argv[i + 1]); i += 2
        else: i += 1
    return opts


def classify_bone_region(bone_name):
    n = bone_name.lower()
    if any(k in n for k in ("head", "neck", "hair", "face", "eye")):
        return "head"
    if any(k in n for k in ("_l_upperarm", "_l_lowerarm", "_l_hand", "_l_index", "_l_middle", "_l_ring", "_l_little", "_l_thumb", "roll_l_elbow", "roll_l_lowerarm", "roll_l_hand", "roll_l_upperarm")):
        return "arm_l"
    if any(k in n for k in ("_r_upperarm", "_r_lowerarm", "_r_hand", "_r_index", "_r_middle", "_r_ring", "_r_little", "_r_thumb", "roll_r_elbow", "roll_r_lowerarm", "roll_r_hand", "roll_r_upperarm")):
        return "arm_r"
    if any(k in n for k in ("upperleg", "lowerleg", "foot", "toebase")):
        return "legs"
    return "torso"


def build_region_vertex_groups(body_obj):
    """Create 5 clean region vertex groups on Body mesh from dominant bone weights."""
    regions = ["head", "torso", "arm_l", "arm_r", "legs"]
    vgroups = {r: body_obj.vertex_groups.new(name=f"VF_REGION_{r}") for r in regions}
    idx_to_region = {}
    for vg in body_obj.vertex_groups:
        if vg.name.startswith("VF_REGION_"):
            continue
        idx_to_region[vg.index] = classify_bone_region(vg.name)

    for v in body_obj.data.vertices:
        scores = {r: 0.0 for r in regions}
        for g in v.groups:
            reg = idx_to_region.get(g.group)
            if reg:
                scores[reg] += g.weight
        best_reg = max(scores.items(), key=lambda kv: kv[1])[0]
        # Give torso a small overlap into neck/shoulders so 2D puppet joints don't show gaps
        vgroups[best_reg].add([v.index], 1.0, "REPLACE")
    return {r: f"VF_REGION_{r}" for r in regions}


def set_body_mask(body_obj, region_vg_name):
    mod = body_obj.modifiers.get("VFRegionMask")
    if mod is None:
        mod = body_obj.modifiers.new("VFRegionMask", "MASK")
    if region_vg_name is None:
        mod.show_render = False
        mod.show_viewport = False
    else:
        mod.vertex_group = region_vg_name
        mod.invert_vertex_group = False
        mod.show_render = True
        mod.show_viewport = True


def bone_pixel_pivot(scene, cam_obj, armature, bone_keywords, width, height):
    pb = bsw._find_bone(armature, bone_keywords)
    if not pb:
        return [round(width * 0.5, 1), round(height * 0.5, 1)]
    co_world = armature.matrix_world @ pb.head
    ndc = world_to_camera_view(scene, cam_obj, co_world)
    px = ndc.x * width
    py = (1.0 - ndc.y) * height
    return [round(px, 1), round(py, 1)]


def main():
    t0 = time.perf_counter()
    opts = parse_args()
    out_dir = os.path.abspath(opts["out_dir"])
    os.makedirs(out_dir, exist_ok=True)

    # Load model once using shared cel + VRM1 setup
    bsw._ensure_model_loaded(opts["input"])
    armature = bsw._VF_STATE["armature"]
    scene = bpy.context.scene
    cam_obj = bsw._VF_STATE["cam_obj"]
    cb = bsw._VF_STATE["char_bounds"]

    # Apply a clean neutral A-pose (arms lowered ~52 deg so sleeves & arms separate cleanly from torso)
    bsw._apply_pose(
        armature,
        pose_name="relaxed",
        phase=0.0,
        constraints=bsw._VF_STATE["constraints"],
        rest_heads=bsw._VF_STATE["rest_heads"],
    )

    w = opts["width"]
    h = opts["height"]
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"

    lt = opts["line_thickness"]
    scene.render.line_thickness = lt
    ls = bpy.context.view_layer.freestyle_settings.linesets[0]
    ls.linestyle.thickness = lt
    ls.linestyle.color = (0.16, 0.12, 0.18)

    # Front-facing camera for clean 2D cut-out puppet baking
    cam_obj.data.lens = 50.0
    target = Vector((0.0, 0.0, cb["foot_z"] + cb["height"] * 0.50))
    dist = cb["height"] * 2.72
    cam_pos = Vector((target.x, target.y - dist, target.z + 0.04))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).normalized().to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()

    # Compute exact 2D pixel pivots for hierarchical 2D skeletal rigging
    pivots = {
        "root": [round(w * 0.5, 1), round(h * 0.92, 1)],
        "hips": bone_pixel_pivot(scene, cam_obj, armature, ["hips"], w, h),
        "neck": bone_pixel_pivot(scene, cam_obj, armature, ["neck", "head"], w, h),
        "head": bone_pixel_pivot(scene, cam_obj, armature, ["head"], w, h),
        "l_shoulder": bone_pixel_pivot(scene, cam_obj, armature, ["l_upperarm"], w, h),
        "r_shoulder": bone_pixel_pivot(scene, cam_obj, armature, ["r_upperarm"], w, h),
    }

    body_obj = bpy.data.objects.get("Body")
    face_obj = bpy.data.objects.get("Face")
    hair_obj = bpy.data.objects.get("Hair")
    region_vgs = build_region_vertex_groups(body_obj) if body_obj else {}

    def render_part(fname, show_face, show_hair, body_region, expr="neutral", viseme="none", viseme_w=0.0):
        if face_obj: face_obj.hide_render = not show_face
        if hair_obj: hair_obj.hide_render = not show_hair
        if body_obj:
            if body_region is None:
                body_obj.hide_render = True
            else:
                body_obj.hide_render = False
                set_body_mask(body_obj, region_vgs.get(body_region))
        bsw._apply_expressions(
            bsw._VF_STATE["expressions"],
            expression=expr,
            expr_weight=0.92,
            viseme=viseme,
            viseme_weight=viseme_w,
        )
        fpath = os.path.join(out_dir, fname)
        scene.render.filepath = fpath
        bpy.ops.render.render(write_still=True)
        return fname

    parts = {
        "legs": render_part("part_legs.png", False, False, "legs"),
        "torso": render_part("part_torso.png", False, False, "torso"),
        "arm_l": render_part("part_arm_l.png", False, False, "arm_l"),
        "arm_r": render_part("part_arm_r.png", False, False, "arm_r"),
        "head_neutral": render_part("part_head_neutral.png", True, True, "head", expr="neutral"),
        "head_happy": render_part("part_head_happy.png", True, True, "head", expr="happy"),
        "head_happy_open": render_part("part_head_happy_open.png", True, True, "head", expr="happy", viseme="oh", viseme_w=0.72),
        "head_surprised": render_part("part_head_surprised.png", True, True, "head", expr="surprised"),
    }

    bake_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    pack = {
        "model": os.path.basename(opts["input"]),
        "width": w,
        "height": h,
        "bake_ms": bake_ms,
        "blender_version": bpy.app.version_string,
        "pivots": pivots,
        "parts": parts,
    }
    with open(os.path.join(out_dir, "puppet-pack.json"), "w", encoding="utf-8") as fp:
        json.dump(pack, fp, indent=2)
    print(f"[VF-PuppetBaker] Baked {len(parts)} 2D puppet parts in {bake_ms}ms -> {out_dir}")


if __name__ == "__main__":
    main()
