"""
VectorFilm Blender 4.2.9 LTS Multi-Frame 3D -> 2D Cel Demo Sequence Renderer
(`framework/blender/render_demo_sequence.py`)

Loads a real `.vrm` / `.glb` character ONCE in Blender, applies natural relaxed/animated
poses (arms down, gentle wave/gesture, breathing, head turn), converts materials to crisp
2-step 2D anime cel shading + Freestyle ink outlines, and renders an entire N-frame
demo sequence in a single fast headless Blender session!
"""
import json
import math
import os
import struct
import sys
import bpy
from mathutils import Vector, Euler, Matrix, Quaternion


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    opts = {
        "input": "",
        "out_dir": "",
        "frames": 12,
        "width": 960,
        "height": 540,
        "mode": "turntable",  # turntable | gesture | single
        "yaw": 16.0,
        "pitch": 3.0,
        "pose": "gesture",
        "line_thickness": 1.35,
        "transparent": True,
    }
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--input": opts["input"] = argv[i + 1]; i += 2
        elif a == "--out-dir": opts["out_dir"] = argv[i + 1]; i += 2
        elif a == "--frames": opts["frames"] = int(argv[i + 1]); i += 2
        elif a == "--width": opts["width"] = int(argv[i + 1]); i += 2
        elif a == "--height": opts["height"] = int(argv[i + 1]); i += 2
        elif a == "--mode": opts["mode"] = argv[i + 1]; i += 2
        elif a == "--yaw": opts["yaw"] = float(argv[i + 1]); i += 2
        elif a == "--pitch": opts["pitch"] = float(argv[i + 1]); i += 2
        elif a == "--pose": opts["pose"] = argv[i + 1]; i += 2
        elif a == "--line-thickness": opts["line_thickness"] = float(argv[i + 1]); i += 2
        elif a == "--opaque": opts["transparent"] = False; i += 1
        else: i += 1
    return opts


def convert_materials_to_2d_cel():
    for mat in bpy.data.materials:
        if not mat.use_nodes or not mat.node_tree:
            continue
        nt = mat.node_tree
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
        ramp.color_ramp.elements[0].color = (0.78, 0.75, 0.84, 1.0)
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

        if alpha_link or mat.blend_method != "OPAQUE":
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


def find_bone(armature, keywords, exclude=("roll", "sec_", "aim_", "adj_", "end")):
    # First pass: prefer exact J_Bip_ humanoid bones
    for pb in armature.pose.bones:
        n = pb.name.lower()
        if "j_bip_" in n and any(k in n for k in keywords) and not any(ex in n for ex in exclude):
            return pb
    # Second pass: generic VRM/Mixamo bone names
    for pb in armature.pose.bones:
        n = pb.name.lower()
        if any(k in n for k in keywords) and not any(ex in n for ex in exclude):
            return pb
    return None


def rotate_bone_world(armature, pb, world_axis, angle_deg):
    """Rotate a pose bone cleanly around a world axis regardless of local bone roll."""
    if not pb:
        return
    pb.rotation_mode = "QUATERNION"
    rot_w = Matrix.Rotation(math.radians(angle_deg), 4, world_axis)
    # Convert world rotation to bone local delta
    bone_mat = (armature.matrix_world @ pb.matrix).to_3x3().normalized()
    local_rot = bone_mat.inverted() @ rot_w.to_3x3() @ bone_mat
    pb.rotation_quaternion = pb.rotation_quaternion @ local_rot.to_quaternion()


def load_vrm1_constraints(filepath):
    """Parse official VRM 1.0 VRMC_node_constraint records directly from the .vrm/.glb JSON chunk."""
    constraints = []
    try:
        with open(filepath, "rb") as fp:
            header = fp.read(20)
            if len(header) < 20 or header[:4] != b"glTF":
                return constraints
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
    except Exception as e:
        print(f"[VF-BlenderDemo] VRMC_node_constraint parse warning: {e}")
    return constraints


