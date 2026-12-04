"""Narrateur d'Eredità (ajout du concepteur, 3 décembre 2026) : un conteur 3D pour le tutoriel, la bibliothèque
LÉGENDES et la réalité mixte. Aucun appel Tripo : il dérive du berger Tripo déjà fourni (squelette et maillage),
dont la cape et l'écharpe vertes sont reteintes en bordeaux pour ne pas le confondre avec les bergers du plateau.

Clips propres au narrateur (bouclés sauf indication) :
  Repos   — mains jointes devant lui, respiration, regard qui balaie la scène ;
  Parler  — la main droite accompagne la parole, la gauche relance, la tête ponctue ;
  Saluer  — salut de la main droite (non bouclé) ;
  Montrer — le bras gauche désigne la table ou le panneau à sa gauche (non bouclé).

Usage : /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 \
        --python eredita3D/scripts/create_narrator.py -- [--preview=dossier]
Source : eredita3D/exports/berger.avant-v2.glb (texture JPEG d'origine). Sortie : assets/models/narrateur.glb,
puis `node scripts/optimize-glb-textures.js assets/models/narrateur.glb` (texture WebP).
"""
import bpy, sys, json, hashlib
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from legend_rig import Rig, Biped, keys, wave, smooth, mix  # noqa: E402
from animate_legends import unreal, idle_params, bake, FPS  # noqa: E402

ROOT = HERE.parents[1]
SOURCE = ROOT / "eredita3D" / "exports" / "berger.avant-v2.glb"
OUTPUT = ROOT / "assets" / "models" / "narrateur.glb"

# Teinte : les verts (cape, écharpe, broderies) deviennent un bordeaux profond ; cuir, laine et peau restent.
GREEN = (46.0, 175.0)          # plage de teintes reprises (degrés, sRGB) : olive jaune à vert
DARK = 0.62                    # au-delà (luminosité sRGB), broderies dorées et laine claire restent intactes
TARGET_HUE = 4.0 / 360.0       # rouge vin (bordeaux sans reflet violet)
SATURATION = 1.15              # le vert d’origine est terne : un peu plus de couleur
VALUE = 1.12


def to_srgb(x):
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(np.maximum(x, 0), 1 / 2.4) - 0.055)


def to_linear(x):
    return np.where(x <= 0.04045, x / 12.92, np.power((np.maximum(x, 0) + 0.055) / 1.055, 2.4))


def recolor(image):
    """Reteinte des verts olive de la cape et de l'écharpe. Blender rend les pixels en linéaire : teinte, saturation
    et luminosité sont mesurées en sRGB. Les broderies dorées et la laine claire, plus lumineuses, sont épargnées."""
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    rgb = to_srgb(px[..., :3])
    mx, mn = rgb.max(-1), rgb.min(-1)
    delta = mx - mn
    s = np.where(mx > 1e-6, delta / np.maximum(mx, 1e-6), 0.0)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    safe = np.maximum(delta, 1e-6)
    hue = np.where(mx == r, ((g - b) / safe) % 6, np.where(mx == g, (b - r) / safe + 2, (r - g) / safe + 4)) * 60.0
    hue = np.where(delta > 1e-6, hue, 0.0)
    lo, hi = GREEN
    window = np.clip((hue - lo) / 5.0, 0, 1) * np.clip((hi - hue) / 12.0, 0, 1)
    weight = window * np.clip((s - 0.08) / 0.08, 0, 1) * np.clip((DARK - mx) / 0.10, 0, 1)
    v2 = np.clip(mx * VALUE, 0, 1)
    s2 = np.clip(s * SATURATION, 0, 1)
    hh = TARGET_HUE * 6.0
    i = int(np.floor(hh)) % 6; f = hh - np.floor(hh)
    p, q, t = v2 * (1 - s2), v2 * (1 - s2 * f), v2 * (1 - s2 * (1 - f))
    new = np.stack([(v2, t, p), (q, v2, p), (p, v2, t), (p, q, v2), (t, p, v2), (v2, p, q)][i], -1)
    out = rgb * (1 - weight[..., None]) + new * weight[..., None]
    px[..., :3] = to_linear(out)
    # Nouvelle image (l'image importée resterait liée à ses données JPEG d'origine).
    result = bpy.data.images.new("narrateur-basecolor", w, h, alpha=True)
    result.colorspace_settings.name = image.colorspace_settings.name
    result.pixels.foreach_set(px.ravel())
    result.file_format = "PNG"
    result.pack()
    return result, float(weight.mean())


