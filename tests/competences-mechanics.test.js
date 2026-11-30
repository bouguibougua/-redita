"use strict";
// Mécaniques validées le 24/11/2026 : Chasse +, Last Stand, Rage, Défenseur, Héritage, Défense à distance, Réincarnation.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const files = ["config", "competences-data", "competences-profile", "competences-match", "biomes", "crops", "livestock", "units",
  "buildings", "transport", "equipment", "animals", "economy", "board", "bad-omen", "mythology-data", "mythology-effects", "combat"];

// Partie de test : profil local en mémoire, rangs équipés donnés, deux plaines par camp.
function fixture(levels = {}, biomes = ["plaine", "plaine"]) {
  const store = new Map([["eredita-player-v5", JSON.stringify({ levels, equipped: Object.keys(levels), neutral: 100, banks: [1, 2, 3, 4] })]]);
  const localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)) };
  const context = vm.createContext({ window: { localStorage }, console });
  for (const name of files) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", name + ".js"), "utf8"), context, { filename: name + ".js" });
  const E = context.window.Eredita;
  const state = E.Board.createState("simplified");
  for (const player of Object.values(state.players)) player.villages.forEach((village, i) => {
    village.biome = biomes[i] || "plaine"; village.slots = E.Biomes.createSlots(village.biome);
  });
  E.CompetenceMatch.start(state, "solo");
  Object.assign(state, { phase: "running", paused: false, preparationRemaining: 0, elapsed: 0 });
  return { E, state, store, profile: () => JSON.parse(store.get("eredita-player-v5")) };
}
// Fait avancer le combat seul (le temps de jeu est tenu par le test).
function run(E, state, seconds, step = .02, each) {
  for (let t = 0; t < seconds - 1e-9; t += step) { state.elapsed += step; E.Combat.update(state, step); each?.(state); }
}
function enemy(E, state, owner, position, hp = 100000, lane = 0) {
  const unit = E.Units.create(owner, lane, "habitant", { stance: "defense" });
  Object.assign(unit, { position, hp, maxHp: hp, damage: 0, speed: 0, terrainOffset: 0, lanePosition: lane });
  state.units.push(unit); return unit;
}

