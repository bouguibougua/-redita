(function () {
  "use strict";

  const E = window.Eredita;
  const skill = (village, key) => E.CompetenceMatch?.bonus(village, key) || 0;
  const residentSpeed = village => 1 + skill(village, "residentSpeed");
  const cropResources = { chataignier: "chataigne", ble: "ble", vignoble: "raisin" };
  const economicMissions = ["agriculture", "elevage", "peche", "chasse"];
  // DEF-05 : « defenseur » garde le territoire du village ; il se comporte comme les missions de combat.
  const combatMissions = ["attaque", "defense", "defenseur"];
  const isCombatMission = mission => combatMissions.includes(mission);
  const defenderAllowed = (village, residentId) => E.CompetenceMatch?.canAddDefender(village, residentId) || false;

  function combatProfession(resident) {
    return E.Config.combatProfessions.includes(resident?.combatProfession) ? resident.combatProfession :
      E.Config.combatProfessions.includes(resident?.profession) ? resident.profession : E.Config.combatProfessions[0];
  }

  function professionForMission(resident, mission, choice) {
    if (resident?.isLegend) return resident.profession || 'habitant';
    if (mission === 'disponible') return 'habitant';
    if (E.Config.jobs[mission]) return E.Config.jobs[mission].profession;
    return E.Config.combatProfessions.includes(choice) ? choice : combatProfession(resident);
  }

  function setCombatProfession(state, playerId, lane, residentId, profession) {
    const village = state.players[playerId]?.villages[lane], resident = getResident(state, playerId, lane, residentId);
    if (state.phase !== 'running' || state.paused || !village || village.destroyed || !resident || resident.isLegend ||
      !E.Config.combatProfessions.includes(profession)) return false;
    resident.combatProfession = profession;
    return true;
  }

  function residentStats(state, village, person) {
    if (person.unitId) {
      const unit = state.units.find(u=>u.id===person.unitId && u.hp>0);
      if (unit) return unit;
    }
    const profession = person.profession || 'habitant';
    const role = E.Config.professions[profession]?.missions.includes(person.mission) && E.Config.units[profession] ? profession : 'habitant';
    const base = E.Config.units[role], gear = E.Equipment.bonuses(person.isLegend ? null : person);
    const multiplier = person.mythologyStatMultiplier || 1;
    const artisan = !person.isLegend && !village.destroyed && E.Buildings.has(village,'artisanat')
      ? E.CompetenceMatch?.artisanBonus(village) ?? E.Config.building.artisanatBonus : {hp:0,damage:0};
    const maxHp = Math.max(1,(person.isLegend ? person.maxHp || person.hp || base.hp : (base.hp+gear.hp+artisan.hp)*multiplier + skill(village, "residentHp"))+(person.mythologyHpBonus||0));
    return {...person, maxHp, hp:person.isLegend && Number.isFinite(person.hp) ? person.hp : maxHp*(Number.isFinite(person.combatHealthRatio)?person.combatHealthRatio:1),
      damage:(person.isLegend ? person.mythologyDamage || base.damage : (base.damage+gear.damage+artisan.damage)*multiplier + skill(village, "troopDamage"))+(person.mythologyDamageBonus||0)};
  }

  function isBoosted(resident, mission) {
    return Boolean(resident && E.Config.professions[resident.profession || "habitant"]?.missions.includes(mission));
  }

  function workBonus(village, resident, mission) {
    if (!isBoosted(resident, mission)) return 0;
    const profession = E.Config.professions[resident.profession];
    return (profession.biome === village.biome ? profession.biomeBonus : profession.workBonus) || 0;
  }

  function canSetProfession(state, playerId, lane, residentId, profession) {
    const village = state.players[playerId]?.villages[lane];
    const resident = getResident(state, playerId, lane, residentId);
    const definition = E.Config.professions[profession];
    return Boolean(state.phase === "running" && !state.paused && village && !village.destroyed &&
      resident && !resident.isLegend && !resident.unitId && definition && (!definition.requires || E.Buildings.has(village, definition.requires)));
  }

  function setProfession(state, playerId, lane, residentId, profession) {
    if (!canSetProfession(state, playerId, lane, residentId, profession)) return false;
    const resident = getResident(state, playerId, lane, residentId);
    resident.profession = profession;
    if (E.Config.combatProfessions.includes(profession)) resident.combatProfession = profession;
    E.Animals?.assignWaitingDonkeys(state.players[playerId].villages[lane]);
    return true;
  }

  // TEMP_BALANCE_VALUE — les multiplicateurs de l'âne suivent les bonus existants (GDD §44).
  function donkeyMultiplier(resident, bonus, village) {
    return 1 + (resident.donkey ? E.Config.specialAnimals.ane[bonus] * (skill(village, "donkeyMultiplier") || 1) : 0);
  }

  function assignProfessionToAll(state, playerId, lane, profession) {
    const village = state.players[playerId]?.villages[lane];
    if (!village || !E.Config.professions[profession]) return 0;
    return village.residents.reduce((changed, resident) => {
      const currentProfession = resident.profession || "habitant";
      const engagedInCombat = resident.unitId || isCombatMission(resident.mission);
      if (engagedInCombat || currentProfession === profession) return changed;
      // Une attribution groupée ne remplace jamais un métier existant.
      // « Sans métier » est l'action explicite qui retire les métiers.
      if (profession !== "habitant" && currentProfession !== "habitant") return changed;
      return changed + Number(setProfession(state, playerId, lane, resident.id, profession));
    }, 0);
  }

  function setNextResidentMission(state, playerId, lane, mission, choice) {
    const village = state.players[playerId]?.villages[lane];
    if (state.phase !== "running" || state.paused || !village || village.destroyed ||
      (mission !== "disponible" && !E.Config.jobs[mission] && !isCombatMission(mission)) ||
      (mission === "defenseur" && !E.CompetenceMatch?.defenderLimit(village))) return false;
    if (choice != null && !E.Config.combatProfessions.includes(choice)) return false;
    village.nextResidentMission = mission;
    village.nextResidentProfession = professionForMission(null, mission, choice);
    return true;
  }

  function setNextResidentProfession(state, playerId, lane, profession) {
    const village = state.players[playerId]?.villages[lane];
    if (state.phase !== "running" || state.paused || !village || village.destroyed || !E.Config.professions[profession]) return false;
    village.nextResidentProfession = profession;
    return true;
  }

  function saleQuote(village, resource, quantity) {
    if (!village || !E.Config.resources.includes(resource)) return null;
    if (quantity !== undefined && !E.Config.shopSaleQuantities.includes(quantity)) return null;
    const stock = Math.max(0, village.resources[resource] || 0);
    // Les lots explicites sont indivisibles ; les anciens boutons gardent leur vente du reliquat.
    const amount = quantity === undefined ? Math.min(E.Config.saleBatchSize, stock) : stock >= quantity ? quantity : 0;
    const levels = village.buildings.filter((building) => E.Config.saleBuildingResources[building.type]?.includes(resource)).map((building) => building.level);
    const bonus = Math.max(0, ...levels) * E.Config.saleBonusPerLevel;
    return { amount, gold: amount * E.Config.resourceSaleValues[resource] * (1 + bonus) * (1 + skill(village, "saleBonus")) };
  }

  function sell(state, playerId, lane, resource, quantity) {
    const player = state.players[playerId];
    const village = player?.villages[lane];
    if (state.phase !== "running" || state.paused || !village || village.destroyed) return false;
    const quote = saleQuote(village, resource, quantity);
    if (!quote || quote.amount <= 0) return false;
    village.resources[resource] = Math.max(0, village.resources[resource] - quote.amount);
    player.gold += quote.gold;
    return quote;
  }

  function deployResident(state, playerId, lane, residentId, mission, choice) {
    const village = state.players[playerId]?.villages[lane];
    const resident = getResident(state, playerId, lane, residentId);
    if (state.phase !== "running" || state.paused || !village || village.destroyed || !resident ||
      resident.mission !== "disponible" || resident.unitId || !isCombatMission(mission)) return false;
    if (mission === "defenseur" && !defenderAllowed(village, residentId)) return false;
    if (E.MythologyEffects?.isBurned(state, village)) return false;
    if (choice != null && !E.Config.combatProfessions.includes(choice)) return false;
    if (choice != null && !resident.isLegend) resident.combatProfession = choice;
    if (!resident.isLegend) resident.profession = professionForMission(resident, mission, choice);
    // Un défenseur combat comme en mission Défendre (même métier de combat, mêmes statistiques).
    const role = isBoosted(resident, mission === "defenseur" ? "defense" : mission) && E.Config.units[resident.profession] ? resident.profession : "habitant";
    const unit = E.Units.create(playerId, lane, role, {
      residentId,
      stance: mission === "attaque" ? "attack" : "defense",
      profession: resident.profession || "habitant",
      tool: resident.tool,
      armor: resident.armor,
      donkey: resident.donkey
    });
    if (!unit) return false;
    E.MythologyEffects?.decorateUnit(state, resident, unit);
    applyResidentSkills(village, resident, unit);
    // Le défenseur sort par la porte de son village, puis rejoint son poste devant les remparts.
    if (mission === "defenseur") { unit.villageGuard = true; unit.position = villagePosition(playerId); }
    resident.mission = mission;
    resident.unitId = unit.id;
    state.units.push(unit); E.CharacterAI.spawn(state,unit);
    E.Buildings.updateArtisanatBonuses(state);
    if (Number.isFinite(resident.combatHealthRatio)) {
      unit.hp *= Math.max(0, Math.min(1, resident.combatHealthRatio));
      delete resident.combatHealthRatio;
    }
    return true;
  }

  function canAssignResidentMission(state, playerId, lane, residentId, mission, choice) {
    const village = state.players[playerId]?.villages[lane];
    const resident = getResident(state, playerId, lane, residentId);
    if (state.phase !== 'running' || state.paused || !village || village.destroyed || !resident) return false;
    if (mission !== 'disponible' && !Object.hasOwn(E.Config.jobs, mission) && !isCombatMission(mission)) return false;
    if (mission === 'defenseur' && (resident.pendingMission || resident.mission) !== 'defenseur' && !defenderAllowed(village, residentId)) return false;
    if (Object.hasOwn(E.Config.jobs, mission) && !jobRequirementMet(village, mission)) return false;
    if (isCombatMission(mission) && E.MythologyEffects?.isBurned(state, village)) return false;
    if (resident.unitId && !state.units.some(unit => unit.id === resident.unitId && unit.residentId === residentId && unit.ownerId === playerId && unit.hp > 0)) return false;
    if (choice != null && !E.Config.combatProfessions.includes(choice)) return false;
    const desired = professionForMission(resident, mission, choice);
    return (resident.pendingMission || resident.mission) !== mission || (resident.pendingProfession || resident.profession || 'habitant') !== desired;
  }

  // Individual orders can replace an active task. Deployed residents return physically first.
  function assignResidentMission(state, playerId, lane, residentId, mission, choice) {
    if (!canAssignResidentMission(state, playerId, lane, residentId, mission, choice)) return false;
    const resident = getResident(state, playerId, lane, residentId);
    const desired = professionForMission(resident, mission, choice);
    // Un nouvel ordre remplace le Serponchju désigné par glisser-déposer (E.Serponchju.aim le pose après).
    delete resident.serponchjuTarget;
    delete resident.pendingSerponchju;
    if (resident.unitId) {
      const unit = state.units.find(entry => entry.id === resident.unitId);
      delete unit.serponchjuTarget;
      if (mission === resident.mission && desired === resident.profession) {
        delete resident.pendingMission;
        delete resident.pendingProfession;
        unit.returningToVillage = false;
      } else {
        resident.pendingMission = mission;
        resident.pendingProfession = desired;
        unit.returningToVillage = true;
      }
      unit.visualAttackTimer = 0;
      unit.visualAttackTarget = null;
      unit.redirectTarget = unit.redirectOrigin = null;
      unit.waitingForRedirect = false;
      state.pendingRedirects = state.pendingRedirects.filter(request => request.playerId !== playerId || request.fromLane !== unit.lane ||
        state.units.some(other => other !== unit && other.ownerId === playerId && other.lane === unit.lane && other.waitingForRedirect && !other.returningToVillage));
      return true;
    }
    if (economicMissions.includes(resident.mission)) unassignResidentJob(state, playerId, lane, residentId);
    if (mission === 'disponible') { if (!resident.isLegend) resident.profession = 'habitant'; return true; }
    return Object.hasOwn(E.Config.jobs, mission) ? assignResidentJob(state, playerId, lane, residentId, mission) :
      deployResident(state, playerId, lane, residentId, mission, desired);
  }

  // Compétence Tacticien (3-13, ajout du concepteur du 30 novembre 2026) : un habitant rejoint un autre village du même
  // joueur, puis le temps de recharge du rang (30 / 15 / 5 s) s'écoule avant le transfert suivant. Renvoie la raison
  // d'un refus, ou une chaîne vide si le transfert est possible.
  function transferRefusal(state, playerId, fromLane, residentId, toLane) {
    const player = state.players[playerId];
    const from = player?.villages[fromLane], to = player?.villages[toLane];
    const resident = getResident(state, playerId, fromLane, residentId);
    const cooldown = player?.competenceBonuses?.transferCooldown;
    if (state.phase !== 'running' || state.paused) return 'Partie en pause';
    if (!Number.isFinite(cooldown)) return `Hors de la colonne du village ${fromLane + 1}`;
    const wait = Math.ceil((player.tacticianReadyAt || 0) - state.elapsed);
    if (wait > 0) return `Tacticien prêt dans ${wait} s`;
    if (!from || from.destroyed || !resident) return 'Habitant introuvable';
    if (!to || to.destroyed || fromLane === toLane) return 'Village de destination détruit';
    if (resident.isLegend) return 'Une légende reste dans sa colonne';
    if (resident.unitId || resident.pendingMission) return 'Rappelez-le d’abord au village';
    if (to.population >= to.populationMax) return `Village ${toLane + 1} complet`;
    if (E.MythologyEffects?.isBurned(state, to)) return `Village ${toLane + 1} brûlé`;
    return '';
  }

  function transferResident(state, playerId, fromLane, residentId, toLane) {
    if (transferRefusal(state, playerId, fromLane, residentId, toLane)) return false;
    const player = state.players[playerId], from = player.villages[fromLane], to = player.villages[toLane];
    const resident = getResident(state, playerId, fromLane, residentId);
    if (economicMissions.includes(resident.mission)) unassignResidentJob(state, playerId, fromLane, residentId, true);
    resident.mission = 'disponible';
    for (const key of ['bodyPoint', 'aiGoal', 'workHome', 'pendingMission', 'pendingProfession']) delete resident[key];
    Object.assign(resident, { workPosition: null, workPhase: null, workTimer: 0, targetSlotIndex: null, carrying: null,
      huntTargetPosition: null, huntTargetLaneOffset: null });
    from.residents.splice(from.residents.indexOf(resident), 1);
    to.residents.push(resident);
    E.Equipment?.applyVillage(to, resident);
    from.population = from.residents.filter(person => !person.isLegend).length;
    to.population = to.residents.filter(person => !person.isLegend).length;
    E.Animals?.assignWaitingDonkeys(from); E.Animals?.assignWaitingDonkeys(to);
    player.tacticianReadyAt = state.elapsed + player.competenceBonuses.transferCooldown;
    return true;
  }

  // L'interruption défensive conserve la tâche, les outils et la récolte en cours.
  function applyResidentSkills(village, resident, unit) {
    if (resident.isLegend) return;
    const hp = skill(village, "residentHp");
    unit.hp += hp;
    unit.maxHp += hp;
    unit.damage += skill(village, "troopDamage");
    unit.speed *= residentSpeed(village);
    if (unit.profession === "ravageur") unit.speed *= 1 + skill(village, "ravagerSpeed");
    if (unit.profession === "chasseur") unit.competenceRange = skill(village, "archerRange");
    if (unit.donkey) unit.speed *= (1 + E.Config.specialAnimals.ane.movementBonus * (skill(village, "donkeyMultiplier") || 1)) /
      (1 + E.Config.specialAnimals.ane.movementBonus);
  }

  function startProximityDefense(state, village, resident, position) {
    if (resident.unitId || village.destroyed || resident.isLegend) return null;
    const role = isBoosted(resident, resident.mission) && E.Config.units[resident.profession] ? resident.profession : 'habitant';
    const unit = E.Units.create(village.ownerId,village.lane,role,{
      residentId:resident.id,profession:resident.profession,tool:resident.tool,armor:resident.armor,donkey:resident.donkey,stance:'defense'
    });
    E.MythologyEffects?.decorateUnit(state,resident,unit);
    applyResidentSkills(village, resident, unit);
    const point=E.CharacterAI.residentPoint(state,village,resident);
    unit.position=point.position;unit.terrainOffset=point.terrainOffset;unit.autoDefense={...point};
    resident.unitId=unit.id;state.units.push(unit);
    E.Buildings.updateArtisanatBonuses(state);
    if(Number.isFinite(resident.combatHealthRatio)){unit.hp*=Math.max(0,Math.min(1,resident.combatHealthRatio));delete resident.combatHealthRatio;}
    return unit;
  }

  function finishProximityDefense(state, unit) {
    const resident=getResident(state,unit.ownerId,unit.originLane,unit.residentId);
    const village=state.players[unit.ownerId]?.villages[unit.originLane];
    if(!resident||!village||village.destroyed||unit.hp<=0||resident.pendingMission)return false;
    resident.combatHealthRatio=unit.hp/unit.maxHp;resident.unitId=null;
    state.units=state.units.filter(entry=>entry!==unit);
    E.Animals?.assignWaitingDonkeys(village);
    return true;
  }

  function completeRecall(state, unit) {
    const resident = getResident(state, unit.ownerId, unit.originLane, unit.residentId);
    const village = state.players[unit.ownerId]?.villages[unit.originLane];
    if (!resident || !village || village.destroyed || unit.hp <= 0) return false;
    const mission = resident.pendingMission || 'disponible';
    if(unit.autoDefense && economicMissions.includes(resident.mission)) unassignResidentJob(state,unit.ownerId,unit.originLane,resident.id,true);
    const choice = resident.pendingProfession || resident.profession;
    const serponchju = resident.pendingSerponchju;
    resident.combatHealthRatio = unit.hp / unit.maxHp;
    resident.unitId = null;
    resident.mission = 'disponible';
    delete resident.pendingMission;
    delete resident.pendingProfession;
    if (!resident.isLegend) resident.profession = 'habitant';
    state.units = state.units.filter(entry => entry !== unit);
    if (mission !== 'disponible' && !assignResidentMission(state, unit.ownerId, unit.originLane, resident.id, mission, !resident.isLegend && isCombatMission(mission) ? choice : undefined)) {
      state.logs.unshift(`${resident.name} est rentré au village ; la tâche demandée n’est plus disponible.`);
    } else if (serponchju && mission !== 'disponible') E.Serponchju?.aim(state, resident, serponchju, mission);
    return true;
  }

  function villagePosition(ownerId) {
    return ownerId === "red" ? 0 : E.Config.movement.columnLength;
  }

  function deployedResidents(state, playerId, lane) {
    return state.units.filter((unit) =>
      unit.ownerId === playerId &&
      unit.originLane === lane &&
      unit.hp > 0 &&
      !unit.animalType &&
      !unit.isLegend &&
      !unit.residentId
    ).length;
  }

  function getResident(state, playerId, lane, residentId) {
    const player = state.players[playerId];
    const village = player && player.villages[lane];
    return village && village.residents.find((resident) => resident.id === residentId) || null;
  }

  function availableResidentList(state, playerId, lane) {
    const player = state.players[playerId];
    const village = player && player.villages[lane];
    if (!village || village.destroyed) return [];
    return village.residents.filter((resident) => resident.mission === "disponible" && !resident.unitId);
  }

  function getAvailableResidents(state, playerId, lane) {
    const player = state.players[playerId];
    const village = player && player.villages[lane];
    if (!village || village.destroyed) return 0;
    return Math.max(0, availableResidentList(state, playerId, lane).length - deployedResidents(state, playerId, lane));
  }

  function hasContent(village, category) {
    return village.slots.some((slot) => slot.content && slot.content.category === category);
  }

  function jobRequirementReason(village, job) {
    const definition = E.Config.jobs[job];
    if (!definition) return 'Tâche inconnue';
    if (definition.requires && !E.Buildings.has(village, definition.requires))
      return `${E.Config.building.descriptions[definition.requires].label} requise`;
    if (job === 'agriculture' && !hasContent(village, 'crop')) return 'Culture requise';
    if (job === 'elevage' && !hasContent(village, 'livestock')) return 'Élevage requis';
    if (job === 'peche' && village.biome !== 'littoral' && !village.terrain?.lake) return 'Littoral ou lac requis';
    return '';
  }

  function jobRequirementMet(village, job) {
    return Boolean(E.Config.jobs[job] && !jobRequirementReason(village, job));
  }

  function canAssignJob(state, playerId, lane, job) {
    const player = state.players[playerId];
    const village = player && player.villages[lane];
    return Boolean(
      state.phase === "running" &&
      !state.paused &&
      village &&
      !village.destroyed &&
      getAvailableResidents(state, playerId, lane) > 0 &&
      jobRequirementMet(village, job)
    );
  }

  function canAssignResidentJob(state, playerId, lane, residentId, job) {
    const resident = getResident(state, playerId, lane, residentId);
    return Boolean(
      resident &&
      resident.mission === "disponible" &&
      !resident.unitId &&
      canAssignJob(state, playerId, lane, job)
    );
  }

  function assignResidentJob(state, playerId, lane, residentId, job) {
    if (!canAssignResidentJob(state, playerId, lane, residentId, job)) return false;
    const village = state.players[playerId].villages[lane];
    const resident = getResident(state, playerId, lane, residentId);
    if (!resident.isLegend) resident.profession = professionForMission(resident, job);
    // Figer les places locales avant de retirer un habitant du cercle du village.
    for(const other of village.residents) if(!other.unitId && !Number.isFinite(other.workPosition)) other.bodyPoint=E.CharacterAI.residentPoint(state,village,other);
    const start=E.CharacterAI.residentPoint(state,village,resident);
    delete resident.bodyPoint; delete resident.aiGoal; delete resident.workHome;
    resident.mission = job;
    resident.workTimer = 0;
    if (job === "agriculture" || job === "elevage") {
      resident.workPosition = start.position;
      resident.workTerrainOffset = start.terrainOffset;
      resident.workHome = {...start};
      resident.workLaneOffset = 0;
      resident.workPhase = "toField";
      resident.workTimer = 0;
      resident.targetSlotIndex = null;
      resident.carrying = null;
    } else if (job === "chasse") {
      resident.workPosition = villagePosition(playerId);
      resident.workLaneOffset = 0;
      resident.workPhase = "hunting";
      resident.workTimer = 0;
      resident.huntTargetPosition = null;
      resident.huntTargetLaneOffset = null;
    }
    village.jobs[job] += 1;
    E.Animals?.assignWaitingDonkeys(village);
    return true;
  }

  function assignJob(state, playerId, lane, job) {
    const resident = availableResidentList(state, playerId, lane)[0];
    return resident ? assignResidentJob(state, playerId, lane, resident.id, job) : false;
  }

  function assignAllAvailableResidents(state, playerId, lane, mission, choice) {
    const availableCount = getAvailableResidents(state, playerId, lane);
    const residentIds = availableResidentList(state, playerId, lane).slice(0, availableCount).map((resident) => resident.id);
    return residentIds.reduce((assigned, residentId) => {
      const changed = E.Config.jobs[mission]
        ? assignResidentJob(state, playerId, lane, residentId, mission)
        : deployResident(state, playerId, lane, residentId, mission, choice);
      return assigned + Number(changed);
    }, 0);
  }

  function unassignResidentJob(state, playerId, lane, residentId, atVillage = false) {
    const player = state.players[playerId];
    const village = player && player.villages[lane];
    const resident = getResident(state, playerId, lane, residentId);
    if (
      state.phase !== "running" ||
      state.paused ||
      !village ||
      !resident ||
      !economicMissions.includes(resident.mission)
    ) return false;
    if(resident.unitId && !atVillage)return assignResidentMission(state,playerId,lane,residentId,'disponible');
    village.jobs[resident.mission] = Math.max(0, village.jobs[resident.mission] - 1);
    resident.mission = "disponible";
    if (!resident.isLegend) resident.profession = "habitant";
    delete resident.aiGoal; delete resident.workHome; delete resident.bodyPoint;
    resident.workPosition = null;
    resident.workPhase = null;
    resident.workTimer = 0;
    resident.targetSlotIndex = null;
    resident.carrying = null;
    resident.workLaneOffset = 0;
    resident.huntTargetPosition = null;
    resident.huntTargetLaneOffset = null;
    delete resident.serponchjuReadyAt;
    delete resident.serponchjuTarget;
    delete resident.visualAttackTimer;
    delete resident.visualAttackTarget;
    return true;
  }

  function unassignJob(state, playerId, lane, job) {
    const player = state.players[playerId];
    const village = player && player.villages[lane];
    if (state.phase !== "running" || state.paused || !village || !village.jobs[job]) return false;
    const resident = village.residents.find((item) => item.mission === job);
    return resident ? unassignResidentJob(state, playerId, lane, resident.id) : false;
  }

  function addResident(village, state = null) {
    const number = village.nextResidentNumber++;
    const resident = {
      id: `${village.id}-habitant-${number}`,
      name: `Habitant ${number}`,
      mission: "disponible",
      profession: "habitant",
      tool: null,
      armor: null,
      donkey: false,
      unitId: null,
      workPosition: null,
      workPhase: null,
      workTimer: 0,
      targetSlotIndex: null,
      carrying: null,
      workLaneOffset: 0,
      huntTargetPosition: null,
      huntTargetLaneOffset: null
    };
    E.Equipment.applyVillage(village, resident);
    village.residents.push(resident);
    village.population = village.residents.filter(person => !person.isLegend).length;
    if (state) {
      if (E.MythologyEffects?.onResidentBorn(state, village, resident) === false) return resident;
      const mission = village.nextResidentMission || "disponible";
      const profession = village.nextResidentProfession || "habitant";
      if (E.Config.combatProfessions.includes(profession)) resident.combatProfession = profession;
      if (E.Config.jobs[mission]) assignResidentJob(state, village.ownerId, village.lane, resident.id, mission);
      else if (isCombatMission(mission)) deployResident(state, village.ownerId, village.lane, resident.id, mission);
    }
    return resident;
  }

  function canBuyResident(state, playerId, lane, resource) {
    const player = state.players[playerId];
    const village = player?.villages[lane];
    const cost = E.Config.residentPurchase;
    return Boolean(state.phase === "running" && !state.paused && village && !village.destroyed && !E.MythologyEffects?.isBurned(state, village) &&
      E.Config.resources.includes(resource) && village.population < village.populationMax &&
      player.gold >= cost.gold && village.resources[resource] >= cost.resourceAmount);
  }

  function buyResident(state, playerId, lane, resource) {
    if (!canBuyResident(state, playerId, lane, resource)) return false;
    const player = state.players[playerId];
    const village = player.villages[lane];
    const cost = E.Config.residentPurchase;
    player.gold -= cost.gold;
    village.resources[resource] -= cost.resourceAmount;
    return addResident(village, state);
  }

  function removeResident(state, playerId, lane, residentId) {
    const player = state.players[playerId];
    const village = player && player.villages[lane];
    if (!village) return false;
    const index = village.residents.findIndex((resident) => resident.id === residentId);
    if (index < 0) return false;
    const [resident] = village.residents.splice(index, 1);
    E.MythologyEffects?.recordDeath(state, village, resident);
    if (economicMissions.includes(resident.mission)) {
      village.jobs[resident.mission] = Math.max(0, village.jobs[resident.mission] - 1);
    }
    village.population = village.residents.filter(person => !person.isLegend).length;
    return true;
  }

  function updatePopulation(state, delta) {
    Object.values(state.players).forEach((player) => {
      if (state.tutorial?.populationLocked && player.id === "red") return;
      const livingVillages = player.villages.filter((village) => !village.destroyed);
      const interval = E.Config.population.generationByLivingVillages[livingVillages.length];
      if (!interval) return;

      livingVillages.forEach((village) => {
        if (E.MythologyEffects?.isBurned(state, village)) return;
        if (village.population >= village.populationMax) {
          village.populationTimer = 0;
          return;
        }
        village.populationTimer += delta;
        while (village.populationTimer >= interval && village.population < village.populationMax) {
          addResident(village, state);
          village.populationTimer -= interval;
        }
      });
    });
  }

  function bergerieBonus(village) {
    const levels = village.buildings
      .filter((building) => building.type === "bergerie")
      .map((building) => building.level);
    if (!levels.length) return 0;
    return E.Config.building.bergerieBonusByLevel[Math.max(...levels)] || 0;
  }

  function cropCount(village, type) {
    return village.slots.filter((slot) => slot.content?.category === "crop" && slot.content.type === type && slot.content.hp > 0).length;
  }

  function cropYield(village, type) {
    return village.slots.reduce((sum, slot) => slot.content?.category === "crop" &&
      slot.content.type === type && slot.content.hp > 0 ? sum + E.Crops.yieldOf(slot.content) : sum, 0);
  }

  function animalCounts(village) {
    const counts = Object.fromEntries(Object.keys(E.Config.livestock).map((type) => [type, 0]));
    village.slots.forEach((slot) => {
      const content = slot.content;
      if (content?.category === "livestock" && content.hp > 0 && Object.hasOwn(counts, content.type)) counts[content.type] += content.count;
    });
    return counts;
  }

  function dairyAnimalCount(village) {
    return Object.entries(animalCounts(village)).reduce((sum, [type, count]) => sum + (E.Config.livestock[type].milkInterval ? count : 0), 0);
  }

  function chooseWorkSlot(village, resident) {
    const slots = village.slots
      .map((slot, index) => ({ slot, index }))
      .filter(({ slot }) => slot.content?.hp > 0 && (resident.mission === "agriculture"
        ? slot.content.category === "crop"
        : slot.content.category === "livestock" && E.Livestock.get(slot.content.type)?.milkInterval));
    if (!slots.length) return null;
    const current = slots.find(({ index }) => index === resident.targetSlotIndex);
    return current || slots[Math.floor(Math.random() * slots.length)];
  }

  function updateWorkerTrip(state, village, resident, delta) {
    const target = chooseWorkSlot(village, resident);
    let home = resident.workHome || {position:villagePosition(village.ownerId),lanePosition:village.lane,terrainOffset:0};
    if (resident.workPosition === null) resident.workPosition = home.position;
    const config = E.Config.temporaryProduction;
    const farming = resident.mission === "agriculture";
    const profession = E.Config.professions[resident.profession || "habitant"];
    const movementSpeed = E.Config.movement.inhabitantSpeed * residentSpeed(village) * (resident.mythologyStatMultiplier || 1) * (1 + (isBoosted(resident, resident.mission) ? profession.speedBonus || 0 : 0)) * donkeyMultiplier(resident, "movementBonus", village);

    if(resident.workPhase==='toVillage' || !target) {
      if(!E.CharacterAI.free(state,home,resident)) {
        const replacement=E.CharacterAI.sample(state,resident,home,0,E.Config.characterAI.homeSearchRadius);
        if(!replacement)return;
        home=resident.workHome=replacement;
      }
      resident.aiGoal={...home};
    }
    // Une récolte déjà chargée reste livrée même si sa source disparaît.
    if (resident.workPhase === "toVillage") {
      if (E.CharacterAI.moveResident(state,village,resident,home,movementSpeed,delta)) {
        if (resident.carrying?.resource) village.resources[resident.carrying.resource] += resident.carrying.amount;
        resident.carrying = null;
        resident.workPhase = "villageStop";
        resident.workTimer = 0;
      }
      return;
    }

    if (resident.workPhase === "villageStop") {
      resident.workTimer += delta;
      if (resident.workTimer >= config.agricultureVillageStopDuration) {
        resident.workTimer = 0;
        resident.workPhase = "toField";
        resident.targetSlotIndex = null; delete resident.aiGoal;
      }
      return;
    }

    if (!target) {
      resident.workTimer = 0;
      resident.targetSlotIndex = null; delete resident.aiGoal;
      resident.workPhase = E.CharacterAI.moveResident(state,village,resident,home,movementSpeed,delta) ? "waitingForWork" : "toVillage";
      return;
    }
    if (resident.targetSlotIndex !== target.index) {
      resident.workTimer = 0; resident.workPhase = 'toField'; delete resident.aiGoal;
    }
    if(!resident.aiGoal || resident.workPhase==='toField'&&!E.CharacterAI.free(state,resident.aiGoal,resident)) {
      const hitbox=E.Board.slotHitbox(state,village,target.index);
      resident.aiGoal=E.CharacterAI.sample(state,resident,{position:hitbox.position,lanePosition:village.lane,terrainOffset:hitbox.offset},0,
        hitbox.radius*E.Config.characterAI.workAreaRatio);
    }
    resident.targetSlotIndex = target.index;
    if (!resident.workPhase || resident.workPhase === "waitingForWork") resident.workPhase = "toField";

    if (resident.workPhase === "toField") {
      if (resident.aiGoal && E.CharacterAI.moveResident(state,village,resident,resident.aiGoal,movementSpeed,delta)) {
        resident.workPhase = "harvesting";
        resident.workTimer = 0;
      }
      return;
    }

    if (resident.workPhase === "harvesting") {
      const bonus = workBonus(village, resident, resident.mission);
      const equipment = E.Equipment.bonuses(resident);
      const duration = farming
        ? config.agricultureHarvestDuration / (1 + bonus + bergerieBonus(village))
        : E.Livestock.get(target.slot.content.type).milkInterval;
      resident.workTimer += delta * (1 + equipment.productionSpeed);
      if (resident.workTimer >= duration) {
        resident.workTimer = 0;
        resident.carrying = {
          resource: farming ? cropResources[target.slot.content.type] : "lait",
          amount: farming
            ? cropYield(village, target.slot.content.type) * config.agricultureAmountPerTrip * (1 + equipment.productionYield) * donkeyMultiplier(resident, "workBonus", village) * (village.productionMultiplier ?? 1) * (E.CompetenceMatch?.harvestMultiplier(state, village) ?? 1)
            : dairyAnimalCount(village) * config.milkAmountPerAnimal * (1 + bonus + bergerieBonus(village)) * (1 + equipment.productionYield) * donkeyMultiplier(resident, "workBonus", village) * (village.productionMultiplier ?? 1) * (1 + skill(village, "livestockYield"))
        };
        resident.workPhase = "toVillage";
      }
      return;
    }

  }

  function updateWorkerTrips(state, village, delta) {
    ["agriculture", "elevage"].forEach((mission) => village.residents
      .filter((resident) => resident.mission === mission && !resident.unitId)
      .forEach((resident) => updateWorkerTrip(state, village, resident, delta)));
  }

  function updateFishing(village, delta) {
    const workers = village.jobs.peche;
    if (!workers || (village.biome !== "littoral" && !village.terrain?.lake)) return;
    const interval = E.Config.temporaryProduction.fishingInterval;
    village.residents.filter((resident) => resident.mission === "peche" && !resident.unitId).forEach((resident) => {
      const equipment = E.Equipment.bonuses(resident);
      resident.workTimer += delta * (1 + equipment.productionSpeed) * (village.fataFishingMultiplier || 1);
      const fisherYield = (1 + workBonus(village, resident, "peche")) * (1 + equipment.productionYield) * donkeyMultiplier(resident, "workBonus", village);
      while (resident.workTimer >= interval) {
        resident.workTimer -= interval;
        village.resources.poisson += E.Config.temporaryProduction.fishAmountPerWorker * fisherYield * (village.productionMultiplier ?? 1) +
          (E.CompetenceMatch?.huntBonus(village) || 0); // BEN-03 Chasse + : bonus entier du même type, ajouté à la récolte
      }
    });
  }

  function reproductionInterval(village, content, animal) {
    const herdFactor = content.type === "vache" ? 1 : Math.pow(0.95, Math.floor(content.count / 2));
    const biomeSpeed = village.biome === animal.preferredBiome ? 0.05 : 0;
    const shepherdSpeed = village.residents.filter((resident) => resident.mission === "elevage" && !resident.unitId)
      .reduce((sum, resident) => sum + workBonus(village, resident, "elevage"), 0);
    return animal.reproductionInterval * herdFactor /
      (1 + biomeSpeed + shepherdSpeed + bergerieBonus(village));
  }

  function updateHerd(village, content, delta) {
    const animal = E.Livestock.get(content.type);
    if (!animal || content.hp <= 0) return;

    content.reproductionProgress += delta;
    let interval = reproductionInterval(village, content, animal);
    while (content.reproductionProgress >= interval) {
      content.reproductionProgress -= interval;
      content.count += 1;
      E.Livestock.refreshHp(content);
      interval = reproductionInterval(village, content, animal);
    }

  }

  function huntGoal(village, resident) {
    return { lanePosition: village.lane, terrainOffset: resident.huntTargetLaneOffset * 2.7,
      position: E.Board.combatPosition(E.Config.boardProjection.originZ + resident.huntTargetPosition * E.Config.boardProjection.positionScale) };
  }
  function chooseHuntTarget(state, village, resident) {
    const config = E.Config.temporaryProduction;
    const area = config.huntingAreaByOwner[village.ownerId];
    const water = E.Config.maritime.waterRanges[village.ownerId];
    const minimum = village.biome === "littoral" && village.ownerId === "blue" ? Math.max(area.min, water.max + 0.5) : area.min;
    const maximum = village.biome === "littoral" && village.ownerId === "red" ? Math.min(area.max, water.min - 0.5) : area.max;
    // Jamais dans le lac d'A Fata : quelques tirages, le dernier est gardé (le chasseur s'arrête alors sur la rive).
    for (let attempt = 0; attempt < 12; attempt++) {
      resident.huntTargetPosition = minimum + Math.random() * (maximum - minimum);
      resident.huntTargetLaneOffset = (Math.random() * 2 - 1) * config.huntingLaneOffset;
      if (!E.FataLake?.wet(state, huntGoal(village, resident), E.Config.characterAI.bodyRadius)) break;
    }
  }

  function updateHunting(state, village, delta) {
    const config = E.Config.temporaryProduction;
    village.residents.filter((resident) => resident.mission === "chasse" && !resident.unitId).forEach((resident) => {
      if (!Number.isFinite(resident.workPosition)) resident.workPosition = villagePosition(village.ownerId);
      if (!Number.isFinite(resident.workLaneOffset)) resident.workLaneOffset = 0;
      const movementSpeed = (isBoosted(resident, "chasse") ? E.Config.movement.hunterSpeed : E.Config.movement.inhabitantSpeed) * residentSpeed(village) * (resident.mythologyStatMultiplier || 1) * donkeyMultiplier(resident, "movementBonus", village);
      if (E.Serponchju?.hunt(state, village, resident, movementSpeed, delta)) return;
      if (!Number.isFinite(resident.huntTargetPosition) || !Number.isFinite(resident.huntTargetLaneOffset)) chooseHuntTarget(state, village, resident);
      const goal=huntGoal(village,resident);
      if(E.CharacterAI.moveResident(state,village,resident,goal,movementSpeed,delta))chooseHuntTarget(state,village,resident);

      const equipment = E.Equipment.bonuses(resident);
      resident.workTimer += delta * (1 + equipment.productionSpeed);
      while (resident.workTimer >= config.huntingInterval) {
        resident.workTimer -= config.huntingInterval;
        const amount = isBoosted(resident, "chasse") ? config.huntingSpecialistAmount : config.huntingBaseAmount;
        village.resources.viande += amount * (1 + equipment.productionYield) * donkeyMultiplier(resident, "workBonus", village) * (village.productionMultiplier ?? 1) +
          (E.CompetenceMatch?.huntBonus(village) || 0); // BEN-03 Chasse +
      }
    });
  }

  function updateProduction(state, delta) {
    if(state.phase!=="running" || state.paused || !Number.isFinite(delta) || delta<=0)return;
    E.CharacterAI.resolve(state);
    Object.values(state.players).forEach((player) => {
      player.villages.filter((village) => !village.destroyed).forEach((village) => {
        E.Animals?.assignWaitingDonkeys(village);
        healIdleResidents(state, village, delta);
        village.productionMultiplier = E.MythologyEffects?.productionMultiplier(state, village) ?? 1;
        E.Transport.maritimeState(village).productionMultiplier = village.productionMultiplier;
        updateWorkerTrips(state, village, delta);
        updateFishing(village, delta);
        E.Transport.updateFishingNets(village, delta);
        updateHunting(state, village, delta);
        village.slots.forEach((slot, slotIndex) => {
          if (slot.content?.category !== "livestock") return;
          const penalty = E.Animals?.harassment(state, village, slotIndex)?.penalty || 0;
          updateHerd(village, slot.content, delta * (1 - penalty) * village.productionMultiplier * (1 + skill(village, "livestockYield")));
        });
      });
    });
  }

  function healIdleResidents(state, village, delta) {
    const interval = skill(village, "idleHealingInterval");
    if (!interval) return;
    for (const resident of village.residents) {
      const ratio = resident.combatHealthRatio;
      if (resident.mission !== "disponible" || resident.unitId || resident.isLegend || !(ratio > 0 && ratio < 1)) {
        delete resident.competenceHealingTime;
        continue;
      }
      const time = (resident.competenceHealingTime || 0) + delta;
      const ticks = Math.floor(time / interval);
      resident.competenceHealingTime = time - ticks * interval;
      if (ticks) resident.combatHealthRatio = Math.min(1, ratio + ticks * skill(village, "idleHealing") /
        residentStats(state, village, resident).maxHp);
    }
  }

  function update(state, delta) {
    updatePopulation(state, delta);
    updateProduction(state, delta);
  }

  E.Economy = {
    cropCount, cropYield, animalCounts, dairyAnimalCount,
    combatProfession, professionForMission, setCombatProfession, jobRequirementReason, residentStats,
    combatMissions, isCombatMission,
    isBoosted, workBonus, canSetProfession, setProfession, assignProfessionToAll,
    setNextResidentMission, setNextResidentProfession, saleQuote, sell, deployResident,
    canAssignResidentMission, assignResidentMission, transferRefusal, transferResident, completeRecall, startProximityDefense, finishProximityDefense,
    update,
    updatePopulation,
    updateProduction,
    getAvailableResidents,
    getResident,
    availableResidentList,
    jobRequirementMet,
    canAssignJob,
    canAssignResidentJob,
    assignResidentJob,
    assignJob,
    assignAllAvailableResidents,
    unassignResidentJob, canBuyResident, buyResident,
    addResident,
    removeResident,
    unassignJob
  };
}());
