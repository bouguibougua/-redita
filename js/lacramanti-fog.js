// Rendu 3D (PC et réalité mixte) du brouillard d'I Lacramanti et de la purification de A Signadora
// (décisions du concepteur du 2 décembre 2026). Les règles sont dans js/mythology-effects.js : player.fogUntil,
// player.fogStartedAt et state.mythology.cleanses ; ici, seulement l'image.
//
// Brouillard : nuages en sprites au-dessus de chaque région du camp qui l'a lancé, plus un voile au sol. Vu par
// l'adversaire, il est presque opaque et affiche le temps restant ; vu par son camp, c'est une brume légère.
// Purification : un anneau doré s'élargit sur chaque région du camp de la Signadora, avec des paillettes qui montent.
(function () {
  "use strict";
  const E = window.Eredita;
  const fogCfg = () => E.Config.lacramantiFog;
  const cleanseCfg = () => E.Config.signadoraCleanse;
  const fogs = new Map(), cleanses = new Map();
  let THREE = null, world = null, latest = null, cloudMaps = null, veilMap = null, sparkMap = null, lastTick = null, clock = 0;

  // Petit générateur pseudo-aléatoire : chaque région garde la même forme de brouillard d'une image à l'autre.
  function seeded(seed) {
    let value = seed >>> 0 || 1;
    return () => { value = (value * 1664525 + 1013904223) >>> 0; return value / 4294967296; };
  }
  function canvasTexture(size, draw) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    draw(canvas.getContext("2d"), size);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }
  // Trois formes de nuage : des taches douces superposées, bords effacés.
  function clouds() {
    return cloudMaps ||= [11, 23, 37].map(seed => canvasTexture(128, (ctx, size) => {
      const random = seeded(seed);
      for (let i = 0; i < 9; i++) {
        const x = size * (0.28 + random() * 0.44), y = size * (0.3 + random() * 0.4), r = size * (0.16 + random() * 0.2);
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
        gradient.addColorStop(0, "rgba(255,255,255,0.55)");
        gradient.addColorStop(0.6, "rgba(255,255,255,0.22)");
        gradient.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, size, size);
      }
    }));
  }
  // Brume marbrée qui se répète sur toute la région et dérive lentement (voile au sol vu par l'adversaire).
  function veil() {
    if (veilMap) return veilMap;
    veilMap = canvasTexture(256, (ctx, size) => {
      const random = seeded(71);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 46; i++) {
        const x = random() * size, y = random() * size, r = size * (0.08 + random() * 0.16), alpha = 0.25 + random() * 0.45;
        for (const [dx, dy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) { // raccord sans couture
          const gradient = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
          gradient.addColorStop(0, `rgba(255,255,255,${alpha})`);
          gradient.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = gradient;
          ctx.fillRect(0, 0, size, size);
        }
      }
    });
    veilMap.wrapS = veilMap.wrapT = THREE.RepeatWrapping;
    veilMap.repeat.set(1.4, 2.2);
    return veilMap;
  }
  function spark() {
    return sparkMap ||= canvasTexture(64, ctx => {
      const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      glow.addColorStop(0, "rgba(255,255,255,1)");
      glow.addColorStop(0.25, "rgba(255,255,255,0.75)");
      glow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 64, 64);
    });
  }
  function dispose(object) {
    object.removeFromParent();
    object.traverse(part => {
      if (!part.isSprite) part.geometry?.dispose(); // la géométrie des sprites est commune à Three.js
      for (const material of [].concat(part.material || [])) { if (material.userData.ownMap) material.map?.dispose(); material.dispose(); }
    });
  }
  const smooth = t => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };

  // ── Brouillard ─────────────────────────────────────────────────────────────────────────────────────────────
  // Opacité du brouillard d'un camp à cet instant : montée à l'invocation, disparition à la fin ou à la Signadora.
  function fogStrength(state, player) {
    if (!Number.isFinite(player.fogUntil)) return 0;
    const cfg = fogCfg(), start = Number.isFinite(player.fogStartedAt) ? player.fogStartedAt : player.fogUntil - E.Config.reinforcementPowers.lacramantiFogDuration;
    if (state.elapsed < start) return 0;
    const rising = smooth((state.elapsed - start) / cfg.fadeIn);
    return state.elapsed <= player.fogUntil ? rising : rising * (1 - smooth((state.elapsed - player.fogUntil) / cfg.fadeOut));
  }

  function label(text) {
    const canvas = document.createElement("canvas");
    canvas.width = 512; canvas.height = 96;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false });
    material.userData.ownMap = true;
    const sprite = new THREE.Sprite(material);
    sprite.name = "lacramanti-fog-label";
    sprite.scale.set(1.6, 0.3, 1);
    sprite.renderOrder = 12;
    sprite.userData.text = null;
    sprite.userData.write = value => {
      if (sprite.userData.text === value) return;
      sprite.userData.text = value;
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "rgba(20,28,32,0.72)";
      ctx.beginPath(); ctx.roundRect(8, 10, 496, 76, 38); ctx.fill();
      ctx.font = "600 38px Georgia, serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = "#e8f1f2"; ctx.fillText(value, 256, 50);
      texture.needsUpdate = true;
    };
    sprite.userData.write(text);
    return sprite;
  }

  function createFog(region, enemyView) {
    const cfg = fogCfg(), random = seeded(region.lane * 97 + (region.owner === "red" ? 7 : 53));
    const group = new THREE.Group();
    group.name = "lacramanti-fog";
    group.userData = { owner: region.owner, lane: region.lane, enemyView, clouds: [] };
    const materials = clouds().map(map => {
      const material = new THREE.SpriteMaterial({ map, color: cfg.color, transparent: true, depthWrite: false, opacity: 0 });
      material.userData.spin = (random() - 0.5) * 0.08;
      return material;
    });
    for (let i = 0; i < cfg.cloudsPerRegion; i++) {
      const sprite = new THREE.Sprite(materials[i % materials.length]);
      const [low, high] = cfg.height, [small, large] = cfg.size;
      sprite.userData.base = [region.cx + (random() * 2 - 1) * region.hw * 0.85, low + random() * (high - low), region.cz + (random() * 2 - 1) * region.hd * 0.85];
      sprite.userData.phase = random() * Math.PI * 2;
      sprite.scale.setScalar(small + random() * (large - small));
      sprite.renderOrder = 7;
      sprite.raycast = () => {};
      sprite.position.fromArray(sprite.userData.base);
      group.add(sprite); group.userData.clouds.push(sprite);
    }
    if (enemyView) {
      // Voile au sol : rien ne transparaît entre les nuages (cultures, bâtiments bas, personnages).
      const mist = new THREE.Mesh(new THREE.PlaneGeometry(region.hw * 2, region.hd * 2), new THREE.MeshBasicMaterial({
        map: veil(), color: cfg.color, transparent: true, depthWrite: false, opacity: 0 }));
      mist.name = "lacramanti-fog-veil";
      const veilLayer = mist;
      veilLayer.rotation.x = -Math.PI / 2;
      veilLayer.position.set(region.cx, 0.32, region.cz);
      veilLayer.renderOrder = 6;
      veilLayer.raycast = () => {};
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(region.hw * 2, region.hd * 2), new THREE.MeshBasicMaterial({
        color: new THREE.Color(cfg.color).multiplyScalar(0.8), transparent: true, depthWrite: false, opacity: 0 }));
      floor.name = "lacramanti-fog-floor";
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(region.cx, 0.26, region.cz);
      floor.renderOrder = 5;
      floor.raycast = () => {};
      group.add(floor, veilLayer);
      const sign = label("Brouillard");
      sign.position.set(region.cx, 1.05, region.cz);
      group.add(sign);
    }
    return group;
  }

  function syncFog(state, regions, viewerId) {
    const wanted = new Set();
    for (const player of Object.values(state.players)) {
      if (fogStrength(state, player) <= 0) continue;
      for (const region of regions) {
        const village = player.villages[region.lane];
        if (region.owner !== player.id || !village || village.destroyed) continue;
        const enemyView = viewerId !== player.id, key = `${player.id}:${region.lane}:${enemyView}:${state.reinforcementEpoch}`;
        wanted.add(key);
        if (!fogs.has(key)) { const group = createFog(region, enemyView); fogs.set(key, group); world.add(group); }
      }
    }
    for (const [key, group] of fogs) if (!wanted.has(key)) { dispose(group); fogs.delete(key); }
  }

  function animateFog(state, delta) {
    const cfg = fogCfg();
    for (const group of fogs.values()) {
      const player = state.players[group.userData.owner];
      const strength = player ? fogStrength(state, player) : 0, opacity = strength * (group.userData.enemyView ? cfg.enemyOpacity : cfg.ownerOpacity);
      const seen = new Set();
      for (const cloud of group.userData.clouds) {
        const [x, y, z] = cloud.userData.base, phase = cloud.userData.phase;
        cloud.position.set(x + Math.sin(clock * cfg.drift * 3 + phase) * 0.18, y + Math.sin(clock * 0.6 + phase) * 0.03, z + Math.cos(clock * cfg.drift * 2 + phase) * 0.14);
        const material = cloud.material;
        if (seen.has(material)) continue;
        seen.add(material);
        material.opacity = opacity;
        material.rotation += material.userData.spin * delta;
      }
      const veil = group.getObjectByName("lacramanti-fog-veil"), floor = group.getObjectByName("lacramanti-fog-floor");
      if (veil) veil.material.opacity = strength * 0.85;
      if (floor) floor.material.opacity = strength * 0.5;
      const sign = group.getObjectByName("lacramanti-fog-label");
      if (sign) {
        const remaining = Math.max(0, Math.ceil((player?.fogUntil ?? 0) - state.elapsed));
        sign.userData.write(`Brouillard · ${remaining} s`);
        sign.material.opacity = strength;
        sign.visible = remaining > 0;
      }
    }
  }

  // ── Purification de A Signadora ──────────────────────────────────────────────────────────────────────────
  function createCleanse(region, record) {
    const cfg = cleanseCfg(), random = seeded(Math.round(record.at * 1000) + region.lane * 13);
    const group = new THREE.Group();
    group.name = "signadora-purification";
    group.userData = { record, sparks: [] };
    group.position.set(region.cx, 0.2, region.cz);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64), new THREE.MeshBasicMaterial({ color: cfg.color, transparent: true,
      opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
    ring.name = "signadora-ring";
    ring.rotation.x = -Math.PI / 2;
    ring.raycast = () => {};
    group.add(ring);
    const material = new THREE.SpriteMaterial({ map: spark(), color: cfg.color, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false });
    for (let i = 0; i < cfg.sparkCount; i++) {
      const sprite = new THREE.Sprite(material);
      sprite.userData.from = [(random() * 2 - 1) * region.hw * 0.8, (random() * 2 - 1) * region.hd * 0.8];
      sprite.userData.rise = 0.5 + random() * 0.6;
      sprite.userData.delay = random() * 0.35;
      sprite.raycast = () => {};
      group.add(sprite); group.userData.sparks.push(sprite);
    }
    return group;
  }

  function syncCleanses(state, regions) {
    const cfg = cleanseCfg(), wanted = new Set();
    for (const record of state.mythology?.cleanses || []) {
      if (!(state.elapsed >= record.at && state.elapsed - record.at < cfg.duration)) continue;
      for (const region of regions) {
        if (region.owner !== record.playerId) continue;
        const key = `${record.playerId}:${record.at}:${region.lane}:${state.reinforcementEpoch}`;
        wanted.add(key);
        if (!cleanses.has(key)) { const group = createCleanse(region, record); cleanses.set(key, group); world.add(group); }
      }
    }
    for (const [key, group] of cleanses) if (!wanted.has(key)) { dispose(group); cleanses.delete(key); }
  }

  function animateCleanses(state) {
    const cfg = cleanseCfg();
    for (const group of cleanses.values()) {
      const t = Math.max(0, Math.min(1, (state.elapsed - group.userData.record.at) / cfg.duration));
      const ring = group.getObjectByName("signadora-ring");
      ring.scale.setScalar(0.1 + (cfg.ringRadius - 0.1) * (1 - (1 - Math.min(1, t / 0.6)) ** 3));
      ring.material.opacity = 0.9 * (1 - t);
      for (const sprite of group.userData.sparks) {
        const local = Math.max(0, (t - sprite.userData.delay) / (1 - sprite.userData.delay));
        const [x, z] = sprite.userData.from;
        sprite.position.set(x, local * sprite.userData.rise, z);
        sprite.scale.setScalar(0.12 * (1 - local * 0.5));
        sprite.visible = local > 0 && local < 1;
      }
      const shared = group.userData.sparks[0]?.material; // matériau commun aux paillettes de la région
      if (shared) shared.opacity = Math.sin(Math.PI * Math.min(1, t * 1.2));
    }
  }

  // ── Entrées : synchronisation (70 ms, avec les unités) et animation (chaque image) ────────────────────────────
  function sync(state, worldGroup, regions, viewerId, three) {
    if (!state?.players) return;
    THREE ||= three;
    if (world && world !== worldGroup) clear();
    world = worldGroup; latest = state;
    syncFog(state, regions, viewerId);
    syncCleanses(state, regions);
  }
  function tick() {
    const now = performance.now(), real = lastTick === null ? 0 : Math.min(0.1, (now - lastTick) / 1000);
    lastTick = now;
    if (!latest || (!fogs.size && !cleanses.size)) return;
    const delta = latest.paused || latest.phase !== "running" ? 0 : real;
    clock += delta;
    if (veilMap) veilMap.offset.set(clock * 0.012, clock * 0.007);
    animateFog(latest, delta);
    animateCleanses(latest);
  }
  function clear() {
    for (const group of fogs.values()) dispose(group);
    for (const group of cleanses.values()) dispose(group);
    fogs.clear(); cleanses.clear();
  }

  E.LacramantiFog = { sync, tick, clear, fogStrength, get size() { return { fogs: fogs.size, cleanses: cleanses.size }; } };
}());
