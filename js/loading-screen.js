(function () {
  'use strict';
  // Écrans de chargement (ajout du concepteur du 2 décembre 2026).
  // 1. Lancement du jeu : #boot-screen (déjà dans index.html, visible dès la première image) couvre la page jusqu’à ce
  //    que le moteur, le décor du menu et le logo soient prêts ; la révélation du logo (js/intro.js) part ensuite.
  // 2. Avant la partie : entre « Lancer la partie » et le plateau, le temps que les modèles 3D visibles dès le début
  //    soient chargés et que le plateau ait été dessiné. La partie reste figée tant que l’écran est affiché
  //    (js/game.js) ; en ligne, chacun attend aussi l’autre joueur. Jamais dans le casque.
  // Progression réelle par étapes (modèles chargés, images dessinées) ; une étape sans mesure avance lentement
  // sans jamais se terminer seule. Valeurs : Config.loading. ?intro=0 saute ces écrans (essais, tests).
  const E = window.Eredita, cfg = E.Config.loading;
  const query = new URLSearchParams(location.search);
  const skipped = ['0', 'preview'].includes(query.get('intro'));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const now = () => performance.now();
  const escape = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // ——— Conseils : histoire des légendes (MYTHOLOGY.md, js/mythology-data.js) et conseils de jeu (Config) ———
  let tipTurn = Math.floor(Math.random() * 2), lastLegend = null;
  function legendTip() {
    const legends = (E.Mythology?.all || []).filter(entry => entry.lore?.paragraphs?.length);
    if (!legends.length) return null;
    const choices = legends.length > 1 ? legends.filter(entry => entry.id !== lastLegend) : legends;
    const legend = choices[Math.floor(Math.random() * choices.length)];
    lastLegend = legend.id;
    const short = legend.lore.paragraphs.filter(text => text.length <= 260);
    const text = short.length ? short[Math.floor(Math.random() * short.length)] : legend.lore.paragraphs[0];
    const art = E.Mythology.getIllustration?.(legend.id, 'left')?.image?.src || null;
    return { kind: 'legend', kicker: 'Le saviez-vous ?', title: legend.lore.subtitle ? `${legend.name} — ${legend.lore.subtitle}` : legend.name,
      text, art, color: legend.visuals?.primaryColor || null };
  }
  function gameTip() {
    const tips = cfg.tips || [];
    return tips.length ? { kind: 'conseil', kicker: 'Conseil', title: '', text: tips[Math.floor(Math.random() * tips.length)] } : null;
  }
  function nextTip(kind) {
    if (kind === 'legend') return legendTip() || gameTip();
    if (kind === 'conseil') return gameTip();
    tipTurn += 1;
    return (tipTurn % 2 ? legendTip() : gameTip()) || gameTip() || legendTip();
  }

  // ——— Moteur commun : étapes pondérées, barre lissée, minimum d’affichage, délai maximal ———
  function createRun({ steps, minimumMs, timeoutMs, onRender, onEnd }) {
    const run = { steps: steps.map(step => ({ weight: 1, ...step, value: 0, done: false, since: null })),
      started: now(), shown: 0, ended: false, timedOut: false, raf: 0, active: null, finishedAt: null };
    function tick() {
      if (run.ended) return;
      const t = now();
      run.active = null;
      for (const step of run.steps) {
        if (step.done) continue;
        if (step.after && !run.steps.filter(other => step.after.includes(other.id)).every(other => other.done)) continue;
        const result = step.probe(t, step, run);
        if (result === true || result >= 1) { step.done = true; step.value = 1; continue; }
        step.since ??= t;
        // Sans mesure, avance lente vers 60 % de l’étape ; jamais plus de 92 % avant qu’elle soit vraiment finie.
        const creep = .6 * (1 - Math.exp(-(t - step.since) / (step.creepMs || 5000)));
        step.value = Math.max(step.value, Math.min(.92, Math.max(typeof result === 'number' ? result : 0, creep)));
        run.active ||= step;
      }
      const total = run.steps.reduce((sum, step) => sum + step.weight, 0) || 1;
      const target = run.steps.reduce((sum, step) => sum + step.weight * step.value, 0) / total;
      const done = run.steps.every(step => step.done);
      if (done) run.finishedAt ??= t;
      // Barre lissée selon le temps écoulé (pas le nombre d’images) : une fois tout prêt, elle finit en moins d’1/2 s.
      const dt = Math.min(.25, (t - (run.last ?? t)) / 1000); run.last = t;
      const ease = 1 - Math.exp(-dt / (done ? .12 : .35));
      run.shown = reducedMotion.matches ? target : Math.min(target, run.shown + Math.max(dt * (done ? 2.5 : .15), (target - run.shown) * ease));
      run.timedOut = !done && t - run.started >= timeoutMs;
      onRender(run);
      if ((done && run.shown >= .999 && t - run.started >= minimumMs) || run.timedOut) { end(); return; }
      run.raf = requestAnimationFrame(tick);
    }
    function end(reason = run.timedOut ? 'délai' : 'prêt') {
      if (run.ended) return;
      run.ended = true; run.reason = reason; cancelAnimationFrame(run.raf);
      onEnd(run);
    }
    run.end = end;
    run.raf = requestAnimationFrame(tick);
    return run;
  }
  const percent = run => `${Math.round(run.shown * 100)} %`;

  // Pendant un écran : pas de clavier vers le jeu (Échap, raccourcis) et le focus reste sur l’écran.
  let guard = null;
  window.addEventListener('keydown', event => { if (guard) event.stopImmediatePropagation(); }, true);
  document.addEventListener('focusin', event => { if (guard && !guard.contains(event.target)) guard.focus({ preventScroll: true }); });
  function leave(element, done) {
    if (guard === element) guard = null;
    element.classList.add('is-leaving');
    element.setAttribute('aria-busy', 'false');
    setTimeout(() => { element.remove(); done?.(); }, reducedMotion.matches ? 0 : cfg.fadeMs);
  }
  function rotateTips(element, render, kind) {
    let tip = null;
    const show = () => {
      tip = nextTip(kind) || tip;
      if (!tip) return;
      element.classList.add('tip-changing');
      setTimeout(() => { render(tip); element.classList.remove('tip-changing'); }, reducedMotion.matches ? 0 : 220);
    };
    render(tip = nextTip(kind));
    const timer = setInterval(show, cfg.tipIntervalMs);
    return () => clearInterval(timer);
  }

  // ——— 1. Lancement du jeu ———
  const bootCallbacks = [];
  let boot = null, bootDiagnostics = { shown: false, reason: skipped ? 'intro=0' : null, ms: 0 };
  function whenBooted(callback) { if (boot) bootCallbacks.push(callback); else callback(); }
  function startBoot(element) {
    guard = element; element.focus({ preventScroll: true });
    const ring = element.querySelector('.boot-ring-fill'), progress = element.querySelector('[role="progressbar"]');
    const stepText = element.querySelector('[data-loading-step]'), percentText = element.querySelector('[data-loading-percent]');
    const tipBox = element.querySelector('[data-loading-tip]');
    const logo = document.querySelector('#menu-title img.menu-logo');
    const parsed = () => document.readyState !== 'loading';
    let stopTips = null;
    const renderTip = tip => {
      if (!tip || !tipBox) return;
      tipBox.hidden = false;
      tipBox.querySelector('[data-loading-tip-kicker]').textContent = tip.kicker;
      tipBox.querySelector('[data-loading-tip-title]').textContent = tip.title;
      tipBox.querySelector('[data-loading-tip-title]').hidden = !tip.title;
      tipBox.querySelector('[data-loading-tip-text]').textContent = tip.text;
    };
    // Les légendes ne sont lues qu’une fois tous les scripts exécutés ; d’ici là, un conseil de jeu.
    renderTip(gameTip());
    const startTips = () => { if (!boot?.ended) stopTips = rotateTips(element, renderTip); };
    if (parsed()) startTips(); else document.addEventListener('DOMContentLoaded', startTips, { once: true });
    return createRun({
      minimumMs: cfg.boot.minimumMs, timeoutMs: cfg.boot.timeoutMs,
      steps: [
        { id: 'moteur', label: 'Règles du jeu', weight: 3, creepMs: 2500, probe: parsed },
        { id: 'rendu', label: 'Moteur 3D', weight: 2, after: ['moteur'],
          probe: () => !E.Board3D || E.Board3D.ready || Boolean(E.Board3D.error) },
        { id: 'decor', label: 'Décor du menu', weight: 4, after: ['moteur'],
          probe: () => { const d = E.MenuScene?.diagnostics; return !d || d.textureLoaded || Boolean(d.error); } },
        { id: 'logo', label: 'Blason d’Eredità', weight: 1,
          probe: () => !logo || (logo.complete && (logo.naturalWidth > 0 || parsed())) }
      ],
      onRender(run) {
        ring?.style.setProperty('stroke-dashoffset', String((2 * Math.PI * 54 * (1 - run.shown)).toFixed(2))); // rayon de l’anneau : 54
        progress?.setAttribute('aria-valuenow', String(Math.round(run.shown * 100)));
        if (stepText) stepText.textContent = run.active ? `${run.active.label}…` : 'Prêt';
        if (percentText) percentText.textContent = percent(run);
      },
      onEnd(run) {
        stopTips?.();
        bootDiagnostics = { shown: true, reason: run.reason, ms: Math.round(now() - run.started) };
        boot = null;
        // La révélation du logo commence pendant le fondu : le menu apparaît déjà vivant.
        bootCallbacks.splice(0).forEach(callback => callback());
        leave(element);
      }
    });
  }
  const bootElement = document.getElementById('boot-screen');
  if (bootElement && !skipped) boot = startBoot(bootElement); else bootElement?.remove();

  // ——— 2. Avant la partie ———
  const modeLabels = { solo: 'Entraînement contre l’IA', local: 'Partie locale', host: 'Partie en ligne', guest: 'Partie en ligne', tutorial: 'Tutoriel' };
  const groupLabels = { terrains: 'Terres de Corse', villages: 'Villages', habitants: 'Habitants', productions: 'Cultures et troupeaux' };
  let match = null, matchDiagnostics = { shown: false, reason: skipped ? 'intro=0' : null, ms: 0 };
  const afterMatchCallbacks = [];
  function sideTag(mode, playerId) {
    if (mode === 'local') return playerId === 'red' ? 'Joueur 1' : 'Joueur 2';
    if (mode === 'solo' || mode === 'tutorial') return playerId === 'red' ? 'Vous' : 'Adversaire';
    if (mode === 'host') return playerId === 'red' ? 'Vous · hôte' : 'Adversaire';
    if (mode === 'guest') return playerId === 'blue' ? 'Vous' : 'Adversaire · hôte';
    return '';
  }
  function villageCard(village, lane, playerId) {
    const biome = village.biome || 'plaine', label = E.Biomes?.labels?.[biome] || biome;
    return `<li class="match-village ${escape(biome)}" data-player="${playerId}"><span>Village ${lane + 1}</span><strong>${escape(label)}</strong></li>`;
  }
  function matchMarkup(state, mode) {
    const format = E.Board?.getFormat?.(state)?.label;
    const side = id => {
      const player = state.players[id];
      return `<article class="match-side ${id}"><p class="match-side-tag">${escape(sideTag(mode, id))}</p><h2>${escape(player.name)}</h2>
        <ul class="match-villages">${player.villages.map((village, lane) => villageCard(village, lane, id)).join('')}</ul></article>`;
    };
    return `<div class="match-loading-glow red" aria-hidden="true"></div><div class="match-loading-glow blue" aria-hidden="true"></div>
      <div class="match-loading-inner">
        <p class="match-loading-mode">${escape([modeLabels[mode], format].filter(Boolean).join(' · '))}</p>
        <div class="match-loading-versus">${side('red')}<p class="match-versus-word" aria-hidden="true">contre</p>${side('blue')}</div>
        <figure class="match-legend" data-loading-legend hidden><div class="match-legend-art"><img alt="" decoding="async"></div>
          <figcaption><span class="match-legend-kicker"></span><strong></strong><p></p></figcaption></figure>
        <div class="match-progress" role="progressbar" aria-label="Chargement de la partie" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <div class="match-progress-head"><span data-loading-step>Préparation…</span><b data-loading-percent>0 %</b></div>
          <div class="match-progress-track"><i data-loading-bar></i></div>
        </div>
        <p class="match-tip" data-loading-tip><b>Conseil</b> <span></span></p>
      </div>`;
  }
  // options : getState (l’état peut être remplacé à chaque instantané réseau), mode, peerReady() (null = personne
  // à attendre), onLoaded (chargement local fini), onEnd. Renvoie false sans écran (casque, ?intro=0, déjà affiché).
  function beginMatch(options) {
    if (skipped || E.XR?.active || match) return false;
    const state = options.getState(), mode = options.mode;
    if (!state?.players) return false;
    const element = document.createElement('section');
    element.className = 'match-loading';
    element.tabIndex = -1;
    element.setAttribute('aria-label', 'Chargement de la partie');
    element.setAttribute('aria-busy', 'true');
    element.innerHTML = matchMarkup(state, mode);
    document.body.append(element);
    guard = element; element.focus({ preventScroll: true });
    const bar = element.querySelector('[data-loading-bar]'), progress = element.querySelector('[role="progressbar"]');
    const stepText = element.querySelector('[data-loading-step]'), percentText = element.querySelector('[data-loading-percent]');
    const legendBox = element.querySelector('[data-loading-legend]'), tipText = element.querySelector('[data-loading-tip] span');
    const legend = legendTip();
    if (legend) {
      legendBox.hidden = false;
      const img = legendBox.querySelector('img');
      if (legend.art) img.src = legend.art; else legendBox.querySelector('.match-legend-art').remove();
      if (legend.color) legendBox.style.setProperty('--legend-color', legend.color);
      legendBox.querySelector('.match-legend-kicker').textContent = legend.kicker;
      legendBox.querySelector('strong').textContent = legend.title;
      legendBox.querySelector('p').textContent = legend.text;
    }
    const stopTips = rotateTips(element, tip => { if (tip && tipText) tipText.textContent = tip.text; }, 'conseil');
    // En cas d’échec du moteur, le plateau affiche son message d’erreur.
    const board = () => E.Board3D?.loadProgress?.();
    const uses3D = () => { const b = board(); return Boolean(b && b.ready && !b.error); };
    const pending3D = () => { const b = board(); return Boolean(E.Board3D && b && !b.ready && !b.error); };
    let settleFrom = null, loadedOnce = false;
    const groupStep = group => ({ id: group, label: groupLabels[group], weight: group === 'habitants' ? 3 : 2, creepMs: 6000,
      probe() {
        if (pending3D()) return 0; // Three.js encore en route : l’écran patiente
        if (!uses3D()) return true;
        E.Board3D.prepareMatch?.();
        const entry = board().groups[group];
        if (!entry || !entry.total) return board().requested;
        return entry.done >= entry.total || entry.done / entry.total;
      } });
    const steps = ['terrains', 'villages', 'habitants', 'productions'].map(groupStep);
    steps.push({ id: 'plateau', label: 'Mise en place du plateau', weight: 2, creepMs: 1500, after: steps.map(step => step.id),
      probe(t, step) {
        if (!uses3D()) return true;
        if (t - (step.since ?? t) >= cfg.match.settleTimeoutMs) return true; // plateau masqué ou paysage en échec
        const current = board();
        if (!current.settled) { settleFrom = null; return 0; } // paysage en reconstruction : on attend qu’il soit dessiné
        settleFrom ??= current.frames;
        return Math.min(1, (current.frames - settleFrom) / Math.max(1, cfg.match.settleFrames));
      } });
    if (options.peerReady) steps.push({ id: 'adversaire', label: mode === 'guest' ? 'Rouge termine son chargement' : 'Bleu termine son chargement',
      weight: 1, creepMs: 4000, after: ['plateau'], probe(t, step) {
        if (!loadedOnce) { loadedOnce = true; options.onLoaded?.(); }
        if (options.peerReady()) return true;
        if (t - (step.since ?? t) >= cfg.match.peerTimeoutMs) return true; // l’adversaire reste lent : on joue quand même
        return 0;
      } });
    const run = createRun({
      minimumMs: cfg.match.minimumMs, timeoutMs: cfg.match.timeoutMs, steps,
      onRender(current) {
        bar?.style.setProperty('transform', `scaleX(${current.shown.toFixed(4)})`);
        progress?.setAttribute('aria-valuenow', String(Math.round(current.shown * 100)));
        if (stepText) stepText.textContent = current.active ? `${current.active.label}…` : 'Prêt';
        if (percentText) percentText.textContent = percent(current);
      },
      onEnd(current) {
        stopTips();
        if (!loadedOnce) { loadedOnce = true; options.onLoaded?.(); }
        matchDiagnostics = { shown: true, reason: current.reason, ms: Math.round(now() - current.started),
          steps: Object.fromEntries(current.steps.map(step => [step.id, step.done])) };
        match = null;
        options.onEnd?.(current.reason);
        afterMatchCallbacks.splice(0).forEach(callback => callback());
        leave(element);
      }
    });
    match = { run, element };
    return true;
  }
  function afterMatch(callback) { if (match) afterMatchCallbacks.push(callback); else callback(); }
  // Nouvelle session, retour au menu, rejouer : l’écran disparaît sans lancer ses suites.
  function cancel() {
    if (!match) return;
    const { run, element } = match;
    match = null; afterMatchCallbacks.length = 0;
    run.ended = true; cancelAnimationFrame(run.raf);
    matchDiagnostics = { shown: true, reason: 'annulé', ms: Math.round(now() - run.started) };
    leave(element);
  }

  E.LoadingScreen = Object.freeze({
    whenBooted, beginMatch, afterMatch, cancel,
    get booting() { return Boolean(boot); },
    // Vrai tant que l’écran de partie est affiché : js/game.js ne fait pas avancer la simulation.
    get holding() { return Boolean(match); },
    get diagnostics() {
      const active = match?.run || boot;
      return { skipped, booting: Boolean(boot), holding: Boolean(match), boot: bootDiagnostics, match: matchDiagnostics,
        progress: active ? Math.round(active.shown * 100) : null, step: active?.active?.id || null };
    }
  });
}());
