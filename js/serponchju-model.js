// Rendu du Serponchju (plateaux 3D, réalité mixte et 2D). La simulation (js/serponchju.js) donne la position, le cap
// (heading) et le compte de bonds (hops) ; ici on anime le corps (bond, tangage, étirement, regard au repos) et les
// particules : paillettes semées par l'assiette (traînée), poussière à chaque atterrissage, éclats quand il est
// touché, gerbe et anneau au gain. Ajout du concepteur du 1er décembre 2026.
(function () {
  "use strict";
  const E = window.Eredita;
  const config = () => E.Config.serponchju.visual;
  const TAU = Math.PI * 2;
  const actors = new Map(), bursts = new Map();
  let THREE, template, loading, error, sparkTexture, blobTexture;
  let world = null, latest = null, place = null, glitter = null, dust = null, lastTick = null, epoch, viewer = null;
  // Sous le brouillard d'I Lacramanti, l'adversaire ne voit pas ce qui se trouve dans le territoire embrumé.
  const hidden = (state, point, who = viewer) => Boolean(E.MythologyEffects?.pointHidden?.(state, who, point));
  const palettes = {};

  function init(three) {
    if (loading) return loading;
    THREE = three;
    const cfg = config();
    loading = import("./vendor/GLTFLoader.js").then(async ({ GLTFLoader }) => {
      const asset = await new GLTFLoader().loadAsync(new URL(cfg.src, document.baseURI).href);
      const bounds = new THREE.Box3().setFromObject(asset.scene);
      const size = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3());
      if (!(size.x > 0)) throw new Error("Modèle du Serponchju vide");
      const scale = cfg.length / size.x;
      asset.scene.scale.setScalar(scale);
      asset.scene.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
      asset.scene.traverse(part => {
        if (!part.isMesh) return;
        part.castShadow = true;
        part.userData.sharedGeometry = true;
        for (const material of [].concat(part.material)) material.userData.shared = true;
      });
      template = asset.scene;
      return true;
    }).catch(reason => { error = String(reason); return false; });
    return loading;
  }

  function dispose(object) {
    object.removeFromParent();
    object.traverse(part => {
      if (!part.userData.sharedGeometry) part.geometry?.dispose();
      for (const material of [].concat(part.material || [])) {
        if (!material.userData.shared) material.dispose();
      }
    });
  }

  function fallback() {
    const group = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({ color: 0x67432a, roughness: 0.95 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), material);
    body.position.y = 0.075;
    body.scale.set(0.18, 0.067, 0.057);
    const head = body.clone();
    head.position.set(config().head[0], 0.135, 0);
    head.scale.set(0.063, 0.057, 0.054);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.012, 16),
      new THREE.MeshStandardMaterial({ color: config().gold, metalness: 0.6, roughness: 0.35 }));
    plate.position.set(config().head[0], 0.184, 0);
    group.add(body, head, plate);
    return group;
  }

  function star() {
    const cfg = config(), shape = new THREE.Shape();
    for (let i = 0; i < 8; i++) {
      const angle = Math.PI / 2 + i * Math.PI / 4;
      const r = i % 2 === 0 ? cfg.starRadius : cfg.starRadius * 0.30;
      const x = Math.cos(angle) * r, y = Math.sin(angle) * r;
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    shape.closePath();
    const geometry = new THREE.ShapeGeometry(shape);
    const material = new THREE.MeshBasicMaterial({ color: cfg.white, side: THREE.DoubleSide });
    const first = new THREE.Mesh(geometry, material);
    const second = first.clone();
    second.rotation.y = Math.PI / 2;
    const emblem = new THREE.Group();
    emblem.name = "serponchju-destiny-star";
    emblem.position.fromArray(cfg.head);
    emblem.add(first, second);
    return emblem;
  }

  // ── Textures et teintes ───────────────────────────────────────────────────────────────────────────────────────
  function canvasTexture(draw) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    draw(canvas.getContext("2d"));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }
  // Paillette : cœur lumineux et quatre branches fines.
  function sparkMap() {
    return sparkTexture ||= canvasTexture(ctx => {
      const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      glow.addColorStop(0, "rgba(255,255,255,1)");
      glow.addColorStop(0.18, "rgba(255,255,255,0.9)");
      glow.addColorStop(0.45, "rgba(255,255,255,0.22)");
      glow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      [[32, 1], [35, 29], [63, 32], [35, 35], [32, 63], [29, 35], [1, 32], [29, 29]]
        .forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.fill();
    });
  }
  // Tache douce : poussière et halo de l'assiette.
  function blobMap() {
    return blobTexture ||= canvasTexture(ctx => {
      const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, "rgba(255,255,255,1)");
      gradient.addColorStop(0.5, "rgba(255,255,255,0.45)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 64, 64);
    });
  }
  function palette(white) {
    const key = white ? "white" : "gold";
    return palettes[key] ||= config()[white ? "whiteShades" : "goldShades"].map(hex => new THREE.Color(hex));
  }

  // ── Systèmes de particules : un seul tirage par système, taille et opacité par particule ──────────────────────
  function system(name, capacity, additive) {
    const geometry = new THREE.BufferGeometry();
    const attribute = size => new THREE.BufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", attribute(3));
    geometry.setAttribute("color", attribute(4));
    geometry.setAttribute("particleSize", attribute(1));
    geometry.setDrawRange(0, 0);
    // Les paillettes émettent leur propre lumière : pas d'étalonnage, qui les ternirait.
    const material = new THREE.PointsMaterial({ size: 1, map: additive ? sparkMap() : blobMap(), vertexColors: true,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: !additive });
    material.onBeforeCompile = shader => {
      shader.vertexShader = "attribute float particleSize;\n" + shader.vertexShader.replace("gl_PointSize = size;", "gl_PointSize = size * particleSize;");
    };
    material.customProgramCacheKey = () => "serponchju-particles";
    const points = new THREE.Points(geometry, material);
    points.name = name;
    points.frustumCulled = false;
    points.renderOrder = 3;
    points.userData.particles = [];
    points.userData.capacity = capacity;
    return points;
  }

  function write(points, list) {
    const { position, color, particleSize } = points.geometry.attributes;
    list.forEach((p, i) => {
      position.setXYZ(i, p.x, p.y, p.z);
      color.setXYZW(i, p.color.r, p.color.g, p.color.b, p.alpha);
      particleSize.setX(i, p.size);
    });
    points.geometry.setDrawRange(0, list.length);
    position.needsUpdate = color.needsUpdate = particleSize.needsUpdate = true;
  }

  function emit(points, particle) {
    const list = points?.userData.particles;
    if (!list || list.length >= points.userData.capacity) return;
    list.push(Object.assign({ age: 0, vx: 0, vy: 0, vz: 0, gravity: 0, drag: 0, grow: 0, twinkle: 0, seed: Math.random() * TAU,
      fadeIn: 0.1, floor: config().ground - 0.005, alpha: 1, base: 1 }, particle));
  }

  function step(points, dt) {
    const list = points.userData.particles;
    let alive = 0;
    for (const p of list) {
      p.age += dt;
      if (p.age >= p.life) continue;
      const drag = Math.exp(-p.drag * dt);
      p.vx *= drag; p.vz *= drag; p.vy = p.vy * drag - p.gravity * dt;
      p.x += p.vx * dt; p.z += p.vz * dt; p.y = Math.max(p.floor, p.y + p.vy * dt);
      const k = p.age / p.life;
      const twinkle = p.twinkle ? 0.65 + 0.35 * Math.sin(p.seed + p.age * p.twinkle) : 1;
      p.alpha = p.base * Math.min(1, k / p.fadeIn) * (1 - k * k) * twinkle;
      p.size = p.size0 * (1 + p.grow * k);
      list[alive++] = p;
    }
    list.length = alive;
    write(points, list);
  }

  function systems() {
    if (!world) return;
    const cfg = config();
    if (!glitter) { glitter = system("serponchju-glitter", cfg.glitterCapacity, true); world.add(glitter); }
    if (!dust) { dust = system("serponchju-dust", cfg.dustCapacity, false); world.add(dust); }
  }
  function clearParticles() {
    for (const points of [glitter, dust]) if (points) dispose(points);
    glitter = dust = null;
  }

  const between = (low, high) => low + Math.random() * (high - low);
  function spark(x, y, z, white, extra = {}) {
    const shades = palette(white), size = extra.size ?? config().sparkSize * between(0.65, 1.35);
    emit(glitter, { x, y, z, color: shades[Math.random() < 0.6 ? 0 : Math.random() < 0.6 ? 1 : 2], size0: size, size,
      life: between(0.7, 1.6), twinkle: between(9, 22), ...extra });
  }

  // ── Corps : orientation, bond, regard ─────────────────────────────────────────────────────────────────────────
  // Le modèle a la tête vers -x : un cap (atan2(dz, dx)) donne une rotation π − cap.
  const yawOf = heading => Math.PI - (Number.isFinite(heading) ? heading : Math.PI / 2);
  const wrap = angle => ((angle + Math.PI) % TAU + TAU) % TAU - Math.PI;

  function glow(white) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: blobMap(), color: white ? config().white : config().gold,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6, toneMapped: false }));
    sprite.name = "serponchju-glow";
    sprite.userData.sharedGeometry = true; // géométrie commune à tous les sprites de Three.js
    sprite.position.fromArray(config().head).y += 0.03;
    sprite.scale.setScalar(0.17);
    return sprite;
  }
  // Petites paillettes qui tournent autour de l'assiette et suivent l'animal.
  function halo(white) {
    const points = system(white ? "serponchju-sparkles-white" : "serponchju-sparkles-gold", config().sparkCount, true);
    const shades = palette(white);
    points.userData.particles = Array.from({ length: config().sparkCount }, (_, i) => ({ x: 0, y: 0, z: 0, alpha: 0,
      color: shades[i % shades.length], size: 0, size0: config().sparkSize * (0.6 + (i % 4) * 0.13), seed: i * 2.39996 }));
    return points;
  }
  function animateHalo(points, time) {
    const cfg = config(), [hx, hy, hz] = cfg.head;
    points.userData.particles.forEach((p, i, all) => {
      const turn = p.seed + time * (1.4 + (i % 3) * 0.35), rise = (i / all.length + time * 0.35) % 1;
      const radius = 0.05 + cfg.sparkRadius * 0.25 * (i % 3 + 1) / 3;
      p.x = hx + Math.cos(turn) * radius; p.z = hz + Math.sin(turn) * radius; p.y = hy + 0.01 + rise * 0.14;
      p.alpha = (0.4 + 0.6 * (1 - rise)) * (0.6 + 0.4 * Math.sin(p.seed * 3 + time * 11));
      p.size = p.size0;
    });
    write(points, points.userData.particles);
  }
  function ring() {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.245, 48), new THREE.MeshBasicMaterial({ color: config().gold,
      transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    mesh.name = "serponchju-target-ring";
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.012;
    mesh.visible = false;
    return mesh;
  }

  function createActor(state, animal) {
    const white = animal.variant === "destiny";
    const actor = new THREE.Group();
    actor.name = "serponchju";
    actor.userData = { epoch: state.reinforcementEpoch, loaded: Boolean(template), variant: animal.variant, id: animal.id,
      placed: false, hops: animal.hops || 0, landed: Math.floor(animal.hops || 0), yaw: yawOf(animal.heading),
      hp: animal.hp, squash: 0, idle: 0, carry: 0, flash: 0 };
    const turn = new THREE.Group(), body = new THREE.Group();
    turn.name = "serponchju-turn"; body.name = "serponchju-body";
    body.add(template ? template.clone(true) : fallback());
    if (white) body.add(star());
    body.add(glow(white), halo(white));
    turn.add(body);
    actor.add(turn, ring());
    return actor;
  }

  function pose(actor, animal, dt, time) {
    const cfg = config(), ud = actor.userData, target = place(animal);
    const [turn, marker] = actor.children, body = turn.children[0];
    const follow = 1 - Math.exp(-dt * 18);
    // Position et bonds suivent la simulation, lissés (les instantanés réseau arrivent à 10 Hz).
    if (!ud.placed || Math.hypot(target.x - actor.position.x, target.z - actor.position.z) > 0.6) {
      actor.position.set(target.x, cfg.ground, target.z);
      ud.hops = animal.hops || 0; ud.landed = Math.floor(ud.hops + 1e-6); ud.yaw = yawOf(animal.heading); ud.placed = true;
    } else {
      actor.position.x += (target.x - actor.position.x) * follow;
      actor.position.z += (target.z - actor.position.z) * follow;
      const goal = animal.hops || 0;
      ud.hops = Math.abs(goal - ud.hops) > 2 ? goal : ud.hops + (goal - ud.hops) * follow;
    }
    const moving = Boolean(animal.route) && !(animal.rest > 0);
    const phase = ud.hops - Math.floor(ud.hops), air = Math.sin(Math.PI * phase);
    const landed = Math.floor(ud.hops + 1e-6);
    if (landed > ud.landed) { ud.landed = landed; ud.squash = 1; if (dt > 0) dustPuff(actor); }
    ud.squash = Math.max(0, ud.squash - dt * 7);
    ud.idle += ((moving ? 0 : 1) - ud.idle) * (1 - Math.exp(-dt * 4));
    ud.yaw += wrap(yawOf(animal.heading) - ud.yaw) * (1 - Math.exp(-dt * 10));
    // Au repos, il se dresse un peu et regarde autour de lui.
    const look = ud.idle * 0.38 * Math.sin(time * 1.3 + animal.id * 1.7);
    turn.rotation.y = ud.yaw + look;
    // Bond : nez levé à l'envol, piqué à l'atterrissage ; l'arrière ne s'enfonce pas dans le sol.
    body.rotation.z = -cfg.hopPitch * Math.sin(TAU * phase) - ud.idle * 0.12;
    body.position.y = cfg.hopHeight * air + cfg.length / 2 * Math.abs(Math.sin(body.rotation.z));
    const stretch = cfg.hopStretch * air, breath = ud.idle * 0.018 * Math.sin(time * 6 + animal.id);
    body.scale.set(1 + stretch + 0.07 * ud.squash, 1 - stretch * 0.6 - 0.13 * ud.squash + breath, 1 + 0.05 * ud.squash);
    const emblem = body.getObjectByName("serponchju-destiny-star");
    if (emblem) emblem.rotation.y = time * 1.4;
    // Touché : éclats et éclair de l'assiette.
    if (animal.hp < ud.hp && dt >= 0) { burstHit(actor, animal); ud.flash = 1; }
    ud.hp = animal.hp;
    ud.flash = Math.max(0, ud.flash - dt * 4);
    const aura = body.getObjectByName("serponchju-glow");
    aura.material.opacity = 0.55 + 0.2 * Math.sin(time * 3.2 + animal.id) + 0.4 * ud.flash;
    aura.scale.setScalar(0.2 * (1 + 0.12 * Math.sin(time * 3.2 + animal.id) + 0.6 * ud.flash));
    animateHalo(body.getObjectByName(ud.variant === "destiny" ? "serponchju-sparkles-white" : "serponchju-sparkles-gold"), time);
    // Paillettes semées par l'assiette : une traînée quand il court, quelques-unes au repos.
    ud.carry += (moving ? cfg.glitterRate : cfg.restGlitterRate) * dt;
    const c = Math.cos(turn.rotation.y), s = Math.sin(turn.rotation.y), [hx, hy, hz] = cfg.head;
    for (; ud.carry >= 1; ud.carry--) {
      const tail = Math.random() < 0.3, lx = tail ? 0.14 : hx, ly = tail ? 0.07 : hy + 0.02, lz = tail ? 0 : hz;
      spark(actor.position.x + lx * c + lz * s + between(-0.03, 0.03), cfg.ground + body.position.y + ly,
        actor.position.z - lx * s + lz * c + between(-0.03, 0.03), ud.variant === "destiny",
        { vx: between(-0.04, 0.04), vy: between(0.03, 0.12), vz: between(-0.04, 0.04), gravity: 0.05, drag: 1.2 });
    }
    actor.visible = !hidden(latest, animal);
    // Cible du glisser-déposer : anneau pulsé sous l'animal.
    marker.visible = E.ResidentDrag?.result?.serponchjuId === animal.id;
    if (marker.visible) marker.scale.setScalar(1 + 0.1 * Math.sin(time * 8));
  }

  function dustPuff(actor) {
    const cfg = config();
    for (let i = 0; i < cfg.dustCount; i++) {
      const angle = between(0, TAU), speed = between(0.12, 0.28), size = cfg.sparkSize * between(1.4, 2.1);
      emit(dust, { x: actor.position.x + Math.cos(angle) * 0.05, y: cfg.ground + 0.01, z: actor.position.z + Math.sin(angle) * 0.05,
        vx: Math.cos(angle) * speed, vy: between(0.04, 0.1), vz: Math.sin(angle) * speed, gravity: 0.25, drag: 3.5,
        life: between(0.45, 0.75), size0: size, size, grow: 1.2, base: 0.45, fadeIn: 0.05, color: new THREE.Color(cfg.dust) });
    }
  }

  function burstHit(actor, animal) {
    const cfg = config();
    for (let i = 0; i < cfg.hitCount; i++) {
      const angle = between(0, TAU), speed = between(0.3, 0.6);
      spark(actor.position.x, cfg.ground + 0.1, actor.position.z, animal.variant === "destiny",
        { vx: Math.cos(angle) * speed, vy: between(0.2, 0.55), vz: Math.sin(angle) * speed, gravity: 0.9, drag: 1.5,
          life: between(0.35, 0.6), twinkle: 0, size: cfg.sparkSize * between(0.8, 1.2) });
    }
  }

  // ── Gain : gerbe de paillettes, éclats d'or plus gros et anneau qui s'élargit ───────────────────────────────────
  function createBurst(state, reward) {
    const cfg = config(), white = reward.kind === "destiny", { x, z } = place(reward);
    const group = new THREE.Group();
    group.name = white ? "serponchju-burst-white" : "serponchju-burst-gold";
    group.userData.epoch = state.reinforcementEpoch;
    group.userData.reward = reward;
    group.position.set(x, cfg.ground, z);
    const shockwave = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), new THREE.MeshBasicMaterial({ color: white ? cfg.white : cfg.gold,
      transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
    shockwave.name = "serponchju-burst-ring";
    shockwave.rotation.x = -Math.PI / 2;
    shockwave.position.y = 0.02;
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkMap(), color: white ? cfg.white : cfg.gold,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    flash.name = "serponchju-burst-flash";
    flash.userData.sharedGeometry = true;
    flash.position.y = 0.2;
    group.add(shockwave, flash);
    // La gerbe n'apparaît qu'au moment du gain (pas pour un gain déjà ancien, par exemple en rejoignant la partie).
    if (state.elapsed - reward.elapsed < 0.3) {
      for (let i = 0; i < cfg.burstCount + cfg.coinCount; i++) {
        const coin = i >= cfg.burstCount, angle = between(0, TAU), out = between(0.1, coin ? 0.3 : 0.45);
        spark(x, cfg.ground + 0.12, z, white, { vx: Math.cos(angle) * out, vy: between(coin ? 0.7 : 0.45, coin ? 1.1 : 1), vz: Math.sin(angle) * out,
          gravity: 1.6, drag: 0.6, life: between(1, 1.6), size: cfg.sparkSize * (coin ? between(1.8, 2.4) : between(0.8, 1.5)),
          twinkle: coin ? between(14, 24) : between(6, 16) });
      }
    }
    return group;
  }
  function animateBurst(group, state) {
    const t = Math.max(0, Math.min(1, (state.elapsed - group.userData.reward.elapsed) / E.Config.serponchju.burstDuration));
    const [shockwave, flash] = group.children, opening = 1 - (1 - Math.min(1, t / 0.45)) ** 3;
    shockwave.scale.setScalar(0.08 + (config().ringRadius - 0.08) * opening);
    shockwave.material.opacity = 0.75 * (1 - t) ** 1.5;
    flash.scale.setScalar(0.25 + 0.55 * Math.sin(Math.min(1, t / 0.35) * Math.PI));
    flash.material.opacity = Math.max(0, 1 - t / 0.35);
  }

  // ── Synchronisation (70 ms) et animation (chaque image) ─────────────────────────────────────────────────────────
  function sync(state, worldGroup, pointFor, three, viewerId = null) {
    const animals = state.serponchjus || [];
    const rewards = E.Serponchju.visibleRewards(state);
    latest = state; place = pointFor; viewer = viewerId;
    // Nouvelle partie ou retour au menu : plus aucune particule de la précédente.
    if (world !== worldGroup || epoch !== state.reinforcementEpoch || (state.phase !== "running" && !animals.length)) clearParticles();
    world = worldGroup; epoch = state.reinforcementEpoch;
    if (!animals.length && !rewards.length && !actors.size && !bursts.size) return;
    if (!loading) init(three);
    const alive = new Set(animals.map(animal => animal.id));
    for (const [id, actor] of actors) {
      if (alive.has(id) && actor.userData.epoch === state.reinforcementEpoch && actor.userData.loaded === Boolean(template)) continue;
      dispose(actor); actors.delete(id);
    }
    if (animals.length || rewards.length) systems();
    for (const animal of animals) {
      if (actors.has(animal.id)) continue;
      const actor = createActor(state, animal);
      actors.set(animal.id, actor); world.add(actor);
      pose(actor, animal, 0, state.elapsed);
    }
    const active = new Set(rewards.map(reward => reward.id));
    for (const [id, group] of bursts) {
      if (active.has(id) && group.userData.epoch === state.reinforcementEpoch) continue;
      dispose(group); bursts.delete(id);
    }
    for (const reward of rewards) {
      if (bursts.has(reward.id)) continue;
      const group = createBurst(state, reward);
      bursts.set(reward.id, group); world.add(group);
      animateBurst(group, state);
    }
  }

  // La taille d'un point ne suit pas l'échelle de ses parents : en réalité mixte, le plateau posé sur la table est
  // réduit (environ 8 %), les paillettes le sont d'autant.
  let worldScale = 1;
  function fitSizes() {
    worldScale = world?.getWorldScale(new THREE.Vector3()).x || 1;
    for (const points of [glitter, dust]) if (points) points.material.size = worldScale;
    for (const actor of actors.values()) {
      const halo = actor.getObjectByName(actor.userData.variant === "destiny" ? "serponchju-sparkles-white" : "serponchju-sparkles-gold");
      if (halo) halo.material.size = worldScale;
    }
  }

  function tick() {
    const now = performance.now(), real = lastTick === null ? 0 : Math.min(0.1, (now - lastTick) / 1000);
    lastTick = now;
    const state = latest;
    if (!state || !place || (!actors.size && !bursts.size && !glitter && !dust)) return;
    fitSizes();
    const dt = state.phase === "running" && !state.paused ? real : 0;
    const animals = new Map((state.serponchjus || []).map(animal => [animal.id, animal]));
    for (const [id, actor] of actors) {
      const animal = animals.get(id);
      if (animal) pose(actor, animal, dt, state.elapsed);
    }
    for (const group of bursts.values()) { animateBurst(group, state); group.visible = !hidden(state, group.userData.reward); }
    for (const points of [glitter, dust]) if (points) step(points, dt);
    // Plus d'animal ni de particule : les systèmes sont libérés.
    if (!actors.size && !bursts.size && !glitter?.userData.particles.length && !dust?.userData.particles.length) clearParticles();
  }

  // Glisser-déposer (plateau 3D) : Serponchju le plus proche du curseur, à l'écran.
  function pick(camera, rect, clientX, clientY) {
    if (!THREE || !camera) return null;
    let best = null, nearest = Infinity;
    const center = new THREE.Vector3(), side = new THREE.Vector3();
    const screen = v => [rect.left + (v.x + 1) / 2 * rect.width, rect.top + (1 - v.y) / 2 * rect.height];
    for (const [id, actor] of actors) {
      if (!actor.visible) continue;
      actor.updateWorldMatrix(true, false);
      actor.localToWorld(center.set(0, 0.1, 0)).project(camera);
      actor.localToWorld(side.set(config().length * 0.6, 0.1, 0)).project(camera);
      if (center.z > 1) continue;
      const [cx, cy] = screen(center), [sx, sy] = screen(side);
      const distance = Math.hypot(clientX - cx, clientY - cy), radius = Math.max(26, Math.hypot(sx - cx, sy - cy));
      if (distance <= radius && distance < nearest) { best = id; nearest = distance; }
    }
    return best;
  }

  // ── Plateau 2D : même bond (sprite), traînée de paillettes, poussière, cible ───────────────────────────────────
  function html(state, regionCount, viewerId = null) {
    const cfg = config(), targeted = E.ResidentDrag?.result?.serponchjuId ?? null;
    function pointStyle(point) {
      const projection = E.Config.boardProjection;
      const left = (point.lanePosition + 0.5 + point.terrainOffset / E.Config.board.laneSpacing) / regionCount * 100;
      const top = (E.Board.combatZ(point.position) - projection.originZ) / projection.positionScale;
      return `left:${left}%;top:${top}%`;
    }
    const fleck = (dx, dy, opacity, size = 8) =>
      `<i aria-hidden="true" style="left:calc(50% + ${dx.toFixed(1)}px);top:calc(50% + ${dy.toFixed(1)}px);opacity:${opacity.toFixed(2)};font-size:${size}px">✦</i>`;
    function glitter(animal, moving) {
      const ux = Math.cos(animal.heading ?? 0), uy = Math.sin(animal.heading ?? 0);
      return Array.from({ length: 7 }, (_, index) => {
        const phase = (state.elapsed * 0.9 + index / 7) % 1;
        if (moving) {
          // Derrière lui, le long de sa course ; les paillettes montent et s'éteignent.
          const back = 9 + index * 5.5 + phase * 6, wobble = Math.sin(index * 2.1 + state.elapsed * 3) * 4;
          return fleck(-ux * back - uy * wobble, -uy * back + ux * wobble - 8 - phase * 10, (1 - index / 8) * (1 - phase * 0.6), 6 + (index % 3) * 2);
        }
        const angle = index * 2.4 + state.elapsed * 1.6;
        return fleck(Math.cos(angle) * 12 - 9, Math.sin(angle) * 6 - 12 - phase * 10, 1 - phase * 0.7, 6 + (index % 2) * 3);
      }).join("");
    }
    const animals = (state.serponchjus || []).filter(animal => !hidden(state, animal, viewerId)).map(animal => {
      const rare = animal.variant === "destiny";
      const label = rare ? "Serponchju étoilé" : "Serponchju";
      const moving = Boolean(animal.route) && !(animal.rest > 0);
      const phase = (animal.hops || 0) - Math.floor(animal.hops || 0), air = Math.sin(Math.PI * phase);
      // Le dessin regarde vers la gauche : retourné quand il court vers la droite de l'écran.
      const facing = Math.cos(animal.heading ?? 0) > 0 ? -1 : 1;
      const tilt = facing * cfg.hopPitch * 57.3 * Math.sin(TAU * phase);
      const stretch = cfg.hopStretch * air;
      const body = `<span class="serponchju-body" style="transform:translateY(${(-cfg.hop2D * air).toFixed(1)}px) rotate(${tilt.toFixed(1)}deg) scale(${(facing * (1 + stretch)).toFixed(3)},${(1 - stretch * 0.6).toFixed(3)})">` +
        `<img src="${cfg.sprite}" alt="">${rare ? '<span aria-hidden="true" class="serponchju-map-star">✦</span>' : ''}</span>`;
      const puffs = moving && phase < 0.3 ? [-1, 0, 1].map(side =>
        `<b aria-hidden="true" class="serponchju-dust" style="left:calc(50% + ${(side * (6 + phase * 30)).toFixed(1)}px);opacity:${(0.55 * (1 - phase / 0.3)).toFixed(2)};transform:translate(-50%,-50%) scale(${(1 + phase * 3).toFixed(2)})"></b>`).join("") : "";
      return `<div class="serponchju-map ${rare ? "serponchju-white" : ""} ${targeted === animal.id ? "is-targeted" : ""}" data-serponchju="${animal.id}" style="${pointStyle(animal)}" role="img" aria-label="${label} · ${Math.ceil(animal.hp)} PV">
        ${glitter(animal, moving)}${puffs}${body}
      </div>`;
    });
    const rewards = E.Serponchju.visibleRewards(state).filter(reward => !hidden(state, reward, viewerId)).map(reward => {
      const burst = (state.elapsed - reward.elapsed) / E.Config.serponchju.burstDuration;
      const flecks = Array.from({ length: 12 }, (_, index) => {
        const angle = index * TAU / 12 + index * 0.3, reach = 8 + burst * (28 + (index % 3) * 10);
        return fleck(Math.cos(angle) * reach, Math.sin(angle) * reach * 0.8 - burst * 18 + burst * burst * 22, 1 - burst, 7 + (index % 3) * 3);
      }).join("");
      return `<div class="serponchju-map serponchju-burst ${reward.kind === "destiny" ? "serponchju-white" : ""}" style="${pointStyle(reward)};--burst:${burst.toFixed(3)}" aria-hidden="true">${flecks}</div>`;
    });
    return animals.concat(rewards).join("");
  }

  E.SerponchjuModel = { sync, tick, pick, html, get ready() { return Boolean(template); }, get error() { return error; } };
}());
