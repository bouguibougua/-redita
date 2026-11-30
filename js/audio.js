(function () {
  "use strict";
  const E = window.Eredita = window.Eredita || {};
  const tracks = {
    menu: document.querySelector("#menu-music"),
    game: document.querySelector("#game-music")
  };
  let current = null;
  let desiredTrack = "menu";
  let muted = false;
  let interfaceAudio = null;
  const cfg = E.Config.audio;
  // Réglages séparés, mémorisés dans le navigateur : couper seulement la musique ou seulement les effets sonores.
  // La sourdine générale (« Son ») reste prioritaire sur les deux.
  const PREFERENCES_KEY = "eredita-audio-v1";
  let musicMuted = false, effectsMuted = false;
  try {
    const saved = JSON.parse(localStorage.getItem(PREFERENCES_KEY) || "null");
    musicMuted = saved?.musicMuted === true; effectsMuted = saved?.effectsMuted === true;
  } catch (_) { /* Stockage indisponible : réglages par défaut. */ }
  const savePreferences = () => { try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ musicMuted, effectsMuted })); } catch (_) {} };
  const musicAudible = () => !muted && !musicMuted;
  const effectsAudible = () => !muted && !effectsMuted;
  const announce = () => document.dispatchEvent(new CustomEvent("eredita:audio-change"));
  // Effets d’interface préchargés ; voix d’invocation des légendes chargées à leur première utilisation (partie).
  const effects = Object.fromEntries(Object.entries({ ...cfg.effects, ...cfg.legendInvocations }).map(([name, source]) => {
    const audio = new Audio(source); audio.preload = Object.hasOwn(cfg.legendInvocations, name) ? "none" : "auto";
    return [name, audio];
  }));
  const voices = [];
  const invocationVoices = new WeakSet();
  const heardInvocations = new Set();
  let invocationEpoch = null;
  function releaseVoice(audio) {
    const index = voices.indexOf(audio);
    if (index >= 0) voices.splice(index, 1);
  }
  function stopEffects() {
    voices.splice(0).forEach(audio => { audio.pause(); audio.currentTime = 0; });
  }
  function playEffect(name) {
    if (!effectsAudible() || !effects[name]) return;
    while (voices.length >= cfg.maxEffectVoices) {
      const oldest = voices.shift(); oldest.pause(); oldest.currentTime = 0;
    }
    const audio = effects[name].cloneNode(true);
    audio.volume = name==='shopSale'?cfg.effectVolume*cfg.shopSaleVolumeMultiplier:cfg.effectVolume;
    audio.addEventListener("ended", () => releaseVoice(audio), { once:true });
    audio.addEventListener("error", () => releaseVoice(audio), { once:true });
    voices.push(audio);
    audio.play().catch(() => releaseVoice(audio));
    return audio;
  }
  function syncLegendInvocations(state) {
    const epoch = state.phase === "running" ? state.reinforcementEpoch || null : null;
    const newMatch = epoch !== invocationEpoch;
    if (newMatch) {
      for (const voice of voices.filter((audio) => invocationVoices.has(audio))) {
        voice.pause();
        voice.currentTime = 0;
        releaseVoice(voice);
      }
      heardInvocations.clear();
      invocationEpoch = epoch;
    }
    if (!epoch) return;
    for (const { accepted, activationId, legendId } of Object.values(state.mythology?.executions || {})) {
      if (!accepted || !Object.hasOwn(cfg.legendInvocations, legendId) || heardInvocations.has(activationId)) continue;
      heardInvocations.add(activationId);
      // Un premier snapshot peut déjà contenir les invocations passées.
      if (newMatch || state.paused) continue;
      const voice = playEffect(legendId);
      if (voice) invocationVoices.add(voice);
    }
  }
  // Capture avant la navigation : les boutons peuvent masquer leur écran au clic.
  document.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || button.disabled || button.closest("[hidden], [inert]")) return;
    if (button.hasAttribute("data-ui-back")) { playEffect("swordReverse"); return; }
    if (!button.hasAttribute("data-audio-toggle") && button.closest("#main-menu, .play-panel, #connection-screen")) playEffect("sword");
  }, true);
  function confirmInterface() {
    if (!effectsAudible()) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    try {
      interfaceAudio = interfaceAudio || new AudioContext();
      if (interfaceAudio.state !== "running") { interfaceAudio.resume().catch(() => {}); return; }
      const cfg = E.Config.xr;
      const tone = interfaceAudio.createOscillator(), gain = interfaceAudio.createGain();
      const now = interfaceAudio.currentTime;
      tone.frequency.value = cfg.interfaceSoundHz;
      gain.gain.setValueAtTime(cfg.interfaceSoundGain, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + cfg.interfaceSoundDuration);
      tone.connect(gain); gain.connect(interfaceAudio.destination);
      tone.onended = () => { tone.disconnect(); gain.disconnect(); };
      tone.start(now); tone.stop(now + cfg.interfaceSoundDuration);
    } catch (_) { /* L'interface reste utilisable sans sortie audio. */ }
  }
  function play(kind) {
    desiredTrack = kind;
    const audio = tracks[kind];
    if (!audio) return;
    if (current === audio) {
      if (audio.paused) audio.play().catch(() => {});
      return;
    }
    if (current) { current.pause(); current.currentTime = 0; }
    audio.loop = true;
    audio.volume = musicAudible() ? cfg.musicVolume : 0;
    current = audio;
    audio.play().catch(() => {});
    audio.addEventListener("error", () => { if (current === audio) current = null; }, { once: true });
  }
  const applyMusic = () => { if (current) current.volume = musicAudible() ? cfg.musicVolume : 0; };
  const silenceEffects = () => { stopEffects(); interfaceAudio?.suspend().catch(() => {}); };
  // Boutons de réglage (menu principal, menu Échap) : data-audio-toggle="all" | "music" | "effects".
  // Leurs libellés suivent l’état réel ; « all » garde ses propres gestionnaires de clic.
  const toggleLabels = {
    all: () => [`Son : ${muted ? "coupé" : "actif"}`, muted],
    music: () => [`Musique : ${musicMuted ? "coupée" : "active"}`, musicMuted],
    effects: () => [`Effets sonores : ${effectsMuted ? "coupés" : "actifs"}`, effectsMuted]
  };
  function syncToggles() {
    document.querySelectorAll("[data-audio-toggle]").forEach(button => {
      const label = toggleLabels[button.dataset.audioToggle]; if (!label) return;
      const [text, pressed] = label();
      if (button.textContent !== text) button.textContent = text;
      button.setAttribute("aria-pressed", String(pressed));
    });
  }
  document.addEventListener("eredita:audio-change", syncToggles);
  document.addEventListener("click", event => {
    const button = event.target.closest('[data-audio-toggle="music"], [data-audio-toggle="effects"]');
    if (!button || button.disabled) return;
    if (button.dataset.audioToggle === "music") E.Audio.setMusicMuted(!musicMuted);
    else E.Audio.setEffectsMuted(!effectsMuted);
    playEffect("sword");
  });
  E.Audio = { play, playEffect, confirmInterface, syncLegendInvocations, syncToggles,
    get currentTrack() { return desiredTrack; },
    get muted() { return muted; },
    get musicMuted() { return musicMuted; },
    get effectsMuted() { return effectsMuted; },
    // Vrai si un effet sonore peut être joué (ni sourdine générale, ni effets coupés) ; utilisé par les sons synthétisés.
    get effectsEnabled() { return effectsAudible(); },
    setMuted(value) { muted = Boolean(value); applyMusic(); if (muted) silenceEffects(); announce(); },
    setMusicMuted(value) { musicMuted = Boolean(value); savePreferences(); applyMusic(); announce(); },
    setEffectsMuted(value) { effectsMuted = Boolean(value); savePreferences(); if (effectsMuted) silenceEffects(); announce(); },
    stop() { current?.pause(); current = null; stopEffects(); }, playMenuOnInteraction() {
    const events = ["pointerdown", "touchstart", "keydown", "click"];
    const start = () => {
      const audio = tracks[desiredTrack];
      if (!audio) return;
      audio.play().then(() => events.forEach((eventName) => document.removeEventListener(eventName, start, true))).catch(() => {});
    };
    events.forEach((eventName) => document.addEventListener(eventName, start, { capture: true }));
  } };
  play("menu");
  syncToggles();
}());
