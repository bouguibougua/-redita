// ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
// Légendes archivées — U Stregu et A Strega Bianca
// Retirées du jeu le 2 décembre 2026 (décision du concepteur après la revue avec l'enseignant) ; gardées ici
// pour être reprises un jour. CE FICHIER N'EST CHARGÉ NI PAR index.html NI PAR LE SERVEUR : il ne fait rien.
//
// Tout le code ci-dessous est copié mot pour mot depuis le jeu tel qu'il était avant le retrait (commit 86ac4b9
// et modifications du 1er décembre). Pour remettre une légende en jeu, recoller chaque bloc à l'endroit indiqué.
//
// Ce qui reste en place (rien à recopier) :
//   - illustrations : assets/mythology/u-stregu.webp, assets/mythology/a-stregha-bianca.webp
//   - boucle vidéo de Bianca : assets/mythology/a-stregha-bianca-motion.mp4
//   - leurs consignes de génération dans assets/mythology/generation.json
//   - le test visuel de U Stregu : archives/stregu-visual-browser.test.js (à remettre dans tests/)
//
// Remettre U Stregu (Ressource et utilitaire, région alliée, rendement ×2 pendant 2 min) :
//   1. js/mythology-data.js : DATA_U_STREGU dans la liste `entries`, et 'u-stregu': 54 dans `portraitFocus`.
//   2. js/mythology-effects.js : HANDLER_U_STREGU dans `handlers` ; PRODUCTION_MULTIPLIER remplace productionMultiplier.
//   3. js/config.js : CONFIG (streguDuration, streguMultiplier) dans reinforcementPowers, et
//      "u-stregu": { streguDuration: "round" } dans legendLevels.scaledParameters.
//   4. Visuels : BOARD3D_STREGU_ORBIT dans js/board3d.js (appel addStreguOrbit pour les emplacements d'une région
//      où village.blessingUntil > elapsed, remise à zéro de streguOrbits à la reconstruction du terrain,
//      animateStreguOrbits() dans animate, village.blessingUntil dans la signature du terrain) ; classe
//      « mythology-blessed » sur la région 2D (js/ui.js, région et terrainSignature) et CSS_STREGU_2D dans
//      css/mythology.css.
//
// Remettre A Strega Bianca (Enchantement, 1 min : vos humains qui devraient mourir reviennent en pleine vie) :
//   1. js/mythology-data.js : DATA_A_STREGA_BIANCA dans `entries`, et 'a-stregha-bianca': 54 dans `portraitFocus`.
//   2. js/mythology-effects.js : HANDLER_A_STREGA_BIANCA dans `handlers` ; PROTECTION (protectionActive,
//      preventDeath, protectWorker) avant onUnitDeath, et ces trois noms dans l'export E.MythologyEffects.
//   3. Appels de la protection, retirés le 2 décembre :
//      - js/combat.js, settleDeaths : `if (E.MythologyEffects?.preventDeath(state, unit)) return;` juste après
//        `if (!originVillage) return;` ;
//      - js/mythology-effects.js, burnHit : `if (hp<=0 && !protectWorker(state,village,resident)) E.Economy.removeResident(...)` ;
//      - js/bad-omen.js, enforce : `if(t.kind==='resident'&&E.MythologyEffects?.protectionActive(s,t.ownerId)&&!t.entity.isLegend){E.MythologyEffects.protectWorker(s,t.village,t.entity);continue;}`
//        avant `setHp(s,t,0)` ; et hit : `if(t.kind==='resident'&&E.MythologyEffects?.protectWorker(s,t.village,t.entity)&&E.MythologyEffects.protectionActive(s,t.ownerId)){delete t.entity.combatHealthRatio;return true;}`
//        avant `removeLocal(s,t)`.
//   4. js/config.js : biancaDuration: 60 dans reinforcementPowers ; "a-stregha-bianca": { biancaDuration: "round" }
//      dans legendLevels.scaledParameters.
//   5. Visuel : BOARD3D_AURA (anneau vert et doré autour des humains protégés) remplace updateMythologyAura.
//   6. Tests : TESTS_POWERS (tests/mythology-powers.test.js) et TEST_BAD_OMEN_BIANCA (tests/bad-omen.test.js).
// ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
/* eslint-disable */
const DATA_U_STREGU = String.raw`
    entry('u-stregu', 'U Stregu', 'ressource-utilitaire',
      'Bénit une région alliée pendant 2 minutes : son rendement est doublé.',
      { durationSeconds: param('streguDuration'), productionMultiplier: param('streguMultiplier') }, '#3a9fea',
      { targetMode: 'allied-region', lore: { subtitle: "Le sorcier corse", paragraphs: [
          "U Stregu est le pendant masculin de A Stregha. Le terme désigne un homme associé à la sorcellerie et aux pratiques magiques.",
          "Dans l'imaginaire populaire, il peut être considéré comme une personne possédant des connaissances ou des capacités dépassant celles des autres habitants. Selon les contextes, ces facultés peuvent être perçues comme dangereuses, mystérieuses ou simplement inhabituelles.",
          "Il faut néanmoins éviter de présenter U Stregu comme un magicien utilisant systématiquement des sorts offensifs : cette représentation relève surtout de la fantasy contemporaine.",
          "Les frontières entre les termes stregu, strigonu, magu et certaines désignations du Mazzeru ne sont pas toujours nettes dans les traditions corses."
        ] },
        menuDescription: [
        'U Stregu bénit une région de votre territoire. Son rendement est multiplié par deux pendant deux minutes : les habitants qui y travaillent profitent de cette production renforcée.',
        'Cliquez sur la région alliée à soutenir. La bénédiction est locale et temporaire ; elle ne double pas les caractéristiques de combat de vos habitants.'
      ] }),
`;

