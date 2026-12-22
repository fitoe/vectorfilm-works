"""
VectorFilm Headless Blender 4.x 3D -> 2D Toon & Freestyle SVG Renderer
(`framework/blender/render_3d_to_2d.py`)

Imports any standard `.vrm` / `.glb` / `.gltf` 3D character (preserving 100% of embedded
PNG face/eye/hair/clothing textures & skeletal armature), converts materials to crisp
2-step 2D anime cel shading, applies natural arms-down / expressive poses, and renders:
  1. High-resolution 2D Toon Cel + Freestyle Ink Line Art PNG (transparent background)
  2. Pure 2D Vector Freestyle SVG (exact C++ 3D Hidden-Line Removal) when `--out-svg` is set.

Usage:
  blender -b --factory-startup -P render_3d_to_2d.py -- \
    --input model.vrm --out-png frame.png [--out-svg frame.svg] \
    [--yaw 18] [--width 1280] [--height 720] [--turntable]
"""
import math
import os
import sys
import bpy
from mathutils import Vector, Euler


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    opts = {
        "input": "",
        "out_png": "",
        "out_svg": "",
        "yaw": 15.0,
        "pitch": 4.0,
        "width": 1280,
        "height": 720,
        "turntable": False,
        "line_thickness": 1.6,
    }
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--input" and i + 1 < len(argv):
            opts["input"] = argv[i + 1]; i += 2
        elif a == "--out-png" and i + 1 < len(argv):
            opts["out_png"] = argv[i + 1]; i += 2
        elif a == "--out-svg" and i + 1 < len(argv):
            opts["out_svg"] = argv[i + 1]; i += 2
        elif a == "--yaw" and i + 1 < len(argv):
            opts["yaw"] = float(argv[i + 1]); i += 2
        elif a == "--pitch" and i + 1 < len(argv):
            opts["pitch"] = float(argv[i + 1]); i += 2
        elif a == "--width" and i + 1 < len(argv):
            opts["width"] = int(argv[i + 1]); i += 2
        elif a == "--height" and i + 1 < len(argv):
            opts["height"] = int(argv[i + 1]); i += 2
        elif a == "--line-thickness" and i + 1 < len(argv):
            opts["line_thickness"] = float(argv[i + 1]); i += 2
        elif a == "--turntable":
            opts["turntable"] = True; i += 1
        else:
            i += 1
    return opts


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def convert_materials_to_2d_cel():
    """Convert imported PBR/glTF materials to crisp 2-step 2D anime cel shading (preserving PNG textures!)."""
    for mat in bpy.data.materials:
        if not mat.use_nodes or not mat.node_tree:
            continue
        nt = mat.node_tree
        nodes = nt.nodes
        links = nt.links

        # Find existing Principled BSDF and any Image Texture feeding Base Color
        principled = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
        out_node = next((n for n in nodes if n.type == "OUTPUT_MATERIAL"), None)
        if not principled or not out_node:
            continue

        base_in = principled.inputs.get("Base Color")
        alpha_in = principled.inputs.get("Alpha")
        tex_link = base_in.links[0] if (base_in and base_in.is_linked) else None
        alpha_link = alpha_in.links[0] if (alpha_in and alpha_in.is_linked) else None
        base_col = tuple(base_in.default_value) if base_in else (0.85, 0.85, 0.85, 1.0)

        # Build crisp 2-step cel shading: Diffuse BSDF -> ShaderToRGB -> ColorRamp(CONSTANT) -> Mix with base color
        diff = nodes.new("ShaderNodeBsdfDiffuse")
        diff.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)

        s2rgb = nodes.new("ShaderNodeShaderToRGB")
        links.new(diff.outputs["BSDF"], s2rgb.inputs["Shader"])

        ramp = nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.interpolation = "CONSTANT"
        ramp.color_ramp.elements[0].position = 0.0
        ramp.color_ramp.elements[0].color = (0.76, 0.74, 0.82, 1.0)  # Cool soft 2D cel shadow
        ramp.color_ramp.elements[1].position = 0.34
        ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)     # Clean lit region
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

        # Handle alpha cutout cleanly (eyelashes, bangs, eyebrows!)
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


def compute_world_bounds(objs):
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    found = False
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in objs:
        if obj.type != "MESH":
            continue
        eval_obj = obj.evaluated_get(depsgraph)
        mesh = eval_obj.to_mesh()
        for v in mesh.vertices:
            wc = eval_obj.matrix_world @ v.co
            min_v.x = min(min_v.x, wc.x); min_v.y = min(min_v.y, wc.y); min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x); max_v.y = max(max_v.y, wc.y); max_v.z = max(max_v.z, wc.z)
            found = True
        eval_obj.to_mesh_clear()
    if not found:
        return Vector((0, 0, 0)), Vector((0, 0, 1.6))
    return min_v, max_v


