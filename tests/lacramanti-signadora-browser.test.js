"use strict";
// Revue du 2 décembre 2026 : brouillard d'I Lacramanti (l'adversaire ne voit plus le camp pendant 1 min) et
// purification de A Signadora, sur les plateaux 2D et 3D. Captures : EREDITA_FOG_SCREENSHOTS=<dossier>.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { startStaticServer, startBrowser } = require("../scripts/export-menu-gif");

async function run() {
  const site = await startStaticServer();
  let browser;
  const shots = process.env.EREDITA_FOG_SCREENSHOTS;
  try {
    browser = await startBrowser();
    const p = browser.page;
    const capture = async (name, clip) => {
      if (!shots) return;
      const image = await p.send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
      fs.writeFileSync(path.join(shots, name + ".png"), Buffer.from(image.data, "base64"));
    };
    await p.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await p.send("Page.navigate", { url: site.url + "?intro=0&quality=medium" });
    await p.waitFor("window.Eredita?.Board3D?.ready && Eredita.GameView?.getState()", 90000);
    await p.click('[data-menu-screen="play"]');
    await p.click("#training-button");
    await p.waitFor("Eredita.Network.mode === 'solo'");
    await p.click('[data-setup-action="keep"][data-player="red"]');
    await p.click("#start-game");
    await p.waitFor("Eredita.GameView.getState().phase === 'running'");
    await p.evaluate(`(() => {
      const E = Eredita, s = window.S = E.GameView.getState();
      s.preparationRemaining = 0; E.AI.update = () => false;
      for (const player of Object.values(s.players)) for (const v of player.villages) { v.biome = 'plaine'; v.slots = E.Biomes.createSlots('plaine'); }
      E.Buildings.buildT1(s, 'blue', 0, 'artisanat');
      const hunter = s.players.blue.villages[0].residents[0];
      E.Economy.assignResidentMission(s, 'blue', 0, hunter.id, 'chasse');
      E.Economy.deployResident(s, 'blue', 0, s.players.blue.villages[0].residents[1].id, 'defense');
      document.querySelector('#game-objectives:not([hidden]) [data-objectives-hide]')?.click();
      let next = 0;
      window.cast = (playerId, legendId, target = {}) => E.MythologyEffects.activate(s, { epoch: s.reinforcementEpoch, playerId, legendId, target, activationId: 'fog-test-' + (++next) });
      E.UI.render(s);
    })()`);
    const blueVisible2D = () => p.evaluate("document.querySelectorAll('#battlefield [data-player=\"blue\"].unit, #battlefield .unit.blue, #battlefield .local-person.blue').length");
    await p.evaluate("Eredita.Board3D.setMode(false)");
    await p.waitFor("!document.querySelector('#battlefield').classList.contains('three-mode')");
    assert.ok(await blueVisible2D() > 0, "Avant le brouillard, les habitants bleus sont visibles");

    // Brouillard bleu, vu par le joueur rouge.
    assert.equal(await p.evaluate("cast('blue', 'i-lacrimenti').accepted"), true);
    await p.evaluate("window.T0 = S.elapsed");
    await p.waitFor("S.elapsed - T0 > 1.4", 60000);
    await p.waitFor("document.querySelectorAll('.region.blue.mythology-fogged.fog-enemy .lacramanti-fog-2d[data-fog-view=\"enemy\"]').length === 2");
    const enemy2D = await p.evaluate(`({
      label: document.querySelector('.region.blue [data-fog-remaining]').textContent,
      population: document.querySelector('.region.blue [data-region-population]').textContent,
      ownFog: document.querySelectorAll('.region.red .lacramanti-fog-2d').length
    })`);
    assert.match(enemy2D.label, /^Brouillard d’I Lacramanti · (59|60) s$/);
    assert.equal(enemy2D.population, "? hab.");
    assert.equal(enemy2D.ownFog, 0);
    assert.equal(await blueVisible2D(), 0, "Sous le brouillard, plus aucun habitant ni troupe bleus visibles");
    await capture("brouillard-2d-adverse", await p.evaluate("(() => { const r = document.querySelector('#battlefield').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()"));

    // Plateau 3D : nuages et voile sur les deux régions bleues, personnages bleus absents.
    await p.evaluate("Eredita.Board3D.setMode(true); Eredita.Board3D.update(S, true)");
    await p.waitFor("Eredita.Board3D.getXRContext().world.children.filter(o => o.name === 'lacramanti-fog').length === 2");
    const enemy3D = await p.evaluate(`(() => {
      const { world } = Eredita.Board3D.getXRContext();
      const fogs = world.children.filter(o => o.name === 'lacramanti-fog');
      const figures = world.children[1].children.filter(o => /^(resident|unit)-/.test(o.userData.visualKey || '') && o.visible);
      return { enemyView: fogs.map(f => f.userData.enemyView), veils: fogs.map(f => !!f.getObjectByName('lacramanti-fog-veil')),
        opacity: fogs[0].userData.clouds[0].material.opacity, label: fogs[0].getObjectByName('lacramanti-fog-label').userData.text,
        blueFigures: figures.filter(o => o.userData.visualKey.includes('blue') || Eredita.GameView.getState().units.some(u => 'unit-' + u.id === o.userData.visualKey && u.ownerId === 'blue')).length };
    })()`);
    assert.deepEqual(enemy3D.enemyView, [true, true]);
    assert.deepEqual(enemy3D.veils, [true, true]);
    assert.ok(enemy3D.opacity > 0.5, `Brouillard presque opaque pour l'adversaire (${enemy3D.opacity})`);
    assert.match(enemy3D.label, /^Brouillard · \d+ s$/);
    assert.equal(enemy3D.blueFigures, 0, "Aucun personnage bleu dessiné sous le brouillard");
    await p.evaluate("S.paused = true");
    await capture("brouillard-3d-adverse");
    await p.evaluate("S.paused = false");

    // Brouillard rouge : brume légère pour son propre camp.
    assert.equal(await p.evaluate("cast('red', 'i-lacrimenti').accepted"), true);
    await p.evaluate("window.T0 = S.elapsed");
    await p.waitFor("S.elapsed - T0 > 1.4", 60000);
    await p.waitFor("Eredita.Board3D.getXRContext().world.children.filter(o => o.name === 'lacramanti-fog').length === 4");
    const own = await p.evaluate(`(() => {
      const fogs = Eredita.Board3D.getXRContext().world.children.filter(o => o.name === 'lacramanti-fog' && !o.userData.enemyView);
      return { count: fogs.length, opacity: fogs[0].userData.clouds[0].material.opacity, veil: !!fogs[0].getObjectByName('lacramanti-fog-veil') };
    })()`);
    assert.deepEqual([own.count, own.veil], [2, false]);
    assert.ok(own.opacity > 0 && own.opacity < 0.3, `Brume légère pour son camp (${own.opacity})`);

    // A Signadora rouge : le brouillard bleu se dissipe, l'anneau doré passe sur les régions rouges.
    assert.equal(await p.evaluate("cast('red', 'i-signadori').accepted"), true);
    await p.evaluate("window.T0 = S.elapsed");
    await p.waitFor("Eredita.Board3D.getXRContext().world.children.filter(o => o.name === 'signadora-purification').length === 2", 30000);
    await p.waitFor("S.elapsed - T0 > 0.5", 60000);
    await p.evaluate("S.paused = true");
    await capture("signadora-3d");
    await p.evaluate("S.paused = false");
    await p.waitFor("S.elapsed - T0 > 2", 60000);
    await p.waitFor("Eredita.Board3D.getXRContext().world.children.filter(o => o.name === 'lacramanti-fog').length === 2", 30000);
    assert.equal(await p.evaluate("Eredita.Board3D.getXRContext().world.children.filter(o => o.name === 'lacramanti-fog').every(o => !o.userData.enemyView)"), true,
      "Seul le brouillard rouge reste");
    assert.ok(await p.evaluate("S.logs.some(line => /A Signadora retire : brouillard/.test(line))"));

    // 2D : purification sur les régions rouges, brume légère rouge, camp bleu de nouveau visible.
    assert.equal(await p.evaluate("cast('blue', 'oeil-sainte-lucie').accepted && cast('red', 'i-signadori').accepted"), true);
    await p.evaluate("Eredita.Board3D.setMode(false)");
    await p.waitFor("document.querySelectorAll('.region.red .signadora-2d').length === 2");
    assert.equal(await p.evaluate("document.querySelectorAll('.region.red.fog-own .lacramanti-fog-2d[data-fog-view=\"own\"]').length"), 2);
    assert.match(await p.evaluate("document.querySelector('.region.red [data-fog-remaining]').textContent"), /^Votre brouillard · \d+ s$/);
    assert.ok(await blueVisible2D() > 0, "Après la Signadora, le camp bleu se voit de nouveau");
    await capture("signadora-2d", await p.evaluate("(() => { const r = document.querySelector('#battlefield').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()"));
    await p.waitFor("S.elapsed - T0 > 2.2", 60000);
    await p.waitFor("document.querySelectorAll('.signadora-2d').length === 0");

    // Fin du brouillard rouge au bout d'une minute.
    await p.evaluate("S.elapsed = S.players.red.fogUntil + 2; Eredita.UI.render(S); Eredita.Board3D.update(S, true)");
    await p.waitFor("document.querySelectorAll('.lacramanti-fog-2d').length === 0 && Eredita.Board3D.getXRContext().world.children.every(o => o.name !== 'lacramanti-fog')");

    await p.evaluate("Eredita.Board3D.setMode(true)");
    assert.equal(await p.evaluate("cast('red', 'u-diavulu', { lane: 0 }).accepted"), true);
    await p.waitFor("Eredita.DiavuleEffects.diagnostics.regions === 2 && document.querySelectorAll('.terrain-fire-2d').length === 2");
    const burningCamps = () => p.evaluate(`(() => {
      const root = Eredita.Board3D.getXRContext().world.getObjectByName('diavule-effects');
      const fire2D = [...document.querySelectorAll('.terrain-fire-2d')].map(fire => fire.closest('.region').dataset.player);
      const fire3D = root.children.filter(group => group.name === 'terrain-incendie').map(group => group.position.z < 0 ? 'red' : 'blue');
      return { fire2D, fire3D };
    })()`);
    assert.equal(await p.evaluate("cast('red', 'i-signadori').accepted"), true, "Le lanceur du Diable peut purifier son camp");
    await p.waitFor("Eredita.DiavuleEffects.diagnostics.regions === 1 && document.querySelectorAll('.terrain-fire-2d').length === 1");
    assert.deepEqual(await burningCamps(), { fire2D: ["blue"], fire3D: ["blue"] });
    assert.equal(await p.evaluate("cast('blue', 'i-signadori').accepted"), true);
    await p.waitFor("Eredita.DiavuleEffects.diagnostics.regions === 0 && document.querySelectorAll('.terrain-fire-2d').length === 0");
    assert.deepEqual(await burningCamps(), { fire2D: [], fire3D: [] });
    assert.deepEqual(p.errors, []);
    console.log("Brouillard d’I Lacramanti et purification par camp de A Signadora, feu compris, validés en 2D et 3D.");
  } finally {
    await browser?.close();
    await new Promise(resolve => site.server.close(resolve));
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
