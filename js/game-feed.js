(function () {
  "use strict";
  // Retours de partie côté interface : fil d’événements cliquable, alerte quand un village
  // du joueur est attaqué, chiffres de dégâts sur les fiches du bandeau et objectifs des
  // premières parties. Tout est déduit de l’état reçu (hôte, solo ou invité) : aucune règle
  // ni commande réseau n’en dépend.
  const E = window.Eredita;
  const cfg = {
    visibleItems: 4, itemSeconds: 8, attackCooldown: 10, floatWindow: 0.6, lossWindow: 2.5,
    objectivesKey: "eredita-objectives-v1"
  };
  let feed = null, objectives = null, last = null, audio = null;
  let lossBuffer = { count: 0, since: 0 }, floatBuffers = new Map(), attackAlerts = new Map();
  let objectiveBaseline = null, objectivesDoneAt = 0;

  const now = () => performance.now() / 1000;
  const viewer = state => E.Network.mode === "local" ? state.selectedVillage.playerId : E.Network.playerId || "red";
  const ownSide = (state, playerId) => E.Network.mode === "local" ? true : playerId === viewer(state);
  const storage = { get(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }, set(key, value) { try { localStorage.setItem(key, value); } catch (_) {} } };

  function ensureDom() {
    const battlefield = document.querySelector("#battlefield");
    if (!battlefield) return false;
    if (!feed) {
      feed = document.createElement("ol");
      feed.id = "game-feed"; feed.className = "game-feed"; feed.setAttribute("aria-live", "polite"); feed.setAttribute("aria-label", "Événements de la partie");
      feed.addEventListener("click", event => {
        const item = event.target.closest("[data-feed-player]");
        if (item) focusVillage(item.dataset.feedPlayer, Number(item.dataset.feedLane));
      });
      battlefield.append(feed);
    }
    return true;
  }

  // Centre la caméra sur un village ; sélectionne aussi le village s’il appartient au joueur.
  function focusVillage(playerId, lane) {
    const state = E.GameView?.getState();
    if (!state?.players[playerId]?.villages[lane]) return;
    if (E.GameView.canControl(playerId)) E.GameView.selectVillage(playerId, lane);
    const context = E.Board3D?.getXRContext?.(), camera = E.Board3D?.strategyCamera;
    if (!context || !camera) return;
    const region = context.terrainGroup.children.find(group => group.userData.playerId === playerId && group.userData.lane === lane);
    if (!region) return;
    const point = region.getWorldPosition(new context.THREE.Vector3());
    camera.setDesired(point.x, point.z);
  }

  function push(text, { tone = "info", playerId = null, lane = null } = {}) {
    if (!ensureDom()) return;
    const item = document.createElement("li");
    item.className = `game-feed-item tone-${tone}`;
    item.dataset.born = String(now());
    if (playerId && Number.isInteger(lane)) {
      item.dataset.feedPlayer = playerId; item.dataset.feedLane = String(lane);
      item.innerHTML = `<button type="button" title="Centrer la carte sur ce village"><span></span></button>`;
      item.querySelector("span").textContent = text;
    } else {
      item.innerHTML = "<span></span>";
      item.querySelector("span").textContent = text;
    }
    feed.prepend(item);
    while (feed.children.length > cfg.visibleItems) feed.lastElementChild.remove();
  }

  // Petit cor synthétisé (aucun fichier audio supplémentaire), respecte la coupure du son.
  function horn(kind = "attack") {
    if (E.Audio && !E.Audio.effectsEnabled) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume().catch(() => {});
      const t = audio.currentTime, gain = audio.createGain(), osc = audio.createOscillator(), osc2 = audio.createOscillator();
      const notes = kind === "lost" ? [220, 165] : [294, 392];
      osc.type = "sawtooth"; osc2.type = "triangle";
      osc.frequency.setValueAtTime(notes[0], t); osc.frequency.setValueAtTime(notes[1], t + .18);
      osc2.frequency.setValueAtTime(notes[0] / 2, t); osc2.frequency.setValueAtTime(notes[1] / 2, t + .18);
      const filter = audio.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = 1100;
      gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(0.09, t + .04);
      gain.gain.setValueAtTime(0.09, t + .32); gain.gain.exponentialRampToValueAtTime(0.0001, t + .6);
      osc.connect(filter); osc2.connect(filter); filter.connect(gain); gain.connect(audio.destination);
      osc.start(t); osc2.start(t); osc.stop(t + .62); osc2.stop(t + .62);
    } catch (_) {}
  }

  function card(playerId, lane) {
    return document.querySelector(`#map-village-popups [data-map-village][data-player="${playerId}"][data-lane="${lane}"]`);
  }

  function floatDamage(playerId, lane, amount) {
    const target = card(playerId, lane);
    if (!target || amount <= 0) return;
    const label = document.createElement("span");
    label.className = "hud-float"; label.setAttribute("aria-hidden", "true");
    label.textContent = `−${Math.round(amount)}`;
    target.append(label);
    label.addEventListener("animationend", () => label.remove(), { once: true });
    setTimeout(() => label.remove(), 1600);
  }

  function snapshot(state) {
    return {
      logs: state.logs.slice(0, 3),
      villages: Object.fromEntries(["red", "blue"].map(id => [id, state.players[id].villages.map(v => ({ hp: v.hp, destroyed: v.destroyed }))])),
      lost: { red: state.matchStats?.red?.lost || 0, blue: state.matchStats?.blue?.lost || 0 },
      phase: state.phase
    };
  }

  // Nouvelles lignes du journal depuis la dernière image (le journal est préfixé et limité à 30).
  function freshLogs(state) {
    if (!last) return [];
    const top = last.logs, logs = state.logs;
    if (!top.length) return logs.slice(0, 1);
    for (let k = 0; k <= Math.min(10, logs.length); k += 1) {
      if (top.every((line, i) => logs[k + i] === line || (k + i >= logs.length && i > 0))) return logs.slice(0, k);
    }
    return logs.slice(0, 1);
  }

  // Lignes du journal reformulées du point de vue du joueur (les noms suivent le mode : « IA (Bleu) »…).
  function describeLog(state, line) {
    const appearance = line.match(/^Un Serponchju( étoilé)? apparaît en ligne (\d+)\.$/);
    if (appearance) {
      const lane = Number(appearance[2]) - 1;
      return { text: `Serponchju${appearance[1] || ""} · ligne ${lane + 1}`, tone: "legend", playerId: E.Network.playerId || "red", lane };
    }
    for (const playerId of ["red", "blue"]) {
      const name = state.players[playerId].name;
      if (!line.startsWith(`${name} `)) continue;
      const rest = line.slice(name.length + 1);
      if (rest.endsWith(" grâce au Serponchju.")) return { text: line.slice(0, -1), tone: "legend" };
      const lost = rest.match(/^perd son village de la ligne (\d+)\.$/);
      if (lost) {
        const lane = Number(lost[1]) - 1;
        if (E.Network.mode === "local") return { text: `${name} perd son village ${lane + 1}`, tone: "danger", playerId, lane };
        const mine = ownSide(state, playerId);
        if (mine) horn("lost");
        return { text: mine ? `Votre village ${lane + 1} est détruit` : `Village adverse ${lane + 1} détruit`, tone: mine ? "danger" : "success", playerId, lane };
      }
      const invoke = rest.match(/^invoque (.+)\.$/);
      if (invoke) {
        const text = E.Network.mode === "local" ? `${name} invoque ${invoke[1]}`
          : ownSide(state, playerId) ? `Vous invoquez ${invoke[1]}` : `L’adversaire invoque ${invoke[1]}`;
        return { text, tone: "legend" };
      }
      if (/^abandonne la partie/.test(rest)) return null;
    }
    // Seuls les événements de partie passent ; les confirmations d’actions du joueur restent dans le journal.
    if (/Overtime|Le combat commence|s’est noyé|Réincarnation|n’est plus disponible/.test(line)) {
      return { text: line.replace(/\.$/, ""), tone: /Overtime|noyé/.test(line) ? "warning" : "info" };
    }
    return null;
  }

  function update(state) {
    if (!state || state.phase === "setup") { reset(); return; }
    if (!ensureDom()) return;
    const t = now();
    // Première image de la partie : rappeler ce que permet la préparation (hors tutoriel, qui a sa propre voix).
    if (!last && state.phase === "running" && state.preparationRemaining > 1 && E.Network.mode !== "tutorial") {
      push(`Préparation : ${Math.ceil(state.preparationRemaining)} s pour organiser vos villages avant le combat`, { tone: "info" });
    }
    if (last && state.phase === "running") {
      // Journal de partie (invocations, villages perdus, Overtime…).
      const fresh = freshLogs(state);
      for (const line of [...fresh].reverse()) {
        const entry = describeLog(state, line);
        if (entry) push(entry.text, entry);
      }
      // Les dégâts de l’Overtime ont leur propre message : pas d’alerte « attaqué » pour ce tic.
      const overtimeTick = fresh.some(line => /Overtime/.test(line));
      for (const playerId of ["red", "blue"]) {
        state.players[playerId].villages.forEach((village, lane) => {
          const before = last.villages[playerId]?.[lane];
          if (!before || village.destroyed) return;
          const loss = before.hp - village.hp;
          if (loss <= 0.01) return;
          const key = `${playerId}:${lane}`, buffer = floatBuffers.get(key) || { amount: 0, since: t };
          buffer.amount += loss; floatBuffers.set(key, buffer);
          if (!overtimeTick && ownSide(state, playerId) && (attackAlerts.get(key) || 0) + cfg.attackCooldown <= t && state.preparationRemaining <= 0) {
            attackAlerts.set(key, t);
            const label = E.Network.mode === "local" ? `Le village ${lane + 1} du ${state.players[playerId].name} est attaqué` : `Votre village ${lane + 1} est attaqué`;
            push(label, { tone: "danger", playerId, lane });
            horn("attack");
            const target = card(playerId, lane);
            if (target) { target.classList.remove("hud-alert"); void target.offsetWidth; target.classList.add("hud-alert"); }
          }
        });
      }
      // Pertes du joueur regroupées sur quelques secondes.
      const me = viewer(state), lostNow = state.matchStats?.[me]?.lost || 0, lostBefore = last.lost[me] || 0;
      if (E.Network.mode !== "local" && lostNow > lostBefore) {
        if (!lossBuffer.count) lossBuffer.since = t;
        lossBuffer.count += lostNow - lostBefore;
      }
    }
    for (const [key, buffer] of floatBuffers) {
      if (t - buffer.since < cfg.floatWindow) continue;
      const [playerId, lane] = key.split(":");
      floatDamage(playerId, Number(lane), buffer.amount);
      floatBuffers.delete(key);
    }
    if (lossBuffer.count && t - lossBuffer.since >= cfg.lossWindow) {
      push(lossBuffer.count === 1 ? "Vous avez perdu un habitant" : `Vous avez perdu ${lossBuffer.count} habitants ou unités`, { tone: "warning" });
      lossBuffer = { count: 0, since: 0 };
    }
    // Les messages s’effacent seuls ; la pause les fige.
    if (!state.paused) [...feed.children].forEach(item => {
      if (t - Number(item.dataset.born) > cfg.itemSeconds) item.remove();
    });
    else [...feed.children].forEach(item => { item.dataset.born = String(Number(item.dataset.born) + (t - (update.lastT || t))); });
    update.lastT = t;
    updateObjectives(state);
    last = snapshot(state);
  }

  function reset() {
    last = null; floatBuffers.clear(); attackAlerts.clear(); lossBuffer = { count: 0, since: 0 };
    objectiveBaseline = null; objectivesDoneAt = 0;
    if (feed) feed.replaceChildren();
    if (objectives) objectives.hidden = true;
  }

  // ---- Objectifs des premières parties (entraînement contre l’IA uniquement) ----
  const harvestJobs = ["agriculture", "elevage", "peche", "chasse"];
  const steps = [
    { id: "harvest", text: "Envoyez 2 habitants récolter", done: (s, me) => s.players[me].villages.flatMap(v => v.residents).filter(r => harvestJobs.includes(r.pendingMission || r.mission)).length >= 2 },
    { id: "slot", text: "Plantez une culture ou un élevage (cercle de la carte)", done: (s, me, base) => slotCount(s, me) > base.slots },
    { id: "build", text: "Construisez un bâtiment", done: s => s.players[viewer(s)].villages.some(v => v.buildings.length > 0) },
    { id: "attack", text: "Donnez l’ordre Attaquer", done: (s, me) => s.players[me].villages.flatMap(v => v.residents).some(r => (r.pendingMission || r.mission) === "attaque") || s.units.some(u => u.ownerId === me && !u.isLegend && u.stance === "attack") },
    { id: "legend", text: "Choisissez une légende au cristal", done: (s, me) => (E.MythologySession?.getPublicSummary?.(s, me)?.count || 0) > 0 || (s.matchStats?.[me]?.legends || 0) > 0 }
  ];
  const slotCount = (state, playerId) => state.players[playerId].villages.reduce((n, v) => n + v.slots.filter(slot => slot?.content).length, 0);
  const objectivesWanted = () => E.Network.mode === "solo" && !E.Network.unlimitedLegendDraws && !["done", "hidden"].includes(storage.get(cfg.objectivesKey));

  function ensureObjectives() {
    if (objectives) return;
    objectives = document.createElement("section");
    objectives.id = "game-objectives"; objectives.className = "game-objectives"; objectives.hidden = true;
    objectives.setAttribute("aria-label", "Objectifs des premières parties");
    objectives.innerHTML = `<header><strong>Premiers pas</strong><span data-objectives-progress></span>
      <button type="button" data-objectives-toggle aria-expanded="true" title="Replier">–</button>
      <button type="button" data-objectives-hide title="Ne plus afficher ces objectifs">×</button></header><ol data-objectives-list></ol>`;
    objectives.addEventListener("click", event => {
      if (event.target.closest("[data-objectives-hide]")) { storage.set(cfg.objectivesKey, "hidden"); objectives.hidden = true; return; }
      const toggle = event.target.closest("[data-objectives-toggle]");
      if (!toggle) return;
      const open = objectives.classList.toggle("collapsed") === false;
      toggle.setAttribute("aria-expanded", String(open)); toggle.textContent = open ? "–" : "+"; toggle.title = open ? "Replier" : "Déplier";
    });
    const battlefield = document.querySelector("#battlefield");
    battlefield?.append(objectives);
    // Sur une carte étroite (téléphone), la fiche démarre repliée pour ne pas masquer le plateau.
    if (battlefield && battlefield.clientWidth < 560) {
      objectives.classList.add("collapsed");
      const toggle = objectives.querySelector("[data-objectives-toggle]");
      toggle.setAttribute("aria-expanded", "false"); toggle.textContent = "+"; toggle.title = "Déplier";
    }
  }

  function updateObjectives(state) {
    if (!objectivesWanted() || state.phase !== "running") { if (objectives) objectives.hidden = true; return; }
    ensureObjectives();
    const me = viewer(state);
    if (!objectiveBaseline) objectiveBaseline = { slots: slotCount(state, me), done: new Set() };
    steps.forEach(step => { if (!objectiveBaseline.done.has(step.id) && step.done(state, me, objectiveBaseline)) objectiveBaseline.done.add(step.id); });
    const signature = [...objectiveBaseline.done].join(",");
    if (objectives.dataset.signature !== signature) {
      objectives.dataset.signature = signature;
      objectives.querySelector("[data-objectives-list]").innerHTML = steps.map(step => `<li class="${objectiveBaseline.done.has(step.id) ? "done" : ""}"><span aria-hidden="true"></span>${step.text}</li>`).join("");
      objectives.querySelector("[data-objectives-progress]").textContent = `${objectiveBaseline.done.size}/${steps.length}`;
    }
    objectives.hidden = false;
    if (objectiveBaseline.done.size === steps.length) {
      if (!objectivesDoneAt) {
        objectivesDoneAt = now();
        objectives.classList.add("complete");
        objectives.querySelector("[data-objectives-progress]").textContent = "Bases maîtrisées !";
      } else if (now() - objectivesDoneAt > 5) { storage.set(cfg.objectivesKey, "done"); objectives.hidden = true; }
    }
  }

  E.GameFeed = { update, push, focusVillage, reset, config: cfg };
}());
