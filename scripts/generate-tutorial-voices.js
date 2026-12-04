'use strict';
// Voix du tutoriel (décision du concepteur du 30 novembre 2026) : synthèse vocale française du Mac (voix Thomas),
// une réplique par fichier, encodée en AAC mono (.m4a, lu par Chrome, Safari et le navigateur du Quest).
// Les textes viennent de js/tutorial.js ; SPOKEN corrige seulement la prononciation, jamais le texte affiché.
// Usage (macOS) : node scripts/generate-tutorial-voices.js [--voix Thomas] [--debit 180] [--seulement id1,id2]
// --seulement : ne régénère que ces répliques (identifiants de « dialogues ») ; VOIX.md liste toujours tous les fichiers.
// Licence : voix système d’Apple, réservées à un usage non commercial (projet étudiant).
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const option = (name, fallback) => { const index = process.argv.indexOf(name); return index > 0 ? process.argv[index + 1] : fallback; };
const voice = option('--voix', 'Thomas'), rate = option('--debit', '180');
const only = option('--seulement', '') ? new Set(option('--seulement', '').split(',').map(item => item.trim()).filter(Boolean)) : null;
const output = path.join(root, 'assets/audio/tutorial');

// Lecture des répliques sans exécuter le module : [fichier, texte affiché] dans l’objet « dialogues ».
const source = fs.readFileSync(path.join(root, 'js/tutorial.js'), 'utf8');
const block = source.slice(source.indexOf('const dialogues = {'), source.indexOf('};', source.indexOf('const dialogues = {')));
const lines = [...block.matchAll(/^\s+(\w+): \["([^"]+)", "((?:[^"\\]|\\.)*)"/gm)].map(([, id, file, text]) => ({ id, file, text: text.replace(/\\"/g, '"') }));
if (!lines.length) throw new Error('Aucune réplique trouvée dans js/tutorial.js');
const unknown = only ? [...only].filter(id => !lines.some(line => line.id === id)) : [];
if (unknown.length) throw new Error(`Répliques inconnues : ${unknown.join(', ')}`);

// Prononciation : uniquement ce que la synthèse lit mal.
const SPOKEN = {
  attaqueGenerale: "Oh ! Et regarde celui-là. Il permet de donner l'ordre à tout le monde d'attaquer. Essaie un peu pour voir."
};

fs.mkdirSync(output, { recursive: true });
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'eredita-voix-'));
const report = [];
try {
  for (const line of lines) {
    const aiff = path.join(temporary, `${line.id}.aiff`), target = path.join(output, line.file);
    if (path.extname(target) !== '.m4a') throw new Error(`${line.file} : extension .m4a attendue`);
    if (!only || only.has(line.id)) {
      execFileSync('say', ['-v', voice, '-r', String(rate), '-o', aiff, SPOKEN[line.id] || line.text]);
      execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-c', '1', '-b', '64000', aiff, target]);
    } else if (!fs.existsSync(target)) throw new Error(`${line.file} manquant : relancer sans --seulement`);
    const seconds = Number(execFileSync('afinfo', [target]).toString().match(/estimated duration: ([\d.]+)/)?.[1] || 0);
    report.push({ id: line.id, file: line.file, seconds: Math.round(seconds * 10) / 10, bytes: fs.statSync(target).size });
    console.log(`${line.file.padEnd(38)} ${seconds.toFixed(1).padStart(5)} s  ${(fs.statSync(target).size / 1024).toFixed(0).padStart(4)} Ko`);
  }
} finally { fs.rmSync(temporary, { recursive: true, force: true }); }
fs.writeFileSync(path.join(output, 'VOIX.md'), `# Voix du tutoriel\n\nSynthèse vocale macOS (voix ${voice}, débit ${rate}), générée par \`node scripts/generate-tutorial-voices.js\` le ${new Date().toISOString().slice(0, 10)}.\nVoix système d’Apple : usage non commercial. Pour changer de voix, relancer le script avec \`--voix\` et \`--debit\`.\n\n| Fichier | Durée |\n|---|---|\n${report.map(item => `| ${item.file} | ${item.seconds} s |`).join('\n')}\n`);
console.log(`${report.length} répliques, ${(report.reduce((sum, item) => sum + item.bytes, 0) / 1024).toFixed(0)} Ko au total.`);
