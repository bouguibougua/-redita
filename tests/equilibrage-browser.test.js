'use strict';
// Journal d’équilibrage dans le navigateur : une vraie partie solo notée à la fin, puis la page d’analyse
// (chiffres, légendes, parties, valeurs provisoires, import d’un journal de testeur, téléphone).
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startStaticServer, startBrowser, delay } = require('../scripts/export-menu-gif');

(async () => {
  const site = await startStaticServer(); let browser;
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'eredita-journal-'));
  try {
    browser = await startBrowser(); const p = browser.page;
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    // « perf=1 » : la sonde de fluidité note aussi le rendu pendant la partie (section « Fluidité mesurée »).
    await p.send('Page.navigate', { url: site.url + '?intro=0&quality=low&perf=1' });
    await p.waitFor("document.readyState==='complete' && window.Eredita?.MatchJournal && Eredita.GameView?.getState()", 90000);
    await p.evaluate("localStorage.removeItem('eredita-match-journal-v1');localStorage.removeItem('eredita-perf-v1')");
    assert.equal(await p.evaluate('Eredita.PerfProbe.enabled'), true, 'Sonde active avec ?perf=1');

    // Partie solo : une légende lancée par Rouge, puis tous les villages de Bleu tombent.
    await p.click('[data-menu-screen="play"]'); await p.click('#training-button'); await p.waitFor("Eredita.Network.mode==='solo'");
    await p.click('#start-game'); await p.waitFor("Eredita.GameView.getState().phase==='running'");
    const cast = await p.evaluate(`(()=>{const E=Eredita,s=E.GameView.getState();s.preparationRemaining=0;s.elapsed=95;
      return E.MythologyEffects.activate(s,{epoch:s.reinforcementEpoch,playerId:'red',legendId:'l-orcu',target:{playerId:'red',lane:0},activationId:'journal-test'}).accepted;})()`);
    assert.equal(cast, true, 'L’Orcu est invoqué');
    await p.evaluate("(()=>{const s=Eredita.GameView.getState();s.elapsed=512;s.players.blue.villages.forEach(v=>v.hp=0);Eredita.Combat.settleDeaths(s);})()");
    await p.waitFor("!document.querySelector('#result-dialog').hidden && !!document.querySelector('.result-journal')");
    await p.evaluate('Eredita.UI.render(Eredita.GameView.getState())');
    // Compteur à l’écran, puis au moins une mesure enregistrée (changement d’écran ou départ de la page).
    await p.waitFor("/ips/.test(document.querySelector('.perf-probe')?.textContent||'')", 20000);
    await delay(1500);
    const journal = await p.evaluate("Eredita.MatchJournal.read()");
    assert.equal(journal.length, 1, 'Une seule fiche, même si l’écran de fin est redessiné');
    assert.deepEqual([journal[0].mode, journal[0].winner, journal[0].reason, journal[0].duration, journal[0].players.blue.ai], ['solo', 'red', 'destruction', 512, true]);
    assert.deepEqual(journal[0].activations.map(item => [item.playerId, item.legendId, item.at]), [['red', 'l-orcu', 95]]);

    // Page d’analyse.
    await p.send('Page.navigate', { url: site.url + 'equilibrage.html' });
    await p.waitFor("document.readyState==='complete' && document.querySelector('#journal-temp').dataset.count", 30000);
    const page = await p.evaluate(`({tiles:[...document.querySelectorAll('.journal-tile-value')].map(n=>n.textContent),
      legends:[...document.querySelectorAll('#journal-legends tbody tr')].map(r=>r.firstChild.textContent),
      matches:document.querySelectorAll('#journal-matches tbody tr').length, temp:Number(document.querySelector('#journal-temp').dataset.count),
      empty:document.querySelector('#journal-empty').hidden, unused:document.querySelector('#journal-unused').textContent})`);
    const configLines = fs.readFileSync(path.join(__dirname, '..', 'js/config.js'), 'utf8').split('\n');
    const configStart = configLines.findIndex(line => /Eredita\.Config\s*=\s*\{/.test(line));
    const marked = configLines.slice(configStart).filter(line => line.includes('TEMP_BALANCE_VALUE')).length;
    assert.equal(page.tiles[0], '1'); assert.equal(page.tiles[1], '8 min 32 s', 'Durée moyenne');
    assert.deepEqual(page.legends, ['L’Orcu']); assert.equal(page.matches, 1); assert.equal(page.empty, true);
    assert.match(page.unused, /Jamais lancées/);
    assert.equal(page.temp, marked, 'Toutes les valeurs provisoires de config.js sont listées');
    const rules = await p.evaluate("Number(document.querySelector('#journal-temp').dataset.rules)");
    assert.ok(rules > 10 && rules < marked, `Règles à équilibrer séparées de la présentation (${rules}/${marked})`);
    assert.equal(await p.evaluate("document.querySelectorAll('#journal-sides tbody tr').length"), 2, 'Tableau par camp');

    // Fluidité mesurée : les mesures prises pendant la partie, avec images/s, p95 et verdict.
    const perf = await p.evaluate(`({stored:Eredita.PerfProbe.read(), rows:document.querySelectorAll('#perf-table tbody tr').length,
      screens:[...document.querySelectorAll('#perf-table tbody tr')].map(r=>r.children[1].textContent),
      verdicts:[...document.querySelectorAll('#perf-table .journal-verdict')].map(n=>n.textContent), empty:document.querySelector('#perf-empty').hidden,
      tiles:document.querySelectorAll('#perf-tiles .journal-tile').length, overlay:!!document.querySelector('.perf-probe')})`);
    assert.ok(perf.stored.length >= 1 && perf.rows === perf.stored.length, `Mesures affichées (${perf.rows})`);
    assert.ok(perf.screens.some(screen => /plateau/.test(screen)), `Rendu du plateau mesuré (${perf.screens.join(', ')})`);
    for (const item of perf.stored) {
      assert.ok(item.fps > 0 && item.median > 0 && item.p95 >= item.median && item.calls > 0 && item.triangles > 0, `Mesure complète : ${JSON.stringify(item)}`);
      assert.equal(item.device.name, 'Ordinateur');
    }
    assert.ok(perf.verdicts.every(text => ['Fluide', 'À surveiller', 'Saccadé'].includes(text)));
    assert.equal(perf.empty, true); assert.ok(perf.tiles >= 1); assert.equal(perf.overlay, false, 'Pas de compteur sur la page d’analyse');
    await p.evaluate("window.confirm=()=>true;document.querySelector('#perf-clear').click()");
    assert.deepEqual(await p.evaluate("[Eredita.PerfProbe.read().length, document.querySelector('#perf-empty').hidden, document.querySelector('#perf-export').disabled]"), [0, false, true], 'Effacer les mesures');

    // Import d’un journal de testeur (même partie + une nouvelle) : fusion sans doublon.
    const other = JSON.parse(JSON.stringify(journal)).concat([{ ...journal[0], id: 'autre-testeur', recordedAt: 1, mode: 'local', result: 'blue', winner: 'blue', duration: 900, activations: [] }]);
    const file = path.join(temporary, 'journal.json'); fs.writeFileSync(file, JSON.stringify(other));
    const { root } = await p.send('DOM.getDocument', {});
    const { nodeId } = await p.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#journal-import' });
    await p.send('DOM.setFileInputFiles', { nodeId, files: [file] });
    await p.waitFor("document.querySelectorAll('#journal-matches tbody tr').length===2", 10000);
    assert.match(await p.evaluate("document.querySelector('#journal-status').textContent"), /1 partie ajoutée/);
    await p.evaluate("(()=>{const s=document.querySelector('#journal-mode');s.value='local';s.dispatchEvent(new Event('change'));})()");
    assert.equal(await p.evaluate("document.querySelectorAll('#journal-matches tbody tr').length"), 1, 'Filtre par mode');
    assert.match(await p.evaluate("Eredita.MatchJournal.toCSV(Eredita.MatchJournal.read(),id=>Eredita.Mythology.get(id).name)"), /L’Orcu \(niv\. \d, 95 s\)/);

    // Téléphone : aucun débordement horizontal (les tableaux défilent dans leur cadre).
    await p.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await delay(200);
    assert.equal(await p.evaluate('document.documentElement.scrollWidth<=innerWidth'), true);
    assert.deepEqual(p.errors, [], 'Aucune erreur JavaScript');
    console.log(`Journal d’équilibrage : partie solo notée une fois (durée, vainqueur, légende), page d’analyse, fluidité mesurée (${perf.rows} mesure(s), ${perf.stored.map(item => `${item.screen} ${item.fps} i/s`).join(', ')}), valeurs provisoires, import sans doublon, filtre, export et téléphone validés.`);
  } finally {
    if (browser) await browser.close(); await new Promise(resolve => site.server.close(resolve));
    fs.rmSync(temporary, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
