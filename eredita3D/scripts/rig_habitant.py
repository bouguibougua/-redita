"""Squelette de l'habitant (modèle statique) : os nommés comme ceux de l'agriculteur, poids par distance aux os.

Le GLB d'origine ne contenait qu'un maillage ; le jeu balançait deux « jambes » découpées à la hanche.
Ce script place un squelette d'après les proportions mesurées du maillage, pondère chaque sommet sur
les os de son propre membre (une main ne colle jamais à la cuisse), puis réécrit le GLB (sans animation :
les clips sont ajoutés par animate_legends.py). Textures d'origine conservées octet pour octet.
Usage : Blender --background --factory-startup --python rig_habitant.py -- [aperçu.png]
"""
import bpy, sys, math
from pathlib import Path
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from polish_legend_motion import preserve_images  # noqa: E402

ROOT = HERE.parents[1]
SRC = ROOT / "assets" / "models" / "habitant.glb"
BACKUP = ROOT / "eredita3D" / "exports" / "habitant.avant-v2.glb"
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []

source = BACKUP.read_bytes() if BACKUP.exists() else SRC.read_bytes()
if not BACKUP.exists():
    BACKUP.parent.mkdir(parents=True, exist_ok=True); BACKUP.write_bytes(source)
tmp_in = ROOT / "eredita3D" / "exports" / "habitant.source.tmp.glb"
tmp_in.write_bytes(source)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=str(tmp_in))
tmp_in.unlink()
mesh = next(o for o in scene.objects if o.type == "MESH")

# Articulations (repère Blender : avant -Y, gauche +X, haut +Z), mesurées sur le maillage.
J = {
    "root": ((0, 0, 0), (0, 0, 0.20)),
    "pelvis": ((0, 0.0, 0.92), (0, 0.0, 1.02)),
    "spine": ((0, 0.0, 1.02), (0, 0.01, 1.20)),
    "chest": ((0, 0.01, 1.20), (0, 0.02, 1.42)),
    "neck": ((0, 0.02, 1.46), (0, 0.01, 1.56)),
    "head": ((0, 0.01, 1.56), (0, 0.0, 1.80)),
}
for side, sx in (("L", 1), ("R", -1)):
    J.update({
        f"clavicle.{side}": ((sx * 0.03, 0.03, 1.43), (sx * 0.21, 0.04, 1.42)),
        f"upper_arm.{side}": ((sx * 0.22, 0.04, 1.41), (sx * 0.335, 0.05, 1.17)),
        f"forearm.{side}": ((sx * 0.335, 0.05, 1.17), (sx * 0.385, 0.02, 0.95)),
        f"hand.{side}": ((sx * 0.385, 0.02, 0.95), (sx * 0.41, -0.01, 0.77)),
        f"thigh.{side}": ((sx * 0.11, 0.0, 0.92), (sx * 0.16, -0.01, 0.50)),
        f"shin.{side}": ((sx * 0.16, -0.01, 0.50), (sx * 0.195, 0.06, 0.10)),
        f"foot.{side}": ((sx * 0.195, 0.06, 0.10), (sx * 0.20, -0.09, 0.03)),
        f"toe.{side}": ((sx * 0.20, -0.09, 0.03), (sx * 0.205, -0.175, 0.02)),   # plante : pivot du talon levé
    })
PARENT = {"pelvis": "root", "spine": "pelvis", "chest": "spine", "neck": "chest", "head": "neck"}
for side in ("L", "R"):
    PARENT.update({f"clavicle.{side}": "chest", f"upper_arm.{side}": f"clavicle.{side}", f"forearm.{side}": f"upper_arm.{side}",
                   f"hand.{side}": f"forearm.{side}", f"thigh.{side}": "pelvis", f"shin.{side}": f"thigh.{side}", f"foot.{side}": f"shin.{side}",
                   f"toe.{side}": f"foot.{side}"})
