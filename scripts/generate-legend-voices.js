'use strict';
// Voix du narrateur pour la bibliothèque LÉGENDES (ajout du concepteur du 3 décembre 2026) : à l’ouverture d’un livre,
// le narrateur raconte la légende. Même voix que le tutoriel (synthèse macOS « Thomas »), un peu plus posée pour le récit.
// Le texte dit est exactement celui de E.Narrator.legendText (nom, sous-titre puis paragraphes de js/mythology-data.js) :
// les sous-titres du casque suivent donc la voix. SPOKEN ne corrige que la prononciation, jamais le texte affiché.
// Usage (macOS) : node scripts/generate-legend-voices.js [--voix Thomas] [--debit 172] [--seulement u-magu,a-fata]
// Licence : voix système d’Apple, réservées à un usage non commercial (projet étudiant).
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const option = (name, fallback) => { const index = process.argv.indexOf(name); return index > 0 ? process.argv[index + 1] : fallback; };
const voice = option('--voix', 'Thomas'), rate = option('--debit', '172');
const only = option('--seulement', '') ? new Set(option('--seulement', '').split(',').map(item => item.trim()).filter(Boolean)) : null;

// Chargement des données du jeu sans navigateur : configuration, légendes et narrateur (pour legendText/legendVoice).
const context = { console, URL, performance, CustomEvent: class {}, document: { addEventListener() {}, dispatchEvent() {}, baseURI: 'http://localhost/' } };
context.window = context;
vm.createContext(context);
for (const file of ['js/config.js', 'js/mythology-data.js', 'js/narrator.js']) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
const { Mythology, Narrator } = context.Eredita;
const legends = Mythology.all.filter(legend => legend.lore);
const unknown = only ? [...only].filter(id => !legends.some(legend => legend.id === id)) : [];
if (unknown.length) throw new Error(`Légendes inconnues : ${unknown.join(', ')}`);

// Prononciation : uniquement ce que la synthèse lit mal (aucune correction nécessaire à ce jour).
const SPOKEN = {};

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'eredita-legendes-'));
const report = [];
try {
  for (const legend of legends) {
    const target = path.join(root, Narrator.legendVoice(legend.id));
    if (path.extname(target) !== '.m4a') throw new Error(`${target} : extension .m4a attendue`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (!only || only.has(legend.id)) {
      const aiff = path.join(temporary, `${legend.id}.aiff`), text = path.join(temporary, `${legend.id}.txt`);
      // Texte passé par fichier : apostrophes, guillemets et longueur sans souci d’échappement.
      fs.writeFileSync(text, SPOKEN[legend.id] || Narrator.legendText(legend));
      execFileSync('say', ['-v', voice, '-r', String(rate), '-o', aiff, '-f', text]);
      execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-c', '1', '-b', '48000', aiff, target]);
    } else if (!fs.existsSync(target)) throw new Error(`${path.basename(target)} manquant : relancer sans --seulement`);
    const seconds = Number(execFileSync('afinfo', [target]).toString().match(/estimated duration: ([\d.]+)/)?.[1] || 0);
    report.push({ id: legend.id, name: legend.name, file: path.basename(target), seconds: Math.round(seconds), bytes: fs.statSync(target).size });
    console.log(`${path.basename(target).padEnd(36)} ${String(Math.round(seconds)).padStart(4)} s  ${(fs.statSync(target).size / 1024).toFixed(0).padStart(5)} Ko`);
  }
} finally { fs.rmSync(temporary, { recursive: true, force: true }); }
const output = path.dirname(path.join(root, Narrator.legendVoice('x')));
fs.writeFileSync(path.join(output, 'VOIX.md'), `# Voix du narrateur · bibliothèque LÉGENDES\n\nSynthèse vocale macOS (voix ${voice}, débit ${rate}), générée par \`node scripts/generate-legend-voices.js\` le ${new Date().toISOString().slice(0, 10)}.\nTexte dit : nom, sous-titre puis paragraphes de la légende (\`E.Narrator.legendText\`, js/mythology-data.js). Après une modification d’un récit, relancer le script (option \`--seulement <id>\`).\nVoix système d’Apple : usage non commercial.\n\n| Légende | Fichier | Durée |\n|---|---|---|\n${report.map(item => `| ${item.name} | ${item.file} | ${item.seconds} s |`).join('\n')}\n`);
console.log(`${report.length} récits, ${Math.round(report.reduce((sum, item) => sum + item.seconds, 0) / 60)} min, ${(report.reduce((sum, item) => sum + item.bytes, 0) / 1024 / 1024).toFixed(1)} Mo au total.`);