def narrator_clips(rig, bp):
    # Positions des mains depuis l'épaule, dans le repère de la poitrine : x vers la gauche du personnage, avant, haut.
    clasp_l, clasp_r = (-0.13, 0.25, -0.40), (0.13, 0.25, -0.40)
    st = {"lean": 0.03, "crouch": -0.012, "sway": 0.014, "head": -0.02, "breath": 0.035, "breaths": 2,
          "look": [(0, 0), (0.25, 0.18), (0.5, 0.18), (0.75, -0.14), (1, 0)]}

    def hands(p, left, right, pole_l=(0.6, -0.4, -0.5), pole_r=(-0.6, -0.4, -0.5)):
        p["hands"] = {"l": {"off": left, "from_rest": False, "pole": pole_l}, "r": {"off": right, "from_rest": False, "pole": pole_r}}
        return p

    def lerp3(a, b, k):
        return tuple(mix(x, y, k) for x, y in zip(a, b))

    def idle(r, t):
        p = idle_params(t, st)
        br = wave(t, 2)
        bp.pose(hands(p, lerp3(clasp_l, clasp_l, 0), (clasp_r[0], clasp_r[1], clasp_r[2] + 0.01 * br)))

    def talk(r, t):
        p = idle_params(t, {**st, "look": [(0, 0), (0.2, 0.14), (0.45, -0.10), (0.7, 0.08), (1, 0)]})
        lift_r = keys(t, [(0, 0.15), (0.10, 1.0), (0.30, 0.8), (0.45, 0.35), (0.58, 0.95), (0.80, 0.7), (0.93, 0.25), (1, 0.15)], loop=True, shape="spline")
        lift_l = keys(t, [(0, 0.0), (0.2, 0.0), (0.35, 0.65), (0.5, 0.5), (0.62, 0.0), (0.78, 0.55), (0.9, 0.1), (1, 0.0)], loop=True, shape="spline")
        sweep = wave(t, 2, 0.1)
        open_r = (-0.02 - 0.11 * sweep, 0.40 + 0.03 * wave(t, 4), -0.10 + 0.06 * wave(t, 4, 0.25))
        open_l = (0.02 + 0.06 * wave(t, 2, 0.6), 0.36 + 0.02 * wave(t, 3), -0.17 + 0.05 * wave(t, 3, 0.3))
        nod = 0.06 * wave(t, 4, 0.05) * (0.4 + 0.6 * lift_r)
        p["head"] = (p["head"][0] + nod, p["head"][1], p["head"][2])
        p["spine"] = (p["spine"][0] + 0.03 * lift_r, p["spine"][1], p["spine"][2] - 0.05 * sweep)
        bp.pose(hands(p, lerp3(clasp_l, open_l, lift_l), lerp3(clasp_r, open_r, lift_r)))

    def greet(r, t):
        p = idle_params(t, st)
        up = smooth(0.0, 0.22, t) * (1 - smooth(0.78, 1.0, t))
        wag = wave(t, 3.5) * smooth(0.18, 0.3, t) * (1 - smooth(0.72, 0.82, t))
        raised = (-0.16 + 0.07 * wag, 0.12, 0.20)
        p["head"] = (p["head"][0] - 0.05 * up, p["head"][1] + 0.05 * up, p["head"][2])
        bp.pose(hands(p, clasp_l, lerp3(clasp_r, raised, up), pole_r=(-0.9, 0.0, -0.4)))

    def point(r, t):
        p = idle_params(t, st)
        k = smooth(0.0, 0.28, t) * (1 - smooth(0.75, 1.0, t))
        beat = 0.025 * wave(t, 2.5) * smooth(0.3, 0.4, t) * (1 - smooth(0.65, 0.75, t))
        target = (0.30, 0.42 + beat, -0.12)
        p["spine"] = (p["spine"][0] + 0.04 * k, p["spine"][1], p["spine"][2] + 0.18 * k)
        p["head"] = (p["head"][0] + 0.06 * k, p["head"][1], p["head"][2] + 0.30 * k)
        bp.pose(hands(p, lerp3(clasp_l, target, k), clasp_r, pole_l=(0.8, -0.3, -0.6)))

    return [("Repos", 4.0, idle, True), ("Parler", 4.0, talk, True), ("Saluer", 2.4, greet, False), ("Montrer", 2.4, point, False)]


