"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
global.window = global;
for (const name of ["config", "biomes", "crops", "livestock", "equipment", "units", "buildings", "transport",
  "animals", "economy", "board", "fata-lake", "mythology-data", "mythology-effects", "mythology-match", "serponchju", "combat"]) require(`../js/${name}`);

const E = global.Eredita;
const config = E.Config.serponchju;
const make = (epoch) => Object.assign(E.Board.createState("simplified"), { phase: "running", reinforcementEpoch: epoch });
const randomSequence = (...values) => () => {
  assert.notEqual(values.length, 0, "One roll per variant each second");
  return values.shift();
};

test("the two spawn checks are independent, per combat second, and only spawn on dry land", () => {
  const state = make("spawn");
  const err = () => assert.fail("Spawn clock should not roll here");
  state.preparationRemaining = 1;
  E.Serponchju.update(state, 20, err);
  state.preparationRemaining = 0;
  state.paused = true;
  E.Serponchju.update(state, 20, err);
  state.paused = false;
  E.Serponchju.update(state, 0.4, err);
  E.Serponchju.update(state, 0.6, randomSequence(0.005, 0.0002));
  assert.equal(state.serponchjus.length, 0);
  E.Serponchju.update(state, 1, randomSequence(0.004999, 0.000199, 0, 0.5, 0.75, 0.99, 0.5, 0.25));
  assert.deepEqual(state.serponchjus.map(a => a.variant), ["fortune", "destiny"]);
  const before = state.serponchjus.map(a => a.position);
  E.Serponchju.update(state, 0.25, err);
  assert.notDeepEqual(state.serponchjus.map(a => a.position), before);
  for (const animal of state.serponchjus) assert.equal(E.Transport.waterOwnerAt(state, animal.lanePosition, animal.position), null);
  const tutorial = make(null);
  E.Serponchju.update(tutorial, 5, err);
  assert.equal(tutorial.serponchjus.length, 0);
});

function assignHunter(state, owner, lane = 0) {
  const village = state.players[owner].villages[lane];
  const resident = village.residents[0];
  assert.ok(E.Buildings.buildT1(state, owner, lane, "artisanat"));
  assert.ok(E.Economy.assignResidentMission(state, owner, lane, resident.id, "chasse"));
  return { village, resident };
}

test("only a resident on the Chasse task automatically hunts and prioritizes the Serponchju over meat", () => {
  const state = make("combat");
  const home = state.players.red.villages[0];
  home.biome = "plaine";
  const animal = E.Serponchju.spawn(state, "fortune", () => 0.1);
  const archer = E.Units.create("red", home.lane, "habitant", { profession: "chasseur" });
  Object.assign(archer, { position: animal.position - 0.4, terrainOffset: animal.terrainOffset, damage: config.hp + 1 });
  state.units.push(archer);
  E.Combat.update(state, 0.1);
  archer.stance = "defense";
  E.Combat.update(state, 0.1);
  assert.equal(animal.hp, config.hp, "An Archer in attack or defense does not target wildlife");
  assert.equal(E.Serponchju.hit(state, animal, home, home.residents[0], config.hp), false, "An idle resident cannot hit it");

  const { village, resident } = assignHunter(state, "red");
  state.units.length = 0;
  resident.workTimer = E.Config.temporaryProduction.huntingInterval - 0.05;
  const before = state.players.red.gold, stockedMeat = village.resources.viande;
  E.Economy.updateProduction(state, 0.1);
  assert.equal(resident.workPhase, "huntingSerponchju");
  assert.ok(resident.workPosition > 0, "The hunter approaches automatically from his village");
  assert.equal(animal.hp, config.hp, "The initial distance requires an approach");
  assert.equal(village.resources.viande, stockedMeat);
  const priorRandom = Math.random;
  Math.random = () => 0;
  try {
    for (let i = 0; i < 250 && animal.hp > 0; i++) {
      state.elapsed += 0.1;
      E.Serponchju.update(state, 0.1, () => 0.99);
      E.Economy.updateProduction(state, 0.1);
    }
  } finally { Math.random = priorRandom; }
  assert.equal(animal.hp, 0);
  assert.equal(state.players.red.gold - before, 300);
  assert.equal(state.serponchjus.length, 0);
  assert.equal(village.resources.viande, stockedMeat, "The usual hunt waits during the whole pursuit");
  assert.equal(E.Serponchju.hit(state, animal, village, resident, 100), false);
  assert.equal(state.serponchjuRewards.length, 1);
  E.Economy.updateProduction(state, 0.1);
  assert.equal(resident.workPhase, "hunting");
  assert.ok(village.resources.viande > stockedMeat, "The previous meat counter resumes after the kill");
});

