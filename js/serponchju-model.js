(function () {
  "use strict";
  const E = window.Eredita;
  const config = () => E.Config.serponchju.visual;
  const actors = new Map(), bursts = new Map();
  let THREE, template, loading, error, sparkTexture;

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

  function texture() {
    if (sparkTexture) return sparkTexture;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.30, "rgba(255,255,255,0.82)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    [[16, 1], [18, 14], [31, 16], [18, 18], [16, 31], [14, 18], [1, 16], [14, 14]]
      .forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.fill();
    sparkTexture = new THREE.CanvasTexture(canvas);
    return sparkTexture;
  }

  function sparkles(white) {
    const cfg = config(), geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(cfg.sparkCount * 3), 3));
    const particles = new THREE.Points(geometry, new THREE.PointsMaterial({
      color: white ? cfg.white : cfg.gold, map: texture(),
      size: cfg.sparkSize, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending
    }));
    particles.name = white ? "serponchju-sparkles-white" : "serponchju-sparkles-gold";
    particles.frustumCulled = false;
    return particles;
  }

  function animateSparkles(particles, time, burst = null) {
    const cfg = config(), positions = particles.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const fraction = (i / positions.count + time * 0.44) % 1;
      const angle = i * 2.39996 + time * 1.8;
      const radius = cfg.sparkRadius * (burst === null ? 0.3 + fraction * 0.8 : 0.2 + burst * 2) * (i % 3 + 2) / 4;
      const height = burst === null ? 0.07 + fraction * 0.28 : 0.10 + Math.sin(burst * Math.PI * 0.8) * (0.20 + fraction * 0.32);
      positions.setXYZ(i, Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    }
    positions.needsUpdate = true;
    particles.material.opacity = burst === null ? 0.85 : Math.max(0, 1 - burst);
  }

  function sync(state, world, pointFor, three) {
    const animals = state.serponchjus || [];
    const rewards = E.Serponchju.visibleRewards(state);
    if (!animals.length && !rewards.length && !actors.size && !bursts.size) return;
    if (!loading) init(three);
    const alive = new Set(animals.map(animal => animal.id));
    for (const [id, actor] of actors) {
      if (alive.has(id) && actor.userData.epoch === state.reinforcementEpoch && actor.userData.loaded === Boolean(template)) continue;
      dispose(actor); actors.delete(id);
    }
    for (const animal of animals) {
      let actor = actors.get(animal.id);
      if (!actor) {
        actor = new THREE.Group();
        actor.name = "serponchju";
        actor.userData.epoch = state.reinforcementEpoch;
        actor.userData.loaded = Boolean(template);
        actor.userData.variant = animal.variant;
        const figure = new THREE.Group();
        figure.add(template ? template.clone(true) : fallback());
        if (animal.variant === "destiny") figure.add(star());
        actor.add(figure, sparkles(animal.variant === "destiny"));
        actors.set(animal.id, actor); world.add(actor);
      }
      const { x, z } = pointFor(animal);
      actor.position.set(x, config().ground, z);
      const [figure, particles] = actor.children;
      figure.rotation.y = animal.direction * Math.PI / 2;
      figure.position.y = 0.015 * (1 - Math.cos(state.elapsed * 16));
      const emblem = figure.getObjectByName("serponchju-destiny-star");
      if (emblem) emblem.rotation.y = state.elapsed * 1.4;
      animateSparkles(particles, state.elapsed);
    }
    const active = new Set(rewards.map(reward => reward.id));
    for (const [id, particles] of bursts) {
      if (active.has(id) && particles.userData.epoch === state.reinforcementEpoch) continue;
      dispose(particles); bursts.delete(id);
    }
    for (const reward of rewards) {
      let particles = bursts.get(reward.id);
      if (!particles) {
        particles = sparkles(reward.kind === "destiny");
        particles.userData.epoch = state.reinforcementEpoch;
        const { x, z } = pointFor(reward);
        particles.position.set(x, config().ground, z);
        bursts.set(reward.id, particles); world.add(particles);
      }
      animateSparkles(particles, state.elapsed, (state.elapsed - reward.elapsed) / E.Config.serponchju.burstDuration);
    }
  }

  function html(state, regionCount) {
    function pointStyle(point) {
      const projection = E.Config.boardProjection;
      const left = (point.lanePosition + 0.5 + point.terrainOffset / E.Config.board.laneSpacing) / regionCount * 100;
      const top = (E.Board.combatZ(point.position) - projection.originZ) / projection.positionScale;
      return `left:${left}%;top:${top}%`;
    }
    function flecks(burst = 0) {
      return Array.from({ length: 6 }, (_, index) => {
        const phase = (state.elapsed * 0.6 + index / 6) % 1;
        const angle = index * 2.4 + state.elapsed;
        const dx = Math.cos(angle) * (15 + burst * 32), dy = Math.sin(angle) * (12 + burst * 30) - phase * 14;
        return `<i aria-hidden="true" style="left:calc(50% + ${dx}px);top:calc(50% + ${dy}px);opacity:${(1 - phase * 0.55) * (1 - burst)}">✦</i>`;
      }).join("");
    }
    const animals = (state.serponchjus || []).map(animal => {
      const rare = animal.variant === "destiny";
      const label = rare ? "Serponchju étoilé" : "Serponchju";
      return `<div class="serponchju-map ${rare ? "serponchju-white" : ""}" data-serponchju="${animal.id}" style="${pointStyle(animal)}" role="img" aria-label="${label} · ${Math.ceil(animal.hp)} PV">
        <img src="${config().sprite}" alt="">${rare ? '<span aria-hidden="true" class="serponchju-map-star">✦</span>' : ''}${flecks()}
      </div>`;
    });
    const rewards = E.Serponchju.visibleRewards(state).map(reward => {
      const burst = (state.elapsed - reward.elapsed) / E.Config.serponchju.burstDuration;
      return `<div class="serponchju-map serponchju-burst ${reward.kind === "destiny" ? "serponchju-white" : ""}" style="${pointStyle(reward)}" aria-hidden="true">${flecks(burst)}</div>`;
    });
    return animals.concat(rewards).join("");
  }

  E.SerponchjuModel = { sync, html, get ready() { return Boolean(template); }, get error() { return error; } };
}());