const DATA_A_STREGA_BIANCA = String.raw`
    entry('a-stregha-bianca', 'A Strega Bianca', 'enchantement',
      'Pendant la prochaine minute, chaque humain allié qui devrait mourir revient au début de son terrain, en pleine vie, avec sa tâche et son équipement. Sans effet sur les légendes.',
      { durationSeconds: param('biancaDuration'), legendsAllowed: false, restoreTask: true, restoreEquipment: true }, '#e2e7f0',
      { aliases: ['A Stregha Bianca'], secondary: '#d8ba69',
        motion: { src: 'assets/mythology/a-stregha-bianca-motion.mp4', type: 'video/mp4', width: 1024, height: 586, frameRate: 30 },
        shortDescription: 'Pendant 1 minute, vos humains échappent à la mort et reviennent en pleine vie.', lore: { subtitle: "La Dame blanche", paragraphs: [
          "A Stregha Bianca est une apparition féminine surnaturelle connue dans certaines traditions de Corse-du-Sud.",
          "La légende est notamment associée à la région du Taravu et aux environs de Cauro, où des récits de veillées évoquaient une mystérieuse femme blanche apparaissant aux voyageurs pendant la nuit.",
          "Cette apparition pouvait être interprétée de différentes manières. Elle pouvait effrayer les personnes qui la rencontraient, mais également intervenir pour leur éviter un danger mortel.",
          "La Stregha Bianca possède donc un caractère ambigu : elle n'est pas nécessairement malveillante et peut parfois jouer le rôle d'une protectrice.",
          "Elle se rapproche des nombreuses traditions européennes concernant les Dames blanches, apparitions associées à la mort, aux avertissements et aux lieux isolés."
        ] },
        menuDescription: [
        'Pendant la minute qui suit l’activation, chaque humain allié qui devrait mourir est ramené au début de son terrain en pleine vie. Il conserve son équipement et sa tâche ; une lueur verte et dorée accompagne la protection.',
        'Le sort protège uniquement des morts à venir : il ne ressuscite pas les habitants déjà disparus et ne s’applique pas aux légendes. Cliquez sur le terrain pour protéger vos humains.'
      ] }),
`;

