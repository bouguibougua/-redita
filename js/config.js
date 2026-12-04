(function () {
  "use strict";

  window.Eredita = window.Eredita || {};

  // Toutes les valeurs marquées TEMP_BALANCE_VALUE sont indispensables à ce
  // prototype, mais ne constituent pas une règle validée du Game Design.
  window.Eredita.Config = {
    competences: { openingHarvestBonus: 0.15, criticalMultiplier: 2, survivalHp: 1, villageRepairDelay: 25,
      // Les valeurs de chaque rang (cumuls, seuils, cadences, montants) viennent du registre
      // js/competences-data.js. Ici, seulement les réglages spatiaux et visuels.
      // TEMP_BALANCE_VALUE — Héritage : rayon = largeur réelle d'un champ (2 × economicHitboxes.cropRadius) × ce facteur.
      heritageRadiusFieldWidths: 1,
      // TEMP_BALANCE_VALUE — Défense à distance : tour derrière les remparts (décalage latéral, profondeur locale
      // du village, comme villagePresentation) ; portée jusqu'au bord extérieur de la rangée de champs indiquée
      // (2 = deuxième rangée en partant du village, ou la dernière s'il y en a moins), plus la marge.
      towerPosition: [1.15, -0.86], towerFieldRow: 2, towerRangeMargin: 0.25,
      towerArrowSpeed: 9, towerArrowMinFlight: 0.25, towerArrowHeight: 0.62,
      // TEMP_BALANCE_VALUE — Défenseur : postes devant les remparts (profondeur locale, écart latéral entre postes).
      defenderPostDepth: -0.40, defenderPostSpacing: 0.34 },
    normalDuration: 750,
    defaultFormat: "simplified",
    shopSaleQuantities: [10, 100, 1000],
    shopReceiptHistory: 64,
    equipmentProgression: { tools: ['bois','bronze','fer'], armors: ['cuir','maille','fer'] },
    // Limites réservées au catalogue : les pièges restent inactifs.
    shopCatalogLimits: { 'piege-defense': 5, 'piege-chasse': 10 },
    // Présentation de la boutique : aucune incidence sur les prix ou les prérequis.
    illustratedShop: { width: 1672, height: 941, hoverDuration: 240, goldDuration: 1200,
      background: "assets/shop/background.webp", merchandise: "assets/shop/merchandise.webp",
      master: "assets/shop/art-master.webp", hoverScale: 1.05, particles: 5 },
    // Présentation de l'étal 3D ; aucune valeur économique.
    shopScene: { enabled: true, width: 16.72, height: 9.41, pixelRatio: 1.5,
      shadowSize: 2048, maxFPS: 30,
      hover: { response: 14, scale: 1.10, lift: .09, depth: .45, tiltX: .14, tiltY: .18,
        emissive: .035, hitPadding: .085 },
      exposure: 1.12, ambientIntensity: 1.25, sunIntensity: 3.1, bounceIntensity: .55,
      materials: { resolution: 1024, anisotropy: 4 },
      dustCount: 45, resourceBaseY: -2.84, animalBaseY: -3.28,
      models: {
        "barque": { src: "assets/models/barque.glb", rotation: [.55,-.55,-.10], fit: [4.53,2.85,4.18], offset: [-.20,-.62,2.55] },
        "ane": "assets/models/shop/donkey.glb",
        "chien": { src: "assets/models/shop/collier.glb", rotation: [1.02,.20,-.21], fit: [1.34,1.36,1.2] },
        "sanglier": {"src":"assets/models/shop/v2/sanglier.glb","rotation":[0,-1.57,0],"fit":[1.46,1.62,1.5]},
        "vache": {"src":"assets/models/shop/v2/vache.glb","rotation":[0,-1.34,0],"fit":[3.1,2.85,5]},
        "chevre": {"src":"assets/models/shop/v2/chevre.glb","rotation":[0,-1.35,0],"fit":[1.45,2.55,3]},
        "cochon": { src: "assets/models/shop/v2/cochon.glb", rotation: [0,-1.2,0], fit: [1.78,1.94,3], offset: [.18,0,.79] },
        "tools-bois": {"src":"assets/models/shop/v2/tools-bois.glb","rotation":[0,-1.57,0],"fit":[1.5,1.44,1.6]},
        "tools-bronze": {"src":"assets/models/shop/v2/tools-bronze.glb","rotation":[0,-1.57,0],"fit":[1.5,1.44,1.6]},
        "tools-fer": {"src":"assets/models/shop/v2/tools-fer.glb","rotation":[0,-1.57,0],"fit":[1.5,1.44,1.6]},
        "armors-cuir": {"src":"assets/models/shop/v2/armors-cuir.glb","rotation":[0,-1.57,0],"fit":[1.32,1.72,1.5]},
        "armors-maille": {"src":"assets/models/shop/v2/armors-maille.glb","rotation":[0,-1.57,0],"fit":[1.65,1.72,1.5]},
        "armors-fer": {"src":"assets/models/shop/v2/armors-fer.glb","rotation":[0,-1.57,0],"fit":[1.32,1.72,1.5]},
        "filet": {"src":"assets/models/shop/v2/filet.glb","rotation":[0,-1.57,0],"fit":[3.03,2.48,1.5]},
        "piege-chasse": { src: "assets/models/shop/v2/piege-chasse.glb", rotation: [.12,-1.2,0], fit: [1.68,1.12,1.79], offset: [.43,0,0] },
        "piege-defense": { src: "assets/models/shop/v2/piege-defense.glb", rotation: [.65,-.25,0], fit: [1.43,.84,1.82], offset: [.90,0,0] },
        "ble": {"src":"assets/models/shop/v2/ble.glb","rotation":[0.2,-1.57,0],"fit":[1.6,1.38,1.9]},
        "chataigne": {"src":"assets/models/shop/v2/chataigne.glb","rotation":[0.2,-1.57,0],"fit":[1.6,1.38,1.9]},
        "raisin": {"src":"assets/models/shop/v2/raisin.glb","rotation":[0.2,-1.57,0],"fit":[1.6,1.38,1.9]},
        "viande": {"src":"assets/models/shop/v2/viande.glb","rotation":[0.2,-1.57,0],"fit":[1.6,1.38,1.9]},
        "poisson": {"src":"assets/models/shop/v2/poisson.glb","rotation":[0.2,-1.57,0],"fit":[1.6,1.38,1.9]},
        "lait": {"src":"assets/models/shop/v2/lait.glb","rotation":[0.2,-1.57,0],"fit":[1.6,1.38,1.9]}
      } },
    formats: {
      simplified: { label: "2 camps", regions: 2, exchanges: 1 },
      classic: { label: "4 camps", regions: 4, exchanges: 2 }
    },
    // TEMP_BALANCE_VALUE — dimensions visuelles du plateau, sans effet sur les distances logiques.
    board: { laneSpacing: 3, simplifiedWidthScale: 1.15, baseMargin: 1.3, rimMargin: 1.65 },
    // Présentation PC uniquement (paysage corse + caméra de stratégie) : aucune incidence sur les règles.
    // Les plateaux VR/MR gardent le socle d'origine (voir Board3D.renderMode).
    strategyCamera: {
      pitchDeg: 44,            // inclinaison fixe : jamais modifiable par le joueur
      headingDeg: -90,         // orientation horizontale fixe (la caméra regarde vers +x, comme l'ancien cadrage)
      fov: 35,                 // champ de vision resserré : le plateau occupe l'écran, pas le paysage
      zoomMin: 0.17,           // multiple de la distance de cadrage complet (zoom maximal)
      zoomMax: 1.25,           // dézoom limité : vue d'ensemble du plateau et de ses abords seulement
      zoomFit: 1.0,
      wheelSensitivity: 0.0012,
      keyboardSpeed: 0.8,      // tailles de plateau par seconde au cadrage complet
      smoothing: 9,            // plus grand = plus réactif
      panMargin: 4,            // marge de déplacement au-delà des régions jouables (unités du jeu)
      lowestClearance: 0.6     // la caméra reste au-dessus du relief
    },
    environment3d: {
      baseSeed: "eredita-corse-1",
      // Présentation PC : villages agrandis face au paysage. Le décor est construit autour de régions
      // boardScale fois plus grandes puis réduit d'autant ; plateau, unités et coordonnées du jeu
      // restent à l'échelle 1 (PC comme VR/MR). Purement visuel.
      boardScale: 1.6,
      // Dimensions des modèles de région (mesurées sur les GLB) : sert uniquement au raccord visuel.
      tileHalfWidth: 1.62, tileHalfDepth: 2.42, regionZ: 2.55, waterStart: 0.52, waterEnd: 2.42,
      idleReleaseSeconds: 45,
      waterLevel: 0.11, // surface de l'eau des modèles de littoral
      // Fin d'après-midi dorée : soleil chaud assez bas, brume bleutée qui détache les massifs lointains.
      fogColor: 0xbfcfd8, skyColor: 0xbfcfd8,
      sunColor: 0xffc788, sunIntensity: 4.6, sunDirection: [-0.42, 0.42, 0.66], hemiSky: 0xbcd2ec, hemiGround: 0x6b5a32, hemiIntensity: 0.45,
      exposure: 1.06,
      // Ciel servant de lumière d'ambiance et de reflets (carte d'environnement PMREM, PC uniquement).
      envZenith: 0x3f78c4, envHorizon: 0xcfdde6, envGround: 0x5f5440, envSunColor: 0xffd29a, envIntensity: 0.62,
      // Décor Tripo réduit par scripts/prepare-environment-model.py (couleurs de sommets, *_far.glb = loin).
      // size : hauteur visée (fit "height") ou plus grande emprise au sol (fit "width"), en unités de scène.
      // Un fichier absent ou illisible laisse la forme procédurale correspondante.
      modelFarMaxTriangles: 600, // lointain plus lourd : forme procédurale lointaine
      vegetationFarDistance: 20, // au-delà (distance au plateau) : versions lointaines du décor
      models: {
        // Arbres : remaillés en houppiers pleins par scripts/prepare-environment-tree.py.
        pine:       { src: "assets/models/environment/pin_laricio.glb", fit: "height", size: 1.75, brightness: 1.2, shade: true },
        oak0:       { src: "assets/models/environment/chene_vert.glb", fit: "height", size: 1.3, brightness: 1.15, shade: true },
        oak1:       { src: "assets/models/environment/chene_vert_2.glb", fit: "height", size: 1.3, brightness: 1.2, shade: true, tint: [0.78, 1.1, 0.72] },
        olive:      { src: "assets/models/environment/olivier.glb", fit: "height", size: 0.9, brightness: 1.3, shade: true },
        rock0:      { src: "assets/models/environment/granite_1.glb", fit: "width", size: 2.0, brightness: 1 },
        rock1:      { src: "assets/models/environment/granite_2.glb", fit: "width", size: 2.0, brightness: 0.95 },
        rock2:      { src: "assets/models/environment/granite_3.glb", fit: "width", size: 2.0, brightness: 1 },
        crag0:      { src: "assets/models/environment/crete_granite_1.glb", fit: "height", size: 3.0, brightness: 1 },
        crag1:      { src: "assets/models/environment/crete_granite_2.glb", fit: "height", size: 3.0, brightness: 1 },
        coastRock0: { src: "assets/models/environment/rocher_cotier_1.glb", fit: "width", size: 2.0, brightness: 1.1 },
        coastRock1: { src: "assets/models/environment/rocher_cotier_2.glb", fit: "width", size: 2.0, brightness: 1.1 }
      }
    },
    // Post-traitement PC (jamais en VR/MR) : brume atmosphérique et de vallée, occlusion ambiante, étalonnage.
    // Couleurs en hexadécimal sRGB ; densités par unité de distance ; hazeStartFactor × distance caméra-cible.
    postProcessing: {
      exposure: 1.04, saturation: 1.17, contrast: 1.1, vignette: 0.2,
      shadowTint: [0.9, 0.97, 1.1], highlightTint: [1.07, 1.0, 0.87],
      hazeColor: 0xaec4d4, hazeSunColor: 0xffd9a6, hazeIntensity: 0.95, hazeDensity: 0.014, hazeStartFactor: 1.2,
      mistColor: 0xe9eeee, mistIntensity: 0.95, mistDensity: 0.02, mistHeight: 2.2,
      aoRadius: 0.7, aoIntensity: 1.5, aoStrength: 0.85
    },
    // Quatre niveaux de qualité : réglage mémorisé par le navigateur, ?quality=… prioritaire.
    graphics: {
      defaultLevel: "high",
      levels: {
        low:    { label: "Faible", pixelRatio: 1,   shadowMap: 1024, textureSize: 128, chunkSegments: 12, viewScale: 0.8, vegetation: 0.28, flowers: 0,   waterDetail: 0, antialias: false, shadows: true,  animatedWater: false, ao: 0 },
        medium: { label: "Moyen",  pixelRatio: 1.25,shadowMap: 2048, textureSize: 256, chunkSegments: 18, viewScale: 0.95,vegetation: 0.55, flowers: 0.4, waterDetail: 1, antialias: true,  shadows: true,  animatedWater: true, ao: 6 },
        high:   { label: "Élevé",  pixelRatio: 2,   shadowMap: 2048, textureSize: 256, chunkSegments: 24, viewScale: 1.05,vegetation: 0.85, flowers: 0.8, waterDetail: 2, antialias: true,  shadows: true,  animatedWater: true, ao: 10 },
        ultra:  { label: "Ultra",  pixelRatio: 2,   shadowMap: 4096, textureSize: 512, chunkSegments: 32, viewScale: 1.2, vegetation: 1.0,  flowers: 1.2, waterDetail: 3, antialias: true,  shadows: true,  animatedWater: true, ao: 14 }
      }
    },
    // Présentation 3D uniquement : aucune incidence sur les règles ou les déplacements.
    terrainModels: {
      plaine: { src: "assets/models/plaine.glb?v=1" },
      montagne: { src: "assets/models/montagne.glb?v=1" },
      littoral_rouge: { src: "assets/models/littoral_rouge.glb?v=1" },
      littoral_bleu: { src: "assets/models/littoral_bleu.glb?v=1" }
    },
    // Chantier Tripo commun aux bâtiments absents ; pictogrammes ajoutés en relief.
    constructionSiteModel: { src: "assets/models/chantier-construction.glb?v=1-286e17f2fedb", emblemPosition: [0,.31,-.08], emblemScale: .8 },
    // Effets visuels du pouvoir uniquement ; durée et dégâts restent dans reinforcementPowers.
    diavuleVisuals: { src: "assets/models/diavule.glb?v=anim2-b736bb08", modelScale: .76,
      apparitionDuration: 7, invocationDuration: 49/30, spawnDepth: 1.45, coastSpawnDepth: 2.55,
      flamesPerRegion: 44, embersPerRegion: 30 },
    // Présentation du village : ni PV supplémentaires ni collision avec les remparts.
    villageModels: {
      artisanat_t3: { src: "assets/models/artisanat_t3.glb?v=1-6db2efa35ccb" },
      bergerie_t3: { src: "assets/models/bergerie_t3.glb?v=1-b8d909322158" },
      boucherie_t3: { src: "assets/models/boucherie_t3.glb?v=1-e6f0fb979284" },
      feu_camp_t3: { src: "assets/models/feu_camp_t3.glb?v=1-7614ce301e52" },
      hotel_t3: { src: "assets/models/hotel_t3.glb?v=1-82fc4080ecfc" },
      artisanat_t2: { src: "assets/models/artisanat_t2.glb?v=1-cb1bbaa448ab" },
      bergerie_t2: { src: "assets/models/bergerie_t2.glb?v=1-7d4534501c59" },
      feu_camp_t2: { src: "assets/models/feu_camp_t2.glb?v=1-ae5418cd279f" },
      hotel_t2: { src: "assets/models/hotel_t2.glb?v=1-2f3391f28b5f" },
      boucherie_t2: { src: "assets/models/boucherie_t2.glb?v=2-3675e2faceaa" },
      bergerie_t1: { src: "assets/models/bergerie_t1.glb?v=1-1b420c32cac7" },
      artisanat_t1: { src: "assets/models/artisanat_t1.glb?v=1-f82735ce16bc" },
      boucherie_t1: { src: "assets/models/boucherie_t1.glb?v=1-cfc8c9551320" },
      hotel_t1: { src: "assets/models/hotel_t1.glb?v=1-6fc24a07302f" },
      feu_camp_t1: { src: "assets/models/feu_camp_t1.glb?v=1-2e9c70d59637" },
      remparts_t1: { src: "assets/models/remparts_t1.glb?v=1-05c0a93e02a3" },
      remparts_t2: { src: "assets/models/remparts_t2.glb?v=1-8699ad569edd" },
      remparts_t3: { src: "assets/models/remparts_t3.glb?v=1-dd5f62518a89" }
    },
    // TEMP_BALANCE_VALUE — implantation purement visuelle, dans le village d’origine.
    villagePresentation: {
      regionCenter: 2.55, front: -0.70, back: -2.34, elevation: 0.13,
      buildingScale: 0.62, hotelScale: 0.70, fireScale: 0.54,
      buildings: { bergerie: [-1.02, -1.98], village: [-0.34, -1.98],
        artisanat: [0.34, -1.98], boucherie: [1.02, -1.98] },
      fire: [0, -1.19], idleRadiusX: 1.10, idleRadiusZ: 0.35,
      waitingDonkeySpots: [[-1.03, -1.63], [-0.49, -1.63], [0.97, -1.63]],
      idleScale: 0.58, crowdedIdleScale: 0.47, crowdedThreshold: 20,
      wallHalfWidth: 1.38, rampartModelDepth: 2.02, combatTransition: 30,
      slotsTwo: [[-0.55, 0.10], [0.55, 0.10]],
      slotsFour: [[-0.60, 0.30], [0.60, 0.30], [-0.60, 1.42], [0.60, 1.42]],
      // Ajout du concepteur du 2 décembre 2026 : champs et élevages un peu plus petits à l'écran (parcelle, enclos,
      // cultures, troupeau, jauge), pour désencombrer la région. Purement visuel : les distances de jeu
      // (economicHitboxes) ne changent pas.
      slotScale: 0.86
    },
    // TEMP_BALANCE_VALUE — hauteur visuelle sur le marqueur du slot ; aucune règle de récolte.
    cropModels: {
      ble: {
        elevation: 0.13,
        variants: [
          { id: "petit", label: "Champ de blé · Niveau 1", level: 1, src: "assets/models/ble_petit.glb?v=2-rond" },
          { id: "moyen", label: "Champ de blé · Niveau 2", level: 2, src: "assets/models/ble_moyen.glb?v=2-rond" },
          { id: "grand", label: "Champ de blé · Niveau 3", level: 3, src: "assets/models/ble_grand.glb?v=2-rond" }
        ]
      },
      chataignier: {
        elevation: 0.13,
        // Le modèle représente le niveau de la culture dans ce slot.
        variants: [
          { id: "petit", label: "Châtaigneraie · Niveau 1", level: 1, src: "assets/models/chataignier_petit.glb?v=2-rond" },
          { id: "moyen", label: "Châtaigneraie · Niveau 2", level: 2, src: "assets/models/chataignier_moyen.glb?v=2-rond" },
          { id: "grand", label: "Châtaigneraie · Niveau 3", level: 3, src: "assets/models/chataignier_grand.glb?v=2-rond" }
        ]
      },
      vignoble: {
        elevation: 0.13,
        variants: [
          { id: "petit", label: "Vignoble · Niveau 1", level: 1, src: "assets/models/vignoble_petit.glb?v=2-rond" },
          { id: "moyen", label: "Vignoble · Niveau 2", level: 2, src: "assets/models/vignoble_moyen.glb?v=2-rond" },
          { id: "grand", label: "Vignoble · Niveau 3", level: 3, src: "assets/models/vignoble_grand.glb?v=2-rond" }
        ]
      }
    },
    // TEMP_BALANCE_VALUE — présentation de l'enclos uniquement, sans effet sur l'élevage.
    livestockModels: {
      chevre: {
        elevation: 0.13, maxVisualAnimals: 6,
        variants: [
          { id: "petit", minAnimals: 1, src: "assets/models/elevage_chevre_petit.glb?v=2-rond",
            positions: [[-.085, .035, .15], [.085, -.035, 3.0]] },
          { id: "moyen", minAnimals: 3, src: "assets/models/elevage_chevre_moyen.glb?v=2-rond",
            positions: [[-.12, .12, .15], [.12, .12, 2.9], [0, -.01, -.1], [-.13, -.04, .4], [.13, -.04, 2.7]] },
          { id: "grand", minAnimals: 6, src: "assets/models/elevage_chevre_grand.glb?v=2-rond",
            positions: [[-.14, .13, .1], [0, .14, 2.9], [.14, .13, 3.2], [-.14, -.005, .15], [0, -.01, 2.8], [.14, -.005, 3.1]] }
        ]
      },
      cochon: {
        elevation: 0.13, maxVisualAnimals: 6,
        variants: [
          { id: "petit", minAnimals: 1, src: "assets/models/elevage_cochon_petit.glb?v=2-rond",
            positions: [[-.085, .035, .15], [.085, -.035, 3.0]] },
          { id: "moyen", minAnimals: 3, src: "assets/models/elevage_cochon_moyen.glb?v=2-rond",
            positions: [[-.12, .12, .15], [.12, .12, 2.9], [0, -.01, -.1], [-.13, -.04, .4], [.13, -.04, 2.7]] },
          { id: "grand", minAnimals: 6, src: "assets/models/elevage_cochon_grand.glb?v=2-rond",
            positions: [[-.14, .13, .1], [0, .14, 2.9], [.14, .13, 3.2], [-.14, -.005, .15], [0, -.01, 2.8], [.14, -.005, 3.1]] }
        ]
      },
      vache: {
        elevation: 0.13, maxVisualAnimals: 6,
        variants: [
          { id: "petit", minAnimals: 1, src: "assets/models/elevage_vache_petit.glb?v=2-rond",
            positions: [[-.09, 0, 1.57], [.09, 0, -1.57]] },
          { id: "moyen", minAnimals: 3, src: "assets/models/elevage_vache_moyen.glb?v=2-rond",
            positions: [[-.145, .12, 1.57], [.145, .12, 1.57], [0, -.10, -1.57], [-.145, -.10, -1.57], [.145, -.10, -1.57]] },
          { id: "grand", minAnimals: 6, src: "assets/models/elevage_vache_grand.glb?v=2-rond",
            positions: [[-.145, .12, 1.57], [0, .12, 1.57], [.145, .12, 1.57], [-.145, -.10, -1.57], [0, -.10, -1.57], [.145, -.10, -1.57]] }
        ]
      }
    },
    preparation: {
      duration: 45,
      // TEMP_BALANCE_VALUE — production pendant la préparation non encore validée.
      productionDuringPreparation: false
    },
    // Tutoriel à deux camps (décisions du concepteur du 3 décembre 2026, js/tutorial.js). La préparation y est réelle
    // mais sans compte à rebours : elle dure jusqu’à l’attaque ennemie scriptée.
    tutorial: {
      // TEMP_BALANCE_VALUE — délai entre l’ordre de récolte et la réplique sur la boutique (secondes de jeu).
      shopLineDelay: 2,
      // TEMP_BALANCE_VALUE — délai entre la Bergerie et l’attaque ennemie (secondes de jeu).
      enemyDelay: 5,
      // TEMP_BALANCE_VALUE — A Strega frappe la Montagne du joueur quand le 2e village adverse a perdu cette part de ses PV.
      curseAtDamage: 0.5,
      // TEMP_BALANCE_VALUE — ralenti pendant la malédiction, puis arrêt complet si A Signadora n’est pas utilisée
      // curseFreezeDelay secondes réelles après la fin de la réplique du narrateur.
      curseTimeScale: 0.35,
      curseFreezeDelay: 10
    },
    bulkTaskInterval: 0.5,
    network: { connectionTimeoutMs: 8000 },
    reinforcements: {
      intervalSeconds: 120,
      // Toutes les propositions s’accumulent et sont consommées dans leur ordre d’arrivée.
      pendingPolicy: 'fifo',
      development: { includeUnconfigured: false, logs: true }
    },
    serponchju: {
      label: 'Serponchju',
      spawnInterval: 1,
      chances: { fortune: 0.005, destiny: 0.0002 },
      gold: 300,
      stars: 1,
      // TEMP_BALANCE_VALUE — 50/50, PV et promenade sur la terre (distance depuis la porte).
      goldChance: 0.5,
      hp: 30,
      walkSpeed: 2.4,
      // width : demi-largeur de promenade de part et d'autre du centre de la colonne (décalage de terrain).
      path: { min: 17, max: 35, offset: 0.22, width: 0.55 },
      coastPath: { min: 8, max: 17, offset: 0.03, width: 0.3 },
      // TEMP_BALANCE_VALUE — promenade en petits bonds le long d'arcs de cercle (ajout du concepteur du
      // 1er décembre 2026). Longueurs en unités du plateau 3D : un arc mesure de minStep à maxStep, tourne de
      // turn au plus par rapport au cap, se courbe de bendMin à bendMax (demi-angle, radians) ; pause de restMin à
      // restMax s après un arc (probabilité restChance) ; un bond tous les hopLength. Jamais dans l'eau (mer du
      // Littoral, lac d'A Fata), avec waterMargin de marge ; si sa bande est noyée, il se replie sur region
      // (distance depuis la porte).
      roam: { minStep: 0.22, maxStep: 0.75, turn: 1.6, bendMin: 0.3, bendMax: 0.95, restChance: 0.55,
        restMin: 0.35, restMax: 1.2, hopLength: 0.12, waterMargin: 0.16, attempts: 14, region: { min: 2, max: 47 } },
      burstDuration: 1.5,
      visual: {
        src: 'assets/models/serponchju.glb',
        length: 0.44, ground: 0.13, head: [-0.18, 0.23, 0],
        // sparkSize : taille moyenne d'une paillette (Three.js affiche un point à environ un tiers de cette taille).
        gold: 0xffdd59, white: 0xfff8ec, sparkCount: 14, sparkSize: 0.075,
        sparkRadius: 0.24, starRadius: 0.065,
        // Bonds : hauteur, tangage (radians) et étirement.
        hopHeight: 0.085, hopPitch: 0.24, hopStretch: 0.08,
        // Particules : paillettes semées par l'assiette (traînée), poussière à chaque atterrissage,
        // éclats quand il est touché, gerbe et anneau au gain.
        glitterRate: 26, restGlitterRate: 8, dustCount: 6, hitCount: 10, burstCount: 70, coinCount: 14,
        glitterCapacity: 480, dustCapacity: 120, ringRadius: 0.62,
        goldShades: [0xffdd59, 0xfff1a8, 0xffb43c], whiteShades: [0xfff8ec, 0xd6e8ff, 0xffe9a6], dust: 0xb49a72
      }
    },
    badOmen: { thresholdRatio: .15, maxHpPerDeath: 15, shotInterval: 9,
      // TEMP_BALANCE_VALUE — vitesse et durée minimum de vol ; aucun impact instantané.
      projectileSpeed: 80, minFlightDuration: .2, releaseDelay: .75, growthPulseDuration: 1.1,
      icon: "assets/mythology/mauvais-presage.webp", markerSize: .28, projectileHeight: .48, projectileArc: .15 },
    // Rendu du brouillard d'I Lacramanti et de la purification de A Signadora (purement visuel). Opacité vue
    // par l'adversaire (enemyOpacity) et par le camp qui l'a lancé (ownerOpacity) ; tailles en unités du plateau 3D.
    lacramantiFog: { fadeIn: 1.2, fadeOut: 1.5, cloudsPerRegion: 22, enemyOpacity: .9, ownerOpacity: .2,
      color: 0xb7c2c7, height: [.1, .72], size: [1.1, 2.2], drift: .07 },
    signadoraCleanse: { duration: 1.8, color: 0xf0d9a2, ringRadius: 1.6, sparkCount: 26 },
    // TEMP_BALANCE_VALUE — lac d'A Fata (ajout du concepteur du 2 décembre 2026, js/fata-lake.js). Le joueur choisit
    // la région, le lac se pose dans un coin fixe selon le biome (spots, x côté droit du village, en miroir pour le
    // Bleu) : coin côté frontière en Plaine et en Montagne ; sur le Littoral (mer côté frontière), sur le côté entre
    // l'enceinte et la mer. Unités de la tuile 3D ; x latéral avant l'élargissement du format Simplifié, z depuis le
    // centre de la région vers la frontière. Ellipses possibles (demi-axes [x, z]) : ovales, jamais une bande ;
    // réduites selon scales s'il manque de place ; bord irrégulier (wobble). Le lac reste à wallClearance de
    // l'enceinte, slotClearance du centre des parcelles (clôture des enclos réduite : 0,37), edgeClearance du bord de
    // la région, et ne dépasse pas sideLimit sur le côté (au-delà du bord de la colonne : on le contourne par
    // l'intérieur). Les pêcheurs se placent sur la rive.
    fataLake: { spots: { plaine: [1, 2.05], montagne: [1, 2.05], littoral: [1, 0] },
      shapes: [[0.62, 0.27], [0.27, 0.62], [0.5, 0.32], [0.32, 0.5], [0.6, 0.25]], scales: [1, 0.82, 0.66, 0.5], wobble: 0.16, step: 0.02, search: 0.8,
      wallClearance: 0.12, slotClearance: 0.45, edgeClearance: 0.08, seaClearance: 0.06, sideLimit: 1.42, shoreGap: 0.05, fisherSpacing: 0.24,
      // Rendu : niveau de l'eau, couleurs (bord turquoise, fond bleu profond), rive, roseaux, apparition.
      surface: 0.046, shallow: 0x6cb8a6, middle: 0x3790a0, deep: 0x23688a, mud: 0x4a3f2b, bank: 0xa8956a, reeds: 0x7d9a42,
      reedCount: 18, appear: 1.6 },
    reinforcementPowers: {
      mazzeruHp: 45, mazzeruDamage: 15,
      // TEMP_BALANCE_VALUE — vitesse de marche non précisée, cadence fixée à 9 s.
      mazzeruSpeed: 5,
      stregaDuration: 120, stregaMultiplier: .5,
      fataFishingSpeed: 1.25,
      orcuHp: 200, orcuDamage: 30,
      roccapinaHp: 145, roccapinaDamage: 20,
      // TEMP_BALANCE_VALUE — vitesse du Lion non précisée par le concepteur.
      roccapinaSpeed: 5,
      maguStatMultiplier: 2, maguScale: 1.5, maguResidentsPerVillage: 1,
      vampireHp: 40, vampireDamage: 11,
      lupuHp: 60, lupuDamage: 20,
      resurrectionWindow: 60,
      animaHp: 1, animaDps: 1,
      // I Lacramanti (2 décembre 2026) : brouillard sur tout le camp, l'adversaire ne voit plus ses territoires.
      lacramantiFogDuration: 60,
      fullettuCount: 5, fullettuHp: 20, fullettuDamage: 0,
      // TEMP_BALANCE_VALUE — vitesses qualitatives et cadence de vol non chiffrées
      // par le concepteur ; seuls ces réglages sont provisoires.
      orcuSpeed: .7, vampireSpeed: 8, fullettuSpeed: 12,
      fullettuGatherInterval: 3, fullettuGatherAmount: 1,
      burnDuration: 66, burnFirstDamage: 10, burnTickDamage: 6, burnTickInterval: 1,
      // TEMP_BALANCE_VALUE — emplacement d’une invocation dans une région choisie.
      regionSpawnByOwner: { red: 20, blue: 80 }
    },
    // Étoile du destin (26 novembre 2026) : ouverture des récompenses, à la place des coffres.
    // Probabilités, raretés et seuils fixés par le concepteur ; un seul tirage par clic.
    starOpening: {
      attemptsPerRarity: 3,
      upgradeChance: 0.25,
      mythicChance: 0.01,
      rarities: [
        { id: "common", label: "Commune", color: "#E8E8F0", dust: 10 },
        { id: "uncommon", label: "Peu commune", color: "#43D86C", dust: 25 },
        { id: "rare", label: "Rare", color: "#459BFF", dust: 50 },
        { id: "epic", label: "Épique", color: "#B26BF4", dust: 100 },
        { id: "legendary", label: "Légendaire", color: "#FFCA50", dust: 200 },
        { id: "mythic", label: "Mythique", color: "#FF3038", dust: 0 }
      ],
      // Exemplaires cumulés pour atteindre les niveaux 1 à 4 d’une légende.
      legendLevelThresholds: [1, 2, 5, 10],
      // Décision du concepteur (confirmée le 29 novembre 2026) : une étoile par victoire
      // (solo, mode Légende et en ligne ; ni local partagé, ni tutoriel), une seule fois par partie.
      // Les étoiles s’achètent aussi avec des poussières (starPrice).
      victoryStars: 1,
      // TEMP_BALANCE_VALUE — décision du concepteur (26 novembre 2026) : un nouveau profil commence avec 100 étoiles à ouvrir.
      initialStars: 100,
      // TEMP_BALANCE_VALUE — décision du concepteur (29 novembre 2026) : une étoile s’achète avec des poussières neutres,
      // en plus de l’étoile de victoire. Prix supérieur aux ~81 poussières rapportées en moyenne par ouverture.
      starPrice: 150,
      // Synthèse sonore cristalline (aucun fichier son dédié n’existe) ; coupée avec la sourdine.
      sound: true,
      // Cristal rendu dans Blender (npm run assets:etoile) : demi-rotation en niveaux de gris, teintée en jeu.
      // v3 : étoile de métal brossé du logo, quatre branches identiques, éclairage symétrique.
      // margin : l’image couvre 2 × rayon × margin.
      // Sans l’image, le jeu dessine le cristal lui-même.
      crystal: { src: "assets/generated/etoile-cristal-v3.webp", frames: 36, columns: 6, size: 448, margin: 1.08 },
      // Outils de test sur ces hôtes : touches de triche (C, P, R, E, L, M, A) et, avec ?dev=etoiles, scénarios et simulateur.
      // Tout se joue en bac à sable (la sauvegarde ne change pas). « bouguibougua.github.io » : site GitHub Pages
      // du concepteur, ajouté le 27 novembre 2026 pour les essais de son. Vider la liste pour la version publique.
      development: { urlFlag: "etoiles", allowedHosts: ["localhost", "127.0.0.1", "", "bouguibougua.github.io"] }
    },
    // Chargement (29 novembre 2026) : les modèles de partie ne se chargent plus avec le menu. Ils partent au clic
    // sur JOUER, au lancement d’un mode ou à l’entrée dans le casque, sinon après ce délai d’attente au menu (ms).
    // Écrans de chargement (ajout du concepteur du 2 décembre 2026, js/loading-screen.js) : au lancement du jeu,
    // avant le menu, puis entre « Lancer la partie » et le plateau (la partie reste figée tant qu’il est affiché).
    // TEMP_BALANCE_VALUE — durées en ms à confirmer en jeu : minimumMs évite un éclair, timeoutMs ne bloque jamais
    // le joueur (les modèles manquants finissent en arrière-plan), peerTimeoutMs borne l’attente de l’adversaire en ligne,
    // settleFrames = images du plateau dessinées sous l’écran avant de le lever (compilation des shaders), au plus
    // settleTimeoutMs après le chargement des modèles.
    // ?intro=0 saute l’intro ET les écrans de chargement (essais, tests navigateur).
    loading: { idlePrefetchDelay: 4000,
      boot: { minimumMs: 900, timeoutMs: 15000 },
      match: { minimumMs: 1800, timeoutMs: 30000, peerTimeoutMs: 20000, settleFrames: 6, settleTimeoutMs: 5000 },
      fadeMs: 450, tipIntervalMs: 7000,
      // Conseils affichés pendant les chargements, en alternance avec l’histoire des légendes (MYTHOLOGY.md).
      tips: [
        "Pendant la préparation, les unités restent immobiles : organisez vos villages et attribuez les tâches.",
        "Glissez la fiche d’un habitant sur le plateau pour lui confier une tâche.",
        "Un habitant glissé sur le lac d’A Fata devient pêcheur, si son village a une Boucherie.",
        "Le Littoral n’a que deux emplacements ; la Montagne réserve deux des siens aux animaux.",
        "Détruisez tous les villages adverses pour remporter la partie.",
        "Échap ouvre le menu de la partie."
      ] },
    // Narrateur (ajout du concepteur, 3 décembre 2026 ; js/narrator.js, js/narrator-model.js) : une voix de synthèse qui
    // guide le tutoriel et raconte les légendes de la bibliothèque ; un conteur 3D près de la table en réalité mixte, à côté
    // du panneau dans le menu VR, en portrait animé sur PC. Aucune incidence sur les règles.
    // TEMP_BALANCE_VALUE — durées, tailles et placements visuels ou sonores, à régler sur un vrai Quest.
    narrator: {
      legendPresentations: true, legendAudioRoot: "assets/audio/narrator/",
      autoClearDelayMs: 600, minSilentMs: 1400, silentMsPerChar: 62, excerptChars: 210,
      model: {
        src: "assets/models/narrateur.glb?v=8dd7515a", height: 1.72, crossFade: 0.35, maxFrameDelta: 0.05,
        // Geste demandé par une réplique → clip du GLB ; « parle » et « presente » bouclent tant que la voix dure.
        clips: { idle: "Repos", parle: "Parler", presente: "Parler", salue: "Saluer", montre: "Montrer" }
      },
      // Casque : debout sur le sol, à gauche de la table (ou du panneau du menu), tourné vers le joueur.
      xr: { enabled: true, tableSide: 0.42, tableDepth: -0.15, menuSide: 0.55, menuDepth: 0.15, turnSpeed: 3,
        // Bulle de ses répliques : au-dessus de sa tête (bubbleSide : décalage vers la table) ; jamais plus de
        // bubbleEyeLimit / menuBubbleEyeLimit au-dessus des yeux, pour un joueur assis.
        bubbleSide: 0, bubbleRise: 0.24, bubbleEyeLimit: 0.3, menuBubbleRise: 0.34, menuBubbleEyeLimit: 0.45 },
      // PC : buste animé dans le bandeau du tutoriel et dans le livre ouvert (rendu seulement s’il est visible).
      portrait: { pixels: 176, fov: 22, focusHeight: 0.84, distance: 1.55, maxFps: 30 }
    },
    // Glisser-déposer d’un habitant sur le plateau (ajout du concepteur du 30 novembre 2026). Positions sur l’échelle
    // de la colonne, comptées depuis la porte de son propre village (0) jusqu’à la frontière (50).
    // TEMP_BALANCE_VALUE — limites des zones à confirmer en jeu : enclos du village jusqu’à villageZone,
    // défense jusqu’à huntStart, chasse au-delà (dernier tiers avant la frontière).
    residentDrag: { startDistance: 6, villageZone: 2, huntStart: 33, refusalMs: 1400 },
    // Niveaux des légendes (décisions du concepteur du 29 novembre 2026, js/legend-levels.js).
    legendLevels: {
      // TEMP_BALANCE_VALUE — bonus de puissance par niveau : [non obtenue, niveau 1, 2, 3, 4].
      powerBonus: [0, 0, .10, .20, .30],
      // TEMP_BALANCE_VALUE — légendes offertes à chaque profil (une par catégorie), pour jouer dès le début.
      starterLegends: ["lion-roccapina", "l-orcu", "a-stregha", "u-magu"],
      // Prix en poussières neutres pour débloquer une légende dans la bibliothèque.
      purchasePrice: 500,
      // TEMP_BALANCE_VALUE — un exemplaire obtenu au niveau maximal est converti en poussières neutres.
      surplusDust: 200,
      // Chiffres renforcés par le niveau, légende par légende. Les vitesses et cadences ne changent pas
      // (animations, équilibre du temps) ; A Mumma, l’Œil de sainte Lucie et A Signadora n’ont aucun chiffre à renforcer.
      scaledParameters: {
        "u-mazzeru": { mazzeruHp: "round", mazzeruDamage: "round" },
        "a-stregha": { stregaDuration: "round" },
        "a-fata": { fataFishingSpeed: "bonus" },
        "anima-in-pena": { animaHp: "decimal", animaDps: "decimal" },
        "l-orcu": { orcuHp: "round", orcuDamage: "round" },
        "lion-roccapina": { roccapinaHp: "round", roccapinaDamage: "round" },
        "u-magu": { maguStatMultiplier: "bonus" },
        "u-surpatore": { vampireHp: "round", vampireDamage: "round" },
        "u-lupu-mannaru": { lupuHp: "round", lupuDamage: "round" },
        "u-diavulu": { burnFirstDamage: "round", burnTickDamage: "round" },
        "squadra-arozza": { resurrectionWindow: "round" },
        "i-lacrimenti": { lacramantiFogDuration: "round" },
        "u-fullettu": { fullettuCount: "round", fullettuHp: "round" }
      },
      effects: {}
    },
    // TEMP_BALANCE_VALUE — volumes et limite des effets sonores d’interface.
    audio: {
      musicVolume: 0.38, effectVolume: 0.5, shopSaleVolumeMultiplier: 0.45, maxEffectVoices: 4,
      // Voix du narrateur du tutoriel (synthèse, 30 novembre 2026) : plus fortes que la musique pour rester intelligibles.
      voiceVolume: 0.95,
      effects: {
        pageAdd: "assets/audio/interface/page-turn.wav",
        pageRemove: "assets/audio/interface/page-turn-reverse.wav",
        sword: "assets/audio/interface/sword.wav",
        swordReverse: "assets/audio/interface/sword-reverse.wav",
        diavule: "assets/audio/diavule-invocation.wav",
        shopPurchase: "assets/audio/interface/shop-purchase.mp3",
        shopSale: "assets/audio/interface/shop-purchase.mp3"
      },
      legendInvocations: {
        "anima-in-pena": "assets/audio/anima-in-pena-invocation.mp3"
      }
    },
    // TEMP_BALANCE_VALUE — révélation du logo du menu, sans effet sur la simulation.
    intro: {
      duration: 1.5, revealAt: 0, holdAt: 1.5,
      logoLoadTimeoutMs: 4000, maxPixelRatio: 1.5, maxCanvasEdge: 1920,
      desktopFps: 60, mobileFps: 30, mobileBreakpoint: 600,
      revealColor: '#edbf65'
    },
    // TEMP_BALANCE_VALUE — présentation du menu uniquement, sans effet sur le jeu.
    menu: {
      panorama: "assets/menu-360.webp", logo: "assets/eredita-logo.webp",
      explorationPanorama: "assets/panorama-360.webp",
      desktopFov: 76, sphereRadius: 40, maxPixelRatio: 1.5,
      desktopFps: 30, animationSeconds: 6, particleCount: 55,
      gifFps: 12, gifWidth: 960, gifHeight: 480,
      mouseSensitivity: 0.003, maxPitch: Math.PI * 0.44,
      flagAmplitude: 0.0035, mistOpacity: 0.055, fireStrength: 0.13, fireCenter: [0.934, 0.447],
      vrPanelDistance: 2.4, vrPanelWidth: 1.7, vrRowHeight: 0.18, vrFontSize: 48,
      vrPageSize: 6, vrRefreshMs: 150, vrInputCooldownMs: 180, vrFramebufferScale: 0.85
    },
    xr: {
      // TEMP_BALANCE_VALUE — réglages de présentation/confort, sans effet sur les règles.
      environment: {
        enabledDuringMatch: true, panorama: "assets/panorama-360.webp",
        groundTexture: "assets/vr-stone-floor.webp",
        sphereRadius: 24, floorRadius: 3, floorEdgeStart: 0.4, fallbackEyeHeight: 1.65,
        fadeSeconds: 1.1, floorTileMeters: 2.4, sphereSegments: 48,
        groundColor: "#463522", groutColor: "#241d14", stoneColor: "#6f5740",
        altar: { enabled: true, widthMargin: 0.14, depthMargin: 0.14, minHeight: 0.18,
          stoneColor: "#a49179", sideColor: "#736451", bronzeColor: "#b5965c",
          previewWidth: 0.95, previewDepth: 0.72, previewHeight: 0.72, previewDistance: 1.85 }
      },
      initialWidth: 0.8, minWidth: 0.45, maxWidth: 1.4,
      boardWidth: 13.65, boardBottom: -0.56,
      minDistance: 0.4, maxDistance: 2.5, rayLength: 4,
      manualBelowEyes: 0.55,
      minBelowEyes: 0.15, maxBelowEyes: 1.5, heightStep: 0.05,
      surfaceNormalMin: 0.92, hitTestTimeoutMs: 8000,
      moveSpeed: 0.3, turnSpeed: 0.8, moveStep: 0.05,
      turnStep: Math.PI / 12, scaleStep: 1.1, stickDeadzone: 0.18,
      minGripSeparation: 0.12, previewOpacity: 0.3,
      panelWidth: 0.64, panelHeight: 0.56, panelDistance: 1.1,
      panelSideOffset: 0.52, panelBelowEyes: 0.1,
      panelUpdateMs: 250, desktopUpdateMs: 150,
      feedbackMs: 450,
      // TEMP_BALANCE_VALUE — disposition et cadence de l'interface dans le casque.
      dashboardDistance: 1.55, dashboardBoardOffset: 0.45, dashboardMoveThreshold: 0.55,
      dashboardTurnThreshold: 0.65, dashboardSmoothness: 3,
      dashboardRefreshMs: 200, dashboardRowHeight: 0.061,
      dashboardFontSize: 40, dashboardTitleSize: 48,
      dashboardStickThreshold: 0.65, dashboardStickRepeatMs: 260,
      dashboardRowsPerPage: 6, residentPageSize: 4,
      // TEMP_BALANCE_VALUE — fenêtres indépendantes, distances en mètres.
      windowMinDistance: 0.7, windowMaxDistance: 2.4,
      windowMaxYaw: Math.PI / 2.8, windowMinY: -1.9, windowMaxY: 0.65,
      dashboardPitch: 0, scorePitch: 0,
      windowSmoothing: 18, windowDepthSpeed: 0.45,
      windowScaleSpeed: 0.35, windowMinScale: 0.85, windowMaxScale: 1.4,
      windowMoveStep: 0.08, windowScaleStep: 1.08,
      windowSelectGuardMs: 300, windowRecoveryHoldMs: 1200,
      interfaceSoundHz: 660, interfaceSoundDuration: 0.055, interfaceSoundGain: 0.035,
      cameraNear: 0.02, cameraFar: 30
    },
    biomes: ["montagne", "plaine", "littoral"],
    village: {
      T1: { hp: 200, populationMax: 15 },
      T2: { hp: 400, populationMax: 25 },
      T3: { hp: 600, populationMax: 35 }
    },
    building: {
      slots: 3,
      maxPerType: 1,
      bergerieBonusByLevel: { 1: 0.1, 2: 0.2, 3: 0.3 },
      descriptions: {
        bergerie: { label: "Bergerie", icon: "🐑", purpose: "Récoltes et élevage", production: "Récolte, lait et reproduction" },
        artisanat: { label: "Artisanat", icon: "⚒", purpose: "Chasse et équipement" },
        boucherie: { label: "Boucherie", icon: "🔪", purpose: "Pêche et transport" }
      },
      artisanatBonus: { hp: 5, damage: 2 },
      types: ["bergerie", "artisanat", "boucherie"],
      T1: { hp: 75, gold: 200 },
      T2: { hp: 150, gold: 200, resourceAmount: 100, resourceType: null },
      T3: { hp: 225, gold: 300, resourceAmount: 150, resourceType: null }
    },
    villageShops: {
      bergerie: {
        label: "Échoppe de la Bergerie",
        icon: "🐑",
        tiers: {
          1: [
            { label: "Chèvre", icon: "🐐", animalType: "chevre" },
            { label: "Cochon", icon: "🐖", animalType: "cochon" },
            { label: "Vache", icon: "🐄", animalType: "vache" }
          ],
          2: [{ label: "Âne", icon: "🫏", specialAnimal: "ane" }],
          3: [{ label: "Chien", icon: "🐕", specialAnimal: "chien" }, { label: "Sanglier", icon: "🐗", specialAnimal: "sanglier" }]
        }
      },
      artisanat: {
        label: "Échoppe de l’Artisanat",
        icon: "⚒",
        tiers: {
          1: [{ label: "Outil en pierre", icon: "🪨", equipmentKind: "tools", equipmentType: "bois" }, { label: "Armure de cuir", icon: "🦺", equipmentKind: "armors", equipmentType: "cuir" }],
          2: [{ label: "Outil en bronze", icon: "🟤", equipmentKind: "tools", equipmentType: "bronze" }, { label: "Cotte de mailles", icon: "🛡", equipmentKind: "armors", equipmentType: "maille" }],
          3: [{ label: "Outil en fer", icon: "⚙", equipmentKind: "tools", equipmentType: "fer" }, { label: "Armure de fer", icon: "🛡", equipmentKind: "armors", equipmentType: "fer" }]
        }
      },
      boucherie: {
        label: "Échoppe de la Boucherie",
        icon: "🔪",
        tiers: {
          1: [{ label: "Filet de pêche", icon: "🕸", purchaseType: "filet" }, { label: "Barque", icon: "🛶", purchaseType: "barque" }],
          2: [{ label: "Piège de chasse", icon: "🪤" }],
          3: [{ label: "Piège défensif", icon: "🛡" }]
        }
      }
    },
    specialAnimals: {
      // TEMP_BALANCE_VALUE — prix, vitesses terrestres des animaux et cadence du chien.
      // Les PV, dégâts, bonus, cumul maximal, tiers et nage sont fixés par le GDD.
      ane: { label: "Âne", icon: "🫏", gold: 150, requiredTier: 2, movementBonus: 0.2, workBonus: 0.1, assignmentMissions: ["agriculture", "elevage"] },
      chien: { label: "Chien", icon: "🐕", gold: 120, requiredTier: 3, hp: 40, damage: 7, speed: 5, attackInterval: 1, harassmentPenalty: 0.05, goatPenalty: 0.07, maxStacks: 4 },
      sanglier: { label: "Sanglier", icon: "🐗", gold: 180, requiredTier: 3, hp: 80, damage: 8, speed: 5, waterSpeedMultiplier: 0.5, meatAtDeath: 8 }
    },
    equipment: {
      // Prix validés par village ; les achats équipent les habitants actuels et futurs, hors légendes.
      tools: {
        bois: { label: "Outil en pierre", gold: 150, requiredTier: 1, damage: 5, productionBonus: 0.2 },
        bronze: { label: "Outil en bronze", gold: 250, requiredTier: 2, damage: 10, productionBonus: 0.3 },
        fer: { label: "Outil en fer", gold: 400, requiredTier: 3, damage: 20, productionBonus: 0.5 }
      },
      // Tiers d’Artisanat existants ; un outil et une armure par habitant.
      armors: {
        cuir: { label: "Armure de cuir", gold: 150, requiredTier: 1, hp: 15 },
        maille: { label: "Cotte de mailles", gold: 250, requiredTier: 2, hp: 35 },
        fer: { label: "Armure de fer", gold: 400, requiredTier: 3, hp: 50 }
      }
    },
    resources: ["ble", "chataigne", "raisin", "viande", "poisson", "lait"],
    // TEMP_BALANCE_VALUE — coût du village et ressource au choix pour les bâtiments.
    villageUpgradeGold: { 2: 300, 3: 450 },
    buildingUpgradeResourceChoice: true,
    saleBatchSize: 10,
    // TEMP_BALANCE_VALUE — seul le meilleur bonus de revente applicable est retenu.
    saleBonusPerLevel: 0.05,
    saleBuildingResources: { bergerie: ["ble", "lait"], artisanat: ["ble", "chataigne", "raisin", "viande", "poisson", "lait"], boucherie: ["viande", "poisson"] },
    combatProfessions: ["guerrier", "ravageur", "chasseur"],
    professions: {
      habitant: { label: "Sans métier", icon: "👤", missions: [], description: "Toutes les tâches, sans bonus" },
      agriculteur: { label: "Agriculteur", icon: "🌾", missions: ["agriculture"], speedBonus: 0.2, workBonus: 0.2, biome: "plaine", biomeBonus: 0.3, description: "+20 % récolte (+30 % en Plaine), +20 % vitesse" },
      berger: { label: "Berger", icon: "🐑", requires: "bergerie", missions: ["elevage"], speedBonus: 0.3, workBonus: 0.2, biome: "montagne", biomeBonus: 0.3, description: "+20 % lait / reproduction (+30 % en Montagne), +30 % vitesse" },
      pecheur: { label: "Pêcheur", icon: "🎣", requires: "boucherie", missions: ["peche"], workBonus: 0.2, biome: "littoral", biomeBonus: 0.3, description: "+20 % poisson (+30 % sur le Littoral)" },
      guerrier: { label: "Guerrier", icon: "⚔", missions: ["attaque", "defense"], description: "+20 PV, +5 dégâts, +10 % vitesse" },
      ravageur: { label: "Ravageur", icon: "🪓", missions: ["attaque"], description: "+10 PV, +2 dégâts, +35 % vitesse ; +5 contre cultures et village" },
      chasseur: { label: "Chasseur", icon: "🏹", requires: "artisanat", missions: ["chasse", "attaque", "defense"], speedBonus: 0.5, description: "5 viandes par chasse au lieu de 3, +50 % vitesse ; arc : portée 15" }
    },
    resourceSaleValues: {
      ble: 1,
      chataigne: 1.5,
      raisin: 1.5,
      viande: 2,
      poisson: 2,
      lait: 1
    },
    crops: {
      chataignier: {
        label: "Châtaignier",
        shortLabel: "Châtaigne",
        icon: "🌳",
        hp: 200,
        allowedBiomes: ["montagne", "plaine"],
        productionInterval: null
      },
      ble: {
        label: "Champ de blé",
        shortLabel: "Blé",
        icon: "🌾",
        hp: 200,
        allowedBiomes: ["plaine", "littoral"],
        productionInterval: null
      },
      vignoble: {
        label: "Vignoble",
        shortLabel: "Vigne",
        icon: "🍇",
        hp: 200,
        allowedBiomes: ["montagne", "littoral"],
        productionInterval: null
      }
    },
    cropLevels: {
      1: { gold: 75, yield: 1 },
      2: { gold: 150, yield: 2 },
      3: { gold: 300, yield: 3 }
    },
    livestock: {
      chevre: {
        label: "Élevage de chèvres",
        shortLabel: "Chèvres",
        icon: "🐐",
        // TEMP_BALANCE_VALUE — prix d'achat provisoire, un animal par achat.
        purchaseGold: 50, requiredTier: 1, purchaseCount: 1,
        reproductionInterval: 70,
        milkInterval: 30,
        meatAtDeath: 4,
        hpPerAnimal: 25,
        preferredBiome: "montagne"
      },
      cochon: {
        label: "Élevage de cochons",
        shortLabel: "Cochons",
        icon: "🐖",
        // TEMP_BALANCE_VALUE — prix d'achat provisoire, un animal par achat.
        purchaseGold: 65, requiredTier: 1, purchaseCount: 1,
        reproductionInterval: 60,
        milkInterval: null,
        meatAtDeath: 8,
        hpPerAnimal: 20,
        preferredBiome: "plaine"
      },
      vache: {
        label: "Élevage de vaches",
        shortLabel: "Vaches",
        icon: "🐄",
        // TEMP_BALANCE_VALUE — prix d'achat provisoire, un animal par achat.
        purchaseGold: 90, requiredTier: 1, purchaseCount: 1,
        reproductionInterval: 120,
        milkInterval: 30,
        meatAtDeath: 8,
        hpPerAnimal: 30,
        preferredBiome: "littoral"
      }
    },
    jobs: {
      agriculture: { label: "Agriculture", role: "Agriculteur", profession: "agriculteur", icon: "🌾", boostBuilding: "bergerie" },
      elevage: { label: "Élevage", role: "Berger", profession: "berger", icon: "🐑", requires: "bergerie", boostBuilding: "bergerie" },
      peche: { label: "Pêche", role: "Pêcheur", profession: "pecheur", icon: "🎣", requires: "boucherie", boostBuilding: "boucherie" },
      chasse: { label: "Chasse", role: "Chasseur", profession: "chasseur", icon: "🏹", requires: "artisanat", boostBuilding: "artisanat" }
    },
    // TEMP_BALANCE_VALUE — coût et quantité initiale des élevages sont TBD.
    livestockPlacementCost: 0,
    startingLivestockCount: 1,
    temporaryProduction: {
      // TEMP_BALANCE_VALUE — rythmes/quantités non validés dans le GDD.
      agricultureHarvestDuration: 7,
      agricultureVillageStopDuration: 2,
      agricultureAmountPerTrip: 1,
      agricultureFieldPositionByOwner: { red: 23, blue: 77 },
      fishingInterval: 30,
      fishAmountPerWorker: 1,
      milkAmountPerAnimal: 1,
      huntingInterval: 30,
      huntingBaseAmount: 3,
      huntingSpecialistAmount: 5,
      // TEMP_BALANCE_VALUE — limites visuelles du déplacement libre dans la région.
      huntingAreaByOwner: { red: { min: 8, max: 43 }, blue: { min: 57, max: 92 } },
      huntingLaneOffset: 0.32,
      huntingLateralSpeed: 0.22
    },
    population: {
      generationByLivingVillages: { 4: 45, 3: 35, 2: 25, 1: 15 }
    },
    movement: {
      columnLength: 100,
      inhabitantSpeed: 5,
      hunterSpeed: 7.5
    },
    maritime: {
      // TEMP_BALANCE_VALUE — les limites et capacités viennent du GDD, mais
      // les prix et les vitesses des bateaux ne sont pas encore définis.
      waterRanges: { red: { min: 38, max: 50 }, blue: { min: 50, max: 62 } },
      shop: {
        // capacity: null — l'achat débloque les traversées simultanées sans limite pour le village.
        barque: { label: "Barque", icon: "🛶", gold: 100, max: 1, capacity: null, unlock: "boucherie-t1" },
        voilier: { label: "Voilier", icon: "⛵", gold: 350, max: 2, capacity: 15, biome: "littoral", unlock: "boucherie-t3" },
        filet: { label: "Filet de pêche", icon: "🕸", gold: 75, max: 3, fishAmount: 1, interval: 30, biome: "littoral", unlock: "boucherie-t1" }
      }
    },
    units: {
      habitant: { label: "Habitant", shortLabel: "H", hp: 50, damage: 5, speed: 5 },
      guerrier: { label: "Guerrier", shortLabel: "G", hp: 70, damage: 10, speed: 5.5 },
      // TEMP_BALANCE_VALUE — spécialisation du Ravageur contre les villages/bâtiments.
      ravageur: { label: "Ravageur", shortLabel: "R", hp: 60, damage: 7, speed: 6.75, villageDamageBonus: 5 },
      // TEMP_BALANCE_VALUE — vitesse terrestre 5 ; PV/dégâts fixés par le GDD.
      chien: { label: "Chien", shortLabel: "🐕", hp: 40, damage: 7, speed: 5 },
      sanglier: { label: "Sanglier", shortLabel: "🐗", hp: 80, damage: 8, speed: 5 }
    },
    // Règle demandée : chaque joueur commence avec 5 000 or.
    startingGold: 5000,
    // TEMP_BALANCE_VALUE — la population initiale n'est pas encore définie.
    startingPopulation: 5,
    // TEMP_BALANCE_VALUE — achat immédiat d'un habitant dans le village sélectionné.
    residentPurchase: { gold: 50, resourceAmount: 50 },
    // TEMP_BALANCE_VALUE — zones de contact économiques en unités du plateau 3D.
    economicHitboxes: { cropRadius: .42, livestockRadius: .50, contactReach: .10 },
    // TEMP_BALANCE_VALUE — dimensions et évitement provisoires, en unités du plateau 3D.
    characterAI: { bodyRadius: .075, animalRadius: .09, gap: .012, columnHalfWidth: 1.3,
      homeSearchRadius: .4, moveStep: .045, arrivalEpsilon: .0001, separationPasses: 32,
      placementAttempts: 48, sampleAngle: 2.399963229728653,
      steeringAngles: [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2],
      workAreaRatio: .72, attackContactRatio: .85, economicContactRatio: .98, goalTrackingRatio: 1.1 },
    boardProjection: { originZ: -4.35, positionScale: .087 },
    combat: {
      villageRetaliationDamagePerSecond: 5,
      // TEMP_BALANCE_VALUE — portée, détection et vitesse d'attaque sont TBD.
      attackRange: 3,
      // Règle validée : le métier Chasseur tire à 15 unités, troupes comprises.
      professionAttackRanges: { chasseur: 15 },
      detectionRange: 4.5,
      attackInterval: 1,
      // TEMP_BALANCE_VALUE — position logique de garde dans chaque territoire.
      defensePositionByOwner: { red: 25, blue: 75 },
      // TEMP_BALANCE_VALUE — position de la rive, cohérente avec les pêcheurs visibles.
      fishingPositionByOwner: { red: 23, blue: 77 },
      // TEMP_BALANCE_VALUE — vitesse du trajet latéral entre deux régions.
      redirectSpeed: 0.35
    },
    overtime: {
      start: 750,
      // TEMP_BALANCE_VALUE — pourcentage et intervalle d'Overtime sont TBD.
      damagePercent: 0.02,
      interval: 5
    },
    simulation: { maxDelta: 0.1 },
    // TEMP_BALANCE_VALUE — comportement provisoire de l'adversaire solo.
    ai: {
      // TEMP_BALANCE_VALUE — priorité des cartes et achats de transport de l'IA.
      decisionInterval: 3,
      attackInterval: 9,
      reserveResidents: 2,
      maxAttackersPerLane: 2,
      maxDefendersPerLane: 2,
      threatDistance: 25,
      cropPriority: ["ble", "chataignier", "vignoble"]
    },
    // TEMP_BALANCE_VALUE — échelle et transitions visuelles du modèle animé.
    // Les dégâts, la portée et la cadence restent ceux du moteur de combat.
    transportModels: {
      // Dimensions purement visuelles ; capacité, prix et vitesse restent dans maritime.
      barque: { src: "assets/models/barque.glb?v=1-e1ff6a2744b3", scale: 1 }
    },
    characterHud: {
      ally: '#42d8f0', enemy: '#f06470', ringSize: .54,
      healthWidth: .61, healthHeight: .19, healthGap: .11,
      tiers: {0:'#626a76',1:'#a56b3f',2:'#c1c7cf',3:'#efd071'}
    },
    // TEMP_BALANCE_VALUE — marche visuelle des figurines sans clips, sans incidence logique.
    characterLocomotion: { frequency: 9, bob: .012, sway: .035, limbSwing: .55, maxFrameDelta: .05 },
    // TEMP_BALANCE_VALUE — retouche visuelle des trois légendes, sans effet sur leurs statistiques.
    legendMotion: { scaleMultiplier: 1.1, blendDuration: .16, maxCatchUp: .15, frameStep: 1 / 60 },
    characterModels: {
      // TEMP_BALANCE_VALUE — échelle et transitions visuelles du GLB fourni pour les sans métier (squelette et clips
      // ajoutés par eredita3D/scripts/rig_habitant.py puis animate_legends.py) ; aucune incidence sur les règles.
      villager: {
        src: "assets/models/habitant.glb?v=anim2-e82644c8", scale: 0.31,
        crossFade: 0.18, maxFrameDelta: 0.05, attackDuration: 0.6,
        clips: { idle: "Repos", walk: "Marche", harvest: "Travail", attack: "Frappe", death: "Mort" }
      },
      // Échelle et transitions visuelles ; production et cadence économique inchangées.
      // Berger fourni : mouvements visuels, sans modification des bonus du métier.
      shepherd: {
        src: "assets/models/berger.glb?v=anim2-e401ccc0", scale: 0.31,
        crossFade: 0.18, maxFrameDelta: 0.05, attackDuration: 0.65,
        clips: { idle: "Repos", walk: "Marche", harvest: "Traite", attack: "Frappe", death: "Mort" }
      },
      farmer: {
        src: "assets/models/agriculteur.glb?v=anim2-2294d00d", scale: 0.31,
        crossFade: 0.18, maxFrameDelta: 0.05, attackDuration: 0.6,
        clips: { idle: "Repos", walk: "Marche", harvest: "Recolte", attack: "Frappe", death: "Mort" }
      },
      // Animations et projectile purement visuels ; portée de combat définie dans combat.
      hunter: {
        src: "assets/models/chasseur.glb?v=anim2-712623a1", scale: 0.31,
        crossFade: 0.12, maxFrameDelta: 0.05, attackDuration: 0.8, arrowFlightDuration: 0.22,
        clips: { idle: "Repos", walk: "Marche", attack: "Tir", death: "Mort" }
      },
      // Échelle et animations visuelles du ravageur et de la hache fournis.
      ravager: {
        src: "assets/models/ravageur.glb?v=anim2-0d833891", scale: 0.31,
        attackDuration: 0.8, crossFade: 0.12, maxFrameDelta: 0.05,
        clips: { idle: "Repos", walk: "Marche", attacks: ["Coup_Hache"], death: "Mort" }
      },
      warrior: {
        src: "assets/models/guerrier.glb?v=anim2-8f1a0dcd", scale: 0.31,
        attackDuration: 0.72, crossFade: 0.08, maxFrameDelta: 0.05,
        movementEpsilon: 0.0001,
        clips: { idle: "Repos", walk: "Marche", attacks: ["Coup_Droit", "Revers"], death: "Mort" }
      },
      // TEMP_BALANCE_VALUE — échelles et transitions visuelles des invocations, sans effet sur leurs statistiques.
      mazzeru: { src: "assets/models/mazzeru.glb?v=anim2-8c596db1", height: .60, canonicalHeight: 1.8, markerRadius: .12,
        attackDuration: 1.25,
        // Réglages visuels de l'encoche, de la corde et de la lueur ; cadence et dégâts inchangés.
        bowVisual: { arrowLength: .28, stringPull: .30, stringBand: .025, glowSize: .12, releaseFlash: .12 },
        walkTimeScale: 1.29,
        clips: { idle: "Repos", walk: "Marche", attacks: ["Tir"], death: "Mort" } },
      roccapina: { src: "assets/models/lion-roccapina.glb?v=anim2-de6ec22f", height: .60, canonicalHeight: 1.8, markerRadius: .12,
        attackDuration: .72, walkTimeScale: 1.28,
        clips: { idle: "Repos", walk: "Marche", attacks: ["Frappe_Droite", "Frappe_Revers"], death: "Mort" } },
      orcu: {
        src: "assets/models/orcu.glb?v=anim2-c96cb007", scale: 0.31,
        attackDuration: 0.9, walkTimeScale: 0.6, crossFade: 0.08,
        maxFrameDelta: 0.05, movementEpsilon: 0.0001,
        clips: { idle: "Repos", walk: "Marche", attacks: ["Frappe_Droite", "Frappe_Gauche"], death: "Mort" }
      },
      // TEMP_BALANCE_VALUE — échelle et transitions visuelles ; cadence du vol inchangée.
      fullettu: {
        src: "assets/models/fullettu.glb?v=anim2-22d62f15", scale: 0.31,
        crossFade: 0.08, maxFrameDelta: 0.05,
        clips: { idle: "Repos", walk: "Bonds", harvest: "Recolte", death: "Mort" }
      },
      // TEMP_BALANCE_VALUE — rythme visuel des griffes ; dégâts et cadence du combat inchangés.
      lupu: {
        src: "assets/models/lupu_mannaru.glb?v=anim2-c361d4fc", scale: 0.31,
        attackDuration: 0.9, walkTimeScale: 0.97,
        clips: { idle: "Repos", walk: "Quatre_Pattes", guard: "Garde_Debout", attacks: ["Griffes_Croisees"], death: "Mort" }
      },
      // TEMP_BALANCE_VALUE — rendu de la forme vampire ; statistiques dans reinforcementPowers.
      surpatore: {
        src: "assets/models/surpatore_vampire.glb?v=anim2-1aa7c03b", scale: 0.31,
        attackDuration: 0.9, walkTimeScale: 1.09, crossFade: 0.08,
        maxFrameDelta: 0.05, movementEpsilon: 0.0001,
        clips: { idle: "Repos", walk: "Marche", attacks: ["Griffe"], death: "Mort" }
      }
    },
    visualEffects: {
      structureSmokeDuration: 2.4,
      // TEMP_BALANCE_VALUE — durées et amplitudes purement visuelles des unités 3D.
      unitAttackDuration: 0.3,
      unitAttackTilt: 0.3,
      unitHitFlashDuration: 0.38,
      unitDeathDuration: 1.8,
      unitDeathRedMix: 0.7,
      unitDeathFallAngle: 1.48,
      unitDeathSmokeDuration: 0.9,
      unitDeathSmokePuffs: 6
    }
  };
}());
