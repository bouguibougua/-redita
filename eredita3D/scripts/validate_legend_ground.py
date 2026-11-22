"""Contrôle des appuis : point le plus bas du maillage déformé, par clip (pénétration ou flottement)."""
import bpy, sys
import numpy as np
args = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.render.fps = 30
bpy.ops.import_scene.gltf(filepath=args[0])
rig = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH' and (any(m.type == 'ARMATURE' for m in o.modifiers) or o.parent_type == 'BONE')]
samples = int(args[1]) if len(args) > 1 else 12
for act in sorted(bpy.data.actions, key=lambda a: a.name):
    rig.animation_data.action = act
    if rig.animation_data.action_slot is None and len(act.slots): rig.animation_data.action_slot = act.slots[0]
    s, e = act.frame_range; lows = []
    for k in range(samples):
        f = s + (e - s) * k / (samples - 1)
        bpy.context.scene.frame_set(int(f), subframe=f - int(f))
        dg = bpy.context.evaluated_depsgraph_get(); low = 9
        for m in meshes:
            ev = m.evaluated_get(dg); me = ev.to_mesh()
            co = np.empty(len(me.vertices) * 3, dtype=np.float32); me.vertices.foreach_get('co', co)
            co = co.reshape(-1, 3); W = np.array(ev.matrix_world)
            z = (co @ W[:3, :3].T + W[:3, 3])[:, 2]; low = min(low, float(z.min())); ev.to_mesh_clear()
        lows.append(low)
    print(f'SOL {act.name:18s} min {min(lows):+.3f} max {max(lows):+.3f} :', ' '.join(f'{v:+.2f}' for v in lows))
