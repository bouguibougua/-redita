// Étoile du destin — écran d’ouverture.
// Rendu canvas : cristal rendu dans Blender (rotation teintée selon la rareté), rayons, colonne de lumière,
// orbites avec traînées, ondes, éclats, fissures, ciel vivant ; interface (rareté, tentatives, poussières,
// récapitulatif, révélation de légende) et outils de développement (scénarios, simulateur).
// La logique vit dans star-opening-core.js, la sauvegarde dans star-opening-profile.js.
(function () {
  "use strict";
  const E = window.Eredita = window.Eredita || {};
  const Core = () => E.StarOpeningCore;

  // ---- Utilitaires ----
  const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
  const hex = color => { const value = parseInt(color.slice(1), 16); return [value >> 16 & 255, value >> 8 & 255, value & 255]; };
  const rgba = (rgb, alpha) => `rgba(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0},${Math.max(0, Math.min(1, alpha))})`;
  const mixRgb = (a, b, t) => a.map((value, index) => value + (b[index] - value) * t);
  const lighten = (rgb, t) => mixRgb(rgb, [255, 255, 255], t);
  const darken = (rgb, t) => mixRgb(rgb, [0, 0, 0], t);
  const clamp01 = t => Math.max(0, Math.min(1, t));
  const WHITE = [255, 255, 255];
  const ease = {
    linear: t => t,
    outCubic: t => 1 - (1 - t) ** 3,
    outQuart: t => 1 - (1 - t) ** 4,
    inCubic: t => t * t * t,
    inOutCubic: t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2,
    outBack: t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; }
  };
  const retrigger = (node, className) => { node.classList.remove(className); void node.offsetWidth; node.classList.add(className); };
  const starSvg = '<svg viewBox="-10 -10 20 20" aria-hidden="true"><path d="M0-10C.7-2.6 2.6-.7 10 0 2.6.7.7 2.6 0 10-.7 2.6-2.6.7-10 0-2.6-.7-.7-2.6 0-10Z"/></svg>';

  // ---- Son cristallin synthétisé (aucun fichier dédié) ; respecte la sourdine ----
  let audioContext = null, noiseBuffer = null;
  function chime(kind, level = 0) {
    if (!E.Config.starOpening.sound || (E.Audio && !E.Audio.effectsEnabled)) return;
    try { audioContext ||= new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const ctx = audioContext; if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const now = ctx.currentTime, master = ctx.createGain();
    master.gain.value = (E.Config.audio?.effectVolume ?? .5) * .32; master.connect(ctx.destination);
    const tone = (frequency, start, duration, type = "sine", gain = .4, endFrequency = null) => {
      const oscillator = ctx.createOscillator(), envelope = ctx.createGain();
      oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, now + start);
      if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, now + start + duration);
      envelope.gain.setValueAtTime(.0001, now + start);
      envelope.gain.exponentialRampToValueAtTime(gain, now + start + .012);
      envelope.gain.exponentialRampToValueAtTime(.0001, now + start + duration);
      oscillator.connect(envelope).connect(master); oscillator.start(now + start); oscillator.stop(now + start + duration + .05);
    };
    const noise = (start, duration, gain, frequency, type = "bandpass", q = .8) => {
      if (!noiseBuffer || noiseBuffer.sampleRate !== ctx.sampleRate) {
        noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .8), ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0); for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      }
      const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), envelope = ctx.createGain();
      source.buffer = noiseBuffer; filter.type = type; filter.frequency.value = frequency; filter.Q.value = q;
      envelope.gain.setValueAtTime(.0001, now + start); envelope.gain.exponentialRampToValueAtTime(gain, now + start + .01);
      envelope.gain.exponentialRampToValueAtTime(.0001, now + start + duration);
      source.connect(filter).connect(envelope).connect(master); source.start(now + start); source.stop(now + start + duration + .05);
    };
    if (kind === "tap") { tone(1760, 0, .22, "sine", .3); tone(2637, .01, .16, "sine", .13); noise(0, .05, .06, 7000, "highpass"); }
    else if (kind === "fail") { noise(0, .16, .32, 2600, "bandpass", .7); tone(392, 0, .34, "triangle", .22, 300); tone(196, .03, .3, "sine", .2, 150); }
    else if (kind === "charge") { tone(220, 0, .42, "sine", .16, 880); tone(330, 0, .42, "triangle", .07, 1320); noise(0, .42, .08, 1800, "bandpass", 2); }
    else if (kind === "form") { tone(1047, 0, .8, "sine", .24); tone(1568, .08, .8, "sine", .17); tone(2093, .16, .7, "sine", .1); tone(65, 0, .5, "sine", .3, 45); }
    else if (kind === "upgrade") {
      const base = [523, 587, 659, 784, 880][Math.max(0, level - 1)] || 523;
      [1, 1.26, 1.5, 2].forEach((ratio, index) => tone(base * ratio, index * .07, .8, "sine", .3));
      tone(82, 0, .6, "sine", .42, 48); noise(0, .5, .16, 900, "lowpass");
    }
    else if (kind === "rise") { tone(55, 0, 1.2, "triangle", .3, 220); noise(0, 1.15, .1, 600, "bandpass", 1.5); }
    else if (kind === "heartbeat") { tone(62, 0, .2, "sine", .55, 42); tone(58, .2, .24, "sine", .4, 40); }
    else if (kind === "shatter") { noise(0, .55, .45, 5200, "highpass"); noise(0, .7, .35, 380, "lowpass"); [2637, 2093, 1760, 1319].forEach((frequency, index) => tone(frequency, .03 + index * .05, .5, "sine", .09)); }
    else if (kind === "mythic") { [220, 277, 330, 440, 554, 659, 880].forEach((frequency, index) => tone(frequency, index * .035, 2, index < 2 ? "triangle" : "sine", index < 2 ? .18 : .24)); tone(55, 0, 1.6, "sine", .5); }
    else if (kind === "explode") { tone(70, 0, .9, "sine", .5, 32); noise(0, .8, .42, 520, "lowpass"); noise(0, .45, .28, 4200, "highpass"); [1568, 1319, 1047].forEach((frequency, index) => tone(frequency, .05 + index * .06, .6, "sine", .08)); }
    else if (kind === "reveal") [784, 988, 1175, 1568].forEach((frequency, index) => tone(frequency, index * .09, 1, "sine", .2));
  }

  // ---- Cristal rendu dans Blender : demi-rotation en niveaux de gris, teintée à la volée ----
  const crystal = { image: null, ready: false, failed: false };
  function loadCrystal() {
    const spec = E.Config.starOpening.crystal;
    if (!spec?.src || crystal.image) return;
    const image = new Image(); image.decoding = "async";
    image.onload = () => { crystal.ready = image.naturalWidth >= spec.columns * spec.size; };
    image.onerror = () => { crystal.failed = true; };
    image.src = spec.src; crystal.image = image;
  }
  // Deux toiles de travail : A = image du cristal (fondu entre deux angles), B = A teintée puis découpée par A.
  const scratch = { size: 0 };
  function scratchCanvases(size) {
    if (scratch.size < size) {
      const next = Math.min(2048, Math.ceil(size / 64) * 64);
      for (const key of ["a", "b"]) { scratch[key] = document.createElement("canvas"); scratch[key].width = scratch[key].height = next; scratch[key + "ctx"] = scratch[key].getContext("2d"); }
      scratch.size = next;
    }
    return scratch;
  }
  function drawCrystalBody(ctx, r, rgb, yaw, dpr, white = 0) {
    const spec = E.Config.starOpening.crystal;
    const span = r * 2 * spec.margin, px = Math.max(8, Math.min(2048, Math.ceil(span * dpr)));
    const s = scratchCanvases(px), a = s.actx, b = s.bctx;
    const turn = ((yaw / Math.PI) % 1 + 1) % 1 * spec.frames;
    const first = Math.floor(turn) % spec.frames, second = (first + 1) % spec.frames, blend = turn - Math.floor(turn);
    const cell = index => [(index % spec.columns) * spec.size, Math.floor(index / spec.columns) * spec.size];
    a.globalCompositeOperation = "source-over"; a.globalAlpha = 1; a.clearRect(0, 0, px, px);
    let [sx, sy] = cell(first); a.drawImage(crystal.image, sx, sy, spec.size, spec.size, 0, 0, px, px);
    if (blend > .02) { [sx, sy] = cell(second); a.globalAlpha = blend; a.drawImage(crystal.image, sx, sy, spec.size, spec.size, 0, 0, px, px); a.globalAlpha = 1; }
    b.globalCompositeOperation = "source-over"; b.clearRect(0, 0, px, px); b.drawImage(s.a, 0, 0, px, px, 0, 0, px, px);
    // « color » : teinte et saturation de la rareté, luminosité du rendu (reflets blancs, facettes sombres).
    b.globalCompositeOperation = "color"; b.fillStyle = rgba(rgb, 1); b.fillRect(0, 0, px, px);
    b.globalCompositeOperation = "destination-in"; b.drawImage(s.a, 0, 0, px, px, 0, 0, px, px);
    // Impact : le cristal est chauffé à blanc puis reprend sa couleur.
    if (white > .01) { b.globalCompositeOperation = "source-atop"; b.fillStyle = `rgba(255,255,255,${Math.min(1, white) * .85})`; b.fillRect(0, 0, px, px); }
    b.globalCompositeOperation = "source-over";
    ctx.drawImage(s.b, 0, 0, px, px, -span / 2, -span / 2, span, span);
  }

  // Cristal dessiné (secours si l’image n’est pas chargée).
  const tipK = .3;
  function starPath(ctx, r) {
    const tips = [[0, -r], [r, 0], [0, r], [-r, 0]]; // quatre branches identiques
    ctx.beginPath(); ctx.moveTo(tips[0][0], tips[0][1]);
    for (let i = 0; i < 4; i += 1) {
      const a = tips[i], b = tips[(i + 1) % 4];
      ctx.bezierCurveTo(a[0] * tipK, a[1] * tipK, b[0] * tipK, b[1] * tipK, b[0], b[1]);
    }
    ctx.closePath();
    return tips;
  }
  function drawVectorBody(ctx, r, rgb, time) {
    const tips = starPath(ctx, r);
    const body = ctx.createRadialGradient(-r * .12, -r * .16, r * .02, 0, 0, r);
    body.addColorStop(0, rgba(lighten(rgb, .6), 1)); body.addColorStop(.42, rgba(rgb, 1)); body.addColorStop(1, rgba(darken(rgb, .5), 1));
    ctx.fillStyle = body; ctx.fill();
    ctx.save(); starPath(ctx, r); ctx.clip();
    const light = -Math.PI * .72;
    for (let i = 0; i < 4; i += 1) {
      const tip = tips[i];
      for (const side of [-1, 1]) {
        const neighbour = tips[(i + side + 4) % 4];
        const edge = [(tip[0] + neighbour[0]) * .62, (tip[1] + neighbour[1]) * .62];
        const angle = Math.atan2((tip[1] + edge[1]) / 2, (tip[0] + edge[0]) / 2);
        const shade = Math.cos(angle - light) * .5 + side * .16;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(tip[0], tip[1]); ctx.lineTo(edge[0], edge[1]); ctx.closePath();
        ctx.fillStyle = shade > 0 ? rgba(WHITE, shade * .55) : rgba(darken(rgb, .7), -shade * .7); ctx.fill();
      }
    }
    const sweep = ((time * .35) % 2.4) - .7;
    const shine = ctx.createLinearGradient(-r, -r, r, r);
    shine.addColorStop(clamp01(sweep - .08), "rgba(255,255,255,0)"); shine.addColorStop(clamp01(sweep), "rgba(255,255,255,.34)"); shine.addColorStop(clamp01(sweep + .08), "rgba(255,255,255,0)");
    ctx.fillStyle = shine; ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
    ctx.lineWidth = Math.max(.8, r * .014); ctx.strokeStyle = rgba(WHITE, .5);
    ctx.beginPath(); for (const tip of tips) { ctx.moveTo(0, 0); ctx.lineTo(tip[0], tip[1]); } ctx.stroke();
    starPath(ctx, r); ctx.lineWidth = Math.max(1, r * .02); ctx.strokeStyle = rgba(lighten(rgb, .7), .95); ctx.stroke();
  }

  // Fissures : lignes brisées partant du cœur vers les branches (unités : rayon de l’étoile).
  function makeCracks(count) {
    const axes = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    return Array.from({ length: count }, (_, index) => {
      const axis = axes[(index + Math.floor(Math.random() * 4)) % 4];
      let angle = Math.atan2(axis[1], axis[0]) + (Math.random() - .5) * .5;
      const reach = (.45 + Math.random() * .3) * Math.hypot(axis[0], axis[1]);
      const points = [[(Math.random() - .5) * .08, (Math.random() - .5) * .08]];
      for (let step = 1; step <= 5; step += 1) {
        angle += (Math.random() - .5) * .55; const distance = reach * step / 5;
        points.push([Math.cos(angle) * distance, Math.sin(angle) * distance]);
      }
      return points;
    });
  }
  function drawCracks(ctx, r, crack) {
    const amount = clamp01(crack.amount); if (amount <= 0) return;
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineJoin = ctx.lineCap = "round";
    for (const pass of [[r * .1, .22], [r * .04, .45], [Math.max(1.2, r * .016), 1]]) {
      ctx.lineWidth = pass[0]; ctx.strokeStyle = rgba(pass[1] > .5 ? lighten(crack.rgb, .55) : crack.rgb, pass[1] * amount);
      for (const points of crack.lines) {
        const shown = crack.grow * (points.length - 1);
        ctx.beginPath(); ctx.moveTo(points[0][0] * r, points[0][1] * r);
        for (let i = 1; i < points.length && i - 1 < shown; i += 1) {
          const t = Math.min(1, shown - (i - 1)), [x0, y0] = points[i - 1], [x1, y1] = points[i];
          ctx.lineTo((x0 + (x1 - x0) * t) * r, (y0 + (y1 - y0) * t) * r);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Halo coloré, traînée anamorphique et rayon vertical (additifs), autour de l’origine courante.
  function drawGlow(ctx, r, rgb, glow, flare) {
    ctx.globalCompositeOperation = "lighter";
    const halo = ctx.createRadialGradient(0, 0, r * .1, 0, 0, r * 2.5);
    halo.addColorStop(0, rgba(rgb, .36 * glow)); halo.addColorStop(.32, rgba(rgb, .13 * glow)); halo.addColorStop(1, rgba(rgb, 0));
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, 0, r * 2.5, 0, Math.PI * 2); ctx.fill();
    if (flare > 0) for (const [sx, sy, length, strength] of [[1, .018, 3.6, .42], [.026, 1, 2.1, .3], [1, .006, 5.2, .22]]) {
      ctx.save(); ctx.scale(sx, sy);
      const ray = ctx.createRadialGradient(0, 0, 0, 0, 0, r * length);
      ray.addColorStop(0, rgba(lighten(rgb, .65), strength * glow * flare)); ray.addColorStop(1, rgba(rgb, 0));
      ctx.fillStyle = ray; ctx.beginPath(); ctx.arc(0, 0, r * length, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    ctx.globalCompositeOperation = "source-over";
  }
  function drawStar(ctx, x, y, r, rgb, { glow = 1, rotation = 0, alpha = 1, time = 0, flare = 1, yaw = 0, white = 0, crack = null, dpr = 1 } = {}) {
    if (r < .5 || alpha <= 0) return;
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = alpha;
    drawGlow(ctx, r, rgb, glow, flare);
    ctx.rotate(rotation);
    if (crystal.ready) drawCrystalBody(ctx, r, rgb, yaw, dpr, white);
    else {
      drawVectorBody(ctx, r, rgb, time);
      if (white > .01) { ctx.globalCompositeOperation = "lighter"; starPath(ctx, r); ctx.fillStyle = rgba(WHITE, white * .7); ctx.fill(); }
    }
    if (crack) drawCracks(ctx, r, crack);
    // Cœur lumineux.
    ctx.globalCompositeOperation = "lighter";
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, r * .34);
    core.addColorStop(0, rgba(WHITE, (crystal.ready ? .3 : .6) * Math.min(1.6, glow))); core.addColorStop(1, rgba(rgb, 0));
    ctx.fillStyle = core; ctx.beginPath(); ctx.arc(0, 0, r * .34, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawNova(ctx, x, y, r, rgb, strength, time) {
    if (strength <= .01) return;
    const pulse = strength * (1 + .07 * Math.sin(time * 2.2));
    ctx.save(); ctx.translate(x, y);
    drawGlow(ctx, r * (.7 + .3 * pulse), rgb, 1.3 * pulse, 1.2);
    ctx.globalCompositeOperation = "lighter";
    ctx.rotate(Math.sin(time * .5) * .08);
    starPath(ctx, r * .3 * pulse); ctx.fillStyle = rgba(lighten(rgb, .7), Math.min(1, .8 * pulse)); ctx.fill();
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, r * .5);
    core.addColorStop(0, rgba(WHITE, Math.min(1, .7 * pulse))); core.addColorStop(1, rgba(rgb, 0));
    ctx.fillStyle = core; ctx.beginPath(); ctx.arc(0, 0, r * .5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Sprites lumineux des particules, mis en cache par couleur (quantifiée : les couleurs en fondu ne remplissent pas le cache).
  const sprites = new Map();
  function sprite(rgb) {
    const color = rgb.map(value => Math.min(255, Math.round(value / 12) * 12));
    const key = color.join(",");
    if (sprites.has(key)) return sprites.get(key);
    if (sprites.size > 240) sprites.clear();
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d"), gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, "rgba(255,255,255,1)"); gradient.addColorStop(.25, rgba(lighten(color, .3), .9)); gradient.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 64, 64);
    sprites.set(key, canvas); return canvas;
  }

  // ---- Scénarios du mode développement (tirages forcés, bac à sable) ----
  // Issues forcées (échec, amélioration, rouge), converties en tirages selon les probabilités réglées :
  // les scénarios restent justes même si les probabilités changent (rouge à 100 % par exemple).
  const F = "fail", U = "upgrade", M = "mythic";
  function forcedRoll(outcome, cfg) {
    if (outcome === M) return cfg.mythicChance / 2;
    if (outcome === U) return cfg.mythicChance + cfg.upgradeChance / 2;
    return cfg.mythicChance + cfg.upgradeChance + Math.max(.001, (1 - cfg.mythicChance - cfg.upgradeChance) / 2);
  }
  const scenarios = [
    ["random", "Ouverture entièrement aléatoire", null],
    ["three-fails", "Trois échecs consécutifs", [F, F, F]],
    ["to-uncommon", "Amélioration vers le vert", [U, F, F, F]],
    ["to-rare", "Amélioration vers le bleu", [U, U, F, F, F]],
    ["to-epic", "Amélioration vers le violet", [U, U, U, F, F, F]],
    ["to-legendary", "Amélioration vers le doré", [U, U, U, U, F, F, F]],
    ["mythic-0", "Rouge depuis le blanc", [M]],
    ["mythic-1", "Rouge depuis le vert", [U, M]],
    ["mythic-2", "Rouge depuis le bleu", [U, U, M]],
    ["mythic-3", "Rouge depuis le violet", [U, U, U, M]],
    ["mythic-4", "Rouge depuis le doré", [U, U, U, U, M]],
    ["legend-new", "Nouvelle légende", [M], 0],
    ["legend-copy", "Doublon", [M], 2],
    ["legend-level", "Passage au niveau supérieur", [U, M], 4],
    ["legend-max", "Doublon au niveau maximal", [M], 10]
  ];
  function developmentHost() {
    const dev = E.Config.starOpening.development;
    return Array.isArray(dev?.allowedHosts) && dev.allowedHosts.includes(location.hostname);
  }
  function developmentEnabled() {
    const dev = E.Config.starOpening.development;
    return Boolean(dev?.urlFlag) && developmentHost() && new URLSearchParams(location.search).get("dev") === dev.urlFlag;
  }
  // Triche pour les essais de son (bac à sable, hôtes de développement seulement) : la touche choisit la rareté finale,
  // ou A le parcours complet (trois touches par rareté, de la commune au rouge).
  const CHEAT_KEYS = { c: "common", p: "uncommon", r: "rare", e: "epic", l: "legendary", m: "mythic", a: "journey" };
  const CHEAT_PHASES = ["ready", "empty", "waiting", "reveal", "done"];

  let current = null;

  function mount(host) {
    const cfg = Core().normalizeConfig(E.Config.starOpening);
    const rarityById = Object.fromEntries(cfg.rarities.map(rarity => [rarity.id, rarity]));
    const mentions = { new: "Nouvelle légende", level: "Niveau supérieur", copy: "Exemplaire supplémentaire", converted: "Doublon converti en poussières" };
    const entryLabel = entry => entry.rarity === "surplus" ? entry.label : `Étoile ${entry.label.toLowerCase()}`;
    const colorOf = index => hex(cfg.rarities[index].color);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const pace = () => reduced.matches ? .35 : 1;
    const restRays = index => index === cfg.mythic.index ? .62 : .16 + index * .07;
    let profile = E.StarProfile, sandboxLabel = "";
    loadCrystal();

    // ---- Structure ----
    const root = el("section", "destiny"); root.setAttribute("aria-label", "Étoile du destin");
    const canvas = el("canvas", "destiny-canvas"); canvas.setAttribute("aria-hidden", "true");
    const head = el("header", "destiny-head");
    const kicker = el("p", "destiny-kicker", "Étoile du destin");
    const rarityLabel = el("p", "destiny-rarity");
    head.append(kicker, rarityLabel);
    const countEl = el("p", "destiny-count");
    // Achat d’une étoile avec des poussières neutres (décision du 29 novembre 2026, Config.starOpening.starPrice).
    const shop = el("div", "destiny-shop");
    const buyButton = el("button", "destiny-buy"); buyButton.type = "button";
    const balance = el("p", "destiny-balance");
    shop.append(buyButton, balance);
    const historyButton = el("button", "destiny-history-button", "Historique des packs"); historyButton.type = "button";
    const historyDialog = el("dialog", "destiny-history-dialog");
    historyDialog.setAttribute("aria-labelledby", "destiny-history-title");
    const historyHead = el("div", "destiny-history-head");
    const historyTitle = el("h2", "", "Historique des packs"); historyTitle.id = "destiny-history-title";
    const historyClose = el("button", "destiny-history-close", "Fermer"); historyClose.type = "button";
    historyHead.append(historyTitle, historyClose);
    const historySummary = el("p", "destiny-history-summary");
    const historyList = el("ol", "destiny-history-list"); historyList.setAttribute("aria-label", "Packs ouverts, du plus récent au plus ancien");
    const historyEmpty = el("p", "destiny-history-empty", "Aucun pack ouvert pour le moment. Les récompenses de vos prochaines étoiles apparaîtront ici.");
    historyDialog.append(historyHead, historySummary, historyEmpty, historyList);
    historyButton.setAttribute("aria-haspopup", "dialog");
    const sandboxBadge = el("p", "destiny-sandbox"); sandboxBadge.hidden = true;
    const hit = el("button", "destiny-star-hit"); hit.type = "button";
    const prompt = el("p", "destiny-prompt");
    const attemptsEl = el("div", "destiny-attempts"); attemptsEl.setAttribute("role", "img");
    const attemptIcons = Array.from({ length: cfg.attemptsPerRarity }, () => { const icon = el("span", "destiny-attempt"); icon.innerHTML = starSvg; attemptsEl.append(icon); return icon; });
    const dustEl = el("p", "destiny-dust"); const dustValue = el("b", "", "0");
    dustEl.append(el("span", "competence-dust-logo"), dustValue, el("small", "", "poussières neutres"));
    const ledger = el("ol", "destiny-ledger"); ledger.setAttribute("aria-label", "Étoiles obtenues");
    const final = el("div", "destiny-final"); final.hidden = true; final.setAttribute("role", "dialog"); final.setAttribute("aria-label", "Récompenses de l’ouverture");
    const announcer = el("p", "visually-hidden"); announcer.setAttribute("aria-live", "polite");
    root.append(canvas, head, countEl, shop, historyButton, historyDialog, sandboxBadge, hit, prompt, attemptsEl, dustEl, ledger, final, announcer);
    const dev = developmentEnabled() ? buildDevelopmentPanel() : null;
    if (dev) root.append(dev.panel);
    host.replaceChildren(root);
    const ctx = canvas.getContext("2d");

    // ---- Scène ----
    const freshMain = () => ({ rarity: 0, rgb: colorOf(0), targetRgb: colorOf(0), scale: 0, glow: 1, squash: 1, shake: 0, vibrate: 0, dim: 0, grey: 0, white: 0, adrenaline: 0, beat: 0,
      alpha: 1, dormant: false, yawOffset: 0 });
    const scene = {
      t: 0, w: 1, h: 1, dpr: 1, focus: 0, freeze: 0, shake: 0,
      main: freshMain(),
      orbiters: [], orbitPhase: 0, orbitSpeed: .55, darken: 0, flash: 0, flashRgb: WHITE,
      ambient: colorOf(0), ambientTarget: colorOf(0), particles: [], rings: [], waves: [], meteors: [], meteorTimer: 4,
      rays: { alpha: .12, speed: .06, angle: 0, count: 8 }, pillar: 0, pillarRgb: WHITE, ember: 0, crack: null, exploded: false, nova: 0, novaRgb: WHITE,
      pointer: { x: 0, y: 0, tx: 0, ty: 0 }, hover: 0, hoverTarget: 0, sonar: 1.2, dustShown: 0, dustTarget: 0, heartbeat: 0,
      sky: Array.from({ length: 170 }, () => ({ x: Math.random(), y: Math.random() * .8, size: Math.random() * 1.3 + .3, phase: Math.random() * 6.3, speed: .6 + Math.random() * 1.6, depth: Math.random() })),
      motes: Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), speed: .006 + Math.random() * .02, size: .7 + Math.random() * 1.9, phase: Math.random() * 6.3, depth: Math.random() })),
      nebula: [{ x: .24, y: .3, r: .55, c: [74, 40, 132] }, { x: .8, y: .2, r: .42, c: [22, 64, 112] }, { x: .62, y: .78, r: .6, c: [96, 30, 84] }],
      ridge: Array.from({ length: 2 }, (_, layer) => Array.from({ length: 90 }, (_, i) => {
        const x = i / 89 * Math.PI * 2;
        return .09 + layer * -.025 + .045 * Math.sin(x * 1.3 + layer * 2.1) + .03 * Math.sin(x * 3.7 + 1 + layer) + .014 * Math.sin(x * 9.1 + layer * 4) + .006 * Math.sin(x * 23 + layer);
      }))
    };
    const tweens = [], tasks = [];
    function tween(target, key, to, ms, easing = ease.outCubic) {
      for (let i = tweens.length - 1; i >= 0; i -= 1) if (tweens[i].target === target && tweens[i].key === key) tweens.splice(i, 1);
      const duration = Math.max(.001, ms * pace() / 1000);
      tweens.push({ target, key, from: target[key], to, t: 0, duration, easing });
    }
    const after = (ms, callback) => tasks.push({ due: scene.t + ms * pace() / 1000, callback });
    const layout = () => {
      const base = Math.max(52, Math.min(150, Math.min(scene.w, scene.h) * .15));
      const r = base * (1 - .36 * scene.focus);
      return { cx: scene.w / 2, cy: scene.h * (.45 - .19 * scene.focus), r };
    };
    function orbitPosition(offset) {
      const { cx, cy, r } = layout(), angle = scene.orbitPhase + offset;
      return { x: cx + Math.cos(angle) * r * 1.95, y: cy + Math.sin(angle) * r * .6, depth: Math.sin(angle) };
    }

    // ---- Effets ----
    const amount = count => Math.round(count * (reduced.matches ? .3 : 1));
    function burst(rgb, count, power = 1) {
      const { cx, cy, r } = layout();
      for (let i = 0; i < amount(count); i += 1) {
        const angle = Math.random() * Math.PI * 2, speed = (60 + Math.random() * 280) * power;
        scene.particles.push({ kind: "spark", x: cx + Math.cos(angle) * r * .2, y: cy + Math.sin(angle) * r * .2, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          life: .6 + Math.random() * .9 * power, age: 0, size: 3 + Math.random() * 6 * Math.min(2, power), rgb });
      }
    }
    // Fils de lumière aspirés en spirale vers le cœur.
    function converge(rgb, count, seconds) {
      for (let i = 0; i < amount(count); i += 1) {
        const angle = Math.random() * Math.PI * 2, distance = Math.max(scene.w, scene.h) * (.35 + Math.random() * .4);
        scene.particles.push({ kind: "converge", angle, distance, delay: Math.random() * seconds * .7 * pace(), duration: (.5 + Math.random() * .5) * seconds * pace(),
          age: 0, size: 2 + Math.random() * 4.5, rgb, swirl: (Math.random() - .5) * 1.8 });
      }
    }
    // Éclats de cristal : triangles qui tournent et retombent.
    function shatter(rgb, count, power = 1) {
      const { cx, cy, r } = layout();
      for (let i = 0; i < amount(count); i += 1) {
        const angle = Math.random() * Math.PI * 2, speed = (110 + Math.random() * 360) * power, size = r * (.05 + Math.random() * .09);
        const points = Array.from({ length: 3 }, (_, k) => { const a = k / 3 * Math.PI * 2 + Math.random() * .9; const d = size * (.55 + Math.random() * .6); return [Math.cos(a) * d, Math.sin(a) * d]; });
        scene.particles.push({ kind: "shard", x: cx + Math.cos(angle) * r * .25, y: cy + Math.sin(angle) * r * .25, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 80 * power,
          rotation: Math.random() * 6.3, spin: (Math.random() - .5) * 12, life: 1 + Math.random() * .8, age: 0, points, rgb });
      }
    }
    // Pluie de paillettes (doré, mythique).
    function glitter(rgb, count) {
      for (let i = 0; i < amount(count); i += 1) {
        scene.particles.push({ kind: "glitter", x: Math.random() * scene.w, y: -Math.random() * scene.h * .4, vx: (Math.random() - .5) * 30, vy: 60 + Math.random() * 110,
          life: 1.8 + Math.random() * 1.6, age: 0, size: 2 + Math.random() * 4, phase: Math.random() * 6.3, rgb: Math.random() < .3 ? lighten(rgb, .6) : rgb });
      }
    }
    function ring(rgb, { width = 3, speed = 1, reach = 2.4, alpha = .8, chroma = false } = {}) {
      const { r } = layout();
      scene.rings.push({ radius: r * .3, max: r * reach, width, speed: r * 3.2 * speed, alpha, rgb, age: 0, chroma });
    }
    // Vague de couleur qui balaie tout l’écran.
    function wave(rgb, alpha = .45) {
      const { r } = layout(), diagonal = Math.hypot(scene.w, scene.h);
      scene.waves.push({ radius: r * .5, width: r * 2.4, speed: diagonal * 1.15, max: diagonal * .9, rgb, alpha });
    }
    const flash = (rgb, value) => { scene.flashRgb = rgb; scene.flash = Math.max(scene.flash, value); };
    const shake = value => { if (!reduced.matches) scene.shake = Math.max(scene.shake, value); };
    // Arrêt sur image : le temps de la scène ralentit presque à l’arrêt pendant l’impact.
    const hitstop = ms => { if (!reduced.matches) scene.freeze = Math.max(scene.freeze, ms / 1000); };

    // ---- Interface ----
    let phase = "boot", opening = null;
    // Au repos, l’étoile reste presque de face (symétrique) : léger balancement et léger suivi du pointeur.
    const restYaw = () => Math.sin(scene.t * .55) * .08 + scene.pointer.x * .18;
    function setPhase(next) {
      phase = next; root.dataset.phase = next; refreshHud();
      // Triche en attente : appliquée hors de la boucle d’animation (elle réinitialise la scène).
      if (pendingCheat && CHEAT_PHASES.includes(next)) {
        const id = pendingCheat; pendingCheat = null;
        setTimeout(() => { if (!disposed && !cheat(id)) pendingCheat = id; }, 0);
      }
    }
    function syncHudPosition() {
      const { cx, cy, r } = layout();
      root.style.setProperty("--star-x", cx + "px"); root.style.setProperty("--star-y", cy + "px"); root.style.setProperty("--star-r", r + "px");
    }
    function setRarity(index, { announce = true } = {}) {
      const rarity = cfg.rarities[index];
      rarityLabel.textContent = rarity.label; rarityLabel.dataset.text = rarity.label;
      rarityLabel.style.setProperty("--rarity", rarity.color);
      root.style.setProperty("--rarity", rarity.color);
      retrigger(rarityLabel, "is-new");
      if (announce) announcer.textContent = `Étoile ${rarity.label.toLowerCase()}`;
    }
    function setAttempts(count, { relight = false, breaking = false } = {}) {
      attemptIcons.forEach((icon, index) => {
        const wasSpent = icon.classList.contains("is-spent");
        icon.classList.toggle("is-spent", index >= count);
        if (relight) { icon.classList.remove("is-breaking"); retrigger(icon, "is-relit"); }
        else if (breaking && index === count && !wasSpent) retrigger(icon, "is-breaking");
      });
      attemptsEl.setAttribute("aria-label", `Tentatives restantes : ${count} sur ${cfg.attemptsPerRarity}`);
    }
    function addLedger(index) {
      const rarity = cfg.ladder[index];
      const item = el("li", "destiny-ledger-item"); item.style.setProperty("--c", rarity.color);
      item.innerHTML = `${starSvg}<span>+${rarity.dust}</span>`;
      item.title = `Étoile ${rarity.label.toLowerCase()} : +${rarity.dust} poussières neutres`;
      ledger.append(item);
    }
    function setDust(value) { if (value > scene.dustTarget) retrigger(dustEl, "is-bump"); scene.dustTarget = value; }
    let shownCount = null;
    function refreshHud() {
      const snapshot = profile.snapshot();
      const available = snapshot.count;
      countEl.innerHTML = `${starSvg}<b>${available}</b><span>étoile${available > 1 ? "s" : ""} à ouvrir</span>`;
      if (shownCount !== null && available !== shownCount) retrigger(countEl, "is-pop");
      shownCount = available;
      historyButton.disabled = !["ready", "empty", "waiting", "done"].includes(phase);
      const price = E.Config.starOpening.starPrice;
      shop.hidden = profile.sandbox || !(price > 0) || !["ready", "empty"].includes(phase);
      buyButton.innerHTML = `${starSvg}<span>Acheter une étoile</span><b><i class="competence-dust-logo" aria-hidden="true"></i>${price}</b>`;
      buyButton.disabled = snapshot.neutral < price;
      buyButton.setAttribute("aria-label", `Acheter une Étoile du destin pour ${price} poussières neutres`);
      balance.textContent = `Solde : ${snapshot.neutral.toLocaleString("fr-FR")} poussières neutres`;
      sandboxBadge.hidden = !profile.sandbox; sandboxBadge.textContent = `Bac à sable · ${sandboxLabel} · vos données ne changent pas`;
      const opened = ["appearing", "waiting", "clicking", "failing", "upgrading", "mythic", "reveal", "distributing"].includes(phase);
      dustEl.hidden = ledger.hidden = !opened;
      attemptsEl.hidden = !opened || phase === "reveal";
      head.hidden = !(opened || phase === "done");
      hit.hidden = !["ready", "waiting", "clicking", "failing", "upgrading", "appearing", "reveal"].includes(phase);
      hit.setAttribute("aria-disabled", String(!["ready", "waiting", "reveal"].includes(phase)));
      hit.setAttribute("aria-label", phase === "ready" ? `Ouvrir une Étoile du destin (${available} disponible${available > 1 ? "s" : ""})`
        : phase === "reveal" ? "Faire éclater l’étoile et découvrir la récompense"
          : `Toucher l’étoile · ${opening?.attempts ?? 0} tentative${(opening?.attempts ?? 0) > 1 ? "s" : ""} restante${(opening?.attempts ?? 0) > 1 ? "s" : ""}`);
      prompt.textContent = phase === "ready" ? "Touchez l’étoile pour l’ouvrir"
        : phase === "reveal" ? "Touchez l’étoile pour découvrir votre récompense"
        : phase === "waiting" ? "Touchez l’étoile"
          : phase === "empty" ? `Aucune étoile à ouvrir. Chaque victoire vous en offre ${E.Config.starOpening.victoryStars === 1 ? "une" : E.Config.starOpening.victoryStars}${E.Config.starOpening.starPrice > 0 ? ", et vous pouvez en acheter avec vos poussières" : ""}.` : "";
      prompt.hidden = !prompt.textContent;
    }

    // ---- Déroulé ----
    function resetScene() {
      scene.orbiters = []; scene.particles = []; scene.rings = []; scene.waves = []; tweens.length = 0; tasks.length = 0;
      scene.darken = 0; scene.flash = 0; scene.orbitSpeed = .55; scene.focus = 0; scene.freeze = 0; scene.shake = 0;
      scene.pillar = 0; scene.ember = 0; scene.crack = null; scene.exploded = false; scene.nova = 0; scene.heartbeat = 0; Object.assign(scene.rays, { alpha: .12, speed: .06, count: 8 });
      scene.main = freshMain();
      scene.ambientTarget = colorOf(0); ledger.replaceChildren(); final.hidden = true; final.replaceChildren();
      root.classList.remove("is-final", "is-mythic", "is-cinema");
      // Rien du tirage précédent ne doit rester visible pendant l’apparition suivante.
      scene.ambient = colorOf(0); scene.dustShown = scene.dustTarget = 0; dustValue.textContent = "0";
      rarityLabel.textContent = ""; rarityLabel.dataset.text = ""; rarityLabel.classList.remove("is-new");
      root.style.setProperty("--rarity", cfg.rarities[0].color);
      setAttempts(cfg.attemptsPerRarity);
      syncHudPosition(); // l’étoile redevient touchable à sa place dès maintenant, pas à l’image suivante
    }
    // Reconstruit une ouverture en cours (rechargement de page) : anciennes étoiles en orbite, tentatives, gains.
    function rebuild(state) {
      const top = state.mythic ? state.rarity + 1 : state.rarity;
      const mainIndex = state.mythic ? cfg.mythic.index : state.rarity;
      scene.main.rarity = mainIndex; scene.main.rgb = scene.main.targetRgb = colorOf(mainIndex);
      scene.ambient = scene.ambientTarget = colorOf(mainIndex);
      for (let index = 0; index < top; index += 1) scene.orbiters.push({ rarity: index, rgb: colorOf(index), offset: 0, join: null });
      for (let index = 0; index <= state.rarity; index += 1) addLedger(index);
      scene.dustShown = scene.dustTarget = Core().potentialDust(state.rarity, cfg);
      Object.assign(scene.rays, { alpha: restRays(mainIndex), count: 8 + Math.min(4, mainIndex) * 2 });
      setRarity(mainIndex, { announce: false }); setAttempts(state.attempts);
    }
    function boot() {
      resetScene();
      try { profile.recover?.(); } catch {}
      const snapshot = profile.snapshot();
      opening = snapshot.active;
      if (opening?.finished) {
        rebuild(opening); setAttempts(0);
        tween(scene.main, "scale", opening.mythic ? 1.18 : 1, 600, ease.outBack); enterReveal(); return;
      }
      if (opening) { rebuild(opening); tween(scene.main, "scale", 1, 600, ease.outBack); setPhase("waiting"); return; }
      scene.main.dormant = true; tween(scene.main, "scale", snapshot.count ? .8 : .55, 900, ease.outCubic);
      setPhase(snapshot.count ? "ready" : "empty");
    }
    // Apparition : la salle s’assombrit, l’étoile endormie implose, les fils de lumière convergent,
    // puis le cristal blanc se forme en tournoyant.
    function appear(then = null) {
      setPhase("appearing");
      const main = scene.main;
      // Reprend l’angle de l’étoile endormie (qui tournait lentement) pour éviter un saut.
      if (main.dormant) main.yawOffset = scene.t * .35 - restYaw();
      main.dormant = false;
      tween(main, "scale", 0, 420, ease.inCubic); tween(main, "yawOffset", main.yawOffset + 2.4, 420, ease.inCubic);
      tween(scene, "darken", .5, 700); tween(scene.rays, "alpha", 0, 400);
      converge(colorOf(0), 110, 1.1); chime("charge");
      after(800, () => {
        const rgb = colorOf(0);
        main.scale = 0; tween(main, "scale", 1, 760, ease.outBack); main.glow = 2.6; main.white = 1;
        main.yawOffset = Math.PI * 3; tween(main, "yawOffset", 0, 1400, ease.outQuart);
        burst(rgb, 40, .9); ring(rgb, { reach: 2.8, chroma: true }); wave(rgb, .3); flash(WHITE, .22); shake(.25); hitstop(60);
        scene.rays.alpha = 1; scene.rays.count = 8; tween(scene.rays, "alpha", restRays(0), 1400);
        chime("form"); setRarity(0); setAttempts(cfg.attemptsPerRarity, { relight: true }); addLedger(0);
        setDust(Core().potentialDust(0, cfg));
      });
      after(1250, () => { tween(scene, "darken", .12, 900); if (then) then(); else setPhase("waiting"); });
    }
    function begin() {
      let started;
      try { started = profile.start(); } catch (error) { announcer.textContent = error.message; return; }
      if (!started) { boot(); return; }
      opening = started;
      appear();
    }
    function tap() {
      let result;
      try { result = profile.click(); } catch (error) { announcer.textContent = error.message; return; }
      if (!result) { boot(); return; }
      const { step } = result; opening = result.opening;
      setPhase("clicking");
      const main = scene.main, rgb = colorOf(main.rarity), level = main.rarity;
      main.squash = .8; main.glow = 2; main.white = .6;
      main.yawOffset += .75; tween(main, "yawOffset", 0, 650, ease.outBack);
      ring(rgb, { width: 2, reach: 1.8 + level * .15, alpha: .6 });
      burst(rgb, 10 + level * 5, .45 + level * .08); shake(.12); chime("tap");
      // Latence courte entre deux touches : l’issue tombe presque aussitôt et l’étoile redevient touchable
      // pendant que les effets se terminent (les touches reçues pendant l’animation restent ignorées).
      after(90, () => step.outcome === "fail" ? fail(step) : step.outcome === "upgrade" ? upgrade(step) : mythic(step));
    }
    function fail(step) {
      setPhase("failing");
      const main = scene.main, rgb = colorOf(main.rarity);
      main.shake = 1; main.dim = 1; main.grey = .8;
      scene.crack = { lines: makeCracks(3 + Math.floor(Math.random() * 2)), amount: 1, grow: 0, rgb: lighten(rgb, .3) };
      tween(scene.crack, "grow", 1, 170, ease.outCubic); after(240, () => scene.crack && tween(scene.crack, "amount", 0, 460));
      shatter(rgb, 7, .55); shake(.3); chime("fail");
      setAttempts(step.attemptsAfter, { breaking: true });
      announcer.textContent = step.finished ? "Plus de tentative" : `Raté · ${step.attemptsAfter} tentative${step.attemptsAfter > 1 ? "s" : ""} restante${step.attemptsAfter > 1 ? "s" : ""}`;
      after(step.finished ? 420 : 260, () => step.finished ? enterReveal() : setPhase("waiting"));
    }
    // L’ancienne étoile garde sa couleur, rétrécit et rejoint l’orbite ; la nouvelle se forme au centre.
    function promote() {
      const main = scene.main;
      scene.orbiters.push({ rarity: main.rarity, rgb: colorOf(main.rarity), offset: null, join: { t: 0, duration: .95 * pace(), fromScale: main.scale } });
    }
    function upgrade(step) {
      setPhase("upgrading");
      const main = scene.main, next = step.rarityAfter, rgb = colorOf(next), before = colorOf(step.rarityBefore), intensity = 1 + next * .35;
      // Charge : le cristal vibre, la lumière est aspirée, les rayons accélèrent.
      tween(main, "vibrate", .7, 200, ease.inCubic); main.glow = 2.3;
      converge(lighten(before, .3), 40 + next * 10, .28);
      tween(scene.rays, "alpha", .8, 200); tween(scene.rays, "speed", .9, 200); tween(scene, "darken", .35, 200);
      chime("charge");
      after(220, () => {
        // Rupture : arrêt sur image, éclats de l’ancienne coquille, le nouveau cristal surgit en tournoyant.
        hitstop(70); promote();
        // Rangs intermédiaires traversés d’un coup (triche) : ils rejoignent aussi l’orbite.
        for (let index = step.rarityBefore + 1; index < next; index += 1) scene.orbiters.push({ rarity: index, rgb: colorOf(index), offset: null, join: { t: 0, duration: .95 * pace(), fromScale: .7 } });
        Object.assign(main, { rarity: next, rgb, targetRgb: rgb, scale: 0, shake: 0, dim: 0, vibrate: 0, grey: 0, white: 1 });
        main.yawOffset = Math.PI * (4 + next); tween(main, "yawOffset", 0, 1500, ease.outQuart);
        tween(main, "scale", 1, 800, ease.outBack); main.glow = 3 + next * .35;
        burst(rgb, 50 + next * 24, intensity); shatter(before, 10 + next * 3, .8);
        ring(rgb, { width: 3 + next, reach: 2.6 + next * .5, alpha: .85, chroma: true });
        for (let i = 1; i <= next; i += 1) after(i * 110, () => ring(rgb, { width: 2 + next, reach: 2.4 + next * .5, alpha: .6 }));
        wave(rgb, .4 + next * .05); scene.pillar = 1; scene.pillarRgb = rgb;
        scene.ambientTarget = rgb; flash(WHITE, .26 + next * .04); shake(.35 + next * .12);
        scene.rays.count = 8 + next * 2; tween(scene.rays, "speed", .06, 1500); tween(scene.rays, "alpha", restRays(next), 1700);
        tween(scene, "darken", .12, 900);
        if (next >= cfg.topIndex) glitter(rgb, 90);
        chime("upgrade", next);
        setRarity(next); setAttempts(cfg.attemptsPerRarity, { relight: true });
        for (let index = step.rarityBefore + 1; index <= next; index += 1) addLedger(index);
        setDust(Core().potentialDust(next, cfg));
      });
      after(520, () => opening?.finished ? enterReveal() : setPhase("waiting"));
    }
    function mythic(step) {
      setPhase("mythic"); root.classList.add("is-mythic", "is-cinema");
      const main = scene.main, red = colorOf(cfg.mythic.index), before = colorOf(main.rarity);
      // Montée : bandes noires, battements de cœur, fissures rouges, orbites qui s’emballent.
      tween(main, "vibrate", 1, 1150, ease.inCubic);
      tween(scene, "darken", .78, 900); tween(scene, "orbitSpeed", 4.6, 1150, ease.inCubic); tween(scene.rays, "alpha", 0, 500);
      scene.crack = { lines: makeCracks(7), amount: 1, grow: 0, rgb: red }; tween(scene.crack, "grow", 1, 1100, ease.inCubic);
      converge(red, 160, 1.2); chime("rise");
      [0, 430, 770, 1010].forEach(ms => after(ms, () => { chime("heartbeat"); shake(.22); flash(red, .1); ring(red, { width: 2, reach: 1.7, alpha: .45 }); }));
      // Explosion : le cristal rouge naît des éclats de l’ancien.
      after(1150, () => {
        hitstop(140); scene.crack = null;
        flash(WHITE, .7); after(70, () => flash(red, .5));
        promote();
        Object.assign(main, { rarity: cfg.mythic.index, rgb: red, targetRgb: red, scale: 0, vibrate: 0, shake: 0, dim: 0, grey: 0, white: 1 });
        main.yawOffset = Math.PI * 7; tween(main, "yawOffset", 0, 2100, ease.outQuart);
        tween(main, "scale", 1.18, 950, ease.outBack); main.glow = 4.2;
        shatter(before, 26, 1.6); burst(red, 220, 2.2); burst([255, 214, 196], 50, 1.5);
        ring(red, { width: 10, reach: 14, speed: 3.2, alpha: .9, chroma: true }); after(140, () => ring(red, { width: 4, reach: 9, speed: 2.2 })); after(300, () => ring([255, 220, 210], { width: 2, reach: 6, speed: 1.6 }));
        wave(red, .7); after(220, () => wave([255, 140, 90], .4));
        scene.pillar = 1.3; scene.pillarRgb = red; scene.ember = 1; shake(1.2);
        scene.ambientTarget = red; Object.assign(scene.rays, { alpha: .85, speed: 1.3, count: 16 });
        tween(scene.rays, "speed", .1, 2000); tween(scene.rays, "alpha", restRays(cfg.mythic.index), 2200);
        glitter(red, 70);
        chime("shatter"); chime("mythic");
        setRarity(cfg.mythic.index); setAttempts(0);
      });
      // Les anciennes étoiles restent autour du cristal rouge.
      after(2400, () => { tween(scene, "orbitSpeed", 1.1, 900); tween(scene, "darken", .3, 900); });
      after(2750, enterReveal);
    }
    // Ouverture terminée : le cristal est verrouillé et attend une dernière touche, qui ne tire rien
    // et sert seulement à le faire éclater pour découvrir la récompense.
    function enterReveal() {
      const main = scene.main;
      main.dim = 0; main.grey = 0; scene.sonar = .25;
      setPhase("reveal");
      announcer.textContent = "Touchez l’étoile pour découvrir votre récompense";
    }
    // Fin de chaque ouverture, quel que soit le résultat : les étoiles en orbite rejoignent le cristal,
    // il se fissure et se charge, puis explose ; sa lumière reste et le récapitulatif apparaît.
    function finish() {
      setPhase("distributing");
      const main = scene.main, rgb = colorOf(main.rarity), mythicEnd = main.rarity === cfg.mythic.index;
      main.dim = 0; main.grey = 0; main.squash = .8; main.white = .6; chime("tap");
      scene.orbiters.forEach((orbiter, index) => { orbiter.join = null; orbiter.absorb = { t: 0, duration: (.4 + index * .07) * pace() }; });
      scene.crack = { lines: makeCracks(8), amount: 1, grow: 0, rgb: mythicEnd ? [255, 90, 70] : lighten(rgb, .4) };
      tween(scene.crack, "grow", 1, 650, ease.inCubic);
      tween(main, "vibrate", .9, 700, ease.inCubic); tween(scene, "darken", .45, 600);
      tween(scene.rays, "alpha", .85, 650); tween(scene.rays, "speed", .9, 650);
      converge(lighten(rgb, .3), 50 + main.rarity * 14, .65); chime("charge");
      after(720, explode);
      after(1250, () => { root.classList.remove("is-cinema"); tween(scene, "focus", 1, 800, ease.inOutCubic); });
      after(1950, () => {
        setPhase("done"); showFinal(profile.snapshot().active || opening); chime("reveal");
        ring(rgb, { width: 2, reach: 2.2, alpha: .5 });
      });
    }
    function explode() {
      const main = scene.main, level = main.rarity, rgb = colorOf(level), mythicEnd = level === cfg.mythic.index;
      const power = .9 + Math.min(4, level) * .25 + (mythicEnd ? .9 : 0);
      hitstop(110); scene.crack = null;
      flash(WHITE, .4 + Math.min(5, level) * .07); after(60, () => flash(rgb, .3 + (mythicEnd ? .2 : 0)));
      // Éclats du cristal et de chaque étoile absorbée (toutes les raretés traversées).
      shatter(rgb, 16 + level * 5, 1 + power * .4);
      for (let index = 0; index < Math.min(level, cfg.ladder.length); index += 1) shatter(colorOf(index), 5, .9 + index * .1);
      burst(rgb, 90 + level * 30, power); burst(lighten(rgb, .7), 30, power * .8);
      ring(rgb, { width: 4 + level * 1.5, reach: 6 + level * 2, speed: 2, alpha: .9, chroma: true });
      after(120, () => ring(lighten(rgb, .4), { width: 2, reach: 4 + level, speed: 1.4, alpha: .7 }));
      wave(rgb, .45 + level * .06); shake(.5 + level * .15);
      tween(main, "scale", 0, 1); tween(main, "vibrate", 0, 1); main.white = 0;
      scene.orbiters = []; scene.exploded = true;
      scene.novaRgb = rgb; scene.nova = 1.7; tween(scene, "nova", .7, 1500, ease.outCubic);
      Object.assign(scene.rays, { alpha: 1, speed: 1.1 }); tween(scene.rays, "speed", .07, 1600); tween(scene.rays, "alpha", restRays(level) + .1, 1800);
      tween(scene, "darken", .2, 900);
      if (level >= cfg.topIndex) glitter(rgb, 80);
      if (mythicEnd) scene.ember = 1;
      chime("explode"); chime("shatter");
    }

    // ---- Récapitulatif et révélation ----
    function countUp(node, value, duration, delay) {
      if (reduced.matches || !value) { node.textContent = String(value); return; }
      const start = performance.now() + delay;
      const step = now => {
        if (disposed || !node.isConnected) { node.textContent = String(value); return; }
        const t = clamp01((now - start) / duration);
        node.textContent = String(Math.round(value * ease.outCubic(t)));
        if (t < 1) requestAnimationFrame(step); else node.parentElement?.classList.add("is-done");
      };
      requestAnimationFrame(step);
    }
    function showFinal(state) {
      const result = state?.result;
      if (!result) { boot(); return; }
      root.classList.add("is-final"); final.replaceChildren();
      const card = el("div", "destiny-final-card"); card.dataset.rarity = result.finalRarity;
      const finalRarity = rarityById[result.finalRarity];
      card.style.setProperty("--rarity", finalRarity.color);
      card.append(el("p", "destiny-final-kicker", `Étoile ${finalRarity.label.toLowerCase()}`));
      if (result.legend) card.append(legendReveal(result.legend));
      const list = el("ol", "destiny-final-ledger");
      result.entries.forEach((entry, index) => {
        const item = el("li"); item.style.setProperty("--c", entry.color); item.style.setProperty("--i", String(index));
        item.innerHTML = starSvg;
        item.append(el("span", "", entryLabel(entry)), el("b", "", `+${entry.dust}`));
        list.append(item);
      });
      const total = el("p", "destiny-final-total"); total.setAttribute("aria-label", `${result.dust} poussières neutres`);
      const totalValue = el("b", "", "0");
      total.append(el("span", "competence-dust-logo"), totalValue, el("span", "", " poussières neutres"));
      const actions = el("div", "destiny-final-actions");
      const next = el("button", "destiny-continue", "Continuer"); next.type = "button";
      next.addEventListener("click", acknowledge);
      actions.append(next);
      card.append(list, total, actions);
      final.append(card); final.hidden = false;
      countUp(totalValue, result.dust, 1000, result.legend ? 700 : 350);
      announcer.textContent = result.legend ? `Légende obtenue : ${E.Mythology.get(result.legend.id)?.name}. ${result.dust} poussières neutres.` : `${result.dust} poussières neutres obtenues.`;
      requestAnimationFrame(() => next.focus({ preventScroll: true }));
    }
    function legendReveal(info) {
      const legend = E.Mythology.get(info.id);
      const box = el("div", "destiny-legend"); box.style.setProperty("--legend", legend?.visuals.primaryColor || "#ff3038");
      const art = el("div", "destiny-legend-art");
      try { art.append(E.MythologyUI.createIllustration(info.id)); } catch { art.append(el("span", "destiny-legend-missing", legend?.name || info.id)); }
      // Animation existante de la légende (vidéo du grimoire), si elle en possède une.
      const motion = legend?.visuals.motion;
      if (motion && !reduced.matches) {
        const video = el("video", "destiny-legend-video"); video.muted = video.defaultMuted = true; video.loop = true; video.playsInline = true;
        video.setAttribute("muted", ""); video.setAttribute("playsinline", ""); video.setAttribute("aria-hidden", "true"); video.preload = "auto"; video.src = motion.src;
        video.addEventListener("playing", () => art.classList.add("has-motion"), { once: true });
        video.play?.().catch(() => {});
        art.append(video);
      }
      art.append(el("span", "destiny-legend-foil"));
      const status = info.after;
      const copy = el("div", "destiny-legend-copy");
      const mention = el("p", "destiny-legend-mention", mentions[info.mention]); mention.dataset.mention = info.mention;
      // Nom écrit lettre par lettre.
      const nameText = legend?.name || info.id;
      const name = el("h3", "destiny-legend-name"); name.setAttribute("aria-label", nameText);
      [...nameText].forEach((letter, index) => { const span = el("span", letter === " " ? "is-space" : "", letter); span.style.setProperty("--i", String(index)); span.setAttribute("aria-hidden", "true"); name.append(span); });
      // Niveau et bonus de puissance en partie ; doublon au niveau maximal : converti en poussières.
      const power = E.LegendLevels?.powerLabel(info.id, status.level);
      const level = el("p", "destiny-legend-level", `Niveau ${status.level}${status.maxed ? " · maximal" : ""}${power ? ` · ${power} en partie` : ""}`
        + (info.convertedDust ? ` · +${info.convertedDust} poussières` : ""));
      const bar = el("div", "destiny-progress"); const fill = el("span"); bar.append(fill);
      bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-valuemin", "0"); bar.setAttribute("aria-valuemax", "100");
      bar.setAttribute("aria-valuenow", String(Math.round(status.progress * 100)));
      fill.style.setProperty("--p", String(status.progress));
      const progress = el("p", "destiny-progress-label", progressLabel(status));
      copy.append(mention, name, level, bar, progress);
      box.append(art, copy);
      return box;
    }
    function acknowledge() {
      try { profile.acknowledge(); } catch (error) { announcer.textContent = error.message; return; }
      if (profile.sandbox) { profile = E.StarProfile; sandboxLabel = ""; }
      opening = null; boot();
    }

    function showHistory() {
      // L’historique réel reste séparé des démonstrations et ne dévoile pas un gain avant sa révélation.
      const entries = E.StarProfile.snapshot().history.filter(entry => entry.id !== opening?.id || phase === "done");
      historySummary.textContent = `${entries.length} pack${entries.length > 1 ? "s" : ""} ouvert${entries.length > 1 ? "s" : ""} · du plus récent au plus ancien`;
      historyEmpty.hidden = entries.length > 0;
      historyList.replaceChildren();
      for (const entry of entries) {
        const result = entry.result, rarity = rarityById[result.finalRarity];
        const item = el("li", "destiny-history-item"); item.dataset.openingId = entry.id;
        item.style.setProperty("--c", rarity?.color || cfg.rarities[0].color);
        const icon = el("span", "destiny-history-star"); icon.innerHTML = starSvg; icon.setAttribute("aria-hidden", "true");
        const content = el("div", "destiny-history-content");
        content.append(el("h3", "", rarity ? `Étoile ${rarity.label.toLowerCase()}` : "Étoile du destin"));
        const date = new Date(entry.completedAt || NaN);
        const time = el("time", "destiny-history-date", Number.isFinite(date.getTime())
          ? date.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }) : "Date inconnue · ancienne ouverture");
        if (Number.isFinite(date.getTime())) time.dateTime = date.toISOString();
        content.append(time);
        if (result.legend) {
          const info = result.legend, name = E.Mythology.get(info.id)?.name || info.id;
          content.append(el("p", "destiny-history-legend", `${name} · ${mentions[info.mention] || "Légende obtenue"} · Niveau ${info.after.level}`));
        }
        const dust = el("p", "destiny-history-dust", `+${result.dust} poussières neutres`);
        item.append(icon, content, dust); historyList.append(item);
      }
      historyDialog.showModal();
    }
    historyButton.addEventListener("click", showHistory);
    buyButton.addEventListener("click", () => {
      if (profile.sandbox || !["ready", "empty"].includes(phase)) return;
      let bought = false;
      try { bought = profile.buy(); } catch (error) { announcer.textContent = error.message; return; }
      if (!bought) { announcer.textContent = "Pas assez de poussières neutres"; return; }
      chime("form"); refreshMenuBadge(); announcer.textContent = "Étoile achetée";
      if (phase === "empty") boot(); else refreshHud();
    });
    historyClose.addEventListener("click", () => historyDialog.close());

    hit.addEventListener("click", () => { if (phase === "ready") begin(); else if (phase === "waiting") tap(); else if (phase === "reveal") finish(); });
    // Touches de triche (C, P, R, E, L, M) : actives seulement quand cet écran est affiché.
    const onCheatKey = event => {
      if (historyDialog.open || !cheatsEnabled || event.ctrlKey || event.metaKey || event.altKey || event.repeat || !root.getClientRects().length) return;
      if (event.target?.closest?.("input, textarea, select, [contenteditable]")) return;
      const id = CHEAT_KEYS[String(event.key || "").toLowerCase()];
      if (!id) return;
      event.preventDefault();
      // Pendant une animation, la touche n’est pas perdue : elle s’applique dès que le cristal est de nouveau disponible.
      if (!cheat(id)) { pendingCheat = id; announcer.textContent = "Triche enregistrée : elle s’appliquera à la fin de l’animation"; }
    };
    let pendingCheat = null;
    const cheatsEnabled = developmentHost();
    document.addEventListener("keydown", onCheatKey);
    hit.addEventListener("pointerenter", () => { scene.hoverTarget = 1; });
    hit.addEventListener("pointerleave", () => { scene.hoverTarget = 0; });
    // Le cristal se tourne légèrement vers le pointeur ; le ciel suit en parallaxe.
    root.addEventListener("pointermove", event => {
      const rect = root.getBoundingClientRect(), { cx, cy } = layout();
      scene.pointer.tx = Math.max(-1, Math.min(1, (event.clientX - rect.left - cx) / (scene.w * .5)));
      scene.pointer.ty = Math.max(-1, Math.min(1, (event.clientY - rect.top - cy) / (scene.h * .5)));
    });
    root.addEventListener("pointerleave", () => { scene.pointer.tx = scene.pointer.ty = 0; });

    // ---- Boucle de rendu ----
    let frameId = 0, last = performance.now(), disposed = false, lastHud = "";
    const resize = () => {
      const rect = root.getBoundingClientRect();
      scene.dpr = Math.min(2, window.devicePixelRatio || 1);
      scene.w = Math.max(1, rect.width); scene.h = Math.max(1, rect.height);
      canvas.width = Math.round(scene.w * scene.dpr); canvas.height = Math.round(scene.h * scene.dpr);
    };
    const observer = new ResizeObserver(resize); observer.observe(root); resize();
    // Position de l’étoile connue dès le montage : l’étoile se touche avant même la première image.
    syncHudPosition();
    function update(realDt) {
      // Arrêt sur image : la scène avance au ralenti, l’interface et le pointeur restent fluides.
      const dt = scene.freeze > 0 ? realDt * .05 : realDt;
      scene.freeze = Math.max(0, scene.freeze - realDt);
      scene.t += dt;
      for (let i = tasks.length - 1; i >= 0; i -= 1) if (tasks[i].due <= scene.t) { const task = tasks.splice(i, 1)[0]; task.callback(); }
      for (let i = tweens.length - 1; i >= 0; i -= 1) {
        const item = tweens[i]; item.t = Math.min(1, item.t + dt / item.duration);
        item.target[item.key] = item.from + (item.to - item.from) * item.easing(item.t);
        if (item.t >= 1) tweens.splice(i, 1);
      }
      const main = scene.main, k = 1 - Math.exp(-dt * 7);
      main.rgb = mixRgb(main.rgb, main.targetRgb, k);
      scene.ambient = mixRgb(scene.ambient, scene.ambientTarget, 1 - Math.exp(-dt * 2.5));
      main.glow += (1 - main.glow) * (1 - Math.exp(-dt * 3));
      main.squash += (1 - main.squash) * (1 - Math.exp(-dt * 12));
      main.shake = Math.max(0, main.shake - dt * 2.4); main.dim = Math.max(0, main.dim - dt * 1.8);
      main.grey = Math.max(0, main.grey - dt * 1.3); main.white = Math.max(0, main.white - dt * 3.2);
      scene.flash = Math.max(0, scene.flash - dt * 2.4); scene.shake = Math.max(0, scene.shake - realDt * 2.2);
      scene.pillar = Math.max(0, scene.pillar - dt * 1.1); scene.ember = Math.max(0, scene.ember - dt * .22);
      scene.orbitPhase += dt * scene.orbitSpeed;
      scene.rays.angle += dt * scene.rays.speed;
      const pointer = scene.pointer, follow = 1 - Math.exp(-realDt * 4);
      pointer.x += (pointer.tx - pointer.x) * follow; pointer.y += (pointer.ty - pointer.y) * follow;
      const hoverable = phase === "ready" || phase === "waiting" || phase === "reveal";
      // Cristal verrouillé : il palpite en attendant la dernière touche.
      if (phase === "reveal") main.glow = Math.max(main.glow, 1.45 + .4 * Math.sin(scene.t * 4.2));
      // Adrénaline : dès que l’étoile est rouge, elle tremble sans arrêt, au rythme d’un cœur qui bat (double battement),
      // jusqu’à son explosion. À chaque battement : léger gonflement, petite secousse, onde rouge, son en attente de la dernière touche.
      const redCrystal = main.rarity === cfg.mythic.index && !scene.exploded && main.scale > .3;
      main.adrenaline = 0; main.beat = 0;
      if (redCrystal && !reduced.matches) {
        const before = scene.heartbeat; scene.heartbeat += dt * 1.35;
        if (Math.floor(scene.heartbeat) !== Math.floor(before)) {
          const red = colorOf(cfg.mythic.index);
          shake(.13); flash(red, .05); ring(lighten(red, .2), { width: 2, reach: 1.9, alpha: .5 });
          if (phase === "reveal") chime("heartbeat");
        }
        const beat = scene.heartbeat % 1, spike = x => x >= 0 && x < .16 ? 1 - x / .16 : 0;
        main.beat = Math.max(spike(beat), .7 * spike(beat - .24));
        main.adrenaline = .45 + .55 * main.beat;
      }
      scene.hover += ((hoverable ? scene.hoverTarget : 0) - scene.hover) * (1 - Math.exp(-realDt * 8));
      // Pulsations d’invitation autour de l’étoile endormie.
      if ((phase === "ready" || phase === "reveal") && !reduced.matches) {
        scene.sonar -= dt;
        if (scene.sonar <= 0) { scene.sonar = 1.9; ring(lighten(scene.ambient, .4), { width: 1.5, reach: 2.3, speed: .45, alpha: .35 }); }
      }
      // Orbites : répartition régulière, glissement en douceur quand une étoile arrive.
      const count = scene.orbiters.length;
      scene.orbiters.forEach((orbiter, index) => {
        const target = index * Math.PI * 2 / Math.max(1, count) + Math.PI * .5;
        if (orbiter.offset === null) orbiter.offset = target;
        let delta = target - orbiter.offset; delta = Math.atan2(Math.sin(delta), Math.cos(delta));
        orbiter.offset += delta * (1 - Math.exp(-dt * 2.2));
        if (orbiter.join) { orbiter.join.t = Math.min(1, orbiter.join.t + dt / orbiter.join.duration); if (orbiter.join.t >= 1) orbiter.join = null; }
        if (orbiter.absorb && orbiter.absorb.t < 1) {
          orbiter.absorb.t = Math.min(1, orbiter.absorb.t + dt / orbiter.absorb.duration);
          // Arrivée dans le cristal : petit éclair de sa couleur.
          if (orbiter.absorb.t >= 1) { scene.main.white = Math.max(scene.main.white, .45); scene.main.glow = Math.max(scene.main.glow, 2.2); ring(orbiter.rgb, { width: 2, reach: 1.6, alpha: .6 }); }
        }
      });
      const { cx, cy } = layout();
      for (let i = scene.particles.length - 1; i >= 0; i -= 1) {
        const p = scene.particles[i]; p.age += dt;
        if (p.kind === "converge") {
          const t = (p.age - p.delay) / p.duration;
          if (t >= 1) { scene.particles.splice(i, 1); continue; }
          p.px = p.x; p.py = p.y;
          const eased = ease.inCubic(clamp01(t)), distance = p.distance * (1 - eased), angle = p.angle + p.swirl * eased;
          p.x = cx + Math.cos(angle) * distance; p.y = cy + Math.sin(angle) * distance; p.alpha = t < 0 ? 0 : Math.min(1, t * 3);
          if (t < 0) p.px = p.py = undefined;
          continue;
        }
        if (p.age >= p.life) { scene.particles.splice(i, 1); continue; }
        if (p.kind === "shard") {
          p.vx *= Math.exp(-dt * .9); p.vy = p.vy * Math.exp(-dt * .9) + 560 * dt; p.rotation += p.spin * dt;
          p.alpha = 1 - ease.inCubic(p.age / p.life);
        } else if (p.kind === "glitter") {
          p.vx += Math.sin(scene.t * 2 + p.phase) * 20 * dt; p.alpha = Math.min(1, p.age * 3) * (1 - p.age / p.life) * (.45 + .55 * Math.abs(Math.sin(scene.t * 9 + p.phase)));
        } else {
          p.vx *= Math.exp(-dt * 1.8); p.vy = p.vy * Math.exp(-dt * 1.8) + 30 * dt; p.alpha = 1 - p.age / p.life;
        }
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
      for (let i = scene.rings.length - 1; i >= 0; i -= 1) {
        const ringItem = scene.rings[i]; ringItem.age += dt; ringItem.radius += ringItem.speed * dt * (1 + ringItem.age);
        if (ringItem.radius >= ringItem.max) scene.rings.splice(i, 1);
      }
      for (let i = scene.waves.length - 1; i >= 0; i -= 1) {
        const item = scene.waves[i]; item.radius += item.speed * dt;
        if (item.radius - item.width > item.max) scene.waves.splice(i, 1);
      }
      // Poussières flottantes (braises rouges après le mythique) et étoiles filantes.
      for (const mote of scene.motes) {
        mote.y -= mote.speed * dt * (1 + scene.ember * 5);
        if (mote.y < -.05) { mote.y = 1.05; mote.x = Math.random(); }
      }
      if (!reduced.matches) {
        scene.meteorTimer -= dt;
        if (scene.meteorTimer <= 0) {
          scene.meteorTimer = 4 + Math.random() * 6;
          const angle = Math.PI * (.62 + Math.random() * .16);
          scene.meteors.push({ x: scene.w * (.15 + Math.random() * .8), y: scene.h * Math.random() * .3, vx: Math.cos(angle) * 900, vy: Math.sin(angle) * 900, age: 0, life: .55 + Math.random() * .35 });
        }
        for (let i = scene.meteors.length - 1; i >= 0; i -= 1) {
          const meteor = scene.meteors[i]; meteor.age += dt; meteor.x += meteor.vx * dt; meteor.y += meteor.vy * dt;
          if (meteor.age >= meteor.life) scene.meteors.splice(i, 1);
        }
      }
      scene.dustShown += (scene.dustTarget - scene.dustShown) * (1 - Math.exp(-dt * 5));
      if (Math.abs(scene.dustTarget - scene.dustShown) < .5) scene.dustShown = scene.dustTarget;
    }
    // Décor lent mis en cache : fond et nébuleuses (« loin »), brume et crêtes (« près »). Il n’est redessiné
    // que si la taille, la position de l’étoile ou la couleur d’ambiance changent, ou toutes les 0,4 s (dérive lente).
    // La parallaxe du pointeur déplace simplement les images en cache (marge de chaque côté).
    const MARGIN = 24, layers = { far: document.createElement("canvas"), near: document.createElement("canvas"), key: "", time: -9, nearTop: 0 };
    function renderLayers(w, h, cx, cy, r) {
      const dpr = scene.dpr, fw = w + MARGIN * 2, fh = h + MARGIN * 2, nearTop = Math.floor(h * .6);
      layers.far.width = Math.round(fw * dpr); layers.far.height = Math.round(fh * dpr);
      const f = layers.far.getContext("2d"); f.setTransform(dpr, 0, 0, dpr, MARGIN * dpr, MARGIN * dpr);
      f.fillStyle = "#05030a"; f.fillRect(-MARGIN, -MARGIN, fw, fh);
      scene.nebula.forEach((cloud, index) => {
        const x = (cloud.x + .03 * Math.sin(scene.t * .05 + index * 2.1)) * w, y = (cloud.y + .025 * Math.cos(scene.t * .04 + index)) * h;
        const radius = cloud.r * Math.max(w, h), gradient = f.createRadialGradient(x, y, 0, x, y, radius);
        gradient.addColorStop(0, rgba(mixRgb(cloud.c, scene.ambient, .35), .17)); gradient.addColorStop(1, rgba(cloud.c, 0));
        f.fillStyle = gradient; f.fillRect(-MARGIN, -MARGIN, fw, fh);
      });
      const nebula = f.createRadialGradient(cx, cy, r * .2, cx, cy, Math.max(w, h) * .75);
      nebula.addColorStop(0, rgba(scene.ambient, .26)); nebula.addColorStop(.35, rgba(darken(scene.ambient, .55), .16)); nebula.addColorStop(1, "rgba(5,3,10,0)");
      f.fillStyle = nebula; f.fillRect(-MARGIN, -MARGIN, fw, fh);
      layers.near.width = Math.round(fw * dpr); layers.near.height = Math.round((h - nearTop) * dpr); layers.nearTop = nearTop;
      const n = layers.near.getContext("2d"); n.setTransform(dpr, 0, 0, dpr, MARGIN * dpr, -nearTop * dpr);
      const mist = n.createLinearGradient(0, h * .66, 0, h * .9);
      mist.addColorStop(0, rgba(scene.ambient, 0)); mist.addColorStop(1, rgba(scene.ambient, .08));
      n.fillStyle = mist; n.fillRect(-MARGIN, h * .66, fw, h * .34);
      // Crêtes des montagnes corses à l’horizon, bordées par la lumière de l’étoile.
      scene.ridge.forEach((points, layer) => {
        n.beginPath(); n.moveTo(-MARGIN, h);
        points.forEach((height, i) => n.lineTo(i / (points.length - 1) * fw - MARGIN, h - h * height * (layer ? .7 : 1) - (layer ? 0 : h * .02)));
        n.lineTo(w + MARGIN, h); n.closePath();
        const fill = n.createLinearGradient(0, h * .72, 0, h);
        fill.addColorStop(0, layer ? "#0a0710" : "#120d1a"); fill.addColorStop(1, "#040306");
        n.fillStyle = fill; n.fill();
        n.strokeStyle = rgba(scene.ambient, layer ? .1 : .24); n.lineWidth = 1; n.stroke();
      });
    }
    function drawBackground(c, w, h) {
      const { cx, cy, r } = layout(), px = scene.pointer.x, py = scene.pointer.y;
      const key = `${w}|${h}|${scene.dpr}|${Math.round(cx)}|${Math.round(cy)}|${Math.round(r)}|${scene.ambient.map(value => Math.round(value / 4)).join(",")}`;
      if (key !== layers.key || scene.t - layers.time > .4 || scene.t < layers.time) { renderLayers(w, h, cx, cy, r); layers.key = key; layers.time = scene.t; }
      c.drawImage(layers.far, -MARGIN - px * 7, -MARGIN - py * 5, w + MARGIN * 2, h + MARGIN * 2);
      // Ciel étoilé, en parallaxe avec le pointeur.
      c.fillStyle = "rgb(235,228,255)";
      for (const star of scene.sky) {
        c.globalAlpha = .5 * (.35 + .65 * (.5 + .5 * Math.sin(scene.t * star.speed + star.phase)));
        c.fillRect(star.x * w - px * star.depth * 14, star.y * h - py * star.depth * 10, star.size, star.size);
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = "lighter";
      for (const meteor of scene.meteors) {
        const fade = Math.sin(Math.PI * meteor.age / meteor.life), tail = c.createLinearGradient(meteor.x, meteor.y, meteor.x - meteor.vx * .13, meteor.y - meteor.vy * .13);
        tail.addColorStop(0, `rgba(255,248,235,${.85 * fade})`); tail.addColorStop(1, "rgba(255,248,235,0)");
        c.strokeStyle = tail; c.lineWidth = 1.6; c.beginPath(); c.moveTo(meteor.x, meteor.y); c.lineTo(meteor.x - meteor.vx * .13, meteor.y - meteor.vy * .13); c.stroke();
      }
      c.globalCompositeOperation = "source-over";
      c.drawImage(layers.near, -MARGIN - px * 5, layers.nearTop, w + MARGIN * 2, h - layers.nearTop);
      // Poussières en suspension devant les crêtes.
      c.globalCompositeOperation = "lighter";
      const moteSprite = sprite(mixRgb(mixRgb([255, 236, 210], scene.ambient, .55), [255, 96, 48], scene.ember * .7));
      for (const mote of scene.motes) {
        const alpha = (.12 + .3 * mote.depth) * (.6 + .4 * Math.sin(scene.t * 1.3 + mote.phase)) + scene.ember * .35;
        const size = mote.size * (1 + scene.ember * .8) * 2.4;
        c.globalAlpha = clamp01(alpha);
        c.drawImage(moteSprite, mote.x * w + Math.sin(scene.t * .4 + mote.phase) * 14 - px * mote.depth * 22 - size / 2, mote.y * h - size / 2, size, size);
      }
      c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
    }
    // Vignette mise en cache en basse résolution (dégradé doux), dessinée avec une opacité variable.
    const vignetteCache = { canvas: document.createElement("canvas"), key: "" };
    function drawVignette(c, w, h) {
      const key = `${Math.round(w)}|${Math.round(h)}`, vc = vignetteCache.canvas;
      if (vignetteCache.key !== key) {
        vc.width = Math.max(1, Math.ceil(w / 4)); vc.height = Math.max(1, Math.ceil(h / 4));
        const g = vc.getContext("2d"), gradient = g.createRadialGradient(vc.width / 2, vc.height * .45, Math.min(vc.width, vc.height) * .32, vc.width / 2, vc.height * .45, Math.max(vc.width, vc.height) * .78);
        gradient.addColorStop(0, "rgba(0,0,0,0)"); gradient.addColorStop(1, "rgba(0,0,0,.8)");
        g.fillStyle = gradient; g.fillRect(0, 0, vc.width, vc.height); vignetteCache.key = key;
      }
      c.globalAlpha = Math.min(1, (.5 + scene.darken * .3) / .8); c.drawImage(vc, 0, 0, w, h); c.globalAlpha = 1;
    }
    // Rayons de lumière tournants derrière le cristal (plus nombreux à chaque rareté).
    // Les rayons sont peints une fois dans une image en quart de résolution (ils sont flous de toute façon),
    // puis simplement tournés : un dégradé recalculé à chaque image coûtait cher sur les appareils modestes.
    const rayCache = { canvas: document.createElement("canvas"), key: "" };
    function drawRays(c, cx, cy, r) {
      const alpha = clamp01(scene.rays.alpha + scene.hover * .12); if (alpha <= .01) return;
      const length = Math.max(scene.w, scene.h) * .7, rgb = lighten(mixRgb(scene.ambient, scene.ambientTarget, .7), .1);
      const scale = .25, size = Math.max(32, Math.ceil(length * 2 * scale)), count = scene.rays.count;
      const key = `${size}|${Math.round(r / 4)}|${count}|${rgb.map(value => Math.round(value / 6)).join(",")}`;
      if (rayCache.key !== key) {
        rayCache.canvas.width = rayCache.canvas.height = size;
        const g = rayCache.canvas.getContext("2d"); g.setTransform(scale, 0, 0, scale, size / 2, size / 2); g.globalCompositeOperation = "lighter";
        // Deux couronnes : larges rayons, et entre eux des rayons fins et plus discrets.
        for (const [offset, strength, widthScale] of [[0, 1, 1], [Math.PI / count, .3, .55]]) {
          const gradient = g.createRadialGradient(0, 0, r * .3, 0, 0, length);
          gradient.addColorStop(0, rgba(lighten(rgb, .3), .22 * strength)); gradient.addColorStop(.3, rgba(rgb, .06 * strength)); gradient.addColorStop(1, rgba(rgb, 0));
          g.fillStyle = gradient;
          for (let i = 0; i < count; i += 1) {
            const angle = offset + i / count * Math.PI * 2, width = (i % 2 ? .035 : .075) * widthScale;
            g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, length, angle - width, angle + width); g.closePath(); g.fill();
          }
        }
        rayCache.key = key;
      }
      c.save(); c.translate(cx, cy); c.rotate(scene.rays.angle); c.globalCompositeOperation = "lighter"; c.globalAlpha = alpha;
      c.drawImage(rayCache.canvas, -length, -length, length * 2, length * 2);
      c.restore();
    }
    // Colonne de lumière qui tombe du ciel sur le nouveau cristal.
    function drawPillar(c, cx, cy, r) {
      if (scene.pillar <= .01) return;
      const strength = Math.min(1, scene.pillar), width = r * (.18 + scene.pillar * 1.1), rgb = lighten(scene.pillarRgb, .45);
      const beam = c.createLinearGradient(cx - width, 0, cx + width, 0);
      beam.addColorStop(0, rgba(rgb, 0)); beam.addColorStop(.5, rgba(rgb, .5 * strength)); beam.addColorStop(1, rgba(rgb, 0));
      c.globalCompositeOperation = "lighter"; c.fillStyle = beam; c.fillRect(cx - width, 0, width * 2, cy);
      const pool = c.createRadialGradient(cx, cy, 0, cx, cy, r * 2.2);
      pool.addColorStop(0, rgba(rgb, .45 * strength)); pool.addColorStop(1, rgba(rgb, 0));
      c.fillStyle = pool; c.fillRect(cx - r * 2.2, cy - r * 2.2, r * 4.4, r * 4.4);
      c.globalCompositeOperation = "source-over";
    }
    function drawRings(c, cx, cy) {
      c.globalCompositeOperation = "lighter";
      for (const ringItem of scene.rings) {
        const fade = 1 - ringItem.radius / ringItem.max;
        // Décalage chromatique : trois anneaux rouge, vert, bleu légèrement séparés.
        const layers = ringItem.chroma ? [[[255, 70, 70], -ringItem.width * 1.6, .55], [ringItem.rgb, 0, 1], [[80, 130, 255], ringItem.width * 1.6, .55]] : [[ringItem.rgb, 0, 1]];
        for (const [rgb, offset, strength] of layers) {
          const radius = Math.max(1, ringItem.radius + offset);
          c.strokeStyle = rgba(rgb, ringItem.alpha * fade * strength * .25); c.lineWidth = ringItem.width * 3.5 * (.5 + fade);
          c.beginPath(); c.ellipse(cx, cy, radius, radius * .92, 0, 0, Math.PI * 2); c.stroke();
          c.strokeStyle = rgba(rgb, ringItem.alpha * fade * strength); c.lineWidth = ringItem.width * (.5 + fade);
          c.beginPath(); c.ellipse(cx, cy, radius, radius * .92, 0, 0, Math.PI * 2); c.stroke();
        }
      }
      c.globalCompositeOperation = "source-over";
    }
    function drawWaves(c, cx, cy, w, h) {
      c.globalCompositeOperation = "lighter";
      for (const item of scene.waves) {
        const fade = 1 - clamp01(item.radius / item.max), inner = Math.max(0, item.radius - item.width);
        const gradient = c.createRadialGradient(cx, cy, inner, cx, cy, Math.max(inner + 1, item.radius));
        gradient.addColorStop(0, rgba(item.rgb, 0)); gradient.addColorStop(.78, rgba(item.rgb, item.alpha * fade * .45)); gradient.addColorStop(1, rgba(item.rgb, 0));
        c.fillStyle = gradient; c.fillRect(0, 0, w, h);
      }
      c.globalCompositeOperation = "source-over";
    }
    function drawParticles(c) {
      for (const p of scene.particles) {
        if (!(p.alpha > 0)) continue;
        if (p.kind === "shard") {
          c.save(); c.globalAlpha = p.alpha; c.translate(p.x, p.y); c.rotate(p.rotation);
          c.beginPath(); c.moveTo(p.points[0][0], p.points[0][1]); c.lineTo(p.points[1][0], p.points[1][1]); c.lineTo(p.points[2][0], p.points[2][1]); c.closePath();
          const facet = .5 + .5 * Math.cos(p.rotation * 2.3), fill = c.createLinearGradient(p.points[0][0], p.points[0][1], p.points[2][0], p.points[2][1]);
          fill.addColorStop(0, rgba(lighten(p.rgb, .35 + facet * .55), .95)); fill.addColorStop(1, rgba(mixRgb(darken(p.rgb, .35), p.rgb, facet), .7));
          c.fillStyle = fill; c.fill(); c.lineWidth = 1; c.strokeStyle = rgba(lighten(p.rgb, .7), .5 + facet * .5); c.stroke();
          c.restore();
          if (facet > .75) { const size = 14 + facet * 10; c.globalCompositeOperation = "lighter"; c.globalAlpha = p.alpha * (facet - .75) * 3; p.glint ||= sprite(lighten(p.rgb, .5)); c.drawImage(p.glint, p.x - size / 2, p.y - size / 2, size, size); c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; }
        }
      }
      c.globalCompositeOperation = "lighter";
      c.lineCap = "round";
      for (const p of scene.particles) {
        if (!(p.alpha > 0) || p.kind === "shard") continue;
        // Traînées : les étincelles et les fils de lumière s’étirent dans le sens du mouvement.
        let tx = 0, ty = 0;
        if (p.kind === "spark") { tx = p.vx * .035; ty = p.vy * .035; }
        else if (p.kind === "converge" && p.px !== undefined) { tx = (p.x - p.px) * 4; ty = (p.y - p.py) * 4; }
        const length = Math.hypot(tx, ty);
        if (length > 2) {
          const scale = Math.min(1, 110 / length), light = lighten(p.rgb, .35);
          for (let segment = 0; segment < 3; segment += 1) {
            const from = segment / 3, to = (segment + 1) / 3;
            c.strokeStyle = rgba(light, p.alpha * (.6 - segment * .2)); c.lineWidth = p.size * (.42 - segment * .12);
            c.beginPath(); c.moveTo(p.x - tx * scale * from, p.y - ty * scale * from); c.lineTo(p.x - tx * scale * to, p.y - ty * scale * to); c.stroke();
          }
        }
        c.globalAlpha = p.alpha; const size = p.size * (p.kind === "converge" ? 1.5 : 2);
        p.sprite ||= sprite(p.rgb);
        c.drawImage(p.sprite, p.x - size / 2, p.y - size / 2, size, size);
        c.globalAlpha = 1;
      }
      c.globalCompositeOperation = "source-over";
    }
    function draw() {
      const { w, h, dpr } = scene;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      drawBackground(ctx, w, h);
      const { cx, cy, r } = layout(), main = scene.main;
      if (scene.darken > 0) { ctx.fillStyle = `rgba(0,0,0,${scene.darken})`; ctx.fillRect(0, 0, w, h); }
      drawWaves(ctx, cx, cy, w, h);
      // Secousse de la « caméra » sur tout ce qui entoure le cristal.
      const quake = scene.shake * r * .1;
      ctx.save(); ctx.translate((Math.random() - .5) * quake, (Math.random() - .5) * quake);
      drawRays(ctx, cx, cy, r); drawPillar(ctx, cx, cy, r); drawRings(ctx, cx, cy);
      // Trajectoire des orbites.
      if (scene.orbiters.length) {
        ctx.strokeStyle = rgba(lighten(scene.ambient, .3), .1 + Math.min(.12, scene.orbitSpeed * .02)); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.95, r * .6, 0, 0, Math.PI * 2); ctx.stroke();
      }
      // Étoiles en orbite (derrière), étoile principale, étoiles en orbite (devant), avec leurs traînées.
      const floating = Math.sin(scene.t * 1.3) * r * .045;
      const jitter = (main.vibrate + main.adrenaline * .55) * r * .06, tremble = Math.sin(scene.t * 70) * main.shake * r * .07;
      const mx = cx + tremble + (Math.random() - .5) * jitter, my = cy + floating + (Math.random() - .5) * jitter;
      const direction = Math.sign(scene.orbitSpeed) || 1, trailStep = .045 * Math.min(2.4, .6 + scene.orbitSpeed * .6);
      const orbitDraws = scene.orbiters.map(orbiter => {
        const position = orbitPosition(orbiter.offset ?? 0);
        const small = r * .3 * (.84 + .16 * position.depth);
        if (orbiter.absorb) {
          if (orbiter.absorb.t >= 1) return null;
          const t = ease.inCubic(orbiter.absorb.t);
          return { x: position.x + (mx - position.x) * t, y: position.y + (my - position.y) * t, depth: 1, size: small * (1 - t * .75), orbiter, joining: true };
        }
        if (!orbiter.join) return { ...position, size: small, orbiter };
        const t = ease.inOutCubic(orbiter.join.t);
        return { x: mx + (position.x - mx) * t, y: my + (position.y - my) * t, depth: position.depth * t + (1 - t), size: r * orbiter.join.fromScale + (small - r * orbiter.join.fromScale) * t, orbiter, joining: true };
      }).filter(Boolean);
      const drawTrail = (item, front) => {
        if (item.joining) return;
        ctx.globalCompositeOperation = "lighter";
        const trailSprite = sprite(item.orbiter.rgb);
        for (let k = 1; k <= 12; k += 1) {
          const point = orbitPosition((item.orbiter.offset ?? 0) - direction * trailStep * k);
          if ((point.depth >= 0) !== front) continue;
          const fade = 1 - k / 13, size = r * .5 * fade * (.84 + .16 * point.depth);
          ctx.globalAlpha = .32 * fade; ctx.drawImage(trailSprite, point.x - size / 2, point.y - size / 2, size, size);
        }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      };
      const drawOrbiter = item => drawStar(ctx, item.x, item.y, item.size, item.orbiter.rgb, { glow: item.joining ? 1.4 : .9, yaw: scene.t * 1.3 + item.orbiter.rarity * .9,
        time: scene.t + item.orbiter.rarity, flare: .55, alpha: .95, dpr: scene.dpr });
      orbitDraws.forEach(item => drawTrail(item, false));
      orbitDraws.filter(item => item.depth < 0).forEach(drawOrbiter);
      if (main.scale > .002) {
        const dormant = main.dormant ? .55 + .2 * Math.sin(scene.t * 1.6) : 1;
        const yaw = main.dormant ? scene.t * .35 : restYaw() + main.yawOffset;
        const rgb = main.grey > 0 ? mixRgb(main.rgb, [128, 126, 136], main.grey) : main.rgb;
        drawStar(ctx, mx, my, r * main.scale * main.squash * (1 + scene.hover * .05) * (1 + main.beat * .06), rgb, {
          glow: (main.glow + scene.hover * .5 + main.beat * .8) * (1 - main.dim * .55) * dormant,
          rotation: Math.sin(scene.t * .7) * .035 + scene.pointer.x * .04 + (Math.random() - .5) * .05 * main.adrenaline, time: scene.t, yaw,
          alpha: main.dormant ? .85 : 1, flare: main.dormant ? .5 : 1 + main.rarity * .12, white: main.white, crack: scene.crack, dpr: scene.dpr
        });
      }
      orbitDraws.forEach(item => drawTrail(item, true));
      orbitDraws.filter(item => item.depth >= 0).forEach(drawOrbiter);
      drawNova(ctx, cx, cy + floating, r, scene.novaRgb, scene.nova, scene.t);
      drawParticles(ctx);
      ctx.restore();
      ctx.globalCompositeOperation = "lighter";
      if (scene.flash > 0) { ctx.fillStyle = rgba(scene.flashRgb, scene.flash * .55); ctx.fillRect(0, 0, w, h); }
      ctx.globalCompositeOperation = "source-over";
      drawVignette(ctx, w, h);
      // Interface placée autour de l’étoile.
      const hud = `${Math.round(cx)}|${Math.round(cy)}|${Math.round(r)}`;
      if (hud !== lastHud) { lastHud = hud; root.style.setProperty("--star-x", cx + "px"); root.style.setProperty("--star-y", cy + "px"); root.style.setProperty("--star-r", r + "px"); }
      const shown = String(Math.round(scene.dustShown));
      if (dustValue.textContent !== shown) dustValue.textContent = shown;
    }
    function frame(now) {
      if (disposed) return;
      const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
      update(dt); draw();
      frameId = requestAnimationFrame(frame);
    }

    // ---- Mode développement : scénarios en bac à sable, simulateur ----
    function buildDevelopmentPanel() {
      const panel = el("details", "destiny-dev");
      panel.append(el("summary", "", "Mode développement"));
      const scenario = el("select"); scenario.setAttribute("aria-label", "Scénario");
      scenarios.forEach(([id, label]) => { const option = el("option", "", label); option.value = id; scenario.append(option); });
      const play = el("button", "", "Jouer le scénario"); play.type = "button";
      const simulateCount = el("select"); simulateCount.setAttribute("aria-label", "Nombre d’ouvertures simulées");
      [100, 1000, 10000, 100000].forEach(value => { const option = el("option", "", value.toLocaleString("fr-FR")); option.value = String(value); simulateCount.append(option); });
      const run = el("button", "", "Simuler"); run.type = "button";
      const output = el("div", "destiny-dev-output");
      const rowScenario = el("div", "destiny-dev-row"); rowScenario.append(scenario, play);
      const rowSimulation = el("div", "destiny-dev-row"); rowSimulation.append(simulateCount, run);
      panel.append(el("p", "destiny-dev-note", "Bac à sable : aucune donnée réelle n’est modifiée."), rowScenario, rowSimulation, output);
      play.addEventListener("click", () => playScenario(scenario.value));
      run.addEventListener("click", () => {
        output.textContent = "Simulation…";
        setTimeout(() => output.replaceChildren(simulationTable(Core().simulate(Number(simulateCount.value), cfg, E.Mythology.all.map(legend => legend.id)))), 30);
      });
      return { panel, scenario, play, simulateCount, run, output };
    }
    function playScenario(id) {
      const entry = scenarios.find(item => item[0] === id);
      if (!entry || !["ready", "empty", "waiting", "done"].includes(phase)) return false;
      const [, label, rolls, copies] = entry;
      const ids = E.Mythology.all.map(legend => legend.id);
      const legendId = Number.isInteger(copies) ? ids[Math.floor(Math.random() * ids.length)] : null;
      startSandbox(label, rolls, legendId, copies);
      // L’ouverture est déjà créée : on rejoue l’apparition sans consommer d’étoile réelle.
      appear();
      return true;
    }
    function startSandbox(label, outcomes, legendId = null, copies = null) {
      const collection = { ...E.StarProfile.snapshot().collection };
      if (legendId) { if (copies) collection[legendId] = copies; else delete collection[legendId]; }
      profile = E.StarProfile.createSandbox({ destinyStars: { count: 1 }, legendCollection: collection });
      sandboxLabel = label;
      profile.start({ forced: outcomes ? { rolls: outcomes.map(outcome => forcedRoll(outcome, cfg)), legendId } : null });
      resetScene(); opening = profile.snapshot().active;
    }
    // Triche : le tirage est joué d’avance dans un bac à sable ; le cristal monte seul jusqu’à la rareté choisie,
    // ne peut plus évoluer et attend la dernière touche (explosion, récapitulatif).
    function cheat(id) {
      if (id === "journey") return journey();
      const target = rarityById[id];
      if (!target || !CHEAT_PHASES.includes(phase)) return false;
      const mythicTarget = target.index === cfg.mythic.index;
      startSandbox(`Triche : ${target.label.toLowerCase()}`, mythicTarget ? [M] : [...Array(target.index).fill(U), F, F, F]);
      let result = null;
      for (let guard = 0; guard < 40; guard += 1) { result = profile.click(); if (!result || result.opening.finished) break; }
      if (!result?.opening.finished) { acknowledge(); return false; }
      appear(() => {
        opening = result.opening;
        if (mythicTarget) mythic(result.step);
        else if (target.index > 0) upgrade({ rarityBefore: 0, rarityAfter: target.index });
        else enterReveal();
      });
      announcer.textContent = `Triche : étoile ${target.label.toLowerCase()}`;
      return true;
    }
    // Parcours complet : à chaque rareté, deux échecs puis l’amélioration à la troisième touche ;
    // au légendaire, deux échecs puis le rouge à la troisième. Le joueur touche lui-même (15 touches).
    function journey() {
      if (!CHEAT_PHASES.includes(phase)) return false;
      const outcomes = [];
      for (let index = 0; index < cfg.topIndex; index += 1) outcomes.push(F, F, U);
      outcomes.push(F, F, M);
      startSandbox("Triche : parcours complet", outcomes);
      appear();
      announcer.textContent = "Triche : parcours complet, de la commune au rouge";
      return true;
    }
    function simulationTable(stats) {
      const table = el("table");
      const percent = value => `${(value * 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 3 })} %`;
      const rows = [
        ...cfg.rarities.map(rarity => [`Terminées en ${rarity.label.toLowerCase()}`, percent(stats.endingRates[rarity.id])]),
        ["Légendes obtenues", stats.legendCount.toLocaleString("fr-FR")],
        ["Légende par ouverture (mesurée)", percent(stats.legendRate)],
        ["Légende par ouverture (théorique)", percent(Core().exactLegendRate(cfg))],
        ["Clics moyens", stats.averageClicks.toLocaleString("fr-FR", { maximumFractionDigits: 2 })],
        ["Poussières moyennes", stats.averageDust.toLocaleString("fr-FR", { maximumFractionDigits: 1 })],
        ["Poussières distribuées", stats.totalDust.toLocaleString("fr-FR")],
        ...Object.entries(stats.legends).filter(([, value]) => value).sort((a, b) => b[1] - a[1]).map(([id, value]) => [E.Mythology.get(id)?.name || id, value.toLocaleString("fr-FR")])
      ];
      for (const [label, value] of rows) { const row = el("tr"); row.append(el("th", "", label), el("td", "", value)); table.append(row); }
      return table;
    }

    boot();
    frameId = requestAnimationFrame(frame);
    const instance = {
      dispose() { disposed = true; cancelAnimationFrame(frameId); observer.disconnect(); document.removeEventListener("keydown", onCheatKey); final.querySelectorAll("video").forEach(video => { video.pause(); video.removeAttribute("src"); video.load(); }); if (current === instance) current = null; },
      playScenario, cheat,
      diagnostics: () => ({ phase, rarity: scene.main.rarity, attempts: opening?.attempts ?? null, orbiters: scene.orbiters.length,
        orbitersJoining: scene.orbiters.filter(orbiter => orbiter.join).length, dustShown: Math.round(scene.dustShown), sandbox: profile.sandbox,
        finalVisible: !final.hidden, development: Boolean(dev), particles: scene.particles.length, crystal: crystal.ready, exploded: scene.exploded, trembling: scene.main.adrenaline > 0 })
    };
    current = instance;
    return instance;
  }

  function progressLabel(status) {
    if (!status.owned) return "Pas encore obtenue";
    if (status.maxed) return status.surplus ? `Niveau maximal · ${status.surplus} exemplaire${status.surplus > 1 ? "s" : ""} en réserve` : "Niveau maximal";
    return `${status.copies} exemplaire${status.copies > 1 ? "s" : ""} · encore ${status.remaining} pour le niveau ${status.level + 1}`;
  }

  // Pastille du menu principal : nombre d’étoiles à ouvrir.
  function refreshMenuBadge() {
    const badge = document.querySelector("[data-destiny-count]");
    if (!badge || !E.StarProfile) return;
    const snapshot = E.StarProfile.snapshot();
    const count = snapshot.count + (snapshot.active ? 1 : 0);
    badge.textContent = count ? String(count) : "";
    badge.hidden = !count;
    badge.setAttribute("aria-label", count ? `${count} à ouvrir` : "");
  }
  document.addEventListener("DOMContentLoaded", refreshMenuBadge);
  window.addEventListener("eredita:profile-changed", refreshMenuBadge);

  E.StarOpeningUI = Object.freeze({ mount, progressLabel, refreshMenuBadge, scenarios: scenarios.map(([id, label]) => ({ id, label })), diagnostics: () => current?.diagnostics() || null, playScenario: id => current?.playScenario(id) || false });
}());
