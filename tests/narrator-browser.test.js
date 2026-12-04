'use strict';
// Narrateur (ajout du concepteur, 3 décembre 2026) : il raconte la légende du livre ouvert dans la bibliothèque LÉGENDES,
// guide le tutoriel à deux camps sur PC et dans le casque (panneau « Continuer », boutons dorés de l’étape), et apparaît
// en conteur 3D animé (portrait sur PC, debout près de la table en réalité mixte).
// Captures de contrôle facultatives : EREDITA_CAPTURES=<dossier> node tests/narrator-browser.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { startStaticServer, startBrowser, delay } = require('../scripts/export-menu-gif');

// Même faux WebXR que tests/xr-browser.test.js, injecté dans la page de test uniquement.
const xrSource = fs.readFileSync(path.join(__dirname, 'xr-browser.test.js'), 'utf8');
const fixtureStart = xrSource.indexOf('function installXRFixture()');
const installXRFixture = xrSource.slice(fixtureStart, xrSource.indexOf('\n}\n', fixtureStart) + 2);
assert.ok(fixtureStart > 0 && installXRFixture.includes('Object.defineProperty(navigator, "xr"'), 'Faux WebXR de xr-browser.test.js');

// Toutes les voix des légendes existent (scripts/generate-legend-voices.js).
const voices = path.join(__dirname, '../assets/audio/narrator');
const legendFiles = fs.readdirSync(voices).filter(file => /^legende-[a-z-]+\.m4a$/.test(file));
assert.equal(legendFiles.length, 16, 'Une voix par légende');
legendFiles.forEach(file => assert.ok(fs.statSync(path.join(voices, file)).size > 100000, file));

const observe = `window.voiceCalls=[];const nativePlay=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){const result=nativePlay.apply(this,args);
    if(/\\/audio\\/(narrator|tutorial)\\//.test(this.src)){const call={file:this.src.split('/').at(-1),element:this,started:false};window.voiceCalls.push(call);result.then(()=>{call.started=true;},()=>{});}
    return result;};`;
const captures = process.env.EREDITA_CAPTURES;

