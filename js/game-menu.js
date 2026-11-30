(function () {
  "use strict";
  // Menu de partie (Échap ou bouton « Menu ») : reprendre, son, qualité graphique,
  // abandonner, retour au menu principal. Il ne remet pas de bouton Pause à l’écran :
  // la pause n’est appliquée que pendant l’ouverture du menu, en solo et en local.
  const E = window.Eredita;
  let root = null, button = null, pausedByMenu = false, confirmKind = null, lastFocus = null, escapeBusy = false;

  const state = () => E.GameView?.getState();
  const gameVisible = () => !document.querySelector("#game-screen")?.hidden;
  const canPause = () => ["solo", "local"].includes(E.Network.mode);
  const canConcede = () => ["solo", "host", "guest"].includes(E.Network.mode);
  const isOpen = () => Boolean(root && !root.hidden);

  function build() {
    button = document.createElement("button");
    button.id = "game-menu-button"; button.type = "button"; button.className = "game-menu-button";
    button.setAttribute("aria-haspopup", "dialog"); button.setAttribute("aria-controls", "game-menu");
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg><span>Menu</span><kbd>Échap</kbd>';
    document.querySelector(".masthead")?.append(button);
    root = document.createElement("div");
    root.id = "game-menu"; root.className = "dialog-backdrop game-menu"; root.hidden = true;
    root.innerHTML = `<section class="dialog game-menu-panel" role="dialog" aria-modal="true" aria-labelledby="game-menu-title">
      <p class="step-label" data-game-menu-kicker>Partie en pause</p>
      <h2 id="game-menu-title">Menu</h2>
      <div class="game-menu-main" data-game-menu-main>
        <button class="button button-primary" type="button" data-game-menu="resume">Reprendre</button>
        <div class="game-menu-settings" role="group" aria-label="Réglages">
          <button class="button game-menu-toggle" type="button" data-game-menu="sound" data-audio-toggle="all" aria-pressed="false">Son : actif</button>
          <div class="game-menu-audio">
            <button class="button game-menu-toggle" type="button" data-audio-toggle="music" aria-pressed="false">Musique : active</button>
            <button class="button game-menu-toggle" type="button" data-audio-toggle="effects" aria-pressed="false">Effets sonores : actifs</button>
          </div>
          <div class="game-menu-quality" data-game-menu-quality></div>
        </div>
        <button class="button button-red" type="button" data-game-menu="concede">Abandonner la partie</button>
        <button class="button" type="button" data-game-menu="leave">Retour au menu principal</button>
      </div>
      <div class="game-menu-confirm" data-game-menu-confirm hidden>
        <p data-game-menu-confirm-text></p>
        <div class="dialog-actions">
          <button class="button button-red" type="button" data-game-menu="confirm">Confirmer</button>
          <button class="button" type="button" data-game-menu="cancel">Annuler</button>
        </div>
      </div>
    </section>`;
    document.body.append(root);
    // Le sélecteur de qualité quitte la carte pour les réglages du menu (même élément, mêmes écouteurs).
    const quality = document.querySelector(".graphics-quality");
    if (quality) root.querySelector("[data-game-menu-quality]").append(quality);
    button.addEventListener("click", () => open());
    root.addEventListener("click", event => {
      if (event.target === root) return close();
      const action = event.target.closest("[data-game-menu]")?.dataset.gameMenu;
      if (action) act(action);
    });
    // Échap sert d’abord aux usages existants (ciblage d’une légende, boutique, fiche de carte, cristal…) :
    // leur état est relevé avant tout traitement, puis le menu n’agit qu’en dernier, si la touche est restée libre.
    window.addEventListener("keydown", event => { if (event.key === "Escape") escapeBusy = otherEscapeUse(); }, true);
    window.addEventListener("keydown", onKey);
  }

  function otherEscapeUse() {
    return Boolean(document.querySelector("#shop-modal:not([hidden]), #map-selection:not([hidden]), #redirect-dialog:not([hidden]), #tutorial-dialog:not([hidden]), dialog[open], .mythology-match-widget.is-open, .mythology-targeting, [data-mythology-targeting]") ||
      E.GameLayout?.diagnostics?.dragging || E.ResidentDrag?.active);
  }

  function onKey(event) {
    if (event.key !== "Escape" || !gameVisible() || E.XR?.active) return;
    if (isOpen()) { event.preventDefault(); return confirmKind ? showConfirm(null) : close(); }
    const s = state();
    if (!s || s.phase !== "running" || event.defaultPrevented || escapeBusy) return;
    if (event.target.closest?.("input, select, textarea")) return;
    event.preventDefault();
    open();
  }

  function open() {
    const s = state();
    if (!s || s.phase !== "running" || isOpen()) return;
    lastFocus = document.activeElement;
    pausedByMenu = false;
    if (canPause() && !s.paused) { E.GameView.command("togglePause"); pausedByMenu = Boolean(state().paused); }
    showConfirm(null);
    sync();
    root.hidden = false;
    root.querySelector('[data-game-menu="resume"]').focus();
  }

  function close() {
    if (!isOpen()) return;
    root.hidden = true;
    showConfirm(null);
    if (pausedByMenu && state()?.paused && state()?.phase === "running") E.GameView.command("togglePause");
    pausedByMenu = false;
    (lastFocus && document.contains(lastFocus) ? lastFocus : button)?.focus?.();
  }

  function sync() {
    const s = state();
    root.querySelector("[data-game-menu-kicker]").textContent = canPause() ? "Partie en pause"
      : E.Network.mode === "tutorial" ? "Tutoriel" : "La partie continue pendant ce menu";
    const sound = root.querySelector('[data-game-menu="sound"]');
    sound.setAttribute("aria-pressed", String(Boolean(E.Audio?.muted)));
    sound.textContent = `Son : ${E.Audio?.muted ? "coupé" : "actif"}`;
    E.Audio?.syncToggles?.();
    root.querySelector('[data-game-menu="concede"]').hidden = !canConcede() || s?.phase !== "running";
  }

  function showConfirm(kind) {
    confirmKind = kind;
    root.querySelector("[data-game-menu-main]").hidden = Boolean(kind);
    const box = root.querySelector("[data-game-menu-confirm]");
    box.hidden = !kind;
    if (!kind) return;
    box.querySelector("[data-game-menu-confirm-text]").textContent = kind === "concede"
      ? "Abandonner donne immédiatement la victoire à votre adversaire."
      : E.Network.mode === "host" || E.Network.mode === "guest"
        ? "Vous quittez le salon : la partie en ligne s’arrête pour les deux joueurs."
        : "La partie en cours sera perdue.";
    box.querySelector('[data-game-menu="confirm"]').textContent = kind === "concede" ? "Abandonner" : "Quitter la partie";
    box.querySelector('[data-game-menu="cancel"]').focus();
  }

  function act(action) {
    if (action === "resume") return close();
    if (action === "sound") {
      E.Audio?.setMuted(!E.Audio.muted);
      const menuSound = document.querySelector("#menu-sound");
      if (menuSound) { menuSound.setAttribute("aria-pressed", String(E.Audio.muted)); menuSound.textContent = `Son : ${E.Audio.muted ? "coupé" : "actif"}`; }
      return sync();
    }
    if (action === "concede" || action === "leave") return showConfirm(action);
    if (action === "cancel") return showConfirm(null);
    if (action !== "confirm") return;
    const kind = confirmKind;
    pausedByMenu = false;
    root.hidden = true; showConfirm(null);
    if (kind === "concede") {
      const s = state();
      if (s?.paused && canPause()) E.GameView.command("togglePause");
      E.GameView.command("concede", E.Network.mode === "guest" ? "blue" : E.Network.playerId || "red");
      return;
    }
    if (E.Network.mode === "tutorial") { location.reload(); return; }
    E.GameView.returnToLobby();
  }

  E.GameMenu = { open, close, get isOpen() { return isOpen(); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build, { once: true });
  else build();
}());
