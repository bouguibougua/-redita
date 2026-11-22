"""Animations des légendes, version 2 : mouvements complets (poids, appuis, anticipation, suite du geste).

Lit le GLB actuel de chaque légende, remplace ses clips (mêmes noms, boucles exactes) et réécrit le GLB
en conservant les textures d'origine octet pour octet. Aucun appel Tripo, aucune statistique de jeu.
Usage : Blender --background --factory-startup --python animate_legends.py -- [orcu roccapina ...] [--no-write]
"""
import bpy, sys, math, json, hashlib, shutil
from pathlib import Path
from mathutils import Vector, Quaternion

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from legend_rig import Rig, Biped, F, L, U, vec, keys, ease, smooth, clamp, mix, wave, rot  # noqa: E402
from polish_legend_motion import preserve_images  # noqa: E402

ROOT = HERE.parents[1]
FPS = 30
TAU = 2 * math.pi


def mixamo(prefix="mixamorig:"):
    names = {"hips": "Hips", "spine": "Spine", "spine1": "Spine1", "spine2": "Spine2", "neck": "Neck", "head": "Head"}
    for s, side in (("l", "Left"), ("r", "Right")):
        names.update({f"{s}_shoulder": f"{side}Shoulder", f"{s}_arm": f"{side}Arm", f"{s}_forearm": f"{side}ForeArm",
                      f"{s}_hand": f"{side}Hand", f"{s}_thigh": f"{side}UpLeg", f"{s}_shin": f"{side}Leg",
                      f"{s}_foot": f"{side}Foot", f"{s}_toe": f"{side}ToeBase"})
    return {k: prefix + v for k, v in names.items()}


# ---------------------------------------------------------------------------- briques de mouvement
def blend(a, b, w):
    """Mélange de deux jeux de paramètres (nombres, tuples et dictionnaires imbriqués)."""
    if isinstance(a, dict):
        return {k: blend(a.get(k, b.get(k)), b.get(k, a.get(k)), w) for k in set(a) | set(b)}
    if isinstance(a, (tuple, list)):
        return tuple(blend(x, y, w) for x, y in zip(a, b))
    if callable(a) or callable(b):
        return b if w > 0.5 else a
    return a + (b - a) * w


def idle_params(t, st):
    """Repos vivant : respiration, transfert du poids, regard ; pieds plantés."""
    br = wave(t, st.get("breaths", 1))              # respiration
    sway = wave(t, 1, 0.15)                         # transfert du poids
    look = keys(t, st.get("look", [(0, 0), (0.3, 0.22), (0.55, 0.22), (0.78, -0.12), (1, 0)]), loop=True)
    lean = st.get("lean", 0.08)
    arm = st.get("arm", 0.0)
    return {
        "hip": (st.get("sway", 0.012) * sway, st.get("hip_f", 0.0), st.get("crouch", -0.02) - 0.006 * br),
        "pelvis": (0.0, -0.035 * sway, 0.04 * wave(t, 1, 0.4)),
        "spine": (lean + st.get("breath", 0.04) * br, 0.03 * sway, -0.04 * wave(t, 1, 0.4) + 0.25 * look * 0.3),
        "neck": (st.get("neck", 0.0) - 0.01 * br, 0.0, look * 0.45),
        "head": (st.get("head", -0.05) - 0.015 * br, 0.03 * sway, look * 0.35),
        "clav": {"l": (0.0, -0.05 * br * st.get("shrug", 1.0), 0.0), "r": (0.0, 0.05 * br * st.get("shrug", 1.0), 0.0)},
        "feet": {"l": {"off": st.get("foot_l", (0, 0, 0)), "pole": st.get("knee_l", (0.15, 1, 0))},
                 "r": {"off": st.get("foot_r", (0, 0, 0)), "pole": st.get("knee_r", (-0.15, 1, 0))}},
        "hands": {sd: hand_spec(st, sd, (0.0, 0.025 * br + arm, 0.015 * br)) for sd in ("l", "r")},
    }


def hand_spec(st, side, delta):
    """Main au repos : pose du modèle (bras en A) ou position explicite `hang_l/hang_r` depuis l'épaule (bras en T)."""
    extra = st.get(f"hand_{side}", (0, 0, 0))
    hang = st.get(f"hang_{side}")
    off = tuple(a + b + (c if hang else 0) for a, b, c in zip(delta, extra, hang or (0, 0, 0)))
    spec = {"off": off, "from_rest": hang is None}
    if st.get(f"pole_{side}"):
        spec["pole"] = st[f"pole_{side}"]
    if st.get(f"grip_{side}") is not None:
        spec["relax"] = st[f"grip_{side}"]
    return spec


def gait_foot(phase, st):
    """Trajectoire d'un pied pendant un cycle de marche (phase 0 = attaque du talon)."""
    beta, half = st.get("stance", 0.62), st["stride"] / 2
    lift, strike, toe_off = st.get("lift", 0.10), st.get("strike", 0.22), st.get("toe_off", -0.42)
    phase %= 1.0
    if phase < beta:                                  # appui : le pied recule à vitesse constante
        s = phase / beta
        f = half - st["stride"] * s * 0.98
        pitch = strike * (1 - smooth(0.0, 0.14, s)) + toe_off * smooth(0.72, 1.0, s)
        lift_now = 0.0
    else:                                             # oscillation : le pied repart vers l'avant
        s = (phase - beta) / (1 - beta)
        f = -half * 0.98 + st["stride"] * 0.98 * ease(s)
        pitch = mix(toe_off, strike, smooth(0.15, 0.95, s))
        lift_now = lift * math.sin(math.pi * clamp(s * 1.05)) ** 1.2
    return f, pitch, lift_now


def walk_params(t, st):
    """Marche : appuis, balancier du bassin, contre-rotation du buste, bras opposés aux jambes."""
    ph = t % 1.0
    fl, pl, ll = gait_foot(ph, st)
    fr, pr, lr = gait_foot(ph + 0.5, st)
    bob = math.cos(4 * math.pi * (ph - 0.30))         # haut à mi-appui, bas après l'attaque du talon
    side = math.cos(TAU * (ph - 0.30))                # poids sur le pied d'appui
    twist = math.cos(TAU * ph)                        # bassin : hanche avant du côté du pied avant
    arm_l = math.cos(TAU * (ph - 0.5))                # bras gauche en avant quand le pied droit l'est
    arm_r = -arm_l
    narrow = st.get("narrow", 0.0)
    sw, el = st.get("arm_swing", 0.22), st.get("elbow", 0.08)
    return {
        "hip": (st.get("sway", 0.03) * side, st.get("hip_f", 0.03), st.get("crouch", -0.04) + st.get("bob", 0.025) * bob),
        "pelvis": (st.get("pelvis_pitch", 0.0), st.get("roll", 0.05) * side, -st.get("yaw", 0.10) * twist),
        "spine": (st.get("lean", 0.10) + 0.02 * bob, -st.get("roll", 0.05) * side * 0.8, st.get("yaw", 0.10) * twist * 1.3),
        "neck": (st.get("neck", 0.0), 0.0, -0.4 * st.get("yaw", 0.10) * twist),
        "head": (st.get("head", -0.06) - 0.03 * bob, 0.3 * st.get("roll", 0.05) * side, -0.3 * st.get("yaw", 0.10) * twist),
        "clav": {"l": (0.0, -0.04 * arm_l * st.get("shoulder", 1.0), 0.05 * arm_l * st.get("shoulder", 1.0)),
                 "r": (0.0, 0.04 * arm_r * st.get("shoulder", 1.0), -0.05 * arm_r * st.get("shoulder", 1.0))},
        "feet": {"l": {"off": (-narrow, fl, 0), "pitch": pl, "lift": ll, "pole": st.get("knee_l", (0.1, 1, 0))},
                 "r": {"off": (narrow, fr, 0), "pitch": pr, "lift": lr, "pole": st.get("knee_r", (-0.1, 1, 0))}},
        "hands": {"l": hand_spec(st, "l", (st.get("arm_out", 0.0), st.get("swing_l", 1.0) * (sw * arm_l + el * (1 + arm_l)), 0.04 * (1 + arm_l) * el / 0.08)),
                  "r": hand_spec(st, "r", (-st.get("arm_out", 0.0), st.get("swing_r", 1.0) * (sw * arm_r + el * (1 + arm_r)), 0.04 * (1 + arm_r) * el / 0.08))},
    }


def death_params(t, base, st, rig):
    """Mort : impact, jambes qui cèdent, chute (face contre terre si dir = 1, sur le dos si dir = -1), rebond."""
    d = st.get("dir", 1)
    recoil = keys(t, [(0, 0), (0.10, 1), (0.22, 0.4), (0.32, 0)])
    buckle = smooth(0.12, 0.45, t)
    fall = ease(smooth(0.38, 0.80, t))
    bounce = keys(t, [(0, 0), (0.80, 0), (0.86, 1), (0.93, 0.15), (1, 0)])
    hips0 = rig.H0[rig.n("hips")].z
    lie = st["lie_z"] - hips0
    p = blend(base, base, 0)
    if "spine_parts" in p:   # colonne décrite os par os (Lupu) : ramenée à une valeur globale
        parts = p.pop("spine_parts")
        p["spine"] = tuple(sum(part[i] for part in parts) for i in range(3))
        base = dict(base, spine=p["spine"])
    hz = base["hip"][2] - st.get("kneel", 0.35) * buckle * (1 - fall) + lie * fall + 0.025 * bounce
    hf = -0.07 * recoil + d * st.get("slide", 0.30) * fall
    p["hip"] = (0.03 * recoil * st.get("side", 1), hf, hz)
    if d > 0:
        p["pelvis"] = (0.25 * buckle + st.get("tilt", 1.25) * fall, 0.05 * recoil, 0.08 * buckle + st.get("twist", 0.0) * fall)
        p["spine"] = (base["spine"][0] - 0.45 * recoil + 0.50 * buckle * (1 - fall) + 0.1 * fall, 0.05 * buckle, 0.10 * buckle)
        p["head"] = (-0.35 * recoil + 0.30 * buckle - 0.50 * fall, 0.0, 0.7 * fall * st.get("side", 1))
        # Bras : projetés par l'impact, puis posés à plat au sol de part et d'autre de la tête.
        p["hands"] = {"l": {"off": (0.10 + 0.25 * fall, 0.25 * recoil + 0.30 * buckle * (1 - fall) + 0.05 * fall, -0.30 + 0.30 * recoil + 0.50 * fall), "from_rest": False},
                      "r": {"off": (-0.10 - 0.30 * fall, 0.25 * recoil + 0.30 * buckle * (1 - fall) + 0.04 * fall, -0.30 + 0.30 * recoil + 0.42 * fall), "from_rest": False}}
        legs = (-0.05 * buckle - st.get("legs", 0.25) * fall, -0.9 * buckle, (0, 1, -0.6 * fall))
    else:
        p["pelvis"] = (-0.15 * buckle - st.get("tilt", 1.25) * fall, 0.06 * recoil, 0.08 * buckle)
        p["spine"] = (base["spine"][0] - 0.35 * recoil - 0.15 * buckle - 0.1 * fall, 0.05 * buckle, -0.10 * buckle)
        p["head"] = (-0.30 * recoil + 0.25 * buckle + 0.35 * fall, 0.0, -0.6 * fall * st.get("side", 1))
        p["hands"] = {"l": {"off": (0.20 + 0.35 * fall, -0.10 * recoil + 0.15 * fall, -0.30 + 0.45 * recoil + 0.35 * fall), "from_rest": False},
                      "r": {"off": (-0.20 - 0.35 * fall, -0.10 * recoil + 0.10 * fall, -0.30 + 0.45 * recoil + 0.30 * fall), "from_rest": False}}
        legs = (0.10 * buckle + st.get("legs", 0.35) * fall, 0.4 * fall, (0, 1, 0.8 * fall))
    p["neck"] = (0.0, 0.0, 0.25 * fall * st.get("side", 1))
    p["feet"] = {sd: {"off": (0, legs[0] * (1.0 if sd == "l" else 1.1), 0.0), "pitch": legs[1], "pole": (0.2 if sd == "l" else -0.2, legs[2][1], legs[2][2])}
                 for sd in ("l", "r")}
    return p


