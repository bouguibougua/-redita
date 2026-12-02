"use strict";

// Données et positions du menu joueur fourni dans Eredita 3.zip.
const competenceSkills = [
  // Attaque
  {
    id: "0-0", branch: 0, index: 0,
    name: "Attaque +",
    desc: "Augmente les dégâts des troupes.",
    prices: [25, 50, 75], bonuses: ["1 dégât", "2 dégâts", "3 dégâts"],
    icon: "⚔",
    x: 497.84954833984375, y: 281.25517517089844
  },
  {
    id: "0-1", branch: 0, index: 1,
    name: "PV +",
    desc: "Augmente les points de vie des habitants.",
    prices: [25, 50, 75], bonuses: ["2 PV", "4 PV", "6 PV"],
    icon: "♥",
    x: 544.8925170898438, y: 248.5891033935547
  },
  {
    id: "0-2", branch: 0, index: 2,
    name: "Vitesse +",
    desc: "Augmente la vitesse de déplacement des habitants.",
    prices: [25, 50, 75], bonuses: ["2 %", "4 %", "6 %"],
    icon: "➶",
    x: 445.9984130859375, y: 266.6547009277344
  },
  {
    id: "0-3", branch: 0, index: 3,
    name: "Critique",
    desc: "Donne aux troupes une chance d’infliger un coup critique qui double les dégâts.",
    prices: [100, 200, 300], bonuses: ["3 %", "6 %", "10 %"],
    icon: "✦",
    x: 489.4559631347656, y: 224.35619262695312
  },
  {
    id: "0-4", branch: 0, index: 4,
    name: "Fidèle compagnon",
    desc: "Améliore les statistiques du chien.",
    prices: [50, 100, 150], bonuses: ["15 %", "30 %", "50 %"],
    icon: "♞",
    x: 434.3902587890625, y: 199.87080505371094
  },
  {
    id: "0-5", branch: 0, index: 5,
    name: "Petit bulldozer",
    desc: "Améliore les statistiques du sanglier.",
    prices: [50, 100, 150], bonuses: ["15 %", "30 %", "50 %"],
    icon: "♞",
    x: 417.59295654296875, y: 158.45429077148438
  },
  {
    id: "0-6", branch: 0, index: 6,
    name: "Massacreur",
    desc: "Augmente les dégâts infligés aux structures adverses, à l’exception des remparts.",
    prices: [50, 100, 150], bonuses: ["1 dégât", "3 dégâts", "5 dégâts"],
    icon: "⚒",
    x: 389.01910400390625, y: 220.08829345703126
  },
  {
    id: "0-7", branch: 0, index: 7,
    name: "First Strike",
    desc: "Augmente les dégâts du premier coup porté par un habitant à une cible.",
    prices: [150, 300, 450], bonuses: ["10 %", "20 %", "30 %"],
    icon: "⚡",
    x: 366.2886657714844, y: 172.135732421875
  },
  {
    id: "0-8", branch: 0, index: 8,
    name: "Prière offensive",
    desc: "Augmente les chances d’obtenir une légende d’attaque lors d’un tirage.",
    prices: [75, 150, 225], bonuses: ["50 %", "100 %", "200 %"],
    icon: "♰",
    x: 380.525634765625, y: 115.7311782836914
  },
  {
    id: "0-9", branch: 0, index: 9,
    name: "Sniper",
    desc: "Augmente la portée des archers.",
    prices: [75, 150, 225], bonuses: ["0,5", "1", "1,5"],
    icon: "◎",
    x: 344.16644287109375, y: 125.87641632080079
  },
  {
    id: "0-10", branch: 0, index: 10,
    name: "Affamer",
    desc: "Augmente la vitesse de déplacement des ravageurs.",
    prices: [75, 150, 225], bonuses: ["5 %", "12,5 %", "25 %"],
    icon: "➶",
    x: 305.88414001464844, y: 139.66920959472657
  },
  {
    id: "0-11", branch: 0, index: 11,
    name: "Artisanat +",
    desc: "Augmente les bonus de l’artisanat à chaque niveau d’amélioration.",
    prices: [200, 400, 600], bonuses: ["2 PV / 1 dégât", "3 PV / 1 dégât", "5 PV / 2 dégâts"],
    icon: "⚒",
    x: 318.8870086669922, y: 68.67498538970946
  },
  {
    id: "0-12", branch: 0, index: 12,
    name: "Outils +",
    desc: "Augmente les dégâts des outils par palier.",
    prices: [100, 200, 300], bonuses: ["0,5 dégât", "1 dégât", "1,5 dégât"],
    icon: "⚒",
    x: 232.0826416015625, y: 89.05998107910156
  },
  {
    id: "0-13", branch: 0, index: 13,
    name: "Âge de pierre",
    desc: "Donne une chance de commencer la partie avec des outils en pierre sur un terrain choisi au hasard.",
    prices: [100, 200, 300], bonuses: ["30 %", "60 %", "100 %"],
    icon: "◆",
    x: 251.1094970703125, y: 45.08318328857422
  },
  {
    id: "0-14", branch: 0, index: 14,
    name: "Légende offensive",
    desc: "Chaque légende d’attaque choisie donne un bonus permanent de dégâts à toutes les troupes. Ces bonus se cumulent.",
    prices: [100, 200, 300], bonuses: ["1 dégât", "2 dégâts", "3 dégâts"],
    icon: "⚔",
    x: 273.79954528808594, y: 108.07537063598633
  },
  {
    id: "0-15", branch: 0, index: 15,
    name: "Rage",
    desc: "Chaque coup réussi sur une même cible accélère les attaques suivantes de la troupe, jusqu’à 10 cumuls. Le premier coup garde la vitesse normale. Le compteur repart à zéro si la troupe change de cible, si elle meurt ou si sa cible meurt. Sans effet sur les déplacements ni sur les dégâts.",
    prices: [250, 500, 750], bonuses: ["+2 % par coup, 10 cumuls max.", "+4 % par coup, 10 cumuls max.", "+6 % par coup, 10 cumuls max."],
    icon: "♨",
    x: 158.6036376953125, y: 117.40747613906859
  },
  // Défense
  {
    id: "1-0", branch: 1, index: 0,
    name: "Bâtiment +",
    desc: "Augmente les points de vie des bâtiments.",
    prices: [25, 50, 75], bonuses: ["25 PV", "50 PV", "75 PV"],
    icon: "⌂",
    x: 702.1504516601562, y: 338.74482482910156
  },
  {
    id: "1-1", branch: 1, index: 1,
    name: "Rempart +",
    desc: "Augmente les points de vie des remparts.",
    prices: [25, 50, 75], bonuses: ["50 PV", "75 PV", "100 PV"],
    icon: "▥",
    x: 655.1074829101562, y: 371.4108966064453
  },
  {
    id: "1-2", branch: 1, index: 2,
    name: "Champ +",
    desc: "Augmente les points de vie des champs.",
    prices: [25, 50, 75], bonuses: ["20 PV", "40 PV", "60 PV"],
    icon: "♧",
    x: 754.0015869140625, y: 353.3452990722656
  },
  {
    id: "1-3", branch: 1, index: 3,
    name: "Immortel",
    desc: "Donne à une troupe une chance de survivre à un coup mortel avec 1 PV. L’effet ne s’applique pas si la troupe a déjà 1 PV.",
    prices: [100, 200, 300], bonuses: ["5 %", "10 %", "15 %"],
    icon: "♥",
    x: 710.5440368652344, y: 395.6438073730469
  },
  {
    id: "1-4", branch: 1, index: 4,
    name: "Défenseur",
    desc: "Débloque la tâche « Défenseur ». Des habitants gardent le territoire de leur village, attaquent les ennemis qui y entrent sans les poursuivre au-delà, puis reprennent leur poste. La limite s’applique à chaque village. Les défenseurs comptent dans la population.",
    prices: [50, 100, 150], bonuses: ["1 défenseur par village", "3 défenseurs par village", "6 défenseurs par village"],
    icon: "♜",
    x: 765.6097412109375, y: 420.1291949462891
  },
  {
    id: "1-5", branch: 1, index: 5,
    name: "Instinct de survie",
    desc: "Augmente les dégâts infligés par les alliés sur leur territoire lorsque les remparts du village ont subi des dégâts.",
    prices: [50, 100, 150], bonuses: ["2 dégâts", "4 dégâts", "6 dégâts"],
    icon: "⚔",
    x: 782.4070434570312, y: 461.54570922851565
  },
  {
    id: "1-6", branch: 1, index: 6,
    name: "Piège +",
    desc: "Augmente le nombre de pièges de combat pouvant être placés sur le terrain.",
    prices: [50, 100, 150], bonuses: ["1", "2", "3"],
    icon: "⌘",
    x: 810.9808959960938, y: 399.9117065429688
  },
  {
    id: "1-7", branch: 1, index: 7,
    name: "Last Stand",
    desc: "Réduit les dégâts reçus par une troupe tant que ses PV sont strictement inférieurs à la moitié de ses PV maximums. Le bonus disparaît dès qu’elle remonte à 50 % et peut se réactiver plusieurs fois. Il s’applique avant la mort et avant Immortel.",
    prices: [150, 300, 450], bonuses: ["−10 % de dégâts reçus sous 50 % des PV", "−20 % de dégâts reçus sous 50 % des PV", "−30 % de dégâts reçus sous 50 % des PV"],
    icon: "⛨",
    x: 833.7113342285156, y: 447.864267578125
  },
  {
    id: "1-8", branch: 1, index: 8,
    name: "Prière défensive",
    desc: "Augmente les chances d’obtenir une légende de défense.",
    prices: [75, 150, 225], bonuses: ["50 %", "100 %", "200 %"],
    icon: "♰",
    x: 819.474365234375, y: 504.2688217163086
  },
  {
    id: "1-9", branch: 1, index: 9,
    name: "Champ épineux",
    desc: "Les champs et les élevages renvoient des dégâts à l’ennemi à chaque coup reçu.",
    prices: [75, 150, 225], bonuses: ["3 dégâts par coup", "6 dégâts par coup", "9 dégâts par coup"],
    icon: "♧",
    x: 855.8335571289062, y: 494.1235836791992
  },
  {
    id: "1-10", branch: 1, index: 10,
    name: "Tortue",
    desc: "Augmente les points de vie et les dégâts de la classe tank.",
    prices: [75, 150, 225], bonuses: ["25 PV et 1 dégât", "30 PV et 2 dégâts", "40 PV et 3 dégâts"],
    icon: "⛨",
    x: 894.1158599853516, y: 480.33079040527343
  },
  {
    id: "1-11", branch: 1, index: 11,
    name: "Défense à distance",
    desc: "Un archer posté sur une tour en bois derrière les remparts tire sur l’ennemi le plus proche. Sa portée s’étend jusqu’au-delà de la deuxième rangée de champs. La tour apparaît au lancement de la partie, ne compte pas dans la population et cesse de tirer si le village est détruit.",
    prices: [200, 400, 600], bonuses: ["9 s entre les tirs, 10 dégâts par flèche", "6 s entre les tirs, 10 dégâts par flèche", "3 s entre les tirs, 10 dégâts par flèche"],
    icon: "➶",
    x: 881.1129913330078, y: 551.3250146102905
  },
  {
    id: "1-12", branch: 1, index: 12,
    name: "Armure +",
    desc: "Augmente les points de vie conférés par les armures à chaque palier.",
    prices: [100, 200, 300], bonuses: ["2 PV", "4 PV", "6 PV"],
    icon: "⛨",
    x: 967.9173583984375, y: 530.9400189208984
  },
  {
    id: "1-13", branch: 1, index: 13,
    name: "Bien équipé",
    desc: "Donne une chance de commencer la partie avec une armure en cuir sur un terrain choisi au hasard.",
    prices: [100, 200, 300], bonuses: ["30 %", "60 %", "100 %"],
    icon: "⛨",
    x: 948.8905029296875, y: 574.9168167114258
  },
  {
    id: "1-14", branch: 1, index: 14,
    name: "Légende défensive",
    desc: "Chaque légende de défense choisie donne un bonus permanent de points de vie à toutes les troupes. Ces bonus se cumulent.",
    prices: [100, 200, 300], bonuses: ["2 PV", "4 PV", "6 PV"],
    icon: "♜",
    x: 926.2004547119141, y: 511.92462936401364
  },
  {
    id: "1-15", branch: 1, index: 15,
    name: "Indestructible",
    desc: "Le village se répare progressivement après 25 secondes sans subir de dégâts.",
    prices: [250, 500, 750], bonuses: ["1 PV/s", "2 PV/s", "3 PV/s"],
    icon: "▥",
    x: 1041.3963623046875, y: 502.5925238609314
  },
  // Maléfice
  {
    id: "2-0", branch: 2, index: 0,
    name: "Plaine +",
    desc: "Augmente les bonus du terrain de plaine.",
    prices: [25, 50, 75], bonuses: ["5 %", "10 %", "15 %"],
    icon: "♧",
    x: 702.1504516601562, y: 281.25517517089844
  },
  {
    id: "2-1", branch: 2, index: 1,
    name: "Littoral +",
    desc: "Augmente les bonus du terrain littoral.",
    prices: [25, 50, 75], bonuses: ["5 %", "10 %", "15 %"],
    icon: "≋",
    x: 655.1074829101562, y: 248.5891033935547
  },
  {
    id: "2-2", branch: 2, index: 2,
    name: "Montagne +",
    desc: "Augmente les bonus du terrain de montagne.",
    prices: [25, 50, 75], bonuses: ["5 %", "10 %", "15 %"],
    icon: "▲",
    x: 754.0015869140625, y: 266.6547009277344
  },
  {
    id: "2-3", branch: 2, index: 3,
    name: "Départ boosté",
    desc: "Accorde un bonus temporaire de récolte de 15 % au début de la partie, après la phase de préparation.",
    prices: [100, 200, 300], bonuses: ["30 s", "45 s", "60 s"],
    icon: "☀",
    x: 710.5440368652344, y: 224.35619262695312
  },
  {
    id: "2-4", branch: 2, index: 4,
    name: "En terre inconnue",
    desc: "Ralentit les ennemis sur votre territoire, y compris les légendes.",
    prices: [50, 100, 150], bonuses: ["3 %", "6 %", "10 %"],
    icon: "〰",
    x: 765.6097412109375, y: 199.87080505371094
  },
  {
    id: "2-5", branch: 2, index: 5,
    name: "Héritage",
    desc: "Quand un habitant meurt définitivement, il soigne une fois les habitants alliés vivants autour de lui, dans un rayon de la taille d’un champ. Les PV ne dépassent pas le maximum. Aucun effet si Immortel l’a sauvé.",
    prices: [50, 100, 150], bonuses: ["5 PV de soin de zone", "10 PV de soin de zone", "15 PV de soin de zone"],
    icon: "♥",
    x: 782.4070434570312, y: 158.45429077148438
  },
  {
    id: "2-6", branch: 2, index: 6,
    name: "Vampirisme",
    desc: "Lorsqu’un habitant élimine un ennemi, il récupère des points de vie.",
    prices: [50, 100, 150], bonuses: ["4 PV", "8 PV", "12 PV"],
    icon: "♠",
    x: 810.9808959960938, y: 220.08829345703126
  },
  {
    id: "2-7", branch: 2, index: 7,
    name: "Mauvais présage",
    desc: "À la mort d’un habitant, donne une chance d’appliquer Mauvais présage à l’ennemi qui l’a tué.",
    prices: [150, 300, 450], bonuses: ["5 %", "10 %", "15 %"],
    icon: "☠",
    x: 833.7113342285156, y: 172.135732421875
  },
  {
    id: "2-8", branch: 2, index: 8,
    name: "Prière maléfique",
    desc: "Augmente les chances d’obtenir une légende d’enchantement.",
    prices: [75, 150, 225], bonuses: ["50 %", "100 %", "200 %"],
    icon: "♰",
    x: 819.474365234375, y: 115.7311782836914
  },
  {
    id: "2-9", branch: 2, index: 9,
    name: "Halte",
    desc: "Les habitants récupèrent des points de vie lorsqu’ils sont au village sans tâche.",
    prices: [75, 150, 225], bonuses: ["1 PV toutes les 2 s", "2 PV toutes les 2 s", "3 PV toutes les 2 s"],
    icon: "♥",
    x: 855.8335571289062, y: 125.87641632080079
  },
  {
    id: "2-10", branch: 2, index: 10,
    name: "Naufrage",
    desc: "Donne une chance de faire couler le bateau d’un adversaire au beau milieu de sa traversée.",
    prices: [75, 150, 225], bonuses: ["2 %", "4 %", "8 %"],
    icon: "⚓",
    x: 894.1158599853516, y: 139.66920959472657
  },
  {
    id: "2-11", branch: 2, index: 11,
    name: "Légende rapide",
    desc: "Réduit le temps d’attente entre deux tirages de légendes.",
    prices: [200, 400, 600], bonuses: ["5 s", "10 s", "15 s"],
    icon: "◷",
    x: 881.1129913330078, y: 68.67498538970946
  },
  {
    id: "2-12", branch: 2, index: 12,
    name: "Réincarnation",
    desc: "Chaque village adverse détruit définitivement rapporte des poussières d’étoiles neutres, une seule fois par village. Elles s’ajoutent aussitôt au solde neutre, sans multiplicateur de Noble victoire, et ne modifient pas les compétences équipées pendant la partie.",
    prices: [100, 200, 300], bonuses: ["2 poussières neutres par village détruit", "6 poussières neutres par village détruit", "10 poussières neutres par village détruit"],
    icon: "✦",
    x: 967.9173583984375, y: 89.05998107910156
  },
  {
    id: "2-13", branch: 2, index: 13,
    name: "Mort lucrative",
    desc: "Chaque élimination rapporte de l’argent.",
    prices: [100, 200, 300], bonuses: ["5", "10", "15"],
    icon: "$",
    x: 948.8905029296875, y: 45.08318328857422
  },
  {
    id: "2-14", branch: 2, index: 14,
    name: "Légende corrompue",
    desc: "Permet de dépenser de l’argent pour réduire le délai avant le prochain tirage de légende.",
    prices: [100, 200, 300], bonuses: ["120 / 5 s", "80 / 5 s", "50 / 5 s"],
    icon: "◷",
    x: 926.2004547119141, y: 108.07537063598633
  },
  {
    id: "2-15", branch: 2, index: 15,
    name: "Aux côtés des légendes",
    desc: "Donne une chance de commencer la partie avec un vœu supplémentaire.",
    prices: [250, 500, 750], bonuses: ["30 %", "60 %", "100 %"],
    icon: "✧",
    x: 1041.3963623046875, y: 117.40747613906859
  },
  // Bénéfice
  {
    id: "3-0", branch: 3, index: 0,
    name: "Récolte +",
    desc: "Augmente le rendement des récoltes.",
    prices: [25, 50, 75], bonuses: ["5 %", "10 %", "15 %"],
    icon: "♧",
    x: 497.84954833984375, y: 338.74482482910156
  },
  {
    id: "3-1", branch: 3, index: 1,
    name: "Élevage +",
    desc: "Augmente le rendement de l’élevage et la reproduction des animaux.",
    prices: [25, 50, 75], bonuses: ["5 %", "10 %", "15 %"],
    icon: "♞",
    x: 544.8925170898438, y: 371.4108966064453
  },
  {
    id: "3-2", branch: 3, index: 2,
    name: "Chasse +",
    desc: "Chaque récolte de chasse ou de pêche rapporte en plus un nombre aléatoire de ressources du même type, bornes comprises, déposées dans le village. Sans effet sur l’agriculture et l’élevage.",
    prices: [25, 50, 75], bonuses: ["+0–2 ressources", "+1–3 ressources", "+2–4 ressources"],
    icon: "➶",
    x: 445.9984130859375, y: 353.3452990722656
  },
  {
    id: "3-3", branch: 3, index: 3,
    name: "Bon départ",
    desc: "Permet de commencer la partie avec des quantités aléatoires de ressources.",
    prices: [100, 200, 300], bonuses: ["0 à 5 de chaque", "5 à 10 de chaque", "10 à 20 de chaque"],
    icon: "▣",
    x: 489.4559631347656, y: 395.6438073730469
  },
  {
    id: "3-4", branch: 3, index: 4,
    name: "Champ pas cher",
    desc: "Réduit le coût d’amélioration des champs.",
    prices: [50, 100, 150], bonuses: ["5 %", "10 %", "20 %"],
    icon: "♧",
    x: 434.3902587890625, y: 420.1291949462891
  },
  {
    id: "3-5", branch: 3, index: 5,
    name: "Élevage pas cher",
    desc: "Réduit le coût d’installation des élevages.",
    prices: [50, 100, 150], bonuses: ["10 %", "20 %", "30 %"],
    icon: "♞",
    x: 417.59295654296875, y: 461.54570922851565
  },
  {
    id: "3-6", branch: 3, index: 6,
    name: "Filet +",
    desc: "Augmente le nombre de filets de pêche et de pièges de chasse pouvant être placés.",
    prices: [50, 100, 150], bonuses: ["1", "2", "3"],
    icon: "▧",
    x: 389.01910400390625, y: 399.9117065429688
  },
  {
    id: "3-7", branch: 3, index: 7,
    name: "Geste commercial",
    desc: "Réduit le coût des objets dans la boutique.",
    prices: [150, 300, 450], bonuses: ["5 %", "10 %", "15 %"],
    icon: "$",
    x: 366.2886657714844, y: 447.864267578125
  },
  {
    id: "3-8", branch: 3, index: 8,
    name: "Prière bénéfique",
    desc: "Augmente les chances d’obtenir une légende utilitaire.",
    prices: [75, 150, 225], bonuses: ["50 %", "100 %", "200 %"],
    icon: "♰",
    x: 380.525634765625, y: 504.2688217163086
  },
  {
    id: "3-9", branch: 3, index: 9,
    name: "Têtu comme une mule",
    desc: "Améliore les statistiques de l’âne.",
    prices: [75, 150, 225], bonuses: ["×1,5", "×2", "×3"],
    icon: "♞",
    x: 344.16644287109375, y: 494.1235836791992
  },
  {
    id: "3-10", branch: 3, index: 10,
    name: "Inflation",
    desc: "Augmente le prix de vente des ressources dans la boutique.",
    prices: [75, 150, 225], bonuses: ["2,5 %", "5 %", "10 %"],
    icon: "$",
    x: 305.88414001464844, y: 480.33079040527343
  },
  {
    id: "3-11", branch: 3, index: 11,
    name: "Ingénierie",
    desc: "Réduit le coût de construction des bâtiments.",
    prices: [200, 400, 600], bonuses: ["5 %", "10 %", "20 %"],
    icon: "⚒",
    x: 318.8870086669922, y: 551.3250146102905
  },
  {
    id: "3-12", branch: 3, index: 12,
    name: "Surpopulation",
    desc: "Permet d’acheter un habitant. Le temps de recharge diminue à chaque niveau.",
    prices: [100, 200, 300], bonuses: ["45 s de recharge", "30 s de recharge", "15 s de recharge"],
    icon: "♟",
    x: 232.0826416015625, y: 530.9400189208984
  },
  {
    id: "3-13", branch: 3, index: 13,
    name: "Tacticien",
    desc: "Permet de transférer un habitant vers un autre de vos villages en le faisant glisser sur la colonne de ce village. Le temps de recharge diminue à chaque niveau.",
    prices: [100, 200, 300], bonuses: ["30 s", "15 s", "5 s"],
    icon: "⇄",
    x: 251.1094970703125, y: 574.9168167114258
  },
  {
    id: "3-14", branch: 3, index: 14,
    name: "Légende bénéfique",
    desc: "Chaque légende utilitaire choisie donne un bonus permanent de récolte et de reproduction à tous les villages. Ces bonus se cumulent.",
    prices: [100, 200, 300], bonuses: ["0,01", "0,02", "0,03"],
    icon: "✧",
    x: 273.79954528808594, y: 511.92462936401364
  },
  {
    id: "3-15", branch: 3, index: 15,
    name: "Noble victoire",
    desc: "Augmente la quantité de poussières d’étoiles gagnée en fin de partie.",
    prices: [250, 500, 750], bonuses: ["5 %", "12,5 %", "25 %"],
    icon: "♛",
    x: 158.6036376953125, y: 502.5925238609314
  },
];

