(function () {
  "use strict";

  const E = window.Eredita;
  let state = E.Board.createState();
  let previousTimestamp = performance.now();
  let networkAccumulator = 0;
  let previousDesktopRender = 0;
  let pendingBulkTasks = [];
  let guestLoadingId = null;
  const localViewMethods = new Set(["selectVillage", "selectResident"]);
  const guestCommands = new Set(["toggleBiome", "confirmBiomes", "placeCrop", "placeLivestock", "upgradeCrop", "removeSlot", "slaughter", "changeJob", "assignResidentMission", "transferResident", "huntSerponchju", "setCombatProfession", "assignAllResidents", "releaseResident", "releaseAllResidents", "build", "setProfession", "assignProfessionToAll", "setNextResidentMission", "setNextResidentProfession", "sell", "buyResident", "buyShopItem", "buyAnimal", "buyEquipment", "buySpecialAnimal", "orderAnimal", "slaughterSpecialAnimal", "upgrade", "deploy", "chooseRedirect", "concede"]);

  function addLog(message) {
    state.logs.unshift(message);
    state.logs = state.logs.slice(0, 30);
  }

  const controller = {
    toggleBiome(playerId, lane) {
      const player = state.players[playerId];
      if (state.phase !== "setup" || !player || player.setupConfirmed || !Number.isInteger(lane) || !player.villages[lane]) return false;
      const currentIndex = player.setupSelection.indexOf(lane);
      if (currentIndex >= 0) player.setupSelection.splice(currentIndex, 1);
      else if (E.Board.getFormat(state).exchanges === 1) player.setupSelection = [lane];
      else if (player.setupSelection.length < E.Board.getFormat(state).exchanges) player.setupSelection.push(lane);
      E.UI.render(state);
    },

    confirmBiomes(playerId, action, loadout, legends) {
      const player = state.players[playerId];
      if (state.phase !== "setup" || !player || player.setupConfirmed) return;
      if (action === "exchange") {
        if (!player.setupSelection.length || player.setupSelection.length > E.Board.getFormat(state).exchanges || player.setupSelection.some(lane => !Number.isInteger(lane) || !player.villages[lane])) return false;
        player.setupSelection.forEach((lane) => {
          const village = player.villages[lane];
          village.biome = E.Biomes.randomBiome(village.biome);
          village.slots = E.Biomes.createSlots(village.biome);
        });
      }
      player.setupSelection = [];
      if (E.Network.mode === "host" && playerId === "blue") {
        player.competenceLoadout = E.CompetenceMatch?.networkLoadout(loadout);
        // Collection de légendes de l’invité : niveaux et légendes disponibles de Bleu (js/legend-levels.js).
        if (Array.isArray(legends) && E.LegendLevels) player.legendCollectionOffer = E.LegendLevels.normalize(legends);
      }
      player.setupConfirmed = true;
      E.UI.render(state);
    },

    start() {
      if (state.phase !== "setup" || !state.players.red.setupConfirmed || !state.players.blue.setupConfirmed) return false;
      state.phase = "running";
      state.elapsed = 0;
      // Tutoriel (3 décembre 2026) : vraie préparation, tenue sans compte à rebours jusqu’à l’attaque ennemie scriptée
      // (state.tutorial.holdPreparation, levée par js/tutorial.js). Les légendes y sont actives, proposées par le narrateur.
      state.preparationRemaining = E.Config.preparation.duration;
      state.preparationElapsed = 0;
      E.CompetenceMatch?.start(state, E.Network.mode);
      E.LegendLevels?.start(state, E.Network.mode);
      E.MythologyEffects?.init(state);
      E.MythologySession?.start(state);
      previousTimestamp = performance.now();
      E.Audio?.play("game");
      if (state.tutorial?.holdPreparation) addLog("Phase de préparation : organisez vos villages, aucun combat pour l’instant.");
      else if (state.preparationRemaining > 0) addLog(`Vous avez ${state.preparationRemaining} secondes pour préparer vos villages et attribuer les tâches.`);
      else addLog("La partie commence. Tous les villages sont debout.");
      beginMatchLoading();
      E.UI.render(state);
    },

    // Abandon : l’adversaire l’emporte immédiatement (commande d’autorité, relayée en réseau).
    concede(playerId) {
      if (state.phase !== "running" || !state.players[playerId]) return false;
      state.phase = "ended";
      state.paused = false;
      state.result = playerId === "red" ? "blue" : "red";
      state.concededBy = playerId;
      addLog(`${state.players[playerId].name} abandonne la partie.`);
      E.UI.render(state);
    },

    togglePause() {
      if (state.phase !== "running") return;
      state.paused = !state.paused;
      previousTimestamp = performance.now();
      E.UI.render(state);
    },

    selectVillage(playerId, lane) {
      if (E.Network.mode !== "local" && playerId !== (E.Network.playerId || "red")) return false;
      if (!state.players[playerId]?.villages[lane]) return false;
      state.selectedVillage = { playerId, lane };
      const village = state.players[playerId] && state.players[playerId].villages[lane];
      state.selectedResidentId = village && village.residents[0] ? village.residents[0].id : null;
      state.pendingPlacement = null;
      E.UI.render(state);
    },

    selectResident(residentId) {
      const { playerId, lane } = state.selectedVillage;
      if (!E.Economy.getResident(state, playerId, lane, residentId)) return;
      state.selectedResidentId = residentId;
      E.UI.render(state);
    },

    placeCrop(type, slotIndex) {
      const { playerId, lane } = state.selectedVillage;
      const previous = state.players[playerId]?.villages[lane]?.slots[slotIndex]?.content;
      const changed = E.Crops.place(state, playerId, lane, slotIndex, type);
      if (changed) {
        const crop = E.Crops.get(type);
        const replaced = previous?.category === "crop" ? ` à la place de ${E.Crops.get(previous.type).label.toLowerCase()}` : "";
        addLog(`${state.players[playerId].name} plante ${crop.label.toLowerCase()}${replaced} en ligne ${lane + 1}.`);
      }
      E.UI.render(state);
      return changed;
    },

    placeLivestock(type, slotIndex) {
      const { playerId, lane } = state.selectedVillage;
      const changed = E.Livestock.place(state, playerId, lane, slotIndex, type);
      if (changed) {
        const animal = E.Livestock.get(type);
        addLog(`${state.players[playerId].name} implante ${animal.label.toLowerCase()} en ligne ${lane + 1}.`);
      }
      E.UI.render(state);
      return changed;
    },

    upgradeCrop(slotIndex) {
      const { playerId, lane } = state.selectedVillage;
      const quote = E.Crops.upgradeQuote(state, playerId, lane, slotIndex);
      const changed = E.Crops.upgrade(state, playerId, lane, slotIndex);
      if (changed) addLog(`Culture améliorée au niveau ${quote.nextLevel} au village ${lane + 1} : −${quote.gold} or.`);
      E.UI.render(state);
      return changed;
    },

    removeSlot(slotIndex) {
      const { playerId, lane } = state.selectedVillage;
      const content = state.players[playerId]?.villages[lane]?.slots[slotIndex]?.content;
      const rules = content?.category === "crop" ? E.Crops : content?.category === "livestock" ? E.Livestock : null;
      const result = rules?.remove(state, playerId, lane, slotIndex);
      if (result) addLog(`Slot ${slotIndex + 1} libéré pendant la préparation${result.refund ? ` : +${result.refund} or remboursés` : ""}.`);
      E.UI.render(state);
      return Boolean(result);
    },

    changeJob(job, direction) {
      const { playerId, lane } = state.selectedVillage;
      const changed = direction === "add"
        ? E.Economy.assignJob(state, playerId, lane, job)
        : E.Economy.unassignJob(state, playerId, lane, job);
      if (changed) {
        const definition = E.Config.jobs[job];
        const verb = direction === "add" ? "devient" : "n’est plus";
        addLog(`Un habitant du village ${lane + 1} ${verb} ${definition.role.toLowerCase()}.`);
      }
      E.UI.render(state);
    },

    assignResidentMission(residentId, mission, choice) {
      const { playerId, lane } = state.selectedVillage;
      const resident = E.Economy.getResident(state, playerId, lane, residentId);
      if (!resident) return;

      const changed = E.Economy.assignResidentMission(state, playerId, lane, residentId, mission, choice);

      if (changed) {
        pendingBulkTasks = pendingBulkTasks.filter(task => task.playerId !== playerId || task.lane !== lane || task.residentId !== residentId);
        const label = mission === "disponible" ? "redevenir disponible" : mission === "attaque" ? "attaquer" : mission === "defense" ? "défendre" : mission === "defenseur" ? "garder le village" : E.Config.jobs[mission].label.toLowerCase();
        addLog(`${resident.name} du village ${lane + 1} reçoit la mission : ${label}.`);
      }
      E.UI.render(state);
    },

    // Glisser-déposer vers une autre colonne avec la compétence Tacticien : l’habitant rejoint le village de cette
    // colonne, puis reçoit la mission du lâcher (un seul ordre, appliqué par l’autorité).
    transferResident(residentId, toLane, mission, choice) {
      const { playerId, lane } = state.selectedVillage;
      const resident = E.Economy.getResident(state, playerId, lane, residentId);
      if (!resident || !Number.isInteger(toLane) || !E.Economy.transferResident(state, playerId, lane, residentId, toLane)) { E.UI.render(state); return; }
      addLog(`${resident.name} quitte le village ${lane + 1} pour le village ${toLane + 1} (Tacticien).`);
      if (mission && mission !== "disponible" && E.Economy.assignResidentMission(state, playerId, toLane, residentId, mission, choice)) {
        const label = mission === "attaque" ? "attaquer" : mission === "defense" ? "défendre" : E.Config.jobs[mission]?.label.toLowerCase() || mission;
        addLog(`${resident.name} du village ${toLane + 1} reçoit la mission : ${label}.`);
      }
      E.UI.render(state);
    },

    // Glisser-déposer sur un Serponchju : Chasse dans sa propre région, Attaque en Archer dans la région adverse,
    // ce Serponchju en premier. Une autre colonne passe par le Tacticien, comme les autres lâchers.
    huntSerponchju(residentId, serponchjuId) {
      const { playerId, lane } = state.selectedVillage;
      const resident = E.Economy.getResident(state, playerId, lane, residentId);
      const order = resident && E.Serponchju?.dropOrder(state, playerId, serponchjuId);
      if (!order) { E.UI.render(state); return; }
      if (order.lane !== lane) {
        if (!E.Economy.transferResident(state, playerId, lane, residentId, order.lane)) { E.UI.render(state); return; }
        addLog(`${resident.name} quitte le village ${lane + 1} pour le village ${order.lane + 1} (Tacticien).`);
      }
      if (E.Serponchju.command(state, playerId, order.lane, residentId, order)) {
        pendingBulkTasks = pendingBulkTasks.filter(task => task.playerId !== playerId || task.residentId !== residentId);
        const name = order.variant === "destiny" ? "Serponchju étoilé" : "Serponchju";
        addLog(order.own ? `${resident.name} du village ${order.lane + 1} chasse le ${name}.`
          : `${resident.name} du village ${order.lane + 1} attaque en Archer : le ${name}, puis le village adverse.`);
      }
      E.UI.render(state);
    },

    releaseResident(residentId) {
      const { playerId, lane } = state.selectedVillage;
      const resident = E.Economy.getResident(state, playerId, lane, residentId);
      if (resident && E.Economy.assignResidentMission(state, playerId, lane, residentId, "disponible")) {
        pendingBulkTasks = pendingBulkTasks.filter(task => task.playerId !== playerId || task.lane !== lane || task.residentId !== residentId);
        addLog(`${resident.name} du village ${lane + 1} ${resident.pendingMission ? "revient au village pour redevenir disponible" : "redevient disponible"}.`);
      }
      E.UI.render(state);
    },

    releaseAllResidents() {
      const { playerId, lane } = state.selectedVillage;
      const village = state.players[playerId]?.villages[lane];
      if (!village || state.phase !== "running" || state.paused) return;
      const residentIds = village.residents.filter((resident) => Object.hasOwn(E.Config.jobs, resident.mission)
        && !pendingBulkTasks.some((task) => task.playerId === playerId && task.lane === lane && task.residentId === resident.id)).map((resident) => resident.id);
      queueBulkTasks(playerId, lane, residentIds, "release");
      if (residentIds.length) addLog(`${residentIds.length} habitant${residentIds.length > 1 ? "s" : ""} du village ${lane + 1} redeviennent disponibles progressivement.`);
      E.UI.render(state);
    },

    build(type) {
      const { playerId, lane } = state.selectedVillage;
      state.pendingPlacement = null;
      if (E.Buildings.buildT1(state, playerId, lane, type)) {
        addLog(`${state.players[playerId].name} construit ${buildingName(type)} en ligne ${lane + 1}.`);
      }
      E.UI.render(state);
    },

    setCombatProfession(residentId, profession) {
      const { playerId, lane } = state.selectedVillage;
      if (E.Economy.setCombatProfession(state, playerId, lane, residentId, profession)) E.UI.render(state);
    },

    setProfession(residentId, profession) {
      const { playerId, lane } = state.selectedVillage;
      if (E.Economy.setProfession(state, playerId, lane, residentId, profession)) {
        addLog(`${E.Economy.getResident(state, playerId, lane, residentId).name} : ${E.Config.professions[profession].label}.`);
      }
      E.UI.render(state);
    },

    sell(resource, quantity) {
      const { playerId, lane } = state.selectedVillage;
      const sale = E.Economy.sell(state, playerId, lane, resource, quantity);
      if (sale) addLog(`Vente du village ${lane + 1} : +${sale.gold.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} or.`);
      E.UI.render(state);
      return sale;
    },

    assignProfessionToAll(profession) {
      const { playerId, lane } = state.selectedVillage;
      const changed = E.Economy.assignProfessionToAll(state, playerId, lane, profession);
      if (changed > 0) addLog(profession === "habitant"
        ? `${changed} habitant${changed > 1 ? "s" : ""} du village ${lane + 1} perdent leur métier.`
        : `${changed} habitant${changed > 1 ? "s" : ""} du village ${lane + 1} reçoivent le métier ${E.Config.professions[profession].label.toLowerCase()}.`);
      E.UI.render(state);
    },

    setNextResidentMission(mission, choice) {
      const { playerId, lane } = state.selectedVillage;
      if (E.Economy.setNextResidentMission(state, playerId, lane, mission, choice)) E.UI.render(state);
    },

    setNextResidentProfession(profession) {
      const { playerId, lane } = state.selectedVillage;
      if (E.Economy.setNextResidentProfession(state, playerId, lane, profession)) E.UI.render(state);
    },

    assignAllResidents(mission, choice) {
      const { playerId, lane } = state.selectedVillage;
      if (state.phase !== "running" || state.paused || (!E.Config.jobs[mission] && !E.Economy.isCombatMission(mission))) return;
      if (E.Config.jobs[mission] && !E.Economy.canAssignJob(state, playerId, lane, mission)) return;
      const availableCount = E.Economy.getAvailableResidents(state, playerId, lane);
      const residentIds = E.Economy.availableResidentList(state, playerId, lane).slice(0, availableCount)
        .map((resident) => resident.id)
        .filter((id) => !pendingBulkTasks.some((task) => task.playerId === playerId && task.lane === lane && task.residentId === id));
      if (choice != null && !E.Config.combatProfessions.includes(choice)) return;
      queueBulkTasks(playerId, lane, residentIds, mission, choice);
      if (residentIds.length) {
        const label = mission === "attaque" ? "attaquer" : mission === "defense" ? "défendre" : mission === "defenseur" ? "garder le village" : E.Config.jobs[mission]?.label.toLowerCase();
        addLog(`${residentIds.length} habitant${residentIds.length > 1 ? "s" : ""} du village ${lane + 1} reçoivent progressivement la mission : ${label}.`);
      }
      E.UI.render(state);
    },

    slaughter(slotIndex, amount) {
      const { playerId, lane } = state.selectedVillage;
      const result = E.Livestock.slaughter(state, playerId, lane, slotIndex, amount);
      if (result) addLog(`${result.quantity} animal${result.quantity > 1 ? "aux" : ""} abattu${result.quantity > 1 ? "s" : ""} au village ${lane + 1} : +${result.meat} viande.`);
      E.UI.render(state);
    },

    buyResident(resource) {
      const { playerId, lane } = state.selectedVillage;
      const resident = E.Economy.buyResident(state, playerId, lane, resource);
      if (resident) addLog(`${resident.name} rejoint le village ${lane + 1} pour 50 or et 50 unités de ressource.`);
      E.UI.render(state);
    },

    buyShopItem(type) {
      const { playerId, lane } = state.selectedVillage;
      const purchase = E.Transport.buy(state, playerId, lane, type);
      if (purchase) addLog(`${state.players[playerId].name} achète ${purchase.label.toLowerCase()} pour le village ${lane + 1}.`);
      E.UI.render(state);
      return purchase;
    },

    buyAnimal(type) {
      const { playerId, lane } = state.selectedVillage;
      const purchase = E.Livestock.buy(state, playerId, lane, type);
      if (purchase) addLog(`${E.Config.livestock[type].shortLabel} : un animal rejoint l’enclos ${purchase.slotIndex + 1} du village ${lane + 1}.`);
      E.UI.render(state);
      return purchase;
    },

    buyEquipment(...args) {
      const { playerId, lane } = state.selectedVillage;
      const purchase = E.Equipment.buy(state, playerId, lane, ...args);
      if (purchase) addLog(`Village ${lane + 1} : ${purchase.label} pour tous les habitants actuels et futurs, hors légendes.`);
      E.UI.render(state);
      return purchase;
    },

    buySpecialAnimal(type, residentId) {
      const { playerId, lane } = state.selectedVillage;
      const purchase = E.Animals.buy(state, playerId, lane, type, residentId);
      if (purchase) {
        const status = purchase.residentName ? ` · rejoint ${purchase.residentName}` : " · en attente à la base";
        addLog(`${purchase.label} acheté au village ${lane + 1}${type === "ane" ? status : ""}.`);
      }
      E.UI.render(state);
      return purchase;
    },

    orderAnimal(animalId, mission, slotIndex) {
      const { playerId, lane } = state.selectedVillage;
      if (E.Animals.deploy(state, playerId, lane, animalId, mission, slotIndex)) addLog(`Animal du village ${lane + 1} : ${mission === "garde" ? `garde de l’enclos ${slotIndex + 1}` : mission}.`);
      E.UI.render(state);
    },

    slaughterSpecialAnimal(animalId) {
      const { playerId, lane } = state.selectedVillage;
      if (E.Animals.slaughter(state, playerId, lane, animalId)) addLog(`Sanglier abattu au village ${lane + 1} : +${E.Config.specialAnimals.sanglier.meatAtDeath} viande.`);
      E.UI.render(state);
    },

    upgrade(index, resource) {
      const { playerId, lane } = state.selectedVillage;
      if (E.Buildings.upgrade(state, playerId, lane, index, resource)) addLog(`Amélioration du ${index === "village" ? "feu de camp" : "bâtiment"} en ligne ${lane + 1}.`);
      E.UI.render(state);
    },

    deploy(role) {
      if (state.phase !== "running" || state.paused) return;
      const { playerId, lane } = state.selectedVillage;
      state.pendingPlacement = null;
      const village = state.players[playerId].villages[lane];
      const stats = E.Config.units[role];
      if (!village || village.destroyed || E.Economy.getAvailableResidents(state, playerId, lane) < 1 || !stats) return;
      if (stats.requires && !E.Buildings.has(village, stats.requires)) return;

      const resident = E.Economy.availableResidentList(state, playerId, lane)[0];
      if (!resident || !E.Economy.deployResident(state, playerId, lane, resident.id, "attaque")) return;
      addLog(`${resident.name} devient ${stats.label.toLowerCase()} et part attaquer en ligne ${lane + 1}.`);
      E.UI.render(state);
    },

    chooseRedirect(key, lane) {
      if (E.Combat.chooseRedirect(state, key, lane)) addLog(`Les troupes prennent la route de la ligne ${lane + 1}.`);
      E.UI.render(state);
    },

    restart() {
      E.LoadingScreen?.cancel();
      E.ShopTransactions?.resetPending();
      E.Audio?.play("menu");
      pendingBulkTasks = [];
      state = E.Board.createState(state.format);
      E.MythologySession?.reset();
      if (E.Network.mode === "solo") E.AI.prepareSetup(state);
      previousTimestamp = performance.now();
      E.UI.render(state);
    }
  };

  // Écran de chargement avant la partie (js/loading-screen.js, 2 décembre 2026) : la partie est lancée mais reste
  // figée tant qu’il est affiché. En ligne, l’hôte attend aussi que Bleu ait fini (state.matchLoading, relayé à l’invité).
  function beginMatchLoading() {
    const host = E.Network.mode === "host";
    state.matchLoading = host ? { id: `${Date.now()}`, red: false, blue: false } : null;
    const shown = E.LoadingScreen?.beginMatch({ getState: () => state, mode: E.Network.mode,
      peerReady: host ? () => Boolean(state.matchLoading?.blue) : null,
      onLoaded: () => { if (state.matchLoading) { state.matchLoading.red = true; E.Network.sendState(state); } },
      onEnd: () => { if (state.matchLoading) { state.matchLoading.done = true; E.Network.sendState(state); } } });
    // Casque ou essais : l’hôte n’a pas d’écran, la partie avance déjà ; l’invité n’attend que son propre chargement.
    if (!shown && state.matchLoading) Object.assign(state.matchLoading, { red: true, done: true });
  }
  function beginGuestLoading() {
    const loading = state.matchLoading;
    if (state.phase !== "running" || !loading?.id || loading.id === guestLoadingId) return;
    guestLoadingId = loading.id;
    const ready = () => E.Network.sendCommand("matchReady", ["blue"], viewState());
    // L’invité lève son écran en même temps que l’hôte : quand les deux ont fini, ou quand l’hôte a levé le sien.
    const peerReady = () => { const current = state.matchLoading;
      return !current || current.id !== guestLoadingId || Boolean(current.done || (current.red && current.blue)); };
    const shown = E.LoadingScreen?.beginMatch({ getState: () => state, mode: "guest", peerReady, onLoaded: ready });
    if (!shown) ready();
  }

  function buildingName(type) {
    return { bergerie: "une Bergerie", artisanat: "un Artisanat", boucherie: "une Boucherie" }[type] || "un bâtiment";
  }

  // Les attributions groupées avancent aussi pendant la préparation, contrairement au temps de combat
  // (preparationElapsed : temps réellement passé en préparation, y compris la préparation tenue du tutoriel).
  const commandTime = () => state.elapsed + (state.preparationElapsed || 0);
  function queueBulkTasks(playerId, lane, residentIds, mission, choice) {
    residentIds.forEach((residentId, index) => pendingBulkTasks.push({ playerId, lane, residentId, mission, choice, due: commandTime() + index * E.Config.bulkTaskInterval }));
    processBulkTasks();
  }

  function processBulkTasks() {
    if (state.phase !== "running" || state.paused) return;
    const now = commandTime();
    const due = pendingBulkTasks.filter((task) => task.due <= now);
    pendingBulkTasks = pendingBulkTasks.filter((task) => task.due > now);
    let changed = false;
    due.forEach((task) => {
      changed = (task.mission === "release"
        ? E.Economy.unassignResidentJob(state, task.playerId, task.lane, task.residentId)
        : E.Config.jobs[task.mission]
          ? E.Economy.assignResidentJob(state, task.playerId, task.lane, task.residentId, task.mission)
          : E.Economy.deployResident(state, task.playerId, task.lane, task.residentId, task.mission, task.choice)) || changed;
    });
    if (changed) E.UI.render(state);
  }

  function update(delta) {
    if (!Number.isFinite(delta) || delta <= 0) return;
    if (state.preparationRemaining > 0) {
      const held = Boolean(state.tutorial?.holdPreparation);
      const preparationDelta = held ? delta : Math.min(delta, state.preparationRemaining);
      if (!held) state.preparationRemaining = Math.max(0, state.preparationRemaining - preparationDelta);
      state.preparationElapsed = (state.preparationElapsed || 0) + preparationDelta;
      E.MythologyEffects?.updateBurns(state);
      processBulkTasks();
      if (E.Config.preparation.productionDuringPreparation) E.Economy.updateProduction(state, preparationDelta);
      // L’IA organise également ses villages ; toutes les unités restent immobiles.
      if (E.Network.mode === "solo" && E.AI.update(state, preparationDelta)) E.UI.render(state);
      // Préparation tenue : seul le narrateur la termine (attaque ennemie), à la frame suivante au plus tôt.
      if (held) { E.Tutorial?.update(state, preparationDelta); return; }
      delta -= preparationDelta;
      if (state.preparationRemaining === 0) {
        addLog("La préparation est terminée. Le combat commence !");
        E.UI.render(state);
      }
      if (delta <= 0) return;
    }
    state.elapsed += delta;
    E.MythologySession?.update(state);
    E.MythologyEffects?.update(state, delta);
    processBulkTasks();
    E.Serponchju?.update(state, delta);
    E.Economy.update(state, delta);
    E.Combat.update(state, delta);
    E.Tutorial?.update(state, delta);
    if ((E.Network.mode === "solo" || (E.Network.mode === "tutorial" && E.Tutorial?.freePlay)) && E.AI.update(state, delta)) E.UI.render(state);

    if (state.phase !== "running") return;
    if (state.tutorial?.noTimer) return;
    if (state.elapsed >= E.Config.overtime.start) {
      state.overtimeAccumulator += delta;
      while (state.overtimeAccumulator >= E.Config.overtime.interval && state.phase === "running") {
        state.overtimeAccumulator -= E.Config.overtime.interval;
        E.Combat.applyOvertime(state);
      }
    }
    E.CompetenceMatch?.repairVillages(state, delta);
  }

  function viewState() {
    return {
      selectedVillage: state.selectedVillage,
      selectedResidentId: state.selectedResidentId,
      pendingPlacement: state.pendingPlacement
    };
  }

  function restoreView(view) {
    if (!view?.selectedVillage) return;
    if (!state.players[view.selectedVillage.playerId]?.villages[view.selectedVillage.lane]) {
      const player = state.players[view.selectedVillage.playerId];
      if (player) { state.selectedVillage = { playerId: player.id, lane: 0 }; state.selectedResidentId = player.villages[0].residents[0]?.id || null; state.pendingPlacement = null; }
      return;
    }
    state.selectedVillage = view.selectedVillage;
    state.selectedResidentId = view.selectedResidentId;
    state.pendingPlacement = view.pendingPlacement;
  }

  function onlineAllowed(method, args, playerId, view) {
    if (!guestCommands.has(method)) return false;
    if (["toggleBiome", "confirmBiomes"].includes(method)) return args[0] === playerId;
    if (method === "chooseRedirect") return String(args[0] || "").startsWith(`${playerId}-`);
    if (method === "concede") return args[0] === playerId;
    const selection=view?.selectedVillage;
    return selection?.playerId === playerId && Number.isInteger(selection.lane) && Boolean(state.players[playerId]?.villages[selection.lane]);
  }

  function applyRemoteCommand(message) {
    if (!message || !Array.isArray(message.args)) return;
    if (message.method === "matchReady") { // Bleu a fini de charger la partie
      if (E.Network.mode === "host" && message.playerId === "blue" && state.matchLoading && !state.matchLoading.blue) {
        state.matchLoading.blue = true; E.Network.sendState(state);
      }
      return;
    }
    if (E.Network.mode !== "host" || !onlineAllowed(message.method, message.args || [], message.playerId, message.view)) return;
    const hostView = viewState();
    restoreView(message.view);
    executeCommand(controller,message.method,message.args||[],message.commandId,false);
    restoreView(hostView);
    E.UI.render(state);
    E.Network.sendState(state);
  }

  function executeCommand(target,method,args,id,feedback=true) {
    const run=()=>target[method](...args);
    return E.ShopTransactions?E.ShopTransactions.execute(state,method,args,run,id,feedback):run();
  }
  const onlineController = new Proxy(controller, {
    get(target, method) {
      if (typeof target[method] !== "function") return target[method];
      return (...args) => {
        if (E.Network.mode === "local" || E.Network.mode === "pending") return executeCommand(target,method,args);
        if (E.Network.mode === "tutorial") {
          // Refus explicite (false) : le casque distingue une commande refusée par le tutoriel d’une commande acceptée.
          if (!E.Tutorial?.allow(method, args, state)) return false;
          if (E.Tutorial?.freePlay) {
            if (method === "chooseRedirect" && !String(args[0] || "").startsWith("red-")) return false;
            if (!localViewMethods.has(method) && method !== "chooseRedirect" && state.selectedVillage?.playerId !== "red") return false;
          }
          const result = executeCommand(target,method,args);
          // Le narrateur reprend une fois l’écran de chargement de la partie levé.
          if (method === "start") E.LoadingScreen?.afterMatch(() => E.Tutorial?.afterAction(method, args, state));
          else E.Tutorial?.afterAction(method, args, state);
          return result;
        }
        if (E.Network.mode === "solo") {
          if (["toggleBiome", "confirmBiomes"].includes(method) && args[0] !== "red") return;
          if (method === "chooseRedirect" && !String(args[0] || "").startsWith("red-")) return;
          if (method === "concede" && args[0] !== "red") return;
          if (!localViewMethods.has(method) && !["toggleBiome", "confirmBiomes", "start", "togglePause", "restart", "chooseRedirect", "concede"].includes(method) && state.selectedVillage?.playerId !== "red") return;
          return executeCommand(target,method,args);
        }
        if (localViewMethods.has(method)) return executeCommand(target,method,args);
        if (["toggleBiome", "confirmBiomes"].includes(method)) {
          if (args[0] !== E.Network.playerId) return;
        } else if (["start", "togglePause", "restart"].includes(method)) {
          if (E.Network.mode !== "host") return;
        } else if (method === "concede") {
          if (args[0] !== E.Network.playerId) return;
        } else if (state.selectedVillage?.playerId !== E.Network.playerId && method !== "chooseRedirect") {
          return;
        }
        if (E.Network.mode === "guest") {
          const commandArgs = method === "confirmBiomes" && E.CompetenceMatch
            ? [args[0], args[1], Object.entries(E.CompetenceMatch.playerLoadout()), E.LegendLevels?.collectionEntries() || []] : args;
          return E.Network.sendCommand(method, commandArgs, viewState());
        }
        const result = executeCommand(target,method,args);
        E.Network.sendState(state);
        return result;
      };
    }
  });

  function claimSerponchjuStars() {
    if (!state.serponchjuRewards?.length || !E.Serponchju) return;
    const mode = E.Network.mode;
    const owners = mode === "local" ? ["red", "blue"] : mode === "solo" || mode === "host" ? ["red"] : mode === "guest" ? ["blue"] : [];
    if (E.Serponchju.claimStars(state, owners)) E.StarOpeningUI?.refreshMenuBadge();
  }

  function frame(timestamp) {
    const rawDelta = (timestamp - previousTimestamp) / 1000;
    previousTimestamp = timestamp;
    if (state.phase === "running" && !state.paused && !E.LoadingScreen?.holding) {
      // Tutoriel : ralenti puis arrêt pendant la malédiction d’A Strega, tant qu’A Signadora n’est pas utilisée.
      const scale = E.Network.mode === "tutorial" ? E.Tutorial?.timeScale ?? 1 : 1;
      if (E.Network.mode !== "guest") update(Math.min(rawDelta, E.Config.simulation.maxDelta) * scale);
    }
    claimSerponchjuStars();
    if (!E.XR?.active || timestamp - previousDesktopRender >= E.Config.xr.desktopUpdateMs) {
      E.UI.renderFrame(state);
      previousDesktopRender = timestamp;
    }
    E.Tutorial?.render(state);
    E.Board3D?.update(state);
    E.MythologySession?.render(state);
    if (E.Network.mode === "host") {
      networkAccumulator += rawDelta;
      if (networkAccumulator >= 0.1) {
        networkAccumulator = 0;
        E.Network.sendState(state);
      }
    }
  }

  // Une seule horloge : setAnimationLoop en 3D/XR, RAF seulement si Three.js est indisponible.
  function fallbackFrame(timestamp) {
    if (E.Board3D?.ready) return;
    frame(timestamp);
    requestAnimationFrame(fallbackFrame);
  }

  E.Network.init({
    onReady(session) {
      E.LoadingScreen?.cancel(); guestLoadingId = null;
      E.ShopTransactions?.resetPending();
      pendingBulkTasks = [];
      state = E.Board.createState(session.mode === "tutorial" ? E.Tutorial?.format || E.Config.defaultFormat : session.format || E.Config.defaultFormat);
      E.MythologySession?.reset();
      previousTimestamp = performance.now();
      if (session.mode === "solo") E.AI.prepareSetup(state);
      if (session.mode === "tutorial") E.Tutorial.start(state);
      if (session.mode === "guest") {
        state.selectedVillage = { playerId: "blue", lane: 0 };
        state.selectedResidentId = state.players.blue.villages[0].residents[0]?.id || null;
      }
      E.UI.render(state);
      E.Board3D?.update(state);
      if (session.mode === "host") E.Network.sendState(state);
    },
    onState(snapshot) {
      if (E.Network.mode !== "guest" || !snapshot) return;
      const guestView = viewState();
      state = snapshot;
      restoreView(guestView);
      beginGuestLoading();
      claimSerponchjuStars();
      E.Audio?.play(state.phase === "setup" ? "menu" : "game");
      E.Board3D?.update(state);
      previousTimestamp = performance.now();
      E.UI.render(state);
      E.MythologySession?.render(state);
      E.ShopTransactions?.observe(state);
    },
    onCommand: applyRemoteCommand,
    onMythology(packet) { E.MythologySession?.receive(packet); },
    onMythologyExecute(execution) {
      if (E.Network.mode !== 'host') return;
      const result = E.MythologyEffects.activate(state, execution);
      E.Network.finishReinforcement(execution.activationId, result);
      E.UI.render(state); E.Network.sendState(state);
    },
    onStateRequest() { E.Network.sendState(state); }
  });
  E.UI.init(onlineController);
  E.Tutorial?.init({ controller: onlineController });
  E.GameView?.init({ getState: () => state, controller: onlineController });
  E.Board3D?.init({ container: document.querySelector("#battlefield-3d"), onFrame: frame });
  E.XR?.init();
  E.UI.render(state);
  requestAnimationFrame(fallbackFrame);
}());