def walk_scale(st, period, speed):
    """Facteur de vitesse (walkTimeScale) pour que les pieds ne glissent pas à la vitesse du jeu."""
    clip_speed = st["stride"] * 0.98 / (st.get("stance", 0.62) * period)
    return speed / clip_speed


def lowest_point(obj):
    """Point le plus bas des maillages déformés par le squelette (pose courante)."""
    import numpy as np
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    low = 1e9
    for m in bpy.context.scene.objects:
        if m.type != "MESH" or not (any(x.type == "ARMATURE" for x in m.modifiers) or m.parent_type == "BONE"):
            continue
        ev = m.evaluated_get(dg); me = ev.to_mesh()
        co = np.empty(len(me.vertices) * 3, dtype=np.float32); me.vertices.foreach_get("co", co)
        W = np.array(ev.matrix_world)
        low = min(low, float((co.reshape(-1, 3) @ W[2, :3] + W[2, 3]).min()))
        ev.to_mesh_clear()
    return low


def sample_original(obj, action, bones, samples=60):
    """Transformations locales de quelques os dans un clip d'origine, en temps normalisé."""
    obj.animation_data.action = action
    if hasattr(obj.animation_data, "action_slot") and obj.animation_data.action_slot is None and len(action.slots):
        obj.animation_data.action_slot = action.slots[0]
    start, end = action.frame_range
    out = []
    for k in range(samples + 1):
        f = start + (end - start) * k / samples
        bpy.context.scene.frame_set(int(f), subframe=f - int(f))
        out.append({b: (obj.pose.bones[b].location.copy(), obj.pose.bones[b].rotation_quaternion.copy(), obj.pose.bones[b].scale.copy())
                    for b in bones if b in obj.pose.bones})
    obj.animation_data.action = None
    return out


def carried_at(samples, t):
    x = clamp(t) * (len(samples) - 1); i = min(int(x), len(samples) - 2); u = x - i
    a, b = samples[i], samples[i + 1]
    return {n: (a[n][0].lerp(b[n][0], u), a[n][1].slerp(b[n][1], u), a[n][2].lerp(b[n][2], u)) for n in a}


def bake(obj, rig, name, duration, fn, loop, ground=False, carry=None):
    obj.animation_data_create()
    frames = max(2, round(duration * FPS))
    lifts = [0.0] * (frames + 1)
    if ground:
        # Premier passage : remonter le corps là où il traverserait le sol (corps couché), puis lisser.
        raw = []
        for f in range(frames + 1):
            rig.reset(); rig.lift = 0.0; fn(rig, f / frames); rig.apply()
            raw.append(max(0.0, -lowest_point(obj) - 0.004))
        held = [max(raw[max(0, i - 2):i + 3]) for i in range(len(raw))]
        lifts = [sum(held[max(0, i - 2):i + 3]) / len(held[max(0, i - 2):i + 3]) for i in range(len(held))]
        lifts = [max(a, b) for a, b in zip(lifts, raw)]
    action = bpy.data.actions.new(name)
    obj.animation_data.action = action
    previous = {}
    for f in range(frames + 1):
        t = (f / frames) if not (loop and f == frames) else 0.0
        rig.reset()
        rig.lift = lifts[f]
        fn(rig, t)
        rig.apply()
        if carry:
            for bone, (loc, q, sc) in carried_at(carry, t).items():
                pb = obj.pose.bones[bone]
                pb.location, pb.rotation_quaternion, pb.scale = loc, q, sc
                pb.keyframe_insert("scale", frame=f, group=bone)
        for pb in obj.pose.bones:
            q = pb.rotation_quaternion.copy()
            if pb.name in previous and previous[pb.name].dot(q) < 0:
                q.negate(); pb.rotation_quaternion = q
            previous[pb.name] = q
            pb.keyframe_insert("rotation_quaternion", frame=f, group=pb.name)
            pb.keyframe_insert("location", frame=f, group=pb.name)
    rig.lift = 0.0
    for layer in action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for curve in bag.fcurves:
                    for key in curve.keyframe_points:
                        key.interpolation = "LINEAR"
    obj.animation_data.action = None
    track = obj.animation_data.nla_tracks.new(); track.name = name
    track.strips.new(name, 0, action); track.mute = True
    return action, frames


# ---------------------------------------------------------------------------- légendes
def orcu_clips(rig, bp):
    st_idle = {"lean": 0.13, "crouch": -0.035, "sway": 0.03, "head": -0.10, "neck": -0.04, "breaths": 1, "breath": 0.06, "shrug": 1.6,
               "knee_l": (0.35, 1, 0), "knee_r": (-0.35, 1, 0), "hand_l": (0.0, 0.03, 0.0), "hand_r": (0.0, 0.03, 0.0)}

    def idle(r, t):
        bp.pose(idle_params(t, st_idle))

    st_walk = {"stride": 0.40, "stance": 0.66, "lift": 0.13, "bob": 0.045, "sway": 0.075, "roll": 0.09, "yaw": 0.16,
               "lean": 0.20, "crouch": -0.08, "hip_f": 0.04, "narrow": 0.07, "arm_swing": 0.16, "elbow": 0.09,
               "arm_out": 0.06, "head": -0.14, "neck": -0.05, "shoulder": 1.8, "knee_l": (0.35, 1, 0), "knee_r": (-0.35, 1, 0)}

    def walk(r, t):
        bp.pose(walk_params(t, st_walk))

    base = idle_params(0.0, st_idle)

    def rest_xfz(side, extra=(0, 0, 0)):
        o = bp.arm_off0[side]
        return (o.dot(L) + extra[0], o.dot(F) + extra[1], o.dot(U) + extra[2])

    def punch(side):
        s = 1 if side == "r" else -1          # +1 : coup du bras droit
        other = "l" if side == "r" else "r"

        def fn(r, t):
            w_in, w_out = smooth(0.0, 0.12, t), 1 - smooth(0.72, 1.0, t)
            k = w_in * w_out
            wind = keys(t, [(0, 0), (0.30, 1), (0.40, 0.6), (0.48, 0), (1, 0)])
            hit = keys(t, [(0, 0), (0.33, 0), (0.46, 1), (0.62, 0.85), (0.80, 0.2), (1, 0)])
            dip = keys(t, [(0, 0), (0.28, 1), (0.46, 0.4), (0.7, 0.2), (1, 0)])
            p = blend(base, base, 0)
            p["hip"] = (base["hip"][0] + s * 0.03 * hit, base["hip"][1] - 0.05 * wind + 0.13 * hit, base["hip"][2] - 0.05 * dip)
            p["pelvis"] = (0.0, 0.0, s * (-0.28 * wind + 0.32 * hit))
            p["spine"] = (base["spine"][0] + 0.06 * wind + 0.16 * hit, s * (0.10 * wind - 0.08 * hit), s * (-0.55 * wind + 0.62 * hit))
            p["head"] = (base["head"][0] - 0.05 * hit, 0.0, s * (0.35 * wind - 0.40 * hit))
            p["neck"] = (base["neck"][0], 0.0, s * (0.15 * wind - 0.2 * hit))
            p["clav"] = {side: (0.0, s * 0.10 * wind, -s * 0.12 * wind + s * 0.18 * hit), other: (0, 0, 0)}
            # Poing armé près de l'oreille, crochet vers l'avant et l'intérieur, puis retour (repère de l'épaule).
            rest = rest_xfz(side, (0.0, 0.03, 0.0))
            times = (0.0, 0.28, 0.38, 0.46, 0.62, 1.0)
            path = [rest, (s * -0.06, -0.14, 0.14), (s * 0.04, 0.22, 0.12), (s * 0.30, 0.64, -0.02), (s * 0.40, 0.48, -0.20), rest]
            off = tuple(keys(t, list(zip(times, [pt[i] for pt in path]))) for i in range(3))
            other_rest = rest_xfz(other, (0.0, 0.03, 0.0))
            guard = tuple(mix(a, b, k) for a, b in zip(other_rest, (-s * 0.16, 0.30, -0.08)))
            p["hands"] = {side: {"off": off, "from_rest": False, "pole": (s * -0.8, -0.35, 0.6 * wind - 0.3)},
                          other: {"off": guard, "from_rest": False, "pole": (-s * 0.4, -1, -0.3)}}
            p["feet"] = base["feet"]
            bp.pose(p)
        return fn

    def death(r, t):
        bp.pose(death_params(t, base, {"dir": 1, "lie_z": 0.30, "kneel": 0.38, "slide": 0.30, "tilt": 1.22, "legs": 0.55}, r))

    print("VITESSE orcu walkTimeScale", round(walk_scale(st_walk, 2.0, 0.179), 3))
    return [("Repos", 3.2, idle, True), ("Marche", 2.0, walk, True),
            ("Frappe_Droite", 1.0, punch("r"), False), ("Frappe_Gauche", 1.0, punch("l"), False), ("Mort", 1.75, death, False)]