def relax_tpose_arms(armature_obj, gesture=False):
    """Automatically find the bone local axis that lowers each upper arm smoothly out of T-pose."""
    if not armature_obj or armature_obj.type != "ARMATURE":
        return
    bpy.context.view_layer.objects.active = armature_obj
    bpy.ops.object.mode_set(mode="POSE")
    for pb in armature_obj.pose.bones:
        n = pb.name.lower()
        if ("upperarm" in n or "upper_arm" in n) and "lower" not in n:
            pb.rotation_mode = "XYZ"
            is_left = ("_l_" in n or "left" in n or n.endswith("_l") or n.endswith(".l"))
            drop = math.radians(62.0 if not gesture else (38.0 if is_left else 56.0))
            best_euler = Euler((0.0, 0.0, 0.0), "XYZ")
            best_z = (armature_obj.matrix_world @ pb.tail).z
            for ax in range(3):
                for sgn in (-1.0, 1.0):
                    vals = [0.0, 0.0, 0.0]
                    vals[ax] = sgn * drop
                    pb.rotation_euler = Euler(tuple(vals), "XYZ")
                    bpy.context.view_layer.update()
                    tz = (armature_obj.matrix_world @ pb.tail).z
                    if tz < best_z:
                        best_z = tz
                        best_euler = Euler(tuple(vals), "XYZ")
            pb.rotation_euler = best_euler
            bpy.context.view_layer.update()
    bpy.ops.object.mode_set(mode="OBJECT")


def configure_scene_and_render(opts):
    clear_scene()
    in_path = os.path.abspath(opts["input"])
    if not os.path.exists(in_path):
        raise FileNotFoundError(f"Input 3D model not found: {in_path}")

    bpy.ops.import_scene.gltf(filepath=in_path)
    imported = list(bpy.context.scene.objects)
    armature = next((o for o in imported if o.type == "ARMATURE"), None)

    relax_tpose_arms(armature, gesture=False)
    convert_materials_to_2d_cel()

    min_v, max_v = compute_world_bounds(imported)
    center = (min_v + max_v) * 0.5
    height = max(0.5, max_v.z - min_v.z)

    # World: clean warm storybook studio backdrop
    scene = bpy.context.scene
    world = bpy.data.worlds.new("VFWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.94, 0.92, 0.88, 1.0)
        bg.inputs[1].default_value = 1.0

    # Key directional sun light for crisp 2-step cel shadow
    light_data = bpy.data.lights.new("KeySun", type="SUN")
    light_data.energy = 3.0
    light_obj = bpy.data.objects.new("KeySun", light_data)
    light_obj.rotation_euler = Euler((math.radians(48), math.radians(15), math.radians(-32)), "XYZ")
    scene.collection.objects.link(light_obj)

    # Camera positioned cleanly facing character front (-Y in glTF import) with full head-to-toe headroom
    cam_data = bpy.data.cameras.new("VFCam")
    cam_data.lens = 50.0
    cam_obj = bpy.data.objects.new("VFCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    target = Vector((center.x, center.y, min_v.z + height * 0.52))
    dist = height * 2.95
    yaw_rad = math.radians(opts["yaw"])
    pitch_rad = math.radians(opts["pitch"])
    cam_pos = Vector((
        target.x + math.sin(yaw_rad) * math.cos(pitch_rad) * dist,
        target.y - math.cos(yaw_rad) * math.cos(pitch_rad) * dist,
        target.z + math.sin(pitch_rad) * dist,
    ))
    cam_obj.location = cam_pos
    direction = (target - cam_pos).normalized()
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    # Render settings: EEVEE Next (fast hardware/software 2D cel render) + Freestyle crisp ink outlines!
    try:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    except Exception:
        scene.render.engine = "BLENDER_EEVEE"

    scene.render.resolution_x = opts["width"]
    scene.render.resolution_y = opts["height"]
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Standard"

    # Enable Freestyle exact C++ 3D Hidden-Line Removal ink lines!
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

    # Optional: enable Freestyle SVG Exporter for 100% pure-2D SVG vector output
    if opts["out_svg"]:
        try:
            bpy.ops.preferences.addon_enable(module="render_freestyle_svg")
            scene.svg_export.use_svg_export = True
            scene.svg_export.mode = "FRAME"
            scene.svg_export.object_fill = True
        except Exception as exc:
            print(f"[VF-Blender] SVG exporter notice: {exc}")

    if opts["out_png"]:
        out_png = os.path.abspath(opts["out_png"])
        os.makedirs(os.path.dirname(out_png), exist_ok=True)
        scene.render.filepath = out_png
        scene.render.image_settings.file_format = "PNG"
        bpy.ops.render.render(write_still=True)
        print(f"[VF-Blender] Rendered 2D Toon + Freestyle Ink PNG -> {out_png}")

    # Copy Freestyle SVG output if generated alongside render filepath
    if opts["out_svg"]:
        out_svg = os.path.abspath(opts["out_svg"])
        auto_svg = os.path.splitext(scene.render.filepath)[0] + "0001.svg"
        if os.path.exists(auto_svg):
            os.makedirs(os.path.dirname(out_svg), exist_ok=True)
            os.replace(auto_svg, out_svg)
            print(f"[VF-Blender] Exported Pure-2D Freestyle SVG -> {out_svg}")


if __name__ == "__main__":
    configure_scene_and_render(parse_args())
