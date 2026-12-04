(function () {
  'use strict';
  const E = window.Eredita;
  const copy = value => JSON.parse(JSON.stringify(value));
  const weightKey = {
    attaque: 'legendAttackWeight', defense: 'legendDefenseWeight',
    enchantement: 'legendEnchantmentWeight', 'ressource-utilitaire': 'legendUtilityWeight'
  };
  function newEpoch() {
    return typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
  function activatable(legend) {
    if (legend?.gameplay.status !== 'confirmed' || !E.Mythology.categories.includes(legend.gameplay.category) ||
      !legend.gameplay.description || legend.implementation.status !== 'implemented' || !E.MythologyEffects.getBinding(legend.id)) return false;
    const parameters = E.Mythology.getGameplay(legend.id)?.parameters;
    const configured = value => value !== null && value !== undefined &&
      (typeof value === 'number' ? Number.isFinite(value) : typeof value === 'object' ? Object.values(value).every(configured) : true);
    return Boolean(parameters && typeof parameters === 'object' && Object.keys(parameters).length && configured(parameters));
  }
  // Stock privé indépendant des snapshots de la simulation. Même autorité en local et sur le relais.
  // scripted (tutoriel, 3 décembre 2026) : aucune proposition automatique ni bonus ; seules les offres imposées par
  // offer() arrivent, et une même légende peut être reprise.
  function createAuthority({ random = Math.random, unlimitedDraws = false, scripted = false, includeUnconfigured = E.Config.reinforcements.development.includeUnconfigured,
    log = value => { if (E.Config.reinforcements.development.logs) console.debug('[renforts]', value); } } = {}) {
    const cfg = E.Config.reinforcements;
    if (cfg.pendingPolicy !== 'fifo') throw new TypeError('Politique de proposition non prise en charge : ' + cfg.pendingPolicy);
    if (!Number.isFinite(cfg.intervalSeconds) || cfg.intervalSeconds <= 0) throw new TypeError('Intervalle de renfort invalide');
    let epoch = null, phase = 'setup', paused = false, elapsed = 0, revision = 0;
    let players;
    const unavailableDue = new Map();
    const seenBonusDraws = new Set();
    function reset(nextEpoch = null) {
      epoch = nextEpoch; phase = 'setup'; paused = false; elapsed = 0; revision++;
      players = Object.fromEntries(['red', 'blue'].map(id => [id, { nextAt: 0, sequence: 0, placementAttempt: 0, queue: [], selections: [] }]));
      unavailableDue.clear();
      seenBonusDraws.clear();
    }
    reset();
    function available(player) {
      const chosen = unlimitedDraws ? null : new Set(player.selections.map(item => item.legendId));
      // Collection du joueur (décision du 29 novembre 2026) : seules ses légendes sortent du cristal.
      // Sans collection connue (IA, tutoriel, ancienne version) : tout le catalogue.
      const owned = Array.isArray(player.pool) ? new Set(player.pool) : null;
      return E.Mythology.all.filter(item => !chosen?.has(item.id) && (!owned || owned.has(item.id)) && (includeUnconfigured || activatable(item)));
    }
    function draw(pool, size = 2, bonuses = {}) {
      const remaining = pool.map(item => {
        const extra = bonuses[weightKey[item.gameplay.category]];
        return { id: item.id, weight: Number.isFinite(extra) && extra > 0 ? 1 + extra : 1 };
      });
      const ids = [];
      while (remaining.length && ids.length < size) {
        const total = remaining.reduce((sum, item) => sum + item.weight, 0);
        let drawPoint = Math.max(0, random() * total);
        let index = 0;
        while (index < remaining.length - 1 && drawPoint >= remaining[index].weight) drawPoint -= remaining[index++].weight;
        ids.push(remaining.splice(index, 1)[0].id);
      }
      return ids;
    }
    function appendOffer(player, playerId, pool, availableAt) {
      const ids = draw(pool, 2, player.bonuses);
      player.queue.push({ id: `${epoch}:${playerId}:${++player.sequence}`, legendIds: ids, availableAt,
        developmentOnly: ids.some(id => !activatable(E.Mythology.get(id))) });
    }
    function repairQueue(player) {
      const pool = available(player), allowed = new Set(pool.map(item => item.id));
      player.queue = player.queue.flatMap(offer => {
        const ids = offer.legendIds.filter(id => allowed.has(id));
        const replacements = draw(pool.filter(item => !ids.includes(item.id)), 2 - ids.length, player.bonuses);
        const legendIds = [...ids, ...replacements];
        return legendIds.length ? [{ ...offer, legendIds,
          developmentOnly: legendIds.some(id => !activatable(E.Mythology.get(id))) }] : [];
      });
    }
    function sync(state) {
      if (!state || !['setup', 'running', 'ended'].includes(state.phase) || !Number.isFinite(state.elapsed) || state.elapsed < 0) return false;
      if (state.phase === 'setup') {
        if (epoch !== null) { reset(); return true; }
        return false;
      }
      if (typeof state.reinforcementEpoch !== 'string' || state.reinforcementEpoch.length > 100 || !state.reinforcementEpoch) return false;
      if (epoch !== state.reinforcementEpoch) {
        if (epoch !== null || state.phase !== 'running') return false; // Le nouveau match doit passer par la préparation initiale.
        reset(state.reinforcementEpoch);
      }
      if (phase === 'ended' && state.phase !== 'ended') return false;
      if (state.elapsed < elapsed) return false; // Une répétition ou un recul du snapshot ne réarme pas les échéances.
      if (phase !== state.phase || paused !== Boolean(state.paused)) revision++;
      phase = state.phase; paused = Boolean(state.paused); elapsed = state.elapsed;
      if (phase !== 'running' || paused || scripted) return false;
      let changed = false;
      for (const [playerId, player] of Object.entries(players)) {
        player.bonuses = state.players?.[playerId]?.competenceBonuses;
        player.pool = state.players?.[playerId]?.legendPool;
        player.fullettuCount = E.MythologyEffects.fullettuCount(state, playerId);
        if (unlimitedDraws ? player.queue.length > 0 : elapsed < player.nextAt) continue;
        const pool = available(player);
        if (!pool.length) {
          if (unavailableDue.get(playerId) !== player.nextAt) {
            log({ reason: player.selections.length ? 'legend-pool-exhausted' : 'not-enough-configured-legends', playerId, due: player.nextAt });
            unavailableDue.set(playerId, player.nextAt);
          }
          continue; // Garder l’échéance à traiter : aucune proposition n’est perdue si les données sont réparées.
        }
        unavailableDue.delete(playerId);
        const reduction = player.bonuses?.legendIntervalReduction;
        const interval = Number.isFinite(reduction) && reduction > 0 && reduction < cfg.intervalSeconds ? cfg.intervalSeconds - reduction : cfg.intervalSeconds;
        const count = unlimitedDraws ? 1 : Math.floor((elapsed - player.nextAt) / interval) + 1;
        for (let i = 0; i < count; i++) {
          appendOffer(player, playerId, pool, unlimitedDraws ? elapsed : player.nextAt);
          if (!unlimitedDraws) player.nextAt += interval;
        }
        changed = true; revision++;
      }
      for (const reward of Array.isArray(state.serponchjuRewards) ? state.serponchjuRewards : []) {
        if (reward?.kind !== 'legend' || !Object.hasOwn(players, reward.ownerId) || !Number.isSafeInteger(reward.id) || reward.id <= 0 ||
            !Number.isFinite(reward.elapsed) || reward.elapsed < 0 || reward.elapsed > elapsed || seenBonusDraws.has(reward.id)) continue;
        seenBonusDraws.add(reward.id);
        const player = players[reward.ownerId];
        const pool = available(player);
        if (!pool.length) continue;
        appendOffer(player, reward.ownerId, pool, reward.elapsed);
        changed = true; revision++;
      }
      return changed;
    }
    // Offre imposée (tutoriel) : ajoutée en fin de file, sans tirage.
    function offer(playerId, legendIds) {
      const player = players[playerId];
      if (!scripted || !player || !epoch || phase !== 'running' || !Array.isArray(legendIds) || !legendIds.length || legendIds.length > 2 ||
        legendIds.some(id => !E.Mythology.get(id))) return null;
      const ids = legendIds.map(id => E.Mythology.get(id).id);
      player.queue.push({ id: `${epoch}:${playerId}:${++player.sequence}`, legendIds: ids, availableAt: elapsed,
        developmentOnly: ids.some(id => !activatable(E.Mythology.get(id))) });
      revision++;
      return copy(player.queue[player.queue.length - 1]);
    }
    function canOffer(playerId) {
      if (scripted) return false;
      const player = players[playerId];
      return Boolean(player && available(player).length);
    }
    function publicView() {
      return Object.fromEntries(Object.entries(players).map(([id, player]) => {
        const stock = player.selections.filter(item => item.status !== 'activated');
        return [id, { count: stock.length, colors: stock.map(item => E.Mythology.get(item.legendId).visuals.primaryColor),
          pendingColors: player.queue.map(offer => offer.legendIds.map(legendId => E.Mythology.get(legendId).visuals.primaryColor)) }];
      }));
    }
    function view(playerId) {
      if (!players[playerId]) return null;
      const { nextAt, sequence, queue, selections } = players[playerId];
      const result = copy({ epoch, revision, playerId, phase, paused, nextAt, sequence, queue, selections });
      // Compatibilité avec le composant existant : pending désigne uniquement la tête FIFO.
      return { ...result, pending: result.queue[0] || null, pendingCount: result.queue.length, publicPlayers: publicView(),
        ...(playerId === 'red' ? { serponchjuDrawAvailable: { red: canOffer('red'), blue: canOffer('blue') } } : {}) };
    }
    function select(playerId, request) {
      const player = players[playerId];
      const reject = reason => ({ accepted: false, reason, offerId: request?.offerId || null });
      if (!player || !request || request.epoch !== epoch || !epoch) return reject('stale-match');
      if (phase !== 'running' || paused) return reject('match-inactive');
      const pending = player.queue[0];
      if (!pending || pending.id !== request.offerId) return reject('offer-unavailable');
      if (!unlimitedDraws && !scripted && player.selections.some(item => item.legendId === request.legendId)) return reject('legend-already-selected');
      if (!pending.legendIds.includes(request.legendId)) return reject('legend-not-offered');
      const developmentOnly = !activatable(E.Mythology.get(request.legendId));
      if (developmentOnly && !includeUnconfigured) return reject('legend-not-configured');
      const selection = { offerId: pending.id, legendId: request.legendId, selectedAt: elapsed,
        status: developmentOnly ? 'development-only' : 'awaiting-activation', developmentOnly };
      if (selection.legendId === 'u-fullettu') {
        selection.placed = 0;
        selection.placementTotal = player.fullettuCount;
      }
      player.selections.push(selection);
      player.queue.shift();
      if (unlimitedDraws) {
        const pool = available(player);
        if (pool.length) appendOffer(player, playerId, pool, elapsed);
      } else if (!scripted) repairQueue(player);
      revision++;
      return { accepted: true, offerId: selection.offerId, selection: copy(selection) };
    }
    function requestActivation(playerId, request) {
      const reject = reason => ({ accepted: false, reason });
      if (!request || request.epoch !== epoch || !players[playerId]) return reject('stale-match');
      if (phase !== 'running' || paused) return reject('match-inactive');
      const selection = players[playerId].selections.find(item => item.offerId === request.offerId);
      if (!selection) return reject('selection-not-owned');
      const target = request.target, sequential = selection.legendId === 'u-fullettu';
      if (sequential && (!E.MythologyEffects.validFullettuTarget(target, playerId) ||
        target.step !== selection.placed || target.step >= selection.placementTotal)) return reject('invalid-target');
      if (selection.status === 'activation-pending') return { accepted: true, execution: copy(selection.execution) };
      if (selection.status !== 'awaiting-activation' || !activatable(E.Mythology.get(selection.legendId))) return reject('selection-unavailable');
      if (!sequential && (!target || typeof target !== 'object' || Array.isArray(target) ||
        Object.keys(target).some(key => !['playerId', 'lane'].includes(key)) ||
        (Object.hasOwn(target, 'playerId') && !['red', 'blue'].includes(target.playerId)) ||
        (Object.hasOwn(target, 'lane') && (!Number.isInteger(target.lane) || target.lane < 0 || target.lane > 3)))) return reject('invalid-target');
      selection.status = 'activation-pending';
      selection.execution = { epoch, playerId, offerId: selection.offerId, legendId: selection.legendId,
        activationId: `${selection.offerId}:activation${sequential ? ':' + ++players[playerId].placementAttempt : ''}`, target: copy(target) };
      revision++;
      return { accepted: true, execution: copy(selection.execution) };
    }
    function finishActivation(activationId, accepted, reason = '') {
      for (const [playerId, player] of Object.entries(players)) {
        const selection = player.selections.find(item => item.execution?.activationId === activationId);
        if (!selection || selection.status !== 'activation-pending') continue;
        if (accepted && selection.placementTotal) selection.placed++;
        const complete = accepted && (!selection.placementTotal || selection.placed === selection.placementTotal);
        selection.status = complete ? 'activated' : 'awaiting-activation';
        if (complete) selection.activatedAt = elapsed;
        if (!accepted) selection.lastError = String(reason).slice(0, 200);
        if (!complete) delete selection.execution;
        revision++;
        return playerId;
      }
      return null;
    }
    return { sync, view, publicView, select, reset, requestActivation, finishActivation, canOffer, offer };
  }
  E.MythologyMatch = Object.freeze({ createAuthority, activatable, newEpoch });
}());
