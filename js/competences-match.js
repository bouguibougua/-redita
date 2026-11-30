(function () {
  "use strict";

  const E = window.Eredita;
  // Chaque effet branché lit les valeurs du rang dans le catalogue.
  const effects = {
    "0-0": ["troopDamage"], "0-1": ["residentHp"], "0-2": ["residentSpeed"], "0-3": ["criticalChance"],
    "0-4": ["dogStats"], "0-5": ["boarStats"], "0-7": ["firstHitRatio"], "0-8": ["legendAttackWeight"],
    "0-9": ["archerRange"], "0-10": ["ravagerSpeed"], "0-11": ["artisanHp", "artisanDamage"], "0-15": ["rage", "rageMaxStacks"],
    "1-0": ["buildingHp"], "1-1": ["rampartHp"], "1-2": ["cropHp"], "1-3": ["survivalChance"], "1-4": ["defenderLimit"],
    "1-7": ["lastStandReduction", "lastStandThreshold"], "1-11": ["towerInterval", "towerDamage"],
    "1-8": ["legendDefenseWeight"], "1-9": ["economicThorns"], "1-13": ["leatherChance"], "1-15": ["villageRepair"],
    "2-3": ["openingHarvestDuration"], "2-5": ["heritageHeal"], "2-6": ["healOnKill"], "2-8": ["legendEnchantmentWeight"],
    "2-9": ["idleHealing", "idleHealingInterval"], "2-11": ["legendIntervalReduction"], "2-12": ["reincarnationDust"],
    "3-0": ["cropYield"], "3-1": ["livestockYield"], "3-2": ["huntBonusMin", "huntBonusMax"], "3-4": ["cropDiscount"],
    "3-5": ["enclosureDiscount"], "3-7": ["shopDiscount"], "3-8": ["legendUtilityWeight"], "3-9": ["donkeyMultiplier"],
    "3-10": ["saleBonus"], "3-11": ["constructionDiscount"],
    // Tacticien : temps de recharge en secondes entre deux transferts d’habitant (glisser-déposer vers une autre colonne).
    "3-13": ["transferCooldown"]
  };

  function bonusValues(loadout) {
    const bonuses = {};
    for (const skill of competenceSkills) {
      const stats = effects[skill.id];
      const rank = loadout[skill.id];
      if (!rank || !stats) continue;
      const values = skill.bonuses[rank - 1].match(/\d+(?:[,.]\d+)?\s*%?/g) || [];
      if (values.length !== stats.length) continue;
      stats.forEach((key, i) => {
        const text = values[i].trim();
        const value = parseFloat(text.replace(",", "."));
        bonuses[key] = text.endsWith("%") ? value / 100 : value;
      });
    }
    return bonuses;
  }

  function playerLoadout() {
    return E.CompetenceProfile.equippedLevels(E.CompetenceProfile.read(), competenceSkills);
  }

  function networkLoadout(loadout) {
    return E.CompetenceProfile.normalizeEquipment(loadout, competenceSkills);
  }

  function start(state, mode) {
    if (!["solo", "local", "host"].includes(mode)) return;
    // Identifiant de partie : les récompenses (Réincarnation) ne sont créditées qu'une fois par village et par partie.
    state.competenceMatchId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    state.competenceProjectiles = [];
    const equipped = playerLoadout();
    for (const [id, player] of Object.entries(state.players)) {
      const loadout = id === "red" || mode === "local" ? equipped : player.competenceLoadout || {};
      const bonuses = bonusValues(loadout);
      if (!Object.keys(bonuses).length) continue;
      player.competenceBonuses = bonuses;
      for (const village of player.villages) {
        village.competenceBonuses = bonuses;
        const extraHp = bonuses.rampartHp || 0;
        village.maxHp += extraHp;
        village.hp += extraHp;
        // Défense à distance : la tour existe dès le lancement, une par village.
        if (bonuses.towerInterval > 0) village.competenceTower = { cooldown: 0, shots: 0, targetId: null };
      }
      if (bonuses.leatherChance && Math.random() < bonuses.leatherChance && player.villages.length) {
        const village = player.villages[Math.floor(Math.random() * player.villages.length)];
        village.equipment.armor = "cuir";
        village.residents.forEach(resident => E.Equipment.applyVillage(village, resident));
      }
    }
  }

  const bonus = (village, key) => village?.competenceBonuses?.[key] || 0;
  const discounted = (price, discount) => discount ? Math.round(price * (1 - discount) * 100) / 100 : price;
  const shopGold = (village, price) => discounted(price, bonus(village, "shopDiscount"));

  function artisanBonus(village) {
    const level = village?.destroyed ? 0 : village?.buildings.find(building => building.type === "artisanat")?.level || 0;
    if (!level) return { hp: 0, damage: 0 };
    return {
      hp: E.Config.building.artisanatBonus.hp + level * bonus(village, "artisanHp"),
      damage: E.Config.building.artisanatBonus.damage + level * bonus(village, "artisanDamage")
    };
  }

  function harvestMultiplier(state, village) {
    const duration = bonus(village, "openingHarvestDuration");
    const opening = !state.preparationRemaining && state.elapsed < duration;
    return (1 + bonus(village, "cropYield")) * (opening ? 1 + E.Config.competences.openingHarvestBonus : 1);
  }

  function damageVillage(state, village) {
    if (bonus(village, "villageRepair")) village.competenceLastDamage = state.elapsed;
  }

  function repairVillages(state, delta) {
    if (state.phase !== "running") return;
    for (const player of Object.values(state.players)) {
      for (const village of player.villages) {
        const rate = bonus(village, "villageRepair");
        if (!rate || village.destroyed || village.hp >= village.maxHp || village.competenceLastDamage === undefined) continue;
        const timeSince = state.elapsed - village.competenceLastDamage;
        const duration = Math.min(delta, Math.max(0, timeSince - E.Config.competences.villageRepairDelay));
        village.hp = Math.min(village.maxHp, village.hp + rate * duration);
      }
    }
  }

  const enemyOf = ownerId => ownerId === "red" ? "blue" : "red";
  const round = value => Math.round(value * 1e6) / 1e6;
  function pushEffect(state, effect) {
    state.nextVisualEffectId ||= 1;
    state.competenceEffects = [...(state.competenceEffects || []), { id: state.nextVisualEffectId++, at: state.elapsed, ...effect }].slice(-24);
  }

  // DEF-08 Last Stand : PV actuels strictement sous le seuil → dégâts reçus × (1 − réduction).
  // Appelé avant la vérification de mort et avant Immortel.
  function incomingDamage(state, target, amount) {
    if (!target?.residentId || target.isLegend || !(amount > 0)) return amount;
    const village = state.players[target.ownerId]?.villages[target.originLane];
    const reduction = bonus(village, "lastStandReduction"), threshold = bonus(village, "lastStandThreshold");
    return reduction && target.hp < target.maxHp * threshold ? round(amount * (1 - reduction)) : amount;
  }

  // BEN-03 Chasse + : entier aléatoire entre les bornes du rang, bornes comprises (tirage de l'hôte).
  function huntBonus(village, random = Math.random) {
    const max = bonus(village, "huntBonusMax");
    if (!max) return 0;
    const min = bonus(village, "huntBonusMin");
    return min + Math.floor(random() * (max - min + 1));
  }

  // DEF-05 Défenseur : limite propre à chaque village ; une place se libère dès que la tâche change ou à la mort.
  const defenderLimit = village => village && !village.destroyed ? bonus(village, "defenderLimit") : 0;
  const defenders = (village, exceptId) => (village?.residents || []).filter(resident => resident.id !== exceptId &&
    (resident.pendingMission || resident.mission) === "defenseur");
  const canAddDefender = (village, residentId) => defenders(village, residentId).length < defenderLimit(village);
  function defenderPost(state, village, residentId) {
    const cfg = E.Config.competences, sign = village.ownerId === "red" ? 1 : -1;
    const list = defenders(village).filter(resident => resident.mission === "defenseur");
    const index = Math.max(0, list.findIndex(resident => resident.id === residentId));
    const count = Math.max(1, Math.min(list.length, defenderLimit(village)) || 1);
    const z = sign * (-E.Config.villagePresentation.regionCenter + cfg.defenderPostDepth);
    return { lanePosition: village.lane, terrainOffset: (index - (count - 1) / 2) * cfg.defenderPostSpacing, position: E.Board.combatPosition(z) };
  }
  // Territoire d'un village : sa moitié de colonne, sur la largeur de sa région.
  function inTerritory(village, point) {
    const half = E.Config.movement.columnLength / 2;
    return (village.ownerId === "red" ? point.position <= half : point.position >= half) && Math.abs(point.lanePosition - village.lane) <= .5;
  }

  // MAL-06 Héritage : soin unique des habitants alliés vivants dans un rayon d'une largeur de champ.
  const heritageRadius = () => 2 * E.Config.economicHitboxes.cropRadius * E.Config.competences.heritageRadiusFieldWidths;
  function heritage(state, unit) {
    if (!unit?.residentId || unit.isLegend) return null;
    const heal = bonus(state.players[unit.ownerId]?.villages[unit.originLane], "heritageHeal");
    if (!heal) return null;
    const origin = { position: unit.position, lanePosition: unit.lanePosition, terrainOffset: unit.terrainOffset || 0 };
    const radius = heritageRadius(), healed = [];
    for (const other of state.units) {
      if (other === unit || other.ownerId !== unit.ownerId || !(other.hp > 0) || !other.residentId || other.isLegend) continue;
      if (E.CharacterAI.distance(state, origin, other) > radius) continue;
      const hp = Math.min(other.maxHp, other.hp + heal);
      healed.push({ key: "unit-" + other.id, amount: hp - other.hp }); other.hp = hp;
    }
    for (const village of state.players[unit.ownerId].villages) {
      if (village.destroyed) continue;
      for (const resident of village.residents) {
        if (resident.unitId || resident.isLegend) continue;
        const stats = E.Economy.residentStats(state, village, resident);
        if (!(stats.hp > 0) || E.CharacterAI.distance(state, origin, E.CharacterAI.residentPoint(state, village, resident)) > radius) continue;
        const hp = Math.min(stats.maxHp, stats.hp + heal);
        if (hp >= stats.maxHp) delete resident.combatHealthRatio; else resident.combatHealthRatio = hp / stats.maxHp;
        healed.push({ key: `resident-${unit.ownerId}-${resident.id}`, amount: hp - stats.hp });
      }
    }
    pushEffect(state, { kind: "heritage", ownerId: unit.ownerId, ...origin, radius, heal,
      healed: healed.filter(entry => entry.amount > 0).map(entry => entry.key) });
    return healed;
  }

  // DEF-12 Défense à distance : tour derrière les remparts, portée calculée sur les emplacements théoriques des champs.
  function towerLayout(state, village) {
    const cfg = E.Config.competences, presentation = E.Config.villagePresentation, sign = village.ownerId === "red" ? 1 : -1;
    const [x, depth] = cfg.towerPosition, width = E.Board.widthScale(state), laneX = village.lane * E.Config.board.laneSpacing;
    const slots = village.slots.length === 2 ? presentation.slotsTwo : presentation.slotsFour;
    // Rangées de champs de la plus proche du village à la plus lointaine (repère local du village).
    const rows = [...new Set(slots.map(([, z]) => z))].sort((a, b) => a - b);
    const row = rows[Math.min(cfg.towerFieldRow, rows.length) - 1];
    const reach = Math.max(...slots.filter(([, z]) => z === row).map(([slotX, z]) => Math.hypot((slotX - sign * x) * width, z - depth)));
    return { lane: village.lane, x: (laneX + sign * x) * width, z: sign * (-presentation.regionCenter + depth),
      offset: sign * x, row, fieldReach: reach + E.Config.economicHitboxes.cropRadius,
      range: reach + E.Config.economicHitboxes.cropRadius + cfg.towerRangeMargin };
  }
  function towerDistance(state, layout, point) {
    const p = E.CharacterAI.world(state, point);
    return Math.hypot(p.x - layout.x, p.z - layout.z);
  }
  function towerTarget(state, village, layout) {
    return state.units.filter(unit => unit.ownerId !== village.ownerId && unit.hp > 0 && towerDistance(state, layout, unit) <= layout.range)
      .sort((a, b) => towerDistance(state, layout, a) - towerDistance(state, layout, b) || String(a.id).localeCompare(String(b.id)))[0] || null;
  }
  // Appelé par le combat : cadence, tir sur cible valide uniquement, impact différé dans la file de dégâts commune.
  function updateTowers(state, delta, events) {
    state.competenceProjectiles ||= [];
    for (const shot of state.competenceProjectiles) {
      const target = state.units.find(unit => unit.id === shot.targetId && unit.hp > 0);
      if (!target) { shot.remaining = 0; continue; }
      shot.target = { position: target.position, lanePosition: target.lanePosition, terrainOffset: target.terrainOffset || 0 };
      shot.remaining -= delta;
      if (shot.remaining <= 1e-9) events.push({ type: "unit", target, amount: shot.damage, tower: true });
    }
    state.competenceProjectiles = state.competenceProjectiles.filter(shot => shot.remaining > 1e-9);
    for (const player of Object.values(state.players)) {
      for (const village of player.villages) {
        const tower = village.competenceTower;
        if (!tower || village.destroyed) continue;
        tower.cooldown = Math.max(0, tower.cooldown - delta);
        if (tower.cooldown > 1e-9) continue;
        const layout = towerLayout(state, village), target = towerTarget(state, village, layout);
        if (!target) continue;
        const cfg = E.Config.competences, distance = towerDistance(state, layout, target);
        const duration = Math.max(cfg.towerArrowMinFlight, distance / cfg.towerArrowSpeed);
        state.nextVisualEffectId ||= 1;
        state.competenceProjectiles.push({ id: state.nextVisualEffectId++, ownerId: village.ownerId, lane: village.lane, targetId: target.id,
          from: { x: layout.x, z: layout.z }, target: { position: target.position, lanePosition: target.lanePosition, terrainOffset: target.terrainOffset || 0 },
          duration, remaining: duration, damage: bonus(village, "towerDamage") });
        tower.cooldown = bonus(village, "towerInterval");
        tower.shots += 1; tower.targetId = target.id;
      }
    }
  }

  // MAL-13 Réincarnation : récompense neutre unique par village adverse détruit, enregistrée par l'autorité de la partie.
  function onVillageDestroyed(state, village) {
    const opponent = state.players[enemyOf(village.ownerId)];
    const amount = opponent?.competenceBonuses?.reincarnationDust;
    if (!amount) return null;
    opponent.competenceRewards ||= [];
    if (opponent.competenceRewards.some(reward => reward.villageId === village.id)) return null;
    const reward = { key: `${state.competenceMatchId || "partie"}:reincarnation:${village.id}`, skill: "2-12",
      villageId: village.id, lane: village.lane, amount: Math.round(amount) };
    opponent.competenceRewards.push(reward);
    state.logs?.unshift(`Réincarnation : ${opponent.name} gagne ${reward.amount} poussières d’étoiles neutres.`);
    return reward;
  }
  // Chaque client crédite son propre profil une seule fois par récompense (reconnexion comprise).
  function claimRewards(state, playerIds) {
    const rewards = playerIds.flatMap(id => state.players[id]?.competenceRewards || []);
    return rewards.length ? E.CompetenceProfile.creditRewards(rewards) : [];
  }

  E.CompetenceMatch = {
    effects, start, playerLoadout, networkLoadout, bonus, discounted, shopGold, artisanBonus,
    harvestMultiplier, damageVillage, repairVillages,
    incomingDamage, huntBonus, defenderLimit, defenders, canAddDefender, defenderPost, inTerritory,
    heritageRadius, heritage, towerLayout, towerDistance, updateTowers, onVillageDestroyed, claimRewards
  };
}());