const HANDLER_U_STREGU = String.raw`
    'u-stregu': (s, id, t) => { s.players[t.playerId].villages[t.lane].blessingUntil = s.elapsed + power(s, id, 'u-stregu').streguDuration; },`;

const HANDLER_A_STREGA_BIANCA = String.raw`
    'a-stregha-bianca': (s, id) => { s.players[id].mythologyProtectionUntil = s.elapsed + power(s, id, 'a-stregha-bianca').biancaDuration; },`;

const PROTECTION = String.raw`
  function protectionActive(state, ownerId) { return state.players[ownerId]?.mythologyProtectionUntil > state.elapsed; }
  function preventDeath(state, unit) {
    if (!isHuman(unit) || !protectionActive(state, unit.ownerId)) return false;
    unit.hp = unit.maxHp; unit.position = home(unit.ownerId); unit.lane = unit.originLane; unit.lanePosition = unit.originLane;
    unit.drowned = false; unit.waterOwner = unit.waterTransport = unit.transportHomeId = null;
    unit.redirectTarget = unit.redirectOrigin = null; unit.waitingForRedirect = false;
    return true;
  }
  function protectWorker(state, village, resident) {
    if (!isHuman(resident) || !protectionActive(state, village.ownerId)) return false;
    resident.workPosition = home(village.ownerId); resident.workPhase = null; resident.workTimer = 0;
    resident.carrying = null; resident.huntTargetPosition = null; resident.huntTargetLaneOffset = null;
    delete resident.combatHealthRatio;
    return true;
  }
`;

const PRODUCTION_MULTIPLIER = String.raw`
  function productionMultiplier(state, village) {
    return (village.curseUntil > state.elapsed ? cfg().stregaMultiplier : 1) * (village.blessingUntil > state.elapsed ? cfg().streguMultiplier : 1);
  }
`;

const CONFIG = String.raw`
      streguDuration: 120, streguMultiplier: 2,
      biancaDuration: 60,
      // legendLevels.scaledParameters
        "u-stregu": { streguDuration: "round" },
        "a-stregha-bianca": { biancaDuration: "round" },
      // legendLevels.starterLegends avant le 2 décembre : ["lion-roccapina", "l-orcu", "a-stregha", "u-stregu"]
`;

