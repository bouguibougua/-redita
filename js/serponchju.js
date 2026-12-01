(function () {
  "use strict";
  const E = window.Eredita;
  const config = () => E.Config.serponchju;
  const clockEpsilon = 1e-9;

  function spawn(state, variant, random = Math.random) {
    if (!Object.hasOwn(config().chances, variant)) return null;
    const { path, coastPath, hp, label } = config();
    const length = E.Config.movement.columnLength;
    const territories = Object.values(state.players).flatMap(player => player.villages
      .filter(village => !village.destroyed && !E.MythologyEffects?.isBurned(state, village)));
    if (!territories.length) return null;
    const village = territories[Math.floor(random() * territories.length)];
    const red = village.ownerId === "red";
    const range = village.biome === "littoral" ? coastPath : path;
    const low = red ? range.min : length - range.max, high = red ? range.max : length - range.min;
    const position = low + (high - low) * random();
    if (E.Transport.waterOwnerAt(state, village.lane, position)) return null;
    const offset = (random() < 0.5 ? -1 : 1) * range.offset;
    state.serponchjuSequence = (state.serponchjuSequence || 0) + 1;
    const animal = {
      id: state.serponchjuSequence, variant, hp, maxHp: hp,
      lanePosition: village.lane, position, terrainOffset: offset,
      low, high, direction: red ? 1 : -1
    };
    (state.serponchjus ||= []).push(animal);
    log(state, `Un ${label}${variant === "destiny" ? " étoilé" : ""} apparaît en ligne ${village.lane + 1}.`);
    return animal;
  }

  function log(state, message) {
    state.logs.unshift(message);
    state.logs.length = Math.min(state.logs.length, 30);
  }

  function walk(animal, delta) {
    const span = animal.high - animal.low;
    const offset = animal.position - animal.low;
    const course = (animal.direction > 0 ? offset : 2 * span - offset) + config().walkSpeed * delta;
    const cycle = course % (2 * span);
    animal.direction = cycle < span ? 1 : -1;
    animal.position = animal.low + (cycle < span ? cycle : 2 * span - cycle);
  }

  function update(state, delta, random = Math.random) {
    if (state.phase !== "running" || state.paused || state.preparationRemaining > 0 || !state.reinforcementEpoch ||
        !Number.isFinite(delta) || delta <= 0) return;
    for (const animal of state.serponchjus || []) walk(animal, delta);
    const { spawnInterval, chances } = config();
    state.serponchjuTimer = (state.serponchjuTimer || 0) + delta;
    while (state.serponchjuTimer + clockEpsilon >= spawnInterval) {
      state.serponchjuTimer = Math.max(0, state.serponchjuTimer - spawnInterval);
      // Deux jets indépendants par seconde de combat, pour la carte entière.
      const fortune = random() < chances.fortune;
      const destiny = random() < chances.destiny;
      if (fortune) spawn(state, "fortune", random);
      if (destiny) spawn(state, "destiny", random);
    }
  }

  function canHunt(state, village, resident) {
    return state.phase === "running" && !state.paused && !(state.preparationRemaining > 0) &&
      village && !village.destroyed && !E.MythologyEffects?.isBurned(state, village) &&
      resident?.mission === "chasse" && !resident.unitId && !resident.isLegend && !(resident.hp <= 0) &&
      village.residents.includes(resident) && E.Economy.jobRequirementMet(village, "chasse");
  }

  function inRegion(village, animal) {
    if (animal.lanePosition !== village.lane) return false;
    const middle = E.Config.movement.columnLength / 2;
    return village.ownerId === "red" ? animal.position < middle : animal.position > middle;
  }

  function nearest(state, village, point) {
    let target = null;
    let minimum = Infinity;
    for (const animal of state.serponchjus || []) {
      if (animal.hp <= 0 || !inRegion(village, animal)) continue;
      const distance = E.CharacterAI.distance(state, point, animal);
      if (distance < minimum) { target = animal; minimum = distance; }
    }
    return target;
  }

  function hunt(state, village, resident, movementSpeed, delta) {
    if (resident.visualAttackTimer > 0) resident.visualAttackTimer = Math.max(0, resident.visualAttackTimer - delta);
    const point = state.serponchjus?.length && canHunt(state, village, resident) && E.CharacterAI.residentPoint(state, village, resident);
    const target = point && nearest(state, village, point);
    if (!target) {
      if (resident.workPhase === "huntingSerponchju") resident.workPhase = "hunting";
      return false;
    }

    resident.workPhase = "huntingSerponchju";
    const archer = resident.profession === "chasseur";
    const reach = (archer ? E.Config.combat.professionAttackRanges.chasseur +
      (E.CompetenceMatch?.bonus(village, "archerRange") || 0) : E.Config.combat.attackRange) * E.Config.boardProjection.positionScale;
    if (E.CharacterAI.distance(state, point, target) > reach) {
      E.CharacterAI.moveResident(state, village, resident, target, movementSpeed, delta);
    } else if (state.elapsed >= (resident.serponchjuReadyAt ?? 0)) {
      resident.serponchjuReadyAt = state.elapsed + E.Config.combat.attackInterval;
      resident.visualAttackSequence = (resident.visualAttackSequence || 0) + 1;
      resident.visualAttackTimer = E.Config.visualEffects.unitAttackDuration;
      resident.visualAttackTarget = { lanePosition: target.lanePosition, position: target.position,
        terrainOffset: target.terrainOffset, height: config().visual.ground + config().visual.head[1] / 2 };
      hit(state, target, village, resident, E.Economy.residentStats(state, village, resident).damage);
    }
    return true;
  }

  function hit(state, animal, village, resident, damage, random = Math.random) {
    if (!canHunt(state, village, resident) ||
        !state.serponchjus?.includes(animal) || animal.hp <= 0 || !inRegion(village, animal) ||
        !Number.isFinite(damage) || damage <= 0) return false;
    const ownerId = village.ownerId;
    animal.hp = Math.max(0, animal.hp - damage);
    if (animal.hp > 0) return false;
    const { gold, goldChance, label } = config();
    let kind = "destiny";
    if (animal.variant === "fortune") {
      const goldRolled = random() < goldChance;
      kind = goldRolled || E.MythologySession?.canOffer?.(state, ownerId) === false ? "gold" : "legend";
    }
    const player = state.players[ownerId];
    if (kind === "gold") player.gold += gold;
    const benefit = kind === "gold" ? `+${gold} or` : kind === "legend" ? "un tirage de légendes" : "une Étoile du destin";
    (state.serponchjuRewards ||= []).push({
      id: animal.id, ownerId, kind, elapsed: state.elapsed,
      lanePosition: animal.lanePosition, position: animal.position, terrainOffset: animal.terrainOffset
    });
    state.serponchjus = state.serponchjus.filter(item => item !== animal);
    log(state, `${player.name} gagne ${benefit} grâce au ${label}.`);
    return true;
  }

  let observedEpoch = null, storageWarning = false;
  const credited = new Set();
  function claimStars(state, owners, profile = E.StarProfile) {
    const epoch = state.reinforcementEpoch;
    if (!epoch || !profile || !owners.length || !Array.isArray(state.serponchjuRewards)) return 0;
    if (epoch !== observedEpoch) { observedEpoch = epoch; storageWarning = false; credited.clear(); }
    let count = 0;
    for (const reward of state.serponchjuRewards) {
      if (reward?.kind !== "destiny" || !owners.includes(reward.ownerId) ||
          !Number.isSafeInteger(reward.id) || reward.id <= 0 || credited.has(reward.id)) continue;
      try {
        count += profile.grant(`${epoch}:serponchju:${reward.id}:${reward.ownerId}`, config().stars);
        credited.add(reward.id);
      } catch (error) {
        if (!storageWarning) console.warn("Étoile du Serponchju : sauvegarde indisponible", error);
        storageWarning = true;
      }
    }
    return count;
  }

  function visibleRewards(state) {
    return Array.isArray(state.serponchjuRewards) ? state.serponchjuRewards.filter(reward =>
      reward && reward.elapsed <= state.elapsed && state.elapsed - reward.elapsed < config().burstDuration) : [];
  }

  E.Serponchju = { update, spawn, hunt, hit, claimStars, visibleRewards };
}());