def roccapina_clips(rig, bp):
    st_idle = {"lean": 0.02, "crouch": -0.02, "sway": 0.022, "head": 0.0, "breath": 0.045, "shrug": 1.2,
               "hang_l": (0.10, 0.06, -0.50), "hang_r": (-0.10, 0.14, -0.44), "pole_r": (-0.6, -1, -0.2),
               "knee_l": (0.1, 1, 0), "knee_r": (-0.1, 1, 0)}
    st_walk = {"stride": 0.62, "stance": 0.62, "lift": 0.10, "bob": 0.026, "sway": 0.03, "roll": 0.05, "yaw": 0.10,
               "lean": 0.05, "crouch": -0.03, "hip_f": 0.02, "narrow": 0.03, "arm_swing": 0.22, "elbow": 0.08,
               "swing_r": 0.45, "head": -0.02, "hang_l": (0.10, 0.06, -0.50), "hang_r": (-0.10, 0.14, -0.44),
               "pole_r": (-0.6, -1, -0.2)}
    base = idle_params(0.0, st_idle)
    print("VITESSE roccapina walkTimeScale", round(walk_scale(st_walk, 1.05, 1.19), 3))

    def slash(backhand):
        sd = -1 if backhand else 1             # sens du balayage : +1 de la droite vers la gauche

        def fn(r, t):
            wind = keys(t, [(0, 0), (0.30, 1), (0.40, 0.5), (0.48, 0), (1, 0)])
            hit = keys(t, [(0, 0), (0.34, 0), (0.48, 1), (0.64, 0.8), (0.82, 0.2), (1, 0)])
            step = keys(t, [(0, 0), (0.28, 0), (0.44, 1), (0.80, 1), (1.0, 0)])
            lift = 0.07 * (math.sin(math.pi * smooth(0.28, 0.44, t)) + math.sin(math.pi * smooth(0.80, 1.0, t)))
            p = blend(base, base, 0)
            p["hip"] = (base["hip"][0], -0.05 * wind + 0.16 * step * (1 - 0.3 * (1 - hit)), base["hip"][2] - 0.06 * step - 0.03 * wind)
            p["pelvis"] = (0.0, 0.0, sd * (-0.35 * wind + 0.35 * hit))
            p["spine"] = (base["spine"][0] - 0.10 * wind + 0.22 * hit, sd * (0.08 * wind - 0.10 * hit), sd * (-0.55 * wind + 0.60 * hit))
            p["head"] = (0.04 * hit, 0.0, sd * (0.40 * wind - 0.45 * hit))
            rest = st_idle["hang_r"]
            if backhand:
                path = [rest, (0.40, 0.08, 0.12), (0.28, 0.40, 0.10), (-0.12, 0.58, 0.02), (-0.42, 0.28, -0.08), rest]
            else:
                path = [rest, (-0.12, -0.08, 0.32), (0.02, 0.30, 0.22), (0.30, 0.52, -0.22), (0.44, 0.28, -0.46), rest]
            times = (0.0, 0.30, 0.40, 0.48, 0.64, 1.0)
            off = tuple(keys(t, list(zip(times, [pt[i] for pt in path]))) for i in range(3))
            k = smooth(0, 0.15, t) * (1 - smooth(0.75, 1, t))
            free = tuple(mix(a, b, k) for a, b in zip(st_idle["hang_l"], (0.28, 0.18 - 0.30 * hit, -0.30 + 0.10 * wind)))
            grip = keys(t, [(0, 0), (0.30, -0.9 if not backhand else 0.6), (0.48, 0.4 if not backhand else -0.3), (0.7, 0.2), (1, 0)])
            p["hands"] = {"r": {"off": off, "from_rest": False, "pole": (-0.7, -0.5, 0.5 * wind - 0.4), "relax": grip},
                          "l": {"off": free, "from_rest": False, "pole": (0.6, -1, -0.3)}}
            front = "r" if backhand else "l"
            feet = {sd2: dict(base["feet"][sd2]) for sd2 in ("l", "r")}
            feet[front]["off"] = (0.0, 0.24 * step, 0.0)
            feet[front]["lift"] = lift
            p["feet"] = feet
            bp.pose(p)
        return fn

    sword = bpy.data.objects.get("Epee_Lion_Fournie")
    blade = None
    if sword:
        bpy.context.view_layer.update()
        hand0 = rig.H0[rig.n("r_hand")]
        pts = [sword.matrix_world @ v.co for v in sword.data.vertices]
        tip = max(pts, key=lambda q: (q - hand0).length)
        blade = (tip - hand0).normalized()

    def death(r, t):
        p = death_params(t, base, {"dir": 1, "lie_z": 0.24, "kneel": 0.42, "slide": 0.28, "tilt": 1.28, "legs": 0.55, "side": -1, "twist": -0.3}, r)
        if blade is not None:
            def flatten(rr):
                w = smooth(0.30, 0.75, t)
                if w <= 0:
                    return
                current = rr.total("r_hand")
                target = blade.rotation_difference(vec(-0.6, 0.8, -0.05).normalized())
                rr.set_world("r_hand", current.slerp(target, w))
            p["extra"] = flatten
        bp.pose(p)

    return [("Repos", 3.0, lambda r, t: bp.pose(idle_params(t, st_idle)), True),
            ("Marche", 1.05, lambda r, t: bp.pose(walk_params(t, st_walk)), True),
            ("Frappe_Droite", 1.0, slash(False), False), ("Frappe_Revers", 1.0, slash(True), False), ("Mort", 1.75, death, False)]


def mazzeru_clips(rig, bp):
    st_idle = {"lean": 0.03, "crouch": -0.02, "sway": 0.02, "head": -0.04, "breath": 0.04,
               "hang_l": (0.07, 0.10, -0.45), "hang_r": (-0.07, 0.04, -0.47), "knee_l": (0.1, 1, 0), "knee_r": (-0.1, 1, 0)}
    st_walk = {"stride": 0.64, "stance": 0.62, "lift": 0.10, "bob": 0.022, "sway": 0.028, "roll": 0.045, "yaw": 0.09,
               "lean": 0.07, "crouch": -0.03, "hip_f": 0.02, "narrow": 0.02, "arm_swing": 0.20, "elbow": 0.07,
               "swing_l": 0.55, "head": -0.05, "hang_l": (0.07, 0.10, -0.45), "hang_r": (-0.07, 0.04, -0.47)}
    base = idle_params(0.0, st_idle)
    print("VITESSE mazzeru walkTimeScale", round(walk_scale(st_walk, 1.1, 1.19), 3))
    release = 0.60  # badOmen.releaseDelay / attackDuration : la flèche part à 60 % du clip

    def shoot(r, t):
        stance = smooth(0.0, 0.16, t) * (1 - smooth(0.78, 1.0, t))
        draw = smooth(0.22, 0.51, t) * (1 - smooth(release, release + 0.05, t))
        recoil = keys(t, [(0, 0), (release, 0), (release + 0.04, 1), (0.74, 0.3), (1, 0)])
        p = blend(base, base, 0)
        # Posture d'archer : buste de profil (épaule gauche vers la cible), regard sur la cible.
        p["pelvis"] = (0.0, 0.0, -0.35 * stance)
        p["spine"] = (base["spine"][0] - 0.05 * stance - 0.04 * draw, 0.04 * stance, -0.70 * stance - 0.08 * draw)
        p["head"] = (-0.04, 0.0, 0.95 * stance)
        p["neck"] = (0.0, 0.0, 0.10 * stance)
        p["hip"] = (base["hip"][0], 0.0, base["hip"][2] - 0.03 * stance)
        p["clav"] = {"l": (0, 0, 0), "r": (0.0, 0.05 * draw, -0.10 * draw)}
        bow_rest = st_idle["hang_l"]
        raise_ = keys(t, [(0, 0), (0.18, 1), (0.80, 1), (1, 0)])
        bow = tuple(mix(a, b, raise_) for a, b in zip(bow_rest, (-0.14, 0.50, 0.03)))
        bow = (bow[0], bow[1] + 0.03 * recoil, bow[2] - 0.04 * recoil)
        p["hands"] = {"l": {"off": bow, "frame": "body", "from_rest": False, "pole": (1.0, -0.3, -0.8)}}

        def draw_hand(r):
            bow_hand = r.pos("l_hand")
            nock = bow_hand + vec(-0.02, -0.07, 0.0)
            head = r.pos("head")
            anchor = head + vec(-0.07, 0.03, -0.10)
            quiver = r.pos("r_arm") + vec(0.02, -0.12, 0.22)
            rest_pt = r.pos("r_arm") + r.total(bp.chest) @ vec(*st_idle["hang_r"])
            reach = keys(t, [(0, 0), (0.10, 1), (0.18, 2), (0.24, 3), (1, 3)])
            if reach < 1:
                pt = rest_pt.lerp(quiver, ease(reach))
            elif reach < 2:
                pt = quiver.lerp(nock, ease(reach - 1))
            else:
                pt = nock.lerp(anchor, draw if t < release else 1.0)
            if t >= release:
                fly = keys(t, [(release, 0), (release + 0.05, 1), (0.78, 1), (1, 0)])
                back = anchor + vec(-0.06, -0.10, 0.02)
                pt = anchor.lerp(back, fly) if t < 0.78 else back.lerp(rest_pt, ease(smooth(0.78, 1.0, t)))
            return pt
        p["hands"]["r"] = {"at": draw_hand, "pole": (-0.8, 0.9, 0.35)}
        p["feet"] = {"l": {"off": (0, 0, 0), "yaw": 0.0, "pole": (0.2, 1, 0)}, "r": {"off": (0, 0, 0), "pole": (-0.2, 1, 0)}}
        bp.pose(p)

    def death(r, t):
        bp.pose(death_params(t, base, {"dir": -1, "lie_z": 0.20, "kneel": 0.25, "slide": 0.30, "tilt": 1.30, "legs": 0.30}, r))

    return [("Repos", 3.4, lambda r, t: bp.pose(idle_params(t, st_idle)), True),
            ("Marche", 1.1, lambda r, t: bp.pose(walk_params(t, st_walk)), True),
            ("Tir", 1.25, shoot, False), ("Mort", 1.75, death, False)]


def unreal(prefix=""):
    names = {"hips": "pelvis", "spine": "spine_01", "spine1": "spine_03", "spine2": "spine_05", "neck": "neck_01", "head": "head", "jaw": "jaw"}
    for s in ("l", "r"):
        names.update({f"{s}_shoulder": f"clavicle_{s}", f"{s}_arm": f"upperarm_{s}", f"{s}_forearm": f"lowerarm_{s}", f"{s}_hand": f"hand_{s}",
                      f"{s}_thigh": f"thigh_{s}", f"{s}_shin": f"calf_{s}", f"{s}_foot": f"foot_{s}", f"{s}_toe": f"ball_{s}"})
    return {k: prefix + v for k, v in names.items()}