test("hunters stay in their own region, and changing their task stops targeting", () => {
  const state = make("regions");
  const { village, resident } = assignHunter(state, "red");
  const otherLane = E.Serponchju.spawn(state, "fortune", () => 0.4);
  const enemy = E.Serponchju.spawn(state, "destiny", () => 0.6);
  assert.equal(E.Serponchju.hunt(state, village, resident, 7.5, 0.1), false);
  assert.equal(E.Serponchju.hit(state, otherLane, village, resident, config.hp), false);
  assert.equal(E.Serponchju.hit(state, enemy, village, resident, config.hp), false);
  const local = E.Serponchju.spawn(state, "fortune", () => 0.1);
  E.Economy.updateProduction(state, 0.1);
  assert.equal(resident.workPhase, "huntingSerponchju");
  assert.ok(E.Economy.assignResidentMission(state, "red", village.lane, resident.id, "disponible"));
  E.Economy.updateProduction(state, 0.1);
  assert.equal(local.hp, config.hp);
  assert.equal(resident.workPhase, null);
});

test("a blue last hit produces one private bonus draw, including when a snapshot is repeated", () => {
  const state = make("private");
  const authority = E.MythologyMatch.createAuthority({ random: () => 0.4 });
  authority.sync(state);
  const red = authority.view("red"), blue = authority.view("blue");
  state.elapsed += 2;
  const { village, resident } = assignHunter(state, "blue");
  const animal = E.Serponchju.spawn(state, "fortune", () => 0.6);
  assert.equal(E.Serponchju.hit(state, animal, village, resident, 1), false);
  assert.equal(E.Serponchju.hit(state, animal, village, resident, config.hp, () => 0.9), true);
  assert.equal(state.serponchjuRewards[0].kind, "legend");
  const snapshot = JSON.parse(JSON.stringify(state));
  authority.sync(snapshot); authority.sync(snapshot);
  const result = authority.view("blue");
  assert.equal(result.pendingCount, blue.pendingCount + 1);
  assert.equal(result.pending.id, blue.pending.id);
  assert.equal(result.queue.at(-1).availableAt, state.elapsed);
  assert.equal(result.nextAt, blue.nextAt);
  assert.equal(authority.view("red").pendingCount, red.pendingCount);
  assert.ok(!JSON.stringify(authority.view("red")).includes(result.queue.at(-1).id));
});

test("the starred variant pays one star to the killing camp's profile without awarding gold", () => {
  const state = make("destiny");
  const { village, resident } = assignHunter(state, "blue", 1);
  const animal = E.Serponchju.spawn(state, "destiny", () => 0.9);
  const gold = state.players.blue.gold;
  assert.equal(E.Serponchju.hit(state, animal, village, resident, config.hp - 1), false);
  assert.equal(E.Serponchju.hit(state, animal, village, resident, 1), true);
  assert.equal(state.players.blue.gold, gold);
  const calls = [], profile = { grant(key, amount) { calls.push([key, amount]); return amount; } };
  const snapshot = JSON.parse(JSON.stringify(state));
  assert.equal(E.Serponchju.claimStars(snapshot, ["red"], profile), 0);
  assert.equal(E.Serponchju.claimStars(snapshot, ["blue"], profile), 1);
  assert.equal(E.Serponchju.claimStars(snapshot, ["blue"], profile), 0);
  assert.deepEqual(calls, [[`destiny:serponchju:${animal.id}:blue`, 1]]);
});

// ── Ajout du concepteur du 1er décembre 2026 : promenade en bonds, eau, glisser-déposer ──────────────────────────
const regionOk = (animal, limits) => animal.position >= limits.low - 1e-6 && animal.position <= limits.high + 1e-6;
const dryHere = (state, animal) => E.Serponchju.dry(state, E.Serponchju.regionOf(animal), animal.lanePosition, animal.position, animal.terrainOffset);

