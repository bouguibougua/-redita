// Glisser-déposer des habitants (ajout du concepteur du 30 novembre 2026) : on attrape la fiche d’un habitant dans
// le panneau « Habitants », on la lâche sur le plateau (3D ou 2D) et l’endroit décide de l’ordre. Un popup suit le
// curseur et annonce l’action, ou la raison d’un refus. Les ordres passent par les commandes existantes
// (assignResidentMission, releaseResident, transferResident) : mêmes règles, même autorité réseau que les boutons.
//
//   propre champ (culture)  → Agriculture (Agriculteur)      champ ou élevage adverse → Attaque en Ravageur
//   propre élevage          → Élevage (Berger)               reste du camp adverse    → Attaque en Guerrier
//   eau (Littoral, lac)     → Pêche (Pêcheur)                propre village (enclos)  → Rendre disponible
//   milieu du terrain       → Défense                        vers la frontière        → Chasse (Chasseur)
//
// Une autre colonne est refusée, sauf avec la compétence Tacticien prête : l’habitant rejoint alors le village de
// cette colonne avant de recevoir l’ordre.
//
// Sur un Serponchju (ajout du 1er décembre 2026) : dans sa propre région, tâche Chasse sur ce Serponchju ; dans la
// région adverse, Attaque en Archer, ce Serponchju d’abord puis le village adverse (commande huntSerponchju).
//
// Même geste pour les cultures et les élevages (ajout du même jour) : une option du panneau d’emplacement
// (Blé, Châtaigne, Chèvres…) se lâche sur un emplacement de n’importe lequel de ses villages ; mêmes conditions et
// même coût que le bouton (placeCrop, placeLivestock).
(function () {
  "use strict";
  const E = window.Eredita = window.Eredita || {};
  const cfg = () => E.Config.residentDrag;
  let pending = null, drag = null, ghost = null, frame = 0, point = null, refusalTimer = 0;

  // Distance depuis la porte de son propre village (0) vers la frontière (50).
  const depth = (playerId, position) => playerId === "red" ? position : 100 - position;

  function inWater(village, hit) {
    if (hit.lake) return true;
    if (village?.biome !== "littoral") return false;
    const range = E.Config.maritime?.waterRanges?.[village.ownerId];
    return Boolean(range) && hit.position >= range.min && hit.position <= range.max;
  }

  // Ordre demandé par l’endroit visé, avant toute vérification.
  function intent(state, source, hit) {
    const village = state.players[hit.playerId]?.villages[hit.lane];
    if (!village) return null;
    const content = hit.kind === "slot" ? village.slots[hit.slotIndex]?.content : null;
    if (hit.playerId !== source.playerId) {
      return ["crop", "livestock"].includes(content?.category) ? { mission: "attaque", choice: "ravageur" } : { mission: "attaque", choice: "guerrier" };
    }
    if (content?.category === "crop") return { mission: "agriculture" };
    if (content?.category === "livestock") return { mission: "elevage" };
    const distance = depth(hit.playerId, hit.position);
    if (hit.kind === "building" || distance <= cfg().villageZone) return { mission: "disponible" };
    if (inWater(village, hit)) return { mission: "peche" };
    return { mission: distance < cfg().huntStart ? "defense" : "chasse" };
  }

  function label(resident, wanted) {
    if (wanted.mission === "disponible") return "🏠 Rendre disponible";
    const job = E.Config.jobs[wanted.mission];
    if (job) return `${job.icon} ${job.label} · ${job.role}`;
    const profession = E.Economy.professionForMission(resident, wanted.mission, wanted.choice);
    const name = E.Config.professions[profession]?.label || "Sans métier";
    return wanted.mission === "attaque" ? `⚔ Attaque · ${name}` : `🛡 Défense · ${name}`;
  }

  // Même verdict que les boutons du panneau Tâches, avec une raison lisible.
  function missionRefusal(state, playerId, lane, resident, wanted) {
    if (state.phase !== "running") return "Partie non lancée";
    if (state.paused) return "Partie en pause";
    const village = state.players[playerId].villages[lane];
    if (E.Economy.canAssignResidentMission(state, playerId, lane, resident.id, wanted.mission, wanted.choice)) return "";
    if (E.Config.jobs[wanted.mission]) { const reason = E.Economy.jobRequirementReason(village, wanted.mission); if (reason) return reason; }
    if (E.Economy.isCombatMission(wanted.mission) && E.MythologyEffects?.isBurned(state, village)) return "Village brûlé";
    if ((resident.pendingMission || resident.mission) === wanted.mission) return "Déjà à cette tâche";
    return "Action impossible";
  }

  // Après un transfert, l’ordre doit encore être possible dans le village d’arrivée.
  function refusalAfterTransfer(state, playerId, lane, wanted) {
    const village = state.players[playerId].villages[lane];
    if (E.Config.jobs[wanted.mission]) return E.Economy.jobRequirementReason(village, wanted.mission);
    if (E.Economy.isCombatMission(wanted.mission) && E.MythologyEffects?.isBurned(state, village)) return "Village brûlé";
    return "";
  }

  // Serponchju visé : l’ordre dépend de la région où il se trouve (E.Serponchju.dropOrder).
  function resolveSerponchju(state, source, resident, hit) {
    const order = E.Serponchju?.dropOrder(state, source.playerId, hit.serponchjuId);
    if (!order) return null;
    const name = order.variant === "destiny" ? "Serponchju étoilé" : "Serponchju";
    const result = { mission: order.mission, choice: order.choice, serponchjuId: order.id, targetLane: order.lane, transfer: order.lane !== source.lane,
      label: order.own ? `🏹 Chasse · ${name}` : `🏹 Attaque en Archer · ${name}`, next: order.own ? "" : "Puis le village adverse", refusal: "" };
    result.refusal = result.transfer
      ? E.Economy.transferRefusal(state, source.playerId, source.lane, source.residentId, order.lane) || refusalAfterTransfer(state, source.playerId, order.lane, order)
      : E.Serponchju.sameOrder(resident, order) ? (state.paused ? "Partie en pause" : "") : missionRefusal(state, source.playerId, source.lane, resident, order);
    result.allowed = !result.refusal;
    return result;
  }

  // source : { playerId, lane, residentId } ; hit : { playerId, lane, kind, slotIndex, position, lake[, serponchjuId] }.
  function resolve(state, source, hit) {
    if (!hit || !state?.players?.[source.playerId]) return null;
    const resident = E.Economy.getResident(state, source.playerId, source.lane, source.residentId);
    if (resident && hit.kind === "serponchju") return resolveSerponchju(state, source, resident, hit);
    const wanted = resident && intent(state, source, hit);
    if (!wanted) return null;
    const result = { mission: wanted.mission, choice: wanted.choice ?? null, targetLane: hit.lane, transfer: hit.lane !== source.lane,
      label: label(resident, wanted), refusal: "" };
    result.refusal = result.transfer
      ? E.Economy.transferRefusal(state, source.playerId, source.lane, source.residentId, hit.lane) || refusalAfterTransfer(state, source.playerId, hit.lane, wanted)
      : missionRefusal(state, source.playerId, source.lane, resident, wanted);
    result.allowed = !result.refusal;
    return result;
  }

  // ── Cultures et élevages ──────────────────────────────────────────────────────────────────────────────────────
  // source : { kind: "crop" | "livestock", type, playerId, lane } ; seul un emplacement est une cible.
  function placementRefusal(state, source, hit) {
    const crop = source.kind === "crop";
    if (hit.playerId !== source.playerId) return "Emplacement adverse";
    const village = state.players[hit.playerId]?.villages[hit.lane], slot = village?.slots[hit.slotIndex];
    if ((crop ? E.Crops : E.Livestock).canPlace(state, hit.playerId, hit.lane, hit.slotIndex, source.type)) return "";
    if (state.phase !== "running") return "Partie non lancée";
    if (state.paused) return "Partie en pause";
    if (!village || village.destroyed) return "Village détruit";
    if (E.MythologyEffects?.isBurned(state, village)) return "Village brûlé";
    if (!slot) return "Emplacement indisponible";
    if (crop && slot.type !== "free") return "Emplacement réservé à l’élevage";
    if (!crop && !["free", "animal"].includes(slot.type)) return "Emplacement indisponible";
    if (slot.content?.category === "livestock" || (!crop && slot.content)) return "Emplacement déjà occupé";
    if (slot.content?.type === source.type) return "Déjà planté ici";
    if (crop && !E.Crops.isAllowedInBiome(source.type, village.biome)) return `Impossible en ${E.Biomes?.labels?.[village.biome] || village.biome}`;
    if (crop && state.players[hit.playerId].gold < E.Config.cropLevels[1].gold) return "Or insuffisant";
    return crop ? "Plantation impossible" : "Élevage impossible";
  }
  function resolvePlacement(state, source, hit) {
    if (!hit || hit.kind !== "slot" || !state?.players?.[source.playerId]) return null;
    const crop = source.kind === "crop", definition = crop ? E.Crops.get(source.type) : E.Livestock.get(source.type);
    if (!definition) return null;
    const previous = state.players[hit.playerId]?.villages[hit.lane]?.slots[hit.slotIndex]?.content;
    const where = `emplacement ${hit.slotIndex + 1}${hit.lane !== source.lane && hit.playerId === source.playerId ? ` · village ${hit.lane + 1}` : ""}`;
    const label = crop
      ? previous?.category === "crop" && previous.type !== source.type ? `${definition.icon} Remplacer ${E.Crops.get(previous.type).shortLabel} · ${where}` : `${definition.icon} Planter · ${where}`
      : `${definition.icon} Installer · ${where}`;
    const refusal = placementRefusal(state, source, hit);
    return { placement: true, targetLane: hit.lane, slotIndex: hit.slotIndex, label, refusal, allowed: !refusal };
  }
  const sourceLabel = (state, source) => {
    if (source.kind === "resident") return E.Economy.getResident(state, source.playerId, source.lane, source.residentId)?.name || "Habitant";
    const definition = source.kind === "crop" ? E.Crops.get(source.type) : E.Livestock.get(source.type);
    return source.kind === "crop" ? `${definition.shortLabel} · ${E.Config.cropLevels[1].gold} or` : definition.shortLabel;
  };

  // ── Ce qui se trouve sous le curseur ───────────────────────────────────────────────────────────────────────────
  const contains = (element, x, y) => {
    if (!element) return false;
    const r = element.getBoundingClientRect();
    return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };
  // Dans l'ovale dessiné (lac d'A Fata en 2D), pas seulement dans son rectangle.
  const inEllipse = (element, x, y) => {
    const r = element?.getBoundingClientRect();
    return Boolean(r?.width && r.height) && ((x - (r.left + r.right) / 2) / (r.width / 2)) ** 2 + ((y - (r.top + r.bottom) / 2) / (r.height / 2)) ** 2 <= 1;
  };
  // Plateau 2D : région rouge en haut (village au bord haut), région bleue en bas (village au bord bas).
  function hit2D(x, y) {
    const stack = document.elementsFromPoint(x, y);
    const region = stack.find(element => element.matches?.(".region[data-player][data-lane]"));
    if (!region) return null;
    const rect = region.getBoundingClientRect(), t = Math.max(0, Math.min(1, (y - rect.top) / rect.height));
    const playerId = region.dataset.player, lane = Number(region.dataset.lane);
    const slot = stack.find(element => element.matches?.("[data-slot-visual]") && region.contains(element));
    const building = stack.some(element => element.matches?.("[data-terrain-building]") && region.contains(element)) ||
      contains(region.querySelector("[data-terrain-ramparts]"), x, y);
    return { playerId, lane, kind: slot ? "slot" : building ? "building" : "ground", slotIndex: slot ? Number(slot.dataset.slotIndex) : null,
      position: playerId === "red" ? 50 * t : 50 + 50 * t, lake: inEllipse(region.querySelector("[data-fata-lake] .fata-lake-water"), x, y) };
  }
  // Serponchju sous le curseur : en 2D, son dessin (agrandi de quelques pixels) ; en 3D, voir Board3D.serponchjuAt.
  function serponchju2D(x, y) {
    let best = null, nearest = Infinity;
    for (const element of document.querySelectorAll("#battlefield [data-serponchju]")) {
      const r = element.getBoundingClientRect(), margin = 10;
      if (!r.width || x < r.left - margin || x > r.right + margin || y < r.top - margin || y > r.bottom + margin) continue;
      const distance = Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2);
      if (distance < nearest) { best = Number(element.dataset.serponchju); nearest = distance; }
    }
    return best;
  }
  function serponchjuHit(id) {
    const animal = id != null && E.GameView.getState().serponchjus?.find(item => item.id === id && item.hp > 0);
    return animal ? { kind: "serponchju", serponchjuId: animal.id, playerId: E.Serponchju.regionOf(animal), lane: animal.lanePosition,
      slotIndex: null, position: animal.position, lake: false } : null;
  }
  function hitAt(x, y, animals = false) {
    const battlefield = document.querySelector("#battlefield"), top = document.elementFromPoint(x, y);
    if (!battlefield || !top || !battlefield.contains(top)) return null;
    if (battlefield.classList.contains("three-mode")) {
      if (top.tagName !== "CANVAS") return null;
      return (animals && serponchjuHit(E.Board3D?.serponchjuAt?.(x, y))) || E.Board3D?.dropTargetAt?.(x, y) || null;
    }
    // Les fenêtres posées sur le plateau (objectifs, fiche de sélection, boutons) ne sont pas du terrain.
    if (top.closest("button, a, input, select, #map-selection, #game-objectives, .map-village-popup")) return null;
    return (animals && serponchjuHit(serponchju2D(x, y))) || hit2D(x, y);
  }

  // ── Popup qui suit le curseur ──────────────────────────────────────────────────────────────────────────────────
  function paint() {
    if (!drag || !ghost || !point) return;
    const state = E.GameView.getState(), result = drag.result, resident = drag.source.kind === "resident";
    const lines = [["strong", sourceLabel(state, drag.source)], ["span", result ? result.label : resident ? "Glissez sur le plateau" : "Glissez sur un emplacement"]];
    if (result?.next && result.allowed) lines.push(["small", result.next]);
    if (result?.transfer && result.allowed) lines.push(["small", `Rejoint le village ${result.targetLane + 1} · Tacticien`]);
    if (result?.refusal) lines.push(["small", result.refusal]);
    ghost.replaceChildren(...lines.map(([tag, text]) => Object.assign(document.createElement(tag), { textContent: text })));
    ghost.dataset.state = !result ? "idle" : result.allowed ? "allowed" : "refused";
    const margin = 16, width = ghost.offsetWidth, height = ghost.offsetHeight;
    const left = Math.min(point[0] + 18, innerWidth - width - margin), top = Math.min(point[1] + 18, innerHeight - height - margin);
    ghost.style.transform = `translate(${Math.max(margin, left)}px, ${Math.max(margin, top)}px)`;
  }
  function refresh() {
    frame = 0;
    if (!drag || !point) return;
    const resident = drag.source.kind === "resident", state = E.GameView.getState(), hit = hitAt(point[0], point[1], resident);
    drag.result = resident ? resolve(state, drag.source, hit) : resolvePlacement(state, drag.source, hit);
    paint();
  }

  // ── Glisser ───────────────────────────────────────────────────────────────────────────────────────────────────
  const SOURCES = "#residents-panel [data-select-resident], #slot-options [data-place-crop], #slot-options [data-place-livestock]";
  function sourceFor(card) {
    const state = E.GameView?.getState(), selection = state?.selectedVillage;
    if (!state || state.phase !== "running" || !selection || !E.GameView.canControl(selection.playerId)) return null;
    const { playerId, lane } = selection;
    if (card.dataset.placeCrop) return E.Crops.get(card.dataset.placeCrop) ? { kind: "crop", type: card.dataset.placeCrop, playerId, lane } : null;
    if (card.dataset.placeLivestock) return E.Livestock.get(card.dataset.placeLivestock) ? { kind: "livestock", type: card.dataset.placeLivestock, playerId, lane } : null;
    const residentId = card.dataset.selectResident;
    return E.Economy.getResident(state, playerId, lane, residentId) ? { kind: "resident", playerId, lane, residentId } : null;
  }
  function start(source) {
    clearTimeout(refusalTimer); ghost?.remove();
    drag = { source, result: null };
    ghost = Object.assign(document.createElement("output"), { className: "resident-drag" });
    ghost.setAttribute("aria-live", "polite");
    document.body.append(ghost); document.body.classList.add("resident-dragging");
    if (source.kind === "resident") E.GameView.command("selectResident", source.residentId);
  }
  function cleanup() {
    cancelAnimationFrame(frame); frame = 0;
    drag = null; pending = null; point = null;
    ghost?.remove(); ghost = null;
    document.body.classList.remove("resident-dragging");
  }
  // Après un glisser, le clic qui suit n’est pas une sélection.
  function swallowNextClick() {
    const stop = event => { event.stopPropagation(); event.preventDefault(); };
    window.addEventListener("click", stop, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", stop, true), 0);
  }
  function execute(source, result) {
    if (result.placement) {
      // Emplacement d’un autre de ses villages : il devient le village sélectionné, comme après un clic sur sa région.
      if (result.targetLane !== E.GameView.getState().selectedVillage.lane) E.GameView.selectVillage(source.playerId, result.targetLane);
      return E.GameView.command(source.kind === "crop" ? "placeCrop" : "placeLivestock", source.type, result.slotIndex);
    }
    if (result.serponchjuId) return E.GameView.command("huntSerponchju", source.residentId, result.serponchjuId);
    if (result.transfer) return E.GameView.command("transferResident", source.residentId, result.targetLane, result.mission, result.choice);
    if (result.mission === "disponible") return E.GameView.command("releaseResident", source.residentId);
    return E.GameView.command("assignResidentMission", source.residentId, result.mission, result.choice);
  }
  function finish(x, y) {
    point = [x, y]; refresh();
    const { source, result } = drag;
    swallowNextClick();
    if (result?.allowed) { execute(source, result); cleanup(); return; }
    if (!result?.refusal) { cleanup(); return; }
    // Refus : le popup reste un instant pour que la raison se lise.
    const shown = ghost; drag = null; document.body.classList.remove("resident-dragging");
    shown.dataset.state = "refused"; shown.classList.add("is-leaving");
    refusalTimer = setTimeout(() => { shown.remove(); if (ghost === shown) ghost = null; }, cfg().refusalMs);
  }

  document.addEventListener("pointerdown", event => {
    if (event.button !== 0 || event.pointerType === "touch" || E.XR?.active) return;
    const card = event.target.closest?.(SOURCES);
    if (card && !card.disabled) pending = { card, x: event.clientX, y: event.clientY };
  });
  window.addEventListener("pointermove", event => {
    if (pending && !drag) {
      if (Math.hypot(event.clientX - pending.x, event.clientY - pending.y) < cfg().startDistance) return;
      const source = sourceFor(pending.card);
      pending = null;
      if (!source) return;
      start(source);
    }
    if (!drag) return;
    event.preventDefault();
    point = [event.clientX, event.clientY];
    frame ||= requestAnimationFrame(refresh);
  });
  window.addEventListener("pointerup", event => { if (drag) finish(event.clientX, event.clientY); pending = null; });
  window.addEventListener("pointercancel", () => { if (drag) cleanup(); pending = null; });
  window.addEventListener("blur", () => { if (drag) cleanup(); });
  // Échap annule le glisser (le menu Échap reste fermé pendant ce temps : voir otherEscapeUse dans game-menu.js).
  window.addEventListener("keydown", event => { if (event.key === "Escape" && drag) { event.preventDefault(); setTimeout(cleanup, 0); } }, true);
  // Pas de glisser natif du navigateur (image de l’avatar) : il couperait les événements du pointeur.
  document.addEventListener("dragstart", event => { if (event.target.closest?.(SOURCES)) event.preventDefault(); });

  E.ResidentDrag = Object.freeze({ resolve, resolvePlacement, intent, hitAt, get active() { return Boolean(drag); }, get result() { return drag?.result || null; } });
}());
