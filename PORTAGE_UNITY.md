# Eredità sur Unity — plan de portage pour Codex

Rédigé le 3 décembre 2026 à partir du jeu web (`/Users/robin/Desktop/éredita`) et des enseignements du portage Unreal arrêté (`~/Documents/Unreal Projects/eredita`).

Ce document est ta feuille de route. Tu reconstruis Eredità dans Unity **une tâche à la fois**, dans l’ordre des identifiants (U0.1, U0.2, …). Chaque tâche indique ce qu’il faut lire, les actions à faire dans l’ordre et les conditions précises pour la considérer comme finie. Ne saute pas d’étape, ne regroupe pas de tâches.

---

## 1. Règles de travail (à relire au début de chaque session)

**R1 — Une tâche à la fois.** Ouvre la première tâche non cochée de `Docs/TASKS.md`. N’en commence aucune autre tant que toutes les cases « Fini quand » de la tâche en cours ne sont pas vérifiées et consignées.

**R2 — Début de tâche.** Relis cette section 1, la fiche de la tâche et les fichiers listés sous « Lire ». Écris dans `Docs/SESSION_LOG.md` une entrée `Début Ux.y` avec ton plan en 3 à 6 points.

**R3 — Fin de tâche, dans cet ordre :**
1. tests EditMode verts (`Tools/unity-tests.sh`) ;
2. compilation sans erreur et sans nouvel avertissement ;
3. capture PNG si la tâche change quelque chose de visible (`Docs/Captures/Uxy-<sujet>.png`), comparée à la capture du jeu web au même moment ;
4. case cochée dans `Docs/TASKS.md` ;
5. entrée `Fin Ux.y` dans `Docs/SESSION_LOG.md`, au format ci-dessous ;
6. **un seul commit local** intitulé `Ux.y — <titre de la tâche>` ;
7. jamais de `git push`.

```
## AAAA-MM-JJ — Fin U3.2 Cultures
- Fait : …
- Fichiers : …
- Tests : Tools/unity-tests.sh → 48/48 ; scénarios web : 31 cas / 140 états
- Captures : Docs/Captures/U3.2-… (ou « aucune, tâche sans rendu »)
- Écarts et valeurs TEMP : …
- Questions ouvertes : Q-07 …
- Commit : abc1234
```

**R4 — Le jeu web est en lecture seule.** Ne modifie, ne commite et ne formate jamais rien dans `/Users/robin/Desktop/éredita`. Tes scripts d’export vivent dans le dépôt Unity (`Tools/WebReference/`) et lisent le web par son chemin. Tu peux lancer les tests du web (`npm test`, `node tests/<nom>.test.js`) pour comparer.

**R5 — `GAME_DESIGN.md` fait loi.** Les sections datées « Ajout du concepteur — date » les plus récentes priment sur le texte plus ancien.
- Si le GDD et le code web divergent : porte le comportement du code web au commit de référence, marque l’endroit `// ÉCART_GDD Q-xx` et ouvre la question Q-xx dans `Docs/OPEN_QUESTIONS.md`.
- Ne tranche jamais toi-même.

**R6 — N’invente aucune règle.** Une valeur manquante va dans la configuration centrale, marquée `TEMP_BALANCE_VALUE`, avec une ligne dans `Docs/TEMP_VALUES.md` (clé, valeur, raison, date). Jamais de nombre magique dans le code.

**R7 — Aucune dépense, aucun compte sans accord écrit du concepteur.** Cela exclut :
- les crédits Tripo ;
- l’Asset Store payant ;
- Unity Gaming Services (Relay, Lobby, Cloud Save) ;
- les comptes Meta développeur ;
- les achats de polices.

**R8 — Installations.**
- Autorisé : les paquets Unity listés dans ce plan, via le Package Manager.
- Sur accord seulement : tout le reste (Homebrew, npm global, modules Unity Hub, Git LFS).

**R9 — Langue.**
- En français : documentation, commentaires et textes d’interface. L’interface vouvoie ; seul le narrateur du tutoriel tutoie.
- En anglais : identifiants C#, avec les conventions C#.
- Exception : les champs JSON de l’état du jeu gardent **exactement les noms du web**, pour la comparaison.

**R10 — Séparation stricte.**
- `Eredita.Core` (règles, sans UnityEngine), puis `Game`, `Presentation`, `UI`, `Net`, `XR`.
- Aucune règle de jeu dans un MonoBehaviour d’affichage.
- L’interface et le réseau passent par les commandes du contrôleur, jamais en écrivant directement dans l’état.

**R11 — La parité d’abord.** Un système n’est « porté » que si ses scénarios de référence, produits par le vrai moteur web, passent à l’identique : même état, mêmes refus, même nombre de tirages aléatoires, tolérance 1e-6 sur les nombres.

**R12 — Tâche trop grosse.** Plus d’une journée ou plus d’environ 500 lignes modifiées : découpe-la en `Ux.y.a`, `Ux.y.b`… dans `Docs/TASKS.md` **avant** de coder, et note-le dans le journal.

**R13 — Blocage.** Après deux tentatives ratées sur le même problème :
1. arrête-toi ;
2. décris la commande, la sortie et tes hypothèses dans `Docs/OPEN_QUESTIONS.md` ;
3. marque la tâche « bloquée » dans `TASKS.md` et demande.

Ne contourne jamais un test.

**R14 — Tests.** Ne désactive, n’affaiblis et ne supprime jamais un test pour le faire passer. Un test faux se corrige en citant la règle du GDD qui le justifie.

**R15 — Fichiers lourds.** Aucun binaire de plus de 50 Mo dans git. Pour Git LFS, suis la décision D7.

**R16 — Pas de copie.** Ne recrée pas un jeu existant (pas d’éléments de Clash Royale). Seul le principe placement → déplacement automatique → combat est repris (`AGENTS.md` du web).

**R17 — Questions au concepteur.** Une question = une entrée `Q-xx` dans `OPEN_QUESTIONS.md` avec :
- le contexte ;
- les options ;
- ta recommandation ;
- ce qui est bloqué en attendant.

Regroupe les questions en fin de tâche, pas au milieu d’une action.

---

## 2. Point de départ vérifié (3 décembre 2026)

**Jeu web.**
- 106 fichiers JavaScript dans `js/` (environ 27 000 lignes denses, sans compter la bibliothèque `js/vendor/`, à ne pas porter) et 114 fichiers dans `tests/`.
- `GAME_DESIGN.md` fait 3 324 lignes, en 97 chapitres plus les sections datées. S’y ajoutent `MYTHOLOGY.md` et une douzaine de documents (`INTRO.md`, `MENU.md`, `QUEST3.md`, `MR_INTERFACE.md`, `MULTIJOUEUR.md`, `THREE_DIMENSIONS.md`, `COMPETENCES_IMPLEMENTATION.md`, `EQUILIBRAGE.md`, `PARCOURS_NOUVEAU_JOUEUR.md`, `BOUTIQUE_3D.md`…).

**Configuration centrale.** `js/config.js` (`Eredita.Config`). Valeurs actuelles notables :
- préparation 45 s, combat 750 s ;
- Overtime à partir de 750 s : 2 % toutes les 5 s ;
- formats « Simplifié » (2 régions par camp, 1 échange, format par défaut) et « Classique » (4 régions, 2 échanges) ;
- ressources : `ble`, `chataigne`, `raisin`, `viande`, `poisson`, `lait` ;
- tâches : `agriculture`, `elevage`, `peche`, `chasse`.

**16 légendes.** Identifiants : `u-mazzeru`, `a-stregha`, `a-fata`, `anima-in-pena`, `l-orcu`, `lion-roccapina`, `u-magu`, `u-surpatore`, `u-lupu-mannaru`, `u-diavulu`, `squadra-arozza`, `a-mumma`, `i-lacrimenti`, `u-fullettu`, `oeil-sainte-lucie`, `i-signadori`. Deux légendes archivées sont dans `archives/legendes-archivees.js` ; elles ne se portent pas.

**Assets.**

| Type | Quantité | Particularités |
|---|---|---|
| Modèles GLB | 126, dont 103 dans `assets/models` (75,6 Mo) | 44 avec textures WebP (`EXT_texture_webp`) ; 13 avec squelette et animations ; 1 avec `KHR_materials_volume` ; 1 avec `FB_ngon_encoding` |
| Images | 90 WebP, 116 PNG, 23 JPEG | |
| Sons | 24 M4A (voix du tutoriel), 4 MP3, 5 WAV | |
| Vidéos | 5 MP4 | clips des légendes |

**Unity sur cette machine.**
- Unity Hub et l’éditeur **6000.6.8f1** sont installés, avec le seul module **Mac**.
- Pas de module Android : impossible de compiler pour Quest 3 tant que le concepteur n’ajoute pas « Android Build Support » dans Unity Hub.
- Aucun projet Unity existant.

**Outils.**
- Présents : Node.js, Google Chrome (tests sans fenêtre du web), et les outils macOS `sips` (conversion d’images, WebP compris) et `afconvert` (conversion audio).
- Absents : ffmpeg, gltf-transform, cwebp/dwebp.

**Portage Unreal arrêté** (`~/Documents/Unreal Projects/eredita`). À lire comme **exemple de méthode**, jamais comme référence de règles :
- `Docs/TASKS.md`, `Docs/DECISIONS.md`, `Docs/TEST_PLAN.md` ;
- `Scripts/export-*-fixtures.mjs` : scénarios produits par le vrai moteur web, puis rejoués dans le moteur natif.

**Leçons du portage Unreal**, à appliquer :
1. Le web a continué d’évoluer pendant le portage : fige un commit de référence et prévois des tâches de rattrapage.
2. Porte les règles avant le visuel.
3. La parité par scénarios a bien fonctionné.
4. L’absence des collisions entre personnages (`CharacterAI`) a bloqué le tutoriel : ne la repousse pas.
5. Décide de Git LFS avant tout dépôt distant.
6. Supprime les restes du modèle de projet dès le début.

---

## 3. Glossaire imposé (noms dans le code)

| Jeu (français) | Web | C# |
|---|---|---|
| Camp / joueur Rouge, Bleu | `players.red`, `players.blue`, `playerId` | `PlayerState`, `PlayerId.Red/Blue` |
| Région / village / colonne | `villages[lane]`, `lane` | `VillageState`, `Lane` |
| Habitant | `residents[]` | `ResidentState` |
| Unité déployée | `units[]` | `UnitState` |
| Emplacement (slot) | `slots[]` | `SlotState` |
| Culture / élevage | `crop` / `livestock` | `Crop` / `Livestock` |
| Tâche / métier | `mission` / `profession` | `Mission` / `Profession` |
| Préparation | `preparationRemaining` | même nom |
| Renfort / légende | `legend`, `reinforcement` | `Legend`, `Reinforcement` |
| Écran de chargement | `LoadingScreen` | `LoadingScreen` |

