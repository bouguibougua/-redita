# Étoile du destin — cristal à quatre branches rendu dans Blender (26 novembre 2026).
# Produit une rotation complète du cristal, en niveaux de gris : le jeu teinte chaque image avec la couleur
# de la rareté (mode de fusion « color » du canvas), ce qui garde les reflets blancs et les facettes sombres.
# Le cristal est symétrique : une demi-rotation (0 → 180°) suffit, l’image 180° est identique à l’image 0°.
#
# Lancement (Blender 5.1) :
#   Blender --background --factory-startup --python-exit-code 1 --python eredita3D/scripts/create_star_crystal.py -- [--frames 36] [--size 448] [--essai]
# Sorties : eredita3D/previews/etoile-cristal/image_XXX.png, eredita3D/models/etoile_cristal.blend,
#           eredita3D/logs/etoile-cristal-validation.json. Assemblage WebP : node scripts/export-star-crystal-web.js
import bpy, math, sys, json, argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
parser = argparse.ArgumentParser()
parser.add_argument("--frames", type=int, default=36)
parser.add_argument("--size", type=int, default=448)
parser.add_argument("--samples", type=int, default=96)
parser.add_argument("--facettes", type=int, default=4, help="facettes par demi-branche")
parser.add_argument("--essai", action="store_true", help="quelques angles seulement, pour juger le matériau")
args = parser.parse_args(argv)

# ---- Proportions : identiques au cristal dessiné du jeu (js/star-opening-ui.js) ----
R = 1.0      # branche verticale
W = 0.78     # branche horizontale
K = 0.30     # courbure des côtés (points de contrôle à K × la pointe)
D = 0.42     # bombé du cristal au centre (de chaque côté)
TABLE = 0.2  # petite table plate au centre, qui accroche la lumière
SAMPLES_PER_HALF = args.facettes
MARGIN = 1.08  # l’image couvre 2 × R × MARGIN : le jeu en tient compte pour placer les pointes

scene = bpy.context.scene
for obj in list(bpy.data.objects): bpy.data.objects.remove(obj, do_unlink=True)

