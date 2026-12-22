import os, sys, math, time, bpy
from mathutils import Vector, Euler

sys.path.insert(0, r"C:\Users\imjzq\Projects\vectorfilm-works\framework\blender")
import blender_stream_worker as bsw

t0 = time.perf_counter()
bsw._ensure_model_loaded(r"C:\Users\imjzq\Projects\vectorfilm-works\assets\vrm\sample_vrm1.vrm")
arm = bsw._VF_STATE["armature"]
scene = bpy.context.scene
cam = bsw._VF_STATE["cam_obj"]
cb = bsw._VF_STATE["char_bounds"]

bsw._apply_pose(arm, "wave", 0.25, bsw._VF_STATE["constraints"], bsw._VF_STATE["rest_heads"])
bsw._apply_expressions(bsw._VF_STATE["expressions"], "happy", 0.9, "none", 0.0, 0.0)

target = Vector((0.0, 0.0, cb["foot_z"] + cb["height"] * 0.50))
dist = cb["height"] * 2.72
yaw_rad = math.radians(14.0)
pitch_rad = math.radians(3.0)
cam_pos = Vector((
    target.x + math.sin(yaw_rad) * math.cos(pitch_rad) * dist,
    target.y - math.cos(yaw_rad) * math.cos(pitch_rad) * dist,
    target.z + math.sin(pitch_rad) * dist,
))
cam.location = cam_pos
cam.rotation_euler = (target - cam_pos).normalized().to_track_quat("-Z", "Y").to_euler()
scene.render.resolution_x = 960
scene.render.resolution_y = 540
bpy.context.view_layer.update()

# Create Grease Pencil v3 object with LineArt modifier (true C++ Hidden-Line Removal vector ink!)
gp_data = bpy.data.grease_pencils.new("VFLineArtGP")
gp_obj = bpy.data.objects.new("VFLineArtGP", gp_data)
scene.collection.objects.link(gp_obj)
layer = gp_data.layers.new("Lines")
layer.frames.new(1)
mat = bpy.data.materials.new("VFInkMat")
bpy.data.materials.create_gpencil_data(mat)
mat.grease_pencil.color = (0.16, 0.12, 0.18, 1.0)
gp_data.materials.append(mat)

mod = gp_obj.modifiers.new("LineArt", "LINEART")
mod.source_type = "SCENE"
mod.target_layer = "Lines"
mod.target_material = mat
mod.radius = 0.006
mod.use_contour = True
mod.use_crease = False
mod.use_material = True
mod.use_edge_mark = False
mod.use_intersection = True

bpy.context.view_layer.objects.active = gp_obj
gp_obj.select_set(True)
bpy.context.view_layer.update()
bpy.ops.object.modifier_apply(modifier="LineArt")

out_svg = r"C:\Users\imjzq\Projects\vectorfilm-works\outputs\ab-compare-10s\blender_native_lineart.svg"
os.makedirs(os.path.dirname(out_svg), exist_ok=True)
bpy.ops.wm.grease_pencil_export_svg(filepath=out_svg, use_fill=True, use_clip_camera=True)

ms = round((time.perf_counter() - t0) * 1000, 1)
sz = os.path.getsize(out_svg) if os.path.exists(out_svg) else 0
print(f"[NATIVE-SVG] Exported {out_svg} ({sz} bytes) in {ms}ms")