def capture_rest_bone_heads(armature):
    if not armature or armature.type != "ARMATURE":
        return {}
    bpy.context.view_layer.update()
    return {pb.name: (armature.matrix_world @ pb.head).copy() for pb in armature.pose.bones}


def bone_depth(pb):
    d = 0
    cur = pb.parent
    while cur:
        d += 1
        cur = cur.parent
    return d


def solve_vrm1_constraints(armature, constraints, rest_heads):
    """Apply VRM 1.0 VRMC_node_constraint (aim & roll) in parent-to-child order."""
    if not armature or not constraints:
        return
    # Sort by bone hierarchy depth so parent aim/roll bones update before children
    ordered = []
    for c in constraints:
        pb = armature.pose.bones.get(c["target"])
        src = armature.pose.bones.get(c["source"])
        if pb and src:
            ordered.append((bone_depth(pb), c, pb, src))
    ordered.sort(key=lambda item: item[0])

    for _, c, pb, src in ordered:
        bpy.context.view_layer.update()
        w = max(0.0, min(1.0, c["weight"]))
        if c["type"] == "aim":
            r_b = rest_heads.get(pb.name)
            r_s = rest_heads.get(src.name)
            if r_b is None or r_s is None:
                continue
            rest_dir = r_s - r_b
            cur_b = armature.matrix_world @ pb.head
            cur_s = armature.matrix_world @ src.head
            cur_dir = cur_s - cur_b
            if rest_dir.length < 1e-5 or cur_dir.length < 1e-5:
                continue
            dq_w = rest_dir.normalized().rotation_difference(cur_dir.normalized())
            if w < 0.999:
                dq_w = Quaternion((1.0, 0.0, 0.0, 0.0)).slerp(dq_w, w)
            # Apply world-space quaternion delta onto bone local quaternion
            bone_mat = (armature.matrix_world @ pb.matrix).to_3x3().normalized()
            local_rot = bone_mat.inverted() @ dq_w.to_matrix() @ bone_mat
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = pb.rotation_quaternion @ local_rot.to_quaternion()
        elif c["type"] == "roll":
            # Transfer proportional twist around local roll axis
            src_q = src.rotation_quaternion
            dq = Quaternion((1.0, 0.0, 0.0, 0.0)).slerp(src_q, w)
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = pb.rotation_quaternion @ dq
    bpy.context.view_layer.update()


