"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
global.window = global;
for (const name of ["config", "biomes", "crops", "livestock", "equipment", "units", "buildings", "transport",
  "animals", "economy", "board", "mythology-data", "mythology-effects", "mythology-match", "serponchju", "combat"]) require(`../js/${name}`);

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
