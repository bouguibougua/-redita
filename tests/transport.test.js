"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

global.window = global;
for (const name of ["config", "biomes", "crops", "livestock", "equipment", "units", "buildings", "transport", "animals", "economy", "board", "combat"]) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", "js", `${name}.js`), "utf8"), { filename: name });
}
const E = global.Eredita;
const boat = E.Config.maritime.shop.barque;

function scenario(ownerId = "red", biome = "plaine", ownCoast = false) {
  const state = E.Board.createState("classic");
  state.phase = "running";
  const enemyId = ownerId === "red" ? "blue" : "red";
  const village = state.players[ownerId].villages[0];
  village.biome = ownCoast ? "littoral" : biome;
  village.slots = E.Biomes.createSlots(village.biome);
  state.players[enemyId].villages[0].biome = "littoral";
  state.players[enemyId].villages[0].slots = E.Biomes.createSlots("littoral");
  return { state, village, ownerId, enemyId };
}

function deploy({ state, village, ownerId }, index = 0, profession) {
  const resident = village.residents[index];
  assert.equal(E.Economy.deployResident(state, ownerId, village.lane, resident.id, "attaque", profession), true);
  return state.units.find((unit) => unit.residentId === resident.id);
}

test("one barque purchase unlocks unlimited local boarding in all biomes, only with a Boucherie", () => {
  for (const ownerId of ["red", "blue"]) for (const biome of ["plaine", "montagne", "littoral"]) {
    const { state, village } = scenario(ownerId, biome);
    assert.equal(E.Transport.buy(state, ownerId, 0, "barque"), false);
    assert.equal(E.Buildings.buildT1(state, ownerId, 0, "artisanat"), true);
    assert.equal(E.Transport.shopQuote(state, ownerId, 0, "barque").reason, "Boucherie T1 requise");
    const building = "boucherie";
    assert.equal(E.Buildings.buildT1(state, ownerId, 0, building), true);
    const gold = state.players[ownerId].gold;
    for (let i = 0; i < boat.max; i++) assert.ok(E.Transport.buy(state, ownerId, 0, "barque"));
    assert.equal(village.maritime.barque, boat.max);
    assert.equal(state.players[ownerId].gold, gold - boat.max * boat.gold);
    assert.equal(state.players[ownerId].villages[1].maritime.barque, 0);
    assert.equal(E.Transport.buy(state, ownerId, 0, "barque"), false);
    assert.equal(E.Transport.fleetStatus(state, village).available, Infinity);
    assert.equal(E.Transport.fleetCapacity(state.players[ownerId].villages[1]), 0);
    if (biome !== "littoral") {
      assert.equal(E.Transport.shopQuote(state, ownerId, 0, "voilier").reason, "Littoral requis");
      assert.equal(E.Transport.shopQuote(state, ownerId, 0, "filet").reason, "Littoral requis");
    }
  }
});

test("paused, inactive, destroyed or unaffordable villages cannot buy barques", () => {
  for (const invalidate of [
    (s) => { s.paused = true; },
    (s) => { s.phase = "setup"; },
    (s, v) => { v.destroyed = true; },
    (s) => { s.players.red.gold = boat.gold - 1; }
  ]) {
    const { state, village } = scenario();
    E.Buildings.buildT1(state, "red", 0, "boucherie");
    invalidate(state, village);
    const before = JSON.stringify(state);
    assert.equal(E.Transport.buy(state, "red", 0, "barque"), false);
    assert.equal(JSON.stringify(state), before);
  }
});

test("attackers from any biome automatically cross allied and enemy water in both directions", () => {
  for (const ownerId of ["red", "blue"]) for (const biome of ["plaine", "montagne", "littoral"]) {
    const setup = scenario(ownerId, biome);
    const { state, village } = setup;
    E.Buildings.buildT1(state, ownerId, 0, "boucherie");
    E.Transport.buy(state, ownerId, 0, "barque");
    const unit = deploy(setup);
    let boarded = false;
    for (let i = 0; i < 150; i++) {
      E.Combat.update(state, E.Config.simulation.maxDelta);
      assert.ok(state.units.includes(unit), `${ownerId}/${biome}: the attacker survives the crossing`);
      if (unit.waterOwner) {
        boarded = true;
        assert.equal(unit.waterTransport, "barque");
        assert.equal(unit.transportHomeId, village.id);
        assert.equal(E.Transport.fleetStatus(state, village).available, Infinity);
      }
    }
    assert.equal(boarded, true);
    assert.equal(unit.waterTransport, null);
    assert.equal(unit.transportHomeId, null);
    assert.equal(village.maritime.barque, 1, "The crossing does not consume the boat");
    assert.equal(E.Transport.fleetStatus(state, village).available, Infinity);
  }
});

