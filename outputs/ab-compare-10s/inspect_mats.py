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

# Check materials on Body/Face/Hair
for o in [bpy.data.objects.get("Body"), bpy.data.objects.get("Face"), bpy.data.objects.get("Hair")]:
    if o:
        print(o.name, "verts:", len(o.data.vertices), "mats:", [m.name for m in o.data.materials])
