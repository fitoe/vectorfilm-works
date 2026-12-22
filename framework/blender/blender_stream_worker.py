"""
VectorFilm BlenderCLI 5.4+ Persistent `--stream` 3D -> 2D Cel Production Worker
(`framework/blender/blender_stream_worker.py`)

Loaded ONCE inside a long-lived `blender.exe --stream` process via `run`, then invoked
repeatedly via `eval` with `vf_render_shot({...})`.

Capabilities:
  - Caches imported VRM 1.0 / GLB armatures & meshes in memory (~0.5-0.9s per subsequent frame)
  - Parses official VRM 1.0 `VRMC_node_constraint` (aim & roll) to prevent shoulder/cloth poke-through
  - Parses official VRM 1.0 `VRMC_vrm.expressions.preset` (happy/angry/sad/surprised/relaxed/blink/aa/ih/ou/ee/oh)
  - Cinema shot-size framing (ECU, CU, MCU, MS, MLS, FS, WS)
  - Crisp 2-step EEVEE cel shading + Freestyle ink outlines with transparent RGBA alpha
"""
import json
import math
import os
import struct
import time
import bpy
from mathutils import Vector, Euler, Matrix, Quaternion


_VF_STATE = {
    "model_path": None,
    "armature": None,
    "constraints": [],
    "expressions": {},
    "rest_heads": {},
    "scene_ready": False,
    "cam_obj": None,
    "sun_obj": None,
    "char_bounds": None,
}


def _parse_vrm_metadata(filepath):
    """Parse VRMC_node_constraint and VRMC_vrm expressions from .vrm/.glb JSON chunk."""
    constraints = []
    expressions = {}
    try:
        with open(filepath, "rb") as fp:
            header = fp.read(20)
            if len(header) < 20 or header[:4] != b"glTF":
                return constraints, expressions
            chunk_len = struct.unpack("<I", header[12:16])[0]
            gltf = json.loads(fp.read(chunk_len).decode("utf-8"))
        nodes = gltf.get("nodes", [])
        for n in nodes:
            ext = (n.get("extensions") or {}).get("VRMC_node_constraint")
            if not ext:
                continue
            c = ext.get("constraint") or {}
            if "aim" in c:
                src_idx = c["aim"].get("source")
                if src_idx is not None and 0 <= src_idx < len(nodes):
                    constraints.append({
                        "type": "aim",
                        "target": n.get("name"),
                        "source": nodes[src_idx].get("name"),
                        "weight": float(c["aim"].get("weight", 1.0)),
                    })
            elif "roll" in c:
                src_idx = c["roll"].get("source")
                if src_idx is not None and 0 <= src_idx < len(nodes):
                    constraints.append({
                        "type": "roll",
                        "target": n.get("name"),
                        "source": nodes[src_idx].get("name"),
                        "axis": c["roll"].get("rollAxis", "X"),
                        "weight": float(c["roll"].get("weight", 1.0)),
                    })
        vrm_ext = (gltf.get("extensions") or {}).get("VRMC_vrm") or {}
        preset = (vrm_ext.get("expressions") or {}).get("preset") or {}
        for expr_name, expr_def in preset.items():
            binds = []
            for b in expr_def.get("morphTargetBinds") or []:
                n_idx = b.get("node")
                if n_idx is not None and 0 <= n_idx < len(nodes):
                    binds.append({
                        "node": nodes[n_idx].get("name"),
                        "index": int(b.get("index", 0)),
                        "weight": float(b.get("weight", 1.0)),
                    })
            if binds:
                expressions[expr_name.lower()] = binds
    except Exception:
        pass
    return constraints, expressions