Garde les **identifiants textuels du web** à l’identique (`red-0-habitant-1`, `a-fata`, `ble`, `peche`…), car les scénarios de référence les contiennent.

---

## 4. Pièges JavaScript → C# (à relire avant chaque tâche de la phase 3)

1. **Nombres** : JavaScript calcule tout en `double`. Utilise `double` partout dans `Core`, jamais `float`. N’utilise `float` qu’à la frontière avec Unity (positions des objets).
2. **Arrondis** : `Math.round(x)` en JS = `Math.Floor(x + 0.5)`. Le `Math.Round` de C# arrondit au pair par défaut. Crée `JsMath.Round`, `JsMath.Floor`, `JsMath.Trunc` et utilise-les partout.
3. **Tri** : `Array.prototype.sort` est stable en JS ; `List<T>.Sort` ne l’est pas en C#. Utilise un tri stable (`OrderBy` de LINQ ou un tri par fusion maison) avec le même comparateur.
4. **Ordre des clés** : les objets JS gardent l’ordre d’insertion. Utilise des listes ou des dictionnaires ordonnés quand le web itère sur `Object.keys`, `Object.entries` ou `for…in`.
5. **Valeurs « fausses »** : `0`, `''`, `NaN`, `null` et `undefined` sont fausses en JS. Traduis chaque `if (x)` selon le type réel et ce que fait le web.
6. **`undefined` et `null`** : `?.` et `??` ont des équivalents C#, mais un champ absent du JSON doit rester absent (`NullValueHandling.Ignore`) si le web ne l’écrit pas.
7. **Aléatoire** : chaque `Math.random()` du web devient `rng.NextDouble()` **au même endroit et dans le même ordre**. Les scénarios enregistrent les tirages ; un tirage en plus ou en moins fait échouer le test.
8. **Modulo** : `%` sur des nombres négatifs garde le signe du dividende dans les deux langages. Vérifie quand même chaque usage d’angle.
9. **Division entière** : n’existe pas en JS (`7/2 = 3.5`). Attention aux `int` en C#.
10. **Mutations partagées** : le web modifie souvent des objets par référence (`village.resources.ble += …`). Respecte les mêmes alias ; ne copie pas un objet que le web modifie sur place.
11. **Chaînes** : les gabarits (`${a}-${b}`) doivent donner exactement les mêmes chaînes (identifiants, journaux de partie).
12. **Temps** : `state.elapsed` est en secondes (`double`). La simulation reçoit un `delta` borné par `Config.simulation.maxDelta`, comme le web.

---

## 5. Décisions à faire valider (tâche U0.5)

Tu prépares ces questions ; le concepteur répond ; **tu n’avances pas au-delà de U0.5 sans réponse**. Pour chacune, une recommandation est donnée.

| # | Question | Recommandation |
|---|---|---|
| D1 | Ordre des plateformes | Mac d’abord, puis Windows, puis Quest 3 |
| D2 | Gel du jeu web pendant le portage | Un commit de référence, puis une tâche « Rattrapage » à la fin de chaque phase pour les nouveautés du web |
| D3 | Réseau | **B** : client WebSocket vers le `server.js` existant (salons, codes, Render, autorité des renforts côté serveur), qui exige un état JSON identique au web. Repli : **A**, Netcode for GameObjects et Unity Transport en réseau local (Relay seulement avec accord, R7) |
| D4 | Vue 2D du plateau | Ne pas la porter ; une vue de dessus en 3D si besoin |
| D5 | Technologie d’interface | UI Toolkit (UXML/USS, proche du HTML/CSS du web) pour le PC ; panneaux en espace monde pour la XR, technologie à confirmer en phase 10 |
| D6 | Polices | Georgia n’est pas libre. Remplacer par des polices libres (OFL) : Inter pour le texte, une serif libre (Source Serif 4 ou Libre Baskerville) pour les titres, téléchargées depuis Google Fonts avec accord |
| D7 | Git LFS et dépôt distant | Git local seulement jusqu’à décision ; installer Git LFS avant tout envoi |
| D8 | Paysage PC autour du plateau | Porter le générateur du web (`environment.js`, même graine) en phase 6 |
| D9 | Comptes et sauvegardes | Profil local (`Application.persistentDataPath`) d’abord ; comptes serveur avec le réseau |
| D10 | Quest 3 | OpenXR + Meta OpenXR + AR Foundation + XR Interaction Toolkit. Exige le module Android et le casque en mode développeur |
| D11 | Emplacement du projet | `~/Documents/Unity Projects/eredita-unity` |
| D12 | Fréquence de simulation | Même pas variable que le web (delta borné) pour la parité ; pas fixe envisageable plus tard, sur décision |

---

## 6. Architecture cible (mise en place en phase 1)

```
eredita-unity/
  AGENTS.md                     règles pour toute IA (copie de la section 1, en abrégé)
  Docs/
    PORTAGE_UNITY.md            ce plan (copie)
    TASKS.md                    liste des tâches à cocher
    SESSION_LOG.md              journal (Début / Fin de chaque tâche)
    OPEN_QUESTIONS.md           questions Q-xx
    DECISIONS.md                réponses D1…D12 et décisions ultérieures
    REFERENCE.md                commit web de référence, date, empreintes
    TEMP_VALUES.md              valeurs provisoires
    GDD_INDEX.md                index du GDD (U0.2)
    WEB_MODULES.md              carte des modules web (U0.3)
    ASSETS.md                   inventaire et conversions (U0.4, phase 4)
    Port/<SYSTEME>.md           une fiche par système porté
    Captures/                   PNG de vérification
    Verification/               sorties de tests
  Tools/
    unity.sh                    chemin de l’éditeur et options communes
    unity-tests.sh              tests EditMode (puis PlayMode)
    unity-build-mac.sh          compilation de l’application Mac
    unity-capture.sh            captures automatiques
    WebReference/               scripts Node qui lisent le web (config, données, scénarios, captures)
    AssetPipeline/              conversions (GLB, images, audio)
  Assets/Eredita/
    Core/            Eredita.Core.asmdef (noEngineReferences: true) — état, règles, configuration, aléatoire, commandes
    Core.Tests/      Eredita.Core.Tests.asmdef (EditMode, NUnit) + Fixtures/*.json
    Data/Generated/  config.json, legends.json, competences.json, textes… (produits par Tools/WebReference)
    Game/            Eredita.Game.asmdef — boucle de jeu, sessions, contrôleur, sauvegardes
    Presentation/    Eredita.Presentation.asmdef — plateau 3D, modèles, animations, effets, caméra
    UI/              Eredita.UI.asmdef — UI Toolkit (UXML, USS, contrôleurs)
    Net/             Eredita.Net.asmdef
    XR/              Eredita.XR.asmdef
    Editor/          Eredita.Editor.asmdef — import, captures, compilation, outils
    Art/             Models/, Textures/, Audio/, Video/, Fonts/, Prefabs/, Materials/
    Scenes/          Boot.unity, Menu.unity, Match.unity (puis XR.unity)
    PlayModeTests/   Eredita.PlayModeTests.asmdef
```

**Dépendances autorisées** : `Core` ← `Game` ← `Presentation`, `UI`, `Net` ← `XR` ; `Editor` voit tout ; `Core.Tests` voit `Core` seulement. Toute autre dépendance est interdite.

**Paquets Unity autorisés.**
- Dès la phase 1 : `com.unity.render-pipelines.universal`, `com.unity.inputsystem`, `com.unity.cloud.gltfast`, `com.unity.nuget.newtonsoft-json`, `com.unity.test-framework`, `com.unity.ugui`.
- Phase 9, selon D3 : `com.unity.netcode.gameobjects`, `com.unity.transport`.
- Phase 10 : `com.unity.xr.openxr`, `com.unity.xr.meta-openxr`, `com.unity.xr.arfoundation`, `com.unity.xr.interaction.toolkit`, `com.unity.xr.hands`.

Laisse le Package Manager choisir les versions compatibles, puis note les versions réelles dans `DECISIONS.md`.

---

## 7. Carte de départ des modules web

À compléter en U0.3, avec une ligne par fichier.

| Domaine Unity | Fichiers web |
|---|---|
| **Core — règles** | `config`, `biomes`, `crops`, `livestock`, `units`, `buildings`, `transport`, `equipment`, `shop-transactions`, `animals`, `economy`, `board` (état + `CharacterAI`), `fata-lake`, `serponchju`, `bad-omen`, `combat`, `ai`, `mythology-data`, `legend-levels`, `mythology-effects`, `mythology-match`, `match-journal`, `competences-data`, `competences`, `competences-match`, `competences-profile`, `star-opening-core`, `star-opening-profile`, partie logique de `game.js` et de `tutorial.js` |
| **Presentation** | `board3d`, tous les `*-model.js`, `village-models`, `terrain-model`, `plain/mountain/coast-terrain`, `crop-model`, `livestock-model`, `construction-sites`, `character-hud`, `diavule-effects`, `lacramanti-fog`, `fata-lake-model`, `serponchju-model`, `environment`, `environment-models`, `environment-textures`, `terrain-generator`, `vegetation-manager`, `region-ground`, `water-renderer`, `lighting-manager`, `post-processing`, `strategy-camera`, `graphics-settings`, `map-interaction`, `shop-scene`, `shop-decor`, `shop-materials`, `menu-scene`, `intro-paint` |
| **UI** | `ui`, `game-layout`, `game-menu`, `game-feed`, `game-view`, `mythology-ui`, `mythology-crystal`, `mythology-session` (partie affichage), `star-opening-ui`, `player-account-ui`, `illustrated-shop`, `resident-drag`, `loading-screen`, `intro`, `equilibrage`, `perf-probe`, `audio`, partie affichage de `tutorial` ; pages `index.html`, `competences.html`, `equilibrage.html` ; `css/*.css` |
| **Net** | `network`, `player-account`, côté serveur `server.js`, `server-mythology.js`, `server-accounts.js` (à ne pas modifier : R4) |
| **XR** | `xr`, `xr-ui`, `xr-input`, `xr-interactions`, `xr-placement`, `xr-windows`, `xr-dashboard`, `xr-design`, `xr-environment`, `menu-vr` |

---

## 8. Jalons

