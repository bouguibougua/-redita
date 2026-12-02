(function () {
  "use strict";

  const E = window.Eredita ||= {};
  const activeKey = "eredita-account";
  const recordKey = id => activeKey + ":" + id;
  const api = new URL("api/player/", document.baseURI);
  const messages = {
    checking: "Vérification de la sauvegarde…",
    saving: "Sauvegarde en cours…",
    synced: "Progression sauvegardée",
    offline: "Serveur indisponible. Les progrès en attente restent sur cet appareil.",
    conflict: "La progression a changé sur un autre appareil. Choisissez une sauvegarde.",
    expired: "Reconnectez-vous pour synchroniser votre progression.",
    error: "La synchronisation a échoué."
  };
  let activeId = localGet(activeKey);
  let state = null;
  let stateMessage = "";
  let sessionVersion = 0;
  let remote = null;
  let sending = null;
  let retry = null;

  function localGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function record(id = activeId) {
    if (!id) return null;
    try { return JSON.parse(localGet(recordKey(id))); } catch { return null; }
  }

  function persist(value) {
    localStorage.setItem(recordKey(value.account.id), JSON.stringify(value));
  }

  function report(status, message = messages[status] || "") {
    state = status;
    stateMessage = message;
    window.dispatchEvent(new CustomEvent("eredita:account-status", { detail: { status, message } }));
  }

  function notifyProfile() {
    window.dispatchEvent(new Event("eredita:profile-changed"));
  }

  async function request(action, method = "GET", data) {
    const body = data === undefined ? undefined : JSON.stringify(data);
    const response = await fetch(new URL(action, api), {
      method, body,
      headers: body ? { "Content-Type": "application/json" } : {},
      signal: AbortSignal.timeout(12000),
      keepalive: action === "profile" && body && new Blob([body]).size < 48 * 1024
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
      throw Object.assign(new Error(result?.message || "Ouvrez Eredità depuis le serveur du jeu pour utiliser un compte."),
        { status: result ? response.status : 0, snapshot: result });
    }
    return result;
  }

  function fromServer({ account, revision, profile }) {
    return { account, revision, profile, dirty: false, upload: null };
  }

  function activate(snapshot) {
    const previous = record(snapshot.account.id);
    persist(previous?.dirty || previous?.upload ? previous : fromServer(snapshot));
    localStorage.setItem(activeKey, snapshot.account.id);
    activeId = snapshot.account.id;
    sessionVersion += 1;
    remote = null;
    report("synced");
    notifyProfile();
    void flush();
  }

  function pending(value) {
    return Boolean(value?.dirty || value?.upload);
  }

  function reportFailure(error) {
    if (error.status === 401) return report("expired");
    if (error.status && error.status < 500 && error.status !== 429) return report("error", error.message);
    report("offline");
    clearTimeout(retry);
    retry = setTimeout(() => { if (!document.hidden) void refresh(); }, 10000);
  }

  async function sendPending() {
    let value = record();
    while (pending(value) && !remote) {
      const { id } = value.account;
      // Garder le même envoi après une navigation ou la perte de la réponse du serveur.
      // Une nouvelle action reste dans profile jusqu’à l’envoi suivant.
      const upload = value.upload || { writeId: crypto.randomUUID(), revision: value.revision, profile: value.profile };
      if (!value.upload) persist({ ...value, upload, dirty: false });
      report("saving");
      try {
        const saved = await request("profile", "PUT", { accountId: id, ...upload });
        const latest = record();
        if (latest?.account.id !== id) return false;
        if (latest.upload?.writeId === upload.writeId) {
          persist({ ...latest, revision: saved.revision, upload: null });
        }
      } catch (error) {
        const latest = record();
        if (latest?.account.id !== id) return false;
        if (latest.upload?.writeId !== upload.writeId) { value = latest; continue; }
        if (error.status === 409) {
          remote = error.snapshot;
          report("conflict");
        } else {
          reportFailure(error);
        }
        return false;
      }
      value = record();
    }
    if (remote) return false;
    report("synced");
    return true;
  }

  function flush() {
    if (sending) return sending;
    if (!pending(record())) return Promise.resolve(true);
    if (["conflict", "expired"].includes(state)) return Promise.resolve(false);
    sending = sendPending().catch(error => {
      report("error", error instanceof DOMException ? "Le navigateur ne peut plus enregistrer la progression." : messages.error);
      return false;
    }).finally(() => { sending = null; });
    return sending;
  }

  async function refresh() {
    const value = record();
    if (!value || sending || remote || state === "expired") return;
    if (pending(value)) return flush();
    const version = sessionVersion;
    try {
      const result = await request("session");
      const latest = record();
      if (version !== sessionVersion || latest?.account.id !== value.account.id || pending(latest) || latest.revision !== value.revision) return;
      if (result.account?.id !== value.account.id) return report("expired");
      if (result.revision !== latest.revision) {
        persist(fromServer(result));
        notifyProfile();
      }
      report("synced");
    } catch (error) { if (version === sessionVersion) reportFailure(error); }
  }

  E.PlayerAccount = {
    current: () => record()?.account || null,
    status: () => ({ status: state, message: stateMessage }),
    read: () => record()?.profile ?? null,
    write(profile) {
      const value = record();
      if (!value) return false;
      try {
        if (JSON.stringify(value.profile) === JSON.stringify(profile)) return true;
        persist({ ...value, profile, dirty: true });
        void flush();
        return true;
      } catch {
        report("error", "Le navigateur ne peut plus enregistrer la progression.");
        return false;
      }
    },
    async check() {
      const result = await request("session");
      if (!activeId && result.account) activate(result);
    },
    async authenticate(register, username, password, profile) {
      const result = await request(register ? "register" : "login", "POST", { username, password, profile });
      activate(result);
    },
    async logout() {
      const value = record();
      if (!value || !await flush()) throw new Error("Synchronisez votre progression avant de vous déconnecter.");
      await request("logout", "POST", { accountId: value.account.id });
      if (localGet(activeKey) === activeId) localStorage.removeItem(activeKey);
      activeId = null;
      sessionVersion += 1;
      remote = null;
      report(null);
      notifyProfile();
    },
    resolve(keepLocal) {
      const local = record();
      if (!remote || !local || remote.account.id !== local.account.id) return;
      persist(keepLocal ? { ...fromServer(remote), profile: local.profile, dirty: true } : fromServer(remote));
      remote = null;
      report("synced");
      if (keepLocal) void flush();
      else notifyProfile();
    }
  };

  if (record()) {
    report("checking");
    void refresh();
  }
  window.addEventListener("online", refresh);
  window.addEventListener("focus", refresh);
  window.addEventListener("pageshow", event => { if (event.persisted) void refresh(); });
  window.addEventListener("storage", event => {
    if (!activeId) return;
    if (event.key === recordKey(activeId)) notifyProfile();
    if (event.key === activeKey && event.newValue !== activeId) report("expired");
  });
}());
