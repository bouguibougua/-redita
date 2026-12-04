(function () {
  "use strict";
  const E = window.Eredita;
  let supported = false;
  let supportMessage = "Vérification du navigateur…";
  let starting = false;
  let current = null;
  let entryButton = null;
  const $ = (selector) => document.querySelector(selector);

  function refreshAvailability() {
    const ready = E.Board3D?.ready;
    // Le tutoriel se suit aussi dans le casque, guidé par le narrateur (ajout du concepteur, 3 décembre 2026).
    $("#xr-start").disabled = starting || Boolean(current) || !supported || !ready;
    $("#xr-status").textContent = E.Board3D?.error ? "Le plateau 3D est indisponible. Vérifiez que WebGL est activé dans votre navigateur."
      : supported && !ready ? "Chargement du plateau 3D…" : supportMessage;
  }
  async function checkSupport() {
    supported = false;
    if (!window.isSecureContext) supportMessage = "WebXR exige une adresse HTTPS sécurisée (ou localhost via USB). Une adresse IP en HTTP ne suffit pas.";
    else if (!navigator.xr) supportMessage = "WebXR est indisponible ici. Ouvrez ce site dans Meta Quest Browser sur le casque.";
    else {
      try {
        supported = await navigator.xr.isSessionSupported("immersive-ar");
        supportMessage = supported ? "Réalité mixte disponible. Allumez vos deux contrôleurs puis entrez dans le plateau."
          : "Ce navigateur ne propose pas immersive-ar. Le jeu classique reste disponible.";
      } catch (_) { supportMessage = "Impossible de vérifier WebXR. Vérifiez les autorisations du navigateur."; }
    }
    refreshAvailability();
  }
  function init() {
    document.querySelectorAll("[data-open-xr]").forEach((button) => button.addEventListener("click", () => {
      entryButton = button;
      $("#xr-dialog").showModal();
      checkSupport();
    }));
    $("#xr-close").addEventListener("click", () => $("#xr-dialog").close());
    $("#xr-start").addEventListener("click", start);
    navigator.xr?.addEventListener("devicechange", checkSupport);
    checkSupport();
  }

  function errorMessage(error) {
    if (["NotAllowedError", "SecurityError"].includes(error?.name)) return "Autorisation refusée ou contexte non sécurisé. Autorisez la réalité mixte dans Quest Browser puis réessayez.";
    if (error?.name === "NotSupportedError") return "Cette session AR n’est pas prise en charge. Essayez le placement manuel simplifié.";
    if (error?.name === "InvalidStateError") return "Une session immersive est déjà ouverte. Fermez-la avant de réessayer.";
    return `Le mode AR n’a pas pu démarrer : ${error?.message || error}. Le jeu classique reste disponible.`;
  }
  async function start() {
    E.Board3D?.preload("casque");
    const context = E.Board3D.getXRContext();
    if (!context || starting || current || !supported) return;
    starting = true;
    $("#xr-start").disabled = true;
    const manualOnly = $("#xr-manual-only").checked;
    let session;
    try {
      // requestSession est appelé directement dans le gestionnaire du clic :
      // aucun chargement/await préalable ne consomme l'activation utilisateur.
      session = await navigator.xr.requestSession("immersive-ar", {
        requiredFeatures: ["local"],
        optionalFeatures: manualOnly ? ["local-floor"] : ["local-floor", "hit-test", "anchors"]
      });
      const { THREE, renderer, scene, camera, world } = context;
      const saved = {
        background: scene.background, fog: scene.fog, shadow: renderer.shadowMap.enabled,
        clearColor: renderer.getClearColor(new THREE.Color()), clearAlpha: renderer.getClearAlpha(),
        position: camera.position.clone(), quaternion: camera.quaternion.clone(), near: camera.near, far: camera.far,
        worldPosition: world.position.clone(), worldQuaternion: world.quaternion.clone(), worldScale: world.scale.clone(), worldVisible: world.visible
      };
      const root = new THREE.Group(); root.name = "xr-board-placement";
      scene.add(root); root.add(world);
      world.position.set(0, -E.Config.xr.boardBottom, 0); world.quaternion.identity(); world.scale.setScalar(1); world.visible = true;
      scene.background = null; scene.fog = null; renderer.setClearColor(0x000000, 0); renderer.shadowMap.enabled = false;
      camera.position.set(0, 0, 0); camera.quaternion.identity();
      camera.near = E.Config.xr.cameraNear; camera.far = E.Config.xr.cameraFar; camera.updateProjectionMatrix();
      current = { ...context, session, root, saved, selected: null, manipulation: null, message: "Visez votre table, puis confirmez le repère à la gâchette.", lastPanel: -Infinity, lastDashboard: -Infinity, lastTime: null, viewer: null, positioned: false, lastStick: 0, leaveAfterEnd: false };
      const runtime = current;
      E.MenuScene?.refreshVisibility();
      current.environmentEnabled = E.Config.xr.environment.enabledDuringMatch;
      current.environment = E.XREnvironment?.create({ ...context, session });
      // Narrateur 3D debout près de la table ; ses répliques rafraîchissent aussitôt le tableau de bord.
      current.narrator = E.Config.narrator?.xr?.enabled === false ? null : E.NarratorModel?.create(THREE) || null;
      if (current.narrator) { current.narrator.object.visible = false; scene.add(current.narrator.object); }
      current.stopNarrator = E.Narrator?.on(() => { runtime.lastDashboard = -Infinity; });
      const status = (message) => { runtime.message = message; runtime.dashboard?.setFeedback(message, "info"); };
      session.addEventListener("end", cleanup, { once: true });
      current.panels = E.XRPanels.create(context);
      current.dashboard = E.XRDashboard.create(context);
      current.windows = E.XRWindows.create({ ...context, dashboard: { getPanel: (id) => runtime.dashboard.getPanel(id) || runtime.panels.getPanel(id) }, status });
      current.dashboard.group.visible = false;
      current.ui = E.XRUI.create(current.dashboard, status);
      current.input = E.XRInput.create({ ...context, session });
      current.placement = E.XRPlacement.create({ ...context, session, root, manualOnly, playerId: E.GameView.getPlayerId(), status });
      if (E.Network.mode === "guest") current.placement.setWidth(E.GameView.getState().xrBoardWidth || E.Config.xr.initialWidth);
      current.interactions = E.XRInteractions.create({ ...context, panels: current.panels, dashboard: current.dashboard });
      current.visibilityChanged = () => {
        runtime.windows.reset(); runtime.input.reset(); runtime.lastTime = null;
        if (session.visibilityState !== "visible") runtime.message = "Session en attente du retour du suivi.";
      };
      session.addEventListener("visibilitychange", current.visibilityChanged);
      E.Board3D.setXRPreview(true);
      renderer.xr.setReferenceSpaceType("local");
      await renderer.xr.setSession(session);
      if (current !== runtime) return;
      current.space = renderer.xr.getReferenceSpace();
      current.environment?.setReferenceSpace(current.space);
      current.onReset = () => { runtime.windows.reset(); runtime.placement.resetReference(); runtime.environment?.reset(); runtime.manipulation = null; runtime.selected = null; runtime.positioned = false; runtime.input.reset(); };
      current.space.addEventListener("reset", current.onReset);
      $("#xr-dialog").close();
    } catch (error) {
      if (session) {
        try { await session.end(); } catch (_) { /* La session peut déjà être fermée. */ }
        cleanup();
      }
      supportMessage = errorMessage(error);
    } finally { starting = false; refreshAvailability(); }
  }

  function cleanup() {
    const runtime = current;
    if (!runtime) return;
    current = null;
    E.MenuScene?.refreshVisibility();
    const { scene, renderer, camera, world, saved, root, session } = runtime;
    session.removeEventListener("visibilitychange", runtime.visibilityChanged);
    runtime.space?.removeEventListener("reset", runtime.onReset);
    runtime.windows?.dispose(); runtime.input?.dispose(); runtime.placement?.dispose(); runtime.interactions?.dispose(); runtime.panels?.dispose(); runtime.dashboard?.dispose(); runtime.environment?.dispose();
    runtime.narrator?.dispose(); runtime.stopNarrator?.();
    E.Board3D.setXRPreview(false);
    scene.add(world); scene.remove(root);
    world.position.copy(saved.worldPosition); world.quaternion.copy(saved.worldQuaternion); world.scale.copy(saved.worldScale); world.visible = saved.worldVisible;
    scene.background = saved.background; scene.fog = saved.fog;
    renderer.setClearColor(saved.clearColor, saved.clearAlpha); renderer.shadowMap.enabled = saved.shadow;
    camera.position.copy(saved.position); camera.quaternion.copy(saved.quaternion); camera.near = saved.near; camera.far = saved.far; camera.updateProjectionMatrix();
    E.UI.render(E.GameView.getState());
    requestAnimationFrame(() => E.Board3D.resize());
    supportMessage = "Session terminée. Le plateau devra être replacé à la prochaine ouverture.";
    refreshAvailability(); entryButton?.focus();
    // Le tutoriel se quitte comme sur PC : retour au menu par rechargement.
    if (runtime.leaveAfterEnd) { if (E.Network.mode === "tutorial") location.reload(); else E.GameView.returnToLobby(); }
  }
  function end() {
    const runtime = current;
    runtime?.session.end().catch(() => { runtime.message = "Sortie refusée par le navigateur. Utilisez la commande de sortie du casque."; });
  }
  function cancel() {
    const r = current;
    if (r.windows.cancel()) { r.dashboard.setFeedback("Déplacement annulé ; fenêtre remise à sa place.", "info"); return; }
    if (r.ui?.modal && r.placement.placed && !r.manipulation) { r.ui.close(); return; }
    if (r.selected) { r.selected = null; return; }
    if (r.manipulation) { r.manipulation = null; r.placement.endManipulation(); r.message = "Manipulation terminée."; return; }
    if (!r.placement.placed && r.placement.cancelPlacement()) { r.message = "Repositionnement annulé."; return; }
    r.message = "⚙ : réglages. Maintenez X pour récupérer toutes les fenêtres devant vous.";
    r.dashboard.setFeedback(r.message, "info");
  }
  function action(name) {
    const r = current;
    const cfg = E.Config.xr;
    if (name === "exit") return end();
    if (name === "close") { r.selected = null; return; }
    if (name === "manual") return r.placement.setManual(true);
    if (name === "automatic") return r.placement.setManual(false);
    if (name === "height-up" || name === "height-down") return r.placement.height(name === "height-up" ? 1 : -1);
    if (name === "cancel") return cancel();
    if (name === "recenter") {
      r.windows.reset();
      r.selected = null; r.manipulation = null;
      r.placement.beginPlacement(); r.panels.position(r.viewer);
      r.message = "Visez la table puis confirmez avec une gâchette ou A. B : annuler.";
      return;
    }
    if (["move", "rotate", "size"].includes(name)) {
      if (E.Network.mode === "guest") return;
      r.windows.reset();
      r.selected = null; r.manipulation = name; r.placement.beginManipulation();
      r.panels.position(r.viewer);
      r.message = "Préhension : déplacer ; deux mains : taille et rotation.";
      return;
    }
    if (name === "done") { r.manipulation = null; r.placement.endManipulation(); E.GameView.setXRBoardWidth(r.placement.width); r.message = "Manipulation terminée. Sélectionnez un village."; return; }
    r.placement.adjust(name, r.viewer);
    r.message = `Largeur ${(r.placement.width * 100).toFixed(0)} cm · limites ${cfg.minWidth * 100}–${cfg.maxWidth * 100} cm`;
  }
  function applyUIAction(result) {
    const r = current;
    if (result?.type === "environment-toggle") {
      r.environmentEnabled = !r.environmentEnabled;
      r.lastDashboard = -Infinity;
      r.dashboard.setFeedback(r.environmentEnabled ? "Le décor corse s’affiche pendant la partie." : "Votre pièce est visible en réalité mixte.", "info");
    }
    if (result?.type === "manipulate") { r.ui.close(); action(result.mode); }
    if (result?.type === "recenter") { r.ui.close(); action("recenter"); }
    if (result?.type === "panels-recenter" || result?.type === "panels-reset") {
      r.windows.reset();
      if (result.type === "panels-reset") { r.dashboard.resetLayout(r.viewer); r.panels.resetLayout(r.viewer); }
      else { r.dashboard.recenter(r.viewer); r.panels.recenter(r.viewer); }
      r.dashboard.setFeedback(result.type === "panels-reset" ? "Disposition initiale restaurée." : "Fenêtres recentrées devant vous.", "info");
    }
    if (result?.type === "panels-scale") {
      r.windows.reset(); r.dashboard.adjustScale(result.direction);
      r.dashboard.setFeedback(`Taille des fenêtres : ${Math.round(r.dashboard.windowScale * 100)} %.`, "info");
    }
    if (result?.type === "panel-adjust") r.windows.adjust(result.panelId, result.operation, r.viewer);
    if (result?.type === "exit") end();
    if (result?.type === "leave") { r.leaveAfterEnd = true; end(); }
  }
  function confirm(record, hit) {
    const r = current;
    if (record.squeezing || r.windows.active || performance.now() < record.suppressSelectUntil) return;
    if (!hit && r.dashboard.group.visible && r.ui.focusedTarget) hit = { object: r.ui.focusedTarget };
    const target = hit?.object.userData.xrTarget;
    if (target?.kind === "dashboard-button") {
      const result = r.ui.activate(target);
      r.input.flash(record, Boolean(result));
      r.dashboard.feedback(target, Boolean(result));
      if (result && target.action?.type === "select-village") r.selected = { ...E.GameView.getState().selectedVillage };
      if (result) {
        if (/^Retour(?:\s|$)/i.test(target.label || "") || ["back", "setup-back"].includes(target.action?.type)) E.Audio?.playEffect?.("swordReverse");
        else E.Audio?.confirmInterface?.();
      }
      applyUIAction(result);
      return;
    }
    if (target?.kind === "panel-handle") { r.dashboard.setFeedback("Maintenez la préhension sur la barre de titre pour déplacer cette fenêtre.", "info"); return; }
    if (target?.kind === "dashboard-panel") { r.input.flash(record, false); return; }
    if (target?.kind === "button") { r.input.flash(record, true); return action(target.action); }
    if (target?.kind === "panel") { r.input.flash(record, false); return; }
    if (!r.placement.placed) { r.input.flash(record, r.placement.confirm(record)); return; }
    if (r.manipulation) { r.input.flash(record, false); return; }
    if (target?.kind === "village" && r.ui.selectVillage(target.playerId, target.lane)) {
      r.selected = { playerId: target.playerId, lane: target.lane };
      r.input.flash(record, true);
      r.ui.render();
      r.message = "Village sélectionné.";
    } else { r.message = "Pointez un village ou un bouton du panneau."; r.input.flash(record, false); }
  }
  function panelContent() {
    const r = current;
    if (r.placement.placed && !r.manipulation) { r.panels.group.visible = false; return; }
    const state = E.GameView.getState();
    const phase = state.phase === "setup" ? "Aperçu du tirage actuel · préparation dans le menu" : state.phase === "ended" ? "Partie terminée" : state.paused ? "Partie en pause" : `Partie en cours · ${Math.floor(state.elapsed)} s`;
    const controllers = r.input.records.filter((record) => record.tracked).map((record) => record.source.handedness === "left" ? "gauche" : record.source.handedness === "right" ? "droite" : "sans main définie");
    const message = controllers.length ? r.message : "Aucun contrôleur suivi. Rallumez vos Touch Plus.";
    // Retours courts, sur deux lignes au maximum, sans réduire la taille du texte.
    const words = message.split(" "); const statusLines = [""];
    words.forEach((word) => { if ((statusLines.at(-1) + word).length > 54) statusLines.push(""); statusLines[statusLines.length - 1] += `${word} `; });
    if (r.selected) {
      const info = E.GameView.villageInfo(r.selected.playerId, r.selected.lane);
      if (!info) { r.selected = null; return panelContent(); }
      const resources = [];
      for (let i = 0; i < info.resources.length; i += 2) resources.push(info.resources.slice(i, i + 2).map((item) => `${item.label} : ${Number(item.amount.toFixed(1))}`).join("   ·   "));
      r.panels.setContent(info.title, [
        `${info.biome} · T${info.level}${info.destroyed ? " · Détruit" : ""}`,
        `PV : ${Math.ceil(info.hp)} / ${info.maxHp} · Habitants : ${info.population}/${info.populationMax}`,
        ...resources,
        "Bâtiments :", ...(info.buildings.length ? info.buildings : ["Aucun bâtiment"])
      ], [[["Fermer (B)", "close"], ["Quitter AR", "exit"]]]);
    } else if (!r.placement.placed) {
      r.panels.setContent("Placement du plateau", [phase,
        r.placement.manual ? "Plan manuel : alignez-le sur votre vraie table." : "Surface horizontale proposée, à vérifier par vous.",
        "La détection ne garantit pas qu’il s’agit d’une table.",
        ...statusLines.slice(0, 2), `Contrôleurs : ${controllers.join(" / ") || "aucun"}`
      ], [
        r.placement.manual ? [["Plus haut", "height-up"], ["Plus bas", "height-down"]] : [["Placement manuel", "manual"]],
        [[r.placement.manual && !r.placement.manualOnly ? "Détection" : "Manuel", r.placement.manual && !r.placement.manualOnly ? "automatic" : "manual"], ["Annuler (B)", "cancel"], ["Quitter AR", "exit"]]
      ]);
    } else if (r.manipulation) {
      const extra = r.manipulation === "move" ? [
        [["Gauche", "left"], ["Avancer", "forward"], ["Droite", "right"]],
        [["Monter", "up"], ["Reculer", "back"], ["Descendre", "down"]]
      ] : r.manipulation === "rotate" ? [[["↶ Rotation", "rotate-left"], ["Rotation ↷", "rotate-right"]]] : [[["Réduire", "shrink"], ["Agrandir", "grow"]]];
      r.panels.setContent(`Manipulation · ${(r.placement.width * 100).toFixed(0)} cm`, [
        "Joystick gauche : déplacer ; droit : pivoter.",
        "Une préhension : déplacer ; deux : taille / rotation.",
        "Les villages sont verrouillés pendant les réglages."
      ], [
        [["Déplacer", "move"], ["Rotation", "rotate"], ["Taille", "size"]], ...extra,
        [["Recentrer", "recenter"], ["Terminer", "done"], ["Quitter AR", "exit"]]
      ]);
    } else {
      r.panels.setContent("Eredità · Réalité mixte", [phase, "Gâchette / A : sélectionner · B : fermer", ...statusLines.slice(0, 2),
        `Contrôleurs : ${controllers.join(" / ") || "aucun"}`,
        r.placement.anchorTracked ? "Ancre active pour cette session." : "Position conservée pour cette session."
      ], [ [["Manipuler", "move"], ["Recentrer", "recenter"], ["Quitter AR", "exit"]] ]);
    }
  }
  // Narrateur (3 décembre 2026) : debout sur le sol, à gauche de la table vue depuis la place du joueur, tourné vers lui ;
  // son bras gauche montre ainsi la table. Repère fixé au plateau à chaque placement (il ne suit pas le joueur).
  function placeNarrator(r, dt, frame) {
    const narrator = r.narrator;
    if (!narrator) return;
    const shown = narrator.loaded && r.placement.placed && !r.manipulation;
    narrator.object.visible = shown;
    if (!shown) { r.narratorAnchor = null; return; }
    const { THREE } = r, cfg = E.Config.narrator.xr;
    r.root.updateMatrixWorld(true);
    const fresh = !r.narratorAnchor || r.narratorAnchor.width !== r.placement.width;
    if (fresh) {
      const board = r.root.getWorldPosition(new THREE.Vector3());
      const toViewer = new THREE.Vector3(r.viewer.position.x - board.x, 0, r.viewer.position.z - board.z);
      if (toViewer.lengthSq() < 0.01) toViewer.set(0, 0, 1);
      toViewer.normalize();
      const right = new THREE.Vector3().crossVectors(toViewer.clone().negate(), new THREE.Vector3(0, 1, 0)).normalize();
      const spot = board.addScaledVector(right, -(r.placement.width / 2 + cfg.tableSide)).addScaledVector(toViewer, cfg.tableDepth);
      r.narratorAnchor = { width: r.placement.width, local: r.root.worldToLocal(spot) };
    }
    const position = r.root.localToWorld(r.narratorAnchor.local.clone());
    position.y = r.environment?.floorAt?.(frame) ?? r.viewer.position.y - E.Config.xr.environment.fallbackEyeHeight;
    narrator.object.position.copy(position);
    narrator.face(r.viewer.position, fresh ? Infinity : dt);
    narrator.update(dt);
    // Bulle : la fenêtre « Narrateur » se pose au-dessus de sa tête (sauf si le joueur l’a déplacée) :
    // ni la table, ni les villages, ni son visage ne la cachent, et elle laisse libres les fenêtres de jeu.
    const bubble = r.dashboard.getPanel("narrator")?.node;
    if (bubble && !bubble.userData.customLayout && !bubble.userData.grabbed) {
      const toTable = r.root.getWorldPosition(new THREE.Vector3()).sub(position).setY(0);
      if (toTable.lengthSq() > 1e-4) toTable.normalize();
      const spot = position.clone().addScaledVector(toTable, cfg.bubbleSide);
      spot.y = Math.min(position.y + E.Config.narrator.model.height + cfg.bubbleRise, r.viewer.position.y + cfg.bubbleEyeLimit);
      r.dashboard.group.updateMatrixWorld(true);
      bubble.position.copy(r.dashboard.group.worldToLocal(spot));
    }
  }
  function update(timestamp, frame) {
    const r = current;
    if (!r || !frame || !r.space) return;
    const dt = r.lastTime === null ? 0 : Math.min((timestamp - r.lastTime) / 1000, 0.05);
    r.lastTime = timestamp;
    if (r.session.visibilityState !== "visible") { r.environment?.update(null, false); r.windows.reset(); r.input.reset(); return; }
    const pose = frame.getViewerPose(r.space);
    if (!pose) { r.environment?.update(null, false); r.root.visible = false; r.windows.reset(); r.input.reset(); return; }
    r.viewer = { position: new r.THREE.Vector3().copy(pose.transform.position), quaternion: new r.THREE.Quaternion().copy(pose.transform.orientation) };
    if (!r.positioned) { r.panels.position(r.viewer); r.dashboard.resetLayout(r.viewer); r.positioned = true; }
    r.dashboard.setViewer(r.viewer);
    r.dashboard.position(r.viewer, true, dt);
    r.input.update(frame, r.space);
    r.placement.update(frame, r.space, r.input.records, r.viewer, timestamp);
    const inMatch = E.GameView.getState().phase !== "setup" && E.Network.mode !== "pending";
    r.environment?.update(r.viewer, r.environmentEnabled && inMatch && r.placement.placed && !r.manipulation, dt, frame);
    if (E.Network.mode === "guest" && E.GameView.getState().xrBoardWidth) r.placement.setWidth(E.GameView.getState().xrBoardWidth);
    if (r.placement.placed && !r.widthShared && E.Network.mode !== "guest") { E.GameView.setXRBoardWidth(r.placement.width); r.widthShared = true; }
    E.Board3D.setXRPreview(!r.placement.placed);
    placeNarrator(r, dt, frame);
    const showDashboard = r.placement.placed && !r.manipulation;
    if (showDashboard && !r.dashboardShown) { r.dashboard.recenter(r.viewer); r.lastDashboard = -Infinity; }
    r.dashboardShown = showDashboard;
    r.dashboard.group.visible = showDashboard;
    if (r.dashboard.group.visible && timestamp - r.lastDashboard >= E.Config.xr.dashboardRefreshMs) { r.ui.render(); r.lastDashboard = timestamp; }
    r.interactions.sync();
    r.scene.updateMatrixWorld(true);
    const hovered = new Set();
    const hits = new Map();
    for (const record of r.input.records.filter((item) => item.tracked)) {
      const hit = r.interactions.hit(record, r.placement.placed && !r.manipulation);
      hits.set(record, hit);
      if (hit && !["panel", "dashboard-panel"].includes(hit.object.userData.xrTarget.kind)) hovered.add(hit.object);
      const candidate = r.placement.candidate;
      const canPlace = !r.placement.placed && candidate?.record === record;
      r.input.feedback(record, hit?.distance || (canPlace ? record.position.distanceTo(candidate.position) : null), hovered.has(hit?.object) || canPlace);
    }
    r.windows.update(r.input.records, hits, r.viewer, dt, r.dashboard.group.visible || r.panels.group.visible);
    if (r.manipulation && r.placement.placed) r.placement.manipulate(r.windows.active ? [] : r.input.records, r.viewer, dt);
    for (const event of r.input.drain()) {
      if (event.type === "cancel") cancel();
      else if (event.type === "recover-panels") {
        r.windows.reset(); r.dashboard.resetLayout(r.viewer); r.panels.resetLayout(r.viewer);
        if (r.placement.placed && !r.manipulation && !r.ui.visible) r.ui.toggle();
        r.dashboard.setFeedback("Toutes les fenêtres sont revenues devant vous.", "info");
      } else if (r.windows.active) continue;
      else if (event.type === "panels" && r.placement.placed && !r.manipulation) r.ui.toggle();
      else if (event.type === "shop" && r.placement.placed && !r.manipulation) r.ui.shop();
      else if (event.type === "confirm") confirm(event.record, hits.get(event.record));
      if (current !== r) return;
      r.lastPanel = -Infinity; r.lastDashboard = -Infinity;
    }
    if (r.dashboard.group.visible && r.ui.focusedTarget) hovered.add(r.ui.focusedTarget);
    // Tutoriel : les boutons de l’étape en cours brillent en doré, comme les surlignages du PC.
    if (r.dashboard.group.visible && E.Network.mode === "tutorial" && E.Tutorial?.active) {
      r.dashboard.targets.forEach((target) => { if (E.Tutorial.xrHint(target.userData.xrTarget?.action)) hovered.add(target); });
    }
    r.interactions.highlight(hovered, E.GameView.getState().selectedVillage);
    if (r.dashboard.group.visible && !r.manipulation && !r.windows.active) {
      for (const record of r.input.records) {
        if (!record.tracked || record.squeezing || performance.now() < record.suppressSelectUntil) continue;
        const hand = record.source.handedness;
        const inGame = E.GameView.getState().phase === "running" && (!r.ui.modal || ["shop", "sell", "buy-resident", "store", "animals"].includes(r.ui.modal.name));
        const vertical = inGame ? hand === "left" : Math.abs(record.axes[1]) >= Math.abs(record.axes[0]);
        const axis = record.axes[vertical ? 1 : 0];
        if (Math.abs(axis) < E.Config.xr.dashboardStickThreshold) { record.lastNavigation = -Infinity; continue; }
        if (timestamp - (record.lastNavigation ?? -Infinity) < E.Config.xr.dashboardStickRepeatMs) continue;
        let direction = Math.sign(axis) * (vertical && !inGame ? -1 : 1);
        if (inGame && !vertical) {
          const boardRight = new r.THREE.Vector3(1, 0, 0).applyQuaternion(r.root.quaternion);
          const viewerRight = new r.THREE.Vector3(1, 0, 0).applyQuaternion(r.viewer.quaternion);
          direction *= boardRight.dot(viewerRight) < 0 ? -1 : 1;
        }
        r.ui.stick(hand, direction, hits.get(record)?.object.userData.xrTarget?.panelId, vertical ? "vertical" : "horizontal");
        if (inGame) r.selected = { ...E.GameView.getState().selectedVillage };
        record.lastNavigation = timestamp;
      }
    }
    if (timestamp - r.lastPanel >= E.Config.xr.panelUpdateMs) { panelContent(); r.lastPanel = timestamp; }
  }
  E.XR = { init, update, refreshAvailability, get active() { return Boolean(current); },
    get environmentEnabled() { return current?.environmentEnabled ?? E.Config.xr.environment.enabledDuringMatch; },
    get diagnostics() {
      return current ? {
        mode: current.session.mode || "immersive-ar", visibility: current.session.visibilityState,
        features: Array.from(current.session.enabledFeatures || []),
        placed: current.placement.placed, manual: current.placement.manual,
        width: current.placement.width, anchored: current.placement.anchorTracked,
        manipulation: current.manipulation, selected: current.selected,
        narrator: current.narrator ? { loaded: current.narrator.loaded, visible: current.narrator.object.visible, clip: current.narrator.clip, position: current.narrator.object.position.toArray() } : null,
        environment: current.environment?.diagnostics, environmentEnabled: current.environmentEnabled,
        grabbedPanels: current.windows.diagnostics, textSize: current.dashboard.textSize, windowScale: current.dashboard.windowScale,
        controllers: current.input.records.filter((r) => r.source).map((r) => ({ hand: r.source.handedness, profiles: r.source.profiles, mapping: r.source.gamepad?.mapping, tracked: r.tracked }))
      } : { active: false, supported };
    }
  };
}());
