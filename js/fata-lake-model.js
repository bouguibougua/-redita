// Lac d'A Fata (ajout du concepteur du 2 décembre 2026) : rendu 3D (eau animée, rive, roseaux, pierres, nénuphars,
// apparition dorée), aperçu sous le curseur pendant le ciblage, et dessin du plateau 2D. La géométrie (place,
// contour irrégulier) vient de js/fata-lake.js ; ce fichier ne décide d'aucune règle.
(function () {
  "use strict";
  const E = window.Eredita = window.Eredita || {};
  const TAU = Math.PI * 2;
  const cfg = () => E.Config.fataLake;
  const live = new Set();
  const clock = { value: 0 };
  let scratch = null; // Object3D réutilisé pour composer les matrices des paillettes
  const ease = t => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);

  function random(seed) {
    let value = Math.floor(Math.abs(seed) * 100003) % 2147483647 || 1;
    return () => (value = value * 16807 % 2147483647) / 2147483647;
  }

  // Anneau du contour (facteur r du rayon) en coordonnées centrées sur le lac, z orienté pour la tuile.
  function ring(lake, width, s, r, count) {
    return E.FataLake.outline(lake, width, count, r).map(([X, Z]) => [X - lake.x * width, s * (Z - lake.z)]);
  }
  // Surface en anneaux concentriques : rings = [[r, y, couleur, alpha], …] de l'intérieur vers l'extérieur.
  function discGeometry(THREE, lake, width, s, rings, count = 56) {
    const positions = [], colors = [], index = [], color = new THREE.Color();
    rings.forEach(([r, y, hex, alpha]) => {
      color.set(hex);
      const points = r === 0 ? Array.from({ length: count }, () => [0, 0]) : ring(lake, width, s, r, count);
      for (const [x, z] of points) { positions.push(x, y, z); colors.push(color.r, color.g, color.b, alpha); }
    });
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < count; i++) {
      const a = k * count + i, b = k * count + (i + 1) % count, c = a + count, d = b + count;
      // Sens des faces vers le haut, quel que soit le camp (le repère bleu est inversé en z).
      if (s > 0) index.push(a, b, c, b, d, c); else index.push(a, c, b, b, c, d);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
    geometry.setIndex(index); geometry.computeVertexNormals();
    return geometry;
  }

  // Eau : couleurs de profondeur par sommet, rides animées dans le shader (reflets du soleil qui bougent).
  function waterMaterial(THREE) {
    const c = cfg();
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: .1, metalness: .05,
      emissive: new THREE.Color(c.deep).multiplyScalar(.22), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    material.onBeforeCompile = shader => {
      shader.uniforms.uLakeTime = clock;
      shader.vertexShader = "varying vec3 vLakePosition;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vLakePosition = position;");
      shader.fragmentShader = "uniform float uLakeTime;\nvarying vec3 vLakePosition;\n" + shader.fragmentShader.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec2 lakeP = vLakePosition.xz * 11.0; float lakeT = uLakeTime;
        float lakeWx = .5 * sin(lakeP.x * 1.3 + lakeT * 1.7) + .3 * sin((lakeP.x + lakeP.y) * 2.1 - lakeT * 2.3) + .2 * sin(lakeP.y * 3.7 + lakeT * 1.1);
        float lakeWz = .5 * cos(lakeP.y * 1.5 - lakeT * 1.4) + .3 * cos((lakeP.x - lakeP.y) * 2.4 + lakeT * 2.0) + .2 * cos(lakeP.x * 3.3 - lakeT * 1.6);
        normal = normalize(normal + (viewMatrix * vec4(lakeWx * .16, 0.0, lakeWz * .16, 0.0)).xyz);`);
    };
    material.customProgramCacheKey = () => "eredita-fata-lake-water";
    return material;
  }

  // Roseaux : ondulent au vent dans le shader, comme le feuillage du paysage.
  function reedMaterial(THREE) {
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85, metalness: 0 });
    material.onBeforeCompile = shader => {
      shader.uniforms.uLakeTime = clock;
      shader.vertexShader = "uniform float uLakeTime;\n" + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float reedPhase = uLakeTime * 1.6 + instanceMatrix[3][0] * 23.0 + instanceMatrix[3][2] * 17.0;
          float reedBend = max(transformed.y, 0.0) * 6.0; reedBend *= reedBend;
          transformed.x += sin(reedPhase) * .006 * reedBend; transformed.z += cos(reedPhase * .8) * .004 * reedBend;
        #endif`);
    };
    material.customProgramCacheKey = () => "eredita-fata-lake-reed";
    return material;
  }

  function create(THREE, village, width, state) {
    const lake = village.terrain?.lake;
    if (!lake || !E.FataLake) return null;
    const c = cfg(), s = village.ownerId === "red" ? 1 : -1, rand = random(lake.seed + village.lane * 7.31 + (s > 0 ? 0 : 3.7));
    scratch ||= new THREE.Object3D();
    const group = new THREE.Group(); group.name = "fata-lake";
    // x non élargi : la tuile multiplie ensuite la position de ses enfants par l'élargissement du format.
    group.position.set(lake.x, 0, s * lake.z);
    group.userData.lake = lake;
    const ground = c.surface - .006;

    // Rive : terre mouillée sous le bord de l'eau, sable, puis fondu dans l'herbe.
    const bank = new THREE.Mesh(discGeometry(THREE, lake, width, s, [
      [.86, ground + .002, 0x5d5236, 1], [1.02, ground + .001, 0x7d6c48, 1], [1.12, ground, c.bank, .95], [1.3, ground - .004, c.bank, 0]
    ]), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: .95, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    bank.name = "fata-lake-bank"; bank.receiveShadow = true; bank.renderOrder = 2;
    // Eau : bleu profond au centre, turquoise sur les bords, bord presque transparent sur la rive.
    const water = new THREE.Mesh(discGeometry(THREE, lake, width, s, [
      [0, c.surface, c.deep, .94], [.35, c.surface, c.deep, .93], [.68, c.surface, 0x2f80a3, .9], [.9, c.surface, c.shallow, .84], [1, c.surface, c.shallow, .55]
    ]), waterMaterial(THREE));
    water.name = "fata-lake-water"; water.receiveShadow = true; water.renderOrder = 3;

    // Roseaux en touffes sur la rive, pierres plates, nénuphars sur l'eau.
    const reedBlade = new THREE.ConeGeometry(.0085, 1, 4); reedBlade.translate(0, .5, 0);
    const reedCount = c.reedCount * 4, reeds = new THREE.InstancedMesh(reedBlade, reedMaterial(THREE), reedCount);
    reeds.name = "fata-lake-reeds"; reeds.castShadow = true;
    const dummy = new THREE.Object3D(), tint = new THREE.Color(), reedTones = [c.reeds, 0x8a9a46, 0x5e7a35, 0xa08f52];
    const outer = ring(lake, width, s, 1.04, 96);
    for (let tuft = 0, n = 0; tuft < c.reedCount; tuft++) {
      const [x, z] = outer[Math.floor(rand() * outer.length)];
      for (let blade = 0; blade < 4; blade++, n++) {
        dummy.position.set(x + (rand() - .5) * .05, ground, z + (rand() - .5) * .05);
        dummy.rotation.set((rand() - .5) * .35, rand() * TAU, (rand() - .5) * .35);
        dummy.scale.set(1, .09 + rand() * .1, 1); dummy.updateMatrix(); reeds.setMatrixAt(n, dummy.matrix);
        reeds.setColorAt(n, tint.set(reedTones[Math.floor(rand() * reedTones.length)]));
      }
    }
    const stoneShape = new THREE.DodecahedronGeometry(.028, 0), stones = new THREE.InstancedMesh(stoneShape,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, metalness: 0 }), 9);
    stones.name = "fata-lake-stones"; stones.castShadow = true; stones.receiveShadow = true;
    const stoneRing = ring(lake, width, s, 1.07, 64);
    for (let i = 0; i < 9; i++) {
      const [x, z] = stoneRing[Math.floor(rand() * stoneRing.length)];
      dummy.position.set(x, ground + .006, z); dummy.rotation.set(rand(), rand() * TAU, rand());
      const size = .7 + rand() * .9; dummy.scale.set(size, size * .45, size); dummy.updateMatrix(); stones.setMatrixAt(i, dummy.matrix);
      stones.setColorAt(i, tint.setRGB(.62 + rand() * .15, .6 + rand() * .12, .55 + rand() * .1));
    }
    const padShape = new THREE.CircleGeometry(.032, 12, .35, TAU - .7); padShape.rotateX(-Math.PI / 2);
    const pads = new THREE.InstancedMesh(padShape, new THREE.MeshStandardMaterial({ color: 0x4d7a33, roughness: .7, metalness: 0, side: THREE.DoubleSide }), 5);
    pads.name = "fata-lake-lilies";
    for (let i = 0; i < 5; i++) {
      const angle = rand() * TAU, r = .35 + rand() * .4, f = E.FataLake.shoreFactor(lake, angle) * r;
      dummy.position.set(lake.rx * width * f * Math.cos(angle), c.surface + .002, s * lake.rz * f * Math.sin(angle));
      dummy.rotation.set(0, rand() * TAU, 0); const size = .7 + rand() * .6; dummy.scale.set(size, 1, size); dummy.updateMatrix();
      pads.setMatrixAt(i, dummy.matrix); pads.setColorAt(i, tint.setHex(i === 0 ? 0x6a9a3e : 0x4d7a33));
    }
    // Apparition : paillettes dorées d'A Fata qui montent en spirale au-dessus de l'eau.
    const sparkles = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.016), new THREE.MeshBasicMaterial({ color: 0xffe08a,
      transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }), 26);
    sparkles.name = "fata-lake-sparkles"; sparkles.frustumCulled = false; sparkles.visible = false;
    for (const mesh of [reeds, stones, pads]) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; mesh.raycast = () => {}; }
    sparkles.raycast = () => {};
    group.add(bank, water, reeds, stones, pads, sparkles);
    group.userData.parts = { bank, water, sparkles, width, s };
    live.add(group);
    animateGroup(group, state);
    return group;
  }

  function animateGroup(group, state) {
    const lake = group.userData.lake, { bank, water, sparkles, width, s } = group.userData.parts;
    const age = Number.isFinite(lake.at) && state ? state.elapsed - lake.at : Infinity, duration = cfg().appear;
    const p = age / duration;
    if (p >= 1 || p < 0) {
      if (group.userData.settled) return;
      group.userData.settled = true; bank.scale.setScalar(1); water.scale.setScalar(1); water.material.opacity = 1; sparkles.visible = false;
      return;
    }
    group.userData.settled = false;
    const grow = ease(p * 1.25);
    bank.scale.set(.25 + .75 * grow, 1, .25 + .75 * grow); water.scale.copy(bank.scale);
    water.material.opacity = Math.min(1, p * 2.2);
    sparkles.visible = true; sparkles.material.opacity = Math.sin(Math.PI * Math.min(1, p));
    const dummy = scratch;
    for (let i = 0; i < sparkles.count; i++) {
      const turn = i / sparkles.count * TAU + age * 2.4, rise = (i % 5) / 5;
      const r = (.4 + .7 * ((i * 7) % 11) / 11) * (1 - p * .3), height = .05 + (p + rise * .6) * .42;
      dummy.position.set(lake.rx * width * r * Math.cos(turn), height, s * lake.rz * r * Math.sin(turn));
      dummy.rotation.set(age * 3 + i, age * 2, 0); dummy.scale.setScalar(.6 + .8 * Math.abs(Math.sin(age * 6 + i)));
      dummy.updateMatrix(); sparkles.setMatrixAt(i, dummy.matrix);
    }
    sparkles.instanceMatrix.needsUpdate = true;
  }
  function attached(object) {
    while (object.parent) object = object.parent;
    return Boolean(object.isScene);
  }
  function tick(state) {
    clock.value = performance.now() / 1000;
    for (const group of live) {
      if (!attached(group)) { live.delete(group); continue; }
      animateGroup(group, state);
    }
  }

  // Aperçu pendant le ciblage : contour doré et eau translucide là où le lac se posera.
  function preview(THREE, tile, village, width, lake) {
    let shown = tile.getObjectByName("fata-lake-preview");
    const key = lake ? `${lake.x}:${lake.z}:${lake.rx}:${lake.rz}:${lake.seed}` : "";
    if (shown && shown.userData.key === key) return;
    if (shown) { shown.removeFromParent(); shown.traverse(item => { item.geometry?.dispose(); item.material?.dispose(); }); }
    if (!lake) return;
    const s = village.ownerId === "red" ? 1 : -1;
    shown = new THREE.Group(); shown.name = "fata-lake-preview"; shown.userData.key = key;
    // Position déjà élargie : l'aperçu est ajouté après l'élargissement des enfants de la tuile.
    shown.position.set(lake.x * width, .12, s * lake.z);
    const fill = new THREE.Mesh(discGeometry(THREE, lake, width, s, [[0, 0, cfg().shallow, .38], [1, 0, cfg().shallow, .28]]),
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false }));
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ring(lake, width, s, 1, 64).map(([x, z]) => new THREE.Vector3(x, .002, z))),
      new THREE.LineBasicMaterial({ color: 0xffdd88, transparent: true, depthTest: false, depthWrite: false }));
    fill.renderOrder = 32; line.renderOrder = 33; fill.raycast = () => {}; line.raycast = () => {};
    shown.add(fill, line); tile.add(shown);
  }

  // ── Plateau 2D ─────────────────────────────────────────────────────────────────────────────────────────────────
  function html(state, village) {
    const lake = village.terrain?.lake;
    if (!lake || !E.FataLake) return "";
    const s = village.ownerId === "red" ? 1 : -1, margin = 1.25, center = E.FataLake.region2D(village, lake.x, lake.z);
    const width = 2 * lake.rx * margin / E.Config.board.laneSpacing * 100;
    const height = 2 * lake.rz * margin / E.Config.boardProjection.positionScale * 2;
    const path = r => E.FataLake.outline({ ...lake, x: 0, z: 0 }, 1, 48, r).map(([x, z], i) =>
      `${i ? "L" : "M"}${(x / lake.rx / margin).toFixed(3)} ${(s * z / lake.rz / margin).toFixed(3)}`).join("") + "Z";
    const id = `fata-lake-${village.ownerId}-${village.lane}`;
    const age = Number.isFinite(lake.at) ? Math.max(0, state.elapsed - lake.at) : 99;
    return `<div class="fata-lake-2d" data-fata-lake title="Lac d’A Fata" aria-hidden="true" style="left:${(center.left - width / 2).toFixed(2)}%;top:${(center.top - height / 2).toFixed(2)}%;width:${width.toFixed(2)}%;height:${height.toFixed(2)}%;--lake-age:-${age.toFixed(2)}s">
      <svg viewBox="-1 -1 2 2" preserveAspectRatio="none"><defs><radialGradient id="${id}"><stop offset="0" stop-color="#1d5f8f"/><stop offset=".55" stop-color="#2f80a3"/><stop offset="1" stop-color="#4fb7b4"/></radialGradient></defs>
      <path class="fata-lake-bank" d="${path(1.18)}"/><path class="fata-lake-water" d="${path(1)}" fill="url(#${id})"/>
      <path class="fata-lake-shine" d="${path(.55)}"/></svg></div>`;
  }

  E.FataLakeModel = { create, tick, preview, html, get count() { return live.size; } };
}());