def _convert_materials_to_2d_cel(shadow_color=(0.78, 0.75, 0.84, 1.0)):
    for mat in bpy.data.materials:
        nt = getattr(mat, "node_tree", None)
        if not nt:
            continue
        nodes = nt.nodes
        links = nt.links
        principled = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
        out_node = next((n for n in nodes if n.type == "OUTPUT_MATERIAL"), None)
        if not principled or not out_node:
            continue

        base_in = principled.inputs.get("Base Color")
        alpha_in = principled.inputs.get("Alpha")
        tex_link = base_in.links[0] if (base_in and base_in.is_linked) else None
        alpha_link = alpha_in.links[0] if (alpha_in and alpha_in.is_linked) else None
        base_col = tuple(base_in.default_value) if base_in else (0.85, 0.85, 0.85, 1.0)

        diff = nodes.new("ShaderNodeBsdfDiffuse")
        diff.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
        s2rgb = nodes.new("ShaderNodeShaderToRGB")
        links.new(diff.outputs["BSDF"], s2rgb.inputs["Shader"])

        ramp = nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.interpolation = "CONSTANT"
        ramp.color_ramp.elements[0].position = 0.0
        ramp.color_ramp.elements[0].color = shadow_color
        ramp.color_ramp.elements[1].position = 0.32
        ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
        links.new(s2rgb.outputs["Color"], ramp.inputs["Fac"])

        mix = nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        if tex_link:
            links.new(tex_link.from_socket, mix.inputs["A"])
        else:
            mix.inputs["A"].default_value = base_col
        links.new(ramp.outputs["Color"], mix.inputs["B"])

        emit = nodes.new("ShaderNodeEmission")
        emit.inputs["Strength"].default_value = 1.0
        links.new(mix.outputs["Result"], emit.inputs["Color"])

        has_alpha = alpha_link is not None or getattr(mat, "blend_method", "OPAQUE") != "OPAQUE"
        if has_alpha:
            transp = nodes.new("ShaderNodeBsdfTransparent")
            mix_sh = nodes.new("ShaderNodeMixShader")
            if alpha_link:
                links.new(alpha_link.from_socket, mix_sh.inputs["Fac"])
            else:
                mix_sh.inputs["Fac"].default_value = 1.0
            links.new(transp.outputs["BSDF"], mix_sh.inputs[1])
            links.new(emit.outputs["Emission"], mix_sh.inputs[2])
            links.new(mix_sh.outputs["Shader"], out_node.inputs["Surface"])
        else:
            links.new(emit.outputs["Emission"], out_node.inputs["Surface"])


def _find_bone(armature, keywords, exclude=("roll", "sec_", "aim_", "adj_", "end")):
    if not armature:
        return None
    for pb in armature.pose.bones:
        n = pb.name.lower()
        if "j_bip_" in n and any(k in n for k in keywords) and not any(ex in n for ex in exclude):
            return pb
    for pb in armature.pose.bones:
        n = pb.name.lower()
        if any(k in n for k in keywords) and not any(ex in n for ex in exclude):
            return pb
    return None


def _rotate_bone_world(armature, pb, world_axis, angle_deg):
    if not pb or abs(angle_deg) < 1e-4:
        return
    pb.rotation_mode = "QUATERNION"
    rot_w = Matrix.Rotation(math.radians(angle_deg), 4, world_axis)
    bone_mat = (armature.matrix_world @ pb.matrix).to_3x3().normalized()
    local_rot = bone_mat.inverted() @ rot_w.to_3x3() @ bone_mat
    pb.rotation_quaternion = pb.rotation_quaternion @ local_rot.to_quaternion()


def _bone_depth(pb):
    d = 0
    cur = pb.parent
    while cur:
        d += 1
        cur = cur.parent
    return d


def _solve_vrm1_constraints(armature, constraints, rest_heads):
    if not armature or not constraints:
        return 0
    ordered = []
    for c in constraints:
        pb = armature.pose.bones.get(c["target"])
        src = armature.pose.bones.get(c["source"])
        if pb and src:
            ordered.append((_bone_depth(pb), c, pb, src))
    ordered.sort(key=lambda item: item[0])

    solved = 0
    for _, c, pb, src in ordered:
        bpy.context.view_layer.update()
        w = max(0.0, min(1.0, c["weight"]))
        if c["type"] == "aim":
            r_b = rest_heads.get(pb.name)
            r_s = rest_heads.get(src.name)
            if r_b is None or r_s is None:
                continue
            rest_dir = r_s - r_b
            cur_dir = (armature.matrix_world @ src.head) - (armature.matrix_world @ pb.head)
            if rest_dir.length < 1e-5 or cur_dir.length < 1e-5:
                continue
            dq_w = rest_dir.normalized().rotation_difference(cur_dir.normalized())
            if w < 0.999:
                dq_w = Quaternion((1.0, 0.0, 0.0, 0.0)).slerp(dq_w, w)
            bone_mat = (armature.matrix_world @ pb.matrix).to_3x3().normalized()
            local_rot = bone_mat.inverted() @ dq_w.to_matrix() @ bone_mat
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = pb.rotation_quaternion @ local_rot.to_quaternion()
            solved += 1
        elif c["type"] == "roll":
            dq = Quaternion((1.0, 0.0, 0.0, 0.0)).slerp(src.rotation_quaternion, w)
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = pb.rotation_quaternion @ dq
            solved += 1
    bpy.context.view_layer.update()
    return solved


