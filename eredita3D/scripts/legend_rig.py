"""Outils d'animation des légendes (Blender) : cinématique directe/inverse et courbes de mouvement.

Conventions (repère du personnage dans Blender) : avant F = -Y, gauche L = +X, haut U = +Z.
Chaque os porte une rotation « monde au repos » Qw (rotation autour d'axes du monde, appliquée
dans le repère de repos de l'os) ; la cinématique directe compose ces rotations le long de la
hiérarchie, comme Blender. Les jambes et les bras se placent par cinématique inverse à deux os
(plan du membre orienté par un pôle : genou devant, coude derrière), les pieds restent plantés.
"""
import math
from mathutils import Vector, Quaternion

F = Vector((0, -1, 0))
L = Vector((1, 0, 0))
U = Vector((0, 0, 1))


# ---------------------------------------------------------------------------- courbes
def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def smooth(a, b, x):
    t = clamp((x - a) / (b - a)) if b != a else (1.0 if x >= b else 0.0)
    return t * t * (3 - 2 * t)


def ease(t):
    t = clamp(t)
    return t * t * t * (t * (t * 6 - 15) + 10)


def mix(a, b, t):
    return a + (b - a) * t


def wave(t, cycles=1.0, phase=0.0):
    return math.sin(2 * math.pi * (cycles * t + phase))


def keys(t, points, loop=False, shape="ease"):
    """Valeur interpolée entre clés (instant normalisé, valeur). Segments adoucis (attaques, chutes)
    ou spline de Catmull-Rom (`shape="spline"`) pour les gestes fluides ; `loop` raccorde la fin au début."""
    pts = sorted(points)
    if loop:
        t = t % 1.0
        if pts[0][0] > 0 or pts[-1][0] < 1:
            pts = [(pts[-1][0] - 1, pts[-1][1])] + pts + [(pts[0][0] + 1, pts[0][1])]
    if t <= pts[0][0]:
        return pts[0][1]
    if t >= pts[-1][0]:
        return pts[-1][1]
    for i in range(len(pts) - 1):
        (t0, v0), (t1, v1) = pts[i], pts[i + 1]
        if t0 <= t <= t1:
            u = (t - t0) / (t1 - t0) if t1 > t0 else 1.0
            if shape == "spline":
                vm = pts[i - 1][1] if i > 0 else v0
                vp = pts[i + 2][1] if i + 2 < len(pts) else v1
                return 0.5 * ((2 * v0) + (-vm + v1) * u + (2 * vm - 5 * v0 + 4 * v1 - vp) * u * u + (-vm + 3 * v0 - 3 * v1 + vp) * u * u * u)
            if shape == "linear":
                return mix(v0, v1, u)
            return mix(v0, v1, ease(u))
    return pts[-1][1]


def rot(axis, angle):
    axis = Vector(axis)
    if axis.length < 1e-9 or abs(angle) < 1e-12:
        return Quaternion()
    return Quaternion(axis.normalized(), angle)