def surpatore_clips(rig, bp):
    # Le modèle fourni est posé de trois quarts (bassin à 51°, épaules à 37°, pied droit de côté) :
    # chaque clip le remet face à sa direction de marche, pieds sous les hanches.
    face = {"pelvis_yaw": 0.895, "spine_yaw": -0.26}
    stance = {"l": {"off": (-0.20, -0.141, 0.0), "yaw": 0.40, "pole": (0.25, 1, 0)},
              "r": {"off": (0.123, 0.344, -0.014), "yaw": 1.42, "pole": (-0.25, 1, 0)}}

    def faced(p):
        pp = p.get("pelvis", (0, 0, 0))
        p["pelvis"] = (pp[0], pp[1], pp[2] + face["pelvis_yaw"])
        sp = p.get("spine", (0, 0, 0))
        p["spine"] = (sp[0], sp[1], sp[2] + face["spine_yaw"])
        feet = {}
        for sd in ("l", "r"):
            f = dict(stance[sd]); extra = p.get("feet", {}).get(sd, {})
            f["off"] = tuple(a + b for a, b in zip(stance[sd]["off"], extra.get("off", (0, 0, 0))))
            f["yaw"] = stance[sd]["yaw"] + extra.get("yaw", 0.0)
            for key in ("pitch", "lift"):
                if key in extra:
                    f[key] = extra[key]
            if "pole" in extra:
                f["pole"] = extra["pole"]
            feet[sd] = f
        p["feet"] = feet
        return p

    claws = {"hang_l": (0.10, 0.20, -0.36), "hang_r": (-0.10, 0.20, -0.36), "pole_l": (0.8, -0.6, -0.3), "pole_r": (-0.8, -0.6, -0.3)}
    st_idle = {"lean": 0.16, "crouch": 0.0, "sway": 0.02, "head": -0.10, "neck": -0.06, "breath": 0.05, "shrug": 1.4,
               "look": [(0, 0), (0.25, -0.25), (0.45, -0.25), (0.7, 0.2), (0.85, 0.2), (1, 0)], **claws}
    st_walk = {"stride": 0.95, "stance": 0.55, "lift": 0.13, "bob": 0.018, "sway": 0.025, "roll": 0.04, "yaw": 0.12,
               "lean": 0.22, "crouch": -0.02, "hip_f": 0.05, "narrow": 0.0, "arm_swing": 0.10, "elbow": 0.05,
               "head": -0.16, "neck": -0.08, **claws}
    base = faced(idle_params(0.0, st_idle))
    print("VITESSE surpatore walkTimeScale", round(walk_scale(st_walk, 0.9, 2.04), 3))

    def idle(r, t):
        p = faced(idle_params(t, st_idle))
        p["extra"] = lambda rr: rr.pitch("jaw", 0.05 + 0.05 * max(0.0, wave(t, 1, 0.3)))
        bp.pose(p)

    def walk(r, t):
        bp.pose(faced(walk_params(t, st_walk)))

    def claw(r, t):
        wind = keys(t, [(0, 0), (0.28, 1), (0.36, 0.5), (0.44, 0), (1, 0)])
        hit = keys(t, [(0, 0), (0.32, 0), (0.44, 1), (0.62, 0.8), (0.82, 0.2), (1, 0)])
        step = keys(t, [(0, 0), (0.26, 0), (0.42, 1), (0.82, 1), (1.0, 0)])
        lift = 0.08 * (math.sin(math.pi * smooth(0.26, 0.42, t)) + math.sin(math.pi * smooth(0.82, 1.0, t)))
        p = blend(base, base, 0)
        p["hip"] = (base["hip"][0], -0.06 * wind + 0.22 * step, base["hip"][2] - 0.02 * wind - 0.02 * step)
        p["pelvis"] = (0.0, 0.0, face["pelvis_yaw"] - 0.25 * wind + 0.25 * hit)
        p["spine"] = (base["spine"][0] - 0.12 * wind + 0.30 * hit, 0.08 * wind - 0.08 * hit, face["spine_yaw"] - 0.45 * wind + 0.50 * hit)
        p["head"] = (-0.10 - 0.15 * wind + 0.05 * hit, 0.0, 0.30 * wind - 0.30 * hit)
        rest = claws["hang_r"]
        path = [rest, (-0.10, -0.06, 0.30), (0.02, 0.30, 0.18), (0.30, 0.52, -0.22), (0.40, 0.30, -0.40), rest]
        times = (0.0, 0.28, 0.38, 0.46, 0.62, 1.0)
        off = tuple(keys(t, list(zip(times, [pt[i] for pt in path]))) for i in range(3))
        k = smooth(0, 0.15, t) * (1 - smooth(0.75, 1, t))
        guard = tuple(mix(a, b, k) for a, b in zip(claws["hang_l"], (0.05, 0.38, -0.05)))
        p["hands"] = {"r": {"off": off, "from_rest": False, "pole": (-0.8, -0.4, 0.4 * wind - 0.3)},
                      "l": {"off": guard, "from_rest": False, "pole": claws["pole_l"]}}
        p["feet"] = {"l": {"off": (0.0, 0.26 * step, 0.0), "lift": lift}, "r": {}}
        jaw = keys(t, [(0, 0.05), (0.30, 0.25), (0.44, 0.45), (0.65, 0.35), (1, 0.05)])
        p["extra"] = lambda rr: rr.pitch("jaw", jaw)
        bp.pose(faced(p))

    def death(r, t):
        p = death_params(t, base, {"dir": 1, "lie_z": 0.22, "kneel": 0.42, "slide": 0.25, "tilt": 1.25, "legs": 0.55}, r)
        p["pelvis"] = (p["pelvis"][0], p["pelvis"][1], p["pelvis"][2])
        p["extra"] = lambda rr: rr.pitch("jaw", keys(t, [(0, 0.05), (0.12, 0.5), (0.5, 0.3), (1, 0.15)]))
        bp.pose(faced(p))

    return [("Repos", 3.0, idle, True), ("Marche", 0.9, walk, True), ("Griffe", 1.0, claw, False), ("Mort", 1.75, death, False)]


def fullettu_clips(rig, bp):
    # Lutin à lanterne (main gauche) : petit, vif, malicieux ; tout est plus bondissant.
    hold = {"hang_l": (0.10, 0.16, -0.30), "hang_r": (-0.10, 0.06, -0.33), "pole_l": (0.6, -1, -0.5), "pole_r": (-0.6, -1, -0.5)}
    st_idle = {"lean": 0.06, "crouch": -0.03, "sway": 0.02, "head": 0.02, "breath": 0.04, "breaths": 2,
               "look": [(0, 0), (0.2, 0.35), (0.38, 0.35), (0.5, -0.3), (0.72, -0.3), (0.85, 0.1), (1, 0)], **hold}
    base = idle_params(0.0, st_idle)

    def idle(r, t):
        p = idle_params(t, st_idle)
        bounce = 0.5 + 0.5 * math.cos(TAU * 4 * t)      # petit rebond sur les pointes, quatre fois par cycle
        p["hip"] = (p["hip"][0], p["hip"][1], p["hip"][2] - 0.025 * bounce)
        p["head"] = (p["head"][0], 0.12 * wave(t, 1, 0.1), p["head"][2])
        bp.pose(p)

    def hop(r, t):
        # Bond : appel accroupi, détente, vol jambes repliées, réception amortie.
        crouch = keys(t, [(0, 0.6), (0.12, 1.0), (0.26, 0.0), (0.70, 0.1), (0.84, 0.9), (1.0, 0.6)], loop=True)
        air = keys(t, [(0, 0), (0.22, 0), (0.48, 1), (0.74, 0), (1, 0)], shape="spline")
        tuck = keys(t, [(0, 0), (0.26, 0), (0.42, 1), (0.62, 0.8), (0.76, 0), (1, 0)])
        height = 0.28 * math.sin(math.pi * smooth(0.22, 0.76, t))
        p = blend(base, base, 0)
        p["hip"] = (0.0, 0.02 * air, -0.16 * crouch + height)
        p["pelvis"] = (0.10 * crouch - 0.08 * tuck, 0.0, 0.0)
        p["spine"] = (0.18 * crouch + 0.05 - 0.12 * air, 0.0, 0.0)
        p["head"] = (-0.12 * crouch + 0.10 * air, 0.0, 0.0)
        p["feet"] = {sd: {"off": (0, 0.06 * tuck, height), "lift": 0.18 * tuck, "pitch": -0.5 * (1 - crouch) * (1 - tuck) - 0.3 * tuck,
                          "pole": (0.2 if sd == "l" else -0.2, 1, 0)} for sd in ("l", "r")}
        arms = 0.25 * air - 0.10 * crouch
        p["hands"] = {"l": {"off": (hold["hang_l"][0] + 0.05 * air, hold["hang_l"][1] + 0.05 * air, hold["hang_l"][2] + arms), "from_rest": False, "pole": hold["pole_l"]},
                      "r": {"off": (hold["hang_r"][0] - 0.10 * air, hold["hang_r"][1] - 0.05 * air, hold["hang_r"][2] + arms + 0.10 * air), "from_rest": False, "pole": hold["pole_r"]}}
        bp.pose(p)

    def harvest(r, t):
        # Chapardage en boucle : se penche, attrape (devant, 24-35 %), se redresse, jette dans son dos (69-80 %).
        bend = keys(t, [(0, 0.2), (0.22, 1), (0.40, 1), (0.55, 0.2), (0.85, 0.1), (1, 0.2)], loop=True)
        throw = keys(t, [(0, 0), (0.55, 0), (0.70, 1), (0.80, 1), (0.92, 0), (1, 0)])
        p = blend(base, base, 0)
        p["hip"] = (0.0, -0.06 * bend, -0.12 * bend)
        p["spine"] = (0.10 + 0.55 * bend - 0.15 * throw, 0.0, -0.25 * throw)
        p["head"] = (-0.25 * bend, 0.0, 0.3 * throw)
        reach = (-0.05, 0.42, -0.30 - 0.10 * bend)
        grab = (-0.05, 0.36, -0.36)
        behind = (-0.12, -0.32, 0.10)
        rest = hold["hang_r"]
        pts = [(0.0, rest), (0.24, reach), (0.35, grab), (0.50, (-0.08, 0.10, -0.15)), (0.69, behind), (0.80, behind), (1.0, rest)]
        off = tuple(keys(t, [(a, b[i]) for a, b in pts], loop=True) for i in range(3))
        p["hands"] = {"r": {"off": off, "from_rest": False, "pole": (-0.7, -0.6, -0.2)},
                      "l": {"off": hold["hang_l"], "from_rest": False, "pole": hold["pole_l"]}}
        p["feet"] = {sd: {"off": (0, 0, 0), "pole": (0.2 if sd == "l" else -0.2, 1, 0)} for sd in ("l", "r")}
        bp.pose(p)

    def death(r, t):
        bp.pose(death_params(t, base, {"dir": -1, "lie_z": 0.20, "kneel": 0.18, "slide": 0.25, "tilt": 1.35, "legs": 0.25}, r))

    return [("Repos", 2.4, idle, True), ("Bonds", 0.67, hop, True), ("Recolte", 3.0, harvest, True), ("Mort", 1.75, death, False)]


def lupu_roles():
    names = {"hips": "Hips", "spine": "Spine", "spine1": "Chest", "neck": "Neck", "head": "Head",
             "tail1": "Tail1", "tail2": "Tail2", "tail3": "Tail3"}
    for s, side in (("l", "Left"), ("r", "Right")):
        names.update({f"{s}_shoulder": f"{side}Shoulder", f"{s}_arm": f"{side}Arm", f"{s}_forearm": f"{side}ForeArm",
                      f"{s}_hand": f"{side}Hand", f"{s}_thigh": f"{side}UpLeg", f"{s}_shin": f"{side}Leg", f"{s}_foot": f"{side}Foot"})
    return names