(async () => {
  const site = await startStaticServer(); let browser;
  try {
    browser = await startBrowser(); const p = browser.page;
    const capture = async (name) => {
      if (!captures) return;
      fs.mkdirSync(captures, { recursive: true });
      const { data } = await p.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(captures, `${name}.png`), Buffer.from(data, 'base64'));
    };
    await p.send('Page.addScriptToEvaluateOnNewDocument', { source: observe });
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    const load = async () => {
      await p.send('Page.navigate', { url: site.url + '?intro=0&quality=low' });
      await p.waitFor("document.readyState==='complete' && window.Eredita?.Narrator && Eredita.NarratorModel && Eredita.Board3D?.ready", 90000);
    };

    // ---- Bibliothèque LÉGENDES : le narrateur raconte le livre ouvert ----
    await load();
    await p.click('[data-menu-screen="legends"]');
    await p.waitFor("!!document.querySelector('.legend-book[data-legend-id=\"u-mazzeru\"]')");
    await p.evaluate("document.querySelector('.legend-book[data-legend-id=\"u-mazzeru\"]').scrollIntoView({block:'center',behavior:'instant'})");
    await p.click('.legend-book[data-legend-id="u-mazzeru"]');
    await p.waitFor("Eredita.Narrator.line?.id === 'legend:u-mazzeru' && voiceCalls.some(c => c.file === 'legende-u-mazzeru.m4a' && c.started)", 20000);
    const telling = await p.evaluate(`({ kind: Eredita.Narrator.line.kind, gesture: Eredita.Narrator.line.gesture, speaking: Eredita.Narrator.speaking,
      text: document.querySelector('.legend-narrator-text').textContent, button: document.querySelector('.legend-narrator-toggle').textContent,
      state: document.querySelector('.legend-narrator').dataset.speaking, excerpt: Eredita.Narrator.excerpt(),
      starts: Eredita.Narrator.line.text.startsWith(Eredita.Mythology.get('u-mazzeru').name) })`);
    assert.deepEqual({ ...telling, excerpt: undefined }, { kind: 'legend', gesture: 'presente', speaking: true, text: `Le narrateur raconte ${await p.evaluate("Eredita.Mythology.get('u-mazzeru').name")}…`,
      button: 'Se taire', state: 'true', excerpt: undefined, starts: true });
    assert.ok(telling.excerpt.length > 20 && telling.excerpt.length <= 210, 'Sous-titre du casque : un passage court du récit');
    await p.waitFor("Eredita.NarratorModel.diagnostics.loaded && !!document.querySelector('.legend-narrator-portrait.has-narrator-portrait canvas')", 30000);
    assert.deepEqual(await p.evaluate('Eredita.NarratorModel.diagnostics.clips.slice().sort()'), ['Montrer', 'Parler', 'Repos', 'Saluer']);
    await delay(800); await capture('narrateur-bibliotheque');
    // Livre suivant : le récit change avec le livre.
    await p.waitFor("document.querySelector('.legend-reader').dataset.state === 'open'", 10000);
    await p.click('.legend-reader-nav.is-next');
    await p.waitFor("Eredita.Narrator.line?.kind === 'legend' && Eredita.Narrator.line.id !== 'legend:u-mazzeru'", 20000);
    const nextId = (await p.evaluate('Eredita.Narrator.line.id')).slice('legend:'.length);
    await p.waitFor(`voiceCalls.some(c => c.file === 'legende-${nextId}.m4a' && c.started)`);
    // « Se taire », puis les effets sonores coupés : le narrateur ne peut plus raconter.
    await p.click('.legend-narrator-toggle');
    await p.waitFor("!Eredita.Narrator.line && document.querySelector('.legend-narrator').dataset.speaking === 'false'");
    assert.equal(await p.evaluate("document.querySelector('.legend-narrator-toggle').textContent"), 'Écouter');
    await p.evaluate('Eredita.Audio.setEffectsMuted(true)');
    await p.waitFor("document.querySelector('.legend-narrator-toggle').disabled && document.querySelector('.legend-narrator-text').textContent.startsWith('Activez les effets sonores')");
    await p.evaluate('Eredita.Audio.setEffectsMuted(false)');
    await p.click('.legend-narrator-toggle');
    await p.waitFor(`Eredita.Narrator.line?.id === 'legend:${nextId}'`);
    await p.click('.legend-reader-close');
    await p.waitFor("!Eredita.Narrator.line && !document.querySelector('.legend-narrator-portrait canvas')", 10000);

    // ---- Tutoriel dans le casque : panneau du narrateur, boutons dorés, conteur près de la table ----
    await load();
    await p.click('[data-menu-screen="play"]'); await p.click('.play-lobby [data-menu-screen="tutorial"]');
    await p.waitFor("Eredita.Tutorial.dialogueActive && Eredita.Tutorial.narratorPortrait?.drawn > 0", 30000);
    await capture('narrateur-tutoriel-pc');
    // Le bouton de réalité mixte reste utilisable pendant le tutoriel guidé et n’est pas caché par le bandeau du narrateur.
    const entry = await p.evaluate(`(() => { const button = document.querySelector('#setup-screen [data-open-xr]'); button.scrollIntoView({block:'center'});
      const r = button.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return { events: getComputedStyle(button).pointerEvents, reachable: button.contains(hit) }; })()`);
    assert.deepEqual(entry, { events: 'auto', reachable: true }, 'Entrée en réalité mixte possible pendant le tutoriel');
    await p.evaluate(`(${installXRFixture})()`);
    await p.click('#setup-screen [data-open-xr]');
    await p.waitFor("!document.querySelector('#xr-start').disabled");
    await p.click('#xr-start');
    await p.waitFor("Eredita.XR.active && !document.querySelector('#xr-dialog').open");
    await p.evaluate('xrFixture.step()'); await delay(50); await p.evaluate('xrFixture.step(); xrFixture.trigger(0)');
    assert.equal(await p.evaluate('Eredita.XR.diagnostics.placed'), true);
    await p.waitFor('Eredita.XR.diagnostics.narrator?.loaded', 30000);
    await p.evaluate('for (let i = 0; i < 4; i++) xrFixture.step()');
    // Le conteur est debout au sol (repère de secours : 1,65 m sous les yeux), à gauche de la table vue du joueur.
    const standing = await p.evaluate('Eredita.XR.diagnostics.narrator');
    assert.equal(standing.visible, true);
    assert.ok(Math.abs(standing.position[1] - (1.2 - 1.65)) < 1e-6, `Pieds au sol : ${standing.position[1]}`);
    assert.ok(standing.position[0] < -0.6 && Math.abs(standing.position[2] + 1) < 0.2, `À gauche de la table : ${standing.position}`);

    const panel = "xrFixture.dashboard.getPanel('narrator')";
    const hinted = "xrFixture.dashboard.targets.filter(t => Eredita.Tutorial.xrHint(t.userData.xrTarget.action)).map(t => t.userData.xrTarget.action)";
    const press = async (test) => {
      const ok = await p.evaluate(`(() => { const { THREE } = Eredita.Board3D.getXRContext(); xrFixture.step();
        const mesh = xrFixture.dashboard.targets.find(t => { const action = t.userData.xrTarget.action; return action && (${test}); });
        if (!mesh) return false; mesh.updateWorldMatrix(true, false); xrFixture.aim(0, mesh.getWorldPosition(new THREE.Vector3()).toArray()); xrFixture.trigger(0); return true; })()`);
      assert.ok(ok, `Bouton XR absent : ${test}`);
    };
    const continueLine = async (id) => {
      await p.waitFor(`Eredita.Narrator.line?.id === 'tutorial:${id}'`, 20000);
      await p.evaluate('xrFixture.step()');
      assert.equal(await p.evaluate(`${panel}.node.visible && ${panel}.data.lines[0]`), await p.evaluate(`Eredita.Tutorial.dialogues.${id}[1]`), `Sous-titre : ${id}`);
      await press("action.type === 'narrator' && action.id === 'continue'");
      await p.waitFor(`Eredita.Narrator.line?.id !== 'tutorial:${id}'`, 5000);
    };
    // Première réplique : il salue ; le panneau sous-titre la réplique et propose « Continuer ».
    assert.equal(await p.evaluate("Eredita.Narrator.line.id"), 'tutorial:choixTerritoire');
    assert.equal(await p.evaluate(`${panel}.data.title`), 'Le narrateur');
    await capture('narrateur-casque-continuer');
    for (const id of ['choixTerritoire', 'territoireExplication', 'echangeTerrain']) await continueLine(id);
    await p.waitFor("Eredita.Tutorial.stage === 'exchange'");
    await p.evaluate('xrFixture.step()');
    assert.deepEqual(await p.evaluate(hinted), [{ type: 'command', method: 'toggleBiome', args: ['red', 1] }], 'Seul le Littoral est à échanger');
    assert.ok(await p.evaluate("xrFixture.dashboard.getPanel('modal').hover.size") > 0, 'Le bouton de l’étape brille en doré');
    // Refus expliqué par le tutoriel, pas d’« Action refusée » générique.
    await press("action.method === 'toggleBiome' && action.args[1] === 0");
    assert.equal(await p.evaluate("xrFixture.dashboard.getPanel('feedback').data.title"), 'Pendant le tutoriel, suivez les boutons dorés indiqués par le narrateur.');
    assert.deepEqual(await p.evaluate('Eredita.GameView.getState().players.red.setupSelection'), []);
    await press("action.method === 'toggleBiome' && action.args[1] === 1");
    assert.deepEqual(await p.evaluate(hinted), [{ type: 'command', method: 'confirmBiomes', args: ['red', 'exchange'] }]);
    await press("action.method === 'confirmBiomes'");
    assert.equal(await p.evaluate("Eredita.GameView.getState().players.red.villages.map(v => v.biome).join('+')"), 'plaine+montagne');
    await p.waitFor("Eredita.Tutorial.stage === 'launch' && !Eredita.Tutorial.dialogueActive", 20000);
    await p.evaluate('xrFixture.step()');
    assert.equal(await p.evaluate(`${panel}.node.visible`), false, 'Panneau masqué hors réplique');
    assert.deepEqual(await p.evaluate(`${hinted}.map(a => a.type)`), ['setup-launch']);
    await press("action.type === 'setup-launch'");
    await p.waitFor("Eredita.GameView.getState().phase === 'running'", 20000);
    // Réplique « deux villages » : geste du bras vers la table, puis parole tant que la voix dure.
    await p.waitFor("Eredita.Narrator.line?.id === 'tutorial:deuxVillages'", 30000);
    await p.evaluate('xrFixture.step(); xrFixture.step()');
    assert.equal(await p.evaluate('Eredita.XR.diagnostics.narrator.clip'), 'Montrer');
    for (const id of ['deuxVillages', 'objectif', 'attaqueHabitants', 'preparation']) await continueLine(id);
    await p.waitFor("Eredita.Tutorial.stage === 'fields' && !Eredita.Tutorial.dialogueActive", 20000);
    // Quatre champs semés depuis le casque, chaque fois guidés : Parcelles → emplacement libre → Blé.
    for (let field = 0; field < 4; field++) {
      await p.evaluate('xrFixture.step()');
      const listOpen = await p.evaluate("xrFixture.dashboard.modalActive && xrFixture.dashboard.getPanel('modal').data.title === 'Cultures et élevages'");
      if (!listOpen) await press("action.type === 'open' && action.name === 'slots' && Eredita.Tutorial.xrHint(action)");
      await press("action.type === 'open' && action.name === 'slot' && Eredita.Tutorial.xrHint(action)");
      await press("action.method === 'placeCrop' && action.args[0] === 'ble'");
    }
    assert.equal(await p.evaluate("Eredita.GameView.getState().players.red.villages[0].slots.filter(s => s.content?.type === 'ble').length"), 4);
    await p.waitFor("Eredita.Narrator.line?.id === 'tutorial:recolteBle'", 10000);
    await p.evaluate('for (let i = 0; i < 60; i++) xrFixture.step()');
    await p.waitFor("Eredita.Tutorial.stage === 'harvest' && !Eredita.Narrator.line", 20000);
    await p.evaluate('for (let i = 0; i < 60; i++) xrFixture.step()');
    assert.equal(await p.evaluate('Eredita.XR.diagnostics.narrator.clip'), 'Repos', 'Au repos quand il se tait');
    // Fin de session : le conteur du casque est retiré, le portrait du PC reste.
    const before = await p.evaluate('Eredita.NarratorModel.diagnostics.instances');
    await p.evaluate('xrFixture.sessions.at(-1).end()');
    await p.waitFor('!Eredita.XR.active');
    assert.equal(await p.evaluate('Eredita.NarratorModel.diagnostics.instances'), before - 1);
    assert.equal(await p.evaluate("!!Eredita.Board3D.getXRContext().scene.getObjectByName('narrateur')"), false);

    // ---- Légendes dans le casque : fenêtre « Légendes » (mode Légende, tirages illimités) ----
    await load();
    await p.click('[data-menu-screen="play"]'); await p.click('#legend-mode-button');
    await p.waitFor("Eredita.Network.mode === 'solo' && Eredita.Network.unlimitedLegendDraws && document.querySelector('#setup-screen').hidden === false", 20000);
    await p.evaluate(`(${installXRFixture})()`);
    await p.click('#setup-screen [data-open-xr]');
    await p.waitFor("!document.querySelector('#xr-start').disabled");
    await p.click('#xr-start');
    await p.waitFor("Eredita.XR.active && !document.querySelector('#xr-dialog').open");
    await p.evaluate('xrFixture.step()'); await delay(50); await p.evaluate('xrFixture.step(); xrFixture.trigger(0)');
    await press("action.type === 'setup-launch'");
    await p.waitFor("Eredita.GameView.getState().phase === 'running' && Boolean(Eredita.MythologySession.pendingOffer())", 20000);
    // Sans légende facile à lancer dans la paire, on en choisit une et on retire la suivante (tirages illimités).
    const easy = ['u-mazzeru', 'l-orcu', 'lion-roccapina', 'a-fata'];
    let chosen = null;
    for (let draw = 0; draw < 12 && !chosen; draw++) {
      const offer = await p.evaluate('Eredita.MythologySession.pendingOffer().legendIds');
      const pick = offer.find(id => easy.includes(id)) || offer[0];
      await press("action.type === 'open' && action.name === 'legends'");
      assert.equal(await p.evaluate("xrFixture.dashboard.getPanel('modal').data.title"), 'Légendes du cristal');
      await press(`action.type === 'legend-select' && action.legendId === '${pick}'`);
      await p.waitFor(`Eredita.MythologySession.usable().some(item => item.legendId === '${pick}') && Boolean(Eredita.MythologySession.pendingOffer())`, 5000);
      if (easy.includes(pick)) chosen = pick;
    }
    assert.ok(chosen, 'Une légende alliée tirée en douze propositions');
    await press("action.type === 'open' && action.name === 'legends'");
    // Invocation sur le village sélectionné (Rouge, village 1) ; le stock se vide de cette légende.
    const use = `action.type === 'legend-use' && action.legendId === '${chosen}'`;
    assert.equal(await p.evaluate(`xrFixture.dashboard.targets.find(t => { const action = t.userData.xrTarget.action; return action && (${use}); })?.userData.xrTarget.enabled`), true);
    const offerId = await p.evaluate(`Eredita.MythologySession.usable().find(item => item.legendId === '${chosen}').offerId`);
    await press(use);
    await p.waitFor(`Eredita.MythologySession.getObtainedLegends().find(item => item.offerId === '${offerId}')?.status === 'activated'`, 5000);
    assert.equal(await p.evaluate("xrFixture.dashboard.getPanel('feedback').data.title"), `${await p.evaluate(`Eredita.Mythology.get('${chosen}').name`)} est invoquée.`);

    assert.deepEqual(p.errors, [], 'Aucune erreur JavaScript');
    assert.deepEqual(p.badResponses, [], 'Tous les fichiers sont servis');
    console.log('Narrateur : récit des légendes (voix, sous-titres, « Se taire », sourdine), conteur 3D animé (portraits PC, debout près de la table), tutoriel à deux camps suivi dans le casque (Continuer, boutons dorés, refus expliqué, champs semés), légendes choisies et invoquées dans le casque validés.');
  } finally { if (browser) await browser.close(); await new Promise(resolve => site.server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