def bezier(a, b, t):
    c1 = (a[0] * K, a[1] * K); c2 = (b[0] * K, b[1] * K); u = 1 - t
    return (u ** 3 * a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * b[0],
            u ** 3 * a[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * b[1])

tips = [(0.0, R), (W, 0.0), (0.0, -R), (-W, 0.0)]

CROWN = 0.5  # couronne intermédiaire (taille brillant)

def build_crystal():
    """Taille brillant : contour commun, puis de chaque côté une couronne en zigzag et une table plate.
    Les triangles alternent d’orientation : facettes claires et sombres qui scintillent en tournant."""
    import bmesh
    outline = []
    for i in range(4):
        a, b = tips[i], tips[(i + 1) % 4]
        for j in range(SAMPLES_PER_HALF * 2): outline.append(bezier(a, b, j / (SAMPLES_PER_HALF * 2)))
    count = len(outline)
    verts = [(x, 0.0, z) for x, z in outline]; faces = []
    for side in (-1, 1):  # -1 = face vue par la caméra au repos, 1 = dos
        crown = len(verts)
        verts += [(x * CROWN, side * D * (.6 + (.14 if k % 2 == 0 else -.14)), z * CROWN) for k, (x, z) in enumerate(outline)]
        table = len(verts)
        verts += [(x * TABLE, side * D, z * TABLE) for x, z in outline]
        for k in range(count):
            n = (k + 1) % count
            faces += [(k, n, crown + k), (n, crown + n, crown + k),
                      (crown + k, crown + n, table + k), (crown + n, table + n, table + k)]
        faces.append(tuple(range(table, table + count)))
    mesh = bpy.data.meshes.new("Cristal")
    mesh.from_pydata(verts, [], faces); mesh.validate(); mesh.update()
    bm = bmesh.new(); bm.from_mesh(mesh); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(mesh); bm.free()
    for poly in mesh.polygons: poly.use_smooth = False  # facettes plates : taille de gemme
    obj = bpy.data.objects.new("Cristal", mesh); scene.collection.objects.link(obj)
    return obj

def gem_material():
    """Pierre lumineuse : vernis net, cœur émissif, liseré de lumière sur les bords (Fresnel)."""
    mat = bpy.data.materials.new("Cristal_destin"); mat.use_nodes = True
    nt = mat.node_tree; nodes, links = nt.nodes, nt.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (.18, .19, .21, 1)
    bsdf.inputs["Roughness"].default_value = .1
    bsdf.inputs["Coat Weight"].default_value = 1.0
    bsdf.inputs["Coat Roughness"].default_value = .01
    bsdf.inputs["Specular IOR Level"].default_value = 1.0
    bsdf.inputs["IOR"].default_value = 1.6
    # Cœur : l’émission décroît du centre vers les pointes.
    coords = nodes.new("ShaderNodeTexCoord")
    xz = nodes.new("ShaderNodeVectorMath"); xz.operation = "MULTIPLY"; xz.inputs[1].default_value = (1, 0, 1)
    length = nodes.new("ShaderNodeVectorMath"); length.operation = "LENGTH"
    core = nodes.new("ShaderNodeMapRange"); core.inputs["From Min"].default_value = 0; core.inputs["From Max"].default_value = .48
    core.inputs["To Min"].default_value = .45; core.inputs["To Max"].default_value = 0; core.interpolation_type = "SMOOTHERSTEP"
    rim = nodes.new("ShaderNodeLayerWeight"); rim.inputs["Blend"].default_value = .2
    rim_gain = nodes.new("ShaderNodeMath"); rim_gain.operation = "MULTIPLY"; rim_gain.inputs[1].default_value = .25
    total = nodes.new("ShaderNodeMath"); total.operation = "ADD"
    links.new(coords.outputs["Object"], xz.inputs[0]); links.new(xz.outputs["Vector"], length.inputs[0])
    links.new(length.outputs["Value"], core.inputs["Value"])
    links.new(rim.outputs["Facing"], rim_gain.inputs[0])
    links.new(core.outputs["Result"], total.inputs[0]); links.new(rim_gain.outputs["Value"], total.inputs[1])
    bsdf.inputs["Emission Color"].default_value = (1, 1, 1, 1)
    links.new(total.outputs["Value"], bsdf.inputs["Emission Strength"])
    return mat

def studio():
    world = bpy.data.worlds.new("Ciel_cristal"); scene.world = world; world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    background = nodes.get("Background")
    coords = nodes.new("ShaderNodeTexCoord"); sep = nodes.new("ShaderNodeSeparateXYZ")
    ramp = nodes.new("ShaderNodeMapRange"); ramp.inputs["From Min"].default_value = -1; ramp.inputs["From Max"].default_value = 1
    ramp.inputs["To Min"].default_value = 0; ramp.inputs["To Max"].default_value = .32
    links.new(coords.outputs["Generated"], sep.inputs[0]); links.new(sep.outputs["Z"], ramp.inputs["Value"])
    links.new(ramp.outputs["Result"], background.inputs["Strength"])
    background.inputs["Color"].default_value = (.85, .88, 1, 1)
    def area(name, location, energy, size, size_y=None):
        light = bpy.data.lights.new(name, "AREA"); light.energy = energy
        if size_y: light.shape = "RECTANGLE"; light.size = size; light.size_y = size_y
        else: light.shape = "DISK"; light.size = size
        obj = bpy.data.objects.new(name, light); scene.collection.objects.link(obj); obj.location = location
        direction = -obj.location.normalized(); obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return obj
    area("Clé", (-3.0, -3.6, 3.8), 520, 1.2)
    area("Liseré droit", (4.2, 1.8, 1.2), 900, .35, 4.5)
    area("Liseré gauche", (-4.4, 2.2, -.8), 420, .35, 4.5)
    area("Bandeau haut", (.6, -1.6, 5.2), 380, 4.0, .4)
    area("Contre-jour", (0, 5, 0), 300, 3.0)

def camera():
    data = bpy.data.cameras.new("Camera"); data.type = "ORTHO"; data.ortho_scale = 2 * R * MARGIN
    cam = bpy.data.objects.new("Camera", data); scene.collection.objects.link(cam)
    cam.location = (0, -8, 0); cam.rotation_euler = (math.pi / 2, 0, 0); scene.camera = cam

def render_settings():
    scene.render.engine = "CYCLES"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"; prefs.get_devices()
        for device in prefs.devices: device.use = True
        scene.cycles.device = "GPU"
    except Exception:
        scene.cycles.device = "CPU"
    scene.cycles.samples = args.samples; scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 12; scene.cycles.transmission_bounces = 12; scene.cycles.glossy_bounces = 8
    scene.render.film_transparent = True; scene.cycles.film_transparent_glass = True
    scene.render.resolution_x = scene.render.resolution_y = args.size; scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"; scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Medium High Contrast"

crystal = build_crystal(); crystal.data.materials.append(gem_material())
studio(); camera(); render_settings()

out = ROOT / "previews" / "etoile-cristal"; out.mkdir(parents=True, exist_ok=True)
angles = [0, 12, 35, 60] if args.essai else [index * 180 / args.frames for index in range(args.frames)]
written = []
for index, degrees in enumerate(angles):
    crystal.rotation_euler = (0, 0, math.radians(degrees))
    name = f"essai_{int(degrees):03d}.png" if args.essai else f"image_{index:03d}.png"
    scene.render.filepath = str(out / name)
    assert bpy.ops.render.render(write_still=True) == {"FINISHED"}
    written.append(name)

if not args.essai:
    crystal.rotation_euler = (0, 0, 0)
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "models" / "etoile_cristal.blend"))
    (ROOT / "logs" / "etoile-cristal-validation.json").write_text(json.dumps({
        "frames": args.frames, "size": args.size, "degreesPerFrame": 180 / args.frames, "margin": MARGIN,
        "proportions": {"vertical": R, "horizontal": W, "curve": K, "depth": D, "table": TABLE},
        "triangles": sum(len(p.vertices) - 2 for p in crystal.data.polygons), "images": written}, indent=2) + "\n")
print("Cristal rendu :", len(written), "images dans", out)
