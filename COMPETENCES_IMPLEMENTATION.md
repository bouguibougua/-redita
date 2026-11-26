# Compétences — état de l'implémentation

Mis à jour le 24 novembre 2026, après la **validation définitive de sept mécaniques** par le concepteur
(Chasse +, Last Stand, Rage, Défenseur, Héritage, Défense à distance, Réincarnation).
Les règles font foi dans `GAME_DESIGN.md` (section « Arbre de compétences et équipement ») ;
ce fichier décrit comment elles sont branchées dans le code.

## Sources

- **Registre central** : `js/competences-data.js` (`competenceSkills`). Noms, descriptions, prix et
  lignes d'évolution affichés dans les popups de l'arbre.
- **Raccordement** : `js/competences-match.js`, tableau `effects`. Chaque compétence y liste ses clés de
  bonus. Les nombres de la ligne du rang (`bonuses`) sont lus dans l'ordre et donnent ces clés : le texte
  affiché et la valeur jouée viennent donc de la même source. Exemple : « +6 % par coup, max 10 cumuls »
  donne `rage = 0,06` et `rageMaxStacks = 10`. Une compétence absente du tableau affiche « Effet en partie
  à préciser ».
- **Profil** : `js/competences-profile.js` (sauvegarde locale `eredita-player-v5` : niveaux, équipement,
  réserves, récompenses déjà créditées). Depuis le 26 novembre 2026, l’Étoile du destin
  (`js/star-opening-profile.js`) verse aussi des poussières **neutres** dans ce solde (clés
  `etoile:<ouverture>:poussieres` dans `claimedRewards`) et range `destinyStars` et `legendCollection`
  dans la même sauvegarde. Voir GAME_DESIGN.md §96.
- **Réglages spatiaux et visuels** : `Config.competences` dans `js/config.js` (marqués TEMP_BALANCE_VALUE).
- **Tests** : `tests/competences-mechanics.test.js` (mécaniques), `tests/competences-match.test.js`
  (application du profil), `tests/competences-browser.test.js` (arbre et popups).

## Les 64 compétences

Code = branche + rang dans la branche (ATQ Attaque, DEF Défense, MAL Maléfice, BEN Bénéfice) ;
identifiant = clé du registre. « Raccordée » : effet joué en partie. « À préciser » : la fiche existe
dans l'arbre mais aucun effet n'est encore branché.

