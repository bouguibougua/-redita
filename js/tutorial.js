(function () {
  "use strict";

  const E = window.Eredita = window.Eredita || {};
  const AUDIO_ROOT = "assets/audio/tutorial/";
  // Tutoriel en format Simplifié, deux camps par joueur (décisions du concepteur du 3 décembre 2026) :
  // Rouge commence Plaine + Littoral et échange le Littoral contre une Montagne ; Bleu garde Plaine + Littoral.
  // Les trois biomes restent sur le plateau : Montagne chez le joueur (maudite plus tard par A Strega), Littoral chez l’adversaire.
  const TUTORIAL_FORMAT = "simplified";
  const TUTORIAL_BIOMES = { red: ["plaine", "littoral"], blue: ["plaine", "littoral"] };
  const FINAL_BIOMES = ["plaine", "montagne"];
  const EXCHANGE_LANE = 1;
  // Renfort imposé : le joueur a le choix entre U Magu et A Signadora, mais doit prendre A Signadora.
  const LEGEND_OFFER = ["u-magu", "i-signadori"];
  const REQUIRED_LEGEND = "i-signadori";
  const CURSE_LEGEND = "a-stregha";
  const settings = () => E.Config.tutorial;

  // Répliques du narrateur (texte du concepteur du 3 décembre 2026). [fichier de voix, texte, réplique validée par un clic]
  const dialogues = {
    choixTerritoire: ["tutoriel_choix_territoire.m4a", "Ensuite, tu dois décider de ton territoire.", true],
    territoireExplication: ["tutoriel_territoire_explication.m4a", "Comme tu peux le voir, tu commences obligatoirement avec deux terrains différents.", true],
    echangeTerrain: ["tutoriel_echange_terrain.m4a", "Si tu veux, tu peux échanger un terrain contre un nouveau terrain aléatoire.", true],
    territoireValide: ["tutoriel_territoire_valide.m4a", "C'est déjà mieux comme ça. Maintenant, on peut jouer.", false],
    plateau: ["tutoriel_plateau.m4a", "Voilà comment ça se présente.", false],
    deuxVillages: ["tutoriel_deux_villages.m4a", "Tu as deux villages… et ton adversaire aussi.", true],
    objectif: ["tutoriel_objectif.m4a", "Le but est de détruire les deux villages adverses.", true],
    attaqueHabitants: ["tutoriel_attaque_habitants.m4a", "Pour cela, tu dois attaquer avec les habitants de tes villages.", true],
    preparation: ["tutoriel_preparation.m4a", "Nous sommes actuellement en phase de préparation.", true],
    champsBle: ["tutoriel_champs_ble.m4a", "Place des champs de blé dans ta zone de plaine : ils y sont plus efficaces.", false],
    recolteBle: ["tutoriel_recolte_ble.m4a", "Bien. Maintenant, demande à un habitant d'aller récolter le blé.", false],
    boutique: ["tutoriel_boutique.m4a", "Le blé, comme n'importe quelle autre ressource, peut être échangé contre de l'argent dans la boutique.", true],
    batiments: ["tutoriel_batiments.m4a", "Tu peux placer des bâtiments pour acheter des équipements et améliorer tes villageois.", true],
    bergerie: ["tutoriel_bergerie.m4a", "Place une bergerie dans cette plaine.", false],
    premierMetier: ["tutoriel_premier_metier.m4a", "Le métier est maintenant amélioré. Une étoile apparaît pour indiquer le niveau de ta Bergerie.", false],
    alerteAttaque: ["tutoriel_alerte_attaque.m4a", "Attention ! Un ennemi attaque !", true],
    defendre: ["tutoriel_defendre.m4a", "Sélectionne un villageois et ordonne-lui d'attaquer.", false],
    contreAttaque: ["tutoriel_contre_attaque.m4a", "On a repoussé cette attaque. Mais maintenant, on va leur montrer de quel bois on se chauffe !", true],
    artisanat: ["tutoriel_artisanat.m4a", "Construis un artisanat à côté de la bergerie.", false],
    tousGuerriers: ["tutoriel_tous_guerriers.m4a", "Choisis Guerrier dans le menu Mode de combat, puis utilise Tous sous Attaquer pour envoyer tes habitants disponibles.", false],
    attaqueGenerale: ["tutoriel_attaque_generale.m4a", "Hooooo ! Et regarde celui-là. Il permet de donner l'ordre à tout le monde d'attaquer. Essaie un peu pour voir.", false],
    legendes: ["tutoriel_legendes.m4a", "Pour t'aider, tu auras à ta disposition des légendes, qui apparaissent toutes les deux minutes. Elles sont très puissantes : utilise-les au bon moment.", true],
    premierVillage: ["tutoriel_premier_village_detruit.m4a", "Bien ! Ça en fait un sur les deux. Maintenant que tu as compris, je peux te laisser finir le travail tout seul.", true],
    dernierePrecision: ["tutoriel_derniere_precision.m4a", "Ah oui, c'est vrai ! Une dernière précision. Ces terrains-là sont un peu particuliers.", false],
    montagne: ["tutoriel_montagne.m4a", "Celui-là, c'est le terrain montagneux. Il ralentit tous ceux qui essaient d'y pénétrer. Et deux de ses quatre emplacements permettent d'élever uniquement du bétail.", true],
    littoral: ["tutoriel_littoral.m4a", "Et celui-là, c'est le littoral. Il n'y a que deux emplacements, mais pour t'attaquer, l'ennemi devra trouver un moyen de traverser la mer.", false],
    conseilSignadora: ["tutoriel_conseil_signadora.m4a", "Prends plutôt A Signadora : tu vas bientôt en avoir besoin.", false],
    malediction: ["tutoriel_malediction.m4a", "Attention, tes montagnes ont été maudites par A Strega ! Utilise A Signadora : elle a le pouvoir de guérir de toutes les malédictions.", false]
  };

  // Geste du narrateur 3D pendant chaque réplique (sinon il parle simplement).
  const gestures = { choixTerritoire: "salue", plateau: "montre", deuxVillages: "montre", champsBle: "montre", bergerie: "montre",
    alerteAttaque: "montre", artisanat: "montre", legendes: "presente", premierVillage: "salue", montagne: "montre", littoral: "montre", malediction: "montre" };

  let controller = null;
  let stateRef = null;
  let active = false;
  let stage = "idle";
  let dialogueActive = false;
  let dialogueId = null;
  let typingTimer = null;
  let autoTimer = null;
  let fullText = "";
  let shownText = "";
  let dialogueManual = false;
  let dialogueDone = null;
  let enemyDelay = 0;
  let enemyResidentId = null;
  let defenderResidentId = null;
  let specialExplanationShown = false;
  let renderedStage = null;
  let waitTimer = 0;
  // Légendes : cristal caché jusqu’à la réplique « légendes » ; malédiction d’A Strega lancée une seule fois.
  let legendsUnlocked = false;
  let curseCast = false;
  // Malédiction en cours : since = fin de la réplique du narrateur (horloge réelle), point de départ de l’arrêt complet.
  let curse = null;

  function elements() {
    return {
      dialog: document.querySelector("#tutorial-dialog"),
      text: document.querySelector("#tutorial-dialog-text"),
      prompt: document.querySelector("#tutorial-dialog-continue"),
      end: document.querySelector("#tutorial-end")
    };
  }

  function clearDialogueTimers() {
    clearInterval(typingTimer);
    clearTimeout(autoTimer);
    typingTimer = null;
    autoTimer = null;
  }

  // Voix du narrateur (synthèse, assets/audio/tutorial/) jouée par E.Narrator : coupée par la sourdine générale ou par
  // « Effets sonores » (décision du concepteur du 30 novembre 2026), arrêtée si le joueur coupe le son pendant la réplique.
  let narratorLine = null;
  // Portrait 3D animé du narrateur dans le bandeau (E.NarratorModel), monté à la première réplique.
  let narratorPortrait = null;

  function finishTyping() {
    clearInterval(typingTimer);
    typingTimer = null;
    shownText = fullText;
    const ui = elements();
    ui.text.textContent = fullText;
    ui.prompt.hidden = !dialogueManual;
    if (!dialogueManual) autoTimer = setTimeout(completeAfterVoice, 650);
  }
  // Réplique sans clic : on laisse le narrateur finir sa phrase avant d’enchaîner (au plus 12 s d’attente).
  // Toujours la même réplique : une voix refusée ou coupée ne bloque jamais le tutoriel.
  let dialogueSequence = 0;
  function completeAfterVoice() {
    const sequence = dialogueSequence;
    const done = () => { if (sequence === dialogueSequence) completeDialogue(); };
    if (!E.Narrator) { done(); return; }
    E.Narrator.afterVoice(done, 12000, 250);
  }

  function completeDialogue() {
    if (!dialogueActive || shownText !== fullText) return;
    clearDialogueTimers();
    dialogueActive = false;
    dialogueId = null;
    const ui = elements();
    ui.dialog.hidden = true;
    ui.prompt.hidden = true;
    E.Narrator?.clear(narratorLine);
    narratorLine = null;
    const callback = dialogueDone;
    dialogueDone = null;
    callback?.();
  }

  function showDialogue(id, done) {
    const [audioFile, text, manual] = dialogues[id];
    clearDialogueTimers();
    dialogueSequence += 1;
    dialogueActive = true;
    dialogueId = id;
    dialogueManual = manual;
    dialogueDone = done;
    fullText = text;
    shownText = "";
    const ui = elements();
    clearHighlights();
    ui.dialog.hidden = false;
    ui.prompt.hidden = true;
    ui.text.textContent = "";
    narratorPortrait ??= E.NarratorModel?.mountPortrait(ui.dialog.querySelector(".tutorial-narrator")) || null;
    let index = 0;
    typingTimer = setInterval(() => {
      index += 1;
      shownText = text.slice(0, index);
      ui.text.textContent = shownText;
      if (index >= text.length) finishTyping();
    }, 22);
    narratorLine = E.Narrator?.say({ id: `tutorial:${id}`, kind: "tutorial", text, audio: audioFile ? `${AUDIO_ROOT}${audioFile}` : null,
      gesture: gestures[id] || "parle", actions: manual ? [{ id: "continue", label: "Continuer", run: continueDialogue }] : [] }) ?? null;
  }

  // Casque : un seul geste termine la phrase et valide une réplique manuelle (sur PC, deux clics comme avant).
  function continueDialogue() {
    if (!dialogueActive) return false;
    if (shownText !== fullText) finishTyping();
    if (dialogueManual) completeDialogue();
    return true;
  }

  function onDialogueClick() {
    if (!dialogueActive) return;
    if (shownText !== fullText) {
      finishTyping();
      return;
    }
    if (dialogueManual) completeDialogue();
  }

  function setBiomes(player, biomes) {
    player.villages.forEach((village, lane) => {
      village.biome = biomes[lane];
      village.slots = E.Biomes.createSlots(biomes[lane]);
    });
  }

  function start(state) {
    active = true;
    stateRef = state;
    stage = "intro";
    specialExplanationShown = false;
    legendsUnlocked = curseCast = false;
    curse = null;
    waitTimer = 0;
    // holdPreparation : vraie phase de préparation, sans compte à rebours, levée à l’attaque ennemie (spawnEnemy).
    state.tutorial = { populationLocked: true, freePlay: false, noTimer: true, finished: false, holdPreparation: true };
    setBiomes(state.players.red, TUTORIAL_BIOMES.red);
    setBiomes(state.players.blue, TUTORIAL_BIOMES.blue);
    state.players.red.setupConfirmed = false;
    state.players.red.setupSelection = [];
    state.players.blue.name = "Apprenti adverse";
    state.players.blue.setupConfirmed = true;
    const firstVillage = state.players.red.villages[0];
    firstVillage.residents = firstVillage.residents.slice(0, 5);
    firstVillage.population = 5;
    document.body.classList.add("tutorial-mode", "tutorial-guided");
    beginTerritoryDialogues();
    E.UI.render(state);
  }

  function allow(method, args, state) {
    if (!active || state.tutorial?.freePlay) return true;
    if (dialogueActive) return false;
    const selectedResident = state.selectedResidentId;
    if (stage === "exchange") {
      if (method === "toggleBiome") return args[0] === "red" && args[1] === EXCHANGE_LANE;
      if (method === "confirmBiomes") return args[0] === "red" && args[1] === "exchange" && state.players.red.setupSelection.length === 1 && state.players.red.setupSelection[0] === EXCHANGE_LANE;
      return false;
    }
    if (stage === "launch") return method === "start";
    if (stage === "fields") return method === "placeCrop" && args[0] === "ble";
    if (stage === "harvest") return method === "selectResident" || (method === "assignResidentMission" && args[0] === selectedResident && args[1] === "agriculture");
    if (stage === "buildBergerie") return method === "build" && args[0] === "bergerie";
    if (stage === "profession") return method === "selectResident" || (method === "setProfession" && args[0] === selectedResident && args[1] === "agriculteur");
    if (stage === "defend") {
      if (method === "selectResident") return args[0] === defenderResidentId;
      if (method === "assignResidentMission" && args[0] === defenderResidentId && args[1] === "attaque") {
        state.paused = false;
        return true;
      }
      return false;
    }
    if (stage === "buildArtisanat") return method === "build" && args[0] === "artisanat";
    if (stage === "warriors") return method === "assignProfessionToAll" && args[0] === "guerrier";
    if (stage === "generalAttack") return method === "assignAllResidents" && args[0] === "attaque";
    // legendChoice : seul le cristal répond (choix hors commandes de la simulation).
    return false;
  }

  // Cristal du tutoriel : U Magu ou A Signadora, mais seule A Signadora est acceptée (décision du 3 décembre 2026).
  function allowLegend(legendId) {
    if (!active || stage !== "legendChoice" || legendId === REQUIRED_LEGEND) return true;
    if (!dialogueActive) showDialogue("conseilSignadora", () => render(stateRef));
    return false;
  }

  function afterLegendSelected(legendId) {
    if (!active || stage !== "legendChoice" || legendId !== REQUIRED_LEGEND) return;
    document.body.classList.remove("tutorial-legend-step");
    stage = "destroyVillage";
    render(stateRef);
  }

  // A Signadora lancée pendant la malédiction : le temps reprend son cours normal.
  function afterLegend(legendId) {
    if (!active || stage !== "curse" || legendId !== REQUIRED_LEGEND) return;
    curse = null;
    stage = "freePlay";
    clearHighlights();
  }

  function beginTerritoryDialogues() {
    showDialogue("choixTerritoire", () => showDialogue("territoireExplication", () => showDialogue("echangeTerrain", () => {
      stage = "exchange";
      render(stateRef);
    })));
  }

  function beginBoardDialogues() {
    showDialogue("plateau", () => showDialogue("deuxVillages", () => showDialogue("objectif", () => showDialogue("attaqueHabitants", () => showDialogue("preparation", () => showDialogue("champsBle", () => {
      stage = "fields";
      render(stateRef);
    }))))));
  }

  function afterAction(method, args, state) {
    if (!active) return;
    stateRef = state;
    if (stage === "exchange" && method === "confirmBiomes") {
      setBiomes(state.players.red, FINAL_BIOMES);
      state.players.red.setupConfirmed = true;
      showDialogue("territoireValide", () => { stage = "launch"; render(state); });
    } else if (stage === "launch" && method === "start") {
      beginBoardDialogues();
    } else if (stage === "fields" && method === "placeCrop") {
      const fields = state.players.red.villages[0].slots.filter((slot) => slot.content?.category === "crop" && slot.content.type === "ble").length;
      if (fields === 4) showDialogue("recolteBle", () => { stage = "harvest"; render(state); });
    } else if (stage === "harvest" && method === "assignResidentMission") {
      const farmer = state.players.red.villages[0].residents.find((resident) => resident.mission === "agriculture");
      // La boutique est présentée 2 s après l’ordre de récolte.
      if (farmer) { stage = "shopDelay"; waitTimer = settings().shopLineDelay; clearHighlights(); }
    } else if (stage === "buildBergerie" && method === "build" && E.Buildings.has(state.players.red.villages[0], "bergerie")) {
      showDialogue("premierMetier", () => { stage = "enemyDelay"; enemyDelay = settings().enemyDelay; render(state); });
    } else if (stage === "profession" && method === "setProfession") {
      const farmer = state.players.red.villages[0].residents.find((resident) => resident.mission === "agriculture" && resident.profession === "agriculteur");
      if (farmer) { stage = "enemyDelay"; enemyDelay = settings().enemyDelay; }
    } else if (stage === "defend" && method === "assignResidentMission") {
      stage = "combatWait";
    } else if (stage === "buildArtisanat" && method === "build" && E.Buildings.has(state.players.red.villages[0], "artisanat")) {
      showDialogue("tousGuerriers", () => showDialogue("attaqueGenerale", () => { stage = "generalAttack"; render(state); }));
    } else if (stage === "warriors" && method === "assignProfessionToAll") {
      const village = state.players.red.villages[0];
      if (village.residents.filter((resident) => resident.profession === "guerrier").length === 3) {
        showDialogue("attaqueGenerale", () => { stage = "generalAttack"; render(state); });
      }
    } else if (stage === "generalAttack" && method === "assignAllResidents") {
      stage = "legendDialogue";
      showDialogue("legendes", () => offerLegends(state));
    } else if (state.tutorial?.freePlay && stage === "freePlay" && !dialogueActive && method === "selectVillage" && !specialExplanationShown) {
      // La Montagne est chez soi, le Littoral chez l’adversaire : l’un ou l’autre déclenche l’explication.
      const village = state.players[args[0]]?.villages[args[1]];
      if (["montagne", "littoral"].includes(village?.biome)) explainSpecialBiomes(state);
    }
  }

  // Fin de la préparation tenue : le combat commence avec l’attaque ennemie.
  function endPreparation(state) {
    if (!state.tutorial?.holdPreparation) return;
    state.tutorial.holdPreparation = false;
    state.preparationRemaining = 0;
    state.logs.unshift("La préparation est terminée. Le combat commence !");
  }

  function spawnEnemy(state) {
    const village = state.players.blue.villages[0];
    const resident = village.residents.find((item) => item.mission === "disponible" && !item.unitId);
    if (!resident) return;
    endPreparation(state);
    resident.profession = "habitant";
    if (!E.Economy.deployResident(state, "blue", 0, resident.id, "attaque")) return;
    enemyResidentId = resident.id;
    defenderResidentId = state.players.red.villages[0].residents.find((item) => item.mission === "disponible")?.id || null;
    showDialogue("alerteAttaque", () => {
      state.paused = true;
      showDialogue("defendre", () => { stage = "defend"; render(state); });
    });
    stage = "alert";
  }

  function offerLegends(state) {
    legendsUnlocked = true;
    stage = "legendChoice";
    document.body.classList.add("tutorial-legend-step");
    E.MythologySession?.offerTutorial(state, LEGEND_OFFER);
    render(state);
  }

  // A Strega (lancée par l’adversaire) maudit la Montagne du joueur ; le jeu ralentit jusqu’à l’usage d’A Signadora.
  function castCurse(state) {
    curseCast = true;
    const result = E.MythologyEffects?.activate(state, { epoch: state.reinforcementEpoch, activationId: "tutoriel:strega",
      playerId: "blue", legendId: CURSE_LEGEND, target: { playerId: "red", lane: 1 } });
    if (!result?.accepted) return;
    stage = "curse";
    curse = { since: null };
    // A Signadora déjà utilisée ailleurs : le cristal la propose de nouveau.
    const owned = E.MythologySession?.getObtainedLegends().some((item) => item.legendId === REQUIRED_LEGEND && item.status === "awaiting-activation");
    if (!owned) E.MythologySession?.offerTutorial(state, [REQUIRED_LEGEND]);
    showDialogue("malediction", () => { if (curse) curse.since = performance.now(); render(state); });
  }

  function timeScale() {
    if (!active || !curse) return 1;
    return curse.since !== null && performance.now() - curse.since >= settings().curseFreezeDelay * 1000 ? 0 : settings().curseTimeScale;
  }

  function unlockFreePlay(state) {
    state.tutorial.populationLocked = false;
    state.tutorial.freePlay = true;
    stage = "freePlay";
    document.body.classList.remove("tutorial-guided");
    clearHighlights();
  }

  function explainSpecialBiomes(state) {
    specialExplanationShown = true;
    state.paused = true;
    showDialogue("dernierePrecision", () => {
      showDialogue("montagne", () => {
        showDialogue("littoral", () => {
          stage = "freePlay";
          state.paused = false;
          clearHighlights();
        });
      });
    });
  }

  function update(state, delta) {
    if (!active) return;
    stateRef = state;
    if (stage === "shopDelay") {
      waitTimer -= delta;
      if (waitTimer <= 0) {
        stage = "shopDialogue";
        showDialogue("boutique", () => showDialogue("batiments", () => showDialogue("bergerie", () => { stage = "buildBergerie"; render(state); })));
      }
    } else if (stage === "enemyDelay") {
      enemyDelay -= delta;
      if (enemyDelay <= 0) spawnEnemy(state);
    } else if (stage === "combatWait") {
      const redAlive = state.players.red.villages[0].residents.some((resident) => resident.id === defenderResidentId);
      const blueAlive = state.players.blue.villages[0].residents.some((resident) => resident.id === enemyResidentId);
      if (!redAlive && !blueAlive) {
        showDialogue("contreAttaque", () => showDialogue("artisanat", () => { stage = "buildArtisanat"; render(state); }));
        stage = "counterDialogue";
      }
    } else if (stage === "destroyVillage" && state.players.blue.villages[0].destroyed) {
      stage = "firstVillageDialogue";
      showDialogue("premierVillage", () => unlockFreePlay(state));
    } else if (stage === "freePlay" && !dialogueActive && !curseCast) {
      const target = state.players.blue.villages[1];
      if (target && !target.destroyed && target.hp <= target.maxHp * (1 - settings().curseAtDamage)) castCurse(state);
    }
    if (state.phase === "ended" && state.result === "red" && !state.tutorial.finished) {
      state.tutorial.finished = true;
      finish(state);
    }
  }

  function clearHighlights() {
    renderedStage = null;
    document.querySelectorAll(".tutorial-highlight").forEach((element) => element.classList.remove("tutorial-highlight"));
  }

  function highlight(selector, all = false) {
    const targets = all ? document.querySelectorAll(selector) : [document.querySelector(selector)].filter(Boolean);
    // Un bouton mis en évidence hors de son panneau (petit écran) défile jusqu’à être visible.
    targets.forEach((element) => { element.classList.add("tutorial-highlight"); try { element.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (_) {} });
  }
  // Éléments mis en évidence à chaque étape (le cristal du choix de légende a son propre halo, css/style.css).
  function highlightTargets() {
    if (stage === "exchange") return [`[data-biome-choice][data-player="red"][data-lane="${EXCHANGE_LANE}"]`, '[data-setup-action="exchange"][data-player="red"]'];
    if (stage === "launch") return ["#start-game"];
    if (stage === "harvest") return ['#residents-panel [data-select-resident][data-resident-state="disponible"]', '#residents-panel [data-resident-mission="agriculture"]'];
    if (stage === "buildBergerie") return ['#owned-buildings [data-build="bergerie"]'];
    if (stage === "profession") return ['#residents-panel [data-select-resident][data-resident-state="agriculture"]', '#residents-panel [data-profession="agriculteur"]'];
    if (stage === "defend") return [`#residents-panel [data-select-resident="${defenderResidentId}"]`, '#residents-panel [data-resident-mission="attaque"]'];
    if (stage === "buildArtisanat") return ['#owned-buildings [data-build="artisanat"]'];
    if (stage === "warriors") return ['#residents-panel [data-profession-all="guerrier"]'];
    if (stage === "generalAttack") return ['#residents-panel [data-assign-all="attaque"]'];
    if (stage === "curse") return [`#mythology-stock [data-legend-id="${REQUIRED_LEGEND}"]`];
    return [];
  }

  function render(state) {
    if (!active) return;
    if (dialogueActive) return;
    const targets = highlightTargets();
    if (renderedStage === stage && (!targets.length || document.querySelector(".tutorial-highlight"))) return;
    clearHighlights();
    targets.forEach((selector) => highlight(selector));
    renderedStage = stage;
    if (!state.tutorial.freePlay) document.body.classList.add("tutorial-guided");
  }

  // Casque : boutons du tableau de bord VR mis en évidence pour l’étape en cours (équivalent des surlignages PC).
  function xrHint(action) {
    if (!active || dialogueActive || !action || !stateRef) return false;
    // Légendes (fenêtre « Légendes » du casque) : choisir A Signadora, puis l’invoquer contre la malédiction.
    if (stage === "curse") return (action.type === "open" && action.name === "legends") || (action.type === "legend-use" && action.legendId === REQUIRED_LEGEND);
    if (stateRef.tutorial?.freePlay) return false;
    if (stage === "legendChoice") return (action.type === "open" && action.name === "legends") || (action.type === "legend-select" && action.legendId === REQUIRED_LEGEND);
    const state = stateRef, village = state.players.red.villages[0];
    const command = action.type === "command" ? action : null;
    const is = (method, test = () => true) => command?.method === method && test(command.args);
    const selected = village.residents.find((resident) => resident.id === state.selectedResidentId);
    if (stage === "exchange") return is("toggleBiome", (args) => args[1] === EXCHANGE_LANE && !state.players.red.setupSelection.includes(EXCHANGE_LANE)) ||
      is("confirmBiomes", (args) => allow("confirmBiomes", args, state));
    if (stage === "launch") return action.type === "setup-launch";
    if (stage === "fields") {
      const empty = village.slots.findIndex((slot) => !slot.content);
      return (action.type === "open" && (action.name === "slots" || (action.name === "slot" && action.data === empty))) || is("placeCrop", (args) => args[0] === "ble");
    }
    if (stage === "harvest") return (action.type === "select-resident" && selected?.mission !== "disponible" &&
      village.residents.find((resident) => resident.id === action.residentId)?.mission === "disponible") || is("assignResidentMission", (args) => args[1] === "agriculture");
    if (stage === "buildBergerie") return is("build", (args) => args[0] === "bergerie");
    if (stage === "defend") return (action.type === "select-resident" && action.residentId === defenderResidentId && selected?.id !== defenderResidentId) ||
      is("assignResidentMission", (args) => args[0] === defenderResidentId && args[1] === "attaque");
    if (stage === "buildArtisanat") return is("build", (args) => args[0] === "artisanat");
    if (stage === "generalAttack") return (action.type === "open" && action.name === "all-missions") || is("assignAllResidents", (args) => args[0] === "attaque");
    return false;
  }

  const placingFields = () => active && stage === "fields" && !dialogueActive;

  function highlightField(target) {
    if (!placingFields() || target?.kind !== "slot" || target.playerId !== "red" || target.lane !== 0) return false;
    const slot = stateRef.players.red.villages[0].slots[target.slotIndex];
    return Boolean(slot && !slot.content);
  }

  // Villages désignés par le narrateur : les deux camps (« et ton adversaire aussi »), puis la Montagne du joueur et le
  // Littoral adverse, enfin la Montagne maudite.
  function highlightVillage(village) {
    return active && dialogueActive && (dialogueId === "deuxVillages" || dialogueId === village.biome ||
      (dialogueId === "malediction" && village.ownerId === "red" && village.biome === "montagne"));
  }

  function placeField(target) {
    if (highlightField(target)) controller.placeCrop("ble", target.slotIndex);
  }

  function finish(state) {
    clearDialogueTimers();
    clearHighlights();
    E.Narrator?.stop("tutorial");
    curse = null;
    document.body.classList.remove("tutorial-legend-step");
    narratorPortrait?.dispose();
    narratorPortrait = null;
    document.body.classList.remove("tutorial-guided");
    document.querySelector("#result-dialog").hidden = true;
    elements().end.hidden = false;
  }

  function init(options) {
    controller = options.controller;
    document.querySelector("#tutorial-dialog").addEventListener("click", onDialogueClick);
    document.querySelector("#tutorial-return-menu").addEventListener("click", () => location.reload());
  }

  E.Tutorial = {
    init, start, allow, allowLegend, afterLegendSelected, afterLegend, afterAction, update, render, highlightVillage, highlightField, placeField, continueDialogue, xrHint,
    format: TUTORIAL_FORMAT,
    requiredLegend: REQUIRED_LEGEND,
    get timeScale() { return timeScale(); },
    get legendsUnlocked() { return active && legendsUnlocked; },
    get cursed() { return Boolean(curse); },
    get placingFields() { return placingFields(); },
    get active() { return active; },
    get stage() { return stage; },
    get dialogueActive() { return dialogueActive; },
    get narratorPortrait() { return narratorPortrait?.diagnostics || null; },
    get debug() { return stateRef ? { stage, paused: stateRef.paused, units: stateRef.units.map((unit) => ({ ownerId: unit.ownerId, residentId: unit.residentId, hp: unit.hp, position: unit.position })), redResidents: stateRef.players.red.villages[0].residents.map((resident) => ({ id: resident.id, mission: resident.mission })), blueResidents: stateRef.players.blue.villages[0].residents.map((resident) => ({ id: resident.id, mission: resident.mission })) } : null; },
    get freePlay() { return Boolean(stateRef?.tutorial?.freePlay); },
    dialogues
  };
}());