def lupu_clips(rig, bp):
    # Loup-garou : à quatre pattes au repos et en course, debout pour la garde et les griffes.
    hand_dir0 = {sd: (rig.T0[rig.n(f"{sd}_hand")] - rig.H0[rig.n(f"{sd}_hand")]).normalized() for sd in ("l", "r")}

    def paws_flat(r, spread=0.15):
        for sd, sx in (("l", 1), ("r", -1)):
            r.set_world(f"{sd}_hand", hand_dir0[sd].rotation_difference(vec(sx * spread, 1.0, -0.55).normalized()))

    def tail(t, amp=0.25, lift=0.0, speed=1):
        return [(lift - 0.1, 0.0, amp * 0.5 * wave(t, speed)), (0.0, 0.0, amp * wave(t, speed, -0.12)), (0.0, 0.0, amp * 1.4 * wave(t, speed, -0.25))]

    crouch_feet = {"l": {"off": (-0.16, -0.10, 0.0), "pole": (0.4, 1, 0.2)}, "r": {"off": (0.16, -0.10, 0.0), "pole": (-0.4, 1, 0.2)}}

    def crouch(t, breath, look=0.0, bob=0.0, pitch_extra=0.0):
        return {
            "hip": (0.0, -0.06, -0.40 + bob),
            "pelvis": (0.38 + pitch_extra * 0.4, 0.0, 0.0),
            "spine_parts": [(0.42 + 0.03 * breath + pitch_extra * 0.3, 0.0, 0.0), (0.40 + 0.04 * breath + pitch_extra * 0.3, 0.0, 0.05 * look)],
            "neck": (-0.55 - 0.02 * breath, 0.0, 0.35 * look),
            "head": (-0.55, 0.0, 0.35 * look),
            "feet": crouch_feet,
        }

    def paw(sd, f=0.0, lift=0.0):
        sx = 1 if sd == "l" else -1
        return {"at": lambda r, sd=sd, sx=sx, f=f, lift=lift: Vector((0, 0, 0)) + vec(sx * 0.26, 0.40 + f, 0.13 + lift) + vec(0, -0.08, 0) * 0,
                "pole": (sx * 0.3, -1, 0.5)}

    def idle(r, t):
        br = wave(t, 3)                                   # halètement
        look = keys(t, [(0, 0), (0.30, 0.5), (0.5, 0.5), (0.7, -0.3), (0.85, -0.3), (1, 0)], loop=True)
        p = crouch(t, br, look, bob=-0.008 * br)
        p["hands"] = {"l": paw("l"), "r": paw("r")}
        p["tail"] = tail(t, 0.22)
        p["extra"] = paws_flat
        bp.pose(p)

    def run(r, t):
        # Galop : les postérieurs propulsent, le dos se replie puis s'étire, les antérieurs reçoivent.
        ph = t % 1.0
        gather = math.cos(TAU * ph)                       # 1 : membres rassemblés sous le corps
        p = crouch(t, 0.0, 0.0, bob=0.07 * math.cos(TAU * (ph - 0.20)), pitch_extra=0.18 * gather)
        st = {"stride": 0.46, "stance": 0.38, "lift": 0.20, "strike": 0.0, "toe_off": -0.35}
        feet = {}
        for sd, off in (("l", 0.0), ("r", 0.07)):
            f, pitch, lift = gait_foot(ph + off, st)
            base_off = crouch_feet[sd]["off"]
            feet[sd] = {"off": (base_off[0], base_off[1] + f, 0.0), "pitch": pitch, "lift": lift, "pole": crouch_feet[sd]["pole"]}
        p["feet"] = feet
        hands = {}
        for sd, off in (("l", 0.48), ("r", 0.56)):
            f, _, lift = gait_foot(ph + off, {**st, "lift": 0.24, "stride": 0.52})
            hands[sd] = paw(sd, f, lift)
        p["hands"] = hands
        p["neck"] = (p["neck"][0] + 0.18 * gather, 0.0, 0.0)
        p["head"] = (p["head"][0] - 0.10 * gather, 0.0, 0.0)
        p["tail"] = tail(t, 0.16, lift=0.35 + 0.15 * gather, speed=1)
        p["extra"] = paws_flat
        bp.pose(p)

    guard_hands = {"l": (0.22, 0.30, -0.10), "r": (-0.22, 0.30, -0.10)}

    def guard_params(t):
        br = wave(t, 2)
        sway = wave(t, 1)
        return {
            "hip": (0.025 * sway, 0.0, -0.12 - 0.01 * br),
            "pelvis": (0.10, -0.04 * sway, 0.05 * sway),
            "spine_parts": [(0.12 + 0.04 * br, 0.03 * sway, -0.04 * sway), (0.10 + 0.05 * br, 0.0, 0.0)],
            "neck": (0.05, 0.0, 0.10 * sway),
            "head": (0.10 - 0.03 * br, 0.08 * sway, 0.10 * sway),
            "clav": {"l": (0.0, -0.08 * br, 0.0), "r": (0.0, 0.08 * br, 0.0)},
            "feet": {"l": {"off": (-0.08, 0.0, 0.0), "pole": (0.4, 1, 0)}, "r": {"off": (0.08, 0.0, 0.0), "pole": (-0.4, 1, 0)}},
            "hands": {sd: {"off": (o[0], o[1] + 0.02 * br, o[2] + 0.03 * br), "from_rest": False, "pole": ((0.8 if sd == "l" else -0.8), -0.5, -0.4)}
                      for sd, o in guard_hands.items()},
            "tail": tail(t, 0.25, lift=0.1),
        }

    def guard(r, t):
        bp.pose(guard_params(t))

    base_guard = guard_params(0.0)

    def cross(r, t):
        # Se dresse griffes hautes (24 %), les abat ensemble (38 %), croisées devant lui (57 %), revient en garde.
        rise = keys(t, [(0, 0), (0.24, 1), (0.50, 0.6), (0.75, 0.2), (1, 0)])
        strike = keys(t, [(0, 0), (0.26, 0), (0.57, 1), (0.72, 1), (1, 0)])
        p = blend(base_guard, base_guard, 0)
        # Le corps reste à hauteur de garde (le jeu le veut sur ses deux pattes) : l'élan passe par les bras.
        p["hip"] = (0.0, 0.10 * strike, -0.12 - 0.06 * strike)
        p["pelvis"] = (0.10 + 0.20 * strike, 0.0, 0.0)
        p["spine_parts"] = [(0.12 + 0.30 * strike, 0.0, 0.0), (0.10 + 0.25 * strike, 0.0, 0.0)]
        p["neck"] = (0.05 + 0.05 * strike, 0.0, 0.0)
        p["head"] = (0.10 - 0.40 * rise + 0.25 * strike, 0.0, 0.0)
        hands = {}
        for sd, sx in (("l", 1), ("r", -1)):
            g = guard_hands[sd]
            raised = (sx * 0.38, 0.08, 0.42)
            crossed = (-sx * 0.50, 0.42, -0.26)
            pts = [(0.0, g), (0.24, raised), (0.38, (sx * 0.20, 0.30, 0.18)), (0.57, crossed), (0.72, crossed), (1.0, g)]
            off = tuple(keys(t, [(a, b[i]) for a, b in pts]) for i in range(3))
            hands[sd] = {"off": off, "from_rest": False, "pole": (sx * 0.8, -0.4, -0.2 + 0.6 * rise)}
        p["hands"] = hands
        bp.pose(p)

    def death(r, t):
        # Hurle en se cabrant, ses pattes cèdent, il roule sur le flanc droit.
        howl = keys(t, [(0, 0), (0.16, 1), (0.30, 0.4), (0.45, 0)])
        buckle = smooth(0.18, 0.48, t)
        fall = ease(smooth(0.40, 0.82, t))
        bounce = keys(t, [(0, 0), (0.82, 0), (0.88, 1), (0.95, 0.15), (1, 0)])
        g = base_guard
        hips0 = rig.H0[rig.n("hips")].z
        p = {
            "hip": (-0.25 * fall, -0.05 * howl + 0.05 * buckle, g["hip"][2] + 0.06 * howl - 0.30 * buckle * (1 - fall) + (0.30 - hips0) * fall + 0.02 * bounce),
            "pelvis": (g["pelvis"][0] - 0.20 * howl + 0.30 * buckle * (1 - fall), 1.40 * fall, 0.15 * fall),
            "spine_parts": [(0.12 - 0.35 * howl + 0.35 * buckle * (1 - fall) + 0.15 * fall, -0.10 * fall, 0.0),
                            (0.10 - 0.25 * howl + 0.25 * buckle * (1 - fall) + 0.10 * fall, -0.10 * fall, 0.0)],
            "neck": (0.05 - 0.50 * howl + 0.20 * fall, 0.0, 0.0),
            "head": (0.10 - 0.60 * howl + 0.30 * buckle - 0.10 * fall, 0.30 * fall, 0.0),
            "feet": {"l": {"off": (-0.08 - 0.30 * fall, 0.10 * buckle + 0.20 * fall, 0.0), "lift": 0.30 * fall, "pitch": -0.6 * buckle, "pole": (0.4, 1, 0.6 * fall)},
                     "r": {"off": (0.08 - 0.45 * fall, 0.10 * buckle + 0.15 * fall, 0.0), "pitch": -0.6 * buckle, "pole": (-0.4, 1, -0.6 * fall)}},
            "hands": {"l": {"off": (0.22 - 0.10 * fall, 0.30 + 0.10 * fall, -0.10 + 0.45 * howl - 0.25 * fall), "from_rest": False, "pole": (0.8, -0.5, -0.4)},
                      "r": {"off": (-0.22 - 0.05 * fall, 0.30 + 0.15 * fall, -0.10 + 0.45 * howl - 0.30 * fall), "from_rest": False, "pole": (-0.8, -0.5, -0.4)}},
            "tail": tail(0.25, 0.10 * (1 - fall), lift=-0.2 * fall),
        }
        bp.pose(p)

    print("VITESSE lupu walkTimeScale", round(walk_scale({"stride": 0.36, "stance": 0.40}, 0.62, 1.38), 3))
    return [("Repos", 2.4, idle, True), ("Quatre_Pattes", 0.62, run, True), ("Garde_Debout", 2.0, guard, True),
            ("Griffes_Croisees", 1.0, cross, False), ("Mort", 1.75, death, False)]


def rigify():
    names = {"hips": "pelvis", "spine": "spine", "spine1": "chest", "neck": "neck", "head": "head"}
    for s, side in (("l", "L"), ("r", "R")):
        names.update({f"{s}_shoulder": f"clavicle.{side}", f"{s}_arm": f"upper_arm.{side}", f"{s}_forearm": f"forearm.{side}",
                      f"{s}_hand": f"hand.{side}", f"{s}_thigh": f"thigh.{side}", f"{s}_shin": f"shin.{side}", f"{s}_foot": f"foot.{side}"})
    return names


def weapon_dir(rig, obj_name, bone_role):
    """Axe d'une arme tenue (de la prise à la pointe), d'après ses sommets au repos."""
    o = bpy.data.objects.get(obj_name)
    if not o:
        return None
    head = rig.H0[rig.n(bone_role)]
    tip = max((o.matrix_world @ v.co for v in o.data.vertices), key=lambda q: (q - head).length)
    return (tip - head).normalized()


