"""
VectorFilm Route A: 100% Native Blender 5.4 3D -> Pure Vector SVG (ZERO Bitmap Trace!)
(`framework/blender/export_native_vector_svg.py`)

Directly projects 3D posed mesh geometry into:
  1. Depth-sorted flat cel-shaded 2D SVG fills (grouped by material, 2-step cel lighting, no UV bitmap)
  2. Native Blender 5.4 C++ Grease Pencil `LINEART` Hidden-Line Removal SVG ink strokes (simplified)
Outputs a single standalone pure-vector `.svg` file directly from 3D geometry.
"""
import json
import math
import os
import sys
import time
import xml.etree.ElementTree as ET
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blender_stream_worker as bsw


# Clean flat anime palette per VRM material slot (zero UV bitmap, pure vector cel fills)
MATERIAL_FLAT_COLORS = {
    "skin": (253, 232, 218),
    "face_00_skin": (254, 236, 224),
    "tops": (248, 248, 252),
    "bottoms": (34, 36, 44),
    "shoes": (46, 44, 58),
    "hair": (118, 82, 70),
    "hairback": (98, 68, 58),
    "eyewhite": (252, 252, 255),
    "eyeiris": (110, 74, 58),
    "eyehighlight": (255, 255, 255),
    "eyeline": (54, 40, 48),
    "brow": (92, 62, 54),
    "mouth": (230, 128, 126),
}


def pick_flat_rgb(mat_name):
    n = (mat_name or "").lower()
    for k, rgb in MATERIAL_FLAT_COLORS.items():
        if k in n:
            return rgb
    return (210, 205, 215)


def rgb_hex(rgb, shade=1.0):
    r = max(0, min(255, int(rgb[0] * shade)))
    g = max(0, min(255, int(rgb[1] * shade)))
    b = max(0, min(255, int(rgb[2] * shade)))
    return f"#{r:02x}{g:02x}{b:02x}"


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    opts = {
        "input": "",
        "out_svg": "",
        "pose": "wave",
        "phase": 0.25,
        "expression": "happy",
        "shot_size": "FS",
        "yaw": 14.0,
        "pitch": 3.0,
        "width": 960,
        "height": 540,
        "decimate": 0.35,
    }
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--input": opts["input"] = argv[i + 1]; i += 2
        elif a == "--out-svg": opts["out_svg"] = argv[i + 1]; i += 2
        elif a == "--pose": opts["pose"] = argv[i + 1]; i += 2
        elif a == "--phase": opts["phase"] = float(argv[i + 1]); i += 2
        elif a == "--expression": opts["expression"] = argv[i + 1]; i += 2
        elif a == "--shot-size": opts["shot_size"] = argv[i + 1]; i += 2
        elif a == "--yaw": opts["yaw"] = float(argv[i + 1]); i += 2
        elif a == "--pitch": opts["pitch"] = float(argv[i + 1]); i += 2
        elif a == "--width": opts["width"] = int(argv[i + 1]); i += 2
        elif a == "--height": opts["height"] = int(argv[i + 1]); i += 2
        elif a == "--decimate": opts["decimate"] = float(argv[i + 1]); i += 2
        else: i += 1
    return opts