# ---------------------------------------------------------------------------- squelette
class Rig:
    def __init__(self, obj, roles, root_role="hips"):
        self.obj = obj
        self.M3 = obj.matrix_world.to_3x3()
        self.scale = obj.matrix_world.to_scale()[0]
        self.bones = list(obj.pose.bones)
        depth = {}
        for pb in self.bones:
            d, p = 0, pb.parent
            while p:
                d, p = d + 1, p.parent
            depth[pb.name] = d
        self.bones.sort(key=lambda pb: depth[pb.name])
        for pb in self.bones:
            pb.rotation_mode = "QUATERNION"
        self.parent = {pb.name: (pb.parent.name if pb.parent else None) for pb in self.bones}
        Mw = obj.matrix_world
        self.H0 = {pb.name: Mw @ pb.bone.head_local for pb in self.bones}
        self.T0 = {pb.name: Mw @ pb.bone.tail_local for pb in self.bones}
        self.Bq = {pb.name: (self.M3 @ pb.bone.matrix_local.to_3x3()).normalized().to_quaternion() for pb in self.bones}
        self.role = {k: v for k, v in roles.items() if v in obj.pose.bones}
        self.root = self.role[root_role]
        self.reset()

    def n(self, role):
        return self.role.get(role, role)

    def has(self, role):
        return self.n(role) in self.H0

    lift = 0.0   # rehaussement du bassin imposé par le contrôle du sol (morts)

    def reset(self):
        self.Qw = {pb.name: Quaternion() for pb in self.bones}
        self.T = Vector()
        self._fk = None

    # --- rotations « monde au repos »
    def turn(self, role, axis, angle):
        name = self.n(role)
        if name in self.Qw and abs(angle) > 1e-12:
            self.Qw[name] = self.Qw[name] @ rot(axis, angle)
            self._fk = None

    def pitch(self, role, a):      # + : haut de l'os vers l'avant (os montant), extrémité vers l'arrière (os descendant)
        self.turn(role, L, a)

    def roll(self, role, a):       # + : haut de l'os vers la droite du personnage
        self.turn(role, F, a)

    def yaw(self, role, a):        # + : tourne vers la gauche du personnage
        self.turn(role, U, a)

    def move(self, delta):
        self.T += Vector(delta)
        self._fk = None

    # --- cinématique directe
    def fk(self):
        if self._fk is None:
            R, P = {}, {}
            for pb in self.bones:
                name, par = pb.name, self.parent[pb.name]
                if par is None:
                    R[name] = self.Qw[name]
                    P[name] = self.H0[name] + (self.T if name == self.root else Vector())
                else:
                    R[name] = R[par] @ self.Qw[name]
                    P[name] = P[par] + R[par] @ (self.H0[name] - self.H0[par])
                    if name == self.root:
                        P[name] = P[name] + self.T
            self._fk = (R, P)
        return self._fk

    def pos(self, role):
        return self.fk()[1][self.n(role)].copy()

    def total(self, role):
        return self.fk()[0][self.n(role)].copy()

    def parent_total(self, role):
        par = self.parent[self.n(role)]
        return self.total(par) if par else Quaternion()

    def set_world(self, role, R_desired):
        """Oriente l'os : rotation totale (par rapport au repos) imposée dans le monde."""
        name = self.n(role)
        if name not in self.Qw:
            return
        self.Qw[name] = self.parent_total(name).inverted() @ R_desired
        self._fk = None

    def frame(self, role):
        """Repère courant (avant, gauche, haut) porté par un os du tronc."""
        R = self.total(role)
        return R @ F, R @ L, R @ U

    # --- cinématique inverse à deux os
    def ik(self, upper, lower, end, target, pole, hinge_pole=None, end_world=None, stretch=0.999):
        a, b, c = self.n(upper), self.n(lower), self.n(end)
        if not all(x in self.H0 for x in (a, b, c)):
            return
        u0 = self.H0[b] - self.H0[a]
        v0 = self.H0[c] - self.H0[b]
        L1, L2 = u0.length, v0.length
        Rp = self.parent_total(a)
        Pa = self.pos(a)
        d = Vector(target) - Pa
        D = clamp(d.length, abs(L1 - L2) + 1e-4, (L1 + L2) * stretch)
        nvec = d.normalized() if d.length > 1e-9 else (Rp @ (u0 + v0)).normalized()
        pole = Vector(pole)
        m = pole - nvec * pole.dot(nvec)
        if m.length < 1e-6:
            m = (Rp @ u0).cross(nvec).cross(nvec)
        m.normalize()
        cosA = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1.0, 1.0)
        sinA = math.sqrt(max(0.0, 1 - cosA * cosA))
        K = Pa + L1 * (cosA * nvec + sinA * m)
        E = Pa + nvec * D
        upper_dir = (K - Pa).normalized()
        W1 = (Rp @ u0).normalized().rotation_difference(upper_dir)
        R1 = W1 @ Rp
        # Torsion : le plan du membre au repos (os + pôle de repos) s'aligne sur le plan résolu.
        rest_pole = Vector(hinge_pole) if hinge_pole is not None else pole
        u0d = u0.normalized()
        p0 = rest_pole - u0d * rest_pole.dot(u0d)
        if p0.length > 1e-6:
            n0 = (R1 @ u0d.cross(p0.normalized())).normalized()
            n1 = upper_dir.cross(m)
            n1 = (n1 - upper_dir * n1.dot(upper_dir))
            if n1.length > 1e-6:
                n1.normalize()
                n0 = (n0 - upper_dir * n0.dot(upper_dir)).normalized()
                angle = math.atan2(upper_dir.dot(n0.cross(n1)), clamp(n0.dot(n1), -1, 1))
                R1 = rot(upper_dir, angle) @ R1
        self.Qw[a] = Rp.inverted() @ R1
        W2 = (R1 @ v0).normalized().rotation_difference((E - K).normalized())
        R2 = W2 @ R1
        self.Qw[b] = R1.inverted() @ R2
        if end_world is not None:
            self.Qw[c] = R2.inverted() @ end_world
        self._fk = None

    # --- écriture des clés
    def apply(self):
        for pb in self.bones:
            name = pb.name
            B = self.Bq[name]
            q = B.inverted() @ self.Qw[name] @ B
            pb.rotation_quaternion = q
            pb.location = (0, 0, 0)
            pb.scale = (1, 1, 1)
        root = self.obj.pose.bones[self.root]
        parent = self.parent[self.root]
        Rp = self.total(parent) if parent else Quaternion()
        local = self.Bq[self.root].inverted() @ (Rp.inverted() @ self.T)
        root.location = local / self.scale