CONNECT = {"forearm", "hand", "shin", "foot", "toe"}

arm_data = bpy.data.armatures.new("Habitant_Squelette")
rig = bpy.data.objects.new("Habitant_Squelette", arm_data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
for name, (h, t) in J.items():
    b = arm_data.edit_bones.new(name); b.head = h; b.tail = t
for name, par in PARENT.items():
    b = arm_data.edit_bones[name]; b.parent = arm_data.edit_bones[par]
    b.use_connect = name.split(".")[0] in CONNECT
bpy.ops.object.mode_set(mode="OBJECT")

# Poids : distance aux os vus comme des capsules (tronc large en x, membres fins). Chaque pièce détachée du
# maillage est rattachée en entier à un membre (vote de ses sommets), puis mélange limité à ce membre et à son
# os d'attache : une ceinture frôlée par l'avant-bras reste au tronc, une manche reste au bras.
co = np.array([mesh.matrix_world @ v.co for v in mesh.data.vertices])
names = list(J)
H = np.array([J[n][0] for n in names], dtype=float); T = np.array([J[n][1] for n in names], dtype=float)
TRUNK = {"pelvis", "spine", "chest"}
RADIUS = {"pelvis": 0.05, "spine": 0.05, "chest": 0.05, "neck": 0.06, "head": 0.09, "clavicle": 0.06, "upper_arm": 0.07,
          "forearm": 0.065, "hand": 0.05, "thigh": 0.09, "shin": 0.07, "foot": 0.05, "toe": 0.04, "root": 0.0}
D = np.zeros((len(co), len(names)))
for j, n in enumerate(names):
    k = np.array([0.55 if n in TRUNK else 1.0, 1.0, 1.0])
    h, t, c = H[j] * k, T[j] * k, co * k
    seg = t - h; L = np.linalg.norm(seg)
    ur = ((c - h) @ seg) / (L * L); uc = np.clip(ur, 0, 1)
    d = np.linalg.norm(c - (h + uc[:, None] * seg), axis=1)
    r = RADIUS[n.split(".")[0]]
    beyond = np.maximum(0, np.maximum(-ur, ur - 1)) * L
    D[:, j] = np.maximum(d - r * np.clip(1 - beyond / max(r, 1e-6), 0, 1), 0)
D[:, names.index("root")] = 9.0           # la racine ne déforme rien
def group(n):
    if n.startswith(("clavicle", "upper_arm", "forearm", "hand")):
        return "bras" + n[-1]
    if n.startswith(("thigh", "shin", "foot", "toe")):
        return "jambe" + n[-1]
    return "tronc"
G = np.array([group(n) for n in names])
ALLOWED = {"brasL": {"brasL", "chest"}, "brasR": {"brasR", "chest"}, "jambeL": {"jambeL", "pelvis"}, "jambeR": {"jambeR", "pelvis"},
           "tronc": {"tronc", "clavicle.L", "clavicle.R"}}
parent = list(range(len(co)))
def find(i):
    while parent[i] != i:
        parent[i] = parent[parent[i]]; i = parent[i]
    return i
def union(a, b):
    a, b = find(a), find(b)
    if a != b: parent[a] = b
for e in mesh.data.edges:
    union(e.vertices[0], e.vertices[1])
first = {}
for i, key in enumerate(map(tuple, np.round(co, 5))):
    if key in first: union(i, first[key])
    else: first[key] = i
comp = np.array([find(i) for i in range(len(co))])
vote = G[D.argmin(1)]
piece_group = {}
for c in np.unique(comp):
    g, n = np.unique(vote[comp == c], return_counts=True)
    piece_group[c] = g[n.argmax()]
W = np.zeros_like(D)
for i in range(len(co)):
    g = piece_group[comp[i]]
    allowed = np.array([(G[j] in ALLOWED[g]) or (names[j] in ALLOWED[g]) for j in range(len(names))])
    d = np.where(allowed, D[i], 9.0)
    idx = np.argsort(d)[:3]
    w = 1.0 / (d[idx] + 0.015) ** 4
    W[i, idx] = w / w.sum()

# Jupe à lamelles : pièces détachées entre 0,60 et 0,97 m autour des hanches. Elles suivent le bassin en haut
# et, vers le bas, à moitié la cuisse de leur côté (sinon la main voisine ou une seule cuisse les emporte).
skirt = np.zeros(len(co), bool)
for c in np.unique(comp):
    m = comp == c; p = co[m]
    if p[:, 2].min() >= 0.60 and p[:, 2].max() <= 0.97 and abs(p[:, 0].mean()) < 0.31:
        skirt[m] = True
iP, iL, iR = names.index("pelvis"), names.index("thigh.L"), names.index("thigh.R")
for i in np.nonzero(skirt)[0]:
    x, z = co[i, 0], co[i, 2]
    t = min(1.0, max(0.0, (0.93 - z) / 0.28)); t = t * t * (3 - 2 * t)
    s = 0.55 * t; left = min(1.0, max(0.0, (x + 0.05) / 0.10))
    W[i] = 0; W[i, iP] = 1 - s; W[i, iL] = s * left; W[i, iR] = s * (1 - left)
print("JUPE", int(skirt.sum()), "sommets,", len(np.unique(comp[skirt])), "pièces")
for j, n in enumerate(names):
    vg = mesh.vertex_groups.new(name=n)
    for i in np.nonzero(W[:, j] > 0.003)[0]:
        vg.add([int(i)], float(W[i, j]), "REPLACE")
mod = mesh.modifiers.new("Squelette", "ARMATURE"); mod.object = rig
mesh.parent = rig
print("POIDS", {n: int((W[:, j] > 0.003).sum()) for j, n in enumerate(names)})

# Aperçu de contrôle : pose d'essai (pas, bras levé) rendue avant export.
if args:
    bpy.context.view_layer.objects.active = rig
    pb = rig.pose.bones
    for b in pb:
        b.rotation_mode = "XYZ"
    pb["thigh.L"].rotation_euler = (math.radians(-35), 0, 0); pb["shin.L"].rotation_euler = (math.radians(45), 0, 0)
    pb["thigh.R"].rotation_euler = (math.radians(20), 0, 0)
    pb["upper_arm.L"].rotation_euler = (0, 0, math.radians(-70)); pb["forearm.L"].rotation_euler = (math.radians(40), 0, 0)
    pb["upper_arm.R"].rotation_euler = (math.radians(-40), 0, 0); pb["spine"].rotation_euler = (math.radians(10), 0, math.radians(15))
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam")); scene.collection.objects.link(cam); scene.camera = cam
    cam.location = (1.2, -3.4, 1.2); cam.rotation_euler = (Vector((0, 0, 0.9)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN")); sun.data.energy = 4; sun.rotation_euler = (0.8, 0, 0.6); scene.collection.objects.link(sun)
    w = bpy.data.worlds.new("W"); scene.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.6, 0.65, 0.7, 1)
    for engine in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try: scene.render.engine = engine; break
        except TypeError: pass
    scene.render.resolution_x = scene.render.resolution_y = 420
    scene.render.filepath = args[0]; bpy.ops.render.render(write_still=True)
    for b in pb:
        b.rotation_euler = (0, 0, 0)

out_tmp = ROOT / "eredita3D" / "exports" / "habitant.rig.tmp.glb"
for o in scene.objects:
    o.select_set(o in (rig, mesh))
bpy.ops.export_scene.gltf(filepath=str(out_tmp), export_format="GLB", use_selection=True, export_animations=False,
                          export_skins=True, export_extras=True, export_cameras=False, export_lights=False, export_image_format="AUTO")
data, _ = preserve_images(source, out_tmp.read_bytes())
out_tmp.unlink()
SRC.write_bytes(data)
print("RIG", str(SRC), len(data))
