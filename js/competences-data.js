"use strict";

// Données et positions du menu joueur fourni dans Eredita 3.zip.
const competenceSkills = [
  // Attaque
  {
    id: "0-0", branch: 0, index: 0,
    name: "attaque +",
    desc: "Augmente les dégâts des troupes",
    prices: [25, 50, 75], bonuses: ["1 dgt", "2 dgt", "3 dgt"],
    icon: "⚔",
    x: 497.84954833984375, y: 281.25517517089844
  },
  {
    id: "0-1", branch: 0, index: 1,
    name: "PV plus",
    desc: "Augmente les PV des habitant",
    prices: [25, 50, 75], bonuses: ["2 pv", "4 pv", "6 pv"],
    icon: "♥",
    x: 544.8925170898438, y: 248.5891033935547
  },
  {
    id: "0-2", branch: 0, index: 2,
    name: "vitesse +",
    desc: "Augmente la vitesse de déplacement des habitant",
    prices: [25, 50, 75], bonuses: ["2 %", "4 %", "6 %"],
    icon: "➶",
    x: 445.9984130859375, y: 266.6547009277344
  },
  {
    id: "0-3", branch: 0, index: 3,
    name: "critique",
    desc: "Donne une chance qu'une troupe fasse dégat critique x2",
    prices: [100, 200, 300], bonuses: ["3 %", "6 %", "10 %"],
    icon: "✦",
    x: 489.4559631347656, y: 224.35619262695312
  },
  {
    id: "0-4", branch: 0, index: 4,
    name: "fidel compagnon",
    desc: "augmente les stats du chien",
    prices: [50, 100, 150], bonuses: ["15 %", "30 %", "50 %"],
    icon: "♞",
    x: 434.3902587890625, y: 199.87080505371094
  },
  {
    id: "0-5", branch: 0, index: 5,
    name: "petit buldozer",
    desc: "augmente les stats du sanglier",
    prices: [50, 100, 150], bonuses: ["15 %", "30 %", "50 %"],
    icon: "♞",
    x: 417.59295654296875, y: 158.45429077148438
  },
  {
    id: "0-6", branch: 0, index: 6,
    name: "massacreur",
    desc: "augmente les degat sur les structure adverse (sauf rempart)",
    prices: [50, 100, 150], bonuses: ["1 dgt", "3 dgt", "5 dgt"],
    icon: "⚒",
    x: 389.01910400390625, y: 220.08829345703126
  },
  {
    id: "0-7", branch: 0, index: 7,
    name: "first strik",
    desc: "le premier coup d'un habitant sur une cible est augmenter",
    prices: [150, 300, 450], bonuses: ["10 %", "20 %", "0.3"],
    icon: "⚡",
    x: 366.2886657714844, y: 172.135732421875
  },
  {
    id: "0-8", branch: 0, index: 8,
    name: "priere offensive",
    desc: "augmante les chance d'avoir une legende d'attaque  lors d'une tirage",
    prices: [75, 150, 225], bonuses: ["50 %", "100 %", "200 %"],
    icon: "♰",
    x: 380.525634765625, y: 115.7311782836914
  },
  {
    id: "0-9", branch: 0, index: 9,
    name: "sniper",
    desc: "augmente la distance d'attaque des archers",
    prices: [75, 150, 225], bonuses: ["0.5", "1.0", "1.5"],
    icon: "◎",
    x: 344.16644287109375, y: 125.87641632080079
  },
  {
    id: "0-10", branch: 0, index: 10,
    name: "affamer",
    desc: "augmante la vitesse de déplacement des ravageur ",
    prices: [75, 150, 225], bonuses: ["5 %", "12,5 %", "25 %"],
    icon: "➶",
    x: 305.88414001464844, y: 139.66920959472657
  },
  {
    id: "0-11", branch: 0, index: 11,
    name: "artisanat +",
    desc: "augmente les bonus de l'artinat par niveau d'amélioration de l'atisanat",
    prices: [200, 400, 600], bonuses: ["2 pv/1 dgt", "3 pv/ 1dgt", "5pv / 2 dgt"],
    icon: "⚒",
    x: 318.8870086669922, y: 68.67498538970946
  },
  {
    id: "0-12", branch: 0, index: 12,
    name: "outils +",
    desc: "augmente les degat des outils par tiers ",
    prices: [100, 200, 300], bonuses: ["O,5 dgt", "1dgt", "1,5 dgt"],
    icon: "⚒",
    x: 232.0826416015625, y: 89.05998107910156
  },
  {
    id: "0-13", branch: 0, index: 13,
    name: "age de pierre",
    desc: "commence la partie avec des outils en piere dans un terrain aleatoire",
    prices: [100, 200, 300], bonuses: ["30 %", "60 %", "1.0"],
    icon: "◆",
    x: 251.1094970703125, y: 45.08318328857422
  },
  {
    id: "0-14", branch: 0, index: 14,
    name: "legende offensif",
    desc: "Les légende de classe attaque choisis donne un bonus de dégât permanent a toute les troupe (cumulable)",
    prices: [100, 200, 300], bonuses: ["1 dgt", "2 dgt", "3 dgt"],
    icon: "⚔",
    x: 273.79954528808594, y: 108.07537063598633
  },
  {
    id: "0-15", branch: 0, index: 15,
    name: "rage",
    desc: "Chaque coup réussi sur une même cible accélère les attaques suivantes de la troupe, jusqu'à 10 cumuls. Le premier coup garde la vitesse normale ; le compteur repart à zéro quand la troupe change de cible, quand la cible meurt ou quand la troupe meurt. Sans effet sur les déplacements ni sur les dégâts.",
    prices: [250, 500, 750], bonuses: ["+2 % par coup, max 10 cumuls", "+4 % par coup, max 10 cumuls", "+6 % par coup, max 10 cumuls"],
    icon: "♨",
    x: 158.6036376953125, y: 117.40747613906859
  },
  // Défense
  {
    id: "1-0", branch: 1, index: 0,
    name: "batiment +",
    desc: "Point de vie des bâtiment",
    prices: [25, 50, 75], bonuses: ["25 pv", "50 pv", "75 pv"],
    icon: "⌂",
    x: 702.1504516601562, y: 338.74482482910156
  },
  {
    id: "1-1", branch: 1, index: 1,
    name: "mepart +",
    desc: "Point de vie rempart",
    prices: [25, 50, 75], bonuses: ["50 pv", "75 pv", "100 pv"],
    icon: "▥",
    x: 655.1074829101562, y: 371.4108966064453
  },
  {
    id: "1-2", branch: 1, index: 2,
    name: "champ +",
    desc: "Point de vie des champe",
    prices: [25, 50, 75], bonuses: ["20 pv", "40 pv", "60  pv"],
    icon: "♧",
    x: 754.0015869140625, y: 353.3452990722656
  },
  {
    id: "1-3", branch: 1, index: 3,
    name: "immortel",
    desc: "Donne une chance qu'une troupe reste a 1 hp avant de mourir (ne marche pas lorque la troupe a deja 1 hp) ",
    prices: [100, 200, 300], bonuses: ["5 %", "10 %", "15 %"],
    icon: "♥",
    x: 710.5440368652344, y: 395.6438073730469
  },
  {
    id: "1-4", branch: 1, index: 4,
    name: "deffenseur",
    desc: "Débloque la tâche Défenseur : des habitants gardent le territoire de leur village, attaquent les ennemis qui y entrent sans les poursuivre au-delà, puis reprennent leur poste. La limite s'applique à chaque village ; les défenseurs restent des habitants et comptent dans la population.",
    prices: [50, 100, 150], bonuses: ["1 défenseur par village", "3 défenseurs par village", "6 défenseurs par village"],
    icon: "♜",
    x: 765.6097412109375, y: 420.1291949462891
  },
  {
    id: "1-5", branch: 1, index: 5,
    name: "instinc de survie",
    desc: "augmente les degat allier dans le territoire lorque les rempart du village a subit des dégat ",
    prices: [50, 100, 150], bonuses: ["2 dgt", "4 dgt", "6 dgt"],
    icon: "⚔",
    x: 782.4070434570312, y: 461.54570922851565
  },
  {
    id: "1-6", branch: 1, index: 6,
    name: "piege +",
    desc: "augmente le nombre de piege de combat possible dans le terrain",
    prices: [50, 100, 150], bonuses: ["1.0", "2.0", "3.0"],
    icon: "⌘",
    x: 810.9808959960938, y: 399.9117065429688
  },
  {
    id: "1-7", branch: 1, index: 7,
    name: "last stand",
    desc: "Réduit les dégâts reçus par une troupe tant que ses PV sont strictement inférieurs à la moitié de ses PV maximums. Le bonus disparaît dès qu'elle remonte à 50 % et peut se réactiver plusieurs fois. Il s'applique avant la mort et avant Immortel.",
    prices: [150, 300, 450], bonuses: ["−10 % de dégâts reçus sous 50 % des PV", "−20 % de dégâts reçus sous 50 % des PV", "−30 % de dégâts reçus sous 50 % des PV"],
    icon: "⛨",
    x: 833.7113342285156, y: 447.864267578125
  },
  {
    id: "1-8", branch: 1, index: 8,
    name: "priere deffensive",
    desc: "augmente les chance d'avoir une legende de defence",
    prices: [75, 150, 225], bonuses: ["50 %", "100 %", "200 %"],
    icon: "♰",
    x: 819.474365234375, y: 504.2688217163086
  },
  {
    id: "1-9", branch: 1, index: 9,
    name: "champ épineut",
    desc: "les champ et les elevage renvoie égalementent des ",
    prices: [75, 150, 225], bonuses: ["3 gtp par coup", "6 dgt par coup", "9 dgt par coup"],
    icon: "♧",
    x: 855.8335571289062, y: 494.1235836791992
  },
  {
    id: "1-10", branch: 1, index: 10,
    name: "tortu",
    desc: "la classe tank (nouveau mode de combat) + 25pv et 1 dgt ",
    prices: [75, 150, 225], bonuses: ["25pv en plus et 1 dgt", "passe a 30pv et 2 dgt", "40 pv et 3 dgt"],
    icon: "⛨",
    x: 894.1158599853516, y: 480.33079040527343
  },
  {
    id: "1-11", branch: 1, index: 11,
    name: "deffence a distance",
    desc: "Un archer posté sur une tour en bois derrière les remparts tire sur l'ennemi le plus proche, de la tour jusqu'à un peu au-delà de la deuxième rangée de champs. La tour apparaît au lancement de la partie, ne compte pas dans la population et cesse de tirer si le village est détruit.",
    prices: [200, 400, 600], bonuses: ["9 s entre les tirs, 10 dégâts par flèche", "6 s entre les tirs, 10 dégâts par flèche", "3 s entre les tirs, 10 dégâts par flèche"],
    icon: "➶",
    x: 881.1129913330078, y: 551.3250146102905
  },
  {
    id: "1-12", branch: 1, index: 12,
    name: "armure +",
    desc: "augmente les pv avec une armures par tiers",
    prices: [100, 200, 300], bonuses: ["2 pv", "4 pv", "6 pv"],
    icon: "⛨",
    x: 967.9173583984375, y: 530.9400189208984
  },
  {
    id: "1-13", branch: 1, index: 13,
    name: "bien équiper",
    desc: "commence la parti avec une armure en cuire dans un terrain aleatoire",
    prices: [100, 200, 300], bonuses: ["30 %", "60 %", "1.0"],
    icon: "⛨",
    x: 948.8905029296875, y: 574.9168167114258
  },
  {
    id: "1-14", branch: 1, index: 14,
    name: "legende deffensif",
    desc: "Les légende de classe defense choisis donne un bonus de pv permanent a toute les troupe (cumulable)",
    prices: [100, 200, 300], bonuses: ["2 pv", "4 pv", "6 pv"],
    icon: "♜",
    x: 926.2004547119141, y: 511.92462936401364
  },
  {
    id: "1-15", branch: 1, index: 15,
    name: "indesctuctible",
    desc: "le village se repare progressivement lorsque'il n'as pas subit de dégat pendant 25 sec",
    prices: [250, 500, 750], bonuses: ["1 pv/sec", "2 pv/sec", "3 pv/sec"],
    icon: "▥",
    x: 1041.3963623046875, y: 502.5925238609314
  },
  // Maléfice
  {
    id: "2-0", branch: 2, index: 0,
    name: "plaine +",
    desc: "Augmente les bonus du terrain plaine",
    prices: [25, 50, 75], bonuses: ["5 %", "10 %", "15 %"],
    icon: "♧",
    x: 702.1504516601562, y: 281.25517517089844
  },
  {
    id: "2-1", branch: 2, index: 1,
    name: "litoral +",
    desc: "Augmente les bonus du terrain littoral",
    prices: [25, 50, 75], bonuses: ["5 %", "10 %", "15 %"],
    icon: "≋",
    x: 655.1074829101562, y: 248.5891033935547
  },
  {
    id: "2-2", branch: 2, index: 2,
    name: "montagne +",
    desc: "Augmente les bonus du terrain montagne",
    prices: [25, 50, 75], bonuses: ["5 %", "10 %", "15 %"],
    icon: "▲",
    x: 754.0015869140625, y: 266.6547009277344
  },
  {
    id: "2-3", branch: 2, index: 3,
    name: "depart booster",
    desc: "donne un bonus de récolte pendant x sec de 15% au debut de partit (apres phase de prepa): ",
    prices: [100, 200, 300], bonuses: ["30 sec", "45 sec", "60 sec"],
    icon: "☀",
    x: 710.5440368652344, y: 224.35619262695312
  },
  {
    id: "2-4", branch: 2, index: 4,
    name: "en terre inconu",
    desc: "reduit la vitesse de déplacement des enemie dans nos parti de terrain (legendairede compris )",
    prices: [50, 100, 150], bonuses: ["3 %", "6 %", "10 %"],
    icon: "〰",
    x: 765.6097412109375, y: 199.87080505371094
  },
  {
    id: "2-5", branch: 2, index: 5,
    name: "eritage",
    desc: "Quand un habitant meurt définitivement, il soigne une fois les habitants alliés vivants autour de lui, dans un rayon de la taille d'un champ. Les PV ne dépassent pas le maximum. Aucun effet si Immortel l'a sauvé.",
    prices: [50, 100, 150], bonuses: ["5 PV de soin de zone", "10 PV de soin de zone", "15 PV de soin de zone"],
    icon: "♥",
    x: 782.4070434570312, y: 158.45429077148438
  },
  {
    id: "2-6", branch: 2, index: 6,
    name: "vempirisme",
    desc: "lorqu'un habitant fait une elimination, il gagne des pv",
    prices: [50, 100, 150], bonuses: ["4 hp ", "8 hp", "12 hp"],
    icon: "♠",
    x: 810.9808959960938, y: 220.08829345703126
  },
  {
    id: "2-7", branch: 2, index: 7,
    name: "mauvais presage",
    desc: "donne une chance d'appliquer mauvais presage a l'ennemie qui l'as tuer",
    prices: [150, 300, 450], bonuses: ["5 %", "10 %", "15 %"],
    icon: "☠",
    x: 833.7113342285156, y: 172.135732421875
  },
  {
    id: "2-8", branch: 2, index: 8,
    name: "priere malefique",
    desc: "augmente les chance d'avoir une l'egende danchantement ",
    prices: [75, 150, 225], bonuses: ["50 %", "100 %", "200 %"],
    icon: "♰",
    x: 819.474365234375, y: 115.7311782836914
  },
  {
    id: "2-9", branch: 2, index: 9,
    name: "alte",
    desc: "les habitant se regenère passivement quand il n'on rien a faire au village ",
    prices: [75, 150, 225], bonuses: ["1/ 2sec", "2/ 2sec", "3/ 2 sec"],
    icon: "♥",
    x: 855.8335571289062, y: 125.87641632080079
  },
  {
    id: "2-10", branch: 2, index: 10,
    name: "noffrage",
    desc: "donne une chance de fair couller le bateau d'un adversaire en plain millieu de sa traverser",
    prices: [75, 150, 225], bonuses: ["2 %", "4 %", "8 %"],
    icon: "⚓",
    x: 894.1158599853516, y: 139.66920959472657
  },
  {
    id: "2-11", branch: 2, index: 11,
    name: "Légende rapide",
    desc: "reduit le temps du tirage d'une legende",
    prices: [200, 400, 600], bonuses: ["5 sec", "10sec", "15 sec"],
    icon: "◷",
    x: 881.1129913330078, y: 68.67498538970946
  },
  {
    id: "2-12", branch: 2, index: 12,
    name: "reincarnation",
    desc: "Chaque village adverse détruit définitivement rapporte des poussières d'étoiles neutres, une seule fois par village. Elles s'ajoutent aussitôt au solde neutre, sans multiplicateur de Noble victoire, et ne modifient pas les compétences équipées pendant la partie.",
    prices: [100, 200, 300], bonuses: ["2 poussières neutres par village détruit", "6 poussières neutres par village détruit", "10 poussières neutres par village détruit"],
    icon: "✦",
    x: 967.9173583984375, y: 89.05998107910156
  },
  {
    id: "2-13", branch: 2, index: 13,
    name: "mort lucratif",
    desc: "chaque élimination rapporte de l'argent ",
    prices: [100, 200, 300], bonuses: ["5.0", "10.0", "15.0"],
    icon: "$",
    x: 948.8905029296875, y: 45.08318328857422
  },
  {
    id: "2-14", branch: 2, index: 14,
    name: "legende corompu",
    desc: "permet de consommer de l'argent pour reduire le temps de le prochaine legende contre de l'argent",
    prices: [100, 200, 300], bonuses: ["120 / 5 sec", "80 / 5 sec", "50/ 5 sec"],
    icon: "◷",
    x: 926.2004547119141, y: 108.07537063598633
  },
  {
    id: "2-15", branch: 2, index: 15,
    name: "au coté des legendes",
    desc: "Donne une chance de commancer la partie avec un voeux suplementaire",
    prices: [250, 500, 750], bonuses: ["30 %", "60 %", "1.0"],
    icon: "✧",
    x: 1041.3963623046875, y: 117.40747613906859
  },
  // Bénéfice
  {
    id: "3-0", branch: 3, index: 0,
    name: "récolte +",
    desc: "Augmente le rendu de récolte",
    prices: [25, 50, 75], bonuses: ["5 %", "10 %", "15 %"],
    icon: "♧",
    x: 497.84954833984375, y: 338.74482482910156
  },
  {
    id: "3-1", branch: 3, index: 1,
    name: "elevage +",
    desc: "Augmente le rendu des animaux/reproduction",
    prices: [25, 50, 75], bonuses: ["5 %", "10 %", "15 %"],
    icon: "♞",
    x: 544.8925170898438, y: 371.4108966064453
  },
  {
    id: "3-2", branch: 3, index: 2,
    name: "chasse +",
    desc: "Chaque récolte de chasse ou de pêche rapporte en plus un nombre aléatoire de ressources du même type, bornes comprises, déposées dans le village. Sans effet sur l'agriculture et l'élevage.",
    prices: [25, 50, 75], bonuses: ["+0–2 ressources", "+1–3 ressources", "+2–4 ressources"],
    icon: "➶",
    x: 445.9984130859375, y: 353.3452990722656
  },
  {
    id: "3-3", branch: 3, index: 3,
    name: "bon départ",
    desc: "commence la partie avec des ressources aleatoire",
    prices: [100, 200, 300], bonuses: ["0-5 de chaque", "5-10 de chaque", "10-20 de chaque"],
    icon: "▣",
    x: 489.4559631347656, y: 395.6438073730469
  },
  {
    id: "3-4", branch: 3, index: 4,
    name: "champ pas cher",
    desc: "réduit le coup d'amélioration des champ",
    prices: [50, 100, 150], bonuses: ["5 %", "10 %", "20 %"],
    icon: "♧",
    x: 434.3902587890625, y: 420.1291949462891
  },
  {
    id: "3-5", branch: 3, index: 5,
    name: "elevage pas cher",
    desc: "réduit le coup de placement d'elevage",
    prices: [50, 100, 150], bonuses: ["10 %", "20 %", "30 %"],
    icon: "♞",
    x: 417.59295654296875, y: 461.54570922851565
  },
  {
    id: "3-6", branch: 3, index: 6,
    name: "fillet +",
    desc: "augmente le nombre de fillet de peche et piege de chasse possible",
    prices: [50, 100, 150], bonuses: ["1.0", "2.0", "3.0"],
    icon: "▧",
    x: 389.01910400390625, y: 399.9117065429688
  },
  {
    id: "3-7", branch: 3, index: 7,
    name: "geste commercial",
    desc: "Réduit le coup des objet dans la boutique",
    prices: [150, 300, 450], bonuses: ["5 %", "10 %", "15 %"],
    icon: "$",
    x: 366.2886657714844, y: 447.864267578125
  },
  {
    id: "3-8", branch: 3, index: 8,
    name: "priere benefique",
    desc: "Augmente les chance d’avoir une légende utilitaire",
    prices: [75, 150, 225], bonuses: ["50 %", "1.0", "2.0"],
    icon: "♰",
    x: 380.525634765625, y: 504.2688217163086
  },
  {
    id: "3-9", branch: 3, index: 9,
    name: "tetu comme une mul",
    desc: "augmente les stats de l'anne ",
    prices: [75, 150, 225], bonuses: ["x 1,5", "x2", "x3"],
    icon: "♞",
    x: 344.16644287109375, y: 494.1235836791992
  },
  {
    id: "3-10", branch: 3, index: 10,
    name: "inflation",
    desc: "augmente le prix de vente des ressource dans le magasin ",
    prices: [75, 150, 225], bonuses: ["2,5 %", "5 %", "10 %"],
    icon: "$",
    x: 305.88414001464844, y: 480.33079040527343
  },
  {
    id: "3-11", branch: 3, index: 11,
    name: "ingénieureri",
    desc: "reduit le coup de construction des batiment ",
    prices: [200, 400, 600], bonuses: ["5 %", "10 %", "20 %"],
    icon: "⚒",
    x: 318.8870086669922, y: 551.3250146102905
  },
  {
    id: "3-12", branch: 3, index: 12,
    name: "surpopulation",
    desc: "permet de pouvoir acheter un habitant ",
    prices: [100, 200, 300], bonuses: ["45 sec de couldown", "30 sec", "15 sec"],
    icon: "♟",
    x: 232.0826416015625, y: 530.9400189208984
  },
  {
    id: "3-13", branch: 3, index: 13,
    name: "tacticien",
    desc: "permet de déplacer un habitant vers un autre village, le couldown est reduit en fonction du niveau (un nouveau bouton apparait représenter par 2 fleche opposer a cotter de l'habitant selctionner dans l'ongler Village) ",
    prices: [100, 200, 300], bonuses: ["30 sec", "15 sec", "5 sec"],
    icon: "⇄",
    x: 251.1094970703125, y: 574.9168167114258
  },
  {
    id: "3-14", branch: 3, index: 14,
    name: "legende benefique",
    desc: "Les légende de classe utilitaire choisis donne un bonus de recolte/reproduction permanent a tout les villages (cumulable)",
    prices: [100, 200, 300], bonuses: ["0.01", "0.02", "0.03"],
    icon: "✧",
    x: 273.79954528808594, y: 511.92462936401364
  },
  {
    id: "3-15", branch: 3, index: 15,
    name: "noble victoire",
    desc: "augmente la poussiere d'étoile gagner en fin de partie",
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
