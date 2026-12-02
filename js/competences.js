(function () {
  "use strict";

  const { branches, saveKey, equipmentLimit, initialDust, read, write, progression } = window.Eredita.CompetenceProfile;
  const skills = new Map(competenceSkills.map(skill => [skill.id, skill]));
  const defaults = { colors: branches.map(branch => branch.color), ratio: 84, glow: 55, sizes: [15, 23, 38] };
  const load = () => progression({ ...defaults, ...read() }, competenceSkills);
  let state = load();
  let anchor = null;
  let closeTimer;
  let sticky = false;
  let hovering = false;
  let suppressFocus = false;

  const tree = document.getElementById("tree");
  const viewport = tree.parentElement;
  const header = document.querySelector("header");
  const popup = document.getElementById("skill-popup");
  const wallet = document.getElementById("wallet");
  const counter = document.getElementById("equipped-count");
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const level = id => state.levels[id] || 0;
  const equipped = id => state.equipped.includes(id);
  const hasEquipmentSlot = () => state.equipped.length < equipmentLimit;
  const point = skill => [skill.x, skill.y];

  function save() {
    // Conserver les changements de l’Étoile du destin effectués dans un autre onglet.
    const { levels, equipped, banks, neutral } = state;
    write({ ...read(), levels, equipped, banks, neutral });
  }

  function requirement({ branch, index }) {
    if (index === 15) {
      const missing = competenceSkills.some(skill => skill.branch === branch && skill.index < 15 && !level(skill.id));
      return missing ? "Débloquer les 15 autres compétences." : "";
    }
    if (index % 4 === 3) {
      const count = [index - 3, index - 2, index - 1].filter(i => level(branch + "-" + i)).length;
      return count < 2 ? "Débloquer au moins deux petites compétences de ce palier." : "";
    }
    return index >= 4 && !level(branch + "-" + (Math.floor(index / 4) * 4 - 1))
      ? "Débloquer la grande compétence précédente." : "";
  }

  function canBuy(skill) {
    const rank = level(skill.id);
    return rank < 3 && (rank > 0 || !requirement(skill)) &&
      (equipped(skill.id) || hasEquipmentSlot()) &&
      state.neutral + state.banks[skill.branch] >= skill.prices[rank];
  }

  function buy(skill) {
    if (!canBuy(skill)) return;
    const rank = level(skill.id);
    const price = skill.prices[rank];
    // La réserve de la branche est utilisée en premier. Chaque poussière neutre
    // manquante est dépensée directement au même taux, dans cette seule branche.
    const specialized = Math.min(state.banks[skill.branch], price);
    state.banks[skill.branch] -= specialized;
    state.neutral -= price - specialized;
    state.levels[skill.id] = rank + 1;
    equip(skill);
    updateProgress();
  }

  function equip(skill) {
    if (!level(skill.id) || equipped(skill.id) || !hasEquipmentSlot()) return false;
    state.equipped.push(skill.id);
    return true;
  }

  function downgrade(skill) {
    const rank = level(skill.id);
    if (!rank) return;
    state.banks[skill.branch] += skill.prices[rank - 1];
    if (rank > 1) {
      state.levels[skill.id] = rank - 1;
    } else {
      delete state.levels[skill.id];
      state.equipped = state.equipped.filter(id => id !== skill.id);
      removeOrphans();
    }
    updateProgress();
  }

  // Après le retour d'une compétence au niveau zéro, l'arbre vérifie que chaque
  // compétence débloquée a toujours un chemin valide. Sinon, elle est retirée
  // entièrement et chacun de ses niveaux est remboursé dans la réserve de sa branche.
  // On recommence jusqu'à ce que plus rien ne change (effet en cascade).
  function removeOrphans() {
    let removed;
    do {
      removed = false;
      for (const skill of competenceSkills) {
        const rank = level(skill.id);
        if (!rank || !requirement(skill)) continue;
        for (let i = 0; i < rank; i++) state.banks[skill.branch] += skill.prices[i];
        delete state.levels[skill.id];
        state.equipped = state.equipped.filter(id => id !== skill.id);
        removed = true;
      }
    } while (removed);
  }

  function updateProgress() {
    save();
    renderProgress();
  }

  function octagon(radius) {
    return Array.from({ length: 8 }, (_, i) => {
      const angle = i * Math.PI / 4;
      return `${Math.sin(angle) * radius},${-Math.cos(angle) * radius}`;
    }).join(" ");
  }

  function star(radius) {
    const q = radius * competenceDesign.starPointWidth;
    return `M0 ${-radius} L${q} ${-q} L${radius} 0 L${q} ${q} L0 ${radius} L${-q} ${q} L${-radius} 0 L${-q} ${-q}Z`;
  }

  function drawTree() {
    const { primaryStarScale, secondaryStarScale, secondaryStarRotation, octagonRadius, starStrokeWidth } = competenceDesign;
    let markup = `<defs><filter id="glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="2.5"/></filter></defs>
      <path d="M35 310H1165" stroke="#746044" opacity=".45"/>`;

    branches.forEach(({ label, color }, branch) => {
      const group = competenceSkills.filter(skill => skill.branch === branch);
      for (let tier = 0; tier < 4; tier++) {
        const end = point(group[tier * 4 + 3]);
        const previous = tier ? point(group[tier * 4 - 1]) : [600, 310];
        for (let i = 0; i < 3; i++) {
          const skill = group[tier * 4 + i];
          markup += `<path class="edge" data-edge="${skill.id}" style="--branch:${color}"
            d="M${previous} L${point(skill)} L${end}" fill="none" opacity=".65"/>`;
        }
      }
      const x = [50, 1150, 1150, 50][branch];
      const y = [280, 350, 280, 350][branch];
      markup += `<text x="${x}" y="${y}" text-anchor="${x === 50 ? "start" : "end"}" fill="${color}"
        font-family="Georgia" font-size="23" letter-spacing="3">${label.toUpperCase()}</text>`;
    });

    markup += `<polygon points="${octagon(43)}" transform="translate(600 310)" fill="#1c1915" stroke="#bfa46f" stroke-width="2"/>
      <text id="tree-count" x="600" y="305" text-anchor="middle" fill="#e6d5b0" font-size="21"></text>
      <text x="600" y="323" text-anchor="middle" fill="#bba786" font-size="9">ÉQUIPÉES</text>`;

    for (const skill of competenceSkills) {
      const { id, x, y, index, branch } = skill;
      const sizeIndex = index === 15 ? 2 : index % 4 === 3 ? 1 : 0;
      const savedSize = state.sizes?.[sizeIndex];
      const radius = Number.isFinite(savedSize) && savedSize > 0 ? savedSize : defaults.sizes[sizeIndex];
      const starRadius = radius * 49 / octagonRadius;
      const strokeWidth = starStrokeWidth * radius / octagonRadius;
      const iconHalfSize = radius * .65;
      markup += `<g class="node" tabindex="0" role="button" aria-haspopup="dialog" aria-controls="skill-popup" aria-expanded="false"
        data-id="${id}" transform="translate(${x} ${y})" style="--branch:${branches[branch].color}">
        <path class="level-star primary-star" d="${star(starRadius * primaryStarScale)}" stroke-width="${strokeWidth}"/>
        <path class="level-star secondary-star" d="${star(starRadius * secondaryStarScale)}"
          transform="rotate(${secondaryStarRotation})" stroke-width="${strokeWidth}"/>
        <polygon class="halo" points="${octagon(radius)}" fill="none" stroke-width="5" filter="url(#glow)"
          opacity="${Number.isFinite(state.glow) ? state.glow / 100 : .55}"/>
        <polygon class="frame" points="${octagon(radius)}" stroke-width="1.7"/>
        <polygon class="inner-frame" points="${octagon(radius - 3)}" fill="none" opacity=".45"/>
        <image href="${competenceIcons[id]}" x="${-iconHalfSize}" y="${-iconHalfSize}"
          width="${iconHalfSize * 2}" height="${iconHalfSize * 2}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"/>
      </g>`;
    }

    tree.innerHTML = markup;
  }

  function dustLogo(branch) {
    if (!branch) return '<span class="dust-logo neutral-logo" aria-hidden="true"></span>';
    return branch.wheat
      ? `<span class="dust-logo wheat-logo" style="--branch:${branch.color}" aria-hidden="true"><img src="${branch.logo}" alt=""></span>`
      : `<span class="dust-logo masked-logo" style="--branch:${branch.color}; --dust-mask:url('${new URL(branch.logo, document.baseURI)}')" aria-hidden="true"></span>`;
  }

  function renderProgress() {
    const count = state.equipped.length + "/" + equipmentLimit;
    counter.textContent = "Compétences équipées : " + count;
    document.getElementById("tree-count").textContent = count;
    wallet.innerHTML = branches.map((branch, i) => `<span class="dust-counter">${dustLogo(branch)}
      <span>${branch.label}</span><strong>${state.banks[i]}</strong></span>`).join("") +
      `<span class="dust-counter neutral">${dustLogo()}<span>Poussière neutre</span><strong>${state.neutral}</strong></span>`;
    for (const node of tree.querySelectorAll(".node")) {
      const skill = skills.get(node.dataset.id);
      const rank = level(skill.id);
      const isEquipped = equipped(skill.id);
      node.dataset.level = rank;
      node.classList.toggle("is-equipped", isEquipped);
      node.setAttribute("aria-label", skill.name + " — niveau " + rank + " — " + status(rank, isEquipped));
    }
    for (const edge of tree.querySelectorAll(".edge")) edge.classList.toggle("unlocked-edge", level(edge.dataset.edge) > 0);
    if (anchor) renderPopup();
  }

  function status(rank, isEquipped) {
    return rank === 0 ? "Verrouillée" : isEquipped ? "Équipée" : "Déséquipée";
  }

  // Ces deux fiches présentent deux statistiques distinctes dans une même cellule.
  function evolutionRows(skill) {
    if (skill.id === "0-11") {
      return [
        ["PV", skill.bonuses.map(bonus => bonus.split("/")[0].trim())],
        ["Dégâts", skill.bonuses.map(bonus => bonus.split("/")[1].trim())]
      ];
    }
    if (skill.id === "1-10") {
      return [
        ["PV", skill.bonuses.map(bonus => bonus.match(/\d+\s*pv/i)[0])],
        ["Dégâts", skill.bonuses.map(bonus => bonus.match(/\d+ dégâts?/)[0])]
      ];
    }
    return [["", skill.bonuses]];
  }

  function renderPopup() {
    const skill = skills.get(anchor.dataset.id);
    const rank = level(skill.id);
    const branch = branches[skill.branch];
    const isEquipped = equipped(skill.id);
    const prerequisite = rank ? "" : requirement(skill);
    const activeAction = popup.contains(document.activeElement) ? document.activeElement.dataset.action : null;
    const wasFocused = popup.contains(document.activeElement);
    popup.style.setProperty("--branch", branch.color);
    const rows = evolutionRows(skill).map(([label, values]) => `<div class="evolution-row">
      ${label ? `<strong class="evolution-label">${label}</strong>` : ""}
      <ol class="evolution">${values.map((value, i) => `<li class="${i + 1 < rank ? "past" : i + 1 === rank ? "current" : "future"}"
        ${i + 1 === rank ? 'aria-current="step"' : ""}>
        <small>${i + 1 < rank ? "✓ " : ""}Niveau ${i + 1}</small><span>${escapeHtml(value)}</span></li>`).join("")}</ol>
    </div>`).join("");
    const price = rank < 3 ? `<div class="next-price">${dustLogo(branch)} <span>Niveau ${rank + 1} · <strong>${skill.prices[rank]} poussières</strong></span></div>` : "";
    const afford = rank === 3 || state.neutral + state.banks[skill.branch] >= skill.prices[rank];
    const atEquipmentLimit = !isEquipped && !hasEquipmentSlot();
    popup.innerHTML = `<div class="popup-header">
      <span class="popup-icon"><img src="${competenceIcons[skill.id]}" alt=""></span>
      <div><small class="popup-branch">${branch.label}</small><h2 id="skill-name">${escapeHtml(skill.name)}</h2></div>
      <button class="popup-close" type="button" data-action="close" aria-label="Fermer">×</button>
      </div>
      <p class="skill-state">Niveau ${rank}/3 <span>·</span> ${status(rank, isEquipped)}</p>
      <p class="skill-description">${escapeHtml(skill.desc)}</p>
      ${prerequisite ? `<p class="skill-requirement">${prerequisite}</p>` : ""}
      <div class="evolution-list" aria-label="Évolution">${rows}</div>
      ${price}
      <div class="popup-actions">
        ${rank === 3 ? '<strong class="maximum">Niveau maximum</strong>'
          : canBuy(skill) ? `<button type="button" data-action="buy">${rank ? "Améliorer" : "Débloquer"}</button>` : ""}
        ${rank ? `<button type="button" data-action="downgrade"
          aria-label="Retirer un niveau et récupérer ${skill.prices[rank - 1]} poussières de la branche ${branch.label}">
          Retirer un niveau · +${skill.prices[rank - 1]} ${dustLogo(branch)}</button>` : ""}
        ${rank && !isEquipped && !atEquipmentLimit ? '<button type="button" data-action="equip">Équiper</button>' : ""}
      </div>
      ${!prerequisite && !afford ? '<p class="skill-notice">Poussière insuffisante.</p>' : ""}
      ${atEquipmentLimit ? `<p class="skill-notice">${equipmentLimit}/${equipmentLimit} places occupées. Ramène une compétence équipée au niveau zéro pour libérer sa place.</p>` : ""}
      ${!Object.hasOwn(window.Eredita.CompetenceMatch.effects, skill.id) ? '<p class="skill-notice">Effet en partie à préciser.</p>' : ""}`;
    placePopup();
    if (wasFocused) {
      const next = [...popup.querySelectorAll("button:not(:disabled)")].find(button => button.dataset.action === activeAction);
      (next || popup).focus({ preventScroll: true });
    }
  }

  function placePopup() {
    if (!anchor) return;
    const box = anchor.querySelector(".frame").getBoundingClientRect();
    const visible = viewport.getBoundingClientRect();
    const view = window.visualViewport;
    const leftEdge = view?.offsetLeft ?? 0;
    const topEdge = view?.offsetTop ?? 0;
    const rightEdge = leftEdge + (view?.width ?? document.documentElement.clientWidth);
    const bottomEdge = topEdge + (view?.height ?? window.innerHeight);
    const margin = 8;
    if (box.right < Math.max(leftEdge, visible.left) || box.left > Math.min(visible.right, rightEdge) ||
        box.bottom < topEdge || box.top > bottomEdge) {
      closePopup();
      return;
    }
    const headerBottom = header.getBoundingClientRect().bottom;
    const freeBelowHeader = bottomEdge - headerBottom - 2 * margin;
    const minTop = Math.max(topEdge, freeBelowHeader >= 260 ? headerBottom : topEdge) + margin;
    popup.style.maxHeight = Math.max(0, bottomEdge - margin - minTop) + "px";
    popup.style.maxWidth = Math.max(0, rightEdge - leftEdge - 2 * margin) + "px";
    const width = popup.offsetWidth;
    const height = popup.offsetHeight;
    // La fiche se colle juste à côté de la compétence (peu de déplacement des yeux),
    // du côté qui a le plus de place, sans jamais recouvrir la compétence survolée.
    const gap = 12;
    const roomRight = rightEdge - box.right;
    const roomLeft = box.left - leftEdge;
    const x = roomRight >= width + gap + margin || roomRight >= roomLeft
      ? Math.min(box.right + gap, rightEdge - margin - width)
      : Math.max(leftEdge + margin, box.left - gap - width);
    const centerY = (box.top + box.bottom - height) / 2;
    const y = Math.max(minTop, Math.min(centerY, bottomEdge - margin - height));
    popup.style.left = x + "px";
    popup.style.top = y + "px";
  }

  function showPopup(node, keepOpen = false) {
    clearTimeout(closeTimer);
    if (anchor && anchor !== node) anchor.setAttribute("aria-expanded", "false");
    if (node !== anchor) sticky = false;
    anchor = node;
    sticky ||= keepOpen;
    node.setAttribute("aria-expanded", "true");
    popup.inert = false;
    renderPopup();
    if (anchor) popup.classList.add("is-visible");
  }

  function closePopup(restoreFocus = false) {
    clearTimeout(closeTimer);
    const previous = anchor;
    previous?.setAttribute("aria-expanded", "false");
    anchor = null;
    sticky = false;
    hovering = false;
    popup.inert = true;
    popup.classList.remove("is-visible");
    if (restoreFocus && previous) {
      suppressFocus = true;
      previous.focus({ preventScroll: true });
      suppressFocus = false;
    }
  }

  function scheduleClose() {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      if (!sticky && !hovering && !popup.contains(document.activeElement)) closePopup();
    }, 280);
  }

  const nodeAt = target => target instanceof Element ? target.closest(".node") : null;
  tree.addEventListener("pointerover", event => {
    const node = nodeAt(event.target);
    if (!node || event.pointerType === "touch" || nodeAt(event.relatedTarget) === node) return;
    hovering = true;
    showPopup(node);
  });
  tree.addEventListener("pointerout", event => {
    const node = nodeAt(event.target);
    if (!node || node !== anchor || event.pointerType === "touch" || nodeAt(event.relatedTarget) === node) return;
    hovering = false;
    // Survol à la souris : la fiche disparaît dès que le curseur quitte la compétence.
    if (!sticky && !popup.contains(document.activeElement)) closePopup();
  });
  popup.addEventListener("pointerenter", () => { if (anchor) { hovering = true; clearTimeout(closeTimer); } });
  popup.addEventListener("pointerleave", () => { hovering = false; scheduleClose(); });
  tree.addEventListener("click", event => {
    const node = nodeAt(event.target);
    if (!node) return;
    const skill = skills.get(node.dataset.id);
    const touch = event.pointerType === "touch" || event.sourceCapabilities?.firesTouchEvents;
    // La fiche se ferme au départ de la souris : le clic équipe aussi une compétence
    // déjà débloquée qu'on ne peut plus améliorer (ex. niveau 3 déséquipée).
    if (!touch) {
      if (canBuy(skill)) buy(skill);
      else if (equip(skill)) updateProgress();
    }
    if (anchor !== node || touch) showPopup(node, touch);
  });
  tree.addEventListener("contextmenu", event => {
    const node = nodeAt(event.target);
    if (!node) return;
    event.preventDefault();
    if (event.pointerType === "touch" || event.sourceCapabilities?.firesTouchEvents) return;
    downgrade(skills.get(node.dataset.id));
    if (anchor !== node) showPopup(node);
  });
  tree.addEventListener("focusin", event => {
    const node = nodeAt(event.target);
    if (node && !suppressFocus && node.matches(":focus-visible")) showPopup(node);
  });
  tree.addEventListener("focusout", scheduleClose);
  tree.addEventListener("keydown", event => {
    const node = nodeAt(event.target);
    if (!node || !["Enter", " ", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    showPopup(node);
    (popup.querySelector('.popup-actions button:not(:disabled)') || popup).focus({ preventScroll: true });
  });
  popup.addEventListener("focusout", scheduleClose);
  popup.addEventListener("click", event => {
    const action = event.target.closest("button")?.dataset.action;
    if (!anchor || !action) return;
    if (action === "close") {
      closePopup(popup.contains(document.activeElement));
      return;
    }
    const skill = skills.get(anchor.dataset.id);
    if (action === "buy") buy(skill);
    if (action === "downgrade") downgrade(skill);
    if (action === "equip" && equip(skill)) updateProgress();
  });
  for (const type of ["copy", "cut", "paste", "selectstart", "dragstart"]) {
    document.addEventListener(type, event => event.preventDefault());
  }
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && anchor) closePopup(popup.contains(document.activeElement));
  });
  document.addEventListener("pointerdown", event => {
    if (anchor && !popup.contains(event.target) && !nodeAt(event.target)) closePopup();
  });
  window.addEventListener("scroll", placePopup, { passive: true });
  viewport.addEventListener("scroll", placePopup, { passive: true });
  window.addEventListener("resize", placePopup);
  window.visualViewport?.addEventListener("resize", placePopup);
  window.visualViewport?.addEventListener("scroll", placePopup);
  function reloadProgress() {
    state = load();
    renderProgress();
  }
  window.addEventListener("eredita:profile-changed", reloadProgress);
  window.addEventListener("storage", event => {
    if (event.key === saveKey || event.key === null) reloadProgress();
  });

  document.getElementById("reset").onclick = () => {
    if (!window.confirm("Réinitialiser la progression ? Les images et le design sont conservés.")) return;
    state.levels = {};
    state.equipped = [];
    state.neutral = initialDust;
    state.banks = [0, 0, 0, 0];
    closePopup();
    updateProgress();
  };

  drawTree();
  renderProgress();
  viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
}());