test("one barque carries every resident simultaneously and stays unlocked after landing, death and a snapshot", () => {
  const setup = scenario();
  const { state, village } = setup;
  village.maritime.barque = 1;
  const range = E.Config.maritime.waterRanges.blue;
  while (village.residents.length < 12) E.Economy.addResident(village);
  const units = village.residents.map((resident, index) => deploy(setup, index, E.Config.combatProfessions[index % E.Config.combatProfessions.length]));
  assert.equal(new Set(units.map(unit => unit.profession)).size, E.Config.combatProfessions.length);
  for (const unit of units) {
    unit.position = range.min + 1;
    assert.equal(E.Transport.updateUnitWaterState(state, unit), true);
    assert.equal(unit.waterTransport, "barque");
    assert.equal(unit.transportHomeId, village.id);
    assert.equal(unit.drowned, false);
    assert.ok(unit.hp > 0);
  }
  assert.deepEqual(E.Transport.fleetStatus(state, village),
    { barque: 1, voilier: 0, capacity: Infinity, occupied: units.length, available: Infinity });
  const [first, second] = units;
  first.position = range.max + 1;
  assert.equal(E.Transport.updateUnitWaterState(state, first), true);
  assert.equal(first.waterTransport, null);
  assert.equal(first.transportHomeId, null);
  second.hp = 0;
  const snapshot = JSON.parse(JSON.stringify(state));
  const restoredVillage = snapshot.players.red.villages[0];
  assert.deepEqual(restoredVillage.maritime, village.maritime);
  assert.deepEqual(E.Transport.fleetStatus(snapshot, restoredVillage),
    { barque: 1, voilier: 0, capacity: Infinity, occupied: units.length - 2, available: Infinity });
  const returning = snapshot.units.find(unit => unit.id === first.id);
  returning.position = range.min + 1;
  assert.equal(E.Transport.updateUnitWaterState(snapshot, returning), true);
  E.Economy.addResident(restoredVillage);
  const next = deploy({ state: snapshot, village: restoredVillage, ownerId: "red" }, restoredVillage.residents.length - 1);
  next.position = range.min + 1;
  assert.equal(E.Transport.updateUnitWaterState(snapshot, next), true);
  assert.equal(E.Transport.fleetStatus(snapshot, restoredVillage).occupied, units.length);
  assert.equal(E.Transport.fleetStatus(snapshot, restoredVillage).available, Infinity);
  assert.equal(restoredVillage.maritime.barque, 1);
});

test("legacy voiliers keep their limited capacity when no barque has been purchased", () => {
  const { state, village } = scenario("red", "littoral");
  village.maritime.voilier = 1;
  const capacity = E.Config.maritime.shop.voilier.capacity;
  assert.equal(E.Transport.fleetCapacity(village), capacity);
  for (let index = 0; index <= capacity; index++) {
    const unit = E.Units.create("red", 0, "habitant");
    unit.position = E.Config.maritime.waterRanges.blue.min + 1;
    state.units.push(unit);
    assert.equal(E.Transport.updateUnitWaterState(state, unit), index < capacity);
    assert.equal(unit.drowned, index === capacity);
  }
  assert.equal(E.Transport.fleetStatus(state, village).available, 0);
});

test("automatic boarding uses only the origin village reserve, including after a lane change", () => {
  const setup = scenario();
  const { state, village } = setup;
  const unit = deploy(setup);
  unit.position = E.Config.maritime.waterRanges.blue.min + 1;
  state.players.blue.villages[0].maritime.barque = 1;
  state.players.red.villages[1].maritime.barque = 1;
  assert.equal(E.Transport.updateUnitWaterState(state, unit), false);
  unit.hp = unit.maxHp;
  unit.drowned = false;
  village.maritime.barque = 1;
  unit.lane = unit.lanePosition = 1;
  state.players.blue.villages[1].biome = "littoral";
  assert.equal(E.Transport.updateUnitWaterState(state, unit), true);
  assert.equal(unit.transportHomeId, village.id);
  assert.equal(E.Transport.fleetStatus(state, village).occupied, 1);
});