def _apply_expressions(expressions_map, expression="neutral", expr_weight=1.0, viseme="none", viseme_weight=0.0, blink=0.0):
    # Reset all shape keys across all meshes first
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH" and obj.data.shape_keys:
            for kb in obj.data.shape_keys.key_blocks[1:]:
                kb.value = 0.0

    applied = []
    def _set_preset(name, weight):
        if not name or weight <= 1e-4:
            return
        binds = expressions_map.get(name.lower())
        if not binds:
            return
        for b in binds:
            obj = bpy.data.objects.get(b["node"])
            if not obj or obj.type != "MESH" or not obj.data.shape_keys:
                continue
            blocks = obj.data.shape_keys.key_blocks
            idx = b["index"] + 1  # key_blocks[0] is Basis
            if 0 < idx < len(blocks):
                blocks[idx].value = max(0.0, min(1.0, weight * b["weight"]))
        applied.append(f"{name}:{round(weight, 2)}")

    if expression and expression.lower() != "neutral":
        _set_preset(expression, float(expr_weight))
    if viseme and viseme.lower() != "none":
        _set_preset(viseme, float(viseme_weight))
    if blink and float(blink) > 1e-4:
        _set_preset("blink", float(blink))
    return applied


def _apply_pose(armature, pose_name="relaxed", phase=0.0, constraints=None, rest_heads=None):
    if not armature or armature.type != "ARMATURE":
        return 0
    bpy.context.view_layer.objects.active = armature
    bpy.ops.object.mode_set(mode="POSE")
    for pb in armature.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
    bpy.context.view_layer.update()

    l_uarm = _find_bone(armature, ["l_upperarm", "leftupperarm", "upperarm_l", "upper_arm.l"])
    r_uarm = _find_bone(armature, ["r_upperarm", "rightupperarm", "upperarm_r", "upper_arm.r"])
    l_larm = _find_bone(armature, ["l_lowerarm", "leftlowerarm", "lowerarm_l", "forearm.l"])
    r_larm = _find_bone(armature, ["r_lowerarm", "rightlowerarm", "lowerarm_r", "forearm.r"])
    l_uleg = _find_bone(armature, ["l_upperleg", "leftupperleg", "upperleg_l"])
    r_uleg = _find_bone(armature, ["r_upperleg", "rightupperleg", "upperleg_r"])
    l_lleg = _find_bone(armature, ["l_lowerleg", "leftlowerleg", "lowerleg_l"])
    r_lleg = _find_bone(armature, ["r_lowerleg", "rightlowerleg", "lowerleg_r"])
    head = _find_bone(armature, ["head"], exclude=("hair", "end", "roll", "sec_", "aim_", "adj_"))
    spine = _find_bone(armature, ["spine", "chest"], exclude=("end", "roll", "sec_", "aim_", "adj_"))

    s = math.sin(phase * math.pi * 2.0)
    c = math.cos(phase * math.pi * 2.0)

    def drop_arm(uarm, larm, target_deg):
        if not uarm:
            return
        ref = larm if larm else uarm
        orig_q = uarm.rotation_quaternion.copy()
        _rotate_bone_world(armature, uarm, "Y", target_deg)
        bpy.context.view_layer.update()
        z_plus = (armature.matrix_world @ ref.head).z if larm else (armature.matrix_world @ uarm.tail).z
        uarm.rotation_quaternion = orig_q
        bpy.context.view_layer.update()
        _rotate_bone_world(armature, uarm, "Y", -target_deg)
        bpy.context.view_layer.update()
        z_minus = (armature.matrix_world @ ref.head).z if larm else (armature.matrix_world @ uarm.tail).z
        if z_plus < z_minus:
            uarm.rotation_quaternion = orig_q
            bpy.context.view_layer.update()
            _rotate_bone_world(armature, uarm, "Y", target_deg)
            bpy.context.view_layer.update()

    p = (pose_name or "relaxed").lower()
    if p == "relaxed":
        drop_arm(l_uarm, l_larm, 68.0 + s * 3.0)
        drop_arm(r_uarm, r_larm, 68.0 - s * 3.0)
        _rotate_bone_world(armature, head, "Z", s * 6.0)
        _rotate_bone_world(armature, head, "X", c * 2.5)
    elif p in ("gesture", "talk"):
        drop_arm(l_uarm, l_larm, 68.0)
        drop_arm(r_uarm, r_larm, 48.0 + s * 6.0)
        _rotate_bone_world(armature, r_uarm, "X", -18.0)
        _rotate_bone_world(armature, r_larm, "X", -48.0 + c * 8.0)
        _rotate_bone_world(armature, r_larm, "Z", 22.0)
        _rotate_bone_world(armature, head, "Z", 8.0 + s * 5.0)
        _rotate_bone_world(armature, head, "X", -3.0)
    elif p == "wave":
        drop_arm(l_uarm, l_larm, 70.0)
        drop_arm(r_uarm, r_larm, 22.0)
        _rotate_bone_world(armature, r_larm, "Y", 105.0 + s * 18.0)
        _rotate_bone_world(armature, head, "Z", -8.0 + s * 5.0)
        _rotate_bone_world(armature, head, "Y", 5.0)
    elif p == "bow":
        drop_arm(l_uarm, l_larm, 70.0)
        drop_arm(r_uarm, r_larm, 70.0)
        _rotate_bone_world(armature, spine, "X", 22.0)
        _rotate_bone_world(armature, head, "X", 14.0)
    elif p == "walk":
        drop_arm(l_uarm, l_larm, 68.0)
        drop_arm(r_uarm, r_larm, 68.0)
        _rotate_bone_world(armature, l_uarm, "X", s * 22.0)
        _rotate_bone_world(armature, r_uarm, "X", -s * 22.0)
        _rotate_bone_world(armature, l_uleg, "X", -s * 24.0)
        _rotate_bone_world(armature, r_uleg, "X", s * 24.0)
        _rotate_bone_world(armature, l_lleg, "X", max(0.0, s * 28.0))
        _rotate_bone_world(armature, r_lleg, "X", max(0.0, -s * 28.0))
        _rotate_bone_world(armature, head, "Z", s * 4.0)
    elif p == "hero":
        drop_arm(l_uarm, l_larm, 58.0)
        drop_arm(r_uarm, r_larm, 58.0)
        _rotate_bone_world(armature, spine, "X", -6.0)
        _rotate_bone_world(armature, head, "Z", -10.0)
        _rotate_bone_world(armature, head, "X", -4.0)
    else:
        drop_arm(l_uarm, l_larm, 68.0)
        drop_arm(r_uarm, r_larm, 68.0)

    solved = _solve_vrm1_constraints(armature, constraints, rest_heads)
    bpy.context.view_layer.update()
    bpy.ops.object.mode_set(mode="OBJECT")
    return solved