test("the Serponchju bounds along circular arcs, lands between arcs and never steps into the lake or the sea", () => {
  for (const [biome, lake] of [["plaine", false], ["littoral", false], ["plaine", true]]) {
    const state = make(`walk-${biome}`);
    const home = state.players.red.villages[0];
    home.biome = biome;
    // Lac au milieu des champs, en travers de sa promenade (plus grand que celui d'A Fata, posé devant les champs) :
    // il en fait le tour ; sa bande, rétrécie par l'eau, ne le retient plus 90 % du temps (seuil réservé au cas sans lac).
    if (lake) home.terrain = { lake: { x: 0, z: 0.9, rx: 0.221, rz: 0.508, seed: 1 } };
    const animal = E.Serponchju.spawn(state, "fortune", randomSequence(0.1, 0, 0.2));
    assert.ok(animal && dryHere(state, animal), `${biome} : apparition sur la terre`);
    const width = (biome === "littoral" ? config.coastPath : config.path).width;
    const wide = { low: config.roam.region.min, high: config.roam.region.max };
    let rests = 0, curved = 0, inBand = 0, previous = { ...animal };
    const startHops = animal.hops;
    for (let i = 0; i < 2400; i++) {
      state.elapsed += 0.05;
      E.Serponchju.update(state, 0.05, () => 0.99);
      assert.ok(dryHere(state, animal), `${biome} : jamais dans l'eau (position ${animal.position.toFixed(2)}, décalage ${animal.terrainOffset.toFixed(2)})`);
      assert.ok(regionOk(animal, wide) && Math.abs(animal.terrainOffset) <= E.Config.characterAI.columnHalfWidth, `${biome} : reste dans sa région`);
      if (regionOk(animal, animal) && Math.abs(animal.terrainOffset) <= width + 1e-6) inBand++;
      if (animal.route && Math.abs(animal.route.sweep) > 0.5) curved++;
      if (animal.rest > 0 && !(previous.rest > 0)) {
        rests++;
        assert.equal(animal.hops, Math.round(animal.hops), "Il touche le sol à chaque fin d'arc");
      }
      const step = Math.hypot(E.CharacterAI.world(state, animal).x - E.CharacterAI.world(state, previous).x,
        E.CharacterAI.world(state, animal).z - E.CharacterAI.world(state, previous).z);
      assert.ok(step <= config.walkSpeed * E.Config.boardProjection.positionScale * 0.05 + 1e-6, "Vitesse de marche respectée");
      previous = { ...animal };
    }
    if (!lake) assert.ok(inBand / 2400 > 0.9, `${biome} : presque toujours dans sa bande de promenade (${inBand})`);
    assert.ok(rests >= 10, `${biome} : des pauses entre les arcs (${rests})`);
    assert.ok(curved > 100, `${biome} : des arcs de cercle, pas des lignes droites`);
    assert.ok(animal.hops - startHops > 60, `${biome} : de nombreux petits bonds`);
    assert.ok(JSON.parse(JSON.stringify(animal)).route !== undefined, "État transmissible tel quel au réseau");
  }
});

test("a Serponchju caught by a new lake hops out of the water and stays on dry land", () => {
  const state = make("escape");
  const home = state.players.red.villages[0];
  home.biome = "plaine";
  const animal = E.Serponchju.spawn(state, "fortune", randomSequence(0.1, 0, 0.2));
  home.terrain = { lake: { x: 0, z: 0, rx: 0.5, rz: 0.3, seed: 1 } };
  Object.assign(animal, { position: E.Board.combatPosition(-E.Config.environment3d.regionZ), terrainOffset: 0, route: null, rest: 0 });
  assert.equal(dryHere(state, animal), false, "Le lac apparaît sous lui");
  let dryAt = null;
  for (let i = 0; i < 600; i++) {
    state.elapsed += 0.05;
    E.Serponchju.update(state, 0.05, () => 0.99);
    if (dryAt === null && dryHere(state, animal)) dryAt = i;
    if (dryAt !== null) assert.ok(dryHere(state, animal), "Une fois sorti, il ne retourne pas dans l'eau");
  }
  assert.ok(dryAt !== null && dryAt < 100, "Il sort de l'eau en quelques secondes");
});

