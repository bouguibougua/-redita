// Mesure de fluidité (29 novembre 2026) : à activer avec « ?perf=1 » dans l’adresse, notamment sur le Quest.
// Chaque rendu 3D (menu, plateau, casque) est chronométré par fenêtres d’environ 10 s : images par seconde,
// durée médiane et 95e centile d’une image, part d’images trop lentes pour la cadence visée, appels de dessin,
// triangles, textures et mémoire JavaScript. Les mesures sont gardées dans le navigateur (50 dernières) et
// affichées dans equilibrage.html (« Fluidité mesurée »). Hors casque, un petit compteur reste à l’écran.
(function () {
  "use strict";
  const E = window.Eredita = window.Eredita || {};
  const KEY = "eredita-perf-v1", LIMIT = 50, WINDOW_FRAMES = 600;
  const enabled = (() => { try { return new URLSearchParams(location.search).has("perf"); } catch { return false; } })();
  // Une fenêtre de mesure par moteur de rendu : la boucle du plateau tourne aussi (sans dessiner) pendant le menu.
  const probes = new Set();
  let overlay = null, overlayAt = 0, shown = null;

  const percentile = (sorted, p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : null;
  const round = (value, digits = 1) => value === null || !Number.isFinite(value) ? null : Math.round(value * 10 ** digits) / 10 ** digits;
  function device() {
    const agent = navigator.userAgent || "";
    const quest = /OculusBrowser|Quest/i.test(agent);
    return { quest, name: quest ? (agent.match(/Quest\s?\d*/i)?.[0] || "Meta Quest") : /Mobile/i.test(agent) ? "Téléphone" : "Ordinateur",
      pixelRatio: round(window.devicePixelRatio || 1, 2), screen: `${screen.width}×${screen.height}`, agent: agent.slice(0, 160) };
  }
  function read() { try { const list = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(list) ? list : []; } catch { return []; } }
  function save(entry) { try { localStorage.setItem(KEY, JSON.stringify([entry, ...read()].slice(0, LIMIT))); } catch {} }

  // Résumé d’une fenêtre de mesure (au moins 10 images, et 30 images ou 3 s : un appareil lent est noté aussi).
  function summarize(recorder) {
    const intervals = recorder.intervals.slice().sort((a, b) => a - b);
    const total = recorder.intervals.reduce((sum, value) => sum + value, 0);
    if (intervals.length < 10 || (intervals.length < 30 && total < 3000)) return null;
    const target = recorder.target, budget = 1000 / target;
    const memory = performance.memory?.usedJSHeapSize;
    return {
      at: Date.now(), screen: recorder.label + (recorder.xr ? " · casque" : ""), xr: recorder.xr, seconds: round(total / 1000),
      fps: round(recorder.intervals.length / (total / 1000)), target,
      median: round(percentile(intervals, .5)), p95: round(percentile(intervals, .95)), p99: round(percentile(intervals, .99)),
      slow: round(100 * recorder.intervals.filter(value => value > budget * 1.5).length / recorder.intervals.length),
      calls: recorder.maxCalls, triangles: recorder.maxTriangles, textures: recorder.textures, geometries: recorder.geometries,
      memoryMb: Number.isFinite(memory) ? round(memory / 1048576) : null, device: device()
    };
  }
  function close(probe) {
    const entry = probe.current && summarize(probe.current); probe.current = null;
    if (entry) save(entry);
  }
  function flush() { probes.forEach(close); }
  // Appelé au début de chaque image de la boucle d’animation. Seules les images réellement dessinées comptent
  // (le menu se limite volontairement à 30 i/s sur écran) ; renderer.info cumule toutes les passes de l’image
  // précédente (post-traitement du plateau, deux yeux dans le casque), puis repart de zéro.
  function tick(renderer, time) {
    const probe = renderer.__ereditaPerf, xr = Boolean(renderer.xr?.isPresenting), key = `${probe.label}:${xr}`;
    const drawn = probe.rendered, drawnAt = probe.frameAt, info = renderer.info;
    probe.rendered = false; probe.frameAt = time;
    let current = probe.current;
    if (!current || current.key !== key) {
      close(probe);
      current = probe.current = { key, label: probe.label, xr, last: null, intervals: [], maxCalls: 0, maxTriangles: 0, textures: 0, geometries: 0,
        target: xr ? renderer.xr.getSession?.()?.frameRate || 72 : probe.target?.() || 60 };
      info?.reset();
      return;
    }
    if (drawn && drawnAt !== null) {
      if (current.last !== null) { const delta = drawnAt - current.last; if (delta > 0 && delta < 1000) current.intervals.push(delta); }
      current.last = drawnAt;
      if (info) {
        current.maxCalls = Math.max(current.maxCalls, info.render?.calls || 0);
        current.maxTriangles = Math.max(current.maxTriangles, info.render?.triangles || 0);
        current.textures = info.memory?.textures || 0; current.geometries = info.memory?.geometries || 0;
      }
    }
    info?.reset();
    if (drawn) shown = current;
    if (current.intervals.length >= WINDOW_FRAMES) close(probe);
    if (!xr && drawn && time - overlayAt > 500) { overlayAt = time; paint(current); }
  }
  function paint(current) {
    if (current !== shown || current.intervals.length < 5) return;
    overlay ||= Object.assign(document.body.appendChild(document.createElement("output")), { className: "perf-probe" });
    const recent = current.intervals.slice(-120), sorted = recent.slice().sort((a, b) => a - b);
    const fps = recent.length / (recent.reduce((sum, value) => sum + value, 0) / 1000);
    overlay.textContent = `${current.label} · ${Math.round(fps)}/${current.target} ips · ${round(percentile(sorted, .5))} ms (p95 ${round(percentile(sorted, .95))}) · ${current.maxCalls} appels · ${Math.round(current.maxTriangles / 1000)} k triangles`;
  }
  // Branche un moteur de rendu three.js : sa boucle d’animation est chronométrée, sans rien changer à l’image.
  // target : cadence visée sur écran (fonction, lue à chaque nouvelle fenêtre) ; 60 par défaut, celle du casque en immersion.
  function attach(renderer, label, { target } = {}) {
    if (!enabled || !renderer?.setAnimationLoop || renderer.__ereditaPerf) return false;
    const probe = renderer.__ereditaPerf = { label, target, rendered: false, frameAt: null, current: null };
    probes.add(probe);
    if (renderer.info) renderer.info.autoReset = false;
    const render = renderer.render.bind(renderer);
    renderer.render = (...args) => { probe.rendered = true; return render(...args); };
    const original = renderer.setAnimationLoop.bind(renderer);
    // Boucle arrêtée (menu masqué, plateau quitté) : la fenêtre en cours est notée tout de suite.
    renderer.setAnimationLoop = callback => { if (!callback) close(probe); return original(callback ? (time, frame) => { tick(renderer, time); callback(time, frame); } : null); };
    return true;
  }
  if (enabled) {
    addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
  }
  E.PerfProbe = Object.freeze({ KEY, enabled, attach, flush, read, clear: () => { try { localStorage.removeItem(KEY); } catch {} }, summarize });
}());