def lay_weapon(t, hand_role, blade, target):
    """Pendant la chute, la main tourne pour coucher l'arme à plat (plus d'arme plantée dans le sol)."""
    def apply(rr):
        w = smooth(0.30, 0.75, t)
        if blade is None or w <= 0:
            return
        rr.set_world(hand_role, rr.total(hand_role).slerp(blade.rotation_difference(vec(*target).normalized()), w))
    return apply


def stride_period(st, speed):
    """Durée du cycle de marche pour avancer à la vitesse du jeu sans glisser (modules sans walkTimeScale)."""
    return st["stride"] * 0.98 / (st.get("stance", 0.62) * speed)


def diavule_clips(rig, bp):
    # Après la réception, le Diavule domine le terrain : battements d'ailes puissants, torse qui suit,
    # griffes à demi levées, regard qui balaie. L'invocation (saut, ailes, réception) est conservée.
    st = {"lean": 0.04, "crouch": -0.01, "sway": 0.02, "head": -0.05, "breath": 0.05, "breaths": 2, "shrug": 1.4,
          "hang_l": (0.16, 0.26, -0.30), "hang_r": (-0.16, 0.26, -0.30), "pole_l": (0.8, -0.6, -0.3), "pole_r": (-0.8, -0.6, -0.3),
          "look": [(0, 0), (0.2, 0.45), (0.4, 0.45), (0.6, -0.4), (0.82, -0.4), (1, 0)]}

    def beat(r, t):
        p = idle_params(t, st)
        flap = wave(t, 2, 0.0)                       # deux battements par cycle
        down = max(0.0, -flap)
        p["hip"] = (p["hip"][0], p["hip"][1], p["hip"][2] + 0.025 * down)
        sp = p["spine"]
        p["spine"] = (sp[0] - 0.06 * down + 0.03 * max(0.0, flap), sp[1], sp[2])
        roar = keys(t, [(0, 0), (0.55, 0), (0.65, 1), (0.80, 1), (0.92, 0), (1, 0)])
        p["head"] = (p["head"][0] - 0.35 * roar, p["head"][1], p["head"][2] * (1 - roar))
        p["neck"] = (p["neck"][0] - 0.15 * roar, p["neck"][1], p["neck"][2] * (1 - roar))

        def wings(rr):
            tip = wave(t, 2, -0.10)                  # l'extrémité suit avec un temps de retard
            for name, sx in (("Wing_Left", 1), ("Wing_Right", -1)):
                rr.roll(name, sx * (0.45 * flap - 0.10))
                rr.yaw(name, sx * 0.25 * flap)
            for name, sx in (("WingTip_Left", 1), ("WingTip_Right", -1)):
                rr.roll(name, sx * 0.35 * tip)
        p["extra"] = wings
        bp.pose(p)
    return [("Battement", 2.0, beat, True)]


def farmer_clips(rig, bp):
    arms = {"hang_l": (0.06, 0.04, -0.50), "hang_r": (-0.06, 0.04, -0.50)}
    st_idle = {"lean": 0.04, "crouch": -0.015, "sway": 0.022, "head": -0.02, "breath": 0.04, **arms}
    st_walk = {"stride": 0.80, "stance": 0.62, "lift": 0.10, "bob": 0.024, "sway": 0.028, "roll": 0.045, "yaw": 0.10,
               "lean": 0.07, "crouch": -0.03, "hip_f": 0.02, "narrow": 0.02, "arm_swing": 0.22, "elbow": 0.08, "head": -0.03, **arms}
    period = stride_period(st_walk, 1.68)
    base = idle_params(0.0, st_idle)

    def harvest(r, t):
        # Accroupi d'un bout à l'autre : coupe à droite, dépose dans la main gauche, deux fois par cycle.
        cut = wave(t, 2)
        p = blend(base, base, 0)
        p["hip"] = (0.015 * wave(t, 1), 0.12, -0.50)
        p["pelvis"] = (0.35, 0.0, 0.06 * cut)
        p["spine"] = (0.75 + 0.05 * cut, 0.0, -0.12 * cut)
        p["neck"] = (0.15, 0.0, 0.0)
        p["head"] = (0.25, 0.0, -0.15 * cut)
        p["feet"] = {"l": {"off": (0, 0, 0), "pole": (0.5, 1, 0)}, "r": {"off": (0, 0, 0), "pole": (-0.5, 1, 0)}}   # pieds à plat : chevilles immobiles
        p["hands"] = {"r": {"off": (-0.05 + 0.10 * cut, 0.42 + 0.06 * cut, -0.58 + 0.05 * max(0.0, cut)), "from_rest": False, "pole": (-0.6, -0.4, -0.6)},
                      "l": {"off": (0.10, 0.30, -0.45 + 0.04 * wave(t, 2, 0.25)), "from_rest": False, "pole": (0.6, -0.4, -0.6)}}
        bp.pose(p)

    def strike(r, t):
        wind = keys(t, [(0, 0), (0.32, 1), (0.42, 0.4), (0.50, 0), (1, 0)])
        hit = keys(t, [(0, 0), (0.36, 0), (0.50, 1), (0.66, 0.8), (0.85, 0.15), (1, 0)])
        p = blend(base, base, 0)
        p["hip"] = (0.0, -0.04 * wind + 0.10 * hit, base["hip"][2] - 0.05 * hit)
        p["pelvis"] = (0.0, 0.0, -0.15 * wind + 0.15 * hit)
        p["spine"] = (base["spine"][0] - 0.12 * wind + 0.30 * hit, 0.0, -0.30 * wind + 0.30 * hit)
        rest = arms["hang_r"]
        pts = [(0.0, rest), (0.32, (-0.05, -0.05, 0.30)), (0.42, (0.0, 0.20, 0.20)), (0.50, (0.06, 0.45, -0.20)), (0.66, (0.10, 0.35, -0.42)), (1.0, rest)]
        off = tuple(keys(t, [(a, b[i]) for a, b in pts]) for i in range(3))
        k = smooth(0, 0.15, t) * (1 - smooth(0.75, 1, t))
        p["hands"] = {"r": {"off": off, "from_rest": False, "pole": (-0.7, -0.5, 0.4 * wind - 0.3)},
                      "l": {"off": tuple(mix(a, b, k) for a, b in zip(arms["hang_l"], (0.12, 0.30, -0.25))), "from_rest": False}}
        bp.pose(p)

    def death(r, t):
        bp.pose(death_params(t, base, {"dir": 1, "lie_z": 0.20, "kneel": 0.40, "slide": 0.28, "tilt": 1.30, "legs": 0.55}, r))

    print("CADENCE agriculteur", round(period, 3))
    return [("Repos", 3.0, lambda r, t: bp.pose(idle_params(t, st_idle)), True),
            ("Marche", period, lambda r, t: bp.pose(walk_params(t, st_walk)), True),
            ("Recolte", 2.4, harvest, True), ("Frappe", 1.0, strike, False), ("Mort", 1.75, death, False)]


def shepherd_clips(rig, bp):
    arms = {"hang_l": (0.06, 0.04, -0.47), "hang_r": (-0.06, 0.04, -0.47)}
    st_idle = {"lean": 0.05, "crouch": -0.015, "sway": 0.02, "head": -0.03, "breath": 0.04, **arms}
    st_walk = {"stride": 0.82, "stance": 0.62, "lift": 0.10, "bob": 0.024, "sway": 0.028, "roll": 0.045, "yaw": 0.10,
               "lean": 0.08, "crouch": -0.03, "hip_f": 0.02, "narrow": 0.02, "arm_swing": 0.22, "elbow": 0.08, "head": -0.03, **arms}
    period = stride_period(st_walk, 1.82)
    base = idle_params(0.0, st_idle)

    def milk(r, t):
        # Accroupi près de la bête : les deux mains tirent tour à tour vers le seau.
        pull_l, pull_r = max(0.0, wave(t, 3)), max(0.0, wave(t, 3, 0.5))
        p = blend(base, base, 0)
        p["hip"] = (0.0, 0.08, -0.36)
        p["pelvis"] = (0.25, 0.0, 0.0)
        p["spine"] = (0.45, 0.0, 0.0)
        p["head"] = (0.15 + 0.04 * wave(t, 1), 0.06 * wave(t, 1, 0.2), 0.0)
        p["feet"] = {"l": {"off": (0, 0, 0), "pole": (0.5, 1, 0)}, "r": {"off": (0, -0.05, 0), "pitch": -0.35, "pole": (-0.5, 1, 0)}}
        p["hands"] = {"l": {"off": (-0.06, 0.40, -0.42 - 0.08 * pull_l), "from_rest": False, "pole": (0.6, -0.4, -0.6)},
                      "r": {"off": (0.06, 0.40, -0.42 - 0.08 * pull_r), "from_rest": False, "pole": (-0.6, -0.4, -0.6)}}
        bp.pose(p)

    def strike(r, t):
        wind = keys(t, [(0, 0), (0.30, 1), (0.40, 0.4), (0.48, 0), (1, 0)])
        hit = keys(t, [(0, 0), (0.34, 0), (0.48, 1), (0.64, 0.8), (0.85, 0.15), (1, 0)])
        p = blend(base, base, 0)
        p["hip"] = (0.0, -0.04 * wind + 0.12 * hit, base["hip"][2] - 0.04 * hit)
        p["pelvis"] = (0.0, 0.0, -0.20 * wind + 0.20 * hit)
        p["spine"] = (base["spine"][0] - 0.10 * wind + 0.25 * hit, 0.0, -0.40 * wind + 0.40 * hit)
        rest = arms["hang_r"]
        pts = [(0.0, rest), (0.30, (-0.10, -0.10, 0.25)), (0.40, (0.02, 0.25, 0.18)), (0.48, (0.25, 0.48, -0.05)), (0.64, (0.35, 0.30, -0.25)), (1.0, rest)]
        off = tuple(keys(t, [(a, b[i]) for a, b in pts]) for i in range(3))
        k = smooth(0, 0.15, t) * (1 - smooth(0.75, 1, t))
        p["hands"] = {"r": {"off": off, "from_rest": False, "pole": (-0.7, -0.5, 0.4 * wind - 0.3)},
                      "l": {"off": tuple(mix(a, b, k) for a, b in zip(arms["hang_l"], (0.10, 0.30, -0.20))), "from_rest": False}}
        bp.pose(p)

    def death(r, t):
        bp.pose(death_params(t, base, {"dir": -1, "lie_z": 0.18, "kneel": 0.25, "slide": 0.30, "tilt": 1.32, "legs": 0.30}, r))

    print("CADENCE berger", round(period, 3))
    return [("Repos", 3.0, lambda r, t: bp.pose(idle_params(t, st_idle)), True),
            ("Marche", period, lambda r, t: bp.pose(walk_params(t, st_walk)), True),
            ("Traite", 2.0, milk, True), ("Frappe", 1.0, strike, False), ("Mort", 1.75, death, False)]