| Code | Id | Nom (registre) | État | Clés de bonus | Prix (poussières) |
|---|---|---|---|---|---|
| ATQ-01 | `0-0` | attaque + | Raccordée | `troopDamage` | 25 / 50 / 75 |
| ATQ-02 | `0-1` | PV plus | Raccordée | `residentHp` | 25 / 50 / 75 |
| ATQ-03 | `0-2` | vitesse + | Raccordée | `residentSpeed` | 25 / 50 / 75 |
| ATQ-04 | `0-3` | critique | Raccordée | `criticalChance` | 100 / 200 / 300 |
| ATQ-05 | `0-4` | fidel compagnon | Raccordée | `dogStats` | 50 / 100 / 150 |
| ATQ-06 | `0-5` | petit buldozer | Raccordée | `boarStats` | 50 / 100 / 150 |
| ATQ-07 | `0-6` | massacreur | À préciser | — | 50 / 100 / 150 |
| ATQ-08 | `0-7` | first strik | Raccordée | `firstHitRatio` | 150 / 300 / 450 |
| ATQ-09 | `0-8` | priere offensive | Raccordée | `legendAttackWeight` | 75 / 150 / 225 |
| ATQ-10 | `0-9` | sniper | Raccordée | `archerRange` | 75 / 150 / 225 |
| ATQ-11 | `0-10` | affamer | Raccordée | `ravagerSpeed` | 75 / 150 / 225 |
| ATQ-12 | `0-11` | artisanat + | Raccordée | `artisanHp`, `artisanDamage` | 200 / 400 / 600 |
| ATQ-13 | `0-12` | outils + | À préciser | — | 100 / 200 / 300 |
| ATQ-14 | `0-13` | age de pierre | À préciser | — | 100 / 200 / 300 |
| ATQ-15 | `0-14` | legende offensif | À préciser | — | 100 / 200 / 300 |
| ATQ-16 | `0-15` | rage | Validée 24/11 · raccordée | `rage`, `rageMaxStacks` | 250 / 500 / 750 |
| DEF-01 | `1-0` | batiment + | Raccordée | `buildingHp` | 25 / 50 / 75 |
| DEF-02 | `1-1` | mepart + | Raccordée | `rampartHp` | 25 / 50 / 75 |
| DEF-03 | `1-2` | champ + | Raccordée | `cropHp` | 25 / 50 / 75 |
| DEF-04 | `1-3` | immortel | Raccordée | `survivalChance` | 100 / 200 / 300 |
| DEF-05 | `1-4` | deffenseur | Validée 24/11 · raccordée | `defenderLimit` | 50 / 100 / 150 |
| DEF-06 | `1-5` | instinc de survie | À préciser | — | 50 / 100 / 150 |
| DEF-07 | `1-6` | piege + | À préciser | — | 50 / 100 / 150 |
| DEF-08 | `1-7` | last stand | Validée 24/11 · raccordée | `lastStandReduction`, `lastStandThreshold` | 150 / 300 / 450 |
| DEF-09 | `1-8` | priere deffensive | Raccordée | `legendDefenseWeight` | 75 / 150 / 225 |
| DEF-10 | `1-9` | champ épineut | Raccordée | `economicThorns` | 75 / 150 / 225 |
| DEF-11 | `1-10` | tortu | À préciser | — | 75 / 150 / 225 |
| DEF-12 | `1-11` | deffence a distance | Validée 24/11 · raccordée | `towerInterval`, `towerDamage` | 200 / 400 / 600 |
| DEF-13 | `1-12` | armure + | À préciser | — | 100 / 200 / 300 |
| DEF-14 | `1-13` | bien équiper | Raccordée | `leatherChance` | 100 / 200 / 300 |
| DEF-15 | `1-14` | legende deffensif | À préciser | — | 100 / 200 / 300 |
| DEF-16 | `1-15` | indesctuctible | Raccordée | `villageRepair` | 250 / 500 / 750 |
| MAL-01 | `2-0` | plaine + | À préciser | — | 25 / 50 / 75 |
| MAL-02 | `2-1` | litoral + | À préciser | — | 25 / 50 / 75 |
| MAL-03 | `2-2` | montagne + | À préciser | — | 25 / 50 / 75 |
| MAL-04 | `2-3` | depart booster | Raccordée | `openingHarvestDuration` | 100 / 200 / 300 |
| MAL-05 | `2-4` | en terre inconu | À préciser | — | 50 / 100 / 150 |
| MAL-06 | `2-5` | eritage | Validée 24/11 · raccordée | `heritageHeal` | 50 / 100 / 150 |
| MAL-07 | `2-6` | vempirisme | Raccordée | `healOnKill` | 50 / 100 / 150 |
| MAL-08 | `2-7` | mauvais presage | À préciser | — | 150 / 300 / 450 |
| MAL-09 | `2-8` | priere malefique | Raccordée | `legendEnchantmentWeight` | 75 / 150 / 225 |
| MAL-10 | `2-9` | alte | Raccordée | `idleHealing`, `idleHealingInterval` | 75 / 150 / 225 |
| MAL-11 | `2-10` | noffrage | À préciser | — | 75 / 150 / 225 |
| MAL-12 | `2-11` | Légende rapide | Raccordée | `legendIntervalReduction` | 200 / 400 / 600 |
| MAL-13 | `2-12` | reincarnation | Validée 24/11 · raccordée | `reincarnationDust` | 100 / 200 / 300 |
| MAL-14 | `2-13` | mort lucratif | À préciser | — | 100 / 200 / 300 |
| MAL-15 | `2-14` | legende corompu | À préciser | — | 100 / 200 / 300 |
| MAL-16 | `2-15` | au coté des legendes | À préciser | — | 250 / 500 / 750 |
| BEN-01 | `3-0` | récolte + | Raccordée | `cropYield` | 25 / 50 / 75 |
| BEN-02 | `3-1` | elevage + | Raccordée | `livestockYield` | 25 / 50 / 75 |
| BEN-03 | `3-2` | chasse + | Validée 24/11 · raccordée | `huntBonusMin`, `huntBonusMax` | 25 / 50 / 75 |
| BEN-04 | `3-3` | bon départ | À préciser | — | 100 / 200 / 300 |
| BEN-05 | `3-4` | champ pas cher | Raccordée | `cropDiscount` | 50 / 100 / 150 |
| BEN-06 | `3-5` | elevage pas cher | Raccordée | `enclosureDiscount` | 50 / 100 / 150 |
| BEN-07 | `3-6` | fillet + | À préciser | — | 50 / 100 / 150 |
| BEN-08 | `3-7` | geste commercial | Raccordée | `shopDiscount` | 150 / 300 / 450 |
| BEN-09 | `3-8` | priere benefique | Raccordée | `legendUtilityWeight` | 75 / 150 / 225 |
| BEN-10 | `3-9` | tetu comme une mul | Raccordée | `donkeyMultiplier` | 75 / 150 / 225 |
| BEN-11 | `3-10` | inflation | Raccordée | `saleBonus` | 75 / 150 / 225 |
| BEN-12 | `3-11` | ingénieureri | Raccordée | `constructionDiscount` | 200 / 400 / 600 |
| BEN-13 | `3-12` | surpopulation | À préciser | — | 100 / 200 / 300 |
| BEN-14 | `3-13` | tacticien | À préciser | — | 100 / 200 / 300 |
| BEN-15 | `3-14` | legende benefique | À préciser | — | 100 / 200 / 300 |
| BEN-16 | `3-15` | noble victoire | À préciser | — | 250 / 500 / 750 |

