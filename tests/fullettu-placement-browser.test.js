"use strict";
const assert = require("node:assert/strict");
const { startStaticServer, startBrowser } = require("../scripts/export-menu-gif.js");

async function run() {
  const site = await startStaticServer();
  let browser;
  try {
    browser = await startBrowser();
    const page = browser.page;
    await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await page.send("Page.navigate", { url: site.url + "?intro=0&quality=low" });
    await page.waitFor("document.readyState === 'complete' && window.Eredita?.Board3D?.ready && Eredita.GameView?.getState()", 45000);
    await page.evaluate(`(() => {
      localStorage.setItem('eredita-player-v5', JSON.stringify({legendStarterGiven:true,legendCollection:{'u-fullettu':1}}));
      const E = Eredita;
      E.Network.startMode('solo');
      E.GameView.command('confirmBiomes', 'red', 'keep');
      E.GameView.command('start');
      const state = window.fullettuState = E.GameView.getState();
      state.preparationRemaining = 90;
      for (const player of Object.values(state.players)) for (const village of player.villages) {
        village.biome = 'plaine';
        village.slots = E.Biomes.createSlots('plaine');
        village.terrain = {};
      }
      E.UI.render(state);
      window.follets = () => state.units.filter(unit => unit.mythologyLegendId === 'u-fullettu');
    })()`);
    const stock = '#mythology-stock [data-legend-id="u-fullettu"]';
    await page.waitFor("Eredita.MythologySession.diagnostics.crystal?.ready && Eredita.MythologySession.diagnostics.privateView?.pending?.legendIds[0] === 'u-fullettu'");
    await page.click(".mythology-match-widget .mythology-crystal-stage");
    await page.waitFor("Eredita.MythologySession.diagnostics.crystal.cardsProgress === 1");
    await page.evaluate(`document.querySelector('.mythology-match-widget .mythology-choice[data-legend-id="u-fullettu"]')
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
    await page.waitFor("Eredita.MythologySession.diagnostics.privateView.selections.some(selection => selection.legendId === 'u-fullettu')");
    await page.waitFor(`!!document.querySelector(${JSON.stringify(stock)}) && !document.querySelector('.mythology-match-widget').classList.contains('is-open')`);
    await page.click(stock);

    async function place(lane, position, offset) {
      const point = await page.evaluate(`(() => {
        const E = Eredita, z = E.Board.combatZ(${position});
        const { THREE, world, camera, renderer, terrainGroup } = E.Board3D.getXRContext();
        const group = terrainGroup.children.find(group => group.userData.playerId === 'red' && group.userData.lane === ${lane});
        world.updateMatrixWorld(true);
        camera.updateMatrixWorld();
        const height = group.getObjectByName('mythology-target').position.y;
        const worldPoint = world.localToWorld(new THREE.Vector3(group.position.x + ${offset} * E.Board.widthScale(fullettuState), height, z));
        const screen = worldPoint.project(camera), rect = renderer.domElement.getBoundingClientRect();
        const x = rect.left + (screen.x + 1) * rect.width / 2, y = rect.top + (1 - screen.y) * rect.height / 2;
        if (document.elementFromPoint(x, y) !== renderer.domElement) throw new Error('Point masqué : ' + [x, y]);
        return {x, y};
      })()`);
      await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
      for (const type of ["mousePressed", "mouseReleased"]) {
        await page.send("Input.dispatchMouseEvent", { type, button: "left", clickCount: 1, ...point });
      }
    }

    await page.waitFor("Eredita.Board3D.getXRContext().terrainGroup.children.some(group => group.getObjectByName('mythology-target')?.visible)");
    assert.equal(await page.evaluate("document.querySelector('#board-columns, #units-layer, #toggle-board-view')"), null);
    await place(0, 76, -.8);
    assert.equal(await page.evaluate("follets().length"), 0);
    const points = [[0, 24, -.8], [1, 25, .6], [0, 33, .65], [1, 39, -.75], [0, 43, -.45]];
    for (const [step, [lane, position, offset]] of points.entries()) {
      await place(lane, position, offset);
      try {
        await page.waitFor(`follets().length === ${step + 1}`, 3000);
      } catch (error) {
        const diagnostics = await page.evaluate("({guide:document.querySelector('.mythology-target-guide').textContent,target:Eredita.MythologySession.getTargeting()})");
        throw new Error(JSON.stringify(diagnostics), {cause:error});
      }
      const actual = await page.evaluate("(() => {const u=follets().at(-1); return [u.lane,u.position,u.terrainOffset];})()");
      assert.equal(actual[0], lane);
      assert.ok(Math.abs(actual[1] - position) < 1, JSON.stringify(actual));
      assert.ok(Math.abs(actual[2] - offset) < .06, JSON.stringify(actual));
      if (step === 1) {
        await page.click(".mythology-target-guide button");
        await page.click(stock);
        assert.match(await page.evaluate("document.querySelector('.mythology-target-guide').textContent"), /3\/5/);
      }
    }
    assert.equal(await page.evaluate("fullettuState.matchStats.red.legends"), 1);
    assert.equal(await page.evaluate(`document.querySelector(${JSON.stringify(stock)})`), null);
    assert.deepEqual(page.errors, []);
    console.log("U Fullettu : cinq clics précis en 3D, reprise du placement et consommation unique validés.");
  } finally {
    await browser?.close();
    await new Promise(resolve => site.server.close(resolve));
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