def hunter_clips(rig, bp):
    # Arc dans la main gauche ; l'arc, la corde et la flèche gardent leurs courbes d'origine (lâcher à 50 %).
    arms = {"hang_l": (0.07, 0.10, -0.47), "hang_r": (-0.06, 0.04, -0.50)}
    st_idle = {"lean": 0.04, "crouch": -0.02, "sway": 0.02, "head": -0.02, "breath": 0.04, **arms}
    st_walk = {"stride": 0.90, "stance": 0.60, "lift": 0.11, "bob": 0.026, "sway": 0.026, "roll": 0.045, "yaw": 0.10,
               "lean": 0.09, "crouch": -0.04, "hip_f": 0.03, "narrow": 0.02, "arm_swing": 0.22, "elbow": 0.08, "swing_l": 0.5, "head": -0.04, **arms}
    period = stride_period(st_walk, 2.1)
    base = idle_params(0.0, st_idle)

    def shoot(r, t):
        stance = smooth(0.0, 0.14, t) * (1 - smooth(0.80, 1.0, t))
        p = blend(base, base, 0)
        p["pelvis"] = (0.0, 0.0, -0.30 * stance)
        p["spine"] = (base["spine"][0] - 0.04 * stance, 0.03 * stance, -0.65 * stance)
        p["head"] = (-0.03, 0.0, 0.90 * stance)
        p["hip"] = (base["hip"][0], 0.0, base["hip"][2] - 0.03 * stance)
        raise_ = keys(t, [(0, 0), (0.14, 1), (0.82, 1), (1, 0)])
        bow = tuple(mix(a, b, raise_) for a, b in zip(arms["hang_l"], (-0.14, 0.52, 0.03)))
        p["hands"] = {"l": {"off": bow, "frame": "body", "from_rest": False, "pole": (1.0, -0.3, -0.8)}}

        def draw_hand(rr):
            bow_hand = rr.pos("l_hand")
            nock = bow_hand + vec(-0.03, -0.08, 0.0)
            anchor = rr.pos("head") + vec(-0.08, 0.04, -0.12)
            rest_pt = rr.pos("r_arm") + rr.total(bp.chest) @ vec(*arms["hang_r"])
            if t < 0.12:
                return rest_pt.lerp(nock, ease(t / 0.12))
            if t < 0.50:
                return nock.lerp(anchor, smooth(0.12, 0.40, t))
            back = anchor + vec(-0.06, -0.10, 0.02)
            if t < 0.80:
                return anchor.lerp(back, smooth(0.50, 0.56, t))
            return back.lerp(rest_pt, ease(smooth(0.80, 1.0, t)))
        p["hands"]["r"] = {"at": draw_hand, "pole": (-0.8, 0.9, 0.35)}
        bp.pose(p)

    def death(r, t):
        bp.pose(death_params(t, base, {"dir": -1, "lie_z": 0.20, "kneel": 0.28, "slide": 0.30, "tilt": 1.30, "legs": 0.30}, r))

    print("CADENCE chasseur", round(period, 3))
    return [("Repos", 3.0, lambda r, t: bp.pose(idle_params(t, st_idle)), True),
            ("Marche", period, lambda r, t: bp.pose(walk_params(t, st_walk)), True),
            ("Tir", 1.0, shoot, False), ("Mort", 1.75, death, False)]


def ravager_clips(rig, bp):
    # Brute à la hache (main droite) : posture lourde et menaçante, coup de hache par-dessus la tête.
    arms = {"hang_l": (0.10, 0.10, -0.45), "hang_r": (-0.10, 0.16, -0.44), "pole_r": (-0.8, -0.8, -0.2)}
    st_idle = {"lean": 0.12, "crouch": -0.04, "sway": 0.03, "head": -0.08, "breath": 0.05, "shrug": 1.5, **arms}
    st_walk = {"stride": 0.86, "stance": 0.62, "lift": 0.11, "bob": 0.032, "sway": 0.045, "roll": 0.06, "yaw": 0.13,
               "lean": 0.16, "crouch": -0.06, "hip_f": 0.03, "narrow": 0.03, "arm_swing": 0.18, "elbow": 0.08,
               "swing_r": 0.5, "shoulder": 1.5, "head": -0.10, **arms}
    period = stride_period(st_walk, 1.89)
    base = idle_params(0.0, st_idle)

    def chop(r, t):
        wind = keys(t, [(0, 0), (0.34, 1), (0.44, 0.5), (0.52, 0), (1, 0)])
        hit = keys(t, [(0, 0), (0.38, 0), (0.52, 1), (0.70, 0.9), (0.88, 0.2), (1, 0)])
        step = keys(t, [(0, 0), (0.30, 0), (0.46, 1), (0.82, 1), (1.0, 0)])
        lift = 0.07 * (math.sin(math.pi * smooth(0.30, 0.46, t)) + math.sin(math.pi * smooth(0.82, 1.0, t)))
        p = blend(base, base, 0)
        p["hip"] = (base["hip"][0], -0.05 * wind + 0.16 * step, base["hip"][2] + 0.03 * wind - 0.10 * hit)
        p["pelvis"] = (0.0, 0.0, -0.20 * wind + 0.15 * hit)
        p["spine"] = (base["spine"][0] - 0.25 * wind + 0.45 * hit, 0.05 * wind, -0.30 * wind + 0.25 * hit)
        p["head"] = (base["head"][0] + 0.15 * wind - 0.05 * hit, 0.0, 0.25 * wind - 0.2 * hit)
        rest = arms["hang_r"]
        pts = [(0.0, rest), (0.34, (-0.02, -0.18, 0.36)), (0.44, (0.02, 0.15, 0.30)), (0.52, (0.10, 0.50, -0.25)), (0.70, (0.12, 0.40, -0.48)), (1.0, rest)]
        off = tuple(keys(t, [(a, b[i]) for a, b in pts]) for i in range(3))
        k = smooth(0, 0.15, t) * (1 - smooth(0.75, 1, t))
        p["hands"] = {"r": {"off": off, "from_rest": False, "pole": (-0.8, -0.6, 0.5 * wind - 0.3)},
                      "l": {"off": tuple(mix(a, b, k) for a, b in zip(arms["hang_l"], (0.20, 0.25 - 0.20 * hit, -0.20))), "from_rest": False}}
        p["feet"] = {"l": {"off": (0.0, 0.22 * step, 0.0), "lift": lift}, "r": {}}
        bp.pose(p)

    axe = weapon_dir(rig, "Hache_Fournie", "axe")

    def death(r, t):
        p = death_params(t, base, {"dir": 1, "lie_z": 0.22, "kneel": 0.42, "slide": 0.30, "tilt": 1.28, "legs": 0.55}, r)
        p["extra"] = lay_weapon(t, "r_hand", axe, (-0.6, 0.8, -0.05))
        bp.pose(p)

    print("CADENCE ravageur", round(period, 3))
    return [("Repos", 3.0, lambda r, t: bp.pose(idle_params(t, st_idle)), True),
            ("Marche", period, lambda r, t: bp.pose(walk_params(t, st_walk)), True),
            ("Coup_Hache", 1.0, chop, False), ("Mort", 1.75, death, False)]


def warrior_clips(rig, bp):
    # Guerrier en garde large : deux taillades (coup droit, revers) avec pas en avant.
    arms = {"hang_l": (0.12, 0.10, -0.46), "hang_r": (-0.12, 0.18, -0.42)}
    st_idle = {"lean": 0.06, "crouch": -0.04, "sway": 0.022, "head": -0.03, "breath": 0.045, **arms,
               "knee_l": (0.35, 1, 0), "knee_r": (-0.35, 1, 0)}
    st_walk = {"stride": 0.80, "stance": 0.62, "lift": 0.10, "bob": 0.026, "sway": 0.03, "roll": 0.05, "yaw": 0.10,
               "lean": 0.08, "crouch": -0.05, "hip_f": 0.02, "narrow": 0.12, "arm_swing": 0.20, "elbow": 0.08, "swing_r": 0.5, "head": -0.03,
               "knee_l": (0.3, 1, 0), "knee_r": (-0.3, 1, 0), **arms}
    period = stride_period(st_walk, 1.54)
    base = idle_params(0.0, st_idle)

    def slash(backhand):
        sd = -1 if backhand else 1

        def fn(r, t):
            # Armé bref (18 %), balayage franc jusqu'à 42 % : la lame traverse vite, dans un sens puis dans l'autre.
            wind = keys(t, [(0, 0), (0.18, 1), (0.30, 0.5), (0.42, 0), (1, 0)])
            hit = keys(t, [(0, 0), (0.22, 0), (0.42, 1), (0.60, 0.8), (0.82, 0.2), (1, 0)])
            p = blend(base, base, 0)
            p["hip"] = (base["hip"][0], -0.04 * wind + 0.12 * hit, base["hip"][2] - 0.04 * hit)
            p["pelvis"] = (0.0, 0.0, sd * (-0.30 * wind + 0.30 * hit))
            p["spine"] = (base["spine"][0] - 0.08 * wind + 0.20 * hit, sd * (0.08 * wind - 0.08 * hit), sd * (-0.50 * wind + 0.55 * hit))
            p["head"] = (0.04 * hit, 0.0, sd * (0.35 * wind - 0.40 * hit))
            rest = arms["hang_r"]
            if backhand:
                path = [rest, (0.40, 0.08, 0.12), (0.28, 0.40, 0.10), (-0.12, 0.56, 0.0), (-0.40, 0.28, -0.10), rest]
            else:
                path = [rest, (-0.12, -0.08, 0.32), (0.02, 0.30, 0.22), (0.30, 0.52, -0.22), (0.42, 0.28, -0.44), rest]
            times = (0.0, 0.18, 0.30, 0.42, 0.60, 1.0)
            off = tuple(keys(t, list(zip(times, [pt[i] for pt in path]))) for i in range(3))
            k = smooth(0, 0.15, t) * (1 - smooth(0.75, 1, t))
            p["hands"] = {"r": {"off": off, "from_rest": False, "pole": (-0.7, -0.5, 0.5 * wind - 0.4)},
                          "l": {"off": tuple(mix(a, b, k) for a, b in zip(arms["hang_l"], (0.26, 0.15 - 0.25 * hit, -0.28))), "from_rest": False}}
            bp.pose(p)
        return fn

    sword = weapon_dir(rig, "Epee_Acier", "r_hand")

    def death(r, t):
        p = death_params(t, base, {"dir": -1, "lie_z": 0.20, "kneel": 0.30, "slide": 0.30, "tilt": 1.30, "legs": 0.30}, r)
        p["extra"] = lay_weapon(t, "r_hand", sword, (-0.9, 0.35, -0.05))
        bp.pose(p)

    print("CADENCE guerrier", round(period, 3))
    return [("Repos", 3.0, lambda r, t: bp.pose(idle_params(t, st_idle)), True),
            ("Marche", period, lambda r, t: bp.pose(walk_params(t, st_walk)), True),
            ("Coup_Droit", 1.0, slash(False), False), ("Revers", 1.0, slash(True), False), ("Mort", 1.75, death, False)]