Bilan : 40 compétences raccordées (dont les 7 validées ci-dessous), 24 à préciser.

## Décisions validées le 24 novembre 2026

### BEN-03 — Chasse + (`3-2`)
- Rangs : +0–2, +1–3, +2–4 ressources, bornes comprises. Clés `huntBonusMin`, `huntBonusMax`.
- `CompetenceMatch.huntBonus(village)` tire un entier ; il est appelé à **chaque récolte** de
  `updateFishing` (poisson) et `updateHunting` (viande) dans `js/economy.js`. Le bonus s'ajoute à la
  récolte normale, dans `village.resources`, et n'est appelé nulle part ailleurs (ni agriculture ni élevage).
- Autorité : la simulation ne tourne que chez l'hôte (ou en solo/local) ; l'invité reçoit l'état.

### DEF-08 — Last Stand (`1-7`)
- Rangs : −10 / −20 / −30 % de dégâts reçus sous 50 % des PV. Clés `lastStandReduction`, `lastStandThreshold`.
- `CompetenceMatch.incomingDamage(state, cible, dégâts)` : réduction si `PV < PVmax × 0,5` (strictement).
- Appelée dans la file de dégâts de `E.Combat.update` **avant** la vérification de mort et le tirage
  d'Immortel, et dans `BadOmen.hit` (flèches de Mazzeru) pour les troupes. Recalculée à chaque coup :
  elle disparaît dès 50 % et se réactive ensuite.

### ATQ-16 — Rage (`0-15`)
- Rangs : +2 / +4 / +6 % par coup, maximum 10 cumuls. Clés `rage`, `rageMaxStacks`.
- `queueAttack` (`js/combat.js`) : compteur propre à chaque troupe (`competenceTarget`,
  `competenceStreak`, `rageStacks`). Après chaque coup sur la même cible :
  intervalle = intervalle normal / (1 + min(coups, 10) × bonus).
- Changement de cible ou cible morte : compteur remis à zéro, et le premier coup sur la nouvelle cible
  attend l'intervalle **normal** compté depuis le dernier coup (`rageLastAttackAt`). Mort de la troupe ou
  fin de partie : l'unité et son compteur disparaissent.
- Seuls les coups portés via `queueAttack` comptent ; épines, riposte du village, soins et dégâts passifs
  n'augmentent pas le compteur. Ni vitesse de déplacement ni dégâts.
- **À confirmer** : interruption temporaire du combat. Aujourd'hui, le compteur est conservé si la troupe
  reprend la même cible.

### DEF-05 — Défenseur (`1-4`)
- Rangs : 1 / 3 / 6 défenseurs **par village**. Clé `defenderLimit`.
- Nouvelle tâche `defenseur` (`js/economy.js`, liste `combatMissions`). Elle n'est proposée que si la
  compétence est équipée. Limite vérifiée à l'attribution, au déploiement, pour « Tous » et pour
  « Prochains » (`CompetenceMatch.canAddDefender`).
- Le compteur (`CompetenceMatch.defenders`) prend la tâche demandée en priorité : la place se libère dès
  qu'un défenseur reçoit une autre tâche, et à sa mort (retrait de l'habitant).
- Comportement (`guardVillage`, `js/combat.js`) : l'unité part de la porte, rejoint son poste devant les
  remparts (`defenderPost`, `Config.competences.defenderPostDepth/Spacing`), attaque l'ennemi le plus proche
  **présent dans le territoire** (sa moitié de colonne, largeur de sa région), ne choisit jamais de cible
  au-delà et revient à son poste.
- Il reste un habitant (population inchangée, réaffectable) et combat avec le mode de combat choisi,
  comme en mission Défendre.
- Interface : bouton « Défenseur n/limite » avec le pictogramme de la compétence (`defense/05.png`) dans
  les Tâches (PC et 2D), et tâche « Défenseur » en VR/MR.

### MAL-06 — Héritage (`2-5`)
- Rangs : 5 / 10 / 15 PV. Clé `heritageHeal`.
- Rayon : **largeur réelle d'un champ**, soit 2 × `economicHitboxes.cropRadius` (0,84 unité du plateau),
  multipliée par `Config.competences.heritageRadiusFieldWidths` (1 par défaut).
