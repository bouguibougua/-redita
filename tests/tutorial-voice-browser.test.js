'use strict';
// Voix du narrateur du tutoriel (30 novembre 2026) : un fichier par réplique, lu à l’affichage de la réplique,
// coupé par la sourdine générale ou par « Effets sonores », y compris pendant la lecture.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { startStaticServer, startBrowser, delay } = require('../scripts/export-menu-gif');

const source = fs.readFileSync(path.join(__dirname, '../js/tutorial.js'), 'utf8');
const files = [...source.matchAll(/\["(tutoriel_[a-z_]+\.m4a)", "/g)].map(match => match[1]);
assert.ok(files.length >= 24, 'Toutes les répliques ont une voix');
for (const file of files) assert.ok(fs.statSync(path.join(__dirname, '../assets/audio/tutorial', file)).size > 5000, file);

const observe = `window.voiceCalls=[];const nativePlay=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){const result=nativePlay.apply(this,args);
    if(this.src.includes('/audio/tutorial/')){const call={file:this.src.split('/').at(-1),volume:this.volume,element:this,started:false};window.voiceCalls.push(call);result.then(()=>{call.started=true;},()=>{});}
    return result;};`;
(async () => {
  const site = await startStaticServer(); let browser;
  try {
    browser = await startBrowser(); const p = browser.page;
    await p.send('Page.addScriptToEvaluateOnNewDocument', { source: observe });
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await p.send('Page.navigate', { url: site.url + '?intro=0&quality=low' });
    await p.waitFor("document.readyState==='complete' && window.Eredita?.Tutorial && Eredita.GameView?.getState()", 90000);
    await p.click('[data-menu-screen="play"]'); await p.click('.play-lobby [data-menu-screen="tutorial"]');
    await p.waitFor('Eredita.Tutorial.dialogueActive', 30000);
    await p.waitFor('voiceCalls.length===1 && voiceCalls[0].started', 15000);
    const first = await p.evaluate('({file:voiceCalls[0].file,volume:voiceCalls[0].volume,paused:voiceCalls[0].element.paused})');
    assert.match(first.file, /^tutoriel_[a-z_]+\.m4a$/);
    assert.equal(first.volume, 0.95, 'Volume des voix (Config.audio.voiceVolume)');
    assert.equal(first.paused, false, 'La réplique est dite');
    // Couper les effets sonores pendant la réplique : la voix s’arrête aussitôt.
    await p.evaluate('Eredita.Audio.setEffectsMuted(true)');
    assert.equal(await p.evaluate('voiceCalls[0].element.paused'), true, 'Effets sonores coupés : la voix s’arrête');
    const next = async () => {
      const text = await p.evaluate("document.querySelector('#tutorial-dialog-text').textContent");
      for (let i = 0; i < 3 && (await p.evaluate("document.querySelector('#tutorial-dialog-text').textContent")) === text; i += 1) {
        await p.click('#tutorial-dialog'); await delay(150); await p.click('#tutorial-dialog'); await delay(400);
      }
      await p.waitFor('Eredita.Tutorial.dialogueActive', 20000);
    };
    await next();
    assert.equal(await p.evaluate('voiceCalls.length'), 1, 'Réplique suivante muette tant que les effets sont coupés');
    // Sourdine générale : même règle.
    await p.evaluate('Eredita.Audio.setEffectsMuted(false); Eredita.Audio.setMuted(true)');
    await next();
    assert.equal(await p.evaluate('voiceCalls.length'), 1, 'Réplique muette avec la sourdine générale');
    // Son rétabli, fin de l’introduction, puis échange du Littoral comme un joueur (tutoriel à deux camps).
    await p.evaluate('Eredita.Audio.setMuted(false)');
    for (let i = 0; i < 8 && (await p.evaluate('Eredita.Tutorial.stage')) !== 'exchange'; i += 1) { await p.click('#tutorial-dialog'); await delay(350); }
    await p.waitFor("Eredita.Tutorial.stage==='exchange'", 20000);
    await p.click('[data-biome-choice][data-player="red"][data-lane="1"]');
    await p.click('[data-setup-action="exchange"][data-player="red"]');
    // Réplique sans clic : elle est dite, et le tutoriel attend la fin de la phrase avant d’enchaîner.
    // Repérée par son fichier : selon le rythme des clics, une réplique d’introduction peut aussi avoir été dite après le retour du son.
    const valid = "voiceCalls.find(call => call.file === 'tutoriel_territoire_valide.m4a')";
    await p.waitFor(`${valid}?.started`, 15000).catch(async error => { console.error(await p.evaluate("JSON.stringify(voiceCalls.map(c => [c.file, c.started]))")); throw error; });
    await delay(1800);
    assert.equal(await p.evaluate(`Eredita.Tutorial.dialogueActive && !${valid}.element.ended`), true, 'La réplique reste affichée pendant que le narrateur parle');
    await p.waitFor("!Eredita.Tutorial.dialogueActive || Eredita.Tutorial.stage==='launch'", 20000);
    assert.equal(await p.evaluate(`${valid}.element.ended`), true, 'Phrase entière avant d’enchaîner');
    // Son coupé au milieu d’une réplique automatique : elle enchaîne aussitôt, sans attendre 12 s. Vérifié sur « champs de blé »,
    // plateau chargé : juste après le lancement, Chrome sans carte graphique fige la page plusieurs secondes et la voix « plateau »
    // finit seule pendant ce gel (3 décembre 2026).
    await p.waitFor("Eredita.Tutorial.stage==='launch' && !Eredita.Tutorial.dialogueActive", 20000);
    await p.click('#start-game');
    // Une réplique validée à la fois (comme « Continuer » dans le casque) : deux clics rapides pouvaient en sauter une.
    for (const id of ['deuxVillages', 'objectif', 'attaqueHabitants', 'preparation']) {
      await p.waitFor(`Eredita.Narrator.line?.id === 'tutorial:${id}'`, 30000);
      assert.equal(await p.evaluate('Eredita.Tutorial.continueDialogue()'), true);
    }
    const fields = "voiceCalls.find(call => call.file === 'tutoriel_champs_ble.m4a')", fieldsText = await p.evaluate('Eredita.Tutorial.dialogues.champsBle[1]');
    await p.waitFor(`${fields}?.started && Eredita.Tutorial.dialogueActive && document.querySelector('#tutorial-dialog-text').textContent === '${fieldsText}'`, 20000);
    await delay(400);
    const before = await p.evaluate(`Eredita.Tutorial.dialogueActive && !${fields}.element.ended`);
    assert.equal(before, true, 'La réplique automatique attend la voix');
    const mutedAt = Date.now();
    await p.evaluate('Eredita.Audio.setEffectsMuted(true)');
    await p.waitFor("!Eredita.Tutorial.dialogueActive && Eredita.Tutorial.stage === 'fields'", 3000);
    assert.ok(Date.now() - mutedAt < 2500, `Enchaînement immédiat après la sourdine (${Date.now() - mutedAt} ms)`);
    await p.evaluate('Eredita.Audio.setEffectsMuted(false)');
    assert.deepEqual(p.errors, [], 'Aucune erreur JavaScript');
    assert.deepEqual(p.badResponses, [], 'Tous les fichiers de voix sont servis');
    console.log(`Voix du tutoriel : ${files.length} répliques, lecture à l’affichage, arrêt et silence avec Effets sonores ou la sourdine générale, enchaînement immédiat si le son est coupé validés.`);
  } finally { if (browser) await browser.close(); await new Promise(resolve => site.server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
