(function () {
  "use strict";

  const E = window.Eredita;

  function buildQuote(state, playerId, lane, type) {
    const player = state.players[playerId];
    const village = player?.villages[lane];
    const config = E.Config.building;
    if (!village || !config.types.includes(type)) return null;
    const discount = E.CompetenceMatch?.bonus(village, "constructionDiscount") || 0;
    const gold = E.CompetenceMatch?.discounted(config.T1.gold, discount) ?? config.T1.gold;
    const hp = config.T1.hp + (E.CompetenceMatch?.bonus(village, "buildingHp") || 0);
    let reason = null;
    if (state.phase !== 'running') reason = 'Partie inactive';
    else if (state.paused) reason = 'Partie en pause';
    else if (village.destroyed) reason = 'Village détruit';
    else if (E.MythologyEffects?.isBurned(state, village)) reason = 'Terrain brûlé';
    else if (village.buildings.filter(b => b.type === type).length >= config.maxPerType) reason = 'Déjà construit dans ce village';
    else if (village.buildings.length >= config.slots) reason = `Limite de ${config.slots} bâtiments atteinte`;
    else if (player.gold < gold) reason = 'Or insuffisant';
    return { type, level: 1, gold, hp, allowed: !reason, reason };
  }

  function buildT1(state, playerId, lane, type) {
    const quote = buildQuote(state, playerId, lane, type);
    if (!quote?.allowed) return false;
    const player = state.players[playerId], village = player.villages[lane];
    player.gold -= quote.gold;
    village.buildings.push({ type, level: 1, hpBonus: quote.hp });
    village.maxHp += quote.hp;
    village.hp += quote.hp;
    updateArtisanatBonuses(state);
    return true;
  }

  function has(village, type) {
    return village.buildings.some((building) => building.type === type);
  }

  function upgradeQuote(state, playerId, lane, index, resource) {
    const player = state.players[playerId];
    const village = player && player.villages[lane];
    const target = index === "village" ? village : village && village.buildings[index];
    if (!target || target.level >= 3) return null;
    const level = target.level + 1;
    const isVillage = index === "village";
    const cost = isVillage ? { gold: E.Config.villageUpgradeGold[level], resourceAmount: 0 } : E.Config.building[`T${level}`];
    const resourceType = cost.resourceType || (E.Config.buildingUpgradeResourceChoice ? resource : null);
    const affordable = player.gold >= cost.gold && (!cost.resourceAmount ||
      (E.Config.resources.includes(resourceType) && village.resources[resourceType] >= cost.resourceAmount));
    return { level, gold: cost.gold, resourceAmount: cost.resourceAmount, resourceType,
      allowed: state.phase === "running" && !state.paused && !village.destroyed && affordable };
  }

  function upgrade(state, playerId, lane, index, resource) {
    const quote = upgradeQuote(state, playerId, lane, index, resource);
    if (!quote || !quote.allowed) return false;
    const player = state.players[playerId];
    const village = player.villages[lane];
    player.gold -= quote.gold;
    if (quote.resourceAmount) village.resources[quote.resourceType] -= quote.resourceAmount;
    let addedHp;
    if (index === "village") {
      const next = E.Config.village[`T${quote.level}`];
      addedHp = next.hp - E.Config.village[`T${village.level}`].hp;
      village.level = quote.level;
      village.populationMax = next.populationMax;
    } else {
      const building = village.buildings[index];
      const nextHp = E.Config.building[`T${quote.level}`].hp + (E.CompetenceMatch?.bonus(village, "buildingHp") || 0);
      addedHp = nextHp - building.hpBonus;
      building.level = quote.level;
      building.hpBonus = nextHp;
    }
    village.maxHp += addedHp;
    village.hp += addedHp;
    updateArtisanatBonuses(state);
    return true;
  }

  // Le bonus appartient aux bâtiments ; il reste indépendant des renforts.
  function updateArtisanatBonuses(state) {
    for (const unit of state.units) {
      if (unit.hp <= 0 || unit.isLegend || unit.animalType || ["chien", "sanglier"].includes(unit.role)) continue;
      const village = state.players[unit.ownerId]?.villages[unit.lane];
      const active = village && !village.destroyed && has(village, "artisanat");
      const bonus = E.CompetenceMatch?.artisanBonus(village) ?? E.Config.building.artisanatBonus;
      const multiplier = unit.mythologyStatMultiplier || 1;
      const hpBonus = active ? bonus.hp * multiplier : 0;
      const damageBonus = active ? bonus.damage * multiplier : 0;
      const difference = hpBonus - (unit.artisanatHpBonus || 0);
      const damageDifference = damageBonus - (unit.artisanatDamageBonus || 0);
      if (!difference && !damageDifference) continue;
      // Conserver les dégâts déjà subis lors de l'entrée/sortie de la colonne.
      unit.maxHp += difference;
      unit.hp = Math.max(0, Math.min(unit.maxHp, unit.hp + difference));
      unit.damage += damageDifference;
      unit.artisanatHpBonus = hpBonus;
      unit.artisanatDamageBonus = damageBonus;
    }
  }

  E.Buildings = { buildQuote, buildT1, has, upgradeQuote, upgrade, updateArtisanatBonuses };
}());