def _ensure_model_loaded(model_path):
    abs_path = os.path.abspath(model_path)
    if _VF_STATE["model_path"] == abs_path and _VF_STATE["scene_ready"]:
        return True

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=abs_path)
    imported = list(bpy.context.scene.objects)
    armature = next((o for o in imported if o.type == "ARMATURE"), None)
    constraints, expressions = _parse_vrm_metadata(abs_path)

    bpy.context.view_layer.update()
    rest_heads = {}
    if armature:
        rest_heads = {pb.name: (armature.matrix_world @ pb.head).copy() for pb in armature.pose.bones}

    _convert_materials_to_2d_cel()

    scene = bpy.context.scene
    world = bpy.data.worlds.new("VFWorld")
    scene.world = world
    if getattr(world, "node_tree", None):
        bg = world.node_tree.nodes.get("Background")
        if bg:
            bg.inputs[0].default_value = (0.95, 0.93, 0.89, 1.0)
            bg.inputs[1].default_value = 1.0

    light_data = bpy.data.lights.new("KeySun", type="SUN")
    light_data.energy = 3.0
    sun_obj = bpy.data.objects.new("KeySun", light_data)
    sun_obj.rotation_euler = Euler((math.radians(48), math.radians(15), math.radians(-32)), "XYZ")
    scene.collection.objects.link(sun_obj)

    cam_data = bpy.data.cameras.new("VFCam")
    cam_data.lens = 50.0
    cam_obj = bpy.data.objects.new("VFCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try:
            scene.render.engine = eng
            break
        except Exception:
            pass

    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    scene.render.use_freestyle = True
    scene.render.line_thickness_mode = "ABSOLUTE"
    vl = bpy.context.view_layer
    vl.use_freestyle = True
    fs = vl.freestyle_settings
    if not fs.linesets:
        fs.linesets.new("VFInkLines")
    ls = fs.linesets[0]
    if ls.linestyle is None:
        ls.linestyle = bpy.data.linestyles.new("VFInkStyle")
    ls.select_silhouette = True
    ls.select_border = True
    ls.select_crease = False
    ls.select_contour = True

    head_pb = _find_bone(armature, ["head"]) if armature else None
    foot_z = 0.0
    head_z = (armature.matrix_world @ head_pb.head).z if (armature and head_pb) else 1.42
    top_z = head_z + 0.24
    char_h = max(0.8, top_z - foot_z)

    _VF_STATE.update({
        "model_path": abs_path,
        "armature": armature,
        "constraints": constraints,
        "expressions": expressions,
        "rest_heads": rest_heads,
        "scene_ready": True,
        "cam_obj": cam_obj,
        "sun_obj": sun_obj,
        "char_bounds": {"foot_z": foot_z, "head_z": head_z, "top_z": top_z, "height": char_h},
    })
    return False


# Cinema shot-size framing presets: (target_z_ratio, distance_multiplier, lens_mm)
_SHOT_SIZE_PRESETS = {
    "ECU": (0.87, 0.52, 85.0),
    "CU":  (0.85, 0.78, 70.0),
    "MCU": (0.76, 1.18, 60.0),
    "MS":  (0.65, 1.68, 52.0),
    "MLS": (0.56, 2.20, 50.0),
    "FS":  (0.50, 2.72, 50.0),
    "WS":  (0.48, 3.55, 38.0),
}


def vf_render_shot(spec):
    t0 = time.perf_counter()
    model_path = spec["model_path"]
    out_png = os.path.abspath(spec["out_png"])
    os.makedirs(os.path.dirname(out_png), exist_ok=True)

    was_cached = _ensure_model_loaded(model_path)
    armature = _VF_STATE["armature"]
    scene = bpy.context.scene
    cam_obj = _VF_STATE["cam_obj"]
    sun_obj = _VF_STATE["sun_obj"]
    cb = _VF_STATE["char_bounds"]

    solved = _apply_pose(
        armature,
        pose_name=spec.get("pose", "gesture"),
        phase=float(spec.get("phase", 0.0)),
        constraints=_VF_STATE["constraints"],
        rest_heads=_VF_STATE["rest_heads"],
    )
    applied_exprs = _apply_expressions(
        _VF_STATE["expressions"],
        expression=spec.get("expression", "neutral"),
        expr_weight=float(spec.get("expression_weight", 1.0)),
        viseme=spec.get("viseme", "none"),
        viseme_weight=float(spec.get("viseme_weight", 0.0)),
        blink=float(spec.get("blink", 0.0)),
    )

    scene.render.resolution_x = int(spec.get("width", 960))
    scene.render.resolution_y = int(spec.get("height", 540))
    scene.render.film_transparent = bool(spec.get("transparent", True))
    scene.render.image_settings.color_mode = "RGBA" if scene.render.film_transparent else "RGB"

    lt = float(spec.get("line_thickness", 1.35))
    scene.render.line_thickness = lt
    ls = bpy.context.view_layer.freestyle_settings.linesets[0]
    ls.linestyle.thickness = lt
    ink_col = spec.get("ink_color", [0.16, 0.12, 0.18])
    ls.linestyle.color = (float(ink_col[0]), float(ink_col[1]), float(ink_col[2]))

    if "sun_yaw" in spec:
        sun_obj.rotation_euler = Euler((math.radians(48), math.radians(15), math.radians(float(spec["sun_yaw"]))), "XYZ")

    shot_size = str(spec.get("shot_size", "FS")).upper()
    z_ratio, dist_mul, lens_mm = _SHOT_SIZE_PRESETS.get(shot_size, _SHOT_SIZE_PRESETS["FS"])
    cam_obj.data.lens = float(spec.get("lens", lens_mm))
    target = Vector((0.0, 0.0, cb["foot_z"] + cb["height"] * z_ratio))
    dist = cb["height"] * dist_mul

    yaw_rad = math.radians(float(spec.get("yaw", 16.0)))
    pitch_rad = math.radians(float(spec.get("pitch", 3.0)))
    cam_pos = Vector((
        target.x + math.sin(yaw_rad) * math.cos(pitch_rad) * dist,
        target.y - math.cos(yaw_rad) * math.cos(pitch_rad) * dist,
        target.z + math.sin(pitch_rad) * dist,
    ))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).normalized().to_track_quat("-Z", "Y").to_euler()

    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)

    return {
        "ok": True,
        "out_png": out_png,
        "render_ms": round((time.perf_counter() - t0) * 1000.0, 1),
        "model_cached": was_cached,
        "constraints_solved": solved,
        "expressions_applied": applied_exprs,
        "shot_size": shot_size,
        "blender_version": bpy.app.version_string,
    }
