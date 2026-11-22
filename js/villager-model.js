(function () {
  'use strict';
  const E = window.Eredita = window.Eredita || {};
  let THREE, cloneSkeleton, template, clips, loading, error = null, triangles = 0, instances = 0;
  const config = () => E.Config.characterModels.villager;

  function init(three) {
    if (loading) return loading;
    THREE = three;
    loading = Promise.all([import('./vendor/GLTFLoader.js'), import('./vendor/SkeletonUtils.js')])
      .then(async ([loader, skeleton]) => {
        cloneSkeleton = skeleton.clone;
        const asset = await new loader.GLTFLoader().loadAsync(new URL(config().src, document.baseURI).href);
        if (!Object.values(config().clips).every(name => asset.animations.some(clip => clip.name === name))) {
          throw new Error('Animations des habitants manquantes');
        }
        asset.scene.traverse(part => {
          if (part.isMesh) triangles += (part.geometry.index?.count || part.geometry.attributes.position.count) / 3;
        });
        if (!triangles) throw new Error('Le modèle des habitants ne contient aucun maillage');
        template = asset.scene; clips = asset.animations;
        return true;
      }).catch(reason => { error = String(reason?.stack || reason); return false; });
    return loading;
  }

  function create(owner, tool = null, armor = null) {
    if (!template) return null;
    const group = new THREE.Group(), model = cloneSkeleton(template);
    model.name = 'habitant-sans-metier'; model.scale.setScalar(config().scale); group.add(model);
    // Une seule géométrie et les mêmes textures pour toute la population.
    // Les matériaux restent propres à chaque habitant pour la sélection et les impacts.
    const materials = new Map(), skeletons = new Set();
    model.traverse(part => {
      if (!part.isMesh) return;
      part.castShadow = part.receiveShadow = true;
      part.userData.sharedGeometry = true;
      const copy = source => {
        if (!materials.has(source)) materials.set(source, source.clone());
        return materials.get(source);
      };
      part.material = Array.isArray(part.material) ? part.material.map(copy) : copy(part.material);
      if (part.isSkinnedMesh) { skeletons.add(part.skeleton); part.frustumCulled = false; }
    });
    const marker = new THREE.Mesh(new THREE.TorusGeometry(.11, .009, 5, 16),
      new THREE.MeshStandardMaterial({ color: owner === 'red' ? 0x9e4039 : 0x3f7298, roughness: .9 }));
    marker.name = 'equipe-habitant'; marker.rotation.x = Math.PI / 2; marker.position.y = .012; group.add(marker);
    // Équipement posé sur le squelette au repos : il suit ensuite la main et le buste dans chaque geste.
    addEquipment(model, tool, armor);

    const mixer = new THREE.AnimationMixer(model);
    const actions = new Map(clips.map(clip => [clip.name, mixer.clipAction(clip)]));
    let active = null, moving = false, harvesting = false, disposed = false, dying = false, attacking = false, lastAttack = null;
    function change(name, once = false, duration = 1) {
      if (active?.getClip().name === name && !once) return;
      const next = actions.get(name), previous = active;
      if (!next) return;
      previous?.fadeOut(config().crossFade);
      next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1);
      next.clampWhenFinished = once;
      next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
      if (once) next.setDuration(duration);
      if (previous) next.fadeIn(config().crossFade);
      next.play(); active = next;
    }
    const locomotion = () => change(harvesting ? config().clips.harvest : moving ? config().clips.walk : config().clips.idle);
    function die() {
      if (disposed || dying) return;
      dying = true; moving = harvesting = attacking = false;
      change(config().clips.death, true, E.Config.visualEffects.unitDeathDuration);
    }
    mixer.addEventListener('finished', event => {
      if (!dying && event.action === active) { attacking = false; locomotion(); }
    });
    change(config().clips.idle); mixer.update(0); group.updateMatrixWorld(true);
    instances++;
    group.userData.villager = {
      setMoving(value) { moving = Boolean(value); },
      // L'économie décide de la phase de travail ; ce drapeau ne choisit qu'une animation (cueillette).
      setHarvest(value) { harvesting = Boolean(value); },
      attack(sequence) {
        if (disposed || dying || sequence === lastAttack) return;
        lastAttack = sequence; attacking = true;
        change(config().clips.attack, true, config().attackDuration);
      },
      die,
      tick(delta, paused, dead = false) {
        if (disposed || paused) return;
        if (dead) die();
        if (!dying && !attacking) locomotion();
        mixer.update(Math.min(delta, config().maxFrameDelta));
      },
      dispose() {
        if (disposed) return;
        disposed = true; instances--; mixer.stopAllAction(); mixer.uncacheRoot(model);
        skeletons.forEach(skeleton => skeleton.dispose());
      },
      get action() { return active?.getClip().name; },
      get time() { return active?.time || 0; },
      get harvesting() { return harvesting; },
      get dying() { return dying; },
      get deathProgress() { return dying ? Math.min(1, active.time / active.getClip().duration) : 0; },
      get mixer() { return mixer; }
    };
    return group;
  }

  // Les pièces sont décrites dans le repère du modèle (mètres du modèle, avant = +Z, gauche = +X)
  // puis rattachées à leur os, quel que soit l'axe propre de cet os.
  function addEquipment(model, tool, armor) {
    if (!tool && !armor) return;
    model.updateMatrixWorld(true);
    const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
    const attach = (boneName, item, position, quaternion = new THREE.Quaternion()) => {
      const bone = model.getObjectByName(boneName);
      if (!bone) return null;
      const rest = new THREE.Matrix4().multiplyMatrices(toModel, bone.matrixWorld);
      const local = rest.invert().multiply(new THREE.Matrix4().compose(position, quaternion, new THREE.Vector3(1, 1, 1)));
      local.decompose(item.position, item.quaternion, item.scale);
      bone.add(item);
      return item;
    };
    const box = (name, size, color, position = [0, 0, 0], options = {}) => {
      const part = new THREE.Mesh(new THREE.BoxGeometry(...size),
        new THREE.MeshStandardMaterial({ color, roughness: options.metalness ? .38 : .85, ...options }));
      part.name = name; part.position.set(...position); part.castShadow = part.receiveShadow = true;
      return part;
    };
    const at = (x, y, z) => new THREE.Vector3(x, y, z);
    if (tool) {
      // Outil tenu au milieu de la main droite, manche vers l'avant et le bas (même repère que les clips).
      const hand = model.getObjectByName('handR');
      if (hand) {
        const grip = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().multiplyMatrices(toModel, hand.matrixWorld));
        grip.add(new THREE.Vector3(0, -.075, 0));
        const color = { bois: 0xaaa497, bronze: 0xc28b43, fer: 0xd2e0e4 }[tool] || 0x816347;
        const pivot = new THREE.Group(); pivot.name = 'outil';
        pivot.add(box('outil-manche', [.045, .62, .045], 0x91623e, [0, .20, 0]));
        pivot.add(box('outil-tete', [.07, .08, .24], color, [0, .48, -.03], { metalness: tool === 'bois' ? 0 : .65 }));
        const direction = new THREE.Vector3(0, -1, 1).normalize();
        attach('handR', pivot, grip, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction));
      }
    }
    if (armor) {
      const color = { cuir: 0x87532f, maille: 0x919ca0, fer: 0xcbd8df }[armor] || 0x87532f;
      const metalness = armor === 'cuir' ? 0 : armor === 'maille' ? .45 : .75;
      attach('chest', box(`armure-${armor}`, [.50, .36, .36], color, [0, 0, 0], { metalness, roughness: armor === 'cuir' ? .95 : .37 }), at(0, 1.25, 0));
      if (armor === 'cuir') {
        attach('chest', box('sangle-cuir', [.06, .44, .02], 0xd1a05d), at(0, 1.25, .19), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), .55));
      } else if (armor === 'maille') {
        for (let row = 0; row < 3; row++) attach('chest', box('rang-maille', [.49, .025, .02], 0x49585c), at(0, 1.13 + row * .1, .185));
      } else {
        attach('clavicleL', box('epauliere-fer-gauche', [.17, .10, .24], color, [0, 0, 0], { metalness: .75 }), at(.27, 1.45, -.03));
        attach('clavicleR', box('epauliere-fer-droite', [.17, .10, .24], color, [0, 0, 0], { metalness: .75 }), at(-.27, 1.45, -.03));
        attach('head', box('casque-fer-nuque', [.24, .13, .27], color, [0, 0, 0], { metalness: .75 }), at(0, 1.74, -.03));
      }
    }
  }

  E.VillagerModel = { init, create,
    get ready() { return Boolean(template); },
    get diagnostics() { return { ready: Boolean(template), error, triangles, instances, clips: clips?.map(clip => clip.name) || [] }; }
  };
}());
