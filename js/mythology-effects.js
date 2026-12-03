(function () {
  'use strict';
  const E = window.Eredita;
  const foe = id => id === 'red' ? 'blue' : 'red';
  const home = id => id === 'red' ? 0 : E.Config.movement.columnLength;
  const clone = value => JSON.parse(JSON.stringify(value));
  const cfg = () => E.Config.reinforcementPowers;
  // Chiffres du pouvoir pour le joueur qui l’invoque : renforcés selon le niveau de la légende dans sa collection
  // (js/legend-levels.js). Sans niveau (IA, tutoriel, module absent) : valeurs de base.
  const power = (state, playerId, legendId) => E.LegendLevels ? E.LegendLevels.powers(cfg(), legendId, E.LegendLevels.factor(state, playerId, legendId)) : cfg();
  const fullettuCount = (state, playerId) => power(state, playerId, 'u-fullettu').fullettuCount;
  const fullettuScale = .65;
  const humans = village => village.residents.filter(person => !person.isLegend);
  const isHuman = entity => !entity.isLegend && !entity.animalType && !['chien', 'sanglier'].includes(entity.role);
  const territory = position => position < E.Config.movement.columnLength / 2 ? 'red' : 'blue';
  // Cette horloge inclut la préparation : le feu commence dès l'invocation.
  const burnClock = state => state.elapsed + E.Config.preparation.duration - (state.preparationRemaining || 0);
  const burnAge = (state, village) => Math.max(0, village.burn ? burnClock(state) - village.burn.startedAt :
    state.elapsed - ((village.burnUntil || 0) - cfg().burnDuration));
  const isBurned = (state, village) => Boolean(village?.burnUntil && (village.burn ?
    burnAge(state,village) < cfg().burnDuration : village.burnUntil > state.elapsed));
  // Lac d'A Fata (js/fata-lake.js) : sa position fait partie du dessin du terrain.
  const terrainVisualKey = village => { const l = village.terrain?.lake; return l ? `lac:${l.x}:${l.z}:${l.rx}:${l.rz}` : ''; };
  function init(state) {
    E.BadOmen?.init(state);
    state.mythology = { deaths: [], nextId: 1, executions: {}, resurrections: [], activations: [] };
  }
  function runtime(state) { if (!state.mythology) init(state); return state.mythology; }
  const bindings = Object.freeze(Object.fromEntries(E.Mythology.all.map(legend => [legend.id,
    Object.freeze({ effectKey: legend.id, entryPoint: 'MythologyEffects.activate' })])));
  const getBinding = id => bindings[E.Mythology.get(id)?.id] || null;
  function validFullettuTarget(target, playerId) {
    return Boolean(target && typeof target === 'object' && !Array.isArray(target) &&
      Object.keys(target).length === 5 && target.playerId === playerId &&
      Number.isInteger(target.lane) && target.lane >= 0 && target.lane < E.Config.formats.classic.regions &&
      Number.isFinite(target.position) && target.position >= 0 && target.position <= E.Config.movement.columnLength &&
      territory(target.position) === playerId && Number.isFinite(target.terrainOffset) &&
      Math.abs(target.terrainOffset) <= E.Config.characterAI.columnHalfWidth &&
      Number.isInteger(target.step) && target.step >= 0);
  }
  function targets(state, playerId, id) {
    const legend = E.Mythology.get(id), mode = legend?.gameplay.targetMode;
    if (!state?.players?.[playerId]) return [];
    if (mode === 'none') return [{}];
    if (mode === 'column') return state.players[playerId].villages
      .filter(v => legend.id !== 'u-diavulu' || !v.destroyed).map(v => ({ lane: v.lane }));
    const owners = mode === 'allied-region' ? [playerId] : mode === 'enemy-region' ? [foe(playerId)] : ['red', 'blue'];
    // A Fata : un seul lac par région.
    return owners.flatMap(ownerId => state.players[ownerId].villages.filter(v => !v.destroyed && !(legend?.id === 'a-fata' && v.terrain?.lake))
      .map(v => ({ playerId: ownerId, lane: v.lane })));
  }
  function eligibleDeaths(state, playerId) {
    return (state.mythology?.deaths || []).filter(death => death.ownerId === playerId && death.human && !death.revived &&
      state.elapsed - death.at <= power(state, playerId, 'squadra-arozza').resurrectionWindow);
  }
  function deathCount(state, playerId, lane) {
    return (state.mythology?.deaths || []).filter(death => death.ownerId === playerId && death.lane === lane).length;
  }
  function quote(state, playerId, id, target = {}) {
    const legend = E.Mythology.get(id);
    let reason = !legend || !getBinding(id) || legend.implementation.status !== 'implemented' ? 'Pouvoir non configuré.' :
      state?.phase !== 'running' || !state.players?.[playerId] ? 'Partie inactive.' : state.paused ? 'Partie en pause.' : null;
    if (!reason && legend.id === 'a-fata' && target?.playerId === playerId && state.players[playerId].villages[target.lane]?.terrain?.lake) reason = 'Cette région a déjà un lac.';
    const precise = legend?.id === 'u-fullettu';
    const region = precise ? { playerId: target?.playerId, lane: target?.lane } : target;
    if (!reason && (!region || typeof region !== 'object' || Array.isArray(region) || !targets(state, playerId, id).some(candidate =>
      Object.keys(candidate).length === Object.keys(region).length && Object.entries(candidate).every(([key, value]) => region[key] === value)))) reason = 'Cible invalide.';
    if (!reason && precise) {
      if (!validFullettuTarget(target, playerId) || target.step >= fullettuCount(state, playerId)) reason = 'Cliquez sur un point de votre terrain.';
      else {
        const point = { lanePosition: target.lane, position: target.position, terrainOffset: target.terrainOffset };
        const follet = { mythologyScale: fullettuScale };
        if (E.Transport.waterOwnerAt(state, target.lane, target.position) || E.FataLake?.wet(state, point, E.CharacterAI.radius(follet))) reason = 'Placez le follet sur la terre ferme.';
        else if (!E.CharacterAI.free(state, point, follet)) reason = 'Ce point est occupé.';
      }
    }
    if (!reason && id === 'anima-in-pena' && deathCount(state, playerId, target.lane) === 0) reason = 'Aucun mort allié dans cette colonne.';
    if (!reason && id === 'squadra-arozza' && !eligibleDeaths(state, playerId).length) reason = 'Aucun habitant à ressusciter dans la dernière minute.';
    if (!reason && legend.id === 'i-signadori' && !enchantmentsAgainst(state, playerId).length) reason = 'Aucun effet à retirer dans votre camp.';
    return { allowed: !reason, reason: reason || 'Disponible', target: target && typeof target === 'object' ? { ...target } : {} };
  }
  function recordDeath(state, village, resident) {
    if (!state.mythology) return;
    const live = state.units.find(unit => unit.residentId === resident.id || unit === resident);
    const identity = `${village.ownerId}:${resident.residentId || resident.id}:${resident.mythologyForm || ''}`;
    if (runtime(state).deaths.some(death => death.identity === identity)) return;
    E.BadOmen?.onDeath(state, live || resident, village.ownerId, resident);
    const person = live ? { ...resident, ...live, id: resident.id } : resident;
    runtime(state).deaths.push({ identity, ownerId: village.ownerId, originLane: village.lane,
      lane: live?.lane ?? village.lane, at: state.elapsed, human: isHuman(person), revived: false,
      resident: clone({ ...resident, unitId: null, hp: undefined, mythologyDeathRecorded: undefined }) });
  }
  function decorateUnit(state, resident, unit) {
    const multiplier = resident.mythologyStatMultiplier || 1;
    Object.assign(unit, { mythologyStatMultiplier: multiplier, mythologyScale: resident.mythologyScale || 1,
      mythologyLegendId: resident.mythologyLegendId || null, isLegend: Boolean(resident.isLegend),
      mythologyMagu: Boolean(resident.mythologyMagu) });
    unit.maxHp = unit.hp = (resident.isLegend ? resident.maxHp : unit.maxHp * multiplier) + (resident.mythologyHpBonus || 0);
    unit.damage = (resident.isLegend ? resident.mythologyDamage : unit.damage * multiplier) + (resident.mythologyDamageBonus || 0);
    if(resident.badOmen)unit.badOmen=resident.badOmen;
    unit.speed *= multiplier;
  }
  function summon(state, playerId, lane, id, stats = {}, position = null, exact = false) {
    const role = stats.role || 'habitant';
    const unit = E.Units.create(playerId, lane, role);
    if (!unit) throw new Error('Archétype d’invocation absent : ' + role);
    Object.assign(unit, stats, { isLegend: true, mythologyLegendId: id, maxHp: stats.hp ?? unit.maxHp,
      position: position ?? cfg().regionSpawnByOwner[playerId] });
    state.units.push(unit);
    if (exact) unit.formationOffset = unit.terrainOffset;
    else E.CharacterAI.spawn(state,unit);
    return unit;
  }
  function transformLupu(state, village, person) {
    village.residents = village.residents.filter(item => item !== person); village.population = humans(village).length;
    const p = power(state, village.ownerId, 'u-lupu-mannaru');
    return summon(state, village.ownerId, village.lane, 'u-lupu-mannaru',
      { role: 'ravageur', hp: p.lupuHp, damage: p.lupuDamage, structuresOnly: true, mythologyScale: 1.25 });
  }
  function onResidentBorn(state, village, resident) {
    if (village.nextLupuCharges > 0) { village.nextLupuCharges--; transformLupu(state, village, resident); return false; }
    if (village.nextMaguCharges > 0) {
      village.nextMaguCharges--;
      const p = power(state, village.ownerId, 'u-magu');
      Object.assign(resident, { mythologyStatMultiplier: p.maguStatMultiplier, mythologyScale: p.maguScale, mythologyMagu: true });
    }
    return true;
  }
  function onUnitDeath(state, unit) {
    if (!unit.isLegend && unit.residentId) return false;
    const village = state.players[unit.ownerId]?.villages[unit.originLane];
    if (village) recordDeath(state, village, unit);
    if (unit.mythologyLegendId !== 'u-surpatore' || unit.mythologyForm !== 'boar') return false;
    const p = power(state, unit.ownerId, 'u-surpatore');
    Object.assign(unit, { role: 'habitant', profession: 'habitant', animalType: null, animalId: null, mythologyForm: 'vampire',
      hp: p.vampireHp, maxHp: p.vampireHp, damage: p.vampireDamage, speed: p.vampireSpeed,
      drowned: false, waterOwner: null, waterTransport: null, transportHomeId: null, attackCooldown: 0 });
    return true;
  }
  function restorePending(state) {
    const data = runtime(state);
    data.resurrections = data.resurrections.filter(pending => {
      const villages = state.players[pending.ownerId].villages;
      const origin = villages[pending.originLane];
      const destination = origin && !origin.destroyed ? origin : villages.filter(v => !v.destroyed)
        .sort((a, b) => Math.abs(a.lane - pending.originLane) - Math.abs(b.lane - pending.originLane) || a.lane - b.lane)[0];
      if (!destination || isBurned(state, destination) || destination.population >= destination.populationMax) return true;
      const person = E.Economy.addResident(destination);
      const { id, name } = person;
      Object.assign(person, pending.resident, { id, name, unitId: null, mission: 'disponible', workPosition: null,
        workPhase: null, carrying: null, workTimer: 0 });
      E.Equipment.applyVillage(destination, person);
      delete person.combatHealthRatio;
      delete person.pendingMission;
      delete person.pendingProfession;
      return false;
    });
  }
  function burnHit(state, village, amount) {
    village.slots.forEach(slot => {
      if (!['crop','livestock'].includes(slot.content?.category)) return;
      slot.content.hp = Math.max(0,slot.content.hp-amount);
      if (slot.content.hp <= 0) slot.content = null;
    });
    for (const resident of village.residents.slice()) {
      if (resident.unitId || !['agriculture','elevage','peche','chasse'].includes(resident.mission)) continue;
      if (resident.mission !== 'peche' && (!Number.isFinite(resident.workPosition) ||
        Math.abs(resident.workPosition-home(village.ownerId)) <= E.Config.combat.attackRange)) continue;
      const stats = E.Economy.residentStats(state,village,resident), hp = Math.max(0,stats.hp-amount);
      if (resident.isLegend) resident.hp=hp;
      else resident.combatHealthRatio=hp/stats.maxHp;
      if (hp<=0) E.Economy.removeResident(state,village.ownerId,village.lane,resident.id);
    }
    for (const unit of state.units) {
      if (unit.hp<=0 || unit.lane!==village.lane || territory(unit.position)!==village.ownerId ||
        isHuman(unit) && Math.abs(unit.position-home(unit.ownerId))<=E.Config.combat.attackRange) continue;
      unit.hp=Math.max(0,unit.hp-amount);
      unit.visualHitSequence=(unit.visualHitSequence||0)+1;
      unit.visualHitTimer=E.Config.visualEffects.unitHitFlashDuration;
    }
  }
  function burnColumn(state, lane, casterId, activationId) {
    for (const ownerId of ['red', 'blue']) {
      const village = state.players[ownerId].villages[lane];
      village.burnUntil = state.elapsed + cfg().burnDuration;
      village.burn = { id:activationId, casterId, startedAt:burnClock(state), nextTick:cfg().burnTickInterval };
      burnHit(state,village,power(state, casterId, 'u-diavulu').burnFirstDamage);
    }
    E.Combat.settleDeaths(state);
  }
  function updateBurns(state) {
    if (state.phase!=='running' || state.paused) return;
    let damaged=false;
    for (const player of Object.values(state.players)) for (const village of player.villages) {
      const burn=village.burn;
      if (!burn || !village.burnUntil) continue;
      const age=burnAge(state,village);
      // 66 impacts : 10 à t=0, puis 6 à t=1..65, soit exactement 400.
      while (burn.nextTick<cfg().burnDuration && burn.nextTick<=age+1e-9) {
        burnHit(state,village,power(state, burn.casterId, 'u-diavulu').burnTickDamage);burn.nextTick+=cfg().burnTickInterval;damaged=true;
      }
      village.burnUntil=state.elapsed+Math.max(0,cfg().burnDuration-age);
    }
    if (damaged) E.Combat.settleDeaths(state);
  }
  // ── I Lacramanti : brouillard sur tout le camp (décision du concepteur du 2 décembre 2026) ─────────────────────
  // Le camp qui l'a lancé voit tout ; l'adversaire ne voit plus ce qui se trouve dans ses territoires.
  const fogActive = (state, ownerId) => Boolean(state?.players?.[ownerId]?.fogUntil > state.elapsed);
  function hiddenByFog(state, viewerId, ownerId) {
    return Boolean(viewerId && ownerId && viewerId !== ownerId && fogActive(state, ownerId));
  }

  // ── A Signadora : feu du camp et enchantements adverses actifs ─────────────────
  function enchantmentsAgainst(state, playerId) {
    const enemy = foe(playerId), found = [];
    if (!state?.players?.[playerId] || !state.players[enemy]) return found;
    if (fogActive(state, enemy)) found.push({ kind: 'fog' });
    if (state.players[enemy].revealEnemyStats) found.push({ kind: 'eye' });
    for (const village of state.players[playerId].villages) {
      if (village.curseUntil > state.elapsed) found.push({ kind: 'curse', lane: village.lane });
      if (isBurned(state, village)) found.push({ kind: 'burn', lane: village.lane });
    }
    for (const target of E.BadOmen?.characters(state) || []) {
      if (target.ownerId === playerId && E.BadOmen.markOf(state, target)?.ownerId === enemy) found.push({ kind: 'omen', key: target.key });
    }
    return found;
  }
  const cleanseLabels = { fog: 'brouillard', eye: 'regard de l’Œil de Sainte-Lucie', curse: 'malédiction', burn: 'feu', omen: 'Mauvais Présage' };
  function cleanse(state, playerId) {
    const enemy = foe(playerId), removed = enchantmentsAgainst(state, playerId);
    for (const item of removed) {
      if (item.kind === 'fog') state.players[enemy].fogUntil = state.elapsed;
      if (item.kind === 'eye') state.players[enemy].revealEnemyStats = false;
      const village = Number.isInteger(item.lane) ? state.players[playerId].villages[item.lane] : null;
      if (item.kind === 'curse') village.curseUntil = 0;
      if (item.kind === 'burn') { village.burnUntil = 0; delete village.burn; }
      if (item.kind === 'omen') {
        const target = E.BadOmen.find(state, item.key);
        if (!target) continue;
        delete target.entity.badOmen;
        const owner = target.kind === 'unit' ? state.players[target.ownerId]?.villages[target.entity.originLane] : null;
        const canonical = target.entity.residentId ? owner?.residents.find(r => r.id === target.entity.residentId) :
          target.entity.animalId ? owner?.animals?.find(a => a.id === target.entity.animalId) : null;
        if (canonical) delete canonical.badOmen;
      }
    }
    (runtime(state).cleanses ||= []).push({ playerId, at: state.elapsed, kinds: [...new Set(removed.map(item => item.kind))] });
    runtime(state).cleanses = runtime(state).cleanses.slice(-8);
    const kinds = [...new Set(removed.map(item => cleanseLabels[item.kind]))];
    state.logs.unshift(`A Signadora retire : ${kinds.join(', ')}.`);
    return removed;
  }

  const handlers = {
    'u-mazzeru': (s,id,t) => { const p = power(s, id, 'u-mazzeru'); summon(s,id,t.lane,'u-mazzeru',{hp:p.mazzeruHp,damage:p.mazzeruDamage,speed:p.mazzeruSpeed}); },
    'a-stregha': (s, id, t) => { s.players[t.playerId].villages[t.lane].curseUntil = s.elapsed + power(s, id, 'a-stregha').stregaDuration; },
    // Lac posé à l'endroit fixe de son biome (js/fata-lake.js) ; qui se trouvait dans l'eau rejoint la rive
    // (CharacterAI.resolve). `at` : début de l'apparition animée.
    'a-fata': (s, id, t) => { const v = s.players[t.playerId].villages[t.lane]; v.terrain ||= {};
      v.terrain.lake = { ...E.FataLake.place(s, v), at: s.elapsed }; v.fataFishingMultiplier = power(s, id, 'a-fata').fataFishingSpeed;
      E.CharacterAI?.resolve(s); },
    'l-orcu': (s, id, t) => { const p = power(s, id, 'l-orcu'); summon(s, id, t.lane, 'l-orcu', { hp: p.orcuHp, damage: p.orcuDamage,
      speed: p.orcuSpeed, mythologyScale: 1.8 }, cfg().regionSpawnByOwner[t.playerId]); },
    'lion-roccapina': (s, id, t) => {
      for (const unit of s.units) {
        if (unit.ownerId !== id || unit.hp <= 0 || unit.isLegend || unit.animalType || unit.autoDefense ||
          !E.Config.combatProfessions.includes(unit.profession || unit.role)) continue;
        const changedLane = unit.lane !== t.lane || unit.lanePosition !== t.lane;
        unit.lane = unit.lanePosition = t.lane;
        unit.redirectTarget = unit.redirectOrigin = null;
        unit.waitingForRedirect = false;
        // Les bateaux ne se téléportent pas : le transport est réévalué par la boucle existante.
        if (changedLane) { unit.waterOwner = unit.waterTransport = unit.transportHomeId = null; unit.swimming = false; }
      }
      s.pendingRedirects = s.pendingRedirects.filter(request => s.units.some(unit => unit.hp > 0 &&
        unit.ownerId === request.playerId && unit.lane === request.fromLane && unit.waitingForRedirect));
      const p = power(s, id, 'lion-roccapina');
      summon(s, id, t.lane, 'lion-roccapina', { hp: p.roccapinaHp, damage: p.roccapinaDamage,
        speed: p.roccapinaSpeed }, cfg().regionSpawnByOwner[t.playerId]);
    },
    'u-magu': (s, id) => { s.players[id].villages.filter(v => !v.destroyed).forEach(v => { v.nextMaguCharges = (v.nextMaguCharges || 0) + cfg().maguResidentsPerVillage; }); },
    'u-surpatore': (s, id, t) => summon(s, id, t.lane, 'u-surpatore', { role: 'sanglier', mythologyForm: 'boar' }),
    'u-lupu-mannaru': (s, id, t) => {
      const v = s.players[id].villages[t.lane], person = v.residents.find(p => !p.isLegend && p.mission === 'disponible' &&
        !p.unitId && (!p.profession || p.profession === 'habitant'));
      if (person) transformLupu(s, v, person); else v.nextLupuCharges = (v.nextLupuCharges || 0) + 1;
    },
    'u-diavulu': (s, id, t, request) => burnColumn(s, t.lane, id, request.activationId),
    'squadra-arozza': (s, id) => {
      eligibleDeaths(s, id).forEach(death => { death.revived = true; runtime(s).resurrections.push({ ownerId: id,
        originLane: death.originLane, resident: clone(death.resident) }); }); restorePending(s);
    },
    'anima-in-pena': (s, id, t) => {
      const v = s.players[id].villages[t.lane], count = deathCount(s, id, t.lane), p = power(s, id, 'anima-in-pena');
      for (let i = 0; i < count; i++) {
        const person = { id: `${v.id}-anima-${runtime(s).nextId++}`, name: 'Anima in Pena', mission: 'disponible', profession: 'habitant',
          tool: null, armor: null, unitId: null, workPosition: null, workTimer: 0, isLegend: true, mythologyLegendId: 'anima-in-pena',
          hp: p.animaHp, maxHp: p.animaHp, mythologyDamage: p.animaDps * E.Config.combat.attackInterval };
        v.residents.push(person);
      }
    },
    'a-mumma': (s, id) => { s.units.filter(u => u.ownerId !== id && u.hp > 0 && territory(u.position) === id).forEach(u => { u.mythologyRetreating = true; }); },
    'i-lacrimenti': (s, id) => {
      const player = s.players[id], fresh = !(player.fogUntil > s.elapsed);
      player.fogUntil = s.elapsed + power(s, id, 'i-lacrimenti').lacramantiFogDuration;
      if (fresh) player.fogStartedAt = s.elapsed;
    },
    'i-signadori': (s, id) => cleanse(s, id),
    'u-fullettu': (s, id, target) => {
      const p = power(s, id, 'u-fullettu');
      summon(s, id, target.lane, 'u-fullettu', { hp: p.fullettuHp, damage: p.fullettuDamage,
        speed: p.fullettuSpeed, mythologyScale: fullettuScale, mythologyGatherTimer: 0,
        terrainOffset: target.terrainOffset }, target.position, true);
    },
    'oeil-sainte-lucie': (s, id) => { s.players[id].revealEnemyStats = true; }
  };
  function activate(state, request) {
    const prior = Object.hasOwn(state.mythology?.executions || {}, request?.activationId) ? state.mythology.executions[request.activationId] : null;
    if (prior) return { ...prior };
    if (!request || typeof request.activationId !== 'string' || !request.activationId || request.epoch !== state.reinforcementEpoch) return { accepted: false, reason: 'stale-match' };
    const legend = E.Mythology.get(request.legendId), check = quote(state, request.playerId, legend?.id, request.target);
    if (!check.allowed) {
      const refusal = { accepted: false, reason: check.reason };
      if (legend?.id === 'u-fullettu') runtime(state).executions[request.activationId] = refusal;
      return refusal;
    }
    handlers[legend.id](state, request.playerId, check.target, request);
    const result = { accepted: true, activationId: request.activationId, legendId: legend.id };
    runtime(state).executions[request.activationId] = result;
    if (legend.id === 'u-fullettu' && check.target.step > 0) return { ...result };
    // Journal d’équilibrage (js/match-journal.js) : qui a lancé quelle légende, quand, à quel niveau.
    (runtime(state).activations ||= []).push({ playerId: request.playerId, legendId: legend.id, at: state.elapsed,
      level: E.LegendLevels?.level(state, request.playerId, legend.id) || 0 });
    state.logs.unshift(`${state.players[request.playerId].name} invoque ${legend.name}.`);
    if (state.matchStats?.[request.playerId]) state.matchStats[request.playerId].legends += 1;
    return { ...result };
  }
  // Décision du concepteur : les deux camps sont toujours entièrement visibles, sauf sous le brouillard
  // d'I Lacramanti (2 décembre 2026). Cette API commune garde la même politique pour le plateau 3D et la réalité mixte.
  function vision(state, viewerId, village) {
    if (village && hiddenByFog(state, viewerId, village.ownerId)) return { fraction: 1, people: false, all: false, offensive: false, fog: true };
    return { fraction: 1, people: true, all: true, offensive: false };
  }
  function canSeeStats(state, viewerId, ownerId) {
    return Boolean(state?.players?.[viewerId] && state?.players?.[ownerId] && !hiddenByFog(state, viewerId, ownerId) &&
      (viewerId === ownerId || state.players[viewerId].revealEnemyStats));
  }
  function residentVisible(state, viewerId, village) {
    return !hiddenByFog(state, viewerId, village?.ownerId);
  }
  // Une troupe n'est cachée que dans ses propres territoires : partie à l'attaque, elle sort du brouillard.
  function unitVisible(state, viewerId, unit) {
    return !(unit && hiddenByFog(state, viewerId, unit.ownerId) && territory(unit.position) === unit.ownerId);
  }
  // Tout point (animal sauvage, effet) situé dans un territoire caché à ce joueur.
  function pointHidden(state, viewerId, point) {
    return Boolean(point && Number.isFinite(point.position) && hiddenByFog(state, viewerId, territory(point.position)));
  }
  function productionMultiplier(state, village) {
    return village.curseUntil > state.elapsed ? cfg().stregaMultiplier : 1;
  }
  function update(state, delta) {
    if (!state.mythology || state.phase !== 'running' || state.paused || state.preparationRemaining > 0) return;
    updateBurns(state);
    restorePending(state);
    for (const unit of state.units) {
      if (unit.hp <= 0 || unit.mythologyLegendId !== 'u-fullettu' || Math.abs(unit.position - home(foe(unit.ownerId))) > E.Config.combat.attackRange) continue;
      unit.mythologyGatherTimer += delta;
      const source = state.players[foe(unit.ownerId)].villages[unit.lane], destination = state.players[unit.ownerId].villages[unit.originLane];
      while (unit.mythologyGatherTimer >= cfg().fullettuGatherInterval) {
        unit.mythologyGatherTimer -= cfg().fullettuGatherInterval;
        const resource = E.Config.resources.find(key => source?.resources[key] > 0);
        if (!resource || !destination || destination.destroyed) break;
        const amount = Math.min(cfg().fullettuGatherAmount, source.resources[resource]);
        source.resources[resource] -= amount; destination.resources[resource] += amount;
      }
    }
  }
  E.MythologyEffects = Object.freeze({ bindings, getBinding, init, targets, quote, activate, update, recordDeath, power,
    onResidentBorn, decorateUnit, onUnitDeath, deathCount, vision, canSeeStats, residentVisible, unitVisible, pointHidden,
    fogActive, hiddenByFog, enchantmentsAgainst, productionMultiplier, isBurned, burnAge, updateBurns, terrainVisualKey,
    validFullettuTarget, fullettuCount });
}());
