# Équilibrage d’Eredità — journal des parties

Beaucoup de réglages de `js/config.js` sont encore marqués `TEMP_BALANCE_VALUE` : ils font tourner le prototype mais n’ont pas été validés. Le journal d’équilibrage sert à les régler sur des chiffres tirés de vraies parties plutôt qu’au jugé.

## Ce qui est noté, et où

À la fin de chaque partie (solo contre l’IA, local partagé, en ligne ; pas le tutoriel), le jeu note automatiquement dans le navigateur :

- la date, le mode et le format ;
- la durée du combat, le vainqueur, la cause de la fin (villages détruits, abandon, égalité) et la prolongation éventuelle ;
- pour chaque camp : villages debout, PV restants des villages, habitants, pertes, or restant, légendes invoquées, taille de la collection, compétences équipées ;
- chaque légende lancée : par quel camp, à quel moment, à quel niveau ;
- l’**empreinte des réglages** : un code qui change dès qu’une valeur de `config.js` change. Les parties jouées avant et après un réglage ne se mélangent pas.

Rien n’est envoyé sur Internet. Le journal garde les 300 dernières parties (`js/match-journal.js`).

Pour le consulter, ouvrez **`equilibrage.html`** :

- en local : `http://localhost:<port>/equilibrage.html` (avec `npm start`) ;
- en ligne : `https://bouguibougua.github.io/-redita/equilibrage.html` ;
- ou depuis le lien « journal d’équilibrage » de l’écran de fin de partie, présent sur les sites de test (`development.allowedHosts`).

La page affiche :

- la durée des parties (moyenne, médiane, répartition) ;
- les victoires Rouge et Bleu par mode ;
- les moyennes par camp ;
- les légendes lancées (lancers, parties, taux de victoire, moment moyen, niveaux) et celles jamais lancées ;
- la liste des parties ;
- toutes les valeurs provisoires de `config.js`, séparées en « règles de jeu à équilibrer » et « présentation, sans effet sur l’équilibre ».

## Organiser une session de test

1. **Figez les réglages** pendant toute la série : ne modifiez pas `config.js` entre deux parties d’une même série.
2. **Jouez au moins une dizaine de parties par série.** En dessous, un taux de victoire ou une durée moyenne bouge trop d’une partie à l’autre pour conclure.
3. **Choisissez le mode selon la question :**
   - **local ou en ligne, entre humains** : pour l’équilibre entre camps et entre légendes (Rouge et Bleu devraient gagner à peu près autant) ;
   - **solo contre l’IA** : pour le rythme de l’économie et la difficulté de l’IA (l’IA ne lance pas de légendes).
4. **Jouez jusqu’au bout.** Une partie quittée par le menu n’est pas notée ; un abandon l’est.
5. **Rassemblez les journaux.** Chaque testeur ouvre `equilibrage.html` et clique « Exporter en JSON ». Le concepteur importe tous les fichiers avec « Importer des journaux ». Une partie jouée en ligne et notée chez l’hôte et chez l’invité ne compte qu’une fois.
6. **Changez peu de valeurs à la fois**, puis rejouez une série. Le filtre « Réglages » compare l’ancienne série (« Anciens ») et la nouvelle (« Actuels »).

Pour l’équilibre des légendes : une légende ne sort du cristal que si le joueur la possède. Pour tester les 17, donnez-les aux profils de test (bibliothèque remplie par l’Étoile du destin, ou triche C, P, R, E, L, M ou A sur les sites de test).

« Exporter en CSV » ouvre les parties dans un tableur, avec le séparateur « ; ».

## Quel chiffre pour quel réglage

| Ce que montre le journal | Réglages provisoires à revoir (`js/config.js`) |
|---|---|
| Parties trop longues ou trop courtes ; beaucoup de prolongations | `overtime` (dégâts et intervalle de la prolongation), `combat.attackRange`, `units` (Ravageur, chien), `startingPopulation`, `residentPurchase`, rythmes de `temporaryProduction` |
| Écart durable entre Rouge et Bleu en local ou en ligne | positions par camp (`combat.defensePositionByOwner`, `combat.fishingPositionByOwner`, `temporaryProduction.huntingAreaByOwner`, `reinforcementPowers.regionSpawnByOwner`) : elles doivent rester symétriques |
| IA trop facile ou trop difficile (solo) | `ai` (cadence de décision, réserve d’habitants, achats) |
| Or restant très élevé, ou toujours à zéro | prix : `villageUpgradeGold`, `saleBonusPerLevel`, achats d’animaux, `livestockPlacementCost`, bateaux (`maritime`) |
| Une légende gagne presque toujours, ou presque jamais | ses chiffres dans `reinforcementPowers`, ses vitesses provisoires, et `legendLevels.powerBonus` si l’écart vient des niveaux élevés |
| Une légende jamais lancée | trop faible, mal comprise, ou absente des collections : vérifiez la colonne « Niveaux » et les légendes de départ (`legendLevels.starterLegends`) |
| Premières légendes très tardives | `reinforcements.intervalSeconds` (cadence du cristal en partie) |

Le journal ne mesure pas la progression entre les parties (étoiles, poussières). `starOpening.initialStars`, `starOpening.starPrice` et `legendLevels.surplusDust` se jugent sur la durée, en regardant combien d’étoiles les testeurs ouvrent et achètent : l’historique des packs de l’Étoile du destin aide.

## Repères à fixer par le concepteur

Le journal donne des chiffres, pas des objectifs. Avant la première série, il faut décider :

- la durée visée d’une partie (une fourchette en minutes) ;
- l’écart acceptable entre Rouge et Bleu (par exemple « entre 45 % et 55 % de victoires sur au moins 20 parties ») ;
- le taux de victoire au-delà duquel une légende est jugée trop forte ou trop faible ;
- la difficulté voulue de l’IA en solo (taux de victoire visé pour un débutant).

Une fois un réglage validé, retirez son marqueur `TEMP_BALANCE_VALUE` et notez la décision dans `GAME_DESIGN.md`, dans une section datée « Ajout du concepteur ».