# ---------------------------------------------------------------------------- pied et sol
class Foot:
    """Pied planté : cheville placée d'après un pivot au sol (talon ou plante) et une inclinaison."""

    def __init__(self, rig, foot_role, toe_role=None):
        self.rig = rig
        self.foot, self.toe = foot_role, toe_role
        self.ankle0 = rig.H0[rig.n(foot_role)].copy()
        if toe_role and rig.has(toe_role):
            self.ball0 = rig.H0[rig.n(toe_role)].copy()
        else:
            self.ball0 = rig.T0[rig.n(foot_role)].copy()
        self.ball0.z = max(self.ball0.z, 0.0)
        flat = Vector((self.ball0.x - self.ankle0.x, self.ball0.y - self.ankle0.y, 0))
        self.dir0 = flat.normalized() if flat.length > 1e-6 else F.copy()
        self.length = flat.length
        self.heel0 = Vector((self.ankle0.x, self.ankle0.y, 0)) - self.dir0 * (0.35 * self.length)
        self.side0 = self.dir0.cross(U).normalized()

    def place(self, offset=(0, 0, 0), pitch=0.0, yaw=0.0, lift=0.0):
        """Cheville et orientation du pied. offset : déplacement depuis la place de repos ;
        pitch > 0 : pointe levée (pivot talon), < 0 : talon levé (pivot plante) ; yaw autour de la cheville."""
        rp = rot(self.side0, pitch)
        pivot = self.heel0 if pitch >= 0 else self.ball0
        ankle = pivot + rp @ (self.ankle0 - pivot)
        ankle = ankle + Vector(offset) + Vector((0, 0, lift))
        return ankle, rot(U, yaw) @ rp, rot(U, yaw)


# ---------------------------------------------------------------------------- bipède
def _rest_pole(rig, a, b, c, default):
    A, B, C = rig.H0[rig.n(a)], rig.H0[rig.n(b)], rig.H0[rig.n(c)]
    line = C - A
    if line.length < 1e-6:
        return Vector(default)
    t = (B - A).dot(line) / line.length_squared
    off = B - (A + line * t)
    return off.normalized() if off.length > 0.03 * line.length else Vector(default)


def vec(x=0.0, f=0.0, z=0.0):
    """Vecteur dans le repère du personnage : x vers la gauche, f vers l'avant, z vers le haut."""
    return L * x + F * f + U * z