test("dropping a resident on a Serponchju of its own region orders the Chasse on that animal first", () => {
  const state = make("drop-own");
  const home = state.players.red.villages[0];
  home.biome = "plaine";
  assert.ok(E.Buildings.buildT1(state, "red", 0, "artisanat"));
  const near = E.Serponchju.spawn(state, "fortune", randomSequence(0.1, 0, 0.2));
  const far = E.Serponchju.spawn(state, "fortune", randomSequence(0.1, 1, 0.9));
  Object.assign(far, { rest: 1e9 }); Object.assign(near, { rest: 1e9 }); // immobiles pour la mesure
  const resident = home.residents[0];
  const order = E.Serponchju.dropOrder(state, "red", far.id);
  assert.deepEqual({ mission: order.mission, choice: order.choice, lane: order.lane, own: order.own }, { mission: "chasse", choice: null, lane: 0, own: true });
  assert.equal(E.Serponchju.dropOrder(state, "blue", far.id).mission, "attaque", "Pour l'adversaire, c'est sa région adverse");
  assert.ok(E.Serponchju.command(state, "red", 0, resident.id, order));
  assert.equal(resident.mission, "chasse");
  assert.equal(resident.serponchjuTarget, far.id);
  const random = Math.random;
  Math.random = () => 0;
  try {
    for (let i = 0; i < 400 && far.hp > 0; i++) { state.elapsed += 0.1; E.Economy.updateProduction(state, 0.1); }
  } finally { Math.random = random; }
  assert.equal(far.hp, 0, "Le Serponchju désigné tombe d'abord");
  assert.equal(near.hp, config.hp, "Le plus proche attend son tour");
  assert.equal(state.serponchjuRewards.at(-1).ownerId, "red");
  // Un chasseur déjà à la tâche change seulement de cible.
  const other = E.Serponchju.spawn(state, "fortune", randomSequence(0.1, 0.5, 0.2));
  assert.ok(E.Serponchju.command(state, "red", 0, resident.id, E.Serponchju.dropOrder(state, "red", other.id)));
  assert.equal(resident.serponchjuTarget, other.id);
  assert.ok(E.Economy.assignResidentMission(state, "red", 0, resident.id, "disponible"));
  assert.equal(resident.serponchjuTarget, undefined, "Un nouvel ordre efface la cible");
});

test("on an enemy-region Serponchju the resident attacks as an Archer: the animal first, then the enemy village", () => {
  const state = make("drop-enemy");
  state.preparationRemaining = 0;
  for (const player of Object.values(state.players)) player.villages[0].biome = "plaine"; // pas de traversée en mer
  const animal = E.Serponchju.spawn(state, "fortune", randomSequence(0.6, 0.6, 0.6));
  animal.rest = 1e9;
  assert.equal(E.Serponchju.regionOf(animal), "blue");
  const resident = state.players.red.villages[0].residents[0];
  const order = E.Serponchju.dropOrder(state, "red", animal.id);
  assert.deepEqual({ mission: order.mission, choice: order.choice }, { mission: "attaque", choice: "chasseur" });
  assert.ok(E.Serponchju.command(state, "red", 0, resident.id, order));
  const unit = state.units.find(entry => entry.id === resident.unitId);
  assert.equal(unit.profession, "chasseur");
  assert.equal(unit.serponchjuTarget, animal.id);
  Object.assign(unit, { hp: 1e6, maxHp: 1e6 });
  const enemy = state.players.blue.villages[0], gold = state.players.red.gold;
  const random = Math.random;
  Math.random = () => 0;
  try {
    for (let i = 0; i < 900 && animal.hp > 0; i++) {
      state.elapsed += 0.1;
      E.Combat.update(state, 0.1);
      assert.equal(enemy.hp, enemy.maxHp, "Le village attend tant que le Serponchju vit");
    }
  } finally { Math.random = random; }
  assert.equal(animal.hp, 0);
  assert.equal(state.players.red.gold - gold, config.gold, "Le gain revient au camp de l'Archer");
  for (let i = 0; i < 900 && enemy.hp === enemy.maxHp; i++) { state.elapsed += 0.1; E.Combat.update(state, 0.1); }
  assert.ok(enemy.hp < enemy.maxHp, "Puis l'Archer attaque le village adverse");
  assert.equal(unit.serponchjuTarget, undefined);
});

test("a deployed defender keeps the Serponchju order through its return to the village", () => {
  const state = make("drop-pending");
  state.preparationRemaining = 0;
  for (const player of Object.values(state.players)) player.villages[0].biome = "plaine";
  const animal = E.Serponchju.spawn(state, "fortune", randomSequence(0.6, 0.6, 0.6));
  animal.rest = 1e9;
  const resident = state.players.red.villages[0].residents[0];
  assert.ok(E.Economy.assignResidentMission(state, "red", 0, resident.id, "defense"));
  const guard = state.units.find(entry => entry.id === resident.unitId);
  for (let i = 0; i < 100; i++) E.Combat.update(state, 0.1);
  assert.ok(E.Serponchju.command(state, "red", 0, resident.id, E.Serponchju.dropOrder(state, "red", animal.id)));
  assert.equal(resident.pendingSerponchju, animal.id);
  for (let i = 0; i < 400 && state.units.includes(guard); i++) E.Combat.update(state, 0.1);
  const archer = state.units.find(entry => entry.id === resident.unitId);
  assert.ok(archer && archer !== guard, "Rentré puis reparti en Archer");
  assert.equal(archer.serponchjuTarget, animal.id);
  assert.equal(resident.pendingSerponchju, undefined);
});
