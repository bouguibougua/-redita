// Étoile du destin — logique pure de l’ouverture (sans DOM, sans sauvegarde).
// Utilisable dans le navigateur (Eredita.StarOpeningCore) et dans Node (tests, futur serveur).
// Règles : GAME_DESIGN.md, « Étoile du destin » (26 novembre 2026).
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else (root.Eredita = root.Eredita || {}).StarOpeningCore = api;
}(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  // ---- Configuration ----
  function normalizeConfig(config) {
    const rarities = config.rarities.map((rarity, index) => ({ ...rarity, index }));
    const mythicIndex = rarities.findIndex(rarity => rarity.id === "mythic");
    if (mythicIndex < 0) throw new Error("Rareté mythique absente de la configuration");
    const ladder = rarities.filter(rarity => rarity.id !== "mythic");
    return {
      attemptsPerRarity: config.attemptsPerRarity,
      upgradeChance: config.upgradeChance,
      mythicChance: config.mythicChance,
      rarities, ladder, mythic: rarities[mythicIndex],
      topIndex: ladder.length - 1,
      thresholds: [...config.legendLevelThresholds]
    };
  }

  // ---- Hasard déterministe ----
  // Chaque ouverture reçoit une graine : le tirage du clic n se recalcule à l’identique,
  // donc fermer ou recharger la page ne permet jamais de retenter un clic.
  function mix(seed, salt) {
    let t = (seed ^ Math.imul(salt + 0x9e3779b9, 0x85ebca6b)) >>> 0;
    t = Math.imul(t ^ (t >>> 16), 0x7feb352d); t = Math.imul(t ^ (t >>> 15), 0x846ca68b);
    return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
  }
  const clickRoll = (seed, click) => mix(seed, click * 2 + 1);
  const legendRoll = seed => mix(seed, 0x51ed);
  function newSeed() {
    const crypto = typeof globalThis.crypto?.getRandomValues === "function" ? globalThis.crypto : null;
    if (crypto) return crypto.getRandomValues(new Uint32Array(1))[0];
    return Math.floor(Math.random() * 4294967296) >>> 0;
  }

  // ---- Probabilités : un seul tirage par clic, trois issues exclusives ----
  function outcomeFor(roll, rarityIndex, cfg) {
    if (roll < cfg.mythicChance) return "mythic";
    if (rarityIndex < cfg.topIndex && roll < cfg.mythicChance + cfg.upgradeChance) return "upgrade";
    return "fail";
  }

  // ---- Ouverture ----
  function createOpening(cfg, { id, seed = newSeed(), forced = null } = {}) {
    return { id: String(id || seed.toString(36)), seed: seed >>> 0, rarity: 0, attempts: cfg.attemptsPerRarity,
      clicks: 0, mythic: false, legendId: null, finished: false, history: [], forced };
  }

  // Applique un clic : retourne la nouvelle ouverture et l’étape à animer.
  function resolveClick(opening, cfg, { legendIds = [] } = {}) {
    if (opening.finished) throw new Error("Ouverture déjà terminée");
    const forcedRoll = opening.forced?.rolls?.[opening.clicks];
    const roll = Number.isFinite(forcedRoll) ? forcedRoll : clickRoll(opening.seed, opening.clicks);
    const outcome = outcomeFor(roll, opening.rarity, cfg);
    const next = { ...opening, history: [...opening.history], clicks: opening.clicks + 1 };
    const step = { click: opening.clicks + 1, roll, outcome, rarityBefore: opening.rarity, rarityAfter: opening.rarity, attemptsBefore: opening.attempts };
    if (outcome === "upgrade") {
      next.rarity = opening.rarity + 1;
      next.attempts = cfg.attemptsPerRarity; // les trois tentatives reviennent à chaque amélioration
      step.rarityAfter = next.rarity;
    } else if (outcome === "mythic") {
      next.mythic = true; next.finished = true; next.attempts = 0;
      next.legendId = pickLegend(opening, legendIds);
    } else {
      next.attempts = opening.attempts - 1;
      if (next.attempts <= 0) next.finished = true;
    }
    step.attemptsAfter = next.attempts; step.finished = next.finished; step.legendId = next.legendId;
    next.history.push({ roll, outcome });
    return { opening: next, step };
  }

  // 1 % global, puis une légende parmi toutes, avec la même probabilité pour chacune.
  function pickLegend(opening, legendIds) {
    if (!legendIds.length) return null;
    if (opening.forced?.legendId && legendIds.includes(opening.forced.legendId)) return opening.forced.legendId;
    return legendIds[Math.min(legendIds.length - 1, Math.floor(legendRoll(opening.seed) * legendIds.length))];
  }

  // ---- Récompenses cumulées : chaque rareté traversée rapporte la sienne ----
  function rewards(opening, cfg) {
    const entries = cfg.ladder.slice(0, opening.rarity + 1).map(rarity => ({ rarity: rarity.id, label: rarity.label, color: rarity.color, dust: rarity.dust }));
    return { entries, dust: entries.reduce((sum, entry) => sum + entry.dust, 0), legendId: opening.mythic ? opening.legendId : null,
      finalRarity: opening.mythic ? cfg.mythic.id : cfg.ladder[opening.rarity].id };
  }
  const potentialDust = (rarityIndex, cfg) => cfg.ladder.slice(0, rarityIndex + 1).reduce((sum, rarity) => sum + rarity.dust, 0);

  // ---- Progression des légendes : seuils d’exemplaires cumulés ----
  function legendLevel(copies, thresholds) {
    const count = Math.max(0, Math.floor(copies) || 0);
    const level = thresholds.filter(threshold => count >= threshold).length;
    const max = thresholds.length;
    const previous = level ? thresholds[level - 1] : 0;
    const next = level < max ? thresholds[level] : null;
    return { copies: count, level, maxLevel: max, maxed: level === max, owned: count > 0,
      previousThreshold: previous, nextThreshold: next,
      progress: next === null ? 1 : (count - previous) / (next - previous),
      intoLevel: count - previous, neededForNext: next === null ? 0 : next - previous,
      remaining: next === null ? 0 : next - count,
      // Exemplaires au-delà du niveau maximal : conservés, sans conversion (compensation à définir).
      surplus: Math.max(0, count - thresholds[max - 1]) };
  }
  function addLegendCopy(copies, thresholds) {
    const before = legendLevel(copies, thresholds), after = legendLevel(before.copies + 1, thresholds);
    const mention = !before.owned ? "new" : after.level > before.level ? "level" : "copy";
    return { before, after, mention };
  }

  // ---- Simulateur : n’utilise que des copies en mémoire ----
  function simulate(count, cfg, legendIds, random = Math.random) {
    const endings = Object.fromEntries(cfg.rarities.map(rarity => [rarity.id, 0]));
    const legends = Object.fromEntries(legendIds.map(id => [id, 0]));
    let clicks = 0, dust = 0, legendCount = 0;
    for (let n = 0; n < count; n += 1) {
      let rarity = 0, attempts = cfg.attemptsPerRarity, mythic = false;
      while (attempts > 0 && !mythic) {
        clicks += 1;
        const outcome = outcomeFor(random(), rarity, cfg);
        if (outcome === "mythic") mythic = true;
        else if (outcome === "upgrade") { rarity += 1; attempts = cfg.attemptsPerRarity; }
        else attempts -= 1;
      }
      dust += potentialDust(rarity, cfg);
      if (mythic) {
        endings.mythic += 1; legendCount += 1;
        if (legendIds.length) legends[legendIds[Math.floor(random() * legendIds.length)]] += 1;
      } else endings[cfg.ladder[rarity].id] += 1;
    }
    return { count, endings, endingRates: Object.fromEntries(Object.entries(endings).map(([id, value]) => [id, count ? value / count : 0])),
      legendCount, legendRate: count ? legendCount / count : 0, averageClicks: count ? clicks / count : 0,
      averageDust: count ? dust / count : 0, totalDust: dust, legends };
  }

  // Probabilité exacte d’obtenir une légende par ouverture (chaîne de Markov), pour contrôler le simulateur.
  function exactLegendRate(cfg) {
    const memo = new Map();
    const p = (rarity, attempts) => {
      if (attempts === 0) return 0;
      const key = rarity * 10 + attempts;
      if (memo.has(key)) return memo.get(key);
      // Parts réelles des trois issues (un seul tirage : rouge, puis amélioration, puis échec), bornées à 100 %.
      const mythic = Math.min(1, Math.max(0, cfg.mythicChance));
      const up = rarity < cfg.topIndex ? Math.max(0, Math.min(cfg.upgradeChance, 1 - mythic)) : 0;
      const fail = Math.max(0, 1 - mythic - up);
      const value = mythic + (up ? up * p(rarity + 1, cfg.attemptsPerRarity) : 0) + (fail ? fail * p(rarity, attempts - 1) : 0);
      memo.set(key, value); return value;
    };
    return p(0, cfg.attemptsPerRarity);
  }

  return { normalizeConfig, outcomeFor, createOpening, resolveClick, rewards, potentialDust, legendLevel, addLegendCopy,
    simulate, exactLegendRate, newSeed, clickRoll };
}));