def apply_character_pose(armature, pose_name="relaxed", phase=0.0, vrm_constraints=None, rest_heads=None):
    if not armature or armature.type != "ARMATURE":
        return
    bpy.context.view_layer.objects.active = armature
    bpy.ops.object.mode_set(mode="POSE")
    # Reset all pose bones first
    for pb in armature.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
    bpy.context.view_layer.update()

    l_uarm = find_bone(armature, ["l_upperarm", "leftupperarm", "upperarm_l", "upper_arm.l"])
    r_uarm = find_bone(armature, ["r_upperarm", "rightupperarm", "upperarm_r", "upper_arm.r"])
    l_larm = find_bone(armature, ["l_lowerarm", "leftlowerarm", "lowerarm_l", "forearm.l"])
    r_larm = find_bone(armature, ["r_lowerarm", "rightlowerarm", "lowerarm_r", "forearm.r"])
    head = find_bone(armature, ["head"], exclude=("hair", "end", "roll", "sec_", "aim_", "adj_"))
    spine = find_bone(armature, ["spine", "chest"], exclude=("end", "roll", "sec_", "aim_", "adj_"))

    s = math.sin(phase * math.pi * 2.0)
    c = math.cos(phase * math.pi * 2.0)

    # Relax T-pose arms smoothly downward around world Y (front-back axis in Blender glTF)
    # Verify direction by checking the ELBOW (child lower-arm head) Z drop!
    def drop_arm(uarm, larm, target_deg):
        if not uarm:
            return 0.0
        ref_bone = larm if larm else uarm
        orig_q = uarm.rotation_quaternion.copy()
        rotate_bone_world(armature, uarm, "Y", target_deg)
        bpy.context.view_layer.update()
        z_plus = (armature.matrix_world @ ref_bone.head).z if larm else (armature.matrix_world @ uarm.tail).z
        uarm.rotation_quaternion = orig_q
        bpy.context.view_layer.update()
        rotate_bone_world(armature, uarm, "Y", -target_deg)
        bpy.context.view_layer.update()
        z_minus = (armature.matrix_world @ ref_bone.head).z if larm else (armature.matrix_world @ uarm.tail).z
        chosen_deg = -target_deg
        if z_plus < z_minus:
            uarm.rotation_quaternion = orig_q
            bpy.context.view_layer.update()
            rotate_bone_world(armature, uarm, "Y", target_deg)
            bpy.context.view_layer.update()
            chosen_deg = target_deg
        return chosen_deg

    if pose_name == "relaxed":
        drop_arm(l_uarm, l_larm, 68.0 + s * 3.0)
        drop_arm(r_uarm, r_larm, 68.0 - s * 3.0)
        if head:
            rotate_bone_world(armature, head, "Z", s * 8.0)
            rotate_bone_world(armature, head, "X", c * 3.0)
    elif pose_name == "gesture":
        drop_arm(l_uarm, l_larm, 68.0)
        drop_arm(r_uarm, r_larm, 48.0 + s * 6.0)
        if r_uarm:
            rotate_bone_world(armature, r_uarm, "X", -18.0)
        if r_larm:
            rotate_bone_world(armature, r_larm, "X", -48.0 + c * 8.0)
            rotate_bone_world(armature, r_larm, "Z", 22.0)
        if head:
            rotate_bone_world(armature, head, "Z", 8.0 + s * 6.0)
            rotate_bone_world(armature, head, "X", -3.0)
    elif pose_name == "wave":
        drop_arm(l_uarm, l_larm, 70.0)
        drop_arm(r_uarm, r_larm, 20.0)
        if r_larm:
            rotate_bone_world(armature, r_larm, "Y", -75.0 + s * 18.0)
        if head:
            rotate_bone_world(armature, head, "Z", -8.0 + s * 5.0)
            rotate_bone_world(armature, head, "Y", 5.0)
    elif pose_name == "bow":
        drop_arm(l_uarm, l_larm, 70.0)
        drop_arm(r_uarm, r_larm, 70.0)
        if spine:
            rotate_bone_world(armature, spine, "X", 22.0)
        if head:
            rotate_bone_world(armature, head, "X", 14.0)

    # Solve official VRM 1.0 VRMC_node_constraint (shoulder/sleeve aim & roll) to prevent cloth poke-through!
    if vrm_constraints and rest_heads:
        solve_vrm1_constraints(armature, vrm_constraints, rest_heads)

    bpy.context.view_layer.update()
    bpy.ops.object.mode_set(mode="OBJECT")


def compute_bounds(objs):
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in objs:
        if obj.type != "MESH":
            continue
        eo = obj.evaluated_get(depsgraph)
        m = eo.to_mesh()
        for v in m.vertices:
            wc = eo.matrix_world @ v.co
            min_v.x = min(min_v.x, wc.x); min_v.y = min(min_v.y, wc.y); min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x); max_v.y = max(max_v.y, wc.y); max_v.z = max(max_v.z, wc.z)
        eo.to_mesh_clear()
    return min_v, max_v