| Jalon | Fin de | Ce qu’on peut montrer |
|---|---|---|
| J0 | Phase 2 | Projet propre, configuration et données du web chargées, outil de scénarios opérationnel |
| J1 | Phase 3 | Toute la simulation en C#, prouvée identique au web (des centaines de scénarios) |
| J2 | Phase 5 | Partie solo jouable de bout en bout sur le plateau 3D avec les vrais modèles et une interface de débogage |
| J3 | Phase 7 | Partie solo complète avec l’interface finale, les légendes et leurs effets |
| J4 | Phase 8 | Menu, tutoriel, sons, méta-jeu (compétences, Étoile du destin), chargements |
| J5 | Phase 9 | Partie en ligne entre deux Mac |
| J6 | Phase 10 | Quest 3 en réalité mixte |
| J7 | Phase 11 | Applications livrées, recette avec testeurs |

---

## 9. Les tâches

### PHASE 0 — Cadrage (aucun code Unity)

#### U0.1 — Figer la référence web
**Lire** : `AGENTS.md` du web, `git -C /Users/robin/Desktop/éredita log --oneline -15`.

**Faire**
1. Lance `git -C /Users/robin/Desktop/éredita status --porcelain`. Ignore `PORTAGE_UNITY.md` (ce plan) s’il apparaît non suivi.
2. Si la sortie n’est pas vide (fichiers modifiés **ou non suivis**, `??`), arrête-toi. Liste ces fichiers dans `OPEN_QUESTIONS.md` (Q-01) et demande au concepteur de les commiter, puis de te donner le commit de référence. Ne commite rien toi-même (R4).
3. Une fois le commit donné : note dans un brouillon `REFERENCE.md` le hash complet, la date, le message et la sortie de `git -C … ls-files | wc -l`.
4. Lance `npm test` dans le web ; enregistre la sortie complète. Le dossier `Docs/Verification/` n’existe pas encore : garde-la en brouillon et recopie-la en U1.3.
5. Lance les tests navigateur du web **un par un**. Note dans un tableau ceux qui passent et ceux qui échouent déjà, avec la première ligne d’erreur. Ce sont les **échecs connus** de la référence : tu ne les corriges pas, tu ne les compares pas.

**Fini quand**
- [ ] Le hash de référence est noté et le dépôt web est propre à ce commit.
- [ ] Sorties de `npm test` et tableau des tests navigateur enregistrés.

#### U0.2 — Index du game design
**Lire** : `GAME_DESIGN.md` **en entier** (3 324 lignes, par blocs de 300 lignes), `MYTHOLOGY.md`, `AGENTS.md`.

**Faire**
1. Pour chacun des 97 chapitres, écris dans `GDD_INDEX.md` :
   - le numéro, le titre et la plage de lignes ;
   - 1 à 3 lignes de résumé des règles ;
   - les clés de configuration citées ;
   - les modules web probables (à confirmer en U0.3).
2. Liste à part **toutes** les sections « Ajout du concepteur — date » (grep `Ajout du concepteur`) avec la date, le sujet et la ligne, triées de la plus récente à la plus ancienne.
3. Note chaque contradiction interne visible (par exemple deux durées de préparation différentes) comme question `Q-xx`, avec les deux lignes citées. Ne tranche pas.
4. Repère les chapitres marqués « à définir », TBD ou provisoires (§86 « Éléments encore à définir ») ; liste-les dans une section « Trous du GDD ».

**Fini quand**
- [ ] Les 97 chapitres sont indexés, avec leurs plages de lignes vérifiées.
- [ ] La liste des sections datées est complète : son nombre de lignes égale celui du `grep -c "Ajout du concepteur" GAME_DESIGN.md`.
- [ ] Les questions sur les contradictions sont ouvertes.

#### U0.3 — Carte des modules web
**Lire** : `index.html` (ordre des `<script>`), chaque fichier de `js/` (au moins l’en-tête et l’objet exporté `E.X = …`), `package.json` (scripts de test).

**Faire**
1. Extrais l’ordre exact des scripts d’`index.html` dans `WEB_MODULES.md`. Cet ordre est l’ordre de chargement des dépendances.
2. Pour chaque fichier, une ligne :
   - fichier et nombre de lignes ;
   - objet exporté (`E.Economy`…) ;
   - fonctions publiques ;
   - objets `E.*` utilisés ;
   - clés `Config.*` lues ;
   - domaine (Core, Presentation, UI, Net, XR, Outil) ;
   - tâche Unity cible (identifiant de ce plan) ;
   - tests web qui le couvrent (`tests/*.test.js`).
3. Signale les fichiers de règles qui touchent au DOM ou à Three.js, à isoler au portage : ce sont les pièges de l’export de scénarios.
4. Complète la section 7 de ce plan dans ta copie (`Docs/PORTAGE_UNITY.md`) si des fichiers manquent.

**Fini quand**
- [ ] Les 106 fichiers sont classés ; chaque fichier de règles a une tâche cible.
- [ ] Chaque test web est rattaché à au moins un module.

#### U0.4 — Inventaire des assets
**Faire**
1. Écris `Tools/AssetPipeline/inventory.mjs`. Il parcourt `assets/` du web et produit `Docs/assets-inventory.json`. Le dépôt Unity n’existe pas encore : garde le script et sa sortie dans un dossier de brouillon et recopie-les en U1.3. Pour chaque fichier :
   - chemin, taille et type ;
   - pour un GLB : extensions utilisées, types d’images, nombre de maillages, squelettes, **noms des animations**, nombre de triangles ;
   - références dans le code : `grep -rn "<nom de fichier>" js/ css/ index.html`.
2. Résume dans `ASSETS.md` :
   - les totaux par type ;
   - les GLB avec `EXT_texture_webp` (44 attendus) ;
   - les GLB animés et leurs clips (13 attendus) ;
   - les fichiers non référencés (candidats à ne pas importer) ;
   - les formats que Unity ne lit pas (WebP, M4A).
3. Repère les originaux Blender dans `eredita3D/` (exports, versions `.avant-v2`) et note lesquels servent de source quand le GLB servi a été réduit.

**Fini quand**
- [ ] L’inventaire JSON contient 100 % des fichiers de `assets/`.
- [ ] `ASSETS.md` liste les conversions nécessaires, fichier par fichier.

#### U0.5 — Décisions du concepteur
**Faire**
1. Recopie le tableau D1–D12 de la section 5 dans `DECISIONS.md` (brouillon), avec pour chaque ligne une case « Réponse ».
2. Ajoute les questions `Q-xx` ouvertes en U0.1–U0.4.
3. **Arrête-toi** et présente au concepteur, dans ton message, la liste des décisions et des questions bloquantes, en une phrase chacune, avec ta recommandation.
4. Reporte ses réponses mot pour mot dans `DECISIONS.md` (avec la date).

**Fini quand**
- [ ] D1–D12 ont une réponse écrite ; sinon la tâche reste ouverte et tu ne commences pas la phase 1.

---

### PHASE 1 — Projet Unity

#### U1.1 — Créer le projet
**Faire**
1. Crée `Tools/unity.sh`, qui exporte `UNITY="/Applications/Unity/Hub/Editor/6000.6.8f1/Unity.app/Contents/MacOS/Unity"` et `PROJECT=<chemin D11>`.
2. Crée le projet :
   - essai 1, en ligne de commande : `"$UNITY" -batchmode -quit -createProject "$PROJECT" -logFile -` ;
   - si l’essai échoue, ou si URP ne peut pas être configuré à l’étape 4, demande au concepteur de créer le projet dans Unity Hub avec le modèle **Universal 3D** et l’éditeur 6000.6.8f1.
3. Écris `Assets/Eredita/Editor/Setup/PackageSetup.cs`, avec une méthode statique `AddPackages()` qui appelle `UnityEditor.PackageManager.Client.AddAndRemove` sur les paquets de la phase 1 (section 6). Lance-la : `"$UNITY" -batchmode -projectPath "$PROJECT" -executeMethod Eredita.Editor.Setup.PackageSetup.AddPackages -quit -logFile -`.
4. Si le projet n’a pas été créé avec le modèle URP, écris `UrpSetup.cs`. Il crée `Assets/Eredita/Settings/URP-PC.asset` (pipeline et données de rendu), l’assigne à `GraphicsSettings.defaultRenderPipeline` et à chaque niveau de `QualitySettings`, puis active le nouveau Input System (`activeInputHandler`).
5. Supprime les scènes et contenus d’exemple du modèle (leçon Unreal F1). Note dans le journal ce qui a été supprimé.
6. Ouvre le projet une fois en mode graphique (lancement simple de l’éditeur) pour vérifier qu’il s’ouvre sans erreur, puis ferme-le proprement.

**Fini quand**
- [ ] Le projet s’ouvre sans erreur de console ; les paquets sont installés (liste copiée dans `DECISIONS.md` avec leurs versions).
- [ ] URP est actif sur tous les niveaux de qualité, ainsi que le nouveau Input System.

#### U1.2 — Dépôt git
**Faire**
1. Lance `git init` dans le projet, puis écris un `.gitignore` Unity : `Library/`, `Temp/`, `Obj/`, `Logs/`, `UserSettings/`, `Builds/`, `*.csproj`, `*.sln`, `.DS_Store`, `.vs/`, `.idea/`.
2. Écris `.gitattributes` : fin de ligne LF pour `*.cs`, `*.md`, `*.json`, `*.uxml`, `*.uss`, `*.mjs` ; règles LFS **commentées**, à activer selon D7.
3. Dans Edit > Project Settings > Editor, mets « Asset Serialization » en **Force Text** et « Version Control » en **Visible Meta Files**, via un script d’éditeur ou en vérifiant `ProjectSettings/EditorSettings.asset`.
4. Fais un premier commit : `U1.2 — Projet Unity initial`.

**Fini quand**
- [ ] `git status` est propre après réouverture de l’éditeur, sans fichier de `Library/` suivi.

#### U1.3 — Documents et règles du dépôt
**Faire**
1. Copie ce plan dans `Docs/PORTAGE_UNITY.md`.
2. Crée `Docs/TASKS.md` : **toutes** les tâches de ce plan, une case par tâche (`- [ ] U3.2 — Cultures`), groupées par phase. Coche U0.1–U1.2.
3. Déplace dans `Docs/` les brouillons des tâches U0 : `REFERENCE.md`, `GDD_INDEX.md`, `WEB_MODULES.md`, `ASSETS.md`, `DECISIONS.md`, les sorties de tests dans `Docs/Verification/`, et `Tools/AssetPipeline/inventory.mjs` avec sa sortie.
4. Crée `SESSION_LOG.md`, `OPEN_QUESTIONS.md` et `TEMP_VALUES.md`, chacun avec un en-tête de format.
5. Écris `AGENTS.md` à la racine. Il contient :
   - les règles R1–R17 en abrégé ;
   - le chemin du jeu web et le hash de référence ;
   - « Lire Docs/PORTAGE_UNITY.md puis Docs/TASKS.md avant toute action » ;
   - les commandes de test et de compilation.

