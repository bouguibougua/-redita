# Étoile du destin — cristal à quatre branches rendu dans Blender (26 novembre 2026).
# Produit une rotation complète du cristal, en niveaux de gris : le jeu teinte chaque image avec la couleur
# de la rareté (mode de fusion « color » du canvas), ce qui garde les reflets blancs et les facettes sombres.
# Taille « logo » (par défaut) : l’étoile du E du logo — métal brossé, huit facettes plates séparées par des
# arêtes vives, biseau tout autour, petite étoile au centre. Taille « brillant » : la première version (gemme).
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
parser.add_argument("--taille", choices=["logo", "brillant"], default="logo")
parser.add_argument("--facettes", type=int, default=4, help="taille brillant : facettes par demi-branche")
parser.add_argument("--essai", action="store_true", help="quelques angles seulement, pour juger le matériau")
args = parser.parse_args(argv)

# ---- Proportions : identiques au cristal dessiné du jeu (js/star-opening-ui.js) ----
R = 1.0      # branche verticale
# Branche horizontale : quatre branches identiques pour la taille « logo » (étoile parfaitement symétrique,
# demande du concepteur du 27 novembre 2026) ; plus courte pour l’ancienne taille « brillant ».
W = 0.78 if args.taille == "brillant" else 1.0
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

# ---- Taille « logo » : facettes planes, arêtes vives, biseau, étoile centrale ----
LOGO = dict(girdle=.024, rim_scale=.9, rim_height=.07, apex=.27, inner=.24, inner_bump=.022, samples=16)

def build_logo_star():
    """Chaque demi-branche est une facette plane passant par le sommet, la pointe et le creux : arête vive le long
    de la branche (pointe) et vers chaque angle rentrant (creux), comme l’étoile du logo. Autour, un biseau plus
    raide descend jusqu’à une fine tranche ; au centre, une petite étoile un peu plus haute."""
    c = LOGO; N = c["samples"]; G = c["girdle"]
    apex = G + c["rim_height"] + c["apex"]; rim = G + c["rim_height"]
    verts, faces = [], []
    def face(points, expected):
        """Ajoute un polygone orienté vers « expected » (vecteur de sortie attendu)."""
        a, b, cc = points[0], points[1], points[2]
        u = [b[i] - a[i] for i in range(3)]; v = [cc[i] - a[i] for i in range(3)]
        n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
        if sum(n[i] * expected[i] for i in range(3)) < 0: points = points[::-1]
        start = len(verts); verts.extend(points); faces.append((tuple(range(start, start + len(points))), expected))
    def plane(apex_depth, p1, p2, depth):
        # profondeur(x, z) = apex + α x + β z, passant par p1 et p2 à la profondeur « depth ».
        det = p1[0] * p2[1] - p1[1] * p2[0]; k = depth - apex_depth
        alpha = (k * p2[1] - p1[1] * k) / det; beta = (p1[0] * k - k * p2[0]) / det
        return lambda x, z: apex_depth + alpha * x + beta * z
    smooth = []
    for side in (-1, 1):  # -1 : face vue par la caméra au repos
        y = lambda depth: side * depth
        for i in range(4):
            a, b = tips[i], tips[(i + 1) % 4]
            for half in (0, 1):
                ts = [half * .5 + j / N * .5 for j in range(N + 1)]
                outline = [bezier(a, b, t) for t in ts]
                tip = outline[0] if half == 0 else outline[-1]
                valley = outline[-1] if half == 0 else outline[0]
                s = c["rim_scale"]
                depth = plane(apex, (tip[0] * s, tip[1] * s), (valley[0] * s, valley[1] * s), rim)
                rim_pts = [(x * s, z * s) for x, z in outline]
                inner_pts = [(x * c["inner"], z * c["inner"]) for x, z in outline]
                out = (0, side, 0)
                # Facette principale (plane) entre la petite étoile et le biseau.
                for j in range(N):
                    q0, q1, s0, s1 = rim_pts[j], rim_pts[j + 1], inner_pts[j], inner_pts[j + 1]
                    face([(s0[0], y(depth(*s0)), s0[1]), (s1[0], y(depth(*s1)), s1[1]), (q1[0], y(depth(*q1)), q1[1]), (q0[0], y(depth(*q0)), q0[1])], out)
                # Petite étoile centrale, légèrement surélevée.
                top = (0.0, y(apex + c["inner_bump"]), 0.0)
                for j in range(N):
                    s0, s1 = inner_pts[j], inner_pts[j + 1]
                    face([top, (s0[0], y(depth(*s0)), s0[1]), (s1[0], y(depth(*s1)), s1[1])], out)
                # Biseau : de la facette jusqu’à la tranche.
                for j in range(N):
                    q0, q1, p0, p1 = rim_pts[j], rim_pts[j + 1], outline[j], outline[j + 1]
                    radial = ((p0[0] + p1[0]) / 2, side * .6, (p0[1] + p1[1]) / 2)
                    face([(q0[0], y(depth(*q0)), q0[1]), (q1[0], y(depth(*q1)), q1[1]), (p1[0], y(G), p1[1]), (p0[0], y(G), p0[1])], radial)
                    smooth.append(len(faces) - 1)
    # Tranche fine tout autour.
    ring = []
    for i in range(4):
        a, b = tips[i], tips[(i + 1) % 4]
        ring += [bezier(a, b, j / (N * 2)) for j in range(N * 2)]
    for k in range(len(ring)):
        p0, p1 = ring[k], ring[(k + 1) % len(ring)]
        face([(p0[0], -G, p0[1]), (p1[0], -G, p1[1]), (p1[0], G, p1[1]), (p0[0], G, p0[1])], ((p0[0] + p1[0]) / 2, 0, (p0[1] + p1[1]) / 2))
        smooth.append(len(faces) - 1)
    mesh = bpy.data.meshes.new("Etoile_logo")
    mesh.from_pydata(verts, [], [f for f, _ in faces]); mesh.validate(); mesh.update()
    smooth = set(smooth)
    for index, poly in enumerate(mesh.polygons): poly.use_smooth = index in smooth
    obj = bpy.data.objects.new("Etoile_logo", mesh); scene.collection.objects.link(obj)
    return obj

