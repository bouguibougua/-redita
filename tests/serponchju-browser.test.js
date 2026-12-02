"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { startStaticServer, startBrowser } = require("../scripts/export-menu-gif");

async function run() {
  const site = await startStaticServer();
  let browser;
  try {
    browser = await startBrowser();
    const p = browser.page;
    await p.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await p.send("Page.navigate", { url: site.url + "?intro=0&quality=medium" });
    await p.waitFor("window.Eredita?.Board3D?.ready && Eredita.GameView?.getState()");
    await p.click('[data-menu-screen="play"]');
    await p.click("#training-button");
    await p.waitFor("Eredita.Network.mode === 'solo'");
    await p.click('[data-setup-action="keep"][data-player="red"]');
    await p.click("#start-game");
    await p.waitFor("Eredita.GameView.getState().phase === 'running'");

    const initial = await p.evaluate(`(() => {
      const E = Eredita, s = window.serpState = E.GameView.getState();
      s.preparationRemaining = 0;
      E.AI.update = () => false;
      E.Buildings.buildT1(s, 'red', 0, 'artisanat');
      E.Buildings.buildT1(s, 'red', 1, 'artisanat');
      const coast = s.players.red.villages[1];
      coast.biome = 'littoral'; coast.slots = E.Biomes.createSlots('littoral');
      const normal = window.goldSerp = E.Serponchju.spawn(s, 'fortune', () => 0.15);
      const rare = window.whiteSerp = E.Serponchju.spawn(s, 'destiny', () => 0.35);
      s.paused = true;
      E.UI.render(s);
      E.Board3D.setMode(true); E.Board3D.update(s, true);
      return { normal: normal.id, rare: rare.id, stars: E.StarProfile.snapshot().count, gold: s.players.red.gold };
    })()`);
    await p.waitFor("Eredita.SerponchjuModel.ready || Eredita.SerponchjuModel.error", 20000);
    assert.equal(await p.evaluate("Eredita.SerponchjuModel.error ?? null"), null);
    await p.waitFor("Eredita.Board3D.getXRContext().world.children.filter(o => o.name === 'serponchju' && o.userData.loaded).length === 2");
    const visuals = await p.evaluate(`Eredita.Board3D.getXRContext().world.children.filter(o => o.name === 'serponchju')
      .map(o => ({ variant: o.userData.variant, star: !!o.getObjectByName('serponchju-destiny-star'),
        yellow: !!o.getObjectByName('serponchju-sparkles-gold'), white: !!o.getObjectByName('serponchju-sparkles-white') }))`);
    assert.deepEqual(visuals, [
      { variant: "fortune", star: false, yellow: true, white: false },
      { variant: "destiny", star: true, yellow: false, white: true }
    ]);
    // Bonds et paillettes : la partie tourne un instant, l'animal avance par petits bonds en semant des paillettes.
    await p.evaluate(`(() => {
      const E = Eredita, s = serpState, world = E.Board3D.getXRContext().world;
      const actor = world.children.find(o => o.name === 'serponchju' && o.userData.variant === 'fortune');
      const body = actor.getObjectByName('serponchju-body');
      const motion = window.serpMotion = { begin: s.elapsed, start: { x: actor.position.x, z: actor.position.z, hops: goldSerp.hops }, highest: 0, pitch: 0, recording: true };
      const record = () => {
        if (!motion.recording) return;
        motion.highest = Math.max(motion.highest, body.position.y); motion.pitch = Math.max(motion.pitch, Math.abs(body.rotation.z));
        requestAnimationFrame(record);
      };
      record();
      s.paused = false;
    })()`);
    await p.waitFor("serpState.elapsed - serpMotion.begin > 3", 90000);
    const motion = await p.evaluate(`(() => {
      const E = Eredita, s = serpState, world = E.Board3D.getXRContext().world, motion = serpMotion;
      motion.recording = false; s.paused = true;
      const actor = world.children.find(o => o.name === 'serponchju' && o.userData.variant === 'fortune');
      const glitter = world.getObjectByName('serponchju-glitter');
      return { moved: Math.hypot(actor.position.x - motion.start.x, actor.position.z - motion.start.z), hops: goldSerp.hops - motion.start.hops,
        highest: motion.highest, pitch: motion.pitch, glitter: glitter?.geometry.drawRange.count || 0,
        dry: E.Serponchju.dry(s, E.Serponchju.regionOf(goldSerp), goldSerp.lanePosition, goldSerp.position, goldSerp.terrainOffset),
        hop2D: !!document.querySelector('[data-serponchju="' + goldSerp.id + '"] .serponchju-body[style*="translateY"]') };
    })()`);
    assert.ok(motion.moved > 0.05 && motion.hops > 2, `Le Serponchju avance par bonds (${JSON.stringify(motion)})`);
    assert.ok(motion.highest > 0.02 && motion.pitch > 0.05, "Bond visible : hauteur et tangage");
    assert.ok(motion.glitter > 10, "Paillettes semées derrière lui");
    assert.equal(motion.dry, true);
    assert.equal(motion.hop2D, true);
    assert.equal(await p.evaluate(`!!document.querySelector('[data-serponchju="${initial.rare}"].serponchju-white .serponchju-map-star')`), true);
    await p.waitFor("document.querySelector('[data-serponchju] img').naturalWidth > 0");
    await p.waitFor("Eredita.HunterModel.ready");

    if (process.env.EREDITA_SERPONCHJU_SCREENSHOT) {
      // Vue rapprochée du plateau avec les mêmes objets que la caméra de partie.
      const result = await p.evaluate(`(() => {
        const { THREE, scene, renderer, world } = Eredita.Board3D.getXRContext();
        const figure = world.children.find(o => o.userData.variant === 'destiny');
        const center = figure.getWorldPosition(new THREE.Vector3());
        const camera = new THREE.PerspectiveCamera(36, 1, .01, 100);
        camera.position.copy(center).add(new THREE.Vector3(.55, .55, -.8));
        camera.lookAt(center.clone().add(new THREE.Vector3(0, .13, 0)));
        const size = renderer.getSize(new THREE.Vector2());
        renderer.setSize(520, 520, false); renderer.render(scene, camera);
        const png = renderer.domElement.toDataURL('image/png').split(',')[1];
        renderer.setSize(size.x, size.y, false);
        return png;
      })()`);
      fs.writeFileSync(path.resolve(process.env.EREDITA_SERPONCHJU_SCREENSHOT), Buffer.from(result, "base64"));
    }

    const gain = await p.evaluate(`(() => {
      const E = Eredita, s = serpState;
      s.paused = false;
      const before = E.MythologySession.getPublicSummary(s, 'red').pendingColors.length;
      const villages = s.players.red.villages;
      const [hunter, coastHunter] = villages.map(v => v.residents[0]);
      E.GameView.selectVillage('red', 0);
      E.GameView.command('assignResidentMission', hunter.id, 'chasse');
      E.GameView.selectVillage('red', 1);
      E.GameView.command('assignResidentMission', coastHunter.id, 'chasse');
      const projection = E.Config.boardProjection;
      hunter.workPosition = (E.Board.combatZ(goldSerp.position) - projection.originZ) / projection.positionScale - 2;
      goldSerp.hp = 1;
      const old = Math.random;
      Math.random = () => 0;
      try { E.Economy.updateProduction(s, 0.1); } finally { Math.random = old; }
      E.Serponchju.hit(s, whiteSerp, villages[1], coastHunter, whiteSerp.hp);
      const legend = E.Serponchju.spawn(s, 'fortune', () => 0.15);
      E.Serponchju.hit(s, legend, villages[0], hunter, legend.hp, () => 0.99);
      E.MythologySession.update(s); E.MythologySession.update(s);
      s.paused = true;
      E.UI.render(s); E.Board3D.update(s, true);
      const figure = E.Board3D.getXRContext().world.children[1].children.find(o => o.userData.visualKey === 'resident-red-' + hunter.id);
      return {
        gold: s.players.red.gold, hunterShot: figure?.userData.hunter?.action,
        attackClip: E.Config.characterModels.hunter.clips.attack,
        legendDraws: E.MythologySession.getPublicSummary(s, 'red').pendingColors.length - before,
        remaining: s.serponchjus.length,
        particles: E.Board3D.getXRContext().world.children.filter(o => o.name.startsWith('serponchju-burst')).map(o => o.name)
      };
    })()`);
    assert.equal(gain.gold, initial.gold + 300);
    assert.equal(gain.hunterShot, gain.attackClip);
    assert.equal(gain.legendDraws, 1);
    assert.equal(gain.remaining, 0);
    assert.deepEqual(gain.particles, ["serponchju-burst-gold", "serponchju-burst-white", "serponchju-burst-gold"]);
    await p.waitFor(`Eredita.StarProfile.snapshot().count === ${initial.stars + 1}`);
    assert.equal(await p.evaluate("document.querySelector('[data-destiny-count]').textContent"), String(initial.stars + 1));
    await p.evaluate("Eredita.GameView.returnToLobby()");
    await p.waitFor("Eredita.Board3D.getXRContext().world.children.every(o => !o.name.startsWith('serponchju'))");
    assert.equal(await p.evaluate("Eredita.StarProfile.snapshot().count"), initial.stars + 1);
    assert.deepEqual(p.errors, []);
    assert.deepEqual(p.badResponses.filter(url => /serponchju\.(js|webp|glb|css)/.test(url)), []);
    console.log("Serponchju : bonds en arcs, paillettes, tâche Chasse, tir à l’arc, gerbes, or, tirage et étoile du menu vérifiés.");
  } finally {
    await browser?.close();
    await new Promise(resolve => site.server.close(resolve));
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
