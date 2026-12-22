import os, sys, math, time, bpy
from mathutils import Vector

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

# Evaluate deformed meshes & export native SVG with Grease Pencil fill + LineArt
# First check what convert(target='GREASEPENCIL') produces on a copy
depsgraph = bpy.context.evaluated_depsgraph_get()
bpy.ops.object.select_all(action="DESELECT")
meshes = [o for o in scene.objects if o.type == "MESH"]
print("Meshes:", [m.name for m in meshes])
# Test converting Body to Grease Pencil
body = bpy.data.objects.get("Body")
bpy.context.view_layer.objects.active = body
body.select_set(True)
bpy.ops.object.convert(target="GREASEPENCIL", keep_original=True)
gp = bpy.context.active_object
print("Converted GP type:", gp.type, "layers:", len(gp.data.layers), "mats:", len(gp.data.materials))
out_svg = r"C:\Users\imjzq\Projects\vectorfilm-works\outputs\ab-compare-10s\blender_native_gp_fill.svg"
bpy.ops.wm.grease_pencil_export_svg(filepath=out_svg, use_fill=True, use_clip_camera=True)
ms = round((time.perf_counter() - t0) * 1000, 1)
print(f"[GP-FILL-SVG] {out_svg} size={os.path.getsize(out_svg)} bytes in {ms}ms")
