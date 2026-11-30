// Niveaux des légendes en partie (décisions du concepteur du 29 novembre 2026, GAME_DESIGN.md §96).
// - La collection (Étoile du destin) donne un niveau à chaque légende : 1, 2, 5, 10 exemplaires → niveaux 1 à 4.
// - Chaque niveau renforce les chiffres du pouvoir (PV, dégâts, durée, nombre…) : Config.legendLevels.powerBonus.
// - En partie, le cristal ne propose que les légendes de la collection du joueur (légendes de départ comprises).
// Solo : Rouge = profil du joueur, Bleu = IA (catalogue complet, niveau de base). Local : les deux camps = profil.
// En ligne : l’hôte applique son profil à Rouge et la collection envoyée par l’invité à Bleu.
(function () {
  "use strict";
  const E = window.Eredita = window.Eredita || {};
  const settings = () => E.Config.legendLevels || {};
  const thresholds = () => E.Config.starOpening?.legendLevelThresholds || [1, 2, 5, 10];
  const knownIds = () => new Set((E.Mythology?.all || []).map(legend => legend.id));

  function levelOf(copies) {
    const count = Math.max(0, Math.floor(copies) || 0);
    return thresholds().filter(threshold => count >= threshold).length;
  }
  // Bonus de puissance d’un niveau (0 : non obtenue ou IA, 1 : base).
  function bonusFor(level) {
    const list = settings().powerBonus || [];
    const value = list[Math.max(0, Math.min(level, list.length - 1))];
    return Number.isFinite(value) && value > 0 ? value : 0;
  }
  // Collection reçue d’un invité : identifiants connus et nombres entiers seulement.
  function normalize(entries) {
    const known = knownIds(), collection = {};
    if (!Array.isArray(entries)) return collection;
    for (const entry of entries.slice(0, 64)) {
      if (!Array.isArray(entry)) continue;
      const [id, copies] = entry;
      if (known.has(id) && Number.isSafeInteger(copies) && copies > 0 && copies <= 9999) collection[id] = copies;
    }
    return collection;
  }
  const profileCollection = () => E.StarProfile?.snapshot().collection || {};
  const collectionEntries = () => Object.entries(profileCollection());
  function apply(player, collection) {
    player.legendLevels = Object.fromEntries(Object.entries(collection)
      .map(([id, copies]) => [id, levelOf(copies)]).filter(([, level]) => level > 0));
    player.legendPool = Object.keys(player.legendLevels);
  }
  function clear(player) { delete player.legendLevels; delete player.legendPool; }
  function start(state, mode) {
    if (!["solo", "local", "host"].includes(mode)) return;
    const own = profileCollection();
    for (const [id, player] of Object.entries(state.players)) {
      if (id === "red" || mode === "local") apply(player, own);
      // Invité d’une version sans collection : aucune restriction plutôt qu’aucune légende.
      else if (mode === "host" && player.legendCollectionOffer) apply(player, player.legendCollectionOffer);
      else clear(player);
    }
  }
  const level = (state, playerId, legendId) => state?.players?.[playerId]?.legendLevels?.[legendId] || 0;
  const factor = (state, playerId, legendId) => 1 + bonusFor(level(state, playerId, legendId));
  // Chiffres du pouvoir renforcés : « round » (entier), « decimal » (un chiffre après la virgule),
  // « bonus » (seule la partie au-dessus de 1 grandit : ×1,25 → ×1,325 à +30 %).
  function scale(value, ratio, mode) {
    if (!Number.isFinite(value)) return value;
    if (mode === "bonus") return Math.round((1 + (value - 1) * ratio) * 1000) / 1000;
    if (mode === "decimal") return Math.round(value * ratio * 10) / 10;
    return Math.max(1, Math.round(value * ratio));
  }
  function powers(base, legendId, ratio) {
    const keys = settings().scaledParameters?.[legendId];
    if (!keys || !(ratio > 1)) return base;
    const scaled = { ...base };
    for (const [key, mode] of Object.entries(keys)) if (Object.hasOwn(base, key)) scaled[key] = scale(base[key], ratio, mode);
    return scaled;
  }
  // Niveau affiché au joueur de cet appareil (bibliothèque, cartes de choix, récompenses).
  const profileLevel = legendId => levelOf(profileCollection()[legendId] || 0);
  const boosted = legendId => Boolean(Object.keys(settings().scaledParameters?.[legendId] || {}).length);

  // « puissance +10 % » pour une légende renforcée à ce niveau, sinon chaîne vide.
  function powerLabel(legendId, level) {
    const bonus = bonusFor(level);
    return bonus > 0 && boosted(legendId) ? `puissance +${Math.round(bonus * 100)}\u00a0%` : "";
  }
  E.LegendLevels = Object.freeze({ levelOf, bonusFor, normalize, start, level, factor, powers, scale, profileLevel, boosted, powerLabel, collectionEntries });
}());