// Les identifiants commencent à 0 et les pictogrammes suivent les numéros du PDF à partir de 1.
const competenceIcons = {
  "0-0": "assets/competences/attaque/01.png",
  "0-1": "assets/competences/attaque/02.png",
  "0-2": "assets/competences/attaque/03.png",
  "0-3": "assets/competences/attaque/04.png",
  "0-4": "assets/competences/attaque/05.png",
  "0-5": "assets/competences/attaque/06.png",
  "0-6": "assets/competences/attaque/07.png",
  "0-7": "assets/competences/attaque/08.png",
  "0-8": "assets/competences/attaque/09.png",
  "0-9": "assets/competences/attaque/10.png",
  "0-10": "assets/competences/attaque/11.png",
  "0-11": "assets/competences/attaque/12.png",
  "0-12": "assets/competences/attaque/13.png",
  "0-13": "assets/competences/attaque/14.png",
  "0-14": "assets/competences/attaque/15.png",
  "0-15": "assets/competences/attaque/16.png",
  "1-0": "assets/competences/defense/01.png",
  "1-1": "assets/competences/defense/02.png",
  "1-2": "assets/competences/defense/03.png",
  "1-3": "assets/competences/defense/04.png",
  "1-4": "assets/competences/defense/05.png",
  "1-5": "assets/competences/defense/06.png",
  "1-6": "assets/competences/defense/07.png",
  "1-7": "assets/competences/defense/08.png",
  "1-8": "assets/competences/defense/09.png",
  "1-9": "assets/competences/defense/10.png",
  "1-10": "assets/competences/defense/11.png",
  "1-11": "assets/competences/defense/12.png",
  "1-12": "assets/competences/defense/13.png",
  "1-13": "assets/competences/defense/14.png",
  "1-14": "assets/competences/defense/15.png",
  "1-15": "assets/competences/defense/16.png",
  "2-0": "assets/competences/malefice/01.png",
  "2-1": "assets/competences/malefice/02.png",
  "2-2": "assets/competences/malefice/03.png",
  "2-3": "assets/competences/malefice/04.png",
  "2-4": "assets/competences/malefice/05.png",
  "2-5": "assets/competences/malefice/06.png",
  "2-6": "assets/competences/malefice/07.png",
  "2-7": "assets/competences/malefice/08.png",
  "2-8": "assets/competences/malefice/09.png",
  "2-9": "assets/competences/malefice/10.png",
  "2-10": "assets/competences/malefice/11.png",
  "2-11": "assets/competences/malefice/12.png",
  "2-12": "assets/competences/malefice/13.png",
  "2-13": "assets/competences/malefice/14.png",
  "2-14": "assets/competences/malefice/15.png",
  "2-15": "assets/competences/malefice/16.png",
  "3-0": "assets/competences/benefice/01.png",
  "3-1": "assets/competences/benefice/02.png",
  "3-2": "assets/competences/benefice/03.png",
  "3-3": "assets/competences/benefice/04.png",
  "3-4": "assets/competences/benefice/05.png",
  "3-5": "assets/competences/benefice/06.png",
  "3-6": "assets/competences/benefice/07.png",
  "3-7": "assets/competences/benefice/08.png",
  "3-8": "assets/competences/benefice/09.png",
  "3-9": "assets/competences/benefice/10.png",
  "3-10": "assets/competences/benefice/11.png",
  "3-11": "assets/competences/benefice/12.png",
  "3-12": "assets/competences/benefice/13.png",
  "3-13": "assets/competences/benefice/14.png",
  "3-14": "assets/competences/benefice/15.png",
  "3-15": "assets/competences/benefice/16.png",
};

const competenceDesign = {
  primaryStarScale: 0.92,
  secondaryStarScale: 0.84,
  secondaryStarRotation: 45,
  starPointWidth: 0.34,
  octagonRadius: 31,
  starStrokeWidth: 1.5,
};