**Fini quand**
- [ ] Une IA qui ne connaît rien au projet sait quoi faire en lisant `AGENTS.md`, puis `TASKS.md`. Vérifie-le en relisant `AGENTS.md` comme un inconnu ; écris dans le journal ce qui manquait et corrige-le.

#### U1.4 — Assemblies et squelette de code
**Faire**
1. Crée les dossiers et les fichiers `.asmdef` de la section 6, avec exactement les dépendances autorisées. `Eredita.Core` a `noEngineReferences: true`. `Eredita.Core.Tests` est en EditMode, avec NUnit et `Eredita.Core` pour seule référence de projet.
2. Dans `Core`, crée :
   - `JsMath.cs` (`Round`, `Floor`, `Trunc`, `Clamp`, comparaisons) ;
   - `IRandom.cs` (`NextDouble()`) ;
   - `SystemRandom.cs` ;
   - `ReplayRandom.cs`, qui rejoue une liste de valeurs, échoue avec un message clair si on lui en demande plus, et expose `Remaining`.
3. Crée un premier test : `JsMathTests`, avec `Round(2.5)=3`, `Round(-2.5)=-2` et `Round(0.49999999999999994)` comme en JS. Exécute ces cas dans Node et compare.
4. Crée un test `AssemblyRulesTests`. Il lit les `.asmdef` et échoue si une dépendance interdite apparaît.

**Fini quand**
- [ ] Les deux tests passent en ligne de commande (U1.5).

#### U1.5 — Scripts en ligne de commande
**Faire**
1. Écris `Tools/unity-tests.sh` : `"$UNITY" -batchmode -projectPath "$PROJECT" -runTests -testPlatform EditMode -testResults Docs/Verification/editmode.xml -logFile Logs/tests.log`. Il affiche ensuite le total, les réussites et les échecs, lus dans le XML, et sort en code ≠ 0 en cas d’échec. N’ajoute pas `-quit` avec `-runTests`.
2. Prévois l’option `--playmode` du même script (`-testPlatform PlayMode`). Pas de `-nographics` pour PlayMode quand il y a du rendu.
3. Écris `Tools/unity-build-mac.sh` : `-executeMethod Eredita.Editor.Build.BuildMac -quit`. La méthode appelle `BuildPipeline.BuildPlayer` vers `Builds/Mac/Eredita.app` et échoue si le résultat n’est pas `Succeeded`.
4. Écris `Tools/unity-capture.sh <scène> <sortie.png> [largeur] [hauteur]` : `-executeMethod Eredita.Editor.Capture.CaptureScene`, qui lit ses arguments dans `Environment.GetCommandLineArgs()`, ouvre la scène, rend la caméra principale dans une `RenderTexture` et écrit le PNG.

**Fini quand**
- [ ] Les trois scripts fonctionnent depuis le terminal ; l’application Mac vide se lance et se ferme.

#### U1.6 — Scènes et amorçage
**Faire**
1. Crée les scènes `Boot`, `Menu` et `Match` (vides : caméra et lumière) ; ordre dans les Build Settings : Boot, Menu, Match.
2. Dans `Game`, crée `Bootstrap` (MonoBehaviour de `Boot`). Il charge la configuration (U2.3), puis la scène `Menu`.
3. Crée `GameServices`, point d’accès unique aux services : configuration, profil, audio, session. Pas de singletons dispersés.

**Fini quand**
- [ ] Lancer l’application ouvre Boot, puis Menu, sans erreur ; une capture montre le menu vide.

#### U1.7 — Rattrapage de fin de phase
**Faire** (modèle repris à la fin de chaque phase)
1. Lance `git -C /Users/robin/Desktop/éredita log --oneline <référence>..HEAD`.
2. S’il y a des commits : liste les fichiers touchés. Ne change pas de référence toi-même : demande au concepteur s’il valide une nouvelle référence. Si oui, ajoute dans `TASKS.md` une tâche `RAT-<phase>-<n>` par système touché, à traiter avant la phase suivante.

**Fini quand**
- [ ] L’écart avec le web est connu et consigné.

---

### PHASE 2 — Référence web et données

#### U2.1 — Exporter la configuration
**Lire** : `js/config.js` du web.

**Faire**
1. Écris `Tools/WebReference/export-config.mjs`. Il crée un contexte `vm` (`window = {}`), exécute `js/config.js` du web, puis écrit `Assets/Eredita/Data/Generated/config.json` (`JSON.stringify(Eredita.Config, null, 2)`). Note dans l’en-tête du fichier le hash de référence et le SHA-256 de `config.js`.
2. Si la configuration contient des fonctions ou des valeurs non sérialisables, liste-les et échoue avec un message clair. Ne les ignore pas en silence.
3. Extrais les commentaires `TEMP_BALANCE_VALUE` de `config.js` (la clé qui suit chaque commentaire) dans `Docs/TEMP_VALUES.md`, section « Héritées du web ».
4. Ajoute `Tools/WebReference/README.md` : prérequis (Node), commande, et ce que produit chaque script.

**Fini quand**
- [ ] `config.json` est produit et relu sans erreur.
- [ ] La liste des valeurs TEMP héritées est complète (compte vérifié par `grep -c TEMP_BALANCE_VALUE js/config.js`).

#### U2.2 — Exporter les données de contenu
**Faire**
1. Écris `export-content.mjs`. Il produit dans `Data/Generated/` :
   - `legends.json` : `Eredita.Mythology.all` (identifiant, nom, catégorie, descriptions, histoire, couleurs, paramètres, mode de ciblage, chemins d’illustration et de vidéo) ;
   - `competences.json` : depuis `competences-data.js` ;
   - `biomes.json` : libellés ;
   - `tutorial.json` : répliques, fichiers de voix et étapes de `tutorial.js` ;
   - `loading-tips.json` : depuis `Config.loading.tips` ;
   - `ui-texts.json` : textes fixes d’`index.html`, extraits par sélecteur d’identifiant.
2. Pour un fichier qui touche au DOM au chargement, fournis un `document` minimal (`querySelector` renvoie `null`) et note-le dans le README.
3. Vérifie que chaque légende a ses 16 identifiants et son illustration existante dans l’inventaire U0.4.

**Fini quand**
- [ ] Tous les JSON sont produits.
- [ ] Un test C# (U2.3) charge chacun d’eux et compte : 16 légendes, et le nombre de compétences du registre web.

#### U2.3 — Modèle C# de la configuration
**Faire**
1. Crée `Core/Config/GameConfig.cs` et ses sous-classes, qui reflètent `config.json` : noms de champs identiques via `[JsonProperty]`, `double` pour tous les nombres.
2. Crée `ConfigLoader` (Newtonsoft). En mode strict, il refuse un champ inconnu (`MissingMemberHandling.Error`) : toute clé du web doit avoir sa propriété.
3. Ajoute le test `ConfigRoundTripTests` : charger, resérialiser, comparer au JSON d’origine (aucune clé perdue, aucune valeur changée).
4. Ajoute le test `ConfigValuesTests`. Il lit les valeurs attendues dans le JSON, sans les écrire en dur, et vérifie trois invariants : il existe deux formats, `simplified` est le format par défaut, et la préparation est positive.

**Fini quand**
- [ ] Le test d’aller-retour passe sur 100 % de la configuration.

#### U2.4 — Outil de scénarios de référence
**Lire** : `~/Documents/Unreal Projects/eredita/Scripts/export-economy-fixtures.mjs` (modèle), `tests/core.test.js` du web (chargement des modules en `vm`).

**Faire**
1. Écris `Tools/WebReference/lib/web.mjs` avec :
   - `loadWeb(modules, { seed })` :
     - lit l’ordre d’`index.html` et charge les modules demandés dans cet ordre ;
     - crée un contexte `vm` avec `window`, `console`, un `performance.now()` contrôlé et un `Math` dont `random()` est un générateur à graine (mulberry32) **qui enregistre chaque tirage** ;
     - prévoit des bouchons documentés pour ce qui touche à l’affichage (par exemple `E.UI = { render(){} }`).
   - `compact(state)` : sérialisation déterministe de l’état. Exclut les champs purement visuels, listés dans une constante commentée.
   - `scenario(name, setup, operations)` : enregistre l’état initial, chaque opération (nom de fonction et arguments), le résultat renvoyé, l’état après chaque opération ou chaque mise à jour, et la liste des tirages aléatoires.
   - `write(file, cases)` : écrit `Assets/Eredita/Core.Tests/Fixtures/<système>.json`, avec la source (hash de référence et SHA-256 de chaque fichier chargé).
2. Côté C#, dans `Core.Tests/Support/` :
   - `WebFixture` (chargement) ;
   - `StateAssert.Equal(JToken attendu, objet réel)`, qui compare récursivement, avec une tolérance de 1e-6 pour les nombres, et rapporte **le premier chemin différent** (`players.red.villages[0].resources.ble : attendu 12, obtenu 12.5`) ;
   - `OperationRunner`, qui associe un nom d’opération web à un appel C#.
3. Écris un scénario de démonstration sur `JsMath` (ou sur `biomes.randomBiome`) qui va de bout en bout, de Node à NUnit.
4. Écris `Tools/WebReference/check-reference.mjs`. Il vérifie que les SHA-256 enregistrés dans chaque fichier de scénarios correspondent toujours au web ; sinon, il liste les scénarios périmés.

**Fini quand**
- [ ] Un scénario passe de Node à NUnit ; un écart volontaire (valeur modifiée à la main dans le JSON) fait échouer le test avec le bon chemin.
- [ ] `ReplayRandom` échoue si le C# fait un tirage de trop ou de moins.

#### U2.5 — État de la partie en C#
**Lire** : `js/board.js` (`createState`, `createPlayer`, création des villages et des habitants), §16, §22–28 et §25–26 du GDD.

**Faire**
1. Crée `GameState`, `PlayerState`, `VillageState`, `ResidentState`, `UnitState`, `SlotState`, `BuildingState` et les autres classes nécessaires, avec **tous** les champs produits par `createState` (noms JSON du web).
2. Porte `Board.createState(format)` : C# `GameStateFactory.Create(format, rng)`.
3. Écris `export-state-fixtures.mjs` : `createState('simplified')` et `createState('classic')` avec 10 graines chacun.
4. Écris `GameStateFactoryTests` : chaque graine donne un état identique.

