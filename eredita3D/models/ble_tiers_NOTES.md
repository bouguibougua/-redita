# Blé — trois niveaux visuels

- T1 : `ble_petit.blend` — 3 rangées, 15 plants, 1 788 triangles.
- T2 : `ble_moyen.blend` — 5 rangées, 35 plants, 4 080 triangles.
- T3 : `ble_grand.blend` — 7 rangées, 63 plants, 7 284 triangles.

Même parcelle ronde de 0,60 unité de diamètre ; hauteur progressive. Chaque modèle utilise deux matériaux opaques avec couleurs de sommets, sans texture externe. Les géométries sont partagées en jeu et les matériaux restent propres à chaque instance.

Régénérer avec `npm run assets:ble` (Blender local + Chrome pour l’encodage WebP). Le script source est `eredita3D/scripts/create_ble.py`. Les sprites sont rendus à la même échelle et conservent leur transparence. Aucun prix, rendement, PV ni prérequis de culture n’est modifié. Les anciennes ressources V1 restent conservées pour compatibilité.

## Parcelle ronde — 23 novembre 2026

Le socle carré a été remplacé par un disque de 0,60 unité de diamètre (rayon 0,30), qui remplit exactement la pastille ronde du slot sans déborder sur sa bordure de pierres en version PC. Les sillons, tous les 6 cm, sont coupés au cercle et les rangs de blé les suivent (16, 36 et 56 plants selon le niveau). Le module commun est `eredita3D/scripts/round_plot.py`. Le script vérifie que l’emprise reste dans ce disque. Prix, rendement, PV et règles restent inchangés.
