(function () {
  "use strict";
  const E = window.Eredita;
  const config = () => E.Config.serponchju;
  const clockEpsilon = 1e-9;
  const TAU = Math.PI * 2;
  const middle = () => E.Config.movement.columnLength / 2;
  // Région où se trouve l'animal : il ne quitte jamais la moitié de colonne où il est apparu.
  const regionOf = animal => animal.position < middle() ? "red" : "blue";
  const villageOf = (state, animal) => state.players[regionOf(animal)]?.villages[animal.lanePosition] || null;

  // ── Terre et eau ──────────────────────────────────────────────────────────────────────────────────────────────
  // Même géométrie que le plateau 3D : mer des modèles de Littoral (environment3d.waterStart → waterEnd, de la côte
  // vers la frontière), lac d'A Fata (js/fata-lake.js), et eau logique des embarcations.
  // extra : marge supplémentaire du tracé des arcs (entre deux points vérifiés, l'arc ne frôle pas l'eau).
  function dry(state, ownerId, lane, position, terrainOffset, extra = 0) {
    if (E.Transport?.waterOwnerAt(state, lane, position)) return false;
    const village = state.players[ownerId]?.villages[lane];
    if (!village) return false;
    const env = E.Config.environment3d, margin = config().roam.waterMargin + extra;
    const toward = ownerId === "red" ? 1 : -1; // vers la frontière, dans le repère de la tuile
    const local = E.Board.combatZ(position) + toward * env.regionZ;
    if (village.biome === "littoral" && toward * local >= env.waterStart - margin) return false;
    return !E.FataLake?.wet(state, { position, lanePosition: lane, terrainOffset }, margin);
  }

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
    const offset = (random() < 0.5 ? -1 : 1) * range.offset;
    if (!dry(state, village.ownerId, village.lane, position, offset)) return null;
    state.serponchjuSequence = (state.serponchjuSequence || 0) + 1;
    const animal = {
      id: state.serponchjuSequence, variant, hp, maxHp: hp,
      lanePosition: village.lane, position, terrainOffset: offset,
      low, high, heading: red ? Math.PI / 2 : -Math.PI / 2, hops: 0, rest: 0, route: null
    };
    (state.serponchjus ||= []).push(animal);
    log(state, `Un ${label}${variant === "destiny" ? " étoilé" : ""} apparaît en ligne ${village.lane + 1}.`);
    return animal;
  }

  function log(state, message) {
    state.logs.unshift(message);
    state.logs.length = Math.min(state.logs.length, 30);
  }

  // ── Promenade : petits bonds le long d'arcs de cercle ─────────────────────────────────────────────────────────
  // Un arc relie la position actuelle à un point de terre choisi au hasard, dans le repère du plateau 3D (x, z).
  // bend est le demi-angle de l'arc : le centre du cercle est du côté opposé au renflement.
  function arc(from, to, bend) {
    const dx = to.x - from.x, dz = to.z - from.z, chord = Math.hypot(dx, dz);
    const phi = Math.max(1e-3, Math.min(Math.abs(bend), 1.2)), side = Math.sign(bend) || 1;
    const radius = chord / 2 / Math.sin(phi), h = radius * Math.cos(phi);
    const cx = (from.x + to.x) / 2 + side * dz / chord * h, cz = (from.z + to.z) / 2 - side * dx / chord * h;
    const a0 = Math.atan2(from.z - cz, from.x - cx), a1 = Math.atan2(to.z - cz, to.x - cx);
    const sweep = ((a1 - a0 + Math.PI) % TAU + TAU) % TAU - Math.PI; // arc mineur, du côté du renflement
    const length = Math.abs(sweep) * radius;
    return { cx, cz, radius, a0, sweep, length, travelled: 0, hops: Math.max(1, Math.round(length / config().roam.hopLength)), base: 0 };
  }

  function along(route, t) {
    const angle = route.a0 + route.sweep * t, s = Math.sign(route.sweep) || 1;
    return { x: route.cx + route.radius * Math.cos(angle), z: route.cz + route.radius * Math.sin(angle),
      heading: Math.atan2(s * Math.cos(angle), -s * Math.sin(angle)) };
  }

  function bounds(state, animal, wide) {
    const village = villageOf(state, animal), red = regionOf(animal) === "red", length = E.Config.movement.columnLength;
    const range = village?.biome === "littoral" ? config().coastPath : config().path;
    const band = wide ? config().roam.region : null;
    return {
      low: band ? (red ? band.min : length - band.max) : animal.low,
      high: band ? (red ? band.max : length - band.min) : animal.high,
      width: wide ? E.Config.characterAI.columnHalfWidth * 0.8 : range.width ?? range.offset
    };
  }

  // L'arc entier reste dans la zone et sur la terre. Un animal surpris par l'eau (lac apparu sous lui)
  // peut seulement en sortir : les premiers points mouillés sont tolérés, pas le retour dans l'eau.
  function fits(state, animal, route, limits) {
    const owner = regionOf(animal), samples = Math.max(2, Math.ceil(route.length / 0.025));
    let leaving = !dry(state, owner, animal.lanePosition, animal.position, animal.terrainOffset || 0);
    for (let i = 1; i <= samples; i++) {
      const { x, z } = along(route, i / samples), p = E.CharacterAI.point(state, x, z, animal.lanePosition);
      if (p.position < limits.low || p.position > limits.high || Math.abs(p.terrainOffset) > limits.width) return false;
      const wet = !dry(state, owner, animal.lanePosition, p.position, p.terrainOffset, 0.01);
      if (wet && (!leaving || i === samples)) return false;
      if (!wet) leaving = false;
    }
    return true;
  }

  // Bande de promenade d'abord. La région entière ne sert qu'à sortir de l'eau, à revenir dans la bande, ou après
  // plusieurs échecs (bande presque entièrement noyée, par exemple un Littoral dont le lac d'A Fata occupe la terre).
  function plan(state, animal, random) {
    const roam = config().roam, here = E.CharacterAI.world(state, animal);
    const heading = Number.isFinite(animal.heading) ? animal.heading : random() * TAU;
    const inside = animal.position >= animal.low && animal.position <= animal.high &&
      dry(state, regionOf(animal), animal.lanePosition, animal.position, animal.terrainOffset || 0);
    const tiers = !inside ? [true] : (animal.stuck || 0) < 3 ? [false] : [false, true];
    for (const wide of tiers) {
      const limits = bounds(state, animal, wide);
      // Des arcs à la mesure de la zone : une bande étroite (Littoral) n'accepte pas les grands sauts de côté.
      const span = Math.max(Math.abs(E.Board.combatZ(limits.high) - E.Board.combatZ(limits.low)), 2 * limits.width * E.Board.widthScale(state));
      const longest = Math.min(roam.maxStep, span * 0.9), shortest = Math.min(roam.minStep, longest * 0.5);
      for (let attempt = 0; attempt < roam.attempts; attempt++) {
        // D'abord à peu près droit devant, puis dans n'importe quelle direction pour se dégager d'un bord.
        const ahead = attempt < roam.attempts / 2;
        const angle = ahead ? heading + (random() * 2 - 1) * roam.turn / 2 : random() * TAU;
        const distance = shortest + random() * (longest - shortest) * (ahead ? 1 : 0.5);
        const bend = (random() < 0.5 ? -1 : 1) * (roam.bendMin + random() * (roam.bendMax - roam.bendMin));
        const route = arc(here, { x: here.x + Math.cos(angle) * distance, z: here.z + Math.sin(angle) * distance }, bend);
        if (route.length > 1e-6 && fits(state, animal, route, limits)) { animal.stuck = 0; return route; }
      }
    }
    animal.stuck = (animal.stuck || 0) + 1;
    return null;
  }

  function walk(state, animal, delta, random = Math.random) {
    const roam = config().roam, speed = config().walkSpeed * E.Config.boardProjection.positionScale;
    if (!(speed > 0)) return;
    let time = delta;
    for (let guard = 0; time > clockEpsilon && guard < 64; guard++) {
      if (animal.rest > 0) {
        const used = Math.min(time, animal.rest);
        animal.rest -= used; time -= used;
        continue;
      }
      if (!animal.route) {
        animal.route = plan(state, animal, random);
        if (!animal.route) { animal.rest = roam.restMin; continue; }
        animal.route.base = Math.round(animal.hops || 0);
      }
      const route = animal.route;
      const step = Math.min(time * speed, route.length - route.travelled);
      route.travelled += step; time -= step / speed;
      const t = route.length > 0 ? Math.min(1, route.travelled / route.length) : 1;
      const { x, z, heading } = along(route, t), p = E.CharacterAI.point(state, x, z, animal.lanePosition);
      animal.position = p.position; animal.terrainOffset = p.terrainOffset; animal.heading = heading;
      // Nombre de bonds entier par arc : l'animal touche le sol à chaque fin d'arc.
      animal.hops = route.base + t * route.hops;
      if (t >= 1) {
        animal.hops = route.base + route.hops;
        animal.route = null;
        animal.rest = random() < roam.restChance ? roam.restMin + random() * (roam.restMax - roam.restMin) : 0;
      }
    }
  }

  function update(state, delta, random = Math.random) {
    if (state.phase !== "running" || state.paused || state.preparationRemaining > 0 || !state.reinforcementEpoch ||
        !Number.isFinite(delta) || delta <= 0) return;
    // La promenade n'utilise pas le tirage des apparitions (jets indépendants, une fois par seconde).
    for (const animal of state.serponchjus || []) walk(state, animal, delta);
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

  // ── Chasse ────────────────────────────────────────────────────────────────────────────────────────────────────
  function canHunt(state, village, resident) {
    return state.phase === "running" && !state.paused && !(state.preparationRemaining > 0) &&
      village && !village.destroyed && !E.MythologyEffects?.isBurned(state, village) &&
      resident?.mission === "chasse" && !resident.unitId && !resident.isLegend && !(resident.hp <= 0) &&
      village.residents.includes(resident) && E.Economy.jobRequirementMet(village, "chasse");
  }

  function inRegion(village, animal) {
    return animal.lanePosition === village.lane && regionOf(animal) === village.ownerId;
  }

  // Le Serponchju désigné par glisser-déposer passe avant le plus proche.
  function nearest(state, village, point, preferred) {
    if (preferred) {
      const chosen = (state.serponchjus || []).find(animal => animal.id === preferred && animal.hp > 0 && inRegion(village, animal));
      if (chosen) return chosen;
    }
    let target = null;
    let minimum = Infinity;
    for (const animal of state.serponchjus || []) {
      if (animal.hp <= 0 || !inRegion(village, animal)) continue;
      const distance = E.CharacterAI.distance(state, point, animal);
      if (distance < minimum) { target = animal; minimum = distance; }
    }
    return target;
  }

  const shotTarget = animal => ({ lanePosition: animal.lanePosition, position: animal.position,
    terrainOffset: animal.terrainOffset, height: config().visual.ground + config().visual.head[1] / 2 });

  function hunt(state, village, resident, movementSpeed, delta) {
    if (resident.visualAttackTimer > 0) resident.visualAttackTimer = Math.max(0, resident.visualAttackTimer - delta);
    const point = state.serponchjus?.length && canHunt(state, village, resident) && E.CharacterAI.residentPoint(state, village, resident);
    const target = point && nearest(state, village, point, resident.serponchjuTarget);
    if (resident.serponchjuTarget && target?.id !== resident.serponchjuTarget) delete resident.serponchjuTarget;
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
      resident.visualAttackTarget = shotTarget(target);
      hit(state, target, village, resident, E.Economy.residentStats(state, village, resident).damage);
    }
    return true;
  }

  function wound(state, animal, ownerId, damage, random) {
    if (!state.serponchjus?.includes(animal) || animal.hp <= 0 || !Number.isFinite(damage) || damage <= 0) return false;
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

  function hit(state, animal, village, resident, damage, random = Math.random) {
    if (!canHunt(state, village, resident) || !inRegion(village, animal)) return false;
    return wound(state, animal, village.ownerId, damage, random);
  }

  // ── Glisser-déposer sur le Serponchju (ajout du concepteur du 1er décembre 2026) ──────────────────────────────
  // Dans sa propre région : tâche Chasse, ce Serponchju en premier. Dans la région adverse : Attaque en Archer,
  // ce Serponchju en premier, puis le comportement d'attaque habituel (troupes à portée, puis village).
  function dropOrder(state, playerId, serponchjuId) {
    const animal = (state.serponchjus || []).find(item => item.id === serponchjuId && item.hp > 0);
    if (!animal || !state.players[playerId]) return null;
    const own = regionOf(animal) === playerId;
    return { id: animal.id, variant: animal.variant, lane: animal.lanePosition, own,
      mission: own ? "chasse" : "attaque", choice: own ? null : "chasseur" };
  }

  // L'habitant a déjà cet ordre : seule la cible change.
  function sameOrder(resident, order) {
    return (resident.pendingMission || resident.mission) === order.mission &&
      (resident.pendingProfession || resident.profession || "habitant") === E.Economy.professionForMission(resident, order.mission, order.choice);
  }

  // Cible gardée jusqu'à l'exécution de l'ordre : retour au village d'abord (completeRecall la reprend),
  // Archer déployé, ou habitant à la tâche Chasse.
  function aim(state, resident, serponchjuId, mission) {
    if (resident.pendingMission) { resident.pendingSerponchju = serponchjuId; return; }
    if (mission !== "attaque") { resident.serponchjuTarget = serponchjuId; return; }
    const unit = resident.unitId && state.units.find(entry => entry.id === resident.unitId && entry.hp > 0);
    if (unit) unit.serponchjuTarget = serponchjuId;
  }

  function command(state, playerId, lane, residentId, order) {
    const resident = E.Economy.getResident(state, playerId, lane, residentId);
    if (!resident || !order || order.lane !== lane) return false;
    if (sameOrder(resident, order)) {
      if (state.phase !== "running" || state.paused) return false;
    } else if (!E.Economy.assignResidentMission(state, playerId, lane, residentId, order.mission, order.choice)) return false;
    aim(state, resident, order.id, order.mission);
    return true;
  }

  // Archer en attaque lancé sur un Serponchju de la région adverse de sa colonne.
  function unitTarget(state, unit) {
    const id = unit.serponchjuTarget;
    if (!id) return null;
    const animal = (state.serponchjus || []).find(item => item.id === id && item.hp > 0);
    const valid = animal && unit.hp > 0 && unit.stance === "attack" && !unit.returningToVillage && unit.profession === "chasseur" &&
      regionOf(animal) !== unit.ownerId && animal.lanePosition === unit.lane && Math.abs(unit.lanePosition - unit.lane) < 1e-3;
    if (!valid) { delete unit.serponchjuTarget; return null; }
    return animal;
  }

  function strike(state, unit, animal, damage, random = Math.random) {
    if (!animal || unitTarget(state, unit) !== animal) return false;
    unit.visualAttackTarget = shotTarget(animal);
    return wound(state, animal, unit.ownerId, damage, random);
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

  E.Serponchju = { update, spawn, walk, dry, regionOf, hunt, hit, strike, unitTarget, dropOrder, sameOrder, aim, command,
    claimStars, visibleRewards };
}());
