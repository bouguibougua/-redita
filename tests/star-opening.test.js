'use strict';
// Étoile du destin : probabilités, tentatives, récompenses cumulées, légendes, sauvegarde et simulateur.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..');
const Core = require('../js/star-opening-core.js');

// Règles du document (1 % de rouge par clic) : les tests de mécanique les fixent, indépendamment du réglage
// provisoire du jeu (Config.starOpening.mythicChance, TEMP_BALANCE_VALUE), vérifié à part plus bas.
const DOCUMENT_MYTHIC_CHANCE = .01;
// Faux navigateur : mêmes fichiers que le jeu, stockage local en mémoire partagé entre « rechargements ».
function loadGame(storage = new Map(), { rules = 'document' } = {}) {
  const context = vm.createContext({ console, crypto: globalThis.crypto, URLSearchParams, location: { search: '', hostname: 'localhost' } });
  context.window = context;
  context.localStorage = { getItem: key => storage.has(key) ? storage.get(key) : null, setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key) };
  for (const file of ['config.js', 'competences-data.js', 'competences-profile.js', 'mythology-data.js', 'legend-levels.js', 'star-opening-core.js', 'star-opening-profile.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, 'js', file), 'utf8'), context, { filename: file });
    if (file === 'config.js' && rules === 'document') context.Eredita.Config.starOpening.mythicChance = DOCUMENT_MYTHIC_CHANCE;
  }
  return { E: context.Eredita, storage, save: () => JSON.parse(storage.get('eredita-player-v5') || '{}') };
}

const game = loadGame();
const plain = value => JSON.parse(JSON.stringify(value));
const cfg = Core.normalizeConfig(plain(game.E.Config.starOpening));
const legendIds = game.E.Mythology.all.map(legend => legend.id);
const F = .9, U = .1, M = .005;
function run(rolls, forcedLegend = null) {
  let opening = Core.createOpening(cfg, { id: 't', seed: 1, forced: { rolls, legendId: forcedLegend } });
  const steps = [];
  while (!opening.finished) { const result = Core.resolveClick(opening, cfg, { legendIds }); opening = result.opening; steps.push(result.step); }
  return { opening, steps, reward: Core.rewards(opening, cfg) };
}

