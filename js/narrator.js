(function () {
  "use strict";
  // Narrateur d’Eredità (ajout du concepteur, 3 décembre 2026) : une seule voix pour le tutoriel, la bibliothèque
  // LÉGENDES et la réalité virtuelle. Ce module joue la voix, garde la réplique en cours et prévient tout ce qui
  // l’affiche (bandeau et portrait 3D sur PC, panneau et personnage 3D dans le casque). Aucune règle de jeu ici.
  // La voix respecte la sourdine : coupée par « Son » ou « Effets sonores », y compris au milieu d’une phrase.
  const E = window.Eredita = window.Eredita || {};
  const listeners = new Set();
  let line = null, voice = null, sequence = 0, clearTimer = null, waiters = [];

  const settings = () => E.Config?.narrator || {};
  const voicesAllowed = () => !E.Audio || E.Audio.effectsEnabled;

  function emit(type) {
    const detail = Object.freeze({ type, line });
    listeners.forEach((listener) => { try { listener(detail); } catch (error) { console.error(error); } });
    document.dispatchEvent(new CustomEvent("eredita:narrator", { detail }));
  }
  function releaseWaiters(reason) {
    const pending = waiters; waiters = [];
    pending.forEach((waiter) => { clearTimeout(waiter.timer); waiter.finish(reason); });
  }
  function voiceEnded(audio, reason) {
    if (voice !== audio) return;
    voice = null;
    releaseWaiters(reason);
    emit("voice-end");
    if (line?.autoClear && line.voiced) {
      const current = line.sequence;
      clearTimer = setTimeout(() => clear(current), settings().autoClearDelayMs ?? 600);
    }
  }
  function stopVoice(reason = "stopped") {
    if (!voice) return;
    const audio = voice;
    audio.pause();
    voiceEnded(audio, reason);
  }
  function play(src) {
    if (!src || !voicesAllowed()) return null;
    try {
      const audio = new Audio(src);
      audio.volume = E.Config?.audio?.voiceVolume ?? 1;
      audio.addEventListener("ended", () => voiceEnded(audio, "ended"), { once: true });
      audio.addEventListener("error", () => voiceEnded(audio, "error"), { once: true });
      voice = audio;
      audio.play().catch(() => voiceEnded(audio, "refused"));
      return audio;
    } catch (_) { voice = null; return null; }
  }

  // Une réplique : texte affiché, fichier de voix facultatif, actions proposées dans le casque (« Continuer »…).
  function say({ id, text, audio = null, kind = "tutorial", title = "Le narrateur", gesture = "parle", actions = [], autoClear = false }) {
    clearTimeout(clearTimer);
    stopVoice("replaced");
    sequence += 1;
    line = Object.freeze({ id, text: String(text || ""), kind, title, gesture, actions: Object.freeze(actions.slice()),
      autoClear, sequence, startedAt: performance.now(), voiced: Boolean(audio && voicesAllowed()) });
    play(audio);
    emit("start");
    // Réplique présentée sans voix (sourdine, fichier absent) : elle s’efface seule si elle devait le faire.
    const current = sequence;
    if (autoClear && !voice) clearTimer = setTimeout(() => clear(current), estimate(line.text));
    return current;
  }
  function clear(expected = null) {
    if (!line || (expected !== null && expected !== line.sequence)) return false;
    clearTimeout(clearTimer);
    stopVoice("cleared");
    line = null;
    emit("end");
    return true;
  }
  function stop(kind = null) { return line && (!kind || line.kind === kind) ? clear() : false; }

  // Appelle `callback` quand la voix de la réplique se termine (après `delay` ms), tout de suite s’il n’y a pas de voix,
  // et au plus tard après `maxMs` : une voix refusée ou coupée ne bloque jamais le tutoriel.
  function afterVoice(callback, maxMs = 12000, delay = 250) {
    if (!voice || voice.ended || (voice.paused && voice.currentTime > 0)) { callback("none"); return; }
    const waiter = { finish: (reason) => (reason === "ended" ? setTimeout(() => callback(reason), delay) : callback(reason)) };
    waiter.timer = setTimeout(() => { waiters = waiters.filter((item) => item !== waiter); callback("timeout"); }, maxMs);
    waiters.push(waiter);
  }

  // Durée estimée d’une réplique sans voix (≈ débit de la synthèse), pour l’animation du personnage.
  function estimate(text) { return Math.max(settings().minSilentMs ?? 1400, String(text || "").length * (settings().silentMsPerChar ?? 62)); }
  function progress() {
    if (!line) return 0;
    if (voice && Number.isFinite(voice.duration) && voice.duration > 0) return Math.min(1, voice.currentTime / voice.duration);
    return Math.min(1, (performance.now() - line.startedAt) / estimate(line.text));
  }
  // Passage en cours d’une longue réplique (récit d’une légende), pour les sous-titres du casque.
  function excerpt(maxChars = settings().excerptChars ?? 210) {
    if (!line) return "";
    if (line.text.length <= maxChars) return line.text;
    const sentences = line.text.match(/[^.!?…]+[.!?…]+[»”"]?\s*|[^.!?…]+$/g) || [line.text];
    const at = progress() * line.text.length;
    let start = 0, index = 0;
    for (; index < sentences.length - 1 && start + sentences[index].length <= at; index++) start += sentences[index].length;
    let text = sentences[index].trim();
    for (let next = index + 1; next < sentences.length && (text + " " + sentences[next]).length <= maxChars; next++) text += " " + sentences[next].trim();
    return text.length > maxChars ? text.slice(0, maxChars - 1).trimEnd() + "…" : text;
  }

  // Bibliothèque LÉGENDES : à l’ouverture d’un livre, le narrateur raconte la légende (voix de synthèse pré-enregistrée).
  const legendVoice = (id) => `${settings().legendAudioRoot || "assets/audio/narrator/"}legende-${id}.m4a`;
  function legendText(legend) {
    const end = (value) => /[.!?…]$/.test(value) ? value : `${value}.`;
    return [end(legend.name), end(legend.lore.subtitle), ...legend.lore.paragraphs].join(" ");
  }
  function presentLegend(id) {
    const legend = E.Mythology?.get(id);
    if (!legend?.lore || settings().legendPresentations === false || !voicesAllowed()) return false;
    say({ id: `legend:${id}`, kind: "legend", title: legend.name, text: legendText(legend), audio: legendVoice(id),
      gesture: "presente", autoClear: true, actions: [{ id: "stop", label: "Faire taire le narrateur", run: () => stop("legend") }] });
    return true;
  }

  document.addEventListener("eredita:audio-change", () => { if (!voicesAllowed()) stopVoice("muted"); });

  E.Narrator = Object.freeze({
    say, clear, stop, afterVoice, presentLegend, legendText, legendVoice, excerpt, estimate,
    on(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    get line() { return line; },
    get speaking() { return Boolean(voice && !voice.paused); },
    // Le personnage parle tant que la voix joue, ou le temps de dire la phrase si la voix est coupée.
    get talking() { return Boolean(line) && (voice ? !voice.paused : performance.now() - line.startedAt < estimate(line.text)); },
    get progress() { return progress(); },
    get voicesAllowed() { return voicesAllowed(); },
    get diagnostics() { return { line: line && { id: line.id, kind: line.kind, sequence: line.sequence, voiced: line.voiced }, speaking: Boolean(voice && !voice.paused), src: voice?.src || null }; }
  });
}());
