"""Emprise ronde commune aux cultures et aux élevages du plateau.

Les slots du jeu sont des pastilles rondes (rayon 0,35 au sommet) ; en version PC, une bordure
de pierres sèches en occupe le pourtour à partir de 0,31 environ. Le socle des modèles est donc
un disque de 0,30 de rayon : il remplit la pastille sans déborder sur les pierres, ni en dehors.
Aucune dépendance à bpy : les fonctions renvoient des sommets et des faces.
"""
import math

SOIL_RADIUS = .30    # socle de terre ou d'enclos
FENCE_RADIUS = .286  # axe de la clôture ronde des élevages (piquets et portillon compris : < 0,30)
INNER_RADIUS = .25   # plantes, cailloux et mobilier restent à l'intérieur


def disc(radius=SOIL_RADIUS, height=.018, bevel=.008, segments=56):
    """Socle cylindrique au bord adouci : plein rayon au sol, dessus légèrement rentré."""
    n = segments
    rings = ((0, radius), (height * .6, radius), (height, radius - bevel))
    vertices = [(r * math.cos(i * math.tau / n), r * math.sin(i * math.tau / n), z) for z, r in rings for i in range(n)]
    faces = [tuple(reversed(range(n))), tuple(range(2 * n, 3 * n))]
    for ring in range(2):
        faces += [(ring * n + i, ring * n + (i + 1) % n, (ring + 1) * n + (i + 1) % n, (ring + 1) * n + i) for i in range(n)]
    return vertices, faces


def scatter(rng, radius=INNER_RADIUS):
    """Point uniforme dans le disque (et non dans le carré qui l'entoure)."""
    angle, distance = rng.uniform(0, math.tau), radius * math.sqrt(rng.random())
    return distance * math.cos(angle), distance * math.sin(angle)


def chord(x, radius):
    """Demi-longueur de la corde du cercle à l'abscisse x (0 hors du cercle)."""
    return math.sqrt(max(0.0, radius * radius - x * x))


def ring_points(radius, z, segments=48, start=0.0, end=math.tau):
    """Points d'un arc de cercle horizontal (fermé si l'arc fait un tour complet)."""
    closed = abs(end - start - math.tau) < 1e-9
    count = segments if closed else segments + 1
    points = [(radius * math.cos(start + (end - start) * i / segments), radius * math.sin(start + (end - start) * i / segments), z)
              for i in range(count)]
    return points + [points[0]] if closed else points


def outside(vertices, radius):
    """Distance horizontale maximale au centre, pour les contrôles d'emprise."""
    return max(math.hypot(x, y) for x, y, _ in vertices) - radius