- `CompetenceMatch.heritage(state, unit)`, appelée dans `settleDeaths` au moment où l'habitant est retiré,
  donc après Immortel et les protections mythologiques. Elle soigne une fois, sans dépasser le maximum,
  les troupes alliées et les habitants locaux alliés vivants du rayon. Ni ennemis, ni légendes, ni
  bâtiments, ni villages.
- Effet visuel (`js/board3d.js`) : onde circulaire au sol, dix particules et un « + » au-dessus de chaque
  habitant soigné, pendant environ une seconde.

### DEF-12 — Défense à distance (`1-11`)
- Rangs : une flèche toutes les 9 / 6 / 3 s, 10 dégâts. Clés `towerInterval`, `towerDamage`.
- Au lancement (`CompetenceMatch.start`), chaque village reçoit `competenceTower`. La tour est hors
  population et cesse de tirer si le village est détruit.
- Portée (`towerLayout`) : distance de la tour au bord extérieur des champs de la **deuxième rangée**
  (comptée depuis le village ; la rangée unique du Littoral), plus `towerRangeMargin` (0,25). Elle est
  calculée sur les emplacements théoriques (`villagePresentation.slotsFour/slotsTwo`), jamais sur les
  champs présents, et suit l'orientation du village (camp rouge ou bleu).
- Tir (`updateTowers`, appelé par le combat) : cible = ennemi vivant le plus proche de la tour dans la
  portée. Aucun tir sans cible. Projectile dans `state.competenceProjectiles` ; à l'impact, l'événement
  passe par la file de dégâts commune (Last Stand et Immortel de la cible s'appliquent ensuite).
- 3D : tour en bois (pieux, croisillons, plancher, garde-corps, toit) derrière les remparts
  (`towerPosition`), archer = modèle du chasseur qui vise et joue son tir, flèches visibles.

### MAL-13 — Réincarnation (`2-12`)
- Rangs : 2 / 6 / 10 poussières neutres par village détruit. Clé `reincarnationDust`.
- `CompetenceMatch.onVillageDestroyed`, appelée dans `markDestroyedVillages` à la destruction
  définitive. La récompense est enregistrée par l'autorité de la partie dans
  `players[camp].competenceRewards`, une seule fois par village. Sa clé est
  `<identifiant de partie>:reincarnation:<village>`.
- Chaque poste crédite son propre profil (`CompetenceProfile.creditRewards`) : poussière **neutre**
  uniquement. Les clés déjà créditées sont mémorisées (`claimedRewards`), donc une reconnexion ne crédite
  pas deux fois. Solo : camp Rouge ; local : les deux camps (profil partagé) ; en ligne : le camp de
  chaque poste.
- Notification avec l'étoile des poussières neutres, et rappel dans le récapitulatif de fin de partie.
  Pas de multiplicateur de Noble victoire (cette compétence n'est pas encore raccordée).
- Les bonus de la partie sont figés au lancement : les poussières gagnées ne changent pas les
  compétences équipées.
- Limite : le profil est une sauvegarde locale du navigateur ; l'autorité garantit l'unicité dans
  l'état de la partie, pas l'intégrité du profil local.

## Tests obligatoires (`npm run test:competences-mecaniques`)

| Vérification | Test |
|---|---|
| Chasse + jamais hors de l'intervalle | BEN-03 : 4 000 tirages par rang, bornes atteintes, pêche réelle |
| Last Stand inactif à exactement 50 % | DEF-08 : 50 PV → 20 dégâts |
| Last Stand désactivé après soin | DEF-08 : 49 → 50 PV |
| Rage ≤ 10 cumuls, ≤ +60 % au rang 3 | ATQ-16 : intervalles mesurés sur 20 s |
| Un compteur de Rage par troupe | ATQ-16 : deux troupes, cibles distinctes |
| Limite de défenseurs par village | DEF-05 : 3 par village, deux villages |
| Défenseur compté dans la population | DEF-05 |
| Héritage : alliés vivants du rayon seulement | MAL-06 |
| Héritage bloqué par Immortel | MAL-06 |
| Portée au-delà de la deuxième rangée | DEF-12 : marge > 0, tous les champs couverts |
| Portée indépendante des champs présents | DEF-12 |
| Cadence exacte selon le rang | DEF-12 : 9 / 6 / 3 s mesurés |
| Réincarnation : poussières neutres seulement | MAL-13 : réserves spécialisées inchangées |
| Une seule récompense par village | MAL-13 : destruction répétée, reconnexion |
| Valeurs des popups issues du registre | Popups : prix et lignes des 7 fiches |