def villager_clips(rig, bp):
    # Habitant sans métier (squelette posé par rig_habitant.py) : bras en A d'origine resserrés, cueillette à la main
    # pendant la récolte, coup porté de la main droite. L'outil acheté est fixé par le jeu dans la main droite,
    # dirigé au repos vers l'avant et le bas à 45° (TOOL_REST) ; pendant le coup, la main oriente ce manche.
    TOOL_REST = vec(0, 1, -1).normalized()
    rest = {s: (o.x, -o.y, o.z) for s, o in bp.arm_off0.items()}
    hands = {"hand_l": (-0.05, 0.02, 0.0), "hand_r": (0.05, 0.02, 0.0)}
    st_idle = {"lean": 0.04, "crouch": -0.015, "sway": 0.022, "head": -0.03, "breath": 0.04,
               "foot_l": (-0.035, 0.0, 0.0), "foot_r": (0.035, -0.02, 0.0), **hands}
    st_walk = {"stride": 0.78, "stance": 0.62, "lift": 0.10, "bob": 0.024, "sway": 0.028, "roll": 0.045, "yaw": 0.10,
               "lean": 0.07, "crouch": -0.03, "hip_f": 0.02, "narrow": 0.05, "arm_swing": 0.20, "elbow": 0.08, "head": -0.04, **hands}
    period = stride_period(st_walk, 1.40)
    base = idle_params(0.0, st_idle)

    def path(t, pts):
        return tuple(keys(t, [(a, b[i]) for a, b in pts]) for i in range(3))

    def unit(v):
        n = math.sqrt(sum(c * c for c in v)) or 1.0
        return tuple(c / n for c in v)

    def aim_tool(direction):
        """Main droite tournée pour que le manche suive `direction` (repère de la poitrine)."""
        def apply(rr):
            want = (rr.total(bp.chest) @ vec(*direction)).normalized()
            rr.set_world("r_hand", TOOL_REST.rotation_difference(want))
        return apply

    def work(r, t):
        # Cueillette à la main (avec ou sans outil acheté) : on se penche, la main droite cueille au sol devant,
        # tire la plante, puis la range dans la besace tenue par la main gauche contre la hanche.
        bend = keys(t, [(0, 0.35), (0.35, 1.0), (0.50, 1.0), (0.80, 0.35), (1, 0.35)])
        reach = keys(t, [(0, 0.0), (0.35, 1.0), (0.50, 1.0), (0.80, 0.0), (1, 0.0)])
        pull = keys(t, [(0, 0), (0.36, 0), (0.46, 1), (0.55, 0.6), (1, 0)])
        p = blend(base, base, 0)
        p["hip"] = (0.0, -0.08 * bend, -0.02 - 0.22 * bend)
        p["pelvis"] = (0.15 + 0.45 * bend, 0.0, 0.10 * reach)
        p["spine"] = (0.10 + 0.65 * bend - 0.08 * pull, 0.0, -0.12 * reach)
        p["neck"] = (0.0, 0.0, 0.0)
        p["head"] = (0.05 - 0.25 * bend, 0.0, -0.10 * reach)
        p["feet"] = {"l": {"off": (0.0, 0.05, 0.0), "pole": (0.35, 1, 0)}, "r": {"off": (0.0, -0.05, 0.0), "pole": (-0.35, 1, 0)}}

        def bag(rr):
            return rr.pos("hips") + rr.total("hips") @ vec(0.15, 0.17, -0.02)

        def pick(rr):
            ground = vec(-0.10, 0.45 - 0.04 * pull, 0.33 + 0.05 * pull)
            return bag(rr).lerp(ground, ease(reach))
        p["hands"] = {"l": {"at": lambda rr: bag(rr) + vec(0.02, 0.02, -0.04), "pole": (0.8, -0.5, -0.2)},
                      "r": {"at": pick, "pole": (-0.8, -0.4, -0.3)}}
        bp.pose(p)

    def strike(r, t):
        wind = keys(t, [(0, 0), (0.30, 1), (0.40, 0.4), (0.50, 0), (1, 0)])
        hit = keys(t, [(0, 0), (0.34, 0), (0.50, 1), (0.66, 0.8), (0.85, 0.15), (1, 0)])
        p = blend(base, base, 0)
        p["hip"] = (0.0, -0.04 * wind + 0.10 * hit, base["hip"][2] - 0.05 * hit)
        p["pelvis"] = (0.0, 0.0, -0.18 * wind + 0.18 * hit)
        p["spine"] = (base["spine"][0] - 0.12 * wind + 0.30 * hit, 0.0, -0.32 * wind + 0.32 * hit)
        p["head"] = (base["head"][0] + 0.06 * hit, 0.0, 0.15 * wind - 0.15 * hit)
        start = tuple(a + b for a, b in zip(rest["r"], hands["hand_r"]))
        T = (0.0, 0.30, 0.40, 0.50, 0.66, 1.0)
        rh = path(t, list(zip(T, [start, (-0.06, -0.10, 0.36), (0.0, 0.15, 0.30), (0.08, 0.42, -0.10), (0.10, 0.32, -0.32), start])))
        d = unit(path(t, list(zip(T, [(0, 1, -1), (0.1, -0.6, 1), (0, 0.2, 1), (0, 1, -0.3), (0, 0.6, -1), (0, 1, -1)]))))
        k = smooth(0, 0.15, t) * (1 - smooth(0.75, 1, t))
        left = tuple(a + b for a, b in zip(rest["l"], hands["hand_l"]))
        p["hands"] = {"r": {"off": rh, "from_rest": False, "pole": (-0.7, -0.5, 0.4 * wind - 0.3)},
                      "l": {"off": tuple(mix(a, b, k) for a, b in zip(left, (0.12, 0.28, -0.26))), "from_rest": False}}
        p["extra"] = aim_tool(d)
        bp.pose(p)

    def death(r, t):
        bp.pose(death_params(t, base, {"dir": 1, "lie_z": 0.20, "kneel": 0.26, "slide": 0.28, "tilt": 1.30, "legs": 0.55}, r))

    print("CADENCE habitant", round(period, 3))
    return [("Repos", 3.0, lambda r, t: bp.pose(idle_params(t, st_idle)), True),
            ("Marche", period, lambda r, t: bp.pose(walk_params(t, st_walk)), True),
            ("Travail", 1.8, work, True), ("Frappe", 1.0, strike, False), ("Mort", 1.75, death, False)]

LEGENDS = {
    "orcu": {"file": "orcu.glb", "roles": mixamo(), "clips": orcu_clips},
    "roccapina": {"file": "lion-roccapina.glb", "roles": mixamo(), "clips": roccapina_clips},
    "mazzeru": {"file": "mazzeru.glb", "roles": mixamo(), "clips": mazzeru_clips},
    "surpatore": {"file": "surpatore_vampire.glb", "roles": unreal(), "clips": surpatore_clips},
    "fullettu": {"file": "fullettu.glb", "roles": mixamo(), "clips": fullettu_clips},
    "lupu": {"file": "lupu_mannaru.glb", "roles": lupu_roles(), "clips": lupu_clips, "biped": {"spine": ("spine", "spine1")}},
    "diavule": {"file": "diavule.glb", "roles": mixamo(), "clips": diavule_clips, "keep": ["Invocation"]},
    "agriculteur": {"file": "agriculteur.glb", "roles": rigify(), "clips": farmer_clips, "biped": {"spine": ("spine", "spine1")}},
    "berger": {"file": "berger.glb", "roles": unreal(), "clips": shepherd_clips},
    "chasseur": {"file": "chasseur.glb", "roles": rigify(), "clips": hunter_clips, "biped": {"spine": ("spine", "spine1")},
                 "carry": ["bow", "bowstring", "arrow"]},
    "ravageur": {"file": "ravageur.glb", "roles": unreal(), "clips": ravager_clips},
    "guerrier": {"file": "guerrier.glb", "roles": rigify(), "clips": warrior_clips, "biped": {"spine": ("spine", "spine1")}},
    "habitant": {"file": "habitant.glb", "roles": {**rigify(), "l_toe": "toe.L", "r_toe": "toe.R"}, "clips": villager_clips,
                 "biped": {"spine": ("spine", "spine1")}},
}


# ---------------------------------------------------------------------------- traitement
def process(kind, write=True, out_dir=None):
    spec = LEGENDS[kind]
    path = ROOT / "assets" / "models" / spec["file"]
    source = path.read_bytes()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    bpy.ops.import_scene.gltf(filepath=str(path))
    obj = next(o for o in scene.objects if o.type == "ARMATURE")
    keep = set(spec.get("keep", ()))
    carried = {}
    if obj.animation_data:
        obj.animation_data.action = None
        for track in list(obj.animation_data.nla_tracks):
            obj.animation_data.nla_tracks.remove(track)
    if spec.get("carry"):
        for action in bpy.data.actions:
            carried[action.name] = sample_original(obj, action, spec["carry"])
    for action in list(bpy.data.actions):
        if action.name not in keep:
            bpy.data.actions.remove(action)
    for action in list(bpy.data.actions):   # clips conservés tels quels (ex. invocation du Diavule)
        track = obj.animation_data.nla_tracks.new(); track.name = action.name
        track.strips.new(action.name, int(action.frame_range[0]), action); track.mute = True
    rig = Rig(obj, spec["roles"], spec.get("root", "hips"))
    bp = Biped(rig, spec["roles"], **spec.get("biped", {}))
    report = {}
    for name, duration, fn, loop in spec["clips"](rig, bp):
        action, frames = bake(obj, rig, name, duration, fn, loop, ground=(name == "Mort"), carry=carried.get(name))
        report[name] = {"duration": duration, "frames": frames, "loop": loop}
    obj.animation_data.action = bpy.data.actions.get("Repos") or bpy.data.actions[0]
    scene.frame_set(0)
    out = Path(out_dir) / spec["file"] if out_dir else path
    tmp = out.with_suffix(".tmp.glb")
    bpy.ops.export_scene.gltf(filepath=str(tmp), export_format="GLB", export_animations=True, export_animation_mode="ACTIONS",
                              export_frame_range=False, export_force_sampling=True, export_nla_strips=True, export_extras=True,
                              export_cameras=False, export_lights=False, export_image_format="AUTO")
    data, images = preserve_images(source, tmp.read_bytes())
    tmp.unlink()
    if out_dir:
        out.write_bytes(data)
    elif write:
        backup = ROOT / "eredita3D" / "exports" / (path.stem + ".avant-v2.glb")
        backup.parent.mkdir(parents=True, exist_ok=True)
        if not backup.exists():
            backup.write_bytes(source)
        out.write_bytes(data)
    print("ANIME", kind, json.dumps({"out": str(out), "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(), "clips": report}), flush=True)


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    write = "--no-write" not in args
    out_dir = next((a.split("=", 1)[1] for a in args if a.startswith("--out=")), None)
    kinds = [a for a in args if not a.startswith("--")] or list(LEGENDS)
    for kind in kinds:
        process(kind, write, out_dir)


if __name__ == "__main__":
    main()
