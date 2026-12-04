(function () {
  "use strict";
  // Conteur 3D du narrateur (ajout du concepteur, 3 décembre 2026) : GLB assets/models/narrateur.glb produit par
  // eredita3D/scripts/create_narrator.py (berger Tripo reteint, clips Repos, Parler, Saluer, Montrer).
  // - create(THREE) : le personnage, animé d’après E.Narrator (parle tant que la voix dure, salue ou montre au début
  //   des répliques qui le demandent) ; utilisé debout près de la table en réalité mixte et à côté du menu VR.
  // - mountPortrait(hôte) : buste animé sur PC (bandeau du tutoriel, livre ouvert de la bibliothèque).
  // Purement visuel : aucune règle de jeu.
  const E = window.Eredita = window.Eredita || {};
  const settings = () => E.Config.narrator;
  let loading = null, asset = null, cloneSkeleton = null, error = null, rawHeight = 0, minY = 0, instances = 0;

  function load() {
    if (loading) return loading;
    loading = Promise.all([import("./vendor/three.module.min.js"), import("./vendor/GLTFLoader.js"), import("./vendor/SkeletonUtils.js")])
      .then(async ([THREE, loader, skeleton]) => {
        cloneSkeleton = skeleton.clone;
        const gltf = await new loader.GLTFLoader().loadAsync(new URL(settings().model.src, document.baseURI).href);
        const missing = [...new Set(Object.values(settings().model.clips))].filter((name) => !gltf.animations.some((clip) => clip.name === name));
        if (missing.length) throw new Error(`Animations du narrateur manquantes : ${missing.join(", ")}`);
        const box = new THREE.Box3().setFromObject(gltf.scene);
        rawHeight = box.max.y - box.min.y; minY = box.min.y;
        if (!(rawHeight > 0)) throw new Error("Le modèle du narrateur est vide");
        asset = gltf;
        return true;
      }).catch((reason) => { error = String(reason?.stack || reason); return false; });
    return loading;
  }

  function create(THREE, { listen = () => true } = {}) {
    const group = new THREE.Group(); group.name = "narrateur";
    let model = null, mixer = null, active = null, onceUntil = 0, heardSequence = -1, disposed = false, elapsed = 0;
    const actions = new Map();
    instances += 1;
    const ready = load().then((ok) => {
      if (!ok || disposed) return false;
      model = cloneSkeleton(asset.scene);
      const scale = settings().model.height / rawHeight;
      model.scale.setScalar(scale); model.position.y = -minY * scale;
      model.traverse((part) => { if (part.isSkinnedMesh) part.frustumCulled = false; if (part.isMesh) part.castShadow = true; });
      mixer = new THREE.AnimationMixer(model);
      asset.animations.forEach((clip) => actions.set(clip.name, mixer.clipAction(clip)));
      mixer.addEventListener("finished", () => { onceUntil = 0; });
      group.add(model);
      play(settings().model.clips.idle);
      return true;
    });
    function play(name, once = false) {
      const next = actions.get(name);
      if (!next || (active === next && !once)) return;
      const fade = settings().model.crossFade;
      active?.fadeOut(fade);
      next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1);
      next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
      next.clampWhenFinished = once;
      if (active) next.fadeIn(fade);
      next.play(); active = next;
      if (once) onceUntil = elapsed + next.getClip().duration - fade;
    }
    // Choix du clip : geste ponctuel au début d’une réplique, puis parole tant que le narrateur parle, sinon repos.
    function update(delta) {
      if (!mixer || disposed) return;
      const dt = Math.min(Math.max(0, delta), settings().model.maxFrameDelta);
      elapsed += dt;
      const line = E.Narrator?.line, heard = line && listen(line) ? line : null;
      const clips = settings().model.clips;
      if (heard && heard.sequence !== heardSequence) {
        heardSequence = heard.sequence;
        if (["salue", "montre"].includes(heard.gesture) && clips[heard.gesture]) play(clips[heard.gesture], true);
      }
      if (elapsed >= onceUntil) play(heard && E.Narrator.talking ? clips[heard.gesture] && !["salue", "montre"].includes(heard.gesture) ? clips[heard.gesture] : clips.parle : clips.idle);
      mixer.update(dt);
    }
    // Se tourne peu à peu vers un point (le joueur), autour de l’axe vertical seulement.
    function face(target, delta) {
      const position = group.getWorldPosition(new THREE.Vector3());
      const yaw = Math.atan2(target.x - position.x, target.z - position.z);
      let diff = yaw - group.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      group.rotation.y += diff * Math.min(1, Math.max(0, delta) * settings().xr.turnSpeed);
    }
    return {
      object: group, ready, update, face,
      get loaded() { return Boolean(model); },
      get clip() { return active?.getClip().name || null; },
      dispose() {
        if (disposed) return;
        disposed = true; instances -= 1;
        mixer?.stopAllAction(); group.parent?.remove(group);
      }
    };
  }

  // Buste animé sur PC : petit rendu WebGL dédié, mis en pause quand il n’est pas visible.
  function mountPortrait(host) {
    if (!host) return null;
    const cfg = settings().portrait;
    const canvas = document.createElement("canvas");
    canvas.className = "narrator-portrait-canvas"; canvas.setAttribute("aria-hidden", "true");
    canvas.width = canvas.height = cfg.pixels;
    host.append(canvas); host.classList.add("has-narrator-portrait");
    let disposed = false, renderer = null, scene = null, camera = null, narrator = null, frame = 0, last = 0, drawn = 0;
    const visible = () => !document.hidden && host.isConnected && host.getClientRects().length > 0;
    import("./vendor/three.module.min.js").then((THREE) => {
      if (disposed) return;
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
      renderer.setPixelRatio(1); renderer.setSize(cfg.pixels, cfg.pixels, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffe7c2, 0x2a2018, 1.6));
      const key = new THREE.DirectionalLight(0xffd9a0, 2.6); key.position.set(-1.2, 2.4, 2.2); scene.add(key);
      const rim = new THREE.DirectionalLight(0xc9d8ff, 1.2); rim.position.set(1.6, 2, -1.5); scene.add(rim);
      const height = settings().model.height, focus = height * cfg.focusHeight;
      camera = new THREE.PerspectiveCamera(cfg.fov, 1, 0.05, 20);
      camera.position.set(0.12, focus + 0.04, cfg.distance); camera.lookAt(0, focus - 0.06, 0);
      narrator = create(THREE);
      narrator.object.rotation.y = 0.12;
      scene.add(narrator.object);
      const loop = (time) => {
        if (disposed) return;
        frame = requestAnimationFrame(loop);
        if (!narrator.loaded || !visible() || time - last < 1000 / cfg.maxFps) return;
        const delta = last ? (time - last) / 1000 : 0; last = time;
        // Mouvement réduit : le conteur reste dans sa pose de repos.
        narrator.update(matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : delta); renderer.render(scene, camera); drawn += 1;
      };
      frame = requestAnimationFrame(loop);
      narrator.ready.then((ok) => { if (!ok && !disposed) host.classList.add("narrator-portrait-error"); });
    }).catch(() => host.classList.add("narrator-portrait-error"));
    return {
      get diagnostics() { return { loaded: Boolean(narrator?.loaded), clip: narrator?.clip || null, drawn, error }; },
      dispose() {
        if (disposed) return;
        disposed = true; cancelAnimationFrame(frame);
        narrator?.dispose(); renderer?.dispose(); renderer?.forceContextLoss?.();
        canvas.remove(); host.classList.remove("has-narrator-portrait", "narrator-portrait-error");
      }
    };
  }

  E.NarratorModel = Object.freeze({
    load, create, mountPortrait,
    get diagnostics() { return { loaded: Boolean(asset), error, instances, clips: asset?.animations.map((clip) => clip.name) || [] }; }
  });
}());