**Fini quand**
- [ ] Les 20 états de départ sont identiques au web.

#### U2.6 — Rattrapage de fin de phase
Applique la procédure de U1.7.

---

### PHASE 3 — Simulation en C# (Core), système par système

**Recette commune — appliquée à chaque tâche U3.x** (les fiches ci-dessous ne donnent que ce qui est propre au système) :
1. Lis les chapitres du GDD indiqués, et les sections datées liées (grep du nom du système).
2. Lis **en entier** le module web. Dans `Docs/Port/<SYSTEME>.md`, liste :
   - ses fonctions publiques ;
   - ses lectures de `Config` ;
   - ses dépendances `E.*`, et pour chacune si elle est déjà portée ou remplacée par un bouchon documenté.
3. Lance les tests web indiqués et note qu’ils passent au commit de référence.
4. Écris `Tools/WebReference/export-<systeme>.mjs`. Il couvre :
   - chaque fonction publique dans son cas nominal ;
   - **chaque refus** (chaque `return false` ou `return null` du module) ;
   - les bornes exactes (par exemple 199 or contre 200 or) ;
   - la pause, la préparation et le village détruit, quand le module les vérifie ;
   - des états intermédiaires sur plusieurs mises à jour successives quand il y a du temps.
5. Lance l’export ; commite le JSON produit.
6. Écris les tests C# : un cas NUnit par scénario (`TestCaseSource`). Ils doivent d’abord échouer.
7. Porte le module en C# **dans le même ordre d’opérations**, avec les mêmes tirages aléatoires. Les commentaires français citent le `§` du GDD.
8. Fais passer tous les scénarios, sans tolérance supplémentaire.
9. Complète `Docs/Port/<SYSTEME>.md` : fonctions portées, écarts (`ÉCART_GDD`), valeurs TEMP, nombre de scénarios et d’états.
10. Fais le commit `U3.x — <système>`.

| Tâche | Système (module web) | GDD | Tests web de référence | Scénarios minimum et cas obligatoires |
|---|---|---|---|---|
| U3.1 | Biomes et tirage (`biomes.js`) | §6–13 | `simplified`, `core` | 40 : tirage Classique avec les trois biomes par camp ; Simplifié avec deux biomes différents par joueur et l’union des deux camps couvrant les trois types ; `randomBiome` différent de l’actuel ; slots Plaine 4 libres, Montagne 2 libres + 2 réservés aux animaux, Littoral 2 libres ; échanges de 1 à 2 régions selon le format |
| U3.2 | Cultures et niveaux (`crops.js`) | §14, §39–43, sections datées « Champ de blé » | `crop-levels`, `preparation` | 40 : plantation au prix configuré, biome autorisé ou refusé, niveaux N1→N2→N3 et leurs prix, rendements ×2 ×3, retrait remboursé pendant la préparation seulement, remplacement payant, slot réservé aux animaux refusé |
| U3.3 | Élevages (`livestock.js`) | §36, §44–49 | `livestock-shop` | 40 : placement, retrait, abattage partiel et total, reproduction, slot réservé, prérequis Bergerie |
| U3.4 | Unités et métiers (`units.js`) | §28–35 | `core` | 20 : statistiques par métier, création d’unité depuis un habitant |
| U3.5 | Bâtiments et niveaux de village (`buildings.js`) | §16–20, §35.1, §36–38 | `buildings` | 40 : construction (prix, doublon refusé, pause, avant lancement, village détruit, terrain brûlé), améliorations de bâtiment et de village (or, ressource choisie), bonus de PV sans cumul, blessures conservées |
| U3.6 | Transport (`transport.js`) | §50–52 | `transport` | 25 : barque, voilier, charrette ; capacités ; Littoral |
| U3.7 | Équipement (`equipment.js`) | §55–56 | `equipment`, `village-equipment` | 30 : outils et armures par niveau, prérequis Artisanat, héritage aux naissances |
| U3.8 | Boutique et ventes (`shop-transactions.js`, ventes de l’économie) | §23–24, §79 boutique | `shop-sales`, `shop-stock`, `shop-transactions` | 40 : lots de vente, reste fractionnaire, meilleur bonus sans cumul, stocks, reçus, refus |
| U3.9 | Animaux spéciaux (`animals.js`) | §44, §48, §49 | `special-animals`, `donkey` | 25 : âne (cargaison), chien, sanglier, indépendance vis-à-vis des enclos |
| U3.10a | Économie : population (`economy.js`) | §25–27 | `core`, `resident-missions` | 30 : naissances naturelles, capacité, achat d’habitant, identifiants des habitants |
| U3.10b | Économie : tâches et production | §30–32, §21–22 | `fused-tasks`, `resident-missions`, `preparation` | 50 : attribution et libération, métier automatique, cycles de production, dépôts au village, production pendant la préparation selon la configuration, file d’attribution groupée |
| U3.10c | Économie : pêche, chasse, lac | §32, §35, §42 + section datée du 2 décembre 2026 (lac d’A Fata) | `fused-tasks`, `mythology-powers` (parties pêche et lac) | 35 : eau requise (« Littoral ou lac requis »), Boucherie requise, cible de chasse, retour au village |
| U3.10d | Économie : `update` complet | §80 | `core` | 20 longs scénarios (60 mises à jour de 0,1 s) mêlant tout |
| U3.11 | Déplacements et collisions (`CharacterAI` dans `board.js`) | sections datées « collisions », « vision circulaire » | `character-ai` | 40, avec les positions à chaque image : `residentPoint`, `move`, `resolve`, `spawn`, `sample`, `bounded`. **Prioritaire : c’est ce qui a bloqué le tutoriel Unreal** |
| U3.12 | Lac d’A Fata (`fata-lake.js`) | §42 + section du 2 décembre 2026 | `mythology-powers` (A Fata) | 30 : `place` (coin fixe par biome, miroir Rouge/Bleu, tous formats), `fits`, `wet`, `ashore`, `detour`, `shoreSpots` |
| U3.13a | Combat : marche et rencontre (`combat.js`) | §29, §33, §74 | `proximity-combat` | 30 |
| U3.13b | Combat : dégâts et morts | §74–75 | `hunter-combat`, `ravager-crops` | 35 : `settleDeaths`, blessures, ravageur contre cultures |
| U3.13c | Combat : villages, destruction, redirections | §76–77, §4 | `core` | 30 : redirections vers le village vivant suivant, victoire, égalité |
| U3.13d | Combat : Overtime | §5, « Overtime » | `core` | 15 : début, intervalle, pourcentage, fin |
| U3.14 | Serponchju (`serponchju.js`) | §97 | `serponchju` | 30 : apparition sur terrain sec, fuite, chasse, étoiles gagnées |
| U3.15 | Mauvais Présage (`bad-omen.js`) | §66 | `bad-omen` | 20 : projectiles, cibles, durée |
| U3.16 | Données et niveaux des légendes (`mythology-data.js`, `legend-levels.js`) | §60, §65 | `mythology` | 25 : catalogue, catégories, niveaux, paramètres par niveau |
| U3.17 | Autorité des renforts (`mythology-match.js`) | §60–64 | `mythology-match`, `mythology-network` | 40 : cadence d’obtention, file FIFO privée, cristal (deux propositions), choix, stock, activation, tirages illimités du mode Légende, vues privées et publiques |
| U3.18 | Effets des légendes (`mythology-effects.js`) | §66–73 + sections datées par légende + `MYTHOLOGY.md` | `mythology-powers`, `mythology` | **une sous-tâche par légende** (U3.18.01 à U3.18.16, dans l’ordre des identifiants de la section 2) : `quote` (refus et motifs exacts), `targets`, `activate`, `update`, fin d’effet ; au moins 8 scénarios par légende |
| U3.19 | Compétences en partie (`competences.js`, `competences-match.js`, `competences-data.js`) | `COMPETENCES_IMPLEMENTATION.md` | `competences-match`, `competences-mechanics` | une sous-tâche par groupe de mécaniques ; chaque compétence du registre a au moins un scénario |
| U3.20 | Intelligence artificielle (`ai.js`) | §88, sections datées IA | `ai` | 30 : `prepareSetup`, `update` pendant la préparation et en combat, avec tirages rejoués |
| U3.21 | Contrôleur et boucle (`game.js`) | §3, §80 | `preparation`, `core`, `shop-network-commands` | voir la fiche ci-dessous |
| U3.22 | Partie complète | — | — | voir la fiche ci-dessous |
| U3.23 | Journal de partie (`match-journal.js`) | `EQUILIBRAGE.md` | `match-journal` | 15 : fiche de partie, export CSV identique |
| U3.24 | Profil, Étoile du destin, niveaux des légendes (`star-opening-core.js`, `star-opening-profile.js`, `competences-profile.js`) | §96 | `star-opening` | 40 : probabilités, tentatives, récompenses, versement unique, bac à sable |
| U3.25 | Rattrapage de fin de phase | — | — | procédure de U1.7 |

**Fiche U3.21 — Contrôleur et boucle**
1. Porte en C# `GameController`, avec **les mêmes noms de commandes** que le `controller` de `game.js` : `toggleBiome`, `confirmBiomes`, `start`, `concede`, `togglePause`, `selectVillage`, `selectResident`, `placeCrop`, `placeLivestock`, `upgradeCrop`, `removeSlot`, etc. Copie la liste exacte depuis le code.
2. Porte `update(delta)` **dans cet ordre exact** (relevé dans `game.js` au 2 décembre 2026, à revérifier au commit de référence) :
   1. si `preparationRemaining > 0` : décompte, brûlures des effets mythologiques, attributions groupées, production si `preparation.productionDuringPreparation`, IA en mode solo, puis message de fin de préparation ;
   2. `elapsed += delta` ;
   3. `MythologySession.update` (synchronisation de l’autorité locale) ;
   4. `MythologyEffects.update` ;
   5. attributions groupées ;
   6. `Serponchju.update` ;
   7. `Economy.update` ;
   8. `Combat.update` ;
   9. `Tutorial.update` ;
   10. IA (solo, ou jeu libre du tutoriel) ;
   11. Overtime ;
   12. `CompetenceMatch.repairVillages`.
3. Porte la file d’attribution groupée (`queueBulkTasks`, `processBulkTasks`, `Config.bulkTaskInterval`, horloge `commandTime`).
4. Porte les règles d’autorisation de commande par mode (`onlineAllowed`, filtres solo et local) dans `CommandPolicy`.
5. Écris des scénarios : séquences de commandes horodatées sur 30 s, en solo et en local, avec et sans pause.

