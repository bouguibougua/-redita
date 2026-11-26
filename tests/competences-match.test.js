"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

function fixture(profile) {
  const context = vm.createContext({ window: { localStorage: { getItem: () => JSON.stringify(profile) } }, console });
  for (const name of ["config", "competences-data", "competences-profile", "competences-match", "biomes",
    "crops", "livestock", "units", "buildings", "transport", "equipment", "animals", "economy", "board",
    "mythology-data", "mythology-effects", "mythology-match"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", name + ".js"), "utf8"), context, { filename: name + ".js" });
  }
  const E = context.window.Eredita;
  const state = E.Board.createState("classic");
  state.phase = "running";
  return { E, state };
}

test("only equipped skills apply their exact rank to the proper player", () => {
  const levels = { "0-0": 2, "0-1": 3, "0-2": 3, "1-1": 2, "1-2": 2, "3-4": 2, "3-11": 2 };
  const { E, state } = fixture({ levels, equipped: ["0-0", "0-1", "1-1", "1-2", "3-4", "3-11"] });
  const red = state.players.red;
  const blue = state.players.blue;
  blue.competenceLoadout = E.CompetenceMatch.networkLoadout([["0-0", 1], ["0-0", 3], ["0-1", 4], ["fake", 2]]);
  E.CompetenceMatch.start(state, "host");
  assert.equal(red.villages[0].maxHp, E.Config.village.T1.hp + 75);
  assert.equal(blue.villages[0].maxHp, E.Config.village.T1.hp);
  for (const player of [red, blue]) {
    const village = player.villages[0];
    const resident = village.residents[0];
    const base = E.Config.units.habitant;
    const stats = E.Economy.residentStats(state, village, resident);
    assert.equal(stats.maxHp, base.hp + (player === red ? 6 : 0));
    assert.equal(stats.damage, base.damage + (player === red ? 2 : 1));
    assert.ok(E.Economy.deployResident(state, player.id, village.lane, resident.id, "attaque"));
    const unit = state.units.find(unit => unit.residentId === resident.id);
    const role = E.Config.units[unit.role];
    assert.equal(unit.maxHp, role.hp + (player === red ? 6 : 0));
    assert.equal(unit.damage, role.damage + (player === red ? 2 : 1));
    assert.equal(unit.speed, role.speed);
  }
  const field = red.villages.find(village => village.biome === "plaine");
  red.gold = 1000;
  assert.ok(E.Crops.place(state, "red", field.lane, 0, "ble"));
  assert.equal(field.slots[0].content.hp, E.Config.crops.ble.hp + 40);
  const quote = E.Crops.upgradeQuote(state, "red", field.lane, 0);
  const initialGold = red.gold;
  assert.equal(quote.gold, 135);
  assert.ok(E.Crops.upgrade(state, "red", field.lane, 0));
  assert.equal(red.gold, initialGold - quote.gold);
  const buildQuote = E.Buildings.buildQuote(state, "red", field.lane, "boucherie");
  assert.equal(buildQuote.gold, E.Config.building.T1.gold * .9);
  assert.ok(E.Buildings.buildT1(state, "red", field.lane, "boucherie"));
  assert.equal(red.gold, initialGold - quote.gold - buildQuote.gold);
});

test("the tutorial and the enemy AI do not inherit the local player's progression", () => {
  const { E, state } = fixture({ levels: { "1-1": 3 }, equipped: ["1-1"] });
  E.CompetenceMatch.start(state, "tutorial");
  assert.equal(state.players.red.villages[0].hp, E.Config.village.T1.hp);
  const solo = E.Board.createState();
  E.CompetenceMatch.start(solo, "solo");
  assert.equal(solo.players.red.villages[0].hp, E.Config.village.T1.hp + 100);
  assert.equal(solo.players.blue.villages[0].hp, E.Config.village.T1.hp);
});

test("profiles and network loadouts keep only the first 32 valid equipped skills", () => {
  const equipped = [0, 1, 2].flatMap(branch => Array.from({ length: 16 }, (_, i) => branch + "-" + i));
  const levels = Object.fromEntries(equipped.map(id => [id, 1]));
  const { E } = fixture({ levels, equipped });
  const expected = equipped.slice(0, 32);
  assert.deepEqual(Object.keys(E.CompetenceMatch.playerLoadout()), expected);
  assert.deepEqual(Object.keys(E.CompetenceMatch.networkLoadout(Object.entries(levels))), expected);
});

test("repair and the accelerated draw keep separate match timers", () => {
  const { E, state } = fixture({ levels: { "1-15": 3, "2-11": 3 }, equipped: ["1-15", "2-11"] });
  E.CompetenceMatch.start(state, "solo");
  state.reinforcementEpoch = "skill-test";
  const authority = E.MythologyMatch.createAuthority({ random: () => 0.5 });
  authority.sync(state);
  assert.equal(authority.view("red").nextAt, 105);
  assert.equal(authority.view("blue").nextAt, 120);
  const village = state.players.red.villages[0];
  village.hp -= 50;
  E.CompetenceMatch.damageVillage(state, village);
  state.elapsed = 24;
  E.CompetenceMatch.repairVillages(state, 1);
  assert.equal(village.hp, village.maxHp - 50);
  state.elapsed = 26;
  E.CompetenceMatch.repairVillages(state, 2);
  assert.equal(village.hp, village.maxHp - 47);
});
