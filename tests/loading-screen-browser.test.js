'use strict';
// Écrans de chargement (2 décembre 2026) : lancement du jeu puis avant la partie (solo, en ligne hôte/invité).
// La partie reste figée tant que l’écran est affiché ; ?intro=0 saute les deux écrans (tests).
// Captures : EREDITA_LOADING_SCREENSHOTS=<dossier>.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { startStaticServer, startBrowser, delay } = require('../scripts/export-menu-gif');

(async () => {
  const site = await startStaticServer(); let browser, server; const players = [];
  const shots = process.env.EREDITA_LOADING_SCREENSHOTS;
  const capture = async (page, name) => {
    if (!shots) return;
    const image = await page.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(shots, name + '.png'), Buffer.from(image.data, 'base64'));
  };
  const jsClick = (page, selector) => page.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  try {
    browser = await startBrowser(); const p = browser.page;
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    // 1. Lancement : l’écran couvre le menu, l’intro attend, puis tout se lève une fois le décor prêt.
    await p.send('Page.navigate', { url: site.url + '?quality=medium' });
    await p.waitFor("!!window.Eredita?.LoadingScreen && !!document.querySelector('#boot-screen')", 30000);
    assert.equal(await p.evaluate("Eredita.LoadingScreen.booting"), true, 'Écran de lancement affiché');
    await p.waitFor("!!window.Eredita?.Intro", 30000);
    if (await p.evaluate("Eredita.LoadingScreen.booting")) {
      assert.equal(await p.evaluate("Eredita.Intro.active"), false, 'La révélation du logo attend la fin du chargement');
      await capture(p, 'chargement-lancement');
    }
    await p.waitFor("!Eredita.LoadingScreen.booting", 30000);
    const boot = await p.evaluate("Eredita.LoadingScreen.diagnostics.boot");
    assert.equal(boot.reason, 'prêt', `Lancement terminé sans délai dépassé (${JSON.stringify(boot)})`);
    assert.equal(await p.evaluate("Eredita.MenuScene.diagnostics.textureLoaded"), true, 'Le décor du menu est prêt sous l’écran');
    await p.waitFor("Eredita.Intro.active || Eredita.Intro.diagnostics.error || Eredita.Intro.diagnostics.reducedMotion", 5000);
    await p.waitFor("!document.querySelector('#boot-screen')", 5000);

    // 2. Avant la partie (solo) : écran de face-à-face, partie lancée mais figée jusqu’au plateau prêt.
    await p.click('[data-menu-screen="play"]'); await p.click('#training-button'); await p.waitFor("Eredita.Network.mode==='solo'");
    await p.click('[data-setup-action="keep"][data-player="red"]');
    await p.click('#start-game');
    await p.waitFor("Eredita.GameView.getState().phase==='running'");
    const duration = await p.evaluate("Eredita.Config.preparation.duration");
    const shown = await p.evaluate(`(()=>{const s=Eredita.GameView.getState(),o=document.querySelector('.match-loading');return {
      holding:Eredita.LoadingScreen.holding,overlay:!!o,villages:o?.querySelectorAll('.match-village').length,
      expected:s.players.red.villages.length+s.players.blue.villages.length,mode:o?.querySelector('.match-loading-mode').textContent,
      legend:!o?.querySelector('[data-loading-legend]').hidden,tip:o?.querySelector('[data-loading-tip] span').textContent,
      prep:s.preparationRemaining,focus:document.activeElement===o};})()`);
    assert.equal(shown.holding, true, 'La partie est figée sous l’écran');
    assert.equal(shown.overlay, true);
    assert.equal(shown.villages, shown.expected, 'Tous les villages des deux camps sont présentés');
    assert.match(shown.mode, /Entraînement/);
    assert.ok(shown.legend && shown.tip.length > 10, 'Légende et conseil affichés');
    assert.equal(shown.focus, true, 'Le focus reste sur l’écran');
    await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await delay(700);
    await capture(p, 'chargement-partie');
    if (await p.evaluate("Eredita.LoadingScreen.holding")) {
      assert.equal(await p.evaluate("Eredita.GameView.getState().preparationRemaining"), duration, 'Préparation non entamée pendant le chargement');
      assert.equal(await p.evaluate("document.querySelector('#game-menu')?.hidden ?? true"), true, 'Échap n’ouvre pas le menu pendant le chargement');
    }
    await p.waitFor("!Eredita.LoadingScreen.holding", 45000);
    const match = await p.evaluate("Eredita.LoadingScreen.diagnostics.match");
    assert.equal(match.reason, 'prêt', `Partie prête sans délai dépassé (${JSON.stringify(match)})`);
    assert.ok(match.ms >= await p.evaluate("Eredita.Config.loading.match.minimumMs"), 'Durée minimale respectée');
    const models = await p.evaluate("Eredita.Board3D.loadProgress().groups");
    for (const group of ['terrains', 'villages', 'habitants', 'productions'])
      assert.ok(models[group]?.total > 0 && models[group].done === models[group].total, `Modèles « ${group} » chargés : ${JSON.stringify(models[group])}`);
    await p.waitFor(`Eredita.GameView.getState().preparationRemaining < ${duration}`, 15000);
    await p.waitFor("!document.querySelector('.match-loading')", 5000);
    assert.deepEqual(p.errors, []);

    // 3. ?intro=0 : aucun écran (tests, essais).
    const quick = await browser.newPage();
    await quick.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await quick.send('Page.navigate', { url: site.url + '?intro=0&quality=low' });
    await quick.waitFor("document.readyState==='complete' && !!window.Eredita?.GameView?.getState()", 30000);
    assert.deepEqual(await quick.evaluate("[!!document.querySelector('#boot-screen'),Eredita.LoadingScreen.booting,Eredita.LoadingScreen.diagnostics.skipped]"), [false, false, true]);
    await quick.click('[data-menu-screen="play"]'); await quick.click('#training-button'); await quick.waitFor("Eredita.Network.mode==='solo'");
    await quick.click('[data-setup-action="keep"][data-player="red"]'); await quick.click('#start-game');
    await quick.waitFor("Eredita.GameView.getState().phase==='running'");
    assert.equal(await quick.evaluate("Eredita.LoadingScreen.holding || !!document.querySelector('.match-loading')"), false, 'Pas d’écran de partie avec ?intro=0');
    assert.deepEqual(quick.errors, []);

    // 4. En ligne : chacun charge de son côté, l’hôte attend Bleu, les deux écrans se lèvent ensemble.
    const port = 9400 + Math.floor(Math.random() * 400);
    const data = fs.mkdtempSync(path.join(os.tmpdir(), 'eredita-loading-'));
    server = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(port), EREDITA_DATA_DIR: data }, stdio: 'ignore' });
    for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/`); break; } catch (_) { await delay(100); } }
    const url = `http://127.0.0.1:${port}/?quality=low`;
    // Un navigateur par joueur : un onglet en arrière-plan ne s’anime pas (ni le jeu ni son écran de chargement).
    for (let i = 0; i < 2; i++) players.push(await startBrowser());
    const [host, guest] = players.map(entry => entry.page);
    for (const page of [host, guest]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
      await page.send('Page.navigate', { url });
      await page.waitFor("!!window.Eredita?.Network && !Eredita.LoadingScreen.booting", 30000);
    }
    await jsClick(host, '#create-online');
    await host.waitFor("Eredita.Network.mode==='host' && !!Eredita.Network.roomCode", 10000);
    const code = await host.evaluate("Eredita.Network.roomCode");
    await guest.evaluate(`document.querySelector('#room-code').value=${JSON.stringify(code)};document.querySelector('#join-online').click()`);
    await guest.waitFor("Eredita.Network.mode==='guest' && Eredita.GameView.getState().phase==='setup'", 10000);
    // Bleu garde son signal « prêt » pour vérifier que l’hôte l’attend vraiment.
    await guest.evaluate(`(()=>{const N=Eredita.Network,send=N.sendCommand;window.heldReady=[];window.releaseReady=()=>window.heldReady.splice(0).forEach(a=>send(...a));
      N.sendCommand=(...a)=>a[0]==='matchReady'?(window.heldReady.push(a),true):send(...a);})()`);
    await guest.waitFor("!!document.querySelector('[data-setup-action=\"keep\"][data-player=\"blue\"]')", 10000);
    await jsClick(guest, '[data-setup-action="keep"][data-player="blue"]');
    await host.waitFor("Eredita.GameView.getState().players.blue.setupConfirmed", 10000);
    await jsClick(host, '[data-setup-action="keep"][data-player="red"]');
    await host.waitFor("!document.querySelector('#start-game').disabled", 10000);
    await jsClick(host, '#start-game');
    await host.waitFor("Eredita.LoadingScreen.holding && Eredita.GameView.getState().phase==='running'", 10000);
    await guest.waitFor("Eredita.LoadingScreen.holding", 10000);
    await guest.waitFor("window.heldReady.length===1", 45000); // Bleu a fini de charger
    await host.waitFor("Eredita.LoadingScreen.diagnostics.step==='adversaire'", 45000);
    await capture(host, 'chargement-hote-attend');
    await delay(500);
    assert.deepEqual(await host.evaluate("(()=>{const s=Eredita.GameView.getState();return [Eredita.LoadingScreen.holding,s.matchLoading.red,s.matchLoading.blue,s.preparationRemaining];})()"),
      [true, true, false, duration], 'L’hôte attend Bleu, partie figée');
    assert.equal(await guest.evaluate("Eredita.LoadingScreen.holding"), true, 'Bleu attend aussi que tout le monde soit prêt');
    await guest.evaluate("window.releaseReady()");
    await host.waitFor("!Eredita.LoadingScreen.holding && Eredita.GameView.getState().matchLoading.blue", 10000);
    await guest.waitFor("!Eredita.LoadingScreen.holding", 10000);
    await host.waitFor(`Eredita.GameView.getState().preparationRemaining < ${duration}`, 15000);
    assert.equal(await host.evaluate("Eredita.LoadingScreen.diagnostics.match.reason"), 'prêt');
    assert.deepEqual([host.errors, guest.errors], [[], []]);
    console.log('Écrans de chargement : lancement avant le menu (intro ensuite), face-à-face avant la partie figée jusqu’au plateau prêt, Échap bloqué, ?intro=0 sans écran, hôte et invité synchronisés.');
  } finally {
    await browser?.close();
    for (const entry of players) await entry.close();
    server?.kill();
    await new Promise(resolve => site.server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