**Fiche U3.22 — Partie complète (preuve de J1)**
1. `export-match.mjs` joue 6 parties de 180 s, avec des commandes scriptées pour Rouge, l’IA pour Bleu, des graines fixes et un pas fixe de 1/30 s. Il enregistre l’état compact toutes les 5 s et le résultat final.
2. Côté C#, rejoue les 6 parties. Exigence : **tous les états identiques**.
3. Ajoute un test de robustesse : 200 parties C# seules (IA contre IA si le web le permet, sinon IA contre script) jusqu’à la fin, sans exception, sans valeur `NaN` et avec une fin de partie atteinte.

**Fini quand (phase 3)**
- [ ] Tous les scénarios passent ; le total est noté dans `Docs/Port/RESUME.md` (systèmes, scénarios, états).
- [ ] `check-reference.mjs` ne signale aucun scénario périmé.

---

### PHASE 4 — Assets

#### U4.1 — Textures WebP des GLB
**Faire**
1. Vérifie dans la documentation du paquet glTFast installé s’il lit `EXT_texture_webp`. S’il le lit, note-le, saute les étapes 2 à 4 et vérifie seulement le rendu.
2. Écris `Tools/AssetPipeline/convert-glb-textures.mjs`. Pour chaque GLB :
   1. lit le bloc JSON et le bloc binaire ;
   2. extrait chaque image `image/webp` ;
   3. la convertit en PNG avec `sips -s format png in.webp --out out.png` (macOS) ;
   4. remplace l’image dans le binaire ;
   5. réécrit `mimeType`, les vues de tampon et les décalages ;
   6. retire `EXT_texture_webp` de `extensionsUsed`, de `extensionsRequired` et des textures (source de repli).
3. Si `sips` échoue sur un fichier, utilise en repli le décodage par Chrome, comme dans `scripts/optimize-glb-textures.js` du web (import de `scripts/export-menu-gif.js` : `startBrowser`, puis un canvas).
4. Écris les fichiers convertis dans `Assets/Eredita/Art/Models/` en gardant l’arborescence du web. Vérifie chaque GLB réécrit (en-tête, tailles, alignement sur 4 octets).
5. Consigne chaque fichier dans `ASSETS.md` : taille avant et après, nombre de textures converties.

**Fini quand**
- [ ] Les 44 GLB concernés sont convertis et se relisent sans erreur.
- [ ] Aucun fichier du web n’a été modifié (`git -C web status` propre).

#### U4.2 — Import des modèles dans Unity
**Faire**
1. Copie tous les GLB utiles (liste U0.4), convertis ou non, dans `Art/Models/`.
2. Règle l’importeur glTFast :
   - animations en mode **Mecanim** générique (méthode d’animation de l’importeur), à vérifier sur un personnage ;
   - matériaux URP.
3. Écris `Editor/Import/ModelImportReport.cs` : charge chaque modèle importé et liste les erreurs, les avertissements, les clips d’animation trouvés, la taille de la boîte englobante et le nombre de triangles. Écris le tout dans `Docs/Verification/models-import.json`.
4. Compare les clips trouvés aux noms relevés en U0.4 (`Repos`, `Bonds`, `Recolte`, `Mort`…). Tout clip manquant donne une question.
5. Vérifie l’orientation : place `plaine.glb`, `littoral_rouge.glb` et un personnage dans une scène de test, et compare avec une capture du web (orientation de la mer, avant du personnage).

**Fini quand**
- [ ] 100 % des modèles utiles sont importés sans erreur ; le rapport est enregistré.
- [ ] L’orientation est validée par capture côte à côte (web et Unity).

#### U4.3 — Matériaux
**Faire**
1. Crée un Shader Graph URP `Eredita/LitVertexColor` (couleur des sommets × couleur de base, ombres). Le web colore les enclos, les champs, les rochers et la mer par sommets : c’est une leçon du portage Unreal.
2. Écris `Editor/Import/MaterialFixer.cs`. Il applique ce matériau aux maillages qui ont des couleurs de sommets et pas de texture, et garde les matériaux PBR des personnages.
3. Reprends dans un `ScriptableObject` `TeamColors` les couleurs du web pour Rouge et Bleu (repères d’équipe des figurines, `board3d.js`).

**Fini quand**
- [ ] Une scène de revue (`Scenes/Review/Models.unity`) montre tous les modèles en grille ; la capture est relue, sans magenta ni modèle noir.

#### U4.4 — Animations des personnages
**Faire**
1. Pour chaque personnage animé (13 GLB), crée par script un `AnimatorController` avec un état par clip et un paramètre par action (repos, marche, attaque, travail, mort…). Garde les mêmes noms d’actions que les `*-model.js` du web.
2. Crée dans `Presentation` un composant `CharacterAnimation` avec `Play(action, fondu)`, `Freeze(bool)` pour la pause et `DeathProgress`, comme dans le web.
3. Construis une scène de revue qui joue chaque clip de chaque personnage, avec des captures.

**Fini quand**
- [ ] Chaque clip de chaque personnage est joué et capturé ; les clips manquants sont notés.

#### U4.5 — Images
**Faire**
1. Convertis les WebP utiles en PNG avec `sips` : illustrations des légendes, cartes des biomes, fonds de régions, boutique, panorama du menu (`menu-360.webp`), cristal, logo.
2. Réglages d’import :
   - illustrations et logo en type Sprite, sans compression visible ;
   - panorama en Texture 2D, taille maximale adaptée (vérifier la dimension réelle, Unity accepte au plus 16 384 px).
3. Liste chaque image avec son usage dans `ASSETS.md`.

**Fini quand**
- [ ] Toutes les images référencées par le web existent dans Unity ; aucune n’est floue sur une capture en 2560 × 1440.

#### U4.6 — Sons et vidéos
**Faire**
1. Convertis les 24 voix M4A : `afconvert -f WAVE -d LEI16@44100 in.m4a out.wav`. Unity les recompresse en Vorbis.
2. Importe les MP3 et WAV tels quels. Musiques : chargement en flux (`Streaming`). Effets : `Decompress On Load`.
3. Importe les 5 MP4 dans `Art/Video/`. Vérifie la lecture avec un `VideoPlayer` dans une scène de test (macOS).
4. Respecte les sources et licences indiquées dans `assets/audio/interface/SOURCE.md` et `assets/audio/tutorial/VOIX.md` ; recopie-les dans `ASSETS.md`.

**Fini quand**
- [ ] Chaque son se joue dans une scène de test ; chaque vidéo se lit en boucle.

#### U4.7 — Catalogue des modèles
**Faire**
1. Crée un `ScriptableObject` `ModelCatalog`. Il associe chaque clé de la configuration web (`characterModels`, `villageModels`, `cropModels`, `livestockModels`, `terrainModels`, `transportModels`, `constructionSiteModel`, `environment3d.models`…) à son prefab Unity.
2. Ajoute le test `ModelCatalogTests` : chaque clé de `config.json` qui désigne un modèle a un prefab, et chaque prefab du catalogue existe.

**Fini quand**
- [ ] Le test passe ; aucun modèle n’est désigné par un chemin écrit en dur dans le code.

#### U4.8 — Rattrapage de fin de phase
Applique la procédure de U1.7.

---

### PHASE 5 — Partie solo jouable sur le plateau 3D (jalon J2)

#### U5.1 — Boucle de jeu Unity
**Faire**
1. Crée dans `Game` un composant `MatchRunner` (scène `Match`). Il détient `GameState`, `GameController` et `IRandom` (`SystemRandom` en jeu).
2. Dans `Update()`, il calcule `delta = Time.unscaledDeltaTime`, le borne par `Config.simulation.maxDelta`, puis appelle `controller.Update(delta)` si la partie tourne, n’est pas en pause et qu’aucun écran de chargement ne la retient (U8.3).
3. Il expose l’événement `StateChanged` (pour l’interface) et `GetState()` en lecture.
4. Une session (`MatchSession`) choisit le mode (`solo`, `local`, `tutorial`, puis `host` et `guest`) et le format, comme `Network.startMode` du web.

**Fini quand**
- [ ] Un test PlayMode lance une partie solo, fait avancer 10 s et vérifie que `preparationRemaining` diminue, puis que l’IA agit (son état change).

#### U5.2 — Géométrie du plateau
**Lire** : `board3d.js` (`laneCount`, `terrainWidthScale`, `laneSpacing`, `boardWidth`, `laneX`, `combatZ`, `presentationScale`), `Config.board`, `Config.boardProjection`, `Config.villagePresentation`.

**Faire**
1. Porte ces fonctions dans `Presentation/BoardLayout.cs` (pures, testables).
2. Exporte depuis le web des valeurs de référence : pour chaque format, `laneX(lane)`, `combatZ(position)` pour des positions de 0 à 100 par pas de 10, la largeur du plateau. Ajoute un test.
3. Documente le repère dans `Docs/Port/PLATEAU.md` :
   - x : colonnes ;
   - z : de la porte Rouge à la porte Bleue ;
   - correspondance de la position 0–100 ;
   - `terrainOffset` ;
   - élargissement du format Simplifié.

**Fini quand**
- [ ] Les positions de référence sont identiques à 1e-6 près.

#### U5.3 — Terrains et régions
**Faire**
1. Crée `BoardView` : une tuile par région, avec le modèle de terrain de son biome (Littoral rouge et Littoral bleu distincts), dans la bonne orientation par camp.
2. Reconstruis la tuile quand le biome change pendant le choix des terres, sans doublon (leçon Unreal).

**Fini quand**
- [ ] Les captures des formats Simplifié et Classique, au choix des terres et au lancement, correspondent aux captures du web (même biome au même endroit, mer du bon côté).

#### U5.4 — Villages et bâtiments
**Faire**
1. Pose les villages T1 à T3 : hôtel, remparts, feu. À la destruction : effondrement de la façade, feu éteint, habitants masqués (GDD, section des remparts, ligne 2394).
2. Pose la Bergerie, l’Artisanat et la Boucherie T1 à T3, et les chantiers (panneau tourné vers la caméra) pour les bâtiments absents.
3. Ajoute une fumée sous un seuil de PV, si le web en a une (vérifie `board3d.js`).

**Fini quand**
- [ ] Les captures T1, T2, T3, chaque bâtiment, un village détruit et un chantier sont comparées au web.

#### U5.5 — Emplacements : cultures et élevages
**Faire**
1. Affiche les cultures et élevages selon leur type et leur niveau (petit, moyen, grand), à l’emplacement du slot.
2. Applique l’échelle visuelle `villagePresentation.slotScale` (0,86 au 2 décembre 2026), seulement à l’affichage.
3. Mets à jour un seul slot sans toucher aux autres (plantation, amélioration, retrait).