class Biped:
    """Pose d'un bipède à partir de paramètres lisibles (bassin, colonne, tête, pieds, mains)."""

    def __init__(self, rig, roles, spine=("spine", "spine1", "spine2"), arm_pole=(0, 1, -0.4), leg_pole=(0, -1, 0)):
        self.rig = rig
        self.spine = [s for s in spine if rig.has(s)]
        self.feet = {s: Foot(rig, f"{s}_foot", f"{s}_toe") for s in ("l", "r")}
        self.leg_rest_pole = {s: _rest_pole(rig, f"{s}_thigh", f"{s}_shin", f"{s}_foot", leg_pole) for s in ("l", "r")}
        self.arm_rest_pole = {s: _rest_pole(rig, f"{s}_arm", f"{s}_forearm", f"{s}_hand", arm_pole) for s in ("l", "r")}
        self.arm_off0 = {s: rig.H0[rig.n(f"{s}_hand")] - rig.H0[rig.n(f"{s}_arm")] for s in ("l", "r")}
        self.chest = self.spine[-1] if self.spine else "hips"

    def pose(self, p):
        r = self.rig
        hx, hf, hz = p.get("hip", (0, 0, 0))
        r.move(vec(hx, hf, hz + r.lift))
        pp, pr, py = p.get("pelvis", (0, 0, 0))
        r.yaw("hips", py); r.roll("hips", pr); r.pitch("hips", pp)
        spine = p.get("spine", (0, 0, 0))
        parts = p.get("spine_parts") or [spine] * len(self.spine)
        share = 1.0 / max(1, len(self.spine)) if not p.get("spine_parts") else 1.0
        for name, (sp, sr, sy) in zip(self.spine, parts):
            r.yaw(name, sy * share); r.roll(name, sr * share); r.pitch(name, sp * share)
        for role in ("neck", "head"):
            a, b, c = p.get(role, (0, 0, 0))
            r.yaw(role, c); r.roll(role, b); r.pitch(role, a)
        for s in ("l", "r"):
            cp, cr, cy = p.get("clav", {}).get(s, (0, 0, 0))
            r.yaw(f"{s}_shoulder", cy); r.roll(f"{s}_shoulder", cr); r.pitch(f"{s}_shoulder", cp)
        if "tail" in p:
            for i, (tp, tr, ty) in enumerate(p["tail"]):
                role = f"tail{i + 1}"
                r.yaw(role, ty); r.roll(role, tr); r.pitch(role, tp)
        # Jambes : pieds plantés par cinématique inverse.
        for s, foot in self.feet.items():
            spec = p.get("feet", {}).get(s, {})
            ankle, q, qflat = foot.place(vec(*spec.get("off", (0, 0, 0))), spec.get("pitch", 0.0), spec.get("yaw", 0.0), spec.get("lift", 0.0) + r.lift)
            pole = vec(*spec.get("pole", (0, 1, 0)))
            r.ik(f"{s}_thigh", f"{s}_shin", f"{s}_foot", ankle, pole, hinge_pole=self.leg_rest_pole[s], end_world=q)
            if r.has(f"{s}_toe"):
                r.set_world(f"{s}_toe", qflat if spec.get("pitch", 0.0) < 0 else q)
        # Bras : mains placées dans le repère de la poitrine.
        Rc = r.total(self.chest)
        for s in ("l", "r"):
            spec = p.get("hands", {}).get(s)
            if spec is None:
                continue
            shoulder = r.pos(f"{s}_arm")
            body = spec.get("frame") == "body"
            if "at" in spec:
                target = Vector(spec["at"](r) if callable(spec["at"]) else spec["at"])
            elif "world" in spec:
                target = Vector(spec["world"])
            else:
                base = self.arm_off0[s] if spec.get("from_rest", True) else Vector()
                offset = base + vec(*spec.get("off", (0, 0, 0)))
                target = shoulder + (offset if body else Rc @ offset)
            pole_local = vec(*spec.get("pole", (0.25 if s == "l" else -0.25, -1, -0.3)))
            pole = pole_local if body or "at" in spec else Rc @ pole_local
            hand = spec.get("hand")
            end = None
            if hand is not None:
                hp, hr, hy = hand
                end = Rc @ rot(U, hy) @ rot(F, hr) @ rot(L, hp)
            r.ik(f"{s}_arm", f"{s}_forearm", f"{s}_hand", target, pole, hinge_pole=self.arm_rest_pole[s], end_world=end)
            if hand is None and spec.get("relax", 0.0):
                r.pitch(f"{s}_hand", spec["relax"])
        extra = p.get("extra")
        if extra:
            extra(r)