const BOARD3D_STREGU_ORBIT = String.raw`
  // En tête de board3d.js :
  // U Stregu : lueurs en orbite autour des champs et élevages bénis (reconstruites avec les régions).
  const streguOrbits = [];
  let streguLook = null, streguTime = 0, lastStreguFrame = null;

  // Bénédiction de U Stregu : deux lueurs bleues opposées, suivies d'une courte traînée, tournent
  // autour de la parcelle ronde. Texture et matériaux sont partagés ; seuls les groupes sont propres.
  const STREGU_ORBIT = { radius: .41, height: .27, bob: .035, turnSeconds: 3.4, glowSize: .2, haloSize: .5, trail: [.15, .115, .08], trailStep: .3 };
  function streguMaterials() {
    if (streguLook) return streguLook;
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 64;
    const context = canvas.getContext("2d"), gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, "rgba(255,255,255,1)"); gradient.addColorStop(.2, "rgba(196,234,255,.95)");
    gradient.addColorStop(.48, "rgba(58,159,234,.42)"); gradient.addColorStop(1, "rgba(58,159,234,0)");
    context.fillStyle = gradient; context.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    const make = (opacity, color = 0xa6dcff) => {
      const material = new THREE.SpriteMaterial({ map, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
      material.userData.shared = true; return material;
    };
    // Cœur clair, large halo bleu (couleur de la carte U Stregu), puis traînée qui s'estompe.
    streguLook = { glow: make(1), halo: make(.55, 0x3a9fea), trail: [make(.6), make(.38), make(.2)] };
    return streguLook;
  }

  function addStreguOrbit(group, x, z, index) {
    const look = streguMaterials(), cfg = STREGU_ORBIT, orbit = new THREE.Group();
    orbit.name = "stregu-benediction"; orbit.position.set(x, cfg.height, z);
    orbit.userData.streguSlot = index; orbit.userData.streguPhase = index * 1.3; // orbites décalées d'un slot à l'autre
    for (const side of [0, Math.PI]) {
      const wisp = new THREE.Group(); wisp.name = "stregu-lueur"; wisp.rotation.y = side;
      [look.glow, look.halo, ...look.trail].forEach((material, index) => {
        // Cœur et halo en tête ; la traînée suit la lueur sur le cercle, dans le sens de rotation.
        const step = Math.max(0, index - 1), sprite = new THREE.Sprite(material), angle = step * cfg.trailStep;
        sprite.position.set(cfg.radius * Math.cos(angle), 0, cfg.radius * Math.sin(angle));
        sprite.scale.setScalar(index === 0 ? cfg.glowSize : index === 1 ? cfg.haloSize : cfg.trail[step - 1]);
        sprite.renderOrder = 6; sprite.userData.sharedGeometry = true; sprite.raycast = () => {};
        wisp.add(sprite);
      });
      orbit.add(wisp);
    }
    streguOrbits.push(orbit); group.add(orbit);
    return orbit;
  }

  // Les lueurs tournent avec le temps de jeu : elles s'arrêtent en pause et hors partie.
  function animateStreguOrbits(now = effectClock()) {
    const delta = lastStreguFrame === null ? 0 : Math.min(.1, Math.max(0, (now - lastStreguFrame) / 1000));
    lastStreguFrame = now;
    if (!streguOrbits.length || latestState?.paused || (latestState?.phase && latestState.phase !== "running")) return;
    streguTime += delta;
    const cfg = STREGU_ORBIT;
    for (const orbit of streguOrbits) {
      orbit.rotation.y = orbit.userData.streguPhase + streguTime * Math.PI * 2 / cfg.turnSeconds;
      orbit.children.forEach((wisp, side) => {
        wisp.position.y = cfg.bob * Math.sin(streguTime * 2.4 + side * Math.PI);
        const pulse = 1 + .14 * Math.sin(streguTime * 6 + side * 2);
        wisp.children[0].scale.setScalar(cfg.glowSize * pulse); wisp.children[1].scale.setScalar(cfg.haloSize * pulse);
      });
    }
  }

`;

const BOARD3D_AURA = String.raw`
  function updateMythologyAura(figure, appearance, owner, state) {
    const magu = appearance.mythologyMagu;
    const bianca = !appearance.isLegend && E.MythologyEffects?.protectionActive(state, owner);
    let aura = figure.getObjectByName('mythology-aura');
    if (!aura && (magu || bianca)) {
      aura = new THREE.Group(); aura.name = 'mythology-aura';
      for (const [radius, color] of [[.38, 0xb45ae0], [.46, 0xe0bc65]]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, .012, 4, 20),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .65, depthWrite: false }));
        ring.rotation.x = Math.PI / 2; ring.position.y = .2; aura.add(ring);
      }
      figure.add(aura);
    }
    if (aura) { aura.visible = Boolean(magu || bianca); aura.children[0].material.color.set(magu ? '#b45ae0' : '#69cb94'); }
    const legend = E.Mythology?.get(appearance.mythologyLegendId);
    if (legend && !figure.userData.preserveMythologyMaterial && !figure.userData.mythologyTinted) {
      figure.traverse(node => { if (node.isMesh && node.material?.color && !node.name.includes('halo')) {
        node.material.color.lerp(new THREE.Color(legend.visuals.primaryColor), .55);
      } });
      figure.userData.mythologyTinted = true;
    }
  }

`;