**Fini quand**
- [ ] La capture d’un village avec 4 slots variés correspond au web ; un test PlayMode vérifie qu’une amélioration remplace le seul modèle concerné.

#### U5.6 — Personnages et unités
**Faire**
1. `CharacterView` : un objet par habitant ou par unité, identifié par son `id`. Il est créé, déplacé et supprimé en comparant l’état à chaque image (pas de reconstruction totale).
2. Position : `CharacterAI.residentPoint` pour les habitants locaux, position de combat pour les unités.
3. Animation selon l’état (repos, marche, travail, attaque, mort), figée en pause.
4. Barres de vie et repères d’équipe : porte `character-hud.js`.
5. Pêcheurs tournés vers l’eau (mer, ou lac d’A Fata hors Littoral) ; habitants disponibles en cercle autour du feu (leçon Unreal A1).

**Fini quand**
- [ ] Après 60 s de partie solo, la capture montre agriculteurs, bergers, pêcheurs, guerriers en marche et un combat ; un test PlayMode vérifie qu’il y a autant d’objets que d’entités dans l’état.

#### U5.7 — Caméra de stratégie
**Lire** : `strategy-camera.js`, `Config.strategyCamera`.

**Faire**
1. Porte l’orbite, le zoom (molette), les limites, le recentrage et `focusVillage`. Un glissement de souris oriente la caméra sans sélectionner.
2. Cadre les 2 et 4 régions par camp.

**Fini quand**
- [ ] Les captures par défaut en Simplifié et en Classique correspondent au cadrage web en 1440 × 900 et en 1280 × 720.

#### U5.8 — Lumière et post-traitement
**Faire**
1. Porte `lighting-manager.js` (soleil, ciel, ombres) et `post-processing.js` en profils `Volume` URP (étalonnage, brume, occlusion ambiante si disponible).
2. Porte les niveaux de qualité de `Config.graphics` (`graphics-settings.js`) en niveaux de qualité Unity, avec un réglage dans les options.

**Fini quand**
- [ ] Les captures en qualité basse, moyenne et haute sont relues et comparées au web.

#### U5.9 — Sélection et clic sur le plateau
**Lire** : `map-interaction.js`, `board3d.js` (`targetAt`, `selectAt`, `dropTargetAt`), §79.

**Faire**
1. Ajoute une détection par rayon : village, slot, habitant, bâtiment ou chantier. Elle déclenche les mêmes commandes que le web (`selectVillage`…). Contour doré sur l’élément choisi.
2. Les pouvoirs de légende qui visent une région restent prioritaires sur la sélection.

**Fini quand**
- [ ] Un test PlayMode clique sur chaque type de cible et vérifie la commande envoyée ; les ennemis ne sont pas contrôlables.

#### U5.10 — Interface de débogage (temporaire)
**Faire**
1. Ajoute un panneau UI Toolkit minimal : or, chronomètre, sélection de village, liste des habitants avec leurs tâches, slots (planter, améliorer), bâtiments, boutique, lancement.
2. Il passe **uniquement** par les commandes du contrôleur. Il sera remplacé en phase 7.

**Fini quand**
- [ ] On peut jouer une partie solo de bout en bout avec cette interface.

#### U5.11 — Recette du jalon J2
**Faire**
1. Joue trois parties solo complètes (Simplifié, Classique, avec Overtime) en accéléré si besoin, avec des captures toutes les 2 minutes.
2. Compare avec trois parties web dans les mêmes conditions ; note les écarts visuels et de comportement.

**Fini quand**
- [ ] Trois parties vont jusqu’à la victoire ou à l’égalité sans erreur ; le rapport est dans `Docs/Verification/J2.md`.

#### U5.12 — Rattrapage de fin de phase
Applique la procédure de U1.7.

---

### PHASE 6 — Effets et paysage

| Tâche | Sujet | Web à porter | Fini quand |
|---|---|---|---|
| U6.1 | Feu et terrain brûlé d’U Diavule | `diavule-effects.js`, §68–70 | Flammes, sol brûlé, végétation masquée ; le lac épargné ; capture comparée |
| U6.2 | Brouillard d’I Lacramanti | `lacramanti-fog.js` | Brouillard d’une minute visible et correct ; capture |
| U6.3 | Lac d’A Fata | `fata-lake-model.js` | Eau qui ondule, rive, roseaux, apparition animée ; lac dans le coin fixe ; capture comparée |
| U6.4 | Serponchju | `serponchju-model.js` | Bonds, particules, taille correcte en XR plus tard ; capture |
| U6.5 | Flèches du Mauvais Présage et des tours | `board3d.js` (`syncOmenProjectiles`), archers des tours | Trajectoire en arc identique ; capture |
| U6.6 | Effets de compétences et morts | `board3d.js` (`animateCompetenceFx`, morts) | Ondes, « + », chute et mort ; capture |
| U6.7 | Barques et voiliers | `rowboat-model.js`, transport | Traversées visibles ; capture |
| U6.8a | Paysage : sol et régions | `environment.js`, `region-ground.js`, `terrain-generator.js` | Même graine (`environment3d.baseSeed`), mêmes biomes autour du plateau |
| U6.8b | Paysage : eau et mer | `water-renderer.js` | Mer prolongée et raccords ; capture |
| U6.8c | Paysage : végétation | `vegetation-manager.js`, `environment-models.js` | Instanciation par lots, zones dégagées (lac, chantiers), performances notées |
| U6.9 | Rattrapage de fin de phase | — | Procédure de U1.7 |

---

### PHASE 7 — Interface PC finale (UI Toolkit)

#### U7.1 — Thème et polices
**Faire**
1. Traduis `css/theme.css` en variables USS (`--ink`, `--gold`, `--surface-deep`…) dans `UI/Theme/Theme.uss`.
2. Polices selon D6, importées en Font Asset.
3. Plancher de lecture : aucun texte sous 12 px à l’échelle de référence 1440 × 900 (règle du 25 novembre 2026). Ajoute un test qui parcourt les UXML et USS.
4. Fais une page de revue de tous les styles de boutons et de fiches.

**Fini quand**
- [ ] Capture de la page de revue comparée aux couleurs du web.

#### U7.2 — Écran de chargement du lancement
**Lire** : section datée du 2 décembre 2026 « écrans de chargement », `js/loading-screen.js`, `css/loading-screen.css`.

**Faire**
1. Dans la scène `Boot` : blason « E » dans un anneau de progression, nom, étape et pourcentage, anecdote de légende ou conseil.
2. Étapes réelles : configuration, données, scène du menu chargée en arrière-plan (`SceneManager.LoadSceneAsync`, `allowSceneActivation`), décor du menu prêt.
3. Durée minimale et délai maximal tirés de `Config.loading.boot` ; fondu de `Config.loading.fadeMs`.

**Fini quand**
- [ ] Capture à mi-chargement ; un test PlayMode vérifie que le menu s’active seulement à la fin.

#### U7.3 — Menu principal
**Lire** : `MENU.md`, `INTRO.md`, `menu-scene.js`, `intro.js`, `intro-paint.js`, `css/menu.css`.

**Faire**
1. Décor : panorama 360° sur une sphère inversée, avec le shader du web (drapeau, brume, feu, particules), et le mode « Explorer le panorama ».
2. Révélation du logo de gauche à droite en 1,5 s ; F9 la rejoue, Échap la termine. Respecte le réglage de mouvement réduit.
3. Boutons : JOUER, LÉGENDES, ARBRE DE COMPÉTENCES, ÉTOILE DU DESTIN (avec compteur), RÉALITÉ MIXTE. Réglages : animations, son, musique, effets.

**Fini quand**
- [ ] Captures en 1440 × 900 et en 1280 × 720 comparées au web ; tout est utilisable au clavier et à la souris.

#### U7.4 — Parcours JOUER
**Lire** : §79 (section datée « parcours depuis JOUER »), `network.js` (`flowSteps`, `startMode`, `selectFormat`), écran `#setup-screen` d’`index.html`, `ui.js` (`setupLaunch`, `launchFromSetup`).

**Faire**
1. Fil d’étapes, choix du mode (Entraînement, Local, En ligne, Tutoriel) et du format.
2. Choix des terres : cartes de biomes avec images, sélection des régions à échanger, « Garder » et « Échanger », bouton « Lancer la partie » avec les mêmes libellés que `setupLaunch`.

**Fini quand**
- [ ] Le parcours complet en solo et en local est vérifié par un test PlayMode ; captures.

#### U7.5 — Écran de chargement avant la partie
**Faire**
1. Face-à-face : mode et format, deux camps (Vous, Adversaire, Joueur 1/2), villages avec leur biome, légende illustrée, barre de progression et conseil.
2. La partie est lancée mais **figée** pendant l’écran (`MatchRunner` ne la fait pas avancer) ; Échap bloqué.
3. Étapes réelles : modèles chargés (Addressables ou chargements asynchrones) et quelques images du plateau dessinées (`Config.loading.match.settleFrames`) ; minimum et maximum tirés de `Config.loading.match`.
4. En ligne : l’hôte attend l’invité (phase 9).

**Fini quand**
- [ ] Test PlayMode : `preparationRemaining` est inchangé pendant l’écran et diminue après ; captures en 1440 × 900 et en mobile si cible.

#### U7.6 — Interface de partie
**Lire** : §78–79 en entier, `ui.js`, `game-layout.js`, `css/game-layout.css`, `css/style.css`.

**Faire**, en sous-tâches (R12), dans cet ordre :
- **a.** bandeau d’état et chronomètre (préparation puis combat, Overtime) ;
- **b.** sélecteur de village ;
- **c.** inspecteur du village (PV, ressources locales, bâtiments, améliorations) ;
- **d.** slots 1 à 4 (cultures compatibles, élevages, N2/N3, vente remboursée en préparation, abattage, « Tout abattre », slots grisés) ;
- **e.** habitants (six fiches, actions Tous / Retirer tous / Prochains, §78–79) ;
- **f.** redirections après destruction ;
- **g.** fenêtre de fin de partie et récapitulatif (`state.matchStats`) ;
- **h.** fiches compactes sur la carte (`renderMapVillagePopups`).

**Fini quand**
- [ ] Chaque sous-partie est comparée par capture au web.
- [ ] La partie se joue entièrement sans l’interface de débogage, qui est supprimée.

#### U7.7 — Glisser-déposer des habitants
**Lire** : `resident-drag.js`, section datée du 30 novembre 2026, `Config.residentDrag`.

