"""Planche de rendu des animations d'une légende (une ligne par clip, N images par clip).
Usage : Blender --background --factory-startup --python render_legend_clips.py -- modele.glb sortie.png [images] [taille] [vue] [os_outil]
vue : "face" (3/4 avant, défaut) ou "profil". os_outil : manche témoin tenu par cet os (outil ajouté par le jeu).
Aucune modification du modèle.
"""
import bpy, sys, math
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
src, out = args[0], args[1]
count = int(args[2]) if len(args) > 2 else 6
size = int(args[3]) if len(args) > 3 else 320
view = args[4] if len(args) > 4 else 'face'
tool_bone = args[5] if len(args) > 5 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
bpy.ops.import_scene.gltf(filepath=src)
rig = next(o for o in scene.objects if o.type == 'ARMATURE')
actions = sorted([a for a in bpy.data.actions], key=lambda a: a.name)

if tool_bone and tool_bone in rig.data.bones:
    # Manche témoin comme celui du jeu : saisi au milieu de la main, dirigé vers l'avant et le bas à 45° au repos.
    rig.data.pose_position = 'REST'; bpy.context.view_layer.update()
    b = rig.data.bones[tool_bone]
    grip = rig.matrix_world @ b.head_local.lerp(b.tail_local, 0.5)
    d = Vector((0, -1, -1)).normalized()
    bpy.ops.mesh.primitive_cylinder_add(radius=0.022, depth=0.70, location=grip + d * 0.22)
    stick = bpy.context.object
    stick.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    bpy.ops.mesh.primitive_cube_add(size=1, location=grip + d * 0.55)
    head = bpy.context.object; head.scale = (0.05, 0.05, 0.12); head.rotation_euler = stick.rotation_euler
    bpy.context.view_layer.update()
    for part in (stick, head):
        mw = part.matrix_world.copy()
        part.parent = rig; part.parent_type = 'BONE'; part.parent_bone = tool_bone
        bpy.context.view_layer.update(); part.matrix_world = mw
    rig.data.pose_position = 'POSE'

# Sol, ciel, soleil rasant : contacts au sol et volumes lisibles.
bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0))
ground = bpy.context.object
mat = bpy.data.materials.new('Sol'); mat.use_nodes = True
mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.42, 0.40, 0.34, 1)
mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.95
ground.data.materials.append(mat)
for i in range(-5, 6):  # repères pour juger le glissement des pieds
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, i * 0.5, 0.001))
    c = bpy.context.object; c.scale = (3, 0.004, 0.001)
    m = bpy.data.materials.new('Ligne'); m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.2, 0.19, 0.16, 1); c.data.materials.append(m)
world = bpy.data.worlds.new('Ciel'); scene.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.62, 0.70, 0.80, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.8
sun = bpy.data.objects.new('Soleil', bpy.data.lights.new('Soleil', 'SUN'))
sun.data.energy = 4.0; sun.data.angle = 0.06; sun.rotation_euler = (math.radians(50), 0, math.radians(35))
scene.collection.objects.link(sun)
cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); scene.collection.objects.link(cam); scene.camera = cam
cam.data.lens = 50
target = Vector((0, 0, 0.9))
cam.location = Vector((1.9, -2.5, 1.35)) if view == 'face' else Vector((3.4, 0.0, 1.0))
cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()

for engine in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try: scene.render.engine = engine; break
    except TypeError: pass
scene.render.resolution_x = scene.render.resolution_y = size
scene.render.film_transparent = False
scene.view_settings.view_transform = 'AgX'
tmp = bpy.app.tempdir + 'frame.png'
scene.render.filepath = tmp
scene.render.image_settings.file_format = 'PNG'

rows = []
for action in actions:
    rig.animation_data_create()
    rig.animation_data.action = action
    if hasattr(rig.animation_data, 'action_slot') and rig.animation_data.action_slot is None and len(action.slots):
        rig.animation_data.action_slot = action.slots[0]
    start, end = action.frame_range
    row = []
    for k in range(count):
        frame = start + (end - start) * k / max(1, count - (0 if count == 1 else 1))
        scene.frame_set(int(frame), subframe=frame - int(frame))
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(tmp, check_existing=False)
        px = np.array(img.pixels[:], dtype=np.float32).reshape(size, size, 4)
        bpy.data.images.remove(img)
        row.append(px)
    rows.append((action.name, np.concatenate(row, axis=1)))
sheet = np.concatenate([r for _, r in reversed(rows)], axis=0)  # pixels Blender : origine en bas
h, w = sheet.shape[:2]
image = bpy.data.images.new('planche', w, h, alpha=True)
image.pixels = sheet.ravel()
image.filepath_raw = out; image.file_format = 'PNG'; image.save()
print('PLANCHE', out, 'clips', [n for n, _ in rows])