def metal_material():
    """Métal poli brossé, comme les lettres du logo : stries horizontales, vernis fin, arêtes qui s’allument."""
    mat = bpy.data.materials.new("Metal_destin"); mat.use_nodes = True
    nt = mat.node_tree; nodes, links = nt.nodes, nt.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Anisotropic"].default_value = .45
    bsdf.inputs["Coat Weight"].default_value = .35
    bsdf.inputs["Coat Roughness"].default_value = .04
    coords = nodes.new("ShaderNodeTexCoord")
    # Stries du brossage : bruit étiré le long de l’axe horizontal.
    stretch = nodes.new("ShaderNodeVectorMath"); stretch.operation = "MULTIPLY"; stretch.inputs[1].default_value = (1.5, 1.5, 70)
    noise = nodes.new("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value = 2.0; noise.inputs["Detail"].default_value = 6
    links.new(coords.outputs["Object"], stretch.inputs[0]); links.new(stretch.outputs["Vector"], noise.inputs["Vector"])
    base = nodes.new("ShaderNodeMapRange"); base.inputs["To Min"].default_value = .62; base.inputs["To Max"].default_value = .9
    rough = nodes.new("ShaderNodeMapRange"); rough.inputs["To Min"].default_value = .14; rough.inputs["To Max"].default_value = .3
    links.new(noise.outputs["Fac"], base.inputs["Value"]); links.new(noise.outputs["Fac"], rough.inputs["Value"])
    to_color = nodes.new("ShaderNodeCombineColor")
    for channel in ("Red", "Green", "Blue"): links.new(base.outputs["Result"], to_color.inputs[channel])
    links.new(to_color.outputs["Color"], bsdf.inputs["Base Color"]); links.new(rough.outputs["Result"], bsdf.inputs["Roughness"])
    # Arêtes vives : fine ligne lumineuse le long des branches (x = 0, z = 0) et vers les creux.
    sep = nodes.new("ShaderNodeSeparateXYZ"); links.new(coords.outputs["Object"], sep.inputs[0])
    def math(operation, a, b=None, value=None):
        node = nodes.new("ShaderNodeMath"); node.operation = operation
        links.new(a, node.inputs[0])
        if b is not None: links.new(b, node.inputs[1])
        elif value is not None: node.inputs[1].default_value = value
        return node.outputs[0]
    # Creux : milieu de la courbe entre deux pointes, 0,2375 × (pointe A + pointe B) avec K = 0,3.
    vx, vz = .2375 * W, .2375; norm = (vx * vx + vz * vz) ** .5; vx, vz = vx / norm, vz / norm
    ax, az = math("ABSOLUTE", sep.outputs["X"]), math("ABSOLUTE", sep.outputs["Z"])
    ridge = math("MINIMUM", ax, az)
    # Distance aux diagonales des creux : |x·vz − z·vx| en valeurs absolues (symétrie des quatre quadrants).
    valley = math("ABSOLUTE", math("SUBTRACT", math("MULTIPLY", ax, value=vz), math("MULTIPLY", az, value=vx)))
    line = math("MINIMUM", ridge, math("MULTIPLY", valley, value=1.4))
    glow = nodes.new("ShaderNodeMapRange"); glow.inputs["From Min"].default_value = 0; glow.inputs["From Max"].default_value = .02
    glow.inputs["To Min"].default_value = 1.4; glow.inputs["To Max"].default_value = 0
    links.new(line, glow.inputs["Value"])
    # Seulement sur les faces avant et arrière (pas sur la tranche) : |normale.y| proche de 1.
    geometry = nodes.new("ShaderNodeNewGeometry"); nsep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(geometry.outputs["Normal"], nsep.inputs[0])
    facing = math("GREATER_THAN", math("ABSOLUTE", nsep.outputs["Y"]), value=.55)
    strength = math("MULTIPLY", glow.outputs["Result"], facing)
    bsdf.inputs["Emission Color"].default_value = (1, 1, 1, 1)
    links.new(strength, bsdf.inputs["Emission Strength"])
    return mat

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
    def area(name, location, energy, size, size_y=None):
        light = bpy.data.lights.new(name, "AREA"); light.energy = energy
        if size_y: light.shape = "RECTANGLE"; light.size = size; light.size_y = size_y
        else: light.shape = "DISK"; light.size = size
        obj = bpy.data.objects.new(name, light); scene.collection.objects.link(obj); obj.location = location
        direction = -obj.location.normalized(); obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return obj
    if args.taille == "logo":
        # Éclairage symétrique (demande du 27 novembre 2026) : quatre lumières identiques à 90° les unes des autres,
        # décalées de 30° autour de l’axe de la caméra. Chaque branche reçoit la même lumière : une facette claire,
        # une facette plus sombre, comme un moulinet régulier. Ciel uniforme (pas de haut plus clair que le bas).
        background.inputs["Color"].default_value = (.9, .9, .95, 1); background.inputs["Strength"].default_value = .16
        for k in range(4):
            angle = math.radians(30 + 90 * k)
            area(f"Moulinet {k + 1}", (math.cos(angle) * 4.6, .9, math.sin(angle) * 4.6), 460, .6, 4.6)
        area("Face douce", (0, -7, 0), 150, 6.0)
        return
    coords = nodes.new("ShaderNodeTexCoord"); sep = nodes.new("ShaderNodeSeparateXYZ")
    ramp = nodes.new("ShaderNodeMapRange"); ramp.inputs["From Min"].default_value = -1; ramp.inputs["From Max"].default_value = 1
    ramp.inputs["To Min"].default_value = 0; ramp.inputs["To Max"].default_value = .32
    links.new(coords.outputs["Generated"], sep.inputs[0]); links.new(sep.outputs["Z"], ramp.inputs["Value"])
    links.new(ramp.outputs["Result"], background.inputs["Strength"])
    background.inputs["Color"].default_value = (.85, .88, 1, 1)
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

if args.taille == "logo": crystal = build_logo_star(); crystal.data.materials.append(metal_material())
else: crystal = build_crystal(); crystal.data.materials.append(gem_material())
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
        "taille": args.taille, "proportions": {"vertical": R, "horizontal": W, "curve": K, **(LOGO if args.taille == "logo" else {"depth": D, "table": TABLE})},
        "triangles": sum(len(p.vertices) - 2 for p in crystal.data.polygons), "images": written}, indent=2) + "\n")
print("Cristal rendu :", len(written), "images dans", out)