**Faire**
1. Glisser une fiche d’habitant ou une option de slot sur le plateau. Zones : enclos du village, défense, chasse.
2. Bulle « autorisé » ou « refusé » avec le motif exact du web (« Boucherie requise »…). Lâcher sur le lac d’A Fata donne la pêche.

**Fini quand**
- [ ] Test PlayMode reprenant les cas de `tests/resident-drag-browser.test.js` et `tests/fata-lake-browser.test.js`.

#### U7.8 — Menu Échap et fil d’événements
**Lire** : `game-menu.js`, `game-feed.js`.

**Faire**
1. Menu Échap : reprendre, son, qualité, abandon. Pause seulement en solo et en local.
2. Fil d’événements : alerte « village attaqué » avec cor, « −N » sur les fiches, objectifs « Premiers pas » en entraînement (mémorisés).

**Fini quand**
- [ ] Captures ; test d’abandon (l’adversaire gagne).

#### U7.9 — Boutique illustrée
**Lire** : `illustrated-shop.js`, `shop-scene.js`, `shop-decor.js`, `shop-materials.js`, `BOUTIQUE_3D.md`.

**Faire**
1. Fenêtre boutique avec sa scène 3D (animaux, outils, armures) et les règles de la phase 3.

**Fini quand**
- [ ] Achats et ventes vérifiés par test PlayMode ; capture comparée.

#### U7.10 — Bibliothèque des légendes et grimoire
**Lire** : section datée du 25 novembre 2026 (bibliothèque), `mythology-ui.js`, `css/legend-library.css`, `css/mythology.css`.

**Faire**
1. Étagère par classe, un livre par légende. Le livre ouvert se pose en bas de l’écran et la fiche **sort** du livre (règle du concepteur : le texte ne s’imprime pas sur les pages).
2. Fiche : cristal pouvoir/histoire, vidéo en boucle avec flash de couleur, image de secours.

**Fini quand**
- [ ] 16 livres ; chaque fiche s’ouvre ; captures.

#### U7.11 — Renforts en partie
**Lire** : `mythology-crystal.js`, `mythology-session.js`, §60–64.

**Faire**
1. Cristal en partie, deux propositions, choix, stock « LÉGENDES », activation avec ciblage de région (régions valides en surbrillance, refus avec motif).
2. Effets visuels de la phase 6 déclenchés par l’état.

**Fini quand**
- [ ] Chacune des 16 légendes est invoquée en partie solo, avec une capture de son effet.

#### U7.12 — Rattrapage de fin de phase
Applique la procédure de U1.7.

---

### PHASE 8 — Audio, tutoriel, méta-jeu, sauvegardes

| Tâche | Sujet | Web à porter | Fini quand |
|---|---|---|---|
| U8.1 | Audio | `audio.js` : musiques menu et combat, effets, réglages séparés Musique / Effets, mémorisés | Chaque réglage persiste après redémarrage |
| U8.2 | Profil local | `star-opening-profile.js`, `competences-profile.js`, `legend-levels.js` | Sauvegarde JSON dans `persistentDataPath`, versionnée, relue au lancement, migration testée |
| U8.3 | Retenue de simulation | `LoadingScreen.holding` → `MatchRunner` | Aucun pas de simulation tant qu’un écran retient la partie (test) |
| U8.4 | Tutoriel | `tutorial.js`, §93, `PARCOURS_NOUVEAU_JOUEUR.md`, `tutorial.json` | Toutes les étapes, voix (coupées par Son ou Effets), surlignages qui font défiler vers la cible, jeu libre ; le narrateur reprend après l’écran de chargement ; parcours complet en test PlayMode |
| U8.5 | Arbre de compétences | `competences.html`, `competences.js`, `COMPETENCES_IMPLEMENTATION.md` | Déblocages et effets en partie ; capture |
| U8.6 | Étoile du destin | `star-opening-ui.js`, §96 et ses sections datées | Ouverture, cristal, explosion finale, dernière touche, historique des packs, touches de triche en développement seulement |
| U8.7 | Journal d’équilibrage | `match-journal.js`, `equilibrage.html`, `EQUILIBRAGE.md` | Export CSV identique au web ; panneau de lecture |
| U8.8 | Mesure de fluidité | `perf-probe.js` | Images par seconde, 95e centile, appels de dessin, triangles, en mode développeur |
| U8.9 | Rattrapage de fin de phase | — | Procédure de U1.7 |

---

### PHASE 9 — Réseau (selon la décision D3)

#### U9.1 — Protocole
**Lire** : `network.js`, `MULTIJOUEUR.md`, `server.js` (lecture seule), `server-mythology.js`, `tests/network-server.test.js`, `tests/mythology-network.test.js`.

**Faire**
1. Documente dans `Docs/Port/RESEAU.md` :
   - chaque message (`create`, `join`, `created`, `joined`, `state`, `command`, `state-request`, `mythology`, `mythology-select`, `mythology-activate`, `mythology-execute`, `mythology-result`, `peer`, `error`), avec ses champs ;
   - qui l’envoie, et à quelle fréquence (état toutes les 0,1 s) ;
   - l’ordre au démarrage.
2. Documente la commande `matchReady` de l’invité et `state.matchLoading` (section du 2 décembre 2026).

**Fini quand**
- [ ] La fiche est complète et relue contre le code.

#### U9.2 — Transport
**Faire, option B (WebSocket vers `server.js`)**
1. Écris un client `System.Net.WebSockets.ClientWebSocket` avec envoi et réception sur un fil séparé, et une file vers le fil principal.
2. Lance `npm start` du web (port 8765) dans un terminal, pour les essais seulement.
3. Vérifie la sérialisation de l’état C# : `JSON identique au web` (même forme), sinon `server-mythology.js` ne fonctionnera pas.

**Faire, option A (Netcode for GameObjects)**
1. Utilise des messages nommés (pas un objet réseau par entité), dans un modèle hôte-autorité avec instantanés.
2. Documente ce qui remplace l’autorité serveur des renforts.

**Fini quand**
- [ ] Deux instances Unity sur le même Mac créent et rejoignent un salon par code.

#### U9.3 — Hôte et invité
**Faire**
1. L’hôte simule et envoie l’état toutes les 0,1 s ; l’invité applique l’état et envoie ses commandes ; les commandes sont autorisées comme dans `onlineAllowed`.
2. Garde la vue locale de l’invité (`restoreView`) ; tiens à jour les reçus de boutique (`ShopTransactions.observe`).

**Fini quand**
- [ ] Une partie complète entre deux instances, avec des achats, des combats et une fin de partie.

#### U9.4 — Renforts en ligne
**Fini quand**
- [ ] Les propositions restent privées par joueur ; le choix et l’activation passent par l’autorité ; test avec deux instances.

#### U9.5 — Chargement synchronisé
**Fini quand**
- [ ] L’hôte attend la commande `matchReady` de l’invité (au plus `peerTimeoutMs`) ; les deux écrans se lèvent ensemble ; test.

#### U9.6 — Deux vraies machines et Internet
**Fini quand**
- [ ] Une partie entre deux Mac en Wi-Fi, puis par l’adresse publique si D3 l’autorise ; rapport dans `Docs/Verification/reseau.md`.

#### U9.7 — Rattrapage de fin de phase
Applique la procédure de U1.7.

---

### PHASE 10 — Quest 3 en réalité mixte (si D1 et D10 la retiennent)

**Prérequis (concepteur)** : module « Android Build Support » (avec OpenJDK et SDK/NDK) ajouté à l’éditeur 6000.6.8f1 dans Unity Hub ; casque en mode développeur ; câble ou Wi-Fi ADB.

| Tâche | Sujet | Lire | Fini quand |
|---|---|---|---|
| U10.1 | Paquets XR et compilation vide | `QUEST3.md` | Paquets de la section 6 installés ; une application vide s’ouvre en passthrough sur le casque |
| U10.2 | Placement du plateau sur la table | `xr-placement.js`, `MR_INTERFACE.md` | Détection de plan (AR Foundation), repère confirmé à la gâchette, placement manuel de secours, réglage de hauteur et de taille |
| U10.3 | Rendu du plateau en XR | `board3d.js` (mode XR : plateau d’origine, sans paysage PC) | Plateau à l’échelle de la table ; particules à la bonne taille (`getWorldScale`) |
| U10.4 | Panneaux de jeu | `xr-ui.js`, `xr-windows.js`, `xr-dashboard.js`, `xr-design.js` | Panneaux en espace monde (technologie décidée selon D5), lisibles, déplaçables ; parcours de partie complet |
| U10.5 | Entrées | `xr-input.js`, `xr-interactions.js` | Rayon, gâchette, mains si disponibles ; mêmes commandes que le PC |
| U10.6 | Menu VR et décor | `menu-vr.js`, `xr-environment.js` | Accueil panoramique et autel ; décor corse autour du plateau au lancement de la préparation ; « Voir ma pièce » |
| U10.7 | Performances Quest | `perf-probe.js` | Mesures notées : images par seconde, appels de dessin, triangles ; réglage de qualité XR |
| U10.8 | Rattrapage de fin de phase | — | Procédure de U1.7 |

---

### PHASE 11 — Performance, livraison, recette

| Tâche | Sujet | Fini quand |
|---|---|---|
| U11.1 | Performance PC | 60 unités sur le plateau : mesure des images par seconde ; fusion des matériaux trop nombreux (Lion de Roccapina, 35 matériaux selon le portage Unreal) ; niveaux de détail des personnages ; rapport |
| U11.2 | Application Mac autonome | `Tools/unity-build-mac.sh` ; une partie complète dans l’application compilée ; victoire, égalité, Overtime |
| U11.3 | Application Windows | Compilation Windows, si le module est installé (accord) ; essai sur une machine Windows |
| U11.4 | Nettoyage | Aucun fichier mort ; aucune interface de débogage en version de production ; `OPEN_QUESTIONS.md` à jour |
| U11.5 | Recette avec testeurs | Fiche de séance reprise de `PARCOURS_NOUVEAU_JOUEUR.md` ; journal d’équilibrage exporté |
| U11.6 | Bilan | `Docs/BILAN.md` : ce qui est porté, les écarts, les questions restantes, les mesures |

---

## 10. Ce que tu ne dois jamais faire

- Modifier le jeu web, son dépôt git ou son serveur.
- Pousser un commit, créer un dépôt distant, activer un service payant ou en ligne sans accord.
- Corriger une règle « bizarre » sans question préalable (exemple connu : l’Agriculteur qui mène à la Bergerie est volontaire).
- Écrire une valeur d’équilibrage en dur.
- Passer à la tâche suivante avec un test rouge, une capture non relue ou un journal non rempli.
- Faire plusieurs tâches dans un même commit.
