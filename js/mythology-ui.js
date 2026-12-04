(function () {
  'use strict';
  const E = window.Eredita;
  const categoryLabel = category => E.Mythology.categoryLabels[category] || 'Classe à définir';
  function element(tag, className, text) {
    const node = document.createElement(tag); node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function missingArt(viewport, text = 'Illustration manquante') {
    viewport.replaceChildren(element('span', 'mythology-missing', text));
  }
  function activationMessage(reason) {
    return ({ 'selection-unavailable': 'Ce renfort a déjà été utilisé.',
      'selection-not-owned': 'Ce renfort ne vous appartient pas.',
      'match-inactive': 'Reprenez la partie pour utiliser un renfort.',
      'stale-match': 'Cette sélection appartient à une autre partie.',
      'invalid-target': 'Choisissez une région valide.' })[reason] || reason || 'Activation refusée.';
  }
  function createIllustration(id, side = 'left') {
    const illustration = E.Mythology.getIllustration(id, side);
    if (!illustration) throw new TypeError(`Légende inconnue : ${id}`);
    const viewport = element('div', 'mythology-illustration');
    // Le titre, les descriptions et les icônes sont toujours hors de ce sous-arbre.
    viewport.setAttribute('aria-hidden', 'true');
    if (!illustration.image) { missingArt(viewport); return viewport; }
    const asset = illustration.image;
    const crop = asset.crop || { x: 0, y: 0, width: 1, height: 1 };
    viewport.style.aspectRatio = `${asset.width * crop.width} / ${asset.height * crop.height}`;
    viewport.style.setProperty('--mythology-art-ratio', String(asset.width * crop.width / (asset.height * crop.height)));
    viewport.style.setProperty('--mythology-art-focus-x', `${asset.focusX ?? 50}%`);
    const cropped = element('div', `mythology-illustration-crop${illustration.mirrored ? ' is-mirrored' : ''}`);
    const img = document.createElement('img'); img.src = asset.src; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
    img.style.width = `${100 / crop.width}%`; img.style.height = `${100 / crop.height}%`;
    img.style.left = `${-100 * crop.x / crop.width}%`; img.style.top = `${-100 * crop.y / crop.height}%`;
    img.addEventListener('error', () => missingArt(viewport, 'Illustration indisponible'), { once: true });
    cropped.append(img); viewport.append(cropped); return viewport;
  }
  function cardGeometry(side) {
    if (!['left', 'right'].includes(side)) throw new TypeError('Orientation attendue : left ou right');
    const inset = E.Config.mythology.crystal.cardOuterInset;
    const left = [[0, 0], [100, 0], [100, 100], [inset, 100]];
    return side === 'left' ? left : left.map(([x, y]) => [100 - x, y]).reverse();
  }
  function categoryIcon(category) {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('mythology-category-icon');
    const paths = {
      attaque: 'M21 3 L20 9 L10 19 L5 14 L15 4 Z M3 12 L12 21 M7 17 L3 21',
      defense: 'M12 2 L21 6 V12 C21 17 17 20 12 22 C7 20 3 17 3 12 V6 Z M12 7 V17',
      enchantement: 'M12 2 L20 7 L20 17 L12 22 L4 17 L4 7 Z M12 6 L12 18 M8 10 L16 14 M8 14 L16 10',
      'ressource-utilitaire': 'M6 21 C5 11 10 5 21 3 C21 14 15 20 8 18 M4 22 L16 10'
    };
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', paths[category] || 'M12 4 L20 12 L12 20 L4 12 Z M12 8 L12 13 M12 16 L12 17');
    svg.append(path); return svg;
  }
  function addChoiceBorder(card, side) {
    const points = cardGeometry(side), ns = 'http://www.w3.org/2000/svg';
    card.style.clipPath = `polygon(${points.map(([x, y]) => `${x}% ${y}%`).join(', ')})`;
    const svg = document.createElementNS(ns, 'svg'); svg.classList.add('mythology-choice-border');
    svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
    for (const kind of ['glow', 'edge', 'glint']) {
      const polygon = document.createElementNS(ns, 'polygon'); polygon.classList.add('mythology-choice-' + kind);
      polygon.setAttribute('points', points.map(point => point.join(',')).join(' '));
      polygon.setAttribute('pathLength', '100'); polygon.setAttribute('vector-effect', 'non-scaling-stroke'); svg.append(polygon);
    }
    card.append(svg);
  }
  function createCard(id, { side = 'left', variant = 'standard' } = {}) {
    const legend = E.Mythology.get(id), gameplay = E.Mythology.getGameplay(id);
    if (!legend) throw new TypeError(`Légende inconnue : ${id}`);
    const card = element('article', 'mythology-card');
    card.dataset.legendId = legend.id; card.dataset.side = side;
    card.dataset.variant = variant;
    card.style.setProperty('--mythology-primary', legend.visuals.primaryColor);
    card.style.setProperty('--mythology-secondary', legend.visuals.secondaryColor || legend.visuals.primaryColor);
    const heading = element('header', 'mythology-heading');
    const category = element('span', 'mythology-category');
    if (variant === 'choice') category.append(categoryIcon(gameplay.category));
    category.append(document.createTextNode(categoryLabel(gameplay.category)));
    heading.append(element('h3', 'mythology-name', legend.name), category);
    const description = variant === 'choice' ? gameplay.shortDescription || gameplay.description?.split(/(?<=[.!?])\s/)[0] : gameplay.displayDescription || gameplay.description;
    const illustration = createIllustration(id, side);
    // Cartes de choix en partie : niveau de la légende dans la collection du joueur et bonus de puissance,
    // en surimpression sur l’illustration pour ne rien déplacer dans la carte.
    if (variant === 'choice' && E.LegendLevels) {
      const level = E.LegendLevels.profileLevel(legend.id);
      if (level > 0) {
        const power = E.LegendLevels.powerLabel(legend.id, level);
        const badge = element('span', 'mythology-level', `Niv. ${level}${power ? ` · ${power.replace('puissance ', '')}` : ''}`);
        badge.title = `Niveau ${level} dans votre collection${power ? ` · ${power}` : ''}`;
        illustration.append(badge);
      }
    }
    card.append(heading, illustration,
      element('p', 'mythology-power', description || 'Pouvoir non configuré.'));
    if (gameplay.parameters && variant !== 'choice') {
      const labels = {
        durationSeconds: ['Durée', ' s'], burnDurationSeconds: ['Terrain brûlé', ' s'],
        mountainDamage: ['Depuis une Montagne', ' dégâts'], productionMultiplier: ['Rendement', ' ×'],
        resurrectionWindowSeconds: ['Période de résurrection', ' s'],
        plainsResurrectionWindowSeconds: ['Depuis une Plaine', ' s']
      };
      const stats = element('dl', 'mythology-parameters');
      for (const [key, [label, unit]] of Object.entries(labels)) {
        const value = gameplay.parameters[key];
        if (typeof value !== 'number') continue;
        stats.append(element('dt', '', label), element('dd', '', `${value.toLocaleString('fr-FR')}${unit}`));
      }
      if (stats.children.length) card.append(stats);
    }
    const status = legend.implementation.status === 'implemented' ? 'Pouvoir disponible' :
      gameplay.status === 'confirmed' ? 'Pouvoir à implémenter' : 'Pouvoir à définir';
    card.append(element('p', 'mythology-status', status));
    if (variant === 'choice') {
      card.classList.add('mythology-choice'); card.setAttribute('role', 'button');
      card.tabIndex = 0; card.setAttribute('aria-pressed', 'false');
      card.setAttribute('aria-label', `${legend.name} · ${categoryLabel(gameplay.category)}`);
      addChoiceBorder(card, side);
    }
    return card;
  }
  function createPair(id, { rightId = id, variant = 'standard' } = {}) {
    const pair = element('section', 'mythology-pair');
    pair.setAttribute('aria-label', `${E.Mythology.get(id)?.name || id} à gauche, ${E.Mythology.get(rightId)?.name || rightId} à droite`);
    pair.append(createCard(id, { side: 'left', variant }), createCard(rightId, { side: 'right', variant }));
    return pair;
  }
  function createCrystalPreview({ leftId = E.Mythology.all[0].id, rightId = E.Mythology.all[1].id, mode = 'preview' } = {}) {
    const root = element('section', 'mythology-crystal-preview');
    root.dataset.mode = mode;
    const heading = element('header', 'mythology-crystal-heading');
    heading.append(element('p', 'mythology-crystal-eyebrow', mode === 'match' ? 'EREDITÀ · RENFORTS MYTHOLOGIQUES' : 'ATELIER VISUEL · EREDITÀ'),
      element('h2', '', 'Cristal des renforts'),
      element('p', '', 'Ouvrez le cristal, puis choisissez votre renfort.'));
    const selectors = element('div', 'mythology-crystal-selectors'), selects = [];
    [leftId, rightId || leftId].forEach((id, index) => {
      const label = element('label', '', index ? 'Renfort de droite' : 'Renfort de gauche');
      const select = document.createElement('select'); select.dataset.side = index ? 'right' : 'left';
      E.Mythology.all.forEach(legend => {
        const option = element('option', '', legend.name); option.value = legend.id; select.append(option);
      });
      const legend = E.Mythology.get(id);
      if (!legend) { const option = element('option', '', `Légende inconnue : ${id}`); option.value = id; select.prepend(option); }
      select.value = legend?.id || id; label.append(select); selectors.append(label); selects.push(select);
    });
    const composition = element('div', 'mythology-crystal-composition');
    const choiceTitle = element('h2', 'mythology-choice-title', 'CHOISISSEZ VOTRE RENFORT');
    choiceTitle.hidden = true;
    const stage = element('div', 'mythology-crystal-stage');
    stage.setAttribute('role', 'button'); stage.tabIndex = 0;
    stage.setAttribute('aria-label', 'Ouvrir le cristal des deux renforts');
    stage.append(element('span', 'mythology-crystal-hint', 'Ouvrir le cristal'));
    const results = element('div', 'mythology-crystal-results');
    composition.append(choiceTitle, stage, results);
    const status = element('p', 'mythology-crystal-phase', 'Préparation de l’aperçu…');
    status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    const controls = element('div', 'mythology-crystal-controls');
    const replay = element('button', '', 'Rejouer'), pause = element('button', '', 'Pause');
    replay.type = pause.type = 'button'; replay.disabled = pause.disabled = true;
    controls.append(replay, pause);
    const paletteInfo = element('div', 'mythology-crystal-palette');
    const notices = element('p', 'mythology-crystal-notices');
    root.append(heading, composition, status, selectors, controls, paletteInfo, notices);
    if (mode === 'match') { selectors.hidden = controls.hidden = paletteInfo.hidden = true; }
    let single = mode === 'match' && rightId === null;
    let lastStatus = '', lastExposed = null, lastRun = 0, selected = null;
    let selectionLocked = false, selectionConfirmed = false, interactionEnabled = true;
    function syncStage(state) {
      const enabled = interactionEnabled && state.ready && !state.closing && (mode === 'match' ? !selectionLocked : !state.started);
      stage.setAttribute('aria-disabled', String(!enabled));
      stage.tabIndex = enabled ? 0 : -1;
      if (mode === 'match') stage.setAttribute('aria-expanded', String(state.started));
    }
    function clearChoice() {
      selected = null; selectionLocked = selectionConfirmed = false; delete root.dataset.selectedSide; delete root.dataset.selectionState;
      results.querySelectorAll('.mythology-choice').forEach(card => {
        card.classList.remove('is-selected'); card.setAttribute('aria-pressed', 'false');
      });
    }
    function renderSelection() {
      const palette = E.Mythology.getCrystalPalette(selects[0].value, selects[1].value);
      results.replaceChildren(); paletteInfo.replaceChildren();
      clearChoice();
      if (palette.left && palette.right) results.append(createPair(palette.left.id, { rightId: palette.right.id, variant: 'choice' }));
      if (single) results.querySelector('[data-side="right"]')?.remove();
      root.dataset.single = String(single);
      for (const side of ['left', 'right']) {
        const color = palette[side]; if (!color) continue;
        const row = element('p', '');
        row.append(element('strong', '', color.name + ' '));
        for (const field of ['primaryColor', 'secondaryColor']) {
          if (!color[field]) continue;
          const swatch = element('span', 'mythology-crystal-swatch');
          // Valeurs validées par le catalogue : aucune couleur de remplacement.
          if (!palette.issues.some(issue => issue.side === side && issue.field === field)) swatch.style.backgroundColor = color[field];
          swatch.setAttribute('aria-hidden', 'true'); row.append(swatch, document.createTextNode(color[field] + ' '));
        }
        paletteInfo.append(row);
      }
      const messages = palette.issues.map(issue => issue.message);
      for (const side of ['left', 'right']) {
        if (palette[side] && E.Mythology.getIllustration(palette[side].id, side).missing) {
          messages.push(`Illustration manquante pour ${palette[side].name}.`);
        }
      }
      if (palette.provisional) messages.push('Palettes provisoires du catalogue, à valider.');
      if (palette.missingSecondary.length) messages.push('Couleur secondaire non renseignée (facultative) : ' +
        palette.missingSecondary.map(side => palette[side].name).join(', ') + '. Seule la couleur principale est utilisée.');
      notices.textContent = messages.join(' ');
      if (mode === 'match') notices.hidden = palette.issues.length === 0;
      root.dataset.paletteReady = String(palette.ready);
    }
    renderSelection();
    const crystal = E.MythologyCrystal.create({ host: stage, leftId: selects[0].value, rightId: selects[1].value, autoPlay: false, onState(state) {
      if (state.runId !== lastRun) { lastRun = state.runId; clearChoice(); }
      root.style.setProperty('--cards-progress', String(state.cardsProgress));
      root.style.setProperty('--cards-opacity', String(Math.min(1, state.cardsProgress * 5)));
      root.dataset.started = String(state.started);
      root.dataset.paused = String(state.paused);
      choiceTitle.hidden = state.cardsProgress <= 0;
      const exposed = state.cardsProgress >= 1 && !state.closing;
      if (exposed !== lastExposed) { results.setAttribute('aria-hidden', String(!exposed)); results.inert = !exposed; lastExposed = exposed; }
      replay.disabled = !state.ready || (state.playing && !state.paused);
      pause.disabled = !state.ready || state.reducedMotion || !state.playing;
      pause.textContent = state.paused ? 'Reprendre' : 'Pause';
      syncStage(state);
      const text = state.error || (!state.palette.ready ? state.palette.issues.map(issue => issue.message).join(' ') :
        selectionLocked && selected ? (selectionConfirmed ? 'Renfort retenu : ' : 'Validation du choix : ') + E.Mythology.get(selected.legendId).name :
        state.phase === 'loading' ? 'Préparation de l’aperçu…' : !state.started ? (single ? 'Découvrez votre dernier renfort disponible' : 'Cliquez sur le cristal pour découvrir les deux renforts') :
        state.paused ? 'Animation en pause' : !state.playing ? (single ? 'Dernier renfort disponible' : 'Les deux renforts sont révélés') :
        state.cardsProgress >= 1 ? 'Choisissez un renfort' : state.seconds < state.cardsAppearAt ? 'Les deux énergies se rassemblent…' : 'Les cartes se déploient…');
      if (text !== lastStatus) { status.textContent = text; lastStatus = text; }
      stage.dataset.phase = state.phase;
    }});
    const activate = () => {
      if (!interactionEnabled || selectionLocked || crystal.diagnostics.closing) return false;
      if (mode === 'match' && crystal.diagnostics.started) {
        root.dispatchEvent(new CustomEvent('eredita:mythology-close', { bubbles: true }));
        return true;
      }
      if (!crystal.activate()) return false;
      root.dispatchEvent(new CustomEvent('eredita:mythology-open', { bubbles: true }));
      return true;
    };
    const activateKey = event => {
      if (event.target === stage && ['Enter', ' '].includes(event.key)) { event.preventDefault(); if (!event.repeat) activate(); }
    };
    stage.addEventListener('click', activate); stage.addEventListener('keydown', activateKey);
    function choose(event) {
      const card = event.target.closest('.mythology-choice');
      const state = crystal.diagnostics;
      if (!interactionEnabled || selectionLocked || !card || !results.contains(card) || state.closing || state.cardsProgress < 1 || !state.ready) return;
      if (event.type === 'keydown') { if (!['Enter', ' '].includes(event.key)) return; event.preventDefault(); if (event.repeat) return; }
      if (selected?.side === card.dataset.side) return;
      clearChoice(); card.classList.add('is-selected'); card.setAttribute('aria-pressed', 'true');
      selected = Object.freeze({ legendId: card.dataset.legendId, side: card.dataset.side,
        pair: Object.freeze({ leftId: selects[0].value, rightId: selects[1].value }), runId: crystal.diagnostics.runId, preview: mode !== 'match' });
      root.dataset.selectedSide = selected.side;
      if (mode === 'match') {
        selectionLocked = true;
        syncStage(crystal.diagnostics);
        root.dataset.selectionState = 'sending'; status.textContent = 'Validation du choix…';
      }
      // Signal de présentation uniquement : aucun appel au moteur des pouvoirs.
      root.dispatchEvent(new CustomEvent('eredita:mythology-select', { bubbles: true, detail: selected }));
    }
    results.addEventListener('click', choose); results.addEventListener('keydown', choose);
    const resetReveal = () => { clearChoice(); crystal.setSelection(selects[0].value, selects[1].value); };
    const change = () => { renderSelection(); crystal.setSelection(selects[0].value, selects[1].value); };
    selects.forEach(select => select.addEventListener('change', change));
    replay.addEventListener('click', () => crystal.play());
    pause.addEventListener('click', () => crystal.diagnostics.paused ? crystal.resume() : crystal.pause());
    return { element: root, crystal, get selection() { return selected; },
      // La partie réarme la même instance : aucun nouveau renderer à chaque tête FIFO.
      setPair(left, right) {
        single = right == null;
        const a = E.Mythology.get(left), b = E.Mythology.get(right || left);
        if (!a || !b) throw new TypeError('Paire mythologique inconnue');
        selects[0].value = a.id; selects[1].value = b.id; change();
      },
      resetReveal,
      setInteractionEnabled(enabled) {
        interactionEnabled = Boolean(enabled); root.inert = !interactionEnabled;
        syncStage(crystal.diagnostics);
      },
      resolveSelection(result) {
        if (!result?.accepted) { clearChoice(); status.textContent = 'Choix refusé. Vous pouvez réessayer.'; return; }
        selectionLocked = selectionConfirmed = true; root.dataset.selectionState = 'confirmed';
        if (selected) status.textContent = 'Renfort retenu : ' + E.Mythology.get(selected.legendId).name;
      },
      dispose() {
      crystal.dispose(); selects.forEach(select => select.removeEventListener('change', change));
      stage.removeEventListener('click', activate); stage.removeEventListener('keydown', activateKey);
      results.removeEventListener('click', choose); results.removeEventListener('keydown', choose);
    } };
  }
  function attachIllustrationMotion(viewport, legend, { motion, flash }) {
    const asset = legend.visuals.motion;
    if (!asset) return null;
    const video = element('video', 'mythology-codex-video');
    video.muted = video.defaultMuted = true; video.loop = true; video.playsInline = true;
    video.setAttribute('muted', ''); video.setAttribute('playsinline', ''); video.setAttribute('aria-hidden', 'true');
    video.preload = 'none'; video.disablePictureInPicture = true;
    viewport.querySelector('.mythology-illustration-crop').append(video);
    let disposed = false, wanted = false, storyVisible = false, active = false, inView = true, pending = false;
    function reveal() {
      if (disposed || !wanted || !storyVisible || !inView || document.hidden || motion.matches || video.readyState < 2 || video.seeking || video.paused) return;
      if (!active) { flash(); active = true; viewport.classList.add('has-motion'); }
    }
    function start() {
      if (disposed || !wanted || !inView || document.hidden || motion.matches) return;
      // Aucun téléchargement de vidéo avant le clic sur le cristal de cette fiche.
      if (!video.hasAttribute('src')) video.src = asset.src;
      if (pending || !video.paused) { reveal(); return; }
      pending = true;
      video.play().then(() => { pending = false; reveal(); }).catch(() => {
        pending = false;
        // Une lecture refusée ou interrompue laisse l’illustration originale visible.
        if (!disposed && video.paused) { active = false; viewport.classList.remove('has-motion'); }
      });
    }
    function syncVisibility() {
      if (disposed) return;
      if (motion.matches) { active = false; viewport.classList.remove('has-motion'); }
      if (!wanted || !inView || document.hidden || motion.matches) video.pause(); else start();
    }
    function failed() { active = false; viewport.classList.remove('has-motion'); video.pause(); }
    video.addEventListener('playing', reveal); video.addEventListener('loadeddata', reveal); video.addEventListener('seeked', reveal);
    video.addEventListener('error', failed);
    const observer = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(entries => {
      inView = entries[0].isIntersecting; syncVisibility();
    }) : null;
    observer?.observe(viewport);
    document.addEventListener('visibilitychange', syncVisibility); motion.addEventListener('change', syncVisibility);
    return {
      prepare(show) {
        wanted = show;
        if (show) { if (video.readyState > 0) video.currentTime = 0; start(); }
        else if (!active) video.pause();
      },
      setStory(show) {
        wanted = storyVisible = show;
        if (show) { start(); reveal(); }
        else { flash(); active = false; viewport.classList.remove('has-motion'); video.pause(); }
      },
      dispose() {
        if (disposed) return;
        disposed = true; wanted = false; video.pause(); observer?.disconnect();
        document.removeEventListener('visibilitychange', syncVisibility); motion.removeEventListener('change', syncVisibility);
        video.removeAttribute('src'); video.load(); video.remove();
      }
    };
  }
  // Bibliothèque des légendes : une étagère par classe, un livre par légende.
  // Ouvrir un livre le sort de l’étagère et l’ouvre, posé au bas de l’écran ; la fiche du grimoire
  // (texte, illustration, cristal pouvoir/histoire) s’élève alors hors de ses pages. Les pages restent
  // libres pour accueillir plus tard les modèles 3D (réalité virtuelle).
  function mountCollection(host) {
    const legends = E.Mythology.all, total = legends.length;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const timings = E.Config.mythology.codex;
    const compact = matchMedia('(max-width: 760px), (max-height: 560px)');
    // Mouvement réduit, téléphone ou petite hauteur : le livre s’ouvre sans animation 3D.
    const reduced = () => motion.matches || compact.matches;
    const roman = n => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'][n] || String(n);
    const heights = [97, 90, 100, 93, 88], widths = [82, 74, 90, 78, 70];
    const collectionStatus = id => E.StarProfile?.legendStatus(id) || { owned: false, level: 0, progress: 0, maxed: false, copies: 0 };
    function paintBookStatus(legend, book) {
      const status = collectionStatus(legend.id);
      const levelMark = book.querySelector('.legend-book-level');
      levelMark.querySelectorAll('i').forEach((mark, i) => mark.classList.toggle('is-on', status.level > i));
      levelMark.querySelector('b').style.setProperty('--p', String(status.owned ? status.progress : 0));
      book.classList.toggle('is-owned', status.owned);
      book.title = `${legend.name} · ${categoryLabel(legend.gameplay.category)} · ${status.owned ? 'niveau ' + status.level : 'non obtenue'}`;
      book.setAttribute('aria-label', 'Ouvrir le livre de ' + book.title);
    }

    function paintCollectionLine(id) {
      const status = collectionStatus(id);
      const pips = element('span', 'legend-collection-pips'); pips.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 4; i += 1) pips.append(element('i', status.level > i ? 'is-on' : ''));
      const bar = element('span', 'legend-collection-bar'); const fill = element('b', '');
      fill.style.setProperty('--p', String(status.maxed ? 1 : status.owned ? status.progress : 0)); bar.append(fill);
      bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', String(Math.round((status.maxed ? 1 : status.owned ? status.progress : 0) * 100)));
      bar.setAttribute('aria-label', 'Progression vers le niveau suivant');
      const power = status.owned ? E.LegendLevels?.powerLabel(id, status.level) : '';
      const label = status.owned ? `Niveau ${status.level}${power ? ` · ${power}` : ''}` : 'Non obtenue';
      const detail = E.StarOpeningUI?.progressLabel(status) || '';
      // Décision du 29 novembre 2026 : seules les légendes obtenues sortent du cristal en partie.
      collectionLine.replaceChildren(pips, element('strong', '', label), bar,
        element('span', '', status.owned ? detail : 'Ne sort pas du cristal en partie · une Étoile du destin mythique peut la révéler'));
      collectionLine.classList.toggle('is-owned', Boolean(status.owned));
      purchase.hidden = status.owned;
      if (!purchase.hidden) {
        const balance = E.StarProfile.snapshot().neutral;
        purchaseButton.disabled = balance < purchasePrice;
        purchaseBalance.textContent = purchaseButton.disabled
          ? `${balance} poussières neutres disponibles · il en manque ${purchasePrice - balance}`
          : `${balance} poussières neutres disponibles`;
      }
    }
    const library = element('section', 'legend-library');
    library.setAttribute('aria-label', `Bibliothèque des ${total} légendes de Corse`);
    const intro = element('p', 'legend-library-intro', `${total} légendes, une île. Choisissez un livre pour l’ouvrir.`);
    const bookcase = element('div', 'legend-bookcase');
    const books = new Map();
    const order = [];
    // Décor (non interactif) : livres anonymes de part et d’autre des légendes, pile couchée et bougie.
    const leathers = ['#4a1c14', '#2b3a2a', '#232a3b', '#5a3b1e', '#3a2416', '#6b4a24', '#3d1e2a', '#2f2b21'];
    const candle = side => {
      const node = element('span', 'legend-candle is-' + side); node.setAttribute('aria-hidden', 'true');
      node.append(element('span', 'legend-candle-flame'));
      return node;
    };
    function shelfFiller(seed, side, stacked) {
      const group = element('span', 'legend-shelf-filler is-' + side); group.setAttribute('aria-hidden', 'true');
      const spines = Array.from({ length: 6 }, (_, i) => {
        const k = seed * 11 + i * 3 + (side === 'right' ? 5 : 0);
        const spine = element('i', 'legend-filler-spine');
        spine.style.setProperty('--w', 15 + (k * 7) % 13 + 'px');
        spine.style.setProperty('--h', 56 + (k * 13) % 32 + '%');
        spine.style.setProperty('--c', leathers[(k * 5) % leathers.length]);
        return spine;
      });
      // Le livre le plus proche des légendes penche contre ses voisins.
      spines[side === 'left' ? spines.length - 1 : 0].classList.add('is-leaning');
      group.append(...spines);
      if (stacked) {
        const stack = element('span', 'legend-filler-stack');
        [58, 66, 52].forEach((width, i) => {
          const flat = element('i', ''); flat.style.setProperty('--w', width + 'px'); flat.style.setProperty('--c', leathers[(seed + i * 3) % leathers.length]);
          stack.append(flat);
        });
        // Pile couchée contre les livres de légendes, côté opposé à la bougie.
        side === 'left' ? group.append(stack) : group.prepend(stack);
      }
      return group;
    }
    let shelfIndex = 0;
    for (const category of E.Mythology.categories) {
      const members = legends.filter(legend => legend.gameplay.category === category);
      if (!members.length) continue;
      const shelf = element('section', 'legend-shelf'); shelf.dataset.category = category;
      const plaque = element('header', 'legend-shelf-plaque');
      const titleId = 'legend-shelf-' + category;
      const title = element('h3', '', categoryLabel(category)); title.id = titleId;
      plaque.append(categoryIcon(category), title, element('span', '', `${members.length} livre${members.length > 1 ? 's' : ''}`));
      shelf.setAttribute('aria-labelledby', titleId);
      const row = element('div', 'legend-shelf-books');
      // Bougie du côté extérieur du meuble, pile de livres couchés du côté du pilastre central.
      const candleSide = shelfIndex % 2 ? 'right' : 'left';
      shelf.dataset.candle = candleSide;
      row.append(shelfFiller(shelfIndex, 'left', candleSide === 'right'));
      members.forEach((legend, index) => {
        const number = legends.indexOf(legend) + 1;
        const book = element('button', 'legend-book'); book.type = 'button';
        book.dataset.legendId = legend.id; book.dataset.category = category;
        book.style.setProperty('--book-color', legend.visuals.primaryColor);
        book.style.setProperty('--book-accent', legend.visuals.secondaryColor || '#d8b46a');
        book.style.setProperty('--book-height', heights[(number + index) % heights.length] + '%');
        book.style.setProperty('--book-width', widths[(number * 3 + index) % widths.length] + 'px');
        const cameo = element('span', 'legend-book-cameo');
        const art = legend.visuals.normal;
        const img = document.createElement('img'); img.src = art.src; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
        img.style.objectPosition = `${art.focusX ?? 50}% 30%`;
        cameo.append(img);
        // Collection (Étoile du destin) : quatre repères de niveau et progression vers le suivant.
        const levelMark = element('span', 'legend-book-level'); levelMark.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < 4; i += 1) levelMark.append(element('i', ''));
        levelMark.append(element('b', ''));
        const spineTitle = element('span', 'legend-book-title'); spineTitle.append(element('span', '', legend.name));
        book.append(element('span', 'legend-book-band'), cameo, spineTitle,
          levelMark, element('span', 'legend-book-band is-bottom'));
        paintBookStatus(legend, book);
        books.set(legend.id, book); order.push(legend.id); row.append(book);
      });
      row.append(shelfFiller(shelfIndex, 'right', candleSide === 'left'));
      shelf.append(plaque, row, element('div', 'legend-shelf-plank'), candle(candleSide));
      bookcase.append(shelf);
      shelfIndex++;
    }
    const footnote = element('p', 'legend-library-footnote', 'En partie, le cristal vous propose deux légendes. À vous de choisir celle qui changera le cours du combat.');
    const announcement = element('p', 'legend-library-announcement'); announcement.setAttribute('aria-live', 'polite');

    // ---- Livre ouvert et fiche projetée ----
    const reader = element('div', 'legend-reader'); reader.hidden = true;
    reader.setAttribute('role', 'dialog'); reader.setAttribute('aria-modal', 'true');
    // Fond du livre ouvert : la bibliothèque reste visible derrière un pupitre de noyer éclairé par deux bougies.
    const backdrop = element('div', 'legend-reader-backdrop');
    backdrop.append(candle('left'), candle('right'));
    const codex = element('section', 'mythology-codex legend-projection');
    codex.setAttribute('aria-label', 'Fiche de la légende');
    const feature = element('section', 'mythology-codex-feature');
    feature.setAttribute('aria-label', 'Présentation de la légende');
    const collectionLine = element('div', 'legend-collection-status');
    const purchasePrice = E.Config.legendLevels.purchasePrice;
    const purchase = element('div', 'legend-purchase');
    purchase.hidden = true;
    const purchaseButton = element('button', 'button button-primary legend-purchase-button', `Acheter pour ${purchasePrice} poussières d’étoile`);
    purchaseButton.type = 'button';
    const purchaseBalance = element('span', 'legend-purchase-balance');
    purchaseBalance.id = 'legend-purchase-balance';
    purchaseButton.setAttribute('aria-describedby', purchaseBalance.id);
    const purchaseFeedback = element('p', 'legend-purchase-feedback');
    purchaseFeedback.setAttribute('role', 'status');
    purchase.append(purchaseButton, purchaseBalance);
    codex.append(feature, collectionLine, purchase, purchaseFeedback);
    const beam = element('div', 'legend-beam'); beam.setAttribute('aria-hidden', 'true');
    const desk = element('div', 'legend-desk'); desk.setAttribute('aria-hidden', 'true');
    const tilt = element('div', 'legend-tilt');
    const openBook = element('div', 'legend-open-book');
    const base = element('div', 'legend-book-base');
    const pages = element('div', 'legend-book-pages');
    pages.append(element('span', 'legend-book-page is-left'), element('span', 'legend-book-page is-right'));
    // Emplacement réservé aux futurs modèles 3D posés dans le livre ouvert.
    const bookStage = element('div', 'legend-book-stage'); bookStage.dataset.legendStage = '';
    const cover = element('div', 'legend-cover');
    const coverFront = element('div', 'legend-cover-front');
    cover.append(coverFront, element('div', 'legend-cover-inside'));
    openBook.append(base, pages, bookStage, cover);
    tilt.append(openBook); desk.append(tilt);
    const navButton = delta => {
      const button = element('button', 'legend-reader-nav ' + (delta < 0 ? 'is-previous' : 'is-next'));
      button.type = 'button'; button.dataset.legendNav = String(delta);
      button.append(element('span', 'legend-reader-nav-arrow', delta < 0 ? '‹' : '›'), element('small', '', delta < 0 ? 'Livre précédent' : 'Livre suivant'), element('strong', ''));
      return button;
    };
    const previousButton = navButton(-1), nextButton = navButton(1);
    const closeButton = element('button', 'legend-reader-close', '×'); closeButton.type = 'button';
    closeButton.setAttribute('aria-label', 'Refermer le livre et le ranger');
    // Le narrateur raconte la légende du livre ouvert (ajout du concepteur, 3 décembre 2026, js/narrator.js).
    const narratorBox = element('div', 'legend-narrator'); narratorBox.hidden = !E.Narrator;
    const narratorPortrait = element('span', 'legend-narrator-portrait'); narratorPortrait.setAttribute('aria-hidden', 'true');
    const narratorText = element('p', 'legend-narrator-text'); narratorText.setAttribute('role', 'status');
    const narratorButton = element('button', 'legend-narrator-toggle'); narratorButton.type = 'button';
    narratorBox.append(narratorPortrait, narratorText, narratorButton);
    reader.append(backdrop, beam, codex, desk, previousButton, nextButton, closeButton, narratorBox);
    library.append(intro, bookcase, footnote, announcement);
    host.replaceChildren(library);
    // Le livre ouvert couvre tout l’écran : rattaché au document, hors des panneaux défilants.
    document.body.append(reader);

    // ---- Fiche du grimoire (comportement d’origine) ----
    const crystalButton = element('button', 'mythology-codex-crystal'); crystalButton.type = 'button';
    const stage = element('span', 'mythology-codex-crystal-stage'); stage.setAttribute('aria-hidden', 'true');
    stage.append(element('span', 'mythology-codex-crystal-fallback'));
    const crystalLabel = element('span', 'mythology-codex-crystal-label');
    crystalButton.append(stage, crystalLabel);
    crystalButton.setAttribute('aria-controls', 'mythology-codex-copy');
    let crystal = null, currentCard, currentCopy, currentArt, headingTemplate, parametersTemplate, illustrationMotion = null, flashLayer;
    let disposed = false, turning = false, view = 'power', transitionId = 0, selectedId = null;
    let busy = false, token = 0;
    const timers = new Set(), animations = new Set();
    function later(callback, delay) {
      const timer = setTimeout(() => { timers.delete(timer); if (!disposed) callback(); }, delay);
      timers.add(timer);
    }
    function animate(node, frames, options) {
      const animation = node.animate?.(frames, options);
      if (!animation) return;
      animations.add(animation);
      animation.finished.then(() => animations.delete(animation), () => animations.delete(animation));
      return animation;
    }
    // Animations de mise en scène du livre (sautées en mouvement réduit et sur téléphone).
    const stageAnimate = (node, frames, options) => reduced() ? null : animate(node, frames, options);
    const settle = animation => animation ? animation.finished.catch(() => {}) : Promise.resolve();
    function cancelTransition() {
      transitionId++;
      timers.forEach(clearTimeout); timers.clear();
      currentCopy?.getAnimations?.().forEach(animation => animation.cancel());
      currentArt?.getAnimations?.().forEach(animation => animation.cancel());
      turning = false; crystalButton.setAttribute('aria-disabled', 'false');
    }
    function flashIllustration() {
      if (disposed || motion.matches || !flashLayer) return;
      flashLayer.getAnimations?.().forEach(animation => animation.cancel());
      animate(flashLayer, [{ opacity: 0 }, { opacity: timings.flashOpacity, offset: .2 }, { opacity: 0 }],
        { duration: timings.flashDuration, easing: 'ease-out' });
    }
    function createCopy() {
      const legend = E.Mythology.get(selectedId), gameplay = E.Mythology.getGameplay(selectedId);
      const copy = element('div', 'mythology-codex-copy'); copy.id = 'mythology-codex-copy';
      const heading = headingTemplate.cloneNode(true);
      heading.prepend(element('p', 'mythology-codex-mode', view === 'story' ? 'RÉCIT DE CORSE' : 'POUVOIR EN JEU'));
      const description = element('div', 'mythology-power mythology-codex-description' + (view === 'story' ? ' mythology-codex-story' : ''));
      if (view === 'story') {
        description.setAttribute('role', 'region'); description.setAttribute('aria-label', 'Histoire de ' + legend.name); description.tabIndex = 0;
        description.append(element('p', 'mythology-codex-story-title', legend.lore.subtitle));
      }
      for (const paragraph of view === 'story' ? legend.lore.paragraphs : gameplay.menuDescription) description.append(element('p', '', paragraph));
      copy.append(heading, description);
      if (view === 'story') copy.append(element('p', 'mythology-codex-read-hint', 'Faites défiler pour poursuivre le récit ↓'));
      if (view === 'power' && parametersTemplate) copy.append(parametersTemplate.cloneNode(true));
      return copy;
    }
    function updateControl() {
      const name = E.Mythology.get(selectedId).name;
      currentCard.dataset.view = feature.dataset.view = view;
      crystalButton.setAttribute('aria-pressed', String(view === 'story'));
      crystalButton.setAttribute('aria-label', view === 'story' ? 'Revoir le pouvoir de ' + name : 'Lire l’histoire de ' + name);
      crystalLabel.textContent = view === 'story' ? 'SON POUVOIR' : 'SON HISTOIRE';
      crystalButton.hidden = !E.Mythology.get(selectedId).lore;
    }
    function toggleView() {
      if (disposed || turning || busy || !E.Mythology.get(selectedId)?.lore) return;
      const transition = ++transitionId;
      turning = true; crystalButton.setAttribute('aria-disabled', 'true');
      illustrationMotion?.prepare(view === 'power');
      crystal?.play();
      const still = motion.matches;
      if (!still) animate(currentCopy, [{ opacity: 1 }, { opacity: 0 }], { duration: timings.textDuration, fill: 'forwards' });
      const swap = () => {
        const before = currentArt.getBoundingClientRect();
        view = view === 'power' ? 'story' : 'power'; updateControl();
        currentCopy.getAnimations?.().forEach(animation => animation.cancel());
        const replacement = createCopy(); currentCopy.replaceWith(replacement); currentCopy = replacement;
        if (illustrationMotion) illustrationMotion.setStory(view === 'story'); else flashIllustration();
        const after = currentArt.getBoundingClientRect();
        if (!still) {
          const slide = animate(currentArt, [{ transform: `translate(${before.x - after.x}px, ${before.y - after.y}px)` }, { transform: 'none' }],
            { duration: timings.slideDuration, easing: 'cubic-bezier(.22,1,.36,1)' });
          const text = animate(currentCopy, [{ opacity: 0, transform: `translateX(${view === 'story' ? 18 : -18}px)` }, { opacity: 1, transform: 'none' }],
            { duration: timings.slideDuration - timings.textDuration, delay: timings.textDuration, fill: 'backwards', easing: 'ease-out' });
          // Attendre la fin réelle des images animées, même si le navigateur ralentit.
          Promise.all([slide?.finished, text?.finished]).then(finish, () => {});
        }
        announcement.textContent = (view === 'story' ? 'Histoire de ' : 'Pouvoir en jeu de ') + E.Mythology.get(selectedId).name;
      };
      const finish = () => { if (disposed || transitionId !== transition) return; turning = false; crystalButton.setAttribute('aria-disabled', 'false'); };
      if (still) { swap(); finish(); } else later(swap, timings.swapAt);
    }
    crystalButton.addEventListener('click', toggleView);
    crystalButton.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') crystal?.setHovered(true); });
    crystalButton.addEventListener('pointerleave', () => crystal?.setHovered(crystalButton.matches(':focus-visible')));
    crystalButton.addEventListener('focus', () => crystal?.setHovered(crystalButton.matches(':focus-visible') || crystalButton.matches(':hover')));
    crystalButton.addEventListener('blur', () => crystal?.setHovered(crystalButton.matches(':hover')));
    function select(id) {
      illustrationMotion?.dispose(); illustrationMotion = null;
      cancelTransition(); view = 'power';
      selectedId = id;
      purchaseFeedback.textContent = '';
      const legend = E.Mythology.get(id), card = createCard(id);
      currentCard = card;
      card.classList.add('mythology-codex-portrait');
      card.querySelector('.mythology-category').prepend(categoryIcon(legend.gameplay.category));
      card.querySelector('img')?.setAttribute('loading', 'eager');
      const index = element('p', 'mythology-codex-index', 'LÉGENDE ' + String(legends.findIndex(item => item.id === id) + 1).padStart(2, '0') + ' / ' + total);
      card.querySelector('.mythology-heading').prepend(index);
      headingTemplate = card.querySelector('.mythology-heading'); parametersTemplate = card.querySelector('.mythology-parameters');
      currentArt = card.querySelector('.mythology-illustration'); currentCopy = createCopy();
      flashLayer = element('span', 'mythology-codex-media-flash'); flashLayer.setAttribute('aria-hidden', 'true'); currentArt.append(flashLayer);
      flashLayer.style.backgroundColor = legend.visuals.motion?.flashColor || '';
      illustrationMotion = attachIllustrationMotion(currentArt, legend, { motion, flash: flashIllustration });
      updateControl(); card.replaceChildren(currentCopy, currentArt, crystalButton);
      feature.style.setProperty('--mythology-primary', legend.visuals.primaryColor);
      feature.replaceChildren(card);
      paintCollectionLine(id);
      crystal?.setSelection(id, id); crystal?.setHovered(false);
      // Livre posé : couleur et couverture de la légende.
      reader.style.setProperty('--book-color', legend.visuals.primaryColor);
      reader.style.setProperty('--book-accent', legend.visuals.secondaryColor || '#d8b46a');
      reader.setAttribute('aria-label', 'Livre de ' + legend.name);
      coverFront.replaceChildren();
      const medallion = element('span', 'legend-cover-medallion');
      const img = document.createElement('img'); img.src = legend.visuals.normal.src; img.alt = '';
      img.style.objectPosition = `${legend.visuals.normal.focusX ?? 50}% 35%`; medallion.append(img);
      coverFront.append(medallion, element('strong', '', legend.name));
      for (const [button, delta] of [[previousButton, -1], [nextButton, 1]]) {
        const target = E.Mythology.get(neighbour(id, delta));
        button.querySelector('strong').textContent = target.name;
        button.setAttribute('aria-label', (delta < 0 ? 'Livre précédent : ' : 'Livre suivant : ') + target.name);
      }
      markShelf();
    }
    function ensureCrystal() {
      if (crystal || disposed) return;
      crystal = E.MythologyCrystal.create({ host: stage, leftId: selectedId, rightId: selectedId, autoPlay: false, presentation: 'codex',
        onState: state => {
          stage.dataset.ready = String(state.ready); stage.dataset.phase = state.phase; stage.dataset.run = String(state.runId);
          stage.dataset.color = state.palette.left?.primaryColor || '';
          stage.dataset.magic = String(state.magicVisible); stage.dataset.lightning = String(state.lightningVisible);
        } });
    }
    function neighbour(id, delta) { return order[(order.indexOf(id) + delta + order.length) % order.length]; }
    let portrait = null;
    const telling = () => E.Narrator?.line?.id === 'legend:' + selectedId;
    function paintNarrator() {
      if (!E.Narrator || !selectedId) return;
      const name = E.Mythology.get(selectedId).name, speaking = telling(), allowed = E.Narrator.voicesAllowed;
      const text = speaking ? `Le narrateur raconte ${name}…` : allowed ? 'Le narrateur peut vous raconter cette légende.' : 'Activez les effets sonores pour écouter le narrateur.';
      if (narratorText.textContent !== text) narratorText.textContent = text;
      narratorButton.textContent = speaking ? 'Se taire' : 'Écouter';
      narratorButton.setAttribute('aria-label', speaking ? 'Faire taire le narrateur' : 'Écouter le narrateur raconter ' + name);
      narratorButton.disabled = !speaking && !allowed;
      narratorBox.dataset.speaking = String(speaking);
    }
    function narrate(id) { E.Narrator?.presentLegend(id); paintNarrator(); }
    narratorButton.addEventListener('click', () => { if (telling()) E.Narrator.stop('legend'); else narrate(selectedId); });
    const stopNarratorListener = E.Narrator?.on(paintNarrator);
    document.addEventListener('eredita:audio-change', paintNarrator);
    function markShelf() {
      for (const [id, book] of books) {
        const out = id === selectedId && !reader.hidden;
        book.classList.toggle('is-out', out); book.setAttribute('aria-expanded', String(out));
      }
    }
    // Les lignes sortent du livre : la fiche s’élève depuis les pages, et y retourne.
    const rise = () => {
      stageAnimate(beam, [{ opacity: 0 }, { opacity: 1 }], { duration: 520, easing: 'ease-out' });
      return settle(stageAnimate(codex, [
        { opacity: 0, transform: 'translateY(34vh) scale(.42)', filter: 'blur(10px) brightness(1.8)' },
        { opacity: 1, offset: .45 },
        { opacity: 1, transform: 'none', filter: 'none' }], { duration: 640, easing: 'cubic-bezier(.2,.8,.25,1)' }));
    };
    const sink = (duration = 380) => {
      stageAnimate(beam, [{ opacity: 1 }, { opacity: 0 }], { duration, fill: 'forwards' });
      return settle(stageAnimate(codex, [
        { opacity: 1, transform: 'none', filter: 'none' },
        { opacity: 0, transform: 'translateY(34vh) scale(.42)', filter: 'blur(10px) brightness(1.8)' }], { duration, easing: 'cubic-bezier(.5,0,.75,.3)', fill: 'forwards' }));
    };
    function flight() {
      const spine = books.get(selectedId).getBoundingClientRect(), target = desk.getBoundingClientRect();
      return { dx: spine.left + spine.width / 2 - (target.left + target.width / 2), dy: spine.top + spine.height / 2 - (target.top + target.height / 2),
        scale: Math.max(.15, Math.min(1, spine.height / Math.max(1, target.height) * .6)) };
    }
    async function open(id, { sound = true } = {}) {
      if (disposed || !books.has(id)) return;
      if (!reader.hidden) { if (id !== selectedId) navigate(order.indexOf(id) > order.indexOf(selectedId) ? 1 : -1, id); return; }
      if (sound) E.Audio?.playEffect('pageAdd');
      const run = ++token; busy = true;
      reader.getAnimations?.({ subtree: true }).forEach(animation => animation.cancel());
      reader.hidden = false; reader.dataset.state = 'closed';
      select(id); ensureCrystal();
      if (sound) narrate(id); else paintNarrator();
      announcement.textContent = 'Livre ouvert : ' + E.Mythology.get(id).name;
      if (!reduced()) {
        codex.style.opacity = '0';
        const { dx, dy, scale } = flight();
        stageAnimate(backdrop, [{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' });
        await settle(stageAnimate(desk, [{ transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }],
          { duration: 460, easing: 'cubic-bezier(.2,.8,.25,1)' }));
        if (run !== token || disposed) return;
        reader.dataset.state = 'opening';
        const ease = 'cubic-bezier(.45,.05,.25,1)';
        await Promise.all([
          settle(stageAnimate(cover, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-180deg)' }], { duration: 700, easing: ease })),
          settle(stageAnimate(openBook, [{ transform: 'translateX(-25%)' }, { transform: 'translateX(0)' }], { duration: 700, easing: ease })),
          settle(stageAnimate(base, [{ clipPath: 'inset(0 0 0 50%)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 700, easing: ease })),
          settle(stageAnimate(pages, [{ clipPath: 'inset(0 0 0 50%)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 700, easing: ease }))
        ]);
        if (run !== token || disposed) return;
        codex.style.opacity = '';
        await rise();
        if (run !== token || disposed) return;
      }
      reader.dataset.state = 'open'; busy = false;
      closeButton.focus({ preventScroll: true });
      // Portrait 3D du conteur monté une fois le livre ouvert : son chargement (modèle, shaders) ne fait pas
      // saccader l’animation d’ouverture sur les appareils modestes. La voix, elle, commence dès le clic.
      portrait ??= E.NarratorModel?.mountPortrait(narratorPortrait) || null;
    }
    async function navigate(delta, targetId = null) {
      if (busy || disposed || reader.hidden || !selectedId) return;
      const run = ++token; busy = true;
      reader.dataset.state = 'opening';
      E.Audio?.playEffect(delta > 0 ? 'pageAdd' : 'pageRemove');
      await sink(300);
      if (run !== token || disposed) return;
      codex.getAnimations().forEach(animation => animation.cancel()); beam.getAnimations().forEach(animation => animation.cancel());
      select(targetId || neighbour(selectedId, delta));
      narrate(selectedId);
      announcement.textContent = 'Livre ouvert : ' + E.Mythology.get(selectedId).name;
      await rise();
      if (run !== token || disposed) return;
      reader.dataset.state = 'open'; busy = false;
    }
    async function close() {
      if (reader.hidden || disposed) return;
      const run = ++token; busy = true;
      reader.dataset.state = 'closing';
      E.Narrator?.stop('legend');
      E.Audio?.playEffect('pageRemove');
      cancelTransition();
      illustrationMotion?.setStory(false);
      const book = books.get(selectedId);
      if (!reduced()) {
        await sink(420);
        if (run !== token || disposed) return;
        const ease = 'cubic-bezier(.45,.05,.25,1)';
        await Promise.all([
          settle(stageAnimate(cover, [{ transform: 'rotateY(-180deg)' }, { transform: 'rotateY(0deg)' }], { duration: 520, easing: ease, fill: 'forwards' })),
          settle(stageAnimate(openBook, [{ transform: 'translateX(0)' }, { transform: 'translateX(-25%)' }], { duration: 520, easing: ease, fill: 'forwards' })),
          settle(stageAnimate(base, [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 0 50%)' }], { duration: 520, easing: ease, fill: 'forwards' })),
          settle(stageAnimate(pages, [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 0 50%)' }], { duration: 520, easing: ease, fill: 'forwards' }))
        ]);
        if (run !== token || disposed) return;
        const { dx, dy, scale } = flight();
        stageAnimate(backdrop, [{ opacity: 1 }, { opacity: 0 }], { duration: 360, fill: 'forwards' });
        await settle(stageAnimate(desk, [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .7 }, { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 0 }],
          { duration: 400, easing: 'cubic-bezier(.5,0,.75,.2)', fill: 'forwards' }));
        if (run !== token || disposed) return;
      }
      // Les animations gardées à leur état final doivent disparaître avant la prochaine ouverture.
      animations.forEach(animation => animation.cancel()); animations.clear();
      reader.getAnimations?.({ subtree: true }).forEach(animation => animation.cancel());
      illustrationMotion?.dispose(); illustrationMotion = null;
      portrait?.dispose(); portrait = null;
      reader.hidden = true; delete reader.dataset.state; busy = false;
      markShelf();
      book?.focus({ preventScroll: true });
      announcement.textContent = 'Livre rangé : ' + E.Mythology.get(selectedId).name;
    }
    bookcase.addEventListener('click', event => {
      const book = event.target.closest('.legend-book');
      if (book) open(book.dataset.legendId);
    });
    bookcase.addEventListener('keydown', event => {
      const book = event.target.closest('.legend-book');
      if (!book) return;
      // Entrée et Espace ouvrent le livre une seule fois (pas de second clic natif).
      if (['Enter', ' '].includes(event.key)) { event.preventDefault(); if (!event.repeat) open(book.dataset.legendId); return; }
      const all = [...books.values()], at = all.indexOf(book);
      const next = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? (at + 1) % all.length
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? (at - 1 + all.length) % all.length
          : event.key === 'Home' ? 0 : event.key === 'End' ? all.length - 1 : null;
      if (next !== null) { event.preventDefault(); all[next].focus(); }
    });
    reader.addEventListener('click', event => {
      if (event.target === backdrop || event.target === reader) return close();
      if (event.target.closest('.legend-reader-close')) return close();
      const nav = event.target.closest('[data-legend-nav]');
      if (nav) return navigate(Number(nav.dataset.legendNav));
    });
    // Échap range le livre, où que soit le focus ; les flèches feuillettent les livres.
    const onEscape = event => {
      if (event.key !== 'Escape' || reader.hidden) return;
      event.preventDefault(); event.stopPropagation(); close();
    };
    document.addEventListener('keydown', onEscape, true);
    function refreshCollection() {
      for (const legend of legends) paintBookStatus(legend, books.get(legend.id));
      if (!reader.hidden && selectedId) paintCollectionLine(selectedId);
    }
    purchaseButton.addEventListener('click', () => {
      if (busy || reader.hidden || purchaseButton.disabled) return;
      const purchased = E.StarProfile.buyLegend(selectedId);
      refreshCollection();
      purchaseFeedback.textContent = purchased
        ? `${E.Mythology.get(selectedId).name} rejoint votre collection.`
        : 'Achat impossible. Vérifiez votre solde et réessayez.';
      if (purchased) closeButton.focus({ preventScroll: true });
    });
    window.addEventListener('eredita:profile-changed', refreshCollection);
    reader.addEventListener('keydown', event => {
      if (event.target.closest('.mythology-codex-story')) return;
      if (event.key === 'ArrowRight' || event.key === 'PageDown') { event.preventDefault(); navigate(1); }
      if (event.key === 'ArrowLeft' || event.key === 'PageUp') { event.preventDefault(); navigate(-1); }
      if (event.key === 'Tab') {
        const focusable = [...reader.querySelectorAll('button:not(:disabled):not([hidden]), [tabindex="0"]')].filter(node => node.offsetParent !== null);
        if (!focusable.length) return;
        const first = focusable[0], last = focusable.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });
    return {
      open, close, get openId() { return reader.hidden ? null : selectedId; }, get view() { return view; }, get busy() { return busy || turning; },
      bookStage,
      dispose() {
        if (disposed) return;
        disposed = true; token++; cancelTransition();
        E.Narrator?.stop('legend'); stopNarratorListener?.(); portrait?.dispose(); portrait = null;
        document.removeEventListener('eredita:audio-change', paintNarrator);
        document.removeEventListener('keydown', onEscape, true);
        window.removeEventListener('eredita:profile-changed', refreshCollection);
        animations.forEach(animation => animation.cancel()); animations.clear();
        illustrationMotion?.dispose(); crystal?.dispose(); library.remove(); reader.remove();
      }
    };
  }
  function createInventory(state, selections, onSelect, selectedOfferId = null) {
    const list = element('div', 'mythology-inventory-list');
    const available = selections.filter(selection => selection.status !== 'activated');
    if (!available.length) {
      const empty = element('div', 'mythology-stock-empty');
      empty.append(categoryIcon('enchantement'), element('strong', '', 'Le destin vous attend'),
        element('p', '', 'Les légendes choisies au cristal apparaîtront ici.'));
      list.append(empty);
    }
    for (const selection of available) {
      const legend = E.Mythology.get(selection.legendId);
      const row = element('button', 'mythology-stock-legend'); row.type = 'button';
      row.dataset.offerId = selection.offerId; row.dataset.legendId = legend.id;
      row.style.setProperty('--mythology-primary', legend.visuals.primaryColor);
      const pending = selection.status === 'activation-pending';
      const label = legend.name + ' · ' + (legend.gameplay.displayDescription || legend.gameplay.description);
      row.title = label; row.setAttribute('aria-label', label);
      row.setAttribute('aria-pressed', String(selectedOfferId === selection.offerId));
      row.disabled = state.paused || !['awaiting-activation', 'activation-pending'].includes(selection.status);
      row.classList.toggle('is-pending', pending);
      row.setAttribute('aria-busy', String(pending));
      const frame = element('span', 'mythology-stock-frame');
      frame.append(createIllustration(legend.id, 'left'));
      const category = element('span', 'mythology-stock-category', categoryLabel(legend.gameplay.category));
      category.prepend(categoryIcon(legend.gameplay.category));
      row.append(frame, element('span', 'mythology-stock-name', legend.name), category);
      if (pending) row.append(element('span', 'mythology-stock-status', 'Validation…'));
      row.addEventListener('click', () => onSelect(selection.offerId));
      list.append(row);
    }
    return list;
  }
  let activePreview = null;
  function openCrystalPreview(options = {}) {
    activePreview?.close();
    const dialog = element('dialog', 'mythology-crystal-dialog');
    dialog.setAttribute('aria-label', 'Aperçu du cristal des renforts');
    const closeButton = element('button', 'mythology-crystal-close', 'Fermer'); closeButton.type = 'button';
    const preview = createCrystalPreview(options);
    dialog.append(closeButton, preview.element); document.body.append(dialog);
    let cleaned = false;
    function close() { if (dialog.open) dialog.close(); cleanup(); }
    function cleanup() {
      if (cleaned) return; cleaned = true;
      preview.dispose(); dialog.remove();
      if (activePreview?.dialog === dialog) { activePreview = null; E.MenuScene?.refreshVisibility(); }
    }
    closeButton.addEventListener('click', close); dialog.addEventListener('close', cleanup, { once: true });
    activePreview = { dialog, element: preview.element, crystal: preview.crystal, get selection() { return preview.selection; }, close };
    dialog.showModal(); E.MenuScene?.setVisible(false); closeButton.focus();
    return activePreview;
  }
  E.MythologyUI = Object.freeze({ createCard, createPair, createIllustration, cardGeometry, createCrystalPreview, openCrystalPreview, mountCollection, createInventory, activationMessage,
    get crystalPreview() { return activePreview; } });
  // Montage uniquement sur demande explicite, sans changer le menu ni les routes de jeu.
  if (typeof document !== 'undefined' && typeof location !== 'undefined') {
    const query = new URLSearchParams(location.search);
    if (query.get('crystal') === 'preview') {
      const open = () => openCrystalPreview({ leftId: query.get('left') || undefined, rightId: query.get('right') || undefined });
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', open, { once: true }); else open();
    }
  }
}());
