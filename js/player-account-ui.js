(function () {
  "use strict";

  const E = window.Eredita;
  const account = E.PlayerAccount;
  const warnings = Array.from(document.querySelectorAll("[data-account-warning]"));
  const needsAttention = status => ["offline", "conflict", "expired", "error"].includes(status);

  function renderWarnings() {
    const { status, message } = account.status();
    for (const warning of warnings) {
      warning.hidden = !needsAttention(status);
      warning.textContent = warning.hidden ? "" : message;
    }
  }
  window.addEventListener("eredita:account-status", renderWarnings);
  renderWarnings();

  const byId = id => document.getElementById("account-" + id);
  const dialog = byId("dialog");
  if (!dialog) return;
  const open = byId("open"), close = byId("close"), form = byId("form"), title = byId("title"), info = byId("info");
  const username = byId("username"), password = byId("password"), submit = byId("submit"), mode = byId("mode");
  const logout = byId("logout"), error = byId("error");
  const importLegends = byId("import-legends");
  let register = false;
  let checking = false;
  let unavailable = false;
  let busy = false;

  function showError(text = "") {
    error.textContent = text;
    error.hidden = !text;
  }

  function render() {
    const player = account.current();
    const { status, message } = account.status();
    const connected = Boolean(player && status !== "expired");
    const conflict = connected && status === "conflict";
    byId("open-label").textContent = player?.username || "Se connecter";
    open.setAttribute("aria-label", player ? `Compte de ${player.username}` : "Se connecter");
    dialog.setAttribute("aria-busy", String(busy));
    if (!dialog.open) return;
    title.textContent = connected ? player.username : register ? "Créer un compte" : "Se connecter";
    info.textContent = checking ? "Connexion au serveur…" : player ? message : "";
    info.hidden = !info.textContent;
    form.hidden = connected || checking || unavailable;
    byId("connected").hidden = !connected || conflict;
    byId("conflict").hidden = !conflict;
    importLegends.hidden = !connected || !E.StarProfile.canImportGuestLegends();
    byId("import-option").hidden = !register || !Object.keys(E.CompetenceProfile.readGuest()).length;
    password.autocomplete = register ? "new-password" : "current-password";
    submit.textContent = register ? "Créer mon compte" : "Se connecter";
    mode.textContent = register ? "J’ai déjà un compte" : "Créer un compte";
    for (const control of dialog.querySelectorAll("button, input")) control.disabled = busy;
  }

  async function run(action) {
    if (busy) return;
    busy = true;
    showError();
    render();
    try { await action(); }
    catch (error) {
      showError(error instanceof TypeError || error.name === "TimeoutError"
        ? "Impossible de joindre le serveur du jeu. Réessayez dans un instant." : error.message);
    } finally {
      busy = false;
      render();
    }
  }

  open.addEventListener("click", async () => {
    if (checking) return;
    register = false;
    unavailable = false;
    form.reset();
    username.value = account.status().status === "expired" ? account.current()?.username || "" : "";
    showError();
    checking = !account.current();
    dialog.showModal();
    render();
    if (checking) {
      try { await account.check(); }
      catch (error) {
        unavailable = true;
        if (dialog.open) showError(error.message === "Failed to fetch" ? "Le serveur du jeu est inaccessible." : error.message);
      } finally {
        checking = false;
        render();
      }
    }
    if (dialog.open && !form.hidden) username.focus();
  });
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", event => { if (busy || checking) event.preventDefault(); });
  dialog.addEventListener("close", () => { form.reset(); open.focus(); });
  mode.addEventListener("click", () => {
    register = !register;
    password.value = "";
    showError();
    render();
    username.focus();
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (form.hidden) return;
    void run(async () => {
      const profile = register && byId("import").checked ? E.CompetenceProfile.readGuest() : undefined;
      try {
        await account.authenticate(register, username.value, password.value, profile);
        dialog.close();
      } finally { password.value = ""; }
    });
  });
  logout.addEventListener("click", () => void run(async () => {
    await account.logout();
    dialog.close();
  }));
  importLegends.addEventListener("click", () => void run(() => E.StarProfile.importGuestLegends()));
  byId("remote").addEventListener("click", () => void run(() => account.resolve(false)));
  byId("local").addEventListener("click", () => void run(() => account.resolve(true)));
  window.addEventListener("eredita:account-status", render);
  render();
}());