def main():
    opts = parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    input_path = os.path.abspath(opts["input"])
    bpy.ops.import_scene.gltf(filepath=input_path)
    imported = list(bpy.context.scene.objects)
    armature = next((o for o in imported if o.type == "ARMATURE"), None)
    vrm_constraints = load_vrm1_constraints(input_path)
    rest_heads = capture_rest_bone_heads(armature)

    convert_materials_to_2d_cel()
    apply_character_pose(armature, opts["pose"], 0.0, vrm_constraints, rest_heads)
    min_v, max_v = compute_bounds(imported)
    center = (min_v + max_v) * 0.5
    height = max(0.5, max_v.z - min_v.z)

    scene = bpy.context.scene
    world = bpy.data.worlds.new("VFWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.95, 0.93, 0.89, 1.0)
        bg.inputs[1].default_value = 1.0

    light_data = bpy.data.lights.new("KeySun", type="SUN")
    light_data.energy = 3.0
    light_obj = bpy.data.objects.new("KeySun", light_data)
    light_obj.rotation_euler = Euler((math.radians(48), math.radians(15), math.radians(-32)), "XYZ")
    scene.collection.objects.link(light_obj)

    cam_data = bpy.data.cameras.new("VFCam")
    cam_data.lens = 50.0
    cam_obj = bpy.data.objects.new("VFCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    try:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    except Exception:
        scene.render.engine = "BLENDER_EEVEE"

    scene.render.resolution_x = opts["width"]
    scene.render.resolution_y = opts["height"]
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = opts["transparent"]
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA" if opts["transparent"] else "RGB"

    scene.render.use_freestyle = True
    scene.render.line_thickness_mode = "ABSOLUTE"
    scene.render.line_thickness = opts["line_thickness"]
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
    ls.linestyle.color = (0.16, 0.12, 0.18)
    ls.linestyle.thickness = opts["line_thickness"]

    out_dir = os.path.abspath(opts["out_dir"])
    os.makedirs(out_dir, exist_ok=True)
    # Compute exact human height from head & feet if armature exists (avoids stray origin/helper verts)
    foot_z = max(0.0, min_v.z)
    head_pb = find_bone(armature, ["head"]) if armature else None
    if armature and head_pb:
        top_z = (armature.matrix_world @ head_pb.head).z + 0.24
        char_h = max(0.8, top_z - foot_z)
        target = Vector((0.0, 0.0, foot_z + char_h * 0.50))
        dist = char_h * 2.72
    else:
        target = Vector((center.x, center.y, min_v.z + height * 0.52))
        dist = height * 2.72

    n_frames = 1 if opts["mode"] == "single" else max(1, opts["frames"])
    manifest = []

    for f in range(n_frames):
        phase = f / max(1, n_frames)
        if opts["mode"] == "turntable":
            yaw = (f * 360.0 / n_frames) - 180.0
            pose_name = opts["pose"]
        else:
            yaw = opts["yaw"]
            pose_name = opts["pose"]

        apply_character_pose(armature, pose_name, phase, vrm_constraints, rest_heads)
        yaw_rad = math.radians(yaw)
        pitch_rad = math.radians(opts["pitch"])
        cam_pos = Vector((
            target.x + math.sin(yaw_rad) * math.cos(pitch_rad) * dist,
            target.y - math.cos(yaw_rad) * math.cos(pitch_rad) * dist,
            target.z + math.sin(pitch_rad) * dist,
        ))
        cam_obj.location = cam_pos
        cam_obj.rotation_euler = (target - cam_pos).normalized().to_track_quat("-Z", "Y").to_euler()

        fname = "live.png" if opts["mode"] == "single" else f"frame_{f:02d}.png"
        fpath = os.path.join(out_dir, fname)
        scene.render.filepath = fpath
        bpy.ops.render.render(write_still=True)
        manifest.append({"index": f, "file": fname, "yaw": round(yaw, 1), "pose": pose_name})

    if opts["mode"] != "single":
        with open(os.path.join(out_dir, "manifest.json"), "w", encoding="utf-8") as fp:
            json.dump({"frames": manifest, "width": opts["width"], "height": opts["height"]}, fp, indent=2)
    print(f"[VF-BlenderDemo] Rendered {n_frames} frame(s) -> {out_dir}")


if __name__ == "__main__":
    main()