test("BEN-03 Chasse + : tirage entier borné, chasse et pêche seulement", () => {
  const { E, state } = fixture({ "3-2": 3 });
  const village = state.players.red.villages[0];
  assert.deepEqual([village.competenceBonuses.huntBonusMin, village.competenceBonuses.huntBonusMax], [2, 4]);
  for (const [rank, min, max] of [[1, 0, 2], [2, 1, 3], [3, 2, 4]]) {
    const { E: F, state: s } = fixture({ "3-2": rank });
    const seen = new Set();
    for (let i = 0; i < 4000; i++) {
      const value = F.CompetenceMatch.huntBonus(s.players.red.villages[0]);
      assert.ok(Number.isInteger(value) && value >= min && value <= max, `rang ${rank} : ${value}`);
      seen.add(value);
    }
    assert.deepEqual([...seen].sort(), Array.from({ length: max - min + 1 }, (_, i) => min + i), "bornes incluses");
    assert.equal(F.CompetenceMatch.huntBonus(s.players.red.villages[0], () => .999999), max);
  }
  // Pêche réelle : chaque récolte ajoute exactement la récolte normale + 2 à 4 poissons, dans la banque du village.
  const coast = fixture({ "3-2": 3 }, ["littoral", "plaine"]);
  const port = coast.state.players.red.villages[0], fisher = port.residents[0];
  // Pêcheur posé directement (la Boucherie requise par la tâche n'est pas le sujet du test).
  Object.assign(fisher, { mission: "peche", profession: "pecheur", workTimer: 0 }); port.jobs.peche = 1;
  const harvest = () => {
    fisher.workTimer = coast.E.Config.temporaryProduction.fishingInterval - .001;
    const before = port.resources.poisson; coast.E.Economy.updateProduction(coast.state, .002); return port.resources.poisson - before;
  };
  const saved = port.competenceBonuses; port.competenceBonuses = {};
  const normal = harvest(); port.competenceBonuses = saved;
  const extras = Array.from({ length: 300 }, () => Math.round((harvest() - normal) * 1e6) / 1e6);
  assert.ok(extras.every(extra => [2, 3, 4].includes(extra)), "bonus du même type ajouté à la récolte normale");
  // Agriculture et élevage n'utilisent pas ce bonus.
  const source = fs.readFileSync(path.join(__dirname, "..", "js", "economy.js"), "utf8");
  assert.equal(source.match(/huntBonus\(/g).length, 2, "appelé uniquement par la pêche et la chasse");
});

test("DEF-08 Last Stand : strictement sous 50 %, avant la mort et avant Immortel", () => {
  const { E, state } = fixture({ "1-7": 3 });
  const village = state.players.red.villages[0];
  assert.ok(E.Economy.deployResident(state, "red", 0, village.residents[0].id, "attaque"));
  const troop = state.units.at(-1);
  troop.maxHp = 100;
  for (const [hp, expected] of [[60, 20], [50, 20], [49, 14], [10, 14]]) {
    troop.hp = hp; assert.equal(E.CompetenceMatch.incomingDamage(state, troop, 20), expected, `${hp} PV`);
  }
  troop.hp = 49; assert.equal(E.CompetenceMatch.incomingDamage(state, troop, 20), 14);
  troop.hp = 50; assert.equal(E.CompetenceMatch.incomingDamage(state, troop, 20), 20, "se désactive à 50 %");
  troop.hp = 30; assert.equal(E.CompetenceMatch.incomingDamage(state, troop, 20), 14, "se réactive");
  // Dans le combat : la réduction s'applique avant Immortel (12 → 8,4 : la troupe survit sans Immortel).
  village.competenceBonuses = { ...village.competenceBonuses, survivalChance: 1 };
  const foe = enemy(E, state, "blue", 40, 1000);
  Object.assign(foe, { damage: 12, stance: "attack" });
  Object.assign(troop, { hp: 10, position: 40, lanePosition: 0, terrainOffset: 0, stance: "defense", speed: 0, damage: 0 });
  troop.attackCooldown = foe.attackCooldown = 0;
  E.Combat.update(state, .01);
  assert.equal(Math.round(troop.hp * 1000) / 1000, 1.6, "8,4 dégâts reçus, Immortel non déclenché");
});

test("ATQ-16 Rage : compteur par troupe, 10 cumuls maximum, +60 % au rang 3", () => {
  const { E, state } = fixture({ "0-15": 3 });
  const village = state.players.red.villages[0];
  assert.deepEqual([village.competenceBonuses.rage, village.competenceBonuses.rageMaxStacks], [.06, 10]);
  const troops = village.residents.slice(0, 2).map(resident => {
    assert.ok(E.Economy.deployResident(state, "red", 0, resident.id, "attaque")); return state.units.at(-1);
  });
  const targets = [enemy(E, state, "blue", 40), enemy(E, state, "blue", 40, 100000, 1)];
  troops.forEach((troop, i) => Object.assign(troop, { position: 40, lane: i, lanePosition: i, originLane: 0, terrainOffset: 0, speed: 0, attackCooldown: 0 }));
  const hits = [[], []];
  const before = targets.map(target => target.hp);
  run(E, state, 20, .005, s => targets.forEach((target, i) => {
    if (target.hp < before[i]) { hits[i].push(s.elapsed); before[i] = target.hp; }
  }));
  const base = E.Config.combat.attackInterval;
  for (const times of hits) {
    const gaps = times.slice(1).map((time, i) => time - times[i]);
    gaps.forEach((gap, i) => assert.ok(Math.abs(gap - base / (1 + .06 * Math.min(i + 1, 10))) < .011, `coup ${i + 2} : ${gap}`));
    assert.ok(Math.min(...gaps) >= base / 1.6 - .011, "jamais plus de +60 %");
  }
  troops.forEach(troop => assert.ok(troop.rageStacks <= 10 && troop.rageStacks === 10));
  // Compteurs indépendants ; changement de cible : remise à zéro et premier coup à la cadence normale.
  assert.notEqual(troops[0].competenceTarget, troops[1].competenceTarget);
  targets[0].hp = 0; E.Combat.settleDeaths(state);
  const next = enemy(E, state, "blue", 40);
  const last = hits[0].at(-1), start = next.hp;
  let first = null;
  run(E, state, 3, .005, s => { if (first === null && next.hp < start) first = s.elapsed; });
  assert.ok(first !== null && first - last >= base - .011, "nouvelle cible : intervalle normal");
  assert.equal(troops[0].rageStacks, Math.min(troops[0].competenceStreak, 10));
  assert.ok(troops[0].competenceStreak < 10, "compteur reparti de zéro");
});

test("DEF-05 Défenseur : limite par village, population, places libérées", () => {
  const { E, state } = fixture({ "1-4": 2 });
  const [first, second] = state.players.red.villages;
  for (const village of [first, second]) {
    village.population = village.residents.length;
    const before = village.population;
    const assigned = village.residents.filter(resident => E.Economy.assignResidentMission(state, "red", village.lane, resident.id, "defenseur")).length;
    assert.equal(assigned, 3, `village ${village.lane + 1} : 3 défenseurs maximum`);
    assert.equal(E.CompetenceMatch.defenders(village).length, 3);
    assert.equal(village.population, before, "les défenseurs comptent toujours dans la population");
    assert.ok(village.residents.filter(r => r.mission === "defenseur").every(r => r.unitId));
  }
  // Sans la compétence, la tâche n'existe pas.
  const blue = state.players.blue.villages[0];
  assert.equal(E.Economy.assignResidentMission(state, "blue", 0, blue.residents[0].id, "defenseur"), false);
  // Mort d'un défenseur : place libérée immédiatement.
  const fallen = first.residents.find(r => r.mission === "defenseur");
  state.units.find(u => u.id === fallen.unitId).hp = 0; E.Combat.settleDeaths(state);
  assert.equal(E.CompetenceMatch.defenders(first).length, 2);
  const spare = first.residents.find(r => r.mission === "disponible");
  assert.ok(E.Economy.assignResidentMission(state, "red", 0, spare.id, "defenseur"));
  // Changement de tâche : la place se libère dès l'ordre donné.
  const leaving = first.residents.find(r => r.mission === "defenseur");
  assert.ok(E.Economy.assignResidentMission(state, "red", 0, leaving.id, "attaque"));
  assert.equal(E.CompetenceMatch.defenders(first).length, 2);
  // Comportement : un ennemi dans le territoire est attaqué, un ennemi au-delà de la moitié de colonne est ignoré.
  const guard = state.units.find(u => u.villageGuard && u.originLane === 0 && u.residentId !== leaving.id);
  const far = enemy(E, state, "blue", 70, 1000, 0);
  run(E, state, 4);
  assert.equal(far.hp, 1000, "pas de poursuite hors du territoire");
  assert.ok(guard.position < 50, "le défenseur reste sur son territoire");
  const intruder = enemy(E, state, "blue", 30, 1000, 0);
  run(E, state, 12);
  assert.ok(intruder.hp < 1000, "l'intrus est attaqué");
  intruder.hp = 0; far.hp = 0; E.Combat.settleDeaths(state);
  run(E, state, 12);
  const post = E.CompetenceMatch.defenderPost(state, first, guard.residentId);
  assert.ok(Math.abs(guard.position - post.position) < 1.5, "retour au poste");
});

test("MAL-06 Héritage : alliés vivants du rayon, une fois, jamais si Immortel sauve", () => {
  const { E, state } = fixture({ "2-5": 3 });
  assert.equal(E.CompetenceMatch.heritageRadius(), 2 * E.Config.economicHitboxes.cropRadius, "rayon d'une largeur de champ");
  const village = state.players.red.villages[0];
  const troops = village.residents.slice(0, 4).map(resident => {
    assert.ok(E.Economy.deployResident(state, "red", 0, resident.id, "attaque")); return state.units.at(-1);
  });
  const scale = E.Config.boardProjection.positionScale, radius = E.CompetenceMatch.heritageRadius();
  const [dying, near, full, far] = troops;
  Object.assign(dying, { position: 40, lanePosition: 0, terrainOffset: 0 });
  Object.assign(near, { position: 40 + radius * .5 / scale, lanePosition: 0, terrainOffset: 0, hp: 20 });
  Object.assign(full, { position: 40, lanePosition: 0, terrainOffset: .2, hp: full.maxHp - 4 });
  Object.assign(far, { position: 40 + radius * 1.3 / scale, lanePosition: 0, terrainOffset: 0, hp: 20 });
  const foe = enemy(E, state, "blue", 40.5, 30);
  dying.hp = 0; E.Combat.settleDeaths(state);
  assert.equal(near.hp, 35, "+15 PV");
  assert.equal(full.hp, full.maxHp, "plafonné aux PV maximums");
  assert.equal(far.hp, 20, "hors du rayon");
  assert.equal(foe.hp, 30, "pas d'ennemi soigné");
  assert.equal(state.competenceEffects.filter(effect => effect.kind === "heritage").length, 1, "un seul soin par mort");
  E.Combat.settleDeaths(state);
  assert.equal(near.hp, 35, "pas de second soin");
  // Immortel empêche la mort : pas d'Héritage.
  village.competenceBonuses = { ...village.competenceBonuses, survivalChance: 1 };
  Object.assign(near, { hp: 5, stance: "defense", damage: 0, speed: 0 });
  Object.assign(far, { hp: 20 });
  Object.assign(foe, { hp: 1000, maxHp: 1000, damage: 12, stance: "attack", position: near.position, attackCooldown: 0 });
  run(E, state, .01, .01);
  assert.equal(near.hp, 1, "Immortel");
  assert.equal(state.competenceEffects.filter(effect => effect.kind === "heritage").length, 1, "aucun Héritage déclenché");
});

test("DEF-12 Défense à distance : portée au-delà de la deuxième rangée, cadence exacte", () => {
  for (const [rank, interval] of [[1, 9], [2, 6], [3, 3]]) {
    const { E, state } = fixture({ "1-11": rank });
    const village = state.players.red.villages[0];
    assert.ok(village.competenceTower, "tour créée au lancement");
    const layout = E.CompetenceMatch.towerLayout(state, village);
    // Portée : bord extérieur des champs de la deuxième rangée + marge, sans dépendre des champs présents.
    assert.equal(layout.row, E.Config.villagePresentation.slotsFour[2][1]);
    const margin = E.Config.competences.towerRangeMargin;
    assert.ok(margin > 0 && margin < E.Config.economicHitboxes.cropRadius, "légèrement au-delà");
    assert.ok(Math.abs(layout.range - layout.fieldReach - margin) < 1e-9);
    for (let index = 0; index < 4; index++) {
      const slot = E.Board.slotHitbox(state, village, index);
      const center = { position: slot.position, lanePosition: village.lane, terrainOffset: slot.offset };
      assert.ok(E.CompetenceMatch.towerDistance(state, layout, center) + E.Config.economicHitboxes.cropRadius <= layout.fieldReach + 1e-9);
    }
    village.slots[0].content = { category: "crop", type: "ble", hp: 1, maxHp: 1, level: 1 };
    assert.equal(E.CompetenceMatch.towerLayout(state, village).range, layout.range, "même portée avec ou sans champs");
    village.slots[0].content = null;
    const blue = state.players.blue.villages[0];
    blue.competenceBonuses = village.competenceBonuses;
    assert.ok(Math.abs(E.CompetenceMatch.towerLayout(state, blue).range - layout.range) < 1e-9, "orientation du village");
    // Cadence : ennemi permanent à portée, tirs toutes les « interval » secondes, flèche de 10 dégâts.
    const target = enemy(E, state, "blue", 20);
    const shots = [], hits = [];
    let last = target.hp;
    run(E, state, interval * 3 + .5, .01, s => {
      if (village.competenceTower.shots > shots.length) shots.push(s.elapsed);
      if (target.hp < last) { hits.push(last - target.hp); last = target.hp; }
    });
    assert.equal(shots.length, 4);
    shots.slice(1).forEach((time, i) => assert.ok(Math.abs(time - shots[i] - interval) < .011, `rang ${rank} : ${time - shots[i]}`));
    assert.ok(hits.length >= 3 && hits.every(amount => amount === 10));
    // Pas de cible, pas de tir ; village détruit : la tour cesse.
    target.hp = 0; E.Combat.settleDeaths(state);
    const idle = village.competenceTower.shots;
    run(E, state, interval * 2);
    assert.equal(village.competenceTower.shots, idle);
    enemy(E, state, "blue", 20); village.destroyed = true;
    run(E, state, interval * 2);
    assert.equal(village.competenceTower.shots, idle);
  }
  // Littoral : une seule rangée, la portée la couvre quand même.
  const { E, state } = fixture({ "1-11": 1 }, ["littoral", "plaine"]);
  const coast = E.CompetenceMatch.towerLayout(state, state.players.red.villages[0]);
  assert.equal(coast.row, E.Config.villagePresentation.slotsTwo[0][1]);
});

test("MAL-13 Réincarnation : poussières neutres seulement, une fois par village", () => {
  const { E, state, profile } = fixture({ "2-12": 3 });
  const target = state.players.blue.villages[0];
  target.hp = 0; E.Combat.settleDeaths(state);
  target.hp = 0; E.Combat.applyOvertime(state);
  const rewards = state.players.red.competenceRewards;
  assert.equal(rewards.length, 1);
  assert.equal(rewards[0].amount, 10);
  assert.ok(rewards[0].key.startsWith(state.competenceMatchId));
  assert.deepEqual(Array.from(E.CompetenceMatch.claimRewards(state, ["red"]), r => r.amount), [10]);
  assert.equal(profile().neutral, 110, "solde neutre");
  assert.deepEqual(profile().banks, [1, 2, 3, 4], "aucune réserve spécialisée");
  assert.equal(E.CompetenceMatch.claimRewards(state, ["red"]).length, 0, "reconnexion : pas de double crédit");
  assert.equal(profile().neutral, 110);
  // Les poussières ne modifient pas les compétences équipées de la partie en cours.
  assert.deepEqual(state.players.red.villages[0].competenceBonuses.reincarnationDust, 10);
  const second = state.players.blue.villages[1];
  second.hp = 0; E.Combat.settleDeaths(state);
  assert.equal(state.players.red.competenceRewards.length, 2);
  E.CompetenceMatch.claimRewards(state, ["red"]);
  assert.equal(profile().neutral, 120);
  assert.equal(state.players.blue.competenceRewards, undefined, "le camp sans la compétence ne gagne rien");
});

test("Popups : valeurs définitives lues dans le registre", () => {
  const { E } = fixture();
  const source = fs.readFileSync(path.join(__dirname, "..", "js", "competences-data.js"), "utf8");
  const context = vm.createContext({});
  vm.runInContext(source + ";this.skills = competenceSkills;", context);
  const byId = Object.fromEntries(context.skills.map(entry => [entry.id, entry]));
  const expected = {
    "3-2": [[25, 50, 75], ["+0–2", "+1–3", "+2–4"]],
    "1-7": [[150, 300, 450], ["−10 %", "−20 %", "−30 %"]],
    "0-15": [[250, 500, 750], ["+2 %", "+4 %", "+6 %"]],
    "1-4": [[50, 100, 150], ["1 défenseur", "3 défenseurs", "6 défenseurs"]],
    "2-5": [[50, 100, 150], ["5 PV", "10 PV", "15 PV"]],
    "1-11": [[200, 400, 600], ["9 s", "6 s", "3 s"]],
    "2-12": [[100, 200, 300], ["2 poussières", "6 poussières", "10 poussières"]]
  };
  for (const [id, [prices, starts]] of Object.entries(expected)) {
    assert.deepEqual(Array.from(byId[id].prices), prices, id);
    byId[id].bonuses.forEach((bonus, i) => assert.ok(bonus.startsWith(starts[i]), `${id} : ${bonus}`));
    assert.ok(Object.hasOwn(E.CompetenceMatch.effects, id), `${id} raccordée`);
  }
});

test("BEN-14 Tacticien : transfert d’un habitant vers un autre village, recharge du rang", () => {
  const without = fixture();
  assert.match(without.E.Economy.transferRefusal(without.state, "red", 0, without.state.players.red.villages[0].residents[0].id, 1), /Hors de la colonne du village 1/);
  const { E, state } = fixture({ "3-13": 2 });
  const red = state.players.red, [from, to] = red.villages;
  assert.equal(red.competenceBonuses.transferCooldown, 15, "Rang 2 : 15 s");
  const resident = from.residents[0], before = [from.population, to.population];
  assert.equal(E.Crops.place(state, "red", 0, 0, "ble"), true);
  assert.equal(E.Economy.assignResidentMission(state, "red", 0, resident.id, "agriculture"), true);
  assert.equal(from.jobs.agriculture, 1);
  assert.equal(E.Economy.transferRefusal(state, "red", 0, resident.id, 1), "");
  assert.equal(E.Economy.transferResident(state, "red", 0, resident.id, 1), true);
  assert.deepEqual([from.residents.includes(resident), to.residents.includes(resident), resident.mission], [false, true, "disponible"]);
  assert.deepEqual([from.population, to.population], [before[0] - 1, before[1] + 1]);
  assert.equal(from.jobs.agriculture || 0, 0, "La tâche quittée libère sa place");
  const other = from.residents[0];
  assert.match(E.Economy.transferRefusal(state, "red", 0, other.id, 1), /Tacticien prêt dans 15 s/);
  state.elapsed += 15;
  assert.equal(E.Economy.transferRefusal(state, "red", 0, other.id, 1), "", "Recharge terminée");
  assert.equal(E.Economy.assignResidentMission(state, "red", 0, other.id, "attaque"), true);
  assert.match(E.Economy.transferRefusal(state, "red", 0, other.id, 1), /Rappelez-le/, "Un habitant déployé reste dans sa colonne");
  to.population = to.populationMax;
  assert.match(E.Economy.transferRefusal(state, "red", 0, from.residents.find(r => !r.unitId).id, 1), /Village 2 complet/);
});
