# Parcours d’un nouveau joueur — fiche d’observation

Pour une séance avec une personne qui n’a **jamais joué** à Eredità : menu, armurerie, tutoriel, puis une première partie contre l’IA.
Durée prévue : 30 à 40 minutes. Un parcours automatique complet (menu → fin du tutoriel) prend environ 3 minutes ; une vraie personne en met plutôt 8 à 15.

## Préparer

- Ouvrir le jeu dans une **fenêtre de navigation privée** : le profil est vierge, comme pour une première visite (pas d’étoiles ouvertes, collection de départ, tutoriel jamais vu).
- Adresse : `https://bouguibougua.github.io/-redita/` (ajouter `?perf=1` pour noter aussi la fluidité).
- **Son allumé**, volume confortable : le narrateur du tutoriel parle (voix de synthèse).
- Écran d’ordinateur portable ou plus grand. Le parcours a été vérifié en 1366×768, 1440×900 et 1920×1080.
- Avoir cette fiche, un chronomètre, et de quoi noter.

## Règles pendant la séance

- Dire au joueur : « Je teste le jeu, pas toi. Pense à voix haute : dis ce que tu cherches, ce que tu crois qu’il va se passer. »
- **Ne pas aider**, ne pas montrer l’écran du doigt. Si le joueur est bloqué plus de 2 minutes, noter l’heure et l’endroit, puis donner l’indice le plus petit possible.
- Noter les mots exacts du joueur quand il hésite ou se trompe : ce sont les meilleures pistes.

## Grille d’observation

Pour chaque étape : ce qui doit se passer, puis ce qu’il faut surveiller. Cocher ✓ (seul), ~ (hésitation) ou ✗ (bloqué / aidé), et noter le temps.

| Étape | Ce qui doit se passer | À surveiller | ✓ ~ ✗ | Temps | Notes |
|---|---|---|---|---|---|
| 1. Menu principal | Le joueur trouve **JOUER** | Va-t-il d’abord vers l’Étoile du destin ? Comprend-il ce que c’est ? | | | |
| 2. Armurerie | Il trouve **Suivre le tutoriel** (petit lien sous les étapes, en haut) | **Point sensible** : la grande carte **Entraînement** porte « Conseillé pour débuter ». La choisit-il à la place du tutoriel ? Si oui, le laisser faire 2 minutes, puis le ramener au tutoriel. | | | |
| 3. Narrateur, choix du territoire | Clique pour avancer les répliques | Entend-il la voix ? La trouve-t-il gênante (voix de synthèse) ? Comprend-il qu’il faut cliquer ? | | | |
| 4. Échange d’un terrain | Choisit le Littoral (région 2), puis **Échanger la sélection** : il obtient une Montagne | Comprend-il pourquoi échanger ? | | | |
| 5. Lancement | Clique **Lancer la partie** (mis en évidence) | | | | |
| 6. Présentation du plateau | Écoute 5 répliques (deux villages de chaque côté, objectif, attaque, phase de préparation) | Retient-il l’objectif ? (le lui demander à la fin) Remarque-t-il « Préparation » sur l’horloge ? | | | |
| 7. Quatre champs de blé | Clique les 4 cases de la Plaine 1 | **Point sensible** : les cases sont petites et voisines du village. Clique-t-il ailleurs ? | | | |
| 8. Récolte | Choisit un habitant disponible, puis **Agriculture** ; 2 s plus tard, le narrateur parle de la boutique | Trouve-t-il le panneau des habitants à gauche ? Comprend-il qu’on peut vendre le blé ? | | | |
| 9. Bergerie | **Construire** sous Bergerie (en bas) | Comprend-il le lien entre Bergerie et Agriculture (étoile) ? | | | |
| 10. Alerte d’attaque | Choisit un habitant, puis **Attaquer** | Repère-t-il l’ennemi sur la carte ? | | | |
| 11. Artisanat | **Construire** sous Artisanat | | | | |
| 12. Tous guerriers / attaque générale | La réplique parle du menu **Mode de combat**, puis du bouton **Tous** sous Attaquer | **Point sensible** : seul **Tous** est mis en évidence ; le menu Mode de combat ne l’est pas. Le cherche-t-il ? | | | |
| 12 bis. Légendes | Après l’attaque générale, ouvre le cristal et choisit **A Signadora** (U Magu est refusée) | Trouve-t-il le cristal ? Comprend-il qu’il garde la légende pour plus tard ? | | | |
| 13. Premier village détruit | Le narrateur le laisse finir seul | Sait-il quoi faire ensuite ? | | | |
| 14. Montagne et Littoral | Explication quand il sélectionne sa Montagne ou le Littoral adverse | Comprend-il qu’il faut traverser la mer pour atteindre le Littoral ? | | | |
| 14 bis. A Strega | À la moitié des PV du 2e village adverse, sa Montagne est maudite, le jeu ralentit puis s’arrête : il invoque A Signadora depuis **Vos légendes** | Retrouve-t-il la légende dans son stock ? Combien de temps avant l’arrêt complet ? | | | |
| 15. Fin du tutoriel | Détruit les 2 villages, **Retour au menu** | Combien de temps pour finir seul ? | | | |
| 16. Première partie | Armurerie → **Entraînement** contre l’IA, jusqu’au bout | Utilise-t-il le cristal des légendes ? Ouvre-t-il la boutique ? Abandonne-t-il ? | | | |

## Après la séance (5 minutes)

1. « Raconte-moi le but du jeu en une phrase. »
2. « À quel moment tu t’es senti perdu ? »
3. « Qu’est-ce que tu as préféré ? Qu’est-ce qui t’a ennuyé ? »
4. « La voix du narrateur : utile, gênante, indifférente ? »
5. « Tu rejouerais ? Pourquoi ? »

## Ce que le jeu note tout seul

- La première partie (pas le tutoriel) est enregistrée dans le **journal d’équilibrage** : ouvrir `equilibrage.html` dans le même navigateur, puis **Exporter en JSON** avant de fermer la fenêtre privée (elle efface tout en se fermant).
- Avec `?perf=1`, la section **Fluidité mesurée** de la même page garde les images par seconde de la séance.

## Vérifié avant la séance (30 novembre 2026)

Parcours automatique avec de vrais clics souris, de l’accueil au jeu libre, en 1366×768, 1440×900 et 1920×1080. Il a trouvé et fait corriger quatre blocages :

- **Plateau 2D cassé depuis le 4 novembre.** Chaque région rouge était écrasée à 6 px de haut et la frontière recouvrait ses cases : l’étape des champs de blé était impossible à la souris.
- **Clic avalé par un habitant.** Pendant l’étape des champs, un clic sur un habitant debout sur une case ouvrait sa fiche, qui cachait à son tour les autres cases. Ce clic pose maintenant le champ.
- **Bouton Attaquer hors de l’écran** sur un portable 1366×768. Les boutons mis en évidence défilent maintenant jusqu’à être visibles.
- **Surbrillance des cases.** Elle disparaissait au fil des champs posés.
