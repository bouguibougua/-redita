'use strict';
// Journal d’équilibrage : fiche d’une partie, une seule ligne par partie, fusion des testeurs, calculs et export.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..');
const storage = new Map();
const context = vm.createContext({ console, localStorage: { getItem: key => storage.has(key) ? storage.get(key) : null, setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key) } });
context.window = context;
for (const file of ['config.js', 'mythology-data.js', 'match-journal.js']) vm.runInContext(fs.readFileSync(path.join(root, 'js', file), 'utf8'), context, { filename: file });
const E = context.Eredita, J = E.MatchJournal;
const plain = value => JSON.parse(JSON.stringify(value));

function match({ id = 'm1', elapsed = 600, result = 'red', concededBy = null, activations = [] } = {}) {
  const village = (destroyed, hp) => ({ destroyed, hp, residents: [{ id: 'a' }, { id: 'b', isLegend: true }] });
  return { phase: 'ended', competenceMatchId: id, format: 'classic', elapsed, result, concededBy,
    matchStats: { red: { lost: 4, legends: 1 }, blue: { lost: 9, legends: 0 } },
    players: { red: { name: 'Rouge', gold: 120.7, villages: [village(false, 80), village(true, 0)], legendPool: ['l-orcu', 'u-stregu'], competenceBonuses: { cropYield: .1 } },
      blue: { name: 'IA', gold: 3, villages: [village(true, 0), village(true, 0)] } },
    mythology: { activations } };
}

// Fiche d’une partie.
const entry = J.buildEntry(match({ activations: [{ playerId: 'red', legendId: 'l-orcu', at: 132.44, level: 2 }] }), 'solo', { now: 1000 });
assert.deepEqual(plain(entry.players.red), { name: 'Rouge', ai: false, villagesStanding: 1, villagesTotal: 2, villageHp: 80, residents: 1, lost: 4, legends: 1, gold: 120, collection: 2, competences: 1 });
assert.equal(entry.players.blue.ai, true, 'En solo, Bleu est l’IA');
assert.deepEqual([entry.duration, entry.winner, entry.reason, entry.overtime, entry.format, entry.mode], [600, 'red', 'destruction', false, 'classic', 'solo']);
assert.deepEqual(plain(entry.activations), [{ playerId: 'red', legendId: 'l-orcu', at: 132.4, level: 2 }]);
assert.match(entry.configHash, /^[0-9a-f]{8}$/);
assert.equal(J.fingerprint(E.Config), entry.configHash, 'Empreinte stable des réglages');
assert.notEqual(J.fingerprint({ ...E.Config, starOpening: { ...E.Config.starOpening, starPrice: 151 } }), entry.configHash, 'Un réglage modifié change l’empreinte');
assert.equal(J.buildEntry({ ...match(), phase: 'running' }, 'solo'), null, 'Partie en cours : rien');
assert.equal(J.buildEntry(match(), 'tutorial'), null, 'Tutoriel : rien');
assert.equal(J.buildEntry({ ...match(), elapsed: 800 }, 'local').overtime, true, 'Prolongation après Config.overtime.start');
assert.equal(J.buildEntry(match({ result: 'blue', concededBy: 'red' }), 'host').reason, 'concede');

// Une seule ligne par partie.
assert.ok(J.record(match(), 'solo'));
assert.equal(J.record(match(), 'solo'), null, 'Écran de fin redessiné : pas de doublon');
assert.equal(J.read().length, 1);

// Fusion des journaux de plusieurs testeurs (même partie vue par l’hôte et l’invité : une ligne).
const guest = [J.buildEntry(match(), 'guest', { now: 2000 }), J.buildEntry(match({ id: 'm2', result: 'blue', elapsed: 300 }), 'guest', { now: 3000 }), { id: 'cassé' }];
assert.equal(J.importEntries(guest), 2, 'Doublons et fiches invalides ignorés');
assert.deepEqual(plain(J.read().map(item => item.id)), ['m1', 'm2'], 'Plus récente en premier (m1 notée maintenant, m2 importée avec une date ancienne)');

// Calculs.
const list = [
  J.buildEntry(match({ id: 'a', elapsed: 400, result: 'red', activations: [{ playerId: 'red', legendId: 'l-orcu', at: 100, level: 1 }, { playerId: 'red', legendId: 'l-orcu', at: 300, level: 1 }] }), 'solo'),
  J.buildEntry(match({ id: 'b', elapsed: 600, result: 'blue', activations: [{ playerId: 'red', legendId: 'l-orcu', at: 200, level: 2 }, { playerId: 'blue', legendId: 'u-diavulu', at: 50, level: 0 }] }), 'local'),
  J.buildEntry(match({ id: 'c', elapsed: 900, result: 'draw' }), 'local')
];
const summary = J.summarize(list);
assert.deepEqual([summary.count, summary.decisive, summary.draws], [3, 2, 1]);
assert.deepEqual(plain(summary.duration), { average: 633.3, median: 600, min: 400, max: 900 });
assert.deepEqual(plain(summary.winRate), { red: .5, blue: .5 });
assert.deepEqual(plain(summary.byMode.local.wins), { red: 0, blue: 1, draw: 1 });
const orcu = summary.legends.find(item => item.id === 'l-orcu');
assert.deepEqual(plain(orcu), { id: 'l-orcu', activations: 3, matches: 2, wins: 1, winRate: .5, averageAt: 200, byLevel: { 1: 2, 2: 1 } }, 'Deux lancers dans une partie = une partie');
assert.equal(summary.legends[0].id, 'l-orcu', 'Légendes triées par nombre de lancers');
assert.deepEqual(plain(summary.firstLegendAt), { average: 75, median: 75, min: 50, max: 100 });
assert.deepEqual(plain(summary.sides.red), { lost: 4, gold: 120, villagesStanding: 1, legends: 1 }, 'Moyennes par camp');

// Export tableur.
const csv = J.toCSV(list, id => id === 'l-orcu' ? 'L’Orcu' : id).split('\n');
assert.equal(csv.length, 4);
assert.equal(csv[0].split(';')[0], 'partie');
assert.match(csv[1], /L’Orcu \(niv\. 1, 100 s\), L’Orcu \(niv\. 1, 300 s\)/);
assert.match(J.toCSV([J.buildEntry({ ...match({ id: 'x;"y"' }) }, 'solo')]), /"x;""y"""/, 'Cellules protégées');

J.clear(); assert.equal(J.read().length, 0);
console.log('Journal d’équilibrage : fiche de partie, une ligne par partie, fusion des testeurs, durées, victoires, légendes, export CSV et empreinte des réglages validés.');