def render_previews(obj, folder):
    folder = Path(folder); folder.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items.keys() else "BLENDER_EEVEE"
    scene.render.resolution_x = scene.render.resolution_y = 560
    scene.world = bpy.data.worlds.new("fond"); scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.05, 0.05, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); scene.collection.objects.link(cam); scene.camera = cam
    cam.location = (0.0, -3.6, 1.05); cam.rotation_euler = (1.5708, 0, 0); cam.data.lens = 50
    sun = bpy.data.objects.new("soleil", bpy.data.lights.new("soleil", "SUN")); scene.collection.objects.link(sun)
    sun.rotation_euler = (0.9, 0.2, 0.5); sun.data.energy = 3.5
    for name in ("Repos", "Parler", "Saluer", "Montrer"):
        track = obj.animation_data.nla_tracks[name]
        obj.animation_data.action = track.strips[0].action
        frames = int(track.strips[0].action.frame_range[1])
        for k, frac in enumerate((0.0, 0.35, 0.6)):
            scene.frame_set(int(frames * frac))
            scene.render.filepath = str(folder / f"narrateur-{name.lower()}-{k}.png")
            bpy.ops.render.render(write_still=True)
    obj.animation_data.action = None


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    preview = next((a.split("=", 1)[1] for a in args if a.startswith("--preview=")), None)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    bpy.ops.import_scene.gltf(filepath=str(SOURCE))
    obj = next(o for o in scene.objects if o.type == "ARMATURE")
    obj.name = "Narrateur"
    for mesh in (o for o in scene.objects if o.type == "MESH"):
        mesh.name = "Narrateur_Corps"
    # Texture reteinte (cape et écharpe bordeaux).
    material = next(m for m in bpy.data.materials if m.node_tree and any(n.type == "TEX_IMAGE" for n in m.node_tree.nodes))
    material.name = "Narrateur_Texture"
    node = next(n for n in material.node_tree.nodes if n.type == "TEX_IMAGE")
    # Image modifiée : embarquée en PNG, puis réencodée en WebP par scripts/optimize-glb-textures.js.
    original = node.image
    node.image, share = recolor(original)
    bpy.data.images.remove(original)
    # Clips : on remplace ceux du berger.
    if obj.animation_data:
        obj.animation_data.action = None
        for track in list(obj.animation_data.nla_tracks):
            obj.animation_data.nla_tracks.remove(track)
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action)
    roles = unreal()
    rig = Rig(obj, roles, "hips")
    bp = Biped(rig, roles)
    report = {}
    for name, duration, fn, loop in narrator_clips(rig, bp):
        action, frames = bake(obj, rig, name, duration, fn, loop)
        report[name] = {"duration": duration, "frames": frames, "loop": loop}
    if preview:
        render_previews(obj, preview)
    obj.animation_data.action = bpy.data.actions.get("Repos")
    scene.frame_set(0)
    bpy.ops.export_scene.gltf(filepath=str(OUTPUT), export_format="GLB", export_animations=True, export_animation_mode="ACTIONS",
                              export_frame_range=False, export_force_sampling=True, export_nla_strips=True, export_extras=True,
                              export_cameras=False, export_lights=False, export_image_format="AUTO", use_selection=False)
    data = OUTPUT.read_bytes()
    print("NARRATEUR", json.dumps({"out": str(OUTPUT), "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(),
                                   "recolored": round(share, 4), "clips": report}), flush=True)


if __name__ == "__main__":
    main()