const CSS_STREGU_2D = String.raw`
/* U Stregu : deux lueurs bleues tournent autour de chaque champ et élevage de la région bénie. */
.region.mythology-blessed .slot.crop::before, .region.mythology-blessed .slot.livestock::before { content: ''; position: absolute; inset: -9px; z-index: 2; border-radius: 50%; pointer-events: none;
  background: radial-gradient(circle at 50% 4%, #fff 0 1.5px, #a6dcff 2.5px, #3a9fea88 4px, transparent 7px), radial-gradient(circle at 50% 96%, #fff 0 1.5px, #a6dcff 2.5px, #3a9fea88 4px, transparent 7px);
  filter: drop-shadow(0 0 3px #3a9fea); animation: stregu-orbit 3.4s linear infinite; }
@keyframes stregu-orbit { to { transform: rotate(1turn); } }
#battlefield[data-effects-paused="true"] .region.mythology-blessed .slot::before { animation-play-state: paused; }
`;

const CSS_STREGU_2D_REDUCED_MOTION = String.raw`
@media (prefers-reduced-motion: reduce) { .region.mythology-blessed .slot.crop::before, .region.mythology-blessed .slot.livestock::before { animation-duration: 12s; } }
`;

const TESTS_POWERS = String.raw`
test('A Strega and U Stregu apply separate timed yield modifiers on the match clock',()=>{
  const {E,s,cast}=fixture(),v=s.players.blue.villages[0];
  assert.equal(cast('a-stregha',{playerId:'blue',lane:0}).accepted,true);assert.equal(E.MythologyEffects.productionMultiplier(s,v),.5);
  assert.equal(cast('u-stregu',{playerId:'blue',lane:0},'blue').accepted,true);assert.equal(E.MythologyEffects.productionMultiplier(s,v),1);
  s.elapsed=119.99;assert.equal(E.MythologyEffects.productionMultiplier(s,v),1);
  s.elapsed=120;assert.equal(E.MythologyEffects.productionMultiplier(s,v),1);
  assert.equal(cast('a-stregha',{playerId:'red',lane:0}).accepted,false,'Cannot curse own region');
});

test('A Strega Bianca prevents upcoming human deaths for one minute and preserves task and gear, never legends',()=>{
  const {E,s,cast,deploy}=fixture(),v=s.players.red.villages[0];
  v.residents[0].tool='fer';v.residents[0].armor='maille';const u=deploy();cast('a-stregha-bianca');
  s.elapsed=59.99;u.position=45;u.hp=0;E.Combat.settleDeaths(s);
  assert.equal(u.hp,u.maxHp);assert.equal(u.position,0);assert.equal(u.tool,'fer');assert.equal(u.armor,'maille');assert.equal(u.stance,'attack');
  assert.equal(s.mythology.deaths.length,0);assert.equal(v.residents.find(r=>r.id===u.residentId).mission,'attaque');
  cast('l-orcu',{playerId:'red',lane:0});const orcu=s.units.find(x=>x.isLegend);orcu.hp=0;E.Combat.settleDeaths(s);assert.ok(!s.units.includes(orcu));
  s.elapsed=60;u.hp=0;E.Combat.settleDeaths(s);assert.ok(!s.units.includes(u));
});
`;

const TEST_BAD_OMEN_BIANCA = String.raw`
test('Bianca prevents execution rewards while protection is active, then marked death pays once',()=>{
 const{E,s,cast,add}=fixture(),m=cast('u-mazzeru'),target=add();s.players.blue.mythologyProtectionUntil=60;
 E.BadOmen.applyMark(s,E.BadOmen.characters(s).find(t=>t.entity===target),m);target.hp=15;E.Combat.settleDeaths(s);assert.equal(target.hp,100);assert.equal(m.maxHp,45);assert.equal(m.hp,45);assert.ok(target.badOmen);
 s.elapsed=60;target.hp=15;E.Combat.settleDeaths(s);assert.equal(m.maxHp,60);assert.equal(m.hp,60);assert.ok(!s.units.includes(target));
});`;