def main():
    t0 = time.perf_counter()
    opts = parse_args()
    bsw._ensure_model_loaded(opts["input"])
    arm = bsw._VF_STATE["armature"]
    scene = bpy.context.scene
    cam = bsw._VF_STATE["cam_obj"]
    cb = bsw._VF_STATE["char_bounds"]

    bsw._apply_pose(arm, opts["pose"], opts["phase"], bsw._VF_STATE["constraints"], bsw._VF_STATE["rest_heads"])
    bsw._apply_expressions(bsw._VF_STATE["expressions"], opts["expression"], 0.9, "none", 0.0, 0.0)

    w, h = opts["width"], opts["height"]
    scene.render.resolution_x = w
    scene.render.resolution_y = h

    z_ratio, dist_mul, lens_mm = bsw._SHOT_SIZE_PRESETS.get(opts["shot_size"].upper(), bsw._SHOT_SIZE_PRESETS["FS"])
    cam.data.lens = lens_mm
    target = Vector((0.0, 0.0, cb["foot_z"] + cb["height"] * z_ratio))
    dist = cb["height"] * dist_mul
    yaw_rad = math.radians(opts["yaw"])
    pitch_rad = math.radians(opts["pitch"])
    cam_pos = Vector((
        target.x + math.sin(yaw_rad) * math.cos(pitch_rad) * dist,
        target.y - math.cos(yaw_rad) * math.cos(pitch_rad) * dist,
        target.z + math.sin(pitch_rad) * dist,
    ))
    cam.location = cam_pos
    cam.rotation_euler = (target - cam_pos).normalized().to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()

    # 1. Native Blender 5.4 Grease Pencil LineArt (true C++ Hidden-Line Removal strokes!)
    gp_data = bpy.data.grease_pencils.new("VFNativeLineArt")
    gp_obj = bpy.data.objects.new("VFNativeLineArt", gp_data)
    scene.collection.objects.link(gp_obj)
    layer = gp_data.layers.new("Ink")
    layer.frames.new(1)
    ink_mat = bpy.data.materials.new("VFInkMat")
    bpy.data.materials.create_gpencil_data(ink_mat)
    ink_mat.grease_pencil.color = (0.16, 0.12, 0.18, 1.0)
    gp_data.materials.append(ink_mat)

    mod = gp_obj.modifiers.new("LineArt", "LINEART")
    mod.source_type = "SCENE"
    mod.target_layer = "Ink"
    mod.target_material = ink_mat
    mod.radius = 0.0045 if opts["shot_size"].upper() == "CU" else 0.0055
    mod.use_contour = True
    mod.use_crease = False
    mod.use_material = True
    mod.use_edge_mark = False
    mod.use_intersection = False

    bpy.context.view_layer.objects.active = gp_obj
    gp_obj.select_set(True)
    bpy.context.view_layer.update()
    bpy.ops.object.modifier_apply(modifier="LineArt")

    # Project LineArt 3D curves directly to clean SVG polylines (compact strokes, not bloated polygon outlines!)
    ink_paths = []
    # Extract evaluated GP v3 drawing curves directly in screen space
    for drawing_layer in gp_data.layers:
        frame = drawing_layer.current_frame()
        if not frame or not frame.drawing:
            continue
        drawing = frame.drawing
        for stroke in drawing.strokes:
            pts = []
            for pt in stroke.points:
                co_w = gp_obj.matrix_world @ pt.position
                ndc = world_to_camera_view(scene, cam, co_w)
                sx = ndc.x * w
                sy = (1.0 - ndc.y) * h
                if not pts or abs(sx - pts[-1][0]) + abs(sy - pts[-1][1]) >= 1.2:
                    pts.append((sx, sy))
            if len(pts) >= 2:
                d = "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pts)
                ink_paths.append(d)

    # 2. Direct 3D Mesh -> 2D Painter's-Algorithm Flat Cel Vector Fills (decimated for clean low-poly vector size)
    light_dir = Vector((0.45, -0.65, 0.60)).normalized()
    cam_fwd = (target - cam_pos).normalized()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    polys = []

    for obj in scene.objects:
        if obj.type != "MESH" or obj.name == "Icosphere":
            continue
        # Lightly decimate high-poly Body/Hair for compact pure-vector output (keep Face crisp)
        if obj.name in ("Body", "Hair") and opts["decimate"] < 0.99:
            dec = obj.modifiers.new("VFDecimate", "DECIMATE")
            dec.ratio = opts["decimate"]
        eo = obj.evaluated_get(depsgraph)
        mesh = eo.to_mesh()
        mesh.calc_loop_triangles()
        mw = eo.matrix_world
        mats = list(eo.data.materials)

        for tri in mesh.loop_triangles:
            v0 = mw @ mesh.vertices[tri.vertices[0]].co
            v1 = mw @ mesh.vertices[tri.vertices[1]].co
            v2 = mw @ mesh.vertices[tri.vertices[2]].co
            normal = (v1 - v0).cross(v2 - v0)
            if normal.length < 1e-8:
                continue
            normal.normalize()
            # Backface cull in camera view
            view_vec = ((v0 + v1 + v2) / 3.0 - cam_pos)
            depth = view_vec.length
            if normal.dot(view_vec) > 0:
                continue
            p0 = world_to_camera_view(scene, cam, v0)
            p1 = world_to_camera_view(scene, cam, v1)
            p2 = world_to_camera_view(scene, cam, v2)
            # Clip off-screen triangles
            if max(p0.x, p1.x, p2.x) < -0.05 or min(p0.x, p1.x, p2.x) > 1.05:
                continue
            if max(p0.y, p1.y, p2.y) < -0.05 or min(p0.y, p1.y, p2.y) > 1.05:
                continue
            # 2-step cel shading
            ndotl = normal.dot(light_dir)
            shade = 1.0 if ndotl > 0.12 else 0.84
            mat_name = mats[tri.material_index].name if tri.material_index < len(mats) and mats[tri.material_index] else ""
            col = rgb_hex(pick_flat_rgb(mat_name), shade)
            # Keep eyes/brows/mouth slightly bias-sorted in front of face skin
            bias = -0.015 if any(k in mat_name.lower() for k in ("eye", "brow", "mouth")) else 0.0
            polys.append((
                depth + bias,
                col,
                f"M{p0.x*w:.1f},{(1-p0.y)*h:.1f}L{p1.x*w:.1f},{(1-p1.y)*h:.1f}L{p2.x*w:.1f},{(1-p2.y)*h:.1f}Z"
            ))
        eo.to_mesh_clear()

    # Depth-sort back-to-front and batch consecutive same-color triangles into grouped <path> elements
    polys.sort(key=lambda item: item[0], reverse=True)
    svg_parts = [
        f'<?xml version="1.0" encoding="UTF-8"?>',
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">',
        f'  <g id="cel_fills" stroke-linejoin="round">',
    ]
    cur_col = None
    cur_buf = []
    fill_path_count = 0
    for _, col, d in polys:
        if col != cur_col:
            if cur_buf:
                svg_parts.append(f'    <path fill="{cur_col}" stroke="{cur_col}" stroke-width="0.45" d="{"".join(cur_buf)}"/>')
                fill_path_count += 1
            cur_col = col
            cur_buf = [d]
        else:
            cur_buf.append(d)
    if cur_buf:
        svg_parts.append(f'    <path fill="{cur_col}" stroke="{cur_col}" stroke-width="0.45" d="{"".join(cur_buf)}"/>')
        fill_path_count += 1

    svg_parts.append('  </g>')
    sw = 1.6 if opts["shot_size"].upper() == "CU" else 1.25
    svg_parts.append(f'  <g id="native_lineart_ink" fill="none" stroke="#291f2e" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round">')
    if ink_paths:
        svg_parts.append(f'    <path d="{"".join(ink_paths)}"/>')
    svg_parts.append('  </g>')
    svg_parts.append('</svg>')

    out_svg = os.path.abspath(opts["out_svg"])
    os.makedirs(os.path.dirname(out_svg), exist_ok=True)
    with open(out_svg, "w", encoding="utf-8") as fp:
        fp.write("\n".join(svg_parts))

    ms = round((time.perf_counter() - t0) * 1000.0, 1)
    sz = os.path.getsize(out_svg)
    print(json.dumps({
        "ok": True,
        "out_svg": out_svg,
        "render_ms": ms,
        "size_bytes": sz,
        "tri_count": len(polys),
        "fill_batches": fill_path_count,
        "ink_strokes": len(ink_paths),
    }))


if __name__ == "__main__":
    main()