// ---- Configuration conforme au document ----
assert.deepEqual(cfg.ladder.map(rarity => rarity.dust), [10, 25, 50, 100, 200]);
assert.deepEqual(cfg.rarities.map(rarity => rarity.id), ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic']);
assert.equal(cfg.attemptsPerRarity, 3); assert.equal(cfg.upgradeChance, .25); assert.equal(cfg.mythicChance, .01);
assert.deepEqual(cfg.thresholds, [1, 2, 5, 10]);
assert.equal(legendIds.length, 16, 'La liste réelle des légendes du catalogue est utilisée');

// ---- Un seul tirage par clic, trois issues exclusives ----
assert.equal(Core.outcomeFor(0, 0, cfg), 'mythic');
assert.equal(Core.outcomeFor(.0099, 0, cfg), 'mythic');
assert.equal(Core.outcomeFor(.01, 0, cfg), 'upgrade');
assert.equal(Core.outcomeFor(.2599, 3, cfg), 'upgrade');
assert.equal(Core.outcomeFor(.26, 0, cfg), 'fail');
assert.equal(Core.outcomeFor(.1, 4, cfg), 'fail', 'Au rang doré, plus d’amélioration : 99 % d’échec');
assert.equal(Core.outcomeFor(.005, 4, cfg), 'mythic', 'Au rang doré, 1 % de légende');

// ---- Ouverture : départ blanc, trois tentatives, 10 poussières potentielles ----
const fresh = Core.createOpening(cfg, { seed: 7 });
assert.deepEqual([fresh.rarity, fresh.attempts, Core.potentialDust(fresh.rarity, cfg)], [0, 3, 10]);
assert.equal(run([F, F, F]).reward.dust, 10, 'Trois échecs au blanc : 10 poussières');
assert.equal(run([F, F, F]).steps.length, 3);
// Une amélioration rend toujours trois tentatives, quel que soit le reste.
const reset = run([F, F, U, U, F, F, F]);
assert.deepEqual(reset.steps.map(step => step.attemptsAfter), [2, 1, 3, 3, 2, 1, 0]);
assert.equal(reset.opening.rarity, 2);
// Récompenses cumulées et non substitutives.
assert.equal(run([U, F, F, F]).reward.dust, 35);
assert.equal(run([U, U, F, F, F]).reward.dust, 85);
assert.equal(run([U, U, U, F, F, F]).reward.dust, 185);
assert.equal(run([U, U, U, U, F, F, F]).reward.dust, 385);
assert.deepEqual(run([U, U, U, U, F, F, F]).reward.entries.map(entry => entry.dust), [10, 25, 50, 100, 200]);
// Jamais de redescente ; de 1 à 15 clics.
const longest = run([F, F, U, F, F, U, F, F, U, F, F, U, F, F, F]);
assert.equal(longest.steps.length, 15); assert.equal(longest.reward.dust, 385);
assert.ok(longest.steps.every(step => step.rarityAfter >= step.rarityBefore));
assert.equal(run([M]).steps.length, 1);

// ---- Étoile rouge : fin immédiate, légende + poussières déjà gagnées ----
for (const [rolls, dust] of [[[M], 10], [[U, M], 35], [[U, U, M], 85], [[U, U, U, M], 185], [[U, U, U, U, M], 385]]) {
  const { opening, reward, steps } = run(rolls, legendIds[3]);
  assert.equal(reward.dust, dust); assert.equal(reward.legendId, legendIds[3]); assert.equal(reward.finalRarity, 'mythic');
  assert.equal(opening.finished, true); assert.equal(opening.attempts, 0, 'Les tentatives restantes sont annulées');
  assert.equal(steps.at(-1).outcome, 'mythic');
  assert.throws(() => Core.resolveClick(opening, cfg, { legendIds }), /terminée/);
}
assert.equal(run([U, F, F, M]).reward.dust, 35, 'Rouge après deux échecs au vert');

// ---- Tirage déterministe : un rechargement ne permet pas de retenter ----
const a = Core.createOpening(cfg, { seed: 123456 }), b = Core.createOpening(cfg, { seed: 123456 });
assert.deepEqual(Core.resolveClick(a, cfg, { legendIds }).step, Core.resolveClick(b, cfg, { legendIds }).step);

// ---- Simulateur : 1 % global puis une légende parmi toutes ----
const exact = Core.exactLegendRate(cfg);
let seed = 42; const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const stats = Core.simulate(200000, cfg, legendIds, random);
assert.ok(Math.abs(stats.legendRate - exact) < .002, `Taux de légende ${stats.legendRate} contre ${exact} attendu`);
const perClick = stats.legendCount / (stats.averageClicks * stats.count);
assert.ok(Math.abs(perClick - .01) < .0015, `1 % par clic (mesuré ${perClick})`);
const expectedPerLegend = stats.legendCount / legendIds.length;
assert.ok(Object.values(stats.legends).every(value => Math.abs(value - expectedPerLegend) < expectedPerLegend * .25), 'Chaque légende a la même probabilité');
assert.equal(Object.values(stats.endings).reduce((sum, value) => sum + value, 0), 200000);
assert.ok(stats.averageClicks >= 3 && stats.averageClicks <= 15);
assert.equal(stats.totalDust, Math.round(stats.averageDust * stats.count));

// ---- Niveaux de légende : 1, 2, 5, 10 exemplaires cumulés ----
const level = copies => Core.legendLevel(copies, cfg.thresholds);
assert.deepEqual([0, 1, 2, 3, 4, 5, 9, 10, 11].map(copies => level(copies).level), [0, 1, 2, 2, 2, 3, 3, 4, 4]);
assert.equal(level(3).intoLevel, 1); assert.equal(level(3).neededForNext, 3); assert.equal(level(4).remaining, 1);
assert.equal(level(10).maxed, true); assert.equal(level(11).surplus, 1, 'Doublon au niveau maximal conservé, sans conversion');
assert.deepEqual([0, 1, 2, 4, 10].map(copies => Core.addLegendCopy(copies, cfg.thresholds).mention), ['new', 'level', 'copy', 'level', 'copy']);

// ---- Sauvegarde réelle : crédit d’étoiles, ouverture, distribution unique ----
const storage = new Map();
let session = loadGame(storage);
const profile = () => session.E.StarProfile;
assert.equal(profile().snapshot().count, 100, 'Un nouveau profil commence avec 100 étoiles');
const empty = loadGame(new Map([['eredita-player-v5', JSON.stringify({ destinyStars: { count: 0 } })]]));
assert.equal(empty.E.StarProfile.start(), null, 'Pas d’ouverture sans étoile');
assert.equal(empty.E.StarProfile.snapshot().count, 0, 'La dotation de départ n’est donnée qu’une fois');
assert.equal(profile().grant('partie-1:victoire:red', 1), 1);
assert.equal(profile().grant('partie-1:victoire:red', 1), 0, 'Une seule étoile par victoire');
assert.equal(profile().snapshot().count, 101);
const started = profile().start({ forced: { rolls: [M] } });
assert.equal(started.forced, null, 'Les tirages forcés sont refusés sur la sauvegarde réelle');
assert.equal(profile().snapshot().count, 100, 'L’ouverture consomme l’étoile');
assert.equal(profile().start().id, started.id, 'Recommencer reprend l’ouverture en cours');
assert.equal(profile().snapshot().history.length, 0, 'Une ouverture inachevée ne figure pas dans l’historique');
const firstClick = profile().click();
// « Rechargement » : nouvelle page, même stockage. Le clic déjà joué est conservé, le suivant est imposé par la graine.
session = loadGame(storage);
const reloaded = profile().snapshot().active;
assert.equal(reloaded.clicks, 1); assert.deepEqual(plain(reloaded.history), plain(firstClick.opening.history));
const expectedNext = Core.resolveClick(plain(reloaded), cfg, { legendIds }).step.outcome;
let last = profile().click();
assert.equal(last.step.outcome, expectedNext, 'Le tirage après rechargement est identique : aucune relance gratuite');
while (!last.opening.finished) last = profile().click();
const neutralBefore = session.E.CompetenceProfile.initialDust;
const result = last.opening.result;
const recorded = plain(profile().snapshot().history);
assert.equal(recorded.length, 1, 'Historique enregistré avant la révélation et la touche Continuer');
assert.equal(recorded[0].id, last.opening.id);
assert.deepEqual(recorded[0].result, plain(result));
assert.ok(Number.isSafeInteger(recorded[0].completedAt) && recorded[0].completedAt > 0, 'Date de fin sauvegardée');
assert.equal(session.save().neutral, neutralBefore + result.dust, 'Poussières versées au solde neutre réel');
assert.ok(session.save().claimedRewards.includes(`etoile:${last.opening.id}:poussieres`));
assert.equal(profile().click(), null, 'Plus de clic après la fin');
profile().recover(); profile().recover();
session = loadGame(storage); profile().recover();
assert.deepEqual(plain(profile().snapshot().history), recorded, 'Rechargement et reprises ne dupliquent ni ne redatent l’historique');
assert.equal(session.save().neutral, neutralBefore + result.dust, 'Ni rechargement ni reprise ne versent deux fois');
const done = profile().acknowledge();
assert.equal(done.id, last.opening.id); assert.equal(profile().snapshot().active, null); assert.equal(profile().acknowledge(), null);
assert.equal(session.save().neutral, neutralBefore + result.dust);
assert.equal(session.save().banks, undefined, 'Les réserves de branche ne changent pas');
assert.deepEqual(plain(profile().snapshot().history), recorded, 'Continuer ne crée pas une seconde entrée');

// ---- Légendes : collection réelle et mentions (bac à sable pour forcer le rouge) ----
const legend = legendIds[0];
// Au niveau maximal (10 exemplaires), le doublon est converti en poussières (décision du 29 novembre 2026).
for (const [copies, mention, levelAfter] of [[0, 'new', 1], [1, 'level', 2], [2, 'copy', 2], [4, 'level', 3], [10, 'converted', 4]]) {
  const before = storage.get('eredita-player-v5');
  const sandbox = session.E.StarProfile.createSandbox({ destinyStars: { count: 1 }, legendCollection: copies ? { [legend]: copies } : {} });
  sandbox.start({ forced: { rolls: [U, M], legendId: legend } });
  sandbox.click(); const end = sandbox.click();
  const converted = mention === 'converted';
  assert.equal(end.opening.result.dust, converted ? 35 + 200 : 35); assert.equal(end.opening.result.legend.id, legend);
  assert.equal(end.opening.result.legend.mention, mention); assert.equal(end.opening.result.legend.after.level, levelAfter);
  assert.equal(sandbox.legendStatus(legend).copies, converted ? copies : copies + 1);
  if (converted) {
    assert.equal(end.opening.result.legend.convertedDust, 200);
    assert.deepEqual(plain(end.opening.result.entries.at(-1)), { rarity: 'surplus', label: 'Doublon converti', color: '#FFCA50', dust: 200 });
  }
  assert.equal(storage.get('eredita-player-v5'), before, 'Le bac à sable ne modifie jamais la sauvegarde réelle');
}
// Collection réelle : un exemplaire versé une seule fois.
const real = loadGame(new Map());
real.E.StarProfile.grant('g', 1);
const save = JSON.parse(real.storage.get('eredita-player-v5'));
save.destinyStars.active = Core.createOpening(cfg, { id: 'r1', seed: 9, forced: { rolls: [M], legendId: legend } });
save.destinyStars.count = 0; real.storage.set('eredita-player-v5', JSON.stringify(save));
const realEnd = real.E.StarProfile.click();
assert.equal(realEnd.opening.result.legend.mention, 'new');
real.E.StarProfile.recover(); real.E.StarProfile.acknowledge();
const starterCopies = Object.fromEntries(game.E.Config.legendLevels.starterLegends.map(id => [id, 1]));
assert.deepEqual(real.save().legendCollection, { ...starterCopies, [legend]: 1 }, 'Légendes de départ + la légende obtenue');
assert.equal(real.E.StarProfile.legendStatus(legend).level, 1);
assert.equal(real.E.StarProfile.levelEffects(legend, 2), null, 'Effets de niveau à définir : aucun bonus inventé');

// ---- Historique : ordre, gains de légende figés, isolation et anciens profils ----
const beforeHistorySandbox = storage.get('eredita-player-v5');
const historySandbox = profile().createSandbox({ destinyStars: { count: 2 }, legendCollection: {} });
const common = historySandbox.start({ forced: { rolls: [F, F, F] } });
historySandbox.click(); historySandbox.click(); historySandbox.click(); historySandbox.acknowledge();
const mythic = historySandbox.start({ forced: { rolls: [U, M], legendId: legend } });
historySandbox.click(); historySandbox.click();
assert.deepEqual(plain(historySandbox.snapshot().history.map(entry => entry.id)), [mythic.id, common.id], 'Ouvertures de la plus récente à la plus ancienne');
assert.deepEqual(plain(historySandbox.snapshot().history.map(entry => [entry.result.finalRarity, entry.result.dust])), [['mythic', 35], ['common', 10]]);
assert.equal(historySandbox.snapshot().history[0].result.legend.mention, 'new');
assert.equal(historySandbox.snapshot().history[0].result.legend.after.level, 1);
historySandbox.recover(); historySandbox.acknowledge(); historySandbox.recover();
assert.equal(historySandbox.snapshot().history.length, 2);
assert.equal(storage.get('eredita-player-v5'), beforeHistorySandbox, 'L’historique du bac à sable ne touche pas au profil réel');

const legacyStorage = new Map([['eredita-player-v5', JSON.stringify({ neutral: 1234, legendCollection: { [legend]: 7 },
  destinyStars: { count: 4, last: { id: 'ancien-resultat', result: done.result },
    active: { ...plain(realEnd.opening), id: 'ancienne-active', completedAt: 1234567890000 } } })]]);
let legacy = loadGame(legacyStorage);
assert.deepEqual(plain(legacy.E.StarProfile.snapshot().history.map(entry => entry.id)), ['ancienne-active', 'ancien-resultat'], 'Les deux résultats encore disponibles sont récupérés');
assert.equal(legacy.E.StarProfile.snapshot().history[1].completedAt, null, 'La date d’une ancienne ouverture n’est pas inventée');
legacy.E.StarProfile.recover(); legacy.E.StarProfile.acknowledge(); legacy.E.StarProfile.recover();
legacy = loadGame(legacyStorage); legacy.E.StarProfile.recover();
assert.equal(legacy.save().destinyStars.history.length, 2, 'Migration persistante et sans doublon');
assert.equal(legacy.save().neutral, 1234, 'La récupération de l’historique ne verse pas de poussières');
assert.deepEqual(legacy.save().legendCollection, { ...starterCopies, [legend]: 7 }, 'La récupération ne verse pas de légende (seules les légendes de départ, une fois)');
assert.equal(legacy.save().destinyStars.count, 4, 'La récupération ne consomme pas d’étoile');

// ---- Décisions du 29 novembre 2026 : légendes de départ, doublons convertis, achat d’étoiles, niveaux en partie ----
const starters = game.E.Config.legendLevels.starterLegends;
const starterGame = loadGame(new Map());
assert.deepEqual(Object.keys(starterGame.E.StarProfile.snapshot().collection).sort(), [...starters].sort(), 'Quatre légendes offertes à un nouveau profil');
assert.equal(new Set(starters.map(id => game.E.Mythology.get(id).gameplay.category)).size, 4, 'Une légende de départ par catégorie');
starterGame.E.StarProfile.grant('premiere-ecriture', 1);
assert.equal(starterGame.save().legendStarterGiven, true);
const withoutStarter = starterGame.save(); delete withoutStarter.legendCollection[starters[0]];
starterGame.storage.set('eredita-player-v5', JSON.stringify(withoutStarter)); starterGame.E.StarProfile.grant('deuxieme-ecriture', 1);
assert.equal(starterGame.E.StarProfile.snapshot().collection[starters[0]], undefined, 'Les légendes de départ ne sont données qu’une fois');
const starterSandbox = starterGame.E.StarProfile.createSandbox({ destinyStars: { count: 1 } });
starterSandbox.start({ forced: { rolls: [M], legendId: starters[1] } });
const starterDrop = starterSandbox.click().opening.result.legend;
assert.deepEqual([starterDrop.mention, starterDrop.after.level], ['level', 2], 'Obtenir une légende de départ : deuxième exemplaire, niveau 2');

const shop = loadGame(new Map([['eredita-player-v5', JSON.stringify({ neutral: 320, destinyStars: { count: 0 } })]]));
assert.equal(shop.E.StarProfile.buy(), true);
assert.deepEqual([shop.save().neutral, shop.E.StarProfile.snapshot().count], [170, 1], 'Une étoile achetée pour 150 poussières');
assert.equal(shop.E.StarProfile.buy(), true);
assert.equal(shop.E.StarProfile.buy(), false, 'Pas assez de poussières');
assert.deepEqual([shop.save().neutral, shop.E.StarProfile.snapshot().count], [20, 2]);

const [firstPurchase, secondPurchase] = legendIds.filter(id => !starters.includes(id));
const legendShop = loadGame(new Map([['eredita-player-v5', JSON.stringify({
  neutral: 1000, banks: [500, 500, 500, 500], destinyStars: { count: 4 }
})]]));
assert.equal(legendShop.E.StarProfile.buyLegend(starters[0]), false);
assert.equal(legendShop.E.StarProfile.buyLegend('legende-inconnue'), false);
assert.equal(legendShop.E.StarProfile.buyLegend(firstPurchase), true);
assert.equal(legendShop.E.StarProfile.buyLegend(firstPurchase), false, 'Un livre déjà obtenu ne peut pas être acheté de nouveau');
assert.equal(legendShop.save().neutral, 500);
assert.equal(legendShop.E.StarProfile.buyLegend(secondPurchase), true, 'Le solde exact suffit');
const reloadedShop = loadGame(legendShop.storage);
assert.equal(reloadedShop.save().neutral, 0);
assert.deepEqual(reloadedShop.save().banks, [500, 500, 500, 500]);
assert.equal(reloadedShop.save().destinyStars.count, 4);
assert.equal(reloadedShop.E.StarProfile.legendStatus(firstPurchase).level, 1);
assert.ok(reloadedShop.E.LegendLevels.collectionEntries().some(([id, copies]) => id === secondPurchase && copies === 1));
const insufficient = loadGame(new Map([['eredita-player-v5', JSON.stringify({ neutral: 499, banks: [500, 0, 0, 0] })]]));
assert.equal(insufficient.E.StarProfile.buyLegend(firstPurchase), false);
assert.deepEqual(insufficient.save(), { neutral: 499, banks: [500, 0, 0, 0] });

const L = game.E.LegendLevels;
assert.deepEqual([0, 1, 2, 4, 5, 9, 10, 15].map(L.levelOf), [0, 1, 2, 2, 3, 3, 4, 4]);
assert.deepEqual([0, 1, 2, 3, 4].map(L.bonusFor), [0, 0, .1, .2, .3]);
const base = game.E.Config.reinforcementPowers;
const orcu4 = L.powers(base, 'l-orcu', 1 + L.bonusFor(4));
assert.deepEqual([orcu4.orcuHp, orcu4.orcuDamage, orcu4.orcuSpeed], [260, 39, base.orcuSpeed], 'Orcu niveau 4 : +30 % de PV et de dégâts, vitesse inchangée');
const fullettu3 = L.powers(base, 'u-fullettu', 1.2);
assert.deepEqual([fullettu3.fullettuCount, fullettu3.fullettuHp, fullettu3.fullettuGatherInterval], [6, 24, base.fullettuGatherInterval]);
assert.equal(L.powers(base, 'a-fata', 1.1).fataFishingSpeed, 1.275, 'Fata : seul le bonus de pêche grandit');
assert.equal(L.powers(base, 'i-lacrimenti', 1.3).lacramantiFogDuration, 78, 'I Lacramanti : le brouillard dure plus longtemps');
assert.equal(L.powers(base, 'l-orcu', 1), base, 'Niveau 1 : valeurs de base');
assert.equal(L.powers(base, 'a-mumma', 1.3), base, 'Sans chiffre à renforcer : valeurs de base');
assert.deepEqual(Object.keys(game.E.Config.legendLevels.scaledParameters).length, 13);
for (const [id, keys] of Object.entries(game.E.Config.legendLevels.scaledParameters)) {
  assert.ok(game.E.Mythology.get(id), id);
  for (const key of Object.keys(keys)) assert.ok(Number.isFinite(base[key]), `${id} : ${key}`);
}
const soloMatch = { players: { red: {}, blue: {} } };
L.start(soloMatch, 'solo');
assert.deepEqual(plain(soloMatch.players.red.legendPool).sort(), Object.keys(game.E.StarProfile.snapshot().collection).sort(), 'Solo : Rouge joue sa collection');
assert.equal(soloMatch.players.blue.legendPool, undefined, 'Solo : l’IA garde tout le catalogue au niveau de base');
const onlineMatch = { players: { red: {}, blue: { legendCollectionOffer: L.normalize([['u-diavulu', 5], ['inconnue', 3], ['l-orcu', -1], 'x']) } } };
L.start(onlineMatch, 'host');
assert.deepEqual(plain(onlineMatch.players.blue.legendLevels), { 'u-diavulu': 3 }, 'Collection de l’invité nettoyée');
assert.deepEqual(plain(onlineMatch.players.blue.legendPool), ['u-diavulu']);
assert.equal(L.factor(onlineMatch, 'blue', 'u-diavulu'), 1.2);
assert.equal(L.factor(onlineMatch, 'red', 'u-diavulu'), 1, 'Légende hors collection : valeurs de base');
const oldGuest = { players: { red: {}, blue: {} } }; L.start(oldGuest, 'host');
assert.equal(oldGuest.players.blue.legendPool, undefined, 'Invité sans collection transmise : pas de restriction');
const localMatch = { players: { red: {}, blue: {} } }; L.start(localMatch, 'local');
assert.deepEqual(plain(localMatch.players.blue.legendPool), plain(localMatch.players.red.legendPool), 'Local : les deux camps jouent le profil');
const tutorialMatch = { players: { red: {}, blue: {} } }; L.start(tutorialMatch, 'tutorial');
assert.equal(tutorialMatch.players.red.legendPool, undefined, 'Tutoriel : inchangé');

// ---- Réglage réel du jeu (provisoire) : le calcul exact et le simulateur concordent, et à 100 % le rouge sort au premier clic ----
const live = loadGame(new Map(), { rules: 'config' });
const liveCfg = Core.normalizeConfig(plain(live.E.Config.starOpening));
assert.ok(liveCfg.mythicChance >= 0 && liveCfg.mythicChance <= 1, 'Probabilité du rouge entre 0 et 100 %');
const liveExact = Core.exactLegendRate(liveCfg), liveStats = Core.simulate(50000, liveCfg, legendIds, random);
assert.ok(liveExact >= 0 && liveExact <= 1 && Math.abs(liveStats.legendRate - liveExact) < .006, `Réglage réel : ${liveStats.legendRate} contre ${liveExact}`);
assert.equal(Core.exactLegendRate({ ...liveCfg, mythicChance: 1 }), 1, 'Rouge à 100 % : une légende à chaque ouverture');
if (liveCfg.mythicChance >= 1) {
  live.E.StarProfile.start();
  const first = live.E.StarProfile.click();
  assert.deepEqual([first.step.outcome, first.opening.finished, first.opening.clicks, Boolean(first.opening.legendId)], ['mythic', true, 1, true], 'Rouge à 100 % : légende dès le premier clic');
}

console.log(`Étoile du destin : probabilités, tentatives, récompenses 10/35/85/185/385, rouge depuis chaque rareté, rechargement sans relance, versement unique, bac à sable, niveaux 1/2/5/10 et simulateur (légende ${(exact * 100).toFixed(3)} % par ouverture) validés.`);
